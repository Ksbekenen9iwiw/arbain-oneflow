from django.db.models import Exists, OuterRef

from crm.models import ConsignmentStock, ConsignmentVisitEntry, SampleFollowUp


LABELS = {
    'SHELF': 'Cek rak',
    'PAYMENT': 'Catat pembayaran',
    'FIRST': 'Titip pertama',
    'CONTACT': 'Catat komunikasi',
    'SAMPLE': 'Evaluasi sampel',
}


def with_context(activities):
    """Resolve legacy visits from recorded business relationships, not text in notes."""
    return activities.annotate(
        has_shelf=Exists(ConsignmentStock.objects.filter(customer_id=OuterRef('customer_id'), product__is_active=True)),
        has_sample=Exists(SampleFollowUp.objects.filter(activity_id=OuterRef('pk'))),
    )


def task_for(activity):
    if activity.has_sample:
        return 'SAMPLE'
    if activity.purpose == 'PAYMENT':
        return 'PAYMENT'
    if activity.purpose == 'SHELF' or activity.kind == 'VISIT' or activity.purpose == 'PROSPECT':
        return 'SHELF' if activity.has_shelf else 'FIRST'
    return 'CONTACT'


def scheduling_options(customer):
    options = ['SHELF']
    if customer.consignment_entries.filter(billing_status=ConsignmentVisitEntry.BillingStatus.DEFERRED,
                                          net_billed_rupiah__gt=0).exists():
        options.append('PAYMENT')
    return options + ['CONTACT']
