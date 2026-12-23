// Figures, checks, quantities, drawing sheets and the 3D pane.
import { stages } from '../engine/stages'
import { num, sheets, toSvg } from '../sheets'
import { type Info, View3D } from '../view3d'
import { sync } from './forms'
import { drawPlan, fit, selection, zoom } from './plan'
import { $, edit, esc, S, type Tab } from './state'
export let three: View3D | null = null
let stage = -1 // -1 shows the finished job
export function figures() {
  const main = S.res, r = main.extras.find((e) => e.id === S.area)?.res ?? main, t = main.total, h = main.house; $('#figs').innerHTML = [[num(t.paving, 1) + ' m²', main.extras.length ? 'Paving, all areas' : 'Paving'], [String(t.tiles), `Tiles used, ${t.order} to order`], [String(t.narrow), `Cuts under ${S.shown.tile.minCut} mm`, t.narrow ? 'warn' : ''], ...(h ? [[num(h.q.floor, 1) + ' m²', 'House floor']] : []), ...(main.earth ? [[`${num(main.earth.cut, 1)} / ${num(main.earth.fill, 1)} m³`, 'Cut / fill']] : []), [`${Math.round(r.screed.min)}–${Math.round(r.screed.max)} mm`, 'Screed'], [r.rl.formationLow.toFixed(3), 'Lowest formation level, m']].map(([v, l, c]) => `<div class="${c || ''}"><b>${v}</b><span>${l}</span></div>`).join('')
}
function checks() {
  const c = S.res.checks, bad = c.filter((x) => x.level === 'fix').length; $('#checks').innerHTML = `<h2>${bad ? `${bad} thing${bad > 1 ? 's' : ''} to fix` : 'No errors found by these checks'}</h2><ul>${c.map((x) => `<li class="${x.level}"><span>${{ fix: 'Fix', check: 'Check', info: 'Note' }[x.level]}</span>${esc(x.text)}</li>`).join('')}</ul>`
}
function quantities() {
  const r = S.res, p = S.shown, money = (v: number) => '$' + num(v); let g = ''
  $('#qty').innerHTML = `<div class="scroll"><table><thead><tr><th>Item</th><th class="n">Net</th><th class="n">Order</th><th>Unit</th><th>Material rate</th><th>Labour rate</th><th class="n">Cost</th></tr></thead><tbody>${r.rows.map((w, i) => { const k = p.rates[w.key], c = r.cost.lines[i], h = w.group !== g ? `<tr class="g"><th colspan="7">${esc((g = w.group))}</th></tr>` : ''; return `${h}<tr><td><b>${esc(w.item)}</b><small>${esc(w.basis)}</small></td><td class="n">${num(w.net, w.dp)}</td><td class="n">${num(w.order, w.dp)}</td><td>${w.unit}</td>${(['material', 'labour'] as const).map((t) => `<td><input type="number" min="0" step="any" inputmode="decimal" id="r-${w.key}-${t}" data-rate="${w.key}:${t}" aria-label="${esc(w.item)} ${t} rate" value="${k?.[t] ?? ''}" placeholder="$"></td>`).join('')}<td class="n">${c.material === null && c.labour === null ? '<em>Rate needed</em>' : money((c.material || 0) + (c.labour || 0))}</td></tr>` }).join('')}</tbody></table></div>
  <div class="totals"><label for="q-m">Markup % <input id="q-m" type="number" min="0" value="${p.margin}"></label><label for="q-g">GST % <input id="q-g" type="number" min="0" value="${p.gst}"></label><dl><dt>Subtotal</dt><dd>${money(r.cost.subtotal)}</dd><dt>Markup</dt><dd>${money(r.cost.margin)}</dd><dt>GST</dt><dd>${money(r.cost.gst)}</dd><dt>Total</dt><dd class="big">${money(r.cost.total)}</dd></dl></div>
  <p class="note">${r.cost.missing ? `This total is incomplete: ${r.cost.missing} of ${r.rows.length} items have no rate. ` : ''}Material rates multiply the order figure and labour rates multiply the net figure. Enter rates without GST.</p>
  ${r.pipes.length ? `<h2>Pipes and cables</h2><p class="note">Levels are to the centre of the pipe. Depth and fall come from what you enter on the plan, not from a hydraulic design.</p><div class="scroll"><table><thead><tr><th>Route</th><th class="n">Size</th><th class="n">Length</th><th class="n">Start level</th><th class="n">End level</th><th class="n">Drop</th></tr></thead><tbody>${r.pipes.map((q) => `<tr><td>${esc(q.item.id)}</td><td class="n">${q.item.dia ?? ''} ${q.item.dia ? 'mm' : 'default'}</td><td class="n">${num(q.length)} m</td><td class="n">${q.start.toFixed(3)}</td><td class="n">${q.end.toFixed(3)}</td><td class="n">${Math.round(q.drop)} mm</td></tr>`).join('')}</tbody></table></div>` : ''}
  <h2>Construction stages</h2><p class="note">Every quantity above belongs to one stage. No durations are given because crew output has not been entered.</p><ol class="stages">${stages(p, r.rows).map((q, i) => `<li><b>${esc(q.name)}</b><button type="button" data-stage="${i}">Show in 3D</button><span>${q.rows.map((w) => `${esc(w.item)} ${num(w.net, w.dp)} ${w.unit}`).join(', ') || 'No measured quantity'}</span><small>${esc(q.holds.join('. '))}</small></li>`).join('')}</ol>
  ${[{ name: 'Cutting list', r }, ...r.extras.map((e) => ({ name: `Cutting list, ${e.name}`, r: e.res }))].map((x) => cutting(x.name, x.r)).join('')}`
  document.querySelectorAll<HTMLElement>('[data-stage]').forEach((b) => (b.onclick = () => { stage = +b.dataset.stage!; go('3d') }))
  document.querySelectorAll<HTMLInputElement>('[data-rate]').forEach((e) => (e.onchange = () => { const [k, t] = e.dataset.rate!.split(':') as [string, 'material' | 'labour'], v = e.value.trim() === '' ? null : Math.max(0, Number(e.value)); keep(() => edit((q) => { q.rates[k] = { ...(q.rates[k] ?? { material: null, labour: null }), [t]: Number.isFinite(v as any) ? v : null } })) }))
  $<HTMLInputElement>('#q-m').onchange = (e) => keep(() => edit((q) => (q.margin = Math.max(0, +(e.target as HTMLInputElement).value || 0)))); $<HTMLInputElement>('#q-g').onchange = (e) => keep(() => edit((q) => (q.gst = Math.max(0, +(e.target as HTMLInputElement).value || 0))))
}
/** Redraws while keeping the keyboard focus and scroll position. */
function keep(f: () => void) { const y = $('#qty').scrollTop; setTimeout(() => { const a = document.activeElement?.id; f(); $('#qty').scrollTop = y; if (a) document.getElementById(a)?.focus() }) }
const cutting = (name: string, r: typeof S.res) => `<h2>${esc(name)}</h2><p class="note">${r.layout.cut + r.layout.shaped} cut pieces come from ${r.stock.length} whole tiles, using straight cuts and a ${S.shown.tile.kerf} mm blade. Without reusing offcuts you would need ${r.tilesNoReuse} tiles in total instead of ${r.tilesReuse}.</p><div class="cuts">${r.cuts.map((c) => `<div class="${c.narrow ? 'warn' : ''}"><b>${c.mark}</b><span>${c.w} x ${c.h}${c.shaped ? ' shaped' : ''}</span><i>${c.count} off</i></div>`).join('')}</div>`
function drawings() { const s = sheets(S.shown, S.res); S.sheet = Math.min(S.sheet, s.length - 1); $('#sheetlist').innerHTML = s.map((q, i) => `<button type="button" data-sheet="${i}" aria-pressed="${i === S.sheet}"><b>${q.no}</b> ${esc(q.title)}</button>`).join(''); $('#sheet').innerHTML = toSvg(s[S.sheet]); document.querySelectorAll<HTMLElement>('[data-sheet]').forEach((b) => (b.onclick = () => { S.sheet = +b.dataset.sheet!; drawings() })) }
export function render() {
  sync(); figures(); checks(); selection()
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === S.tab))); document.querySelectorAll<HTMLElement>('[data-pane]').forEach((e) => (e.hidden = e.dataset.pane !== S.tab))
  if (S.tab === 'plan') drawPlan(); if (S.tab === 'quantities') quantities(); if (S.tab === 'drawings') drawings()
  if (S.tab === '3d') { three ||= make(); if (!three.ok) $('#three').textContent = 'This browser cannot show 3D. The plan and drawings still work.'; else { setStage(); if (S.stale3d) { three.build(S.shown, S.res); S.stale3d = false; if (S.sel) three.select(S.sel) } else three.refresh() } }
}
function make() { const v = new View3D($('#three')); v.onPick = info; v.onStill = (d) => { $('#three').dataset.still = String(d) }; return v }
/** Details of the part that was tapped in 3D. */
function info(i: Info | null) {
  const el = $('#info'); el.hidden = !i; if (!i) return
  el.innerHTML = `<b>${esc(i.title)}</b><dl>${i.rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl><div class="row">${i.id ? '<button type="button" id="info-plan">Show on plan</button>' : ''}<button type="button" id="info-x">Close</button></div>`
  $('#info-x').onclick = () => (el.hidden = true); if (i.id) $('#info-plan').onclick = () => { S.sel = i.id!; go('plan') }
}
function setStage() {
  const L = stages(S.shown, S.res.rows), n = L.length; stage = Math.min(stage, n - 1); const s = L[stage], t = $<HTMLInputElement>('#stg'); t.max = String(n); t.value = String(stage < 0 ? n : stage)
  three!.stage = s ? { done: new Set(L.slice(0, stage).flatMap((q) => q.tags)), now: new Set(s.tags) } : null
  t.setAttribute('aria-valuetext', s ? s.name : 'Finished'); $('#stg-name').innerHTML = s ? `<b>${stage + 1} of ${n}: ${esc(s.name)}</b> <span>${s.rows.map((w) => `${esc(w.item)} ${num(w.net, w.dp)} ${w.unit}`).join(', ')}</span><small>${esc(s.holds.join('. '))}</small>` : '<b>Finished job</b> <span>Move the slider to see it built step by step.</span>'
}
const toStage = (v: number) => { const n = +$<HTMLInputElement>('#stg').max; stage = v >= n ? -1 : Math.max(0, v); if (three?.ok) { setStage(); three.refresh() } }
$<HTMLInputElement>('#stg').oninput = (e) => toStage(+(e.target as HTMLInputElement).value)
$('#stg-a').onclick = () => toStage(+$<HTMLInputElement>('#stg').value - 1); $('#stg-b').onclick = () => toStage(+$<HTMLInputElement>('#stg').value + 1)
$<HTMLInputElement>('#cut').oninput = (e) => { if (three) { three.cut = +(e.target as HTMLInputElement).value; three.refresh() } }
export function go(t: Tab) { S.tab = t; try { history.replaceState(null, '', '#' + t) } catch { /* framed */ } render() }
document.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => (b.onclick = () => go(b.dataset.tab as Tab)))
const PARTS: [string, string][] = [['tile coping', 'Tiles and coping'], ['adhesive', 'Adhesive'], ['screed drain', 'Screed and drains'], ['slab', 'Slab'], ['base dig', 'Road base'], ['services', 'Pipes and cables'], ['pool', 'Pool'], ['ground', 'Ground'], ['h-roof', 'House roof'], ['h-walls h-floor h-fit existing', 'House'], ['retain finish post', 'Everything else'], ['dress', 'Trees and furniture (for looks only)']]
$('#legend3').innerHTML = PARTS.map(([k, n], i) => `<label><input type="checkbox" id="s3-${i}" data-layer="${k}" checked> ${n}</label>`).join('') + '<label><input type="checkbox" id="s3-marks"> Mark thin cuts in orange</label>'
$<HTMLInputElement>('#s3-marks').onchange = (e) => { if (three?.ok) { three.marks = (e.target as HTMLInputElement).checked; three.build(S.shown, S.res) } }
$<HTMLSelectElement>('#light3').onchange = (e) => { if (three?.ok) { three.light((e.target as HTMLSelectElement).value as any); three.build(S.shown, S.res) } }
document.querySelectorAll<HTMLInputElement>('[data-layer]').forEach((e) => (e.onchange = () => { if (!three) return; for (const t of e.dataset.layer!.split(' ')) e.checked ? three.hidden.delete(t) : three.hidden.add(t); three.refresh() }))
$<HTMLInputElement>('#explode').oninput = (e) => { if (!three) return; three.explode = +(e.target as HTMLInputElement).value / 100; three.build(S.shown, S.res) }
const full = (on: boolean) => { document.body.classList.toggle('full', on); $('#full').setAttribute('aria-pressed', String(on)); $('#full').textContent = on ? 'Exit full screen' : 'Full screen' }
$('#full').onclick = () => full(!document.body.classList.contains('full')); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') full(false) })
document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => (b.onclick = () => three?.view(b.dataset.view as any)))
$('#zin').onclick = () => zoom(0.8); $('#zout').onclick = () => zoom(1.25); $('#zfit').onclick = () => { fit(); drawPlan() }

