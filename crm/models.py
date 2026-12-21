from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q


class Customer(models.Model):
    class OutletType(models.TextChoices):
        APOTEK = 'APOTEK', 'Apotek (Potongan 16%)'
        MINIMARKET = 'MINIMARKET', 'Minimarket (Potongan 20%)'
        DISTRIBUTOR = 'DISTRIBUTOR', 'Distributor (Potongan 25%–50% · Tempo 1 bulan)'

    DEFAULT_DISCOUNTS = {
        'APOTEK': 16,
        'MINIMARKET': 20,
        'DISTRIBUTOR': 25,
    }

    code = models.CharField('Kode pelanggan', max_length=40, unique=True)
    name = models.CharField('Nama pelanggan', max_length=160)
    outlet_type = models.CharField('Kategori mitra', max_length=20, choices=OutletType.choices, default=OutletType.APOTEK)
    discount_percent = models.PositiveSmallIntegerField('Potongan harga mitra (%)', default=16, null=True, blank=True)
    source_pending = models.BooleanField(default=False)
    phone = models.CharField('Nomor kontak', max_length=40, blank=True)
    address = models.TextField('Alamat', blank=True)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='customers', verbose_name='Sales penanggung jawab')
    is_active = models.BooleanField('Aktif', default=True)

    class Meta:
        ordering = ['code']
        constraints = [
            models.CheckConstraint(condition=Q(is_active=False) | Q(source_pending=False, discount_percent__isnull=False),
                                   name='active_customer_has_verified_commercial_terms'),
        ]

    def __str__(self):
        return f'{self.code} · {self.name}'


class Product(models.Model):
    sku = models.CharField('SKU', max_length=40, unique=True)
    name = models.CharField('Nama produk', max_length=160)
    unit = models.CharField('Satuan', max_length=30, default='botol')
    price_rupiah = models.PositiveBigIntegerField('Harga satuan (Rp)', null=True, blank=True)
    opening_stock_pending = models.BooleanField(default=False)
    min_stock = models.PositiveIntegerField('Batas minimum stok', default=5)
    # Nullable on purpose: unset is not a zero-day policy, and FEFO refuses to
    # reserve until someone fills it in.
    min_shelf_life_days = models.PositiveIntegerField('Minimum sisa masa simpan saat diterima pelanggan (hari)', null=True, blank=True)
    is_active = models.BooleanField('Aktif', default=True)
    updated_at = models.DateTimeField(auto_now=True, null=True)

    class Meta:
        ordering = ['sku']
        constraints = [
            models.CheckConstraint(condition=Q(is_active=False) | Q(price_rupiah__isnull=False, opening_stock_pending=False),
                                   name='active_product_has_price_and_opening_stock'),
        ]

    def __str__(self):
        return f'{self.sku} · {self.name}'


class SamplePolicy(models.Model):
    """One configurable policy row; null values mean manual review is required."""

    repeat_threshold = models.PositiveIntegerField('Ambang pemberian berulang', null=True, blank=True)
    review_period_days = models.PositiveIntegerField('Periode riwayat (hari)', null=True, blank=True)
    evaluation_days = models.PositiveIntegerField('Masa evaluasi (hari)', null=True, blank=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='updated_sample_policies', null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def is_configured(self):
        return None not in (self.repeat_threshold, self.review_period_days, self.evaluation_days)


class StockPolicy(models.Model):
    """One company-wide row. Products without their own rule follow it."""

    DEFAULT_MIN_SHELF_LIFE_DAYS = 180

    min_shelf_life_days = models.PositiveIntegerField('Minimum sisa masa simpan bawaan (hari)', default=DEFAULT_MIN_SHELF_LIFE_DAYS)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='updated_stock_policies', null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)


