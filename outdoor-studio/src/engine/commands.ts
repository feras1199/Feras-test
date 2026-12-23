// Every change, from a form, a drag or AI, goes through these commands. A batch either works completely or changes nothing.
import { bounds, difference, inPoly, offset, polyArea, type Pt, rect, regionArea, selfIntersects } from './geometry'
import { ELEMENTS, type ElementType, isRect, type LayerId, poolPolygon, type PoolShape, type Project, type Subject, SUBJECTS } from './model'
export type Side = 'north' | 'south' | 'east' | 'west'
export type Command =
  | { op: 'setName'; name: string }
  | { op: 'setArea'; width: number; depth: number }
  | { op: 'setOutline'; points: Pt[] }
  | { op: 'setPool'; shape?: PoolShape; width?: number; depth?: number; x?: number; y?: number; centre?: boolean }
  | { op: 'movePool'; dx: number; dy: number }
  | { op: 'removePool' }
  | { op: 'setCoping'; width: number }
  | { op: 'setTile'; width?: number; height?: number; joint?: number; name?: string; pattern?: 'grid' | 'half' | 'third'; angle?: number; startX?: number; startY?: number }
  | { op: 'rotateTiles' }
  | { op: 'setLayer'; layer: LayerId; thickness: number }
  | { op: 'setFall'; mode?: 'away' | 'plane' | 'flat'; ratio?: number; towards?: Side }
  | { op: 'setSlab'; mode: 'flat' | 'follow' }
  | { op: 'setLevels'; finished?: number; ground?: number }
  | { op: 'addItem'; type: ElementType; side?: Side; width?: number; depth?: number; x?: number; y?: number; points?: Pt[]; count?: number }
  | { op: 'moveItem'; id: string; dx: number; dy: number }
  | { op: 'setItem'; id: string; points: Pt[] }
  | { op: 'removeItem'; id?: string; type?: ElementType }
  | { op: 'findBestStart' }

const ANGLE: Record<Side, number> = { east: 0, north: 90, west: 180, south: 270 }
const m = (v: number) => (v / 1000).toFixed(v % 100 ? 2 : 1) + ' m'
class Refused extends Error {}
const need = (v: any, lo: number, hi: number, name: string) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Refused(`${name} must be between ${lo} and ${hi}.`); return v }

export function describe(c: Command): string {
  switch (c.op) {
    case 'setName': return `Name the project "${c.name}"`
    case 'setArea': return `Paved area ${m(c.width)} x ${m(c.depth)}`
    case 'setOutline': return `New outline with ${c.points?.length} corners`
    case 'setPool': return `Pool${c.shape ? ` shape ${c.shape}` : ''}${c.width || c.depth ? ` ${c.width ? m(c.width) : 'same width'} x ${c.depth ? m(c.depth) : 'same depth'}` : ''}${c.centre ? ', centred' : ''}${c.x !== undefined || c.y !== undefined ? `, placed at ${m(c.x ?? 0)}, ${m(c.y ?? 0)}` : ''}`
    case 'movePool': return `Move pool ${[c.dx && `${m(Math.abs(c.dx))} ${c.dx > 0 ? 'east' : 'west'}`, c.dy && `${m(Math.abs(c.dy))} ${c.dy > 0 ? 'north' : 'south'}`].filter(Boolean).join(' and ')}`
    case 'removePool': return 'Remove the pool'
    case 'setCoping': return `Coping ${c.width} mm wide`
    case 'setTile': return 'Tiles: ' + [c.name, c.width && c.height && `${c.width} x ${c.height} mm`, c.joint !== undefined && `${c.joint} mm joint`, c.pattern && { grid: 'straight grid', half: 'half bond', third: 'third bond' }[c.pattern], c.angle !== undefined && `laid at ${c.angle}°`, (c.startX !== undefined || c.startY !== undefined) && `start shifted ${c.startX ?? 0}, ${c.startY ?? 0} mm`].filter(Boolean).join(', ')
    case 'rotateTiles': return 'Turn the tiles 90°'
    case 'setLayer': return `${c.layer[0].toUpperCase() + c.layer.slice(1)} ${c.thickness} mm thick`
    case 'setFall': return `Fall${c.ratio ? ` 1:${c.ratio}` : ''}${c.mode === 'away' ? ' away from the pool' : c.mode === 'flat' ? ' none' : c.towards ? ` towards the ${c.towards}` : ''}`
    case 'setSlab': return c.mode === 'flat' ? 'Flat slab, fall made in the screed' : 'Slab slopes with the paving'
    case 'setLevels': return [c.finished !== undefined && `Finished level ${c.finished.toFixed?.(3)} m`, c.ground !== undefined && `Ground level ${c.ground.toFixed?.(3)} m`].filter(Boolean).join(', ')
    case 'addItem': return `Add ${c.count && c.count > 1 ? c.count + ' x ' : ''}${ELEMENTS[c.type]?.name.toLowerCase()}${c.side ? ` along the ${c.side} side` : ''}`
    case 'moveItem': return `Move ${c.id}`
    case 'setItem': return `Reshape ${c.id}`
    case 'removeItem': return `Remove ${c.id || 'every ' + ELEMENTS[c.type!]?.name.toLowerCase()}`
    case 'findBestStart': return 'Find the best tile start position'
    default: return 'Unknown change'
  }
}
const LOCK: Partial<Record<Command['op'], Subject>> = { setArea: 'outline', setOutline: 'outline', setPool: 'pool', movePool: 'pool', removePool: 'pool', setCoping: 'coping', setTile: 'tile', rotateTiles: 'tile', findBestStart: 'tile', setLayer: 'layers', setFall: 'levels', setSlab: 'levels', setLevels: 'levels' }

