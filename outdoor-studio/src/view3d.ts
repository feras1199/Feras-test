import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import type { Result } from './engine/calc'
import { bounds, centroid, difference, inPoly, intersection, offset, polyArea, type Pt, rect, type Region } from './engine/geometry'
import { roofFaces, roofZ } from './engine/house'
import { looks, pavingLook } from './engine/looks'
import { ELEMENTS, type LayerId, layer, type Project, props, view } from './engine/model'
import { layout, type Piece } from './engine/tiles'
import { lawn, leaves, lining, loaded, random, shine, texture, SKIES, type Sky, sky, surface } from './materials'
import { blades, furniture, planting, treeline, trees } from './scenery'

type H = (p: Pt) => number
export interface Info { title: string; rows: [string, string][]; id?: string }
type Cell = { g: Region; top: H; bot: H; lift: number; c: THREE.Color; du: number; dv: number }
type Buf = { pos: number[]; col: number[]; uv?: number[]; off?: [number, number]; ang?: number; cells?: Cell[]; parts: { end: number; info: () => Info; g: Region; top: H; bot: H; lift: number }[] }
const f2 = (v: number, d = 2) => v.toFixed(d)
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }'
export class View3D {
  private r!: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(38, 1, 0.12, 900); private ctl!: OrbitControls
  private model = new THREE.Group(); private mark = new THREE.Group(); private lid = new THREE.Group(); private origin: Pt = [0, 0]; private queued = false; private framed = false; private plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6); private put!: (o: Buf, g: Region, top: H, bot: H, lift: number, c: THREE.Color) => void
  private sun!: THREE.DirectionalLight; private fill!: THREE.DirectionalLight; private skyMap: THREE.Texture | null = null; private env: THREE.WebGLRenderTarget | null = null; private big = 20; private focus = new THREE.Box3(); private centre = new THREE.Vector3()
  // Still pictures: many slightly different frames are averaged, which gives soft shadows, shade in corners and smooth edges.
  private n = 0; private timer = 0; private one: THREE.WebGLRenderTarget | null = null; private sum: THREE.WebGLRenderTarget[] = []; private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private flat = new THREE.Scene(); private eye = new THREE.Camera(); private spent = 0; private last = 0
  private mix = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u; uniform sampler2D a, b; uniform float k; void main(){ gl_FragColor = mix(texture2D(a, u), min(texture2D(b, u), vec4(12.)), k); }', uniforms: { a: { value: null }, b: { value: null }, k: { value: 1 } }, depthTest: false, depthWrite: false, toneMapped: false })
  private show = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u; uniform sampler2D a; void main(){ gl_FragColor = vec4(texture2D(a, u).rgb, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', uniforms: { a: { value: null } }, depthTest: false, depthWrite: false })
  explode = 0; cut = 0; hidden = new Set<string>(); stage: { done: Set<string>; now: Set<string> } | null = null; ok = true; still = false; private lite = false; time: Sky = 'day'; marks = false; onPick: (i: Info | null) => void = () => {}; onStill: (done: boolean) => void = () => {}
  constructor(private el: HTMLElement, private plain = false) {
    try { this.r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }) } catch { this.ok = false; return }
    const r = this.r; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setPixelRatio(Math.min(2, devicePixelRatio)); r.toneMapping = THREE.ACESFilmicToneMapping
    const c = r.domElement; el.append(c); c.setAttribute('role', 'img'); c.setAttribute('aria-label', '3D view of the design. Drag to turn, scroll or pinch to zoom, tap a part for details.')
    this.ctl = new OrbitControls(this.cam, c); this.ctl.addEventListener('change', () => this.draw()); this.quad.frustumCulled = false; this.flat.add(this.quad)
    const light = (px: number) => { const l = new THREE.DirectionalLight('#ffffff', 1); l.castShadow = true; l.shadow.mapSize.set(px, px); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.025; this.scene.add(l, l.target); return l }; this.sun = light(matchMedia('(pointer:coarse)').matches ? 2048 : 4096); this.fill = light(1024); this.sun.name = 'sun'
    this.scene.add(this.model, this.mark, this.lid); this.scene.fog = new THREE.FogExp2('#b9c6cf', 0.0042); loaded.tell.add(() => { if (!loaded.waiting) this.backdrop(); this.draw() })
    let at = [0, 0]; c.addEventListener('pointerdown', (e) => (at = [e.clientX, e.clientY])); c.addEventListener('pointerup', (e) => { if (Math.hypot(e.clientX - at[0], e.clientY - at[1]) < 6) this.pick(e.clientX, e.clientY) })
    if (!plain) { new ResizeObserver(() => this.size()).observe(el); this.light(this.time) }
  }
  /** Swaps the sky and the light that goes with it. */
  light(id: Sky) {
    this.time = id; const k = SKIES[id]; leaves(id === 'day' ? 1 : 0.12); this.r.toneMappingExposure = k.exposure; this.sun.color.set(k.colour); this.sun.intensity = k.power; this.fill.color.set(k.fillC); this.fill.intensity = k.fill; (this.scene.fog as THREE.FogExp2).color.set(k.fog)
    sky(id, (t) => { if (this.time !== id) return; const g = new THREE.PMREMGenerator(this.r), e = g.fromEquirectangular(t); g.dispose(); this.env?.dispose(); this.env = e; this.scene.environment = e.texture; this.scene.environmentIntensity = k.env; this.skyMap = t; this.model.traverse((o: any) => { if (o.userData.shine) { o.material.envMap = e.texture; o.material.needsUpdate = true } }); this.backdrop(); this.refresh() })
  }
  private size() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); for (const t of [this.one, ...this.sum]) t?.dispose(); this.one = null; this.sum = []; this.draw() }
  /** A quick frame now, then the slow good one once nothing has changed for a moment. */
  draw() { if (!this.ok || this.plain) return; this.n = 0; this.still = false; this.onStill(false); this.spent = 0; clearTimeout(this.timer); if (this.queued) return; this.queued = true; requestAnimationFrame(() => { this.queued = false; this.aim(-1); this.r.render(this.scene, this.cam); this.still = false; this.onStill(false); clearTimeout(this.timer); this.timer = window.setTimeout(() => requestAnimationFrame(() => this.refine()), 220) }) }
  private aim(i: number) {
    const k = SKIES[this.time], R = this.big * 2.2, a = i < 0 ? 0 : ((i * 0.7548776662) % 1), b = i < 0 ? 0 : ((i * 0.5698402909) % 1), put = (l: THREE.DirectionalLight, d: THREE.Vector3) => { l.position.copy(this.centre).addScaledVector(d, R); l.target.position.copy(this.centre) }
    const u = new THREE.Vector3(0, 1, 0).cross(k.sun).normalize(), v = k.sun.clone().cross(u), q = i < 0 ? 0 : 0.016 * Math.sqrt(b), d = k.sun.clone().addScaledVector(u, q * Math.cos(a * 6.283)).addScaledVector(v, q * Math.sin(a * 6.283)).normalize(); put(this.sun, d)
    if (i < 0) put(this.fill, new THREE.Vector3(0.25, 1, 0.35).normalize()); else { const y = 0.06 + 0.94 * b, s = Math.sqrt(1 - y * y); put(this.fill, new THREE.Vector3(s * Math.cos(a * 6.283), y, s * Math.sin(a * 6.283))) }
    // The one overhead frame would be brighter than the average of the whole sky, so it is turned down to match.
    this.fill.intensity = k.fill * (i < 0 ? 0.55 : 1)
  }
  private refine() {
    if (this.n || this.queued || !this.el.clientWidth || loaded.waiting) return; const s = this.r.getDrawingBufferSize(new THREE.Vector2()), rt = (o: any) => new THREE.WebGLRenderTarget(s.x, s.y, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o })
    this.one ||= rt({ type: THREE.HalfFloatType }); if (!this.sum.length) this.sum = [0, 1].map(() => rt({ type: this.r.extensions.has('EXT_color_buffer_float') && this.r.extensions.has('OES_texture_float_linear') ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false }))
    this.last = performance.now(); this.step()
  }
  private step() {
    if (this.queued || !this.one) return; const i = this.n, r = this.r, w = this.one.width, h = this.one.height, pass = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => { this.quad.material = m; r.setRenderTarget(to); r.render(this.flat, this.eye) }
    this.aim(i); this.cam.setViewOffset(w, h, ((i * 0.7548776662 + 0.5) % 1) - 0.5, ((i * 0.5698402909 + 0.5) % 1) - 0.5, w, h); r.setRenderTarget(this.one); r.clear(); r.render(this.scene, this.cam); this.cam.clearViewOffset()
    const clip = r.clippingPlanes; r.clippingPlanes = []; r.shadowMap.enabled = true; const [a, b] = i % 2 ? [this.sum[0], this.sum[1]] : [this.sum[1], this.sum[0]]; this.mix.uniforms.a.value = a.texture; this.mix.uniforms.b.value = this.one.texture; this.mix.uniforms.k.value = 1 / (i + 1); pass(this.mix, b); if (i > 5) { this.show.uniforms.a.value = b.texture; pass(this.show, null) } r.setRenderTarget(null); r.clippingPlanes = clip
    if (i === 1 || i === 2) { r.readRenderTargetPixels(b, 0, 0, 1, 1, b.texture.type === THREE.FloatType ? new Float32Array(4) : new Uint16Array(4)); const ms = performance.now() - this.last; if (i === 2 && ms > 260 && !this.lite) { this.slim(); return } }
    this.n++; const t = performance.now(); this.spent += t - this.last; this.last = t
    // Strong graphics cards get 72 frames in about a second. Slow ones stop after a few seconds with fewer.
    if (this.n < 72 && (this.n < (this.lite ? 7 : 10) || this.spent < (this.lite ? 4000 : 6000))) setTimeout(() => requestAnimationFrame(() => { if (this.n === i + 1) this.step() }), this.lite ? 60 : 0); else { this.still = true; this.onStill(true) }
  }
  /** Slow devices: smaller shadows, one pixel per dot and no separate blades of grass. */
  private slim() { this.lite = true; this.r.setPixelRatio(1); for (const l of [this.sun, this.fill]) { l.shadow.mapSize.setScalar(l === this.sun ? 1536 : 512); l.shadow.map?.dispose(); l.shadow.map = null } this.size(); this.refresh() }
  /** The finished picture as a PNG. */
  picture(): Promise<Blob> { return new Promise((ok, no) => this.r.domElement.toBlob((b) => (b ? ok(b) : no(Error('no picture'))), 'image/png')) }
  private backdrop() { const old = this.model.getObjectByName('Tree line') as THREE.InstancedMesh | undefined, y = this.model.userData.level; if (y === undefined || this.plain || loaded.waiting) return; if (old) { this.model.remove(old); old.geometry.dispose(); (old.material as THREE.Material).dispose(); old.dispose() } const m = treeline(this.r, this.env?.texture ?? null, 85 + this.big, y); this.model.add(m); this.refresh() }
  private box() { const b = new THREE.Box3(); this.model.children.forEach((m) => { if (m.visible && m.userData.tag !== 'ground' && m.userData.tag !== 'dress') b.expandByObject(m) }); return b.isEmpty() ? new THREE.Box3().setFromObject(this.model) : b }
  view(kind: 'corner' | 'top' | 'section' | 'eye') {
    if (!this.ok) return
    if (kind === 'eye') { const c = this.focus.getCenter(new THREE.Vector3()), s = this.focus.getSize(new THREE.Vector3()), d = Math.max(s.x, s.z) * (this.cam.aspect < 1 ? 1.1 : 0.72); this.ctl.target.set(c.x - s.x * 0.05, 0.5, c.z - s.z * 0.08); this.cam.position.set(c.x + d * 0.62, 1.75, c.z + s.z * 0.32 + d * 0.42); this.ctl.update(); this.draw(); return }
    const b = this.box(), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), A = this.cam.aspect, d = kind === 'section' ? Math.max(s.x / A, s.y) * 1.6 + s.z / 2 : Math.max(s.x, s.z, s.y * 1.6) * (A < 1 ? 1.9 / A : 1.5)
    this.ctl.target.copy(c); this.cam.position.copy(c).add(kind === 'top' ? new THREE.Vector3(0, d * 1.2, 0.01) : kind === 'section' ? new THREE.Vector3(0, d * 0.12, d) : new THREE.Vector3(d * 0.55, d * 0.62, d * 0.8)); this.ctl.update(); this.draw()
  }
  private pick(x: number, y: number) {
    const q = this.r.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((x - q.left) / q.width) * 2 - 1, 1 - ((y - q.top) / q.height) * 2), this.cam)
    const hit = ray.intersectObjects(this.model.children.filter((m) => m.visible && m.userData.parts), false).find((h) => this.plane.distanceToPoint(h.point) >= 0)
    this.mark.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.() }); this.mark.clear()
    if (!hit) { this.onPick(null); this.draw(); return }
    const part = (hit.object.userData.parts as Buf['parts']).find((p) => hit.faceIndex! < p.end)!
    const o: Buf = { pos: [], col: [], parts: [] }; this.put(o, part.g, (p) => part.top(p) - 4, (p) => part.bot(p) + 4, part.lift, new THREE.Color('#ff6a2b'))
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); this.mark.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ff6a2b', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }))); this.onPick(part.info()); this.draw()
  }
  /** Highlights a part by its item id without opening the panel. */
  select(id: string | null) { if (!this.ok || !id) return; for (const m of this.model.children) for (const p of (m.userData.parts || []) as Buf['parts']) { const i = p.info(); if (i.id !== id) continue; const o: Buf = { pos: [], col: [], parts: [] }; this.put(o, p.g, (q) => p.top(q) - 4, (q) => p.bot(q) + 4, p.lift, new THREE.Color('#ff6a2b')); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); this.mark.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ff6a2b', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }))); this.onPick(i); this.draw(); return } }
  /** Shows, hides and tints parts without rebuilding them. */
  refresh() {
    const b = this.box(); const studio = !!this.stage || this.explode > 0; this.scene.background = studio ? new THREE.Color(this.time === 'day' ? '#dfe5e8' : '#59606c') : this.skyMap; this.scene.backgroundIntensity = studio ? 1 : SKIES[this.time].back; (this.scene.fog as THREE.FogExp2).density = studio ? 0 : 0.0042; this.ctl.maxPolarAngle = Math.PI * (this.cut || this.explode || this.stage ? 0.95 : 0.494); this.plane.constant = this.cut ? b.max.z - ((b.max.z - b.min.z) * this.cut) / 100 : 1e6; this.r.clippingPlanes = this.cut ? [this.plane] : []
    for (const m of this.model.children as THREE.Mesh[]) { const t = m.userData.tag as string, s = this.stage
      m.visible = !this.hidden.has(t) && !((t === 'ground' || t === 'dress') && this.explode > 0) && !(m.userData.lawn && this.lite) && !(m.userData.lawn && s && (s.now.has('dig') || s.now.has('services'))) && !(t === 'dress' && s) && (!s || t === 'existing' || t === 'ground' || s.done.has(t) || s.now.has(t))
      const mat = m.material as THREE.MeshStandardMaterial; if (mat?.emissive && !m.userData.glow && !m.userData.extra) { const on = !!s && s.now.has(t) && t !== 'ground'; mat.emissive.set(on ? '#ff5a14' : '#000000'); mat.emissiveIntensity = on ? 0.32 : 1; if (t === 'ground' || t === 'dig') { const see = !!s && s.now.has('services') && !on; mat.transparent = see; mat.opacity = see ? 0.1 : 1; m.castShadow = !see; mat.depthWrite = !see; mat.needsUpdate = true } } }
    this.caps(); this.draw()
  }
  /** Solid faces where the model is cut, so it reads as a true section with every layer at its real thickness. */
  private caps() {
    this.lid.children.forEach((m: any) => m.geometry.dispose()); this.lid.clear(); if (!this.cut) return; const z = this.plane.constant - 0.003, [cx, cy] = this.origin, Y = cy - z * 1000
    for (const m of this.model.children as THREE.Mesh[]) { const cells = m.userData.cells as Cell[] | undefined; if (!m.visible || !cells || m.userData.extra || (m.material as THREE.Material).transparent) continue; const pos: number[] = [], col: number[] = [], uv: number[] = [], nor: number[] = []
      for (const k of cells) { const xs: number[] = []; for (const ring of [k.g.outer, ...k.g.holes]) for (let i = 0; i < ring.length; i++) { const a = ring[i], c = ring[(i + 1) % ring.length]; if (a[1] > Y !== c[1] > Y) xs.push(a[0] + ((Y - a[1]) / (c[1] - a[1])) * (c[0] - a[0])) } xs.sort((a, b) => a - b)
        for (let i = 0; i + 1 < xs.length; i += 2) { const n = Math.max(1, Math.ceil((xs[i + 1] - xs[i]) / 600)); for (let j = 0; j < n; j++) { const p = xs[i] + ((xs[i + 1] - xs[i]) * j) / n, q = xs[i] + ((xs[i + 1] - xs[i]) * (j + 1)) / n, y = (x: number, f: H) => -f([x, Y]) / 1000 + k.lift; for (const [x, f] of [[p, k.bot], [q, k.bot], [q, k.top], [p, k.bot], [q, k.top], [p, k.top]] as [number, H][]) { const h = y(x, f); pos.push((x - cx) / 1000, h, z); col.push(k.c.r, k.c.g, k.c.b); uv.push(x / 1000 + k.du, h + k.dv); nor.push(0, 0, 1) } } } }
      if (!pos.length) continue; const g = new THREE.BufferGeometry(); for (const [n, a, d] of [['position', pos, 3], ['color', col, 3], ['uv', uv, 2], ['normal', nor, 3]] as [string, number[], number][]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, d)); this.lid.add(new THREE.Mesh(g, m.material)) }
  }
  build(p: Project, r: Result) {
    if (!this.ok) return
    for (const G of [this.model, this.mark]) { G.traverse((o: any) => { if (o.userData.extra && !o.userData.own) { if (o.isInstancedMesh) o.dispose(); return } o.geometry?.dispose?.(); o.material?.dispose?.(); if (o.isInstancedMesh) o.dispose() }); G.clear() } this.onPick(null); const L = looks(p)
    const b = bounds([...p.outline, ...p.areas.flatMap((a) => a.outline), ...(p.building ? rect(p.building.x, p.building.y, p.building.w, p.building.h) : [])]), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, big = Math.max(b.w, b.h) / 1000; this.origin = [cx, cy]
    const X = (q: Pt) => (q[0] - cx) / 1000, Z = (q: Pt) => (cy - q[1]) / 1000, fin = p.levels.finished
    const mat = (c: string, o: any = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, side: THREE.DoubleSide, ...o })
    // A solid between two surfaces, given in mm below the main finished level.
    const buf = (): Buf => ({ pos: [], col: [], uv: [], parts: [], cells: [] })
    const solid = this.put = (o: Buf, g: Region, top: H, bot: H, lift: number, tint: THREE.Color) => {
      const rings = [g.outer, ...g.holes], v2 = rings.map((q) => q.map((s) => new THREE.Vector2(s[0], s[1])))
      if (THREE.ShapeUtils.isClockWise(v2[0])) v2[0].reverse(); v2.slice(1).forEach((h) => { if (!THREE.ShapeUtils.isClockWise(h)) h.reverse() })
      const all = v2.flat().map((v) => [v.x, v.y] as Pt)
      const [du, dv] = o.off || [0, 0]; o.cells?.push({ g, top, bot, lift, c: tint, du, dv }); const ca = Math.cos(o.ang || 0) / 1000, sa = Math.sin(o.ang || 0) / 1000, put = (q: Pt, f: H, along?: number) => { const y = -f(q) / 1000 + lift; o.pos.push(X(q), y, Z(q)); o.col.push(tint.r, tint.g, tint.b); if (along === undefined) o.uv?.push(q[0] * ca + q[1] * sa + du, q[1] * ca - q[0] * sa + dv); else o.uv?.push(along + du, y + dv) }
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(v2[0], v2.slice(1))) { put(all[i], top); put(all[j], top); put(all[k], top); put(all[i], bot); put(all[k], bot); put(all[j], bot) }
      for (const ring of v2) for (let i = 0; i < ring.length; i++) { const a: Pt = [ring[i].x, ring[i].y], n = ring[(i + 1) % ring.length], c: Pt = [n.x, n.y]; const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, tx = (c[0] - a[0]) / l, ty = (c[1] - a[1]) / l, ua = (a[0] * tx + a[1] * ty) / 1000, uc = (c[0] * tx + c[1] * ty) / 1000; put(a, bot, ua); put(c, bot, uc); put(c, top, uc); put(a, bot, ua); put(c, top, uc); put(a, top, ua) }
    }
    const part = (o: Buf, g: Region, top: H, bot: H, lift: number, c: THREE.Color, info: () => Info) => { solid(o, g, top, bot, lift, c); o.parts.push({ end: o.pos.length / 9, info, g, top, bot, lift }) }
    const mesh = (o: Buf, tag: string, m = mat('#ffffff', { vertexColors: true }), nm = tag) => {
      if (!o.pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3)); if (o.uv?.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); g.computeVertexNormals()
      const q = new THREE.Mesh(g, m); q.name = nm; q.castShadow = q.receiveShadow = true; q.userData = { tag, parts: o.parts.length ? o.parts : undefined, cells: o.cells }; this.model.add(q); return q
    }
    const col = (c: string, j = 0) => new THREE.Color(c).offsetHSL(0, 0, j)
    const extra = (o: Buf, tag: string, m: THREE.Material, nm: string, shade = false) => { const q = mesh(o, tag, m as any, nm); if (q) { q.userData = { tag, extra: true, own: true, glow: true, shine: !shade }; q.castShadow = shade; if (!shade) q.renderOrder = 2 } return q }, white = col('#ffffff'), shade = (v: number) => new THREE.Color(v, v, v), wild = random(17)
    const gap = this.explode * 0.55, lift: Record<LayerId, number> = { tile: gap * 4, adhesive: gap * 3, screed: gap * 2, slab: gap, base: 0 }
    const main = r.drop

    for (const { v, q, nm, main: first } of [{ v: p, q: r, nm: 'Main area', main: true }, ...r.extras.map((e) => ({ v: view(p, e.id), q: e.res, nm: e.name, main: false }))]) {
      if (!q.paving.length && !q.coping.length) continue
      const T = (id: LayerId) => layer(v, id).thickness, dz = (fin - v.levels.finished) * 1000, d0: H = (z) => q.drop(z) + dz, flat = v.levels.slab === 'flat', full = T('tile') + T('adhesive') + T('screed'), slabTop: H = (z) => (flat ? q.maxDrop + dz + full : d0(z) + full), rl = (h: H, z: Pt) => f2(fin - h(z) / 1000, 3), o = buf()
      const info = (t: Piece): Info => { const c = centroid([{ outer: t.poly, holes: [] }]); return { title: t.kind === 'full' ? 'Full tile' : `Cut tile ${t.mark}`, rows: [['Area', nm], ['Material', v.tile.name], ['Size', `${Math.round(t.w)} x ${Math.round(t.h)} x ${T('tile')} mm${t.kind === 'shaped' ? ', shaped' : ''}`], ['Face area', `${f2(t.area / 1e6, 3)} m²`], ['Level at centre', rl(d0, c) + ' m'], ...(t.tileNo ? [['Cut from stock tile', String(t.tileNo)] as [string, string]] : []), ...(t.narrow ? [['Warning', `Part under ${v.tile.minCut} mm`] as [string, string]] : [])] } }
      const stone = pavingLook(v.tile), turn = ((v.tile.angle + (v.tile.h > v.tile.w ? 90 : 0)) * Math.PI) / 180; for (const t of q.layout.pieces) { const j = 0.97 + (((t.id * 7919) % 13) - 6) / 75; o.off = [wild() * 7, wild() * 7]; o.ang = turn + (wild() < 0.5 ? Math.PI : 0); part(o, { outer: t.poly, holes: t.holes }, d0, (z) => d0(z) + T('tile'), lift.tile, this.marks && t.narrow ? new THREE.Color(1.9, 0.42, 0.12) : shade(j), () => info(t)) } mesh(o, 'tile', surface(stone, { envMapIntensity: 1 }), `${nm} tiles`)
      if (!this.explode && q.paving.length) { const w = buf(); for (const g of q.paving) solid(w, g, (z) => d0(z) + 2.5, (z) => d0(z) + T('tile') - 1, lift.tile, white); mesh(w, 'tile', surface('porcelain', { color: { travertine: '#d9ccb4', silver: '#8f8a80', bluestone: '#6f7174', aggregate: '#8b8378' }[stone as string] || '#a9a7a2' }), `${nm} grout`) }
      const c = buf(), cop = L.coping === 'same' ? stone : L.coping; for (const g of q.coping.flatMap((g) => units(g, p.coping.unit, r.pool))) c.off = [wild() * 7, wild() * 7], c.ang = g.turn, part(c, g, d0, (z) => d0(z) + T('tile'), lift.tile + 0.001, shade(1.02 + (wild() - 0.5) * 0.1), () => ({ title: 'Pool coping', rows: [['Width', `${p.coping.width} mm`], ['Pool edge', `${f2(r.copingInner)} LM`], ['Outside edge', `${f2(r.copingOuterLen)} LM`], ['Level', f2(fin, 3) + ' m']] })); mesh(c, 'coping', surface(cop))
      const slab = v.levels.slabUnderCoping ? [...q.paving, ...q.coping] : q.paving, b1 = bounds(v.outline)
      const cells: Region[] = v.levels.mode === 'flat' ? slab : [...layout(q.paving, [b1.x0, b1.y0], { w: 500, h: 500, joint: 0, pattern: 'grid', angle: 0, ox: 0, oy: 0, minCut: 0 }).pieces.map((z) => ({ outer: z.poly, holes: z.holes })), ...(v.levels.slabUnderCoping ? q.coping : [])]
      const lay = (id: LayerId, set: Region[], top: H, bot: H, extra: [string, string][]) => { const w = buf(), full2 = (): Info => { const k = r.rows.find((z) => z.key === id); return { title: `${nm}: ${layer(v, id).name.replace(' (minimum)', '')}`, rows: [['Area', `${f2(q.area.slab)} m²`], ...extra, ...(first && k ? [[r.extras.length ? 'Net, all areas' : 'Net', `${f2(k.net, k.dp)} ${k.unit}`], ['Order', `${f2(k.order, k.dp)} ${k.unit}`]] as [string, string][] : [])] } }; for (const g of set) solid(w, g, top, bot, lift[id], white); w.parts.push({ end: w.pos.length / 9, info: full2, g: set[0], top, bot, lift: lift[id] }); mesh(w, id, id === 'base' ? surface('gravel', { color: '#c9a988' }) : surface('porcelain', { color: { screed: '#e3cfa6', adhesive: '#868b90', slab: '#d3d4d2' }[id as 'slab'] }), `${nm} ${id}`) }
      const e = this.explode ? 0 : 0.4, th = (id: LayerId): [string, string] => ['Thickness', `${T(id)} mm`]
      lay('adhesive', cells, (z) => d0(z) + T('tile') + e, (z) => d0(z) + T('tile') + T('adhesive'), [th('adhesive')])
      lay('screed', cells, (z) => d0(z) + T('tile') + T('adhesive'), slabTop, [['Thickness', `${Math.round(q.screed.min)} to ${Math.round(q.screed.max)} mm`], ['Average', `${Math.round(q.screed.mean)} mm`]])
      lay('slab', flat ? slab : cells, slabTop, (z) => slabTop(z) + T('slab'), [th('slab'), ['Top level', f2(q.rl.slabLow, 3) + (q.rl.slabHigh !== q.rl.slabLow ? ` to ${f2(q.rl.slabHigh, 3)}` : '') + ' m']])
      lay('base', flat ? slab : cells, (z) => slabTop(z) + T('slab'), (z) => slabTop(z) + T('slab') + T('base'), [th('base'), ['Lowest formation', f2(q.rl.formationLow, 3) + ' m']])
      const dg = buf(), dgT: H = (z) => slabTop(z) + T('slab') + T('base'); for (const g of flat ? slab : cells) solid(dg, g, (z) => dgT(z) + 1, (z) => dgT(z) + 40, 0, white); dg.parts.push({ end: dg.pos.length / 9, info: () => ({ title: `${nm}: formation`, rows: [['Lowest level', f2(q.rl.formationLow, 3) + ' m'], ...(q.earth ? [['Cut', `${f2(q.earth.cut)} m³`], ['Fill', `${f2(q.earth.fill)} m³`]] as [string, string][] : [['Cut and fill', 'Ground level needed'] as [string, string]])] }), g: slab[0], top: dgT, bot: (z) => dgT(z) + 40, lift: 0 }); mesh(dg, 'dig', surface('soil', { color: '#ab9b8a' }))
    }
    const T0 = layer(p, 'tile').thickness
    if (r.pool) {
      const o = buf(), deep = p.pool!.depth || 1500, inner = offset(r.pool, -40)[0] || r.pool, inf = (): Info => ({ title: 'Pool', id: 'pool', rows: [['Size', `${f2(p.pool!.w / 1000)} x ${f2(p.pool!.h / 1000)} m`], ['Water area', `${f2(r.area.pool)} m²`], ['Depth shown', `${f2(deep / 1000)} m${p.pool!.depth ? '' : ' (not set)'}`]] })
      part(o, { outer: r.pool, holes: [] }, () => deep, () => deep + 150, 0, shade(0.86), inf); for (const g of difference([r.pool], [inner])) part(o, g, () => T0, () => deep, 0, white, inf); const pm = mesh(o, 'pool', lining(L.pool)); if (pm) pm.userData.glow = true
      const w = buf(); part(w, { outer: inner, holes: [] }, () => 120, () => 121, 0, col('#ffffff'), inf); mesh(w, 'pool', mat({ blue: '#2f9fb8', white: '#7fd0d2', dark: '#1d4a55' }[L.pool], { transparent: true, opacity: 0.34, roughness: 1, depthWrite: false }), 'Water')!.castShadow = false
      const sh = buf(); solid(sh, { outer: inner, holes: [] }, () => 119, () => 119.5, 0, white); extra(sh, 'pool', shine(this.env?.texture ?? null, true), 'Water shine')
    }
    const base: H = () => r.maxDrop + r.rl.total, G = r.earth?.level, edge = r.maxDrop + T0, grd: H = p.spots.length > 2 && G ? (q) => (fin - G(q)) * 1000 : () => edge
    { // Surrounding ground
      const o = buf(), box = rect(b.x0 - 2500, b.y0 - 2500, b.w + 5000, b.h + 5000), solids = [p.outline, ...p.areas.map((a) => a.outline), ...(r.house ? r.house.footprint.map((g) => g.outer) : []), ...p.items.filter((i) => i.type === 'house' || i.type === 'steps').map((i) => i.pts)], g = difference([box], solids)
      for (const c of p.spots.length > 2 ? layout(g, [b.x0 - 2500, b.y0 - 2500], { w: 1000, h: 1000, joint: 0, pattern: 'grid', angle: 0, ox: 0, oy: 0, minCut: 0 }).pieces.map((z) => ({ outer: z.poly, holes: z.holes })) : g) solid(o, c, (q) => grd(q) + 4, (q) => grd(q) + 500, 0, white); mesh(o, 'ground', lawn()); if (!this.plain) { this.model.add(blades(g, X, Z, grd)); this.model.userData.level = around(this, box, grd, X, Z) }
      const soil = buf(), low = Math.max(base([0, 0]), ...r.extras.map((e) => e.res.maxDrop + e.res.rl.total + (fin - e.res.rl.high) * 1000)) + 60, deep2 = r.pool ? (p.pool!.depth || 1500) + 200 : low + 200; for (const q of difference(solids, r.pool ? [r.pool] : [])) solid(soil, q, () => low, () => Math.max(low + 200, deep2), 0, white); if (r.pool) solid(soil, { outer: r.pool, holes: [] }, () => deep2, () => deep2 + 100, 0, white); mesh(soil, 'ground', surface('soil', { color: '#ab9b8a' }), 'Soil')
    }
    const roofKind = L.roof === 'lightmetal' ? 'metal' : L.roof, roofTint = L.roof === 'lightmetal' ? shade(3.4) : L.roof === 'metal' ? shade(1.15) : white, wallKind = L.wall === 'warm' ? 'render' : L.wall, wallTint = L.wall === 'warm' ? col('#c4bbae') : L.wall === 'render' ? shade(1.08) : white, wall = () => surface(wallKind)
    let lamps = 0
    /** Glass doors and a window on an existing house, on the side facing the paving. For looks only: the real openings are not known. */
    const front = (pts: Pt[]) => {
      const m = centroid([{ outer: p.outline, holes: [] }]), e = pts.map((a, i) => { const c = pts[(i + 1) % pts.length]; return { a, c, l: Math.hypot(c[0] - a[0], c[1] - a[1]), d: Math.hypot((a[0] + c[0]) / 2 - m[0], (a[1] + c[1]) / 2 - m[1]) } }).filter((q) => q.l > 3500).sort((u, v) => u.d - v.d)[0]; if (!e) return
      const t: Pt = [(e.c[0] - e.a[0]) / e.l, (e.c[1] - e.a[1]) / e.l], sgn = (m[0] - e.a[0]) * -t[1] + (m[1] - e.a[1]) * t[0] > 0 ? 1 : -1, n: Pt = [-t[1] * sgn, t[0] * sgn], fr = buf(), gl = buf(), dark = buf()
      const slab = (o: Buf, u0: number, u1: number, lo: number, hi: number, out: number, c: THREE.Color) => { const q = (u: number, d: number): Pt => [e.a[0] + t[0] * u + n[0] * d, e.a[1] + t[1] * u + n[1] * d]; solid(o, { outer: [q(u0, -20), q(u1, -20), q(u1, out), q(u0, out)], holes: [] }, () => -hi, () => -lo, 0, c) }
      const unit = (u: number, w: number, lo: number, hi: number, k: number) => { const c = col('#23272a'); slab(dark, u, u + w, lo, hi, 4, white); slab(gl, u, u + w, lo, hi, 8, white); for (let i = 0; i <= k; i++) { const x = u + (w * i) / k; slab(fr, x - 28, x + 28, lo, hi, 38, c) } slab(fr, u - 28, u + w + 28, hi - 28, hi + 28, 38, c); slab(fr, u - 28, u + w + 28, lo - 5, lo + 45, 38, c) }
      const w = Math.min(4200, e.l * 0.42); unit(e.l * 0.12, w, 10, 2250, w > 3000 ? 4 : 2); const v = Math.min(2100, e.l * 0.2); if (e.l > 6000) unit(e.l * 0.68, v, 900, 2250, 2)
      extra(fr, 'existing', mat('#ffffff', { vertexColors: true, metalness: 0.4, roughness: 0.45 }), 'Frames', true); extra(dark, 'existing', mat('#ffffff', { vertexColors: true, color: '#1d2325', roughness: 0.9, emissive: '#ffb866', emissiveIntensity: this.time === 'evening' ? 0.42 : 0 }), 'Rooms behind'); extra(gl, 'existing', shine(this.env?.texture ?? null, false), 'Glass shine')
    }
    for (const i of p.items) {
      const o = buf(), g: Region = { outer: i.pts, holes: [] }, pr = props(i), nm = ELEMENTS[i.type].name, size = bounds(i.pts), over = (q: Pt) => (inPoly(q, p.outline) ? main(q) : grd(q))
      const inf = (rows: [string, string][]) => (): Info => ({ title: nm, id: i.id, rows }), dims: [string, string][] = [['Size', `${f2(size.w / 1000)} x ${f2(size.h / 1000)} m`], ['Area', `${f2(polyArea(i.pts) / 1e6)} m²`]]
      if (i.type === 'house') { part(o, g, () => -2700, base, 0, wallTint, inf(dims)); mesh(o, 'existing', wall()); front(i.pts); const q = buf(); solid(q, { outer: offset(i.pts, 250)[0] || i.pts, holes: [] }, () => -2850, () => -2700, 0, roofTint); mesh(q, 'existing', surface(roofKind)) }
      else if (i.type === 'post') { part(o, g, (q) => main(q) - 900, base, 0, col('#59636a'), inf(dims)); mesh(o, 'post', surface('render')) }
      else if (i.type === 'steps') { const n = pr.risers, across = size.w >= size.h, lo = r.maxDrop + (inPoly([size.x0 + size.w / 2, size.y0 + size.h / 2], p.outline) ? 0 : 0), rise = i.height ?? 170 * n; for (let k = 0; k < n; k++) { const s = (across ? size.h : size.w) / n; part(o, { outer: across ? rect(size.x0, size.y0 + k * s, size.w, s) : rect(size.x0 + k * s, size.y0, s, size.h), holes: [] }, () => lo + rise - ((k + 1) * rise) / n, () => lo + rise + 100, 0, shade(0.95 + (k % 2) / 20), inf([...dims, ['Risers', String(n)], ['Total rise', `${Math.round(rise)} mm`]])) } mesh(o, 'retain', surface(pavingLook(p.tile))) }
      else if (i.type === 'garden') {
        part(o, g, (q) => over(q) + 30, base, 0, white, inf(dims)); mesh(o, 'finish', surface('soil', { color: '#c9a184', bump: 2 }))
        if (!this.plain) for (const m of planting(i.pts, X, Z, (q) => over(q) + 30)) this.model.add(m)
      } else if (i.type === 'deck') { const h = Math.min(...i.pts.map(over)); for (const s of layout([g], [size.x0, size.y0], { w: 1e5, h: 135, joint: 5, pattern: 'grid', angle: 0, ox: 0, oy: 0, minCut: 0 }).pieces) o.off = [wild() * 5, wild() * 5], o.ang = Math.PI / 2, part(o, { outer: s.poly, holes: [] }, () => h, () => h + 25, 0, shade(0.88 + wild() * 0.24), inf(dims)); mesh(o, 'finish', surface('timber', { color: { hardwood: '#b06a48', oak: '#ffffff', grey: '#b3b5b8' }[L.deck] })) }
      else if (i.pts.length > 1) {
        const len = i.pts.slice(1).reduce((s, q, k) => s + Math.hypot(q[0] - i.pts[k][0], q[1] - i.pts[k][1]), 0), pipe = r.pipes.find((q) => q.item.id === i.id), wall = i.type === 'wall' || i.type === 'fence'
        const c = { drain: '#30383c', power: '#e8542a', water: '#2272c8', storm: '#2f9e8f', sewer: '#8a5a2b', wall: '#ffffff', fence: '#4b565b' }[i.type as 'drain'] || '#333', rows: [string, string][] = [['Length', `${f2(len / 1000)} LM`], ...(pipe ? [['Size', `${pr.dia} mm`], ['Start centre level', f2(pipe.start, 3) + ' m'], ['End centre level', f2(pipe.end, 3) + ' m'], ['Fall', pr.fall ? `1:${pr.fall}, drops ${Math.round(pipe.drop)} mm` : 'level']] as [string, string][] : wall ? [['Height', `${pr.height} mm`], ['Thickness', `${pr.thick} mm`]] as [string, string][] : [])]
        for (let k = 1; k < i.pts.length; k++) { const a = i.pts[k - 1], c2 = i.pts[k], l = Math.hypot(c2[0] - a[0], c2[1] - a[1]) || 1, n: Pt = [-(c2[1] - a[1]) / l, (c2[0] - a[0]) / l], w = pipe ? Math.max(pr.dia, 50) / 2 : wall ? pr.thick / 2 : 55, strip: Pt[] = [[a[0] + n[0] * w, a[1] + n[1] * w], [a[0] - n[0] * w, a[1] - n[1] * w], [c2[0] - n[0] * w, c2[1] - n[1] * w], [c2[0] + n[0] * w, c2[1] + n[1] * w]]
          const mid: H = pipe ? (q) => { const t = ((q[0] - a[0]) * (c2[0] - a[0]) + (q[1] - a[1]) * (c2[1] - a[1])) / (l * l), z = pipe.pts3[k - 1][2] + t * (pipe.pts3[k][2] - pipe.pts3[k - 1][2]); return (fin - z) * 1000 } : over
          pipe ? part(o, { outer: strip, holes: [] }, (q) => mid(q) - w, (q) => mid(q) + w, 0, col(c), inf(rows)) : wall ? part(o, { outer: strip, holes: [] }, (q) => over(q) - pr.height, (q) => over(q) + (i.type === 'wall' ? 400 : 0), 0, col(c), inf(rows)) : part(o, { outer: strip, holes: [] }, (q) => main(q) - 3, (q) => main(q) + 57, lift.tile, col(c), inf(rows)) }
        mesh(o, pipe ? 'services' : i.type === 'wall' ? 'retain' : i.type === 'fence' ? 'finish' : 'drain', i.type === 'fence' ? mat('#ffffff', { vertexColors: true, transparent: true, opacity: 0.55 }) : i.type === 'wall' ? surface('sandstone', { bump: 1.6 }) : i.type === 'drain' ? mat('#ffffff', { vertexColors: true, metalness: 0.7, roughness: 0.4 }) : undefined, nm)
      } else {
        const q = i.pts[0], y = over(q), up = gap ? -lift.tile * 1000 : 0, sq = (s: number): Region => ({ outer: rect(q[0] - s, q[1] - s, 2 * s, 2 * s), holes: [] }), tag = i.type === 'pit' ? 'services' : 'finish', ii = inf([['Position', `${f2((q[0] - p.outline[0][0]) / 1000)}, ${f2((q[1] - p.outline[0][1]) / 1000)} m from first corner`]])
        if (i.type === 'pit') { part(o, sq(225), () => y - 4, () => y + 600, 0, col('#3c474c'), ii); mesh(o, tag) }
        else { part(o, sq(38), () => y - 740 + up, () => y + up, 0, col(i.type === 'light' ? '#2c3336' : i.type === 'tap' ? '#8f979b' : '#4a5054'), ii); mesh(o, tag); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.09, 24), mat(i.type === 'light' ? '#ffe9a8' : '#5b6266', i.type === 'light' ? { emissive: '#ffcf5a', emissiveIntensity: this.time === 'evening' ? 6 : 1.2 } : {})); h.position.set(X(q), -(y + up) / 1000 + 0.8, Z(q)); h.position.y -= 0.03; h.userData = { tag, glow: true }; this.model.add(h); if (i.type === 'light' && this.time === 'evening' && lamps++ < 6) { const l = new THREE.PointLight('#ffbf73', 4, 7, 1.8); l.position.copy(h.position); l.position.y += 0.12; l.userData = { tag, extra: true }; this.model.add(l) } }
      }
    }
    if (r.house && p.building) this.house(p, r, { buf, part, mesh, mat, col, X, Z, extra, solid, shade, wall, wallTint, roof: () => surface(roofKind), roofTint })
    if (!this.plain) { const lvl = this.model.userData.level, hb = p.items.filter((i) => i.type === 'house').flatMap((i) => i.pts), all = bounds([[b.x0, b.y0], [b.x1, b.y1], ...hb]), y = (x: number, z: number) => { const q: Pt = [Math.max(b.x0 - 2500, Math.min(b.x1 + 2500, x * 1000 + cx)), Math.max(b.y0 - 2500, Math.min(b.y1 + 2500, cy - z * 1000))], e = Math.hypot(x * 1000 + cx - q[0], cy - z * 1000 - q[1]) / 1000, k = Math.min(1, e / 14); return (-grd(q) / 1000) * (1 - k) + lvl * k }
      for (const m of [...trees({ x0: X([all.x0, 0]), x1: X([all.x1, 0]), z0: Z([0, all.y1]), z1: Z([0, all.y0]) }, y), ...furniture(p, r, X, Z, (q) => main(q))]) this.model.add(m) }
    { const q = bounds(p.outline); this.focus.set(new THREE.Vector3(X([q.x0, 0]), 0, Z([0, q.y1])), new THREE.Vector3(X([q.x1, 0]), 1, Z([0, q.y0]))) }
    this.big = big; this.centre.set(0, 0.5, 0); const s = big * 0.8 + 7; for (const l of [this.sun, this.fill]) { Object.assign(l.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.1, far: big * 4.4 + 12 }); l.shadow.camera.updateProjectionMatrix() }
    this.size(); this.refresh(); if (!this.framed && this.el.clientWidth) { this.framed = true; this.view('corner') } this.backdrop(); this.draw()
  }
  private house(p: Project, r: Result, t: any) {
    const h = r.house!, b = p.building!, z0 = -b.floor * 1000, { buf, part, mesh, mat, col, X, Z, extra, solid, shade, wall, wallTint, roof, roofTint } = t, fr = buf(), wi = buf(), hf = buf(), fr2 = buf(), shn = buf(), frame = col('#23272a'), at = (v: number) => () => z0 - v, fl = buf(), w = buf(), gl = buf(), fit = buf()
    for (const g of h.footprint) part(fl, g, at(0), at(-100), 0, col('#b9b2a6'), () => ({ title: 'House floor', id: 'house', rows: [['Area to outside of walls', `${f2(h.q.floor)} m²`]] }))
    for (const q of h.rooms) if (q.type !== 'outdoor') part(['bath', 'ensuite', 'laundry', 'garage'].includes(q.type) ? fl : hf, { outer: rect(q.box.x, q.box.y, q.box.w, q.box.h), holes: [] }, at(6), at(0), 0, ['bath', 'ensuite', 'laundry', 'garage'].includes(q.type) ? shade(q.type === 'garage' ? 0.8 : 1.05) : shade(1.1), () => ({ title: q.name, id: 'room:' + q.id, rows: [['Inside area', `${f2(q.area)} m²`], ['Between wall centres', `${f2(q.box.w / 1000)} x ${f2(q.box.h / 1000)} m`]] }))
    for (const a of h.walls) {
      const len = a.b[0] - a.a[0] + a.b[1] - a.a[1], k = a.t / 2, box = (u0: number, u1: number, d: number) => ({ outer: (a.dir === 'x' ? rect(a.a[0] + u0, a.a[1] - d, u1 - u0, 2 * d) : rect(a.a[0] - d, a.a[1] + u0, 2 * d, u1 - u0)) as Pt[], holes: [] }), c = a.ext ? wallTint : shade(0.96), W = a.ext ? w : wi, nm = (id: string | null) => h.rooms.find((q) => q.id === id)?.name || 'Outside'
      const info = (): Info => ({ title: a.ext ? 'Outside wall' : 'Inside wall', id: 'house', rows: [['Between', `${nm(a.one)} and ${nm(a.two)}`], ['Length', `${f2(len / 1000)} m`], ['Height', `${b.height} mm`], ['Thickness', `${a.t} mm`]] }), ops = h.openings.filter((o) => o.wall === a.id).sort((x, y) => x.at - y.at)
      let u = a.ext ? -k : 0; const end = a.ext ? len + k : len
      for (const o of ops) { const u0 = o.at - o.w / 2, u1 = o.at + o.w / 2, oi = (): Info => ({ title: { door: 'Door', entry: 'Front door', slider: 'Sliding door', garage: 'Garage door', window: 'Window' }[o.kind], id: 'house', rows: [['Room', nm(o.room)], ['Size', `${Math.round(o.w)} x ${o.head - o.sill} mm`], ['Sill', `${o.sill} mm`]] })
        if (u0 > u) part(W, box(u, u0, k), at(b.height), at(0), 0, c, info); if (o.sill > 0) part(W, box(u0, u1, k), at(o.sill), at(0), 0, c, info); part(W, box(u0, u1, k), at(b.height), at(o.head), 0, c, info)
        if (o.kind === 'window' || o.kind === 'slider') { part(gl, box(u0, u1, 6), at(o.head), at(o.sill), 0, col('#ffffff'), oi); solid(shn, box(u0, u1, 9), at(o.head), at(o.sill), 0, col('#ffffff')); const n = o.w > 2400 ? 4 : o.w > 1100 ? 2 : 1; for (let i = 0; i <= n; i++) { const x = u0 + (o.w * i) / n; solid(fr, box(Math.max(u0, x - 25), Math.min(u1, x + 25), 40), at(o.head), at(o.sill), 0, frame) } solid(fr, box(u0, u1, 40), at(o.head), at(o.head - 50), 0, frame); solid(fr, box(u0, u1, 40), at(o.sill + 50), at(o.sill), 0, frame) } else if (o.kind !== 'door') part(fit, box(u0, u1, 22), at(o.head), at(0), 0, col(o.kind === 'garage' ? '#b9bec0' : '#6d4227'), oi)
        u = u1 }
      if (end > u) part(W, box(u, end, k), at(b.height), at(0), 0, c, info)
    }
    mesh(fl, 'h-floor', surface('porcelain')); mesh(hf, 'h-floor', surface('floor', { map: texture('timber-c', true, 1.83) })); mesh(w, 'h-walls', wall()); mesh(wi, 'h-walls', surface('render')); extra(fr, 'h-walls', mat('#ffffff', { vertexColors: true, metalness: 0.4, roughness: 0.45 }), 'Frames', true); extra(shn, 'h-walls', shine(this.env?.texture ?? null, false), 'Glass shine'); const g = mesh(gl, 'h-walls', mat('#3c4a4e', { transparent: true, opacity: 0.3, roughness: 0.3, depthWrite: false }), 'Glass'); if (g) g.castShadow = false
    // Roof sheets run down the slope, so each face gets its own direction.
    const rf = buf(), gb = buf(), add = (o: any, v: number[], y: number, uv: [number, number], c: THREE.Color) => { o.pos.push(X(v), y, Z(v)); o.col.push(c.r, c.g, c.b); o.uv.push(...uv) }
    for (const f of roofFaces(b)) {
      const y = (q: number[], d: number) => (b.height + q[2] + d - z0) / 1000, A = f[0], B = f[1], C2 = f[2], n = [(B[1] - A[1]) * (C2[2] - A[2]) - (B[2] - A[2]) * (C2[1] - A[1]), (B[2] - A[2]) * (C2[0] - A[0]) - (B[0] - A[0]) * (C2[2] - A[2]), (B[0] - A[0]) * (C2[1] - A[1]) - (B[1] - A[1]) * (C2[0] - A[0])], l = Math.hypot(n[0], n[1]), e = l > 1 ? [-n[1] / l, n[0] / l] : [1, 0], tilt = l > 1 ? Math.hypot(...n) / Math.abs(n[2]) : 1, uv = (q: number[]): [number, number] => [(q[0] * e[0] + q[1] * e[1]) / 1000, ((q[1] * e[0] - q[0] * e[1]) * tilt) / 1000]
      for (const d of [160, 0]) for (let i = 1; i + 1 < f.length; i++) for (const v of [f[0], f[i], f[i + 1]]) add(rf, v, y(v, d), uv(v), roofTint)
      f.forEach((q, i) => { const m = f[(i + 1) % f.length]; if (Math.abs(q[2] - m[2]) < 1 && q[2] > 1 && b.roof !== 'skillion') return; for (const [v, d] of [[q, -40], [m, -40], [m, 170], [q, -40], [m, 170], [q, 170]] as [number[], number][]) add(fr2, v, y(v, d), [0, 0], frame) })
    }
    for (const [a, c] of [[[b.x, b.y], [b.x + b.w, b.y]], [[b.x + b.w, b.y], [b.x + b.w, b.y + b.h]], [[b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], [[b.x, b.y + b.h], [b.x, b.y]]] as Pt[][]) for (let i = 0; i < 2; i++) { const at2 = (f: number): Pt => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f], m = at2(i / 2), n = at2((i + 1) / 2), zm = roofZ(b, ...m)!, zn = roofZ(b, ...n)!, U = (q: Pt) => (Math.abs(c[0] - a[0]) > 1 ? q[0] : q[1]) / 1000; for (const [q, z] of [[m, 0], [n, 0], [n, zn], [m, 0], [n, zn], [m, zm]] as [Pt, number][]) add(gb, q, (b.height + z - z0) / 1000, [U(q), (b.height + z) / 1000], wallTint) }
    mesh(rf, 'h-roof', roof(), 'Roof'); mesh(gb, 'h-roof', wall(), 'Gables'); extra(fr2, 'h-roof', mat('#ffffff', { vertexColors: true, metalness: 0.3, roughness: 0.5 }), 'Fascia', true)
    if (this.time === 'evening') h.rooms.filter((q) => ['living', 'kitchen', 'master', 'bed'].includes(q.type)).slice(0, 4).forEach((q) => { const l = new THREE.PointLight('#ffc98a', 14, 9, 1.6), c: Pt = [q.box.x + q.box.w / 2, q.box.y + q.box.h / 2]; l.position.set(X(c), (b.height - 300 - z0) / 1000, Z(c)); l.userData = { tag: 'h-fit', extra: true }; this.model.add(l) })
    const C: Record<string, string> = { light: '#ffd75e', outlet: '#f1f1ec', switch: '#f1f1ec', board: '#c9cccd', wc: '#ffffff', basin: '#ffffff', sink: '#d5dadc', trough: '#d5dadc', shower: '#9fd0dd' }, ht: Record<string, [number, number, number]> = { light: [b.height - 40, b.height, 90], outlet: [280, 360, 50], switch: [1080, 1180, 40], board: [1300, 1900, 90], wc: [0, 420, 190], basin: [700, 880, 230], sink: [0, 900, 300], trough: [0, 900, 280], shower: [0, 60, 420] }
    for (const q of h.points) { const [lo, hi, s] = ht[q.type]; part(fit, { outer: rect(q.at[0] - s, q.at[1] - s, 2 * s, 2 * s), holes: [] }, at(hi), at(lo), 0, col(C[q.type]), () => ({ title: { light: 'Light', outlet: 'Power point', switch: 'Switch', board: 'Switchboard', wc: 'Toilet', basin: 'Basin', sink: 'Kitchen sink', trough: 'Laundry trough', shower: 'Shower' }[q.type], id: 'house', rows: [['Room', h.rooms.find((x) => x.id === q.room)!.name], ['Status', 'Concept position']] })) } mesh(fit, 'h-fit')
    const dr = buf(); for (const [a, c] of h.drains) { const x0 = Math.min(a[0], c[0]) - 50, y0 = Math.min(a[1], c[1]) - 50; part(dr, { outer: rect(x0, y0, Math.abs(a[0] - c[0]) + 100, Math.abs(a[1] - c[1]) + 100), holes: [] }, at(-500), at(-600), 0, col('#8a5a2b'), () => ({ title: 'House waste pipe', id: 'house', rows: [['Total length', `${f2(h.q.waste)} LM`], ['Status', 'Concept route, no size or fall designed']] })) } mesh(dr, 'services')
  }
  async glb(): Promise<Blob> { for (let i = 0; loaded.waiting && i < 200; i++) await new Promise((ok) => setTimeout(ok, 50)); for (const m of [...this.model.children]) if (m.userData.extra) this.model.remove(m); const out = (await new GLTFExporter().parseAsync(this.model, { binary: true, onlyVisible: false, includeCustomExtensions: false })) as ArrayBuffer; return new Blob([out], { type: 'model/gltf-binary' }) }
}
/** Cuts a ring of coping into units with a thin joint, so it reads as separate stones. The quantity stays in metres. */
function units(g: Region, unit: number, pool: Pt[] | null): (Region & { turn: number })[] {
  if (!pool || pool.length > 12) return [{ ...g, turn: 0 }]
  const b = bounds(pool), k = bounds(g.outer), out: (Region & { turn: number })[] = [], cut = (box: Pt[], turn: number) => { for (const q of intersection([g.outer, ...g.holes], [box])) out.push({ ...q, turn }) }, run = (from: number, to: number) => { const n = Math.max(1, Math.round((to - from) / unit)); return Array.from({ length: n }, (_, i) => [from + ((to - from) * i) / n + 1.5, from + ((to - from) * (i + 1)) / n - 1.5]) }
  const mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2; if (pool.length !== 4) return [{ ...g, turn: 0 }]; void mx; void my
  for (const [lo, hi] of run(k.x0, k.x1)) { cut(rect(lo, k.y0, hi - lo, b.y0 - k.y0), 0); cut(rect(lo, b.y1, hi - lo, k.y1 - b.y1), 0) } for (const [lo, hi] of run(b.y0, b.y1)) { cut(rect(k.x0, lo, b.x0 - k.x0, hi - lo), Math.PI / 2); cut(rect(b.x1, lo, k.x1 - b.x1, hi - lo), Math.PI / 2) }
  return out.length ? out : [{ ...g, turn: 0 }]
}
/** Lawn from the edge of the job out to the horizon. Returns the level it settles at. */
function around(v: any, box: Pt[], grd: H, X: (q: Pt) => number, Z: (q: Pt) => number) {
  const n = 24, edge: { x: number; z: number; y: number }[] = []; for (let s = 0; s < 4; s++) for (let i = 0; i < n; i++) { const a = box[s], c = box[(s + 1) % 4], q: Pt = [a[0] + ((c[0] - a[0]) * i) / n, a[1] + ((c[1] - a[1]) * i) / n]; edge.push({ x: X(q), z: Z(q), y: -(grd(q) + 4) / 1000 }) }
  const level = edge.reduce((s, q) => s + q.y, 0) / edge.length, step = [0, 1, 3, 7, 14, 40, 120, 400], pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], N = edge.length
  for (const d of step) for (const q of edge) { const l = Math.hypot(q.x, q.z) || 1, x = q.x + (q.x / l) * d, z = q.z + (q.z / l) * d, k = Math.min(1, d / 14); pos.push(x, q.y * (1 - k) + level * k, z); col.push(1, 1, 1); uv.push(x, -z) }
  for (let r = 0; r + 1 < step.length; r++) for (let i = 0; i < N; i++) { const a = r * N + i, b = r * N + ((i + 1) % N); idx.push(a, b + N, b, a, a + N, b + N) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  const m = new THREE.Mesh(g, lawn()); m.material.side = THREE.DoubleSide; m.receiveShadow = true; m.name = 'Lawn'; m.userData = { tag: 'dress', extra: true, own: true }; v.model.add(m); return level
}
