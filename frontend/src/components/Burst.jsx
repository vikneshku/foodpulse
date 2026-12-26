import { useEffect, useRef } from 'react'

/** Lottie-style particle bursts drawn on a canvas overlay (no external dependency).
 *  Call burst(x, y, {kind}) from anywhere: 'spark' (radial sparks), 'confetti', 'check' (ring + sparks). */
const listeners = new Set()
export const burst = (x, y, opts = {}) => listeners.forEach((l) => l(x, y, opts))
export const burstFromEvent = (e, opts) => { const r = e.currentTarget?.getBoundingClientRect?.(); burst(r ? r.left + r.width / 2 : e.clientX, r ? r.top + r.height / 2 : e.clientY, opts) }

const PAL = ['#fde99d', '#ee6a45', '#c8d9f1', '#0a0a0b', '#ffffff', '#fbdd72']
export default function BurstLayer() {
  const cv = useRef(null)
  useEffect(() => {
    const c = cv.current, ctx = c.getContext('2d'); let parts = [], rings = [], raf
    const size = () => { c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio; ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0) }
    size(); addEventListener('resize', size)
    const loop = () => {
      ctx.clearRect(0, 0, innerWidth, innerHeight)
      rings = rings.filter((r) => r.life > 0)
      rings.forEach((r) => { r.life -= 1; const p = 1 - r.life / r.max; ctx.beginPath(); ctx.arc(r.x, r.y, 8 + p * r.R, 0, 7); ctx.strokeStyle = r.color; ctx.globalAlpha = (1 - p) * .8; ctx.lineWidth = 3 * (1 - p) + .5; ctx.stroke() })
      parts = parts.filter((p) => p.life > 0)
      parts.forEach((p) => {
        p.life -= 1; p.vx *= p.drag; p.vy = p.vy * p.drag + p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr
        const a = Math.max(0, p.life / p.max); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = a; ctx.fillStyle = p.color
        if (p.shape === 'spark') { ctx.beginPath(); ctx.moveTo(-p.s * 2, 0); ctx.lineTo(0, -p.s * .45); ctx.lineTo(p.s * 2, 0); ctx.lineTo(0, p.s * .45); ctx.fill() }
        else if (p.shape === 'rect') ctx.fillRect(-p.s, -p.s / 2, p.s * 2, p.s)
        else { ctx.beginPath(); ctx.arc(0, 0, p.s, 0, 7); ctx.fill() }
        ctx.restore()
      })
      ctx.globalAlpha = 1
      raf = parts.length || rings.length ? requestAnimationFrame(loop) : 0
    }
    const on = (x, y, { kind = 'spark', colors = PAL } = {}) => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const n = kind === 'confetti' ? 70 : 26
      for (let i = 0; i < n; i++) {
        const a = kind === 'confetti' ? -Math.PI / 2 + (Math.random() - .5) * 1.8 : Math.random() * Math.PI * 2
        const sp = kind === 'confetti' ? 5 + Math.random() * 9 : 2.5 + Math.random() * 5.5
        parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: kind === 'confetti' ? .22 : .06, drag: .955, rot: Math.random() * 6, vr: (Math.random() - .5) * .35, s: 2 + Math.random() * 3.5,
          life: 42 + Math.random() * 26, max: 68, color: colors[(Math.random() * colors.length) | 0], shape: kind === 'confetti' ? (Math.random() < .5 ? 'rect' : 'dot') : (Math.random() < .6 ? 'spark' : 'dot') })
      }
      if (kind !== 'confetti') rings.push({ x, y, life: 30, max: 30, R: 58, color: colors[1] ?? '#ee6a45' })
      if (!raf) raf = requestAnimationFrame(loop)
    }
    listeners.add(on); return () => { listeners.delete(on); removeEventListener('resize', size); cancelAnimationFrame(raf) }
  }, [])
  return <canvas ref={cv} className="burst-layer" />
}