class ProductSupplySetting(models.Model):
    """Per-product replenishment inputs. Null means belum diisi, never a made-up default."""

    class Period(models.IntegerChoices):
        WEEK = 7, '7 hari'
        BIWEEK = 14, '14 hari'
        MONTH = 30, '30 hari'

    product = models.OneToOneField(Product, on_delete=models.CASCADE, related_name='supply_setting')
    analysis_period_days = models.PositiveSmallIntegerField('Periode analisis', choices=Period.choices, null=True, blank=True)
    lead_time_days = models.PositiveIntegerField('Waktu pengisian ulang (hari)', null=True, blank=True, help_text='0 berarti barang bisa datang di hari yang sama.')
    coverage_target_days = models.PositiveIntegerField('Target cakupan setelah barang datang (hari)', null=True, blank=True, help_text='Lama stok harus mencukupi SETELAH pengadaan tiba, di luar hari cadangan.')
    safety_stock_days = models.PositiveIntegerField('Cadangan (hari kebutuhan)', null=True, blank=True, help_text='Bantalan terpisah; tidak termasuk target cakupan.')
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='updated_supply_settings', null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = 'product supply settings'

    @property
    def is_configured(self):
        return None not in (self.analysis_period_days, self.lead_time_days, self.coverage_target_days, self.safety_stock_days)


class PurchaseOrder(models.Model):
    """Confirmed inbound commitment. Stock only moves when a receipt is recorded."""

    class Status(models.TextChoices):
        CONFIRMED = 'CONFIRMED', 'Berjalan'
        RECEIVED = 'RECEIVED', 'Diterima'
        CANCELLED = 'CANCELLED', 'Dibatalkan'

    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='purchase_orders')
    quantity_ordered = models.PositiveBigIntegerField('Jumlah dipesan')
    quantity_received = models.PositiveBigIntegerField('Jumlah diterima', default=0)
    expected_date = models.DateField('Estimasi kedatangan', null=True, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.CONFIRMED)
    note = models.TextField('Referensi / catatan', blank=True)
    cancel_reason = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='created_purchase_orders')
    received_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at', '-pk']

    @property
    def number(self):
        return f'PO-{self.pk:04d}'

    @property
    def remaining(self):
        return self.quantity_ordered - self.quantity_received


class InventoryBalance(models.Model):
    product = models.OneToOneField(Product, on_delete=models.PROTECT, related_name='balance')
    on_hand = models.PositiveIntegerField(default=0)
    reserved = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def available(self):
        return self.on_hand - self.reserved


