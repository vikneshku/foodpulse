import { useEffect, useRef, useState, useCallback } from 'react'
import { NavLink, Route, Routes, useNavigate, useLocation, Navigate } from 'react-router-dom'
import { LayoutGrid, Wheat, LineChart as LineIcon, Sparkles, Scale, BellRing, FileText, Settings2, Search, Bell, PencilLine, Inbox, Database, Plus, ChevronDown, ArrowUpRight, Download } from 'lucide-react'
import { api, fdate } from './api'
import { AppCtx, useApi } from './hooks'
import BurstLayer, { burstFromEvent } from './components/Burst'
import { Btn, IconBtn, rippleOn } from './components/ui'
import Dashboard from './pages/Dashboard'
import Explorer from './pages/Explorer'
import Analytics from './pages/Analytics'
import Prediction from './pages/Prediction'
import Compare from './pages/Compare'
import Alerts from './pages/Alerts'
import Reports from './pages/Reports'
import Pipeline from './pages/Pipeline'

const NAV = [
  ['/', 'Dashboard', LayoutGrid], ['/explorer', 'Commodity Explorer', Wheat], ['/analytics', 'Price & Inflation Analytics', LineIcon], ['/prediction', 'Price Prediction', Sparkles],
  ['/compare', 'Market Comparison', Scale], ['/alerts', 'Anomaly Alerts', BellRing], ['/reports', 'Reports & Export', FileText], ['/pipeline', 'Data Pipeline & Settings', Settings2],
]
const Logo = () => (
  <svg viewBox="0 0 36 36" fill="none" aria-hidden="true"><path d="M3 20h6l4-11 6 20 4-12 3 3h7" stroke="#0a0a0b" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="29" cy="9" r="3" fill="#ee6a45" /></svg>
)

function BootScreen({ h }) {
  return (
    <div className="load-screen"><div>
      <div className="logo" style={{ position: 'static', justifyContent: 'center', fontSize: 30 }}><Logo />FoodPulse</div>
      <div className="bar"><i style={{ width: `${Math.max(4, (h?.progress || 0) * 100)}%` }} /></div>
      <div style={{ color: h?.status === 'error' ? '#b3261e' : '#555' }}>{h?.status === 'error' ? `Pipeline error: ${h.error}` : h?.message || 'Connecting to the API…'}</div>
      <p className="sub" style={{ maxWidth: 420, margin: '14px auto 0' }}>{h?.status === 'error' ? 'Check the backend terminal for details.' : 'First start builds the demo dataset by running the full pipeline (ingest → clean → Parquet → database → anomaly detection). This takes under a minute.'}</p>
    </div></div>
  )
}

function Popover({ open, onClose, children, right = 0, style }) {
  const ref = useRef(null)
  useEffect(() => { if (!open) return; const f = (e) => !ref.current?.contains(e.target) && !e.target.closest?.('[data-popbtn]') && onClose(); addEventListener('mousedown', f); return () => removeEventListener('mousedown', f) }, [open])
  return open ? <div className="pop" ref={ref} style={{ right, ...style }}>{children}</div> : null
}

