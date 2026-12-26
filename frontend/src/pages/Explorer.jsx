import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Search } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { useApi, useApp } from '../hooks'
import { api, inr, pct, fdate, ago, unitLabel } from '../api'
import { Seg, Select, Chip, Card, CardHead, Skel, Err, Empty, PageHead, Drawer, Btn, CTip } from '../components/ui'
import { Sparkline } from '../components/Gauges'
import { burstFromEvent } from '../components/Burst'

export default function Explorer() {
  const { priceType, setPriceType, meta, toast } = useApp(); const [sp, setSp] = useSearchParams()
  const cards = useApi('/commodities/cards', { price_type: priceType })
  const [cat, setCat] = useState('All'); const [q, setQ] = useState(''); const [district, setDistrict] = useState('All'); const [open, setOpen] = useState(null)
  const sel = Number(sp.get('commodity')) || null
  useEffect(() => { if (!sel && cards.data?.length) setSp({ commodity: cards.data[0].id }, { replace: true }) }, [cards.data, sel])
  const cur = cards.data?.find((c) => c.id === sel)
  const ex = useApi(sel ? '/explorer' : null, { commodity_id: sel, price_type: priceType, district: district === 'All' ? undefined : district })
  const tr = useApi(open ? '/analytics/trend' : null, { commodity_id: sel, price_type: priceType, market_id: open?.market_id })
  const cats = ['All', ...new Set((cards.data ?? []).map((c) => c.category))]
  const list = (cards.data ?? []).filter((c) => (cat === 'All' || c.category === cat) && c.name.toLowerCase().includes(q.toLowerCase()))
  const mid = (m) => meta.markets.find((x) => x.market_name === m)?.market_id
  const csv = (e) => { burstFromEvent(e, { kind: 'confetti' }); window.open(api.url('/export/prices.csv', { commodity_id: sel, price_type: priceType }), '_blank'); toast('Preparing CSV export…') }
  return (
    <>
      <PageHead title="Commodity Explorer" sub="Search a commodity, see the latest price in every reporting market, inspect min / max / modal values and open the full price history." right={<Seg value={priceType} onChange={setPriceType} options={[{ value: 'retail', label: 'Retail' }, { value: 'wholesale', label: 'Wholesale' }]} />} />
      <div className="row" style={{ marginBottom: 16 }}>
        <div className="search-box" style={{ height: 44, minWidth: 260 }}><Search size={16} style={{ marginLeft: 12 }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter commodities…" aria-label="Filter commodities" /></div>
        <Seg sm value={cat} onChange={setCat} options={cats} />
      </div>
      {cards.error && <Err msg={cards.error} />}
      <div className="grid g4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
        {cards.loading ? Array.from({ length: 8 }, (_, i) => <Skel key={i} h={140} r={24} />) : list.map((c, i) => (
          <button key={c.id} className={`cc rise ${c.id === sel ? 'on' : ''}`} style={{ '--i': i }} onClick={(e) => { burstFromEvent(e, { kind: 'spark' }); setSp({ commodity: c.id }) }}>
            <div className="sub">{c.category}</div><div style={{ fontSize: 18 }}>{c.name}</div><div className="p">{inr(c.now)}<small className="sub"> {unitLabel(c.unit)}</small></div>
            <div className="row" style={{ justifyContent: 'space-between' }}><Chip tone={c.mom >= 0 ? 'peach' : 'blue'}>{pct(c.mom)} MoM</Chip><Sparkline data={c.spark} w={80} h={30} color={c.id === sel ? '#fde99d' : '#0a0a0b'} hover={false} /></div></button>))}
      </div>
      {cur && <Card style={{ marginTop: 22 }} i={2}>
        <CardHead title={`${cur.name} · latest price by market`} right={<div className="row">
          <Select value={district} onChange={setDistrict} options={['All', ...meta.districts]} aria-label="District" />
          <Btn variant="ghost" sm onClick={csv}><Download size={15} />CSV</Btn></div>} />
        {ex.error ? <Err msg={ex.error} /> : ex.loading ? <Skel h={260} /> : !ex.data.rows.length ? <Empty>No {priceType} records for this commodity{district !== 'All' ? ' in this district' : ''}.</Empty> :
          <div className="scroll-x"><table className="t"><thead><tr><th>Market</th><th>District</th><th>Variety</th><th>Observed</th><th className="num">Min</th><th className="num">Max</th><th className="num">Modal (original)</th><th className="num">Per {cur.unit}</th><th className="num">Arrivals (t)</th><th>Source</th><th>Quality</th></tr></thead><tbody>
            {ex.data.rows.map((r) => <tr key={r.record_id} className="click" onClick={() => setOpen({ market_id: mid(r.market), name: r.market })}>
              <td><b style={{ fontWeight: 500 }}>{r.market}</b></td><td>{r.district}</td><td>{r.variety || '–'}</td>
              <td>{fdate(r.date)} <Chip tone={r.age_days > 7 ? 'red' : r.age_days > 3 ? 'yellow' : 'green'}>{ago(r.age_days)}</Chip></td>
              <td className="num">{r.min ?? '–'}</td><td className="num">{r.max ?? '–'}</td><td className="num">{r.modal} <span className="sub">{r.unit}</span></td>
              <td className="num"><b style={{ fontWeight: 500 }}>{inr(r.std_modal)}</b></td><td className="num">{r.arrivals ?? '–'}</td>
              <td><Chip tone={r.source === 'SIMULATED' ? 'peach' : 'dark'}>{r.source}</Chip></td><td><Chip tone={r.quality === 'ok' ? 'green' : 'yellow'}>{r.quality}</Chip></td></tr>)}</tbody></table></div>}
        <div className="sub" style={{ marginTop: 12, fontSize: 12.5 }}>Original wholesale prices are INR per quintal and converted to per kg (÷100) for comparison; the original value is always kept. Click a row for that market’s history.</div>
      </Card>}
      <Drawer open={!!open} onClose={() => setOpen(null)}>
        <h2>{cur?.name} · {open?.name}</h2><div className="sub" style={{ marginBottom: 14 }}>{priceType} price per {cur?.unit}</div>
        {tr.loading ? <Skel h={260} /> : tr.data?.points?.length ? <>
          <div className="grid g3" style={{ marginBottom: 14 }}>{[['Latest', inr(tr.data.stats.latest)], ['Month', pct(tr.data.stats.mom)], ['Year', pct(tr.data.stats.yoy)]].map(([l, v]) => <div className="stat" key={l}><small>{l}</small><b>{v}</b></div>)}</div>
          <div style={{ height: 260 }}><ResponsiveContainer><AreaChart data={tr.data.points}><defs><linearGradient id="g1" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fbdd72" stopOpacity=".8" /><stop offset="1" stopColor="#fbdd72" stopOpacity="0" /></linearGradient></defs>
            <CartesianGrid vertical={false} /><XAxis dataKey="date" tickFormatter={(d) => d.slice(2, 7)} minTickGap={50} tick={{ fontSize: 12 }} /><YAxis domain={['auto', 'auto']} width={44} tick={{ fontSize: 12 }} /><Tooltip content={<CTip fmt={(v) => inr(v)} />} />
            <Area type="monotone" dataKey="price" name="Price" stroke="#0a0a0b" strokeWidth={2} fill="url(#g1)" dot={false} /></AreaChart></ResponsiveContainer></div></> : <Empty>No history.</Empty>}
      </Drawer>
    </>
  )
}
