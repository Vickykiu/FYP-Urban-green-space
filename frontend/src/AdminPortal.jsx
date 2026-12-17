import { useEffect, useMemo, useState } from 'react';
import Icon from './components/Icon.jsx';
import NoticeDialog from './components/NoticeDialog.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import WordReveal from './components/WordReveal.jsx';
import sproutLogo from './assets/sprout-logo.png';
import { adminRequest, loadAdminSession, validationErrorSummary } from './adminApi.js';

const ADMIN_LINKS = [['upload', 'Upload dataset', '#admin-upload', 'download'], ['validation', 'Validate dataset', '#admin-validation', 'check'],
  ['records', 'Green-space records', '#admin-records', 'map'], ['admin-reports', 'Planning reports', '#admin-reports', 'report']];
const titles = { 'admin-upload': ['Upload CSV dataset', 'Import authoritative green-space data for validation'],
  'admin-validation': ['Dataset validation', 'Review field mappings and correct invalid CSV records'],
  'admin-records': ['Green-space record management', 'Add, view, edit, and delete authoritative records'] };
const uploadError = { title: 'Upload failed', subtitle: 'The CSV file could not be uploaded.', message: 'Check that the file is a valid CSV and no larger than 5 MiB.', tone: 'information' };

export function AdminShell({ page, children }) {
  const active = page === 'admin-upload' ? 'upload' : page === 'admin-validation' ? 'validation' : page === 'admin-records' ? 'records' : page;
  const [title, subtitle] = titles[page] || ['Planning-report generation', 'Configure, preview, and export an evidence-based planning report'];
  const [navigation, setNavigation] = useState(null);
  function followAdminLink(event, href) {
    const dirty = Boolean(window.__adminUnsavedChanges);
    if (href !== '#overview' && !dirty) return;
    event.preventDefault();
    setNavigation({ href, publicPage: href === '#overview', dirty });
  }
  function finishNavigation() {
    const destination = navigation?.href;
    setNavigation(null);
    if (navigation?.dirty) window.dispatchEvent(new Event('admin-discard-unsaved'));
    if (destination) window.location.hash = destination.slice(1);
  }
  return <div className="admin-app-shell">
    <aside className="admin-sidebar">
      <a className="admin-brand" href="#admin-upload" onClick={event => followAdminLink(event, '#admin-upload')}><img src={sproutLogo} alt="" /><span><strong>URBAN GREEN</strong><small>PLANNING GIS</small></span></a>
      <p className="admin-nav-caption">ADMINISTRATOR</p>
      <nav aria-label="Administrator portal">{ADMIN_LINKS.map(([key, label, href, icon]) => <a key={key} href={href} onClick={event => followAdminLink(event, href)} className={`admin-nav-link ${active === key ? 'active' : ''}`} aria-current={active === key ? 'page' : undefined}><Icon name={icon} size={16} />{label}</a>)}
        <a className="admin-nav-link" href="#overview" onClick={event => followAdminLink(event, '#overview')}><Icon name="map" size={16} />View public site</a></nav>
    </aside>
    <div className="admin-content"><header className="admin-page-header" key={page}><div><h1>{title}</h1><p>{subtitle}</p></div><span className="admin-badge"><i /> ADMIN</span><span className="header-icon"><Icon name="grid" /></span></header>
      {children}
      <ConfirmDialog open={Boolean(navigation)} title={navigation?.publicPage ? 'Return to Public Page?' : 'Leave this page?'}
        message={navigation?.publicPage ? 'You are about to leave the Admin Portal and return to the Public GIS Overview. Any unsaved changes may be lost. Are you sure you want to continue?'
          : 'You have unsaved changes on this form. Are you sure you want to leave this page?'}
        stayLabel={navigation?.publicPage ? 'Stay in Admin Portal' : 'Stay on this page'}
        confirmLabel={navigation?.publicPage ? 'Return to Public Page' : 'Leave page'} onStay={() => setNavigation(null)} onConfirm={finishNavigation} />
    </div>
  </div>;
}

