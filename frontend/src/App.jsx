import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import GreenMap from './components/GreenMap.jsx';
import PlacePhoto from './components/PlacePhoto.jsx';
import Icon from './components/Icon.jsx';
import WordReveal from './components/WordReveal.jsx';
import sproutLogo from './assets/sprout-logo.png';
import NoticeDialog from './components/NoticeDialog.jsx';
import { formatArea, getJSON } from './mapApi.js';
import { useMapData, useMapOptions } from './useMapData.js';
import { categoryRows, MAP_ERROR } from './prototype.js';
import districtSeed from '../../data/petaling-district.json';
import NearbyPage from './NearbyPage.jsx';
import AccessibilityPage from './AccessibilityPage.jsx';
import { withinDistrict } from './location.js';
import OverviewPage from './OverviewPage.jsx';
import AdminPortal, { AdminLoginPage, AdminShell } from './AdminPortal.jsx';

const EMPTY = [];
const DashboardPage = lazy(() => import('./DashboardPage.jsx'));
const ReportsPage = lazy(() => import('./ReportsPage.jsx'));
const AdminReportsPage = lazy(() => import('./AdminReportsPage.jsx'));
const ForgotPasswordPage = lazy(() => import('./ForgotPasswordPage.jsx'));
const PAGE_LINKS = { Overview: ['overview', '#overview'], 'Interactive map': ['map', '#map'], 'Search nearby': ['nearby', '#nearby'], 'Accessibility': ['accessibility', '#accessibility'], 'Planning dashboard': ['dashboard', '#dashboard'], Reports: ['reports', '#reports'] };
const currentPage = () => { const value = window.location.hash.slice(1).split('?')[0]; return ['forgot-password','admin-login','admin-upload','admin-validation','admin-records','admin-reports','reports','dashboard','accessibility','nearby','map'].includes(value) ? value : 'overview'; };
const PAGE_TITLES = { overview: 'Public dashboard', map: 'Interactive map', nearby: 'Nearby green-space search', accessibility: 'Accessibility coverage', dashboard: 'Planning dashboard', reports: 'View reports', 'admin-login': 'Administrator login', 'admin-upload': 'Upload CSV dataset', 'admin-validation': 'Dataset validation', 'admin-records': 'Green-space record management', 'admin-reports': 'Planning reports', 'forgot-password': 'Forgot password' };
const PAGE_SUBTITLES = { overview: 'Urban green-space accessibility at a glance', map: 'Explore green spaces, planning layers, and place details', nearby: 'Find public green spaces within a selected distance',
  accessibility: 'Generate distance-based green-space accessibility for a selected location', dashboard: 'Compare coverage indicators and identify priority intervention areas',
  reports: 'Access published green-space accessibility and planning reports', 'admin-reports': 'Generate planning-support reports from approved green-space data',
  'forgot-password': 'Reset your administrator password' };
const NAVIGATION = [['grid', 'Overview'], ['map', 'Interactive map'], ['search', 'Search nearby'],
  ['target', 'Accessibility'], ['chart', 'Planning dashboard'], ['report', 'Reports']];
const EMPTY_NOTICE = { title: 'No green spaces found', subtitle: 'There are no matching records in this map view.',
  message: 'No green spaces match the current search or category.', guidance: 'Clear the filters or move the map and try again.' };
const DETAIL_ERROR = { title: 'Details could not be loaded', subtitle: 'Unable to display the green-space details.',
  message: 'There was a problem loading the selected green space.', guidance: 'Please check the connection and try again.' };
const LIMIT_NOTICE = { title: 'Map results are limited', subtitle: 'Not all records can be displayed in this view.',
  message: 'The map displays up to 2,000 records per layer.', guidance: 'Zoom in or select a category to see a smaller area.' };

function PageTransition({ page, children }) {
  return <div className="page-transition" key={page}>{children}</div>;
}

function LayerSwitch({ label, color, checked = false, onChange, unavailable = false, unavailableReason }) {
  return <label className="layer-switch" title={unavailable ? unavailableReason || 'This analysis layer is not implemented yet.' : undefined}>
    <span className="layer-dot" style={{ background: color }} /><span>{label}</span>
    <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={unavailable}
      onChange={event => onChange?.(event.target.checked)} /><span className="switch-track" aria-hidden="true" />
  </label>;
}

