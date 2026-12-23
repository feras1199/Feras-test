import { bounds, centroid, difference, inRegion, intersection, offset, paths, polyArea, type Pt, rect, type Region, regionArea, rotate, union } from './geometry'
import type { Project } from './model'
export interface Piece { id: number; poly: Pt[]; holes: Pt[][]; w: number; h: number; area: number; kind: 'full' | 'cut' | 'shaped'; narrow: boolean; mark?: string; tileNo?: number }
export interface Layout { pieces: Piece[]; full: number; cut: number; shaped: number; narrow: number; area: number }
export interface TileSpec { w: number; h: number; joint: number; pattern: 'grid' | 'half' | 'third'; angle: number; ox: number; oy: number; minCut: number }

/** True when some part of the shape is thinner than min (it disappears when shrunk by half of min and grown back). */
function hasNarrowPart(poly: Pt[], holes: Pt[][], min: number) {
  const d = min / 2 - 0.05, shape = holes.length ? difference([poly], holes) : [{ outer: poly, holes: [] }]
  const core = holes.length ? difference(offset(poly, -d), holes.flatMap((h) => offset(h, d))) : offset(poly, -d).map((outer) => ({ outer, holes: [] }))
  const back = core.flatMap((g) => difference(offset(g.outer, d), g.holes.flatMap((h) => offset(h, -d))))
  const kept = back.length ? regionArea(intersection(paths(shape), union(paths(back)).flatMap((g) => paths([g])))) : 0
  return regionArea(shape) - kept > 100 // mm2, so a small corner notch still counts
}
/** Lays tiles from the start corner of the outline and clips them to the paving region. */
export function layout(region: Region[], origin: Pt, t: TileSpec): Layout {
  const res: Layout = { pieces: [], full: 0, cut: 0, shaped: 0, narrow: 0, area: 0 }
  const local = paths(region).map((p) => p.map((q) => { const r = rotate(q, -t.angle, origin); return [r[0] - origin[0], r[1] - origin[1]] as Pt }))
  if (!local.length) return res
  const reg = difference(local, []), b = bounds(local.flat()), px = t.w + t.joint, py = t.h + t.joint
  const edges = local.flatMap((p) => p.map((a, i) => [a, p[(i + 1) % p.length]] as const))
  const shift = t.pattern === 'half' ? px / 2 : t.pattern === 'third' ? px / 3 : 0, cyc = t.pattern === 'third' ? 3 : 2
  const r0 = Math.floor((b.y0 + t.oy) / py) - 1, r1 = Math.ceil((b.y1 + t.oy) / py)
  const world = (p: Pt[]) => p.map(([x, y]) => rotate([x + origin[0], y + origin[1]], t.angle, origin))
  const clip = paths(reg)
  for (let r = r0; r <= r1; r++) {
    const s = shift * (((r % cyc) + cyc) % cyc), y = r * py - t.oy
    const c0 = Math.floor((b.x0 + t.ox - s) / px) - 1, c1 = Math.ceil((b.x1 + t.ox - s) / px)
    for (let c = c0; c <= c1; c++) {
      const x = c * px - t.ox + s, x1 = x + t.w, y1 = y + t.h
      const touched = edges.some(([a, e]) => Math.max(a[0], e[0]) > x + 0.01 && Math.min(a[0], e[0]) < x1 - 0.01 && Math.max(a[1], e[1]) > y + 0.01 && Math.min(a[1], e[1]) < y1 - 0.01)
      const box = rect(x, y, t.w, t.h)
      const parts: Region[] = []
      if (!touched) { if (inRegion([x + t.w / 2, y + t.h / 2], reg)) parts.push({ outer: box, holes: [] }) }
      else for (const g of intersection([box], clip)) parts.push(g)
      for (const part of parts) {
        const poly = part.outer, area = regionArea([part]) // openings inside the tile are taken out
        if (area < 25) continue
        const q = bounds(poly), isFull = area > t.w * t.h - 5, isRect = Math.abs(q.w * q.h - area) < 5
        const kind = isFull ? 'full' : isRect ? 'cut' : 'shaped'
        const narrow = kind === 'full' ? false : kind === 'cut' ? Math.min(q.w, q.h) < t.minCut - 0.01 : hasNarrowPart(poly, part.holes, t.minCut)
        res.pieces.push({ id: res.pieces.length + 1, poly: world(poly), holes: part.holes.map(world), w: q.w, h: q.h, area, kind, narrow })
        res[kind]++; res.area += area; if (narrow) res.narrow++
      }
    }
  }
  return res
}

