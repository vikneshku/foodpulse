import { useEffect, useState } from 'react'

/** Dark radial dial: hatched disc, pie wedge from 12 o'clock, 4 corner ticks (matches UI reference). */
export function Dial({ value, color = '#fde99d', full = 15, id }) {
  const [p, setP] = useState(0)
  useEffect(() => { const t = setTimeout(() => setP(Math.min(1, Math.abs(value ?? 0) / full)), 120); return () => clearTimeout(t) }, [value, full])
  const R = 31, C = 2 * Math.PI * (R / 2)
  return (
    <svg className="dial" viewBox="0 0 120 120" role="img" aria-label={`${value}%`}>
      <defs><pattern id={`h${id}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#232325" /><line x1="0" y1="0" x2="0" y2="4" stroke="#343437" strokeWidth="2" /></pattern></defs>
      <circle cx="60" cy="60" r="46" fill="none" stroke="#3a3a3d" strokeWidth="1" strokeDasharray="1 4.2" />
      <circle cx="60" cy="60" r="36" fill={`url(#h${id})`} stroke="#2e2e31" />
      {[[22, 22, 15, 15], [98, 22, 105, 15], [22, 98, 15, 105], [98, 98, 105, 105]].map(([x, y, a, b], i) => <line key={i} className="tick" x1={x} y1={y} x2={a} y2={b} />)}
      {value != null && <circle className="sweep" cx="60" cy="60" r={R / 2} fill="none" stroke={color} strokeWidth={R} transform="rotate(-90 60 60)" strokeDasharray={C} strokeDashoffset={C * (1 - p)} />}
      <circle cx="60" cy="60" r="3.6" fill="#fff" />
    </svg>
  )
}

/** Semicircle arc gauge (volatility). score 0-100; orange end zone = high. */
export function ArcGauge({ score = 0 }) {
  const [s, setS] = useState(0)
  useEffect(() => { const t = setTimeout(() => setS(score), 150); return () => clearTimeout(t) }, [score])
  const cx = 150, cy = 150, R = 118
  const pt = (f, r = R) => { const a = Math.PI * (1 - f); return [cx + r * Math.cos(a), cy - r * Math.sin(a)] }
  const arc = (f0, f1, r = R) => { const [x0, y0] = pt(f0, r), [x1, y1] = pt(f1, r); return `M${x0} ${y0} A${r} ${r} 0 ${f1 - f0 > .5 ? 1 : 0} 1 ${x1} ${y1}` }
  const f = Math.min(1, Math.max(0, s / 100)); const [kx, ky] = pt(f)
  const L = Math.PI * R
  return (
    <svg viewBox="0 0 300 170" style={{ width: '100%', display: 'block' }} role="img" aria-label={`Volatility index ${score}`}>
      <defs><pattern id="vh" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#b6cdee" /><line x1="0" y1="0" x2="0" y2="5" stroke="#dbe7f8" strokeWidth="2.2" /></pattern></defs>
      <path d={arc(0, 1, R - 14)} stroke="rgba(255,255,255,.55)" strokeWidth="26" fill="none" strokeLinecap="round" />
      <path d={arc(0, 1, R - 14)} stroke="url(#vh)" strokeWidth="26" fill="none" strokeLinecap="round" strokeDasharray={`${f * Math.PI * (R - 14)} 999`} style={{ transition: 'stroke-dasharray 1.4s cubic-bezier(.22,1,.36,1)' }} />
      <path d={arc(0, 1, R)} stroke="#3f6db3" strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray={`${f * L} 999`} style={{ transition: 'stroke-dasharray 1.4s cubic-bezier(.22,1,.36,1)' }} />
      <path d={arc(.67, .985, R)} stroke="#ee6a45" strokeWidth="5" fill="none" strokeLinecap="round" opacity={f > .67 ? 1 : .35} />
      <circle cx={pt(0)[0]} cy={pt(0)[1]} r="5" fill="#fff" stroke="#0a0a0b" strokeWidth="2" /><circle cx={pt(1)[0]} cy={pt(1)[1]} r="5" fill="#fff" stroke="#0a0a0b" strokeWidth="2" />
      <circle cx={kx} cy={ky} r="8" fill="#0a0a0b" stroke="#fff" strokeWidth="3" style={{ transition: 'cx 1.4s cubic-bezier(.22,1,.36,1), cy 1.4s cubic-bezier(.22,1,.36,1)' }} />
    </svg>
  )
}

export const Sparkline = ({ data, w = 250, h = 70, color = '#0a0a0b', hover = true }) => {
  const [i, setI] = useState(null)
  if (!data?.length) return null
  const v = data.map((d) => d.v ?? d); const mn = Math.min(...v), mx = Math.max(...v), sx = (k) => 8 + (k / (v.length - 1)) * (w - 16), sy = (x) => h - 10 - ((x - mn) / (mx - mn || 1)) * (h - 22)
  const path = v.map((x, k) => `${k ? 'L' : 'M'}${sx(k).toFixed(1)} ${sy(x).toFixed(1)}`).join(' ')
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} onMouseLeave={() => setI(null)} onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setI(Math.max(0, Math.min(v.length - 1, Math.round(((e.clientX - r.left - 8) / (w - 16)) * (v.length - 1))))) }} style={{ overflow: 'visible' }}>
      <path d={path} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset="1"><animate attributeName="stroke-dashoffset" from="1" to="0" dur="1.4s" fill="freeze" calcMode="spline" keySplines=".22 1 .36 1" keyTimes="0;1" /></path>
      {hover && i != null && <g><line x1={sx(i)} x2={sx(i)} y1="0" y2={h} stroke="#9aa" strokeWidth="1" /><circle cx={sx(i)} cy={sy(v[i])} r="4.5" fill="#fff" stroke={color} strokeWidth="2" />
        <text x={Math.min(w - 40, Math.max(0, sx(i) - 20))} y="8" fontSize="12" fill="#0a0a0b">{data[i].d ? data[i].d + ' · ' : ''}₹{v[i]}</text></g>}
    </svg>
  )
}
