import { bounds, type Pt, rect } from './geometry'
export type Status = 'assumed' | 'measured' | 'verified'
export type Subject = 'outline' | 'pool' | 'coping' | 'tile' | 'layers' | 'levels'
export const SUBJECTS: Record<Subject, string> = { outline: 'Paved area outline', pool: 'Pool size and position', coping: 'Coping', tile: 'Tile size and joint', layers: 'Layer thicknesses', levels: 'Levels and falls' }
export type ElementType = 'garden' | 'deck' | 'house' | 'post' | 'drain' | 'power' | 'water' | 'light' | 'outlet' | 'tap'
export const ELEMENTS: Record<ElementType, { name: string; kind: 'area' | 'line' | 'point' }> = {
  garden: { name: 'Garden bed', kind: 'area' }, deck: { name: 'Deck', kind: 'area' }, house: { name: 'House', kind: 'area' }, post: { name: 'Post or opening', kind: 'area' },
  drain: { name: 'Channel drain', kind: 'line' }, power: { name: 'Power route', kind: 'line' }, water: { name: 'Water route', kind: 'line' },
  light: { name: 'Light', kind: 'point' }, outlet: { name: 'Power point', kind: 'point' }, tap: { name: 'Tap', kind: 'point' },
}
export interface Item { id: string; type: ElementType; pts: Pt[] }
export type LayerId = 'tile' | 'adhesive' | 'screed' | 'slab' | 'base'
export interface Layer { id: LayerId; name: string; thickness: number; waste: number }
export type PoolShape = 'rect' | 'round-ends' | 'oval' | 'L'
export interface Project {
  v: 1; name: string; outline: Pt[]
  pool: { shape: PoolShape; x: number; y: number; w: number; h: number } | null
  coping: { width: number; unit: number }
  tile: { name: string; w: number; h: number; joint: number; pattern: 'grid' | 'half' | 'third'; angle: number; ox: number; oy: number; kerf: number; minCut: number; turnOffcuts: boolean; breakage: number }
  layers: Layer[]
  levels: { finished: number; ground: number | null; mode: 'away' | 'plane' | 'flat'; ratio: number; direction: number; slab: 'flat' | 'follow'; maxScreed: number; slabUnderCoping: boolean }
  factors: { baseLoose: number; bulking: number; rain: number }
  items: Item[]
  status: Record<Subject, Status>
  locks: Subject[]
  rates: Record<string, { material: number | null; labour: number | null }>
  margin: number; gst: number
}
export function blank(): Project {
  return {
    v: 1, name: 'Untitled project', outline: rect(0, 0, 12000, 8000), pool: null,
    coping: { width: 300, unit: 600 },
    tile: { name: 'Travertine', w: 600, h: 400, joint: 3, pattern: 'grid', angle: 0, ox: 0, oy: 0, kerf: 3, minCut: 100, turnOffcuts: true, breakage: 5 },
    layers: [
      { id: 'tile', name: 'Travertine', thickness: 30, waste: 0 }, { id: 'adhesive', name: 'Adhesive', thickness: 5, waste: 10 },
      { id: 'screed', name: 'Screed (minimum)', thickness: 40, waste: 10 }, { id: 'slab', name: 'Concrete slab', thickness: 100, waste: 5 },
      { id: 'base', name: 'Compacted road base', thickness: 100, waste: 5 },
    ],
    levels: { finished: 100, ground: null, mode: 'away', ratio: 100, direction: 270, slab: 'flat', maxScreed: 75, slabUnderCoping: true },
    factors: { baseLoose: 1.25, bulking: 1.25, rain: 150 },
    items: [], status: { outline: 'assumed', pool: 'assumed', coping: 'assumed', tile: 'assumed', layers: 'assumed', levels: 'assumed' },
    locks: [], rates: {}, margin: 0, gst: 10,
  }
}
export function sample(): Project {
  const p = blank()
  p.name = 'Sample pool surround'
  p.pool = { shape: 'rect', x: 2000, y: 2000, w: 8000, h: 4000 }
  p.items = [
    { id: 'house-1', type: 'house', pts: rect(0, 8000, 12000, 2500) },
    { id: 'garden-1', type: 'garden', pts: rect(0, 0, 900, 3000) },
    { id: 'drain-1', type: 'drain', pts: [[0, 7950], [12000, 7950]] },
    { id: 'light-1', type: 'light', pts: [[1300, 7200]] }, { id: 'light-2', type: 'light', pts: [[10900, 7200]] },
    { id: 'light-3', type: 'light', pts: [[10900, 700]] }, { id: 'outlet-1', type: 'outlet', pts: [[11800, 7950]] },
    { id: 'power-1', type: 'power', pts: [[11800, 7950], [11800, 700], [10900, 700]] },
    { id: 'tap-1', type: 'tap', pts: [[300, 7900]] },
  ]
  return p
}
export function poolPolygon(p: Project): Pt[] | null {
  if (!p.pool) return null
  const { shape, x, y, w, h } = p.pool, out: Pt[] = []
  if (shape === 'L') return [[x, y], [x + w, y], [x + w, y + h / 2], [x + w / 2, y + h / 2], [x + w / 2, y + h], [x, y + h]]
  if (shape === 'oval') { for (let i = 0; i < 72; i++) { const a = (i / 36) * Math.PI; out.push([x + w / 2 + (w / 2) * Math.cos(a), y + h / 2 + (h / 2) * Math.sin(a)]) } return out }
  if (shape === 'round-ends') {
    const r = Math.min(w, h) / 2, across = w >= h
    for (let i = 0; i <= 36; i++) { const a = (i / 36) * Math.PI + (across ? -Math.PI / 2 : 0); out.push(across ? [x + w - r + r * Math.cos(a), y + r + r * Math.sin(a)] : [x + r + r * Math.cos(a), y + h - r + r * Math.sin(a)]) }
    for (let i = 0; i <= 36; i++) { const a = (i / 36) * Math.PI + (across ? Math.PI / 2 : Math.PI); out.push(across ? [x + r + r * Math.cos(a), y + r + r * Math.sin(a)] : [x + r + r * Math.cos(a), y + r + r * Math.sin(a)]) }
    return out
  }
  return rect(x, y, w, h)
}
export const layer = (p: Project, id: LayerId) => p.layers.find((l) => l.id === id)!
export const isRect = (o: Pt[]) => { const b = bounds(o); return o.length === 4 && o.every(([x, y]) => (x === b.x0 || x === b.x1) && (y === b.y0 || y === b.y1)) }
