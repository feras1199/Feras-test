import { strToU8, zipSync } from 'fflate'
import { jsPDF } from 'jspdf'
import type { Result } from './engine/calc'
import { dist, paths, type Pt } from './engine/geometry'
import { markAt } from './engine/tiles'
import { ELEMENTS, props, type Project, type Subject, SUBJECTS } from './engine/model'
import { stages } from './engine/stages'
import { openPoly, swing } from './sheets-more'
import { PAPER, type Sheet } from './sheets'

export function toPdf(list: Sheet[]): Blob {
  const d = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [PAPER.w, PAPER.h], compress: true })
  list.forEach((s, n) => {
    if (n) d.addPage([PAPER.w, PAPER.h], 'landscape')
    d.outline.add(null, `${s.no} ${s.title}`, { pageNumber: n + 1 })
    for (const q of s.prims) {
      if (q.k === 'path') {
        if (q.stroke) d.setDrawColor(q.stroke); if (q.fill) d.setFillColor(q.fill); d.setLineWidth(q.w || 0.1); d.setLineDashPattern(q.dash || [], 0)
        for (const r of q.d) { r.forEach((z, i) => (i ? d.lineTo(z[0], z[1]) : d.moveTo(z[0], z[1]))); if (q.close) d.close() }
        q.fill && q.stroke ? d.fillStrokeEvenOdd() : q.fill ? d.fillEvenOdd() : d.stroke()
      } else if (q.k === 'dot') { d.setLineDashPattern([], 0); d.setLineWidth(0.35); if (q.stroke) d.setDrawColor(q.stroke); if (q.fill) d.setFillColor(q.fill); d.circle(q.x, q.y, q.r, q.fill && q.stroke ? 'FD' : q.fill ? 'F' : 'S') }
      else { d.setFont('helvetica', q.b ? 'bold' : 'normal'); d.setFontSize((q.h * 72) / 25.4); d.setTextColor(q.c || '#13262b'); const a = q.a === 'middle' ? 0.5 : q.a === 'end' ? 1 : 0, w = d.getTextWidth(q.s) * a, t = ((q.rot || 0) * Math.PI) / 180; d.text(q.s, q.x - w * Math.cos(t), q.y - w * Math.sin(t), { angle: -(q.rot || 0) }) }
    }
  })
  return d.output('blob')
}

