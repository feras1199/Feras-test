// Single-storey house. The plan is a tree of straight splits, so rooms always fill the house with no gaps or overlaps.
import { bounds, difference, offset, type Pt, rect, type Region, regionArea, union } from './geometry'
export type RoomType = 'living' | 'kitchen' | 'dining' | 'master' | 'bed' | 'study' | 'bath' | 'ensuite' | 'laundry' | 'hall' | 'entry' | 'garage' | 'outdoor'
export const ROOMS: Record<RoomType, { name: string; area: number; min: number }> = {
  living: { name: 'Living', area: 28, min: 3400 }, kitchen: { name: 'Kitchen', area: 14, min: 2600 }, dining: { name: 'Dining', area: 13, min: 2600 }, master: { name: 'Main bedroom', area: 15, min: 3000 }, bed: { name: 'Bedroom', area: 11, min: 2700 }, study: { name: 'Study', area: 8, min: 2200 },
  bath: { name: 'Bathroom', area: 6, min: 1800 }, ensuite: { name: 'Ensuite', area: 5, min: 1500 }, laundry: { name: 'Laundry', area: 5, min: 1600 }, hall: { name: 'Hall', area: 8, min: 1000 }, entry: { name: 'Entry', area: 5, min: 1200 }, garage: { name: 'Garage', area: 36, min: 3000 }, outdoor: { name: 'Outdoor', area: 10, min: 1000 },
}
export interface Leaf { id: string; room: RoomType; name: string; window?: number }
export interface Split { id: string; dir: 'x' | 'y'; at: number; a: Node; b: Node } // dir x: a is west of b. dir y: a is south of b. at is a fraction
export type Node = Leaf | Split
export interface Building { x: number; y: number; w: number; h: number; ext: number; int: number; height: number; roof: 'gable' | 'hip' | 'skillion' | 'flat'; pitch: number; floor: number; front: 'north' | 'south'; tree: Node }
export const isLeaf = (n: Node): n is Leaf => 'room' in n
export interface Room { id: string; type: RoomType; name: string; box: { x: number; y: number; w: number; h: number }; area: number; window?: number }
export interface Wall { id: string; a: Pt; b: Pt; dir: 'x' | 'y'; ext: boolean; t: number; one: string | null; two: string | null; out: 1 | -1 }
export interface Opening { id: string; wall: string; kind: 'door' | 'entry' | 'slider' | 'garage' | 'window'; at: number; w: number; sill: number; head: number; room: string; to: string | null }
export interface Point { type: 'light' | 'outlet' | 'switch' | 'board' | 'wc' | 'basin' | 'shower' | 'sink' | 'trough'; at: Pt; room: string }
export interface HouseModel { rooms: Room[]; walls: Wall[]; openings: Opening[]; splits: { id: string; dir: 'x' | 'y'; pos: number; from: number; to: number; lo: number; hi: number }[]; shell: Region[]; footprint: Region[]; points: Point[]; drains: Pt[][]; unreachable: string[]; q: Record<string, number> }

export const leaves = (n: Node): Leaf[] => (isLeaf(n) ? [n] : [...leaves(n.a), ...leaves(n.b)])
/** Rooms that run into each other with no wall between: the living group, and the hall with the entry. */
const openTo = (a?: RoomType, b?: RoomType) => !!a && !!b && ((OPEN.includes(a) && OPEN.includes(b)) || (['hall', 'entry'].includes(a) && ['hall', 'entry'].includes(b)))
const OPEN: RoomType[] = ['living', 'kitchen', 'dining'], WET: RoomType[] = ['bath', 'ensuite', 'laundry', 'kitchen']

