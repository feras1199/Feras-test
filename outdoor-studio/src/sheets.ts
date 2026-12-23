// Drawing sheets: one list of shapes per sheet in paper millimetres (A3 landscape), used for both screen and PDF.
import type { Result } from './engine/calc'
import { bounds, centroid, dist, inRegion, paths, type Pt, inPoly } from './engine/geometry'
import { markAt } from './engine/tiles'
import { moreSheets } from './sheets-more'
import { ELEMENTS, layer, props, view, type Project, type Subject, SUBJECTS } from './engine/model'
export type Prim =
  | { k: 'path'; d: Pt[][]; close?: boolean; stroke?: string; fill?: string; w?: number; dash?: number[] }
  | { k: 'text'; x: number; y: number; s: string; h: number; a?: 'start' | 'middle' | 'end'; rot?: number; b?: boolean; c?: string }
  | { k: 'dot'; x: number; y: number; r: number; stroke?: string; fill?: string }
export interface Sheet { no: string; title: string; scale: string; prims: Prim[] }
export const PAPER = { w: 420, h: 297 }
export const INK = '#13262b', GREY = '#6b777b', ORANGE = '#d9480f', WATER = '#d3edf2', STONE = '#f1e7d5'
export const F = { x: 12, y: 12, w: 300, h: 273 }, SIDE = 322
const mm = (v: number) => String(Math.round(v))
export const num = (v: number, dp = 2) => v.toLocaleString('en-AU', { minimumFractionDigits: dp, maximumFractionDigits: dp })
export const latin = (s: string) => s.replace(/[^\x20-\x7e\xa0-\xff]/g, '?')

