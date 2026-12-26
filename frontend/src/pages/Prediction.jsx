import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Sparkles, FlaskConical } from 'lucide-react'
import { ResponsiveContainer, ComposedChart, Line, Area, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from 'recharts'
import { useApi, useApp } from '../hooks'
import { api, inr, pct, fdate } from '../api'
import { Seg, Select, commOptions, Chip, Card, CardHead, Skel, Err, Empty, PageHead, Btn, CTip } from '../components/ui'
import { burst } from '../components/Burst'

const STEPS = ['Preparing daily series', 'Training ARIMA', 'Training Random Forest', 'Training XGBoost', 'Rolling-origin evaluation', 'Refitting best model']
export default function Prediction() {
  const { meta, toast, priceType: ctxPT } = useApp(); const [sp] = useSearchParams()
  const [pt, setPt] = useState('wholesale'); const wc = meta.commodities.filter((c) => ['Vegetables', 'Fruits', 'Cereals', 'Pulses'].includes(c.category))
  const list = pt === 'wholesale' ? wc : meta.commodities
  const [cid, setCid] = useState(1); const [mid, setMid] = useState(''); const [h, setH] = useState(7)
  const [res, setRes] = useState(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState(null); const [step, setStep] = useState(0)
  const runs = useApi('/forecast/runs', { limit: 8 }, [res?.run_id]); const btn = useRef(null)
  const cidOk = list.some((c) => c.commodity_id === Number(cid)) ? Number(cid) : list[0].commodity_id
  const run = async () => {
    setBusy(true); setErr(null); setStep(0); const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 2300)
    try { const r = await api.post('/forecast/run', { commodity_id: cidOk, price_type: pt, market_id: mid ? Number(mid) : null, horizon: h }); setRes(r)
      const b = btn.current?.getBoundingClientRect(); burst(b ? b.left + b.width / 2 : innerWidth / 2, b ? b.top : 300, { kind: 'confetti' }); toast(`Forecast ready · ${r.best_model}`) }
    catch (e) { setErr(e.message); toast(e.message, true) } finally { clearInterval(t); setBusy(false) }
  }
  const auto = useRef(false); useEffect(() => { if (sp.get('auto') && !auto.current) { auto.current = true; run() } }, [])
  const chart = res ? [...res.history.map((x) => ({ date: x.date, actual: x.price })), ...(res.history.length ? [{ date: res.history.at(-1).date, fc: res.history.at(-1).price, band: [res.history.at(-1).price, res.history.at(-1).price] }] : []).slice(0, 0),
    ...res.forecast.map((f) => ({ date: f.date, fc: f.pred, band: [f.lower, f.upper] }))] : []
  if (res && chart.length) { const i = res.history.length - 1; chart[i] = { ...chart[i], fc: chart[i].actual, band: [chart[i].actual, chart[i].actual] } }
  const verdictTone = { beats: 'green', matches: 'yellow', trails: 'red' }[res?.verdict]
  return (
    <>
      <PageHead title="Price Prediction" sub="Short-term forecasts from ARIMA, Random Forest and XGBoost, validated on held-out days and compared with a naive baseline. Estimates, not guarantees." />
      <Card i={0}>
        <div className="row" style={{ alignItems: 'flex-end', gap: 16 }}>
          <div className="field"><label>Price type</label><Seg value={pt} onChange={setPt} options={[{ value: 'wholesale', label: 'Wholesale' }, { value: 'retail', label: 'Retail' }]} /></div>
          <Select label="Commodity" value={cidOk} onChange={setCid} options={commOptions(list)} />
          <Select label="Scope" value={mid} onChange={setMid} options={[{ value: '', label: 'National average' }, ...meta.markets.map((m) => ({ value: m.market_id, label: m.market_name }))]} />
          <div className="field"><label>Horizon</label><Seg value={h} onChange={setH} options={[{ value: 1, label: '1d' }, { value: 3, label: '3d' }, { value: 7, label: '7d' }, { value: 14, label: '14d' }]} /></div>
          <span ref={btn} style={{ marginLeft: 'auto' }}><Btn onClick={run} disabled={busy} burst><Sparkles size={18} />{busy ? 'Training…' : 'Run Forecast'}</Btn></span>
        </div>
        {busy && <div style={{ marginTop: 20 }}><div className="row" style={{ gap: 18 }}>{STEPS.map((s, i) => <span key={s} className="row" style={{ gap: 8, opacity: i <= step ? 1 : .35, transition: '.4s' }}>{i < step ? <span style={{ color: '#2f9e6a' }}>✓</span> : i === step ? <span className="spin" /> : <span className="step-orb" style={{ opacity: .3 }} />}{s}</span>)}</div>
          <div className="sub" style={{ marginTop: 8, fontSize: 12.5 }}>Models are trained and evaluated live on the server (≈10–20 s). Steps show what the pipeline does, in order.</div></div>}
      </Card>
      {err && <div style={{ marginTop: 16 }}><Err msg={err} /></div>}
      {!res && !busy && !err && <Card style={{ marginTop: 18 }} i={1}><Empty><FlaskConical size={34} style={{ opacity: .5 }} /><p>Pick a commodity and run a forecast. Every run is stored (model, version, metrics) for reproducibility.</p></Empty></Card>}
      {res && <>
        <div className="grid g4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', margin: '18px 0' }}>
          <div className="stat dark"><small>Selected model</small><b style={{ fontSize: 21 }}>{res.best_model}</b></div>
          <div className="stat y"><small>Test MAE · RMSE</small><b>{res.models.find((m) => m.selected).test.mae} · {res.models.find((m) => m.selected).test.rmse}</b></div>
          <div className="stat b"><small>Test MAPE</small><b>{res.models.find((m) => m.selected).test.mape}%</b></div>
          <div className="stat"><small>vs naive baseline</small><b><Chip tone={verdictTone}>{res.verdict}</Chip> {pct(res.improvement_vs_naive_pct)}</b></div>
          <div className="stat"><small>Model version</small><b style={{ fontSize: 16 }}>{res.model_version}</b></div>
        </div>
        <Card i={1}><CardHead title={`${res.commodity} · next ${res.horizon} day${res.horizon > 1 ? 's' : ''}`} right={<Chip>{res.price_type} · ₹/{res.unit}</Chip>} />
          <div style={{ height: 360 }}><ResponsiveContainer><ComposedChart data={chart}><defs><linearGradient id="gb" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#c8d9f1" stopOpacity=".95" /><stop offset="1" stopColor="#c8d9f1" stopOpacity=".35" /></linearGradient></defs>
            <CartesianGrid vertical={false} /><XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} minTickGap={36} tick={{ fontSize: 12 }} /><YAxis domain={['auto', 'auto']} width={46} tick={{ fontSize: 12 }} /><Tooltip content={<CTip fmt={(v) => (Array.isArray(v) ? `${inr(v[0])} – ${inr(v[1])}` : inr(v))} />} />
            <ReferenceLine x={res.train_end} stroke="#999" strokeDasharray="4 4" label={{ value: 'last observed', fontSize: 11, fill: '#777', position: 'insideTopLeft' }} />
            <Area dataKey="band" name="95% interval" stroke="none" fill="url(#gb)" /><Line dataKey="actual" name="Observed" stroke="#0a0a0b" strokeWidth={2.2} dot={false} /><Line dataKey="fc" name="Forecast" stroke="#ee6a45" strokeWidth={2.6} strokeDasharray="6 4" dot={{ r: 4, fill: '#ee6a45' }} /></ComposedChart></ResponsiveContainer></div></Card>
        <div className="grid g2" style={{ marginTop: 18 }}>
          <Card i={2}><CardHead title="Forecast table" /><table className="t"><thead><tr><th>Date</th><th className="num">Predicted</th><th className="num">Lower</th><th className="num">Upper</th></tr></thead><tbody>{res.forecast.map((f) => <tr key={f.date}><td>{fdate(f.date)}</td><td className="num"><b style={{ fontWeight: 500 }}>{inr(f.pred)}</b></td><td className="num">{inr(f.lower)}</td><td className="num">{inr(f.upper)}</td></tr>)}</tbody></table></Card>
          <Card i={3}><CardHead title="Model comparison" right={<Chip tone="grey">chronological split · rolling-origin</Chip>} /><div className="scroll-x"><table className="t"><thead><tr><th>Model</th><th className="num">Val RMSE</th><th className="num">Test MAE</th><th className="num">Test RMSE</th><th className="num">Test MAPE</th></tr></thead><tbody>
            {res.models.map((m) => <tr key={m.name} className={m.baseline ? 'muted' : ''} style={m.selected ? { background: '#fff7d6' } : null}><td>{m.name} {m.selected && <Chip tone="dark">selected</Chip>} {m.baseline && <Chip tone="grey">baseline</Chip>}</td><td className="num">{m.val.rmse}</td><td className="num">{m.test.mae}</td><td className="num">{m.test.rmse}</td><td className="num">{m.test.mape}%</td></tr>)}</tbody></table></div></Card>
        </div>
        <Card style={{ marginTop: 18 }} i={4}><CardHead title="Backtest · last test origin (forecast vs what actually happened)" />
          <div style={{ height: 220 }}><ResponsiveContainer><ComposedChart data={res.backtest}><CartesianGrid vertical={false} /><XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={{ fontSize: 12 }} /><YAxis domain={['auto', 'auto']} width={46} tick={{ fontSize: 12 }} /><Tooltip content={<CTip fmt={(v) => inr(v)} />} /><Line dataKey="actual" name="Actual" stroke="#0a0a0b" strokeWidth={2.2} /><Line dataKey="pred" name="Predicted" stroke="#3f6db3" strokeWidth={2.2} strokeDasharray="5 4" /></ComposedChart></ResponsiveContainer></div></Card>
        <div className="note" style={{ marginTop: 14, flexDirection: 'column' }}>{res.notes.map((n, i) => <div key={i}>• {n}</div>)}<div>• Training window {fdate(res.train_start)} → {fdate(res.train_end)} ({res.n_obs} days).</div></div></>}
      {runs.data?.length > 0 && <Card style={{ marginTop: 18 }} i={5}><CardHead title="Stored forecast runs" /><div className="scroll-x"><table className="t"><thead><tr><th>Run</th><th>Commodity</th><th>Type</th><th>Horizon</th><th>Model</th><th>Version</th><th>Trained to</th><th>Created</th></tr></thead><tbody>{runs.data.map((r) => <tr key={r.run_id}><td>#{r.run_id}</td><td>{r.commodity_name}</td><td>{r.price_type}</td><td>{r.horizon}d</td><td>{r.best_model}</td><td>{r.model_version}</td><td>{r.train_end}</td><td>{r.created_at.slice(0, 16)}</td></tr>)}</tbody></table></div></Card>}
    </>
  )
}
