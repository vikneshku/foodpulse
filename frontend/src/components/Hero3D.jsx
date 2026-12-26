import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { burst } from './Burst'

/** Procedural 3D still-life (tomatoes on the vine, onions, garlic, rice, lentils) – drifts gently, parallax on mouse, tomatoes bounce on click. */
export default function Hero3D() {
  const mount = useRef(null)
  useEffect(() => {
    const el = mount.current; const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let renderer
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }) } catch { return }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
    renderer.domElement.className = 'scene'; el.appendChild(renderer.domElement)
    const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(26, 1, .1, 100); cam.position.set(0, 21, 8.6); cam.lookAt(0, 0, -.9)
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dde3, 1.15))
    const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(-5, 11, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 7; sun.shadow.bias = -.0004
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 }); scene.add(sun)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: .2 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor)
    const G = new THREE.Group(); G.rotation.y = -.35; scene.add(G); const bouncers = []
    const rnd = (a, b) => a + Math.random() * (b - a)

    const tomatoMat = new THREE.MeshPhysicalMaterial({ color: 0xd2281c, roughness: .3, clearcoat: .85, clearcoatRoughness: .18, sheen: .4 })
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x3f7d2b, roughness: .6 })
    const tomato = (x, z, s, ry = 0) => {
      const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 36), tomatoMat); body.scale.set(1, .84, 1); body.castShadow = true; g.add(body)
      for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.ConeGeometry(.13, .62, 5), greenMat); l.position.y = .8; l.rotation.z = Math.PI / 2 + .35; l.rotation.y = (i / 6) * Math.PI * 2; l.translateX(.18); l.castShadow = true; g.add(l) }
      const st = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, .3, 8), greenMat); st.position.y = .9; g.add(st)
      g.scale.setScalar(s); g.position.set(x * 1.35, s * .84, z * 1.3); g.rotation.y = ry; g.userData = { base: g.position.y, t: 0 }; G.add(g); bouncers.push(g); return g
    }
    ;[[-.9, .2, 1.05], [.55, -.35, .98], [1.75, -.9, .9], [-1.9, 1.4, .95], [-.4, 1.55, 1.0], [1.0, 1.0, .85], [.1, -1.6, .82]].forEach(([x, z, s], i) => tomato(x, z, s, i))
    // vine
    const vine = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(2.2, 1.3, -2.4), new THREE.Vector3(1.4, 1.55, -1.1), new THREE.Vector3(.4, 1.4, -.1), new THREE.Vector3(-.4, 1.1, .8), new THREE.Vector3(-.9, 1.0, 1.1)]), 40, .055, 8), greenMat); vine.castShadow = true; G.add(vine)
    // onions
    const onionMat = new THREE.MeshPhysicalMaterial({ color: 0x7a2c52, roughness: .42, clearcoat: .5 })
    const onion = (x, z, s) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), onionMat); m.scale.set(1, .82, 1); m.position.set(x, s * .8, z); m.scale.multiplyScalar(s); m.castShadow = true; G.add(m); const tip = new THREE.Mesh(new THREE.ConeGeometry(.2, .5, 14), onionMat); tip.position.set(x, s * 1.5, z); tip.scale.setScalar(s); G.add(tip); bouncers.push(m) }
    onion(-3.1, -.4, 1.05); onion(-2.4, -1.7, .9)
    // garlic
    const garlicMat = new THREE.MeshPhysicalMaterial({ color: 0xf1e6e4, roughness: .55, sheen: 1, sheenColor: new THREE.Color(0xe9bcc8) })
    ;[[-1.2, -2.2, .62], [2.4, .6, .7], [-3.3, 1.6, .6]].forEach(([x, z, s]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), garlicMat); m.scale.set(s, s * .9, s); m.position.set(x, s * .85, z); m.castShadow = true; G.add(m); const t = new THREE.Mesh(new THREE.ConeGeometry(.22 * s, .8 * s, 10), garlicMat); t.position.set(x, s * 1.75, z); t.castShadow = true; G.add(t) })
    // rice + lentils (instanced)
    const dummy = new THREE.Object3D()
    const rice = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.035, .16, 3, 6), new THREE.MeshStandardMaterial({ color: 0xfbf7ee, roughness: .5 }), 900); rice.castShadow = true
    for (let i = 0; i < 900; i++) { const r = Math.pow(Math.random(), .6) * 1.6, a = Math.random() * 6.28; dummy.position.set(-2.3 + Math.cos(a) * r * 1.2, .04 + Math.random() * .1, 3.2 + Math.sin(a) * r * .8); dummy.rotation.set(Math.random() * 3, Math.random() * 6, Math.random() * 3); dummy.updateMatrix(); rice.setMatrixAt(i, dummy.matrix) }
    G.add(rice)
    const lent = new THREE.InstancedMesh(new THREE.SphereGeometry(.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe27a2b, roughness: .55 }), 700); lent.castShadow = true
    for (let i = 0; i < 700; i++) { const r = Math.pow(Math.random(), .55) * 1.25, a = Math.random() * 6.28; dummy.position.set(2.6 + Math.cos(a) * r, .05 + Math.random() * .08, 2.7 + Math.sin(a) * r * .85); dummy.scale.set(1, .7, 1); dummy.rotation.set(Math.random() * 3, 0, 0); dummy.updateMatrix(); lent.setMatrixAt(i, dummy.matrix); dummy.scale.set(1, 1, 1) }
    G.add(lent)

    const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < .85 ? 40 : 30; cam.updateProjectionMatrix() }
    size(); const ro = new ResizeObserver(size); ro.observe(el)
    let mx = 0, my = 0; const move = (e) => { const r = el.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - .5; my = (e.clientY - r.top) / r.height - .5 }
    el.addEventListener('pointermove', move)
    const ray = new THREE.Raycaster(); const click = (e) => {
      const r = el.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam)
      const hit = ray.intersectObjects(bouncers, true)[0]; if (!hit) return
      let o = hit.object; while (o.parent && !bouncers.includes(o)) o = o.parent; if (bouncers.includes(o)) { o.userData.t = 1; burst(e.clientX, e.clientY, { kind: 'spark', colors: ['#ee6a45', '#fde99d', '#3f7d2b', '#fff'] }) }
    }
    el.addEventListener('click', click)
    let raf; const clock = new THREE.Clock()
    const draw = () => {
      const t = clock.getElapsedTime()
      if (!reduce) { G.rotation.y = -.35 + Math.sin(t * .25) * .12 + mx * .25; G.rotation.x = my * .06; G.position.y = Math.sin(t * .8) * .05 }
      bouncers.forEach((b) => { if (b.userData.t > 0) { b.userData.t = Math.max(0, b.userData.t - .02); b.position.y = (b.userData.base ?? b.position.y) + Math.sin(b.userData.t * Math.PI) * .9 } })
      renderer.render(scene, cam); raf = requestAnimationFrame(draw)
    }
    draw()
    return () => { cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('pointermove', move); el.removeEventListener('click', click); renderer.dispose(); scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; Array.isArray(m) ? m.forEach((x) => x.dispose()) : m?.dispose?.() }); renderer.domElement.remove() }
  }, [])
  return <div ref={mount} style={{ position: 'absolute', inset: 0, zIndex: 1, cursor: 'pointer' }} aria-hidden="true" />
}
