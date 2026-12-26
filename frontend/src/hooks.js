import { useEffect, useRef, useState, useCallback, createContext, useContext } from 'react'
import { api } from './api'

export const AppCtx = createContext(null)
export const useApp = () => useContext(AppCtx)

/** Fetch with loading/error state; refetches when deps change. */
export function useApi(path, params, deps = []) {
  const [state, set] = useState({ data: null, loading: true, error: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!path) return
    let alive = true
    set((s) => ({ ...s, loading: true, error: null }))
    api.get(path, params).then((data) => alive && set({ data, loading: false, error: null })).catch((e) => alive && set({ data: null, loading: false, error: e.message }))
    return () => { alive = false }
  }, [path, JSON.stringify(params), tick, ...deps])
  return { ...state, reload: useCallback(() => setTick((t) => t + 1), []) }
}

export function useCountUp(target, ms = 1100, decimals = 0) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (target == null || isNaN(target)) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) return setV(target)
    let raf, t0
    const step = (t) => { t0 ??= t; const p = Math.min(1, (t - t0) / ms); const e = 1 - Math.pow(1 - p, 4); setV(target * e); if (p < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return decimals ? v.toFixed(decimals) : Math.round(v)
}

export function useTilt(max = 5) {
  const ref = useRef(null)
  const onMove = (e) => {
    const el = ref.current; if (!el) return
    const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5; const y = (e.clientY - r.top) / r.height - .5
    el.style.setProperty('--ry', (x * max).toFixed(2) + 'deg'); el.style.setProperty('--rx', (-y * max).toFixed(2) + 'deg')
  }
  const onLeave = () => { const el = ref.current; if (!el) return; el.style.setProperty('--ry', '0deg'); el.style.setProperty('--rx', '0deg') }
  return { ref, onMouseMove: onMove, onMouseLeave: onLeave }
}
