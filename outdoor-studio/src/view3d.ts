import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import type { Result } from './engine/calc'
import { bounds, centroid, difference, inPoly, offset, polyArea, type Pt, rect, type Region } from './engine/geometry'
import { roofFaces, roofZ } from './engine/house'
import { ELEMENTS, type LayerId, layer, type Project, props, view } from './engine/model'
import { layout, type Piece } from './engine/tiles'

const COLOURS: Record<LayerId | 'coping', string> = { tile: '#d9c6a5', coping: '#efe3cb', adhesive: '#8d9499', screed: '#b9b4aa', slab: '#85898c', base: '#a47f5c' }
type H = (p: Pt) => number
export interface Info { title: string; rows: [string, string][]; id?: string }
type Buf = { pos: number[]; col: number[]; parts: { end: number; info: () => Info; g: Region; top: H; bot: H; lift: number }[] }
const f2 = (v: number, d = 2) => v.toFixed(d)
export class View3D {
  private r!: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(38, 1, 0.05, 500); private ctl!: OrbitControls
  private model = new THREE.Group(); private mark = new THREE.Group(); private queued = false; private framed = false; private plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6); private put!: (o: Buf, g: Region, top: H, bot: H, lift: number, c: THREE.Color) => void
  explode = 0; cut = 0; hidden = new Set<string>(); stage: { done: Set<string>; now: Set<string> } | null = null; ok = true; onPick: (i: Info | null) => void = () => {}
  constructor(private el: HTMLElement) {
    try { this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }) } catch { this.ok = false; return }
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.setPixelRatio(Math.min(2, devicePixelRatio))
    const c = this.r.domElement; el.append(c); c.setAttribute('role', 'img'); c.setAttribute('aria-label', '3D view of the design. Drag to turn, scroll or pinch to zoom, tap a part for details.')
    this.ctl = new OrbitControls(this.cam, c); this.ctl.maxPolarAngle = Math.PI * 0.95; this.ctl.addEventListener('change', () => this.draw())
    const sun = new THREE.DirectionalLight('#fff3dd', 2.6); sun.name = 'sun'; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02
    this.scene.add(new THREE.HemisphereLight('#e6f4fa', '#8b7a66', 1.7), sun, sun.target, this.model, this.mark)
    let at = [0, 0]; c.addEventListener('pointerdown', (e) => (at = [e.clientX, e.clientY])); c.addEventListener('pointerup', (e) => { if (Math.hypot(e.clientX - at[0], e.clientY - at[1]) < 6) this.pick(e.clientX, e.clientY) })
    new ResizeObserver(() => this.size()).observe(el)
  }
  private size() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.draw() }
  draw() { if (this.queued || !this.ok) return; this.queued = true; requestAnimationFrame(() => { this.queued = false; this.r.render(this.scene, this.cam) }) }
  private box() { const b = new THREE.Box3(); this.model.children.forEach((m) => { if (m.visible && m.userData.tag !== 'ground') b.expandByObject(m) }); return b.isEmpty() ? new THREE.Box3().setFromObject(this.model) : b }
  view(kind: 'corner' | 'top' | 'section') {
    if (!this.ok) return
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
    const b = this.box(); this.plane.constant = this.cut ? b.max.z - ((b.max.z - b.min.z) * this.cut) / 100 : 1e6; this.r.clippingPlanes = this.cut ? [this.plane] : []
    for (const m of this.model.children as THREE.Mesh[]) { const t = m.userData.tag as string, s = this.stage
      m.visible = !this.hidden.has(t) && !(t === 'ground' && this.explode > 0) && (!s || t === 'existing' || t === 'ground' || s.done.has(t) || s.now.has(t))
      const mat = m.material as THREE.MeshStandardMaterial; if (mat?.emissive && !m.userData.glow) { const on = !!s && s.now.has(t) && t !== 'ground'; mat.emissive.set(on ? '#ff5a14' : '#000000'); mat.emissiveIntensity = on ? 0.32 : 1; if (t === 'ground' || t === 'dig') { const see = !!s && s.now.has('services') && !on; mat.transparent = see; mat.opacity = see ? 0.1 : 1; m.castShadow = !see; mat.depthWrite = !see; mat.needsUpdate = true } } }
    this.draw()
  }
  build(p: Project, r: Result) {
    if (!this.ok) return
    for (const G of [this.model, this.mark]) { G.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.() }); G.clear() } this.onPick(null)
    const b = bounds([...p.outline, ...p.areas.flatMap((a) => a.outline), ...(p.building ? rect(p.building.x, p.building.y, p.building.w, p.building.h) : [])]), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, big = Math.max(b.w, b.h) / 1000
    const X = (q: Pt) => (q[0] - cx) / 1000, Z = (q: Pt) => (cy - q[1]) / 1000, fin = p.levels.finished
    const mat = (c: string, o: any = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, side: THREE.DoubleSide, ...o })
    // A solid between two surfaces, given in mm below the main finished level.
    const buf = (): Buf => ({ pos: [], col: [], parts: [] })
    const solid = this.put = (o: Buf, g: Region, top: H, bot: H, lift: number, tint: THREE.Color) => {
      const rings = [g.outer, ...g.holes], v2 = rings.map((q) => q.map((s) => new THREE.Vector2(s[0], s[1])))
      if (THREE.ShapeUtils.isClockWise(v2[0])) v2[0].reverse(); v2.slice(1).forEach((h) => { if (!THREE.ShapeUtils.isClockWise(h)) h.reverse() })
      const all = v2.flat().map((v) => [v.x, v.y] as Pt)
      const put = (q: Pt, f: H) => { o.pos.push(X(q), -f(q) / 1000 + lift, Z(q)); o.col.push(tint.r, tint.g, tint.b) }
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(v2[0], v2.slice(1))) { put(all[i], top); put(all[j], top); put(all[k], top); put(all[i], bot); put(all[k], bot); put(all[j], bot) }
      for (const ring of v2) for (let i = 0; i < ring.length; i++) { const a: Pt = [ring[i].x, ring[i].y], n = ring[(i + 1) % ring.length], c: Pt = [n.x, n.y]; put(a, bot); put(c, bot); put(c, top); put(a, bot); put(c, top); put(a, top) }
    }
    const part = (o: Buf, g: Region, top: H, bot: H, lift: number, c: THREE.Color, info: () => Info) => { solid(o, g, top, bot, lift, c); o.parts.push({ end: o.pos.length / 9, info, g, top, bot, lift }) }
    const mesh = (o: Buf, tag: string, m = mat('#ffffff', { vertexColors: true }), nm = tag) => {
      if (!o.pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3)); g.computeVertexNormals()
      const q = new THREE.Mesh(g, m); q.name = nm; q.castShadow = q.receiveShadow = true; q.userData = { tag, parts: o.parts.length ? o.parts : undefined }; this.model.add(q); return q
    }
    const col = (c: string, j = 0) => new THREE.Color(c).offsetHSL(0, 0, j)
    const gap = this.explode * 0.55, lift: Record<LayerId, number> = { tile: gap * 4, adhesive: gap * 3, screed: gap * 2, slab: gap, base: 0 }
    const main = r.drop

    for (const { v, q, nm, main: first } of [{ v: p, q: r, nm: 'Main area', main: true }, ...r.extras.map((e) => ({ v: view(p, e.id), q: e.res, nm: e.name, main: false }))]) {
      if (!q.paving.length && !q.coping.length) continue
      const T = (id: LayerId) => layer(v, id).thickness, dz = (fin - v.levels.finished) * 1000, d0: H = (z) => q.drop(z) + dz, flat = v.levels.slab === 'flat', full = T('tile') + T('adhesive') + T('screed'), slabTop: H = (z) => (flat ? q.maxDrop + dz + full : d0(z) + full), rl = (h: H, z: Pt) => f2(fin - h(z) / 1000, 3), o = buf()
      const info = (t: Piece): Info => { const c = centroid([{ outer: t.poly, holes: [] }]); return { title: t.kind === 'full' ? 'Full tile' : `Cut tile ${t.mark}`, rows: [['Area', nm], ['Material', v.tile.name], ['Size', `${Math.round(t.w)} x ${Math.round(t.h)} x ${T('tile')} mm${t.kind === 'shaped' ? ', shaped' : ''}`], ['Face area', `${f2(t.area / 1e6, 3)} m²`], ['Level at centre', rl(d0, c) + ' m'], ...(t.tileNo ? [['Cut from stock tile', String(t.tileNo)] as [string, string]] : []), ...(t.narrow ? [['Warning', `Part under ${v.tile.minCut} mm`] as [string, string]] : [])] } }
      for (const t of q.layout.pieces) { const j = (((t.id * 7919) % 13) - 6) / 220; part(o, { outer: t.poly, holes: t.holes }, d0, (z) => d0(z) + T('tile'), lift.tile, col(t.narrow ? '#f0642f' : COLOURS.tile, j), () => info(t)) } mesh(o, 'tile', undefined, `${nm} tiles`)
      const c = buf(); for (const g of q.coping) part(c, g, d0, (z) => d0(z) + T('tile'), lift.tile + 0.001, col(COLOURS.coping), () => ({ title: 'Pool coping', rows: [['Width', `${p.coping.width} mm`], ['Pool edge', `${f2(r.copingInner)} LM`], ['Outside edge', `${f2(r.copingOuterLen)} LM`], ['Level', f2(fin, 3) + ' m']] })); mesh(c, 'coping')
      const slab = v.levels.slabUnderCoping ? [...q.paving, ...q.coping] : q.paving, b1 = bounds(v.outline)
      const cells: Region[] = v.levels.mode === 'flat' ? slab : [...layout(q.paving, [b1.x0, b1.y0], { w: 500, h: 500, joint: 0, pattern: 'grid', angle: 0, ox: 0, oy: 0, minCut: 0 }).pieces.map((z) => ({ outer: z.poly, holes: z.holes })), ...(v.levels.slabUnderCoping ? q.coping : [])]
      const lay = (id: LayerId, set: Region[], top: H, bot: H, extra: [string, string][]) => { const w = buf(), full2 = (): Info => { const k = r.rows.find((z) => z.key === id); return { title: `${nm}: ${layer(v, id).name.replace(' (minimum)', '')}`, rows: [['Area', `${f2(q.area.slab)} m²`], ...extra, ...(first && k ? [[r.extras.length ? 'Net, all areas' : 'Net', `${f2(k.net, k.dp)} ${k.unit}`], ['Order', `${f2(k.order, k.dp)} ${k.unit}`]] as [string, string][] : [])] } }; for (const g of set) solid(w, g, top, bot, lift[id], col(COLOURS[id])); w.parts.push({ end: w.pos.length / 9, info: full2, g: set[0], top, bot, lift: lift[id] }); mesh(w, id, undefined, `${nm} ${id}`) }
      const e = this.explode ? 0 : 0.4, th = (id: LayerId): [string, string] => ['Thickness', `${T(id)} mm`]
      lay('adhesive', cells, (z) => d0(z) + T('tile') + e, (z) => d0(z) + T('tile') + T('adhesive'), [th('adhesive')])
      lay('screed', cells, (z) => d0(z) + T('tile') + T('adhesive'), slabTop, [['Thickness', `${Math.round(q.screed.min)} to ${Math.round(q.screed.max)} mm`], ['Average', `${Math.round(q.screed.mean)} mm`]])
      lay('slab', flat ? slab : cells, slabTop, (z) => slabTop(z) + T('slab'), [th('slab'), ['Top level', f2(q.rl.slabLow, 3) + (q.rl.slabHigh !== q.rl.slabLow ? ` to ${f2(q.rl.slabHigh, 3)}` : '') + ' m']])
      lay('base', flat ? slab : cells, (z) => slabTop(z) + T('slab'), (z) => slabTop(z) + T('slab') + T('base'), [th('base'), ['Lowest formation', f2(q.rl.formationLow, 3) + ' m']])
      const dg = buf(), dgT: H = (z) => slabTop(z) + T('slab') + T('base'); for (const g of flat ? slab : cells) solid(dg, g, (z) => dgT(z) + 1, (z) => dgT(z) + 40, 0, col('#6f5138')); dg.parts.push({ end: dg.pos.length / 9, info: () => ({ title: `${nm}: formation`, rows: [['Lowest level', f2(q.rl.formationLow, 3) + ' m'], ...(q.earth ? [['Cut', `${f2(q.earth.cut)} m³`], ['Fill', `${f2(q.earth.fill)} m³`]] as [string, string][] : [['Cut and fill', 'Ground level needed'] as [string, string]])] }), g: slab[0], top: dgT, bot: (z) => dgT(z) + 40, lift: 0 }); mesh(dg, 'dig')
    }
    const T0 = layer(p, 'tile').thickness
    if (r.pool) {
      const o = buf(), deep = p.pool!.depth || 1500, inner = offset(r.pool, -40)[0] || r.pool, inf = (): Info => ({ title: 'Pool', id: 'pool', rows: [['Size', `${f2(p.pool!.w / 1000)} x ${f2(p.pool!.h / 1000)} m`], ['Water area', `${f2(r.area.pool)} m²`], ['Depth shown', `${f2(deep / 1000)} m${p.pool!.depth ? '' : ' (not set)'}`]] })
      part(o, { outer: r.pool, holes: [] }, () => deep, () => deep + 150, 0, col('#cfe6ea'), inf); for (const g of difference([r.pool], [inner])) part(o, g, () => T0, () => deep, 0, col('#dcebec'), inf); mesh(o, 'pool')
      const w = buf(); part(w, { outer: inner, holes: [] }, () => 120, () => 121, 0, col('#ffffff'), inf); mesh(w, 'pool', mat('#22a6bf', { transparent: true, opacity: 0.72, roughness: 0.08, metalness: 0.1 }), 'Water')!.castShadow = false
    }
    const base: H = () => r.maxDrop + r.rl.total, G = r.earth?.level, edge = r.maxDrop + T0, grd: H = p.spots.length > 2 && G ? (q) => (fin - G(q)) * 1000 : () => edge
    { // Surrounding ground
      const o = buf(), box = rect(b.x0 - 2500, b.y0 - 2500, b.w + 5000, b.h + 5000), solids = [p.outline, ...p.areas.map((a) => a.outline), ...(r.house ? r.house.footprint.map((g) => g.outer) : []), ...p.items.filter((i) => i.type === 'house' || i.type === 'steps').map((i) => i.pts)], g = difference([box], solids)
      for (const c of p.spots.length > 2 ? layout(g, [b.x0 - 2500, b.y0 - 2500], { w: 1000, h: 1000, joint: 0, pattern: 'grid', angle: 0, ox: 0, oy: 0, minCut: 0 }).pieces.map((z) => ({ outer: z.poly, holes: z.holes })) : g) solid(o, c, (q) => grd(q) + 4, (q) => grd(q) + 500, 0, col('#93a878')); mesh(o, 'ground')
      const soil = buf(), low = Math.max(base([0, 0]), ...r.extras.map((e) => e.res.maxDrop + e.res.rl.total + (fin - e.res.rl.high) * 1000)) + 60, deep2 = r.pool ? (p.pool!.depth || 1500) + 200 : low + 200; for (const q of difference(solids, r.pool ? [r.pool] : [])) solid(soil, q, () => low, () => Math.max(low + 200, deep2), 0, col('#7a5c40')); if (r.pool) solid(soil, { outer: r.pool, holes: [] }, () => deep2, () => deep2 + 100, 0, col('#6f5138')); mesh(soil, 'ground', undefined, 'Soil')
    }
    for (const i of p.items) {
      const o = buf(), g: Region = { outer: i.pts, holes: [] }, pr = props(i), nm = ELEMENTS[i.type].name, size = bounds(i.pts), over = (q: Pt) => (inPoly(q, p.outline) ? main(q) : grd(q))
      const inf = (rows: [string, string][]) => (): Info => ({ title: nm, id: i.id, rows }), dims: [string, string][] = [['Size', `${f2(size.w / 1000)} x ${f2(size.h / 1000)} m`], ['Area', `${f2(polyArea(i.pts) / 1e6)} m²`]]
      if (i.type === 'house') { part(o, g, () => -2700, base, 0, col('#f2f0ec'), inf(dims)); mesh(o, 'existing'); const q = buf(); solid(q, { outer: offset(i.pts, 250)[0] || i.pts, holes: [] }, () => -2850, () => -2700, 0, col('#4d565b')); mesh(q, 'existing') }
      else if (i.type === 'post') { part(o, g, (q) => main(q) - 900, base, 0, col('#59636a'), inf(dims)); mesh(o, 'post') }
      else if (i.type === 'steps') { const n = pr.risers, across = size.w >= size.h, lo = r.maxDrop + (inPoly([size.x0 + size.w / 2, size.y0 + size.h / 2], p.outline) ? 0 : 0), rise = i.height ?? 170 * n; for (let k = 0; k < n; k++) { const s = (across ? size.h : size.w) / n; part(o, { outer: across ? rect(size.x0, size.y0 + k * s, size.w, s) : rect(size.x0 + k * s, size.y0, s, size.h), holes: [] }, () => lo + rise - ((k + 1) * rise) / n, () => lo + rise + 100, 0, col('#c9c3b8', (k % 2) / 40), inf([...dims, ['Risers', String(n)], ['Total rise', `${Math.round(rise)} mm`]])) } mesh(o, 'retain') }
      else if (i.type === 'garden') {
        part(o, g, (q) => over(q) + 30, base, 0, col('#5b4432'), inf(dims)); mesh(o, 'finish')
        const q = size, spots: Pt[] = []; for (let x = q.x0 + 300; x < q.x1 && spots.length < 90; x += 480) for (let y = q.y0 + 300; y < q.y1 && spots.length < 90; y += 480) { const s: Pt = [x + ((x * 7 + y) % 130), y + ((x + y * 3) % 130)]; if (inPoly(s, i.pts)) spots.push(s) }
        const geo = new THREE.IcosahedronGeometry(0.24, 1), ms = ['#4f7d45', '#6b9650', '#3e6b46'].map((c) => mat(c, { flatShading: true })); spots.forEach((s, n) => { const k = 0.75 + ((n * 37) % 50) / 80, m = new THREE.Mesh(geo, ms[n % 3]); m.position.set(X(s), 0.12 * k - over(s) / 1000, Z(s)); m.rotation.set(n, n * 2, 0); m.scale.set(k, k * 1.1, k); m.castShadow = true; m.userData = { tag: 'finish' }; m.name = 'Plant'; this.model.add(m) })
      } else if (i.type === 'deck') { const h = Math.min(...i.pts.map(over)); for (const s of layout([g], [size.x0, size.y0], { w: 1e5, h: 135, joint: 5, pattern: 'grid', angle: 0, ox: 0, oy: 0, minCut: 0 }).pieces) part(o, { outer: s.poly, holes: [] }, () => h, () => h + 25, 0, col('#8a5a3a', ((s.id % 5) - 2) / 60), inf(dims)); mesh(o, 'finish') }
      else if (i.pts.length > 1) {
        const len = i.pts.slice(1).reduce((s, q, k) => s + Math.hypot(q[0] - i.pts[k][0], q[1] - i.pts[k][1]), 0), pipe = r.pipes.find((q) => q.item.id === i.id), wall = i.type === 'wall' || i.type === 'fence'
        const c = { drain: '#30383c', power: '#e8542a', water: '#2272c8', storm: '#2f9e8f', sewer: '#8a5a2b', wall: '#a39d92', fence: '#4b565b' }[i.type as 'drain'] || '#333', rows: [string, string][] = [['Length', `${f2(len / 1000)} LM`], ...(pipe ? [['Size', `${pr.dia} mm`], ['Start centre level', f2(pipe.start, 3) + ' m'], ['End centre level', f2(pipe.end, 3) + ' m'], ['Fall', pr.fall ? `1:${pr.fall}, drops ${Math.round(pipe.drop)} mm` : 'level']] as [string, string][] : wall ? [['Height', `${pr.height} mm`], ['Thickness', `${pr.thick} mm`]] as [string, string][] : [])]
        for (let k = 1; k < i.pts.length; k++) { const a = i.pts[k - 1], c2 = i.pts[k], l = Math.hypot(c2[0] - a[0], c2[1] - a[1]) || 1, n: Pt = [-(c2[1] - a[1]) / l, (c2[0] - a[0]) / l], w = pipe ? Math.max(pr.dia, 50) / 2 : wall ? pr.thick / 2 : 55, strip: Pt[] = [[a[0] + n[0] * w, a[1] + n[1] * w], [a[0] - n[0] * w, a[1] - n[1] * w], [c2[0] - n[0] * w, c2[1] - n[1] * w], [c2[0] + n[0] * w, c2[1] + n[1] * w]]
          const mid: H = pipe ? (q) => { const t = ((q[0] - a[0]) * (c2[0] - a[0]) + (q[1] - a[1]) * (c2[1] - a[1])) / (l * l), z = pipe.pts3[k - 1][2] + t * (pipe.pts3[k][2] - pipe.pts3[k - 1][2]); return (fin - z) * 1000 } : over
          pipe ? part(o, { outer: strip, holes: [] }, (q) => mid(q) - w, (q) => mid(q) + w, 0, col(c), inf(rows)) : wall ? part(o, { outer: strip, holes: [] }, (q) => over(q) - pr.height, (q) => over(q) + (i.type === 'wall' ? 400 : 0), 0, col(c), inf(rows)) : part(o, { outer: strip, holes: [] }, (q) => main(q) - 3, (q) => main(q) + 57, lift.tile, col(c), inf(rows)) }
        mesh(o, pipe ? 'services' : i.type === 'wall' ? 'retain' : i.type === 'fence' ? 'finish' : 'drain', i.type === 'fence' ? mat('#ffffff', { vertexColors: true, transparent: true, opacity: 0.55 }) : undefined, nm)
      } else {
        const q = i.pts[0], y = over(q), up = gap ? -lift.tile * 1000 : 0, sq = (s: number): Region => ({ outer: rect(q[0] - s, q[1] - s, 2 * s, 2 * s), holes: [] }), tag = i.type === 'pit' ? 'services' : 'finish', ii = inf([['Position', `${f2((q[0] - p.outline[0][0]) / 1000)}, ${f2((q[1] - p.outline[0][1]) / 1000)} m from first corner`]])
        if (i.type === 'pit') { part(o, sq(225), () => y - 4, () => y + 600, 0, col('#3c474c'), ii); mesh(o, tag) }
        else { part(o, sq(38), () => y - 740 + up, () => y + up, 0, col(i.type === 'light' ? '#2c3336' : i.type === 'tap' ? '#2272c8' : '#e8542a'), ii); mesh(o, tag); const h = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), mat(i.type === 'light' ? '#ffe9a8' : '#dfe5e7', i.type === 'light' ? { emissive: '#ffcf5a', emissiveIntensity: 1.4 } : {})); h.position.set(X(q), -(y + up) / 1000 + 0.8, Z(q)); h.userData = { tag, glow: true }; this.model.add(h) }
      }
    }
    if (r.house && p.building) this.house(p, r, { buf, part, mesh, mat, col, X, Z })
    const sun = this.scene.getObjectByName('sun') as THREE.DirectionalLight, s = big * 0.95 + 3; sun.position.set(-big * 0.7, big * 1.3, big * 0.75); Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.1, far: big * 5 }); sun.shadow.camera.updateProjectionMatrix()
    this.size(); this.refresh(); if (!this.framed && this.el.clientWidth) { this.framed = true; this.view('corner') } this.draw()
  }
  private house(p: Project, r: Result, t: any) {
    const h = r.house!, b = p.building!, z0 = -b.floor * 1000, { buf, part, mesh, mat, col, X, Z } = t, at = (v: number) => () => z0 - v, fl = buf(), w = buf(), gl = buf(), fit = buf()
    for (const g of h.footprint) part(fl, g, at(0), at(-100), 0, col('#b9b2a6'), () => ({ title: 'House floor', id: 'house', rows: [['Area to outside of walls', `${f2(h.q.floor)} m²`]] }))
    const tint: Record<string, string> = { living: '#cbb089', kitchen: '#cbb089', dining: '#cbb089', master: '#c9b6a4', bed: '#c9b6a4', study: '#c9b6a4', bath: '#b8cbd0', ensuite: '#b8cbd0', laundry: '#b8cbd0', garage: '#a9adaf', hall: '#cbb089', entry: '#cbb089' }
    for (const q of h.rooms) if (q.type !== 'outdoor') part(fl, { outer: rect(q.box.x, q.box.y, q.box.w, q.box.h), holes: [] }, at(6), at(0), 0, col(tint[q.type] || '#ccc'), () => ({ title: q.name, id: 'room:' + q.id, rows: [['Inside area', `${f2(q.area)} m²`], ['Between wall centres', `${f2(q.box.w / 1000)} x ${f2(q.box.h / 1000)} m`]] }))
    for (const a of h.walls) {
      const len = a.b[0] - a.a[0] + a.b[1] - a.a[1], k = a.t / 2, box = (u0: number, u1: number, d: number) => ({ outer: (a.dir === 'x' ? rect(a.a[0] + u0, a.a[1] - d, u1 - u0, 2 * d) : rect(a.a[0] - d, a.a[1] + u0, 2 * d, u1 - u0)) as Pt[], holes: [] }), c = col(a.ext ? '#eee9df' : '#f7f6f3'), nm = (id: string | null) => h.rooms.find((q) => q.id === id)?.name || 'Outside'
      const info = (): Info => ({ title: a.ext ? 'Outside wall' : 'Inside wall', id: 'house', rows: [['Between', `${nm(a.one)} and ${nm(a.two)}`], ['Length', `${f2(len / 1000)} m`], ['Height', `${b.height} mm`], ['Thickness', `${a.t} mm`]] }), ops = h.openings.filter((o) => o.wall === a.id).sort((x, y) => x.at - y.at)
      let u = a.ext ? -k : 0; const end = a.ext ? len + k : len
      for (const o of ops) { const u0 = o.at - o.w / 2, u1 = o.at + o.w / 2, oi = (): Info => ({ title: { door: 'Door', entry: 'Front door', slider: 'Sliding door', garage: 'Garage door', window: 'Window' }[o.kind], id: 'house', rows: [['Room', nm(o.room)], ['Size', `${Math.round(o.w)} x ${o.head - o.sill} mm`], ['Sill', `${o.sill} mm`]] })
        if (u0 > u) part(w, box(u, u0, k), at(b.height), at(0), 0, c, info); if (o.sill > 0) part(w, box(u0, u1, k), at(o.sill), at(0), 0, c, info); part(w, box(u0, u1, k), at(b.height), at(o.head), 0, c, info)
        if (o.kind === 'window' || o.kind === 'slider') part(gl, box(u0, u1, 15), at(o.head), at(o.sill), 0, col('#ffffff'), oi); else if (o.kind !== 'door') part(w, box(u0, u1, 22), at(o.head), at(0), 0, col(o.kind === 'garage' ? '#c3c7c9' : '#8a5a3a'), oi)
        u = u1 }
      if (end > u) part(w, box(u, end, k), at(b.height), at(0), 0, c, info)
    }
    mesh(fl, 'h-floor'); mesh(w, 'h-walls'); const g = mesh(gl, 'h-walls', mat('#9fd0dd', { transparent: true, opacity: 0.45, roughness: 0.05 }), 'Glass'); if (g) g.castShadow = false
    const rf = buf(); for (const f of roofFaces(b)) { const y = (q: number[], d: number) => (b.height + q[2] + d - z0) / 1000, tri = (q: number[][], d: number) => { for (let i = 1; i + 1 < q.length; i++) for (const v of [q[0], q[i], q[i + 1]]) { rf.pos.push(X(v), y(v, d), Z(v)); rf.col.push(0.27, 0.31, 0.33) } }; tri(f, 160); tri(f, 0); f.forEach((q, i) => { const n = f[(i + 1) % f.length]; for (const [v, d] of [[q, 0], [n, 0], [n, 160], [q, 0], [n, 160], [q, 160]] as [number[], number][]) { rf.pos.push(X(v), y(v, d), Z(v)); rf.col.push(0.27, 0.31, 0.33) } }) } for (const [a, c] of [[[b.x, b.y], [b.x + b.w, b.y]], [[b.x + b.w, b.y], [b.x + b.w, b.y + b.h]], [[b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], [[b.x, b.y + b.h], [b.x, b.y]]] as Pt[][]) for (let i = 0; i < 2; i++) { const at2 = (f: number): Pt => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f], m = at2(i / 2), n = at2((i + 1) / 2), zm = roofZ(b, ...m)!, zn = roofZ(b, ...n)!; for (const [q, z] of [[m, 0], [n, 0], [n, zn], [m, 0], [n, zn], [m, zm]] as [Pt, number][]) { rf.pos.push(X(q), (b.height + z - z0) / 1000, Z(q)); rf.col.push(0.86, 0.82, 0.74) } } mesh(rf, 'h-roof')
    const C: Record<string, string> = { light: '#ffd75e', outlet: '#e8542a', switch: '#e8542a', board: '#b02a12', wc: '#ffffff', basin: '#ffffff', sink: '#d5dadc', trough: '#d5dadc', shower: '#9fd0dd' }, ht: Record<string, [number, number, number]> = { light: [b.height - 40, b.height, 90], outlet: [280, 360, 50], switch: [1080, 1180, 40], board: [1300, 1900, 90], wc: [0, 420, 190], basin: [700, 880, 230], sink: [0, 900, 300], trough: [0, 900, 280], shower: [0, 60, 420] }
    for (const q of h.points) { const [lo, hi, s] = ht[q.type]; part(fit, { outer: rect(q.at[0] - s, q.at[1] - s, 2 * s, 2 * s), holes: [] }, at(hi), at(lo), 0, col(C[q.type]), () => ({ title: { light: 'Light', outlet: 'Power point', switch: 'Switch', board: 'Switchboard', wc: 'Toilet', basin: 'Basin', sink: 'Kitchen sink', trough: 'Laundry trough', shower: 'Shower' }[q.type], id: 'house', rows: [['Room', h.rooms.find((x) => x.id === q.room)!.name], ['Status', 'Concept position']] })) } mesh(fit, 'h-fit')
    const dr = buf(); for (const [a, c] of h.drains) { const x0 = Math.min(a[0], c[0]) - 50, y0 = Math.min(a[1], c[1]) - 50; part(dr, { outer: rect(x0, y0, Math.abs(a[0] - c[0]) + 100, Math.abs(a[1] - c[1]) + 100), holes: [] }, at(-500), at(-600), 0, col('#8a5a2b'), () => ({ title: 'House waste pipe', id: 'house', rows: [['Total length', `${f2(h.q.waste)} LM`], ['Status', 'Concept route, no size or fall designed']] })) } mesh(dr, 'services')
  }
  async glb(): Promise<Blob> { const out = (await new GLTFExporter().parseAsync(this.model, { binary: true, onlyVisible: false, includeCustomExtensions: false })) as ArrayBuffer; return new Blob([out], { type: 'model/gltf-binary' }) }
}
