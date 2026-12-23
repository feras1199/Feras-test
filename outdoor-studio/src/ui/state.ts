// One place holds the project, what is on screen, and undo history.
import { calc, type Result } from '../engine/calc'
import { apply, type Command } from '../engine/commands'
import { type Project, sample, view as areaView } from '../engine/model'
export const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as unknown as T
export const esc = (s: any) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
export const KEY = 'outdoor-studio-project', TABS = ['plan', '3d', 'drawings', 'quantities'] as const
export type Tab = (typeof TABS)[number]
const first = sample()
export const S = { project: first, shown: first, res: calc(first) as Result, past: [] as Project[], future: [] as Project[], tab: 'plan' as Tab, sel: null as string | null, area: null as string | null, sheet: 0, stale3d: true, fitted: false }
export const hooks = { render: () => {}, clearIdeas: () => {}, best: (_auto: boolean) => {} }
/** The area being edited, seen as a project of its own. */
export const cur = () => areaView(S.project, S.area)
export const store = () => { try { localStorage.setItem(KEY, JSON.stringify(S.project)) } catch { /* private window */ } }
export function commit(next: Project) { S.past.push(S.project); if (S.past.length > 100) S.past.shift(); S.future = []; S.project = next; settle() }
export function settle() {
  const p = S.project; S.shown = p; S.res = calc(p); S.stale3d = true; if (S.area && !p.areas.some((a) => a.id === S.area)) S.area = null
  const s = S.sel; if (s && !(p.items.some((i) => i.id === s) || (s === 'pool' && p.pool) || (s.startsWith('v:') && +s.slice(2) < cur().outline.length) || (s === 'area' && S.area) || (s === 'house' && p.building) || S.res.house?.rooms.some((r) => 'room:' + r.id === s))) S.sel = null
  store(); hooks.render()
}
export function show(p: Project, quick = false) { S.shown = p; S.res = calc(p, quick); S.stale3d = true }
export function run(...cmds: Command[]) {
  const r = apply(S.project, cmds); if (!r.ok) { toast(r.error, true); hooks.render(); return false }
  hooks.clearIdeas(); commit(r.project); if (cmds.some((c) => c.op === 'findBestStart')) hooks.best(true); return true
}
/** Runs a paving command on the area being edited. */
export const runA = (c: Command) => run(S.area ? { ...c, area: S.area } : c)
/** For settings with no command of their own (rates, waste, status). */
export function edit(f: (p: Project) => void) { const n = copy(S.project); f(n); hooks.clearIdeas(); commit(n) }
export const editA = (f: (p: Project) => void) => edit((p) => { const v = areaView(p, S.area); f(v); const a = p.areas.find((q) => q.id === S.area); if (a) Object.assign(a, { tile: v.tile, layers: v.layers, levels: v.levels }) })
export function undo() { if (!S.past.length) return; S.future.push(S.project); S.project = S.past.pop()!; hooks.clearIdeas(); settle() }
export function redo() { if (!S.future.length) return; S.past.push(S.project); S.project = S.future.pop()!; hooks.clearIdeas(); settle() }
let tt = 0
export function toast(s: string, bad = false) { const t = $('#toast'); t.textContent = s; t.className = bad ? 'on bad' : 'on'; clearTimeout(tt); tt = window.setTimeout(() => (t.className = ''), 5200) }
export const isHouseSel = (s = S.sel) => s === 'house' || !!s?.startsWith('room:')
