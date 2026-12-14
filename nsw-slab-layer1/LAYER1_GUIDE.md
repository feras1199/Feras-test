# Layer 1: bare block to "ready to pour slab"

Hypothetical single-storey brick-veneer house, Western Sydney. Written as a builder's sequence with the code basis for each step. It goes with the 3D model in `index.html`, which uses the same numbers.

**Status of this document.** This is a study and planning aid, not a design. A real job needs a geotechnical site classification, a structural engineer's slab design, a hydraulic/drainage design, and the approved plans and consent conditions. Where any of those differ from this document, they govern.

**How to read the citations**

- **Verified**: I read the clause text in the primary source (ABCB online NCC, NSW legislation site, or NSW Government page) during this work.
- **Secondary**: taken from a credible secondary source (council spec, regulator fact sheet, standards preview) because the primary Australian Standard is paywalled. Treat as "likely right, confirm".
- **UNVERIFIED**: a number I could not confirm from any source I could read. Shown so you know where the gap is. Do not build to it without checking.
- **Assumed**: site data I made up to make the example concrete.

Code version: NSW currently applies **NCC 2022 (with Amendments)**. NSW has announced adoption of NCC 2025 from **1 May 2027** (secondary: Building Connection, April 2026). Housing Provisions (HP) clause numbers below are NCC 2022 ABCB Housing Provisions.

---

## 0. Assumptions (all hypothetical)

| Item | Value used | Basis |
|---|---|---|
| Lot | 15.0 m wide × 40.0 m deep = 600 m² | Assumed |
| Fall | 1.0 m, rising from street to rear (2.5%). Front boundary RL 50.00, rear RL 51.00 | Assumed (brief says 1 m fall) |
| Soil | Class M reactive clay, AS 2870 | Brief. A real job gets this from a geotech report (HP 4.2.2) |
| Topsoil | 150 mm | UNVERIFIED (assumed; varies 100–300 mm) |
| House | 10.0 m × 20.0 m = 200 m², long axis front to back | Brief, layout assumed |
| Setbacks | 2.5 m each side, 6.0 m front | Side ≥0.9 m checked (Housing Code). Front 6.0 m is UNVERIFIED (depends on street context and Codes SEPP Part 3 rules for the lot) |
| Walls | Brick veneer on timber frame | Brief |
| Slab | Stiffened raft, HP Table 4.2.14c Class M masonry veneer: D = 400, 3-L11TM beams at ≤5.0 m centres, SL72 slab mesh, 100 mm slab | Verified (HP 4.2.14) |
| FFL | RL 50.45 | Design result (see section 3) |
| Sewer | Sydney Water main in verge, IL 48.70; property junction at boundary IL 49.20 | Assumed. Get the real sewer service diagram |
| Stormwater | To street kerb (not modelled in detail) | Assumed |
| Salinity | Not assessed. Western Sydney has saline areas | Check council DCP / salinity map (see step 15) |
| Wet areas | Ensuite, bathroom, laundry and kitchen sink all on the left side of the house as seen from the street | Assumed |

---

## 1. Design decisions that drive every level (and why R1 failed)

The model carries two revisions so you can see what the checker caught.

**R1 (first attempt)**: FFL RL 50.60, single drain main running under the middle of the slab.

The checker found:

1. **Fill 475 mm of clay** under the front of the slab and its 1 m shoulder. HP 4.2.4(a)(iii)(B) allows controlled clay fill up to 400 mm (150 mm layers) under the deemed-to-satisfy rules. Over that needs an engineer. **FAIL**.
2. **Drain clashes with two internal beams**: the main ran along the slab at 1.65% and hit the internal beams at z = 16.0 m and 20.9 m (pipe invert above the beam base). A pipe through a stiffening beam cuts the beam. **FAIL**.
3. **Negative cover** (−76 mm) where the main left the slab: the pipe would have been above finished ground. **FAIL**.
4. **Edge beam width at base of rebate 190 mm** (rebate 160 wide) vs ≥200 mm (HP 4.2.21, written for footing slabs, applied here conservatively). **FAIL**.

**R2 (fixed)**:

- FFL dropped to **RL 50.45**. Pad (top of fill) = FFL − 100 slab − 50 sand = **RL 50.30**. Max fill now 325 mm, max cut 225 mm. Cut and fill roughly balance.
- Drainage re-routed: each wet area gets a **short collector** that runs at 2% to the nearest (left-side) edge beam, **drops under the edge beam** just outside it, and joins an **external main** that runs down the side setback at 1.8% to the boundary. Nothing crosses an internal beam.
- Side swale flattened from 1.0% to 0.6% to keep cover over the drains.
- Rebate width 150 mm, giving 200 mm of edge beam at the rebate base.

R2 passes all automated checks. Results are in section 4.

**Judgement calls an engineer has to accept** (I am flagging them, not resolving them):

