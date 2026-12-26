import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useCountUp, useTilt } from '../hooks'
import { burstFromEvent } from './Burst'

/** Button with ripple from the pointer, press-down state and optional spark burst. */
export function Btn({ variant = 'black', sm, burst: b, onClick, children, className = '', ...p }) {
  const ref = useRef(null)
  const click = (e) => {
    const el = ref.current, r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2
    const s = document.createElement('span'); s.className = 'ripple'
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`
    el.appendChild(s); setTimeout(() => s.remove(), 750)
    if (b) burstFromEvent(e, { kind: b === true ? 'spark' : b })
    onClick?.(e)
  }
  return <button ref={ref} className={`btn btn-${variant} ${sm ? 'btn-sm' : ''} ${className}`} onClick={click} {...p}>{children}</button>
}

/** Ripple-enabled generic clickable wrapper (cards, icon buttons). */
export function rippleOn(e) {
  const el = e.currentTarget, r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2
  const s = document.createElement('span'); s.className = 'ripple'; s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`
  el.appendChild(s); setTimeout(() => s.remove(), 750)
}
export const IconBtn = ({ children, onClick, className = '', ...p }) => <button className={`icon-btn ${className}`} onClick={(e) => { rippleOn(e); onClick?.(e) }} {...p}>{children}</button>

export function Seg({ value, onChange, options, sm, dark }) {
  const ref = useRef(null); const [th, setTh] = useState({ left: 4, width: 0 })
  useLayoutEffect(() => { const b = ref.current?.querySelector('button.on'); if (b) setTh({ left: b.offsetLeft, width: b.offsetWidth }) }, [value, options.length])
  return (
    <div className={`seg ${sm ? 'sm' : ''}`} ref={ref}>
      <span className="thumb" style={{ left: th.left, width: th.width }} />
      {options.map((o) => { const v = o.value ?? o; const l = o.label ?? o; return <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button> })}
    </div>
  )
}
/** Select; options may carry `group` to render <optgroup>s (used for the 70+ commodity lists). */
export const Select = ({ value, onChange, options, label, ...p }) => {
  const opt = (o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>
  const groups = [...new Set(options.map((o) => o.group).filter(Boolean))]
  return (
    <div className="field">{label && <label>{label}</label>}
      <div className="sel"><select value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...p}>
        {options.filter((o) => !o.group).map(opt)}
        {groups.map((g) => <optgroup key={g} label={g}>{options.filter((o) => o.group === g).map(opt)}</optgroup>)}
      </select></div></div>
  )
}
export const commOptions = (list) => list.map((c) => ({ value: c.commodity_id ?? c.id, label: c.commodity_name ?? c.name, group: c.category }))
export const Chip = ({ tone = '', children, title }) => <span className={`chip ${tone}`} title={title}>{children}</span>
export const Skel = ({ h = 120, r = 20, style }) => <div className="skel" style={{ height: h, borderRadius: r, ...style }} />
export const Card = ({ tone = '', children, className = '', i = 0, tilt, style, ...p }) => {
  const t = useTilt(3); const tp = tilt ? t : {}
  return <section className={`card ${tone} ${tilt ? 'tilt' : ''} rise ${className}`} style={{ '--i': i, ...style }} {...tp} {...p}>{children}</section>
}
export const CardHead = ({ icon, title, right }) => <div className="card-h"><h3>{icon && <span className="ico">{icon}</span>}{title}</h3>{right}</div>
export function Num({ v, d = 0, prefix = '', suffix = '' }) { const x = useCountUp(v, 1100, d); return <>{v == null ? '–' : prefix + Number(x).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }) + suffix}</> }
export const Err = ({ msg }) => <div className="note red">⚠ {msg}</div>
export const Empty = ({ children }) => <div className="empty">{children}</div>
export function Drawer({ open, onClose, children }) {
  useEffect(() => { if (!open) return; const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [open])
  if (!open) return null
  return <><div className="drawer-bg" onClick={onClose} /><aside className="drawer">{children}</aside></>
}
export const CTip = ({ active, payload, label, fmt }) => !active || !payload?.length ? null : (
  <div className="ctt"><b>{label}</b>{payload.filter((p) => p.value != null).map((p, i) => <div key={i}><i style={{ width: 8, height: 8, borderRadius: 4, background: p.color || p.stroke || p.fill }} />{p.name}: {fmt ? fmt(p.value, p) : (Array.isArray(p.value) ? p.value.join(' – ') : p.value)}</div>)}</div>)
export const PageHead = ({ title, sub, right }) => <div className="page-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="row">{right}</div></div>
