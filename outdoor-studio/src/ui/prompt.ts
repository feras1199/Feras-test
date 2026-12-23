// Plain-language requests, ideas to compare, and the best tile start search.
import { askClaude, type Idea } from '../ai'
import { calc, type Result } from '../engine/calc'
import { apply, type Command, describe } from '../engine/commands'
import { bounds, paths, type Pt } from '../engine/geometry'
import { blank, type Project } from '../engine/model'
import { parse } from '../engine/parse'
import { optimise, type Option } from '../engine/tiles'
import { num } from '../sheets'
import { refit } from './plan'
import { $, commit, copy, cur, esc, hooks, S, show, toast } from './state'
let claudeAsk: any = null, busy: AbortController | null = null
export const useClaude = (s: any) => { claudeAsk = s; $('#airow').hidden = !s; $('#noai').hidden = !!s }
export async function best(auto = false) {
  if (S.project.locks.includes('tile')) return toast('Tiles are locked. Unlock them first.', true)
  const b = $<HTMLButtonElement>('#best'), from = S.project, area = S.area ?? undefined, goal = $<HTMLSelectElement>('#goal').value as 'fewest' | 'widest', now = S.res.extras.find((e) => e.id === area)?.res ?? S.res, T = cur().tile, B0 = bounds(cur().outline); if (b.disabled) return; b.disabled = true
  let out: Option[] = []
  try { const g = optimise(now.paving, [B0.x0, B0.y0], T, goal); for (;;) { const s = g.next(); if (s.done) { out = s.value; break } b.textContent = `Trying layouts, ${Math.round((s.value as number) * 100)}%`; await new Promise((q) => setTimeout(q)); if (S.project !== from) return } }
  finally { b.disabled = false; b.textContent = 'Find best start' }
  const cmd = (o: Option): Command => ({ op: 'setTile', area, width: o.w, height: o.h, startX: o.ox, startY: o.oy })
  if (auto) { const r = apply(S.project, [cmd(out[0])]); if (r.ok) { commit(r.project); toast(`Best start found: ${out[0].narrow} narrow cuts, ${out[0].tiles} tiles.`) } return }
  ideas = out.map((o, i) => ({ title: `${o.w} x ${o.h}, shift ${o.ox}, ${o.oy}`, why: `Smallest piece ${o.edge} mm. ` + (i ? 'Best with the tiles turned the other way.' : goal === 'widest' ? 'No narrow cuts if possible, then the widest edge pieces.' : 'Fewest narrow cuts, then fewest tiles.'), fresh: false, commands: [cmd(o)] })); reply = `Now: ${now.layout.narrow} narrow cuts, ${now.tilesReuse} tiles, ${now.layout.cut + now.layout.shaped} cut pieces.`; pick(0)
}
$('#best').onclick = () => void best()

