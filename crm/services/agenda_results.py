"""One scheduled activity is the sole author of its stock entries or receipts."""
from hashlib import sha256

from django import forms
from django.db.models import Sum
from django.utils import timezone

from crm.errors import BusinessError
from crm.forms import StrictIntegerField
from crm.models import Activity, ConsignmentPayment, ConsignmentStock, ConsignmentVisitEntry, Product
from crm.services.consignment_pharmacy import pull_deadline, record_consignment_visit


def shelf_rows(customer, lock=False):
    stocks = ConsignmentStock.objects.filter(customer=customer, product__is_active=True).order_by('product_id')
    if lock:
        list(Product.objects.select_for_update().filter(pk__in=stocks.values('product_id')).order_by('pk'))
        stocks = stocks.select_for_update(of=('self',))
    rows = []
    deadline = pull_deadline(timezone.localdate())
    for stock in stocks.select_related('product', 'product__carry_directive'):
        product = stock.product
        directive = getattr(product, 'carry_directive', None)
        rows.append(dict(id=str(product.pk), name=product.name, unit=product.unit, price=product.price_rupiah,
                         previous=stock.quantity_on_display, expiry=stock.nearest_expiry_date,
                         urgent=bool(stock.quantity_on_display and stock.nearest_expiry_date and stock.nearest_expiry_date <= deadline),
                         stopped=bool(directive and directive.directive == 'STOP'),
                         version=stock.updated_at.isoformat()))
    return sorted(rows, key=lambda row: (not row['urgent'], row['expiry'] if row['urgent'] else deadline))


def open_bills(customer, lock=False):
    bills = customer.consignment_entries.filter(billing_status='DEFERRED', net_billed_rupiah__gt=0).order_by('visit_date', 'pk')
    if lock:
        list(bills.select_for_update().values_list('pk', flat=True))
    bills = bills.select_related('product').annotate(received=Sum('payments__amount', default=0))
    return [dict(id=str(b.pk), name=b.product.name, day=b.visit_date, total=b.net_billed_rupiah,
                 left=b.net_billed_rupiah - b.received) for b in bills if b.received < b.net_billed_rupiah]


def first_products(lock):
    products = Product.objects.filter(is_active=True).select_related('carry_directive').order_by('pk')
    if lock:
        products = products.select_for_update(of=('self',))
    return [dict(id=str(p.pk), name=p.name, unit=p.unit, previous=0,
                 stopped=getattr(getattr(p, 'carry_directive', None), 'directive', None) == 'STOP')
            for p in products]


def units(label, maximum=2**31 - 1, required=False):
    return StrictIntegerField(label=label, min_value=0, max_value=maximum, required=required)