function TopBar({ meta, alertsNew }) {
  const nav = useNavigate(); const [q, setQ] = useState(''); const [res, setRes] = useState(null); const [pop, setPop] = useState(null); const inp = useRef(null)
  const [note, setNote] = useState(() => localStorage.getItem('fp-note') || '')
  useEffect(() => { const k = (e) => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); inp.current?.focus() } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  useEffect(() => { if (!q.trim()) return setRes(null); const t = setTimeout(() => api.get('/search', { q }).then(setRes).catch(() => {}), 180); return () => clearTimeout(t) }, [q])
  const latest = useApi('/alerts', { status: 'new', limit: 5 }, [pop === 'bell'])
  const toggle = (k) => setPop((p) => (p === k ? null : k))
  const feeds = meta?.sources ?? []
  return (
    <header className="topbar">
      <div className="logo"><Logo />FoodPulse</div><div className="top-spacer" />
      <div className="search">
        <div className="search-box"><span className="go"><Search size={17} /></span>
          <input ref={inp} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search commodities, mandis, markets, categories…" aria-label="Search" /><span className="kbd">/</span></div>
        {res && q && <div className="pop" style={{ left: 0, right: 0 }}>
          <h6>Commodities</h6>{res.commodities.length ? res.commodities.map((c) => <button key={c.commodity_id} className="pop-item" onClick={() => { nav(`/explorer?commodity=${c.commodity_id}`); setQ('') }}><span>{c.commodity_name}</span><small>{c.category}</small></button>) : <div className="pop-item sub">No commodity match</div>}
          <h6>Markets</h6>{res.markets.length ? res.markets.map((m) => <button key={m.market_id} className="pop-item" onClick={() => { nav(`/compare?market=${m.market_id}`); setQ('') }}><span>{m.market_name}</span><small>{m.district}</small></button>) : <div className="pop-item sub">No market match</div>}</div>}
      </div>
      <div className="top-actions">
        <button className="pill-feed" data-popbtn onClick={(e) => { rippleOn(e); toggle('feeds') }}><span className="ic"><Database size={16} /></span><span className="t">National price feeds</span><span className={`live-dot ${meta?.simulated ? 'sim' : ''}`} /></button>
        <Btn variant="black" burst onClick={() => nav('/prediction?auto=1')}><Plus size={18} />Run Forecast</Btn>
        <IconBtn data-popbtn className={alertsNew ? 'ring' : ''} onClick={() => toggle('bell')} aria-label="Alerts"><Bell size={20} />{alertsNew > 0 && <span className="dot" />}</IconBtn>
        <IconBtn data-popbtn onClick={() => toggle('note')} aria-label="Analyst notes"><PencilLine size={20} /></IconBtn>
        <IconBtn data-popbtn onClick={() => toggle('dl')} aria-label="Quick downloads"><Inbox size={20} /></IconBtn>
        <button className="profile" data-popbtn onClick={() => toggle('me')}><span className="avatar">VK</span><div><b>Viknesh</b><small>Data Analyst</small></div><ChevronDown size={18} /></button>

        <Popover open={pop === 'feeds'} onClose={() => setPop(null)} right={330} style={{ width: 380 }}>
          <h6>Data feeds {meta?.simulated && '· includes simulated data'}</h6>
          {feeds.map((s, i) => <div key={i} className="pop-item"><div><b style={{ fontWeight: 500 }}>{s.source_name}</b><br /><small>{s.price_type} · {s.n.toLocaleString()} rows</small></div><small>{fdate(String(s.first_d).slice(0, 10))} → {fdate(String(s.last_d).slice(0, 10))}</small></div>)}
          <button className="pop-item" onClick={() => { nav('/pipeline'); setPop(null) }}><span>Manage sources & import real data</span><ArrowUpRight size={16} /></button>
        </Popover>
        <Popover open={pop === 'bell'} onClose={() => setPop(null)} right={190} style={{ width: 360 }}>
          <h6>Newest unreviewed alerts</h6>
          {latest.data?.rows?.length ? latest.data.rows.map((a) => <button key={a.alert_id} className="pop-item" onClick={() => { nav(`/alerts?open=${a.alert_id}`); setPop(null) }}><span>{a.commodity_name} · {a.market_name}<br /><small>{fdate(a.observation_date)} · {a.price_type}</small></span><b className={a.pct_change > 0 ? 'up' : 'down'} style={{ fontWeight: 500 }}>{a.pct_change > 0 ? '+' : ''}{a.pct_change}%</b></button>) : <div className="pop-item sub">No new alerts 🎉</div>}
          <button className="pop-item" onClick={() => { nav('/alerts'); setPop(null) }}><span>Open alert centre</span><ArrowUpRight size={16} /></button>
        </Popover>
        <Popover open={pop === 'note'} onClose={() => setPop(null)} right={130} style={{ width: 320 }}>
          <h6>Analyst notes (saved in this browser)</h6>
          <textarea className="input" style={{ width: '100%', height: 130, padding: 12, resize: 'vertical', fontFamily: 'inherit' }} value={note} placeholder="Jot findings, follow-ups…" onChange={(e) => { setNote(e.target.value); localStorage.setItem('fp-note', e.target.value) }} />
        </Popover>
        <Popover open={pop === 'dl'} onClose={() => setPop(null)} right={70} style={{ width: 300 }}>
          <h6>Quick downloads</h6>
          {[['pdf', 'weekly', 'retail', 'Weekly report · PDF'], ['xlsx', 'weekly', 'retail', 'Weekly report · Excel'], ['pdf', 'monthly', 'wholesale', 'Monthly mandi report · PDF']].map(([f, p, t, l]) =>
            <button key={l} className="pop-item" onClick={(e) => { burstFromEvent(e, { kind: 'confetti' }); api.download('/report/export', { format: f, period: p, price_type: t }); setPop(null) }}><span>{l}</span><Download size={16} /></button>)}
        </Popover>
        <Popover open={pop === 'me'} onClose={() => setPop(null)} right={0} style={{ width: 250 }}>
          <button className="pop-item" onClick={() => { nav('/pipeline'); setPop(null) }}>Data pipeline & settings</button>
          <a className="pop-item" href="/docs" target="_blank" rel="noreferrer">API documentation<ArrowUpRight size={15} /></a>
          <div className="pop-item sub" style={{ display: 'block', lineHeight: 1.4 }}>Basket index is project-specific, not the official CPI. Forecasts are estimates.</div>
        </Popover>
      </div>
    </header>
  )
}