// ---------- prompt ----------
let ideas: Idea[] = [], reply = '', picked = -1, missed: string[] = []
const real = (i: Idea) => apply(i.fresh ? { ...blank(), rates: copy(S.project.rates), margin: S.project.margin, gst: S.project.gst } : S.project, i.commands)
/** Shows ready-made options in the ideas list. */
export function offer(list: Idea[], say: string) { clearIdeas(); ideas = list; reply = say; const n = ideas.findIndex((i) => real(i).ok); if (n >= 0) pick(n); else drawIdeas(); $('#ideas').scrollIntoView({ block: 'nearest' }) }
export function clearIdeas() { ideas = []; reply = ''; missed = []; picked = -1; if (S.shown !== S.project) { S.shown = S.project; S.res = calc(S.project); S.stale3d = true } drawIdeas() }
function pick(n: number) { picked = n; const r = real(ideas[n]); if (r.ok) { show(r.project); if (ideas[n].fresh || ideas[n].commands.some((c) => ['makeHouse', 'addArea', 'setSpots'].includes(c.op))) refit() } drawIdeas(); hooks.render() }
function drawIdeas() {
  const el = $('#ideas'); el.hidden = !(ideas.length || reply || missed.length); $('#banner').hidden = S.shown === S.project
  el.innerHTML = (reply ? `<p>${esc(reply)}</p>` : '') + (missed.length ? `<p class="miss">Not understood: ${missed.map((m) => `"${esc(m)}"`).join(', ')}</p>` : '') + ideas.map((i, n) => { const r = real(i), c = r.ok ? calc(r.project) : null, f = c?.checks.filter((x) => x.level === 'fix').length; return `<article class="${n === picked ? 'on' : ''}"><button type="button" class="pick" data-pick="${n}" ${r.ok ? '' : 'disabled'}><b>${esc(i.title)}</b>${i.why ? `<span>${esc(i.why)}</span>` : ''}${c && ideas.length > 1 && r.ok ? thumb(r.project, c) : ''}<small>${c ? `${c.house && i.commands.some((q) => /ouse|oom/.test(q.op)) ? `${c.house.rooms.filter((q) => q.type !== 'outdoor').length} rooms, ${num(c.house.q.floor, 1)} m² house` : `${num(c.total.paving, 1)} m² paving, ${c.total.tiles} tiles, ${c.total.narrow} narrow cuts`}, ${f ? `${f} to fix` : 'no errors found'}` : esc((r as any).error)}</small></button>${n === picked ? `<ul>${i.commands.slice(0, 14).map((q) => `<li>${esc(describe(q))}</li>`).join('')}</ul><div class="row"><button type="button" class="go" data-use>Apply</button><button type="button" data-drop>Discard</button></div>` : ''}</article>` }).join('') + (picked < 0 && el.hidden === false ? '<div class="row"><button type="button" data-drop>Close</button></div>' : '')
  el.querySelectorAll<HTMLElement>('[data-pick]').forEach((b) => (b.onclick = () => pick(+b.dataset.pick!)))
  el.querySelector<HTMLElement>('[data-use]')?.addEventListener('click', () => { const i = ideas[picked], r = real(i); if (!r.ok) return toast(r.error, true); const more = i.commands.some((c) => c.op === 'findBestStart'); ideas = []; reply = ''; missed = []; picked = -1; if (i.fresh) refit(); commit(r.project); drawIdeas(); $<HTMLTextAreaElement>('#ask').value = ''; if (more) void best(true); else toast('Applied. Undo takes it all back in one step.') })
  el.querySelector<HTMLElement>('[data-drop]')?.addEventListener('click', () => { clearIdeas(); hooks.render() })
}
/** Small picture of an option, so they can be compared at a glance. */
function thumb(p: Project, r: Result) {
  const q = bounds([...p.outline, ...p.areas.flatMap((a) => a.outline), ...(r.house ? r.house.footprint.flatMap((g) => g.outer) : [])]), d = (g: Pt[][]) => g.map((v) => 'M' + v.map((z) => `${Math.round(z[0])} ${Math.round(-z[1])}`).join('L') + 'Z').join('')
  return `<svg class="thumb" viewBox="${q.x0 - 200} ${-q.y1 - 200} ${q.w + 400} ${q.h + 400}" aria-hidden="true"><path class="t-full" d="${d([p.outline, ...p.areas.map((a) => a.outline)])}"/>${r.pool ? `<path class="pool" d="${d([r.pool])}"/>` : ''}${r.house ? `<path class="h-floor" d="${d(r.house.footprint.map((g) => g.outer))}"/>${r.house.rooms.map((z) => `<path class="room r-${z.type}" d="${d([[[z.box.x, z.box.y], [z.box.x + z.box.w, z.box.y], [z.box.x + z.box.w, z.box.y + z.box.h], [z.box.x, z.box.y + z.box.h]]])}"/>`).join('')}<path class="h-wall" d="${d(paths(r.house.shell))}"/>` : ''}${p.items.filter((i) => ['garden', 'deck', 'house'].includes(i.type)).map((i) => `<path class="a-${i.type}" d="${d([i.pts])}"/>`).join('')}</svg>`
}
async function ask(text: string) {
  if (!text.trim()) return; if (busy) { busy.abort(); return } clearIdeas()
  const btn = $<HTMLButtonElement>('#send')
  if (claudeAsk && $<HTMLInputElement>('#useai').checked) {
    busy = new AbortController(); btn.textContent = 'Stop'; $('#think').hidden = false
    try {
      let a = await askClaude(claudeAsk, text, S.project, S.res, '', busy.signal)
      const errs = a.ideas.map(real); if (errs.length && errs.every((r) => !r.ok)) a = await askClaude(claudeAsk, text, S.project, S.res, (errs[0] as any).error, busy.signal)
      ideas = a.ideas; reply = a.reply || (ideas.length ? '' : 'Claude had no change to suggest.')
    } catch (e: any) { if (busy.signal.aborted) return; local(text); reply = `Claude could not answer${e?.code ? ` (${String(e.code).replace(/_/g, ' ')})` : ''}, so this used the built-in reader.` }
    finally { busy = null; btn.textContent = 'Show me'; $('#think').hidden = true }
  } else local(text)
  const n = ideas.findIndex((i) => real(i).ok); if (n >= 0) pick(n); else { drawIdeas(); hooks.render() }
}
function local(text: string) { const r = parse(text); missed = r.missed; const house = r.commands.some((c) => c.op === 'makeHouse'); ideas = !r.commands.length ? [] : Array.from({ length: house ? 3 : 1 }, (_, n) => ({ title: house ? `House plan ${n + 1}` : r.fresh ? 'New design' : 'Your change', why: '', fresh: r.fresh, commands: r.commands.map((c) => (c.op === 'makeHouse' ? { ...c, choice: n } : c)) })); reply = ideas.length ? '' : 'Try something like "8 x 4 m pool, 300 mm coping, fall 1:80 to the south".' }
$<HTMLFormElement>('#askform').onsubmit = (e) => { e.preventDefault(); void ask($<HTMLTextAreaElement>('#ask').value) }
$('#ask').addEventListener('keydown', (e: any) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(e.target.value) } })
document.querySelectorAll<HTMLElement>('[data-try]').forEach((b) => (b.onclick = () => { $<HTMLTextAreaElement>('#ask').value = b.textContent!; void ask(b.textContent!) }))