- Slab 100 + sand 50 = 150 mm. With FFL 150 mm above finished ground at the wall (HP 3.3.3(b)), finished ground at the wall equals the pad level. So the 1 m shoulder of controlled fill around the slab is trimmed with a 5% crossfall rather than left flat. That meets the drainage rule but the engineer should confirm it is acceptable as the edge-beam support zone under HP 4.2.5(b).
- Drains pass **under** an edge beam. That is a trench below a footing. Backfill under the beam needs an engineer's detail (typically concrete or compacted fill and pipe lagging). I could not find and verify the specific AS 2870 clause, so it is marked UNVERIFIED.
- The front edge beam bears on about 50 mm of controlled fill over natural clay. HP 4.2.5(b) allows edge beams on controlled fill that extends 1 m past the perimeter with a batter no steeper than 2H:1V. The model meets that geometry.
- The boundary invert (RL 49.265) is only **65 mm** above the assumed sewer junction (RL 49.20). On a real job that margin is too thin to rely on until the real junction level is known.

---

## 2. The steps

Each step: **What and why**, **Numbers** (dimensions, levels, materials, tolerances), **Tools and plant**, **Who**, **Hazards**, **Quality check**, **STOP point**, **Link to next layer**, **Common mistakes**.

"Who" uses these levels: *labourer*, *supervised labourer*, *competent operator* (plant ticket / VOC), *licensed trade*, *engineer*, *certifier*. Licensing detail for plant operators and pest technicians is UNVERIFIED in this document; check NSW Fair Trading / SafeWork NSW for the current licence classes.

### Step 1. Approvals and pre-start

- **What and why.** Get the legal right to build before anything touches the ground. Two routes: development consent (DA) plus construction certificate (CC), or a complying development certificate (CDC) under the Housing Code (State Environmental Planning Policy (Exempt and Complying Development Codes) 2008, Part 3). Appoint a principal certifier (PC). Lodge the notice of commencement.
- **Numbers.**
  - Notice of commencement at least **2 days** before work starts, PC appointed first. EP&A Act 1979 **s 6.6**. *Verified.*
  - Home building compensation (HBC) insurance where the contract price is over **$20,000**. *Verified* (SIRA / NSW Government).
  - Long service levy **0.25%** of the cost for work of **$250,000 or more**, paid before work starts. *Verified* (Long Service Corporation).
  - Site classification report (Class M assumed here) and engineer's slab design must be part of the approved documents. HP 4.2.2. *Verified.*
  - Plumbing: Notice of Work before plumbing work starts (Plumbing and Drainage Act 2011 s 9). *Verified.*
- **Tools.** NSW Planning Portal, contract, insurance certificate.
- **Who.** Owner and licensed builder (principal contractor); principal certifier; geotech; structural engineer; surveyor.
- **Hazards.** Mainly commercial and legal: building without consent, uninsured work.
- **Quality check.** Approved plans stamped; consent conditions read and turned into a checklist; PC appointment accepted; commencement notice lodged; HBC certificate issued; levy receipt; site sign with PC and builder details.
- **STOP.** No plant on site until all of the above are in hand.
- **Next layer.** Approved levels, setbacks and slab design are the inputs to every later step.
- **Common mistakes.** Starting before the commencement notice; not reading consent conditions (they often add a survey or sediment requirement); missing the levy; the geotech report not matching the actual footprint.

### Step 2. Locate underground services

- **What and why.** Find every buried asset before digging. A struck gas or power line can kill.
- **Numbers.**
  - Before You Dig Australia (BYDA) referral: mandatory in NSW for excavation near electricity and gas assets (Electricity Supply Act 1995, Gas Supply Act 1996; BYDA regulator summary). *Secondary.*
  - WHS duty to obtain current underground services information before excavation: WHS Regulation, excavation provisions (previously 2017 Reg cl 304; the 2025 NSW Regulation section number is UNVERIFIED). SafeWork NSW Excavation Work Code of Practice. *Verified in COP; section number UNVERIFIED.*
  - Asset owner tolerance zones (hand dig only within them): per each asset owner's plans. UNVERIFIED as a single number; read the plans.
  - Assumed: sewer main in verge 1.5 m inside the property line, IL 48.70; junction at boundary IL 49.20; water, power pillar and NBN pit in the verge.
- **Tools.** BYDA plans, electromagnetic locator, ground-penetrating radar for non-metallic services, vacuum excavation or hand tools, paint and pegs.
- **Who.** Builder orders BYDA. Locating by a competent locator (many are accredited; accreditation is not universally mandatory, UNVERIFIED). Potholing by labourers by hand or vac truck operator.
- **Hazards.** Electrocution, gas leak, sewer contamination, flooding from a water main, NBN damage costs.
- **Quality check.** BYDA responses from all asset owners; marks on the ground match plans; potholes confirm depth; Sydney Water sewer service diagram obtained (gives junction position and depth).
- **STOP.** No machine excavation within any tolerance zone until the asset is exposed by hand or vacuum.
- **Next layer.** The sewer junction invert is the lowest level in the drainage design (Step 9). If it is higher than assumed, FFL may have to rise.
- **Common mistakes.** Assuming BYDA covers private services (it does not: old house drains, private power to a shed); BYDA plans expire; not potholing.

