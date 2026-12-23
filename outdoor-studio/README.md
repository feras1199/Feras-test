# Outdoor design studio

A browser prototype for pool surrounds and outdoor paving. Type a request or drag the plan, and one project model updates the 2D plan, layered 3D view, drawing sheets, cutting list, levels, drainage and quantities.

**Preliminary design only. Nothing here is checked against Australian Standards or approved for construction.**

    npm install
    npm run build        # writes dist/index.html, one file that opens in a browser
    npm test             # calculation tests
    node tests/browser.cjs dist/check       # drives the page (needs Playwright)
    python3 tests/check_exports.py dist/check   # reads the saved PDF, DXF and Excel files

## Layout

- `src/engine/`: the model and all calculations. No screen code, so it can move into another editor.
- `src/engine/commands.ts`: the only way designs change. A batch works completely or changes nothing.
- `src/ai.ts`: asks Claude for commands when the page is hosted on claude.ai. Elsewhere `parse.ts` reads plain sentences.
- `src/sheets.ts`, `src/exports.ts`: A3 sheets, PDF, DXF (R12, mm) and Excel.

## How it calculates

- Fall "away from the pool" drops by distance from the coping. A one-way fall is a flat plane.
- With a flat slab, screed is thickest at the high side and never thinner than the minimum entered.
- Offcut reuse uses straight cuts and a saw blade allowance. It is a good plan, not a proven minimum. Notched pieces each take their full bounding size.
- Openings inside a tile (posts, sleeves) are taken out of its area and make it a cut tile.
- "Find best start" searches a set of start positions, so a slightly better one may exist.
- Material rates multiply order quantities. Labour rates multiply net quantities. Blank rates stay blank.

## Not included

Pool shell and equipment, fencing checks, structural and geotechnical design, reinforcement and joints, drain and pipe sizing, circuit design, uneven existing ground, houses with rooms, IFC or Revit files.

Placeholders to replace for each job: 150 mm/h rain, 75 mm screed limit, 1.25 compaction and bulking, waste and breakage percentages.
