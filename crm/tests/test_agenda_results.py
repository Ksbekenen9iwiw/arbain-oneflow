from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from crm.models import (
    Activity, ConsignmentPayment, ConsignmentStock, OutletReturn, ProductCarryDirective, Replenishment, StockBatch,
)
from crm.services.consignment_pharmacy import pharmacy_consignment_overview
from crm.tests.factories import make_customer, make_product, make_user


class AgendaResultsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.sales = make_user('nadia', 'SALES')
        cls.other = make_user('rafi', 'SALES')
        cls.warehouse = make_user('gudang', 'WAREHOUSE')
        cls.manager = make_user('arif', 'MANAGER')
        cls.customer = make_customer(cls.sales)
        cls.today = timezone.localdate()
        cls.product = make_product(on_hand=10)
        cls.second = make_product('TEH')
        for product in [cls.product, cls.second]:
            ConsignmentStock.objects.create(product=product, customer=cls.customer, total_placed=10, quantity_on_display=10)
        cls.activity = Activity.objects.create(sales=cls.sales, customer=cls.customer, scheduled_date=cls.today)
        cls.url = f'/activities/{cls.activity.pk}/complete/'

    def setUp(self):
        self.client.force_login(self.sales)
        self.client.defaults['HTTP_X_ONEFLOW_PAGE'] = '1'
        self.key = self.product.pk

    def get_data(self, path):
        return self.client.get(path).json()['data']

    def snapshot(self, path):
        fields = self.get_data(path)['form']['fields']
        self.assertNotIn('stage', [f['key'] for f in fields])
        return next(f['value'] for f in fields if f['key'] == 'snapshot')

    def record(self, **overrides):
        data = {'snapshot': self.snapshot(self.url), 'stamp': 'on', 'billing': 'DEFERRED',
                f'left_{self.key}': '4', f'sold_{self.key}': '6', f'need_{self.key}': '4',
                'delivery_date': self.today, 'collection_date': self.today}
        data.update(overrides)
        response = self.client.post(self.url, data)
        self.assertEqual(response.status_code, 302, response.content[:400])
        self.assertEqual(self.client.post(self.url, data).status_code, 302)
        return Replenishment.objects.get()

    def step(self, row, action, status=302):
        response = self.client.post(f'/replenishment/{row.pk}/{action}/')
        self.assertEqual(response.status_code, status, response.content[:400])

    def balances(self, shelf, physical, reserved):
        self.product.balance.refresh_from_db()
        stock = self.customer.consignment_stocks.get(product=self.product)
        self.assertEqual((stock.quantity_on_display, self.product.balance.on_hand, self.product.balance.reserved),
                         (shelf, physical, reserved))

    def test_multi_product_handover_and_receipt_only_once(self):
        self.assertEqual(self.get_data('/')['agenda'][0]['action_label'], 'Cek rak')
        row = self.record(**{f'left_{self.second.pk}': 10, f'sold_{self.second.pk}': 0})
        self.assertEqual(self.activity.consignment_entries.count(), 2)
        self.balances(4, 10, 0)
        self.step(row, 'prepare', 403)
        self.client.force_login(self.warehouse)
        self.assertEqual(self.get_data('/')['replenishments'][0]['state'], 'REQUESTED')
        self.step(row, 'handover', 409)
        self.step(row, 'prepare')
        self.balances(4, 10, 4)
        self.step(row, 'handover')
        self.step(row, 'handover', 409)
        self.balances(4, 6, 0)
        self.client.force_login(self.other)
        self.assertFalse(self.get_data('/')['replenishments'])
        self.step(row, 'receive', 404)
        self.client.force_login(self.sales)
        self.assertEqual(self.get_data('/')['replenishments'][0]['state'], 'CARRIED')
        self.step(row, 'receive')
        self.step(row, 'receive', 409)
        self.balances(8, 6, 0)
        self.assertEqual(row.events.count(), 4)
        self.client.force_login(self.manager)
        self.assertEqual(self.get_data('/')['replenishments'][0]['state'], 'RECEIVED')

    def test_skip_unchecked_and_partial_collection(self):
        self.record()
        bill = self.activity.consignment_entries.get()
        self.assertEqual(bill.net_billed_rupiah, 252000)
        self.assertIsNone(self.second.consignment_stocks.get().last_checked_date)
        for amount, expected in [(52000, 200000), (200000, 0)]:
            task = Activity.objects.get(purpose='PAYMENT', status='PLANNED')
            url = f'/activities/{task.pk}/complete/'
            data = {'snapshot': self.snapshot(url), f'pay_{bill.pk}': amount, 'followup_date': self.today}
            for _ in range(2):
                self.assertEqual(self.client.post(url, data).status_code, 302)
            for detail in (True, False):
                outlet = pharmacy_consignment_overview(self.manager, detail=detail)[0]
                self.assertEqual(outlet['deferred_billing_rupiah'], expected)
        self.assertEqual(ConsignmentPayment.objects.count(), 2)
        self.assertFalse(Activity.objects.filter(purpose='PAYMENT', status='PLANNED').exists())

    def test_stale_snapshot_and_unscoped_input_cannot_close_a_visit(self):
        snapshot = self.snapshot(self.url)
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(self.url).status_code, 404)
        self.client.force_login(self.sales)
        self.assertEqual(self.client.post(self.url, {'result': 'done', 'stage': 'WON'}).status_code, 400)
        self.product.consignment_stocks.update(quantity_on_display=4)
        data = {'snapshot': snapshot, f'left_{self.key}': 4, f'sold_{self.key}': 0, 'stamp': 'on'}
        self.assertEqual(self.client.post(self.url, data).status_code, 400)
        self.assertFalse(self.activity.consignment_entries.exists())
        self.assertTrue(Activity.objects.filter(status='PLANNED').exists())

    def test_insufficient_eligible_stock_rolls_back_and_stop_releases_reservations(self):
        row = self.record()
        self.client.force_login(self.warehouse)
        for code, days, qty in [('expired', -1, 2), ('near', 7, 2), ('valid', 365, 2), ('held', 400, 4)]:
            StockBatch.objects.create(product=self.product, code=code, expiry_date=self.today + timedelta(days=days),
                                      status='HELD' if code == 'held' else 'ACTIVE', on_hand=qty)
        self.step(row, 'prepare', 409)
        self.assertFalse(row.lots.exists())
        self.assertFalse(StockBatch.objects.filter(reserved__gt=0).exists())
        StockBatch.objects.filter(code='held').update(status='ACTIVE')
        self.step(row, 'prepare')
        self.assertEqual(set(row.lots.values_list('batch__code', 'quantity')), {('valid', 2), ('held', 2)})
        ProductCarryDirective.objects.create(product=self.product, directive='STOP', updated_by=self.manager)
        self.step(row, 'handover', 409)
        self.step(row, 'release')
        self.balances(4, 10, 0)

    def test_failed_delivery_is_returned_to_quarantine(self):
        row = self.record()
        self.client.force_login(self.warehouse)
        for action in ('prepare', 'handover', 'return'):
            self.step(row, action)
        self.balances(4, 10, 0)
        self.assertEqual(self.product.batches.get(status='HELD').on_hand, 4)
        self.client.force_login(self.sales)
        self.step(row, 'receive', 409)

    def test_first_placement_from_profile_requires_handover_too(self):
        first = make_customer(self.sales, 'NEW')
        path = f'/customers/{first.pk}/consignment/'
        data = dict(customer_id=first.pk, product_id=self.key, remaining_stock=0, sold_quantity=0,
                    returned_quantity=0, visit_date=self.today, delivery_date=self.today)
        self.assertEqual(self.client.post(path, dict(data, added_quantity=4)).status_code, 400)
        self.assertEqual(self.client.post(path, dict(data, requested_quantity=4)).status_code, 302)
        row = Replenishment.objects.get()
        self.client.force_login(self.warehouse)
        self.step(row, 'prepare')
        self.step(row, 'handover')
        self.assertFalse(first.consignment_stocks.exists())
        self.client.force_login(self.sales)
        self.step(row, 'receive')
        self.assertEqual(first.consignment_stocks.get().quantity_on_display, 4)
        self.assertIsNone(first.consignment_stocks.get().last_checked_date)

    def test_old_prospect_is_now_first_placement_without_generic_completion(self):
        outlet = make_customer(self.sales, 'NEW')
        task = Activity.objects.create(customer=outlet, sales=self.sales, purpose='PROSPECT')
        path = f'/activities/{task.pk}/complete/'
        data = self.get_data(path)
        self.assertEqual(data['task'], 'FIRST')
        keys = {f['key'] for f in data['form']['fields']}
        self.assertFalse(keys.intersection({'stage', 'result', 'stamp', 'billing', f'sold_{self.key}'}))
        self.assertEqual(self.client.post(path, {'result': 'done', 'stage': 'WON'}).status_code, 400)
        payload = {'snapshot': self.snapshot(path), f'need_{self.key}': 4, 'delivery_date': self.today}
        self.assertEqual(self.client.post(path, payload).status_code, 302)
        self.assertEqual(Replenishment.objects.get(activity=task).quantity, 4)
        self.assertFalse(outlet.consignment_stocks.exists())
        self.assertFalse(task.consignment_entries.exists())

    def test_profile_uses_existing_visit_and_never_exposes_stage(self):
        path = f'/customers/{self.customer.pk}/'
        self.activity.purpose = 'PROSPECT'
        self.activity.save()
        self.assertTrue(self.client.get(path + 'visit/').url.startswith(self.url))
        data = self.get_data(path)
        self.assertEqual(data['next_actions'][0]['label'], 'Cek rak')
        self.assertNotIn('stage', data['open_activities'][0])
        fields = {f['key']: f for f in self.get_data(path + 'activities/new/')['form']['fields']}
        self.assertNotIn('stage', fields)
        self.assertNotIn('PROSPECT', [c['value'] for c in fields['purpose']['choices']])
        self.assertEqual(self.get_data(self.url)['task'], 'SHELF')

    def test_unscheduled_visit_is_created_only_on_valid_submit(self):
        outlet = make_customer(self.sales, 'NEW')
        path = f'/customers/{outlet.pk}/visit/'
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(path).status_code, 404)
        self.client.force_login(self.sales)
        payload = {'snapshot': self.snapshot(path), f'need_{self.key}': 3}
        self.assertEqual(self.client.post(path, payload).status_code, 400)
        self.assertFalse(outlet.activities.exists())
        payload['delivery_date'] = self.today
        self.assertEqual(self.client.post(path, payload).status_code, 302)
        self.assertEqual(self.client.post(path, payload).status_code, 400)
        self.assertEqual(outlet.activities.get().status, 'DONE')
        self.assertEqual(Replenishment.objects.get().quantity, 3)

    def test_check_without_request(self):
        data = {'snapshot': self.snapshot(self.url), 'stamp': 'on', f'left_{self.key}': 10, f'sold_{self.key}': 0}
        self.assertEqual(self.client.post(self.url, data).status_code, 302)
        self.assertFalse(Replenishment.objects.exists())
        self.balances(10, 10, 0)

    def test_expiry_groups_outlets_and_reuses_shelf_agendas_only(self):
        deadline = self.today + timedelta(days=180)
        self.customer.consignment_stocks.filter(product=self.product).update(nearest_expiry_date=deadline + timedelta(days=1))
        self.customer.consignment_stocks.filter(product=self.second).update(nearest_expiry_date=deadline)
        task, = self.get_data('/')['expiry_tasks']
        self.assertEqual(task['visit_id'], str(self.activity.pk))
        self.assertEqual([r['name'] for r in task['items']], [self.second.name])
        first = self.get_data(self.url)['rows'][0]
        self.assertTrue(first['urgent'])
        self.assertEqual(first['id'], str(self.second.pk))
        self.activity.purpose = 'PAYMENT'
        self.activity.save()
        self.customer.consignment_stocks.filter(product=self.product).update(nearest_expiry_date=self.today - timedelta(days=1))
        task, = self.get_data('/')['expiry_tasks']
        self.assertEqual(task['visit_id'], '')
        self.assertEqual(len(task['items']), 2)
        self.assertTrue(task['items'][0]['expired'])
        self.assertEqual(self.customer.activities.count(), 1)
        self.client.force_login(self.other)
        self.assertEqual(self.get_data('/')['expiry_tasks'], [])
        self.client.force_login(self.manager)
        self.assertFalse(self.get_data(f'/?sales={self.other.pk}')['expiry_tasks'])
        self.assertEqual(self.get_data('/')['expiry_tasks'][0]['sales'], self.sales.username)
        self.customer.consignment_stocks.update(quantity_on_display=0)
        self.assertFalse(self.get_data('/')['expiry_tasks'])

    def test_expiry_schedule_creates_a_shelf_visit_without_replacing_payment(self):
        self.activity.purpose = 'PAYMENT'
        self.activity.save()
        self.customer.consignment_stocks.update(nearest_expiry_date=self.today)
        path = f'/customers/{self.customer.pk}/activities/new/?intent=expiry'
        fields = {f['key']: f['value'] for f in self.get_data(path)['form']['fields']}
        self.assertEqual(fields['purpose'], 'SHELF')
        self.assertEqual(fields['kind'], 'VISIT')
        self.assertIn('kedaluwarsa', fields['note'])
        fields['scheduled_date'] = self.today + timedelta(days=1)
        self.assertEqual(self.client.post(path, fields).status_code, 302)
        visit = self.customer.activities.get(purpose='SHELF')
        self.assertEqual(self.get_data('/')['expiry_tasks'][0]['visit_id'], str(visit.pk))
        self.assertEqual(self.customer.activities.filter(status='PLANNED').count(), 2)

    def test_partial_expiry_pickup_stays_in_transit_until_warehouse_receipt(self):
        self.customer.consignment_stocks.filter(product=self.product).update(nearest_expiry_date=self.today)
        later = self.today + timedelta(days=240)
        data = {'snapshot': self.snapshot(self.url), 'stamp': 'on', f'left_{self.key}': 10, f'sold_{self.key}': 0,
                f'back_{self.key}': 2, f'reason_{self.key}': 'NEAR_EXPIRY', f'expiry_{self.key}': later}
        self.assertEqual(self.client.post(self.url, data).status_code, 400)
        self.assertFalse(OutletReturn.objects.exists())
        data['picked_up'] = 'on'
        for _ in range(2):
            self.assertEqual(self.client.post(self.url, data).status_code, 302)
        self.balances(8, 10, 0)
        pickup = OutletReturn.objects.get()
        self.assertEqual(pickup.entry.nearest_expiry_date, later)
        self.assertEqual(pickup.entry.net_billed_rupiah, 0)
        path = f'/outlet-returns/{pickup.pk}/receive/'
        self.assertFalse(self.get_data('/')['expiry_tasks'])
        self.assertEqual(self.client.post(path).status_code, 403)
        self.client.force_login(self.other)
        self.assertFalse(self.get_data('/')['outlet_returns'])
        self.client.force_login(self.manager)
        self.assertFalse(self.get_data(f'/?sales={self.other.pk}')['outlet_returns'])
        self.assertEqual(self.get_data('/')['outlet_returns'][0]['quantity'], '2')
        self.assertEqual(self.client.post(path).status_code, 403)
        self.client.force_login(self.warehouse)
        self.assertEqual(self.get_data('/')['outlet_returns'][0]['sales'], self.sales.username)
        self.assertEqual(self.client.post(path).status_code, 302)
        self.assertEqual(self.client.post(path).status_code, 409)
        self.balances(8, 12, 0)
        pickup.refresh_from_db()
        self.assertEqual(pickup.receipt.actor, self.warehouse)
        self.assertEqual(pickup.receipt.batch.status, 'HELD')
        self.assertIsNone(pickup.receipt.batch.expiry_date)
        self.assertFalse(self.get_data('/')['outlet_returns'])
        self.client.force_login(self.manager)
        self.assertFalse(self.get_data('/')['outlet_returns'])

    def test_profile_check_and_payment_share_the_operational_forms(self):
        self.activity.scheduled_date = self.today + timedelta(days=2)
        self.activity.save()
        path = f'/customers/{self.customer.pk}/visit/'
        data = {'snapshot': self.snapshot(path), 'stamp': 'on', 'billing': 'DEFERRED',
                f'left_{self.key}': '4', f'sold_{self.key}': '6', 'collection_date': self.today}
        self.assertEqual(self.client.post(path, data).status_code, 302)
        self.balances(4, 10, 0)
        self.assertEqual(self.client.post(path, data).status_code, 400)
        bill = self.customer.consignment_entries.get()
        self.assertNotEqual(bill.activity_id, self.activity.pk)
        self.assertEqual(self.customer.activities.get(pk=self.activity.pk).status, 'PLANNED')
        payment = self.customer.activities.get(purpose='PAYMENT')
        self.assertTrue(self.client.get(path + '?task=payment').url.startswith(f'/activities/{payment.pk}/complete/'))
        payment.followup_date = self.today + timedelta(days=2)
        payment.save()
        path += '?task=payment'
        payload = {'snapshot': self.snapshot(path), f'pay_{bill.pk}': bill.net_billed_rupiah}
        self.assertEqual(self.client.post(path, payload).status_code, 302)
        self.assertEqual(ConsignmentPayment.objects.get().amount, bill.net_billed_rupiah)
