// Construction sequence. Every quantity row belongs to exactly one stage.
import type { Row } from './calc'
import type { Project } from './model'
export interface Stage { id: string; name: string; after: string[]; tags: string[]; keys: string[]; holds: string[]; rows: Row[] }
type Def = Omit<Stage, 'rows'> & { when?: (p: Project) => boolean }
const home = (p: Project) => !!p.building, D: Def[] = [
  { id: 'setout', name: 'Set out and find services', after: [], tags: ['ground'], keys: [], holds: ['Locate existing underground services', 'Confirm set-out dimensions on site'] },
  { id: 'dig', name: 'Excavate', after: ['setout'], tags: ['dig'], keys: ['excavation'], holds: ['Check formation level and soft spots'] },
  { id: 'pool', name: 'Pool shell (by pool builder)', after: ['dig'], tags: ['pool'], keys: [], holds: ['Pool builder and engineer sign-off'], when: (p) => !!p.pool },
  { id: 'services', name: 'Underground services', after: ['dig'], tags: ['services'], keys: ['power', 'water', 'storm', 'sewer', 'pit', 'h-waste'], holds: ['Licensed trades inspect and test before cover'] },
  { id: 'walls', name: 'Retaining walls and steps', after: ['dig'], tags: ['retain'], keys: ['wall', 'steps'], holds: ['Wall footing and drainage inspection'], when: (p) => p.items.some((i) => i.type === 'wall' || i.type === 'steps') },
  { id: 'base', name: 'Compacted road base', after: ['services', 'walls', 'pool'], tags: ['base'], keys: ['fill', 'base'], holds: ['Compaction check'] },
  { id: 'hslab', name: 'House floor', after: ['base'], tags: ['h-floor'], keys: ['h-floor'], holds: ['Engineer inspects reinforcement before the pour'], when: home },
  { id: 'hframe', name: 'House walls and openings', after: ['hslab'], tags: ['h-walls'], keys: ['h-ext', 'h-int', 'h-doors', 'h-big', 'h-windows'], holds: ['Frame inspection'], when: home },
  { id: 'hroof', name: 'House roof', after: ['hframe'], tags: ['h-roof'], keys: ['h-roof'], holds: ['Tie-down and roof inspection'], when: home },
  { id: 'hfit', name: 'House electrical and plumbing', after: ['hroof'], tags: ['h-fit'], keys: ['h-light', 'h-outlet', 'h-switch', 'h-fixtures'], holds: ['Licensed electrician and plumber certify'], when: home },
  { id: 'slab', name: 'Pour concrete slab', after: ['base', 'hroof'], tags: ['slab'], keys: ['slab'], holds: ['Check reinforcement and joints before the pour', 'Allow the curing time the engineer or supplier gives'] },
  { id: 'coping', name: 'Lay coping', after: ['slab', 'pool'], tags: ['coping'], keys: ['coping'], holds: ['Check coping level all round the pool'], when: (p) => !!p.pool },
  { id: 'screed', name: 'Drains and screed to falls', after: ['slab', 'coping'], tags: ['drain', 'screed'], keys: ['drain', 'screed'], holds: ['Check falls with a level before tiling'] },
  { id: 'tiles', name: 'Lay tiles and grout', after: ['screed'], tags: ['adhesive', 'tile', 'post'], keys: ['adhesive', 'paving', 'grout', 'post'], holds: ['Leave movement joints where the designer shows them'] },
  { id: 'finish', name: 'Decks, gardens, fences and fittings', after: ['tiles', 'hfit'], tags: ['finish'], keys: ['deck', 'garden', 'fence', 'light', 'outlet', 'tap'], holds: ['Pool barrier inspection before filling, where it applies', 'Water test the falls and drains'] },
]
export function order<T extends { id: string; after: string[] }>(list: T[]): T[] {
  const out: T[] = [], ids = new Set(list.map((s) => s.id)), left = [...list]
  while (left.length) { const i = left.findIndex((s) => s.after.every((a) => !ids.has(a) || out.some((o) => o.id === a))); if (i < 0) throw Error('These stages wait for each other: ' + left.map((s) => s.id).join(', ')); out.push(left.splice(i, 1)[0]) }
  return out
}
export function stages(p: Project, rows: Row[]): Stage[] {
  return order(D.filter((d) => !d.when || d.when(p)).map(({ when, ...d }) => ({ ...d, rows: rows.filter((r) => d.keys.includes(r.key.split(':')[0])) })))
}