class StockBatch(models.Model):
    """One physical lot. Batches are the single source of truth for stock; the
    product-level InventoryBalance is only a cache of their sums."""

    LEGACY_CODE = 'BELUM-LENGKAP'

    class Status(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Aktif'
        HELD = 'HELD', 'Ditahan'

    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='batches')
    code = models.CharField('Kode batch', max_length=60)
    received_date = models.DateField('Tanggal penerimaan', null=True, blank=True)
    expiry_date = models.DateField('Tanggal kedaluwarsa', null=True, blank=True)
    on_hand = models.PositiveIntegerField('Jumlah fisik', default=0)
    reserved = models.PositiveIntegerField('Jumlah dicadangkan', default=0)
    status = models.CharField('Status kelayakan', max_length=12, choices=Status.choices, default=Status.ACTIVE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['expiry_date', 'received_date', 'pk']
        constraints = [models.UniqueConstraint(fields=['product', 'code'], name='unique_product_batch_code')]

    def __str__(self):
        return f'{self.product.sku} · {self.code}'

    @property
    def available(self):
        return self.on_hand - self.reserved

    @property
    def is_complete(self):
        return self.received_date is not None and self.expiry_date is not None


class Activity(models.Model):
    class Purpose(models.TextChoices):
        SHELF = 'SHELF', 'Cek titipan'
        PAYMENT = 'PAYMENT', 'Tagih pembayaran'
        PROSPECT = 'PROSPECT', 'Penawaran mitra baru'
        CONTACT = 'CONTACT', 'Komunikasi biasa'

    class Kind(models.TextChoices):
        VISIT = 'VISIT', 'Kunjungan'
        INTERACTION = 'INTERACTION', 'Interaksi'
        FOLLOWUP = 'FOLLOWUP', 'Tindak lanjut'

    class Stage(models.TextChoices):
        NEW = 'NEW', 'Prospek baru'
        CONTACTED = 'CONTACTED', 'Sudah dihubungi'
        INTERESTED = 'INTERESTED', 'Tertarik'
        WAITING = 'WAITING', 'Menunggu keputusan'
        WON = 'WON', 'Sepakat'
        LOST = 'LOST', 'Tidak berlanjut'

    class Status(models.TextChoices):
        PLANNED = 'PLANNED', 'Direncanakan'
        DONE = 'DONE', 'Selesai'

    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='activities')
    sales = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='activities')
    kind = models.CharField('Jenis aktivitas', max_length=20, choices=Kind.choices, default=Kind.VISIT)
    purpose = models.CharField('Tujuan agenda', max_length=12, choices=Purpose.choices, blank=True, default='')
    stage = models.CharField('Tahap prospek', max_length=20, choices=Stage.choices, default=Stage.NEW)
    scheduled_date = models.DateField('Tanggal kunjungan', null=True, blank=True)
    followup_date = models.DateField('Tanggal tindak lanjut', null=True, blank=True)
    status = models.CharField('Status', max_length=12, choices=Status.choices, default=Status.PLANNED)
    note = models.TextField('Catatan', blank=True)
    result = models.TextField('Hasil interaksi', blank=True)
    completed_at = models.DateTimeField('Waktu hasil disimpan', null=True, blank=True)
    followup_of = models.ForeignKey('self', on_delete=models.PROTECT, related_name='followups', null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-pk']
        constraints = [models.CheckConstraint(condition=Q(status='PLANNED') | ~Q(result=''), name='done_activity_has_result')]

    def clean(self):
        if self.status == self.Status.DONE and not self.result.strip():
            raise ValidationError({'result': 'Aktivitas selesai wajib memiliki hasil interaksi.'})
        if self.status == self.Status.PLANNED and self.kind == self.Kind.VISIT and not self.scheduled_date:
            raise ValidationError({'scheduled_date': 'Isi tanggal kunjungan.'})
        if self.status == self.Status.PLANNED and self.kind == self.Kind.FOLLOWUP and not self.followup_date:
            raise ValidationError({'followup_date': 'Isi tanggal tindak lanjut.'})


class StockMovement(models.Model):
    class Kind(models.TextChoices):
        RECEIPT = 'RECEIPT', 'Barang masuk'
        ADJUSTMENT = 'ADJUSTMENT', 'Koreksi fisik'
        SHIPMENT = 'SHIPMENT', 'Pengiriman'
        SAMPLE = 'SAMPLE', 'Pengeluaran sampel'

    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='movements')
    batch = models.ForeignKey(StockBatch, on_delete=models.PROTECT, related_name='movements', null=True, blank=True)
    delta = models.BigIntegerField()
    kind = models.CharField(max_length=16, choices=Kind.choices)
    source_ref = models.CharField(max_length=100, unique=True)
    input_quantity = models.PositiveBigIntegerField()
    order = models.ForeignKey('Order', on_delete=models.PROTECT, related_name='movements', null=True, blank=True)
    sample_request = models.ForeignKey('SampleRequest', on_delete=models.PROTECT, related_name='movements', null=True, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='stock_movements')
    reason = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-pk']


class Order(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        CONFIRMED = 'CONFIRMED', 'Dikonfirmasi'
        CANCELLED = 'CANCELLED', 'Dibatalkan'
        SHIPPED = 'SHIPPED', 'Terkirim'

    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='orders')
    sales = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='orders')
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    total_rupiah = models.PositiveBigIntegerField(default=0)
    expected_receipt_date = models.DateField('Estimasi tanggal diterima pelanggan', null=True, blank=True)
    cancel_reason = models.TextField(blank=True)
    # The outlet agreed to receive lots below the minimum shelf life.
    near_expiry_accepted = models.BooleanField('Outlet setuju menerima barang mendekati kedaluwarsa', default=False)
    near_expiry_note = models.TextField('Catatan persetujuan outlet', blank=True)
    near_expiry_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='near_expiry_orders', null=True, blank=True)
    near_expiry_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    shipped_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    confirmed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='confirmed_orders', null=True, blank=True)
    shipped_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='shipped_orders', null=True, blank=True)
    cancelled_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='cancelled_orders', null=True, blank=True)

    class Meta:
        ordering = ['-created_at', '-pk']


class OrderLine(models.Model):
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name='lines')
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='order_lines')
    quantity = models.PositiveBigIntegerField()
    unit_price_rupiah = models.PositiveBigIntegerField()

    class Meta:
        ordering = ['product_id']
        constraints = [models.UniqueConstraint(fields=['order', 'product'], name='unique_order_product'), models.CheckConstraint(condition=Q(quantity__gte=1), name='order_quantity_positive')]

    @property
    def subtotal_rupiah(self):
        return self.quantity * self.unit_price_rupiah