export function AdminLoginPage() {
  const [csrf, setCsrf] = useState('');
  const [loginErrors, setLoginErrors] = useState({});
  useEffect(() => { fetch('/api/public/csrf/', { credentials: 'same-origin', cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => setCsrf(d?.csrf_token || '')).catch(() => {}); }, []);
  function validateLogin(event) {
    const form = event.currentTarget;
    const email = form.elements.username;
    const password = form.elements.password;
    const nextErrors = {};
    if (!email.value.trim()) nextErrors.username = 'Please enter your email address.';
    else if (!email.validity.valid) nextErrors.username = 'Enter a valid email address.';
    if (!password.value) nextErrors.password = 'Please enter your password.';
    setLoginErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      event.preventDefault();
      (nextErrors.username ? email : password).focus();
    }
  }
  return <main className="admin-login-screen">
    <section className="admin-login-promo"><a className="admin-login-brand" href="#overview"><img src={sproutLogo} alt="" />URBAN GREEN PLANNING GIS</a>
      <div className="admin-login-copy"><h1><WordReveal>Plan greener, more accessible cities.</WordReveal></h1><p><WordReveal>Secure administrator access for dataset validation, green-space record management, and planning reports.</WordReveal></p>
        <div className="admin-login-functions"><h2>ADMINISTRATOR FUNCTIONS</h2><p><Icon name="download" />Upload and validate CSV datasets</p><p><Icon name="map" />Maintain authoritative green-space records</p><p><Icon name="report" />Generate planning-support reports</p></div></div>
    </section>
    <section className="admin-login-main"><div className="admin-login-card"><span className="admin-portal-pill"><i />ADMIN PORTAL</span><h2><WordReveal>Welcome back</WordReveal></h2><p className="admin-login-subtitle"><WordReveal>Sign in with your administrator credentials.</WordReveal></p>
      <form method="post" action="/account/login/" noValidate onSubmit={validateLogin}>
        <input type="hidden" name="csrfmiddlewaretoken" value={csrf} />
        <label htmlFor="admin-username">EMAIL ADDRESS</label><input id="admin-username" name="username" type="email" autoComplete="username" required
          aria-invalid={Boolean(loginErrors.username)} aria-describedby={loginErrors.username ? 'admin-email-error' : undefined}
          onChange={() => setLoginErrors(errors => ({ ...errors, username: '' }))} />
        {loginErrors.username && <p className="admin-login-field-error" id="admin-email-error" role="alert">{loginErrors.username}</p>}
        <label htmlFor="admin-password">PASSWORD</label><input id="admin-password" name="password" type="password" autoComplete="current-password" required
          aria-invalid={Boolean(loginErrors.password)} aria-describedby={loginErrors.password ? 'admin-password-error' : undefined}
          onChange={() => setLoginErrors(errors => ({ ...errors, password: '' }))} />
        {loginErrors.password && <p className="admin-login-field-error" id="admin-password-error" role="alert">{loginErrors.password}</p>}
        <label className="admin-remember"><input type="checkbox" name="remember" />Remember this device</label>
        <button type="submit" className="admin-login-submit" disabled={!csrf}><Icon name="login" size={16} />Sign in securely</button>
      </form>
      {!csrf && <p className="admin-login-service-note" role="status">Connect the Django service to sign in securely.</p>}
      <div className="admin-login-info"><span>i</span>Administrator accounts are managed internally.</div>
      <a className="admin-login-forgot" href="#forgot-password">Forgot password?</a>
      <footer className="admin-login-footer"><a href="#overview">Return to public dashboard <span>→</span></a></footer>
    </div></section>
  </main>;
}

