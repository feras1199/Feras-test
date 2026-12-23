// The finishes shown in 3D. They change how the job looks and what it is called, never a quantity.
import type { Project } from './model'
export const PAVING = { travertine: 'Travertine', silver: 'Silver travertine', granite: 'Light granite', greystone: 'Grey granite', bluestone: 'Bluestone', sandstone: 'Sandstone', porcelain: 'Porcelain', aggregate: 'Exposed aggregate' }
export const WALL = { render: 'White render', warm: 'Warm grey render', redbrick: 'Red brick', darkbrick: 'Dark brick', boards: 'Painted boards', cladding: 'Timber cladding' }
export const ROOF = { metal: 'Dark metal', lightmetal: 'Light metal', rooftile: 'Grey tiles', terracotta: 'Terracotta tiles' }
export const DECK = { hardwood: 'Red hardwood', oak: 'Light timber', grey: 'Weathered grey' }
export const POOL = { blue: 'Blue mosaic', white: 'White pebble', dark: 'Dark pebble' }
export type Paving = keyof typeof PAVING
export interface Looks { coping: 'same' | Paving; wall: keyof typeof WALL; roof: keyof typeof ROOF; deck: keyof typeof DECK; pool: keyof typeof POOL }
export const LOOKS: { [K in keyof Looks]: Record<string, string> } = { coping: { same: 'Same as paving', ...PAVING }, wall: WALL, roof: ROOF, deck: DECK, pool: POOL }
const START: Looks = { coping: 'same', wall: 'render', roof: 'metal', deck: 'hardwood', pool: 'blue' }
/** Reads the finish from a material name such as "Silver travertine tumbled". */
export function guess(name: string): Paving | null {
  const n = name.toLowerCase(); for (const [re, id] of [[/(silver|grey|gray|walnut).*travertine/, 'silver'], [/travertine|limestone|marble/, 'travertine'], [/(dark|grey|gray|charcoal).*granite/, 'greystone'], [/granite/, 'granite'], [/bluestone|slate|basalt/, 'bluestone'], [/sandstone/, 'sandstone'], [/aggregate|pebble/, 'aggregate'], [/porcelain|concrete|ceramic|paver/, 'porcelain']] as [RegExp, Paving][]) if (re.test(n)) return id
  return null
}
export const pavingLook = (t: Project['tile']): Paving => (t.look && Object.hasOwn(PAVING, t.look) ? (t.look as Paving) : guess(t.name) ?? 'travertine')
/** Saved files can hold anything, so an unknown finish falls back to the starting one. */
export const looks = (p: Project): Looks => Object.fromEntries(Object.entries(START).map(([k, d]) => { const v = (p.looks as any)?.[k]; return [k, typeof v === 'string' && Object.hasOwn(LOOKS[k as keyof Looks], v) ? v : d] })) as unknown as Looks