export function house(b: Building): HouseModel {
  const boxes: { leaf: Leaf; x0: number; y0: number; x1: number; y1: number }[] = [], splits: HouseModel['splits'] = [], e = b.ext / 2
  const walk = (n: Node, x0: number, y0: number, x1: number, y1: number) => {
    if (isLeaf(n)) { boxes.push({ leaf: n, x0, y0, x1, y1 }); return }
    if (n.dir === 'x') { const m = Math.round(x0 + (x1 - x0) * n.at); splits.push({ id: n.id, dir: 'x', pos: m, from: y0, to: y1, lo: x0, hi: x1 }); walk(n.a, x0, y0, m, y1); walk(n.b, m, y0, x1, y1) }
    else { const m = Math.round(y0 + (y1 - y0) * n.at); splits.push({ id: n.id, dir: 'y', pos: m, from: x0, to: x1, lo: y0, hi: y1 }); walk(n.a, x0, y0, x1, m); walk(n.b, x0, m, x1, y1) }
  }
  walk(b.tree, b.x + e, b.y + e, b.x + b.w - e, b.y + b.h - e)
  const inside = boxes.filter((q) => q.leaf.room !== 'outdoor'), type = new Map(boxes.map((q) => [q.leaf.id, q.leaf.room]))
  // Walls: look at each side of every grid line, then join pieces that separate the same two rooms.
  const xs = [...new Set(boxes.flatMap((q) => [q.x0, q.x1]))].sort((a, c) => a - c), ys = [...new Set(boxes.flatMap((q) => [q.y0, q.y1]))].sort((a, c) => a - c)
  const at = (x: number, y: number) => inside.find((q) => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1)?.leaf.id ?? null
  const walls: Wall[] = []
  const add = (dir: 'x' | 'y', pos: number, u0: number, u1: number, one: string | null, two: string | null) => {
    if (one === two || openTo(type.get(one!), type.get(two!))) return
    const p = walls.at(-1), P = (u: number): Pt => (dir === 'x' ? [u, pos] : [pos, u])
    if (p && p.dir === dir && p.one === one && p.two === two && p.b[0] === P(u0)[0] && p.b[1] === P(u0)[1]) { p.b = P(u1); return }
    walls.push({ id: `w${walls.length + 1}`, a: P(u0), b: P(u1), dir, ext: !one || !two, t: !one || !two ? b.ext : b.int, one, two, out: one ? 1 : -1 })
  }
  for (const y of ys) for (let i = 1; i < xs.length; i++) { const m = (xs[i - 1] + xs[i]) / 2; add('x', y, xs[i - 1], xs[i], at(m, y - 1), at(m, y + 1)) }
  for (const x of xs) for (let i = 1; i < ys.length; i++) { const m = (ys[i - 1] + ys[i]) / 2; add('y', x, ys[i - 1], ys[i], at(x - 1, m), at(x + 1, m)) }
  const len = (w: Wall) => w.b[0] - w.a[0] + w.b[1] - w.a[1]
  const poly = (w: Wall) => { const h = w.t / 2, k = w.ext ? h : b.int / 2; return w.dir === 'x' ? rect(w.a[0] - k, w.a[1] - h, len(w) + 2 * k, w.t) : rect(w.a[0] - h, w.a[1] - k, w.t, len(w) + 2 * k) }
  const shell = walls.length ? union(walls.map(poly)) : []
  const footprint = inside.length ? union(union(inside.map((q) => rect(q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0))).flatMap((g) => offset(g.outer, e))) : []
  const rooms: Room[] = boxes.map((q) => ({ id: q.leaf.id, type: q.leaf.room, name: q.leaf.name, window: q.leaf.window, box: { x: q.x0, y: q.y0, w: q.x1 - q.x0, h: q.y1 - q.y0 }, area: regionArea(difference([rect(q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0)], walls.map(poly))) / 1e6 }))
  const byId = new Map(rooms.map((r) => [r.id, r]))

  // Doors: cheapest way in from the front, avoiding walking through bedrooms and wet rooms.
  const openings: Opening[] = [], link = new Map<string, { to: string; wall: Wall | null }[]>()
  const join = (a: string, c: string, wall: Wall | null) => { for (const [s, t] of [[a, c], [c, a]]) link.set(s, [...(link.get(s) || []), { to: t, wall }]) }
  for (const w of walls) if (!w.ext && len(w) >= 1000) join(w.one!, w.two!, w)
  for (const p of inside) for (const q of inside) if (p.leaf.id < q.leaf.id && openTo(p.leaf.room, q.leaf.room)) { const ox = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), oy = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0); if ((ox === 0 && oy > 0) || (oy === 0 && ox > 0)) join(p.leaf.id, q.leaf.id, null) }
  const frontOut = b.front === 'south' ? -1 : 1, extOf = (id: string) => walls.filter((w) => w.ext && (w.one === id || w.two === id)).sort((a, c) => len(c) - len(a))
  const start = ['entry', 'hall', 'living', 'kitchen', 'dining'].map((t) => rooms.find((r) => r.type === t && extOf(r.id).some((w) => len(w) >= 1100))).find(Boolean) ?? rooms.find((r) => r.type !== 'outdoor' && extOf(r.id).length)
  const cost = new Map<string, number>(), from = new Map<string, { id: string; wall: Wall | null }>(), done = new Set<string>()
  if (start) cost.set(start.id, 0)
  const step = (t: RoomType) => (t === 'hall' || t === 'entry' ? 1 : OPEN.includes(t) ? 3 : t === 'laundry' ? 25 : t === 'garage' ? 40 : 60)
  for (;;) { const id = [...cost].filter(([k]) => !done.has(k)).sort((a, c) => a[1] - c[1])[0]?.[0]; if (!id) break; done.add(id); for (const l of link.get(id) || []) { const v = cost.get(id)! + (l.wall ? step(type.get(id)!) : 0.1); if (v < (cost.get(l.to) ?? Infinity)) { cost.set(l.to, v); from.set(l.to, { id, wall: l.wall }) } } }
  for (const r of rooms) if (r.type === 'ensuite') { const m = (link.get(r.id) || []).filter((l) => l.wall && ['master', 'bed'].includes(type.get(l.to)!)).sort((a, c) => +(type.get(c.to) === 'master') - +(type.get(a.to) === 'master'))[0]; if (m && cost.has(m.to)) from.set(r.id, { id: m.to, wall: m.wall }) }
  // One door into each open group is enough: keep the first one reached.
  const entered = new Set<string>(); for (const id of done) { const f = from.get(id); if (!f?.wall || !OPEN.includes(type.get(id)!)) continue; const seen = new Set([id]), todo = [id]; while (todo.length) for (const l of link.get(todo.pop()!) || []) if (!l.wall && !seen.has(l.to)) { seen.add(l.to); todo.push(l.to) } const k = [...seen].sort().join(); if (entered.has(k)) f.wall = null; entered.add(k) }
  const put = (w: Wall, o: Omit<Opening, 'id' | 'wall'>) => openings.push({ id: `o${openings.length + 1}`, wall: w.id, ...o })
  const free = (w: Wall) => !openings.some((o) => o.wall === w.id)
  for (const [id, f] of from) if (f.wall) put(f.wall, { kind: 'door', at: 150 + 410, w: 820, sill: 0, head: 2040, room: id, to: f.id })
  if (start) { const w = extOf(start.id).sort((a, c) => +(c.dir === 'x' && c.out === frontOut) - +(a.dir === 'x' && a.out === frontOut) || len(c) - len(a))[0]; if (w) put(w, { kind: 'entry', at: len(w) / 2, w: Math.min(920, len(w) - 200), sill: 0, head: 2040, room: start.id, to: null }) }
  for (const r of rooms) {
    const w = extOf(r.id)
    if (r.type === 'garage') { const g = w.filter(free).sort((a, c) => +(c.dir === 'x' && c.out === frontOut) - +(a.dir === 'x' && a.out === frontOut) || len(c) - len(a))[0]; if (g) put(g, { kind: 'garage', at: len(g) / 2, w: len(g) >= 5400 ? 4800 : Math.min(2400, len(g) - 400), sill: 0, head: 2200, room: r.id, to: null }); continue }
    if (r.type === 'living') { const g = w.filter((q) => free(q) && len(q) >= 2200).sort((a, c) => +(c.dir === 'x' && c.out !== frontOut) - +(a.dir === 'x' && a.out !== frontOut) || len(c) - len(a))[0]; if (g) put(g, { kind: 'slider', at: len(g) / 2, w: Math.min(3600, len(g) - 800), sill: 0, head: 2100, room: r.id, to: null }) }
    if (['hall', 'entry', 'outdoor', 'laundry'].includes(r.type) && r.window === undefined) continue
    const want = r.window ?? (r.type === 'bath' || r.type === 'ensuite' ? 600 : 1800), g = w.find((q) => free(q) && len(q) >= 1000)
    if (want > 0 && g) put(g, { kind: 'window', at: len(g) / 2, w: Math.min(want, len(g) - 500), sill: want <= 700 ? 1500 : 900, head: 2100, room: r.id, to: null })
  }
  const unreachable = start ? rooms.filter((r) => r.type !== 'outdoor' && !cost.has(r.id)).map((r) => r.name) : rooms.map((r) => r.name)

  // Concept services: simple starting positions for the trades to change.
  const points: Point[] = [], near = (p: Pt) => openings.some((o) => { const w = walls.find((q) => q.id === o.wall)!, c: Pt = w.dir === 'x' ? [w.a[0] + o.at, w.a[1]] : [w.a[0], w.a[1] + o.at]; return o.sill < 300 && Math.hypot(c[0] - p[0], c[1] - p[1]) < o.w / 2 + 250 })
  const OUT: Partial<Record<RoomType, number>> = { living: 4, kitchen: 4, dining: 2, master: 3, bed: 2, study: 3, garage: 2, laundry: 1, bath: 1, ensuite: 1, hall: 1 }
  for (const r of rooms) {
    if (r.type === 'outdoor') continue
    const { x, y, w, h } = r.box, n = Math.max(1, Math.ceil(r.area / 16)); for (let i = 0; i < n; i++) points.push({ type: 'light', at: w >= h ? [x + ((i + 0.5) * w) / n, y + h / 2] : [x + w / 2, y + ((i + 0.5) * h) / n], room: r.id })
    const m = 170, ring: Pt[] = []; for (const f of [0.25, 0.75, 0.5, 0.12, 0.88]) ring.push([x + m, y + f * h], [x + w - m, y + (1 - f) * h], [x + f * w, y + m], [x + (1 - f) * w, y + h - m])
    const solid = (p: Pt) => walls.some((q) => (q.one === r.id || q.two === r.id) && (q.dir === 'x' ? Math.abs(q.a[1] - p[1]) < 200 && p[0] > q.a[0] && p[0] < q.b[0] : Math.abs(q.a[0] - p[0]) < 200 && p[1] > q.a[1] && p[1] < q.b[1]))
    ring.filter((p) => solid(p) && !near(p)).slice(0, OUT[r.type] || 0).forEach((p) => points.push({ type: 'outlet', at: p, room: r.id }))
    const fx: Point['type'][] = r.type === 'kitchen' ? ['sink'] : r.type === 'laundry' ? ['trough'] : r.type === 'bath' || r.type === 'ensuite' ? ['wc', 'basin', 'shower'] : []
    const long = w >= h, d = openings.find((o) => o.room === r.id && o.kind === 'door'), dw = d && walls.find((q) => q.id === d.wall), hi = !!dw && (long ? dw.a[1] < y + h / 2 : dw.a[0] < x + w / 2)
    fx.forEach((t, i) => { const f = (i + 0.5) / fx.length; points.push({ type: t, at: long ? [x + f * w, hi ? y + h - 450 : y + 450] : [hi ? x + w - 450 : x + 450, y + f * h], room: r.id }) })
  }
  for (const o of openings) if (o.kind === 'door' || o.kind === 'entry') { const w = walls.find((q) => q.id === o.wall)!, r = byId.get(o.room)!, u = o.at + o.w / 2 + 180, v = (w.dir === 'x' ? r.box.y + r.box.h / 2 > w.a[1] : r.box.x + r.box.w / 2 > w.a[0]) ? 130 : -130; points.push({ type: 'switch', at: w.dir === 'x' ? [w.a[0] + u, w.a[1] + v] : [w.a[0] + v, w.a[1] + u], room: o.room }) }
  const br = rooms.find((r) => r.type === 'garage') ?? start; if (br) points.push({ type: 'board', at: [br.box.x + 200, br.box.y + br.box.h / 2 + 600], room: br.id })
  // Waste pipes: each fixture runs to one straight main, which leaves on the front side.
  const fix = points.filter((p) => ['wc', 'basin', 'shower', 'sink', 'trough'].includes(p.type)), drains: Pt[][] = []
  if (fix.length) { const ys2 = fix.map((p) => p.at[1]).sort((a, c) => a - c), y = ys2[ys2.length >> 1], fx = fix.map((p) => p.at[0]), x0 = Math.min(...fx), x1 = Math.max(...fx), leave = b.x + b.w - x1 < x0 - b.x ? b.x + b.w + 1000 : b.x - 1000; drains.push([[leave < x0 ? x1 : x0, y], [leave, y]]); for (const p of fix) if (p.at[1] !== y) drains.push([p.at, [p.at[0], y]]) }

  const wl = (x: boolean) => walls.filter((w) => w.ext === x).reduce((s, w) => s + len(w), 0) / 1000, oa = (f: (o: Opening) => boolean) => openings.filter(f).reduce((s, o) => s + (o.w * (o.head - o.sill)) / 1e6, 0), isExt = (o: Opening) => walls.find((w) => w.id === o.wall)!.ext
  const roofPlan = ((b.w + 900) * (b.h + 900)) / 1e6, cnt = (t: string) => points.filter((p) => p.type === t).length
  const q = { floor: regionArea(footprint) / 1e6, ext: (wl(true) * b.height) / 1000 - oa(isExt), int: (wl(false) * b.height) / 1000 - oa((o) => !isExt(o)), roof: b.roof === 'flat' ? roofPlan : roofPlan / Math.cos((b.pitch * Math.PI) / 180), doors: openings.filter((o) => o.kind === 'door' || o.kind === 'entry').length, big: openings.filter((o) => o.kind === 'slider' || o.kind === 'garage').length, windows: oa((o) => o.kind === 'window'), light: cnt('light'), outlet: cnt('outlet'), switch: cnt('switch'), fixtures: fix.length, waste: drains.reduce((s, d) => s + Math.abs(d[0][0] - d[1][0]) + Math.abs(d[0][1] - d[1][1]), 0) / 1000 }
  return { rooms, walls, openings, splits, shell, footprint, points, drains, unreachable, q }
}

