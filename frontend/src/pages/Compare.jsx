import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Crown, MapPin } from 'lucide-react'
import { useApi, useApp } from '../hooks'
import { inr, pct, fdate, ago } from '../api'
import { Seg, Select, commOptions, Chip, Card, CardHead, Skel, Err, Empty, PageHead } from '../components/ui'
import TNMap from '../components/TNMap'
import Bars3D from '../components/Bars3D'

const km = (a, b) => { const R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r; const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)) }
export default function Compare() {
  const { priceType, setPriceType, meta } = useApp(); const [sp] = useSearchParams()
  const [cid, setCid] = useState(2); const [district, setDistrict] = useState(''); const [fresh, setFresh] = useState(3); const [view, setView] = useState('2D'); const [sel, setSel] = useState(Number(sp.get('market')) || null); const [from, setFrom] = useState('')
  const avail = priceType === 'wholesale' ? meta.commodities.filter((c) => ['Vegetables', 'Fruits', 'Cereals', 'Pulses'].includes(c.category)) : meta.commodities
  const cidOk = avail.some((c) => c.commodity_id === Number(cid)) ? Number(cid) : avail[0].commodity_id; const com = meta.commodities.find((c) => c.commodity_id === cidOk)
  const { data, loading, error } = useApi('/compare', { commodity_id: cidOk, price_type: priceType, district: district || undefined, fresh_days: fresh })
  const rows = useMemo(() => { const o = meta.markets.find((m) => m.market_id === Number(from)); return (data?.rows ?? []).map((r) => ({ ...r, km: o && r.lat != null ? km({ lat: o.latitude, lon: o.longitude }, r) : null })) }, [data, from, meta.markets])
  const S = data?.summary; const ok = rows.filter((r) => r.comparable); const mx = Math.max(...ok.map((r) => r.price), 1)
  const o = meta.markets.find((m) => m.market_id === Number(from))
  return (
    <>
      <PageHead title="Market Comparison" sub="Where is the price lowest today? Only markets with a recent observation of the same variety are ranked; stale markets are shown but never compared." right={<Seg value={priceType} onChange={setPriceType} options={[{ value: 'retail', label: 'Retail' }, { value: 'wholesale', label: 'Wholesale' }]} />} />
      <div className="row" style={{ marginBottom: 18, alignItems: 'flex-end' }}>
        <Select label="Commodity" value={cidOk} onChange={setCid} options={commOptions(avail)} />
        <Select label="District" value={district} onChange={setDistrict} options={[{ value: '', label: 'All districts' }, ...meta.districts]} />
        <div className="field"><label>Freshness window</label><Seg value={fresh} onChange={setFresh} options={[{ value: 1, label: '1d' }, { value: 3, label: '3d' }, { value: 7, label: '7d' }]} /></div>
        <Select label="Distance from (optional)" value={from} onChange={setFrom} options={[{ value: '', label: 'Not used' }, ...meta.markets.map((m) => ({ value: m.market_id, label: m.market_name }))]} />
      </div>
      {error && <Err msg={error} />}
      {S && <div className="grid g4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', marginBottom: 18 }}>
        <div className="stat dark"><small>Most affordable</small><b style={{ fontSize: 20 }}>{S.lowest.market}</b><div>{inr(S.lowest.price)}/{com.std_unit}</div></div>
        <div className="stat y"><small>Highest</small><b style={{ fontSize: 20 }}>{S.highest.market}</b><div>{inr(S.highest.price)}/{com.std_unit}</div></div>
        <div className="stat b"><small>Spread</small><b>{inr(S.spread)}</b><div>{pct(S.spread_pct)} low → high</div></div>
        <div className="stat"><small>Average · compared</small><b>{inr(S.average)}</b><div>{S.n} markets · {S.excluded_stale} stale excluded</div></div></div>}
      <div className="grid g-main">
        <Card i={1}>
          <CardHead title={`${com.commodity_name} · ${priceType} · per ${com.std_unit}`} right={<div className="row"><Chip tone="grey">variety: {S?.variety || 'single series'}</Chip><Seg sm value={view} onChange={setView} options={['2D', '3D']} /></div>} />
          {loading ? <Skel h={380} /> : !rows.length ? <Empty>No {priceType} observations for this commodity.</Empty> : view === '3D' ?
            <Bars3D rows={[ok.map((r) => r.price)]} rowLabels={[com.commodity_name]} colLabels={ok.map((r) => r.market.split(' ')[0])} fmt={(v) => inr(v)} highlight={[0, 0]} height={400} /> :
            <div>{rows.map((r) => <div key={r.market_id} className={`rank ${r.comparable ? '' : 'stale'}`} onMouseEnter={() => setSel(r.market_id)} style={sel === r.market_id ? { background: 'var(--bg)' } : null}>
              <span>{r.rank === 1 ? <Crown size={18} color="#2f9e6a" /> : r.rank ?? '–'}</span><span><b style={{ fontWeight: 500 }}>{r.market}</b><br /><span className="sub">{r.district}{r.km != null ? ` · ${Math.round(r.km)} km` : ''}</span></span>
              <span className="bar"><i style={{ width: `${(r.price / mx) * 100}%`, background: r.rank === 1 ? '#2f9e6a' : r.comparable ? '#0a0a0b' : '#c9cdd3' }} /></span>
              <b style={{ fontWeight: 500, textAlign: 'right' }}>{inr(r.price)}</b>
              <span className="age" style={{ textAlign: 'right' }}>{r.comparable ? <Chip tone={r.vs_avg_pct > 0 ? 'peach' : 'blue'}>{pct(r.vs_avg_pct)}</Chip> : <Chip tone="red" title="Observation too old to compare">stale · {r.age_days}d</Chip>}</span></div>)}</div>}
          {S && <div className="sub" style={{ marginTop: 12, fontSize: 12.5 }}>Compared as of {fdate(S.reference_date)}; markets whose latest observation is more than {S.fresh_days} day(s) older are excluded. {priceType === 'wholesale' ? 'Wholesale (mandi) prices are not consumer prices.' : 'Retail prices at consumer centres.'}</div>}
        </Card>
        <Card i={2}><CardHead icon={<MapPin size={17} />} title="Where prices are lower" right={<span className="row" style={{ gap: 6 }}><i style={{ width: 54, height: 8, borderRadius: 4, background: 'linear-gradient(90deg,#8fb0e0,#fde99d,#ee6a45)' }} /><span className="sub">low → high</span></span>} />
          <TNMap rows={rows} selected={sel} onSelect={setSel} from={o ? { lat: o.latitude, lon: o.longitude } : null} />
          {(() => { const r = rows.find((x) => x.market_id === sel); return r ? <div className="stat" style={{ marginTop: 8 }}><small>{r.district} · {r.variety}</small><b>{r.market}</b><div className="sub">{inr(r.price)} (min {r.min ?? '–'} · max {r.max ?? '–'}) · {fdate(r.date)}{r.arrivals ? ` · ${r.arrivals} t arrivals` : ''}</div><div className="sub">Source: {r.source} · record {r.source_record_id}</div></div> : null })()}
        </Card>
      </div>
    </>
  )
}
