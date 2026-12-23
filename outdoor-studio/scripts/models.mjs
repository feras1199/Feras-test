// Shrinks Poly Haven plants and furniture (CC0 1.0) into assets/props.bin. Usage: node models.mjs <downloads folder> <out file>
// Needs "meshoptimizer" installed next to a copy of this script. The page itself does not need it.
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptSimplifier as M } from 'meshoptimizer'
await M.ready
const [, , dir, out] = process.argv, cache = {}, list = [], chunks = []; let at = 0
const doc = (n) => (cache[n] ||= (() => { const g = JSON.parse(readFileSync(`${dir}/${n}/${n}.gltf`)); g.bin = g.buffers.map((b) => readFileSync(`${dir}/${n}/${b.uri}`)); return g })())
const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
function acc(g, i) { const a = g.accessors[i], v = g.bufferViews[a.bufferView], C = T[a.componentType], n = N[a.type], s = C.BYTES_PER_ELEMENT, st = v.byteStride || n * s, b = g.bin[v.buffer], o = new C(a.count * n), d = new DataView(b.buffer, b.byteOffset); const rd = C === Float32Array ? 'getFloat32' : C === Uint32Array ? 'getUint32' : C === Uint16Array ? 'getUint16' : 'getUint8'; let p = (v.byteOffset || 0) + (a.byteOffset || 0); for (let k = 0; k < a.count; k++, p += st) for (let j = 0; j < n; j++) o[k * n + j] = d[rd](p + j * s, true); return o }
const prim = (n, m, k) => { const g = doc(n), p = g.meshes[m].primitives[k]; return { pos: acc(g, p.attributes.POSITION), nor: acc(g, p.attributes.NORMAL), uv: acc(g, p.attributes.TEXCOORD_0), idx: Uint32Array.from(acc(g, p.indices)) } }
function simplify(m, tris, err = 1) {
  const n = m.pos.length / 3, at = new Float32Array(n * 5); for (let i = 0; i < n; i++) { at.set(m.nor.subarray(i * 3, i * 3 + 3), i * 5); at.set(m.uv.subarray(i * 2, i * 2 + 2), i * 5 + 3) }
  let idx = M.simplifyWithAttributes(m.idx, m.pos, 3, at, 5, [0.2, 0.2, 0.2, 0.6, 0.6], null, tris * 3, err, ['Prune'])[0]
  if (idx.length < tris) idx = M.simplify(m.idx, m.pos, 3, tris * 3, 0.05)[0]
  if (idx.length > tris * 4) idx = M.simplifySloppy(m.idx, m.pos, 3, null, tris * 3, err)[0]
  const map = new Map(), pos = [], nor = [], uv = [], o = []; for (const i of idx) { if (!map.has(i)) { map.set(i, map.size); pos.push(...m.pos.subarray(i * 3, i * 3 + 3)); nor.push(...m.nor.subarray(i * 3, i * 3 + 3)); uv.push(...m.uv.subarray(i * 2, i * 2 + 2)) } o.push(map.get(i)) } return { pos, nor, uv, idx: o }
}
/** Swaps every separate leaf for one flat card fitted to it, keeps a share of them and grows those to fill the gap. */
function cards(m, keep, grow) {
  const n = m.pos.length / 3, f = Int32Array.from({ length: n }, (_, i) => i), root = (a) => { while (f[a] !== a) a = f[a] = f[f[a]]; return a }; for (let i = 0; i < m.idx.length; i += 3) { const a = root(m.idx[i]); f[root(m.idx[i + 1])] = a; f[root(m.idx[i + 2])] = a }
  const seen = new Map(); { const key = new Map(); for (let i = 0; i < n; i++) { const k = `${m.pos[i * 3].toFixed(5)},${m.pos[i * 3 + 1].toFixed(5)},${m.pos[i * 3 + 2].toFixed(5)}`; if (key.has(k)) f[root(i)] = root(key.get(k)); else key.set(k, i) } } for (let i = 0; i < n; i++) { const r = root(i); if (!seen.has(r)) seen.set(r, []); seen.get(r).push(i) }
  const all = [...seen.values()].filter((v) => v.length > 3), step = all.length / keep, o = { pos: [], nor: [], uv: [], idx: [] }; console.log('  leaves', all.length)
  let mid = [0, 0, 0]; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) mid[j] += m.pos[i * 3 + j] / n
  for (let q = 0; q < all.length; q += step) { const v = all[Math.floor(q)]; let c = [0, 0, 0], u0 = 0, v0 = 0; for (const i of v) { for (let j = 0; j < 3; j++) c[j] += m.pos[i * 3 + j] / v.length; u0 += m.uv[i * 2] / v.length; v0 += m.uv[i * 2 + 1] / v.length }
    let a = 0, b = 0, d = 0; const P = [0, 0, 0], Q = [0, 0, 0]; let lo = [9, 9], hi = [-9, -9]; for (const i of v) { const x = m.uv[i * 2] - u0, y = m.uv[i * 2 + 1] - v0; a += x * x; b += x * y; d += y * y; for (let j = 0; j < 3; j++) { P[j] += x * (m.pos[i * 3 + j] - c[j]); Q[j] += y * (m.pos[i * 3 + j] - c[j]) } lo = [Math.min(lo[0], x), Math.min(lo[1], y)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y)] }
    const D = a * d - b * b; if (Math.abs(D) < 1e-14) continue; const U = P.map((_, j) => ((d * P[j] - b * Q[j]) / D) * grow), V = P.map((_, j) => ((a * Q[j] - b * P[j]) / D) * grow), base = o.pos.length / 3
    let r = c.map((x, j) => x - mid[j]); const l = Math.hypot(...r) || 1; r = r.map((x) => x / l); r[1] += 0.5 // rounded shading, so the crown reads as one mass
    for (const [x, y] of [[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]]) { o.pos.push(...c.map((k, j) => k + U[j] * x + V[j] * y)); const nl = Math.hypot(...r); o.nor.push(...r.map((k) => k / nl)); o.uv.push(u0 + x, v0 + y) } o.idx.push(base, base + 1, base + 2, base, base + 2, base + 3) } return o
}
function add(name, tex, m) {
  const n = m.pos.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], m.pos[i]); hi[i % 3] = Math.max(hi[i % 3], m.pos[i]) }
  const s = Math.max(...hi.map((h, j) => h - lo[j])) / 65535, pos = new Uint16Array(n * 4), nor = new Int8Array(n * 4), uv = new Uint16Array(n * 2); let ulo = 1e9, uhi = -1e9; for (const v of m.uv) { ulo = Math.min(ulo, v); uhi = Math.max(uhi, v) } const us = (uhi - ulo) / 65535 || 1
  for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) { pos[i * 4 + j] = Math.round((m.pos[i * 3 + j] - lo[j]) / s); nor[i * 4 + j] = Math.round(m.nor[i * 3 + j] * 127) } for (let j = 0; j < 2; j++) uv[i * 2 + j] = Math.round((m.uv[i * 2 + j] - ulo) / us) }
  const put = (a) => { const b = Buffer.from(a.buffer), o = at, pad = (4 - (b.length % 4)) % 4; chunks.push(b, Buffer.alloc(pad)); at += b.length + pad; return o }
  list.push({ name, tex, n, k: m.idx.length, s, lo, us, ulo, p: put(pos), nn: put(nor), u: put(uv), i: put(n > 65535 ? Uint32Array.from(m.idx) : Uint16Array.from(m.idx)) }); console.log(name, tex, 'triangles', m.idx.length / 3, 'height', (hi[1] - lo[1]).toFixed(2), 'width', (hi[0] - lo[0]).toFixed(2))
}
add('tree', 'bark', simplify(prim('jacaranda_tree', 0, 1), 3500)); add('tree', 'bark', simplify(prim('jacaranda_tree', 0, 0), 9000)); add('tree', 'leaf', cards(prim('jacaranda_tree', 0, 2), 5200, 2.1))
add('fern', 'fern', prim('fern_02', 0, 0)); add('fern2', 'fern', prim('fern_02', 1, 0)); add('shrub', 'shrub', simplify(prim('shrub_02', 3, 0), 2600)); add('shrub2', 'shrub', simplify(prim('shrub_02', 2, 0), 3000)); add('bush', 'bush', cards(prim('searsia_lucida', 4, 1), 1500, 1.7))
add('table', 'table', prim('outdoor_table_chair_set_01', 1, 0)); add('chair', 'chair', prim('outdoor_table_chair_set_01', 0, 0))
let head = Buffer.from(JSON.stringify(list)); head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]); const len = Buffer.alloc(4); len.writeUInt32LE(head.length); writeFileSync(out, Buffer.concat([len, head, ...chunks])); console.log('MB', ((at + head.length) / 1e6).toFixed(2))
