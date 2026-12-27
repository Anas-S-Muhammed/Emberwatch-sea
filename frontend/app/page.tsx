'use client';

import dynamic from 'next/dynamic';
import {useEffect, useMemo, useState} from 'react';
import {Activity, ArrowDownToLine, ArrowUpRight, BookOpen, ChevronRight, Crosshair, Database, Flame,
  Globe2, Hexagon, Layers3, Map, RefreshCw, Search, SlidersHorizontal, Table2, TriangleAlert, Users, X} from 'lucide-react';
import {Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import Methodology from '@/components/Methodology';
import {compact, dayLabel, number, placeName, scoreFor, type Meta, type Snapshot, type Zone} from '@/lib/types';

const GeoMap = dynamic(() => import('@/components/GeoMap'), {ssr: false, loading: () => <div className="map-loading">Preparing spatial layers…</div>});
type View = 'map' | 'table' | 'methodology';
type Layer = 'detections' | 'priority' | 'population';

export default function Workspace() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [country, setCountry] = useState('');
  const [days, setDays] = useState('14');
  const [confidence, setConfidence] = useState('all');
  const [satellite, setSatellite] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [view, setView] = useState<View>('map');
  const [layer, setLayer] = useState<Layer>('detections');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [reset, setReset] = useState(0);
  const [exporting, setExporting] = useState(false);

  const query = useMemo(() => {
    const p = new URLSearchParams({days, confidence, satellite});
    if (country) p.set('country', country);
    if (startDate) p.set('start_date', startDate);
    if (endDate) p.set('end_date', endDate);
    return p.toString();
  }, [country, days, confidence, satellite, startDate, endDate]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    async function load() {
      try {
        const [response, metadata] = await Promise.all([
          fetch(`/api/v1/explore?${query}`, {signal: controller.signal}),
          fetch('/api/v1/meta', {signal: controller.signal}),
        ]);
        const body = await response.json();
        if (!response.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'Invalid filter values. Check the selected dates.');
        if (!metadata.ok) throw new Error('Could not load dataset metadata.');
        setData(body); setMeta(await metadata.json());
        setSelectedId(previous => body.zones.some((z: Zone) => z.id === previous) ? previous : null);
      } catch (e) {
        if (!controller.signal.aborted) {setError(e instanceof Error ? e.message : 'Data request failed.'); setData(null);}
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [query, refresh]);

  const zones = useMemo(() => (data?.zones || []).filter(z =>
    `${z.country} ${placeName(z.country)} ${z.id}`.toLowerCase().includes(search.toLowerCase())), [data, search]);
  const selected = data?.zones.find(z => z.id === selectedId) || null;
  const summary = data?.summary;
  const metric = data?.ranked_by || 'activity';
  const isDemo = meta?.mode === 'demo';
  // The saved FIRMS snapshot ships without a population raster, so resident figures are hidden there.
  const hasPopulation = data?.summary.population_in_cells != null;
  const layers: Layer[] = hasPopulation ? ['detections', 'priority', 'population'] : ['detections', 'priority'];

  function resetFilters() {
    setCountry(''); setDays('14'); setConfidence('all'); setSatellite('all');
    setStartDate(''); setEndDate(''); setSearch(''); setReset(r => r + 1);
  }

  async function exportCSV() {
    setExporting(true);
    try {
      const response = await fetch(`/api/v1/explore?${query}&output=csv`);
      if (!response.ok) throw new Error('Export failed. Narrow the filters and try again.');
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement('a'); a.href = url; a.download = `emberwatch-${meta?.mode || 'data'}-zones.csv`;
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {setError(e instanceof Error ? e.message : 'Export failed.');}
    finally {setExporting(false);}
  }

  return <main className="workspace">
    <a className="skip-link" href="#analysis">Skip to analysis</a>
    <header className="topbar">
      <a className="brand" href="/" aria-label="EmberWatch home"><span className="brand-symbol"><Flame size={23} strokeWidth={1.8}/></span><span>emberwatch<span className="brand-region"> / SEA</span></span></a>
      <nav className="main-tabs" aria-label="Workspace view">
        <button aria-current={view === 'map' ? 'page' : undefined} onClick={() => setView('map')}><Map size={16}/> Overview</button>
        <button aria-current={view === 'table' ? 'page' : undefined} onClick={() => setView('table')}><Table2 size={16}/> Ranked zones</button>
        <button aria-current={view === 'methodology' ? 'page' : undefined} onClick={() => setView('methodology')}><BookOpen size={16}/> Methodology</button>
      </nav>
      <div className="topbar-right"><span className={`mode-badge ${isDemo ? 'demo' : ''}`}><Database size={12}/>{meta ? isDemo ? 'DEMO DATA' : meta.mode === 'snapshot' ? 'FIRMS SNAPSHOT' : 'FIRMS DATA' : 'CONNECTING'}</span><a className="api-link" href="/api/health" target="_blank" rel="noreferrer">API <ArrowUpRight size={14}/></a></div>
    </header>

    <section className="titlebar"><div><div className="eyebrow">GEOSPATIAL OBSERVATORY <span className="slash">/</span> 01</div><h1>Thermal activity <span>across Southeast Asia</span></h1></div>
      <div className="title-actions"><button className="icon-button" aria-label="Refresh data" onClick={() => setRefresh(r => r + 1)} disabled={loading}><RefreshCw size={17} className={loading ? 'spin' : ''}/></button><button className="export-button" disabled={!data || loading || exporting} onClick={exportCSV}><ArrowDownToLine size={16}/>{exporting ? 'Exporting…' : 'Export zones'}</button></div>
    </section>

    {view === 'methodology' ? <Methodology/> : <>
      <section className="filterbar" aria-label="Analysis filters">
        <div className="filter-lead"><SlidersHorizontal size={15}/> Filters</div>
        <label><Globe2 size={15}/><select aria-label="Country" value={country} onChange={e => setCountry(e.target.value)}><option value="">All Southeast Asia</option>{(meta?.countries || []).map(c => <option key={c} value={c}>{placeName(c)}</option>)}</select></label>
        <label><select aria-label="Time window" value={days} onChange={e => {setDays(e.target.value); setStartDate(''); setEndDate('');}}><option value="1">Current UTC day</option><option value="3">Last 3 UTC days</option><option value="7">Last 7 UTC days</option><option value="14">Last 14 UTC days</option><option value="31">Last 31 UTC days</option></select></label>
        <label><select aria-label="Confidence" value={confidence} onChange={e => setConfidence(e.target.value)}><option value="all">All confidence levels</option><option value="high">High confidence</option><option value="nominal">Nominal confidence</option><option value="low">Low confidence</option></select></label>
        <label><select aria-label="Satellite" value={satellite} onChange={e => setSatellite(e.target.value)}><option value="all">All VIIRS satellites</option><option>NOAA-20</option><option>NOAA-21</option><option>S-NPP</option></select></label>
        <details className="date-picker"><summary>Custom dates</summary><div><label>From (UTC)<input aria-label="Start date" type="date" value={startDate} max={meta?.anchor.slice(0, 10)} onChange={e => setStartDate(e.target.value)}/></label><label>To (UTC)<input aria-label="End date" type="date" value={endDate} max={meta?.anchor.slice(0, 10)} onChange={e => setEndDate(e.target.value)}/></label><small>Maximum 31 days. Changes apply immediately.</small></div></details>
        <button className="text-button reset-button" onClick={resetFilters}>Reset</button>
      </section>

      <div className="dataset-notice"><span><span className="notice-mark">{isDemo ? 'D' : 'i'}</span>{meta?.notice || 'Connecting to the data service…'}</span><span>{data ? `${dayLabel(data.meta.start)} – ${dayLabel(data.meta.end)} ${new Date(data.meta.end).getUTCFullYear()} · UTC` : '—'}</span></div>
      {meta?.stale && !isDemo && <div className="warning"><TriangleAlert size={16}/> No observations in the last 24 hours. Check the ingestion job; missing observations do not mean no fire activity.</div>}

      <section className="kpis" aria-label="Summary metrics" aria-busy={loading}>
        <Metric title="Thermal detections" value={number(summary?.detections)} detail="Observations, not unique fires" icon={<Flame size={16}/>} accent/>
        <Metric title="Occupied H3 cells" value={number(summary?.zones)} detail="Resolution 5 · variable cell area" icon={<Hexagon size={16}/>}/>
        {summary && !hasPopulation
          ? <Metric title="High-confidence detections" value={number(summary.high_confidence)} detail="VIIRS confidence class “high”" icon={<Crosshair size={16}/>}/>
          : <Metric title="Residents in cells" value={compact(summary?.population_in_cells)} detail={isDemo ? 'Synthetic counts · not people affected' : `${summary?.population_coverage_pct ?? 0}% of cells have ≥95% raster coverage`} icon={<Users size={16}/>}/>}
        <Metric title="Mean radiative power" value={summary ? `${number(summary.mean_frp)}` : '—'} unit="MW" detail="FRP is not surface temperature" icon={<Activity size={16}/>}/>
      </section>

      <div id="analysis" className={`analysis-layout ${view === 'table' ? 'table-layout' : ''}`}>
        <aside className="analysis-sidebar">
          <div className="section-heading"><div><span className="eyebrow">SPATIAL SIGNAL</span><h2>Area watchlist</h2></div><span className="count-badge">{number(data?.zones.length)}</span></div>
          <p className="sidebar-caption">Ordered by {metric === 'priority' ? 'population-weighted priority' : 'activity score'}. Select a cell to inspect.</p>
          <div className="search-box"><Search size={15}/><input aria-label="Search zones" placeholder="Find country or H3 cell" value={search} onChange={e => setSearch(e.target.value)}/>{search && <button aria-label="Clear search" onClick={() => setSearch('')}><X size={14}/></button>}</div>
          <div className="list-header"><span>LOCATION / H3 CELL</span><span>{metric.toUpperCase()}</span></div>
          <div className="zone-list">
            {zones.slice(0, 40).map((zone, index) => <button key={zone.id} className={`zone-row ${selectedId === zone.id ? 'selected' : ''}`} onClick={() => {setSelectedId(zone.id); setView('map');}}>
              <span className="zone-rank">{String(index + 1).padStart(2, '0')}</span><span className="zone-name"><strong>{placeName(zone.country)}</strong><small>{zone.id.slice(0, 8)} <span>· {zone.count} detections</span></small></span><span className={`score ${scoreFor(zone, metric) >= 65 ? 'hot' : ''}`}>{scoreFor(zone, metric).toFixed(0)}</span><ChevronRight size={13}/>
            </button>)}
            {!loading && !zones.length && <p className="small-empty">No matching cells. Try a wider date range or clear the filters.</p>}
          </div>
          {zones.length > 40 && <button className="all-zones text-button" onClick={() => setView('table')}>View all {number(zones.length)} cells <ArrowUpRight size={14}/></button>}
          <div className="country-breakdown"><div className="eyebrow">DETECTIONS BY COUNTRY</div>{data?.countries.slice(0, 5).map(c => <div className="country-bar" key={c.country}><div><span>{placeName(c.country)}</span><span>{number(c.count)}</span></div><div className="bar-track"><span style={{width: `${100 * c.count / Math.max(data.summary.detections, 1)}%`}}/></div></div>)}</div>
          <div className="sidebar-footer"><span className="sensor-dot"/> VIIRS · 375 m nominal footprint <a href="/methodology" aria-label="Read sensor limitations"><ArrowUpRight size={14}/></a></div>
        </aside>

        <section className="analysis-main" aria-busy={loading}>
          {error && <div className="error-state" role="alert"><TriangleAlert size={25}/><h2>We couldn’t load this view.</h2><p>{error}</p><button className="export-button" onClick={() => setRefresh(r => r + 1)}>Try again</button></div>}
          {loading && <div className="loading-strip" role="status">Updating analysis…</div>}
          {!error && data && view === 'map' && <>
            <GeoMap data={data} selected={selected} onSelect={z => setSelectedId(z.id)} layer={layer} country={country} reset={reset}/>
            <div className="layer-selector" aria-label="Map layers"><Layers3 size={15}/>{layers.map(l => <button key={l} aria-pressed={layer === l} onClick={() => setLayer(l)}>{l === 'detections' ? 'Detections' : l === 'priority' ? 'H3 scores' : 'Population'}</button>)}</div>
            {selected ? <Inspector zone={selected} mode={data.meta.mode} metric={metric} onClose={() => setSelectedId(null)}/> : <div className="map-hint"><Crosshair size={16}/><span>Select a detection or watchlist cell<br/><small>Inspect the signal behind the score</small></span></div>}
            {!data.observations.length && <div className="map-empty"><Search size={22}/><h3>No detections in this selection</h3><p>This is not evidence of no fire activity.</p><button className="text-button" onClick={resetFilters}>Reset filters</button></div>}
            <div className="timeline-panel"><div className="timeline-heading"><div><span className="eyebrow">OBSERVATION TIMELINE</span><span className="timeline-title">Daily thermal detections</span></div><span className="timeline-total">{number(data.summary.detections)} <small>in selected window</small></span></div>
              <div className="chart-wrap" role="img" aria-label={`Daily detection chart. ${data.trend.map(d => `${d.date}: ${d.count}`).join('; ')}`}><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.trend} margin={{top: 8, right: 8, bottom: 0, left: -24}}><defs><linearGradient id="activityFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#e9a04c" stopOpacity={0.24}/><stop offset="100%" stopColor="#e9a04c" stopOpacity={0}/></linearGradient></defs><CartesianGrid vertical={false} stroke="#26333b" strokeDasharray="3 5"/><XAxis dataKey="date" tickFormatter={dayLabel} tick={{fill: '#97a6af', fontSize: 12}} tickLine={false} axisLine={false} minTickGap={28}/><YAxis tick={{fill: '#84959f', fontSize: 12}} tickLine={false} axisLine={false} allowDecimals={false}/><Tooltip labelFormatter={v => dayLabel(String(v))} contentStyle={{background: '#182229', border: '1px solid #39484f', borderRadius: 6, color: '#e9ecec'}}/><Area type="monotone" dataKey="count" name="Detections" stroke="#e9a04c" strokeWidth={2} fill="url(#activityFill)" isAnimationActive={false}/></AreaChart></ResponsiveContainer></div>
            </div>
          </>}
          {!error && data && view === 'table' && <div className="table-view"><div className="table-title"><div className="eyebrow">ALL FILTERED CELLS</div><h2>Ranked spatial signals <span>{number(zones.length)}</span></h2><p>Sorted by {metric}. {hasPopulation ? 'Population is resident co-location, not confirmed exposure.' : 'This dataset has no population layer.'}</p></div><div className="table-scroll"><table><thead><tr><th>Rank</th><th>Location / cell</th><th>Detections</th><th>Max FRP</th>{hasPopulation && <th>Residents</th>}<th>{metric === 'priority' ? 'Priority' : 'Activity'}</th><th><span className="sr-only">Inspect</span></th></tr></thead><tbody>{zones.map((z, index) => <tr key={z.id}><td className="muted">{String(index + 1).padStart(2, '0')}</td><td><strong>{placeName(z.country)}</strong><small>{z.id}</small></td><td>{number(z.count)}</td><td>{number(z.max_frp)} <span className="muted">MW</span></td>{hasPopulation && <td>{number(z.population)}</td>}<td><span className={`score ${scoreFor(z, metric) >= 65 ? 'hot' : ''}`}>{scoreFor(z, metric).toFixed(1)}</span></td><td><button className="icon-button" aria-label={`Inspect ${z.id}`} onClick={() => {setSelectedId(z.id); setView('map');}}><ArrowUpRight size={16}/></button></td></tr>)}</tbody></table>{!zones.length && <p className="small-empty">No matching cells.</p>}</div></div>}
        </section>
      </div>
      <footer className="statusbar"><span>EMBERWATCH <span className="muted">/</span> {isDemo ? 'REPRODUCIBLE DEMO' : 'OBSERVATION WORKSPACE'}</span><span>H3 R5 <span>·</span> UTC <span>·</span> {meta?.latest_observation ? `Last observation ${dayLabel(meta.latest_observation)} ${new Date(meta.latest_observation).toISOString().slice(11, 16)}` : 'No observations'}<span className="status-disclaimer"> · Not for emergency decisions</span></span></footer>
    </>}
  </main>;
}

function Metric({title, value, unit, detail, icon, accent = false}: {title: string; value: string; unit?: string; detail: string; icon: React.ReactNode; accent?: boolean}) {
  return <div className={`metric ${accent ? 'accent' : ''}`}><div className="metric-label">{title}{icon}</div><div className="metric-value">{value}{unit && <span>{unit}</span>}</div><div className="metric-detail">{detail}</div></div>;
}

function Inspector({zone: z, mode, metric, onClose}: {zone: Zone; mode: string; metric: 'activity' | 'priority'; onClose: () => void}) {
  return <aside className="inspector" aria-label="Selected cell details"><div className="inspector-heading"><span className="eyebrow">CELL INSPECTOR</span><button className="icon-button" onClick={onClose} aria-label="Close cell inspector"><X size={15}/></button></div><h2>{placeName(z.country)}</h2><div className="cell-id"><Hexagon size={13}/>{z.id}</div><div className="inspector-score"><div><small>{metric === 'priority' ? 'PRIORITY' : 'ACTIVITY'} SCORE</small><strong>{scoreFor(z, metric).toFixed(1)}<span>/100</span></strong></div><span className={`level-tag ${scoreFor(z, metric) >= 65 ? 'elevated' : ''}`}>{scoreFor(z, metric) >= 65 ? 'Elevated' : 'Watch'}</span></div><dl><div><dt>Detections</dt><dd>{number(z.count)}</dd></div><div><dt>High confidence</dt><dd>{number(z.high_confidence)}</dd></div><div><dt>Max FRP</dt><dd>{number(z.max_frp)} MW</dd></div>{z.population != null && <div><dt>Residents in cell</dt><dd>{number(z.population)}</dd></div>}<div><dt>Cell area</dt><dd>{number(z.area_km2)} km²</dd></div></dl><div className="inspector-note">{mode === 'demo' ? 'Synthetic observations and population. For demonstration only.' : z.population != null ? `Population reference: ${z.population_year}. ${z.population_source}` : 'Population unavailable or insufficient raster coverage. Activity score only.'}</div><div className="inspector-coordinates">{Math.abs(z.latitude).toFixed(3)}° {z.latitude < 0 ? 'S' : 'N'} <span>/</span> {z.longitude.toFixed(3)}° E</div></aside>;
}
