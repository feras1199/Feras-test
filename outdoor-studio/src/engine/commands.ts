// Every change, from a form, a drag or AI, goes through these commands. A batch either works completely or changes nothing.
import { bounds, difference, inPoly, offset, polyArea, type Pt, rect, regionArea, selfIntersects } from './geometry'
import type { Spot } from './ground'
import { type Brief, find, isLeaf, leaves, newId, type Node, parentOf, place, planHouse, ROOMS, type RoomType, type Split } from './house'
import { guess, LOOKS, type Looks, PAVING } from './looks'
import { type Area, ELEMENTS, type ElementType, isRect, type LayerId, poolPolygon, type PoolShape, type Project, type Subject, SUBJECTS, view } from './model'
export type Side = 'north' | 'south' | 'east' | 'west'
export type Command = { area?: string } & Op
export type Op =
  | { op: 'addArea'; width?: number; depth?: number; x?: number; y?: number; side?: Side; points?: Pt[]; name?: string }
  | { op: 'removeArea'; id: string }
  | { op: 'setSpots'; points: [number, number, number][] }
  | { op: 'setItemInfo'; id: string; depth?: number; fall?: number; dia?: number; height?: number; thick?: number; risers?: number }
  | { op: 'makeHouse'; width?: number; depth?: number; side?: Side; rooms: Brief['rooms']; choice?: number }
  | { op: 'setHouse'; width?: number; depth?: number; x?: number; y?: number; height?: number; roof?: 'gable' | 'hip' | 'skillion' | 'flat'; pitch?: number; ext?: number; int?: number }
  | { op: 'moveHouse'; dx: number; dy: number }
  | { op: 'removeHouse' }
  | { op: 'moveWall'; id: string; at: number }
  | { op: 'setRoom'; id: string; type?: RoomType; name?: string; window?: number }
  | { op: 'addRoom'; beside: string; type: RoomType }
  | { op: 'removeRoom'; id: string }
  | { op: 'swapRooms'; a: string; b: string }
  | { op: 'setName'; name: string }
  | { op: 'setArea'; width: number; depth: number }
  | { op: 'setOutline'; points: Pt[] }
  | { op: 'setPool'; shape?: PoolShape; deep?: number; width?: number; depth?: number; x?: number; y?: number; centre?: boolean }
  | { op: 'movePool'; dx: number; dy: number }
  | { op: 'removePool' }
  | { op: 'setCoping'; width: number }
  | { op: 'setTile'; width?: number; height?: number; joint?: number; name?: string; pattern?: 'grid' | 'half' | 'third'; angle?: number; startX?: number; startY?: number }
  | { op: 'setLook'; paving?: string; coping?: string; wall?: string; roof?: string; deck?: string; pool?: string }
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
    case 'setLook': return 'Finish: ' + Object.entries(c).flatMap(([k, v]) => { const l = k === 'paving' ? PAVING : LOOKS[k as keyof Looks]; return l && typeof v === 'string' ? [`${k} ${String((l as any)[v] ?? v).toLowerCase()}`] : [] }).join(', ')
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
    case 'addArea': return `Add a paved area${c.width && c.depth ? ` ${m(c.width)} x ${m(c.depth)}` : ''}${c.side ? ` on the ${c.side} side` : ''}`
    case 'removeArea': return `Remove ${c.id}`
    case 'setSpots': return `Ground levels from ${c.points?.length} points`
    case 'setItemInfo': return `Change ${c.id}: ${(['depth', 'fall', 'dia', 'height', 'thick', 'risers'] as const).filter((k) => c[k] !== undefined).map((k) => `${k} ${c[k]}`).join(', ')}`
    case 'makeHouse': return `House with ${(c.rooms || []).length} rooms${c.width && c.depth ? `, ${m(c.width)} x ${m(c.depth)}` : ''}`
    case 'setHouse': return 'House: ' + [c.width && `width ${m(c.width)}`, c.depth && `depth ${m(c.depth)}`, c.height && `walls ${c.height} mm high`, c.roof && `${c.roof} roof`, c.pitch !== undefined && `${c.pitch}° pitch`].filter(Boolean).join(', ')
    case 'moveHouse': return 'Move the house'
    case 'removeHouse': return 'Remove the house'
    case 'moveWall': return 'Move a wall'
    case 'setRoom': return `Change room ${c.id}${c.type ? ` to ${ROOMS[c.type]?.name.toLowerCase()}` : ''}`
    case 'addRoom': return `Add a ${ROOMS[c.type]?.name.toLowerCase()}`
    case 'removeRoom': return `Remove room ${c.id}`
    case 'swapRooms': return `Swap rooms ${c.a} and ${c.b}`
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
      if (c.shape && !['rect', 'round-ends', 'oval', 'L', 'kidney'].includes(c.shape)) throw new Refused('That pool shape is not supported yet.')
      const centre = c.centre || !p.pool, old = p.pool
      const x = c.x !== undefined ? b.x0 + need(c.x, -1e5, 1e5, 'Pool position') : centre ? b.x0 + (b.w - w) / 2 : old!.x + (old!.w - w) / 2
      const y = c.y !== undefined ? b.y0 + need(c.y, -1e5, 1e5, 'Pool position') : centre ? b.y0 + (b.h - h) / 2 : old!.y + (old!.h - h) / 2
      const deep = c.deep !== undefined ? need(c.deep, 300, 6000, 'Pool depth below the paving in mm') : old?.depth
      p.pool = { ...(deep ? { depth: deep } : {}), shape: c.shape ?? old?.shape ?? 'rect', w, h, x: Math.round(x), y: Math.round(y) }; break
    }
    case 'movePool': if (!p.pool) throw new Refused('There is no pool to move.'); p.pool.x += need(c.dx || 0, -1e5, 1e5, 'Move distance'); p.pool.y += need(c.dy || 0, -1e5, 1e5, 'Move distance'); break
    case 'removePool': p.pool = null; if (p.levels.mode === 'away') { p.levels.mode = 'plane' } break
    case 'setCoping': p.coping.width = need(c.width, 0, 1500, 'Coping width in mm'); break
    case 'setTile': {
      const t = p.tile
      if (c.width !== undefined) t.w = need(c.width, 40, 3000, 'Tile length in mm'); if (c.height !== undefined) t.h = need(c.height, 40, 3000, 'Tile width in mm')
      if (c.width !== undefined || c.height !== undefined) { t.ox = 0; t.oy = 0 }
      if (polyArea(p.outline) / ((t.w + t.joint) * (t.h + t.joint)) > 9000) throw new Refused('That would need more than 9,000 tiles, which is too many for this version.')
      if (c.joint !== undefined) t.joint = need(c.joint, 0, 50, 'Joint in mm'); if (c.name) { t.name = String(c.name).slice(0, 40); p.layers[0].name = t.name; if (guess(t.name)) delete t.look }
      if (c.pattern) { if (!['grid', 'half', 'third'].includes(c.pattern)) throw new Refused('That laying pattern is not supported yet.'); t.pattern = c.pattern }
      if (c.angle !== undefined) t.angle = need(c.angle, -90, 90, 'Laying angle'); if (c.startX !== undefined) t.ox = need(c.startX, -5000, 5000, 'Start shift'); if (c.startY !== undefined) t.oy = need(c.startY, -5000, 5000, 'Start shift'); break
    }
    case 'setLook': {
      for (const [k, v] of Object.entries(c)) { if (k === 'op' || k === 'area' || v === undefined) continue; const l: any = k === 'paving' ? PAVING : Object.hasOwn(LOOKS, k) ? LOOKS[k as keyof Looks] : null; if (!l || typeof v !== 'string' || !Object.hasOwn(l, v)) throw new Refused(`There is no ${k} finish called ${String(v).slice(0, 40)}.`); if (k === 'paving') { p.tile.look = v; p.tile.name = l[v]; p.layers[0].name = l[v] } else p.looks = { ...p.looks, [k]: v } } break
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
    case 'addArea': {
      if (p.areas.length >= 12) throw new Refused('A project can have up to 12 extra areas.')
      const w = need(c.width ?? 3000, 300, 200000, 'Area width in mm'), h = need(c.depth ?? 3000, 300, 200000, 'Area depth in mm')
      const x = c.x !== undefined ? b.x0 + need(c.x, -1e5, 1e5, 'Position') : c.side === 'west' ? b.x0 - w : c.side && c.side !== 'east' ? b.x0 : b.x1, y = c.y !== undefined ? b.y0 + need(c.y, -1e5, 1e5, 'Position') : c.side === 'north' ? b.y1 : c.side === 'south' ? b.y0 - h : b.y0
      const pts = c.points ?? rect(x, y, w, h); if (!Array.isArray(pts) || pts.length < 3 || pts.length > 60) throw new Refused('An outline needs 3 to 60 corners.'); pts.forEach((q) => { need(q?.[0], -5e5, 5e5, 'Corner position'); need(q?.[1], -5e5, 5e5, 'Corner position') })
      let n = 2; while (p.areas.some((a) => a.id === `area-${n}`)) n++
      const a: Area = JSON.parse(JSON.stringify({ id: `area-${n}`, name: String(c.name || `Area ${n}`).slice(0, 40), outline: pts, tile: { ...p.tile, ox: 0, oy: 0 }, layers: p.layers, levels: { ...p.levels, mode: 'plane' } })); p.areas.push(a); break
    }
    case 'removeArea': { const n = p.areas.length; p.areas = p.areas.filter((a) => a.id !== c.id); if (n === p.areas.length) throw new Refused(`There is no area called ${c.id}.`); break }
    case 'setSpots': { if (!Array.isArray(c.points) || c.points.length > 400) throw new Refused('Use up to 400 ground levels.'); p.spots = c.points.map((q): Spot => ({ x: need(q?.[0], -5e5, 5e5, 'Position'), y: need(q?.[1], -5e5, 5e5, 'Position'), z: need(q?.[2], -500, 9000, 'Ground level in m') })); if (p.spots.length && p.spots.length < 3) throw new Refused('Ground needs at least 3 levels.'); break }
    case 'setItemInfo': { const i = p.items.find((q) => q.id === c.id); if (!i) throw new Refused(`There is no item called ${c.id}.`); const R: Record<string, [number, number, string]> = { depth: [0, 6000, 'Depth in mm'], fall: [0, 1000, 'Fall ratio'], dia: [5, 1500, 'Pipe size in mm'], height: [50, 6000, 'Height in mm'], thick: [20, 1500, 'Thickness in mm'], risers: [1, 40, 'Number of risers'] }; for (const k of Object.keys(R)) if ((c as any)[k] !== undefined) (i as any)[k] = need((c as any)[k], ...R[k]); break }
    case 'makeHouse': {
      if (!Array.isArray(c.rooms) || !c.rooms.length || c.rooms.some((r) => !ROOMS[r?.type])) throw new Refused('Say which rooms the house needs.')
      if (c.width !== undefined) need(c.width, 5000, 40000, 'House width in mm'); if (c.depth !== undefined) need(c.depth, 5000, 25000, 'House depth in mm')
      const old = p.items.find((i) => i.type === 'house'), ob = old && bounds(old.pts), sd: Side = c.side ?? (p.building ? (p.building.y >= b.y1 - 1 ? 'north' : p.building.y + p.building.h <= b.y0 + 1 ? 'south' : p.building.x >= b.x1 - 1 ? 'east' : 'west') : ob ? (ob.y0 >= b.y1 - 1 ? 'north' : ob.y1 <= b.y0 + 1 ? 'south' : ob.x0 >= b.x1 - 1 ? 'east' : 'west') : 'north')
      const plans = planHouse({ width: c.width, depth: c.depth, rooms: c.rooms, yard: ({ north: 'south', south: 'north', east: 'west', west: 'east' } as const)[sd] }), q = plans[Math.min(need(c.choice ?? 0, 0, 2, 'Choice'), plans.length - 1)]
      if (!q) throw new Refused('No workable layout was found for that size. Try a larger house or fewer rooms.')
      p.items = p.items.filter((i) => i.type !== 'house'); p.building = place(q, sd === 'east' ? b.x1 : sd === 'west' ? b.x0 - q.w : b.x0, sd === 'north' ? b.y1 : sd === 'south' ? b.y0 - q.h : b.y0); break
    }
    case 'removeHouse': if (!p.building) throw new Refused('There is no house plan to remove.'); p.building = null; break
    case 'setHouse': case 'moveHouse': case 'moveWall': case 'setRoom': case 'addRoom': case 'removeRoom': case 'swapRooms': {
      const h = p.building; if (!h) throw new Refused('Add a house plan first.')
      const leaf = (id: string) => { const n = find(h.tree, id); if (!n || !isLeaf(n)) throw new Refused(`There is no room called ${id}.`); return n }
      if (c.op === 'moveHouse') { h.x += need(c.dx, -1e5, 1e5, 'Move distance'); h.y += need(c.dy, -1e5, 1e5, 'Move distance') }
      else if (c.op === 'setHouse') { if (c.width !== undefined) h.w = need(c.width, 5000, 40000, 'House width in mm'); if (c.depth !== undefined) h.h = need(c.depth, 5000, 25000, 'House depth in mm'); if (c.x !== undefined) h.x = b.x0 + need(c.x, -1e5, 1e5, 'Position'); if (c.y !== undefined) h.y = b.y0 + need(c.y, -1e5, 1e5, 'Position'); if (c.height !== undefined) h.height = need(c.height, 2100, 6000, 'Wall height in mm'); if (c.pitch !== undefined) h.pitch = need(c.pitch, 0, 45, 'Roof pitch'); if (c.ext !== undefined) h.ext = need(c.ext, 70, 500, 'Outside wall thickness in mm'); if (c.int !== undefined) h.int = need(c.int, 50, 300, 'Inside wall thickness in mm'); if (c.roof) { if (!['gable', 'hip', 'skillion', 'flat'].includes(c.roof)) throw new Refused('That roof type is not supported yet.'); h.roof = c.roof } }
      else if (c.op === 'moveWall') { const n = find(h.tree, c.id); if (!n || isLeaf(n)) throw new Refused('That wall cannot be moved on its own.'); n.at = need(c.at, 0.03, 0.97, 'Wall position') }
      else if (c.op === 'setRoom') { const n = leaf(c.id); if (c.type) { if (!ROOMS[c.type]) throw new Refused('Unknown room type.'); if (n.name === ROOMS[n.room].name || /^Bedroom \d+$/.test(n.name)) n.name = ROOMS[c.type].name; n.room = c.type } if (c.name) n.name = String(c.name).slice(0, 30); if (c.window !== undefined) n.window = need(c.window, 0, 6000, 'Window width in mm') }
      else if (c.op === 'swapRooms') { const x = leaf(c.a), y = leaf(c.b); for (const k of ['room', 'name', 'window'] as const) { const t = (x as any)[k]; (x as any)[k] = (y as any)[k]; (y as any)[k] = t } }
      else if (c.op === 'addRoom') { const n = leaf(c.beside); if (!ROOMS[c.type]) throw new Refused('Unknown room type.'); if (leaves(h.tree).length >= 24) throw new Refused('A house can have up to 24 rooms.'); const q = boxOf(h.tree, n.id, h.w, h.h), s: Split = { id: newId(h.tree, 's'), dir: q[0] >= q[1] ? 'x' : 'y', at: 0.5, a: { ...n }, b: { id: newId(h.tree, 'r'), room: c.type, name: ROOMS[c.type].name } }; swapNode(h, n.id, s) }
      else if (c.op === 'removeRoom') { const n = leaf(c.id), q = parentOf(h.tree, n.id); if (!q) throw new Refused('A house needs at least one room.'); swapNode(h, q.id, q.a.id === n.id ? q.b : q.a) }
      break
    }
    case 'findBestStart': break // run by the page, because it searches many layouts
    default: throw new Refused('That change is not supported yet.')
  }
}
const boxOf = (n: Node, id: string, w: number, h: number): [number, number] => { if (n.id === id) return [w, h]; const s = n as Split, first = !!find(s.a, id), f = first ? s.at : 1 - s.at; return boxOf(first ? s.a : s.b, id, s.dir === 'x' ? w * f : w, s.dir === 'y' ? h * f : h) }
const swapNode = (h: { tree: Node }, id: string, to: Node) => { if (h.tree.id === id) { h.tree = to; return } const q = parentOf(h.tree, id)!; if (q.a.id === id) q.a = to; else q.b = to }
export function validate(p: Project) {
  for (const a of p.areas) { if (selfIntersects(a.outline)) throw new Refused(`The outline of ${a.name} crosses over itself.`); if (polyArea(a.outline) < 1e5) throw new Refused(`${a.name} is too small.`) }
  if (p.building) { const small = (n: Node, w: number, h: number): string | null => (isLeaf(n) ? (Math.min(w, h) < 800 ? n.name : null) : n.dir === 'x' ? small(n.a, w * n.at, h) || small(n.b, w * (1 - n.at), h) : small(n.a, w, h * n.at) || small(n.b, w, h * (1 - n.at))), s = small(p.building.tree, p.building.w, p.building.h); if (s) throw new Refused(`${s} would be less than 800 mm wide.`) }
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
  try { for (const c of cmds) {
    if (!c.area || !next.areas.some((a) => a.id === c.area)) { if (c.area && c.area !== 'main') throw new Refused(`There is no area called ${c.area}.`); one(next, c); continue }
    const a = next.areas.find((q) => q.id === c.area)!, v = view(next, a.id); if (c.op === 'setFall' && c.mode === 'away') throw new Refused('Only the main area can fall away from the pool.')
    one(v, c); Object.assign(a, { outline: v.outline, tile: v.tile, layers: v.layers, levels: v.levels }); Object.assign(next, { items: v.items, pool: v.pool, coping: v.coping, areas: v.areas, building: v.building, spots: v.spots, name: v.name })
  } validate(next); return { ok: true, project: next } }
  catch (e: any) { return { ok: false, error: e instanceof Refused ? e.message : 'That change could not be read.' } }
}
