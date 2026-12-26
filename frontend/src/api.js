const j = async (r) => {
  if (!r.ok) { let m = r.statusText; try { const b = await r.json(); m = b.detail || m } catch {} throw new Error(typeof m === 'string' ? m : JSON.stringify(m)) }
  return r.json()
}
const qs = (p = {}) => { const s = new URLSearchParams(); Object.entries(p).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && s.set(k, v)); const t = s.toString(); return t ? '?' + t : '' }
export const api = {
  get: (path, p) => fetch('/api' + path + qs(p)).then(j),
  post: (path, body) => fetch('/api' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(j),
  patch: (path, body) => fetch('/api' + path, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(j),
  upload: (path, form) => fetch('/api' + path, { method: 'POST', body: form }).then(j),
  url: (path, p) => '/api' + path + qs(p),
  download: async (path, p) => {
    const r = await fetch('/api' + path + qs(p)); if (!r.ok) throw new Error('Export failed')
    const cd = r.headers.get('Content-Disposition') || ''; const name = (cd.match(/filename="?([^"]+)"?/) || [])[1] || 'download'
    const blob = await r.blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    return name
  },
}
export const inr = (v, d = 2) => v == null ? '–' : '₹' + Number(v).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d })
export const pct = (v, d = 1) => v == null ? '–' : (v > 0 ? '+' : '') + Number(v).toFixed(d) + '%'
export const compact = (v) => v == null ? '–' : Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(v)
export const unitLabel = (u) => ({ kg: '/kg', litre: '/litre', dozen: '/dozen' }[u] || '')
export const fdate = (s) => s ? new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '–'
export const ago = (d) => d === 0 ? 'today' : d === 1 ? '1 day ago' : `${d} days ago`
