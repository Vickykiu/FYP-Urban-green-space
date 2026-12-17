import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_TYPE, REPORT_SECTIONS, loadReport, loadReports, reportDate, validateReport } from '../src/reportApi.js';

const metrics = { space_count: 1, point_count: 0, green_area_ha: 1, area_status: 'complete', zone_area_ha: 10,
  covered_land_ha: 5, coverage_percentage: 50, population_covered: null, population_gap: null, planning_gaps: null, baseline_change_percentage: null };
const options = { areas: [{ area_id: 1, area_name: 'Test area', area_type: 'Mukim' }], categories: [{ category_id: 2, category_name: 'Public Park' }] };
function report() {
  const generated_at = '2026-11-03T02:00:00+00:00';
  const snapshot = { version: 1, title: 'Accessibility Coverage Report', area_name: 'Petaling District', report_type: REPORT_TYPE,
    reporting_period: 'Q4 2026', generated_at, sections: REPORT_SECTIONS.map(([key]) => key), radius_m: 1000,
    coverage_basis: 'land_area_within_park_buffers', summary: metrics, areas: [{ ...options.areas[0], ...metrics }],
    categories: [{ ...options.categories[0], space_count: 1 }], inventory: [{ green_space_id: 4, name: 'Test Park', category_name: 'Public Park', recorded_area_ha: '1.0000', geometry_type: 'POLYGON' }],
    inventory_limited: false, limitations: ['Coverage measures land, not population.'] };
  return { report_id: 7, title: 'Accessibility planning report — Q4 2026', report_type: REPORT_TYPE,
    reporting_period: 'Q4 2026', area_name: 'Petaling District', status: 'published', generated_at, coverage_percentage: 50, snapshot };
}

test('report snapshot only accepts saved 1 km land coverage metrics', () => {
  assert.equal(validateReport(report(), 7).snapshot.summary.coverage_percentage, 50);
  const wrong = report(); wrong.snapshot.radius_m = 500;
  assert.throws(() => validateReport(wrong, 7), /incomplete/);
});

test('public report list and detail requests are read-only and validated', async () => {
  const list = await loadReports('', 1, { fetcher: async (url, request) => {
    assert.equal(url, '/api/public/reports/?q=&page=1'); assert.equal(request.cache, 'no-store');
    return { ok: true, json: async () => ({ results: [report()], count: 1, page: 1, has_next: false }) };
  } });
  assert.equal(list.results[0].report_id, 7);
  const detail = await loadReport(7, { fetcher: async url => {
    assert.equal(url, '/api/public/reports/7/'); return { ok: true, json: async () => report() };
  } });
  assert.equal(detail.snapshot.inventory[0].name, 'Test Park');
});

test('report dates use the project timezone', () => {
  assert.equal(reportDate('2026-11-03T02:00:00+00:00'), '3 Nov 2026');
  assert.equal(reportDate(null), 'Not published');
});
