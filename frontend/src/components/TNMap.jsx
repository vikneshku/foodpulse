import { useState } from 'react'
import { inr } from '../api'

// Schematic Tamil Nadu outline (approximate, for orientation only – not a survey-accurate boundary).
const OUT = [[80.33, 13.56], [79.95, 13.55], [79.6, 13.4], [79.2, 13.45], [78.9, 13.3], [78.4, 13.0], [78.0, 13.0], [77.75, 12.7], [77.78, 12.35], [77.7, 12.05], [77.4, 11.95], [77.3, 11.65], [77.05, 11.6], [76.75, 11.55], [76.6, 11.2], [76.8, 10.85], [77.1, 10.4], [77.25, 9.95], [77.2, 9.6], [77.4, 9.25], [77.2, 8.8], [77.3, 8.4], [77.1, 8.3], [77.55, 8.08], [77.95, 8.7], [78.2, 9.0], [78.5, 9.2], [78.95, 9.3], [79.3, 9.32], [79.1, 9.9], [79.35, 10.3], [79.85, 10.3], [79.85, 10.75], [79.8, 11.2], [79.77, 11.75], [79.85, 12.1], [80.1, 12.6], [80.27, 13.08]]
const W = 420, H = 480, px = (lo) => 18 + ((lo - 76.3) / (80.5 - 76.3)) * (W - 36), py = (la) => 14 + ((13.75 - la) / (13.75 - 7.95)) * (H - 28)

export default function TNMap({ rows = [], selected, onSelect, from }) {
  const [hov, setHov] = useState(null)
  const ok = rows.filter((r) => r.comparable && r.price != null); const mn = Math.min(...ok.map((r) => r.price)), mx = Math.max(...ok.map((r) => r.price))
  const col = (p) => { const t = (p - mn) / (mx - mn || 1); const A = [143, 176, 224], M = [253, 233, 157], B = [238, 106, 69]; const [f, g, u] = t < .5 ? [A, M, t * 2] : [M, B, (t - .5) * 2]; return `rgb(${f.map((x, i) => Math.round(x + (g[i] - x) * u)).join(',')})` }
  const d = OUT.map(([lo, la], i) => `${i ? 'L' : 'M'}${px(lo).toFixed(1)} ${py(la).toFixed(1)}`).join(' ') + 'Z'
  const h = rows.find((r) => r.market_id === (hov ?? selected))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxHeight: 520 }} role="img" aria-label="Map of reporting markets in Tamil Nadu (schematic)">
      <defs><pattern id="mapdots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="#d5d9df" /></pattern>
        <filter id="glow"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
      <path d={d} fill="url(#mapdots)" stroke="#bfc4cc" strokeWidth="1.5" strokeLinejoin="round" />
      <path d={d} fill="#f5f6f8" fillOpacity=".55" />
      {from && ok.map((r) => <line key={'l' + r.market_id} x1={px(from.lon)} y1={py(from.lat)} x2={px(r.lon)} y2={py(r.lat)} stroke="#0a0a0b" strokeOpacity=".08" strokeDasharray="3 4" />)}
      {rows.map((r, i) => r.lat == null ? null : (
        <g key={r.market_id} transform={`translate(${px(r.lon)} ${py(r.lat)})`} onMouseEnter={() => setHov(r.market_id)} onMouseLeave={() => setHov(null)} onClick={() => onSelect?.(r.market_id)} style={{ cursor: 'pointer' }}>
          {r.comparable && r.rank === 1 && <circle r="22" fill="none" stroke="#2f9e6a" strokeWidth="2"><animate attributeName="r" values="12;26" dur="1.8s" repeatCount="indefinite" /><animate attributeName="opacity" values=".9;0" dur="1.8s" repeatCount="indefinite" /></circle>}
          <circle r={(selected === r.market_id || hov === r.market_id) ? 15 : 11} fill={r.comparable ? col(r.price) : '#e1e4e8'} stroke={r.comparable ? '#0a0a0b' : '#9aa0a8'} strokeWidth={selected === r.market_id ? 2.6 : 1.2} strokeDasharray={r.comparable ? '' : '3 2'} style={{ transition: 'r .25s cubic-bezier(.34,1.56,.64,1)', animation: `pop .6s ${i * 50}ms both` }} filter={hov === r.market_id ? 'url(#glow)' : ''} />
          {r.comparable && <text y="3.6" textAnchor="middle" fontSize="10.5" fill="#0a0a0b" fontWeight="500" style={{ pointerEvents: 'none' }}>{r.rank}</text>}
        </g>))}
      {h && h.lat != null && <g transform={`translate(${Math.min(W - 150, Math.max(4, px(h.lon) + 16))} ${Math.max(8, py(h.lat) - 52)})`} style={{ pointerEvents: 'none' }}>
        <rect width="146" height="46" rx="12" fill="#0a0a0b" /><text x="12" y="19" fill="#fff" fontSize="12.5">{h.market}</text><text x="12" y="36" fill="#fde99d" fontSize="12.5">{h.comparable ? inr(h.price) + ' · #' + h.rank : 'stale · ' + h.age_days + 'd old'}</text></g>}
      <text x="10" y={H - 6} fontSize="10" fill="#9aa0a8">Schematic outline · not to survey scale</text>
    </svg>
  )
}