export function base(p: Project, no: string, title: string, scale: string): Prim[] {
  const t = (x: number, y: number, s: string, h: number, o: any = {}): Prim => ({ k: 'text', x, y, s: latin(s), h, ...o }), line = (a: Pt, b: Pt, w = 0.25): Prim => ({ k: 'path', d: [[a, b]], stroke: INK, w })
  const d = new Date(), date = d.toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' })
  const name = p.name.length > 30 ? p.name.slice(0, 29) + '...' : p.name
  return [
    { k: 'path', d: [[[6, 6], [414, 6], [414, 291], [6, 291]]], close: true, stroke: INK, w: 0.6 }, line([316, 6], [316, 291], 0.35), line([316, 232], [414, 232], 0.35),
    t(SIDE, 239, 'PRELIMINARY', 4.2, { b: true, c: ORANGE }), t(SIDE, 244.5, 'Not for construction. Verify all dimensions on site.', 2.4, { c: ORANGE }),
    line([316, 248], [414, 248]), t(SIDE, 255, name, 4.2, { b: true }), t(SIDE, 262, title, 3.4), line([316, 267], [414, 267]),
    t(SIDE, 272, 'Scale at A3', 2.3, { c: GREY }), t(SIDE, 278, scale, 3.4, { b: true }), t(SIDE + 34, 272, 'Date', 2.3, { c: GREY }), t(SIDE + 34, 278, date, 3), t(408, 272, 'Sheet', 2.3, { a: 'end', c: GREY }), t(408, 281, no, 7, { a: 'end', b: true }),
    t(SIDE, 286.5, 'Generated from the project model. Units: mm, levels: m.', 2.2, { c: GREY }),
  ]
}
export const SCALES = [10, 20, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 2000, 5000]
export function sheets(p: Project, r: Result): Sheet[] {
  const list = areaSheets(p, r, '', '')
  r.extras.forEach((e, i) => list.push(...areaSheets(view(p, e.id), e.res, String.fromCharCode(66 + i), e.name).filter((s) => /L-102|L-201/.test(s.no))))
  return [...list, ...moreSheets(p, r)].sort((a, b) => key(a.no) - key(b.no) || a.no.localeCompare(b.no))
}
const key = (no: string) => 'LAE'.indexOf(no[0])
function areaSheets(p: Project, r: Result, suffix: string, areaName: string): Sheet[] {
  const all = bounds([...p.outline, ...(suffix ? [] : [...p.areas.flatMap((a) => a.outline), ...(r.house ? r.house.footprint.flatMap((g) => g.outer) : [])]), ...(suffix ? [] : p.items.flatMap((i) => i.pts))]), out = bounds(p.outline)
  const pad = 21, sc = SCALES.find((s) => all.w / s <= F.w - pad * 2 && all.h / s <= F.h - pad * 2) || 10000
  const ox = F.x + F.w / 2 - (all.x0 + all.w / 2) / sc, oy = F.y + F.h / 2 + (all.y0 + all.h / 2) / sc
  const P = (q: Pt): Pt => [ox + q[0] / sc, oy - q[1] / sc], R = (g: Pt[][]) => g.map((q) => q.map(P))
  const text = (x: number, y: number, s: string, h = 2.5, o: any = {}): Prim => ({ k: 'text', x, y, s: latin(s), h, ...o })
  const poly = (d: Pt[][], o: any): Prim => ({ k: 'path', d: R(d), close: true, stroke: INK, w: 0.25, ...o })
  const dim = (a: Pt, b: Pt, off: number): Prim[] => { // a to b, offset to the right of travel, in paper mm
    const A = P(a), B = P(b), l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 5) return []
    const n: Pt = [-(B[1] - A[1]) / l, (B[0] - A[0]) / l], m = (q: Pt, k: number): Pt => [q[0] + n[0] * k, q[1] + n[1] * k], A1 = m(A, off), B1 = m(B, off), u: Pt = [(B[0] - A[0]) / l, (B[1] - A[1]) / l]
    const tick = (q: Pt): Pt[] => [[q[0] - u[0] - n[0], q[1] - u[1] - n[1]], [q[0] + u[0] + n[0], q[1] + u[1] + n[1]]]
    let rot = (Math.atan2(B[1] - A[1], B[0] - A[0]) * 180) / Math.PI, up = -1.2; if (rot > 89.9 || rot < -90.1) { rot -= 180 * Math.sign(rot); up = 1.2 }
    const c: Pt = [(A1[0] + B1[0]) / 2 + n[0] * up, (A1[1] + B1[1]) / 2 + n[1] * up]
    return [{ k: 'path', d: [[m(A, off > 0 ? 1.5 : -1.5), m(A1, off > 0 ? 1.5 : -1.5)], [m(B, off > 0 ? 1.5 : -1.5), m(B1, off > 0 ? 1.5 : -1.5)], [A1, B1]], stroke: GREY, w: 0.15 }, { k: 'path', d: [tick(A1), tick(B1)], stroke: INK, w: 0.35 }, text(c[0], c[1], mm(dist(a, b)), 2.6, { a: 'middle', rot })]
  }
  const ring = p.outline, cw = ring.reduce((s, a, i) => { const b = ring[(i + 1) % ring.length]; return s + (b[0] - a[0]) * (b[1] + a[1]) }, 0) > 0 ? [...ring].reverse() : ring
  const built = [...(r.house && !suffix ? r.house.footprint.map((g) => g.outer) : []), ...(suffix ? [] : p.areas.map((a) => a.outline))], covered = (z: Pt) => built.some((g) => inPoly(z, g))
  const outlineDims = () => cw.flatMap((a, i) => { const c = cw[(i + 1) % cw.length], l = dist(a, c) || 1, n = 6 * sc, m: Pt = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], v: Pt = [(-(c[1] - a[1]) / l) * n, ((c[0] - a[0]) / l) * n]; return covered([m[0] + v[0], m[1] + v[1]]) || covered([m[0] - v[0], m[1] - v[1]]) ? [] : dim(a, c, 9) })
  const plan = (o: { fill?: boolean; items?: boolean; label?: boolean } = {}): Prim[] => {
    const q: Prim[] = []
    if (r.paving.length) q.push(poly(paths(r.paving), { fill: o.fill === false ? undefined : STONE, w: 0.18 }))
    if (!suffix) for (const e of r.extras) { q.push(poly(paths(e.res.paving), { fill: o.fill === false ? undefined : STONE, w: 0.25 })); if (o.label !== false && e.res.paving.length) { const c = P(centroid(e.res.paving)); q.push(text(c[0], c[1] + 1, e.name, 2.8, { a: 'middle' })) } }
    if (r.house && !suffix) { q.push(poly(r.house.footprint.map((g) => g.outer), { fill: '#f3f4f4', w: 0.3 }), poly(paths(r.house.shell), { fill: '#59656a', w: 0.05 })); if (o.label !== false) for (const z of r.house.rooms) if (Math.min(z.box.w, z.box.h) / sc > 9) { const c = P([z.box.x + z.box.w / 2, z.box.y + z.box.h / 2]); q.push(text(c[0], c[1] + 0.8, z.name, 2, { a: 'middle' })) } }
    for (const i of p.items) if (!suffix && ELEMENTS[i.type].kind === 'area') { const c = P(centroid([{ outer: i.pts, holes: [] }])), z = bounds(i.pts), rot = z.h > z.w * 1.3 ? -90 : 0; q.push(poly([i.pts], { fill: { garden: '#dfe9d6', deck: '#e8d5c2', house: '#e7e9ea', post: '#4d565b', steps: '#d9d4ca' }[i.type as 'garden'], w: i.type === 'house' ? 0.5 : 0.25 })); if (o.label !== false && Math.max(z.w, z.h) / sc > 14 && Math.min(z.w, z.h) / sc > 4) q.push(text(c[0] + (rot ? 1 : 0), c[1] + (rot ? 0 : 1), ELEMENTS[i.type].name, 2.8, { a: 'middle', rot })) }
    if (r.coping.length) q.push(poly(paths(r.coping), { fill: '#ffffff', w: 0.25 }))
    if (r.pool) { q.push(poly([r.pool], { fill: WATER, w: 0.4 })); if (o.label !== false) { const c = P([p.pool!.x + p.pool!.w / 2, p.pool!.y + p.pool!.h / 2]); q.push(text(c[0], c[1], 'Pool', 4, { a: 'middle', b: true })) } }
    q.push(poly([p.outline], { w: 0.55 }))
    if (o.items) for (const i of p.items) q.push(...symbol(i))
    q.push(...north(F.x + 10, F.y + 16)); return q
  }
  const symbol = (i: Project['items'][0]): Prim[] => {
    const c = { drain: INK, storm: '#0f766e', sewer: '#7a4b1e', wall: '#6b655b', fence: GREY, pit: '#0f766e', power: ORANGE, water: '#1864ab', light: '#a86100', outlet: ORANGE, tap: '#1864ab' }[i.type as 'drain'] || INK
    if (ELEMENTS[i.type].kind === 'line') return [{ k: 'path', d: R([i.pts]), stroke: c, w: i.type === 'drain' ? 0.9 : i.type === 'wall' ? 1.1 : 0.4, dash: i.type === 'drain' || i.type === 'wall' ? undefined : i.type === 'storm' ? [5, 1.2] : i.type === 'sewer' ? [5, 1, 1.5, 1] : i.type === 'fence' ? [1, 0.8] : i.type === 'power' ? [2.5, 1.2] : [4, 1, 0.8, 1] }]
    if (ELEMENTS[i.type].kind === 'area') return []
    const [x, y] = P(i.pts[0]); return [{ k: 'dot', x, y, r: 1.9, stroke: c, fill: '#ffffff' }, text(x, y + 0.9, { light: 'L', outlet: 'P', tap: 'T', pit: 'D' }[i.type as 'light'] || '', 2.5, { a: 'middle', b: true, c })]
  }
  const north = (x: number, y: number): Prim[] => [{ k: 'dot', x, y, r: 5, stroke: INK }, { k: 'path', d: [[[x, y - 5], [x + 2, y + 2], [x, y + 0.6], [x - 2, y + 2]]], close: true, fill: INK, stroke: INK, w: 0.1 }, text(x, y - 6.3, 'N', 3, { a: 'middle', b: true })]
  const side = (rows: (string | [string, string])[], y = 18, head = ''): Prim[] => { const q: Prim[] = head ? [text(SIDE, y, head, 3.6, { b: true })] : []; let yy = y + (head ? 7 : 0); for (const s of rows) { if (typeof s === 'string') { for (const l of wrap(s, 58)) { q.push(text(SIDE, yy, l, 2.6)); yy += 4 } yy += 1.2 } else { q.push(text(SIDE, yy, s[0], 2.6, { c: GREY }), text(408, yy, s[1], 2.8, { a: 'end' })); yy += 5.2 } } return q }
  const scale = `1:${sc}`, S: Sheet[] = [], T = Object.fromEntries(p.layers.map((l) => [l.id, l.thickness])) as Record<string, number>

  { const q = [...base(p, 'L-101', 'Site and set-out plan', scale), ...plan({ items: true }), ...outlineDims()]
    if (p.pool) { const { x, y, w, h } = p.pool, on = (c: Pt) => c[0] >= out.x0 && c[0] <= out.x1 && c[1] >= out.y0 && c[1] <= out.y1
      q.push(...dim([x, y + h], [x + w, y + h], 5), ...dim([x + w, y], [x + w, y + h], -5)); const mx = x + w * 0.25, my = y + h * 0.3; if (on([mx, out.y0])) q.push(...dim([mx, out.y0], [mx, y], 0.01)); if (on([out.x0, my])) q.push(...dim([out.x0, my], [x, my], 0.01)) }
    q.push(...side([['Paved outline', num(r.area.outline) + ' m²'], ...(p.pool ? [['Pool', num(r.area.pool) + ' m²'], ['Coping', num(r.area.coping) + ' m²'], ['Coping at pool edge', num(r.copingInner) + ' LM']] as [string, string][] : []), ['Paving', num(r.area.paving) + ' m²'], ...r.extras.map((e) => [e.name, num(e.res.area.paving) + ' m²'] as [string, string])], 18, 'Areas'), ...side((Object.keys(SUBJECTS) as Subject[]).map((k) => [SUBJECTS[k], p.status[k]] as [string, string]), 62 + r.extras.length * 5.2, 'Source of dimensions'))
    S.push({ no: 'L-101', title: 'Site and set-out plan', scale, prims: q }) }

  { const q = [...base(p, 'L-102' + suffix, (areaName ? areaName + ': paving' : 'Paving') + ' and cutting list', scale), ...plan({ fill: false, label: false })]
    const by = (f: (t: any) => boolean, fill: string) => { const d = r.layout.pieces.filter(f).flatMap((t) => [t.poly, ...t.holes]); if (d.length) q.push(poly(d, { fill, w: 0.1 })) }
    by((t) => t.kind === 'full', STONE); by((t) => t.kind !== 'full' && !t.narrow, '#ddc59d'); by((t) => t.narrow, '#f5a37c')
    for (const t of r.layout.pieces) if (t.mark) { const c = P(markAt(t)), z = Math.min(t.w, t.h) / sc; if (z >= 1.1) q.push(text(c[0], c[1] + 0.6, t.mark, Math.min(2.2, Math.max(1.3, z * 0.8)), { a: 'middle' })) }
    q.push(poly([p.outline], { w: 0.55 }))
    const s0 = P([out.x0, out.y0]); q.push({ k: 'dot', x: s0[0], y: s0[1], r: 1.4, stroke: ORANGE, fill: '#ffffff' })
    const cuts = r.cuts.slice(0, 24); q.push(...side([[`Tile`, `${p.tile.w} x ${p.tile.h}, ${p.tile.joint} mm joint`], ['Start shift from marked corner', `${p.tile.ox}, ${p.tile.oy} mm`], ['Whole tiles', String(r.layout.full)], ['Cut pieces', String(r.layout.cut + r.layout.shaped)], [`Narrower than ${p.tile.minCut} mm`, String(r.layout.narrow)], ['Tiles used, offcuts reused', String(r.tilesReuse)], [`Order with ${p.tile.breakage}% breakage`, String(r.tilesOrder)]], 18, 'Tiles'), text(SIDE, 68, 'Cutting list (mm)', 3.6, { b: true }))
    cuts.forEach((c, i) => q.push(text(SIDE, 75 + i * 5.6, c.mark, 2.8, { b: true }), text(SIDE + 14, 75 + i * 5.6, `${c.w} x ${c.h}${c.shaped ? ' shaped' : ''}`, 2.8, { c: c.narrow ? ORANGE : INK }), text(408, 75 + i * 5.6, `${c.count} off`, 2.8, { a: 'end' })))
    if (r.cuts.some((c) => c.shaped)) q.push(text(SIDE, 222, 'Shaped pieces show their overall size. Take the', 2.4, { c: GREY }), text(SIDE, 226, 'notch or opening from the plan or site.', 2.4, { c: GREY }))
    if (r.cuts.length > 24) q.push(text(SIDE, 75 + 24 * 5.6, `${r.cuts.length - 24} more sizes are in the Excel file`, 2.5, { c: GREY }))
    S.push({ no: 'L-102' + suffix, title: (areaName ? areaName + ': paving' : 'Paving') + ' and cutting list', scale, prims: q }) }

  { const q = [...base(p, 'L-103', 'Levels and drainage', scale), ...plan({ items: false })], RL = (z: Pt) => (p.levels.finished - r.drop(z) / 1000).toFixed(3)
    for (const i of p.items) if (i.type === 'drain') q.push(...symbol(i))
    const step = Math.max(out.w, out.h) / 9, arrow: Pt[][] = []
    for (let x = out.x0 + step / 2; x < out.x1; x += step) for (let y = out.y0 + step / 2; y < out.y1; y += step) { const d = r.downhill([x, y]), L = 260 * (sc / 50); if (!d || !inRegion([x, y], r.paving) || !inRegion([x + d[0] * L, y + d[1] * L], r.paving)) continue; const t: Pt = [x + d[0] * L, y + d[1] * L], w = L * 0.28; arrow.push([[x, y], t], [[t[0] - d[0] * w - d[1] * w * 0.6, t[1] - d[1] * w + d[0] * w * 0.6], t, [t[0] - d[0] * w + d[1] * w * 0.6, t[1] - d[1] * w - d[0] * w * 0.6]]) }
    if (arrow.length) q.push({ k: 'path', d: R(arrow), stroke: '#1864ab', w: 0.3 })
    const spots: Pt[] = [...p.outline, ...(r.copingOuter && r.copingOuter.length <= 8 ? r.copingOuter : r.copingOuter ? [r.copingOuter[0]] : [])].slice(0, 24), mid: Pt = [out.x0 + out.w / 2, out.y0 + out.h / 2]
    for (const z of spots) { const [x, y] = P(z), rgt = z[0] >= mid[0], hid = covered([z[0] + (rgt ? 4 : -4) * sc, z[1] + (z[1] >= mid[1] ? 3 : -3) * sc]), upz = z[1] >= mid[1] !== hid; q.push({ k: 'path', d: [[[x - 1.3, y], [x + 1.3, y]], [[x, y - 1.3], [x, y + 1.3]]], stroke: INK, w: 0.3 }, text(x + (rgt ? 1.8 : -1.8), y + (upz ? -1.8 : 3.8), RL(z), 2.6, { a: rgt ? 'start' : 'end', b: true })) }
    q.push(...side([['Highest finished level', r.rl.high.toFixed(3)], ['Lowest finished level', r.rl.low.toFixed(3)], ['Fall', p.levels.mode === 'flat' ? 'none' : `1:${p.levels.ratio}`], ['Top of slab', r.rl.slabHigh === r.rl.slabLow ? r.rl.slabLow.toFixed(3) : `${r.rl.slabLow.toFixed(3)} to ${r.rl.slabHigh.toFixed(3)}`], ['Formation', r.rl.formationHigh === r.rl.formationLow ? r.rl.formationLow.toFixed(3) : `${r.rl.formationLow.toFixed(3)} to ${r.rl.formationHigh.toFixed(3)}`], ['Screed', `${mm(r.screed.min)} to ${mm(r.screed.max)} mm`]], 18, 'Levels'), ...side(r.receivers.map((c) => [c.to, `${num(c.area, 1)} m², ${num(c.flow, 2)} L/s`] as [string, string]), 64, 'Where paving water goes'),
      ...side([`Flow assumes ${p.factors.rain} mm/h of rain with full runoff. Replace this with the design rainfall for the site. Drain and outlet sizes are not designed.`], 68 + r.receivers.length * 5.2 + 8))
    S.push({ no: 'L-103', title: 'Levels and drainage', scale, prims: q }) }

  { const q = [...base(p, 'L-104', 'Services concept plan', scale), ...plan({ items: true, fill: false })], n = (t: string) => p.items.filter((i) => i.type === t).length
    const len = (t: string) => r.rows.find((x) => x.key === t)?.net || 0; const keyY = 26
    q.push(text(SIDE, 18, 'Legend and counts', 3.6, { b: true }))
    ;(['light', 'outlet', 'tap', 'pit', 'power', 'water', 'storm', 'sewer', 'drain'] as const).forEach((t, i) => { const y = keyY + i * 7, line = ELEMENTS[t].kind === 'line', fake = symbol({ id: '', type: t, pts: [[0, 0], [1, 0]] }).map((z) => z.k === 'path' ? { ...z, d: [[[SIDE, y - 1], [SIDE + 10, y - 1]] as Pt[]] } : z.k === 'dot' ? { ...z, x: SIDE + 5, y: y - 1 } : { ...z, x: SIDE + 5, y: y - 0.1 }); q.push(...fake, text(SIDE + 14, y, ELEMENTS[t].name, 2.8), text(408, y, line ? `${num(len(t), 1)} LM` : `${n(t)} no.`, 2.8, { a: 'end' })) })
    q.push(...side(['Concept positions only. Circuits, cable sizes, protection, pool zones and equipotential bonding must be designed and certified by a licensed electrician.', 'Water connections, backflow protection and pipe sizes must be confirmed by a licensed plumber.', 'Locate existing underground services before digging.'], 98, 'Before installation'))
    if (r.pipes.length) { let y = 158; q.push(text(SIDE, y, 'Routes', 3.6, { b: true })); y += 6; for (const [x, s] of [[SIDE, 'Route'], [362, 'Start'], [378, 'End'], [391, 'LM'], [408, 'Fall']] as [number, string][]) q.push(text(x, y, s, 2.3, { c: GREY, a: x === SIDE ? 'start' : 'end' })); for (const z of r.pipes.slice(0, 12)) { y += 4.8; const o = props(z.item); q.push(text(SIDE, y, `${z.item.id}, ${o.dia} mm`, 2.4), text(362, y, z.start.toFixed(3), 2.4, { a: 'end' }), text(378, y, z.end.toFixed(3), 2.4, { a: 'end' }), text(391, y, num(z.length, 1), 2.4, { a: 'end' }), text(408, y, o.fall ? `1:${o.fall}` : 'level', 2.4, { a: 'end' })) } }
    for (const c of r.clashes) { const [x, y] = P(c.at); q.push({ k: 'dot', x, y, r: 3, stroke: ORANGE }, text(x + 4, y - 2, 'CLASH', 2.6, { b: true, c: ORANGE })) }
    S.push({ no: 'L-104', title: 'Services concept plan', scale, prims: q }) }

  { const k = r.rl.total + r.maxDrop > 500 ? 10 : 5, q = base(p, 'L-201' + suffix, (areaName ? areaName + ': construction' : 'Construction') + ' build-up', `1:${k}`), x0 = 20, W = 800 / k, cw2 = p.pool && !suffix ? Math.min(p.coping.width, 600) / k : 0
    const flat = p.levels.slab === 'flat', col = { tile: STONE, adhesive: '#8d9499', screed: '#d6d1c6', slab: '#c4c8ca', base: '#d0b08c' } as Record<string, string>
    const detail = (top: number, title: string, drop: number, coping: boolean) => {
      let y = top; const wet = coping && !!p.pool && !suffix, a = x0 + (wet ? 32 : 0), b = a + W; q.push(text(x0, top - 9, title, 4, { b: true }))
      if (wet) q.push({ k: 'path', d: [[[x0, top + 14], [a, top + 14], [a, top + 72], [x0, top + 72]]], close: true, fill: WATER }, { k: 'path', d: [[[x0, top + 14], [a, top + 14]]], stroke: '#1a9fb8', w: 0.5 }, text(x0 + 16, top + 22, 'Pool', 3, { a: 'middle' }))
      p.layers.forEach((l, n) => { const t = l.id === 'screed' && flat ? l.thickness + r.maxDrop - drop : l.thickness; if (t <= 0) return; const h = t / k; q.push({ k: 'path', d: [[[a, y], [b, y], [b, y + h], [a, y + h]]], close: true, stroke: INK, w: 0.25, fill: col[l.id] })
        if (l.id === 'tile') { const js: Pt[][] = []; for (let x = a + (wet ? cw2 : p.tile.w / k); x < b; x += (p.tile.w + p.tile.joint) / k) js.push([[x, y], [x, y + h]]); if (js.length) q.push({ k: 'path', d: js, stroke: INK, w: 0.5 }) }
        if (l.id === 'base' || l.id === 'slab') { const ds: Pt[][] = []; for (let i = 0; i < 90; i++) { const u = a + 1.5 + ((i * 0.7549) % 1) * (b - a - 3), v = y + 1 + ((i * 0.5698) % 1) * Math.max(0.3, h - 1.6); ds.push([[u, v], [u + 0.7, v - (l.id === 'base' ? 0.7 : 0)]]) } q.push({ k: 'path', d: ds, stroke: GREY, w: 0.2 }) }
        const ly = top - 1 + n * 8; q.push({ k: 'path', d: [[[b, y + h / 2], [b + 9, ly], [b + 12, ly]]], stroke: GREY, w: 0.18 }, text(b + 13.5, ly + 1, l.name.replace(' (minimum)', ''), 3), text(309, ly + 1, `${mm(t)} mm`, 3, { a: 'end', b: true })); y += h })
      if (wet && cw2) q.push(text(a + cw2 / 2, top - 2, 'Coping', 2.6, { a: 'middle' }))
      const lev = p.levels.finished - drop / 1000, tot = p.layers.reduce((s, l) => s + l.thickness, 0) + (flat ? r.maxDrop - drop : 0)
      q.push(text(b + 13.5, top + 46, `Finished level ${lev.toFixed(3)}`, 3, { c: '#1864ab' }), text(b + 13.5, top + 52, `Formation level ${(lev - tot / 1000).toFixed(3)}`, 3, { c: '#1864ab' }), text(309, top + 58, `Total ${mm(tot)} mm`, 3, { a: 'end', b: true }))
    }
    detail(38, p.pool && !suffix ? 'At the pool edge (highest point)' : 'At the highest point', 0, true); if (r.maxDrop > 0) detail(172, 'At the lowest point', r.maxDrop, false)
    q.push(...side(['Layer thicknesses are project inputs. They have not been designed for soil type, loads or reactive clay.', 'Slab reinforcement, control joints, expansion joints beside the pool shell, waterproofing and tile movement joints are not shown.', 'Pool shell shown for reference only.', p.levels.slab === 'flat' ? 'Slab is flat. The fall is made by changing the screed thickness.' : 'Slab slopes with the paving, so the screed stays even.'], 18, 'Notes'))
    S.push({ no: 'L-201' + suffix, title: (areaName ? areaName + ': construction' : 'Construction') + ' build-up', scale: `1:${k}`, prims: q }) }

  { const q = base(p, 'L-301', 'Quantities', 'Not to scale'), X = [18, 118, 146, 158]; q.push(text(18, 22, 'Quantities', 6, { b: true }), text(X[1], 31, 'Net', 2.8, { a: 'end', c: GREY }), text(X[2], 31, 'Order', 2.8, { a: 'end', c: GREY }), text(X[3], 31, 'Unit', 2.8, { c: GREY }), text(172, 31, 'How it is worked out', 2.8, { c: GREY }))
    let y = 38, g = ''; for (const w of r.rows) { if (w.group !== g) { g = w.group; y += 3; q.push(text(18, y, g, 3.4, { b: true })); y += 6.5 } const l = wrap(w.basis, 72); if (y > 270) continue; q.push(text(18, y, w.item, 3), text(X[1], y, num(w.net, w.dp), 3, { a: 'end' }), text(X[2], y, num(w.order, w.dp), 3, { a: 'end', b: true }), text(X[3], y, w.unit, 3), ...l.map((s, i) => text(172, y + i * 3.7, s, 2.5, { c: GREY })), { k: 'path', d: [[[18, y + 2 + (l.length - 1) * 3.7], [308, y + 2 + (l.length - 1) * 3.7]]], stroke: '#cfd5d7', w: 0.15 }); y += 6.8 + (l.length - 1) * 3.7 }
    q.push(...side(r.checks.map((c) => (c.level === 'fix' ? 'FIX: ' : c.level === 'check' ? 'Check: ' : '') + c.text), 18, 'Checks and assumptions')); S.push({ no: 'L-301', title: 'Quantities', scale: 'Not to scale', prims: q }) }
  return S
}
export function wrap(s: string, n: number) { const o: string[] = ['']; for (const w of s.split(' ')) { if ((o[o.length - 1] + ' ' + w).trim().length > n) o.push(w); else o[o.length - 1] = (o[o.length - 1] + ' ' + w).trim() } return o }
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export function toSvg(s: Sheet) {
  const f = (v: number) => +v.toFixed(2)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAPER.w} ${PAPER.h}" role="img" aria-label="${esc(s.no + ' ' + s.title)}" font-family="Helvetica,Arial,sans-serif"><rect width="420" height="297" fill="#fff"/>` + s.prims.map((q) => q.k === 'path' ? `<path d="${q.d.map((r) => 'M' + r.map((z) => f(z[0]) + ' ' + f(z[1])).join('L') + (q.close ? 'Z' : '')).join('')}" fill="${q.fill || 'none'}" fill-rule="evenodd" stroke="${q.stroke || 'none'}" stroke-width="${q.w || 0}"${q.dash ? ` stroke-dasharray="${q.dash.join(' ')}"` : ''}/>` : q.k === 'dot' ? `<circle cx="${f(q.x)}" cy="${f(q.y)}" r="${q.r}" fill="${q.fill || 'none'}" stroke="${q.stroke || 'none'}" stroke-width=".35"/>` : `<text x="${f(q.x)}" y="${f(q.y)}" font-size="${q.h}" text-anchor="${q.a || 'start'}" fill="${q.c || INK}"${q.b ? ' font-weight="700"' : ''}${q.rot ? ` transform="rotate(${f(q.rot)} ${f(q.x)} ${f(q.y)})"` : ''}>${esc(q.s)}</text>`).join('') + '</svg>'
}
