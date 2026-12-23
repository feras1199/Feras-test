// Plain-language reader that works with no AI. It returns commands plus anything it did not understand.
import type { Command, Side } from './commands'
import { type Brief, type RoomType } from './house'
import { guess } from './looks'
import type { ElementType, LayerId } from './model'
const NUM = '(\\d+(?:\\.\\d+)?)', U0 = '\\s*(mm|cm|m(?:etres?|eters?)?)?', U = U0 + '\\b'
const mm = (v: string, u?: string, small = false) => { const n = parseFloat(v); if (u === 'mm') return n; if (u === 'cm') return n * 10; if (u) return n * 1000; return small ? n : n < 100 ? n * 1000 : n }
const SIZE = new RegExp(`${NUM}${U0}\\s*(?:x|×|by)\\s*${NUM}${U0}(?![a-z])`)
const side = (s: string): Side | undefined => (s.match(/\b(north|south|east|west)/)?.[1] as Side) || (/\b(top|back|rear)\b/.test(s) ? 'north' : /\b(bottom|front)\b/.test(s) ? 'south' : /\bright\b/.test(s) ? 'east' : /\bleft\b/.test(s) ? 'west' : undefined)
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1, an: 1 }
const size = (s: string, small = false): [number, number] | null => { const q = s.match(SIZE); if (!q) return null; const u1 = q[2] || q[4], u2 = q[4] || q[2]; return [mm(q[1], u1, small), mm(q[3], u2, small)] }
const one = (s: string, small = true) => { const q = s.match(new RegExp(`${NUM}${U}`)); return q ? mm(q[1], q[2], small) : null }
const ITEMS: [RegExp, ElementType][] = [[/retaining wall/, 'wall'], [/fenc(e|ing)|balustrade/, 'fence'], [/\bpits?\b/, 'pit'], [/storm ?water/, 'storm'], [/sewer/, 'sewer'], [/\bsteps\b|stairs/, 'steps'], [/garden|planter|plant(ing)? bed/, 'garden'], [/\bposts?\b|\bopenings?\b|skimmer|umbrella/, 'post'], [/deck/, 'deck'], [/house|building/, 'house'], [/drain/, 'drain'], [/power ?points?|outlets?|gpos?/, 'outlet'], [/lights?|lighting/, 'light'], [/\btaps?\b/, 'tap'], [/water (route|line|pipe)/, 'water'], [/(power|cable|electrical) (route|line|cable|run)/, 'power']]
const LAYERS: [RegExp, LayerId][] = [[/screed/, 'screed'], [/slab|concrete/, 'slab'], [/road ?base|sub-?base|\bbase\b/, 'base'], [/adhesive|glue/, 'adhesive']]

/** "Red brick walls", "terracotta roof", "white pebble pool": finishes shown in 3D. Anything with a size in it is left for the other readers. */
function look(s: string): Record<string, string> | null {
  if (/\d/.test(s) || /\b(remove|delete|no|add|retaining|gable|hip|skillion|flat)\b/.test(s)) return null
  const pick = (l: [RegExp, string][]) => l.find(([r]) => r.test(s))?.[1], one = (k: string, v?: string) => (v ? { [k]: v } : null)
  if (/\b(roof|roofing)\b/.test(s)) return one('roof', pick([[/terracotta|clay|orange/, 'terracotta'], [/light.*(metal|steel|colou?rbond)|zinc/, 'lightmetal'], [/metal|steel|colou?rbond|iron/, 'metal'], [/tile|slate/, 'rooftile']]))
  if (/\bcoping\b/.test(s)) return one('coping', guess(s) ?? undefined)
  if (/\b(walls?|house|facade)\b/.test(s)) return one('wall', pick([[/(dark|black|brown).*brick/, 'darkbrick'], [/brick/, 'redbrick'], [/(warm|grey|gray|cream|beige).*render/, 'warm'], [/render|stucco/, 'render'], [/timber|wood|cedar/, 'cladding'], [/weatherboard|painted board|boards/, 'boards']]))
  if (/\b(deck|decking)\b/.test(s)) return one('deck', pick([[/grey|gray|weathered/, 'grey'], [/oak|light|blackbutt/, 'oak'], [/merbau|red|hardwood|dark/, 'hardwood']]))
  if (/\bpool\b/.test(s)) return one('pool', pick([[/(dark|black|charcoal)/, 'dark'], [/white|light/, 'white'], [/mosaic|blue/, 'blue']]))
  return null
}

