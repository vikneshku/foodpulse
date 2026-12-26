import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Store, Percent, Activity, Layers, ClipboardList, CircleDollarSign, Scale as ScaleI, ArrowUpRight, TrendingUp, ScanLine, ShieldAlert } from 'lucide-react'
import { useApi, useApp, useTilt } from '../hooks'
import { Seg, Select, commOptions, Chip, Card, Num, Skel, Err, CardHead } from '../components/ui'
import { Dial, ArcGauge, Sparkline } from '../components/Gauges'
import { burstFromEvent } from '../components/Burst'
import Hero3D from '../components/Hero3D'
import { pct, inr, fdate, compact } from '../api'

const DIAL_COLORS = ['#fde99d', '#c8d9f1', '#ffffff', '#ee6a45', '#fde99d']
const GROUPS = [['All', 'All'], ['Grains', 'Grains'], ['Produce', 'Produce'], ['Dairy', 'Dairy'], ['Oils', 'Oils']]

function Kpi({ icon: I, label, value, d = 0, suffix = '', sub, onClick, i }) {
  const t = useTilt(8)
  return <button className="kpi rise" style={{ '--i': i }} onClick={(e) => { burstFromEvent(e, { kind: 'spark' }); onClick?.() }} {...t}>
    <div className="h"><span className="ico"><I size={16} /></span>{label}</div><div className="v"><Num v={value} d={d} suffix={suffix} /> {sub && <small>{sub}</small>}</div></button>
}

