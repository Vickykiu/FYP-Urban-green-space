# Step 10 System integration testing and requirements traceability

This step verifies the completed workflow against the proposal's functional requirements and acceptance criteria. It is deliberately separated from implementation: a screen or API is not treated as accepted merely because its code has been written.

## Current checkpoint

The code and database-independent checks are ready. Full integration testing cannot run yet because PostgreSQL/PostGIS, its GIS libraries, initial migrations and approved CSV records are still unavailable. This stage adds the report-flow integration tests and records exactly what evidence to collect when the local environment is ready.

Do not mark an item Pass until the test has run with the real local PostGIS database. Use **Not run - setup pending** for every blocked test instead of estimating a result.

## Test order after database setup

Complete Steps 1 and 2 first, then create an administrator account and import only approved CSV records through the normal upload, validation and confirm-import flow. Do not insert test or production parks directly into PostgreSQL.

Run the following from the project root:

```powershell
.\.venv\Scripts\python.exe .\scripts\check_setup.py
.\.venv\Scripts\python.exe .\backend\manage.py makemigrations --check --dry-run
.\.venv\Scripts\python.exe .\backend\manage.py check --database default
.\.venv\Scripts\python.exe .\scripts\verify_database.py

$env:PYTHONPATH = '.\backend'
.\.venv\Scripts\python.exe -m unittest discover -s .\backend\helper_tests -p 'test_*.py'

Set-Location .\frontend
npm.cmd test
npm.cmd run build

Set-Location ..
.\.venv\Scripts\python.exe .\backend\manage.py test greenspaces --keepdb
```

`manage.py test` creates and later removes or reuses a separate test database. Its records are disposable and it does not import or modify your approved project CSV records. Do not use `--keepdb` on a shared database unless you understand it only retains the disposable test database.

## Automated test coverage

| Verification area | Automated evidence | Status before setup |
|---|---|---|
| Input validation and response contracts | Backend helper tests and frontend API tests | Passing without PostGIS |
| CSV upload, validation and all-or-nothing import | `backend/greenspaces/test_datasets.py` | Written; needs PostGIS |
| Public map, location selection, nearby search and details | `test_public_map.py` and `test_nearby.py` | Written; needs PostGIS |
| Accessibility coverage | `test_coverage.py` | Written; needs PostGIS |
| Planning dashboard | `test_dashboard.py` | Written; needs PostGIS |
| Generated reports and private drafts | `test_reports.py` | Written; needs PostGIS |
| Browser build and component data contracts | `frontend/tests/` and production build | Passing without PostGIS |

The report-flow integration tests use disposable `TEST` records. They verify a generated snapshot is public, remains unchanged after park data changes, safely handles a duplicate submission, keeps drafts private, and enforces permissions, CSRF, invalid configuration and HTTP-method handling.

## Requirements traceability matrix

| Requirement | Requirement from Table 4.2 | Implementation and test evidence | Acceptance result to record |
|---|---|---|---|
| FR1 | Public user views interactive green-space map | Public map API, Leaflet map and `test_public_map.py` | Map opens with approved imported data; categories, boundary and records behave correctly. |
| FR2 | Public user searches nearby green spaces | Nearby page/API and `test_nearby.py` | Selected in-district location returns distance-ordered green spaces inside selected radius. |
| FR3 | Public user selects address, current location or map point | Location dialog, explicit coordinates, map selection and uploaded place-name lookup | Test map selection, allowed device location and uploaded-place search. General street-address lookup remains unavailable because the proposal specifies no address dataset/service. |
| FR4 | Public user views green-space details | Map detail drawer/API and `test_public_map.py` | Selected approved record shows stored name, type, area, district, facilities and description. |
| FR5 | Public user generates accessibility coverage | Coverage page/API and `test_coverage.py` | 500 m, 1 km, 2 km and valid custom radius display spatial results. Results are straight-line land coverage, not walking routes or population coverage. |
| FR6 | Public user views planning dashboard | Dashboard/API/Chart.js and `test_dashboard.py` | Filters update available land-coverage and inventory indicators. Population gaps, priority recommendations and baseline change remain unavailable until data/methods are approved. |
| FR7 | Public user views generated reports | Reports page/API and `test_reports.py` | Published report list, detail dialog, no-report state and retry behavior work without login. |
| FR8 | Administrator uploads CSV data | Dataset upload API/interface and `test_datasets.py` | Authenticated administrator can upload a supported CSV only. |
| FR9 | System validates before importing valid records | CSV validator/import confirmation and `test_datasets.py` | Invalid/partial files are blocked; only an explicitly confirmed validated upload imports. |
| FR10 | Administrator manages green-space records | Administrator APIs/forms and `tests.py` | Add, view, edit and delete operations require permission and retain valid geometry/data. |
| FR11 | Administrator generates planning reports | Admin report page/API and `test_reports.py` | Generate Preview saves a public snapshot; Save Draft stays private; unavailable data shows Try Again. |

