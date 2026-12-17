"""PostGIS integration tests for FR7 and FR11 report flow."""
import json
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.contrib.gis.geos import Point, Polygon
from django.test import Client, TestCase
from django.urls import reverse

from .models import AdministrativeArea, GreenSpace, GreenSpaceCategory, PlanningReport
from .report_contract import REPORT_TYPE, SECTIONS


class ReportFlowTests(TestCase):
    """Uses disposable database records; no project CSV records are changed."""

    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.author = user_model.objects.create_user(
            username='report_author', email='report.author@example.test', is_staff=True,
            password='Test-only-Password-492!',
        )
        cls.viewer = user_model.objects.create_user(
            username='report_viewer', email='report.viewer@example.test', is_staff=True,
            password='Test-only-Password-492!',
        )
        permissions = Permission.objects.filter(
            content_type__app_label='greenspaces',
            codename__in=('view_planningreport', 'add_planningreport'),
        )
        cls.author.user_permissions.set(permissions)
        cls.viewer.user_permissions.add(Permission.objects.get(
            content_type__app_label='greenspaces', codename='view_planningreport',
        ))
        cls.district = AdministrativeArea.objects.create(
            area_name='Petaling', area_type='District',
            geometry=Polygon(((101.4, 3), (101.8, 3), (101.8, 3.3), (101.4, 3.3), (101.4, 3)), srid=4326),
        )
        cls.category = GreenSpaceCategory.objects.create(category_name='TEST public park')
        cls.park = GreenSpace.objects.create(
            name='TEST report park', area=cls.district, category=cls.category,
            geometry=Point(101.6, 3.1, srid=4326),
        )

    def configuration(self, **changes):
        data = {
            'report_type': REPORT_TYPE,
            'area': None,
            'reporting_period': 'Q4 2026',
            'sections': list(SECTIONS),
            'request_key': str(uuid4()),
        }
        data.update(changes)
        return data

    def administrator_client(self, csrf=False, user=None):
        client = Client(enforce_csrf_checks=csrf)
        client.force_login(user or self.author)
        return client

    def csrf_token(self, client):
        response = client.get(reverse('report-options'))
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()['csrf_token']

    def generate(self, client, configuration, csrf_token=None):
        headers = {'HTTP_X_CSRFTOKEN': csrf_token} if csrf_token else {}
        return client.post(reverse('report-generate'), json.dumps(configuration),
                           content_type='application/json', **headers)

    def test_generated_snapshot_is_public_and_immutable(self):
        client = self.administrator_client(csrf=True)
        configuration = self.configuration()
        response = self.generate(client, configuration, self.csrf_token(client))
        self.assertEqual(response.status_code, 201, response.content)
        generated = response.json()
        self.assertEqual(generated['status'], 'published')
        self.assertEqual(generated['snapshot']['inventory'][0]['name'], 'TEST report park')
        self.assertEqual(generated['snapshot']['coverage_basis'], 'land_area_within_park_buffers')
        self.assertIn('population coverage or walking routes', generated['snapshot']['limitations'][0])

        listing = self.client.get(reverse('public-reports'))
        self.assertEqual((listing.status_code, listing.json()['count']), (200, 1))
        self.park.name = 'TEST changed after report generation'
        self.park.save(update_fields=['name'])
        detail = self.client.get(reverse('public-report-detail', args=[generated['report_id']]))
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json()['snapshot']['inventory'][0]['name'], 'TEST report park')

        retry = self.generate(client, configuration, self.csrf_token(client))
        self.assertEqual((retry.status_code, retry.json()['report_id']), (200, generated['report_id']))
        self.assertEqual(PlanningReport.objects.filter(status='published').count(), 1)

    def test_drafts_are_private_and_never_appear_in_public_library(self):
        author = self.administrator_client()
        draft = author.post(reverse('report-save-draft'), json.dumps(self.configuration()), content_type='application/json')
        self.assertEqual(draft.status_code, 201, draft.content)
        report_id = draft.json()['report_id']
        self.assertEqual(draft.json()['status'], 'draft')
        self.assertEqual(self.client.get(reverse('public-reports')).json()['count'], 0)

        viewer = self.administrator_client(user=self.viewer)
        self.assertEqual(viewer.get(reverse('report-drafts')).json()['count'], 0)
        self.assertEqual(viewer.get(reverse('report-draft-detail', args=[report_id])).status_code, 404)
        self.assertEqual(author.get(reverse('report-drafts')).json()['results'][0]['report_id'], report_id)

    def test_permissions_csrf_invalid_data_and_http_methods_are_enforced(self):
        configuration = self.configuration()
        self.assertEqual(self.client.get(reverse('report-options')).status_code, 401)
        viewer = self.administrator_client(user=self.viewer)
        self.assertEqual(viewer.get(reverse('report-options')).status_code, 200)
        self.assertEqual(self.generate(viewer, configuration).status_code, 403)

        protected = self.administrator_client(csrf=True)
        self.assertEqual(self.generate(protected, configuration).status_code, 403)
        invalid = self.configuration(sections=[])
        self.assertEqual(self.generate(protected, invalid, self.csrf_token(protected)).status_code, 400)
        self.assertEqual(self.client.post(reverse('public-reports')).status_code, 405)

