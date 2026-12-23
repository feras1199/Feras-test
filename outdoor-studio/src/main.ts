import { askClaude, type Idea } from './ai'
import { calc, type Result } from './engine/calc'
import { apply, type Command, describe } from './engine/commands'
import { bounds, centroid, dist, paths, type Pt } from './engine/geometry'
import { blank, ELEMENTS, type ElementType, isRect, layer, type LayerId, type Project, sample, type Status, type Subject, SUBJECTS } from './engine/model'
import { parse } from './engine/parse'
import { optimise, type Option } from './engine/tiles'
import { toDxf, toPdf, toXlsx } from './exports'
import { num, sheets, toSvg } from './sheets'
import { View3D } from './view3d'

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as unknown as T
const esc = (s: any) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const KEY = 'outdoor-studio-project'
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
type Tab = 'plan' | '3d' | 'drawings' | 'quantities'
let project: Project = sample(), shown: Project = project, res: Result = calc(project)
let past: Project[] = [], future: Project[] = [], tab: Tab = 'plan', sel: string | null = null, sheetNo = 0
let view = { x: 0, y: 0, k: 1, set: false }, three: View3D | null = null, stale3d = true
let claudeAsk: any = null, saver: any = null, busy: AbortController | null = null

// ---------- state ----------
function load(v: any): Project | null {
  if (!v || v.v !== 1 || !Array.isArray(v.outline) || !Array.isArray(v.layers) || !v.tile || !v.levels) return null
  const d = blank(), p: Project = { ...d, ...v, coping: { ...d.coping, ...v.coping }, tile: { ...d.tile, ...v.tile }, levels: { ...d.levels, ...v.levels }, factors: { ...d.factors, ...v.factors }, status: { ...d.status, ...v.status } }
  p.items = (Array.isArray(p.items) ? p.items : []).filter((i) => i && ELEMENTS[i.type] && Array.isArray(i.pts)); p.locks = Array.isArray(p.locks) ? p.locks : []; p.rates = p.rates && typeof p.rates === 'object' ? p.rates : {}
  try { const r = apply(p, []); if (!r.ok) return null; const c = calc(p, true); return Number.isFinite(c.area.paving) ? p : null } catch { return null }
}
function store() { try { localStorage.setItem(KEY, JSON.stringify(project)) } catch { /* private window */ } }
function commit(next: Project) { past.push(project); if (past.length > 100) past.shift(); future = []; project = next; settle() }
function settle() { shown = project; res = calc(project); stale3d = true; if (sel && !project.items.some((i) => i.id === sel) && sel !== 'pool') sel = null; store(); render() }
function show(p: Project, quick = false) { shown = p; res = calc(p, quick); stale3d = true }
function run(...cmds: Command[]) {
  const r = apply(project, cmds); if (!r.ok) { toast(r.error, true); sync(); return false }
  clearIdeas(); commit(r.project); if (cmds.some((c) => c.op === 'findBestStart')) void best(true); return true
}
/** For settings with no command of their own (rates, waste, status). */
function edit(f: (p: Project) => void) { const n = copy(project); f(n); clearIdeas(); commit(n) }
function undo() { if (!past.length) return; future.push(project); project = past.pop()!; clearIdeas(); settle() }
function redo() { if (!future.length) return; past.push(project); project = future.pop()!; clearIdeas(); settle() }
let tt = 0
function toast(s: string, bad = false) { const t = $('#toast'); t.textContent = s; t.className = bad ? 'on bad' : 'on'; clearTimeout(tt); tt = window.setTimeout(() => (t.className = ''), 5200) }