### Step 3. Survey and set-out

- **What and why.** Mark the house in its approved position and height.
- **Numbers.**
  - Slab 10.0 × 20.0 m. Setbacks 2.5 m each side, 6.0 m front (assumed).
  - Temporary benchmark (TBM) on kerb, RL 49.80 (assumed).
  - FFL RL 50.45.
  - Profiles about 1.5 m outside corners (common practice, not a code number).
  - Tolerance on set-out: UNVERIFIED (no NCC number; surveyors commonly work to ±10 mm, but check consent conditions and survey specification).
  - Brickwork may overhang the slab edge by no more than **15 mm** (NSW Guide to Standards and Tolerances 2017, cl 3.16). *Verified.* So the slab edge must be right now.
- **Tools.** Total station or GNSS, auto level or rotating laser, string lines, profiles, pegs.
- **Who.** Registered surveyor for boundary identification. Set-out by surveyor (often a consent condition) or by a competent builder from surveyor's pegs.
- **Hazards.** Low: traffic at the kerb, trip hazards from pegs and lines.
- **Quality check.** Diagonals equal (for 10 × 20: 22.36 m); setbacks match plans; TBM checked against a second point; set-out certificate if required.
- **STOP.** Diagonals and setbacks checked against the approved plans before earthworks.
- **Next layer.** Offset pegs outside the earthworks are used to re-establish the slab edge before beam excavation.
- **Common mistakes.** Setting out from fence lines instead of survey marks; pegs knocked out by the excavator with no offsets; reading the wrong datum (AHD vs local).

### Step 4. Sediment and erosion control

- **What and why.** Keep soil on site. Mud in the gutter is a pollution offence and blocks drains.
- **Numbers.**
  - Silt fence on the low (front) side with returns up the sides; fabric toe buried in a trench about **150 mm** (DPHI fact sheet / Blue Book). *Secondary.*
  - Posts about **2.5 m** apart (DPHI guideline 2024). *Secondary.*
  - Stabilised site access, about 3 m wide; length and rock size UNVERIFIED (Blue Book has the detail; I did not verify the numbers).
  - Topsoil stockpile upslope of the fence, with its own fence below it.
  - A formal ESCP may not be required for sites under 250 m² of disturbance (DPHI guideline). This site disturbs more than that, so assume one is needed. *Secondary.*
- **Tools.** Geotextile silt fence, star pickets, trencher or spade, crushed rock for access, sediment socks for kerb inlets.
- **Who.** Labourers under the builder's supervision.
- **Hazards.** Manual handling; star picket impalement (fit caps).
- **Quality check.** Fence continuous, toe buried, no gaps at returns, access in place, gully protection fitted.
- **STOP.** Controls in and inspected before stripping. Re-inspect after every rain event.
- **Next layer.** Controls stay until the site is stabilised; they must not block the swale built in Step 8.
- **Common mistakes.** Fence not trenched in; fence across the flow line (it fails); no returns; access not maintained so trucks track mud out anyway.

### Step 5. Strip topsoil

- **What and why.** Remove organic topsoil from the building area. It is compressible and HP 4.2.3 requires topsoil with grass roots removed under the slab.
- **Numbers.**
  - Assumed 150 mm strip over x 0.5–14.5 m, z 3–29 m: about **55 m³** in place. Topsoil depth UNVERIFIED (geotech borelogs give the real value).
  - HP 4.2.3: excavation clean, free of loose earth, roots, mud and debris; topsoil containing grass roots removed. *Verified.*
- **Tools.** 5–8 t excavator with batter bucket, or skid steer; tipper if carting away.
- **Who.** Competent plant operator; spotter where people are near.
- **Hazards.** Plant–person interaction, overhead power, reversing trucks, undermining neighbouring fences.
- **Quality check.** Stripped surface is natural clay with no roots or dark organic layer; old fill or soft spots found and noted; proof roll fill areas.
- **STOP.** Builder or geotech confirms stripped surface is natural clay, not deeper topsoil or uncontrolled fill. If uncontrolled fill is found, stop and get geotech advice.
- **Next layer.** This surface is the base for controlled fill.
- **Common mistakes.** Stripping too thin and leaving roots; stockpiling against the fence; mixing topsoil into fill.

### Step 6. Cut and fill platform

