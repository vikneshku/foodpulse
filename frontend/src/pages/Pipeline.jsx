import { useRef, useState } from 'react'
import { Upload, CloudDownload, RefreshCw, Gauge, DatabaseZap } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from 'recharts'
import { useApi, useApp } from '../hooks'
import { api, compact, fdate } from '../api'
import { Seg, Select, Chip, Card, CardHead, Skel, Err, Empty, PageHead, Btn, Num, CTip } from '../components/ui'
import { burstFromEvent } from '../components/Burst'

function Flow({ s }) {
  const t = s.totals.reduce((a, x) => a + x.n, 0); const run = s.runs[0]
  const nodes = [['Data sources', 'Agmarknet · DCA · weather', `${s.sources.length} registered`], ['Ingestion', 'CSV / API · raw kept', `${compact(s.rates.ingested)} read`], ['Processing', 'validate · dedupe · convert', `${s.rates.valid_rate ?? '–'}% valid`],
    ['Storage', 'Parquet + SQL database', `${compact(t)} rows`], ['Analytics & ML', 'anomaly · forecasting', `${s.alerts} alerts · ${s.forecast_runs} runs`], ['Application', 'API + dashboards + export', 'live']]
  const W = 1100, step = 178, y = 70
  return <svg className="flow" viewBox={`0 0 ${W} 150`} style={{ width: '100%' }} role="img" aria-label="Pipeline architecture">
    <defs><marker id="ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#0a0a0b" /></marker></defs>
    {nodes.map((n, i) => { const x = 14 + i * step; return <g key={n[0]} style={{ animation: `pop .6s ${i * 90}ms both` }}>
      {i < nodes.length - 1 && <><line id={`l${i}`} x1={x + 150} y1={y} x2={x + step - 2} y2={y} stroke="#0a0a0b" strokeWidth="1.6" strokeDasharray="4 5" markerEnd="url(#ar)"><animate attributeName="stroke-dashoffset" from="18" to="0" dur="1s" repeatCount="indefinite" /></line>
        <circle r="4.5" fill="#ee6a45"><animateMotion dur={`${1.6 + (i % 3) * .3}s`} repeatCount="indefinite" path={`M${x + 150} ${y} L${x + step - 8} ${y}`} /></circle></>}
      <rect x={x} y={y - 46} width="150" height="92" rx="22" fill={i === 2 || i === 4 ? '#fde99d' : i === 3 ? '#c8d9f1' : '#fff'} stroke="#0a0a0b" strokeOpacity=".15" />
      <text x={x + 75} y={y - 20} textAnchor="middle" fontSize="15.5" fontWeight="500">{n[0]}</text><text x={x + 75} y={y} textAnchor="middle" fontSize="11" fill="#555">{n[1]}</text><text x={x + 75} y={y + 26} textAnchor="middle" fontSize="13" fontWeight="500" fill="#0a0a0b">{n[2]}</text></g> })}
  </svg>
}