class SampleRequest(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draf'
        SUBMITTED = 'SUBMITTED', 'Diajukan'
        APPROVED = 'APPROVED', 'Disetujui'
        REJECTED = 'REJECTED', 'Ditolak'
        CANCELLED = 'CANCELLED', 'Dibatalkan'

    class FulfillmentStatus(models.TextChoices):
        PENDING = 'PENDING', 'Belum diproses'
        WAITING = 'WAITING', 'Menunggu pengiriman'
        SHIPPED = 'SHIPPED', 'Dikirim'
        RECEIVED = 'RECEIVED', 'Diterima'

    class Outcome(models.TextChoices):
        NOT_FOLLOWED_UP = 'NOT_FOLLOWED_UP', 'Belum ditindaklanjuti'
        EVALUATING = 'EVALUATING', 'Masih mengevaluasi'
        NOT_INTERESTED = 'NOT_INTERESTED', 'Tidak berminat'
        NO_RESPONSE = 'NO_RESPONSE', 'Belum memberikan tanggapan'
        PURCHASED = 'PURCHASED', 'Membeli'

    class Recommendation(models.TextChoices):
        APPROVE = 'APPROVE_SUGGESTED', 'Disarankan disetujui'
        REJECT = 'REJECT_SUGGESTED', 'Disarankan ditolak'
        REVIEW = 'NEEDS_REVIEW', 'Perlu ditinjau'

    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='sample_requests')
    sales = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='sample_requests')
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    fulfillment_status = models.CharField(max_length=12, choices=FulfillmentStatus.choices, default=FulfillmentStatus.PENDING)
    outcome = models.CharField(max_length=20, choices=Outcome.choices, default=Outcome.NOT_FOLLOWED_UP)
    purpose = models.TextField('Tujuan pemberian', blank=True)
    customer_need = models.TextField('Kebutuhan pelanggan', blank=True)
    potential_orders = models.TextField('Potensi pesanan', blank=True)
    business_profile = models.TextField('Profil usaha', blank=True)
    notes = models.TextField('Catatan pendukung', blank=True)
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='decided_sample_requests', null=True, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    decision_note = models.TextField(blank=True)
    recommendation_at_decision = models.CharField(max_length=20, choices=Recommendation.choices, blank=True)
    policy_snapshot = models.JSONField(default=dict, blank=True)
    evidence_snapshot = models.JSONField(default=dict, blank=True)
    shipped_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='shipped_sample_requests', null=True, blank=True)
    shipped_at = models.DateTimeField(null=True, blank=True)
    received_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='received_sample_requests', null=True, blank=True)
    received_at = models.DateTimeField(null=True, blank=True)
    cancelled_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='cancelled_sample_requests', null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancel_reason = models.TextField(blank=True)
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name='sample_requests', null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at', '-pk']

    @property
    def number(self):
        return f'SP-{self.pk:04d}'


class SampleRequestLine(models.Model):
    request = models.ForeignKey(SampleRequest, on_delete=models.PROTECT, related_name='lines')
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='sample_lines')
    quantity = models.PositiveBigIntegerField('Jumlah sampel')

    class Meta:
        ordering = ['product_id']
        constraints = [
            models.UniqueConstraint(fields=['request', 'product'], name='unique_sample_request_product'),
            models.CheckConstraint(condition=Q(quantity__gte=1), name='sample_quantity_positive'),
        ]


class SampleAllocation(models.Model):
    line = models.ForeignKey(SampleRequestLine, on_delete=models.PROTECT, related_name='allocations')
    batch = models.ForeignKey(StockBatch, on_delete=models.PROTECT, related_name='sample_allocations')
    quantity = models.PositiveBigIntegerField('Jumlah dialokasikan')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['line__product_id', 'batch__expiry_date', 'pk']
        constraints = [
            models.UniqueConstraint(fields=['line', 'batch'], name='unique_sample_line_batch'),
            models.CheckConstraint(condition=Q(quantity__gte=1), name='sample_allocation_positive'),
        ]