- **What and why.** Make a level pad at RL 50.30 so the slab sits on uniform material and the ground outside can fall away.
- **Numbers.**
  - Pad RL 50.30 = FFL 50.45 − 0.10 slab − 0.05 sand.
  - Max fill about **325 mm** (front), max cut about **225 mm** (rear).
  - Controlled clay fill limit **400 mm**, layers ≤**150 mm**, moist, mechanical roller (HP 4.2.4(a)(iii)(B)). *Verified.* Sand fill limit 800 mm in 300 mm layers. *Verified.*
  - Rolled clay fill (if not controlled) ≤300 mm. *Verified.* Not used here, because edge beams on fill need *controlled* fill (HP 4.2.5(b)).
  - Pad and controlled fill extend **1 m** past the slab edge, batter no steeper than **2H:1V** (HP 4.2.5(b)). *Verified.*
  - Unretained cut in firm clay ≤1:1, compacted fill ≤1:2 (HP Table 3.2.1). *Verified.*
  - Base of excavation level to within 1:40 on a flat site (HP 4.2.3). *Verified.*
- **Tools.** Excavator, rotating laser and staff, tipper, padfoot or smooth drum roller.
- **Who.** Competent operators; geotech testing authority on standby (Step 7).
- **Hazards.** Batter collapse, plant rollover on edges, dust, noise hours.
- **Quality check.** Pad levels with laser on a grid (say 2 m); batters measured; fill thickness map.
- **STOP.** If any fill depth exceeds 400 mm clay, stop: it is outside the deemed-to-satisfy rules and needs an engineer's design. (This is exactly what R1 failed.)
- **Next layer.** Fill quality decides whether edge beams can bear on it (Step 10).
- **Common mistakes.** Using wet or dry clay out of the cut as fill without moisture control; end-tipping fill in one thick lift; forgetting the 1 m shoulder.

### Step 7. Compaction and testing

- **What and why.** Prove the fill is "controlled". Uncompacted fill settles and cracks the slab.
- **Numbers.**
  - HP 4.2.4: controlled clay fill in ≤150 mm layers, moist, mechanical roller. *Verified.*
  - Residential lot fill commonly specified at **95% standard maximum dry density** (AS 3798; clay) or density index 65% (sand). *Secondary* (AS 3798 is paywalled).
  - Frequency for small-scale works: the greatest of 1 test per 200 m³, 1 per layer per 1000 m², or 1 per lot. AS 3798 Table 8.1 *Secondary.* Here that means **at least 1 test per layer**; three layers.
  - Level 1 geotechnical inspection and testing (GITA) for controlled fill. *Secondary.*
  - For sand: blow count ≥7 per 300 mm (AS 1289.6.3.3), per HP 4.2.4. *Verified.*
- **Tools.** Roller, water cart or hose for moisture, nuclear densometer or sand replacement, Perth sand penetrometer for sand.
- **Who.** Roller operator; NATA-accredited geotechnical testing authority.
- **Hazards.** Roller near edges; nuclear gauge (licensed operator only); vibration on neighbouring structures.
- **Quality check.** Test results per layer meet spec; moisture in range; Level 1 report issued.
- **STOP.** Each layer passes before the next goes on. A failed test means re-work that layer, not more fill on top.
- **Next layer.** The geotech compliance report goes to the engineer and PC before beam excavation.
- **Common mistakes.** Testing only the top layer; compacting clay too dry (it later swells); no testing at all and calling it "controlled".

### Step 8. Site drainage and grading

- **What and why.** Keep water away from the slab. Water against a slab on reactive clay causes heave.
- **Numbers.**
  - Slab top at least **150 mm** above finished ground (HP 3.3.3(b)). *Verified.* Model: exactly 150 mm.
  - Ground falls at least **50 mm over the first 1 m** from the building (HP 3.3.3(a)). *Verified.* Model: 50 mm.
  - Swale along rear and sides to the front at **0.6%** (project target ≥0.5%; no code minimum found, so this is a design choice).
  - Subsoil drains, if used, at ≥1:300 (HP 3.3.4). *Verified.* None modelled.
  - Stormwater pipe cover (90 mm uPVC): 100 mm under soil, 50 mm under paving (HP 3.3.5). *Verified.*
- **Tools.** Excavator with batter bucket, laser, rake, string lines.
- **Who.** Builder, operator. Licensed plumber/drainer for any piped stormwater.
- **Hazards.** As Step 6.
- **Quality check.** Spot levels at 1 m from the wall all round; no low points; water test with a hose if in doubt.
- **STOP.** No ponding against the platform after rain before steel goes in.
- **Next layer.** Finished ground levels set the overflow relief gully (ORG) height, drain covers and slab-edge exposure for termites. Landscaping in later layers must not raise them.
- **Common mistakes.** Final landscaping (mulch, garden beds, paving) built up against the slab, destroying the 150 mm; swale fall back toward the house.

### Step 9. Under-slab plumbing (sanitary drainage)

