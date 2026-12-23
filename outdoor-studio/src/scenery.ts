// Trees, plants, lawn and furniture around the design. Garden plants belong to a garden bed; everything else is for looks only and is never counted.
import * as THREE from 'three'
import { bounds, inPoly, type Pt, rect, type Region } from './engine/geometry'
import type { Result } from './engine/calc'
import type { Project } from './engine/model'
import { loaded, type Prop, props3d, random, surface } from './materials'
interface At { x: number; y: number; z: number; turn?: number; size?: number }
export function copies(list: Prop[], at: At[], tag: string, name: string): THREE.InstancedMesh[] {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
  return list.map(({ geo, mat }) => { const o = new THREE.InstancedMesh(geo, mat, at.length); at.forEach((a, i) => { const s = a.size ?? 1; o.setMatrixAt(i, m.compose(new THREE.Vector3(a.x, a.y, a.z), q.setFromAxisAngle(up, a.turn ?? 0), new THREE.Vector3(s, s, s))) }); o.castShadow = o.receiveShadow = true; o.name = name; o.userData = { tag, extra: true }; o.computeBoundingSphere(); return o })
}
/** Fills a garden bed: taller shrubs in the middle, ferns towards the edge. */
export function planting(pts: Pt[], X: (q: Pt) => number, Z: (q: Pt) => number, top: (q: Pt) => number) {
  const b = bounds(pts), r = random(Math.round(b.x0 * 7 + b.y0 * 13 + b.w)), K = props3d(), at: Record<string, At[]> = { bush: [], shrub: [], shrub2: [], fern: [], fern2: [] }, step = Math.max(330, Math.sqrt((b.w * b.h) / 260))
  for (let x = b.x0 + 170; x < b.x1; x += step) for (let y = b.y0 + 170; y < b.y1; y += step) { const q: Pt = [x + (r() - 0.5) * step * 0.6, y + (r() - 0.5) * step * 0.6]; if (!inPoly(q, pts)) continue; const e = Math.min(q[0] - b.x0, b.x1 - q[0], q[1] - b.y0, b.y1 - q[1]), k = r(), kind = e > 260 ? (k < 0.5 ? 'bush' : k < 0.75 ? 'shrub' : k < 0.88 ? 'shrub2' : 'fern') : k < 0.45 ? 'fern' : k < 0.75 ? 'fern2' : 'bush', s = { bush: 0.6, shrub: 0.6, shrub2: 0.45, fern: 0.75, fern2: 0.8 }[kind]!
    at[kind].push({ x: X(q), y: -top(q) / 1000 - 0.02, z: Z(q), turn: r() * 7, size: s * (0.75 + r() * 0.5) * (e < 260 && kind === 'bush' ? 0.6 : 1) }) }
  return Object.entries(at).flatMap(([k, v]) => (v.length ? copies(K[k], v, 'finish', 'Plants') : []))
}
/** Short mown blades close to the job, so the lawn has a real edge against the paving. */
export function blades(g: Region[], X: (q: Pt) => number, Z: (q: Pt) => number, top: (q: Pt) => number) {
  const r = random(11), tuft: number[] = [], nor: number[] = []; for (let i = 0; i < 6; i++) { const a = r() * 7, d = r() * 0.05, x = Math.cos(a) * d, z = Math.sin(a) * d, t = r() * 7, w = 0.0035, h = 0.016 + r() * 0.018, l = 0.012; tuft.push(x - Math.cos(t) * w, 0, z - Math.sin(t) * w, x + Math.cos(t) * w, 0, z + Math.sin(t) * w, x + Math.cos(t + 1.6) * l, h, z + Math.sin(t + 1.6) * l); for (let j = 0; j < 3; j++) nor.push(0, 1, 0) }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(tuft, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  const at: At[] = [], areas = g.map((q) => bounds(q.outer)), total = areas.reduce((s, b) => s + b.w * b.h, 0), n = Math.min(matchMedia('(pointer:coarse)').matches ? 9000 : 26000, total / 4500)
  g.forEach((q, i) => { const b = areas[i]; for (let k = 0; k < (n * b.w * b.h) / total; k++) { const p: Pt = [b.x0 + r() * b.w, b.y0 + r() * b.h]; if (inPoly(p, q.outer) && !q.holes.some((h) => inPoly(p, h))) at.push({ x: X(p), y: -top(p) / 1000 - 0.004, z: Z(p), turn: r() * 7, size: 0.7 + r() * 0.6 }) } })
  const [m] = copies([{ geo, mat: new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }) }], at, 'ground', 'Grass'); const c = new THREE.Color(); at.forEach((_, i) => m.setColorAt(i, c.setHSL(0.225 + r() * 0.045, 0.45 + r() * 0.15, 0.21 + r() * 0.12))); m.castShadow = false; m.userData.own = true; m.userData.lawn = true; return m
}
const block = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
/** A timber sun lounger with a cushion, 1.95 x 0.65 m, head at the +x end. */
function lounger(): THREE.Object3D {
  const g = new THREE.Group(), wood = surface('timber', { vertexColors: false, color: '#b98a5c' }), cloth = new THREE.MeshStandardMaterial({ color: '#efeae0', roughness: 0.95 }), add = (q: THREE.BufferGeometry, m: THREE.Material, tilt = 0, at = 0) => { const o = new THREE.Mesh(q, m); if (tilt) { o.position.set(at, 0.3, 0); o.rotation.z = tilt } o.castShadow = o.receiveShadow = true; g.add(o) }
  for (const z of [-0.3, 0.3]) add(block(1.95, 0.07, 0.04, 0, 0.25, z), wood); for (const x of [-0.85, 0.75]) for (const z of [-0.3, 0.3]) add(block(0.06, 0.22, 0.05, x, 0.11, z), wood)
  for (let i = 0; i < 12; i++) add(block(0.07, 0.02, 0.58, -0.92 + i * 0.105, 0.29, 0), wood); const soft = (l: number) => { const q = new THREE.CapsuleGeometry(0.045, 0.5, 4, 8).rotateX(Math.PI / 2), out: THREE.BufferGeometry[] = []; for (let i = 0; i < Math.round(l / 0.085); i++) out.push(q.clone().translate(0.05 + i * 0.085, 0.045, 0)); return out }
  for (const q of soft(1.25)) add(q.translate(-0.98, 0.3, 0), cloth); for (const q of soft(0.72)) add(q, cloth, 0.62, 0.28); add(block(0.7, 0.03, 0.6, 0.35, 0, 0), wood, 0.62, 0.28); return g
}
function umbrella(): THREE.Object3D {
  const g = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ color: '#f1ece1', roughness: 0.95, side: THREE.DoubleSide }), pole = new THREE.MeshStandardMaterial({ color: '#8d9194', metalness: 0.8, roughness: 0.35 })
  const add = (q: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(q, m); o.castShadow = o.receiveShadow = true; g.add(o) }; add(new THREE.CylinderGeometry(0.022, 0.022, 2.5, 12).translate(0, 1.25, 0), pole); add(new THREE.ConeGeometry(1.35, 0.42, 8, 1, true).toNonIndexed().translate(0, 2.36, 0), cloth); add(new THREE.CylinderGeometry(1.35 * 0.924 / 0.924, 1.35, 0.12, 8, 1, true).toNonIndexed().translate(0, 2.1, 0), cloth); add(new THREE.CylinderGeometry(0.26, 0.28, 0.07, 24).translate(0, 0.035, 0), pole)
  g.traverse((o: any) => o.geometry?.computeVertexNormals()); return g
}
/** Finds clear paving for a piece of furniture. Returns null when nothing fits, so furniture never covers a drain, bed or pool. */
export function clear(p: Project, r: Result, w: number, h: number, near: Pt, taken: Pt[][]): { at: Pt; turned: boolean } | null {
  const b = bounds(p.outline), block = [...(r.pool ? [r.pool] : []), ...r.coping.map((g) => g.outer), ...p.items.filter((i) => i.pts.length > 2).map((i) => i.pts), ...(r.house ? r.house.footprint.map((g) => g.outer) : []), ...taken], pts = p.items.filter((i) => i.pts.length < 3 && !['power', 'water', 'storm', 'sewer'].includes(i.type)).flatMap((i) => i.pts.flatMap((q, k) => { const a = i.pts[k - 1]; return a ? Array.from({ length: Math.ceil(Math.hypot(q[0] - a[0], q[1] - a[1]) / 200) + 1 }, (_, n, m = Math.ceil(Math.hypot(q[0] - a[0], q[1] - a[1]) / 200) || 1): Pt => [a[0] + ((q[0] - a[0]) * n) / m, a[1] + ((q[1] - a[1]) * n) / m]) : [q] }))
  let best: { at: Pt; turned: boolean } | null = null, score = 1e12
  for (const turned of [false, true]) { const W = turned ? h : w, H = turned ? w : h; for (let x = b.x0 + W / 2 + 100; x <= b.x1 - W / 2 - 100; x += 200) for (let y = b.y0 + H / 2 + 100; y <= b.y1 - H / 2 - 100; y += 200) {
    const s = Math.hypot(x - near[0], y - near[1]); if (s >= score) continue; const box = rect(x - W / 2, y - H / 2, W, H), test: Pt[] = []; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) test.push([x - W / 2 + (W * i) / 4, y - H / 2 + (H * j) / 4])
    if (!test.every((q) => inPoly(q, p.outline)) || test.some((q) => block.some((g) => inPoly(q, g))) || block.some((g) => g.some((q) => inPoly(q, box))) || pts.some((q) => inPoly(q, box))) continue; score = s; best = { at: [x, y], turned } } }
  return best
}
export function furniture(p: Project, r: Result, X: (q: Pt) => number, Z: (q: Pt) => number, top: (q: Pt) => number): THREE.Object3D[] {
  const out: THREE.Object3D[] = [], taken: Pt[][] = [], b = bounds(p.outline), q = r.pool ? bounds(r.pool) : b, put = (o: THREE.Object3D, at: Pt, turn: number) => { o.position.set(X(at), -top(at) / 1000, Z(at)); o.rotation.y = turn; out.push(o) }, hold = (c: { at: Pt; turned: boolean }, w: number, h: number) => { const W = c.turned ? h : w, H = c.turned ? w : h; taken.push(rect(c.at[0] - W / 2, c.at[1] - H / 2, W, H)) }
  if (r.pool) { const mid: Pt = [q.x0 + q.w * 0.42, q.y0 - 900], pair = clear(p, r, 4300, 800, mid, []); if (pair) { hold(pair, 4300, 800); for (const s of [-1, 1]) put(lounger(), pair.turned ? [pair.at[0], pair.at[1] + s * 1120] : [pair.at[0] + s * 1120, pair.at[1]], pair.turned ? Math.PI / 2 : 0) } else for (const x of [0.3, 0.7]) { const c = clear(p, r, 2050, 750, [q.x0 + q.w * x, q.y0 - 900], taken); if (c) { hold(c, 2050, 750); put(lounger(), c.at, c.turned ? Math.PI / 2 : 0) } } }
  const t = clear(p, r, 2000, 1000, [q.x0 + q.w * 0.72, b.y1 - 900], taken); if (t) { hold(t, 2000, 1000); const K = props3d(), set = new THREE.Group(), add = (n: string, x: number, turn: number) => K[n].forEach(({ geo, mat }) => { const c = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox!), m = new THREE.Mesh(geo, mat), h = new THREE.Group(); m.position.set(-(c.min.x + c.max.x) / 2, -c.min.y, -(c.min.z + c.max.z) / 2); h.add(m); h.position.x = x; h.rotation.y = turn; m.castShadow = m.receiveShadow = true; set.add(h) }); add('table', 0, 0); add('chair', -0.62, Math.PI / 2); add('chair', 0.62, -Math.PI / 2); put(set, t.at, t.turned ? Math.PI / 2 : 0) }
  const u = clear(p, r, 600, 600, [q.x0 + q.w * 0.42, q.y0 - 700], taken); if (u && r.pool) put(umbrella(), u.at, 0.2)
  for (const o of out) { o.userData = { tag: 'dress', extra: true }; o.name = 'Furniture' } return out
}
/** Trees behind and beside the job, on the far side from the usual view, plus shrubs along the back. */
export function trees(box: { x0: number; x1: number; z0: number; z1: number }, y: (x: number, z: number) => number) {
  const K = props3d(), r = random(21), w = box.x1 - box.x0, d = box.z1 - box.z0, at: At[] = ([[box.x0 - 5, box.z0 + d * 0.1, 0.36], [box.x0 + w * 0.22, box.z0 - 6, 0.42], [box.x0 + w * 0.7, box.z0 - 8, 0.36], [box.x1 + 5, box.z0 - 2.5, 0.4], [box.x0 - 8, box.z1 - d * 0.15, 0.4], [box.x1 + 13, box.z0 + d * 0.5, 0.45]] as number[][]).map(([x, z, s]) => ({ x, z, y: y(x, z) - 0.05, turn: r() * 7, size: s }))
  const low: At[] = []; for (let x = box.x0 - 4; x < box.x1 + 6; x += 0.62) low.push({ x: x + r() * 0.3, z: box.z0 - 3.6 - r() * 0.8, y: 0, turn: r() * 7, size: 1.5 + r() * 0.7 }); for (let z = box.z0 - 3; z < box.z1 + 2; z += 0.62) low.push({ x: box.x0 - 3.4 - r() * 0.8, z, y: 0, turn: r() * 7, size: 1.4 + r() * 0.7 }); low.forEach((q) => (q.y = y(q.x, q.z) - 0.05))
  return [...copies(K.tree, at, 'dress', 'Trees'), ...copies(K.bush, low, 'dress', 'Hedge')]
}
let far: THREE.WebGLRenderTarget | null = null, ready = false
/** A picture of the tree, used for the tree line in the distance. */
export function treeline(r: THREE.WebGLRenderer, env: THREE.Texture | null, R: number, y: number) {
  if (!far || !ready) { far ||= new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType }); far.texture.generateMipmaps = true; far.texture.minFilter = THREE.LinearMipmapLinearFilter; const s = new THREE.Scene(), l = new THREE.DirectionalLight('#ffe9c9', 3), c = new THREE.OrthographicCamera(-13, 13, 20, -0.2, 1, 90), K = props3d().tree; l.position.set(-3, 5, 4); s.add(l); s.environment = env; s.environmentIntensity = 0.5; for (const k of K) s.add(new THREE.Mesh(k.geo, k.mat)); c.position.set(0, 0, 45); const clip = r.clippingPlanes, a = r.getClearAlpha(), was = r.shadowMap.enabled; r.clippingPlanes = []; r.setClearColor('#3c4a28', 0); r.setRenderTarget(far); r.clear(); r.render(s, c); r.setRenderTarget(null); r.setClearAlpha(a); r.clippingPlanes = clip; r.shadowMap.enabled = was; ready = loaded.waiting === 0 }
  const n = 74, rnd = random(4), at: At[] = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + rnd() * 0.05, d = R * (0.8 + rnd() * 0.5); return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: y - 0.4, turn: Math.PI * 1.5 - a, size: 0.42 + rnd() * 0.32 } })
  const [m] = copies([{ geo: new THREE.PlaneGeometry(26, 20.2).translate(0, 9.9, 0), mat: new THREE.MeshBasicMaterial({ map: far.texture, alphaTest: 0.35, side: THREE.DoubleSide, color: '#d5dccb' }) as any }], at, 'dress', 'Tree line'); m.castShadow = m.receiveShadow = false; m.userData.own = true; return m
}
