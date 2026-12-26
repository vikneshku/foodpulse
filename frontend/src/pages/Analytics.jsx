import { useMemo, useState } from 'react'
import { ResponsiveContainer, ComposedChart, Line, Area, XAxis, YAxis, Tooltip, CartesianGrid, Legend, Bar, BarChart, Cell, ScatterChart, Scatter, ReferenceDot, Brush, ReferenceLine, LineChart } from 'recharts'
import { useApi, useApp } from '../hooks'
import { inr, pct } from '../api'
import { Seg, Select, commOptions, Chip, Card, CardHead, Skel, Err, Empty, PageHead, CTip } from '../components/ui'
import Bars3D from '../components/Bars3D'

const Stat = ({ l, v, cls = '' }) => <div className={`stat ${cls}`}><small>{l}</small><b>{v}</b></div>
const heatColor = (x) => { const t = Math.min(1, Math.max(0, (x - .9) / .2)); const a = [200, 217, 241], m = [255, 255, 255], b = [238, 106, 69]; const c = t < .5 ? a.map((v, i) => v + (m[i] - v) * t * 2) : m.map((v, i) => v + (b[i] - v) * (t - .5) * 2); return `rgb(${c.map(Math.round)})` }

export default function Analytics() {
  const { priceType, setPriceType, meta } = useApp()
  const avail = priceType === 'wholesale' ? meta.commodities.filter((c) => ['Vegetables', 'Fruits', 'Cereals', 'Pulses'].includes(c.category)) : meta.commodities
  const [cid, setCid] = useState(1); const [mid, setMid] = useState(''); const [range, setRange] = useState('1Y'); const [s3d, setS3d] = useState(false)
  const cidOk = avail.some((c) => c.commodity_id === Number(cid)) ? Number(cid) : avail[0].commodity_id
  const com = meta.commodities.find((c) => c.commodity_id === cidOk)
  const start = useMemo(() => { const d = new Date(meta.end); const m = { '3M': 90, '6M': 180, '1Y': 365, 'All': 99999 }[range]; d.setDate(d.getDate() - m); return range === 'All' ? undefined : d.toISOString().slice(0, 10) }, [range, meta.end])
  const tr = useApi('/analytics/trend', { commodity_id: cidOk, price_type: priceType, market_id: mid || undefined, start })
  const se = useApi('/analytics/seasonality', { commodity_id: cidOk, price_type: priceType, market_id: mid || undefined })
  const as = useApi('/analytics/associations', { commodity_id: cidOk, price_type: 'wholesale' })
  const inf = useApi('/analytics/inflation', { price_type: priceType }); const idx = useApi('/analytics/index', { price_type: priceType, freq: 'M', n: 40 })
  const st = tr.data?.stats
  const yoySorted = [...(inf.data?.by_commodity ?? [])].sort((a, b) => b.yoy - a.yoy)
  return (
    <>
      <PageHead title="Price & Inflation Analytics" sub="Trends, moving averages, month-on-month and year-on-year change, seasonality, and how prices relate to arrivals and rainfall." right={<Seg value={priceType} onChange={setPriceType} options={[{ value: 'retail', label: 'Retail' }, { value: 'wholesale', label: 'Wholesale' }]} />} />
      <div className="row" style={{ marginBottom: 18, alignItems: 'flex-end' }}>
        <Select label="Commodity" value={cidOk} onChange={setCid} options={commOptions(avail)} />
        <Select label="Market" value={mid} onChange={setMid} options={[{ value: '', label: 'National average' }, ...meta.markets.map((m) => ({ value: m.market_id, label: m.market_name }))]} />
        <div className="field"><label>Period</label><Seg value={range} onChange={setRange} options={['3M', '6M', '1Y', 'All']} /></div>
      </div>
      {tr.error && <Err msg={tr.error} />}
      <div className="grid g4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', marginBottom: 18 }}>
        <Stat cls="dark" l={`Latest (${com.std_unit})`} v={st ? inr(st.latest) : '…'} /><Stat l="Week-on-week" v={pct(st?.wow)} /><Stat cls="y" l="Month-on-month" v={pct(st?.mom)} /><Stat cls="b" l="Year-on-year" v={pct(st?.yoy)} /><Stat l="Daily volatility" v={st ? st.volatility_pct + '%' : '…'} />
      </div>
      <Card i={1}>
        <CardHead title={`${com.commodity_name} price trend · ${mid ? meta.markets.find((m) => m.market_id === Number(mid))?.market_name : 'national average'}`} right={<div className="row"><Chip>price type: {priceType}</Chip>{tr.data?.alerts?.length > 0 && <Chip tone="red">● {tr.data.alerts.length} flagged</Chip>}</div>} />
        {tr.loading ? <Skel h={360} /> : !tr.data?.points?.length ? <Empty>No data for this selection.</Empty> :
          <div style={{ height: 380 }}><ResponsiveContainer><ComposedChart data={tr.data.points}><defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fde99d" stopOpacity=".9" /><stop offset="1" stopColor="#fde99d" stopOpacity="0" /></linearGradient></defs>
            <CartesianGrid vertical={false} /><XAxis dataKey="date" tickFormatter={(d) => d.slice(2, 7)} minTickGap={60} tick={{ fontSize: 12 }} /><YAxis domain={['auto', 'auto']} width={48} tick={{ fontSize: 12 }} /><Tooltip content={<CTip fmt={(v) => inr(v)} />} /><Legend />
            <Area dataKey="price" name="Price" stroke="#0a0a0b" strokeWidth={1.6} fill="url(#ga)" dot={false} /><Line dataKey="ma7" name="7-day avg" stroke="#ee6a45" strokeWidth={2} dot={false} /><Line dataKey="ma30" name="30-day avg" stroke="#3f6db3" strokeWidth={2} dot={false} strokeDasharray="5 4" />
            {tr.data.alerts?.slice(0, 40).map((a) => { const p = tr.data.points.find((x) => x.date === a.observation_date); return p ? <ReferenceDot key={a.alert_id} x={a.observation_date} y={p.price} r={5} fill="#d8403a" stroke="#fff" strokeWidth={2} /> : null })}
            <Brush dataKey="date" height={26} stroke="#9aa0a8" travellerWidth={10} tickFormatter={(d) => d.slice(2, 7)} /></ComposedChart></ResponsiveContainer></div>}
      </Card>
      <div className="grid g2" style={{ marginTop: 18 }}>
        <Card i={2}><CardHead title="Monthly average & change" />
          {tr.loading ? <Skel h={260} /> : <div style={{ height: 270 }}><ResponsiveContainer><BarChart data={(tr.data?.monthly ?? []).slice(-18)}><CartesianGrid vertical={false} /><XAxis dataKey="month" tick={{ fontSize: 11 }} tickFormatter={(m) => m.slice(0, 3) + " '" + m.slice(-2)} interval={0} angle={-40} textAnchor="end" height={46} /><YAxis width={44} domain={['auto', 'auto']} tick={{ fontSize: 12 }} />
            <Tooltip content={<CTip fmt={(v, p) => `${inr(v)}${p.payload.pct != null ? ' (' + pct(p.payload.pct) + ' vs prior month)' : ''}`} />} />
            <Bar dataKey="avg" name="Monthly avg" radius={[8, 8, 3, 3]}>{(tr.data?.monthly ?? []).slice(-18).map((m, i) => <Cell key={i} fill={m.pct == null ? '#0a0a0b' : m.pct >= 0 ? '#ee6a45' : '#8fb0e0'} />)}</Bar></BarChart></ResponsiveContainer></div>}
          <div className="sub" style={{ fontSize: 12.5 }}>Orange = higher than the previous month, blue = lower. The latest month may be incomplete.</div></Card>
        <Card i={3}><CardHead title="Food-basket index (base period = 100)" right={<Chip tone="peach">project index · not official CPI</Chip>} />
          {idx.loading ? <Skel h={260} /> : <div style={{ height: 270 }}><ResponsiveContainer><LineChart data={idx.data?.points}><CartesianGrid vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 11 }} interval={3} /><YAxis width={40} domain={['auto', 'auto']} tick={{ fontSize: 12 }} /><Tooltip content={<CTip />} /><ReferenceLine y={100} stroke="#bbb" strokeDasharray="4 4" />
            <Line dataKey="value" name="Index" stroke="#0a0a0b" strokeWidth={2.4} dot={{ r: 3 }} activeDot={{ r: 6 }} /></LineChart></ResponsiveContainer></div>}
          <div className="sub" style={{ fontSize: 12.5 }}>{idx.data?.base}. Weights are illustrative (see catalog.py).</div></Card>
      </div>
      <Card style={{ marginTop: 18 }} i={4}>
        <CardHead title="Inflation by commodity · year-on-year" right={<Chip>30-day avg vs same 30 days a year earlier</Chip>} />
        {inf.loading ? <Skel h={240} /> : <div style={{ height: Math.max(300, yoySorted.length * 24) }}><ResponsiveContainer><BarChart data={yoySorted} layout="vertical" margin={{ left: 20 }}><CartesianGrid horizontal={false} /><XAxis type="number" tick={{ fontSize: 12 }} unit="%" /><YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 13 }} /><Tooltip content={<CTip fmt={(v, p) => `${pct(v)} YoY · MoM ${pct(p.payload.mom)}`} />} />
          <ReferenceLine x={0} stroke="#999" /><Bar dataKey="yoy" name="YoY" radius={[0, 8, 8, 0]}>{yoySorted.map((x, i) => <Cell key={i} fill={x.yoy >= 0 ? '#ee6a45' : '#8fb0e0'} />)}</Bar></BarChart></ResponsiveContainer></div>}
      </Card>
      <Card style={{ marginTop: 18 }} i={5}>
        <CardHead title={`Seasonality · ${com.commodity_name}`} right={<Seg sm value={s3d ? '3D' : '2D'} onChange={(v) => setS3d(v === '3D')} options={['2D', '3D']} />} />
        {se.loading ? <Skel h={240} /> : !se.data?.matrix?.length ? <Empty>No data.</Empty> : <>
          {se.data.caution && <div className="note" style={{ marginBottom: 14 }}>⚠ {se.data.caution} ({se.data.full_years} complete year{se.data.full_years === 1 ? '' : 's'} available)</div>}
          <div className="grid" style={{ gridTemplateColumns: s3d ? '1fr' : 'minmax(0,1.4fr) minmax(0,1fr)' }}>
            {s3d ? <Bars3D rows={se.data.matrix} rowLabels={se.data.years} colLabels={se.data.months} fmt={(v) => inr(v)} height={430} />
              : <div className="heat"><span />{se.data.months.map((m) => <span key={m} className="h">{m}</span>)}
                {se.data.years.map((y, r) => [<span key={'y' + y} className="y">{y}</span>, ...se.data.matrix[r].map((v, c) => { const yr = se.data.matrix[r].filter((x) => x != null); const mean = yr.reduce((a, b) => a + b, 0) / yr.length; return <div key={y + '-' + c} className="c" style={{ background: v == null ? '#f1f2f4' : heatColor(v / mean) }} title={v == null ? 'No data' : `${se.data.months[c]} ${y}: ${inr(v)} (${((v / mean - 1) * 100).toFixed(1)}% vs that year’s average)`}>{v == null ? '' : Math.round(v)}</div> })])}</div>}
            {!s3d && <div style={{ height: 250 }}><ResponsiveContainer><BarChart data={se.data.index}><CartesianGrid vertical={false} /><XAxis dataKey="month" tick={{ fontSize: 11 }} /><YAxis domain={[85, 'auto']} width={36} tick={{ fontSize: 12 }} /><ReferenceLine y={100} stroke="#999" strokeDasharray="4 4" /><Tooltip content={<CTip fmt={(v, p) => `${v} (from ${p.payload.n} yr)`} />} /><Bar dataKey="index" name="Seasonal index" radius={[7, 7, 2, 2]}>{se.data.index.map((x, i) => <Cell key={i} fill={x.month === se.data.high_month ? '#ee6a45' : x.month === se.data.low_month ? '#8fb0e0' : '#0a0a0b'} />)}</Bar></BarChart></ResponsiveContainer></div>}
          </div>
          <div className="row" style={{ marginTop: 12 }}><Chip tone="peach">Highest: {se.data.high_month}</Chip><Chip tone="blue">Lowest: {se.data.low_month}</Chip><Chip>Swing {se.data.amplitude_pct}%</Chip><span className="sub">Index = month average ÷ that year’s average, averaged over years (100 = typical month; removes the long-run trend).</span></div></>}
      </Card>
      <div className="grid g2" style={{ marginTop: 18 }}>
        <Card i={6}><CardHead title="Price vs rainfall (7-day avg)" right={<Chip tone="blue">association only</Chip>} />
          {as.loading ? <Skel h={250} /> : !as.data?.available ? <Empty>Not enough wholesale history.</Empty> : <>
            <div style={{ height: 250 }}><ResponsiveContainer><ScatterChart><CartesianGrid /><XAxis type="number" dataKey="x" name="Rain" unit=" mm" tick={{ fontSize: 12 }} /><YAxis type="number" dataKey="y" domain={['auto', 'auto']} width={44} tick={{ fontSize: 12 }} /><Tooltip cursor={{ strokeDasharray: '3 3' }} content={<CTip />} /><Scatter data={as.data.rain_points} fill="#3f6db3" fillOpacity={.55} name="day" /></ScatterChart></ResponsiveContainer></div>
            <div className="row" style={{ marginTop: 8 }}>{as.data.rain_lags.map((l) => <Chip key={l.lag_days} tone={Math.abs(l.r) > .3 ? 'yellow' : ''}>lag {l.lag_days}d: r = {l.r}</Chip>)}</div></>}</Card>
        <Card i={7}><CardHead title="Price vs market arrivals" right={<Chip tone="blue">association only</Chip>} />
          {as.loading ? <Skel h={250} /> : as.data?.arrival_points ? <>
            <div style={{ height: 250 }}><ResponsiveContainer><ScatterChart><CartesianGrid /><XAxis type="number" dataKey="x" name="Arrivals vs local avg" domain={['auto', 'auto']} tick={{ fontSize: 12 }} /><YAxis type="number" dataKey="y" domain={['auto', 'auto']} width={44} tick={{ fontSize: 12 }} /><Tooltip content={<CTip />} /><Scatter data={as.data.arrival_points} fill="#ee6a45" fillOpacity={.55} name="day" /></ScatterChart></ResponsiveContainer></div>
            <div className="row" style={{ marginTop: 8 }}><Chip tone="yellow">r = {as.data.arrival_r}</Chip><Chip>n = {as.data.arrival_n} days</Chip></div></> : <Empty>No arrivals data.</Empty>}</Card>
      </div>
      {as.data?.wording && <div className="note blue" style={{ marginTop: 14 }}>ⓘ {as.data.wording} Both axes are expressed relative to a centred 90-day average to remove long-run trends; wholesale series, {as.data.n} days.</div>}
    </>
  )
}
