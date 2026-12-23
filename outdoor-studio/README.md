# Outdoor design studio

One page that turns a sentence, a drag or a typed size into a coordinated 2D plan, 3D model, drawing set, quantities and build sequence for pool surrounds, paving and simple single-storey houses. Preliminary design only: nothing it makes is ready for construction.

## Run it

    npm install
    npm run build        # makes dist/index.html, open it in a browser
    npm test             # calculation tests
    npm run typecheck
    node tests/browser.cjs dist/check          # drives the page, or add one part: edit build house files ai sizes
    python3 tests/check_exports.py dist/check  # reads PDF, DXF and Excel (ezdxf openpyxl pypdf)
    python3 tests/check_ifc.py dist            # reads IFC (ifcopenshell)

## How it fits together

- `src/engine/` is the project model and all maths. It never touches the page, the network or AI.
  `model` project data, `commands` every allowed change, `calc` quantities and checks, `tiles` layout, cuts and best start,
  `ground` spot levels and DXF outlines, `house` rooms, walls, doors and layout search, `stages` build sequence, `parse` plain sentences.
- `src/ui/` is the screen, `src/view3d.ts` the 3D view, `src/sheets*.ts` the A3 sheets, `src/exports.ts` PDF, DXF and Excel, `src/ifc.ts` IFC4, `src/load.ts` opening saved files.
- AI only proposes commands. A batch is applied whole or refused whole, shown as a preview, and undone in one step.

## Limits

- Structure, drainage capacity, pipe sizes, circuits, fire, energy, access and planning rules are not checked.
- Retaining walls, steps, pipes and house services are positions and quantities, not designs.
- Houses are single storey, on a rectangle, with straight walls. Roofs are gable, hip, skillion or flat.
- Cut and fill is sampled on a grid, covers paving only (not the pool or house), and is a guess outside the entered levels.
- Curved DXF sides are straightened on import. RVT files cannot be written; use IFC.
- No finished job has been compared with these quantities yet.

Do not commit real client data, rates or addresses. This repository is public.
