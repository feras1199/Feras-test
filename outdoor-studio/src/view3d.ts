import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Result } from './engine/calc'
import { bounds, difference, inPoly, offset, type Pt, type Region } from './engine/geometry'
import { type LayerId, layer, type Project } from './engine/model'
import { layout } from './engine/tiles'

const COLOURS: Record<LayerId | 'coping', string> = { tile: '#d9c6a5', coping: '#efe3cb', adhesive: '#8d9499', screed: '#b9b4aa', slab: '#85898c', base: '#a47f5c' }
type H = (p: Pt) => number
export class View3D {
  private r!: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(38, 1, 0.05, 400); private ctl!: OrbitControls
  private model = new THREE.Group(); private queued = false; private framed = false
  explode = 0; hidden = new Set<string>(); ok = true
  constructor(private el: HTMLElement) {
    try { this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }) } catch { this.ok = false; return }
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.setPixelRatio(Math.min(2, devicePixelRatio))
    el.append(this.r.domElement); this.r.domElement.setAttribute('aria-label', '3D view of the design. Drag to turn, scroll or pinch to zoom.')
    this.ctl = new OrbitControls(this.cam, this.r.domElement); this.ctl.maxPolarAngle = Math.PI * 0.95; this.ctl.addEventListener('change', () => this.draw())
    const sun = new THREE.DirectionalLight('#fff3dd', 2.6); sun.name = 'sun'; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02
    this.scene.add(new THREE.HemisphereLight('#e6f4fa', '#8b7a66', 1.7), sun, sun.target, this.model)
    new ResizeObserver(() => this.size()).observe(el)
  }
  private size() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.draw() }
  draw() { if (this.queued || !this.ok) return; this.queued = true; requestAnimationFrame(() => { this.queued = false; this.r.render(this.scene, this.cam) }) }
  view(kind: 'corner' | 'top' | 'section') {
    if (!this.ok) return
    const b = new THREE.Box3().setFromObject(this.model), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), d = Math.max(s.x, s.z, s.y * 1.6) * (this.cam.aspect < 1 ? 1.9 / this.cam.aspect : 1.62)
    this.ctl.target.copy(c); this.cam.position.copy(c).add(kind === 'top' ? new THREE.Vector3(0, d * 1.2, 0.01) : kind === 'section' ? new THREE.Vector3(0, d * 0.12, d) : new THREE.Vector3(d * 0.55, d * 0.62, d * 0.8)); this.ctl.update(); this.draw()
  }
  build(p: Project, r: Result) {
    if (!this.ok) return
    this.model.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.() }); this.model.clear()
    const b = bounds(p.outline), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, big = Math.max(b.w, b.h) / 1000
    const X = (q: Pt) => (q[0] - cx) / 1000, Z = (q: Pt) => (cy - q[1]) / 1000
    const T = (id: LayerId) => layer(p, id).thickness
    const mat = (c: string, o: any = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, side: THREE.DoubleSide, ...o })
    // A solid between two surfaces, given in mm below the finished level.
    const buf = () => ({ pos: [] as number[], col: [] as number[] })
    const solid = (o: ReturnType<typeof buf>, g: Region, top: H, bot: H, lift: number, tint: THREE.Color) => {
      const rings = [g.outer, ...g.holes], v2 = rings.map((q) => q.map((s) => new THREE.Vector2(s[0], s[1])))
      if (THREE.ShapeUtils.isClockWise(v2[0])) v2[0].reverse(); v2.slice(1).forEach((h) => { if (!THREE.ShapeUtils.isClockWise(h)) h.reverse() })
      const all = v2.flat().map((v) => [v.x, v.y] as Pt)
      const put = (q: Pt, f: H) => { o.pos.push(X(q), -f(q) / 1000 + lift, Z(q)); o.col.push(tint.r, tint.g, tint.b) }
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(v2[0], v2.slice(1))) { put(all[i], top); put(all[j], top); put(all[k], top); put(all[i], bot); put(all[k], bot); put(all[j], bot) }
      for (const ring of v2) for (let i = 0; i < ring.length; i++) { const a: Pt = [ring[i].x, ring[i].y], n = ring[(i + 1) % ring.length], c: Pt = [n.x, n.y]; put(a, bot); put(c, bot); put(c, top); put(a, bot); put(c, top); put(a, top) }
    }
    const mesh = (o: ReturnType<typeof buf>, m = mat('#ffffff', { vertexColors: true })) => {
      if (!o.pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3)); g.computeVertexNormals()
      const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; this.model.add(q); return q
    }
    const col = (c: string, j = 0) => new THREE.Color(c).offsetHSL(0, 0, j)
    const gap = this.explode * 0.55, lift: Record<LayerId, number> = { tile: gap * 4, adhesive: gap * 3, screed: gap * 2, slab: gap, base: 0 }
    const show = (id: string) => !this.hidden.has(id)
    const d0 = r.drop, flat = p.levels.slab === 'flat', full = T('tile') + T('adhesive') + T('screed')
    const slabTop: H = (q) => (flat ? r.maxDrop + full : d0(q) + full)
    if (show('tile')) {
      const o = buf(); for (const t of r.layout.pieces) { const j = (((t.id * 7919) % 13) - 6) / 220; solid(o, { outer: t.poly, holes: t.holes }, d0, (q) => d0(q) + T('tile'), lift.tile, col(t.narrow ? '#f0642f' : COLOURS.tile, j)) } mesh(o)
      const c = buf(); for (const g of r.coping) solid(c, g, d0, (q) => d0(q) + T('tile'), lift.tile + 0.001, col(COLOURS.coping)); mesh(c)
    }
    const slab = p.levels.slabUnderCoping ? [...r.paving, ...r.coping] : r.paving
    // Sloping layers are built from small cells so they follow the fall.
    const cells: Region[] = p.levels.mode === 'flat' ? slab : [...layout(r.paving, [b.x0, b.y0], { w: 500, h: 500, joint: 0, pattern: 'grid', angle: 0, ox: 0, oy: 0, minCut: 0 }).pieces.map((q) => ({ outer: q.poly, holes: q.holes })), ...(p.levels.slabUnderCoping ? r.coping : [])]
    const lay = (id: LayerId, set: Region[], top: H, bot: H) => { if (!show(id)) return; const o = buf(); for (const g of set) solid(o, g, top, bot, lift[id], col(COLOURS[id])); mesh(o) }
    const e = this.explode ? 0 : 0.4
    lay('adhesive', cells, (q) => d0(q) + T('tile') + e, (q) => d0(q) + T('tile') + T('adhesive'))
    lay('screed', cells, (q) => d0(q) + T('tile') + T('adhesive'), slabTop)
    lay('slab', flat ? slab : cells, slabTop, (q) => slabTop(q) + T('slab'))
    lay('base', flat ? slab : cells, (q) => slabTop(q) + T('slab'), (q) => slabTop(q) + T('slab') + T('base'))
    if (r.pool && show('pool')) { // depth is for show only
      const o = buf(), deep = 1500, inner = offset(r.pool, -40)[0] || r.pool
      solid(o, { outer: r.pool, holes: [] }, () => deep, () => deep + 150, 0, col('#cfe6ea')); for (const g of difference([r.pool], [inner])) solid(o, g, () => T('tile'), () => deep, 0, col('#dcebec')); mesh(o)
      const w = buf(); solid(w, { outer: inner, holes: [] }, () => 120, () => 121, 0, col('#1a9fb8')); mesh(w, mat('#22a6bf', { transparent: true, opacity: 0.72, roughness: 0.08, metalness: 0.1 }))!.castShadow = false
    }
    const base: H = () => r.maxDrop + r.rl.total
    if (show('items')) for (const i of p.items) {
      const o = buf(), g: Region = { outer: i.pts, holes: [] }, t = lift.tile
      if (i.type === 'house') { solid(o, g, () => -2700, base, 0, col('#f2f0ec')); mesh(o); const q = buf(); solid(q, { outer: offset(i.pts, 250)[0] || i.pts, holes: [] }, () => -2850, () => -2700, 0, col('#4d565b')); mesh(q) }
      else if (i.type === 'post') { solid(o, g, (q) => d0(q) - 900, base, 0, col('#59636a')); mesh(o) }
      else if (i.type === 'garden') {
        const at = (q: Pt) => d0(q); solid(o, g, (q) => at(q) + 30, base, 0, col('#5b4432')); mesh(o)
        const q = bounds(i.pts), spots: Pt[] = []; for (let x = q.x0 + 300; x < q.x1 && spots.length < 90; x += 480) for (let y = q.y0 + 300; y < q.y1 && spots.length < 90; y += 480) { const s: Pt = [x + ((x * 7 + y) % 130), y + ((x + y * 3) % 130)]; if (inPoly(s, i.pts)) spots.push(s) }
        const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.24, 1), mat('#fff', { flatShading: true }), spots.length), M = new THREE.Matrix4()
        spots.forEach((s, n) => { const k = 0.75 + ((n * 37) % 50) / 80; im.setMatrixAt(n, M.compose(new THREE.Vector3(X(s), 0.12 * k - at(s) / 1000, Z(s)), new THREE.Quaternion().setFromEuler(new THREE.Euler(n, n * 2, 0)), new THREE.Vector3(k, k * 1.1, k))); im.setColorAt(n, col(['#4f7d45', '#6b9650', '#3e6b46'][n % 3])) }); im.castShadow = true; this.model.add(im)
      } else if (i.type === 'deck') { const h = Math.min(...i.pts.map(d0)); for (const s of layout([g], [bounds(i.pts).x0, bounds(i.pts).y0], { w: 1e5, h: 135, joint: 5, pattern: 'grid', angle: 0, ox: 0, oy: 0, minCut: 0 }).pieces) solid(o, { outer: s.poly, holes: [] }, () => h, () => h + 25, 0, col('#8a5a3a', ((s.id % 5) - 2) / 60)); mesh(o) }
      else if (i.pts.length > 1) {
        const c = { drain: '#30383c', power: '#e8542a', water: '#2272c8' }[i.type as 'drain'] || '#333', deepBy = i.type === 'drain' ? -3 : r.rl.total + r.maxDrop + 80
        for (let k = 1; k < i.pts.length; k++) { const a = i.pts[k - 1], c2 = i.pts[k], l = Math.hypot(c2[0] - a[0], c2[1] - a[1]) || 1, n: Pt = [(-(c2[1] - a[1]) / l), (c2[0] - a[0]) / l], w = i.type === 'drain' ? 55 : 25; solid(o, { outer: [[a[0] + n[0] * w, a[1] + n[1] * w], [a[0] - n[0] * w, a[1] - n[1] * w], [c2[0] - n[0] * w, c2[1] - n[1] * w], [c2[0] + n[0] * w, c2[1] + n[1] * w]], holes: [] }, (q) => (i.type === 'drain' ? d0(q) : 0) + deepBy, (q) => (i.type === 'drain' ? d0(q) : 0) + deepBy + (i.type === 'drain' ? 60 : 50), i.type === 'drain' ? t : 0, col(c)) } mesh(o)
      } else {
        const q = i.pts[0], y = -d0(q) / 1000 + t, post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, i.type === 'light' ? 0.7 : 0.9), mat(i.type === 'light' ? '#2c3336' : i.type === 'tap' ? '#2272c8' : '#e8542a')); post.position.set(X(q), y + 0.4, Z(q)); post.castShadow = true; this.model.add(post)
        const h = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), mat(i.type === 'light' ? '#ffe9a8' : '#dfe5e7', i.type === 'light' ? { emissive: '#ffcf5a', emissiveIntensity: 1.4 } : {})); h.position.set(X(q), y + 0.82, Z(q)); this.model.add(h)
      }
    }
    const sun = this.scene.getObjectByName('sun') as THREE.DirectionalLight, s = big * 0.95 + 2; sun.position.set(-big * 0.7, big * 1.3, big * 0.75); Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.1, far: big * 5 }); sun.shadow.camera.updateProjectionMatrix()
    this.size(); if (!this.framed && this.el.clientWidth) { this.framed = true; this.view('corner') } this.draw()
  }
}
