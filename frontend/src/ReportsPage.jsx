import { useEffect, useRef, useState } from 'react';
import Icon from './components/Icon.jsx';
import WordReveal from './components/WordReveal.jsx';
import NoticeDialog from './components/NoticeDialog.jsx';
import ReportDialog from './components/ReportDialog.jsx';
import { loadReports, loadReport, NO_REPORT, REPORT_ERROR, reportDate } from './reportApi.js';
import { percentLabel } from './dashboardApi.js';

export default function ReportsPage() {
  const [input, setInput] = useState(''), [query, setQuery] = useState(''), [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const [data, setData] = useState(null), [busy, setBusy] = useState(true), [error, setError] = useState('');
  const [notice, setNotice] = useState(null), [report, setReport] = useState(null), [opening, setOpening] = useState(false);
  const detail = useRef(null), attempt = useRef(0), failedId = useRef(null);
  useEffect(() => {
    const controller = new AbortController(); let active = true;
    const timer = setTimeout(() => controller.abort(), 20000);
    detail.current?.abort(); attempt.current += 1; failedId.current = null; setOpening(false); setReport(null); setData(null); setError(''); setNotice(null); setBusy(true);
    loadReports(query, page, { signal: controller.signal }).then(result => {
      if (!active) return; setData(result); if (!result.results.length) setNotice(NO_REPORT);
    }).catch(problem => { if (active) { setError(problem.message); setNotice(REPORT_ERROR); } })
      .finally(() => { clearTimeout(timer); if (active) setBusy(false); });
    return () => { active = false; clearTimeout(timer); controller.abort(); detail.current?.abort(); attempt.current += 1; };
  }, [query, page, revision]);
  async function open(id) {
    detail.current?.abort(); const controller = new AbortController(), current = ++attempt.current; detail.current = controller;
    const timer = setTimeout(() => controller.abort(), 20000); setOpening(true); setNotice(null); failedId.current = id;
    try { const result = await loadReport(id, { signal: controller.signal }); if (current === attempt.current) { setReport(result); failedId.current = null; } }
    catch (problem) { if (current === attempt.current) { setError(problem.message); setNotice(problem.status === 404 ? NO_REPORT : REPORT_ERROR); } }
    finally { clearTimeout(timer); if (current === attempt.current) setOpening(false); }
  }
  const rows = data?.results || [];
  return <main className="reports-workspace" id="map-content" tabIndex={-1}>
    <div className="reports-heading"><div><h2><WordReveal>View reports</WordReveal></h2><p><WordReveal>Access published green-space accessibility and planning reports.</WordReveal></p></div>
      <form className="report-search" role="search" onSubmit={event => { event.preventDefault(); setPage(1); setQuery(input.trim()); setRevision(n => n + 1); }}>
        <button aria-label="Search reports"><Icon name="search" size={16} /></button><input aria-label="Search reports" placeholder="Search reports" value={input} maxLength={150} onChange={event => setInput(event.target.value)} /></form></div>
    <p className="dashboard-status" role="status">{busy ? 'Loading reports…' : opening ? 'Opening report…' : error ? error : `${data?.count || 0} reports available.`}</p>
    <div className="report-cards">{rows.slice(0,3).map((row, index) => <article key={row.report_id} className={`report-card report-accent-${index}`}>
      <div className="report-card-top"><span className="report-symbol"><Icon name="report" size={21} /></span><span className={`report-status ${row.status}`}>● {row.status.toUpperCase()}</span></div>
      <h3>{row.title}</h3><p>{row.reporting_period} · {row.area_name}</p><div className="report-card-footer"><strong>{percentLabel(row.coverage_percentage)} land coverage</strong>
        <button className="text-button" disabled={opening} onClick={() => open(row.report_id)}>View report →</button></div></article>)}</div>
    <section className="dashboard-panel report-library"><h2><WordReveal>Report library</WordReveal></h2><div className="report-table-scroll"><table><thead><tr><th>REPORT</th><th>AREA</th><th>PUBLISHED</th><th>STATUS</th><th><span className="sr-only">Action</span></th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.report_id}><th scope="row"><Icon name="report" size={15} />{row.title}</th><td>{row.area_name}</td><td>{reportDate(row.generated_at)}</td><td><span className={`report-status ${row.status}`}>● {row.status === 'published' ? 'Published' : 'Archived'}</span></td><td><button className="text-button" disabled={opening} onClick={() => open(row.report_id)}>Open →</button></td></tr>)}</tbody></table></div>
      {!busy && !rows.length && <p className="inline-notice">{error ? 'Reports are unavailable.' : 'No report available'}</p>}
      <div className="report-pagination"><button className="text-button" disabled={page === 1 || busy} onClick={() => setPage(p => p - 1)}>Previous</button><span>Page {page}</span><button className="text-button" disabled={!data?.has_next || busy} onClick={() => setPage(p => p + 1)}>Next</button></div>
    </section>
    {report && <ReportDialog report={report} onClose={() => { setReport(null); setError(''); }} />}
    <NoticeDialog notice={notice} closeLabel={notice === NO_REPORT ? 'Back' : 'Close'} onClose={() => setNotice(null)}
      onAction={notice === REPORT_ERROR ? () => failedId.current ? open(failedId.current) : setRevision(n => n + 1) : undefined} />
    {error && !notice && <button className="text-button" onClick={() => setNotice(REPORT_ERROR)}>Retry</button>}
  </main>;
}