/** "3 bedroom house with 2 bathrooms and a garage, 18 x 10 m" becomes a list of rooms. Returns the words it did not use. */
export function houseBrief(t: string): { cmd: Extract<Command, { op: 'makeHouse' }>; rest: string } | null {
  const N = '(\\d+|an?|one|two|three|four|five|six)', q = t.match(new RegExp(`\\b${N}\\s*-?\\s*bed(?:room)?s?\\b(?!\\s*(?:along|on|at))`)); if (!q) return null
  let rest = t; const get = (re: string) => { const m = rest.match(new RegExp(`(?:\\b${N}\\s*-?\\s*)?\\b(?:${re})\\b`)); if (!m) return 0; rest = rest.replace(m[0], ' '); return m[1] ? WORDS[m[1]] ?? +m[1] : 1 }
  const beds = Math.min(8, get('bed(?:room)?s?')), ens = get('ensuites?'), baths = Math.min(4, Math.max(1, get('bath(?:room)?s?'))), rooms: Brief['rooms'] = [{ type: 'living' }, { type: 'dining' }, { type: 'kitchen' }], add = (type: RoomType, n = 1) => { for (let i = 0; i < n; i++) rooms.push({ type }) }
  get('living(?: rooms?)?'); get('dining(?: rooms?)?'); get('kitchens?')
  if (beds) add('master'); add('bed', Math.max(0, beds - 1)); const own = ens > 0 || baths > 1; if (own && beds) add('ensuite'); add('bath', Math.max(1, baths - (own && !ens ? 1 : 0))); get('laundry'); add('laundry'); if (get('stud(?:y|ies)|office')) add('study'); if (get('(?:double |single )?garage')) add('garage')
  const near = rest.match(new RegExp(`${SIZE.source}[^,.;]{0,24}\\b(?:house|home)\\b|\\b(?:house|home)\\b[^,.;]{0,24}?${SIZE.source}`)), wh = near && size(near[0]), sd = rest.match(/\b(?:house|home)\b[^,.;]{0,40}?\b(north|south|east|west)\b/)
  if (near) rest = rest.replace(near[0], ' '); else if (sd) rest = rest.replace(sd[0], ' '); rest = rest.replace(/\b(house|home)\b/, ' ').replace(/(^|[,.;])\s*(?:(?:design|create|build|add|a|an|the|with|and|of|on|m|new|single|storey|to|side)\b[\s-]*)+(?=[,.;]|$)/g, '$1').replace(/\b(and|with)\s+(?=(and|with)\b|$|[,.;])/g, '')
  return { cmd: { op: 'makeHouse', rooms, ...(wh ? { width: wh[0], depth: wh[1] } : {}), ...(sd ? { side: sd[1] as Side } : {}) }, rest }
}