## Non-functional acceptance checks

| Requirement category | Acceptance check | Evidence to keep |
|---|---|---|
| Performance | With a normal local connection and representative approved CSV data, measure main map load and nearby/accessibility result completion. Each target is within 3 seconds as specified in the proposal. | Screen recording or browser network timing, date, data count, machine and result. |
| Usability | Test public and administrator flows on desktop, tablet and phone widths. Confirm labels, buttons, navigation, dialogs, keyboard focus, clear empty states and error instructions. | Completed usability questionnaire/observation form, screenshots and issue list. |
| Security | Confirm public routes do not expose upload ownership, file paths or administrator-only data. Confirm administrative CSV, record-management and report-generation routes reject anonymous/unauthorised requests and unsafe CSRF submissions. | Automated test result plus a short manual access-check record. |
| Reliability | Submit invalid coordinates, unsupported CSV, invalid rows, missing required values, out-of-district searches, missing data and interrupted/retried report generation. Confirm honest errors, no partial import and no duplicate report. | Pass/fail results and screenshots of each error state. |
| Accuracy and consistency | Compare representative CSV fields, stored geometry, map position, nearby ordering, selected-radius inclusion and dashboard/report totals against known test cases. | Source CSV row IDs, expected value, actual value and reviewer initials. |

## Manual end-to-end scenarios

Run each scenario with one approved test CSV and record actual result, date, tester and screenshot filename.

1. **Public map to detail:** Open the map, choose a category, open a park and confirm its displayed fields match the imported row.
2. **Location to nearby to coverage:** Choose an in-district map location, search at 1 km, run accessibility and confirm the same location/radius is used. Try an out-of-district location and confirm it is rejected with guidance.
3. **Administrator CSV to public data:** Sign in, upload CSV, validate it, confirm import, then confirm the park is visible to the public. Repeat with one invalid row and confirm nothing imports.
4. **Dashboard to report:** Open dashboard with all areas and valid filters. Generate a planning report as administrator, then open it as a public user. Confirm the report snapshot remains unchanged after a later data edit.
5. **Permission boundaries:** As public user, try administrator routes; as view-only administrator, try creating a report; and submit a state-changing request without CSRF. Each must be rejected without changing data.
6. **Responsive/error review:** Repeat the public report, map and accessibility pages at desktop, tablet and phone widths. Trigger no-data and unavailable-service states and verify the user receives the prototype-style dialog and an actionable option.

## Results record

Copy this table into the FYP testing chapter when the tests run.

| Test ID | Requirement | Scenario or automated test | Expected result | Actual result | Status | Evidence |
|---|---|---|---|---|---|---|
| ST-01 | FR1 and FR4 | Public map to detail | Approved records render and details match stored data. |  | Not run - setup pending |  |
| ST-02 | FR2 and FR3 | Nearby search from selected location | In-radius records are ordered by distance; invalid location is rejected. |  | Not run - setup pending |  |
| ST-03 | FR5 | Accessibility coverage | Selected band and real geometries produce valid coverage output. |  | Not run - setup pending |  |
| ST-04 | FR6 | Dashboard filters | Selected filters update only available indicators without inventing population/priority data. |  | Not run - setup pending |  |
| ST-05 | FR7 and FR11 | Generate then view report | Public user views saved report snapshot; draft remains private. |  | Not run - setup pending |  |
| ST-06 | FR8 and FR9 | Valid/invalid CSV import | Valid confirmed CSV imports; invalid file/row is blocked with errors. |  | Not run - setup pending |  |
| ST-07 | FR10 | Record management | Authorised add/edit/view/delete works; invalid record is not saved. |  | Not run - setup pending |  |
| ST-08 | NFR performance | Representative-data timing | Required map/search/analysis actions complete within 3 seconds. |  | Not run - setup pending |  |
| ST-09 | NFR usability/reliability/security | Responsive, error and access checks | Clear guidance, responsive display and correct access boundaries. |  | Not run - setup pending |  |

Step 10 is complete only after the integration suite, all manual scenarios and the required evidence are completed. A passing code build alone is not sufficient.

