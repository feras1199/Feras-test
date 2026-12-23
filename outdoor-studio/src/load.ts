// Opens saved projects. Anything damaged or out of range is refused as a whole.
import { calc } from './engine/calc'
import { apply } from './engine/commands'
import { type Node, ROOMS } from './engine/house'
import { blank, ELEMENTS, type Project } from './engine/model'
const num = (v: any) => typeof v === 'number' && Number.isFinite(v), pts = (a: any, n: number) => Array.isArray(a) && a.length >= n && a.length <= 200 && a.every((q) => Array.isArray(q) && num(q[0]) && num(q[1]))
/** Every number in the default must still be a number, or null where the default is null. */
const like = (d: any, v: any): boolean => d === null ? v === null || num(v) : typeof d === 'number' ? num(v) : typeof d === 'object' ? !!v && Object.keys(d).every((k) => like(d[k], v[k])) : typeof d === typeof v
const layers = (d: Project, a: any) => Array.isArray(a) && a.length === d.layers.length && a.every((l, i) => l && l.id === d.layers[i].id && num(l.thickness) && l.thickness >= 0 && num(l.waste) && typeof l.name === 'string')
const tree = (n: any, depth = 0): n is Node => !!n && depth < 24 && typeof n.id === 'string' && ('room' in n ? !!ROOMS[n.room as keyof typeof ROOMS] && typeof n.name === 'string' : (n.dir === 'x' || n.dir === 'y') && num(n.at) && n.at > 0 && n.at < 1 && tree(n.a, depth + 1) && tree(n.b, depth + 1))
export function load(v: any): Project | null {
  try {
    if (!v || (v.v !== 1 && v.v !== 2) || !pts(v.outline, 3) || !v.tile || !v.levels) return null
    const d = blank(), p: Project = { ...d, ...v, v: 2, coping: { ...d.coping, ...v.coping }, tile: { ...d.tile, ...v.tile }, levels: { ...d.levels, ...v.levels }, factors: { ...d.factors, ...v.factors }, status: { ...d.status, ...v.status } }
    if (!layers(d, p.layers) || !like(d.tile, p.tile) || !like({ ...d.levels, ground: null }, p.levels) || !like(d.factors, p.factors) || !like(d.coping, p.coping) || !num(p.margin) || !num(p.gst) || typeof p.name !== 'string') return null
    if (p.tile.w < 40 || p.tile.h < 40 || p.tile.joint < 0 || p.levels.ratio <= 0) return null
    if (p.pool && !(num(p.pool.x) && num(p.pool.y) && num(p.pool.w) && num(p.pool.h))) return null
    if (!Array.isArray(p.items) || p.items.length > 600 || !p.items.every((i) => i && typeof i.id === 'string' && ELEMENTS[i.type] && pts(i.pts, 1))) return null
    if (!Array.isArray(p.areas) || p.areas.length > 12 || !p.areas.every((a) => a && typeof a.id === 'string' && typeof a.name === 'string' && pts(a.outline, 3) && layers(d, a.layers) && like(d.tile, a.tile) && like({ ...d.levels, ground: null }, a.levels) && a.tile.w >= 40 && a.tile.h >= 40)) return null
    if (!Array.isArray(p.spots) || !p.spots.every((s) => s && num(s.x) && num(s.y) && num(s.z))) return null
    if (p.building && !(tree(p.building.tree) && ['x', 'y', 'w', 'h', 'ext', 'int', 'height', 'pitch', 'floor'].every((k) => num((p.building as any)[k])))) return null
    p.locks = Array.isArray(p.locks) ? p.locks : []; p.rates = p.rates && typeof p.rates === 'object' ? p.rates : {}
    return apply(p, []).ok && Number.isFinite(calc(p, true).area.paving) ? p : null
  } catch { return null }
}