export default function AdminPortal({ page }) {
  const [session, setSession] = useState(null), [sessionError, setSessionError] = useState(''), [refresh, setRefresh] = useState(0);
  const [datasets, setDatasets] = useState([]), [records, setRecords] = useState([]), [lookups, setLookups] = useState({ areas: [], categories: [] });
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState(null), [error, setError] = useState('');
  const [file, setFile] = useState(null), [selectedDataset, setSelectedDataset] = useState(null), [validation, setValidation] = useState(null);
  const [syncMode, setSyncMode] = useState('update_insert'), [scopeArea, setScopeArea] = useState('');
  const [pendingEdit, setPendingEdit] = useState(null), [pendingBaseline, setPendingBaseline] = useState('');
  const [issuePage, setIssuePage] = useState(1);
  const [recordBaseline, setRecordBaseline] = useState(''), [confirmUnsaved, setConfirmUnsaved] = useState(null);
  const [datasetAction, setDatasetAction] = useState(null);
  const [query, setQuery] = useState(''), [record, setRecord] = useState(null), [recordError, setRecordError] = useState(''), [confirmDelete, setConfirmDelete] = useState(null);
  const [recordRevision, setRecordRevision] = useState(0), [recordPage, setRecordPage] = useState(1), [recordCount, setRecordCount] = useState(0), [recordHasNext, setRecordHasNext] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false), [recordFilters, setRecordFilters] = useState({ area: '', category: '' }), [viewOnly, setViewOnly] = useState(false);
  useEffect(() => { let active = true; loadAdminSession().then(s => { if (active) { setSession(s); setSessionError(''); } })
    .catch(e => { if (active) setSessionError(e.message); }); return () => { active = false; }; }, [refresh]);
  useEffect(() => {
    if (!session || !['admin-upload', 'admin-validation'].includes(page)) return;
    let active = true;
    adminRequest('/api/admin/datasets/?page=1').then(data => { if (active) setDatasets(data.results || []); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [session, page, refresh]);
  useEffect(() => {
    if (!session || !['admin-upload', 'admin-validation'].includes(page)) return;
    let active = true;
    adminRequest('/api/admin/lookups/').then(data => { if (active) setLookups(data); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [session, page]);
  useEffect(() => {
    const discard = () => { setRecord(null); setPendingEdit(null); setRecordBaseline(''); setPendingBaseline(''); setConfirmUnsaved(null); };
    window.addEventListener('admin-discard-unsaved', discard);
    return () => window.removeEventListener('admin-discard-unsaved', discard);
  }, []);
  useEffect(() => {
    if (!session || page !== 'admin-records') return;
    let active = true; const params = new URLSearchParams({ page: String(recordPage), q: query.trim() });
    if (recordFilters.area) params.set('area', recordFilters.area);
    if (recordFilters.category) params.set('category', recordFilters.category);
    Promise.all([adminRequest(`/api/admin/green-spaces/?${params}`), adminRequest('/api/admin/lookups/')]).then(([data, refs]) => {
      if (active) { setRecords(data.results || []); setRecordCount(data.count || 0); setRecordHasNext(Boolean(data.has_next)); setLookups(refs); setError(''); }
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [session, page, query, recordFilters, recordPage, recordRevision]);
  const recordDirty = Boolean(record && !viewOnly && JSON.stringify(record) !== recordBaseline);
  const pendingDirty = Boolean(pendingEdit && JSON.stringify(pendingEdit.payload) !== pendingBaseline);
  useEffect(() => {
    const dirty = recordDirty || pendingDirty;
    window.__adminUnsavedChanges = dirty;
    const warn = event => { if (!dirty) return; event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); window.__adminUnsavedChanges = false; };
  }, [recordDirty, pendingDirty]);
  const activeDataset = useMemo(() => selectedDataset || datasets[0] || null, [selectedDataset, datasets]);
  async function upload(event) {
    event.preventDefault(); if (!file || busy) return;
    const form = new FormData(); form.append('file', file); form.append('sync_mode', syncMode);
    if (syncMode === 'replace_all') form.append('scope_area_id', scopeArea);
    setBusy(true); setError(''); setNotice(null);
    try { const result = await adminRequest('/api/admin/datasets/', { method: 'POST', body: form, csrfToken: session.csrf_token });
      setSelectedDataset(result); setValidation(null); setFile(null); setRefresh(n => n + 1); window.location.hash = 'admin-validation';
    } catch (e) { setError(e.message); setNotice(uploadError); } finally { setBusy(false); }
  }
  async function runValidation(dataset = activeDataset) {
    if (!dataset || busy) return; setBusy(true); setError(''); setNotice(null);
    try { const result = await adminRequest(`/api/admin/datasets/${dataset.dataset_id}/validate/`, { method: 'POST', csrfToken: session.csrf_token });
      setSelectedDataset(result); setValidation(result); setIssuePage(1); setRefresh(n => n + 1);
    } catch (e) { setError(e.message); setNotice({ title: 'Validation failed', subtitle: 'The selected CSV could not be validated.', message: e.message, tone: 'information' }); }
    finally { setBusy(false); }
  }
  async function openDataset(dataset) {
    setSelectedDataset(dataset); setValidation(null); setIssuePage(1); setError('');
    try { const detail = await adminRequest(`/api/admin/datasets/${dataset.dataset_id}/`); setSelectedDataset(detail); setValidation(detail); window.location.hash = 'admin-validation'; }
    catch (e) { setError(e.message); }
  }
  async function loadIssuePage(number) {
    if (!validation || number < 1) return;
    try { const detail = await adminRequest(`/api/admin/datasets/${validation.dataset_id}/?page=${number}`); setValidation(detail); setIssuePage(number); }
    catch (e) { setError(e.message); }
  }
  function requestSync() { if (validation?.validation_token) setDatasetAction({ type: 'sync' }); }
  async function confirmSync() {
    if (!validation?.validation_token || busy) return; setBusy(true); setError('');
    try { const result = await adminRequest(`/api/admin/datasets/${validation.dataset_id}/sync/`, { method: 'POST', csrfToken: session.csrf_token,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ validation_token: validation.validation_token, confirmed: true }) });
      setValidation(result); setSelectedDataset(result); setIssuePage(1); setNotice({ title: 'Synchronization complete', subtitle: 'Approved green-space changes are now on the public map.', message: `${result.add_count} added · ${result.update_count} updated · ${result.delete_count} deleted.`, tone: 'success' }); setRefresh(n => n + 1);
    } catch (e) { setError(e.message); setNotice({ title: 'Synchronization failed', subtitle: 'The published dataset was kept unchanged.', message: e.message, tone: 'information' }); }
    finally { setDatasetAction(null); setBusy(false); }
  }
  async function discardDataset() {
    if (!activeDataset || busy) return; setBusy(true);
    try { const result = await adminRequest(`/api/admin/datasets/${activeDataset.dataset_id}/`, { method: 'DELETE', csrfToken: session.csrf_token });
      setSelectedDataset(result); setValidation(result); setNotice({ title: 'Dataset discarded', subtitle: 'The pending dataset was removed from review.', message: 'Published green-space records were not changed.', tone: 'success' }); setRefresh(n => n + 1);
    } catch (e) { setError(e.message); }
    finally { setDatasetAction(null); setBusy(false); }
  }
  async function savePending(event) {
    event.preventDefault(); if (!pendingEdit || busy) return; setBusy(true);
    try { const result = await adminRequest(`/api/admin/datasets/${validation.dataset_id}/pending/${pendingEdit.pending_id}/`, {
      method: 'PATCH', csrfToken: session.csrf_token, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pendingEdit.payload) });
      setValidation(result); setSelectedDataset(result); setPendingEdit(null); setPendingBaseline('');
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function removePending(row) {
    if (!validation || busy) return; setBusy(true);
    try { const result = await adminRequest(`/api/admin/datasets/${validation.dataset_id}/pending/${row.pending_id}/`, { method: 'DELETE', csrfToken: session.csrf_token });
      setValidation(result); setSelectedDataset(result);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  function closeRecordForm() {
    if (recordDirty) { setConfirmUnsaved({ kind: 'record' }); return; }
    setRecord(null); setRecordBaseline('');
  }
  function closePendingForm() {
    if (pendingDirty) { setConfirmUnsaved({ kind: 'pending' }); return; }
    setPendingEdit(null); setPendingBaseline('');
  }
  function discardUnsaved() {
    if (confirmUnsaved?.kind === 'record') { setRecord(null); setRecordBaseline(''); }
    if (confirmUnsaved?.kind === 'pending') { setPendingEdit(null); setPendingBaseline(''); }
    setConfirmUnsaved(null);
  }
  function changePendingValue(field, value) {
    setPendingEdit(current => current ? ({ ...current, payload: { ...current.payload, [field]: value } }) : current);
  }
  async function saveRecord(event) {
    event.preventDefault(); if (!record || busy || viewOnly) return; setBusy(true); setRecordError('');
    const payload = { name: record.name, area: Number(record.area), category: Number(record.category),
      area_size: record.area_size === '' ? null : record.area_size, facilities: record.facilities || '', description: record.description || '',
      image_url: record.image_url || '', image_attribution: record.image_attribution || '',
      latitude: record.latitude === '' ? null : record.latitude, longitude: record.longitude === '' ? null : record.longitude };
    try { await adminRequest(record.green_space_id ? `/api/admin/green-spaces/${record.green_space_id}/` : '/api/admin/green-spaces/', {
      method: record.green_space_id ? 'PUT' : 'POST', csrfToken: session.csrf_token, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      setRecord(null); setRecordBaseline(''); setRecordRevision(n => n + 1);
    } catch (e) { setRecordError(`${e.message} ${validationErrorSummary(e)}`.trim()); }
    finally { setBusy(false); }
  }
  async function deleteRecord() {
    if (!confirmDelete || busy) return; setBusy(true);
    try { await adminRequest(`/api/admin/green-spaces/${confirmDelete.green_space_id}/`, { method: 'DELETE', csrfToken: session.csrf_token }); setConfirmDelete(null); setRecordRevision(n => n + 1); }
    catch (e) { setError(e.message); setNotice({ title: 'Record could not be deleted', subtitle: 'The green-space record remains in the dataset.', message: e.message }); }
    finally { setBusy(false); }
  }
  const body = !session ? <main key={page} className="admin-workspace"><div className="admin-panel admin-session-message"><h2>{sessionError ? 'Administrator sign-in required' : 'Loading administrator session…'}</h2><p>{sessionError || 'Checking your permissions…'}</p>{sessionError && <a className="admin-action-button" href="#admin-login">Open admin login</a>}<button className="secondary-button" onClick={() => setRefresh(n => n + 1)}>Check session</button></div></main>
    : page === 'admin-upload' ? <main key={page} className="admin-workspace" id="map-content">
      <div className="admin-steps"><span className="current">1 <b>Upload CSV</b></span><span>2 <b>Validate fields</b></span><span>3 <b>Confirm import</b></span></div>
      <div className="admin-upload-grid"><section className="admin-panel"><h2>Upload CSV dataset</h2><p>Stage a green-space dataset for review before publishing.</p>
        <form onSubmit={upload}><label className="csv-dropzone" htmlFor="csv-file" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const dropped = e.dataTransfer.files?.[0]; if (dropped) setFile(dropped); }}><Icon name="download" size={26} /><strong>{file?.name || 'Drag and drop your CSV file here'}</strong><small>{file ? `${(file.size / 1024).toFixed(1)} KB · CSV file` : 'Maximum file size 5 MiB'}</small><span className="admin-browse">Browse files</span>
          <input id="csv-file" type="file" accept=".csv,text/csv" onChange={e => setFile(e.target.files?.[0] || null)} /></label>
          <label className="dataset-mode-field">Dataset action<select value={syncMode} onChange={e=>setSyncMode(e.target.value)}><option value="update_insert">Update Existing + Insert New</option><option value="add_only">Add New Only</option><option value="replace_all">Replace All Records</option></select></label>
          {syncMode === 'replace_all' && <label className="dataset-mode-field">Area to replace<select required value={scopeArea} onChange={e=>setScopeArea(e.target.value)}><option value="">Select area</option>{lookups.areas.map(a=><option value={a.area_id} key={a.area_id}>{a.area_name}</option>)}</select><small>Only published records in this area are affected.</small></label>}
          <div className="csv-format-note"><Icon name="report" size={15} />Accepted format: .csv</div><button className="admin-action-button" disabled={!file || busy || !session.dataset_permissions.upload}>{busy ? 'Uploading…' : 'Upload CSV'}</button>{!session.dataset_permissions.upload && <p className="admin-inline-error">Your account cannot upload datasets.</p>}</form>
        {error && <p className="admin-inline-error" role="alert">{error}</p>}</section>
        <aside className="admin-panel"><h2>CSV columns</h2>{[['green_space_id','Existing record ID (for updates)'],['name','Required'],['area_id','Required'],['category_id','Required'],['area_size','Optional'],['facilities','Optional'],['description','Optional'],['image_url','Optional HTTPS photo'],['image_attribution','Photo source/creator'],['latitude','Point coordinates'],['longitude','Point coordinates'],['geometry_wkt','Polygon geometry']].map(([x,kind]) => <p className="required-field" key={x}><span>{kind==='Required'?'✓':'·'}</span><b>{x}</b><small>{kind}</small></p>)}<div className="admin-coordinate-note"><strong>Nothing is published on upload</strong><p>Review the changes, validate again after edits, then choose Sync to Public Map.</p></div><a className="admin-text-link" href="/api/admin/datasets/template/">Download CSV template</a></aside>
      </div><section className="admin-panel upload-history"><h2>Recent uploads</h2>{datasets.map(d => <button className="upload-history-row" key={d.dataset_id} onClick={() => openDataset(d)}><strong>{d.file_name}</strong><span className={`dataset-state ${d.status}`}>{d.status.toUpperCase()}</span><span>{d.total_records} records</span><span>{new Date(d.uploaded_at).toLocaleDateString('en-MY')}</span><b>Review →</b></button>)}{!datasets.length && <p className="subtle">No uploaded datasets yet.</p>}</section>
    </main>
    : page === 'admin-validation' ? <main key={page} className="admin-workspace" id="map-content">
      {!activeDataset ? <section className="admin-panel"><h2>Select a CSV dataset</h2><p>Upload a dataset to review field mappings and validation issues.</p><a className="admin-action-button" href="#admin-upload">Upload dataset</a>{datasets.map(d => <button key={d.dataset_id} className="dataset-choice" onClick={() => openDataset(d)}>{d.file_name} · {d.status}</button>)}</section>
        : <><section className="admin-selected-file"><Icon name="report" size={20} /><div><strong>{activeDataset.file_name}</strong><small>Uploaded {new Date(activeDataset.uploaded_at).toLocaleString('en-MY')} · {activeDataset.sync_mode?.replace('_',' ')}</small></div><span className={`dataset-state ${activeDataset.status}`}>{activeDataset.status.toUpperCase()}</span><button className="secondary-button" onClick={() => window.location.hash = 'admin-upload'}>Upload another</button></section>
          <section className="admin-validation-stats"><article><span>Total records</span><strong>{validation?.total_records ?? activeDataset.total_records}</strong></article><article className="valid"><span>Valid records</span><strong>{validation?.valid_records ?? activeDataset.valid_records}</strong></article><article className="invalid"><span>Invalid records</span><strong>{validation?.invalid_records ?? activeDataset.invalid_records}</strong></article><article className="missing"><span>Missing fields</span><strong>{validation?.issue_count ?? '—'}</strong></article></section>
          <div className="admin-validation-grid"><section className="admin-panel"><div className="admin-section-title"><h2>Validation issues</h2><span className={`dataset-state ${validation?.invalid_records ? 'invalid' : 'imported'}`}>{validation?.issue_count ?? 0} ISSUES</span></div>
            {validation?.issues?.length ? <div className="admin-table-scroll"><table><thead><tr><th>ROW</th><th>FIELD</th><th>PROBLEM</th><th>TYPE</th></tr></thead><tbody>{validation.issues.map((issue,i) => <tr key={`${issue.row_number}-${issue.field_name}-${i}`}><td>{issue.row_number || '—'}</td><td><span className="field-chip">{issue.field_name}</span></td><td className={issue.severity === 'warning' ? '' : 'issue-text'}>{issue.error_message}</td><td>{issue.severity === 'warning' ? 'Warning' : 'Error'}</td></tr>)}</tbody></table></div>
              : <p className="admin-empty-state">{validation ? 'No validation issues were found.' : 'Run validation to inspect the uploaded records.'}</p>}
            {validation?.issue_count > validation?.page_size && <div className="admin-pagination"><button disabled={issuePage<=1} onClick={()=>loadIssuePage(issuePage-1)}>Previous issues</button><span>Page {issuePage} of {Math.ceil(validation.issue_count/validation.page_size)}</span><button disabled={!validation.has_next} onClick={()=>loadIssuePage(issuePage+1)}>Next issues</button></div>}
          </section><aside className="admin-panel"><h2>Field mapping</h2>{[['green_space_id','Existing record ID'],['name','Green-space name'],['category_id','Category'],['area_id','Area'],['area_size','Area (ha)'],['latitude','Latitude'],['longitude','Longitude'],['geometry_wkt','Geometry'],['image_url','Place photo URL'],['image_attribution','Photo credit']].map(([key,label])=><p className="mapping-row" key={key}><span>{key}</span><b>↔</b><strong>{label}</strong><i className={validation ? 'matched' : ''}>{validation ? 'CHECKED' : 'CHECK'}</i></p>)}<div className="admin-coordinate-note"><strong>{validation?.ready_to_sync ? 'Ready to sync' : validation?.status === 'published' ? 'Published' : 'Review required'}</strong><p>{validation?.ready_to_sync ? 'Pending changes stay private until you confirm synchronization.' : 'Fix errors, then revalidate before synchronization.'}</p></div></aside></div>
          {!!validation?.pending_records?.length && <section className="admin-panel pending-review"><div className="admin-section-title"><div><h2>Pending changes</h2><p className="subtle">Edit or remove staged rows. Published records remain unchanged until synchronization.</p></div><span className="dataset-state">{validation.pending_records.length} ROWS</span></div>
            <div className="admin-change-summary"><span><b>{validation.add_count}</b> to add</span><span><b>{validation.update_count}</b> to update</span><span><b>{validation.delete_count}</b> to delete</span><span><b>{validation.published_record_count}</b> currently published</span><span><b>{validation.expected_record_count}</b> after sync</span></div>
            {!!validation.delete_preview?.length && <div className="admin-delete-preview"><strong>Records that will be removed from {activeDataset.scope_area_name}:</strong><ul>{validation.delete_preview.map(item=><li key={item.green_space_id}>{item.name} <small>#{item.green_space_id}</small></li>)}</ul></div>}
            <div className="admin-table-scroll"><table><thead><tr><th>CSV ROW</th><th>GREEN SPACE</th><th>CHANGE</th><th>REVIEW</th><th>ACTIONS</th></tr></thead><tbody>{validation.pending_records.map(row=><tr key={row.pending_id}><td>{row.row_number}</td><td><strong>{row.payload.name || 'Unnamed record'}</strong>{row.existing_green_space_id && <small> · ID {row.existing_green_space_id}</small>}</td><td>{row.operation}</td><td>{row.errors.length ? <span className="issue-text">{row.errors.length} error(s)</span> : row.warnings.length ? `${row.warnings.length} warning(s)` : 'Ready'}</td><td className="record-actions"><button disabled={busy || activeDataset.status==='published'||activeDataset.status==='discarded'} onClick={()=>{const p={...row.payload};setPendingEdit({...row,payload:p});setPendingBaseline(JSON.stringify(p));}}>Edit</button><button disabled={busy || activeDataset.status==='published'||activeDataset.status==='discarded'} onClick={()=>removePending(row)}>Remove</button></td></tr>)}</tbody></table></div>
          </section>}
          {!!validation?.activity?.length && <section className="admin-panel dataset-activity"><div className="admin-section-title"><div><h2>Dataset activity history</h2><p className="subtle">Read-only record of uploads, validation, edits, and publication actions.</p></div></div><div className="admin-table-scroll"><table><thead><tr><th>TIME</th><th>ADMINISTRATOR</th><th>ACTION</th><th>DETAIL</th></tr></thead><tbody>{validation.activity.map(item=><tr key={item.audit_id}><td>{new Date(item.created_at).toLocaleString('en-MY')}</td><td>{item.administrator}</td><td>{item.action.replaceAll('_',' ')}</td><td>{Object.entries(item.summary || {}).map(([key,value])=>`${key.replaceAll('_',' ')}: ${value}`).join(' · ') || '—'}</td></tr>)}</tbody></table></div></section>}
          <div className="admin-validation-actions"><a className="secondary-button" href="#admin-upload">Cancel</a><button className="secondary-button admin-discard-button" disabled={busy || ['published','discarded'].includes(activeDataset.status)} onClick={()=>setDatasetAction({type:'discard'})}>Discard dataset</button><button className="secondary-button" disabled={busy || !session.dataset_permissions.validate || !activeDataset.pending_records?.length} onClick={() => runValidation(activeDataset)}>{busy ? 'Validating…' : 'Revalidate changes'}</button><button className="admin-action-button" disabled={busy || !session.dataset_permissions.import || validation?.ready_to_sync !== true} onClick={requestSync}><Icon name="check" />Sync to Public Map</button></div>
          {error && <p className="admin-inline-error" role="alert">{error}</p>}</>}
    </main>
    : <main key={page} className="admin-workspace" id="map-content"><div className="admin-record-toolbar"><label className="admin-record-search"><Icon name="search" /><input value={query} maxLength={150} placeholder="Search by name or category" onChange={e => { setQuery(e.target.value); setRecordPage(1); }} /></label><button className="admin-action-button" disabled={!session.permissions.add} onClick={() => { const next={ name:'', area:'', category:'', area_size:'', facilities:'', description:'', image_url:'', image_attribution:'', latitude:'', longitude:'' }; setViewOnly(false); setRecord(next); setRecordBaseline(JSON.stringify(next)); setRecordError(''); }}><span>＋</span>Add new record</button></div>
      {filtersOpen && <div className="admin-filter-panel"><label>Administrative area<select value={recordFilters.area} onChange={e=>{setRecordFilters({...recordFilters,area:e.target.value});setRecordPage(1);}}><option value="">All areas</option>{lookups.areas.map(a=><option key={a.area_id} value={a.area_id}>{a.area_name}</option>)}</select></label><label>Green-space category<select value={recordFilters.category} onChange={e=>{setRecordFilters({...recordFilters,category:e.target.value});setRecordPage(1);}}><option value="">All categories</option>{lookups.categories.map(c=><option key={c.category_id} value={c.category_id}>{c.category_name}</option>)}</select></label><button className="text-button" onClick={()=>{setRecordFilters({area:'',category:''});setRecordPage(1);}}>Clear filters</button></div>}
      <section className="admin-panel admin-record-table"><div className="admin-section-title"><div><h2>Green-space records</h2><span className="admin-count-pill">{recordCount} RECORDS</span></div><button className="secondary-button" onClick={()=>setFiltersOpen(v=>!v)}><Icon name="filter" />{filtersOpen?'Hide filters':'Filters'}</button></div>
        <div className="admin-table-scroll"><table><thead><tr><th>NAME</th><th>CATEGORY</th><th>AREA</th><th>LOCATION</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{records.map(r=><tr key={r.green_space_id}><th scope="row"><span className="record-leaf">♧</span>{r.name}</th><td>{r.category_name}</td><td>{r.area_size ? `${r.area_size} ha` : '—'}</td><td>{r.area_name}</td><td><span className="dataset-state imported">PUBLISHED</span></td><td className="record-actions"><button onClick={()=>{const next={...r, area:String(r.area), category:String(r.category), area_size:r.area_size||'', latitude:r.latitude||'', longitude:r.longitude||''};setViewOnly(true);setRecord(next);setRecordBaseline(JSON.stringify(next));}}>View</button><button disabled={!session.permissions.change} onClick={()=>{const next={...r, area:String(r.area), category:String(r.category), area_size:r.area_size||'', latitude:r.latitude||'', longitude:r.longitude||''};setViewOnly(false);setRecord(next);setRecordBaseline(JSON.stringify(next));}}>Edit</button><button disabled={!session.permissions.delete} onClick={()=>setConfirmDelete(r)}>Delete</button></td></tr>)}</tbody></table></div>
        {!records.length && <p className="admin-empty-state">{error || 'No green-space records match this search.'}</p>}<div className="admin-pagination"><span>Showing {recordCount ? ((recordPage-1)*50+1) : 0}–{Math.min(recordPage*50,recordCount)} of {recordCount} records</span><button disabled={recordPage<=1} onClick={()=>setRecordPage(n=>n-1)}>Previous</button><button disabled={!recordHasNext} onClick={()=>setRecordPage(n=>n+1)}>Next</button></div></section>
      {error && <p className="admin-inline-error" role="alert">{error}</p>}
    </main>;
  return <AdminShell page={page}>{body}
    {record && <div className="admin-modal-backdrop"><section className="admin-record-modal" role="dialog" aria-modal="true" aria-labelledby="record-form-title"><header><h2 id="record-form-title">{viewOnly?'Green-space record':record.green_space_id ? 'Edit green-space record' : 'Add green-space record'}</h2><button aria-label="Close" onClick={closeRecordForm}>×</button></header><form onSubmit={saveRecord}><fieldset disabled={viewOnly || busy}><label>Name<input required maxLength={200} value={record.name} onChange={e=>setRecord({...record,name:e.target.value})} /></label>
      <div className="admin-form-row"><label>Category<select required value={record.category} onChange={e=>setRecord({...record,category:e.target.value})}><option value="">Select category</option>{lookups.categories.map(c=><option key={c.category_id} value={c.category_id}>{c.category_name}</option>)}</select></label><label>Administrative area<select required value={record.area} onChange={e=>setRecord({...record,area:e.target.value})}><option value="">Select area</option>{lookups.areas.map(a=><option key={a.area_id} value={a.area_id}>{a.area_name}</option>)}</select></label></div>
      <div className="admin-form-row"><label>Area (ha)<input type="number" min="0" step="0.0001" value={record.area_size} onChange={e=>setRecord({...record,area_size:e.target.value})} /></label><label>Facilities<input maxLength={500} value={record.facilities} onChange={e=>setRecord({...record,facilities:e.target.value})} /></label></div>
      <div className="admin-form-row"><label>Latitude<input type="number" min="-90" max="90" step="0.000001" required={record.geometry?.type === 'Point' || !record.geometry} value={record.latitude} onChange={e=>setRecord({...record,latitude:e.target.value})} /></label><label>Longitude<input type="number" min="-180" max="180" step="0.000001" required={record.geometry?.type === 'Point' || !record.geometry} value={record.longitude} onChange={e=>setRecord({...record,longitude:e.target.value})} /></label></div>
      <label>Photo URL (HTTPS, optional)<input type="url" maxLength={500} placeholder="https://…" value={record.image_url || ''} onChange={e=>setRecord({...record,image_url:e.target.value})} /></label>
      <label>Photo credit / source<input maxLength={250} placeholder="Photographer, organization, or source page" value={record.image_attribution || ''} onChange={e=>setRecord({...record,image_attribution:e.target.value})} /></label>
      <label>Description<textarea maxLength={2000} rows={3} value={record.description} onChange={e=>setRecord({...record,description:e.target.value})} /></label></fieldset>{recordError && <p className="admin-inline-error" role="alert">{recordError}</p>}<footer><button type="button" className="secondary-button" onClick={closeRecordForm}>{viewOnly?'Close':'Cancel'}</button>{!viewOnly && <button className="admin-action-button" disabled={busy}>{busy?'Saving…':'Save record'}</button>}</footer></form></section></div>}
    {pendingEdit && <div className="admin-modal-backdrop"><section className="admin-record-modal pending-edit-modal" role="dialog" aria-modal="true" aria-labelledby="pending-edit-title"><header><h2 id="pending-edit-title">Edit pending CSV row {pendingEdit.row_number}</h2><button aria-label="Close" onClick={closePendingForm}>×</button></header><form onSubmit={savePending}><fieldset disabled={busy}>{[['name','Green-space name'],['green_space_id','Existing record ID'],['area_id','Area ID'],['category_id','Category ID'],['area_size','Area (ha)'],['facilities','Facilities'],['description','Description'],['image_url','Photo URL (HTTPS)'],['image_attribution','Photo credit'],['latitude','Latitude'],['longitude','Longitude'],['geometry_wkt','Geometry WKT']].map(([field,label])=><label key={field}>{label}{['description','geometry_wkt'].includes(field)?<textarea rows={field==='description'?3:5} value={pendingEdit.payload[field] || ''} onChange={e=>changePendingValue(field,e.target.value)} />:<input value={pendingEdit.payload[field] ?? ''} onChange={e=>changePendingValue(field,e.target.value)} />}</label>)}</fieldset>{pendingEdit.errors?.length>0 && <p className="admin-inline-error">Revalidate this row after correcting its reported issues.</p>}<footer><button type="button" className="secondary-button" onClick={closePendingForm}>Cancel</button><button className="admin-action-button" disabled={busy}>{busy?'Saving…':'Save pending row'}</button></footer></form></section></div>}
    {confirmDelete && <div className="admin-modal-backdrop"><section className="admin-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title"><h2 id="delete-title">Delete green-space record?</h2><p>This will remove <strong>{confirmDelete.name}</strong> from the authoritative records.</p><footer><button className="secondary-button" onClick={()=>setConfirmDelete(null)}>Cancel</button><button className="admin-delete-button" disabled={busy} onClick={deleteRecord}>{busy?'Deleting…':'Delete record'}</button></footer></section></div>}
    <ConfirmDialog open={Boolean(confirmUnsaved)} title="Discard unsaved changes?" message="Your unsaved edits will be lost. The staged dataset will remain available for review." stayLabel="Continue editing" confirmLabel="Discard changes" danger onStay={()=>setConfirmUnsaved(null)} onConfirm={discardUnsaved} />
    <ConfirmDialog open={Boolean(datasetAction)} title={datasetAction?.type === 'sync' ? 'Sync changes to public map?' : 'Discard this pending dataset?'}
      message={datasetAction?.type === 'sync' ? `Published records before: ${validation?.published_record_count ?? 0}. After synchronization: ${validation?.expected_record_count ?? 0}. This will add ${validation?.add_count ?? 0}, update ${validation?.update_count ?? 0}, and delete ${validation?.delete_count ?? 0} records${activeDataset?.sync_mode === 'replace_all' ? ` in ${activeDataset.scope_area_name || 'the selected area'}` : ''}. The changes will be applied together.` : 'This removes the pending rows from review. Published records on the public map will remain unchanged.'}
      stayLabel={datasetAction?.type === 'sync' ? 'Review changes' : 'Keep dataset'} confirmLabel={datasetAction?.type === 'sync' ? 'Sync to Public Map' : 'Discard dataset'} danger={datasetAction?.type === 'discard'}
      onStay={()=>setDatasetAction(null)} onConfirm={datasetAction?.type === 'sync' ? confirmSync : discardDataset} />
    <NoticeDialog notice={notice} onClose={()=>setNotice(null)} onAction={notice && !['Upload failed','Validation failed'].includes(notice.title) ? undefined : () => { setNotice(null); setRefresh(n=>n+1); }} actionLabel="Try again" />
  </AdminShell>;
}
