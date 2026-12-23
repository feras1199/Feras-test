// Existing ground from spot levels: Delaunay triangles, level at any point, cut and fill.
import { type Pt } from './geometry'
export interface Spot { x: number; y: number; z: number } // mm, mm, metres
export function triangulate(s: Spot[]): [number, number, number][] {
  if (s.length < 3) return []
  const xs = s.map((p) => p.x), ys = s.map((p) => p.y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, d = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1) * 1000
  const n = s.length, P: Pt[] = [...s.map((p) => [p.x, p.y] as Pt), [cx - d, cy - d], [cx + d, cy - d], [cx, cy + d]]
  const circ = (t: number[]) => { const [a, b, c] = t.map((i) => P[i]), bx = b[0] - a[0], by = b[1] - a[1], ex = c[0] - a[0], ey = c[1] - a[1], k = 2 * (bx * ey - by * ex), u = (ey * (bx * bx + by * by) - by * (ex * ex + ey * ey)) / k, v = (bx * (ex * ex + ey * ey) - ex * (bx * bx + by * by)) / k; return { x: a[0] + u, y: a[1] + v, r: u * u + v * v } }
  let T = [{ t: [n, n + 1, n + 2], c: circ([n, n + 1, n + 2]) }]
  for (let i = 0; i < n; i++) {
    const [x, y] = P[i], bad = T.filter((q) => (x - q.c.x) ** 2 + (y - q.c.y) ** 2 < q.c.r * (1 - 1e-12)), edge = new Map<string, [number, number]>()
    for (const q of bad) for (let k = 0; k < 3; k++) { const a = q.t[k], b = q.t[(k + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`; edge.has(key) ? edge.delete(key) : edge.set(key, [a, b]) }
    T = T.filter((q) => !bad.includes(q))
    for (const [a, b] of edge.values()) { const A = P[a], B = P[b]; if (Math.abs((B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (x - A[0])) > 1e-6) T.push({ t: [a, b, i], c: circ([a, b, i]) }) }
  }
  return T.filter((q) => q.t.every((i) => i < n)).map((q) => q.t as [number, number, number])
}
/** Level in metres at a point. Outside the surveyed triangles it uses the nearest point on their edge. */
export function groundModel(s: Spot[], flat: number | null) {
  const tri = triangulate(s)
  if (!tri.length) return flat === null ? null : { tri, at: (_: Pt) => ({ z: flat, inside: true }) }
  const raw = (x: number, y: number) => {
    for (const t of tri) { const [a, b, c] = t.map((i) => s[i]), k = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y), u = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / k, v = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / k; if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) return u * a.z + v * b.z + (1 - u - v) * c.z }
    return null
  }
  const at = ([x, y]: Pt) => {
    const z = raw(x, y); if (z !== null) return { z, inside: true }
    let best = { d: Infinity, z: 0 }
    for (const t of tri) for (let k = 0; k < 3; k++) { const a = s[t[k]], b = s[t[(k + 1) % 3]], dx = b.x - a.x, dy = b.y - a.y, f = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy))), d = Math.hypot(a.x + f * dx - x, a.y + f * dy - y); if (d < best.d) best = { d, z: a.z + f * (b.z - a.z) } }
    return { z: best.z, inside: best.d < 1 }
  }
  return { tri, at }
}
/** Reads "x, y, level" lines (x and y in metres). An optional point number in front is ignored. */
export function readSpots(text: string): Spot[] {
  return text.split(/\r?\n/).map((l) => l.trim().split(/[,;\t]+/).map((v) => (v.trim() === '' ? NaN : Number(v)))).map((v) => (v.length >= 4 ? v.slice(1, 4) : v.slice(0, 3))).filter((v) => v.length === 3 && v.every(Number.isFinite)).map(([x, y, z]) => ({ x: Math.round(x * 1000), y: Math.round(y * 1000), z }))
}
/** Closed outlines from an ASCII DXF: POLYLINE and LWPOLYLINE, straight sides only. */
export function readDxf(text: string): { layer: string; pts: Pt[]; curved: boolean }[] {
  const L = text.split(/\r?\n/), g: [number, string][] = []; for (let i = 0; i + 1 < L.length; i += 2) g.push([parseInt(L[i]), L[i + 1].trim()])
  const unit = (() => { const i = g.findIndex((q) => q[0] === 9 && q[1] === '$INSUNITS'); return ({ 1: 25.4, 2: 304.8, 5: 10, 6: 1000 } as any)[i >= 0 ? g[i + 1][1] : ''] || 1 })()
  const out: { layer: string; pts: Pt[]; curved: boolean; closed: boolean }[] = []; let cur: any = null, kind = '', x = NaN, on = false
  for (let i = 0; i < g.length; i++) { const [c, v] = g[i]
    if (c === 2 && g[i - 1]?.[1] === 'SECTION') on = v === 'ENTITIES'
    if (!on) continue
    if (c === 0) { kind = v; if (v === 'LWPOLYLINE' || v === 'POLYLINE') { cur = { layer: '', pts: [], curved: false, closed: false }; out.push(cur) } else if (v !== 'VERTEX') cur = null; continue }
    if (!cur) continue
    if (c === 8) cur.layer ||= v; else if (c === 70 && kind !== 'VERTEX') cur.closed = !!(+v & 1); else if (c === 42 && +v) cur.curved = true
    else if (c === 10) x = +v * unit; else if (c === 20 && (kind === 'VERTEX' || kind === 'LWPOLYLINE')) cur.pts.push([Math.round(x), Math.round(+v * unit)]) }
  return out.filter((q) => { const a = q.pts[0], b = q.pts.at(-1); if (a && b && q.pts.length > 3 && a[0] === b[0] && a[1] === b[1]) { q.pts.pop(); q.closed = true } return q.closed && q.pts.length > 2 })
}