// ---------- plan ----------
const svg = $<SVGSVGElement>('#plan')
function fit() { const b = bounds([...shown.outline, ...shown.items.flatMap((i) => i.pts)]), w = svg.clientWidth || 800, h = svg.clientHeight || 500, k = Math.max((b.w + 1800) / w, (b.h + 1800) / h); view = { k, x: b.x0 + b.w / 2 - (w * k) / 2, y: -(b.y0 + b.h / 2) - (h * k) / 2, set: true } }
const toMm = (e: { clientX: number; clientY: number }): Pt => { const r = svg.getBoundingClientRect(); return [view.x + (e.clientX - r.left) * view.k, -(view.y + (e.clientY - r.top) * view.k)] }
function drawPlan() {
  if (!svg.clientWidth) return; if (!view.set) fit()
  const k = view.k, w = svg.clientWidth, h = svg.clientHeight, d = (g: Pt[][], close = true) => g.map((r) => 'M' + r.map((q) => Math.round(q[0]) + ' ' + Math.round(-q[1])).join('L') + (close ? 'Z' : '')).join('')
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${w * k} ${h * k}`)
  const p = shown, r = res, P: string[] = [], label = (q: Pt, s: string, c = '', rot = 0, px = 13) => `<text class="${c}" transform="translate(${q[0]} ${-q[1]}) rotate(${rot}) scale(${k})" font-size="${px}" text-anchor="middle" dy=".35em">${esc(s)}</text>`
  const step = [100, 500, 1000, 5000, 10000].find((s) => s / k > 18) || 20000, grid: string[] = []
  for (let x = Math.ceil(view.x / step) * step; x < view.x + w * k; x += step) grid.push(`M${x} ${view.y}v${h * k}`); for (let y = Math.ceil(view.y / step) * step; y < view.y + h * k; y += step) grid.push(`M${view.x} ${y}h${w * k}`)
  P.push(`<path class="grid" d="${grid.join('')}"/>`)
  for (const i of p.items) if (ELEMENTS[i.type].kind === 'area') P.push(`<path class="a-${i.type} hit${sel === i.id ? ' sel' : ''}" data-h="item:${esc(i.id)}" d="${d([i.pts])}"/>`)
  P.push(`<path class="joint" d="${d(paths(r.paving))}"/>`)
  const T = r.layout.pieces, g = (f: (t: any) => boolean, c: string) => { const q = T.filter(f); if (q.length) P.push(`<path class="${c}" d="${d(q.flatMap((t) => [t.poly, ...t.holes]))}"/>`) }
  g((t) => t.kind === 'full', 't-full'); g((t) => t.kind !== 'full' && !t.narrow, 't-cut'); g((t) => t.narrow, 't-narrow')
  if (r.coping.length) P.push(`<path class="coping" d="${d(paths(r.coping))}"/>`)
  if (r.pool) { P.push(`<path class="pool hit${sel === 'pool' ? ' sel' : ''}" data-h="pool" d="${d([r.pool])}"/>`); const c: Pt = [p.pool!.x + p.pool!.w / 2, p.pool!.y + p.pool!.h / 2]; P.push(label([c[0], c[1] + 9 * k], 'Pool', 'on-pool b', 0, 16), label([c[0], c[1] - 10 * k], `${num(p.pool!.w / 1000)} x ${num(p.pool!.h / 1000)} m`, 'on-pool')) }
  P.push(`<path class="outline" d="${d([p.outline])}"/>`)
  for (const i of p.items) { const kind = ELEMENTS[i.type].kind, on = sel === i.id ? ' sel' : ''
    if (kind === 'line') P.push(`<path class="grab" data-h="item:${esc(i.id)}" d="${d([i.pts], false)}"/><path class="l-${i.type}${on}" d="${d([i.pts], false)}"/>`)
    else if (kind === 'point') P.push(`<circle class="p-${i.type} hit${on}" data-h="item:${esc(i.id)}" cx="${i.pts[0][0]}" cy="${-i.pts[0][1]}" r="${11 * k}"/>`, label(i.pts[0], { light: 'L', outlet: 'P', tap: 'T' }[i.type as 'light'] || '', 'pt b', 0, 12))
    else { const q = bounds(i.pts), rot = q.h > q.w * 1.3 ? -90 : 0; if (Math.max(q.w, q.h) / k > 75 && Math.min(q.w, q.h) / k > 14) P.push(label(centroid([{ outer: i.pts, holes: [] }]), ELEMENTS[i.type].name, 'it', rot)) } }
  for (const i of p.items) if (i.type === 'post') { const c = centroid([{ outer: i.pts, holes: [] }]); P.push(`<circle class="grab0" data-h="item:${esc(i.id)}" cx="${c[0]}" cy="${-c[1]}" r="${16 * k}"/>`) }
  p.outline.forEach((a, i) => { const b = p.outline[(i + 1) % p.outline.length], l = dist(a, b); if (l / k < 46) return; const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = signed(p.outline) > 0 ? 1 : -1, n: Pt = [((b[1] - a[1]) / l) * s, (-(b[0] - a[0]) / l) * s]; let rot = (-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI; if (rot > 89.9 || rot < -90.1) rot -= 180 * Math.sign(rot)
    P.push(label([m[0] + n[0] * 20 * k, m[1] + n[1] * 20 * k], `${num(l / 1000)} m`, 'dim', rot)) })
  if (!project.locks.includes('outline')) {
    p.outline.forEach((a, i) => { const b = p.outline[(i + 1) % p.outline.length]; P.push(`<circle class="mid" data-h="e:${i}" cx="${(a[0] + b[0]) / 2}" cy="${-(a[1] + b[1]) / 2}" r="${6 * k}"/>`) })
    p.outline.forEach((a, i) => P.push(`<circle class="grab0" data-h="v:${i}" cx="${a[0]}" cy="${-a[1]}" r="${20 * k}"/><circle class="vert${sel === 'v:' + i ? ' sel' : ''}" cx="${a[0]}" cy="${-a[1]}" r="${7 * k}"/>`)) }
  const s = p.items.find((i) => i.id === sel); if (s && ELEMENTS[s.type].kind !== 'point' && !(s.type === 'post' && bounds(s.pts).w / k < 60)) // zoom in to resize a post
    s.pts.forEach((a, i) => P.push(`<circle class="grab0" data-h="iv:${i}" cx="${a[0]}" cy="${-a[1]}" r="${18 * k}"/><circle class="vert item" cx="${a[0]}" cy="${-a[1]}" r="${6 * k}"/>`))
  svg.innerHTML = P.join('')
}
const signed = (o: Pt[]) => o.reduce((s, a, i) => { const b = o[(i + 1) % o.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0)
const fingers = new Map<number, { clientX: number; clientY: number }>()
let drag: { h: string; from: Pt; base: Project; cmds: Command[]; moved: boolean; last: Project | null; err: string } | null = null, pan: { x: number; y: number; vx: number; vy: number } | null = null, pinch: { d: number; k: number; at: Pt; cx: number; cy: number } | null = null
const snap = (v: number) => Math.round(v / 50) * 50
svg.addEventListener('pointerdown', (e) => {
  svg.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e)
  if (fingers.size === 2) { if (drag) { show(project); drag = null } pan = null; const [a, b] = [...fingers.values()], r = svg.getBoundingClientRect(), cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + b.clientY) / 2; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), k: view.k, at: toMm({ clientX: cx, clientY: cy }), cx: cx - r.left, cy: cy - r.top }; return }
  const h = (e.target as Element).closest('[data-h]')?.getAttribute('data-h')
  if (h && shown === project) { drag = { h, from: toMm(e), base: project, cmds: [], moved: false, last: null, err: '' }; if (h === 'pool') sel = 'pool'; else if (h.startsWith('item:')) sel = h.slice(5); else if (h.startsWith('v:')) sel = h; drawPlan(); selection() }
  else pan = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }
})
svg.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, e)
  if (pinch && fingers.size >= 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); view.k = clampK((pinch.k * pinch.d) / Math.max(20, d)); view.x = pinch.at[0] - pinch.cx * view.k; view.y = -pinch.at[1] - pinch.cy * view.k; drawPlan(); return }
  if (pan) { view.x = pan.vx - (e.clientX - pan.x) * view.k; view.y = pan.vy - (e.clientY - pan.y) * view.k; drawPlan(); return }
  if (!drag) return
  const q = toMm(e), dx = snap(q[0] - drag.from[0]), dy = snap(q[1] - drag.from[1]); if (!drag.moved && Math.hypot(q[0] - drag.from[0], q[1] - drag.from[1]) < 5 * view.k) return
  drag.moved = true; const [t, id] = drag.h.split(/:(.*)/), o = drag.base.outline, to: Pt = [snap(q[0]), snap(q[1])]
  if (t === 'pool') drag.cmds = [{ op: 'movePool', dx, dy }]
  else if (t === 'item') drag.cmds = [{ op: 'moveItem', id, dx, dy }]
  else if (t === 'v') drag.cmds = [{ op: 'setOutline', points: o.map((v, i) => (i === +id ? to : v)) }]
  else if (t === 'e') drag.cmds = [{ op: 'setOutline', points: [...o.slice(0, +id + 1), to, ...o.slice(+id + 1)] }]
  else { const it = drag.base.items.find((i) => i.id === sel)!, n = +id; let pts = it.pts.map((v, i) => (i === n ? to : v)) as Pt[]
    if (ELEMENTS[it.type].kind === 'area' && isRect(it.pts)) { const c = it.pts[(n + 2) % 4], old = it.pts[n]; pts = it.pts.map((v) => [v[0] === old[0] ? to[0] : c[0], v[1] === old[1] ? to[1] : c[1]]) } drag.cmds = [{ op: 'setItem', id: it.id, points: pts }] }
  const r = apply(drag.base, drag.cmds); if (r.ok) { drag.last = r.project; drag.err = ''; show(r.project, true); drawPlan(); figures() } else drag.err = r.error
})
const end = (e: PointerEvent) => { fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; pan = null; const d = drag; drag = null; if (!d) return; if (d.moved && d.last) { commit(d.last); if (d.err) toast(d.err, true) } else if (d.moved) { settle(); if (d.err) toast(d.err, true) } else if (d.h.startsWith('e:')) toast('Drag this dot to add a corner.') }
svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end)
const clampK = (k: number) => Math.max(0.5, Math.min(400, k))
function zoom(f: number, cx = svg.clientWidth / 2, cy = svg.clientHeight / 2) { const k = clampK(view.k * f); view.x += cx * (view.k - k); view.y += cy * (view.k - k); view.k = k; drawPlan() }
svg.addEventListener('wheel', (e) => { e.preventDefault(); const r = svg.getBoundingClientRect(); zoom(Math.exp(e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top) }, { passive: false })
function selection() {
  const i = project.items.find((q) => q.id === sel), v = sel?.startsWith('v:') && project.outline.length > 3, el = $('#selbar')
  el.hidden = !(i || v) || tab !== 'plan' || shown !== project; if (el.hidden) return
  el.innerHTML = `<b>${i ? esc(ELEMENTS[i.type].name) : 'Corner'}</b><button id="sel-del" type="button">Remove</button>`
  $('#sel-del').onclick = () => { if (i) run({ op: 'removeItem', id: i.id }); else { const n = +sel!.slice(2); sel = null; run({ op: 'setOutline', points: project.outline.filter((_, k) => k !== n) }) } }
}

// ---------- forms ----------
type Field = { id: string; label: string; unit?: string; get: () => number | string | null; set: (v: any) => void; opts?: [string, string][]; step?: number; subject?: Subject; text?: boolean }
const F: Field[] = [], sec: string[] = []
const field = (f: Field) => { F.push(f); return `<label class="f" for="${f.id}"><span>${f.label}</span>${f.opts ? `<select id="${f.id}">${f.opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>` : `<span class="in"><input id="${f.id}" ${f.text ? 'type="text" maxlength="80"' : `type="number" inputmode="decimal" step="${f.step ?? 'any'}"`}>${f.unit ? `<i>${f.unit}</i>` : ''}</span>`}</label>` }
const status = (s: Subject) => `<div class="stat"><label for="st-${s}">Source</label><select id="st-${s}" data-status="${s}"><option value="assumed">Assumed</option><option value="measured">Measured</option><option value="verified">Verified</option></select><label class="lock"><input type="checkbox" id="lk-${s}" data-lock="${s}"> Lock</label></div>`
const group = (t: string, sum: string, body: string, open = false) => sec.push(`<details${open ? ' open' : ''}><summary><b>${t}</b><span data-sum="${sum}"></span></summary><div class="body">${body}</div></details>`)
const B = () => bounds(project.outline), tile = (o: any) => run({ op: 'setTile', ...o })
group('Area', 'area', field({ id: 'a-w', label: 'Width', unit: 'mm', get: () => B().w, set: (v) => run({ op: 'setArea', width: v, depth: B().h }), subject: 'outline' }) + field({ id: 'a-d', label: 'Depth', unit: 'mm', get: () => B().h, set: (v) => run({ op: 'setArea', width: B().w, depth: v }), subject: 'outline' }) + `<p class="note">Drag a corner on the plan to reshape it. Drag a small dot on an edge to add a corner. Typing a size here makes it a rectangle again.</p>` + status('outline'))
group('Pool and coping', 'pool', field({ id: 'p-s', label: 'Shape', opts: [['none', 'No pool'], ['rect', 'Rectangle'], ['round-ends', 'Round ends'], ['oval', 'Oval'], ['L', 'L shape']], get: () => project.pool?.shape ?? 'none', set: (v) => (v === 'none' ? run({ op: 'removePool' }) : run({ op: 'setPool', shape: v })) })
  + field({ id: 'p-w', label: 'Width', unit: 'mm', get: () => project.pool?.w ?? null, set: (v) => run({ op: 'setPool', width: v }) }) + field({ id: 'p-d', label: 'Depth', unit: 'mm', get: () => project.pool?.h ?? null, set: (v) => run({ op: 'setPool', depth: v }) })
  + field({ id: 'p-x', label: 'From west edge', unit: 'mm', get: () => (project.pool ? project.pool.x - B().x0 : null), set: (v) => run({ op: 'setPool', x: v }) }) + field({ id: 'p-y', label: 'From south edge', unit: 'mm', get: () => (project.pool ? project.pool.y - B().y0 : null), set: (v) => run({ op: 'setPool', y: v }) }) + status('pool')
  + field({ id: 'c-w', label: 'Coping width', unit: 'mm', get: () => project.coping.width, set: (v) => run({ op: 'setCoping', width: v }) }) + status('coping'))
group('Tiles', 'tile', field({ id: 't-n', label: 'Material', text: true, get: () => project.tile.name, set: (v) => tile({ name: v }) }) + field({ id: 't-w', label: 'Size east-west', unit: 'mm', get: () => project.tile.w, set: (v) => tile({ width: v }) }) + field({ id: 't-h', label: 'Size north-south', unit: 'mm', get: () => project.tile.h, set: (v) => tile({ height: v }) }) + field({ id: 't-j', label: 'Joint', unit: 'mm', get: () => project.tile.joint, set: (v) => tile({ joint: v }) })
  + field({ id: 't-p', label: 'Pattern', opts: [['grid', 'Straight grid'], ['half', 'Half bond'], ['third', 'Third bond']], get: () => project.tile.pattern, set: (v) => tile({ pattern: v }) }) + field({ id: 't-a', label: 'Angle', unit: '°', get: () => project.tile.angle, set: (v) => tile({ angle: v }) }) + field({ id: 't-x', label: 'Start shift east-west', unit: 'mm', get: () => project.tile.ox, set: (v) => tile({ startX: v }) }) + field({ id: 't-y', label: 'Start shift north-south', unit: 'mm', get: () => project.tile.oy, set: (v) => tile({ startY: v }) })
  + field({ id: 't-m', label: 'Warn when narrower than', unit: 'mm', get: () => project.tile.minCut, set: (v) => edit((p) => (p.tile.minCut = Math.max(0, Math.min(500, v)))) }) + field({ id: 't-k', label: 'Saw blade', unit: 'mm', get: () => project.tile.kerf, set: (v) => edit((p) => (p.tile.kerf = Math.max(0, Math.min(20, v)))) }) + field({ id: 't-b', label: 'Breakage allowance', unit: '%', get: () => project.tile.breakage, set: (v) => edit((p) => (p.tile.breakage = Math.max(0, Math.min(50, v)))) })
  + field({ id: 't-t', label: 'Offcuts may be turned', opts: [['yes', 'Yes'], ['no', 'No, keep the grain']], get: () => (project.tile.turnOffcuts ? 'yes' : 'no'), set: (v) => edit((p) => (p.tile.turnOffcuts = v === 'yes')) }) + status('tile'))
const LN: [LayerId, string][] = [['tile', 'Tile'], ['adhesive', 'Adhesive'], ['screed', 'Screed, minimum'], ['slab', 'Concrete slab'], ['base', 'Road base']]
group('Layers', 'layers', LN.map(([id, n]) => `<div class="pair">${field({ id: 'l-' + id, label: n, unit: 'mm', get: () => layer(project, id).thickness, set: (v) => run({ op: 'setLayer', layer: id, thickness: v }) })}${id === 'tile' ? '' : field({ id: 'w-' + id, label: 'Waste', unit: '%', get: () => layer(project, id).waste, set: (v) => edit((p) => (layer(p, id).waste = Math.max(0, Math.min(100, v)))) })}</div>`).join('')
  + field({ id: 'l-c', label: 'Slab under coping', opts: [['yes', 'Yes'], ['no', 'No']], get: () => (project.levels.slabUnderCoping ? 'yes' : 'no'), set: (v) => edit((p) => (p.levels.slabUnderCoping = v === 'yes')) }) + status('layers'))
group('Levels and falls', 'levels', field({ id: 'v-m', label: 'Paving falls', opts: [['away', 'Away from the pool'], ['0', 'Towards the east'], ['90', 'Towards the north'], ['180', 'Towards the west'], ['270', 'Towards the south'], ['flat', 'No fall']], get: () => (project.levels.mode === 'plane' ? String(project.levels.direction) : project.levels.mode), set: (v) => run({ op: 'setFall', ...(v === 'away' || v === 'flat' ? { mode: v } : { towards: ({ 0: 'east', 90: 'north', 180: 'west', 270: 'south' } as any)[v] }) }) })
  + field({ id: 'v-r', label: 'Fall, 1 in', get: () => project.levels.ratio, set: (v) => run({ op: 'setFall', ratio: v }) }) + field({ id: 'v-s', label: 'Slab', opts: [['flat', 'Flat, fall in the screed'], ['follow', 'Slopes with the paving']], get: () => project.levels.slab, set: (v) => run({ op: 'setSlab', mode: v }) }) + field({ id: 'v-f', label: 'Highest finished level', unit: 'm', get: () => project.levels.finished, set: (v) => run({ op: 'setLevels', finished: v }) })
  + field({ id: 'v-g', label: 'Average ground level', unit: 'm', get: () => project.levels.ground, set: (v) => (v === null ? edit((p) => (p.levels.ground = null)) : run({ op: 'setLevels', ground: v })) }) + field({ id: 'v-x', label: 'Screed limit', unit: 'mm', get: () => project.levels.maxScreed, set: (v) => edit((p) => (p.levels.maxScreed = Math.max(0, v))) }) + field({ id: 'v-i', label: 'Rain intensity', unit: 'mm/h', get: () => project.factors.rain, set: (v) => edit((p) => (p.factors.rain = Math.max(0, v))) }) + `<p class="note">Screed limit and rain intensity are placeholders. Set them from your product data and the design rainfall for your site.</p>` + status('levels'))
group('Add to the plan', 'items', `<div class="adds">${(Object.keys(ELEMENTS) as ElementType[]).map((t) => `<button type="button" data-add="${t}">${ELEMENTS[t].name}</button>`).join('')}</div><p class="note">New items appear on the plan. Drag to place them, and drag their corners to resize.</p>`)
$('#forms').innerHTML = sec.join('')
for (const f of F) { const el = $<HTMLInputElement>('#' + f.id); el.addEventListener('change', () => { if (shown !== project) clearIdeas(); if (f.opts) return f.set(el.value); if (f.text) return f.set(el.value.trim() || f.get()); if (el.value.trim() === '') return f.id === 'v-g' ? f.set(null) : sync(); const v = Number(el.value); Number.isFinite(v) ? f.set(v) : sync() }) }
document.querySelectorAll<HTMLSelectElement>('[data-status]').forEach((e) => (e.onchange = () => edit((p) => (p.status[e.dataset.status as Subject] = e.value as Status))))
document.querySelectorAll<HTMLInputElement>('[data-lock]').forEach((e) => (e.onchange = () => edit((p) => { const s = e.dataset.lock as Subject; p.locks = e.checked ? [...p.locks, s] : p.locks.filter((x) => x !== s) })))
document.querySelectorAll<HTMLButtonElement>('[data-add]').forEach((b) => (b.onclick = () => { const t = b.dataset.add as ElementType, before = new Set(project.items.map((i) => i.id)); if (run({ op: 'addItem', type: t, ...(ELEMENTS[t].kind === 'line' ? { side: t === 'drain' ? 'south' : 'east' } : t === 'house' ? { side: 'north' } : {}) } as Command)) { sel = project.items.find((i) => !before.has(i.id))?.id ?? null; go('plan'); toast(`${ELEMENTS[t].name} added. Drag it into place.`) } }))
function sync() {
  for (const f of F) { const el = $<HTMLInputElement>('#' + f.id), v = f.get(); el.value = v === null ? '' : String(v); if (/^[pc]-[wdxy]$/.test(f.id)) el.disabled = !project.pool }
  document.querySelectorAll<HTMLSelectElement>('[data-status]').forEach((e) => (e.value = project.status[e.dataset.status as Subject])); document.querySelectorAll<HTMLInputElement>('[data-lock]').forEach((e) => (e.checked = project.locks.includes(e.dataset.lock as Subject)))
  const p = project, b = B(), S: Record<string, string> = { area: isRect(p.outline) ? `${num(b.w / 1000)} x ${num(b.h / 1000)} m` : `${p.outline.length} corners`, pool: p.pool ? `${num(p.pool.w / 1000)} x ${num(p.pool.h / 1000)} m` : 'None', tile: `${p.tile.w} x ${p.tile.h} mm`, layers: `${p.layers.reduce((s, l) => s + l.thickness, 0)} mm`, levels: p.levels.mode === 'flat' ? 'No fall' : `1:${p.levels.ratio}`, items: `${p.items.length} on plan` }
  document.querySelectorAll<HTMLElement>('[data-sum]').forEach((e) => (e.textContent = S[e.dataset.sum!]))
  $<HTMLInputElement>('#pname').value = p.name; $<HTMLButtonElement>('#undo').disabled = !past.length; $<HTMLButtonElement>('#redo').disabled = !future.length
}

// ---------- results ----------
function figures() {
  const r = res; $('#figs').innerHTML = [[num(r.area.paving, 1) + ' m²', 'Paving'], [String(r.tilesReuse), `Tiles used, ${r.tilesOrder} to order`], [String(r.layout.narrow), `Cuts under ${shown.tile.minCut} mm`, r.layout.narrow ? 'warn' : ''], [`${Math.round(r.screed.min)}–${Math.round(r.screed.max)} mm`, 'Screed'], [r.rl.formationLow.toFixed(3), 'Lowest formation level, m']].map(([v, l, c]) => `<div class="${c || ''}"><b>${v}</b><span>${l}</span></div>`).join('')
}
function checks() {
  const c = res.checks, bad = c.filter((x) => x.level === 'fix').length; $('#checks').innerHTML = `<h2>${bad ? `${bad} thing${bad > 1 ? 's' : ''} to fix` : 'No errors found by these checks'}</h2><ul>${c.map((x) => `<li class="${x.level}"><span>${{ fix: 'Fix', check: 'Check', info: 'Note' }[x.level]}</span>${esc(x.text)}</li>`).join('')}</ul>`
}
function quantities() {
  const r = res, p = shown, money = (v: number) => '$' + num(v); let g = ''
  $('#qty').innerHTML = `<div class="scroll"><table><thead><tr><th>Item</th><th class="n">Net</th><th class="n">Order</th><th>Unit</th><th>Material rate</th><th>Labour rate</th><th class="n">Cost</th></tr></thead><tbody>${r.rows.map((w, i) => { const k = p.rates[w.key], c = r.cost.lines[i], h = w.group !== g ? `<tr class="g"><th colspan="7">${esc((g = w.group))}</th></tr>` : ''; return `${h}<tr><td><b>${esc(w.item)}</b><small>${esc(w.basis)}</small></td><td class="n">${num(w.net, w.dp)}</td><td class="n">${num(w.order, w.dp)}</td><td>${w.unit}</td>${(['material', 'labour'] as const).map((t) => `<td><input type="number" min="0" step="any" inputmode="decimal" id="r-${w.key}-${t}" data-rate="${w.key}:${t}" aria-label="${esc(w.item)} ${t} rate" value="${k?.[t] ?? ''}" placeholder="$"></td>`).join('')}<td class="n">${c.material === null && c.labour === null ? '<em>Rate needed</em>' : money((c.material || 0) + (c.labour || 0))}</td></tr>` }).join('')}</tbody></table></div>
  <div class="totals"><label for="q-m">Markup % <input id="q-m" type="number" min="0" value="${p.margin}"></label><label for="q-g">GST % <input id="q-g" type="number" min="0" value="${p.gst}"></label><dl><dt>Subtotal</dt><dd>${money(r.cost.subtotal)}</dd><dt>Markup</dt><dd>${money(r.cost.margin)}</dd><dt>GST</dt><dd>${money(r.cost.gst)}</dd><dt>Total</dt><dd class="big">${money(r.cost.total)}</dd></dl></div>
  <p class="note">${r.cost.missing ? `This total is incomplete: ${r.cost.missing} of ${r.rows.length} items have no rate. ` : ''}Material rates multiply the order figure and labour rates multiply the net figure. Enter rates without GST.</p>
  <h2>Cutting list</h2><p class="note">${r.layout.cut + r.layout.shaped} cut pieces come from ${r.stock.length} whole tiles, using straight cuts and a ${p.tile.kerf} mm blade. Without reusing offcuts you would need ${r.tilesNoReuse} tiles in total instead of ${r.tilesReuse}.</p><div class="cuts">${r.cuts.map((c) => `<div class="${c.narrow ? 'warn' : ''}"><b>${c.mark}</b><span>${c.w} x ${c.h}${c.shaped ? ' shaped' : ''}</span><i>${c.count} off</i></div>`).join('')}</div>`
  document.querySelectorAll<HTMLInputElement>('[data-rate]').forEach((e) => (e.onchange = () => { const [k, t] = e.dataset.rate!.split(':') as [string, 'material' | 'labour'], v = e.value.trim() === '' ? null : Math.max(0, Number(e.value)); keep(() => edit((q) => { q.rates[k] = { ...(q.rates[k] ?? { material: null, labour: null }), [t]: Number.isFinite(v as any) ? v : null } })) }))
  $<HTMLInputElement>('#q-m').onchange = (e) => keep(() => edit((q) => (q.margin = Math.max(0, +(e.target as HTMLInputElement).value || 0)))); $<HTMLInputElement>('#q-g').onchange = (e) => keep(() => edit((q) => (q.gst = Math.max(0, +(e.target as HTMLInputElement).value || 0))))
}
/** Redraws while keeping the keyboard focus and scroll position. */
function keep(f: () => void) { const y = $('#qty').scrollTop; setTimeout(() => { const a = document.activeElement?.id; f(); $('#qty').scrollTop = y; if (a) document.getElementById(a)?.focus() }) }
function drawings() { const s = sheets(shown, res); sheetNo = Math.min(sheetNo, s.length - 1); $('#sheetlist').innerHTML = s.map((q, i) => `<button type="button" data-sheet="${i}" aria-pressed="${i === sheetNo}"><b>${q.no}</b> ${esc(q.title)}</button>`).join(''); $('#sheet').innerHTML = toSvg(s[sheetNo]); document.querySelectorAll<HTMLElement>('[data-sheet]').forEach((b) => (b.onclick = () => { sheetNo = +b.dataset.sheet!; drawings() })) }
function render() {
  sync(); figures(); checks(); selection()
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab))); document.querySelectorAll<HTMLElement>('[data-pane]').forEach((e) => (e.hidden = e.dataset.pane !== tab))
  if (tab === 'plan') drawPlan(); if (tab === 'quantities') quantities(); if (tab === 'drawings') drawings()
  if (tab === '3d') { three ||= new View3D($('#three')); if (!three.ok) $('#three').textContent = 'This browser cannot show 3D. The plan and drawings still work.'; else if (stale3d) { three.build(shown, res); stale3d = false } }
}
function go(t: Tab) { tab = t; try { history.replaceState(null, '', '#' + t) } catch { /* framed */ } render() }
document.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => (b.onclick = () => go(b.dataset.tab as Tab)))
$('#legend3').innerHTML = [['tile', 'Tiles and coping'], ['adhesive', 'Adhesive'], ['screed', 'Screed'], ['slab', 'Slab'], ['base', 'Road base'], ['pool', 'Pool'], ['items', 'Everything else']].map(([k, n]) => `<label><input type="checkbox" id="s3-${k}" data-layer="${k}" checked> ${n}</label>`).join('')
document.querySelectorAll<HTMLInputElement>('[data-layer]').forEach((e) => (e.onchange = () => { if (!three) return; e.checked ? three.hidden.delete(e.dataset.layer!) : three.hidden.add(e.dataset.layer!); three.build(shown, res) }))
$<HTMLInputElement>('#explode').oninput = (e) => { if (!three) return; three.explode = +(e.target as HTMLInputElement).value / 100; three.build(shown, res) }
document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => (b.onclick = () => three?.view(b.dataset.view as any)))
$('#zin').onclick = () => zoom(0.8); $('#zout').onclick = () => zoom(1.25); $('#zfit').onclick = () => { fit(); drawPlan() }

// ---------- best start ----------
async function best(auto = false) {
  if (project.locks.includes('tile')) return toast('Tiles are locked. Unlock them first.', true)
  const b = $<HTMLButtonElement>('#best'), from = project, B0 = bounds(project.outline); if (b.disabled) return; b.disabled = true
  let out: Option[] = []
  try { const g = optimise(res.paving, [B0.x0, B0.y0], project.tile); for (;;) { const s = g.next(); if (s.done) { out = s.value; break } b.textContent = `Trying layouts, ${Math.round((s.value as number) * 100)}%`; await new Promise((q) => setTimeout(q)); if (project !== from) return } }
  finally { b.disabled = false; b.textContent = 'Find best start' }
  const cmd = (o: Option): Command => ({ op: 'setTile', width: o.w, height: o.h, startX: o.ox, startY: o.oy })
  if (auto) { const r = apply(project, [cmd(out[0])]); if (r.ok) { commit(r.project); toast(`Best start found: ${out[0].narrow} narrow cuts, ${out[0].tiles} tiles.`) } return }
  ideas = out.map((o, i) => ({ title: `${o.w} x ${o.h}, shift ${o.ox}, ${o.oy}`, why: i ? 'Best result with the tiles turned the other way.' : 'Best result found: fewest narrow cuts, then fewest tiles.', fresh: false, commands: [cmd(o)] })); reply = `Now: ${res.layout.narrow} narrow cuts, ${res.tilesReuse} tiles, ${res.layout.cut + res.layout.shaped} cut pieces.`; pick(0)
}
$('#best').onclick = () => void best()

// ---------- prompt ----------
let ideas: Idea[] = [], reply = '', picked = -1, missed: string[] = []
const real = (i: Idea) => apply(i.fresh ? { ...blank(), rates: copy(project.rates), margin: project.margin, gst: project.gst } : project, i.commands)
function clearIdeas() { ideas = []; reply = ''; missed = []; picked = -1; if (shown !== project) { shown = project; res = calc(project); stale3d = true } drawIdeas() }
function pick(n: number) { picked = n; const r = real(ideas[n]); if (r.ok) { show(r.project); if (ideas[n].fresh) view.set = false } drawIdeas(); render() }
function drawIdeas() {
  const el = $('#ideas'); el.hidden = !(ideas.length || reply || missed.length); $('#banner').hidden = shown === project
  el.innerHTML = (reply ? `<p>${esc(reply)}</p>` : '') + (missed.length ? `<p class="miss">Not understood: ${missed.map((m) => `"${esc(m)}"`).join(', ')}</p>` : '') + ideas.map((i, n) => { const r = real(i), c = r.ok ? calc(r.project) : null, f = c?.checks.filter((x) => x.level === 'fix').length; return `<article class="${n === picked ? 'on' : ''}"><button type="button" class="pick" data-pick="${n}" ${r.ok ? '' : 'disabled'}><b>${esc(i.title)}</b>${i.why ? `<span>${esc(i.why)}</span>` : ''}<small>${c ? `${num(c.area.paving, 1)} m² paving, ${c.tilesReuse} tiles, ${c.layout.narrow} narrow cuts, ${f ? `${f} to fix` : 'no errors found'}` : esc((r as any).error)}</small></button>${n === picked ? `<ul>${i.commands.slice(0, 14).map((q) => `<li>${esc(describe(q))}</li>`).join('')}</ul><div class="row"><button type="button" class="go" data-use>Apply</button><button type="button" data-drop>Discard</button></div>` : ''}</article>` }).join('') + (picked < 0 && el.hidden === false ? '<div class="row"><button type="button" data-drop>Close</button></div>' : '')
  el.querySelectorAll<HTMLElement>('[data-pick]').forEach((b) => (b.onclick = () => pick(+b.dataset.pick!)))
  el.querySelector<HTMLElement>('[data-use]')?.addEventListener('click', () => { const i = ideas[picked], r = real(i); if (!r.ok) return toast(r.error, true); const more = i.commands.some((c) => c.op === 'findBestStart'); ideas = []; reply = ''; missed = []; picked = -1; view.set = view.set && !i.fresh; commit(r.project); drawIdeas(); $<HTMLTextAreaElement>('#ask').value = ''; if (more) void best(true); else toast('Applied. Undo takes it all back in one step.') })
  el.querySelector<HTMLElement>('[data-drop]')?.addEventListener('click', () => { clearIdeas(); render() })
}
async function ask(text: string) {
  if (!text.trim()) return; if (busy) { busy.abort(); return } clearIdeas()
  const btn = $<HTMLButtonElement>('#send')
  if (claudeAsk && $<HTMLInputElement>('#useai').checked) {
    busy = new AbortController(); btn.textContent = 'Stop'; $('#think').hidden = false
    try {
      let a = await askClaude(claudeAsk, text, project, res, '', busy.signal)
      const errs = a.ideas.map(real); if (errs.length && errs.every((r) => !r.ok)) a = await askClaude(claudeAsk, text, project, res, (errs[0] as any).error, busy.signal)
      ideas = a.ideas; reply = a.reply || (ideas.length ? '' : 'Claude had no change to suggest.')
    } catch (e: any) { if (busy.signal.aborted) return; local(text); reply = `Claude could not answer${e?.code ? ` (${String(e.code).replace(/_/g, ' ')})` : ''}, so this used the built-in reader.` }
    finally { busy = null; btn.textContent = 'Show me'; $('#think').hidden = true }
  } else local(text)
  const n = ideas.findIndex((i) => real(i).ok); if (n >= 0) pick(n); else { drawIdeas(); render() }
}
function local(text: string) { const r = parse(text); missed = r.missed; ideas = r.commands.length ? [{ title: r.fresh ? 'New design' : 'Your change', why: '', fresh: r.fresh, commands: r.commands }] : []; reply = ideas.length ? '' : 'Try something like "8 x 4 m pool, 300 mm coping, fall 1:80 to the south".' }
$<HTMLFormElement>('#askform').onsubmit = (e) => { e.preventDefault(); void ask($<HTMLTextAreaElement>('#ask').value) }
$('#ask').addEventListener('keydown', (e: any) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(e.target.value) } })
document.querySelectorAll<HTMLElement>('[data-try]').forEach((b) => (b.onclick = () => { $<HTMLTextAreaElement>('#ask').value = b.textContent!; void ask(b.textContent!) }))

// ---------- files ----------
async function save(name: string, data: Blob) {
  try { if (saver) await saver.save({ filename: name, data }); else if (window.claude) return toast('Saving files is not available in this view.', true); else { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4) } } catch (e: any) { toast(e?.code === 'declined' || e?.code === 'cancelled' ? 'File not saved.' : 'The file could not be saved.', true) }
}
document.querySelectorAll<HTMLElement>('[data-save]').forEach((b) => (b.onclick = () => {
  ($('#files') as HTMLDetailsElement).open = false; if (shown !== project) clearIdeas()
  const n = project.name.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'project', r = calc(project), t = b.dataset.save
  try { if (t === 'pdf') void save(n + '.pdf', toPdf(sheets(project, r))); if (t === 'dxf') void save(n + '.dxf', new Blob([toDxf(project, r)], { type: 'image/vnd.dxf' })); if (t === 'xlsx') void save(n + '.xlsx', new Blob([toXlsx(project, r) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); if (t === 'json') void save(n + '.json', new Blob([JSON.stringify(project, null, 1)], { type: 'application/json' })) } catch (e) { console.error(e); toast('That file could not be made.', true) }
}))
$<HTMLInputElement>('#open').onchange = async (e) => { const i = e.target as HTMLInputElement, f = i.files?.[0]; i.value = ''; if (!f) return; let p: Project | null = null; try { p = load(JSON.parse(await f.text())) } catch { /* not JSON */ } if (!p) return toast('That is not a project file from this program.', true); ($('#files') as HTMLDetailsElement).open = false; clearIdeas(); view.set = false; commit(p); toast('Project opened.') }
$('#newp').onclick = () => { ($('#files') as HTMLDetailsElement).open = false; clearIdeas(); view.set = false; commit(blank()); toast('New project started. Undo brings the last one back.') }
$('#samp').onclick = () => { ($('#files') as HTMLDetailsElement).open = false; clearIdeas(); view.set = false; commit(sample()) }
$('#undo').onclick = undo; $('#redo').onclick = redo; $<HTMLInputElement>('#pname').onchange = (e) => run({ op: 'setName', name: (e.target as HTMLInputElement).value })
document.addEventListener('keydown', (e) => { const t = e.target as HTMLElement; if (/INPUT|TEXTAREA|SELECT/.test(t.tagName)) return; const z = (e.ctrlKey || e.metaKey) && e.key.toLowerCase(); if (z === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo() } else if (z === 'y') { e.preventDefault(); redo() } else if ((e.key === 'Delete' || e.key === 'Backspace') && tab === 'plan' && !$('#selbar').hidden) { e.preventDefault(); $('#sel-del').click() } else if (e.key === 'Escape') { sel = null; render() } })
document.addEventListener('click', (e) => { const d = $('#files') as HTMLDetailsElement; if (d.open && !d.contains(e.target as Node)) d.open = false })
new ResizeObserver(() => { if (tab === 'plan') drawPlan() }).observe(svg)
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (['plan', '3d', 'drawings', 'quantities'].includes(h) && h !== tab) { tab = h as Tab; render() } })

function start(d: any) {
  let saved: any = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null') } catch { /* unavailable */ }
  project = load(d?.project) || load(saved) || sample(); shown = project; res = calc(project)
  const h = location.hash.slice(1); if (['plan', '3d', 'drawings', 'quantities'].includes(d?.tab || h)) tab = d?.tab || h; if (d?.ask) $<HTMLTextAreaElement>('#ask').value = d.ask; render()
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ project, tab, ask: $<HTMLTextAreaElement>('#ask').value }))
if (hot?.ready) hot.ready(start); else start(hot?.data)
if (window.claude?.use) {
  window.claude.use('sample').then((s: any) => { claudeAsk = s; $('#airow').hidden = !s; $('#noai').hidden = !!s }).catch(() => {})
  window.claude.use('downloads').then((s: any) => { saver = s }).catch(() => {})
}
