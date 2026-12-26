import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCheck, X, RotateCcw, SlidersHorizontal, ShieldCheck } from 'lucide-react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceDot, ReferenceLine } from 'recharts'
import { useApi, useApp } from '../hooks'
import { api, inr, pct, fdate } from '../api'
import { Seg, Select, commOptions, Chip, Card, CardHead, Skel, Err, Empty, PageHead, Drawer, Btn, CTip } from '../components/ui'
import { burstFromEvent } from '../components/Burst'

const METHODS = { threshold: 'Day-over-day jump', zscore: 'Rolling z-score', isolation_forest: 'Isolation Forest' }
function Detail({ id, onChanged }) {
  const { data, loading } = useApi(id ? `/alerts/${id}` : null); const { toast } = useApp()
  if (loading || !data) return <Skel h={300} />
  const a = data.alert, s = data.source_record
  const set = async (st, e) => { await api.patch(`/alerts/${id}`, { status: st }); burstFromEvent(e, { kind: 'spark', colors: ['#2f9e6a', '#fde99d', '#fff'] }); toast(`Marked ${st}`); onChanged() }
  return <>
    <Chip tone={a.severity === 'high' ? 'red' : 'yellow'}>{a.severity} severity</Chip> <Chip>{a.price_type}</Chip>
    <h2 style={{ marginTop: 10 }}>{a.commodity_name}</h2><div className="sub" style={{ marginBottom: 16 }}>{a.market_name}, {a.district} · {fdate(a.observation_date)}</div>
    <div className="grid g3" style={{ marginBottom: 14 }}><div className="stat dark"><small>Observed</small><b>{inr(a.observed_value)}</b></div><div className="stat"><small>Baseline (30d)</small><b>{inr(a.baseline)}</b></div><div className="stat y"><small>Change</small><b>{pct(a.pct_change)}</b></div></div>
    <div style={{ height: 230 }}><ResponsiveContainer><LineChart data={data.series}><CartesianGrid vertical={false} /><XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} minTickGap={30} tick={{ fontSize: 12 }} /><YAxis domain={['auto', 'auto']} width={42} tick={{ fontSize: 12 }} /><Tooltip content={<CTip fmt={(v) => inr(v)} />} />
      <ReferenceLine y={a.baseline} stroke="#3f6db3" strokeDasharray="5 4" /><Line dataKey="price" name="Price" stroke="#0a0a0b" strokeWidth={2} dot={false} /><ReferenceDot x={a.observation_date} y={a.observed_value} r={7} fill="#d8403a" stroke="#fff" strokeWidth={2} /></LineChart></ResponsiveContainer></div>
    <div className="row" style={{ margin: '12px 0' }}>{a.alert_type.split('+').map((m) => <Chip key={m} tone="blue">{METHODS[m] || m}</Chip>)}{a.zscore != null && <Chip>z = {a.zscore}</Chip>}</div>
    <div className="note blue" style={{ marginBottom: 14 }}>ⓘ This flag marks an unusual price pattern. It does not establish a cause (supply shock, data entry error, or a genuine local event) — check the source record below.</div>
    {s && <div className="stat" style={{ marginBottom: 16 }}><small>Source record</small><div style={{ fontSize: 13.5, lineHeight: 1.7 }}>Source: <strong style={{ fontWeight: 500 }}>{s.source_name}</strong> · ID {s.source_record_id}<br />Original: min {s.min_price ?? '–'} · max {s.max_price ?? '–'} · modal {s.modal_price} ({s.unit})<br />Converted: {inr(s.std_modal)} per {s.std_unit} · quality: {s.quality_flag}<br />Collected {String(s.collected_at).slice(0, 16)}</div></div>}
    <div className="row"><Btn sm onClick={(e) => set('reviewed', e)}><CheckCheck size={15} />Mark reviewed</Btn><Btn sm variant="ghost" onClick={(e) => set('dismissed', e)}><X size={15} />Dismiss</Btn><Btn sm variant="ghost" onClick={(e) => set('new', e)}><RotateCcw size={15} />Reopen</Btn></div></>
}
export default function Alerts() {
  const { meta, toast } = useApp(); const [sp, setSp] = useSearchParams()
  const [st, setSt] = useState('new'); const [pt, setPt] = useState(''); const [sev, setSev] = useState(''); const [cid, setCid] = useState(''); const [days, setDays] = useState('90'); const [cfg, setCfg] = useState(false)
  const [par, setPar] = useState({ threshold_pct: 25, z_threshold: 3.5, contamination: .003, use_iforest: true }); const [busy, setBusy] = useState(false)
  const { data, loading, error, reload } = useApi('/alerts', { status: st || undefined, price_type: pt || undefined, severity: sev || undefined, commodity_id: cid || undefined, days: days || undefined, limit: 300 })
  const open = Number(sp.get('open')) || null
  const quick = async (id, status, e) => { e.stopPropagation(); burstFromEvent(e, { kind: 'spark', colors: status === 'reviewed' ? ['#2f9e6a', '#fde99d'] : ['#c8d9f1', '#fff'] }); await api.patch(`/alerts/${id}`, { status }); reload() }
  const rerun = async (e) => { setBusy(true); try { const r = await api.post('/alerts/detect', par); burstFromEvent(e, { kind: 'confetti' }); toast(`Detection complete · ${r.alerts} alerts from ${r.scanned.toLocaleString()} records`); reload() } catch (x) { toast(x.message, true) } finally { setBusy(false) } }
  return (
    <>
      <PageHead title="Anomaly Alerts" sub="Unusual price jumps found by transparent rules and an Isolation Forest. Review each flag against its source record before drawing conclusions." right={<Btn variant="ghost" onClick={() => setCfg(true)}><SlidersHorizontal size={17} />Detection settings</Btn>} />
      <div className="grid g3" style={{ marginBottom: 18 }}>
        <div className="stat dark"><small>Matching alerts</small><b>{data?.total ?? '…'}</b></div><div className="stat y"><small>High severity</small><b>{data?.high ?? '…'}</b></div><div className="stat b"><small>Awaiting review</small><b>{data?.new ?? '…'}</b></div></div>
      <Card>
        <div className="row" style={{ marginBottom: 16, alignItems: 'flex-end' }}>
          <div className="field"><label>Status</label><Seg sm value={st} onChange={setSt} options={[{ value: 'new', label: 'New' }, { value: 'reviewed', label: 'Reviewed' }, { value: 'dismissed', label: 'Dismissed' }, { value: '', label: 'All' }]} /></div>
          <Select label="Price type" value={pt} onChange={setPt} options={[{ value: '', label: 'Both' }, 'retail', 'wholesale']} />
          <Select label="Severity" value={sev} onChange={setSev} options={[{ value: '', label: 'Any' }, 'high', 'medium']} />
          <Select label="Commodity" value={cid} onChange={setCid} options={[{ value: '', label: 'All' }, ...commOptions(meta.commodities)]} />
          <Select label="Period" value={days} onChange={setDays} options={[{ value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }, { value: '365', label: 'Last year' }, { value: '', label: 'All time' }]} />
        </div>
        {error ? <Err msg={error} /> : loading ? <Skel h={300} /> : !data.rows.length ? <Empty><ShieldCheck size={34} style={{ opacity: .45 }} /><p>No alerts match these filters.</p></Empty> :
          <div className="scroll-x" style={{ maxHeight: 640, overflowY: 'auto' }}><table className="t"><thead><tr><th>Date</th><th>Commodity</th><th>Market</th><th>Type</th><th>Method</th><th className="num">Baseline</th><th className="num">Observed</th><th className="num">Change</th><th>Severity</th><th>Status</th><th /></tr></thead><tbody>
            {data.rows.map((a) => <tr key={a.alert_id} className="click" onClick={() => setSp({ open: a.alert_id })}><td>{fdate(a.observation_date)}</td><td>{a.commodity_name}</td><td>{a.market_name}</td><td>{a.price_type}</td>
              <td>{a.alert_type.split('+').map((m) => <Chip key={m} tone="blue">{(METHODS[m] || m).split(' ')[0]}</Chip>)}</td><td className="num">{inr(a.baseline)}</td><td className="num">{inr(a.observed_value)}</td>
              <td className={`num ${a.pct_change > 0 ? 'up' : 'down'}`}><b style={{ fontWeight: 500 }}>{pct(a.pct_change)}</b></td><td><Chip tone={a.severity === 'high' ? 'red' : 'yellow'}>{a.severity}</Chip></td><td><Chip tone={a.status === 'new' ? 'peach' : a.status === 'reviewed' ? 'green' : 'grey'}>{a.status}</Chip></td>
              <td><span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>{a.status !== 'reviewed' && <button className="icon-btn" style={{ width: 34, height: 34 }} title="Mark reviewed" onClick={(e) => quick(a.alert_id, 'reviewed', e)}><CheckCheck size={15} /></button>}{a.status !== 'dismissed' && <button className="icon-btn" style={{ width: 34, height: 34 }} title="Dismiss" onClick={(e) => quick(a.alert_id, 'dismissed', e)}><X size={15} /></button>}</span></td></tr>)}</tbody></table></div>}
      </Card>
      <Drawer open={!!open} onClose={() => setSp({})}><Detail id={open} onChanged={reload} /></Drawer>
      <Drawer open={cfg} onClose={() => setCfg(false)}>
        <h2>Detection settings</h2><p className="sub">Rules are deliberately simple so analysts can explain every flag. Re-running keeps your review decisions.</p>
        {[['threshold_pct', 'Day-over-day jump threshold (%)', 5, 60, 1], ['z_threshold', 'Rolling z-score threshold (σ)', 2, 6, .1], ['contamination', 'Isolation Forest contamination', .001, .02, .001]].map(([k, l, mn, mx, step]) => <div className="field" key={k} style={{ margin: '18px 0' }}><label>{l}: <b>{par[k]}</b></label><input type="range" min={mn} max={mx} step={step} value={par[k]} onChange={(e) => setPar({ ...par, [k]: Number(e.target.value) })} style={{ accentColor: '#0a0a0b' }} /></div>)}
        <label className="row" style={{ margin: '10px 0 22px', cursor: 'pointer' }}><input type="checkbox" checked={par.use_iforest} onChange={(e) => setPar({ ...par, use_iforest: e.target.checked })} style={{ width: 18, height: 18, accentColor: '#0a0a0b' }} />Include Isolation Forest (ML) detector</label>
        <Btn onClick={rerun} disabled={busy} burst>{busy ? <><span className="spin" />Scanning…</> : 'Re-run detection'}</Btn></Drawer>
    </>
  )
}
