// Plain-language reader that works with no AI. It returns commands plus anything it did not understand.
import type { Command, Side } from './commands'
import type { ElementType, LayerId } from './model'
const NUM = '(\\d+(?:\\.\\d+)?)', U0 = '\\s*(mm|cm|m(?:etres?|eters?)?)?', U = U0 + '\\b'
const mm = (v: string, u?: string, small = false) => { const n = parseFloat(v); if (u === 'mm') return n; if (u === 'cm') return n * 10; if (u) return n * 1000; return small ? n : n < 100 ? n * 1000 : n }
const SIZE = new RegExp(`${NUM}${U0}\\s*(?:x|×|by)\\s*${NUM}${U0}(?![a-z])`)
const side = (s: string): Side | undefined => (s.match(/\b(north|south|east|west)/)?.[1] as Side) || (/\b(top|back|rear)\b/.test(s) ? 'north' : /\b(bottom|front)\b/.test(s) ? 'south' : /\bright\b/.test(s) ? 'east' : /\bleft\b/.test(s) ? 'west' : undefined)
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1, an: 1 }
const size = (s: string, small = false): [number, number] | null => { const q = s.match(SIZE); if (!q) return null; const u1 = q[2] || q[4], u2 = q[4] || q[2]; return [mm(q[1], u1, small), mm(q[3], u2, small)] }
const one = (s: string, small = true) => { const q = s.match(new RegExp(`${NUM}${U}`)); return q ? mm(q[1], q[2], small) : null }
const ITEMS: [RegExp, ElementType][] = [[/garden|planter|plant(ing)? bed/, 'garden'], [/\bposts?\b|\bopenings?\b|skimmer|umbrella/, 'post'], [/deck/, 'deck'], [/house|building/, 'house'], [/drain/, 'drain'], [/power ?points?|outlets?|gpos?/, 'outlet'], [/lights?|lighting/, 'light'], [/\btaps?\b/, 'tap'], [/water (route|line|pipe)/, 'water'], [/(power|cable|electrical) (route|line|cable|run)/, 'power']]
const LAYERS: [RegExp, LayerId][] = [[/screed/, 'screed'], [/slab|concrete/, 'slab'], [/road ?base|sub-?base|\bbase\b/, 'base'], [/adhesive|glue/, 'adhesive']]

export function parse(text: string): { commands: Command[]; missed: string[]; fresh: boolean } {
  const t = text.toLowerCase().replace(/(\d),(\d{3})\b/g, '$1$2')
  const fresh = /\b(design|create|new (project|design)|start again)\b/.test(t)
  const out: Command[] = [], missed: string[] = []
  const parts = t.split(/[,;\n]|\.(?!\d)|\band\b|\bwith\b|\bplus\b/).map((s) => s.trim()).filter((s) => s.replace(/\b(please|a|the|then|also)\b/g, '').trim().length > 2)
  for (const s of parts) {
    const n0 = out.length, wh = size(s), rm = /\b(remove|delete|no)\b/.test(s), sd = side(s)
    if (/best start|narrow|sliver|optimi[sz]e|fewer cuts|less waste|reduce (the )?(waste|cuts|cutting)/.test(s)) out.push({ op: 'findBestStart' })
    else if (/\bfalls?\b|slop(e|ing)|gradient|drain(s|age)? (to|towards|away)/.test(s) && !/channel/.test(s)) {
      const r = s.match(/1\s*(?::|in)\s*(\d+)/), pc = s.match(/(\d+(?:\.\d+)?)\s*%/), ratio = r ? +r[1] : pc ? Math.round(100 / +pc[1]) : undefined
      if (/slab/.test(s) && !ratio) out.push({ op: 'setSlab', mode: 'follow' })
      else if (/away|from the pool/.test(s)) out.push({ op: 'setFall', mode: 'away', ratio }); else if (sd) out.push({ op: 'setFall', towards: sd, ratio }); else if (ratio) out.push({ op: 'setFall', ratio }); else if (rm) out.push({ op: 'setFall', mode: 'flat' })
    }
    else if (/flat slab/.test(s)) out.push({ op: 'setSlab', mode: 'flat' })
    else if (/coping/.test(s)) { const v = one(s); if (v !== null) out.push({ op: 'setCoping', width: v }); else if (rm) out.push({ op: 'setCoping', width: 0 }) }
    else if (/(rotate|turn).*(tile|paver)/.test(s)) out.push({ op: 'rotateTiles' })
    else if (/\b(tiles?|pavers?|paving|travertine|porcelain|bluestone|granite|limestone|joints?|bond|diagonal)\b/.test(s) && !/\barea\b/.test(s)) {
      const c: any = { op: 'setTile' }, q = size(s, true), name = s.match(/travertine|porcelain|bluestone|granite|limestone|sandstone/)?.[0]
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
        if (/\bl[- ]?shape/.test(s)) c.shape = 'L'; else if (/oval/.test(s)) c.shape = 'oval'; else if (/round/.test(s)) c.shape = 'round-ends'; else if (/rectang/.test(s)) c.shape = 'rect'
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
  const rank = (c: Command) => (c.op === 'setArea' ? 0 : c.op === 'setPool' ? 1 : c.op === 'findBestStart' ? 9 : 5)
  return { commands: out.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c), missed, fresh }
}