export default function App() {
  const [health, setHealth] = useState(null)
  const [priceType, setPT] = useState(() => localStorage.getItem('fp-pt') || 'retail')
  const [meta, setMeta] = useState(null); const [toasts, setToasts] = useState([])
  const loc = useLocation()
  useEffect(() => {
    let t; const poll = () => api.get('/health').then((h) => { setHealth(h); if (!h.ready) t = setTimeout(poll, 1200) }).catch(() => { setHealth({ status: 'idle', message: 'Waiting for the API on port 8000…' }); t = setTimeout(poll, 1500) })
    poll(); return () => clearTimeout(t)
  }, [])
  useEffect(() => { if (health?.ready) api.get('/meta').then(setMeta) }, [health?.ready, health?.progress])
  const setPriceType = (v) => { setPT(v); localStorage.setItem('fp-pt', v) }
  const toast = useCallback((msg, err) => { const id = Math.random(); setToasts((t) => [...t, { id, msg, err }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200) }, [])
  const alertsInfo = useApi(health?.ready ? '/alerts' : null, { status: 'new', days: 30, limit: 1 })
  useEffect(() => { window.scrollTo({ top: 0 }) }, [loc.pathname])
  if (!health?.ready || !meta) return <><BootScreen h={health} /><BurstLayer /></>
  return (
    <AppCtx.Provider value={{ meta, priceType, setPriceType, toast, reloadMeta: () => api.get('/meta').then(setMeta) }}>
      <TopBar meta={meta} alertsNew={alertsInfo.data?.new || 0} />
      <nav className="rail" aria-label="Main">
        {NAV.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/'} aria-label={label} onClick={rippleOn}><Icon size={20} strokeWidth={1.7} /><span className="tip">{label}</span>{to === '/alerts' && alertsInfo.data?.new > 0 && <span className="badge-n">{alertsInfo.data.new > 99 ? '99+' : alertsInfo.data.new}</span>}</NavLink>)}
      </nav>
      <main key={loc.pathname}>
        <Routes>
          <Route path="/" element={<Dashboard />} /><Route path="/explorer" element={<Explorer />} /><Route path="/analytics" element={<Analytics />} />
          <Route path="/prediction" element={<Prediction />} /><Route path="/compare" element={<Compare />} /><Route path="/alerts" element={<Alerts />} />
          <Route path="/reports" element={<Reports />} /><Route path="/pipeline" element={<Pipeline />} /><Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
      <div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast ${t.err ? 'err' : ''}`}>{t.err ? '⚠' : '✓'} {t.msg}</div>)}</div>
      <BurstLayer />
    </AppCtx.Provider>
  )
}