export function parse(text: string): { commands: Command[]; missed: string[]; fresh: boolean } {
  const t = text.toLowerCase().replace(/(\d),(\d{3})\b/g, '$1$2')
  const fresh = /\b(design|create|new (project|design)|start again)\b/.test(t)
  const out: Command[] = [], missed: string[] = []
  const home = houseBrief(t); if (home) out.push(home.cmd)
  const parts = (home ? home.rest : t).split(/[,;\n]|\.(?!\d)|\band\b|\bwith\b|\bplus\b/).map((s) => s.trim()).filter((s) => s.replace(/\b(please|a|the|then|also)\b/g, '').trim().length > 2)
  for (const s of parts) {
    const n0 = out.length, wh = size(s), rm = /\b(remove|delete|no)\b/.test(s), sd = side(s)
    if (/best start|narrow|sliver|optimi[sz]e|fewer cuts|less waste|reduce (the )?(waste|cuts|cutting)/.test(s)) out.push({ op: 'findBestStart' })
    else if (/\bfalls?\b|slop(e|ing)|gradient|drain(s|age)? (to|towards|away)/.test(s) && !/channel/.test(s)) {
      const r = s.match(/1\s*(?::|in)\s*(\d+)/), pc = s.match(/(\d+(?:\.\d+)?)\s*%/), ratio = r ? +r[1] : pc ? Math.round(100 / +pc[1]) : undefined
      if (/slab/.test(s) && !ratio) out.push({ op: 'setSlab', mode: 'follow' })
      else if (/away|from the pool/.test(s)) out.push({ op: 'setFall', mode: 'away', ratio }); else if (sd) out.push({ op: 'setFall', towards: sd, ratio }); else if (ratio) out.push({ op: 'setFall', ratio }); else if (rm) out.push({ op: 'setFall', mode: 'flat' })
    }
    else if (look(s)) out.push({ op: 'setLook', ...look(s) } as Command)
    else if (/\b(gable|hip|skillion|flat)\b.*\broof\b/.test(s)) { const a = s.match(/(\d+(?:\.\d+)?)\s*(?:°|deg)/); out.push({ op: 'setHouse', roof: s.match(/gable|hip|skillion|flat/)![0] as any, ...(a ? { pitch: +a[1] } : {}) }) }
    else if (/remove.*house plan/.test(s)) out.push({ op: 'removeHouse' })
    else if (/\b(path|driveway|patio|terrace|(second|another|new|extra) (paved )?area)\b/.test(s) && (wh || sd)) { const n = s.match(/path|driveway|patio|terrace/)?.[0]; out.push({ op: 'addArea', ...(wh ? { width: wh[0], depth: wh[1] } : {}), side: sd || 'east', ...(n ? { name: n[0].toUpperCase() + n.slice(1) } : {}) }) }
    else if (/flat slab/.test(s)) out.push({ op: 'setSlab', mode: 'flat' })
    else if (/coping/.test(s)) { const v = one(s); if (v !== null) out.push({ op: 'setCoping', width: v }); else if (rm) out.push({ op: 'setCoping', width: 0 }) }
    else if (/(rotate|turn).*(tile|paver)/.test(s)) out.push({ op: 'rotateTiles' })
    else if (/\b(tiles?|pavers?|paving|travertine|porcelain|bluestone|granite|limestone|joints?|bond|diagonal)\b/.test(s) && !/\barea\b/.test(s)) {
      const c: any = { op: 'setTile' }, q = size(s, true), name = s.match(/(?:silver |grey |dark |light )?(?:travertine|granite)|porcelain|bluestone|limestone|sandstone|exposed aggregate/)?.[0]
      if (q) { c.width = q[0] < 10 ? q[0] * 1000 : q[0]; c.height = q[1] < 10 ? q[1] * 1000 : q[1] }
      if (name) c.name = name[0].toUpperCase() + name.slice(1)
      const j = s.match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*(?:grout )?joints?/); if (j) c.joint = +j[1]
      if (/half|brick|stretcher/.test(s)) c.pattern = 'half'; else if (/third/.test(s)) c.pattern = 'third'; else if (/straight|grid|stack/.test(s)) c.pattern = 'grid'
      if (/diagonal/.test(s)) c.angle = 45; const a = s.match(/(\d+)\s*(?:°|deg)/); if (a) c.angle = +a[1]
      if (Object.keys(c).length > 1) out.push(c)
    }
    else if (/pool/.test(s) && !ITEMS.some(([r]) => r.test(s))) {
      const mv = s.match(new RegExp(`(?:move|shift).*?${NUM}${U}`))
      if (mv && sd) { const d = mm(mv[1], mv[2]); out.push({ op: 'movePool', dx: sd === 'east' ? d : sd === 'west' ? -d : 0, dy: sd === 'north' ? d : sd === 'south' ? -d : 0 }) }
      else if (rm) out.push({ op: 'removePool' })
      else {
        const c: any = { op: 'setPool' }; if (wh) { c.width = wh[0]; c.depth = wh[1] }
        if (/\bl[- ]?shape/.test(s)) c.shape = 'L'; else if (/oval/.test(s)) c.shape = 'oval'; else if (/kidney/.test(s)) c.shape = 'kidney'; else if (/round/.test(s)) c.shape = 'round-ends'; else if (/rectang/.test(s)) c.shape = 'rect'
        const dp = s.replace(SIZE, '').match(new RegExp(`${NUM}${U0}\\s*deep`)); if (dp) c.deep = mm(dp[1], dp[2])
        if (/cent(re|er)/.test(s)) c.centre = true
        if (Object.keys(c).length > 1 || /\badd\b/.test(s)) out.push(c)
      }
    }
    else if (ITEMS.some(([r]) => r.test(s))) {
      const type = ITEMS.find(([r]) => r.test(s))![1]
      if (rm) out.push({ op: 'removeItem', type })
      else {
        const c: any = { op: 'addItem', type }; if (sd) c.side = sd
        if (wh) { c.width = wh[0]; c.depth = wh[1] } else if (type === 'garden' || type === 'deck' || type === 'house') { const v = one(s, false); if (v) { if (sd === 'east' || sd === 'west') c.width = v; else c.depth = v } }
        else { const k = s.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/); if (k && ['light', 'outlet', 'tap'].includes(type)) c.count = WORDS[k[1]] ?? +k[1] }
        out.push(c)
      }
    }
    else if (/finished (surface |floor )?level|\bffl\b/.test(s) || /ground level/.test(s)) { const v = s.match(/(-?\d+(?:\.\d+)?)/); if (v) out.push(/ground/.test(s) ? { op: 'setLevels', ground: +v[1] } : { op: 'setLevels', finished: +v[1] }) }
    else if (LAYERS.some(([r]) => r.test(s))) { const v = one(s); if (v !== null) out.push({ op: 'setLayer', layer: LAYERS.find(([r]) => r.test(s))![1], thickness: v }) }
    else if (wh) out.push({ op: 'setArea', width: wh[0], depth: wh[1] })
    if (out.length === n0) missed.push(s)
  }
  // Size the area before anything is placed in it.
  const rank = (c: Command) => (c.op === 'setArea' ? 0 : c.op === 'setPool' ? 1 : c.op === 'makeHouse' ? 2 : c.op === 'addArea' ? 3 : c.op === 'findBestStart' ? 9 : 5)
  return { commands: out.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c), missed, fresh }
}
