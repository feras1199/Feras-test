import { bounds, centroid, difference, dist, inPoly, inRegion, intersection, nearestOnPath, offset, pathLength, paths, perimeter, polyArea, type Pt, type Region, regionArea } from './geometry'
import { ELEMENTS, layer, poolPolygon, type Project, SUBJECTS, type Subject } from './model'
import { type CutGroup, cutList, type Layout, layout, packCuts, type Placement } from './tiles'

export interface Row { key: string; group: string; item: string; net: number; order: number; unit: string; basis: string; dp: number }
export interface Check { level: 'fix' | 'check' | 'info'; text: string }
export interface Receiver { to: string; area: number; flow: number }
export interface Result {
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

export function calc(p: Project, quick = false): Result {
  const checks: Check[] = [], pool = poolPolygon(p)
  const outerRing = pool ? (p.coping.width > 0 ? offset(pool, p.coping.width) : [pool]).sort((a, b) => polyArea(b) - polyArea(a))[0] : null
  const solids = p.items.filter((i) => ELEMENTS[i.type].kind === 'area').map((i) => i.pts)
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
  const drains = p.items.filter((i) => i.type === 'drain'), areas = p.items.filter((i) => ELEMENTS[i.type].kind === 'area' && i.type !== 'post') // water runs around posts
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
  const exc = L.ground === null ? 0 : m2(A.slab) * Math.max(0, L.ground - (flatSlab ? rl.formationLow : hi - (A.slab ? (A.paving * mPave + under * mCope) / A.slab : 0) / 1000 - rl.total / 1000))
  add('excavation', 'Groundworks', 'Excavation under slab', exc, exc * p.factors.bulking, 'm³', `Order figure is loose volume at ${p.factors.bulking} bulking. Pool hole not included`)
  add('base', 'Groundworks', layer(p, 'base').name, m3(A.slab * T.base), m3(A.slab * T.base) * p.factors.baseLoose * w('base'), 'm³', `Order figure is loose at ${p.factors.baseLoose} compaction factor, plus ${layer(p, 'base').waste}% waste`)
  add('slab', 'Concrete', layer(p, 'slab').name, m3(A.slab * T.slab), m3(A.slab * T.slab) * w('slab'), 'm³', `${L.slabUnderCoping ? 'Paving plus coping' : 'Paving only'} at ${T.slab} mm, plus ${layer(p, 'slab').waste}% waste`)
  add('screed', 'Paving', 'Screed', screed.volume, screed.volume * w('screed'), 'm³', `${Math.round(screed.min)} to ${Math.round(screed.max)} mm, average ${Math.round(screed.mean)} mm, plus ${layer(p, 'screed').waste}% waste`)
  add('adhesive', 'Paving', 'Adhesive', m3(A.slab * T.adhesive), m3(A.slab * T.adhesive) * w('adhesive'), 'm³', `${T.adhesive} mm bed, plus ${layer(p, 'adhesive').waste}% waste`, 3)
  add('paving', 'Paving', `${p.tile.name} ${p.tile.w} x ${p.tile.h}`, m2(A.paving), (tilesOrder * p.tile.w * p.tile.h) / 1e6, 'm²', `${tilesOrder} tiles: ${tilesReuse} with offcuts reused, plus ${p.tile.breakage}% breakage`)
  add('grout', 'Paving', 'Grout', m3(Math.max(0, A.paving - lay.area) * T.tile), m3(Math.max(0, A.paving - lay.area) * T.tile) * 1.1, 'm³', 'Joint area x tile thickness, plus 10%. Coping joints not included', 3)
  add('coping', 'Paving', `Coping ${p.coping.width} mm wide`, copingInner / 1000, copingOuterLen / 1000, 'LM', 'Net is the pool edge. Order figure is the longer outside edge')
  for (const t of ['deck', 'garden'] as const) add(t, 'Other works', ELEMENTS[t].name, m2(regionArea(p.items.filter((i) => i.type === t).flatMap((i) => intersection([i.pts], [p.outline])))), m2(regionArea(p.items.filter((i) => i.type === t).flatMap((i) => intersection([i.pts], [p.outline])))), 'm²', 'Area inside the outline')
  for (const t of ['drain', 'power', 'water'] as const) { const n = p.items.filter((i) => i.type === t).reduce((s, i) => s + pathLength(i.pts), 0) / 1000; add(t, 'Services (concept)', ELEMENTS[t].name, n, n, 'LM', 'Length as drawn on plan') }
  add('post', 'Other works', ELEMENTS.post.name, p.items.filter((i) => i.type === 'post').length, p.items.filter((i) => i.type === 'post').length, 'no.', 'Count of openings cut in the paving', 0)
  for (const t of ['light', 'outlet', 'tap'] as const) { const n = p.items.filter((i) => i.type === t).length; add(t, 'Services (concept)', ELEMENTS[t].name, n, n, 'no.', 'Count', 0) }

  // Cost: material on the order quantity, labour on the net quantity.
  const lines = rows.map((r) => { const k = p.rates[r.key]; return { key: r.key, material: k?.material == null ? null : k.material * r.order, labour: k?.labour == null ? null : k.labour * r.net } })
  const subtotal = lines.reduce((s, l) => s + (l.material || 0) + (l.labour || 0), 0), margin = (subtotal * p.margin) / 100, gst = ((subtotal + margin) * p.gst) / 100
  const missing = lines.filter((l) => l.material === null && l.labour === null).length

  // Checks
  const fix = (text: string) => checks.push({ level: 'fix', text }), chk = (text: string) => checks.push({ level: 'check', text })
  if (outerRing && regionArea(difference([outerRing], [p.outline])) > 100) fix('Part of the coping falls outside the paved area. Move the pool or enlarge the area.')
  if (outerRing && p.items.some((i) => ELEMENTS[i.type].kind === 'area' && regionArea(intersection([outerRing], [i.pts])) > 100)) fix('A garden bed, deck, house or post overlaps the pool or its coping.')
  const house = receivers.find((r) => r.to === 'House'); if (house && house.area > 0.2) fix(`${house.area.toFixed(1)} m² of paving drains towards the house with no drain in between.`)
  const toPool = receivers.find((r) => r.to === 'Pool'); if (toPool && toPool.area > 0.2) fix(`${toPool.area.toFixed(1)} m² of paving drains into the pool.`)
  if (mode === 'flat') fix(p.levels.mode === 'away' ? 'There is no pool to fall away from, so the paving is flat. Choose a fall direction.' : 'The paving has no fall, so water will pond.')
  if (screed.max > L.maxScreed) fix(`Screed reaches ${Math.round(screed.max)} mm, over your ${L.maxScreed} mm limit. Slope the slab or shorten the fall.`)
  if (lay.narrow) chk(`${lay.narrow} cut piece${lay.narrow > 1 ? 's are' : ' is'} narrower than ${p.tile.minCut} mm. Try "Find best start".`)
  for (const [t, name] of [['outlet', 'power point'], ['light', 'light']] as const) { const d = pool ? p.items.filter((i) => i.type === t).map((i) => inPoly(i.pts[0], pool) ? 0 : nearestOnPath(i.pts[0], pool).d) : []; if (d.length) chk(`Nearest ${name} is ${(Math.min(...d) / 1000).toFixed(2)} m from the pool edge. A licensed electrician must confirm pool zones.`) }
  if (drains.some((d) => !d.pts.every((q) => inPoly(q, p.outline) || nearestOnPath(q, p.outline).d < 60))) chk('A channel drain runs outside the paved area.')
  const assumed = (Object.keys(SUBJECTS) as Subject[]).filter((k) => p.status[k] === 'assumed' && (pool || (k !== 'pool' && k !== 'coping')))
  if (assumed.length) checks.push({ level: 'info', text: `Not measured yet: ${assumed.map((k) => SUBJECTS[k].toLowerCase()).join(', ')}.` })
  if (pool) checks.push({ level: 'info', text: 'Pool fencing and barrier rules are not checked.' })
  return { pool, copingOuter: outerRing, coping, paving, area: { outline: m2(A.outline), pool: m2(A.pool), coping: m2(A.coping), paving: m2(A.paving), slab: m2(A.slab) }, copingInner: copingInner / 1000, copingOuterLen: copingOuterLen / 1000, layout: lay, cuts, stock, tilesNoReuse, tilesReuse, tilesOrder, drop, downhill, maxDrop, screedAt, screed, rl, receivers, rows, checks, cost: { lines, subtotal, margin, gst, total: subtotal + margin + gst, missing } }
}
export { dist }