export default function App() {
  const [page, setPage] = useState(currentPage);
  const [nearbyStart, setNearbyStart] = useState(null);
  const [analysisStart, setAnalysisStart] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false), [bbox, setBbox] = useState('');
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 620px)').matches);
  const menuButton = useRef(null), closeMenuButton = useRef(null), detailsHeading = useRef(null), detailsCloseTimer = useRef(null);
  const [showGreen, setShowGreen] = useState(true), [showBoundaries, setShowBoundaries] = useState(true);
  const [queryInput, setQueryInput] = useState(''), [query, setQuery] = useState(''), [category, setCategory] = useState('');
  const [revision, setRevision] = useState(0), [dismissed, setDismissed] = useState('');
  const [selected, setSelected] = useState(null), [focus, setFocus] = useState(null), [detailsOpen, setDetailsOpen] = useState(false), [detailsClosing, setDetailsClosing] = useState(false);
  const [detail, setDetail] = useState({ data: null, loading: false, error: '' });
  const options = useMapOptions(revision, page === 'map');
  const parks = useMapData('/api/public/green-spaces/', { bbox, ...(query && { q: query }), ...(category && { category }) }, page === 'map' && Boolean(bbox) && showGreen, revision);
  const areas = useMapData('/api/public/administrative-areas/', { bbox }, page === 'map' && Boolean(bbox) && showBoundaries, revision);

  // Refresh published layers while the map is open. useMapData keeps its last
  // successful viewport visible until the replacement response arrives.
  useEffect(() => {
    if (page !== 'map') return undefined;
    const timer = window.setInterval(() => setRevision(value => value + 1), 45000);
    return () => window.clearInterval(timer);
  }, [page]);

  useEffect(() => {
    const change = () => { clearTimeout(detailsCloseTimer.current); setDetailsClosing(false); setPage(currentPage()); setMenuOpen(false); setDetailsOpen(false); };
    window.addEventListener('hashchange', change);
    return () => { window.removeEventListener('hashchange', change); clearTimeout(detailsCloseTimer.current); };
  }, []);
  useEffect(() => { document.title = `${PAGE_TITLES[page]} · Petaling Green Space GIS`; }, [page]);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 620px)');
    const change = () => { setIsMobile(media.matches); setMenuOpen(false); };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (!menuOpen) return undefined;
    closeMenuButton.current?.focus();
    const escape = event => { if (event.key === 'Escape') closeMenu(); };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [menuOpen]);
  useEffect(() => { if (detailsOpen) detailsHeading.current?.focus({ preventScroll: true }); }, [detailsOpen]);
  useEffect(() => {
    if (!selected) { setDetail({ data: null, loading: false, error: '' }); return undefined; }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), 15000);
    setDetail(current => ({ data: current.data?.id === selected.id ? current.data : null, loading: true, error: '' }));
    getJSON(`/api/public/green-spaces/${selected.id}/`, { signal: controller.signal }).then(data => {
      if (data.type !== 'Feature' || data.id !== selected.id || !data.properties) throw new Error('Details could not be loaded.');
      if (!controller.signal.aborted) setDetail({ data, loading: false, error: '' });
    }).catch(error => {
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') setDetail({ data: null, loading: false, error: error.message });
    }).finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [selected, revision]);

  useEffect(() => {
    if (!selected || parks.loading || parks.error || !Array.isArray(parks.features)) return;
    if (!parks.features.some(feature => feature.id === selected.id)) {
      setSelected(null);
      setDetail({ data: null, loading: false, error: '' });
      setDetailsOpen(false);
    }
  }, [parks.features, parks.loading, parks.error, selected]);

  function retry() { setRevision(value => value + 1); }
  function openNearby() {
    const coordinates = selected?.geometry?.type === 'Point' ? selected.geometry.coordinates : null;
    const location = coordinates ? { latitude: coordinates[1], longitude: coordinates[0], label: selected.properties.name } : null;
    setNearbyStart(location && withinDistrict(location) ? location : null);
    setPage('nearby'); setDetailsOpen(false);
    window.location.hash = 'nearby';
  }
  function closeMenu() { setMenuOpen(false); menuButton.current?.focus(); }
  function openAccessibility(start) {
    if (!start) {
      const coordinates = selected?.geometry?.type === 'Point' ? selected.geometry.coordinates : null;
      const location = coordinates ? { latitude: coordinates[1], longitude: coordinates[0], label: selected.properties.name } : null;
      start = { location: location && withinDistrict(location) ? location : null, radius: 1000, confirmed: false };
    }
    setAnalysisStart(start); setPage('accessibility'); setMenuOpen(false); setDetailsOpen(false); window.location.hash = 'accessibility';
  }
  function clearFilters() { setCategory(''); setQuery(''); setQueryInput(''); setSelected(null); setDetailsOpen(false); }
  function chooseCategory(value) { setCategory(category === value ? '' : value); setSelected(null); setDetailsOpen(false); }
  function closeDetails(restoreFocus = true, clearSelection = false) {
    if (!detailsOpen || detailsClosing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDetailsOpen(false);
      if (clearSelection) setSelected(null);
      if (restoreFocus) document.getElementById('selected-title')?.focus({ preventScroll: true });
      return;
    }
    setDetailsClosing(true);
    detailsCloseTimer.current = setTimeout(() => {
      setDetailsOpen(false);
      setDetailsClosing(false);
      if (clearSelection) setSelected(null);
      if (restoreFocus) document.getElementById('selected-title')?.focus({ preventScroll: true });
    }, 360);
  }
  function keepDetailsOpen() {
    clearTimeout(detailsCloseTimer.current);
    if (detailsClosing) setDetailsClosing(false);
  }
  const properties = (detail.data?.id === selected?.id ? detail.data?.properties : null) || selected?.properties;
  const dataError = parks.error || areas.error || options.error;
  const busy = parks.loading || areas.loading || options.loading;
  const empty = !busy && !dataError && showGreen && parks.count === 0 && Boolean(query || category);
  const limited = !busy && !dataError && (parks.limited || areas.limited);
  const notice = dataError ? MAP_ERROR : detail.error && selected ? DETAIL_ERROR : empty ? EMPTY_NOTICE : limited ? LIMIT_NOTICE : null;
  // Closing a connection error survives panning; an explicit Retry can reopen it.
  const noticeKey = notice ? `${notice.title}:${revision}:${notice === EMPTY_NOTICE ? `${query}:${category}:${bbox}` : notice === DETAIL_ERROR ? selected?.id : ''}` : '';
  const showNotice = notice && dismissed !== noticeKey;
  const seedVisible = showBoundaries && Boolean(areas.error);
  const categories = categoryRows(options.data?.categories || []);

  if (page === 'forgot-password') return <PageTransition page={page}><Suspense fallback={<main className="forgot-password-screen" id="map-content" tabIndex={-1}><p role="status">Loading password reset…</p></main>}><ForgotPasswordPage /></Suspense></PageTransition>;
  if (page === 'admin-login') return <PageTransition page={page}><AdminLoginPage /></PageTransition>;
  if (['admin-upload', 'admin-validation', 'admin-records'].includes(page)) return <PageTransition page={page}><AdminPortal page={page} /></PageTransition>;
  if (page === 'admin-reports') return <PageTransition page={page}><AdminShell page="admin-reports"><Suspense fallback={<main className="admin-report-workspace" id="map-content" tabIndex={-1}><p role="status">Loading report setup…</p></main>}><AdminReportsPage /></Suspense></AdminShell></PageTransition>;

  return <>
    <div className="app-shell">
      <a className="skip-link" href="#map-content" onClick={event => {
        event.preventDefault(); document.getElementById('map-content')?.focus();
      }}>Skip to map</a>
      {menuOpen && <button className="nav-backdrop" aria-label="Close navigation backdrop" onClick={closeMenu} />}
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`} inert={isMobile && !menuOpen}>
        <button ref={closeMenuButton} className="mobile-menu close-menu icon-button" aria-label="Close navigation" onClick={closeMenu}><Icon name="close" /></button>
        <a className="brand" href="#overview" onClick={() => { setPage('overview'); setMenuOpen(false); setDetailsOpen(false); }}>
          <span className="brand-symbol"><img src={sproutLogo} alt="" width="24" height="24" /></span>
          <span><strong>URBAN GREEN</strong><small>PLANNING GIS</small></span>
        </a>
        <p className="nav-caption">PUBLIC PORTAL</p>
        <nav aria-label="Public portal">
          {NAVIGATION.map(([icon, label]) => PAGE_LINKS[label]
            ? <a className={`nav-link ${page === PAGE_LINKS[label][0] ? 'active' : ''}`}
              aria-current={page === PAGE_LINKS[label][0] ? 'page' : undefined}
              href={PAGE_LINKS[label][1]} key={label}
              onClick={() => { setPage(PAGE_LINKS[label][0]); setMenuOpen(false); setDetailsOpen(false);
                if (label === 'Search nearby') setNearbyStart(null); if (label === 'Accessibility') setAnalysisStart(null); }}><Icon name={icon} />{label}</a>
            : <button className="nav-link" disabled title="This page is not implemented yet." key={label}><Icon name={icon} />{label}</button>)}
          <a className={`nav-link admin-link ${page === 'admin-login' ? 'active' : ''}`} href="#admin-login" onClick={() => { setPage('admin-login'); setMenuOpen(false); setDetailsOpen(false); }}><Icon name="login" />Admin login</a>
        </nav>
      </aside>
      <div className="workspace">
        <header className="page-header page-header-overview-style" key={`header-${page}`}>
          <button ref={menuButton} className="mobile-menu icon-button" aria-label="Open navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Icon name="menu" /></button>
          <div><h1>{PAGE_TITLES[page]}</h1><p>{PAGE_SUBTITLES[page]}</p></div>
          <span className="header-icon"><Icon name="grid" /></span>
        </header>
        {import.meta.env.MODE === 'ui-test' && <div className="test-banner">UI TEST — SYNTHETIC DATA. Not live PostGIS or real park records.</div>}
        <div className={`page-transition ${page === 'overview' ? '' : 'page-transition-sequence'}`} key={page}>
        {page === 'overview' ? <OverviewPage />
          : page === 'dashboard' ? <Suspense fallback={<main id="map-content" className="dashboard-workspace" tabIndex={-1}><p role="status">Loading dashboard…</p></main>}><DashboardPage /></Suspense>
          : page === 'reports' ? <Suspense fallback={<main id="map-content" className="reports-workspace" tabIndex={-1}><p role="status">Loading reports…</p></main>}><ReportsPage /></Suspense>
          : page === 'admin-reports' ? <Suspense fallback={<main id="map-content" className="admin-report-workspace" tabIndex={-1}><p role="status">Loading report setup…</p></main>}><AdminReportsPage /></Suspense>
          : page === 'accessibility' ? <AccessibilityPage initial={analysisStart} onDashboard={() => { setPage('dashboard'); window.location.hash = 'dashboard'; }} />
          : page === 'nearby' ? <NearbyPage initialLocation={nearbyStart} onAnalyse={openAccessibility} /> : <main className="map-workspace" id="map-content" tabIndex={-1}>
          <section className="map-card" aria-label="Green-space map">
            <GreenMap greens={showGreen ? parks.features : EMPTY} boundaries={showBoundaries ? (seedVisible ? districtSeed.features : areas.features) : EMPTY}
              selectedId={selected?.id} focus={focus} seedVisible={seedVisible} onBounds={setBbox} onSelect={setSelected}
              onDetails={feature => { clearTimeout(detailsCloseTimer.current); setDetailsClosing(false); setSelected(feature); setDetailsOpen(true); }}
              onHoverEnd={feature => { if (selected?.id === feature.id) closeDetails(false, true); }}
              openDetailsOnHover />
            <form className="map-search" role="search" onSubmit={event => { event.preventDefault(); setQuery(queryInput.trim()); setSelected(null); setDetailsOpen(false); }}>
              <Icon name="search" size={17} /><input aria-label="Search location" maxLength={150} type="search"
                title="Search uploaded green-space names in the current map view. Address search is not implemented yet."
                placeholder="Search location..." value={queryInput} onChange={event => { setQueryInput(event.target.value); if (!event.target.value) { setQuery(''); setSelected(null); setDetailsOpen(false); } }} />
            </form>
            <span className="sr-only" role="status">{busy ? 'Loading map records…' : dataError ? 'Map data is unavailable.' : `${parks.features.length} green spaces in this view.`}</span>
            {dataError && !showNotice && <button className="map-error-button icon-button" aria-label="Show map loading error" onClick={() => setDismissed('')}><Icon name="info" /></button>}
            {!busy && !dataError && showGreen && parks.count === 0 && !query && !category && <div className="empty-map-note" role="status">No green-space records available.</div>}
          </section>
          <aside className="controls-card" aria-label="Map controls and green-space details">
            <section className="control-section">
              <h2>Map controls</h2><p className="section-description">Configure visible planning layers</p>
              <LayerSwitch label="Urban green spaces" color="#10b981" checked={showGreen} onChange={value => { setShowGreen(value); if (!value) { setSelected(null); setDetailsOpen(false); } }} />
              <LayerSwitch label="Administrative boundaries" color="#5089f8" checked={showBoundaries} onChange={setShowBoundaries} />
              <LayerSwitch label="Accessibility coverage" color="#14b8a6" unavailable unavailableReason="Generate coverage on the Accessibility page using Run accessibility." />
              <LayerSwitch label="Priority areas" color="#f59e0b" unavailable />
            </section>
            <section className="control-section category-section">
              <h3>Green-space categories</h3>
              {categories.map(item => <button key={item.category_name} className={`category-row ${category && category === String(item.category_id) ? 'chosen' : ''}`}
                disabled={item.category_id === null} aria-pressed={category === String(item.category_id)}
                onClick={() => chooseCategory(String(item.category_id))} title="Select again to clear this category filter">
                <span className="category-swatch" />{item.category_name}<span>{item.green_space_count ?? '—'}</span></button>)}
            </section>
            <section className="control-section selected-section" aria-labelledby="selected-title">
              <h3 id="selected-title" tabIndex={-1}>Selected green space</h3>
              {!selected ? <div className="selection-placeholder"><Icon name="pin" size={26} /><p>Select a green space on the map.</p></div>
                : <><span className="category-pill">{properties.category_name}</span><h4>{properties.name}</h4>
                  <dl className="park-facts"><div><dt>Area</dt><dd>{formatArea(properties.area_size)}</dd></div>
                    <div><dt>Operating hours</dt><dd>{properties.opening_hours || 'Not provided'}</dd></div></dl></>}
              <button className="primary-button future-action" onClick={openNearby}><Icon name="search" size={16} />Search nearby</button>
              <button className="secondary-button future-action" onClick={() => openAccessibility()}><Icon name="target" size={16} />Run accessibility</button>
            </section>
          </aside>
          {detailsOpen && selected && <aside className={`details-drawer${detailsClosing ? ' is-closing' : ''}`} role="dialog" aria-modal="false" aria-labelledby="details-heading"
            onMouseEnter={keepDetailsOpen} onMouseLeave={() => closeDetails(false, true)}
            onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); closeDetails(); } }}>
            <div className="details-heading"><h2 id="details-heading" tabIndex={-1} ref={detailsHeading}><WordReveal>Green-Space Details</WordReveal></h2>
              <button className="plain-close" aria-label="Close green-space details" onClick={closeDetails}><Icon name="close" size={16} /></button></div>
            <PlacePhoto url={properties.image_url} attribution={properties.image_attribution} name={properties.name} />
            {detail.loading && <p className="subtle" role="status">Loading details…</p>}
            <dl className="detail-facts"><div><dt><WordReveal>Name</WordReveal></dt><dd><WordReveal>{properties.name}</WordReveal></dd></div>
              <div><dt><WordReveal>Type</WordReveal></dt><dd><WordReveal>{properties.category_name}</WordReveal></dd></div>
              <div><dt><WordReveal>Area</WordReveal></dt><dd><WordReveal>{formatArea(properties.area_size)}</WordReveal></dd></div>
              <div><dt><WordReveal>District</WordReveal></dt><dd><WordReveal>{properties.area_name}</WordReveal></dd></div>
              <div><dt><WordReveal>Facilities</WordReveal></dt><dd><WordReveal>{detail.loading ? '…' : properties.facilities || 'Not provided'}</WordReveal></dd></div></dl>
            <div className="detail-description"><h3><WordReveal>Description</WordReveal></h3><p><WordReveal>{detail.loading ? '…' : properties.description || 'Not provided'}</WordReveal></p></div>
            <button className="primary-button" onClick={() => { setFocus({ feature: selected, at: Date.now() }); closeDetails(); }}>View on Map</button>
          </aside>}
        </main>}
        </div>
      </div>
    </div>
    <NoticeDialog notice={page === 'map' && showNotice ? notice : null} onClose={() => setDismissed(noticeKey)}
      onAction={notice === EMPTY_NOTICE ? () => { setDismissed(noticeKey); clearFilters(); } : notice === LIMIT_NOTICE ? undefined : retry}
      actionLabel={notice === EMPTY_NOTICE ? 'Clear filters' : 'Retry'} />
  </>;
}
