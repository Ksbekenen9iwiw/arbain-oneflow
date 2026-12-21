"""Customer and activity views."""
from urllib.parse import urlencode

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.shortcuts import get_object_or_404, redirect
from django.utils import timezone
from django.views.decorators.http import require_GET, require_http_methods

from crm.access import customers_for, require_role, role_of, sample_requests_for
from crm.services.agenda import LABELS, scheduling_options, task_for, with_context
from crm.services.agenda_results import AgendaResult, finish
from crm.errors import BusinessError
from crm.forms import ActivityCompletionForm, ActivityForm, CustomerForm, SourceCustomerEditForm
from crm.models import Activity, Customer
from crm.navigation import return_url
from crm.selectors import customer_history, customer_records
from crm.views.common import page


@login_required
@require_GET
def customers(request):
    return page(request, 'crm/customers.html', customer_records(request.user, request.GET, timezone.localdate()))


def customer_return_url(request):
    return return_url(request, '/customers/')


def customer_detail_url(request, customer_id):
    url = f'/customers/{customer_id}/'
    back = customer_return_url(request)
    if back.split('?')[0] in ('/', url):
        return back
    return url + ('?' + urlencode({'return_to': back}) if back != '/customers/' else '')


@login_required
@require_http_methods(['GET', 'POST'])
def customer_create(request):
    form = CustomerForm(request.POST or None, actor=request.user)
    if request.method == 'POST' and form.is_valid():
        customer = form.save()
        messages.success(request, 'Pelanggan tersimpan.')
        return redirect(customer_detail_url(request, customer.id))
    return page(request, 'crm/form.html', {'form': form, 'heading': 'Tambah pelanggan', 'submit_label': 'Simpan pelanggan', 'form_kind': 'customer', 'back_url': customer_return_url(request)}, status=400 if request.method == 'POST' else 200)


@login_required
@require_http_methods(['GET', 'POST'])
def customer_verify(request, customer_id):
    require_role(request.user, {'MANAGER'})
    customer = get_object_or_404(Customer, pk=customer_id, source_pending=True)
    form = SourceCustomerEditForm(request.POST or None, instance=customer, actor=request.user, initial={'code': ''})
    if request.method == 'POST' and form.is_valid():
        verified = form.save(commit=False)
        verified.source_pending = False
        verified.save()
        messages.success(request, 'Master outlet terverifikasi.')
        return redirect('customer_detail', customer_id=verified.pk)
    return page(request, 'crm/form.html', {'form': form, 'heading': 'Verifikasi master outlet',
        'submit_label': 'Simpan verifikasi', 'form_kind': 'customer', 'customer': customer,
        'back_url': f'/customers/{customer.pk}/'}, status=400 if request.method == 'POST' else 200)


@login_required
@require_GET
def customer_detail(request, customer_id):
    context = customer_history(request.user, customer_id)
    context['back_url'] = customer_return_url(request)
    return page(request, 'crm/customer_detail.html', context)


