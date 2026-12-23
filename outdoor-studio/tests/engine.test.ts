import test from 'node:test'
import assert from 'node:assert/strict'
import { calc } from '../src/engine/calc'
import { apply, type Command } from '../src/engine/commands'
import { difference, rect, regionArea, type Pt } from '../src/engine/geometry'
import { blank, type Project, sample } from '../src/engine/model'
import { parse } from '../src/engine/parse'
import { layout, optimise, packCuts } from '../src/engine/tiles'
const near = (a: number, b: number, tol = 0.005) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`)
const go = (p: Project, ...c: Command[]) => { const r = apply(p, c); if (!r.ok) throw Error(r.error); return r.project }
const pool = () => go(blank(), { op: 'setPool', width: 8000, depth: 4000 })
const solve = (p: Project) => { const g = optimise(calc(p).paving, [0, 0], p.tile); let s = g.next(); while (!s.done) s = g.next(); return s.value }

test('areas: 12 x 8 m with 8 x 4 m pool and 300 mm coping', () => { const r = calc(pool()); near(r.area.outline, 96); near(r.area.pool, 32); near(r.area.coping, 7.56); near(r.area.paving, 56.44); near(r.copingInner, 24); near(r.copingOuterLen, 26.4) })
test('slab: 6.400 m3 with coping, 5.644 m3 without', () => { const p = pool(); near(calc(p).rows.find((r) => r.key === 'slab')!.net, 6.4, 1e-3); p.levels.slabUnderCoping = false; near(calc(p).rows.find((r) => r.key === 'slab')!.net, 5.644, 1e-3) })
test('tile counts match two independent calculations', () => { const p = pool(); let l = calc(p).layout; assert.deepEqual([l.full, l.cut, l.shaped, l.pieces.length], [169, 87, 4, 260]); l = calc(go(p, { op: 'rotateTiles' })).layout; assert.deepEqual([l.full, l.cut, l.shaped, l.pieces.length], [179, 97, 4, 280]) })
test('narrow pieces: 14 strips plus 2 corner notches, and a 20 mm shift removes them', () => { const p = pool(); assert.equal(calc(p).layout.narrow, 16); const r = calc(go(p, { op: 'setTile', startY: 20 })); assert.deepEqual([r.layout.pieces.length, r.layout.full, r.layout.narrow], [260, 150, 0]) })
test('opening fully inside one tile: 0.24 less 0.01 leaves 0.23 m2, one cut tile', () => {
  const one = (x: number, y: number, minCut = 100) => layout(difference([rect(0, 0, 600, 400)], [rect(x, y, 100, 100)]), [0, 0], { w: 600, h: 400, joint: 3, pattern: 'grid', angle: 0, ox: 0, oy: 0, minCut })
  const l = one(250, 150); near(l.area / 1e6, .23, 1e-9); assert.deepEqual([l.full, l.cut, l.shaped, l.narrow, l.pieces.length], [0, 0, 1, 0, 1]); near(packCuts(l.pieces, 600, 400, 3, true).length, 1)
  assert.equal(one(250, 60).narrow, 1) // 60 mm strip left beside the opening
  assert.equal(one(250, 0).shaped, 1); near(one(250, 0).area / 1e6, .23, 1e-9)
})
test('post inside one tile of a real layout: one more cut, area falls by the opening', () => {
  const p = pool(), a = calc(p), q = go(p, { op: 'addItem', type: 'post', x: 850, y: 550 }), b = calc(q)
  near(a.area.paving - b.area.paving, .01, 1e-9); near((a.layout.area - b.layout.area) / 1e6, .01, 1e-9); assert.equal(b.layout.full, a.layout.full - 1); assert.equal(b.layout.shaped, a.layout.shaped + 1); assert.equal(b.layout.pieces.length, a.layout.pieces.length); assert.equal(b.tilesReuse, b.layout.full + b.stock.length)
})
test('two openings in one tile, and one across a joint', () => {
  const p = pool(), a = calc(p); let b = calc(go(p, { op: 'addItem', type: 'post', x: 700, y: 550, width: 50, depth: 50 }, { op: 'addItem', type: 'post', x: 1000, y: 550, width: 50, depth: 50 })); assert.equal(b.layout.shaped, a.layout.shaped + 1); near((a.layout.area - b.layout.area) / 1e6, .005, 1e-9)
  b = calc(go(p, { op: 'addItem', type: 'post', x: 1150, y: 550 })); assert.equal(b.layout.shaped, a.layout.shaped + 2); near((a.layout.area - b.layout.area) / 1e6, .0097, 1e-9)
})
test('best start is at least as good as the 20 mm shift', () => { const p = pool(), t = calc(go(p, { op: 'setTile', startY: 20 })).tilesReuse, o = solve(p)[0]; assert.equal(o.narrow, 0); assert.ok(o.tiles <= t, `${o.tiles} > ${t}`) })
test('6027 x 4027 mm takes exactly 100 full tiles', () => { const l = calc(go(blank(), { op: 'setArea', width: 6027, depth: 4027 })).layout; assert.deepEqual([l.full, l.cut, l.shaped], [100, 0, 0]) })
test('best start removes every narrow piece from the sample', () => { const p = pool(); assert.ok(calc(p).layout.narrow > 0); const o = solve(p)[0]; assert.equal(o.narrow, 0); const r = calc(go(p, { op: 'setTile', width: o.w, height: o.h, startX: o.ox, startY: o.oy })); assert.equal(r.layout.narrow, 0); assert.equal(r.tilesReuse, o.tiles) })
test('tiles plus joints never exceed the paving, at any angle or pattern', () => { for (const angle of [0, 17, 45]) for (const pattern of ['grid', 'half', 'third'] as const) { const p = go(pool(), { op: 'setTile', angle, pattern, joint: 0 }), r = calc(p); near(r.layout.area / 1e6, r.area.paving, 0.01) } })
test('offcut plan: no overlaps, inside the tile, every cut piece once, blade width kept', () => {
  for (const p of [pool(), go(pool(), { op: 'setTile', angle: 30 }), go(pool(), { op: 'setPool', shape: 'oval' })]) {
    const r = calc(p), seen = new Set<number>()
    for (const s of r.stock) s.forEach((a, i) => { assert.ok(a.x >= -.02 && a.y >= -.02 && a.x + a.w <= p.tile.w + .02 && a.y + a.h <= p.tile.h + .02); assert.ok(!seen.has(a.piece.id)); seen.add(a.piece.id)
      s.slice(i + 1).forEach((b) => assert.ok(a.x + a.w + p.tile.kerf <= b.x + .03 || b.x + b.w + p.tile.kerf <= a.x + .03 || a.y + a.h + p.tile.kerf <= b.y + .03 || b.y + b.h + p.tile.kerf <= a.y + .03)) })
    assert.equal(seen.size, r.layout.cut + r.layout.shaped); assert.ok(r.tilesReuse * p.tile.w * p.tile.h >= r.layout.area - 1); assert.ok(r.tilesReuse <= r.tilesNoReuse)
  }
})
test('levels: 275 mm build-up gives formation 99.725 when flat', () => { const r = calc(go(pool(), { op: 'setFall', mode: 'flat' })); assert.equal(r.rl.total, 275); near(r.rl.formationLow, 99.725, 1e-9) })
test('one-way fall: 12 m at 1:100 drops 120 mm, average screed is 60 mm above minimum', () => { const r = calc(go(blank(), { op: 'setFall', towards: 'east', ratio: 100 })); near(r.maxDrop, 120, 1e-6); near(r.screed.max, 160, 1e-6); near(r.screed.mean, 100, 1e-6); near(r.screed.volume, 9.6, 1e-6) })
test('fall away from pool: corner drop and mean screed match a separate integration', () => {
  const r = calc(pool()); near(r.maxDrop, Math.hypot(1700, 1700) / 100, .01)
  let t = 0, n = 0; for (let x = 10; x < 12000; x += 20) for (let y = 10; y < 8000; y += 20) { const dx = Math.max(1700 - x, 0, x - 10300), dy = Math.max(1700 - y, 0, y - 6300); if (dx || dy) { t += Math.hypot(dx, dy) / 100; n++ } }
  near(r.screed.volume, (56.44 * (40 + r.maxDrop - t / n) + 7.56 * (40 + r.maxDrop)) / 1000, .01)
})
test('sloped slab keeps the screed even', () => { const r = calc(go(pool(), { op: 'setSlab', mode: 'follow' })); assert.equal(r.screed.max, 40); near(r.screed.volume, 64 * .04, 1e-6) })
test('water: house is flagged, and a drain fixes it', () => { const p = go(pool(), { op: 'addItem', type: 'house', side: 'north' }); assert.ok(calc(p).checks.some((c) => c.level === 'fix' && /house/.test(c.text))); const r = calc(go(p, { op: 'addItem', type: 'drain', side: 'north' })); assert.ok(r.receivers.some((q) => q.to === 'Channel drain')); near(r.receivers.reduce((s, q) => s + q.area, 0), r.area.paving, 0.2) })
test('water: one-way fall reports paving that drains into the pool', () => { const r = calc(go(pool(), { op: 'setFall', towards: 'east' })); near(r.receivers.find((q) => q.to === 'Pool')!.area, 1.7 * 4.6, .4) })
test('excavation from ground level', () => { const r = calc(go(pool(), { op: 'setFall', mode: 'flat' }, { op: 'setLevels', ground: 100 })); near(r.rows.find((q) => q.key === 'excavation')!.net, 64 * .275, 1e-6) })
test('cost: missing rates stay missing, given rates add up', () => { const p = pool(); let r = calc(p); assert.equal(r.cost.total, 0); assert.equal(r.cost.missing, r.rows.length); p.rates.coping = { material: null, labour: 50 }; p.margin = 10; r = calc(p); near(r.cost.subtotal, 1200); near(r.cost.total, 1200 * 1.1 * 1.1) })
test('refused changes leave the project untouched', () => { const p = pool(), before = JSON.stringify(p); const r = apply(p, [{ op: 'setCoping', width: 400 }, { op: 'setPool', width: 20000, depth: 4000 }]); assert.equal(r.ok, false); assert.match((r as any).error, /does not fit/); assert.equal(JSON.stringify(p), before) })
test('bad AI output is refused', () => { for (const c of [{ op: 'explode' }, { op: 'setPool', width: 'big' }, { op: 'setLayer', layer: 'gold', thickness: 5 }, { op: 'setCoping', width: NaN }, { op: 'setOutline', points: [[0, 0], [5000, 5000], [5000, 0], [0, 5000]] }, { op: 'addItem', type: 'volcano' }] as any) assert.equal(apply(pool(), [c]).ok, false, JSON.stringify(c)) })
test('locks hold', () => { const p = pool(); p.locks = ['outline']; assert.match((apply(p, [{ op: 'setArea', width: 9000, depth: 9000 }]) as any).error, /locked/) })
test('odd shapes: L outline, oval, rounded and L pools stay consistent', () => { const p = go(blank(), { op: 'setOutline', points: [[0, 0], [14000, 0], [14000, 9000], [9000, 9000], [9000, 12000], [0, 12000]] as Pt[] }); for (const shape of ['rect', 'oval', 'round-ends', 'L'] as const) { const r = calc(go(p, { op: 'setPool', shape, width: 7000, depth: 4000, x: 2000, y: 2500 })); near(r.area.outline, r.area.pool + r.area.coping + r.area.paving, .001); assert.ok(r.layout.area / 1e6 < r.area.paving) } })
test('save and reopen gives the same result', () => { const p = sample(), a = calc(p), b = calc(JSON.parse(JSON.stringify(p))); assert.deepEqual(a.rows, b.rows) })
test('region area helper', () => near(regionArea([{ outer: rect(0, 0, 10, 10), holes: [rect(2, 2, 2, 2)] }]), 96))

const prompts: [string, (p: Project) => boolean][] = [
  ['Design a 12 x 8 m area with an 8 x 4 m pool, 300 mm coping and 600x400 travertine', (p) => p.pool!.w === 8000 && p.coping.width === 300 && p.tile.w === 600],
  ['Create a 15m by 10m courtyard with a 9 x 4 oval pool', (p) => p.outline[2][0] === 15000 && p.pool!.shape === 'oval'],
  ['Move the pool 500 mm east', (p) => p.pool!.x === 2500], ['shift pool 1 m south', (p) => p.pool!.y === 1000],
  ['use 600 x 600 porcelain in half bond with 5mm joints', (p) => p.tile.h === 600 && p.tile.name === 'Porcelain' && p.tile.pattern === 'half' && p.tile.joint === 5],
  ['fall 1:80 towards the south', (p) => p.levels.ratio === 80 && p.levels.direction === 270 && p.levels.mode === 'plane'], ['2% fall away from the pool', (p) => p.levels.ratio === 50 && p.levels.mode === 'away'],
  ['add a garden bed 1.2 m wide along the west side', (p) => p.items.some((i) => i.type === 'garden' && i.pts[1][0] === 1200)], ['Add 6 lights and a channel drain on the north side', (p) => p.items.filter((i) => i.type === 'light').length === 6 && p.items.some((i) => i.type === 'drain')],
  ['make the slab 120 mm and the road base 150mm', (p) => p.layers[3].thickness === 120 && p.layers[4].thickness === 150], ['add a 150 x 150 mm post', (p) => p.items.some((i) => i.type === 'post' && i.pts[1][0] - i.pts[0][0] === 150)], ['screed 30', (p) => p.layers[2].thickness === 30], ['remove the pool', (p) => !p.pool], ['rotate the tiles', (p) => p.tile.w === 400], ['lay the tiles on the diagonal', (p) => p.tile.angle === 45], ['ground level 99.9', (p) => p.levels.ground === 99.9],
]
for (const [t, ok] of prompts) test('prompt: ' + t, () => { const r = parse(t); assert.deepEqual(r.missed, []); assert.ok(ok(go(r.fresh ? blank() : pool(), ...r.commands)), JSON.stringify(r.commands)) })
test('prompt: says what it did not understand', () => { const r = parse('add a helicopter pad, coping 350'); assert.equal(r.missed.length, 1); assert.equal(r.commands.length, 1) })