export default function Pipeline() {
  const { toast, reloadMeta } = useApp(); const { data: s, loading, error, reload } = useApi('/pipeline/status'); const qr = useApi('/quarantine', { limit: 12 })
  const [busy, setBusy] = useState(''); const [file, setFile] = useState(null); const [over, setOver] = useState(false); const [src, setSrc] = useState('USER_UPLOAD'); const [mode, setMode] = useState('add'); const [eng, setEng] = useState('pandas')
  const [key, setKey] = useState(''); const [bench, setBench] = useState(null); const fi = useRef(null)
  const act = async (name, fn, e, ok) => { setBusy(name); try { const r = await fn(); burstFromEvent(e, { kind: 'confetti' }); toast(ok(r)); reload(); reloadMeta(); qr.reload(); return r } catch (x) { toast(x.message, true) } finally { setBusy('') } }
  const doImport = (e) => { if (!file) return toast('Choose a CSV file first', true); const f = new FormData(); f.append('file', file); f.append('source_name', src); f.append('mode', mode); f.append('engine_name', eng)
    act('import', () => api.upload('/pipeline/import', f), e, (r) => `Imported ${r.loaded.toLocaleString()} ${r.kind} rows · ${r.quarantined} quarantined`) }
  const reseed = (e) => act('reseed', async () => { await api.post('/pipeline/reseed'); await new Promise((r) => setTimeout(r, 500)); for (;;) { const h = await api.get('/health'); if (h.ready) return h; await new Promise((r) => setTimeout(r, 1500)) } }, e, () => 'Pipeline re-run complete')
  if (error) return <Err msg={error} />
  const reasons = Object.entries(s?.rates?.quarantine_reasons ?? {}).map(([k, v]) => ({ reason: k.replaceAll('_', ' '), count: v })).sort((a, b) => b.count - a.count)
  const last = s?.runs?.find((r) => !r.file_name.toLowerCase().includes('weather')) ?? s?.runs?.[0]
  return (
    <>
      <PageHead title="Data Pipeline & Settings" sub="From raw files to analytics: what was ingested, what was rejected and why, how fresh the data is — and the tools to bring in real data." right={<Chip tone="dark">DB: {s?.database ?? '…'}</Chip>} />
      {loading ? <Skel h={170} r={28} /> : <Card i={0}><CardHead title="Architecture · live status" right={<Chip tone="grey">last run {last ? `${last.duration_s}s · ${last.engine}` : '–'}</Chip>} /><Flow s={s} /></Card>}
      {s && <>
        <div className="grid g4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', margin: '18px 0' }}>
          <div className="stat dark"><small>Records ingested</small><b><Num v={s.rates.ingested} /></b></div><div className="stat y"><small>Valid rate</small><b><Num v={s.rates.valid_rate} d={2} suffix="%" /></b></div>
          <div className="stat b"><small>Duplicate rate</small><b><Num v={s.rates.duplicate_rate} d={2} suffix="%" /></b></div><div className="stat"><small>Freshness (days behind today)</small><b><Num v={s.freshness_days} /></b></div>
          <div className="stat"><small>Throughput (last run)</small><b><Num v={last?.throughput_rps} /> <span className="sub">rec/s</span></b></div></div>
        <Card i={1}><CardHead title="The five Vs of this dataset" /><div className="grid g4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))' }}>
          {[['Volume', `${compact(s.totals.reduce((a, x) => a + x.n, 0))} price rows + ${compact(s.weather_records)} weather rows`], ['Velocity', `Daily updates · latest data ${s.freshness_days}d behind`], ['Variety', 'Wholesale, retail, arrivals, rainfall, temperature'], ['Veracity', `${s.rates.valid_rate}% valid · every row keeps source + record id`], ['Value', `${s.alerts} alerts · ${s.forecast_runs} forecast runs`]].map(([k, v]) => <div className="stat" key={k}><small>{k}</small><div style={{ fontSize: 14.5, lineHeight: 1.4, marginTop: 4 }}>{v}</div></div>)}</div></Card>
        <div className="grid g2" style={{ marginTop: 18 }}>
          <Card i={2}><CardHead title="Why rows were quarantined" right={<Chip tone="grey">kept in data/quarantine, never silently dropped</Chip>} />{reasons.length ? <div style={{ height: 250 }}><ResponsiveContainer><BarChart data={reasons} layout="vertical" margin={{ left: 30 }}><CartesianGrid horizontal={false} /><XAxis type="number" tick={{ fontSize: 12 }} /><YAxis type="category" dataKey="reason" width={150} tick={{ fontSize: 12 }} /><Tooltip content={<CTip />} /><Bar dataKey="count" name="rows" radius={[0, 8, 8, 0]}>{reasons.map((_, i) => <Cell key={i} fill={['#0a0a0b', '#ee6a45', '#8fb0e0', '#fbdd72'][i % 4]} />)}</Bar></BarChart></ResponsiveContainer></div> : <Empty>Nothing quarantined.</Empty>}</Card>
          <Card i={3}><CardHead title="Sample quarantined rows" /><div className="scroll-x" style={{ maxHeight: 250, overflow: 'auto' }}><table className="t"><thead><tr><th>Reason</th><th>Commodity (raw)</th><th>Market (raw)</th><th>Date</th><th className="num">Price</th></tr></thead><tbody>{(qr.data ?? []).map((r, i) => <tr key={i}><td><Chip tone="red">{String(r.reason).replaceAll('_', ' ')}</Chip></td><td>{r.commodity_src}</td><td>{r.market_src}</td><td>{r.date}</td><td className="num">{r.modal ?? '–'}</td></tr>)}</tbody></table></div></Card>
        </div>
        <Card style={{ marginTop: 18 }} i={4}><CardHead title="Pipeline runs" /><div className="scroll-x"><table className="t"><thead><tr><th>#</th><th>Source</th><th>File</th><th>Engine</th><th className="num">Ingested</th><th className="num">Valid</th><th className="num">Quarantined</th><th className="num">Duplicates</th><th className="num">Loaded</th><th className="num">Seconds</th><th>Stage timings (s)</th></tr></thead><tbody>
          {s.runs.map((r) => <tr key={r.run_id}><td>{r.run_id}</td><td><Chip tone={r.source_name === 'SIMULATED' ? 'peach' : 'dark'}>{r.source_name}</Chip></td><td>{r.file_name}</td><td>{r.engine}</td><td className="num">{r.records_ingested.toLocaleString()}</td><td className="num">{r.records_valid.toLocaleString()}</td><td className="num">{r.records_quarantined}</td><td className="num">{r.duplicates_removed}</td><td className="num">{r.records_loaded.toLocaleString()}</td><td className="num">{r.duration_s}</td><td className="sub">{Object.entries(r.stages).map(([k, v]) => `${k.replace('_s', '')} ${v}`).join(' · ')}</td></tr>)}</tbody></table></div></Card>

        <h2 className="sec">Bring in real data</h2>
        <div className="grid g2">
          <Card i={5}><CardHead icon={<Upload size={17} />} title="Import a CSV" />
            <div className={`drop ${over ? 'over' : ''}`} onClick={() => fi.current.click()} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); setFile(e.dataTransfer.files[0]) }}>
              <input ref={fi} type="file" accept=".csv" hidden onChange={(e) => setFile(e.target.files[0])} /><Upload size={26} style={{ opacity: .5 }} /><div style={{ marginTop: 8 }}>{file ? <b style={{ fontWeight: 500 }}>{file.name}</b> : 'Drop a .csv here or click to browse'}</div><div className="sub" style={{ fontSize: 12.5 }}>Agmarknet layout (Market, Commodity, Variety, Arrival_Date, Min/Max/Modal_Price), DCA retail (Centre, Commodity, Date, Retail_Price, Unit) or weather (location, date, rainfall_mm)</div></div>
            <div className="row" style={{ margin: '16px 0', alignItems: 'flex-end' }}><div className="field"><label>Source name</label><input className="input" value={src} onChange={(e) => setSrc(e.target.value)} /></div>
              <Select label="Existing demo data" value={mode} onChange={setMode} options={[{ value: 'add', label: 'Keep simulated data' }, { value: 'replace_simulated', label: 'Replace simulated data' }]} />
              <Select label="Engine" value={eng} onChange={setEng} options={[{ value: 'pandas', label: 'pandas' }, ...(s.spark ? [{ value: 'spark', label: 'PySpark' }] : [])]} /></div>
            <Btn onClick={doImport} disabled={busy === 'import'} burst>{busy === 'import' ? <><span className="spin" />Processing…</> : 'Run pipeline on file'}</Btn></Card>
          <Card i={6}><CardHead icon={<CloudDownload size={17} />} title="Fetch from open APIs" />
            <div className="field"><label>data.gov.in API key (Agmarknet mandi prices){s.datagov_key_set ? ' · key found in .env' : ''}</label><input className="input" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="paste key or set DATAGOV_API_KEY in .env" /></div>
            <div className="row" style={{ margin: '14px 0' }}><Btn onClick={(e) => act('dg', () => api.post('/pipeline/fetch', { source: 'datagov', api_key: key }), e, (r) => `Fetched ${r.fetched} records · loaded ${r.loaded}`)} disabled={!!busy}>{busy === 'dg' ? <span className="spin" /> : null}Fetch mandi prices</Btn>
              <Btn variant="ghost" onClick={(e) => act('om', () => api.post('/pipeline/fetch', { source: 'openmeteo' }), e, (r) => `Loaded ${r.loaded} weather rows`)} disabled={!!busy}>{busy === 'om' ? <span className="spin" /> : null}Fetch Open-Meteo weather</Btn></div>
            <div className="note blue">ⓘ Needs internet access. Respect each provider’s terms of use. Real files from other markets are added automatically; commodities outside the 12-item basket are quarantined as “unmapped commodity”.</div>
            <div className="row" style={{ marginTop: 16 }}><Btn variant="ghost" sm onClick={reseed} disabled={!!busy}><RefreshCw size={15} />Rebuild simulated demo data</Btn>
              <Btn variant="ghost" sm onClick={(e) => act('bench', () => api.post('/pipeline/benchmark').then(setBench), e, () => 'Benchmark finished')} disabled={!!busy}><Gauge size={15} />{busy === 'bench' ? 'Benchmarking…' : 'Benchmark pandas vs Spark'}</Btn></div>
            {bench && <div style={{ marginTop: 14 }}>{bench.results.map((b) => <div key={b.engine} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line-2)' }}><span>{b.engine}</span>{b.error ? <span className="sub">{b.error}</span> : <span><b style={{ fontWeight: 500 }}>{b.records_per_s.toLocaleString()}</b> rec/s · {b.seconds}s · {b.valid.toLocaleString()} valid</span>}</div>)}<div className="sub" style={{ fontSize: 12.5, marginTop: 8 }}>{bench.note}</div></div>}</Card>
        </div>
        <Card style={{ marginTop: 18 }} i={7}><CardHead icon={<DatabaseZap size={17} />} title="Data source register" /><div className="scroll-x"><table className="t"><thead><tr><th>Source</th><th>Used for</th><th>Unit</th><th>Update</th><th>Access</th></tr></thead><tbody>{s.sources.map((x) => <tr key={x.name}><td><b style={{ fontWeight: 500 }}>{x.url ? <a href={x.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>{x.name}</a> : x.name}</b></td><td style={{ whiteSpace: 'normal' }}>{x.use}</td><td>{x.unit}</td><td>{x.update}</td><td>{x.access}</td></tr>)}</tbody></table></div></Card></>}
    </>
  )
}
