"""Consignment visit entry, carry directive, and raw-material EWS views."""
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.utils import timezone
from django.shortcuts import get_object_or_404, redirect
from django.views.decorators.http import require_POST

from crm.access import customers_for
from crm.errors import BusinessError
from crm.models import Activity, ConsignmentStock, Product
from crm.services.replenishment import advance, request_units
from crm.services.consignment_pharmacy import receive_return
from crm.forms import CarryDirectiveForm, ConsignmentVisitForm, RawMaterialForm
from crm.selectors import customer_history
from crm.services.consignment import (
    record_consignment_visit,
    save_carry_directive,
    save_raw_material,
)
from crm.views.common import page
from crm.views.customers import customer_return_url
from crm.views.today import _dashboard_error, _dashboard_return


@login_required
@require_POST
def outlet_return_receive(request, pk):
    try:
        receive_return(request.user, pk)
    except BusinessError as error:
        return _dashboard_error(request, {'error': error}, status=error.status_code)
    messages.success(request, 'Retur diterima. Barang ditahan untuk pemeriksaan.')
    return redirect(_dashboard_return(request))


@login_required
@require_POST
def replenishment_step(request, pk, action):
    try:
        row = advance(request.user, pk, action)
    except BusinessError as error:
        return _dashboard_error(request, {'error': error}, status=error.status_code)
    messages.success(request, f'{row.activity.customer.name} · {row.product.name} × {row.quantity} · {row.get_state_display()}')
    return redirect(_dashboard_return(request))


@transaction.atomic
def profile_visit(actor, customer, data):
    product = get_object_or_404(Product.objects.select_for_update(), pk=data['product_id'], is_active=True)
    need = data['requested_quantity']
    has_stock = ConsignmentStock.objects.filter(customer=customer, product=product, quantity_on_display__gt=0).exists()
    if need and not has_stock and not any(data[key] for key in ('sold_quantity', 'remaining_stock', 'returned_quantity')):
        activity = Activity.objects.create(customer=customer, sales=customer.owner, purpose='CONTACT',
            kind='INTERACTION', status='DONE', completed_at=timezone.now(), note=data['note'],
            result=f'Minta {need} {product.unit} {product.name} ke Gudang.')
    else:
        entry = record_consignment_visit(
            actor, customer.id, product.id, data['sold_quantity'], data['remaining_stock'],
            returned_quantity=data['returned_quantity'], visit_date=data['visit_date'], note=data['note'],
            return_reason=data['return_reason'], nearest_expiry_date=data['nearest_expiry_date'],
            billing_status=data['billing_status'], physical_stamp_verified=data['physical_stamp_verified'])
        activity = entry.activity
    if need:
        request_units(actor, activity, product.pk, need, data['delivery_date'])
        return f'{product.name} · {need} {product.unit} diminta ke Gudang. Saldo belum ditambah.'
    return f'Kunjungan titip jual {product.name} di {customer.name} tercatat (stok akhir di apotek: {entry.closing_stock} {product.unit}).'


@login_required
@require_POST
def consignment_visit_record(request, customer_id):
    customer = get_object_or_404(customers_for(request.user), pk=customer_id)
    form = ConsignmentVisitForm(request.POST, actor=request.user, customer=customer)
    if not form.is_valid():
        context = customer_history(request.user, customer.id)
        context['back_url'] = customer_return_url(request)
        context['consignment_form'] = form
        context['dialog'] = 'consignment'
        context['canonical_url'] = f'/customers/{customer.id}/?tab=consignment'
        return page(request, 'crm/customer_detail.html', context, status=400)
    try:
        result = profile_visit(request.user, customer, form.cleaned_data)
    except BusinessError as error:
        context = customer_history(request.user, customer.id)
        context['back_url'] = customer_return_url(request)
        context['consignment_form'] = form
        context['error'] = error
        context['dialog'] = 'consignment'
        context['canonical_url'] = f'/customers/{customer.id}/?tab=consignment'
        return page(request, 'crm/customer_detail.html', context, status=400)
    messages.success(request, result)
    return redirect(f'/customers/{customer.id}/?tab=consignment')


@login_required
@require_POST
def carry_directive_save(request):
    form = CarryDirectiveForm(request.POST, actor=request.user)
    if not form.is_valid():
        return _dashboard_error(request, {'directive_form': form, 'directive_dialog': True})
    try:
        sub_id = form.cleaned_data.get('substitute_product_id')
        directive = save_carry_directive(
            request.user,
            int(form.cleaned_data['product_id']),
            form.cleaned_data['directive'],
            int(sub_id) if sub_id else None,
            form.cleaned_data.get('reason', ''),
        )
    except BusinessError as error:
        return _dashboard_error(request, {'directive_form': form, 'directive_dialog': True, 'error': error})
    if directive is None:
        messages.success(request, 'Arahan khusus produk dihapus.')
    else:
        messages.success(request, f'Arahan bawaan sales untuk {directive.product.name} tersimpan ({directive.get_directive_display()}).')
    return redirect(_dashboard_return(request))


@login_required
@require_POST
def raw_material_save(request):
    form = RawMaterialForm(request.POST, actor=request.user)
    if not form.is_valid():
        return _dashboard_error(request, {'raw_material_form': form, 'raw_material_dialog': True})
    try:
        mat = save_raw_material(
            request.user,
            int(form.cleaned_data['material_id']),
            form.cleaned_data['on_hand'],
            form.cleaned_data['min_threshold'],
            form.cleaned_data['fast_moving_threshold'],
            form.cleaned_data.get('note', ''),
        )
    except BusinessError as error:
        return _dashboard_error(request, {'raw_material_form': form, 'raw_material_dialog': True, 'error': error})
    messages.success(request, f'Stok & batas alarm bahan baku {mat.name} diperbarui ({mat.on_hand} {mat.unit}).')
    return redirect(_dashboard_return(request))
