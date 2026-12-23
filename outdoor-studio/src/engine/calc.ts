import { bounds, centroid, difference, dist, inPoly, inRegion, intersection, nearestOnPath, offset, pathLength, paths, perimeter, polyArea, type Pt, type Region, regionArea } from './geometry'
import { groundModel } from './ground'
import { house, type HouseModel } from './house'
import { ELEMENTS, type Item, layer, poolPolygon, type Project, props, ROUTES, SUBJECTS, type Subject, view } from './model'
import { type CutGroup, cutList, type Layout, layout, packCuts, type Placement } from './tiles'

export interface Row { key: string; group: string; item: string; net: number; order: number; unit: string; basis: string; dp: number }
export interface Check { level: 'fix' | 'check' | 'info'; text: string }
export interface Receiver { to: string; area: number; flow: number }
export interface Earth { cut: number; fill: number; outside: number; level: (p: Pt) => number }
export interface Pipe { item: Item; length: number; start: number; end: number; drop: number; pts3: [number, number, number][] }
export interface Result {
  extras: { id: string; name: string; res: Result }[]; total: { paving: number; tiles: number; order: number; narrow: number }
  earth: Earth | null; pipes: Pipe[]; clashes: { a: string; b: string; gap: number; at: Pt }[]; house: HouseModel | null
  pool: Pt[] | null; copingOuter: Pt[] | null; coping: Region[]; paving: Region[]
  area: { outline: number; pool: number; coping: number; paving: number; slab: number }
  copingInner: number; copingOuterLen: number
  layout: Layout; cuts: CutGroup[]; stock: Placement[][]; tilesNoReuse: number; tilesReuse: number; tilesOrder: number
  drop: (p: Pt) => number; downhill: (p: Pt) => Pt | null; maxDrop: number; screedAt: (p: Pt) => number
  screed: { min: number; max: number; mean: number; volume: number }
  rl: { high: number; low: number; slabHigh: number; slabLow: number; formationHigh: number; formationLow: number; total: number }
  receivers: Receiver[]; rows: Row[]; checks: Check[]
  cost: { lines: { key: string; material: number | null; labour: number | null }[]; subtotal: number; margin: number; gst: number; total: number; missing: number }
}
const m2 = (a: number) => a / 1e6, m3 = (v: number) => v / 1e9