class AgendaResult(forms.Form):
    snapshot = forms.CharField(widget=forms.HiddenInput)
    followup_date = forms.DateField(label='Tanggal berikutnya', required=False, widget=forms.DateInput(attrs={'type': 'date'}))
    note = forms.CharField(label='Catatan (opsional)', required=False, widget=forms.Textarea)

    def __init__(self, data, task, activity, lock=False):
        super().__init__(data)
        self.task = task
        self.scheduled = bool(activity.pk)
        self.discount = activity.customer.discount_percent or 0
        if task == 'FIRST':
            self.rows = first_products(lock)
        else:
            self.rows = (shelf_rows if task == 'SHELF' else open_bills)(activity.customer, lock)
        latest = None if activity.pk else activity.customer.activities.order_by('-pk').values_list('pk', flat=True).first()
        state = (task, activity.customer_id, activity.sales_id, activity.pk, latest, self.discount, self.rows)
        self.snapshot = sha256(str(state).encode()).hexdigest()
        self.initial['snapshot'] = self.snapshot
        if task == 'PAYMENT':
            for row in self.rows:
                self.fields['pay_' + row['id']] = units('Diterima (Rp)', row['left'], required=True)
            self.fields['followup_date'].label = 'Janji penagihan berikutnya'
            return
        for row in self.rows:
            key, prev = row['id'], row['previous']
            if prev:
                self.fields['left_' + key] = units('Sisa di rak', prev)
                self.fields['sold_' + key] = units('Terjual', prev)
                self.fields['back_' + key] = units('Jumlah ditarik', prev)
                if row['urgent']:
                    self.fields['expiry_' + key] = forms.DateField(
                        label='Kedaluwarsa terdekat yang masih di rak', required=False,
                        widget=forms.DateInput(attrs={'type': 'date'}))
                    self.initial['reason_' + key] = 'NEAR_EXPIRY'
                self.fields['reason_' + key] = forms.ChoiceField(
                    label='Alasan retur', choices=[('', 'Pilih alasan'), *ConsignmentVisitEntry.ReturnReason.choices[1:]],
                    required=False)
            if not row['stopped']:
                self.fields['need_' + key] = units('Minta ke Gudang')
        self.fields['delivery_date'] = forms.DateField(label='Tanggal antar', required=False, widget=forms.DateInput(attrs={'type': 'date'}))
        if task == 'FIRST':
            self.fields['followup_date'].label = 'Cek rak berikutnya (opsional)'
            return
        self.fields['picked_up'] = forms.BooleanField(label='Barang retur sudah saya ambil', required=False)
        self.fields['billing'] = forms.ChoiceField(label='Pembayaran hari ini', required=False,
            choices=[('', 'Pilih pembayaran'), ('BILLED_PAID', 'Sudah dibayar penuh'), ('DEFERRED', 'Belum dibayar')])
        self.fields['stamp'] = forms.BooleanField(label='Cap dan tanda tangan apotek sudah lengkap', required=False)
        self.fields['followup_date'].label = 'Cek rak berikutnya (opsional)'
        self.fields['collection_date'] = forms.DateField(label='Tanggal penagihan', required=False, widget=forms.DateInput(attrs={'type': 'date'}))

    def clean(self):
        data = super().clean()
        if data.get('snapshot') != self.snapshot:
            raise forms.ValidationError('Data berubah. Buka ulang agenda dan cocokkan kembali angkanya.')
        today = timezone.localdate()
        for field in ['followup_date', 'collection_date', 'delivery_date']:
            if data.get(field) and data[field] < today:
                self.add_error(field, 'Pilih hari ini atau setelahnya.')
        if self.task == 'PAYMENT':
            if not self.rows and not self.scheduled:
                raise forms.ValidationError('Tidak ada tagihan tersisa.')
            if self.rows and any((data.get('pay_' + row['id']) or 0) < row['left'] for row in self.rows):
                if not data.get('followup_date'):
                    self.add_error('followup_date', 'Tentukan kapan sisa tagihan akan ditagih.')
            return data
        needs_delivery = False
        total = 0
        for row in self.rows:
            k, prev = row['id'], row['previous']
            if row['stopped'] and self.data.get('need_' + k) not in ('', None, '0'):
                raise forms.ValidationError(f"{row['name']}: Manajer menghentikan tambahan titipan.")
            needs_delivery |= bool(data.get('need_' + k))
            if not prev:
                continue
            left, sold = data.get('left_' + k), data.get('sold_' + k)
            if left is None and sold is None and not data.get('back_' + k) and not data.get('expiry_' + k):
                continue
            if left is None or sold is None:
                self.add_error(('left_' if left is None else 'sold_') + k, 'Konfirmasi jumlah, termasuk jika nol.')
                continue
            if left + sold != prev:
                self.add_error('sold_' + k, 'Sisa dan terjual tidak cocok. Periksa selisih sebelum menyimpan.')
            if sold > 2:
                total += sold * row['price'] * (100 - self.discount) // 100
            if (data.get('back_' + k) or 0) > left:
                self.add_error('back_' + k, 'Retur melebihi sisa fisik.')
            if data.get('back_' + k) and not data.get('reason_' + k):
                self.add_error('reason_' + k, 'Pilih alasan retur.')
            if data.get('back_' + k) and not data.get('picked_up') and 'picked_up' not in self.errors:
                self.add_error('picked_up', 'Konfirmasi bahwa barang retur sudah diambil.')
        if needs_delivery and not data.get('delivery_date'):
            self.add_error('delivery_date', 'Tentukan kapan barang dibutuhkan.')
        if self.task == 'FIRST':
            if not needs_delivery:
                raise forms.ValidationError('Isi jumlah produk yang diminta ke Gudang.')
            return data
        if not data.get('stamp'):
            self.add_error('stamp', 'Konfirmasi cap dan tanda tangan apotek.')
        if total and not data.get('billing'):
            self.add_error('billing', 'Pilih status pembayaran.')
        if total and data.get('billing') == 'DEFERRED' and not data.get('collection_date'):
            self.add_error('collection_date', 'Tentukan tanggal penagihan.')
        return data