class SampleFollowUp(models.Model):
    request = models.ForeignKey(SampleRequest, on_delete=models.PROTECT, related_name='followups')
    followup_date = models.DateField('Tanggal tindak lanjut')
    response = models.TextField('Tanggapan pelanggan', blank=True)
    outcome = models.CharField(max_length=20, choices=SampleRequest.Outcome.choices)
    note = models.TextField('Catatan evaluasi', blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='sample_followups')
    activity = models.ForeignKey(Activity, on_delete=models.PROTECT, related_name='sample_followups', null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-pk']


class BatchAllocation(models.Model):
    """Which batch units a confirmed order line is holding."""

    line = models.ForeignKey(OrderLine, on_delete=models.PROTECT, related_name='allocations')
    batch = models.ForeignKey(StockBatch, on_delete=models.PROTECT, related_name='allocations')
    quantity = models.PositiveBigIntegerField('Jumlah dialokasikan')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['line__product_id', 'batch__expiry_date', 'pk']
        constraints = [models.UniqueConstraint(fields=['line', 'batch'], name='unique_line_batch')]


class BatchSwap(models.Model):
    line = models.ForeignKey(OrderLine, on_delete=models.PROTECT, related_name='batch_swaps')
    from_batch = models.ForeignKey(StockBatch, on_delete=models.PROTECT, related_name='swaps_from')
    to_batch = models.ForeignKey(StockBatch, on_delete=models.PROTECT, related_name='swaps_to')
    quantity = models.PositiveBigIntegerField('Jumlah diganti')
    reason = models.TextField('Alasan penggantian')
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='batch_swaps')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-pk']


class ActionDecision(models.Model):
    class Outcome(models.TextChoices):
        DONE = 'DONE', 'Selesai'
        SNOOZED = 'SNOOZED', 'Tunda'
        DISMISSED = 'DISMISSED', 'Tolak dengan alasan'

    key = models.CharField(max_length=200, unique=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='action_decisions')
    product = models.ForeignKey(Product, on_delete=models.PROTECT, null=True, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='action_decisions')
    outcome = models.CharField(max_length=12, choices=Outcome.choices)
    note = models.TextField(blank=True)
    next_date = models.DateField(null=True, blank=True)
    order = models.ForeignKey(Order, on_delete=models.PROTECT, null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)


class SalesTarget(models.Model):
    sales = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='targets')
    month = models.DateField()
    target_rupiah = models.PositiveBigIntegerField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['sales', 'month'], name='unique_sales_month_target'), models.CheckConstraint(condition=Q(month__day=1), name='target_first_day_of_month')]