export interface Placement { piece: Piece; x: number; y: number; w: number; h: number }
/** Cuts pieces from whole tiles using straight edge-to-edge cuts, largest first. Every placement can be physically cut. */
export function packCuts(pieces: Piece[], w: number, h: number, kerf: number, turn: boolean): Placement[][] {
  type Free = { x: number; y: number; w: number; h: number }
  const bins: { free: Free[]; put: Placement[] }[] = []
  const e = 0.011
  for (const p of pieces.filter((q) => q.kind !== 'full').sort((a, b) => b.w * b.h - a.w * a.h || b.w - a.w)) {
    let best: any = null
    const ways = turn && Math.abs(p.w - p.h) > e ? [[p.w, p.h], [p.h, p.w]] : [[p.w, p.h]]
    for (const bin of [...bins, null]) {
      if (!bin && best) break
      for (const f of bin ? bin.free : [{ x: 0, y: 0, w, h }]) for (const [a, b] of ways)
        if (a <= f.w + e && b <= f.h + e) { const waste = Math.min(f.w - a, f.h - b); if (!best || waste < best.waste) best = { bin, f, a, b, waste } }
    }
    if (!best) { bins.push({ free: [], put: [{ piece: p, x: 0, y: 0, w: p.w, h: p.h }] }); continue }
    let { bin, f, a, b } = best
    if (!bin) { bin = { free: [f], put: [] }; bins.push(bin) }
    bin.free.splice(bin.free.indexOf(f), 1); bin.put.push({ piece: p, x: f.x, y: f.y, w: a, h: b })
    const rw = f.w - a - kerf, rh = f.h - b - kerf
    const tall = f.w - a > f.h - b
    if (rw > 1) bin.free.push({ x: f.x + a + kerf, y: f.y, w: rw, h: tall ? f.h : b })
    if (rh > 1) bin.free.push({ x: f.x, y: f.y + b + kerf, w: tall ? a : f.w, h: rh })
  }
  return bins.map((b) => b.put)
}
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ' // no I or O, which read as 1 and 0
export const mark = (i: number): string => (i >= 24 ? mark(Math.floor(i / 24) - 1) : '') + LETTERS[i % 24]
export interface CutGroup { mark: string; w: number; h: number; count: number; shaped: boolean; narrow: boolean }
export function cutList(l: Layout): CutGroup[] {
  const m = new Map<string, CutGroup & { ps: Piece[] }>()
  for (const p of l.pieces) if (p.kind !== 'full') {
    const k = `${Math.round(p.w)}x${Math.round(p.h)}${p.kind === 'shaped' ? 's' + Math.round(p.area / 100) : ''}`
    const g = m.get(k) || { mark: '', w: Math.round(p.w), h: Math.round(p.h), count: 0, shaped: p.kind === 'shaped', narrow: p.narrow, ps: [] }
    g.count++; g.ps.push(p); m.set(k, g)
  }
  return [...m.values()].sort((a, b) => +a.shaped - +b.shaped || b.w * b.h - a.w * a.h).map(({ ps, ...g }, i) => { g.mark = mark(i); ps.forEach((p) => (p.mark = g.mark)); return g })
}

export interface Option { w: number; h: number; ox: number; oy: number; pattern: Project['tile']['pattern']; pieces: number; cuts: number; narrow: number; tiles: number; edge: number }
/** Searches start positions for both tile directions. Yields progress so the page stays responsive. */
export function* optimise(region: Region[], origin: Pt, t: Project['tile'], goal: 'fewest' | 'widest' = 'fewest'): Generator<number, Option[]> {
  const out: Option[] = [], dirs = t.w === t.h ? [[t.w, t.h]] : [[t.w, t.h], [t.h, t.w]]
  const score = (o: Omit<Option, 'tiles'>) => o.narrow * 1000 + (goal === 'widest' ? -o.edge : 0) + (o.pieces + o.cuts * 0.1) * (goal === 'widest' ? 0.01 : 1)
  const better = (a: Option, b: Option) => a.narrow - b.narrow || (goal === 'widest' ? b.edge - a.edge : 0) || a.tiles - b.tiles || a.cuts - b.cuts
  let n = 0
  for (const [w, h] of dirs) {
    const seen = new Map<string, any>()
    const test = (ox: number, oy: number) => {
      ox = ((ox % (w + t.joint)) + w + t.joint) % (w + t.joint); oy = ((oy % (h + t.joint)) + h + t.joint) % (h + t.joint)
      const k = ox + ',' + oy
      if (!seen.has(k)) { const l = layout(region, origin, { ...t, w, h, ox, oy }); seen.set(k, { w, h, ox, oy, pattern: t.pattern, pieces: l.pieces.length, cuts: l.cut + l.shaped, narrow: l.narrow, edge: Math.round(l.pieces.reduce((s, q) => Math.min(s, q.w, q.h), Math.min(w, h))), l }) }
      return seen.get(k)
    }
    if (t.w === w) test(t.ox, t.oy)
    const nx = 10, ny = 8
    for (let i = 0; i < nx; i++) { for (let j = 0; j < ny; j++) test(Math.round((i * w) / nx), Math.round((j * h) / ny)); yield ++n / (dirs.length * (nx + 2)) }
    // Fine steps along each axis from the plain corner start, which a coarse grid can jump over.
    for (let x = 20; x < w; x += 20) test(x, 0)
    for (let y = 20; y < h; y += 20) test(0, y)
    for (let pass = 0; pass < 2; pass++) {
      for (const c of [...seen.values()].sort((a, b) => score(a) - score(b)).slice(0, 2)) for (const dx of [-20, 0, 20]) for (const dy of [-20, 0, 20]) test(c.ox + dx, c.oy + dy)
      yield ++n / (dirs.length * (nx + 2))
    }
    const top = [...seen.values()].sort((a, b) => score(a) - score(b)).slice(0, 12)
      .map(({ l, ...o }) => ({ ...o, tiles: l.full + packCuts(l.pieces, w, h, t.kerf, t.turnOffcuts).length }))
      .sort(better)
    out.push(top[0])
  }
  return out.sort(better)
}

/** A point on the tile itself for its mark, clear of any opening in the middle. */
export function markAt(t: Piece): Pt { const c = centroid([{ outer: t.poly, holes: [] }]); return t.holes.length ? [(c[0] + t.poly[0][0] * 2) / 3, (c[1] + t.poly[0][1] * 2) / 3] : c }
