# Step 9 Planning reports

This step implements FR7 and FR11 from the proposal: visitors can view published planning reports, while an authenticated administrator can save a private draft or generate a published report from the approved green-space dataset.

## What this stage provides

- A public **Reports** page following the supplied prototype: report cards, search, report library, empty state and report dialog.
- A separate **Admin login** route for the administrator report-configuration page. It requires the existing Django administrator account and its `view_planningreport` and `add_planningreport` permissions.
- A report snapshot that saves the calculated result when it is generated. Visitors always see the saved snapshot, not a later live recalculation.
- A private draft list. A draft contains only its configuration; it is not publicly visible and does not require green-space data.
- Browser print-to-PDF export after an administrator has generated a report. The browser asks the administrator where to save the PDF; the system does not automatically create a file.

The report interface uses the reference labels and structure. Its figures are deliberately limited to data the system actually has.

## Measurement definition

The generated report measures **land area within 1 km of uploaded green-space geometries**. It is not population coverage, walking distance, a historical comparison or an automatic high/medium/low accessibility classification.

The report clearly keeps these values unavailable until the project has a verified population dataset and approved calculation method:

- population coverage and population gaps;
- priority-area rankings and recommendations;
- high, medium and low accessibility classes; and
- change from a historical baseline.

Park inventory entries come only from the administrator-approved CSV import or later authorised record management. No OpenStreetMap parks are imported. A public report shows at most 1,000 inventory rows but its saved indicators include all approved records.

## New routes

| Route | Access | Purpose |
|---|---|---|
| `/api/public/reports/` | Public | List published or archived reports; supports `q` and `page`. |
| `/api/public/reports/<id>/` | Public | Retrieve the immutable saved snapshot. |
| `/api/admin/reports/options/` | Administrator | Retrieve administrative-area options and a CSRF token. |
| `/api/admin/reports/drafts/` | Administrator | List the current administrator's private drafts. |
| `/api/admin/reports/drafts/<id>/` | Administrator | Restore one private draft configuration. |
| `/api/admin/reports/save-draft/` | Administrator | Save a draft configuration. |
| `/api/admin/reports/generate/` | Administrator | Save a generated, public report snapshot. |

`request_key` makes a save or generate retry safe: if a connection drops after submission, retrying the unchanged form returns the same report rather than creating another one.

## Database checkpoint

The project is still waiting for Step 1's PostgreSQL/PostGIS installation and configuration. Since **no first migration exists yet**, do not create a separate manual SQL table or a partial migration for reports. When Step 2 is ready, generate the initial migrations from the complete models:

```powershell
Set-Location 'C:\Users\User\Documents\Utar\Y3\Y3S1\UECS3599 FYP\petaling-green-gis'
.\.venv\Scripts\python.exe .\backend\manage.py makemigrations accounts greenspaces
.\.venv\Scripts\python.exe .\backend\manage.py migrate --plan
.\.venv\Scripts\python.exe .\backend\manage.py migrate
```

The `PlanningReport` model already includes the saved configuration, immutable snapshot and retry key fields, so these will be included in that first migration. Do not apply these commands until `scripts/check_setup.py` reports that the local database and GIS libraries are ready.

## Checks that can run now

```powershell
Set-Location 'C:\Users\User\Documents\Utar\Y3\Y3S1\UECS3599 FYP\petaling-green-gis'
$env:PYTHONPATH = '.\backend'
.\.venv\Scripts\python.exe -m unittest discover -s .\backend\helper_tests -p 'test_*.py'

Set-Location .\frontend
npm.cmd test
npm.cmd run build
```

The helper and frontend tests do not connect to PostGIS. The report endpoints and spatial report calculation require the unavailable PostGIS installation and an approved CSV import, so those end-to-end checks remain pending.