- **What and why.** Lay the drains that will be cast under the slab. They cannot be fixed later without breaking concrete.
- **Numbers (R2).**
  - DN100 uPVC. Minimum grade **1.65%** for DN100 (AS/NZS 3500.2:2003 Table 3.2; check the current edition). Model: collectors at **2.0%**, main at **1.8%**.
  - Collectors A (ensuite), B (bath), C (laundry), K (kitchen) run to the left-side edge beam, drop under it just outside, and join the external main. Drops are 41–71% (steep): anchor blocks at top and bottom bends (AS/NZS 3500.2:2003 cl 3.4.3, grades from 20% to vertical). *Secondary for current edition.*
  - Top of pipe at least **40 mm below beam base** RL 50.05 where it passes under (project rule, not a code number).
  - Main boundary invert RL 49.265 vs assumed junction RL 49.20 (65 mm margin).
  - Cover outside slab: min 313 mm. The 300 mm project minimum is UNVERIFIED (the AS/NZS 3500.2 cover table value for this location was not confirmed).
  - ORG: top at least **150 mm below lowest fixture** (cl 4.6.6.6) and at least **75 mm above finished ground** (cl 4.6.6.7) (AS/NZS 3500.2, via NSW Government ORG note). *Verified (NSW note).* Model: top RL 50.10, 335 mm below the lowest fixture, 163 mm above ground.
  - Shower and floor waste set-down: UNVERIFIED (model assumes floor waste grate 15 mm below FFL).
