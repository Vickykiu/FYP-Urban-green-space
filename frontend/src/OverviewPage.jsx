import { useEffect, useState } from 'react';
import GreenMap from './components/GreenMap.jsx';
import Icon from './components/Icon.jsx';
import WordReveal from './components/WordReveal.jsx';
import NoticeDialog from './components/NoticeDialog.jsx';
import districtSeed from '../../data/petaling-district.json';
import { loadDashboard, DASHBOARD_ERROR, percentLabel } from './dashboardApi.js';
import { formatCoverageArea } from './coverageApi.js';
import { useMapData } from './useMapData.js';

function OverviewMetric({ icon, title, value, note, tone }) {
  return <article className={`overview-metric ${tone}`}><span><Icon name={icon} size={18} /></span><div><small>{title}</small><strong>{value}</strong><p>{note}</p></div></article>;
}

export default function OverviewPage() {
  const [data, setData] = useState(null), [error, setError] = useState(''), [revision, setRevision] = useState(0), [showError, setShowError] = useState(false);
  const [bbox, setBbox] = useState(''), [selected, setSelected] = useState(null), [focus, setFocus] = useState(null), [searchInput, setSearchInput] = useState(''), [query, setQuery] = useState('');
  const parks = useMapData('/api/public/green-spaces/', { bbox, ...(query && { q: query }) }, Boolean(bbox), revision);
  const areas = useMapData('/api/public/administrative-areas/', { bbox }, Boolean(bbox), revision);
  useEffect(() => { const controller = new AbortController(); let alive = true;
    loadDashboard({}, { signal: controller.signal }).then(d => { if (alive) { setData(d); setError(''); } }).catch(e => { if (alive) { setError(e.message); setShowError(true); } });
    return () => { alive = false; controller.abort(); };
  }, [revision]);
  const retry = () => { setData(null); setShowError(false); setRevision(x => x + 1); };
  const summary = data?.summary;
  const rows = data?.areas || [];
  const maxCount = Math.max(1, ...rows.map(row => row.space_count));
  return <main className="overview-workspace" id="map-content" tabIndex={-1}>
    <section className="overview-title-intro" aria-labelledby="overview-title">
      <p className="overview-title-kicker">PETALING DISTRICT · URBAN GREEN SPACES</p>
      <h2 id="overview-title"><WordReveal>PETALING</WordReveal> <em><WordReveal startIndex={1}>GREEN GIS</WordReveal></em></h2>
      <p className="overview-title-subtitle"><WordReveal startIndex={3}>Explore. Discover. Protect.</WordReveal></p>
    </section>
    <div className="overview-dashboard-enter">
    <section className="overview-metrics" aria-label="Urban green-space summary">
      <OverviewMetric icon="map" title="Total green spaces" value={summary?.space_count?.toLocaleString('en-MY') ?? '—'} note="Uploaded authoritative records" tone="green" />
      <OverviewMetric icon="leaf" title="Green-space area" value={formatCoverageArea(summary?.green_area_ha)} note={summary?.area_status === 'partial' ? 'Mapped polygon records only' : 'Mapped polygon area'} tone="teal" />
      <OverviewMetric icon="chart" title="Land within 1 km" value={percentLabel(summary?.coverage_percentage)} note="Straight-line distance coverage" tone="blue" />
      <OverviewMetric icon="report" title="Planning gaps" value="Not assessed" note="Population criteria are not configured" tone="amber" />
    </section>
    <section className="overview-section-heading"><div><h2><WordReveal>City accessibility overview</WordReveal></h2><p><WordReveal>Green spaces and coverage indicators for Petaling District</WordReveal></p></div><a className="overview-open-map" href="#map"><Icon name="map" size={15} />Open interactive map</a></section>
    <div className="overview-map-row"><section className="overview-map-card" aria-label="Petaling District green-space map">
      <GreenMap greens={parks.features} boundaries={areas.error ? districtSeed.features : areas.features} selectedId={selected?.id} focus={focus} seedVisible={Boolean(areas.error)}
        onBounds={setBbox} onSelect={setSelected} onDetails={feature => setSelected(feature)} />
      <form className="overview-search" role="search" onSubmit={e=>{e.preventDefault();setQuery(searchInput.trim());setSelected(null);}}><Icon name="search" size={14}/><input aria-label="Search green spaces" placeholder="Search location…" maxLength={150} value={searchInput} onChange={e=>setSearchInput(e.target.value)}/></form>
      {parks.error && <div className="overview-map-error" role="status">Green-space records could not be loaded. <button onClick={retry}>Retry</button></div>}
      {selected && <div className="overview-selected-park"><span className="overview-map-pill">PUBLIC PARK</span><strong>{selected.properties.name}</strong><small>{selected.properties.area_size ? `${selected.properties.area_size} ha` : 'Area not provided'} · Open daily</small><button onClick={() => { setFocus({ feature: selected, at: Date.now() }); window.location.hash = 'map'; }}>View green-space details →</button></div>}
      <a className="overview-map-link" href="#map">Open interactive map</a>
    </section>
      <aside className="overview-insights"><section className="overview-panel"><h3>Coverage indicator</h3><p className="overview-caption">Within 1 km · land area</p><div className="overview-coverage-bar"><span style={{ width: `${summary?.coverage_percentage || 0}%` }} /></div><strong>{percentLabel(summary?.coverage_percentage)}</strong><p className="overview-note">Only the configured 1 km threshold is summarized here. Run accessibility analysis for a selected point.</p><a href="#accessibility">Run accessibility analysis →</a></section>
        <section className="overview-panel"><h3>Planning insights</h3><p className="overview-insight-unavailable"><i />Population coverage is unavailable</p><p className="overview-note">Population data and agreed priority criteria are not configured. No intervention priority is inferred.</p><a href="#dashboard">Open planning dashboard →</a></section></aside>
    </div>
    <section className="overview-panel overview-distribution"><div className="overview-panel-heading"><h2>Green-space distribution by administrative area</h2><a href="#dashboard">View dashboard →</a></div>
      {rows.length ? <div className="overview-bars">{rows.map(row => <div className="overview-bar" key={row.area_id} title={`${row.area_name}: ${row.space_count} green spaces`}><span style={{ height: `${Math.max(4, row.space_count / maxCount * 100)}%` }} /><small>{row.area_name}</small></div>)}</div>
        : <p className="overview-note">{error ? 'Distribution data is unavailable until the database is connected.' : 'Loading distribution…'}</p>}
    </section>
    </div>
    <NoticeDialog notice={showError ? DASHBOARD_ERROR : null} onClose={() => setShowError(false)} onAction={retry} />
  </main>;
}
