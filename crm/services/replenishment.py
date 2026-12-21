from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone

from crm.access import require_role, role_of
from crm.errors import BusinessError
from crm.models import (
    ConsignmentStock, InventoryBalance, Product, Replenishment, StockBatch, StockMovement,
)
from crm.services.batches import eligible_batches, meets_shelf_life, sync_balance
from crm.services.consignment_pharmacy import _return_warehouse_stock
from crm.services.inventory import atomic_write, integer_input

State = Replenishment.State
STEPS = {
    'prepare': ('WAREHOUSE', State.REQUESTED, State.READY),
    'handover': ('WAREHOUSE', State.READY, State.CARRIED),
    'receive': ('SALES', State.CARRIED, State.RECEIVED),
    'cancel': ('WAREHOUSE', State.REQUESTED, State.CANCELLED),
    'release': ('WAREHOUSE', State.READY, State.CANCELLED),
    'return': ('WAREHOUSE', State.CARRIED, State.RETURNED),
}


def block_reason(activity, product):
    customer = activity.customer
    if customer.owner_id != activity.sales_id or not customer.is_active or customer.source_pending:
        return 'Periksa status apotek dan penanggung jawabnya.'
    if not product.is_active or getattr(getattr(product, 'carry_directive', None), 'directive', None) == 'STOP':
        return f'{product.name}: tambahan titipan dihentikan.'
    return ''


@atomic_write
def request_units(actor, activity, product_id, quantity, due):
    require_role(actor, {'SALES', 'MANAGER'})
    if role_of(actor) == 'SALES' and actor.pk != activity.sales_id:
        raise BusinessError('FORBIDDEN', 'Bukan agenda Anda.')
    product = Product.objects.select_for_update().get(pk=product_id)
    reason = block_reason(activity, product)
    if reason or not due or due < timezone.localdate():
        raise BusinessError('INVALID_INPUT', reason or 'Pilih tanggal antar mulai hari ini.')
    row = Replenishment.objects.create(activity=activity, product=product, quantity=integer_input(quantity, 1), due=due)
    row.events.create(actor=actor, state=row.state)
    return row


def prepare(row, balance, day):
    left = row.quantity
    for batch in eligible_batches(row.product, day):
        take = min(left, batch.available)
        row.lots.create(batch=batch, quantity=take)
        batch.reserved += take
        batch.save(update_fields=['reserved'])
        left -= take
        if not left:
            break
    if left or balance.available < row.quantity:
        raise BusinessError('INSUFFICIENT_STOCK', f'Stok layak {row.product.name} tidak cukup. Permintaan tetap terbuka.')
    balance.reserved += row.quantity
    balance.save(update_fields=['reserved', 'updated_at'])


def release(row, actor, lots, balance, ship):
    for lot in lots:
        batch = lot.batch
        if batch.reserved < lot.quantity or balance.reserved < row.quantity or (ship and batch.available < 0):
            raise BusinessError('INVALID_STATE', 'Periksa selisih stok fisik dengan cadangan.')
        batch.reserved -= lot.quantity
        if ship:
            batch.on_hand -= lot.quantity
            StockMovement.objects.create(
                product=row.product, batch=batch, delta=-lot.quantity, input_quantity=lot.quantity,
                kind='SHIPMENT', source_ref=f'TITIP:{row.pk}:{batch.pk}', actor=actor,
                reason=f'Titipan #{row.pk} · {row.activity.sales.get_full_name()} · {row.activity.customer.name}')
        batch.save(update_fields=['reserved', 'on_hand'])
    balance.reserved -= row.quantity
    balance.save(update_fields=['reserved', 'updated_at'])
    if ship:
        sync_balance(row.product)


def place(row, lots):
    # Delivery is not a shelf count: do not record a fictitious zero sale.
    stock, _ = ConsignmentStock.objects.select_for_update().get_or_create(
        product=row.product, customer=row.activity.customer)
    stock.quantity_on_display += row.quantity
    stock.total_placed += row.quantity
    dates = [stock.nearest_expiry_date, *(lot.batch.expiry_date for lot in lots)]
    stock.nearest_expiry_date = min(filter(None, dates), default=None)
    stock.save()


@atomic_write
def advance(actor, pk, action):
    if action not in STEPS:
        raise BusinessError('INVALID_INPUT', 'Tindakan tidak dikenal.')
    role, expected, target = STEPS[action]
    require_role(actor, {role})
    query = Replenishment.objects.select_for_update().select_related('activity__customer', 'product')
    if role == 'SALES':
        query = query.filter(activity__sales=actor, activity__customer__owner=actor)
    row = get_object_or_404(query, pk=pk)
    if row.state != expected:
        raise BusinessError('INVALID_STATE', f'Status sudah berubah: {row.get_state_display()}.')
    reason = block_reason(row.activity, row.product)
    if reason and action in ('prepare', 'handover', 'receive'):
        raise BusinessError('INVALID_STATE', reason)
    balance = InventoryBalance.objects.select_for_update().get(product=row.product)
    today = timezone.localdate()
    day = today if action == 'receive' else max(today, row.due)
    lots = list(row.lots.select_for_update().select_related('batch').order_by('batch_id'))
    if expected != State.REQUESTED and sum(lot.quantity for lot in lots) != row.quantity:
        raise BusinessError('INVALID_STATE', 'Jumlah batch tidak cocok.')
    if action in ('handover', 'receive'):
        for lot in lots:
            if lot.batch.status != 'ACTIVE' or not meets_shelf_life(row.product, lot.batch, day):
                raise BusinessError('INVALID_STATE', 'Batch tidak lagi layak. Batalkan atau kembalikan ke Gudang.')
    if action == 'prepare':
        prepare(row, balance, day)
    elif action in ('handover', 'release'):
        release(row, actor, lots, balance, action == 'handover')
    elif action == 'receive':
        place(row, lots)
    elif action == 'return':
        for lot in lots:
            _return_warehouse_stock(actor, row.product, lot.quantity, f'Bawaan kembali #{pk} · {lot.batch.code}',
                                    f'RET:{pk}', today, expiry_date=lot.batch.expiry_date)
    row.state = target
    row.save(update_fields=['state', 'updated_at'])
    row.events.create(actor=actor, state=target)
    return row


def queue(actor, today, selected_sales):
    rows = Replenishment.objects.filter(Q(state__in=['REQUESTED', 'READY', 'CARRIED']) | Q(updated_at__date=today))
    if role_of(actor) == 'SALES':
        rows = rows.filter(activity__sales=actor, activity__customer__owner=actor)
    elif selected_sales:
        rows = rows.filter(activity__sales_id=selected_sales)
    rows = rows.select_related('activity__customer', 'activity__sales', 'product__carry_directive')
    return [dict(id=str(r.pk), state=r.state, label=r.get_state_display(), day=r.due,
                 outlet=r.activity.customer.name, sales=r.activity.sales.get_full_name() or r.activity.sales.username,
                 product=r.product.name, unit=r.product.unit, quantity=r.quantity,
                 blocked=block_reason(r.activity, r.product),
                 batches=[f'{lot.batch.code} × {lot.quantity}' for lot in r.lots.all()])
            for r in rows.prefetch_related('lots__batch').order_by('due', 'activity__sales_id', 'activity_id', 'pk')]