@login_required
@require_http_methods(['GET', 'POST'])
def activity_create(request, customer_id):
    customer = get_object_or_404(customers_for(request.user), pk=customer_id)
    purposes = scheduling_options(customer)
    intent = request.GET.get('intent')
    form = ActivityForm(request.POST or None, actor=request.user, purposes=purposes, initial={
        'purpose': 'CONTACT' if intent in ('done', 'followup') else purposes[0],
        'status': 'DONE' if intent == 'done' else 'PLANNED',
        'kind': 'INTERACTION' if intent == 'done' else ('FOLLOWUP' if intent == 'followup' else 'VISIT'),
    })
    shelf_label = 'Cek rak' if customer.consignment_stocks.filter(product__is_active=True).exists() else 'Titip pertama'
    if intent == 'expiry':
        form.initial['note'] = 'Cek tanggal kedaluwarsa dan tarik barang yang perlu dikembalikan.'
    form.fields['purpose'].choices = [(key, shelf_label if key == 'SHELF' else label)
                                      for key, label in form.fields['purpose'].choices]
    if request.method == 'GET' and request.GET.get('intent') == 'followup' and request.GET.get('source_product'):
        # Resolve the context from authorized Django records, never from query-string copy.
        patterns = customer_history(request.user, customer.pk)['reorder_patterns']
        pattern = next((p for p in patterns if str(p['product_id']) == request.GET['source_product']), None)
        if pattern:
            form.initial['note'] = (
                f"Konfirmasi kebutuhan {pattern['product_name']} ({pattern['product_sku']}). "
                f"Perkiraan pembelian ulang {pattern['next_due']:%d/%m/%Y}, berdasarkan "
                f"{pattern['purchase_date_count']} tanggal pembelian. "
                "Periksa kesiapan barang sebelum menjanjikan pengiriman."
            )
    if request.method == 'POST' and form.is_valid():
        activity = form.save(commit=False)
        activity.customer = customer
        activity.sales = customer.owner
        if activity.status == 'DONE':
            activity.completed_at = timezone.now()
        with transaction.atomic():
            activity.save()
            if activity.status == 'DONE' and activity.followup_date:
                Activity.objects.create(customer=customer, sales=customer.owner, kind='FOLLOWUP', purpose=activity.purpose, stage=activity.stage, followup_date=activity.followup_date, note=activity.result, followup_of=activity)
        messages.success(request, 'Jadwal tersimpan.' if activity.status == 'PLANNED' else 'Catatan komunikasi tersimpan.')
        return redirect(customer_detail_url(request, customer.id))
    return page(request, 'crm/form.html', {'form': form, 'heading': 'Catatan komunikasi' if intent == 'done' else 'Jadwalkan agenda', 'customer': customer, 'submit_label': 'Simpan', 'form_kind': 'activity', 'back_url': customer_detail_url(request, customer.id)}, status=400 if request.method == 'POST' else 200)


@login_required
@require_http_methods(['GET', 'POST'])
def activity_complete(request, activity_id):
    activities = with_context(Activity.objects.filter(customer__in=customers_for(request.user)))
    if role_of(request.user) == 'SALES':
        activities = activities.filter(sales=request.user)
    activity = get_object_or_404(activities.select_related('customer', 'sales'), pk=activity_id)
    task = task_for(activity)
    activity.action_label = LABELS[task]
    back_url = return_url(request, f'/customers/{activity.customer_id}/')
    if task == 'SAMPLE' and activity.status == 'PLANNED':
        related = get_object_or_404(activity.sample_followups.filter(request__in=sample_requests_for(request.user)))
        return redirect(f'/samples/{related.request_id}/?' + urlencode({'tab': 'evaluation', 'return_to': back_url}))
    if task in ('SHELF', 'FIRST', 'PAYMENT') and activity.status == 'PLANNED':
        return operational_result(request, activity, task, back_url)
    form = ActivityCompletionForm(request.POST if request.method == 'POST' else None)
    if request.method == 'POST' and (activity.status == 'DONE' or form.is_valid()):
        with transaction.atomic():
            activity = get_object_or_404(activities.select_for_update(), pk=activity_id)
            already_done = activity.status == Activity.Status.DONE
            if activity.status == Activity.Status.PLANNED:
                if task != task_for(activity):
                    messages.warning(request, 'Agenda berubah. Periksa kembali tugas ini.')
                    return redirect(back_url)
                activity.status = Activity.Status.DONE
                activity.result = form.cleaned_data['result']
                activity.purpose = task
                activity.completed_at = timezone.now()
                activity.save(update_fields=['status', 'purpose', 'result', 'completed_at'])
                if form.cleaned_data['followup_date']:
                    Activity.objects.create(customer=activity.customer, sales=activity.sales, kind='FOLLOWUP', purpose=task, stage=activity.stage, followup_date=form.cleaned_data['followup_date'], note=activity.result, followup_of=activity)
        messages.success(request, 'Agenda sudah selesai.' if already_done else ('Komunikasi tersimpan dan tindak lanjut dijadwalkan.' if form.cleaned_data['followup_date'] else 'Komunikasi tersimpan.'))
        return redirect(back_url)
    # Keep linked history scoped to this customer, including malformed legacy links.
    previous = Activity.objects.filter(pk=activity.followup_of_id, customer_id=activity.customer_id).first()
    followups = Activity.objects.filter(followup_of=activity, customer_id=activity.customer_id).select_related('sales', 'customer').order_by('created_at', 'pk')
    return page(request, 'crm/form.html', {'form': form, 'task': task, 'heading': 'Detail agenda', 'activity': activity, 'customer': activity.customer, 'previous_activity': previous, 'followups': followups, 'submit_label': 'Simpan komunikasi', 'back_url': back_url}, status=400 if request.method == 'POST' else 200)


