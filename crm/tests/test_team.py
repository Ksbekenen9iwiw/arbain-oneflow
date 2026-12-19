import gzip
import json

from django.contrib.auth.models import User
from django.test import TestCase

from crm.tests.factories import make_customer, make_user


class TeamTests(TestCase):
    def setUp(self):
        self.manager, self.sales = make_user('manager', 'MANAGER'), make_user('sales', 'SALES')
        make_customer(self.sales)

    def team(self):
        return self.client.get('/team/', HTTP_X_ONEFLOW_PAGE='1').json()['data']

    def test_only_the_manager_manages_people(self):
        self.client.force_login(self.sales)
        for url in ('/team/', '/team/add/', '/team/backup/'):
            self.assertEqual(self.client.get(url).status_code, 403)
        self.assertEqual(self.client.post(f'/team/{self.manager.pk}/reset/').status_code, 403)
        self.assertEqual(self.client.post(f'/team/{self.manager.pk}/active/').status_code, 403)
        self.assertTrue(User.objects.get(pk=self.manager.pk).is_active)

    def test_add_person_shows_password_once(self):
        self.client.force_login(self.manager)
        self.assertEqual(self.client.post('/team/add/', {'full_name': 'Endri', 'username': 'Sales', 'role': 'SALES'}).status_code, 400)
        self.assertEqual(self.client.post('/team/add/', {'full_name': ' Endri  Saputra ', 'username': 'Endri', 'role': 'WAREHOUSE'}).status_code, 302)
        secret = self.team()['secret']
        self.assertEqual((secret['username'], secret['name'], secret['created']), ('endri', 'Endri Saputra', True))
        self.assertIsNone(self.team()['secret'])
        self.client.logout()
        self.assertTrue(self.client.login(username='endri', password=secret['password']))
        self.assertEqual(self.client.get('/', HTTP_X_ONEFLOW_PAGE='1').status_code, 200)

    def test_reset_and_change_password(self):
        self.client.force_login(self.manager)
        self.client.post(f'/team/{self.sales.pk}/reset/')
        password = self.team()['secret']['password']
        self.client.logout()
        self.assertFalse(self.client.login(username='sales', password='test-password-123'))
        self.assertTrue(self.client.login(username='sales', password=password))
        changed = self.client.post('/account/password/', {'old_password': password, 'new_password1': 'kunci-baru-881', 'new_password2': 'kunci-baru-881'})
        self.assertEqual(changed.status_code, 302)
        # The person stays signed in on this device after changing it.
        self.assertEqual(self.client.get('/', HTTP_X_ONEFLOW_PAGE='1').status_code, 200)
        self.client.logout()
        self.assertTrue(self.client.login(username='sales', password='kunci-baru-881'))

    def test_deactivate_closes_access_and_keeps_data(self):
        self.client.force_login(self.manager)
        self.client.post(f'/team/{self.manager.pk}/active/')
        self.assertTrue(User.objects.get(pk=self.manager.pk).is_active)
        self.client.post(f'/team/{self.sales.pk}/active/')
        self.assertFalse(User.objects.get(pk=self.sales.pk).is_active)
        other = self.client_class()
        self.assertFalse(other.login(username='sales', password='test-password-123'))
        self.client.post(f'/team/{self.sales.pk}/active/')
        self.assertTrue(other.login(username='sales', password='test-password-123'))

    def test_backup_has_data_without_passwords(self):
        self.client.force_login(self.manager)
        response = self.client.get('/team/backup/')
        self.assertIn('oneflow-cadangan-', response['Content-Disposition'])
        records = json.loads(gzip.decompress(response.content))
        users = [r for r in records if r['model'] == 'auth.user']
        self.assertEqual({u['fields']['password'] for u in users}, {''})
        self.assertTrue(any(r['model'] == 'crm.customer' for r in records))
        self.assertNotIn('pbkdf2', gzip.decompress(response.content).decode())

    def test_health_check_needs_no_login(self):
        self.assertEqual(self.client.get('/healthz/').json(), {'ok': True})

    def test_design_system_needs_no_login_and_its_files_exist(self):
        import re
        from django.contrib.staticfiles import finders
        response = self.client.get('/design-system/')
        self.assertContains(response, 'OneFlow Design System')
        html = response.content.decode()
        self.assertIn('id="design-system-root"', html)
        self.assertNotIn('id="oneflow-page"', html)
        files = set(re.findall(r'/static/(crm/[^"]+)', html))
        self.assertTrue(any(re.search(r'react/assets/main-.+[.]js$', f) for f in files), files)
        self.assertEqual([f for f in files if not finders.find(f)], [])
        self.assertIsNone(finders.find('crm/design-system/components.css'))
        self.assertRedirects(self.client.get('/design-system'), '/design-system/')

    def test_every_page_has_the_favicon(self):
        from django.contrib.staticfiles import finders
        icon = 'crm/design-system/logo/oneflow-ikon-aplikasi.svg'
        link = f'<link rel="icon" href="/static/{icon}"'
        self.assertTrue(finders.find(icon))
        self.assertContains(self.client.get('/login/'), link)
        self.assertContains(self.client.get('/design-system/'), link)
        self.client.force_login(self.sales)
        self.assertContains(self.client.get('/'), link)
        self.assertContains(self.client.get('/team/'), link, status_code=403)
        self.assertContains(self.client.get('/tidak-ada/'), link, status_code=404)
        self.assertRedirects(self.client.get('/favicon.ico'), f'/static/{icon}', fetch_redirect_response=False)

    def test_first_manager_comes_from_server_settings(self):
        import os
        from unittest import mock
        from django.core.management import call_command
        env = {'ONEFLOW_ADMIN_USERNAME': 'Pemilik', 'ONEFLOW_ADMIN_PASSWORD': 'kunci-awal-552'}
        with mock.patch.dict(os.environ, env):
            call_command('ensure_manager')
            self.assertFalse(User.objects.filter(username='pemilik').exists())
            User.objects.filter(pk=self.manager.pk).update(is_active=False)
            call_command('ensure_manager')
            call_command('ensure_manager')
        self.assertTrue(self.client.login(username='pemilik', password='kunci-awal-552'))
        self.assertEqual(self.client.get('/team/').status_code, 200)

    def test_add_person_handles_concurrent_username_integrity_error(self):
        from unittest import mock
        from django.db import IntegrityError
        self.client.force_login(self.manager)
        with mock.patch('crm.views.team.User.objects.create_user', side_effect=IntegrityError('duplicate')):
            response = self.client.post('/team/add/', {'full_name': 'Budi', 'username': 'budi', 'role': 'SALES'}, HTTP_X_ONEFLOW_PAGE='1')
        self.assertEqual(response.status_code, 400)
        errors = response.json()['data']['form']['fields']
        username_field = next(field for field in errors if field['name'] == 'username')
        self.assertIn('Nama pengguna ini sudah dipakai.', username_field['errors'])

    def test_service_worker_skips_team_and_account_routes(self):
        import re
        response = self.client.get('/sw.js')
        self.assertEqual(response.status_code, 200)
        match = re.search(r'const SKIP = /([^;]+);', response.content.decode())
        self.assertIsNotNone(match)
        pattern = re.compile(match.group(1).rsplit('/', 1)[0])
        for path in ('/team/', '/team/add/', '/team/backup/', '/account/password/', '/login/', '/logout/'):
            self.assertIsNotNone(pattern.search(path), path)
        self.assertIsNone(pattern.search('/orders/'))
        self.assertIsNone(pattern.search('/customers/'))

    def test_team_and_backup_set_no_store_header(self):
        self.client.force_login(self.manager)
        self.assertEqual(self.client.get('/team/')['Cache-Control'], 'no-store')
        self.assertEqual(self.client.get('/team/backup/')['Cache-Control'], 'no-store')

    def test_deactivate_uses_postgres_safe_row_lock_and_rejects_non_member(self):
        from unittest import mock
        from django.db.models import QuerySet
        self.client.force_login(self.manager)
        outsider = User.objects.create_user('outsider', password='test-password-123')
        self.assertEqual(self.client.post(f'/team/{outsider.pk}/active/').status_code, 404)
        self.assertTrue(User.objects.get(pk=outsider.pk).is_active)

        seen = []
        original = QuerySet.select_for_update
        def spy(qs, *args, **kwargs):
            sql = str(qs.query)
            seen.append((qs.query.distinct, ' JOIN ' in sql.upper(), qs.model))
            return original(qs, *args, **kwargs)
        with mock.patch.object(QuerySet, 'select_for_update', spy):
            response = self.client.post(f'/team/{self.sales.pk}/active/')
        self.assertEqual(response.status_code, 302)
        self.assertEqual(seen, [(False, False, User)])
        self.assertFalse(User.objects.get(pk=self.sales.pk).is_active)