function calcArea(p: Project, quick: boolean, home: HouseModel | null, minus: Pt[][] = [], extra = false): Result {
  const checks: Check[] = [], pool = extra ? null : poolPolygon(p)
  const outerRing = pool ? (p.coping.width > 0 ? offset(pool, p.coping.width) : [pool]).sort((a, b) => polyArea(b) - polyArea(a))[0] : null
  const solids = p.items.filter((i) => ELEMENTS[i.type].kind === 'area').map((i) => i.pts).concat(home ? home.footprint.map((g) => g.outer) : [], minus)
  const coping = pool && outerRing ? difference(paths(intersection([outerRing], [p.outline])), [pool]) : []
  const paving = difference([p.outline], [...(outerRing ? [outerRing] : []), ...solids])
  const b = bounds(p.outline), origin: Pt = [b.x0, b.y0]
  const lay = layout(paving, origin, p.tile), cuts = cutList(lay)
  const stock = packCuts(lay.pieces, p.tile.w, p.tile.h, p.tile.kerf, p.tile.turnOffcuts)
  stock.forEach((s, i) => s.forEach((q) => (q.piece.tileNo = lay.full + i + 1)))
  const tilesNoReuse = lay.pieces.length, tilesReuse = lay.full + stock.length, tilesOrder = Math.ceil(tilesReuse * (1 + p.tile.breakage / 100) - 1e-9)

  // Levels. drop = mm below the highest finished level.
  const L = p.levels, mode = L.mode === 'away' && !outerRing ? 'flat' : L.mode
  const a = (L.direction * Math.PI) / 180, dir: Pt = [Math.cos(a), Math.sin(a)]
  const surface = [...paths(paving).flat(), ...paths(coping).flat()]
  const top = Math.min(...surface.map((q) => q[0] * dir[0] + q[1] * dir[1]))
  const drop = (q: Pt) => mode === 'flat' ? 0 : mode === 'plane' ? (q[0] * dir[0] + q[1] * dir[1] - top) / L.ratio : inPoly(q, outerRing!) ? 0 : nearestOnPath(q, outerRing!).d / L.ratio
  const downhill = (q: Pt): Pt | null => {
    if (mode === 'flat') return null
    if (mode === 'plane') return dir
    const n = nearestOnPath(q, outerRing!); return n.d < 1e-6 ? null : [(q[0] - n.q[0]) / n.d, (q[1] - n.q[1]) / n.d]
  }
  const maxDrop = surface.length ? Math.max(0, ...surface.map(drop)) : 0
  const meanDrop = (r: Region[]) => {
    if (!r.length || mode === 'flat') return 0
    if (mode === 'plane') return drop(centroid(r)) // exact: the surface is a plane
    const q = bounds(paths(r).flat()), s = Math.max(50, Math.sqrt((q.w * q.h) / 9000)); let t = 0, n = 0
    for (let x = q.x0 + s / 2; x < q.x1; x += s) for (let y = q.y0 + s / 2; y < q.y1; y += s) if (inRegion([x, y], r)) { t += drop([x, y]); n++ }
    return n ? t / n : 0
  }
  const T = Object.fromEntries(p.layers.map((l) => [l.id, l.thickness])) as Record<string, number>
  const A = { outline: polyArea(p.outline), pool: pool ? polyArea(pool) : 0, coping: regionArea(coping), paving: regionArea(paving), slab: 0 }
  const under = L.slabUnderCoping ? A.coping : 0
  A.slab = A.paving + under
  const flatSlab = L.slab === 'flat'
  const screedAt = (q: Pt) => T.screed + (flatSlab ? maxDrop - drop(q) : 0)
  const mPave = meanDrop(paving), mCope = meanDrop(coping)
  const screedVol = A.paving * (T.screed + (flatSlab ? maxDrop - mPave : 0)) + under * (T.screed + (flatSlab ? maxDrop - mCope : 0))
  const screed = { min: T.screed, max: T.screed + (flatSlab ? maxDrop : 0), mean: A.slab ? screedVol / A.slab : 0, volume: m3(screedVol) }
  const hi = L.finished, lo = hi - maxDrop / 1000, t3 = (T.tile + T.adhesive + T.screed) / 1000, sb = (T.slab + T.base) / 1000
  const slabLow = lo - t3, slabHigh = flatSlab ? slabLow : hi - t3
  const rl = { high: hi, low: lo, slabHigh, slabLow, formationHigh: slabHigh - sb, formationLow: slabLow - sb, total: T.tile + T.adhesive + T.screed + T.slab + T.base }

  // Where water goes: follow the fall from evenly spaced points until something catches it.
  const drains = p.items.filter((i) => i.type === 'drain'), areas = [...p.items.filter((i) => ELEMENTS[i.type].kind === 'area' && i.type !== 'post'), ...(home ? home.footprint.map((g) => ({ id: 'home', type: 'house' as const, pts: g.outer })) : [])] // water runs around posts
  const got = new Map<string, number>()
  if (!quick && mode !== 'flat' && A.paving > 0) {
    const s = Math.max(60, Math.sqrt(A.paving / 5000)), st = 60; let n = 0
    for (let x = b.x0 + s / 2; x < b.x1; x += s) for (let y = b.y0 + s / 2; y < b.y1; y += s) {
      let q: Pt = [x, y]
      if (!inRegion(q, paving)) continue
      n++
      let to = 'Edge of paving'
      const d0 = downhill(q)
      for (let k = 0; k < 2000; k++) {
        if (drains.some((d) => nearestOnPath(q, d.pts, false).d <= st)) { to = 'Channel drain'; break }
        const d = downhill(q) || d0; if (!d) break
        q = [q[0] + d[0] * st, q[1] + d[1] * st]
        const hit = areas.find((i) => inPoly(q, i.pts))
        if (hit) { to = ELEMENTS[hit.type].name; break }
        if (outerRing && inPoly(q, outerRing)) { to = 'Pool'; break }
        if (!inPoly(q, p.outline)) { const near = areas.find((i) => nearestOnPath(q, i.pts).d <= st * 1.5); if (near) to = ELEMENTS[near.type].name; break }
      }
      got.set(to, (got.get(to) || 0) + 1)
    }
    for (const [k, v] of got) got.set(k, (v / n) * m2(A.paving))
  }
  const receivers = [...got].map(([to, area]) => ({ to, area, flow: (p.factors.rain * area) / 3600 })).filter((x) => x.area >= 0.05).sort((x, y) => y.area - x.area)

  // Quantities
  const copingInner = pool ? perimeter(pool) : 0, copingOuterLen = outerRing ? perimeter(outerRing) : 0
  const rows: Row[] = [], w = (id: any) => 1 + layer(p, id).waste / 100
  const add = (key: string, group: string, item: string, net: number, order: number, unit: string, basis: string, dp = 2) => { if (net > 1e-9) rows.push({ key, group, item, net, order, unit, basis, dp }) }
  const formation = (q: Pt) => (flatSlab ? rl.formationLow : hi - drop(q) / 1000 - rl.total / 1000), G = groundModel(p.spots, L.ground), under2 = [...paving, ...(under ? coping : [])]
  let earth: Earth | null = null
  if (G && A.slab > 0) { // sampled on an even grid, then scaled to the exact area
    const q = bounds(paths(under2).flat()), s2 = Math.max(20, Math.sqrt((q.w * q.h) / (quick ? 1500 : 14000))), sx = q.w / Math.ceil(q.w / s2), sy = q.h / Math.ceil(q.h / s2); let n = 0, cut = 0, fill = 0, outside = 0
    for (let x = q.x0 + sx / 2; x < q.x1; x += sx) for (let y = q.y0 + sy / 2; y < q.y1; y += sy) if (inRegion([x, y], under2)) { const g = G.at([x, y]), d = g.z - formation([x, y]); n++; if (!g.inside) outside++; if (d > 0) cut += d; else fill -= d }
    earth = { cut: n ? (cut / n) * m2(A.slab) : 0, fill: n ? (fill / n) * m2(A.slab) : 0, outside: n ? outside / n : 0, level: (z) => G.at(z).z }
  }
  add('excavation', 'Groundworks', 'Excavation under slab', earth?.cut ?? 0, (earth?.cut ?? 0) * p.factors.bulking, 'm³', `Order figure is loose volume at ${p.factors.bulking} bulking. Pool hole and house not included`)
  add('fill', 'Groundworks', 'Fill under road base', earth?.fill ?? 0, (earth?.fill ?? 0) * p.factors.baseLoose, 'm³', `Order figure is loose at ${p.factors.baseLoose}. Fill type and compaction by engineer`)
  add('base', 'Groundworks', layer(p, 'base').name, m3(A.slab * T.base), m3(A.slab * T.base) * p.factors.baseLoose * w('base'), 'm³', `Order figure is loose at ${p.factors.baseLoose} compaction factor, plus ${layer(p, 'base').waste}% waste`)
  add('slab', 'Concrete', layer(p, 'slab').name, m3(A.slab * T.slab), m3(A.slab * T.slab) * w('slab'), 'm³', `${L.slabUnderCoping ? 'Paving plus coping' : 'Paving only'} at ${T.slab} mm, plus ${layer(p, 'slab').waste}% waste`)
  add('screed', 'Paving', 'Screed', screed.volume, screed.volume * w('screed'), 'm³', `${Math.round(screed.min)} to ${Math.round(screed.max)} mm, average ${Math.round(screed.mean)} mm, plus ${layer(p, 'screed').waste}% waste`)
  add('adhesive', 'Paving', 'Adhesive', m3(A.slab * T.adhesive), m3(A.slab * T.adhesive) * w('adhesive'), 'm³', `${T.adhesive} mm bed, plus ${layer(p, 'adhesive').waste}% waste`, 3)
  add('paving', 'Paving', `${p.tile.name} ${p.tile.w} x ${p.tile.h}`, m2(A.paving), (tilesOrder * p.tile.w * p.tile.h) / 1e6, 'm²', `${tilesOrder} tiles: ${tilesReuse} with offcuts reused, plus ${p.tile.breakage}% breakage`)
  add('grout', 'Paving', 'Grout', m3(Math.max(0, A.paving - lay.area) * T.tile), m3(Math.max(0, A.paving - lay.area) * T.tile) * 1.1, 'm³', 'Joint area x tile thickness, plus 10%. Coping joints not included', 3)
  add('coping', 'Paving', `Coping ${p.coping.width} mm wide`, copingInner / 1000, copingOuterLen / 1000, 'LM', 'Net is the pool edge. Order figure is the longer outside edge')
  if (!extra) {
    const of = (t: string) => p.items.filter((i) => i.type === t), run = (t: string) => of(t).reduce((s2, i) => s2 + pathLength(i.pts), 0) / 1000
    for (const t of ['deck', 'garden', 'steps'] as const) { const n = m2(of(t).reduce((s2, i) => s2 + polyArea(i.pts), 0)); add(t, 'Other works', ELEMENTS[t].name, n, n, 'm²', t === 'steps' ? `Plan area, ${of(t).reduce((s2, i) => s2 + props(i).risers, 0)} risers in total` : 'Area as drawn') }
    { const n = of('wall').reduce((s2, i) => s2 + m2(pathLength(i.pts) * props(i).height), 0); add('wall', 'Other works', 'Retaining wall face', n, n, 'm²', `${run('wall').toFixed(1)} LM x height. Footing and drainage not included`) }
    add('fence', 'Other works', 'Fence', run('fence'), run('fence'), 'LM', 'Length as drawn on plan')
    add('post', 'Other works', ELEMENTS.post.name, of('post').length, of('post').length, 'no.', 'Count of openings cut in the paving', 0)
    for (const t of ['drain', 'power', 'water', 'storm', 'sewer'] as const) add(t, 'Services (concept)', ELEMENTS[t].name, run(t), run(t), 'LM', 'Length as drawn on plan')
    for (const t of ['pit', 'light', 'outlet', 'tap'] as const) add(t, 'Services (concept)', ELEMENTS[t].name, of(t).length, of(t).length, 'no.', 'Count', 0)
    if (home) { const q = home.q, g = 'House (concept)'
      add('h-floor', g, 'Floor area', q.floor, q.floor, 'm²', 'To the outside of the walls. Slab not designed'); add('h-ext', g, 'Outside walls', q.ext, q.ext, 'm²', 'Wall centreline x height, openings taken out'); add('h-int', g, 'Inside walls', q.int, q.int, 'm²', 'One face, openings taken out'); add('h-roof', g, 'Roof', q.roof, q.roof, 'm²', 'Sloping area with 450 mm eaves')
      add('h-doors', g, 'Doors', q.doors, q.doors, 'no.', 'Inside and entry doors', 0); add('h-big', g, 'Sliding and garage doors', q.big, q.big, 'no.', 'Count', 0); add('h-windows', g, 'Windows', q.windows, q.windows, 'm²', 'Opening area')
      for (const [k, n] of [['light', 'House lights'], ['outlet', 'House power points'], ['switch', 'House switches'], ['fixtures', 'Plumbing fixtures']]) add('h-' + k, g, n, q[k], q[k], 'no.', 'Starting layout for the trades to change', 0)
      add('h-waste', g, 'Waste pipe', q.waste, q.waste, 'LM', 'Straight concept runs to 1 m outside the house') }
  }

  // Cost: material on the order quantity, labour on the net quantity.
  const cost = costs(p, rows)

  // Buried routes: level of the pipe centre at each point, then the smallest gap between different services.
  const top2 = (q: Pt) => (inPoly(q, p.outline) || !G ? hi - drop(q) / 1000 : G.at(q).z)
  const pipes: Pipe[] = extra ? [] : p.items.filter((i) => ROUTES[i.type]).map((i) => { const o = props(i), start = top2(i.pts[0]) - o.depth / 1000; let run2 = 0; const pts3 = i.pts.map((q, k) => { if (k) run2 += dist(i.pts[k - 1], q); return [q[0], q[1], start - (o.fall ? run2 / o.fall / 1000 : 0)] as [number, number, number] }); return { item: i, length: run2 / 1000, start, end: pts3.at(-1)![2], drop: o.fall ? run2 / o.fall : 0, pts3 } })
  const clashes: Result['clashes'] = []
  pipes.forEach((a2, i) => pipes.slice(i + 1).forEach((b2) => { if (a2.item.type === b2.item.type) return; let best = { d: Infinity, at: [0, 0] as Pt }; for (let m = 1; m < a2.pts3.length; m++) for (let n = 1; n < b2.pts3.length; n++) { const d = gap3(a2.pts3[m - 1], a2.pts3[m], b2.pts3[n - 1], b2.pts3[n]); if (d.d < best.d) best = d } const gap = best.d - (props(a2.item).dia + props(b2.item).dia) / 2; if (gap < p.factors.clearance) clashes.push({ a: a2.item.id, b: b2.item.id, gap, at: best.at }) }))

  // Checks
  const fix = (text: string) => checks.push({ level: 'fix', text }), chk = (text: string) => checks.push({ level: 'check', text })
  if (outerRing && regionArea(difference([outerRing], [p.outline])) > 100) fix('Part of the coping falls outside the paved area. Move the pool or enlarge the area.')
  if (outerRing && p.items.some((i) => ELEMENTS[i.type].kind === 'area' && regionArea(intersection([outerRing], [i.pts])) > 100)) fix('A garden bed, deck, house or post overlaps the pool or its coping.')
  const house = receivers.find((r) => r.to === 'House'); if (house && house.area > 0.2) fix(`${house.area.toFixed(1)} m² of paving drains towards the house with no drain in between.`)
  const toPool = receivers.find((r) => r.to === 'Pool'); if (toPool && toPool.area > 0.2) fix(`${toPool.area.toFixed(1)} m² of paving drains into the pool.`)
  if (mode === 'flat') fix(p.levels.mode === 'away' ? 'There is no pool to fall away from, so the paving is flat. Choose a fall direction.' : 'The paving has no fall, so water will pond.')
  if (screed.max > L.maxScreed) fix(`Screed reaches ${Math.round(screed.max)} mm, over your ${L.maxScreed} mm limit. Slope the slab or shorten the fall.`)
  { const n = lay.pieces.filter((q) => q.holes.length).length; if (n) chk(`${n} tile${n > 1 ? 's have' : ' has'} an opening fully inside. If the post is already fixed, the tile must be split to go around it. Move the joint or cut it in two on site.`) }
  if (lay.narrow) chk(`${lay.narrow} cut piece${lay.narrow > 1 ? 's are' : ' is'} narrower than ${p.tile.minCut} mm. Try "Find best start".`)
  for (const [t, name] of [['outlet', 'power point'], ['light', 'light']] as const) { const d = pool ? p.items.filter((i) => i.type === t).map((i) => inPoly(i.pts[0], pool) ? 0 : nearestOnPath(i.pts[0], pool).d) : []; if (d.length) chk(`Nearest ${name} is ${(Math.min(...d) / 1000).toFixed(2)} m from the pool edge. A licensed electrician must confirm pool zones.`) }
  if (drains.some((d) => !d.pts.every((q) => inPoly(q, p.outline) || nearestOnPath(q, p.outline).d < 60))) chk('A channel drain runs outside the paved area.')
  for (const c of clashes) fix(`${name(p, c.a)} and ${name(p, c.b)} are ${c.gap < 0 ? 'in the same place' : `only ${Math.round(c.gap)} mm apart`}. Your clearance is set to ${p.factors.clearance} mm.`)
  if (earth && earth.outside > 0.02) chk(`${Math.round(earth.outside * 100)}% of the paving is outside your ground levels, so cut and fill there is a guess. Add levels around the edge.`)
  if (home) {
    if (home.unreachable.length) fix(`No door can reach: ${home.unreachable.join(', ')}.`)
    const dark = home.rooms.filter((q) => ['living', 'kitchen', 'dining', 'master', 'bed', 'study'].includes(q.type) && !home.openings.some((o) => o.room === q.id && o.kind !== 'door') && !(['kitchen', 'dining'].includes(q.type))).map((q) => q.name); if (dark.length) fix(`No window or outside wall: ${dark.join(', ')}.`)
    if (pool && home.footprint.some((g) => regionArea(intersection([g.outer], [outerRing!])) > 100)) fix('The house overlaps the pool or its coping.')
    checks.push({ level: 'info', text: 'House layout is a concept. Structure, energy, fire, ventilation and planning rules are not checked.' })
  }
  const assumed = (Object.keys(SUBJECTS) as Subject[]).filter((k) => p.status[k] === 'assumed' && (pool || (k !== 'pool' && k !== 'coping')))
  if (assumed.length) checks.push({ level: 'info', text: `Not measured yet: ${assumed.map((k) => SUBJECTS[k].toLowerCase()).join(', ')}.` })
  if (pool) checks.push({ level: 'info', text: 'Pool fencing and barrier rules are not checked.' })
  return { extras: [], total: { paving: m2(A.paving), tiles: tilesReuse, order: tilesOrder, narrow: lay.narrow }, earth, pipes, clashes, house: home, pool, copingOuter: outerRing, coping, paving, area: { outline: m2(A.outline), pool: m2(A.pool), coping: m2(A.coping), paving: m2(A.paving), slab: m2(A.slab) }, copingInner: copingInner / 1000, copingOuterLen: copingOuterLen / 1000, layout: lay, cuts, stock, tilesNoReuse, tilesReuse, tilesOrder, drop, downhill, maxDrop, screedAt, screed, rl, receivers, rows, checks, cost }
}
function costs(p: Project, rows: Row[]): Result['cost'] {
  const lines = rows.map((r) => { const k = p.rates[r.key]; return { key: r.key, material: k?.material == null ? null : k.material * r.order, labour: k?.labour == null ? null : k.labour * r.net } })
  const subtotal = lines.reduce((s, l) => s + (l.material || 0) + (l.labour || 0), 0), margin = (subtotal * p.margin) / 100, gst = ((subtotal + margin) * p.gst) / 100
  const missing = lines.filter((l) => l.material === null && l.labour === null).length
  return { lines, subtotal, margin, gst, total: subtotal + margin + gst, missing }
}
const name = (p: Project, id: string) => { const i = p.items.find((q) => q.id === id)!; return `${ELEMENTS[i.type].name} (${id})` }
/** Shortest distance between two 3D segments. x and y in mm, z in m. */
export function gap3(a: number[], b: number[], c: number[], d: number[]): { d: number; at: Pt } {
  const v = (p: number[]) => [p[0], p[1], p[2] * 1000], A = v(a), B = v(b), C = v(c), D = v(d), sub = (p: number[], q: number[]) => p.map((x, i) => x - q[i]), dot = (p: number[], q: number[]) => p.reduce((s, x, i) => s + x * q[i], 0), cl = (x: number) => Math.max(0, Math.min(1, x))
  const u = sub(B, A), w = sub(D, C), r = sub(A, C), uu = dot(u, u), ww = dot(w, w), uw = dot(u, w), ur = dot(u, r), wr = dot(w, r), den = uu * ww - uw * uw
  let s = den > 1e-9 * uu * ww ? cl((uw * wr - ur * ww) / den) : 0, t = ww ? (uw * s + wr) / ww : 0
  if (t < 0) { t = 0; s = uu ? cl(-ur / uu) : 0 } else if (t > 1) { t = 1; s = uu ? cl((uw - ur) / uu) : 0 }
  const P = A.map((x, i) => x + u[i] * s), Q = C.map((x, i) => x + w[i] * t); return { d: Math.hypot(...sub(P, Q)), at: [P[0], P[1]] }
}
/** The whole project: the main area plus any extra areas, each cut back so nothing is counted twice. */
export function calc(p: Project, quick = false): Result {
  const home = p.building ? house(p.building) : null, main = calcArea(p, quick, home), taken: Pt[][] = [p.outline, ...(main.copingOuter ? [main.copingOuter] : [])]
  if (!p.areas.length) return main
  const rows = main.rows.map((r) => ({ ...r })), order2 = ['Groundworks', 'Concrete', 'Paving']
  for (const a of p.areas) {
    const v = view(p, a.id), res = calcArea(v, quick, home, [...taken], true); taken.push(a.outline); main.extras.push({ id: a.id, name: a.name, res })
    for (const r of res.rows) { if (!order2.includes(r.group)) continue
      const own = r.key === 'paving' ? { ...r, key: `paving:${a.id}`, item: `${a.name}: ${r.item}` } : null, same = own ? null : rows.find((q) => q.key === r.key)
      if (same) { same.net += r.net; same.order += r.order; if (!same.basis.endsWith('all areas')) same.basis = same.basis.split(',')[0] + ', all areas' } else { const at = rows.map((q) => q.group).lastIndexOf(r.group); rows.splice(at + 1, 0, own ?? { ...r }) } }
    main.checks.push(...res.checks.filter((c) => c.level !== 'info' && !/Nearest|house overlaps|No door|No window|channel drain/.test(c.text)).map((c) => ({ ...c, text: `${a.name}: ${c.text}` })))
    const t = res.total; main.total = { paving: main.total.paving + t.paving, tiles: main.total.tiles + t.tiles, order: main.total.order + t.order, narrow: main.total.narrow + t.narrow }
  }
  main.checks.sort((a, b) => ['fix', 'check', 'info'].indexOf(a.level) - ['fix', 'check', 'info'].indexOf(b.level))
  main.rows = rows; main.cost = costs(p, rows); return main
}
export { dist }
