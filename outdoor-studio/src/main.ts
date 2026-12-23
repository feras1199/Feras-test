// Starts the page: files, keyboard, saved work and the hosted features.
import { calc } from './engine/calc'
import { blank, type Project, sample } from './engine/model'
import { toDxf, toPdf, toXlsx } from './exports'
import { toIfc } from './ifc'
import { load } from './load'
import { sheets } from './sheets'
import { refit, resized, svg } from './ui/plan'
import { best, clearIdeas, useClaude } from './ui/prompt'
import { go, render, three } from './ui/results'
import { $, commit, hooks, KEY, redo, run, S, settle, type Tab, TABS, toast, undo } from './ui/state'
import { View3D } from './view3d'
Object.assign(hooks, { render, clearIdeas, best: (auto: boolean) => void best(auto) })
let saver: any = null
async function glb(p: Project) { const box = document.createElement('div'), v = new View3D(box, true); if (!v.ok) throw Error('no 3D'); v.build(p, calc(p)); return v.glb() }
async function save(name: string, data: Blob) {
  try { if (saver) await saver.save({ filename: name, data }); else if (window.claude) return toast('Saving files is not available in this view.', true); else { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4) } } catch (e: any) { toast(e?.code === 'declined' || e?.code === 'cancelled' ? 'File not saved.' : 'The file could not be saved.', true) }
}
document.querySelectorAll<HTMLElement>('[data-save]').forEach((b) => (b.onclick = () => {
  ($('#files') as HTMLDetailsElement).open = false; if (S.shown !== S.project) clearIdeas()
  const n = S.project.name.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'project', r = calc(S.project), t = b.dataset.save
  if (t === 'png') { go('3d'); setTimeout(() => three?.picture().then((b) => save(n + '.png', b)).catch(() => toast('The picture could not be made.', true)), three?.still ? 0 : 5000); if (!three?.still) toast('Finishing the picture…'); return }
  try { if (t === 'pdf') void save(n + '.pdf', toPdf(sheets(S.project, r))); if (t === 'dxf') void save(n + '.dxf', new Blob([toDxf(S.project, r)], { type: 'image/vnd.dxf' })); if (t === 'xlsx') void save(n + '.xlsx', new Blob([toXlsx(S.project, r) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); if (t === 'ifc') void save(n + '.ifc', new Blob([toIfc(S.project, r)], { type: 'application/x-step' })); if (t === 'glb') glb(S.project).then((b) => save(n + '.glb', b)).catch(() => toast('The 3D file could not be made.', true)); if (t === 'json') void save(n + '.json', new Blob([JSON.stringify(S.project, null, 1)], { type: 'application/json' })) } catch (e) { console.error(e); toast('That file could not be made.', true) }
}))
$<HTMLInputElement>('#open').onchange = async (e) => { const i = e.target as HTMLInputElement, f = i.files?.[0]; i.value = ''; if (!f) return; let p: Project | null = null; try { p = load(JSON.parse(await f.text())) } catch { /* not JSON */ } if (!p) return toast('That is not a project file from this program.', true); ($('#files') as HTMLDetailsElement).open = false; clearIdeas(); refit(); commit(p); toast('Project opened.') }
$('#newp').onclick = () => { ($('#files') as HTMLDetailsElement).open = false; clearIdeas(); refit(); commit(blank()); toast('New project started. Undo brings the last one back.') }
$('#samp').onclick = () => { ($('#files') as HTMLDetailsElement).open = false; clearIdeas(); refit(); commit(sample()) }
$('#undo').onclick = undo; $('#redo').onclick = redo; $<HTMLInputElement>('#pname').onchange = (e) => run({ op: 'setName', name: (e.target as HTMLInputElement).value })
document.addEventListener('keydown', (e) => { const t = e.target as HTMLElement; if (/INPUT|TEXTAREA|SELECT/.test(t.tagName)) return; const z = (e.ctrlKey || e.metaKey) && e.key.toLowerCase(); if (z === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo() } else if (z === 'y') { e.preventDefault(); redo() } else if ((e.key === 'Delete' || e.key === 'Backspace') && S.tab === 'plan' && !$('#selbar').hidden) { e.preventDefault(); $('#sel-del').click() } else if (e.key === 'Escape') { S.sel = null; render() } })
document.addEventListener('click', (e) => { const d = $('#files') as HTMLDetailsElement; if (d.open && !d.contains(e.target as Node)) d.open = false })
new ResizeObserver(() => { if (S.tab === 'plan') resized() }).observe(svg)
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (TABS.includes(h as Tab) && h !== S.tab) { S.tab = h as Tab; render() } })

function start(d: any) {
  let saved: any = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null') } catch { /* unavailable */ }
  S.project = load(d?.project) || load(saved) || sample(); const h = d?.tab || location.hash.slice(1); if (TABS.includes(h)) S.tab = h; if (d?.ask) $<HTMLTextAreaElement>('#ask').value = d.ask; settle()
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ project: S.project, tab: S.tab, ask: $<HTMLTextAreaElement>('#ask').value }))
if (hot?.ready) hot.ready(start); else start(hot?.data)
if (window.claude?.use) {
  window.claude.use('sample').then((s: any) => { useClaude(s) }).catch(() => {})
  window.claude.use('downloads').then((s: any) => { saver = s }).catch(() => {})
}
