import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const label = (txt, { size = 44, color = '#3a3d42', bold = false } = {}) => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.font = `${bold ? 500 : 400} ${size}px Outfit, sans-serif`; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 256, 64)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); s.scale.set(2.6, .49, 1); return s
}
const ramp = (t) => new THREE.Color().lerpColors(new THREE.Color(0xfde99d), new THREE.Color(0xe8512d), Math.min(1, Math.max(0, t))).lerp(new THREE.Color(0x0a0a0b), Math.max(0, t - .85) * .8)

/** Interactive 3D bar chart. rows[r][c] values (null = no data). rowLabels / colLabels. highlight = [r,c] gets a green outline. Drag to orbit, hover for value. */
export default function Bars3D({ rows, rowLabels = [], colLabels = [], fmt = (v) => v, height = 400, highlight, dim = [] }) {
  const ref = useRef(null), tip = useRef(null)
  useEffect(() => {
    const el = ref.current; if (!rows?.length) return
    let renderer; try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }) } catch { el.textContent = 'WebGL not available in this browser.'; return }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; el.appendChild(renderer.domElement)
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, .1, 200)
    const R = rows.length, C = rows[0].length, gap = 1.25, W = (C - 1) * gap, D = (R - 1) * gap
    const flat = rows.flat().filter((v) => v != null); const mn = Math.min(...flat), mx = Math.max(...flat), hmax = 4.2
    const hOf = (v) => .25 + ((v - mn * .6) / (mx - mn * .6 || 1)) * hmax
    scene.add(new THREE.HemisphereLight(0xffffff, 0xcfd5de, 1.4)); const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(-6, 12, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 }); scene.add(sun)
    const base = new THREE.Mesh(new THREE.BoxGeometry(W + 3, .16, D + 3), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 })); base.position.set(0, -.09, 0); base.receiveShadow = true; scene.add(base)
    const grid = new THREE.GridHelper(Math.max(W, D) + 3, Math.max(C, R) + 2, 0xd5d9df, 0xe6e9ed); grid.position.y = .001; scene.add(grid)
    const bars = []
    rows.forEach((row, r) => row.forEach((v, c) => {
      if (v == null) return; const h = hOf(v), t = (v - mn) / (mx - mn || 1)
      const m = new THREE.Mesh(new THREE.BoxGeometry(.86, 1, .86), new THREE.MeshPhysicalMaterial({ color: dim.some(([a, b]) => a === r && b === c) ? 0xcfd2d6 : ramp(t), roughness: .35, clearcoat: .6 }))
      m.position.set(c * gap - W / 2, 0, r * gap - D / 2); m.scale.y = .001; m.castShadow = true; m.userData = { r, c, v, h, t0: performance.now() + (r * C + c) * 35 }; scene.add(m); bars.push(m)
      if (highlight && highlight[0] === r && highlight[1] === c) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.98, 1, .98)), new THREE.LineBasicMaterial({ color: 0x2f9e6a })); m.add(e) }
    }))
    colLabels.forEach((l, c) => { const s = label(String(l), { size: 64 }); s.position.set(c * gap - W / 2, .02, D / 2 + 1.0); s.scale.set(2.3, .58, 1); scene.add(s) })
    rowLabels.forEach((l, r) => { const s = label(String(l), { size: 64, bold: true, color: '#0a0a0b' }); s.position.set(-W / 2 - 1.9, .02, r * gap - D / 2); s.scale.set(2.2, .55, 1); scene.add(s) })
    const span = Math.max(W, D, 6); cam.position.set(span * .5, span * .62 + 3, span * 1.2 + 3); const ctl = new OrbitControls(cam, renderer.domElement); ctl.enableDamping = true; ctl.target.set(0, 1.2, 0); ctl.maxPolarAngle = Math.PI / 2.05; ctl.minDistance = 5; ctl.maxDistance = 40
    ctl.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches; ctl.autoRotateSpeed = .5
    ctl.addEventListener('start', () => (ctl.autoRotate = false))
    const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }; size(); const ro = new ResizeObserver(size); ro.observe(el)
    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(2, 2); let hov = null
    const move = (e) => { const b = renderer.domElement.getBoundingClientRect(); mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); tip.current.style.left = e.clientX - b.left + 'px'; tip.current.style.top = e.clientY - b.top + 'px' }
    const leave = () => mouse.set(2, 2); renderer.domElement.addEventListener('pointermove', move); renderer.domElement.addEventListener('pointerleave', leave)
    let raf; const ease = (p) => 1 - Math.pow(1 - p, 3)
    const loop = () => {
      const now = performance.now(); bars.forEach((b) => { const p = Math.min(1, Math.max(0, (now - b.userData.t0) / 900)); const target = b.userData.h * ease(p) * (b === hov ? 1.06 : 1); b.scale.y += (Math.max(.001, target) - b.scale.y) * .3; b.position.y = b.scale.y / 2 })
      ray.setFromCamera(mouse, cam); const h = ray.intersectObjects(bars)[0]?.object ?? null
      if (h !== hov) { hov = h; renderer.domElement.style.cursor = h ? 'pointer' : ''; const t = tip.current; if (h) { const { r, c, v } = h.userData; t.textContent = `${rowLabels[r] ? rowLabels[r] + ' · ' : ''}${colLabels[c]}: ${fmt(v)}`; t.style.opacity = 1 } else t.style.opacity = 0 }
      ctl.update(); renderer.render(scene, cam); raf = requestAnimationFrame(loop)
    }; loop()
    return () => { cancelAnimationFrame(raf); ro.disconnect(); ctl.dispose(); renderer.dispose(); scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; Array.isArray(m) ? m.forEach((x) => x.dispose()) : (m?.map?.dispose?.(), m?.dispose?.()) }); renderer.domElement.remove() }
  }, [JSON.stringify(rows), JSON.stringify(rowLabels), JSON.stringify(colLabels), JSON.stringify(highlight), JSON.stringify(dim)])
  return <div className="three" ref={ref} style={{ height }}><div className="tip3" ref={tip} /><div className="hint">Drag to rotate · scroll to zoom · hover a bar · heights start at 60% of the lowest value</div></div>
}