function one(p: Project, c: Command) {
  const lock = LOCK[c.op]
  if (lock && p.locks.includes(lock)) throw new Refused(`${SUBJECTS[lock]} is locked. Unlock it first.`)
  const b = bounds(p.outline)
  switch (c.op) {
    case 'setName': p.name = String(c.name).slice(0, 80) || p.name; break
    case 'setArea': {
      need(c.width, 500, 200000, 'Area width in mm'); need(c.depth, 500, 200000, 'Area depth in mm')
      // Things attached to a side that moves go with it.
      const dx = c.width - b.w, dy = c.depth - b.h
      for (const i of p.items) {
        const q = bounds(i.pts), atE = q.x0 >= b.x1 - 1200 && q.w < b.w / 2, atN = q.y0 >= b.y1 - 1200 && q.h < b.h * 0.6
        const spansX = q.w > b.w * 0.8, spansY = q.h > b.h * 0.8
        i.pts = i.pts.map(([x, y]) => [atE ? x + dx : spansX && x > b.x0 + b.w / 2 ? x + dx : x, atN ? y + dy : spansY && y > b.y0 + b.h / 2 ? y + dy : y])
      }
      p.outline = rect(b.x0, b.y0, c.width, c.depth); break
    }
    case 'setOutline': {
      if (!Array.isArray(c.points) || c.points.length < 3 || c.points.length > 60) throw new Refused('An outline needs 3 to 60 corners.')
      for (const q of c.points) { need(q?.[0], -5e5, 5e5, 'Corner position'); need(q?.[1], -5e5, 5e5, 'Corner position') }
      p.outline = c.points.map((q) => [Math.round(q[0]), Math.round(q[1])]); break
    }
    case 'setPool': {
      const w = c.width ?? p.pool?.w ?? 8000, h = c.depth ?? p.pool?.h ?? 4000
      need(w, 1000, 60000, 'Pool width in mm'); need(h, 1000, 60000, 'Pool depth in mm')
      if (c.shape && !['rect', 'round-ends', 'oval', 'L'].includes(c.shape)) throw new Refused('That pool shape is not supported yet.')
      const centre = c.centre || !p.pool, old = p.pool
      const x = c.x !== undefined ? b.x0 + need(c.x, -1e5, 1e5, 'Pool position') : centre ? b.x0 + (b.w - w) / 2 : old!.x + (old!.w - w) / 2
      const y = c.y !== undefined ? b.y0 + need(c.y, -1e5, 1e5, 'Pool position') : centre ? b.y0 + (b.h - h) / 2 : old!.y + (old!.h - h) / 2
      p.pool = { shape: c.shape ?? old?.shape ?? 'rect', w, h, x: Math.round(x), y: Math.round(y) }; break
    }
    case 'movePool': if (!p.pool) throw new Refused('There is no pool to move.'); p.pool.x += need(c.dx || 0, -1e5, 1e5, 'Move distance'); p.pool.y += need(c.dy || 0, -1e5, 1e5, 'Move distance'); break
    case 'removePool': p.pool = null; if (p.levels.mode === 'away') { p.levels.mode = 'plane' } break
    case 'setCoping': p.coping.width = need(c.width, 0, 1500, 'Coping width in mm'); break
    case 'setTile': {
      const t = p.tile
      if (c.width !== undefined) t.w = need(c.width, 40, 3000, 'Tile length in mm'); if (c.height !== undefined) t.h = need(c.height, 40, 3000, 'Tile width in mm')
      if (c.width !== undefined || c.height !== undefined) { t.ox = 0; t.oy = 0 }
      if (polyArea(p.outline) / ((t.w + t.joint) * (t.h + t.joint)) > 9000) throw new Refused('That would need more than 9,000 tiles, which is too many for this version.')
      if (c.joint !== undefined) t.joint = need(c.joint, 0, 50, 'Joint in mm'); if (c.name) { t.name = String(c.name).slice(0, 40); p.layers[0].name = t.name }
      if (c.pattern) { if (!['grid', 'half', 'third'].includes(c.pattern)) throw new Refused('That laying pattern is not supported yet.'); t.pattern = c.pattern }
      if (c.angle !== undefined) t.angle = need(c.angle, -90, 90, 'Laying angle'); if (c.startX !== undefined) t.ox = need(c.startX, -5000, 5000, 'Start shift'); if (c.startY !== undefined) t.oy = need(c.startY, -5000, 5000, 'Start shift'); break
    }
    case 'rotateTiles': [p.tile.w, p.tile.h] = [p.tile.h, p.tile.w]; p.tile.ox = p.tile.oy = 0; break
    case 'setLayer': { const l = p.layers.find((q) => q.id === c.layer); if (!l) throw new Refused(`There is no "${c.layer}" layer.`); l.thickness = need(c.thickness, 0, 1000, `${l.name} thickness in mm`); break }
    case 'setFall': {
      if (c.ratio !== undefined) p.levels.ratio = need(c.ratio, 10, 1000, 'Fall ratio')
      if (c.towards) { if (!(c.towards in ANGLE)) throw new Refused('Fall direction must be north, south, east or west.'); p.levels.direction = ANGLE[c.towards]; p.levels.mode = 'plane' }
      else if (c.mode) { if (!['away', 'plane', 'flat'].includes(c.mode)) throw new Refused('Unknown fall type.'); if (c.mode === 'away' && !p.pool) throw new Refused('There is no pool to fall away from.'); p.levels.mode = c.mode } break
    }
    case 'setSlab': if (!['flat', 'follow'].includes(c.mode)) throw new Refused('Unknown slab type.'); p.levels.slab = c.mode; break
    case 'setLevels': if (c.finished !== undefined) p.levels.finished = need(c.finished, -500, 9000, 'Finished level in m'); if (c.ground !== undefined) p.levels.ground = need(c.ground, -500, 9000, 'Ground level in m'); break
    case 'addItem': {
      const k = ELEMENTS[c.type]; if (!k) throw new Refused(`"${c.type}" cannot be added yet.`)
      const push = (pts: Pt[]) => { let n = 1; while (p.items.some((i) => i.id === `${c.type}-${n}`)) n++; p.items.push({ id: `${c.type}-${n}`, type: c.type, pts: pts.map((q) => [Math.round(q[0]), Math.round(q[1])]) }) }
      if (c.side && !(c.side in ANGLE)) throw new Refused('Side must be north, south, east or west.')
      if (c.points?.length) { c.points.forEach((q) => { need(q?.[0], -5e5, 5e5, 'Position'); need(q?.[1], -5e5, 5e5, 'Position') }); if (c.points.length < (k.kind === 'area' ? 3 : k.kind === 'line' ? 2 : 1)) throw new Refused(`${k.name} needs more points.`); push(c.points); break }
      const across = c.side !== 'east' && c.side !== 'west'
      if (k.kind === 'area') {
        const out = c.type === 'house'
        let w = c.width ?? (c.side ? (across ? b.w : 1000) : 2000), h = c.depth ?? (c.side ? (across ? 1000 : b.h) : 1500)
        if (out && c.side) { if (across) h = c.depth ?? 2500; else w = c.width ?? 2500 }
        if (c.type === 'post') { w = c.width ?? 100; h = c.depth ?? 100 }
        const least = c.type === 'post' ? 20 : 100; need(w, least, 200000, 'Width in mm'); need(h, least, 200000, 'Depth in mm')
        const loose = c.type === 'post' && !c.side, cx = c.x ?? (loose ? 1200 : undefined), cy = c.y ?? (loose ? 800 : undefined)
        const x = cx !== undefined ? b.x0 + need(cx, -1e5, 1e5, 'Position') : c.side === 'east' ? (out ? b.x1 : b.x1 - w) : c.side === 'west' && out ? b.x0 - w : b.x0
        const y = cy !== undefined ? b.y0 + need(cy, -1e5, 1e5, 'Position') : c.side === 'north' ? (out ? b.y1 : b.y1 - h) : c.side === 'south' && out ? b.y0 - h : b.y0
        push(rect(x, y, w, h))
      } else if (k.kind === 'line') {
        const d = c.type === 'drain' ? 50 : 300, e = c.type === 'drain' ? 0 : 300, s = c.side || 'south' // a drain runs the full side so no water slips past its ends
        push(s === 'north' || s === 'south' ? [b.x0 + e, b.x1 - e].map((x) => [x, s === 'north' ? b.y1 - d : b.y0 + d]) : [b.y0 + e, b.y1 - e].map((y) => [s === 'east' ? b.x1 - d : b.x0 + d, y]))
      } else {
        const n = need(c.count ?? 1, 1, 100, 'Count')
        if (c.x !== undefined && c.y !== undefined) { push([[b.x0 + c.x, b.y0 + c.y]]); break }
        for (let i = 0; i < n; i++) {
          if (c.side) { const f = (i + 1) / (n + 1), d = 250; push([across ? [b.x0 + f * b.w, c.side === 'north' ? b.y1 - d : b.y0 + d] : [c.side === 'east' ? b.x1 - d : b.x0 + d, b.y0 + f * b.h]]); continue }
          let s = ((i + 0.5) / n) * 2 * (b.w + b.h - 2000); const W = b.w - 1000, H = b.h - 1000
          let q: Pt = s < W ? [s, 0] : (s -= W) < H ? [W, s] : (s -= H) < W ? [W - s, H] : [0, H - (s - W)]; push([[b.x0 + 500 + q[0], b.y0 + 500 + q[1]]])
        }
      } break
    }
    case 'moveItem': { const i = p.items.find((q) => q.id === c.id); if (!i) throw new Refused(`There is no item called ${c.id}.`); need(c.dx, -1e5, 1e5, 'Move distance'); need(c.dy, -1e5, 1e5, 'Move distance'); i.pts = i.pts.map((q) => [q[0] + c.dx, q[1] + c.dy]); break }
    case 'setItem': { const i = p.items.find((q) => q.id === c.id); if (!i) throw new Refused(`There is no item called ${c.id}.`); const k = ELEMENTS[i.type].kind; if (!Array.isArray(c.points) || c.points.length > 60 || c.points.length < (k === 'area' ? 3 : k === 'line' ? 2 : 1)) throw new Refused('That shape needs more points.'); c.points.forEach((q) => { need(q?.[0], -5e5, 5e5, 'Position'); need(q?.[1], -5e5, 5e5, 'Position') }); if (k === 'area' && (selfIntersects(c.points) || polyArea(c.points) < 400)) throw new Refused('That shape is too small or crosses itself.'); i.pts = c.points.map((q) => [Math.round(q[0]), Math.round(q[1])]); break }
    case 'removeItem': { const n = p.items.length; p.items = p.items.filter((i) => !(c.id ? i.id === c.id : i.type === c.type)); if (n === p.items.length) throw new Refused(`There is no ${c.id || ELEMENTS[c.type!]?.name.toLowerCase() || 'such item'} to remove.`); break }
    case 'findBestStart': break // run by the page, because it searches many layouts
    default: throw new Refused('That change is not supported yet.')
  }
}
export function validate(p: Project) {
  if (selfIntersects(p.outline)) throw new Refused('The outline crosses over itself.')
  if (polyArea(p.outline) < 1e6) throw new Refused('The paved area must be at least 1 m².')
  const pool = poolPolygon(p)
  if (pool) {
    if (regionArea(difference([pool], [p.outline])) > 100) { const b = bounds(p.outline); throw new Refused(`The ${m(p.pool!.w)} x ${m(p.pool!.h)} pool does not fit inside the ${isRect(p.outline) ? `${m(b.w)} x ${m(b.h)} ` : ''}paved area${!inPoly([p.pool!.x + 1, p.pool!.y + 1], p.outline) ? ' where it is placed' : ''}.`) }
    if (p.coping.width && offset(pool, p.coping.width).length !== 1) throw new Refused('That coping width does not work with this pool shape.')
  }
}
export function apply(p: Project, cmds: Command[]): { ok: true; project: Project } | { ok: false; error: string } {
  const next: Project = JSON.parse(JSON.stringify(p))
  try { for (const c of cmds) one(next, c); validate(next); return { ok: true, project: next } }
  catch (e: any) { return { ok: false, error: e instanceof Refused ? e.message : 'That change could not be read.' } }
}