- **Tools.** Laser with pipe target, pipe laser, solvent cement, junction fittings, inspection openings, test plugs and water or air test kit.
- **Who.** **Licensed plumber/drainer only.** Notice of Work before work (PDA 2011 s 9). Notify ready for inspection (s 13). Building Commission NSW inspects internal drainage including drainage cast into slabs in the Sydney metropolitan area (MyInspections). Certificate of compliance (s 15) and sewer service diagram after. *Verified.*
- **Hazards.** Trench collapse (trenches here are shallow, under 1.5 m, but still check); solvent fumes; manual handling.
- **Quality check.** Grades checked with laser on every run; risers positioned to set-out (within the wall cavity or fixture position); test passed (water or air, per standard); inspection booked and recorded.
- **STOP.** Drainage tested and inspected before trenches are backfilled.
- **Next layer.** Riser positions become slab penetrations: termite collars (Step 11) and membrane sealing (Step 13). Wrong riser positions mean a core-drill later.
- **Common mistakes.** Risers in the wrong position (wall moved on plans); running drains through stiffening beams (R1's fault); backfilling before inspection; no protection to risers so the concretor breaks them.

### Step 10. Beam excavation

- **What and why.** Dig the stiffening beams that give the raft its strength on reactive clay.
- **Numbers.**
  - Beams **300 mm** wide at base, sides flared at least 50 mm (HP Fig 4.2.14b). *Verified.*
  - Depth D = **400 mm** below FFL: base RL **50.05** (HP Table 4.2.14c, Class M masonry veneer). *Verified.*
  - Spacing ≤**5.0 m** centres. Model: 4.925 m (transverse) and 4.850 m (longitudinal). *Verified.*
  - Base level within 1:40 on a flat site, clean, no loose earth, roots, mud or water (HP 4.2.3). *Verified.*
  - Edge beams bear on natural ≥50 kPa or controlled fill (HP 4.2.5(b)). *Verified.*
- **Tools.** Excavator with 300 mm bucket, laser, shovels for cleanup, pump if wet.
- **Who.** Competent operator, concretor's crew. Engineer may inspect.
- **Hazards.** Trench edges (trip and ankle injuries), plant near trenches, services.
- **Quality check.** Width and depth checked every few metres; base clean; spacing measured against plans.
- **STOP.** **Critical stage inspection: after excavation for, and before placing, any footing** (Development Certification and Fire Safety Regulation 2021, **s 61(2)(a)**, Class 1 and 10). *Verified.* Notify the PC ahead (48 h is common; the exact section number for the notice period is UNVERIFIED).
- **Next layer.** Trenches get lined with membrane and trench mesh.
- **Common mistakes.** Trenches left open in rain so the clay softens; loose spoil left in the base; beams too narrow because the bucket was worn.

### Step 11. Termite management

- **What and why.** Protect the building from subterranean termites. Western Sydney is a termite area.
- **Numbers.**
  - Slab to AS 2870 counts as part of the system. Perimeter and penetrations still need treatment (HP 3.4.2, Table 3.4.2): perimeter by **slab edge exposure**, sheet, granular or chemical; penetrations by sheet, granular or chemical. *Verified.*
  - Slab-edge exposure at least **75 mm** for inspection (AS 3660.1, via QBCC). *Secondary.* Model: 130 mm.
  - Durable notice in the meter box (HP 3.4.3). *Verified.*
- **Tools.** Proprietary collars for each pipe riser, perimeter product if used, installer's kit.
- **Who.** Accredited installer for proprietary physical systems; licensed pest management technician for chemical systems (licence class UNVERIFIED in this document).
- **Hazards.** Chemical exposure (if chemical system); manual handling.
- **Quality check.** Collar at every penetration; installer's certificate.
- **STOP.** Installer's certificate before the pour.
- **Next layer.** The exposed slab edge must not be covered by landscaping, paths or render later.
- **Common mistakes.** Missing a riser; collar damaged by steel fixers; later landscaping hides the edge.

### Step 12. Bedding sand

- **What and why.** A smooth level bed for the membrane, so clay clods do not puncture it.
- **Numbers.** **50 mm** clean quarry sand (HP 4.2.4(b) requires at least 20 mm on fill). Top RL 50.35 = underside of slab. *Verified min.*
- **Tools.** Bobcat or wheelbarrows, screed rail, laser.
- **Who.** Labourers.
- **Hazards.** Manual handling, dust.
- **Quality check.** Laser levels on a grid; no sand in beam trenches.
- **STOP.** Sand level checked before membrane.
- **Next layer.** Sand top is the underside of slab.
- **Common mistakes.** Sand in trenches (reduces beam depth); uneven sand (thinner slab in places).

### Step 13. Damp-proofing membrane

- **What and why.** Stops ground moisture rising into the slab and floor finishes.
- **Numbers.**
  - NSW variation HP 4.2.8: **0.2 mm polyethylene, high impact resistance**, branded "AS 2870 Concrete underlay, 0.2 mm High impact resistance". *Verified.* (The national text says medium impact; NSW requires high.)
  - Laps at least **200 mm**, taped; penetrations taped or sleeved; punctures sealed; under the slab, internal beams and edge beams; finish at ground level (HP 4.2.8, Fig 4.2.8). *Verified.*
  - Roll width assumed 4.0 m (UNVERIFIED; product dependent).
- **Tools.** Membrane rolls, duct tape, knife, sleeves for penetrations.
- **Who.** Concretor or supervised labourers.
- **Hazards.** Slips on plastic, wind.
- **Quality check.** Walk it: tears patched, laps taped, collars sealed, membrane down into trenches and up to ground level at edges.
- **STOP.** Membrane inspected before steel.
- **Next layer.** Chairs must have bases so they do not puncture it.
- **Common mistakes.** Medium-impact membrane used in NSW; untaped laps; membrane pulled taut over trench corners so it tears when concrete lands.

### Step 14. Edge forms and reinforcement

- **What and why.** Steel controls cracking and gives the beams bending strength. Position and cover matter as much as size.
- **Numbers.**
  - Slab mesh **SL72**; beams **3-L11TM** (HP Table 4.2.14c). *Verified.*
  - Cover: **30 mm** to membrane, **20 mm** internal, **40 mm** external exposure (HP 4.2.11). *Verified.* Model: mesh 50 mm to membrane / 37 mm top; trench mesh 50 bottom / 44 sides.
  - Chairs at ≤**800 mm** for fabric, flat bases on membrane (HP 4.2.11). *Verified.*
  - Laps: mesh two outermost cross-wires overlap (model 225 mm); trench mesh splice **500 mm**, full width at T and L junctions (HP Table 4.2.11b). *Verified.*
  - Re-entrant corner bars where applicable (HP 4.2.11). *Verified.* (Model is rectangular, so none needed.)
  - Edge rebate at least **20 mm** deep for the brick veneer, flashed/drained or mortar-filled (HP 4.2.9). *Verified.* Model: 20 mm deep, 150 wide, leaving 200 mm of edge beam at rebate base (HP 4.2.21).
  - Mesh sheet size 2.4 × 6.0 m assumed (UNVERIFIED; check supplier).
  - Steel free of loose rust, mud, oil (HP 4.2.11). *Verified.*
- **Tools.** Formwork, pegs, laser, bolt cutters, tie wire, chairs.
- **Who.** Steel fixer or concretor. Engineer inspects.
- **Hazards.** Bar ends (fit caps), cuts, manual handling, trips on mesh.
- **Quality check.** Laps measured; chairs at spacing; cover checked with a tape; edge forms at FFL and straight; rebate formers fixed.
- **STOP.** Engineer's reinforcement inspection and certificate.
- **Next layer.** The rebate and slab edge set the brick line for Layer 2 walls.
- **Common mistakes.** Mesh sitting on the membrane (no cover); trench mesh not lapped at corners; chairs without bases puncturing the membrane; forms not braced so the edge bows during pour.

### Step 15. Pre-pour inspection (hold point)

- **What and why.** Last look at everything that will be buried.
- **Numbers.**
  - **Critical stage inspection before pouring any in-situ reinforced concrete building element** (DCFS Regulation 2021 **s 61(2)(b)**). *Verified.* Carried out by the PC or another certifier the PC agrees to (s 61(5)). *Verified.*
  - Concrete: **N20 minimum**, 20 mm aggregate, 100 mm slump, no water added on site (HP 4.2.10). *Verified.*
  - Saline sites may need higher grade and cover, for example **N25 / 45 mm** (moderately saline) or **N32 / 50 mm** (very saline) (Blacktown City Council DCP salinity appendix; Western Sydney Salinity Code of Practice). *Secondary, council specific.*
  - Curing period: follow the engineer's spec. The 7-day curing item I saw in HP 4.2.10 may belong to a non-NSW variation, so it is UNVERIFIED for NSW.
  - Shrinkage control for tiles over 16 m² (HP 4.2.19). *Verified.*
- **Tools.** Checklist, camera, tape, level.
- **Who.** Principal certifier (or agreed certifier); engineer; builder; plumber's inspection record.
- **Hazards.** Low for the inspection itself.
- **Quality check (pre-pour checklist).**
  1. Geotech fill compliance report.
  2. Footing excavation inspection record (s 61(2)(a)).
  3. Plumbing inspection record (Building Commission NSW).
  4. Termite installer's certificate.
  5. Engineer's reinforcement certificate.
  6. Membrane intact, laps taped.
  7. Covers and chairs correct.
  8. Forms at FFL, braced.
  9. Concrete ordered to spec (grade per salinity report).
  10. Weather checked.
- **STOP.** No pour until the certifier's inspection is recorded and the engineer and plumbing sign-offs are in hand.
- **Next layer.** Layer 2: pour, cure, then frame and brickwork.
- **Common mistakes.** Booking the concrete pump before the inspection; ignoring salinity; adding water at the truck.

---

## 3. Key levels (R2)

| Item | RL (m) |
|---|---|
| Finished floor level (FFL) | 50.45 |
| Underside of slab / top of sand | 50.35 |
| Pad (top of controlled fill) | 50.30 |
| Finished ground at wall | 50.30 |
| Beam base | 50.05 |
| ORG top | 50.10 |
| Drain main at boundary | 49.265 |
| Sewer junction (assumed) | 49.20 |
| Sewer main in verge (assumed) | 48.70 |
| Natural ground at front boundary / rear | 50.00 / 51.00 |

---

## 4. Automated check results

From `tools/check_and_render.js`, run against the model.

**R2 (current design): PASS.**

- Slab height 150 mm, fall 50 mm in 1 m, swale 0.6%.
- Fill max 325 mm (3 lifts), cut 225 mm.
- Sand 50 mm.
- Beam spacing 4.925 / 4.850 m; D = 400 mm; edge beam at rebate base 200 mm.
- Covers, chairs and laps pass.
- Slab-edge exposure 130 mm.
- Drains A–K 2.0%, main 1.8%; steep drops flagged for anchor blocks.
- No pipe/beam clashes; min cover 313 mm.
- ORG 335 mm below fixture, 163 mm above ground.
- Junction levels in order; boundary IL above the assumed junction.
- Side setbacks 2.5 m.

**R1 (first attempt): FAIL** on fill 475 mm, edge beam width at rebate base 190 mm, two pipe/beam clashes, −76 mm drain cover.

---

## 5. What is UNVERIFIED (consolidated)

- Drain cover 300 mm minimum (AS/NZS 3500.2 cover table not confirmed).
- AS 2870 clause for trenches below footings.
- Set-out tolerance.
- Blue Book stabilised access dimensions.
- Housing Code front setback 6.0 m for this lot.
- SL72 sheet size; membrane roll width.
- Topsoil depth.
- Sewer junction IL and main IL.
- Floor waste set-down below FFL.
- Section number for the 48-hour critical stage notice.
- WHS Regulation 2025 (NSW) section number for underground services.
- Licence classes for excavator operators and pest technicians.
- Whether the Design and Building Practitioners Act applies to this Class 1a house (in general it applies to Class 2 and some others; not checked for this case).
- 7-day curing requirement for NSW.
- AS 3798 numbers (95% standard MDD, test frequency) are from secondary sources only.

---

## 6. Limits of the model

- It is schematic. It has true dimensions and levels, but no structural analysis: beam sizes come from the HP deemed-to-satisfy table, not a design.
- The cross-section cap is shown for soil only. Concrete and steel are clipped, not capped.
- There is no engineer review. The design judgement calls in section 1 need one.
- The checks are rules I coded from the clauses above. They catch geometry and level errors. They are not a substitute for certifier or engineer review.

---

## 7. Sources

**NCC / ABCB (verified, primary)**

- [ABCB Housing Provisions Part 4.2, Footings, slabs and associated elements](https://ncc.abcb.gov.au/editions/ncc-2022/adopted/housing-provisions/4-footings-and-slabs/part-42-footings-slabs-and-associated-elements)
- [ABCB Housing Provisions NSW variation 4.2 (membrane)](https://ncc.abcb.gov.au/editions/ncc-2022/adopted/housing-provisions/5-new-south-wales/42-footings-slabs-and-associated-elements)
- [ABCB Housing Provisions Part 3.2, Earthworks](https://ncc.abcb.gov.au/editions/ncc-2022/adopted/housing-provisions/3-site-preparation/part-32-earthworks)
- [ABCB Housing Provisions Part 3.4, Termite risk management](https://ncc.abcb.gov.au/editions/ncc-2022/adopted/housing-provisions/3-site-preparation/part-34-termite-risk-management)
- [ABCB Housing Provisions Part 3.3, Drainage](https://ncc.abcb.gov.au/editions/ncc-2022/adopted/housing-provisions/3-site-preparation/part-33-drainage)
- [NCC 2022 Volume Two Part H1, Structure](https://ncc.abcb.gov.au/editions/ncc-2022/adopted/volume-two/h-class-1-and-10-buildings/part-h1-structure)

**NSW legislation (verified, primary)**

- [Development Certification and Fire Safety Regulation 2021 (s 61 critical stage inspections)](https://legislation.nsw.gov.au/view/whole/html/inforce/current/sl-2021-0689)
- [EP&A Act 1979 s 6.6](https://classic.austlii.edu.au/au/legis/nsw/consol_act/epaaa1979389/s6.6.html)
- [Plumbing and Drainage Act 2011](https://legislation.nsw.gov.au/view/html/inforce/current/act-2011-010)
- [State Environmental Planning Policy (Exempt and Complying Development Codes) 2008](https://legislation.nsw.gov.au/view/html/inforce/current/epi-2008-0572)

**NSW Government guidance**

- [Overflow relief gully requirements](https://www.nsw.gov.au/housing-and-construction/compliance-and-regulation/plumbers-and-drainers/standards-and-notes/overflow-relief-gully-requirements)
- [Metropolitan plumbing inspections, work requiring inspection](https://www.nsw.gov.au/housing-and-construction/compliance-and-regulation/plumbers-and-drainers/metropolitan-inspections/work-requiring-inspections)
- [NSW Guide to Standards and Tolerances 2017](https://www.nsw.gov.au/sites/default/files/noindex/2025-07/nsw-guide-to-standards-and-tolerances-2017.pdf)
- [SIRA, home building compensation for builders](https://www.sira.nsw.gov.au/home-building-compensation/home-building-compensation-for-builders-and-tradies)
- [Long Service Corporation, building levy](https://www.longservice.nsw.gov.au/bci/levy)
- [SafeWork NSW, Excavation Work Code of Practice](https://www.safework.nsw.gov.au/__data/assets/pdf_file/0019/52147/Excavation-work-COP.pdf)
- [DPHI, Guidelines for erosion and sediment control on building sites (2024)](https://www.byron.nsw.gov.au/files/assets/public/v/2/hptrim/development-and-building-controls-guidelines-master-copies-current/dphi-guidelines-for-erosion-and-sediment-control-on-building-sites-2024-e2024127723.pdf)
- [DPHI, Erosion and sediment control fact sheet](https://www.planningportal.nsw.gov.au/sites/default/files/documents/2026/FINAL_ENGLISH_Erosion%20and%20Sediment%20Control%20Factsheet.pdf)
- [Managing Urban Stormwater: Soils and Construction (Blue Book) Vol 1](https://www.environment.nsw.gov.au/sites/default/files/managing-urban-stormwater-soils-construction-volume-1-fourth-edition.pdf)
- [Before You Dig Australia](https://byda.com.au/)

**Secondary sources**

- [Blacktown City Council Growth Centre DCP appendices (salinity)](https://www.planning.nsw.gov.au/sites/default/files/2023-04/blacktown-city-council-gcp-dcp-2010-appendices.pdf)
- [Sutherland Shire earthworks specification (AS 3798 references)](https://www.sutherlandshire.nsw.gov.au/__data/assets/pdf_file/0020/24554/pdtm-spec-02-earthworks.pdf)
- [AS 3798-2007 preview](https://store.standards.org.au/reader/as-3798-2007?preview=1)
- [QBCC, termite management systems (AS 3660.1 slab edge exposure)](https://www.qbcc.qld.gov.au/sites/default/files/documents/publication-termite-management-systems-homeowners-builders.pdf)
- [Building Connection, NSW to adopt NCC 2025](https://buildingconnection.com.au/2026/04/01/nsw-to-adopt-ncc-2025-with-12-month-transition-period/)

**Paywalled standards referenced but not read in full:** AS 2870-2011, AS 3798-2007, AS/NZS 3500.2, AS 3660.1, AS 3600. Where a number depends only on these, it is marked Secondary or UNVERIFIED.