class ConsignmentStock(models.Model):
    """Consignment ('titip jual') stock balance currently placed at a customer/pharmacy."""

    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='consignment_stocks')
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='consignment_stocks')
    quantity_on_display = models.PositiveIntegerField('Stok di apotek', default=0)
    total_placed = models.PositiveBigIntegerField('Total dititipkan', default=0)
    total_sold = models.PositiveBigIntegerField('Total terjual di apotek', default=0)
    total_returned = models.PositiveBigIntegerField('Total ditarik kembali', default=0)
    nearest_expiry_date = models.DateField('Tanggal kedaluwarsa terdekat di apotek', null=True, blank=True)
    last_checked_date = models.DateField('Tanggal cek terakhir', null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['customer__code', 'product__sku']
        constraints = [
            models.UniqueConstraint(fields=['customer', 'product'], name='unique_customer_product_consignment'),
        ]


class ConsignmentVisitEntry(models.Model):
    """Per-visit consignment check: sold units, remaining stock on shelf, top-up, or return."""

    class BillingStatus(models.TextChoices):
        NOT_BILLED = 'NOT_BILLED', 'Belum ditagih (laku ≤ 2 item)'
        BILLED_PAID = 'BILLED_PAID', 'Ditagih & dibayar (> 2 item)'
        DEFERRED = 'DEFERRED', 'Penagihan tunda (petugas penagihan)'

    class ReturnReason(models.TextChoices):
        NONE = 'NONE', 'Tidak ada penarikan'
        NEAR_EXPIRY = 'NEAR_EXPIRY', 'Tarik ≤ 6 bulan sebelum kedaluwarsa (tukar baru)'
        DAMAGED = 'DAMAGED', 'Tarik karena rusak (rework)'
        SLOW_MOVING = 'SLOW_MOVING', 'Tarik karena kurang laku'

    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='consignment_entries')
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='consignment_entries')
    sales = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='consignment_entries')
    activity = models.ForeignKey(Activity, on_delete=models.PROTECT, related_name='consignment_entries', null=True, blank=True)
    visit_date = models.DateField('Tanggal kunjungan')
    previous_stock = models.PositiveIntegerField('Stok awal di apotek', default=0)
    sold_quantity = models.PositiveIntegerField('Jumlah laku terjual', default=0)
    remaining_stock = models.PositiveIntegerField('Sisa stok fisik di apotek', default=0)
    added_quantity = models.PositiveIntegerField('Tambahan titipan baru', default=0)
    returned_quantity = models.PositiveIntegerField('Jumlah ditarik kembali', default=0)
    closing_stock = models.PositiveIntegerField('Stok akhir di apotek', default=0)
    return_reason = models.CharField('Alasan penarikan', max_length=20, choices=ReturnReason.choices, default=ReturnReason.NONE)
    nearest_expiry_date = models.DateField('Kedaluwarsa terdekat stok di apotek', null=True, blank=True)
    billing_status = models.CharField('Status penagihan', max_length=20, choices=BillingStatus.choices, default=BillingStatus.NOT_BILLED)
    gross_rupiah = models.PositiveBigIntegerField('Nilai kotor terjual (Rp)', default=0)
    discount_percent = models.PositiveSmallIntegerField('Potongan harga (%)', default=16)
    net_billed_rupiah = models.PositiveBigIntegerField('Nilai tagihan bersih setelah diskon (Rp)', default=0)
    physical_stamp_verified = models.BooleanField('Cap basah & tanda tangan Form Kunjungan fisik lengkap', default=True)
    note = models.TextField('Catatan kunjungan titip jual', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-visit_date', '-created_at', '-pk']


class OutletReturn(models.Model):
    """Only new, physically collected returns need a warehouse receipt."""

    entry = models.OneToOneField(ConsignmentVisitEntry, on_delete=models.PROTECT, related_name='pickup')
    receipt = models.OneToOneField(StockMovement, null=True, blank=True, on_delete=models.PROTECT)


class Replenishment(models.Model):
    class State(models.TextChoices):
        REQUESTED = 'REQUESTED', 'Diminta'
        READY = 'READY', 'Disiapkan'
        CARRIED = 'CARRIED', 'Dibawa Sales'
        RECEIVED = 'RECEIVED', 'Diterima apotek'
        CANCELLED = 'CANCELLED', 'Dibatalkan'
        RETURNED = 'RETURNED', 'Kembali ke Gudang · ditahan'

    activity = models.ForeignKey(Activity, on_delete=models.PROTECT, related_name='replenishments')
    product = models.ForeignKey(Product, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField()
    due = models.DateField()
    state = models.CharField(max_length=12, choices=State.choices, default=State.REQUESTED)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['activity', 'product'], name='one_request_per_visit_product'),
            models.CheckConstraint(condition=Q(quantity__gt=0), name='positive_request'),
        ]


class ReplenishmentLot(models.Model):
    request = models.ForeignKey(Replenishment, on_delete=models.PROTECT, related_name='lots')
    batch = models.ForeignKey(StockBatch, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField()


class ReplenishmentEvent(models.Model):
    request = models.ForeignKey(Replenishment, on_delete=models.PROTECT, related_name='events')
    state = models.CharField(max_length=12, choices=Replenishment.State.choices)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)


class ConsignmentPayment(models.Model):
    bill = models.ForeignKey(ConsignmentVisitEntry, on_delete=models.PROTECT, related_name='payments')
    activity = models.ForeignKey(Activity, on_delete=models.PROTECT, related_name='payments')
    amount = models.PositiveBigIntegerField()
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['activity', 'bill'], name='one_payment_per_activity_bill'),
            models.CheckConstraint(condition=Q(amount__gt=0), name='positive_payment'),
        ]


class ProductCarryDirective(models.Model):
    """Manager instruction for sales on whether to stop carrying or prioritize a product."""

    class Directive(models.TextChoices):
        STOP = 'STOP', 'Jangan dibawa (kurang laku)'
        PRIORITY = 'PRIORITY', 'Prioritaskan bawa (laku keras)'
        REDUCE = 'REDUCE', 'Kurangi bawaan'

    product = models.OneToOneField(Product, on_delete=models.CASCADE, related_name='carry_directive')
    directive = models.CharField('Arahan manajer', max_length=16, choices=Directive.choices)
    substitute_product = models.ForeignKey(
        Product, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='substitute_directives', verbose_name='Produk pengganti yang dibawa',
    )
    reason = models.TextField('Instruksi untuk sales', blank=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='updated_carry_directives')
    updated_at = models.DateTimeField(auto_now=True)


