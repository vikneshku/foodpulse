import { useState } from 'react'
import { FileDown, FileSpreadsheet } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, ReferenceLine } from 'recharts'
import { useApi, useApp } from '../hooks'
import { api, inr, pct, fdate } from '../api'
import { Seg, Chip, Card, CardHead, Skel, Err, Empty, PageHead, Btn, CTip } from '../components/ui'
import { burstFromEvent } from '../components/Burst'

export default function Reports() {
  const { priceType, setPriceType, meta, toast } = useApp(); const [period, setPeriod] = useState('weekly'); const [end, setEnd] = useState(''); const [busy, setBusy] = useState('')
  const { data: r, loading, error } = useApi('/report', { period, price_type: priceType, end: end || undefined })
  const dl = async (fmt, e) => { setBusy(fmt); burstFromEvent(e, { kind: 'confetti' }); try { const n = await api.download('/report/export', { format: fmt, period, price_type: priceType, end: end || undefined }); toast(`Downloaded ${n}`) } catch (x) { toast(x.message, true) } finally { setBusy('') } }
  const top = [...(r?.summary ?? [])].sort((a, b) => Math.abs(b.change_pct ?? 0) - Math.abs(a.change_pct ?? 0)).slice(0, 24)
  return (
    <>
      <PageHead title="Reports & Export" sub="Daily, weekly and monthly summaries with source coverage, missing-data notes and limitations. Export to PDF or Excel." right={<><Btn variant="black" onClick={(e) => dl('pdf', e)} disabled={!!busy}><FileDown size={18} />{busy === 'pdf' ? 'Building…' : 'Export PDF'}</Btn><Btn variant="yellow" onClick={(e) => dl('xlsx', e)} disabled={!!busy}><FileSpreadsheet size={18} />{busy === 'xlsx' ? 'Building…' : 'Export Excel'}</Btn></>} />
      <div className="row" style={{ marginBottom: 18, alignItems: 'flex-end' }}>
        <div className="field"><label>Period</label><Seg value={period} onChange={setPeriod} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} /></div>
        <div className="field"><label>Price type</label><Seg value={priceType} onChange={setPriceType} options={[{ value: 'retail', label: 'Retail' }, { value: 'wholesale', label: 'Wholesale' }]} /></div>
        <div className="field"><label>Period ends</label><input className="input" type="date" min={meta.start} max={meta.end} value={end || meta.end} onChange={(e) => setEnd(e.target.value)} /></div>
      </div>
      {error ? <Err msg={error} /> : loading ? <Skel h={420} r={28} /> : <>
        {r.simulated && <div className="note red" style={{ marginBottom: 16 }}>⚠ This report contains SIMULATED demonstration data. Exports carry the same notice.</div>}
        <Card i={0}><CardHead title={`${period[0].toUpperCase() + period.slice(1)} report · ${fdate(r.start)} → ${fdate(r.end)}`} right={<div className="row"><Chip>{r.price_type}</Chip>{r.basket_yoy != null && <Chip tone="yellow">Basket YoY {pct(r.basket_yoy)}</Chip>}<Chip tone="grey">{r.generated}</Chip></div>} />
          <div style={{ height: 250 }}><ResponsiveContainer><BarChart data={top}><CartesianGrid vertical={false} /><XAxis dataKey="commodity" tick={{ fontSize: 11 }} interval={0} angle={-35} textAnchor="end" height={64} /><YAxis unit="%" width={44} tick={{ fontSize: 12 }} /><ReferenceLine y={0} stroke="#999" /><Tooltip content={<CTip fmt={(v) => pct(v)} />} /><Bar dataKey="change_pct" name="Change vs previous period" radius={[8, 8, 3, 3]}>{top.map((x, i) => <Cell key={i} fill={(x.change_pct ?? 0) >= 0 ? '#ee6a45' : '#8fb0e0'} />)}</Bar></BarChart></ResponsiveContainer></div>
          <div className="scroll-x"><table className="t"><thead><tr><th>Commodity</th><th>Category</th><th className="num">Previous avg</th><th className="num">Current avg</th><th className="num">Change</th><th className="num">Days with data</th><th className="num">Missing</th></tr></thead><tbody>{r.summary.map((x) => <tr key={x.commodity_id}><td>{x.commodity}</td><td>{x.category}</td><td className="num">{inr(x.previous)}</td><td className="num">{inr(x.current)} <span className="sub">/{x.unit}</span></td><td className={`num ${x.change_pct > 0 ? 'up' : 'down'}`}>{pct(x.change_pct)}</td><td className="num">{x.days_with_data}</td><td className="num">{x.missing_days}</td></tr>)}</tbody></table></div></Card>
        <div className="grid g2" style={{ marginTop: 18 }}>
          <Card i={1}><CardHead title="Market comparison" /><div className="scroll-x"><table className="t"><thead><tr><th>Commodity</th><th>Lowest</th><th>Highest</th><th className="num">Spread</th></tr></thead><tbody>{r.comparison.map((c) => <tr key={c.commodity}><td>{c.commodity}</td><td>{c.lowest_market}<br /><span className="sub">{inr(c.lowest_price)}</span></td><td>{c.highest_market}<br /><span className="sub">{inr(c.highest_price)}</span></td><td className="num">{inr(c.spread)}</td></tr>)}</tbody></table></div></Card>
          <Card i={2}><CardHead title="Flagged anomalies in period" />{r.alerts.length ? <div className="scroll-x" style={{ maxHeight: 360, overflowY: 'auto' }}><table className="t"><tbody>{r.alerts.slice(0, 15).map((a, i) => <tr key={i}><td>{fdate(a.date)}</td><td>{a.commodity}<br /><span className="sub">{a.market}</span></td><td className={`num ${a.pct_change > 0 ? 'up' : 'down'}`}>{pct(a.pct_change)}</td><td><Chip tone={a.severity === 'high' ? 'red' : 'yellow'}>{a.severity}</Chip></td></tr>)}</tbody></table></div> : <Empty>No anomalies flagged in this period.</Empty>}</Card>
        </div>
        {r.forecasts.length > 0 && <Card style={{ marginTop: 18 }} i={3}><CardHead title="Latest stored forecasts (national average)" /><div className="scroll-x"><table className="t"><thead><tr><th>Commodity</th><th>Model</th><th>Version</th><th>Window</th><th className="num">Avg forecast</th><th className="num">Range</th></tr></thead><tbody>{r.forecasts.map((f) => <tr key={f.run_id}><td>{f.commodity}</td><td>{f.model}</td><td>{f.version}</td><td>{fdate(f.from_date)} → {fdate(f.to_date)}</td><td className="num">{inr(f.avg_pred)}</td><td className="num">{inr(f.avg_low)} – {inr(f.avg_high)}</td></tr>)}</tbody></table></div></Card>}
        <div className="note" style={{ marginTop: 18, flexDirection: 'column' }}><b style={{ fontWeight: 500 }}>Source coverage:</b> {r.sources.map((s) => `${s.source_name} (${s.n.toLocaleString()} rows, ${s.markets} markets)`).join(' · ') || 'none'}{r.notes.map((n, i) => <div key={i}>• {n}</div>)}</div></>}
    </>
  )
}