@login_required
@require_http_methods(['GET', 'POST'])
def customer_visit(request, customer_id):
    customer = get_object_or_404(customers_for(request.user), pk=customer_id, is_active=True, source_pending=False)
    payment = request.GET.get('task') == 'payment'
    has_shelf = customer.consignment_stocks.filter(product__is_active=True).exists()
    task = 'PAYMENT' if payment else ('SHELF' if has_shelf else 'FIRST')
    back_url = return_url(request, f'/customers/{customer.pk}/')
    planned = with_context(customer.activities.filter(status='PLANNED', sales=customer.owner)).order_by('pk')
    for existing in planned:
        due = existing.scheduled_date or existing.followup_date
        if task_for(existing) == task and (not due or due <= timezone.localdate()):
            if request.method == 'POST':
                messages.warning(request, 'Ada agenda baru. Periksa kembali sebelum menyimpan.')
            return redirect(f'/activities/{existing.pk}/complete/?' + urlencode({'return_to': back_url}))
    activity = Activity(customer=customer, sales=customer.owner, kind='FOLLOWUP' if payment else 'VISIT',
                        purpose='PAYMENT' if payment else 'SHELF')
    activity.action_label = LABELS[task]
    return operational_result(request, activity, task, back_url)


def operational_result(request, activity, task, back_url):
    if request.method == 'POST':
        with transaction.atomic():
            if activity.pk:
                locked = with_context(Activity.objects.filter(customer__in=customers_for(request.user)))
                activity = get_object_or_404(locked.select_related('customer').select_for_update(), pk=activity.pk)
                if activity.status == 'DONE':
                    messages.info(request, 'Agenda sudah selesai. Tidak ada pencatatan kedua.')
                    return redirect(back_url)
                if task_for(activity) != task:
                    messages.warning(request, 'Agenda berubah. Periksa kembali tugas ini.')
                    return redirect(back_url)
            else:
                activity.customer = get_object_or_404(customers_for(request.user).select_for_update(),
                    pk=activity.customer_id, owner=activity.sales, is_active=True, source_pending=False)
            activity.action_label = LABELS[task]
            form = AgendaResult(request.POST, task, activity, lock=True)
            if form.is_valid():
                unscheduled = activity.pk is None
                try:
                    with transaction.atomic():
                        if unscheduled:
                            activity.save()
                        finish(request.user, activity, form)
                except BusinessError as exc:
                    if unscheduled:
                        activity.pk = None
                        activity.created_at = None
                    form.add_error(None, exc.message)
                else:
                    sent = activity.replenishments.exists()
                    messages.success(request, f'{activity.customer.name} · Agenda selesai.' + (' Permintaan masuk ke Gudang.' if sent else ''))
                    return redirect(back_url)
    else:
        form = AgendaResult(None, task, activity)
    return page(request, 'crm/form.html', {
        'form': form, 'task': task, 'rows': form.rows, 'discount': form.discount,
        'heading': LABELS[task], 'activity': activity, 'customer': activity.customer, 'back_url': back_url,
    }, status=400 if request.method == 'POST' else 200)