class RawMaterial(models.Model):
    """Raw material / primary ingredient with early-warning threshold tied to fast-moving products."""

    code = models.CharField('Kode bahan baku', max_length=40, unique=True)
    name = models.CharField('Nama bahan pokok / baku', max_length=160)
    unit = models.CharField('Satuan', max_length=30, default='kg')
    on_hand = models.PositiveBigIntegerField('Stok tersedia', default=0)
    min_threshold = models.PositiveBigIntegerField('Batas minimum standar', default=100)
    fast_moving_threshold = models.PositiveBigIntegerField('Target stok saat produk laku keras', default=1000)
    products = models.ManyToManyField(Product, related_name='raw_materials', blank=True, verbose_name='Produk jadi terkait')
    note = models.TextField('Catatan pasokan', blank=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='updated_raw_materials', null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['code']



class CompanyReport(models.Model):
    """Private source document for a historical company reporting period."""

    period = models.DateField(db_index=True)
    path = models.CharField(max_length=350)
    checksum = models.CharField(max_length=64)
    content = models.BinaryField()
    imported_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['path']
        constraints = [models.UniqueConstraint(fields=['period', 'path'], name='unique_company_report_path')]


class CompanyReportRow(models.Model):
    class Kind(models.TextChoices):
        SALES = 'sales', 'Penjualan produk'
        VISITS = 'visits', 'Kunjungan'
        OUTLET = 'outlet_sales', 'Rekap per outlet'
        STOCK = 'stock', 'Stok outlet'
        LEDGER = 'ledger', 'Catatan setor'
        NOTES = 'notes', 'Catatan mitra'

    report = models.ForeignKey(CompanyReport, on_delete=models.CASCADE, related_name='rows')
    catalog_product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True, related_name='company_report_rows')
    visited_customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True, related_name='company_visit_rows')
    kind = models.CharField(max_length=20, choices=Kind.choices, db_index=True)
    page = models.PositiveIntegerField()
    source_row = models.CharField(max_length=48)
    sales = models.CharField(max_length=120, blank=True)
    outlet = models.CharField(max_length=280, blank=True)
    product = models.CharField(max_length=280, blank=True)
    region = models.CharField(max_length=100, blank=True)
    observed_date = models.DateField(null=True, blank=True)
    quantity = models.PositiveBigIntegerField(null=True, blank=True)
    returned = models.PositiveBigIntegerField(null=True, blank=True)
    sold = models.PositiveBigIntegerField(null=True, blank=True)
    details = models.JSONField(default=dict)
    issue = models.CharField(max_length=400, blank=True)

    class Meta:
        ordering = ['report_id', 'page', 'id']
        indexes = [models.Index(fields=['kind', 'sales', 'region'], name='company_row_filters')]
        constraints = [models.UniqueConstraint(fields=['report', 'page', 'source_row', 'kind'], name='unique_company_report_row')]


class ClientSubmission(models.Model):
    """One write sent with a client-generated key, so a retry never runs twice."""

    key = models.CharField(max_length=64, unique=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='client_submissions')
    path = models.CharField(max_length=300)
    ok = models.BooleanField(null=True)
    message = models.TextField(blank=True)
    result_url = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']


class AssistantPolicy(models.Model):
    """One company-wide row: how much Tanya OneFlow may be used, and what a token costs."""

    daily_per_user = models.PositiveIntegerField('Batas pertanyaan per pengguna per hari', default=40)
    monthly_company = models.PositiveIntegerField('Batas pertanyaan perusahaan per bulan', default=3000)
    input_price_rupiah = models.PositiveIntegerField('Harga 1 juta token masukan (Rp)', null=True, blank=True)
    output_price_rupiah = models.PositiveIntegerField('Harga 1 juta token keluaran (Rp)', null=True, blank=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='updated_assistant_policies', null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)


class AssistantUsage(models.Model):
    """Tanya OneFlow use by one person on one day."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='assistant_usage')
    day = models.DateField()
    questions = models.PositiveIntegerField(default=0)
    from_cache = models.PositiveIntegerField(default=0)
    input_tokens = models.PositiveBigIntegerField(default=0)
    output_tokens = models.PositiveBigIntegerField(default=0)

    class Meta:
        ordering = ['-day', 'user_id']
        constraints = [models.UniqueConstraint(fields=['user', 'day'], name='unique_assistant_usage_day')]