/** Plain R12 DXF in real millimetres, with named layers. */
export function toDxf(p: Project, r: Result): string {
  const o: (string | number)[] = [], g = (...v: (string | number)[]) => o.push(...v), n = (v: number) => +v.toFixed(3)
  const L: Record<string, number> = { OUTLINE: 7, POOL: 4, COPING: 30, 'TILES-FULL': 8, 'TILES-CUT': 42, 'TILES-MARKS': 42, GARDEN: 3, POST: 7, DECK: 34, HOUSE: 9, DRAIN: 5, POWER: 1, WATER: 5, LIGHT: 2, OUTLET: 1, TAP: 5, STEPS: 9, WALL: 9, FENCE: 8, STORM: 3, SEWER: 32, PIT: 3, 'HOUSE-WALLS': 7, 'HOUSE-OPENINGS': 4, 'HOUSE-ROOMS': 8, 'HOUSE-SERVICES': 1, 'HOUSE-WASTE': 32, 'GROUND-LEVELS': 32, DIMENSIONS: 6, LEVELS: 6, NOTES: 1 }
  g(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC', 0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 1, 0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0, 0, 'ENDTAB', 0, 'TABLE', 2, 'LAYER', 70, Object.keys(L).length)
  for (const [k, c] of Object.entries(L)) g(0, 'LAYER', 2, k, 70, 0, 62, c, 6, 'CONTINUOUS')
  g(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES')
  const poly = (l: string, q: Pt[], closed = true) => { g(0, 'POLYLINE', 8, l, 66, 1, 70, closed ? 1 : 0, 10, 0, 20, 0, 30, 0); for (const z of q) g(0, 'VERTEX', 8, l, 10, n(z[0]), 20, n(z[1]), 30, 0); g(0, 'SEQEND', 8, l) }
  const text = (l: string, x: number, y: number, h: number, s: string) => g(0, 'TEXT', 8, l, 10, n(x), 20, n(y), 30, 0, 40, h, 1, s.replace(/[^\x20-\x7e]/g, '?'))
  poly('OUTLINE', p.outline); if (r.pool) poly('POOL', r.pool); paths(r.coping).forEach((q) => poly('COPING', q))
  for (const q of [r, ...r.extras.map((e) => e.res)]) for (const t of q.layout.pieces) { poly(t.kind === 'full' ? 'TILES-FULL' : 'TILES-CUT', t.poly); t.holes.forEach((h) => poly('TILES-CUT', h)); if (t.mark) { const c = markAt(t); text('TILES-MARKS', c[0] - 20, c[1] - 20, 40, t.mark) } }
  for (const a of p.areas) poly('OUTLINE', a.outline)
  for (const q of p.spots) { g(0, 'POINT', 8, 'GROUND-LEVELS', 10, n(q.x), 20, n(q.y), 30, n(q.z * 1000)); text('GROUND-LEVELS', q.x + 60, q.y + 60, 100, q.z.toFixed(3)) }
  if (r.house) { const h = r.house; paths(h.shell).forEach((q) => poly('HOUSE-WALLS', q)); for (const o of h.openings) { const w = h.walls.find((q) => q.id === o.wall)!; poly('HOUSE-OPENINGS', openPoly(w, o.at - o.w / 2, o.at + o.w / 2)); if (o.kind === 'door' || o.kind === 'entry') swing(h, o).forEach((q) => poly('HOUSE-OPENINGS', q, false)) } for (const q of h.rooms) text('HOUSE-ROOMS', q.box.x + 200, q.box.y + q.box.h / 2, 150, `${q.name} ${q.area.toFixed(1)} m2`); for (const q of h.points) { g(0, 'CIRCLE', 8, 'HOUSE-SERVICES', 10, n(q.at[0]), 20, n(q.at[1]), 30, 0, 40, 75); text('HOUSE-SERVICES', q.at[0] + 90, q.at[1], 80, q.type.toUpperCase()) } h.drains.forEach((q) => poly('HOUSE-WASTE', q, false)) }
  for (const i of p.items) { const l = i.type.toUpperCase(), k = ELEMENTS[i.type].kind; if (k === 'point') g(0, 'CIRCLE', 8, l, 10, n(i.pts[0][0]), 20, n(i.pts[0][1]), 30, 0, 40, 75); else poly(l, i.pts, k === 'area') }
  p.outline.forEach((a, i) => { const b = p.outline[(i + 1) % p.outline.length]; text('DIMENSIONS', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 120, String(Math.round(dist(a, b)))); text('LEVELS', a[0] + 60, a[1] + 60, 100, 'RL ' + (p.levels.finished - r.drop(a) / 1000).toFixed(3)) })
  text('NOTES', p.outline[0][0], p.outline[0][1] - 500, 150, `${p.name} - PRELIMINARY, NOT FOR CONSTRUCTION - UNITS MM`)
  g(0, 'ENDSEC', 0, 'EOF'); return o.join('\r\n') + '\r\n'
}

type Cell = string | number | null | { f: string; v: number } | { b: string }
/** Small Excel writer: text, numbers and live formulas. */
export function toXlsx(p: Project, r: Result): Uint8Array {
  const x = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
  const col = (i: number) => String.fromCharCode(65 + i)
  const sheet = (rows: Cell[][], widths: number[]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((c, i) => `<row r="${i + 1}">${c.map((v, j) => { const a = col(j) + (i + 1); if (v === null || v === '') return ''; if (typeof v === 'number') return `<c r="${a}" s="${Number.isInteger(v) ? 0 : 2}"><v>${v}</v></c>`; if (typeof v === 'string') return `<c r="${a}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`; if ('b' in v) return `<c r="${a}" s="1" t="inlineStr"><is><t>${x(v.b)}</t></is></c>`; return `<c r="${a}" s="2"><f>${x(v.f)}</f><v>${v.v}</v></c>` }).join('')}</row>`).join('')}</sheetData></worksheet>`
  const b = (s: string) => ({ b: s }), q: Cell[][] = [[b(p.name)], ['Preliminary. Material cost = order x material rate. Labour cost = net x labour rate. Blank rates are not priced.'], [], ['Group', 'Item', 'Unit', 'Net', 'Order', 'Material rate', 'Labour rate', 'Cost', 'Basis'].map(b)]
  r.rows.forEach((w, i) => { const n = q.length + 1, k = p.rates[w.key], c = r.cost.lines[i]; q.push([w.group, w.item, w.unit, w.net, w.order, k?.material ?? null, k?.labour ?? null, { f: `E${n}*F${n}+D${n}*G${n}`, v: (c.material || 0) + (c.labour || 0) }, w.basis]) })
  const e = q.length; q.push([]); const s = q.length + 1
  q.push([null, 'Subtotal', null, null, null, null, null, { f: `SUM(H5:H${e})`, v: r.cost.subtotal }], [null, 'Margin (markup) %', null, null, null, null, p.margin, { f: `H${s}*G${s + 1}/100`, v: r.cost.margin }], [null, 'GST %', null, null, null, null, p.gst, { f: `(H${s}+H${s + 1})*G${s + 2}/100`, v: r.cost.gst }], [null, b('Total'), null, null, null, null, null, { f: `SUM(H${s}:H${s + 2})`, v: r.cost.total }])
  if (r.cost.missing) q.push([null, `${r.cost.missing} items have no rate, so this total is incomplete`])
  const all = [{ n: 'Main area', q: r }, ...r.extras.map((e) => ({ n: e.name, q: e.res }))]
  const cuts: Cell[][] = [['Mark', 'Length mm', 'Width mm', 'Quantity', 'Shape', 'Narrow', 'Area'].map(b), ...all.flatMap(({ n, q: k }) => k.cuts.map((c) => [c.mark, c.w, c.h, c.count, c.shaped ? 'Shaped, see plan' : 'Rectangle', c.narrow ? 'Yes' : 'No', n] as Cell[]))]
  const plan: Cell[][] = [['Stock tile', 'Piece mark', 'Cut length mm', 'Cut width mm', 'From left mm', 'From bottom mm', 'Area'].map(b), ...all.flatMap(({ n, q: k }) => k.stock.flatMap((t, i) => t.map((z) => [i + 1, z.piece.mark || '', Math.round(z.w), Math.round(z.h), Math.round(z.x), Math.round(z.y), n] as Cell[])))]
  const seq: Cell[][] = [['Step', 'Stage', 'Item', 'Net', 'Unit', 'Check before moving on'].map(b), ...stages(p, r.rows).flatMap((t, i) => (t.rows.length ? t.rows : [null]).map((w, k) => [k ? null : i + 1, k ? null : t.name, w?.item ?? null, w?.net ?? null, w?.unit ?? null, k ? null : t.holds.join('. ')] as Cell[]))]
  const pipes: Cell[][] = [['Route', 'Size mm', 'Length m', 'Start level m', 'End level m', 'Drop mm'].map(b), ...r.pipes.map((z) => [z.item.id, props(z.item).dia, z.length, z.start, z.end, z.drop] as Cell[])]
  const house: Cell[][] = r.house ? [['Room', 'Inside area m2'].map(b), ...r.house.rooms.map((z) => [z.name, z.area] as Cell[]), [], ['Opening', 'Room', 'Width mm', 'Height mm', 'Sill mm'].map(b), ...r.house.openings.map((o) => [o.kind, r.house!.rooms.find((z) => z.id === o.room)!.name, Math.round(o.w), o.head - o.sill, o.sill] as Cell[])] : []
  const notes: Cell[][] = [[b('Source of dimensions')], ...(Object.keys(SUBJECTS) as Subject[]).map((k) => [SUBJECTS[k], p.status[k]] as Cell[]), [], [b('Checks')], ...r.checks.map((c) => [c.text] as Cell[])]
  const tabs: [string, string][] = [['Quantities', sheet(q, [18, 30, 8, 11, 11, 13, 13, 13, 70])], ['Cutting list', sheet(cuts, [10, 12, 12, 11, 18, 10, 16])], ['Offcut plan', sheet(plan, [12, 12, 14, 14, 14, 16, 16])], ['Stages', sheet(seq, [7, 32, 32, 11, 8, 70])], ...(r.pipes.length ? [['Pipes', sheet(pipes, [16, 10, 11, 13, 13, 10])] as [string, string]] : []), ...(house.length ? [['House', sheet(house, [22, 18, 11, 11, 11])] as [string, string]] : []), ['Assumptions', sheet(notes, [70, 14])]]
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', K = 'http://schemas.openxmlformats.org/package/2006/relationships'
  const files: Record<string, string> = {
    '[Content_Types].xml': `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${tabs.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${H}<Relationships xmlns="${K}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${tabs.map(([t], i) => `<sheet name="${t}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels': `${H}<Relationships xmlns="${K}">${tabs.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId99" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${H}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00#"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  }
  tabs.forEach(([, s2], i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = s2))
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))
}
