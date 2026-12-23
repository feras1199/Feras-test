// The 2D plan: drawing, dragging, zooming and the bar for whatever is selected.
import { apply, type Command } from '../engine/commands'
import { bounds, centroid, dist, inPoly, paths, type Pt } from '../engine/geometry'
import { ROOMS, type RoomType } from '../engine/house'
import { ELEMENTS, isRect, type Project, props, ROUTES } from '../engine/model'
import { looks, pavingLook } from '../engine/looks'
import { pattern } from '../materials'
import { num } from '../sheets'
import { openPoly, swing } from '../sheets-more'
import { figures } from './results'
import { $, commit, cur, esc, hooks, isHouseSel, run, S, settle, show, toast } from './state'
let view = { x: 0, y: 0, k: 1, set: false, auto: true }
export const refit = () => { view.set = false }
export const svg = $<SVGSVGElement>('#plan')
export function fit() { const h0 = S.shown.building, b = bounds([...S.shown.outline, ...S.shown.areas.flatMap((a) => a.outline), ...S.shown.spots.map((q) => [q.x, q.y] as Pt), ...(h0 ? [[h0.x, h0.y], [h0.x + h0.w, h0.y + h0.h]] as Pt[] : []), ...S.shown.items.flatMap((i) => i.pts)]), w = svg.clientWidth || 800, h = svg.clientHeight || 500, top = 56, k = Math.max(b.w / (w - 110), b.h / (h - top - 60)); view = { auto: true, k, x: b.x0 + b.w / 2 - (w * k) / 2, y: -(b.y0 + b.h / 2) - ((h + top - 20) * k) / 2, set: true } }
const have = new Set<string>()
/** Real material pictures for the plan. They sit in their own hidden drawing so dragging stays quick. */
const fill = (n: string) => { const id = 'px-' + n; if (!have.has(n)) { have.add(n); $('#fills').insertAdjacentHTML('beforeend', pattern(id, n)) } return id }
const toMm = (e: { clientX: number; clientY: number }): Pt => { const r = svg.getBoundingClientRect(); return [view.x + (e.clientX - r.left) * view.k, -(view.y + (e.clientY - r.top) * view.k)] }
export function drawPlan() {
  if (!svg.clientWidth) return; if (!view.set) fit()
  const k = view.k, w = svg.clientWidth, h = svg.clientHeight, d = (g: Pt[][], close = true) => g.map((r) => 'M' + r.map((q) => Math.round(q[0]) + ' ' + Math.round(-q[1])).join('L') + (close ? 'Z' : '')).join('')
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${w * k} ${h * k}`)
  const p = S.shown, r = S.res, P: string[] = [], label = (q: Pt, s: string, c = '', rot = 0, px = 13) => `<text class="${c}" transform="translate(${q[0]} ${-q[1]}) rotate(${rot}) scale(${k})" font-size="${px}" text-anchor="middle" dy=".35em">${esc(s)}</text>`
  const step = [100, 500, 1000, 5000, 10000].find((s) => s / k > 18) || 20000, grid: string[] = []
  for (let x = Math.ceil(view.x / step) * step; x < view.x + w * k; x += step) grid.push(`M${x} ${view.y}v${h * k}`); for (let y = Math.ceil(view.y / step) * step; y < view.y + h * k; y += step) grid.push(`M${view.x} ${y}h${w * k}`)
  P.push(`<path class="grid" d="${grid.join('')}"/>`)
  for (const i of p.items) if (ELEMENTS[i.type].kind === 'area') P.push(`<path class="a-${i.type} hit${S.sel === i.id ? ' sel' : ''}"${i.type === 'deck' ? ` style="fill:url(#${fill('timber')})"` : ''} data-h="item:${esc(i.id)}" d="${d([i.pts])}"/>`)
  for (const e of [{ id: '', res: r }, ...r.extras]) {
  P.push(`<path class="joint${e.id ? ' hit' : ''}"${e.id ? ` data-h="area:${e.id}"` : ''} d="${d(paths(e.res.paving))}"/>`)
  const T = e.res.layout.pieces, g = (f: (t: any) => boolean, c: string) => { const q = T.filter(f); if (q.length) P.push(`<path class="${c}" style="pointer-events:none" d="${d(q.flatMap((t) => [t.poly, ...t.holes]))}"/>`) }
  const kind = pavingLook(p.areas.find((a) => a.id === e.id)?.tile ?? p.tile); if (T.length) P.push(`<path class="t-full" style="pointer-events:none;fill:url(#${fill(kind)})" d="${d(T.flatMap((t) => [t.poly, ...t.holes]))}"/>`); g((t) => t.kind !== 'full' && !t.narrow, 't-cut'); g((t) => t.narrow, 't-narrow')
  }
  const cop = looks(p).coping; if (r.coping.length) P.push(`<path class="coping" style="fill:url(#${fill(cop === 'same' ? pavingLook(p.tile) : cop)})" d="${d(paths(r.coping))}"/>`)
  if (r.pool) { P.push(`<path class="pool hit${S.sel === 'pool' ? ' sel' : ''}" data-h="pool" d="${d([r.pool])}"/>`); const c: Pt = [p.pool!.x + p.pool!.w / 2, p.pool!.y + p.pool!.h / 2]; P.push(label([c[0], c[1] + 9 * k], 'Pool', 'on-pool b', 0, 16), label([c[0], c[1] - 10 * k], `${num(p.pool!.w / 1000)} x ${num(p.pool!.h / 1000)} m`, 'on-pool')) }
  const act = p.areas.find((a) => a.id === S.area)?.outline ?? p.outline
  for (const o of [p.outline, ...p.areas.map((a) => a.outline)]) P.push(`<path class="outline${o === act ? '' : ' dimmed'}" d="${d([o])}"/>`)
  if (r.house) houseSvg(P, d, label, k)
  if (p.spots.length) for (const q of p.spots) P.push(`<circle class="spot" cx="${q.x}" cy="${-q.y}" r="${3.5 * k}"/>`, label([q.x, q.y + 13 * k], q.z.toFixed(2), 'lvl', 0, 12))
  for (const i of p.items) { const kind = ELEMENTS[i.type].kind, on = S.sel === i.id ? ' sel' : ''
    if (kind === 'line') P.push(`<path class="grab" data-h="item:${esc(i.id)}" d="${d([i.pts], false)}"/><path class="l-${i.type}${on}" d="${d([i.pts], false)}"/>`)
    else if (kind === 'point') P.push(`<circle class="p-${i.type} hit${on}" data-h="item:${esc(i.id)}" cx="${i.pts[0][0]}" cy="${-i.pts[0][1]}" r="${11 * k}"/>`, label(i.pts[0], { light: 'L', outlet: 'P', tap: 'T', pit: 'D' }[i.type as 'light'] || '', 'pt b', 0, 12))
    else { const q = bounds(i.pts), rot = q.h > q.w * 1.3 ? -90 : 0; if (Math.max(q.w, q.h) / k > 75 && Math.min(q.w, q.h) / k > 14) P.push(label(centroid([{ outer: i.pts, holes: [] }]), ELEMENTS[i.type].name, 'it', rot)) } }
  for (const i of p.items) if (i.type === 'post') { const c = centroid([{ outer: i.pts, holes: [] }]); P.push(`<circle class="grab0" data-h="item:${esc(i.id)}" cx="${c[0]}" cy="${-c[1]}" r="${16 * k}"/>`) }
  const homes = [...(r.house?.footprint.map((g) => g.outer) ?? []), ...p.items.filter((i) => i.type === 'house').map((i) => i.pts)] // sizes flip to the inside rather than sit on a house
  for (const c of r.clashes) P.push(`<circle class="clash" cx="${c.at[0]}" cy="${-c.at[1]}" r="${15 * k}"/>`)
  act.forEach((a, i) => { const b = act[(i + 1) % act.length], l = dist(a, b); if (l / k < 46) return; const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = signed(act) > 0 ? 1 : -1, n: Pt = [((b[1] - a[1]) / l) * s, (-(b[0] - a[0]) / l) * s]; if (homes.some((g) => inPoly([m[0] + n[0] * 20 * k, m[1] + n[1] * 20 * k], g))) { n[0] *= -1; n[1] *= -1 } let rot = (-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI; if (rot > 89.9 || rot < -90.1) rot -= 180 * Math.sign(rot)
    P.push(label([m[0] + n[0] * 20 * k, m[1] + n[1] * 20 * k], `${num(l / 1000)} m`, 'dim', rot)) })
  if (!S.project.locks.includes('outline')) {
    act.forEach((a, i) => { const b = act[(i + 1) % act.length]; P.push(`<circle class="mid" data-h="e:${i}" cx="${(a[0] + b[0]) / 2}" cy="${-(a[1] + b[1]) / 2}" r="${6 * k}"/>`) })
    act.forEach((a, i) => P.push(`<circle class="grab0" data-h="v:${i}" cx="${a[0]}" cy="${-a[1]}" r="${20 * k}"/><circle class="vert${S.sel === 'v:' + i ? ' sel' : ''}" cx="${a[0]}" cy="${-a[1]}" r="${7 * k}"/>`)) }
  const s = p.items.find((i) => i.id === S.sel); if (s && ELEMENTS[s.type].kind !== 'point' && !(s.type === 'post' && bounds(s.pts).w / k < 60)) // zoom in to resize a post
    s.pts.forEach((a, i) => P.push(`<circle class="grab0" data-h="iv:${i}" cx="${a[0]}" cy="${-a[1]}" r="${18 * k}"/><circle class="vert item" cx="${a[0]}" cy="${-a[1]}" r="${6 * k}"/>`))
  svg.innerHTML = P.join('')
}
function houseSvg(P: string[], d: (g: Pt[][], c?: boolean) => string, label: any, k: number) {
  const h = S.res.house!
  P.push(`<path class="h-floor" d="${d(h.footprint.map((g) => g.outer))}"/>`)
  for (const q of h.rooms) P.push(`<path class="room r-${q.type} hit${S.sel === 'room:' + q.id ? ' sel' : ''}" data-h="room:${q.id}" d="${d([[[q.box.x, q.box.y], [q.box.x + q.box.w, q.box.y], [q.box.x + q.box.w, q.box.y + q.box.h], [q.box.x, q.box.y + q.box.h]]])}"/>`)
  P.push(`<path class="h-wall" d="${d(paths(h.shell))}"/>`)
  for (const o of h.openings) { const w = h.walls.find((q) => q.id === o.wall)!, m = o.kind === 'door' || o.kind === 'entry'; P.push(`<path class="h-gap${m ? '' : ' glass'}" d="${d([openPoly(w, o.at - o.w / 2, o.at + o.w / 2)])}"/>`); if (m) P.push(`<path class="h-door" d="${d(swing(h, o), false)}"/>`) }
  for (const q of h.drains) P.push(`<path class="l-sewer" style="stroke-width:1.5;opacity:.6" d="${d([q], false)}"/>`)
  if (k < 26) for (const q of h.points) P.push(`<circle class="${['light', 'outlet', 'switch', 'board'].includes(q.type) ? 'p-outlet' : 'p-tap'} dot" cx="${q.at[0]}" cy="${-q.at[1]}" r="${4 * k}"/>`)
  for (const q of h.rooms) { const w = q.box.w / k, t = q.box.h / k, rot = t > w * 1.6 && w < 70 ? -90 : 0, long = rot ? t : w; const px = long > q.name.length * 6.6 ? 13 : 11; if (long > q.name.length * 5.4 && Math.min(w, t) > 15) P.push(label([q.box.x + q.box.w / 2, q.box.y + q.box.h / 2 + (t > 42 && !rot ? 8 * k : 0)], q.name, 'b', rot, px)); if (t > 42 && w > 52 && !rot) P.push(label([q.box.x + q.box.w / 2, q.box.y + q.box.h / 2 - 9 * k], `${num(q.area, 1)} m²`, '', 0, 12)) }
  if (isHouseSel()) for (const q of h.splits) { const x = q.dir === 'x', m = (q.from + q.to) / 2; P.push(`<path class="grab" data-h="split:${q.id}" style="cursor:${x ? 'ew' : 'ns'}-resize" d="${d([x ? [[q.pos, q.from], [q.pos, q.to]] : [[q.from, q.pos], [q.to, q.pos]]], false)}"/><circle class="mid" style="pointer-events:none" cx="${x ? q.pos : m}" cy="${x ? -m : -q.pos}" r="${6 * k}"/>`) }
}
const signed = (o: Pt[]) => o.reduce((s, a, i) => { const b = o[(i + 1) % o.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0)
const fingers = new Map<number, { clientX: number; clientY: number }>()
let drag: { h: string; from: Pt; base: Project; cmds: Command[]; moved: boolean; last: Project | null; err: string } | null = null, pan: { x: number; y: number; vx: number; vy: number } | null = null, pinch: { d: number; k: number; at: Pt; cx: number; cy: number } | null = null
let splits: NonNullable<typeof S.res.house>['splits'] | null = null
let tap: Pt | null = null
const snap = (v: number) => Math.round(v / 50) * 50
svg.addEventListener('pointerdown', (e) => {
  svg.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e)
  if (fingers.size === 2) { if (drag) { show(S.project); drag = null } pan = null; const [a, b] = [...fingers.values()], r = svg.getBoundingClientRect(), cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + b.clientY) / 2; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), k: view.k, at: toMm({ clientX: cx, clientY: cy }), cx: cx - r.left, cy: cy - r.top }; return }
  const h = (e.target as Element).closest('[data-h]')?.getAttribute('data-h')
  if (h && S.shown === S.project) { splits = S.res.house?.splits ?? null; drag = { h, from: toMm(e), base: S.project, cmds: [], moved: false, last: null, err: '' }; if (h === 'pool') S.sel = 'pool'; else if (h.startsWith('item:')) S.sel = h.slice(5); else if (h.startsWith('v:')) S.sel = h; else if (h.startsWith('room:')) S.sel = h; else if (h.startsWith('area:')) { S.area = h.slice(5); S.sel = 'area'; hooks.render() } drawPlan(); selection() }
  else pan = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }
  if (!h) tap = [e.clientX, e.clientY]
})
svg.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, e)
  if (pinch && fingers.size >= 2) { view.auto = false; const [a, b] = [...fingers.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); view.k = clampK((pinch.k * pinch.d) / Math.max(20, d)); view.x = pinch.at[0] - pinch.cx * view.k; view.y = -pinch.at[1] - pinch.cy * view.k; drawPlan(); return }
  if (pan) { view.auto = false; view.x = pan.vx - (e.clientX - pan.x) * view.k; view.y = pan.vy - (e.clientY - pan.y) * view.k; drawPlan(); return }
  if (!drag) return
  const q = toMm(e), dx = snap(q[0] - drag.from[0]), dy = snap(q[1] - drag.from[1]); if (!drag.moved && Math.hypot(q[0] - drag.from[0], q[1] - drag.from[1]) < 5 * view.k) return
  drag.moved = true; const [t, id] = drag.h.split(/:(.*)/), o = drag.base.areas.find((a) => a.id === S.area)?.outline ?? drag.base.outline, area = S.area ?? undefined, to: Pt = [snap(q[0]), snap(q[1])]
  if (t === 'pool') drag.cmds = [{ op: 'movePool', dx, dy }]
  else if (t === 'item') drag.cmds = [{ op: 'moveItem', id, dx, dy }]
  else if (t === 'room') drag.cmds = [{ op: 'moveHouse', dx, dy }]
  else if (t === 'area') drag.cmds = [{ op: 'setOutline', area: id, points: drag.base.areas.find((a) => a.id === id)!.outline.map((v) => [v[0] + dx, v[1] + dy] as Pt) }]
  else if (t === 'split') { const z = splits!.find((v) => v.id === id)!; drag.cmds = [{ op: 'moveWall', id, at: (snap(q[z.dir === 'x' ? 0 : 1]) - z.lo) / (z.hi - z.lo) }] }
  else if (t === 'v') drag.cmds = [{ op: 'setOutline', area, points: o.map((v, i) => (i === +id ? to : v)) }]
  else if (t === 'e') drag.cmds = [{ op: 'setOutline', area, points: [...o.slice(0, +id + 1), to, ...o.slice(+id + 1)] }]
  else { const it = drag.base.items.find((i) => i.id === S.sel)!, n = +id; let pts = it.pts.map((v, i) => (i === n ? to : v)) as Pt[]
    if (ELEMENTS[it.type].kind === 'area' && isRect(it.pts)) { const c = it.pts[(n + 2) % 4], old = it.pts[n]; pts = it.pts.map((v) => [v[0] === old[0] ? to[0] : c[0], v[1] === old[1] ? to[1] : c[1]]) } drag.cmds = [{ op: 'setItem', id: it.id, points: pts }] }
  const r = apply(drag.base, drag.cmds); if (r.ok) { drag.last = r.project; drag.err = ''; show(r.project, true); drawPlan(); figures() } else drag.err = r.error
})
const end = (e: PointerEvent) => { fingers.delete(e.pointerId); if (tap && !drag && e.type === 'pointerup' && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) < 6) tapped(toMm(e)); tap = null; if (fingers.size < 2) pinch = null; pan = null; const d = drag; drag = null; if (!d) return; if (d.moved && d.last) { commit(d.last); if (d.err) toast(d.err, true) } else if (d.moved) { settle(); if (d.err) toast(d.err, true) } else if (d.h.startsWith('e:')) toast('Drag this dot to add a corner.') }
svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end)
const clampK = (k: number) => Math.max(0.5, Math.min(400, k))
/** Fits again when the pane changes size, unless the person has moved the view. */
export function resized() { if (view.auto && !drag) view.set = false; drawPlan() }
export function zoom(f: number, cx = svg.clientWidth / 2, cy = svg.clientHeight / 2) { view.auto = false; const k = clampK(view.k * f); view.x += cx * (view.k - k); view.y += cy * (view.k - k); view.k = k; drawPlan() }
svg.addEventListener('wheel', (e) => { e.preventDefault(); const r = svg.getBoundingClientRect(); zoom(Math.exp(e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top) }, { passive: false })
/** Taps on empty plan: pick the main area's tile under the finger, or clear the selection. */
function tapped(q: Pt) {
  const main = inPoly(q, S.shown.outline), changed = S.area || S.sel; if (main && S.area) { S.area = null; S.sel = null; hooks.render(); return }
  S.sel = null; tileAt = main ? S.res.layout.pieces.find((t) => inPoly(q, t.poly)) ?? null : null; if (changed) hooks.render(); else { drawPlan(); selection() }
}
let tileAt: (typeof S.res.layout.pieces)[0] | null = null
const FIELDS: Record<string, string> = { depth: 'Depth, mm', fall: 'Fall, 1 in', dia: 'Pipe size, mm', height: 'Height, mm', thick: 'Thickness, mm', risers: 'Risers' }
export function selection() {
  const i = S.project.items.find((q) => q.id === S.sel), outline = cur().outline, v = S.sel?.startsWith('v:') && outline.length > 3, room = S.sel?.startsWith('room:') ? S.res.house?.rooms.find((q) => 'room:' + q.id === S.sel) : null, a = S.sel === 'area' && S.project.areas.find((q) => q.id === S.area), el = $('#selbar'); if (S.sel) tileAt = null
  el.hidden = !(i || v || room || a || tileAt) || S.tab !== 'plan' || S.shown !== S.project; if (el.hidden) return
  if (room) {
    const w = Math.round(S.res.house!.openings.find((o) => o.room === room.id && o.kind === 'window')?.w ?? 0), id = room.id
    el.innerHTML = `<b>${esc(room.name)}</b><label>Use <select id="rm-t">${(Object.keys(ROOMS) as RoomType[]).map((t) => `<option value="${t}"${t === room.type ? ' selected' : ''}>${ROOMS[t].name}</option>`).join('')}</select></label><label>Name <input id="rm-n" value="${esc(room.name)}" maxlength="30"></label><label>Window, mm <input id="rm-w" type="number" min="0" value="${w}"></label><button id="rm-add" type="button">Split room</button><button id="sel-del" type="button">Remove</button>`
    $<HTMLSelectElement>('#rm-t').onchange = (e) => run({ op: 'setRoom', id, type: (e.target as any).value }); $<HTMLInputElement>('#rm-n').onchange = (e) => run({ op: 'setRoom', id, name: (e.target as any).value.trim() || room.name }); $<HTMLInputElement>('#rm-w').onchange = (e) => run({ op: 'setRoom', id, window: +(e.target as any).value || 0 })
    $('#rm-add').onclick = () => run({ op: 'addRoom', beside: id, type: 'study' }); $('#sel-del').onclick = () => run({ op: 'removeRoom', id }); return
  }
  if (tileAt) { const t = tileAt; el.innerHTML = `<b>${t.kind === 'full' ? 'Full tile' : `Cut tile ${t.mark}`}</b><span>${Math.round(t.w)} x ${Math.round(t.h)} mm${t.kind === 'shaped' ? ', shaped' : ''}${t.narrow ? ', narrow' : ''}</span>`; return }
  const keys = !i ? [] : ROUTES[i.type] ? ['depth', 'fall', 'dia'] : i.type === 'wall' || i.type === 'fence' ? ['height', 'thick'] : i.type === 'steps' ? ['risers', 'height'] : [], o: any = i && props(i); if (i?.type === 'steps' && i.height === undefined) o.height = i.risers ? i.risers * 170 : 510
  el.innerHTML = `<b>${i ? esc(ELEMENTS[i.type].name) : a ? esc(a.name) : 'Corner'}</b>${keys.map((k) => `<label>${i!.type === 'steps' && k === 'height' ? 'Total rise, mm' : FIELDS[k]} <input type="number" data-info="${k}" value="${o[k]}"></label>`).join('')}<button id="sel-del" type="button">Remove</button>`
  el.querySelectorAll<HTMLInputElement>('[data-info]').forEach((e) => (e.onchange = () => run({ op: 'setItemInfo', id: i!.id, [e.dataset.info!]: Number(e.value) } as Command)))
  $('#sel-del').onclick = () => { if (i) run({ op: 'removeItem', id: i.id }); else if (a) { const id = a.id; S.area = null; run({ op: 'removeArea', id }) } else { const n = +S.sel!.slice(2); S.sel = null; run({ op: 'setOutline', area: S.area ?? undefined, points: outline.filter((_, k) => k !== n) }) } }
}