def followup(activity, purpose, day, note):
    if day:
        visit = purpose == 'SHELF'
        Activity.objects.create(customer=activity.customer, sales=activity.sales, stage=activity.stage,
                                kind='VISIT' if visit else 'FOLLOWUP', purpose=purpose, note=note,
                                scheduled_date=day if visit else None, followup_date=None if visit else day,
                                followup_of=activity)


def save_payments(actor, activity, form):
    data, notes, remainder = form.cleaned_data, [], 0
    for row in form.rows:
        amount = data['pay_' + row['id']]
        left = row['left'] - amount
        remainder += left
        if amount:
            ConsignmentPayment.objects.create(bill_id=row['id'], amount=amount, recorded_by=actor, activity=activity)
        if not left:
            ConsignmentVisitEntry.objects.filter(pk=row['id']).update(billing_status='BILLED_PAID')
        notes.append(f"{row['name']} · #{row['id']}: diterima Rp{amount:,}, sisa Rp{left:,}".replace(',', '.'))
    if remainder:
        followup(activity, 'PAYMENT', data['followup_date'], f'Tagih sisa Rp{remainder:,}'.replace(',', '.'))
    return notes or ['Tidak ada tagihan tersisa.']


def save_shelf(actor, activity, form):
    from crm.services.replenishment import request_units
    data, notes, to_collect = form.cleaned_data, [], 0
    for row in form.rows:
        k = row['id']
        if row['previous'] and data.get('left_' + k) is not None:
            entry = record_consignment_visit(
                actor, activity.customer_id, int(k), data['sold_' + k], data['left_' + k],
                returned_quantity=data['back_' + k] or 0, return_reason=data['reason_' + k],
                nearest_expiry_date=data.get('expiry_' + k),
                billing_status=data['billing'], physical_stamp_verified=data['stamp'],
                activity=activity, note=data['note'])
            if entry.billing_status == 'DEFERRED':
                to_collect += entry.net_billed_rupiah
            notes.append(f"{row['name']}: terjual {entry.sold_quantity}, retur {entry.returned_quantity}, saldo {entry.closing_stock}.")
        if data.get('need_' + k):
            request_units(actor, activity, int(k), data['need_' + k], data['delivery_date'])
            notes.append(f"{row['name']}: minta {data['need_' + k]} {row['unit']} ke Gudang.")
    if to_collect:
        followup(activity, 'PAYMENT', data['collection_date'], f'Tagih Rp{to_collect:,}'.replace(',', '.'))
    followup(activity, 'SHELF', data['followup_date'], 'Cek sisa titipan di rak.')
    if not notes:
        raise BusinessError('INVALID_INPUT', 'Tidak ada titipan untuk dicek. Isi permintaan atau catat komunikasi.')
    return notes


def finish(actor, activity, form):
    if activity.customer.owner_id != activity.sales_id:
        raise BusinessError('INVALID_STATE', 'Penanggung jawab apotek berubah. Periksa kembali agenda.')
    notes = (save_payments if form.task == 'PAYMENT' else save_shelf)(actor, activity, form)
    activity.purpose = 'SHELF' if form.task == 'FIRST' else form.task
    activity.status = 'DONE'
    activity.completed_at = timezone.now()
    activity.result = '\n'.join(filter(None, [*notes, form.cleaned_data['note']]))
    activity.save(update_fields=['purpose', 'status', 'result', 'completed_at'])