export interface Brief { width?: number; depth?: number; rooms: { type: RoomType; area?: number; name?: string }[]; yard?: 'north' | 'south' | 'east' | 'west' }
export interface Plan { w: number; h: number; front: 'north' | 'south'; tree: Node; score: number; why: string }
/** Tries many arrangements of living zone, hall and rooms either side. Every arrangement can be walked through. */
export function planHouse(brief: Brief): Plan[] {
  const want = brief.rooms.filter((r) => ROOMS[r.type] && !['hall', 'entry', 'outdoor'].includes(r.type)).slice(0, 14).map((r) => ({ type: r.type, area: r.area && r.area > 1 ? r.area : ROOMS[r.type].area, name: r.name || '' }))
  if (!want.length) return []
  const count = new Map<string, number>(), many = (t: string) => want.filter((r) => r.type === t).length > 1
  for (const r of want) { const n = (count.get(r.type) || 0) + 1; count.set(r.type, n); r.name ||= ROOMS[r.type].name + (many(r.type) ? ` ${n}` : '') }
  const pub = want.filter((r) => OPEN.includes(r.type)), gar = want.filter((r) => r.type === 'garage').slice(0, 1), rest = want.filter((r) => !OPEN.includes(r.type) && r.type !== 'garage')
  const behind = gar.length ? rest.filter((r) => r.type === 'laundry').slice(0, 1) : [], priv = rest.filter((r) => !behind.includes(r)), FRONT: Record<string, number> = { living: 0, dining: 1, kitchen: 2 }
  const sum = (a: { area: number }[]) => a.reduce((s, r) => s + r.area, 0), HALL = 1300, total = sum(want) * 1.08 + (priv.length ? 14 : 0) + (gar.length ? 6 : 0)
  const front = brief.yard === 'south' ? 'north' : 'south', yardUp = front === 'south', ends = brief.yard === 'east' ? [false] : brief.yard === 'west' ? [true] : [false, true]
  const minOf = (t: string) => ROOMS[t as RoomType].min + (OPEN.includes(t as RoomType) ? 0 : 180), ord: string[] = ['master', 'ensuite', 'bath', 'bed', 'study', 'laundry', 'entry'], out: Plan[] = []
  let id = 0; const L = (r: { type: RoomType; name: string }): Leaf => ({ id: `r${++id}`, room: r.type, name: r.name })
  const stack = (dir: 'x' | 'y', parts: { n: Node; s: number }[]): Node => parts.length === 1 ? parts[0].n : { id: `s${++id}`, dir, at: parts[0].s / parts.reduce((s, p) => s + p.s, 0), a: parts[0].n, b: stack(dir, parts.slice(1)) }
  /** Shares a length by area, but never gives a room less than its working width while another has some to spare. */
  const share = (len: number, r: { area: number; min: number }[]) => { let s = r.map((q) => (len * q.area) / r.reduce((t, z) => t + z.area, 0)); for (let k = 0; k < 6; k++) { const need = s.reduce((t, v, i) => t + Math.max(0, r[i].min - v), 0), spare = s.reduce((t, v, i) => t + Math.max(0, v - r[i].min), 0); if (need < 1 || spare < 1) break; const f = Math.min(1, need / spare), g = Math.min(1, spare / need); s = s.map((v, i) => (v < r[i].min ? v + (r[i].min - v) * g : v - (v - r[i].min) * f)) } return s }
  const areaGoal = total * 1e6, depths = brief.depth ? [brief.depth] : brief.width ? [Math.round(areaGoal / brief.width / 100) * 100] : [0.42, 0.48, 0.55, 0.62, 0.7].map((k) => Math.round(Math.max(6500, Math.min(12500, Math.sqrt(areaGoal * k))) / 100) * 100)
  for (const h of new Set(depths)) for (const flip of ends) for (let mask = 0; mask < 1 << priv.length; mask++) {
    const w = brief.width || Math.round(areaGoal / h / 100) * 100, gw = gar.length ? Math.max(3300, Math.min(6200, (gar[0].area / 6) * 1000)) : 0, left = w - gw, short = h - (priv.length ? HALL : 0)
    if (left < 2500 || (!priv.length && mask)) break
    const privNeed = priv.length ? ((sum(priv) + 5) * 1e6) / short : 0, pubNeed = pub.length ? (sum(pub) * 1e6) / h : 0, pw = priv.length ? (pub.length ? (left * privNeed) / (privNeed + pubNeed) : left) : 0, lw = left - pw
    id = 0; const A = priv.filter((_, i) => mask & (1 << i)), B: { type: string; area: number; name: string }[] = priv.filter((_, i) => !(mask & (1 << i))); if (priv.length && !A.length) continue
    const has = (l: any[], t: string) => l.some((r) => r.type === t); if (has(A, 'ensuite') !== has(A, 'master') && has(priv, 'master') && has(priv, 'ensuite')) continue
    let sc = 0; if (priv.length) B.push({ type: 'entry', name: 'Entry', area: 5 })
    const bandA = Math.max(2800, Math.min(short - 2800, (short * sum(A)) / (sum(A) + sum(B) || 1))), bandB = short - bandA
    const size = (r: any, x: number, y: number) => { const real = (x * y) / 1e6, m = Math.min(x, y), least = minOf(r.type); sc += 2.5 * ((real - r.area) / r.area) ** 2 + 1.5 * Math.max(0, Math.max(x, y) / m - 1.7) + (m < least - 1 ? 4 + (least - m) / 100 : 0) }
    // Rooms along one side of the hall. An ensuite can sit behind a bathroom or laundry, because its door is from the bedroom.
    const band = (list: any[], d: number, hallBelow: boolean) => {
      const rooms = [...list].sort((a, c) => ord.indexOf(a.type) - ord.indexOf(c.type)), en = rooms.find((r) => r.type === 'ensuite'), mate = en && rooms.find((r) => r.type === 'bath') || (en && rooms.find((r) => r.type === 'laundry')), cols: any[][] = []
      for (const r of rooms) { if (mate && r === en) cols.push([mate, en]); else if (!(mate && r === mate)) cols.push([r]) }
      let p = cols.map((c) => ({ c, s: 0 })); share(pw, cols.map((c) => ({ area: sum(c), min: Math.max(...c.map((r) => minOf(r.type))) }))).forEach((v, i) => (p[i].s = v))
      p.forEach(({ c, s }) => { const t = sum(c); c.forEach((r) => size(r, s, (d * r.area) / t)) }); if (flip) p = p.reverse()
      return stack('x', p.map(({ c, s }) => ({ s, n: stack('y', (hallBelow ? c : [...c].reverse()).map((r) => ({ n: L(r), s: r.area }))) })))
    }
    const zones: { n: Node; s: number }[] = []
    if (gar.length) {
      const back = h - Math.min(h, 6200), gd = back > 1700 ? 6200 : h; size(gar[0], gw, gd); const g = { n: L(gar[0]), s: gd }, out2 = { type: 'outdoor' as RoomType, name: 'Outdoor' }; if (gd === h) sc += (h - 6200) / 400
      let strip: Node | null = null; if (back > 1700) { if (!behind.length) strip = L(out2); else { const lx = Math.max(minOf('laundry'), Math.min(gw, (8 * 1e6) / back)); size(behind[0], lx, back); const a = [{ n: L(out2), s: gw - lx }, { n: L(behind[0]), s: lx }]; strip = gw - lx < 1200 ? L(behind[0]) : stack('x', flip ? a.reverse() : a) } } else if (behind.length) continue
      const p = strip ? [g, { n: strip, s: back }] : [g]; zones.push({ n: stack('y', yardUp ? p : p.reverse()), s: gw })
    }
    if (priv.length) { const a = { n: band(A, bandA, yardUp), s: bandA }, hall = { n: L({ type: 'hall', name: 'Hall' }), s: HALL }, c = { n: band(B, bandB, !yardUp), s: bandB }; zones.push({ n: stack('y', yardUp ? [c, hall, a] : [a, hall, c]), s: pw }) }
    if (pub.length) { const p = [...pub].sort((a, c) => FRONT[a.type] - FRONT[c.type]), s = share(h - 240, p.map((r) => ({ area: r.area, min: minOf(r.type) }))); p.forEach((r, i) => size(r, lw, s[i])); const q = p.map((r, i) => ({ n: L(r), s: s[i] })); zones.push({ n: stack('y', yardUp ? q.reverse() : q), s: lw }) }
    out.push({ w, h, front, tree: stack('x', flip ? zones.reverse() : zones), score: sc + (flip ? 0.01 : 0), why: '' })
  }
  out.sort((a, c) => a.score - c.score)
  // Three options that differ in shape or arrangement. Swapping two bedrooms does not count as different.
  const key = (p: Plan) => { const t = leaves(p.tree).map((l) => l.room), m = [...t].reverse(); return p.h + t.join('|') + (m[0] === t[0]) }, order = (p: Plan) => leaves(p.tree).map((l) => l.room).join('|'), pick: Plan[] = []
  for (const strict of [true, false]) for (const p of out) { if (pick.length === 3) break; if (pick.includes(p) || pick.some((q) => (strict ? q.h === p.h && (q.tree as Split).a.id === (p.tree as Split).a.id && order(q) === order(p) || Math.abs(q.h - p.h) < 500 && isLeaf(leaves(q.tree)[0]) && leaves(q.tree)[0].room === leaves(p.tree)[0].room : key(q) === key(p)))) continue
    const m = house(place(p, 0, 0)); if (m.unreachable.length) continue; const small = m.rooms.filter((r) => r.type !== 'outdoor' && Math.min(r.box.w, r.box.h) < minOf(r.type) - 50).map((r) => r.name)
    p.why = `${num1(p.w / 1000)} x ${num1(p.h / 1000)} m, ${num1(m.q.floor)} m² floor. ` + (small.length ? `Tight: ${small.join(', ')}.` : 'All rooms meet the target widths.'); pick.push(p) }
  return pick.sort((a, c) => a.score - c.score)
}
const num1 = (v: number) => v.toFixed(1)
export const place = (p: Plan, x: number, y: number): Building => ({ x, y, w: p.w, h: p.h, ext: 240, int: 90, height: 2700, roof: 'gable', pitch: 22.5, floor: 0, front: p.front, tree: p.tree })
export const find = (n: Node, id: string): Node | null => (n.id === id ? n : isLeaf(n) ? null : find(n.a, id) || find(n.b, id))
export const parentOf = (n: Node, id: string): Split | null => (isLeaf(n) ? null : n.a.id === id || n.b.id === id ? n : parentOf(n.a, id) || parentOf(n.b, id))
export const newId = (n: Node, p: string) => { const s = new Set<string>(); const w = (q: Node) => { s.add(q.id); if (!isLeaf(q)) { w(q.a); w(q.b) } }; w(n); let i = 1; while (s.has(p + i)) i++; return p + i }
/** Roof shape as flat pieces: points are x, y (mm on plan) and height above the wall top (mm). */
export function roofFaces(b: Building): [number, number, number][][] {
  const o = 450, x0 = b.x - o, y0 = b.y - o, x1 = b.x + b.w + o, y1 = b.y + b.h + o, t = Math.tan((b.pitch * Math.PI) / 180), along = b.w >= b.h, s = along ? y1 - y0 : x1 - x0, r = (s / 2) * t
  if (b.roof === 'flat') return [[[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]]]
  if (b.roof === 'skillion') { const z = (y1 - y0) * t; return [b.front === 'south' ? [[x0, y0, z], [x1, y0, z], [x1, y1, 0], [x0, y1, 0]] : [[x0, y0, 0], [x1, y0, 0], [x1, y1, z], [x0, y1, z]]] }
  const c = s / 2, k = b.roof === 'hip' ? c : 0
  const A: [number, number, number] = along ? [x0 + k, y0 + c, r] : [x0 + c, y0 + k, r], B: [number, number, number] = along ? [x1 - k, y0 + c, r] : [x0 + c, y1 - k, r], c0: any = [x0, y0, 0], c1: any = [x1, y0, 0], c2: any = [x1, y1, 0], c3: any = [x0, y1, 0]
  return along ? [[c0, c1, B, A], [c2, c3, A, B], [c1, c2, B], [c3, c0, A]] : [[c1, c2, B, A], [c3, c0, A, B], [c0, c1, A], [c2, c3, B]]
}
export const houseBox = (b: Building) => bounds(rect(b.x, b.y, b.w, b.h))
/** Roof height above the wall top at a point, or null when the roof does not cover it. */
export function roofZ(b: Building, x: number, y: number) {
  const o = 450, dx = Math.min(x - b.x + o, b.x + b.w + o - x), dy = Math.min(y - b.y + o, b.y + b.h + o - y), t = Math.tan((b.pitch * Math.PI) / 180); if (dx < -1e-6 || dy < -1e-6) return null
  if (b.roof === 'flat') return 0; if (b.roof === 'skillion') return (b.front === 'south' ? b.y + b.h + o - y : y - b.y + o) * t
  return (b.roof === 'hip' ? Math.min(dx, dy) : b.w >= b.h ? dy : dx) * t
}

