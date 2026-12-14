# NSW slab, Layer 1: bare block to ready-to-pour

Hypothetical 600 m² Western Sydney lot, Class M clay, 1 m fall, 200 m² brick-veneer house on a stiffened raft (AS 2870 / NCC 2022 Housing Provisions).

- `index.html`: interactive Three.js model. Step slider (15 steps), toggleable layers, exploded view, 3D clipping and SVG cross-sections with RLs, revision switch (R1 failed attempt, R2 fixed) and a live clash/level checker. Open in a browser (loads three.js r147 from jsDelivr).
- `LAYER1_GUIDE.md`: the written guide. Every step with what/why, numbers, plant, who, hazards, checks, STOP point, link to next layer, common mistakes, clause citations and UNVERIFIED flags.
- `tools/check_and_render.js`: Playwright harness that runs the checker for R1 and R2 and writes screenshots to `renders/`.
  `node tools/check_and_render.js <path-to-three.min.js> [outdir]`
- `renders/`: screenshots from the last run.

Not a design. Needs geotech, structural and hydraulic design and the approved plans before use.
