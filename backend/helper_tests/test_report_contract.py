import unittest
from uuid import uuid1, uuid4

from greenspaces.report_contract import REPORT_TYPE, SECTIONS, build_snapshot, parse_report


class ReportContractTests(unittest.TestCase):
    def payload(self, **changes):
        value = {
            'report_type': REPORT_TYPE,
            'area': 7,
            'reporting_period': ' Q4 2026 ',
            'sections': list(SECTIONS[:3]),
            'request_key': str(uuid4()),
        }
        value.update(changes)
        return value

    def test_valid_configuration_is_normalised(self):
        value = self.payload()
        config, key = parse_report(value)
        self.assertEqual(config, {
            'report_type': REPORT_TYPE,
            'area': 7,
            'reporting_period': 'Q4 2026',
            'sections': list(SECTIONS[:3]),
        })
        self.assertEqual(str(key), value['request_key'])

    def test_rejects_unexpected_or_incomplete_configuration(self):
        invalid = [
            self.payload(extra=True),
            self.payload(area=True),
            self.payload(area=0),
            self.payload(report_type='Other report'),
            self.payload(reporting_period='\x00'),
            self.payload(sections=[]),
            self.payload(sections=[SECTIONS[0], SECTIONS[0]]),
            self.payload(sections=['unknown']),
            self.payload(request_key=str(uuid1())),
        ]
        for value in invalid:
            with self.subTest(value=value), self.assertRaises(ValueError):
                parse_report(value)

    def test_frozen_snapshot_uses_database_metrics_and_bounded_inventory(self):
        metrics = {
            'space_count': 1001, 'point_count': 2, 'green_area_ha': 3.5,
            'area_status': 'partial', 'zone_area_ha': 21, 'covered_land_ha': 11,
            'coverage_percentage': 52.380952, 'population_covered': None,
            'population_gap': None, 'planning_gaps': None, 'baseline_change_percentage': None,
        }
        data = {
            'coverage_basis': 'land_area_within_park_buffers', 'summary': metrics,
            'areas': [{'area_id': 7, 'area_name': 'Test area', 'area_type': 'Mukim', **metrics}],
            'categories': [{'category_id': 3, 'category_name': 'Public Park', 'space_count': 1001}],
            'options': {'areas': [{'area_id': 7, 'area_name': 'Test area', 'area_type': 'Mukim'}]},
        }
        inventory = [{'green_space_id': number, 'name': f'Park {number}', 'category_name': 'Public Park',
                      'recorded_area_ha': None, 'geometry_type': 'POINT'} for number in range(1, 1002)]
        config, _ = parse_report(self.payload())
        snapshot = build_snapshot(data, config, '2026-11-03T10:00:00+08:00', inventory)
        self.assertEqual((snapshot['area_name'], snapshot['radius_m'], snapshot['summary']), ('Test area', 1000, metrics))
        self.assertEqual((len(snapshot['inventory']), snapshot['inventory_limited']), (1000, True))
        self.assertIn('Coverage is land within 1 km of uploaded parks, not population coverage or walking routes.', snapshot['limitations'])