export default function Dashboard() {
  const { priceType, setPriceType, meta } = useApp(); const nav = useNavigate()
  const { data: d, loading, error } = useApi('/dashboard', { price_type: priceType })
  const cards = useApi('/commodities/cards', { price_type: priceType })
  const [grp, setGrp] = useState('All'); const [cpiF, setCpiF] = useState('monthly'); const [spot, setSpot] = useState('auto')
  const hero = useMemo(() => {
    if (!d?.hero) return null
    if (spot === 'auto') return { ...d.hero, spark: d.hero.spark }
    const c = cards.data?.find((x) => String(x.id) === spot); if (!c) return d.hero
    return { commodity_id: c.id, name: c.name, category: c.category, mom: c.mom, now: c.now, unit: c.unit, spark: c.spark.map((v, i) => ({ d: `D-${c.spark.length - i}`, v })) }
  }, [d, spot, cards.data])
  if (error) return <Err msg={error} />
  const items = d?.breakdown?.[grp] ?? []
  const groupItems = grp === 'All' ? items.map((x) => ({ label: x.label, value: x.value })) : items.map((x) => ({ label: x.name, value: x.yoy }))
  const cpi = d?.cpi?.[cpiF === 'monthly' ? 'monthly' : 'weekly']?.points ?? []
  const vals = cpi.map((p) => p.value); const lo = Math.min(...vals) - 4, hi = Math.max(...vals) + 1; const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0
  const v = d?.volatility
  const sortedMo = (cards.data ?? []).slice().sort((a, b) => (b.mom ?? 0) - (a.mom ?? 0))
  const movers = sortedMo.length > 12 ? [...sortedMo.slice(0, 7), ...sortedMo.slice(-5)] : sortedMo
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', margin: '0 0 14px' }}>
        <div className="row"><Seg value={priceType} onChange={setPriceType} options={[{ value: 'retail', label: 'Retail' }, { value: 'wholesale', label: 'Wholesale (mandi)' }]} />
          <Chip>Tamil Nadu</Chip>{d && <Chip tone="grey">As of {fdate(d.latest_date)}</Chip>}</div>
        <Select value={spot} onChange={setSpot} label="" aria-label="Spotlight commodity" options={[{ value: 'auto', label: 'Spotlight: top inflation' }, ...commOptions(cards.data ?? []).map((o) => ({ ...o, value: String(o.value) }))]} />
      </div>
      <div className="dash">
        <Card className="hero" tone="flat" i={0}>
          <Hero3D />
          <div className="copy">
            <h1>Dashboard</h1>
            {loading || !hero ? <Skel h={110} style={{ maxWidth: 340 }} /> : <>
              <Chip tone="yellow">{spot === 'auto' ? 'Top Inflation Alert' : 'Spotlight'}</Chip>
              <h2>{hero.name} &amp; Essential Produce</h2>
              <Chip tone="peach"><TrendingUp size={14} />{pct(hero.mom)} MoM</Chip>
              <div className="sub" style={{ marginTop: 14 }}>{hero.category} · {inr(hero.now)}/{hero.unit} ({priceType}, 30-day avg)</div></>}
          </div>
          {d?.simulated && <button className="sim-chip chip peach" onClick={() => nav('/pipeline')} title="Records are generated for demonstration. Import real data on the Pipeline page."><ShieldAlert size={14} />Simulated demo data</button>}
          <div className="ingest rise" style={{ '--i': 5 }}>
            <div className="t"><ScanLine size={18} /><span>Data Freshness</span><small>• {d?.coverage?.pct ?? 0}%</small></div>
            <div className="dots">{Array.from({ length: 40 }, (_, k) => <i key={k} className={k < Math.round(((d?.coverage?.pct ?? 0) / 100) * 40) ? 'on' : ''} style={{ '--k': k }} />)}</div>
            <div className="sub" style={{ marginTop: 8, fontSize: 12.5 }}>{d?.coverage?.fresh}/{d?.coverage?.series} market-commodity series updated in the last 7 days</div>
          </div>
          <div className="spark"><Sparkline data={hero?.spark} w={250} h={72} /><div style={{ marginTop: 6 }}>{d?.kpis?.commodities ?? '–'} Tracked Commodities</div></div>
        </Card>

        <div className="kpis">
          <Kpi i={1} icon={Store} label="Tracked Markets" value={d?.kpis?.tracked_markets} sub={d ? `of ${d.kpis.markets_total}` : ''} onClick={() => nav('/compare')} />
          <Kpi i={2} icon={Percent} label="Avg Food Inflation" value={d?.kpis?.avg_inflation} d={1} suffix="%" onClick={() => nav('/analytics')} />
          <Kpi i={3} icon={Activity} label="Price Spikes (30d)" value={d?.kpis?.spikes} onClick={() => nav('/alerts')} />
          <Kpi i={4} icon={Layers} label="Data Points / Day" value={d?.kpis?.points_per_day} onClick={() => nav('/pipeline')} />
        </div>

        <Card tone="black" className="breakdown" i={2}>
          <div className="head">
            <div className="ttl"><span className="ico"><ClipboardList size={18} /></span>Inflation Breakdown</div>
            <div className="row" style={{ gap: 8 }}>{GROUPS.map(([k, l]) => <button key={k} className={`pill-btn ${grp === k ? 'on' : ''}`} onClick={(e) => { burstFromEvent(e, { kind: 'spark', colors: ['#fde99d', '#fff'] }); setGrp(k) }}>{l}</button>)}</div>
            <div className="count"><Num v={grp === 'All' ? groupItems.length : (d?.group_counts?.[grp] ?? groupItems.length)} /><small>{grp === 'All' ? 'Categories' : 'Commodities'}</small></div>
          </div>
          {loading ? <Skel h={190} r={22} /> : <div className="tiles" key={grp}>{groupItems.length ? groupItems.map((x, k) => <div className="tile rise" style={{ '--i': k }} key={x.label} title="Year-on-year change · dial full scale = 15%">
            <div className="n">{x.value == null ? 'n/a' : `${x.value > 0 ? '' : '−'}${Math.abs(x.value).toFixed(1)}%`}</div><Dial id={`${grp}${k}`} value={x.value} color={DIAL_COLORS[k % 5]} /><div className="l">{x.label}</div></div>) : <div className="empty">No {priceType} data for this group.</div>}</div>}
          <div className="sub" style={{ marginTop: 12, fontSize: 12.5 }}>Year-on-year change of the 30-day average national price ({priceType}). Dial full scale = 15%.</div>
        </Card>

        <div className="grid g2" style={{ gap: 18 }}>
          <Card tone="yellow" className="cpi" i={3}>
            <CardHead icon={<CircleDollarSign size={18} />} title="CPI Trend Overview" right={<div className="sel"><select value={cpiF} onChange={(e) => setCpiF(e.target.value)} aria-label="Index frequency"><option value="monthly">Monthly</option><option value="weekly">Weekly</option></select></div>} />
            <div className="big"><Num v={d?.cpi?.yoy} d={1} prefix={d?.cpi?.yoy > 0 ? '+' : ''} suffix="%" /></div>
            <div className="cap">project food-basket index, year-on-year</div>
            <div className="bars">{vals.length > 0 && <div className="avg-line" style={{ bottom: `${((avg - lo) / (hi - lo)) * 100}%` }} />}
              {cpi.map((p, k) => <div className="b" key={p.label + cpiF}><span className="tt">{p.label}: {p.value}{p.partial ? ' (partial)' : ''}</span><i className={p.partial ? 'partial' : ''} style={{ height: `${Math.max(6, ((p.value - lo) / (hi - lo)) * 100)}%`, '--k': k }} /></div>)}</div>
            <div className="bar-labels">{cpi.map((p) => <span key={p.label}>{p.label.split(' ')[0]}</span>)}</div>
            <div className="sub" style={{ color: '#6b5f1c', fontSize: 12, marginTop: 8 }}>{d?.cpi?.monthly?.base} · hatched = incomplete period</div>
          </Card>
          <Card tone="blue" className="vol" i={4}>
            <CardHead icon={<ScaleI size={18} />} title="Market Volatility Index" right={<button className="go-btn" onClick={(e) => { burstFromEvent(e); nav('/analytics') }} aria-label="Open analytics"><ArrowUpRight size={20} /></button>} />
            <div style={{ textAlign: 'center' }}><span className="live"><span className="live-dot" />Live · {fdate(d?.latest_date)}</span></div>
            <div style={{ position: 'relative', marginTop: 4 }}><ArcGauge score={v?.index ?? 0} /><div style={{ position: 'absolute', left: 0, right: 0, bottom: 4, textAlign: 'center' }}><div className="num"><Num v={v?.index} /></div><div style={{ fontSize: 14 }}>Total Volatility Index</div></div></div>
            <div className="counts">{[['low', 'Low'], ['moderate', 'Moderate'], ['high', 'High']].map(([k, l]) => <div key={k}><b><Num v={v?.[k]} /></b><span>{l}</span></div>)}</div>
            <div className="sub" style={{ color: '#3d4f6e', fontSize: 12, textAlign: 'center', marginTop: 8 }}>Each commodity: today's 30-day price swing ranked against its own history (0–100). Counts = commodities per band.</div>
          </Card>
        </div>
      </div>

      <div className="grid g2" style={{ marginTop: 18 }}>
        <Card i={5}>
          <CardHead title="Recent anomaly alerts" right={<button className="btn btn-ghost btn-sm" onClick={() => nav('/alerts')}>View all</button>} />
          {d?.alerts?.length ? d.alerts.map((a) => <button key={a.alert_id} className="alert-row" onClick={() => nav(`/alerts?open=${a.alert_id}`)}>
            <Chip tone={a.severity === 'high' ? 'red' : 'yellow'}>{a.severity}</Chip><span>{a.commodity_name} <span className="sub">· {a.market_name} · {fdate(a.observation_date)}</span></span>
            <b className={a.pct_change > 0 ? 'up' : 'down'} style={{ fontWeight: 500 }}>{pct(a.pct_change)}</b></button>) : <div className="empty">No open alerts for {priceType} prices.</div>}
        </Card>
        <Card i={6}>
          <CardHead title="Commodity movers · 30 days vs previous 30" right={<div className="row"><Chip>{priceType}</Chip><Chip tone="grey">top 7 up · 5 down of {sortedMo.length}</Chip></div>} />
          {movers.map((c, k) => { const w = Math.min(50, Math.abs(c.mom ?? 0) * 2.2); return (
            <button key={c.id} className="mover" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav(`/explorer?commodity=${c.id}`)}><span>{c.name}</span>
              <span className="track"><i style={{ left: c.mom >= 0 ? '50%' : `${50 - w}%`, width: `${w}%`, background: c.mom >= 0 ? '#ee6a45' : '#8fb0e0', animationDelay: `${k * 50}ms` }} /><i style={{ left: '50%', width: 1, background: '#bbb' }} /></span>
              <b className={c.mom >= 0 ? 'up' : 'down'} style={{ fontWeight: 500, textAlign: 'right' }}>{pct(c.mom)}</b></button>) })}
        </Card>
      </div>
    </>
  )
}
