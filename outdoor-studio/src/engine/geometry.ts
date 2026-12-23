// 2D geometry in millimetres, x east, y north. Polygon booleans use Clipper with integer coordinates.
import ClipperLib from 'clipper-lib'
export type Pt = [number, number]
export interface Region { outer: Pt[]; holes: Pt[][] }
const C: any = ClipperLib
const S = 100 // 0.01 mm resolution
const up = (p: Pt[]) => p.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) }))
const down = (p: any[]): Pt[] => p.map((q) => [q.X / S, q.Y / S])

export const signedArea = (p: Pt[]) => {
  let a = 0
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]
  return a / 2
}
export const polyArea = (p: Pt[]) => Math.abs(signedArea(p))
export const regionArea = (r: Region[]) => r.reduce((s, g) => s + polyArea(g.outer) - g.holes.reduce((t, h) => t + polyArea(h), 0), 0)
export const perimeter = (p: Pt[]) => p.reduce((s, a, i) => s + dist(a, p[(i + 1) % p.length]), 0)
export const pathLength = (p: Pt[]) => p.slice(1).reduce((s, b, i) => s + dist(p[i], b), 0)
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
const ccw = (p: Pt[]) => (signedArea(p) < 0 ? [...p].reverse() : p)
export const rect = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
export const paths = (r: Region[]): Pt[][] => r.flatMap((g) => [ccw(g.outer), ...g.holes.map((h) => ccw(h).slice().reverse())])

function run(op: number, a: Pt[][], b: Pt[][]): Region[] {
  const c = new C.Clipper()
  if (a.length) c.AddPaths(a.map(up), C.PolyType.ptSubject, true)
  if (b.length) c.AddPaths(b.map(up), C.PolyType.ptClip, true)
  const tree = new C.PolyTree()
  c.Execute(op, tree, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero)
  return C.JS.PolyTreeToExPolygons(tree)
    .map((e: any) => ({ outer: down(e.outer), holes: (e.holes || []).map(down) }))
    .filter((g: Region) => g.outer.length > 2 && polyArea(g.outer) > 1)
}
export const difference = (a: Pt[][], b: Pt[][]) => run(C.ClipType.ctDifference, a.map((p, i) => (a.length === 1 ? ccw(p) : p)), b.map(ccw))
export const intersection = (a: Pt[][], b: Pt[][]) => run(C.ClipType.ctIntersection, a, b)
export const union = (a: Pt[][]) => run(C.ClipType.ctUnion, a.map(ccw), [])

export function offset(p: Pt[], d: number): Pt[][] {
  const o = new C.ClipperOffset(10, 0.25 * S)
  o.AddPath(up(ccw(p)), C.JoinType.jtMiter, C.EndType.etClosedPolygon)
  const out: any[] = []
  o.Execute(out, d * S)
  return out.map(down)
}

export function inPoly(p: Pt, poly: Pt[]) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c
  }
  return c
}
export const inRegion = (p: Pt, r: Region[]) => r.some((g) => inPoly(p, g.outer) && !g.holes.some((h) => inPoly(p, h)))
export function nearestOnSegment(p: Pt, a: Pt, b: Pt): Pt {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0
  return [a[0] + t * dx, a[1] + t * dy]
}
export function nearestOnPath(p: Pt, poly: Pt[], closed = true): { q: Pt; d: number } {
  let best = { q: poly[0], d: dist(p, poly[0]) }
  for (let i = 0; i < poly.length - (closed ? 0 : 1); i++) {
    const q = nearestOnSegment(p, poly[i], poly[(i + 1) % poly.length]), d = dist(p, q)
    if (d < best.d) best = { q, d }
  }
  return best
}
export function bounds(pts: Pt[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }
}
/** Centroid of a region, holes removed. */
export function centroid(r: Region[]): Pt {
  let A = 0, X = 0, Y = 0
  for (const p of paths(r)) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const k = p[j][0] * p[i][1] - p[i][0] * p[j][1]
    A += k; X += (p[j][0] + p[i][0]) * k; Y += (p[j][1] + p[i][1]) * k
  }
  return A ? [X / (3 * A), Y / (3 * A)] : [0, 0]
}
export function selfIntersects(p: Pt[]) {
  const o = (a: Pt, b: Pt, c: Pt) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length; j++) {
    if (i === 0 && j === p.length - 1) continue
    const a = p[i], b = p[i + 1], c = p[j], d = p[(j + 1) % p.length]
    if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true
  }
  return false
}
export const rotate = (p: Pt, deg: number, o: Pt = [0, 0]): Pt => {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), x = p[0] - o[0], y = p[1] - o[1]
  return [o[0] + x * c - y * s, o[1] + x * s + y * c]
}
