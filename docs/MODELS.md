# Steel Tide: every model, and where its rebuild stands

## How to use this file

- One row per model. Status is exactly one of: `not started`, `modeling`, `in game`, `checked`, `checked, kept as is`.
  - `modeling`: a Blender script exists and is being worked on. `in game`: the new model is loaded by the game, pictures
    not yet passed. `checked`: turntable pictures compared with references and passed. `checked, kept as is`: compared
    with the standard (the Elite Diver helmet) and found good enough, so not rebuilt; still needs a screenshot.
- When resuming, always read this file and `git log --oneline -15` first.
- Commit after every finished model (update its row in the same commit). Push after each finished group (all rows of the
  group `checked` or `checked, kept as is`), never a half-finished group. Old models stay in the game until their
  replacement is `checked`.
- Scripts: group 1 in `tools/cosmetics/` (shared library `kit.py`), everything else in `tools/blender/<model>.py`.
  Exports go to `assets/` as Draco `.glb` with meshes `<name>_lod0`, `_lod1`, `_lod2` and WebP textures.
- Screenshots: turntable pictures live in the owner's notes folder under `report/` (not in this repo).
- Triangles are left blank until a script reports them. Line numbers below are as of commit `fcd0f9b`.

## Budgets per tier (PROPOSED, not yet agreed)

What the game draws today (from earlier measurements in the notes, may be out of date): aircraft 14k to 29k triangles
near, about 500 far; patrol boat 14k, corvette 32k, battlecruiser 100k, carrier 58k, submarines 8k to 11k near, about
1k far (25 Nov, before cabins and the Super Destroyer); a person's middle level about 10k (Beta 0.6.1); a whole battle
180k to 300k triangles and about 150 draw calls. Today units have two levels (near `lod0`, far `lod1`, switched at
`lodDist x quality.lod`: ships at length x 16, aircraft at length x 34, js/sim/unit.js, jet.js, heli.js) plus `fine`
detail on Medium and up (`fineDetail()`, js/units/v2/airkit.js). People have three levels and a first-person arms set.
The one finished item, the Elite Diver helmet: 16,724 / 5,536 / 1,104 triangles, three 1024 px textures, 482 KB.

| Tier | Near (lod0) | Mid (lod1) | Far (lod2) | Textures (largest shipped) | File size | Draw calls |
|---|---|---|---|---|---|---|
| HERO cosmetic (helmet, uniform) | 18,000 | 6,000 | 1,200 | 3 x 1024 (base, normal, AO-rough-metal) + 1024 base per extra nation | 500 KB | 1 + glass |
| HERO accessory | 4,000 | 1,500 | none (dropped on far level, as today) | 3 x 512, or a shared accessory atlas 3 x 1024 | 150 KB | shares the figure's |
| HERO person (body + head + hands, any uniform) | 25,000 | 10,000 | 2,500 | body 2048, head 2048 per skin tone (6 tones) | 4 MB all tones | 3 to 4 |
| HERO first-person rifle / arms | 30,000 / 15,000 | 5,000 (3rd person) | 1,000 | 3 x 2048 rifle, arms use the uniform's | 1.5 MB | 3 |
| HERO unit (ships, subs, aircraft), hull and superstructure only | 40,000 + 750 x length in m (cap 320,000) | 25% of near | 3% of near, at least 1,000 | aircraft: 3 x 2048 unique set; ships and subs: shared tiling PBR sets 3 x 2048 + one 2048 mask set per ship (AO, grime, paint zones) | aircraft 3 MB, ships 6 MB, Super Destroyer 9 MB with interior | aircraft 15, ships 45 (turrets extra) |
| MAJOR turret or gun | heavy 25,000, deck gun 12,000, CIWS / SAM 10,000, MG 6,000 | 25% | 3%, at least 150 | 3 x 1024 (heavy 2048) | 600 KB | 2 (base, elevating part) as today |
| MAJOR ordnance (missile, bomb, torpedo) | 3,000 | 800 | 100 | shared ordnance atlas 3 x 1024 | 300 KB all | 1 to 2, instanced |
| MAJOR interior room / carrier deck vehicle | 20,000 a room / 8,000 a vehicle | 25% | none / 200 | shared interior trim sheet 3 x 2048 | 400 KB a room | |
| MAJOR island (terrain + coast) | 80,000 | 20,000 | 4,000 | terrain splat 4 layers x 3 x 1024 + 2048 mask | 3 MB all five | |
| MINOR prop / debris / casing | 1,500 (casing 100) | 400 | 60 or dropped | shared prop atlas 3 x 1024 (512 a prop) | 50 KB | instanced or merged |

Examples of the HERO unit rule (near): fighter 19 m 54k, attack helicopter 15 m 51k, bomber 44 m 73k, patrol boat 34 m
66k, corvette 95 m 111k, recon sub 42 m 72k, attack sub 68 m 91k, battlecruiser 250 m 228k, carrier 330 m 288k, Super
Destroyer 360 m 310k.

Graphics settings (PROPOSED; the texture cap is `QUALITY[preset].tex` in js/core/config.js, the distance factor
`QUALITY[preset].lod`):

| Setting | Player's own unit / first person | Everything else | Textures |
|---|---|---|---|
| Ultra | near | near inside lodDist x 1.8, then mid, far beyond 3 x | full size (2048 / 1024) |
| High | near | near inside lodDist x 1.3, then mid, far beyond 2.5 x | one step down: 1024 for 2048 items, 1024 cosmetics |
| Medium | near | near inside lodDist x 1, then mid, far beyond 2 x | 1024 / 512 |
| Low | near | mid inside lodDist x 0.75, then far | 512 |
| Fast Graphics | mid (first-person rifle and arms near) | far beyond 150 m, mid inside | 256 (as today) |
| Mobile (phones and tablets; in the game since Phase 1.5) | people: mid (the near level is not downloaded); ships and aircraft: near (they have no mid level yet) | far beyond lodDist x 0.3; half the carrier's parked aircraft | 256 painted; cosmetics 512; skin atlases 1024 x 768 drawn at 512 |

Mobile variants (shipped today): every people and cosmetics file has a small copy in `assets/people/m/` and
`assets/cosmetics/m/`, cut from the finished file by `tools/mobile/build.py` (no `_lod0`, textures halved; run it again
whenever a full-size file is rewritten). Mobile and Fast Graphics load only those: 3.26 MB for everything against
9.99 MB, and 1.5 MB against 5.6 MB for what start-up waits for. A model rebuilt with three levels must keep its mid
level good enough to be the closest one a phone ever draws (people: 6,000 triangles a uniform, 5,500 a helmet today).

Crowds always use the far person level baked to vertex colours. The lower texture sizes should ship as separate small
files loaded first (see staged loading below), not be cut down in the browser.

## 1. Helmets, uniforms, accessories

Shared for every helmet: weighted 100% to the `head` bone, fits all six heads in `assets/people` without floating or
clipping, material slots `hel` / `helglass` (`gear.material(key, 'shell' | 'glass', nation)`), an entry in `GEAR_ITEMS`
(js/units/v2/gear.js: file, glass look, `nations`, `anchors.crownBack` for head accessories), per-nation crowd vertex
colours, and the code-built look as fallback while loading. Shared for every uniform: skinned to the 23 bones of `SK`
(hips, spine, chest, neck, head, uarmR/L, larmR/L, handR/L, finR/L, fin2R/L, thumbR/L, ulegR/L, llegR/L, footR/L; same
in tools/people/fit.py), the attachment points `attach_head`, `_face`, `_back`, `_chest`, `_belt`, `_neck`,
`_shoulderL/R`, `_kneeL/R` (`ATTACH`, human.js line 806) sitting on its new surface, first-person sleeves and gloves
(`parts: 'arms'`), the `tint` vertex attribute (per-person dye in crowds), three levels. Shared for every accessory:
its slot in js/core/cosmetics.js (`SLOTS`, one per slot, `MAX_ACCESSORIES` 4), drawn on levels 0 and 1 only, fits over
every uniform and vest (`surfZ`, `shoulderY`, vest type `carrier` / `flak` / `float` / `harness`).

| Model | Tier | Status | Where it is built today (file and function) | New script | Triangles (near / mid / far) | Texture | Screenshot | What it must keep | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Elite Diver helmet (`diver`) | HERO | checked | assets/cosmetics/diver_helmet.glb via gear.js `loadItem`; fallback human.js `buildFigure` (`H === 'diver'`) | tools/cosmetics/diver_helmet.py | 20,072 / 6,629 / 1,055 | 3 x 1024 WebP | report/phase1/diver-faceplate-closeup.jpg, diver-back.jpg, diver-front.jpg, diver-poses.jpg (older: report/cosmetics/diver-helmet.jpg) | glass part: a thick port (`glass.thick`: dark tint 0.88, reflections not dimmed by the tint, mirror-like at grazing angles, coat 1) inside an opaque ground bevel that is part of the shell; `anchors.crownBack`; blocks the gas mask; supply hose skinned head to chest (top 30 % head) with its bulkhead fitting on the chest bone at (0, 1.335, 0.119); `backPush` per vest type / `armour` moves that fitting out over a back plate (human.js `addItem` `pushB`) | 587 KB (was 498 KB). Polished 29 Nov 2026 and checked in the game: faceplate reads as thick tinted glass, both nations, Fast Graphics too; at the back a bolted inlet block, brass non-return valve, threaded nipple, swivel nut, ferrule and a 20 cm ribbed hose down to the fitting between the drysuit's fins. The hose bends cleanly up to a 40 degree head turn and in pitch; at the 72 degree extreme (only the dead pose turns that far) it thins and kinks. With a pack or tanks the hose runs into their top. Not tested: the Hangar screen itself, chem lights on the helmet. |
| Heavy Ballistic helmet (`heavy`) | HERO | checked | assets/cosmetics/heavy_helmet.glb (+ `_extro.webp`); fallback human.js `buildFigure` (`H === 'heavy'`) | tools/cosmetics/heavy_helmet.py | 18,336 / 5,816 / 1,040 | 1024 WebP set + Extro base | report/cosmetics/riot-helmet-aethia.jpg, riot-helmet-extro.jpg, riot-helmet-lineup.jpg | clear shield glass (`glass.clear`, `glass.scratch`), shield and band as the `_visor` part that lifts 1.05 rad for the binoculars pose (`GEAR_ITEMS.heavy.lift`), neck protector weighted head / neck / chest, Extro colourway, `anchors.crownBack`, blocks the gas mask | Reworked as riot gear after the owner said the first version read as a dive helmet: open face, frameless clear shield on a brow band, knobbed hubs, quilted neck protector. 495 KB + 71 KB. Known: the shield passes through a swimmer's arms and through the hands in the `watch` pose without binoculars. Not pushed yet. |
| Standard combat helmet (`standard` = `combat`) | HERO | checked | assets/cosmetics/combat_helmet.glb (+ `_extro.webp`); fallback human.js `combatHelmet()` | tools/cosmetics/combat_helmet.py | 9,800 / 3,234 / 998 | 1024 WebP set + Extro base | report/cosmetics/standard-helmet-aethia.jpg, standard-helmet-extro.jpg (work pictures) | `standard: true` (start-up waits for it), camo cover per nation, `anchors.crownBack` | Committed in fcd0f9b, not pushed. Also worn by every marine, gunner and lookout (role helmet `combat`), so it is in every crowd. 357 KB + 65 KB. |
| Deck Crew cranial (`deckcrew` = `cranial`) | HERO | checked | assets/cosmetics/cranial_helmet.glb via gear.js; fallback human.js `buildFigure` (`H === 'cranial'`) | tools/cosmetics/cranial_helmet.py | 13,028 / 4,272 / 904 | 1024 WebP set | report/cosmetics/cranial-aethia.jpg, cranial-extro.jpg, cranial-deck-crowd.jpg | cloth, plates and cup straps are the `_tint` part, dyed the jersey colour per job (yellow without a jersey); `standard: true` (deck crowds are baked once); goggles on top, ear cups | Worn by all flight-deck crew (role `deck`). 470 KB, part of the start-up wait. No nation colourway (colour is per job). Not pushed yet. |
| Arctic Ops helmet and balaclava (`arctic`) | HERO | checked | assets/cosmetics/arctic_helmet.glb (+ `_extro.webp`) via gear.js; fallback human.js `buildFigure` (`H === 'arctic'`) | tools/cosmetics/arctic_helmet.py | 16.2k / 4.7k / 1.1k | 1024 WebP set + Extro base | report/cosmetics/arctic-headgear-aethia.jpg, arctic-headgear-extro.jpg, arctic-headgear-lineup.jpg | knit balaclava weighted like the skin under it (head / neck / chest), mirrored goggle lens with a colour gradient (`glass.grad`), goggles left off while binoculars are held (`opt.props`), blocks the gas mask | 502 KB + 86 KB. Known: the far level shows a few dark teeth on the front rim (drawn beyond about 60 m). Not pushed yet. |
| Flight Helmet (`flight`) | HERO | checked | assets/cosmetics/flight_helmet.glb (+ `_extro.webp`) via gear.js; fallback human.js `buildFigure` (`H === 'flight'`) | tools/cosmetics/flight_helmet.py | 14,884 / 4,942 / 1,128 | 1024 WebP set + Extro base | report/cosmetics/flight-helmet-aethia.jpg, flight-helmet-extro.jpg, flight-helmet-cockpit-fighter.jpg | visor glass (partly metallic), oxygen hose weighted head / neck / chest with `chestPush` over vests, `standard: true` (cockpit pilots are baked at start-up), blocks the gas mask | Also every pilot (role `pilot`) and the pilots baked into cockpits (airkit.js `pilotGeo`, rebuilt if the helmet arrives late). 433 KB + 68 KB. Not pushed yet (group 1 goes live together). |
| Tac-Ops helmet (`tacops`) | HERO | checked | assets/cosmetics/tacops_helmet.glb (+ `_extro.webp`) via gear.js; fallback human.js `buildFigure` (`H === 'tacops'`) | tools/cosmetics/tacops_helmet.py | 17,444 / 5,756 / 1,050 | 1024 WebP set + Extro base | report/cosmetics/tacops-helmet-aethia.jpg, tacops-helmet-extro.jpg, tacops-helmet-lineup.jpg | night-vision mount, rails, headset; boom mic is the optional part (`<file>_opt` material), left off with a gas mask; `anchors.crownBack` | 505 KB + 76 KB. Near level is about 400 triangles over the 17k budget (accepted). Not pushed yet. |
| Bridge Officer peaked cap (`officer` = `peaked`) | HERO | checked | assets/cosmetics/officer_cap.glb (+ `_extro.webp`) via gear.js; fallback human.js `buildFigure` (`H === 'peaked'`) | tools/cosmetics/officer_cap.py | 11.7k / 4.2k / 0.88k | 1024 WebP set + Extro base | report/cosmetics/officer-cap-aethia.jpg, officer-cap-extro.jpg, officer-cap-lineup.jpg | white crown for both nations; the nation colour is the badge backing cloth; fictional badge (anchor in a wreath under a star) | 463 KB + 104 KB. Bridge crews wear the code-built `cap` (sailor cap row), not this one. Not pushed yet. |
| Fleet fatigues (`standard` = `fatigues`) | HERO | checked | assets/cosmetics/fatigues.glb (+ `_extro.webp`) via gear.js `'uniform.fatigues'`; fallback human.js `addPart` + `clothShape`, `boot()` | tools/cosmetics/fatigues.py (+ garment.py) | 27,747 / 5,999 / 1,499 | normal, colour, AO-rough-metal 1024 WebP (baked at 2048) + Extro base; camouflage from humankit's tile through `TEXCOORD_1` | report/cosmetics/uniform-standard-aethia.jpg, -extro, -poses, -closeups, -first-person, -crowd, -before-after | nation camo (game-side `camoMaterial`), plate carrier and accessories still code-built on top, `standard: true`, gloves and boots in the file | 789 KB + 101 KB (over the 700 KB aim). lod0 includes gloves (2 x 1,000) and boots with laces. Known: patch art blurry up close; stitching subtle at 1024. |
| Flight-deck jersey and float vest (`deckcrew` = `jersey`) | HERO | not started | human.js `buildFigure`, `vest()` (`float`); `UNIFORMS.jersey` | | | | | 7 jersey colours (`JERSEY`: yellow, green, red, blue, white, brown, purple) dyed through `tint`; ordnance crew red, fuel purple (js/sim/crew.js `attend`) | Owner wants job letters on the back. All deck crew wear it. |
| Arctic parka (`arctic`) | HERO | not started | human.js `buildFigure`; `UNIFORMS.arctic` (fur trim) | | | | | | |
| Flight suit with harness and G-suit (`flight` = `flightsuit`) | HERO | not started | human.js `buildFigure`, `vest()` (`harness`); `UNIFORMS.flightsuit` | | | | | seated pose for cockpits | Also every pilot. |
| Tac-Ops kit (`tacops`) | HERO | not started | human.js `buildFigure`; `UNIFORMS.tacops` (fatigues + black carrier, kneeboard) | | | | | | |
| Dress uniform (`officer` = `dress`) | HERO | not started | human.js `buildFigure`; `UNIFORMS.dress` (ribbons, sword) | | | | | | |
| Drysuit (`diver` = `drysuit`) | HERO | checked | assets/cosmetics/drysuit.glb (+ `_extro.webp`) via gear.js `'uniform.drysuit'`; fallback human.js `buildFigure` (`UNIFORMS.drysuit`: weights, fins, stripe, drawn only without the file) | tools/cosmetics/drysuit.py (imports fatigues.py, garment.py) | 36,799 / 5,999 / 1,499 | 1024 WebP set (baked at 2048) + Extro base; no camouflage cloth | report/phase1/diver-front.jpg, diver-back.jpg, diver-drysuit-closeups.jpg, diver-poses.jpg, diver-first-person.jpg, diver-extro.jpg, uniforms-crowd.jpg | trilaminate suit (25 mm glossy seam tape on shoulders, armholes, sides, arms and legs; heavy diagonal front zip: brass chain on a ribbed rubber tape, big brass slider with a T-handle pull, end stops, a studded flap over its lower part; chest inflator, cuff dump valve, knee pads, thigh pocket, nation arm bands), latex neck and wrist seals under neoprene collar and cuffs, neoprene gloves with grip palms, dive boots with a side zip, 50 mm weight belt with six cast lead blocks and a quick-release buckle (frame, hinge pin, cam lever), dive knife (guard, ribbed grip, butt cap) in a sheath on the right calf with a buckle on each strap; two swim fins on the back, heel ends up and 6 cm apart for the helmet's hose, blades overlapping: open-heel foot pockets, side rails, two ribs a blade with the nation's colour between, vents, scalloped tips, heel straps on side buckles, two webbing straps with buckles: the `_opt` part, left off with the Tac-Pack, Parachute, Oxygen and Dual Oxygen (gear.js `opt.drop`); not `standard` | 636 KB + 58 KB. Checked in the game 29 Nov 2026: 8 views both nations, 24 poses, with and without each back accessory (fins and their straps drop cleanly), eight other accessories, first person, crowds of 40 at all three levels, Fast Graphics, a battle with no console errors; 30 figures close by (66.1k triangles each with the helmet, against 46.8k) cost about 3.9 ms a frame against 3.6 ms for the fatigues (hidden pane, Ultra, 1024 x 768). Found and fixed by that check: human.js still drew the code-built hand under every Blender uniform's gloves (ragged shards at the wrists of the fatigues, heavy suit and drysuit). Known: fin tips hang below the seat when sitting; the arm band's join shows as a small dark notch; no rise seam (it baked as a squiggle at the crotch); the Hangar screen itself not looked at. |
| Heavy armoured suit (`heavy`) | HERO | checked | assets/cosmetics/heavy_suit.glb (+ `_extro.webp`) via gear.js `'uniform.heavy'`; fallback human.js `vest()` + `U.plates` | tools/cosmetics/heavy_suit.py (imports fatigues.py, garment.py) | 34,920 / 6,000 / 1,572 | 1024 WebP set (baked at 2048) + Extro base; camouflage through `TEXCOORD_1` | report/phase1/heavy-suit-aethia.jpg, heavy-suit-extro.jpg, heavy-suit-poses.jpg, heavy-suit-first-person.jpg, uniforms-crowd.jpg (Blender: report/cosmetics/heavy-suit-*.jpg) | riot armour over the fatigues: soft vest cut from the body, chest plate + 3 lames, back plate + 3 lames, 2-band articulated collar (6 segments a band, quilted lining) sized inside the riot helmet's neck protector, 3-lame shoulder guards with nation chevron, upper-arm plates, elbow cops, 2-piece forearm guards, padded belt with cast buckle, 2-piece groin flap, 2-lame thigh guards, shin and metatarsal guards over the boots, armoured gloves; `armour: { zf, zb }` (no code-built vest, accessory depths); not `standard`; blocks Shoulder Pads and the pad set (cosmetics.js `UCLASH`) | 706 KB + 69 KB (file unchanged since 27 Nov). Checked in the game 29 Nov 2026: 8 views both nations, 30 poses, chest, belt, leg and back accessories (they sit on the plates; mag pouches and the holster lie beside the thigh guards, no cut seen from two sides; knee pads sit between thigh and shin guards), first person, crowds of 40 at all three levels, Fast Graphics, a battle with no console errors; 30 figures close by (62.5k triangles each with the riot helmet) cost about 3.8 ms a frame against 3.6 ms for the fatigues. The glove fix in human.js (see the drysuit) applies here too. Known: looking far up (43 degrees) the riot helmet's neck protector sinks about 2 cm into the collar (both dark, reads as a tuck); the chest plate still follows the chest a little; in baked crowds the riot helmet's clear shield is drawn dark (the helmet's own crowd colour). |
| Tac-Pack (`tacpack`) | HERO | not started | human.js `buildFigure` accessories block (`has('tacpack')`, line 701) | | | | | back slot, bone `chest` | The cosmetics brief planned to keep accessories code-built; the all-models request makes them HERO. |
| Parachute (`parachute`) | HERO | not started | human.js line 702 | | | | | back slot, bone `chest`, red handle on the front | |
| Oxygen Tank (`oxygen`) | HERO | not started | human.js line 703 (shared branch with dual) | | | | | back slot, hose to the chest | |
| Dual Oxygen Tank (`dualoxygen`) | HERO | not started | human.js line 703 | | | | | back slot | |
| Mag Pouches (`magpouches`) | HERO | checked | assets/cosmetics/acc_magpouches.glb (+ `_extro.webp`) via gear.js `'acc.magpouches'` (kind `acc`, fetched the first time it is worn), human.js `addAcc`; fallback the code-built tubes in the accessories block | tools/cosmetics/acc_magpouches.py (on acckit.py) | 2,628 / 520 / 140 a pouch (drawn 2 or 3 times) | 512 WebP set + Extro base, 139 KB + 15 KB (phone: 256, 43 KB + 4 KB) | report/mega-phase2/acc-magpouches-blender-front.jpg, -threequarter.jpg, -side.jpg, -extro-threequarter.jpg, acc-magpouches-worn.jpg, acc-magpouches-uniforms.jpg | chest slot, bones spine/chest 50/50; figure slot `acc.magpouches`; the file is ONE pouch, placed by gear.js `inst`: two on the sides of a vest or armour (`vest`), three across the chest where there is none (`plain`; the drysuit has its own list), with a chest band of webbing behind them there (the `_opt` part) | Open-top nylon sleeve with a bound mouth and two webbing rows, a ribbed polymer magazine standing out of it (base plate up, rubber pull loop), two shock cords from the back over the magazine to a pull tab and bead on the front. On the drysuit the right-hand pouch sits close to the suit's inflator valve. |
| Radio (`radio`) | HERO | not started | human.js line 709 | | | | | chest slot, whip antenna | |
| Grenade Pouches (`grenades`) | HERO | not started | human.js line 710 | | | | | chest slot, bones spine/chest 50/50 | |
| Flare Gun (`flaregun`) | HERO | checked | assets/cosmetics/acc_flaregun.glb (+ `_extro.webp`) via gear.js `'acc.flaregun'` (kind `acc`, fetched the first time it is worn), human.js `addAcc`; fallback the code-built box in the accessories block | tools/cosmetics/acc_flaregun.py | 8,520 / 1,700 / 380 | 1024 WebP set + Extro base, 453 KB + 92 KB (phone: 512, 127 KB + 29 KB) | report/mega-phase2/acc-flaregun-blender-front.jpg, -threequarter.jpg, -rear.jpg, -extro-threequarter.jpg, acc-flaregun-worn-aethia.jpg, -extro.jpg | belt slot, bone `hips` 100%, left hip; its own figure slot `acc.flaregun`; drawn on levels 0 and 1; `out` per uniform (drysuit 30 mm over the weight belt, heavy 16 mm); orange pistol the same for both nations, nylon and webbing per nation | Orange break-action flare pistol (wide banded barrel, hinge, exposed hammer, chequered grip, lanyard ring) in an open-top nylon holster with welt stitching, bound mouth, webbing rows, retention strap with press stud, belt hanger. The first accessory from a file: the others follow the same path (`GEAR_ITEMS['acc.<key>']`, `addAcc`). |
| Dive Knife (`diveknife`) | HERO | checked | assets/cosmetics/acc_diveknife.glb via gear.js `'acc.diveknife'` (kind `acc`, fetched the first time it is worn), human.js `addAcc`; fallback the code-built box on the hip in the accessories block | tools/cosmetics/acc_diveknife.py | 4,436 / 1,500 / 340 | 1024 WebP set, 290 KB (phone: 512); one colourway (no cloth) | report/mega-phase2/acc-diveknife-blender-front.jpg, -threequarter.jpg, -rear.jpg, acc-diveknife-uniforms.jpg | belt slot; now on the outside of the left lower leg, bone `llegL` 100%; figure slot `acc.diveknife`; the straps are the file's `_opt` part, scaled about the leg's axis per uniform (`wrap`: heavy, code-built), the sheath and knife move sideways (`out`, `outCode`) | Hard moulded sheath (collar, drain slot, strap keepers), two ribbed rubber straps with buckles round the boot, steel guard and butt, ridged yellow rubber handle with a rubber keeper loop. The blade is in the sheath. Over the Heavy suit the straps go round the shin armour. |
| Sidearm Holster (`sidearm`) | HERO | checked | assets/cosmetics/acc_sidearm.glb (+ `_extro.webp`) via gear.js `'acc.sidearm'` (kind `acc`, fetched the first time it is worn), human.js `addAcc`; fallback the code-built boxes in the accessories block | tools/cosmetics/acc_sidearm.py (on acckit.py) | 4,596 / 1,400 / 320 | 512 WebP set + Extro base, 145 KB + 12 KB (phone: 256, 55 KB + 4 KB) | report/mega-phase2/acc-sidearm-blender-front.jpg, -threequarter.jpg, -rear.jpg, -extro-threequarter.jpg, acc-sidearm-worn.jpg, acc-sidearm-uniforms.jpg, acc-sidearm-poses.jpg | belt slot; outside of the right thigh, bone `ulegR` (the drop strap blends to `hips` over the hip joint); figure slot `acc.sidearm`; the two thigh straps are the file's `_opt` part, scaled about the thigh's axis per uniform (`wrap`), the rest moves sideways (`out`, `outCode`) | Drop-leg holster: moulded polymer shell with a rotating retention hood on two pivots and a thumb release, bolted to a thigh platform; two elastic thigh straps with buckles; a webbing drop strap with a quick-release buckle folded over the belt. A pistol is part of the model (slide with rear sight, frame, stippled grip, magazine base plate): it is NOT swapped for the pistol chosen in the loadout. With the arms hanging (no rifle) the hand hangs just in front of the grip and the wrist passes through the drop strap. |
| Gas Mask (`gasmask`) | HERO | not started | human.js line 714 | | | | | face slot, bone `head`, glass eyes; hidden with diver, flight and heavy helmets | |
| Binoculars (`binoculars`) | HERO | checked | assets/cosmetics/acc_binoculars.glb (+ `_extro.webp`) via gear.js `'acc.binoculars'` (kind `acc`, fetched the first time it is worn), human.js `addAcc`; fallback the code-built cylinders in the accessories block | tools/cosmetics/acc_binoculars.py (on tools/cosmetics/acckit.py) | 5,500 / 1,300 / 300 | 512 WebP set + Extro base, 156 KB + 19 KB (phone: 256, 56 KB + 5 KB) | report/mega-phase2/acc-binoculars-blender-front.jpg, -threequarter.jpg, -side.jpg, -extro-threequarter.jpg, acc-binoculars-worn.jpg, acc-binoculars-uniforms.jpg | neck slot; hangs on the chest, bone `chest` (the strap behind the neck 35% `neck`); figure slot `acc.binoculars`; `chest`: modelled on the plate carrier's admin pouch (0.202 m), moved to each uniform's own chest front (drysuit 0.150, heavy 0.170, code-built from the cloth or vest), the move fading out up the strap | Compact roof-prism binoculars in green rubber armour (ribbed grip panels, hinge with two bridges, knurled focus wheel, twist-up eyecups), objective caps and a joined rain guard on, strap lugs, sliders, a webbing neck strap in the nation's colour round the base of the neck. Over the Heavy suit, the Arctic collar and the dive helmet the strap passes under the collar. The lookout's hand-held pair is a separate prop (group 2). |
| Knee Pads (`kneepads`) | HERO | not started | human.js line 720 (shared with the set) | | | | | limbs slot, bones `llegR/L` | |
| Shoulder Pads (`shoulderpads`) | HERO | not started | human.js line 721 (shared with the set) | | | | | limbs slot, bones `uarmR/L` | |
| Shoulder and Knee Pad Set (`padset`) | HERO | not started | human.js lines 720 and 721 | | | | | limbs slot | Can reuse the two rows above. |
| Dog Tags (`dogtags`) | HERO | not started | human.js line 722 | | | | | detail slot, chain round the neck | |
| Chemlights and IR Strobe (`chemlights`) | HERO | not started | human.js line 723 | | | | | detail slot; strobe sits on `anchors.crownBack` of a Blender helmet, else at a fixed point | |

## 2. Marine body and face for all crew types, first-person rifle and hands

| Model | Tier | Status | Where it is built today (file and function) | New script | Triangles (near / mid / far) | Texture | Screenshot | What it must keep | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Person body (every role: marine, sailor, crew, officer, gunner, lookout, pilot, deck) | HERO | not started | tools/people/build.py + fit.py -> assets/people/people.bin, people.json; js/units/v2/people.js `loadPeople`; human.js `buildSoldier`, `buildFigure`, `addPart` | | | | | skeleton `SK` (23 bones, bind pose arms and legs straight down, kept identical in fit.py and human.js), `ATTACH` points, poses and IK in human.js (`solve`, `armIK`, `animateSoldier` states idle, stand, walk, run, crouch, air, dead, patrol, watch, signal, work, sit), 3 levels, `userData.tris`, collision box 0.4 x 1.85 m (js/sim/soldier.js) | Different heights and builds per person since Beta 0.6.1. If people files fail, the old simple figure is used. |
| Head, face, hair, six skin tones | HERO | not started | assets/people (MakeHuman head), skin_0..5.webp; humankit.js `SKIN`, `hairline`, `drawFace` (fallback), `kit.skin` (physical material with sheen) | | | | | six faces, skin material slot `skin`, scalp flag for helmets (`headFix`) | |
| First-person arms and hands | HERO | not started | js/sim/v2/fpview.js (`buildSoldier(..., { parts: 'arms' })`) | | | | | the uniform's sleeves and gloves, `holdRifle`, `reloadPose` | |
| Extro rifle, M4A1 (`m4a1`; first and third person, Gunsmith) | HERO | in game | js/units/v2/guns.js `buildGun` (file `assets/weapons/m4a1.glb`; stand-in `MODELS.m4a1` as the fallback) | tools/weapons/m4a1.py | 12,034 / 4,810 / 1,542 (body 10,682 / 4,272 / 1,500, magazine and iron sights apart) | 3 x 2048 (1024 in `m/`), 1,117 KB | report `3b-blender-m4a1.jpg`, `3b-fitcheck-m4a1-*.jpg` (Blender), `3b-game-m4a1-*.jpg` (in game) | docs/WEAPONS.md: `ap_*` nodes, `mag_lod<n>`, `irons_lod<n>`, origin at the top of the pistol grip; `hip`, `butt`, `wristR` in `MODELS` | Seen in the game in Beta 0.10.1 (report `3b-game-m4a1-*.jpg`, `3b-third-person.jpg`). 802 mm bare, 840 mm with the flash hider. |
| Aethia rifle, AUG A3 (`aug`) | HERO | in game | guns.js `buildGun` (file `assets/weapons/aug.glb`; stand-in `MODELS.aug`) | tools/weapons/aug.py | 6,536 / 2,612 / 1,540 (body 5,448 / 2,178 / 1,500) | 3 x 2048 (1024 in `m/`), 862 KB | report `3b-blender-aug.jpg`, `3b-fitcheck-aug-*.jpg` (Blender) | as above; no built-in scope, a short rail under the barrel collar in place of the folding fore grip | Seen in the game in Beta 0.10.1 (report `3b-game-aug-*.jpg`). The plainest of the two: a smooth moulded stock needs few triangles, and it is well under the 12,000 to 18,000 suggested; more surface detail on the stock would be the next improvement. 792 mm. |
| Rifle attachments: `holo`, `acog`, `scope3`, `vgrip`, `agrip`, `laser`, `light`, `fhider`, `supp`, `brake` | HERO | in game | guns.js `buildGun` (files `assets/weapons/att/<id>.glb`; stand-ins `ATTB`) | tools/weapons/attachments.py | near / mid: 1,708 / 768, 2,280 / 1,026, 3,436 / 1,546, 548 / 246, 412 / 184, 952 / 428, 1,388 / 623, 908 / 408, 1,248 / 560, 808 / 362 | sights 3 x 1024, the rest 3 x 512 (halved in `m/`); 35 to 214 KB each, 0.88 MB together | report `3b-blender-<id>.jpg` | docs/WEAPONS.md: `reticle` plane (mask on `acog`, `scope3`), `ap_eye`, `ap_emit` (+ `lamp`), `ap_muzzle`, `ap_grip_l`; muzzle devices reach 15 mm back over the thread protector | Seen in the game in Beta 0.10.1; the eyepieces of `acog` and `scope3` were opened up there (they capped the lens). A pistol takes its own pistol-sized files of `laser`, `light`, `supp`, `brake` (next row). |
| Extro pistol, USP .45 (`usp45`; first and third person, Gunsmith) | HERO | in game | guns.js `buildGun` (file `assets/weapons/usp45.glb`; stand-in `MODELS.usp45` as the fallback) | tools/weapons/usp45.py | 6,668 / 1,998 / 452 (body 6,268 / 1,880 / 400, magazine and rear sight apart) | 3 x 1024 (512 in `m/`), 297 KB | report `3c-blender-usp45-*.jpg` (Blender), `3c-first-person-usp45.jpg`, `3c-gunsmith-usp45-*.jpg`, `3c-third-person-aim*.jpg` (in game) | docs/WEAPONS.md: `ap_*` nodes, `mag_lod<n>`, `irons_lod<n>` (the rear sight; the front blade stays), a threaded muzzle under a protector; the two-handed hold in `MODELS` (`hand`, `wristR`, `wristL`, `file`) | In the game from run 3c (built and seen on the test server; in players' hands with the next release). 200 mm from hammer to slide nose, 215 mm with the thread protector. Squared slide with cut serrations, outside hammer, frame rail, stippled and checkered grip in the normal map. |
| Aethia pistol, Glock 17 (`glock17`) | HERO | in game | guns.js `buildGun` (file `assets/weapons/glock17.glb`; stand-in `MODELS.glock17`) | tools/weapons/glock17.py | 5,598 / 1,678 / 452 (body 5,242 / 1,572 / 400) | 3 x 1024 (512 in `m/`), 268 KB | report `3c-blender-glock17-*.jpg`, `3c-first-person-glock17.jpg`, `3c-gunsmith-glock17-*.jpg` | as above; no hammer, a white U round the rear notch, a one-slot frame rail | In the game from run 3c (as above). 186 mm of slide, 204 mm from the heel of the grip to the slide nose. |
| The riflescope, `scope3` rebuilt (Mega Build run 6; the 3x Telescopic, and the file any later magnified scope uses) | HERO | in game | guns.js `buildGun` (file `assets/weapons/att/scope3.glb`; stand-in `ATTB.scope3` as the fallback), `sightGlass`, `scopeEye` | tools/weapons/sights.py | near / mid: 7,526 / 2,557 (over the 6,000 budget of a sight: the scale marks and knurled knobs are geometry) | 3 x 1024 (512 in `m/`), 327 KB (172 KB) | report `6-blender-scope3-*.jpg` (Blender), `6-aim-scope3-centred.jpg`, `6-aim-scope3-shadow.jpg`, `6-hip-scope3.jpg` (in game) | docs/WEAPONS.md: `reticle` plane with `mask`, `ap_eye` 8 cm behind it, `glass_front` / `glass_rear` (sight glass), the eyepiece a ring | 33 cm variable-power scope: one-inch tube, objective bell, two ring mounts with bolts, numbered elevation and windage turrets, parallax / illumination knob, numbered power ring, coated glass. Aimed: eyepiece edge, dark ring, scope shadow off the axis, eased zoom. No marks. |
| The pistol red dots (Mega Build run 6): `p_reflex_a`, `p_reflex_c`, `p_reddot_b` (what a pistol's Reflex A, Reflex C and Red Dot B are drawn from; the attachment ids do not change) | HERO | in game | guns.js `buildGun` (files `assets/weapons/att/p_<variant id>.glb`, `PISTOL_PARTS`; stand-ins `ATTB` as the fallback), `sightGlass` | tools/weapons/sights.py (`pistol_dot`) | near / mid: 1,040 / 468, 1,034 / 464, 1,088 / 488 | 3 x 512 (256 in `m/`), 52 to 55 KB each (31 to 33 KB) | report `6-blender-p_*.jpg` (Blender), `6-aim-usp45-*.jpg`, `6-aim-glock17-*.jpg`, `6-hip-*.jpg` (in game) | docs/WEAPONS.md: `reticle` plane and `ap_eye` (nothing between them), a `glass` pane filling the window | A miniature flush on the slide on a 2 mm mounting plate: a hood thick over the top and raked back at the front, a real glass pane, a rear emitter, slotted elevation and windage screws, a battery cap, a brightness button. Three housings on one plan: curved-top window, square window with a side battery tube, round window. |
| The ten rifle sights rebuilt (Mega Build run 6): `reddot_a` `reddot_b` `reddot_c`, `holo_a` `holo_b` `holo_c` `holo_d`, `reflex_a` `reflex_b` `reflex_c` (the old `holo`, `reflex`, `cobra` files are removed) | HERO | in game | guns.js `buildGun` (files `assets/weapons/att/<variant id>.glb`, `OWN_FILES`; stand-ins `ATTB` as the fallback), `sightGlass` | tools/weapons/sights.py | near / mid: see `node tools/tests/gunfiles.node.mjs --table` (1,300 to 3,700 / 600 to 1,650) | 3 x 1024 (512 in `m/`), 105 to 264 KB each, 1.5 MB together (phone copies 0.7 MB) | report `6-blender-<id>-*.jpg` (Blender), `6-aim-rifle-sights.jpg`, `6-aim-rifle-sights-2.jpg` (in game) | docs/WEAPONS.md: `reticle` plane, `ap_eye`, a `glass` pane or lens; a tube sight is a hollow ring | All ten variants are files now; the stand-ins in `ATTB` stay as the fallback. The ACOG (`acog`, 3,100 / 1,394, 217 KB, phone copy 108 KB) is rebuilt by the same script, with glass at both ends. tools/weapons/attachments.py no longer builds any sight. |
| Pistol attachments: `cobra`, `reflex`, and the pistol-sized `p_laser`, `p_light`, `p_supp`, `p_brake` (the attachment ids stay `laser`, `light`, `supp`, `brake`) | HERO | in game | guns.js `buildGun` (files `assets/weapons/att/<file id>.glb`, `PISTOL_PARTS`; stand-ins `ATTB`) | tools/weapons/attachments.py | near / mid: 1,092 / 490, 988 / 444, 1,068 / 480, 1,196 / 538, 1,248 / 560, 1,948 / 876 | sights 3 x 1024, the rest 3 x 512 (halved in `m/`); 56 to 136 KB each, 0.47 MB together | report `3c-blender-<file id>.jpg` | docs/WEAPONS.md: `reticle` plane and `ap_eye` (nothing between them), `ap_emit` (+ `lamp`), `ap_muzzle`; collars sized for the pistols' thread protectors | In the game from run 3c (as above). Looked through on both pistols, desktop and 740 x 360. The cobra and reflex will also serve the SMGs. |
| Sailor's cap (`cap`) | MAJOR | not started | human.js `buildFigure` (`H === 'cap'`) | | | | | | Crew only (sailor, crew, officer); not sold. |
| Working uniform (sailor, crew) | MAJOR | not started | human.js `buildFigure`; `UNIFORMS.working` | | | | | `tint` dye | |
| Khaki uniform (officer) | MAJOR | not started | human.js `buildFigure`; `UNIFORMS.khaki` | | | | | | |
| Battle dress and flak vest (gunner, lookout) | MAJOR | not started | human.js `buildFigure`, `vest()` (`flak`); `UNIFORMS.battle` | | | | | gunner turns with his gun (`turret.gunner`) | |
| Lookout's hand-held binoculars | MINOR | not started | human.js `buildFigure` (`S.prop === 'binoculars'`, line 726) | | | | | held in both hands in the `watch` pose | |
| Pilot in the cockpit (seated) | MAJOR | not started | js/units/v2/airkit.js `pilotGeo` (baked `sit` pose, level 1) + `addPilot` (seat) | | | | | head at the old dummy's head point, flight-suit dye, near aircraft model only | Rebuilt for free once body, flight suit and flight helmet are done. |
| Crowd figures (baked, instanced) | MINOR | not started | human.js `bakeFigure`; js/sim/v2/crew.js | | | | | vertex colours (cosmetic items bake their base colour), one instanced draw per pose | |
| Contact shadow blob | MINOR | not started | humankit.js `blobGeometry`, `kit.blob` | | | | | | |

## 3. Playable ships

Shared for every ship (js/units/v2/shipkit.js `startShip` / `finishShip`): `userData.model` with `dims`, `turrets`
(order fixed per ship, read by weapons and crew), `spinners`, `decks` (walkable rectangles), `blocks` (solid boxes),
`posts` (crew stations: bridge, deck, lookout, flight), `smoke` (funnel points), `view` (`bridge` eye, `chase`,
`chaseH`), `interior`; a far model (`lod 1`) with `proxy()` turrets; materials named `ship_hull_<nation>`,
`ship_sup_`, `ship_deck_`, `ship_flight_` (paint schemes repaint their `map`; names with `insignia` / `hullnum` /
`deck` are treated as markings or deck), the hull waterline shader (`ShipPaint`: anti-fouling and boot-topping from
height), hull numbers and insignia decals, metre UVs. Cabins are carved by js/units/v2/cabins.js out of the biggest
deckhouse block, so that block must stay. Camera: `bridgeEye` raycasts the near model (js/sim/camrig.js).
Damage today: scorch decals added at hit points (js/sim/unit.js `addScorch`); ships sink whole (no wreck pieces).
Both nations are built by one function each with nation branches (Aethia knuckled and faceted, Extro flared and upright).

| Model | Tier | Status | Where it is built today (file and function) | New script | Triangles (near / mid / far) | Texture | Screenshot | What it must keep | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Battlecruiser hull and superstructure | HERO | not started | js/units/v2/battlecruiser.js `buildBattlecruiser` / `make` | | | | | turrets in order heavy x4 (z -78, -58, 58, 78), ciws x2, sam, mg x8; 3 radar spinners; `dock` { pos L/2+24, yaw, exit } with pontoon arms, gangways, gantry crane; 2 smoke points; insignia discs on turrets 2 and 3 | 250 m. |
| Super Destroyer hull and superstructure | HERO | not started | js/units/v2/superdestroyer.js `buildSuperDestroyer` / `make`, `deckGeo`, `roofGeo` | | | | | turrets heavy x12 (4 centre line, 8 wings), sam x10, ciws x8; 3 spinners; `dockDoors` [2 Groups, `userData.side`]; `dock` { under, depth, only: 'attacksub' }; `helipads`; deck openings for the stair tower and hatchway; glass `sdGlass.insignia` | 360 m. Must line up with the interior's `PLAN`. |
| Aircraft Carrier hull, flight deck and island | HERO | not started | js/units/v2/carrier.js `buildCarrier` / `make`, `paintDeck` (canvas deck markings) | | | | | turrets ciws x4, mg x4, sam x2; 2 spinners; `deckY`, `catapults` (x -8.5, 8.5), `landing` (angled strip, `stripX`), `helipads` (2), `parking` (12), `elevators` (3), `spawn.marine`; deck paint plane `carrierDeckPaint_<nation>` | 330 m. 10 fighters and 2 attack helicopters are parked on it as full near models (js/world/battle.js `parkedGroup`). |
| Corvette hull and superstructure | HERO | not started | js/units/v2/corvette.js `buildCorvette` / `make` | | | | | turrets deckgun, mg (hangar roof); 2 spinners; no helipad (the after deck has boundary lines only, since 29 Nov 2026); hangar roof deck | 95 m. |
| Patrol Boat hull and superstructure | HERO | not started | js/units/v2/patrolboat.js `buildPatrolBoat` / `make` | | | | | turret mg (foredeck); 1 spinner; deckhouse roof deck; RHIB and crane aft | 34 m. |
| Ship radar sets (bar, panel, twin, mesh) | MAJOR | not started | js/units/v2/shipkit.js `radar(M, kind)` | | | | | one Group turning about Y from the foot of its pedestal (`spin()`), one draw call | Shared by all five ships and the carrier; rebuild with the first ship that uses each. |

## 4. Aircraft

Shared for every aircraft: `userData.model` with `dims` (span is used by wreck cutting and the rearm crew ring),
`gearHeight`, `gear` (Groups shown when the gear is down), `engines`, `burners` (afterburner cones, hidden until used),
`pylons`, `spinners`, `turrets`, `cockpit` (first-person eye and cockpit frame), `nose` { pos, radius } (shark-mouth
paint), `view`; control surfaces on hinge nodes (airkit.js `hinge` / `pivot`); far model (`lod 1`) silhouette;
materials `airPaint_<nation>` (paint schemes repaint the camouflage `map`), `airTrim/airMetal ... .insignia` and
`airGlazing_ ... .insignia` (left alone by paint), vertex colours (wreck pieces copy them); wreckage is cut from the
near model by zones (js/sim/wreck.js `template`), spinners come away whole.

| Model | Tier | Status | Where it is built today (file and function) | New script | Triangles (near / mid / far) | Texture | Screenshot | What it must keep | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Attack Helicopter | HERO | not started | js/units/v2/helicopters.js `buildAttackHeli` / `makeAttack` | | | | | main and tail rotor spinners { node, axis, speed, blades, disc }, `rotorDisc`, `tailDisc`; chin turret (group 6); 4 pylons with AGMs and rocket pods; fixed gear | 15 m. |
| Stealth Fighter | HERO | not started | js/units/v2/fighter.js `buildFighter` / `make` | | | | | `surfaces` elevL/R (all-moving, rotation.x), ailL/R; `rudders` [2] on canted hinges; gear [nose, left, right] with doors; 2 engines and burners; 4 pylons with AAMs; cockpit (0, 0.95, -4.95) | 19 m. Canopy does not open. |
| Heavy Bomber | HERO | not started | js/units/v2/bomber.js `buildBomber` / `make` | | | | | `swing` [left, right] wing Groups with `swingSign` [1, -1] (0 to 0.85 rad); `surfaces` elevL/R; `rudders` [1]; 4 engines and burners; `bay` (release point); 3 pylons | 44 m. |
| Recon Plane | HERO | not started | js/units/v2/reconplane.js `buildReconPlane` / `make` | | | | | spinners: radar dome (axis y, 0.8) and 2 propellers (axis z, +-40, `blades`, `disc`, `park`); `surfaces` elevL/R, ailL/R; `rudders` [1 or 2] | 26 m. Aethia T-tail, Extro twin fins. |
| Transport Helicopter | HERO | not started | js/units/v2/helicopters.js `buildTransportHeli` / `makeTransport` | | | | | 2 rotor spinners (forward = `rotorDisc`, aft = `tailDisc`); `seats` [8]; `door` (behind the rear ramp) | 16 m. Seated passengers are not drawn today. |

## 5. Submarines

Shared: origin at the waterline when surfaced, hull axis at `axisY` = -0.2 x diameter; `userData.model` with `mast`
(periscope Group moved between `userData.down` and `.up`), `scopeTop`, `tubes`, `sailTop`, `axisY`, `spinners`
(propulsor rotor { axis 'z', speed 12, prop: true }), `decks` (casing), `blocks` (sail), `posts`, `view`; material
`ship_sub_<nation>` with its own waterline band. Dive planes do not move today.

| Model | Tier | Status | Where it is built today (file and function) | New script | Triangles (near / mid / far) | Texture | Screenshot | What it must keep | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Recon Sub | HERO | not started | js/units/v2/submarines.js `buildReconSub` -> `buildSub(..., RECON)` | | | | | X stern planes, bow planes, no tubes; fits the battlecruiser dock | 42 m, diameter 5.2 m. |
| Attack Sub | HERO | not started | js/units/v2/submarines.js `buildAttackSub` -> `buildSub(..., ATTACK)` | | | | | cross stern planes, fairwater planes, 4 bow `tubes`; fits the Super Destroyer's underwater dock (`only: 'attacksub'`) | 68 m, diameter 8 m. Same code as the Recon Sub with other numbers. |

## 6. Turrets, guns and weapons

Shared for every ship mount (js/units/v2/turrets.js `makeTurretV2` / `build`, placed by `mount()`): the object
{ kind, node, pitch, muzzles, rest, arc, minPitch, maxPitch, gunner, yaw, elev }; `node` turns about Y at the base,
`pitch` is the child Group at the trunnion (rotation.x up), barrels along -Z, muzzle Object3Ds under `pitch`; trunnion
and muzzle positions match the old mounts; two draw calls (base, elevating part); a static `proxy()` stand-in for far
models; Gold Trim paint turns everything under a turret node gold (js/gfx/paint.js `applyPaint`).

| Model | Tier | Status | Where it is built today (file and function) | New script | Triangles (near / mid / far) | Texture | Screenshot | What it must keep | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Triple 380 mm heavy turret (`heavy`) | MAJOR | not started | turrets.js `build('heavy')`; far: `proxy` | | | | | pitch at (0, 2.9, -4.2), 3 muzzles x -2.1 / 0 / 2.1 at z -13.2, elevation -0.05 to 0.75 | Battlecruiser x4, Super Destroyer x12. |
| Twin 76 mm deck gun (`deckgun`) | MAJOR | not started | turrets.js `build('deckgun')`; far: `proxy` | | | | | pitch at (0, 1.5, -1.6), 2 muzzles x -0.45 / 0.45 at z -5.1, elevation -0.08 to 1.2 | Corvette. |
| Close-in AA gun (`ciws`) | MAJOR | not started | turrets.js `build('ciws')` | | | | | pitch at (0, 1.9, 0), 1 muzzle (0, -0.05, -2.6), elevation -0.2 to 1.45; radar on the elevating part | Aethia tall radome, Extro radar drum (branches). |
| SAM launcher (`sam`) | MAJOR | not started | turrets.js `build('sam')` | | | | | pitch at (0, 2.2, 0), 2 muzzles x +-1.25 at z -2.3, rest elevation 0.5, range 0.1 to 1.3 | Aethia 8-cell box, Extro rail launcher carrying `buildSAM` rounds. |
| Ship machine gun mount (`mg`) | MAJOR | not started | turrets.js `build('mg')` | | | | | pitch at (0, 1.25, 0), muzzle (0, 0.02, -1.6), `gunner` (0, 0, 0.85), elevation -0.3 to 1.3 | Manned by a crew figure or the player. |
| Quad chin gun (attack helicopter) | MAJOR | not started | helicopters.js `chinTurret` | | | | | `node`, `pitch` at (0, -0.42, 0), `barrels` Group spun about Z when firing, arc 1.9, elevation -1.0 to 0.25; mounted at (0, -0.95, -3.6) | |
| Rocket pod (attack helicopter) | MAJOR | not started | helicopters.js `rocketPod` | | | | | | Decoration: the helicopter fires no rockets. |
| Vertical-launch cells | MAJOR | not started | shipkit.js `vls` | | | | | modules of 8 cells, origin on the deck | Static. Corvette, battlecruiser, others. |
| Anti-ship missile canisters | MAJOR | not started | shipkit.js `canisters` | | | | | | Static. |
| Decoy launcher | MAJOR | not started | shipkit.js `decoys` | | | | | | Static. |
| Air-to-air missile (IR and radar share it) | MAJOR | not started | js/units/v2/ordnance.js `buildAAM` | | | | | [{ geo, mat }] parts, nose -Z, origin mid-length, full size 3.6 m, at most 2 parts | In flight (js/sim/weapons.js) and on fighter pylons. |
| Surface-to-air missile | MAJOR | not started | ordnance.js `buildSAM` | | | | | same form, 5.4 m | Also on the Extro SAM launcher. |
| Guided attack missile | MAJOR | not started | ordnance.js `buildAGM` | | | | | same form, 1.9 m | Also on helicopter pylons. |
| 900 kg bomb | MAJOR | not started | ordnance.js `buildBomb` | | | | | same form, 3.3 m | |
| Heavy torpedo | MAJOR | not started | ordnance.js `buildTorpedo` | | | | | same form, 5.8 m | |

## 7. Interiors, carrier deck equipment, islands

| Model | Tier | Status | Where it is built today (file and function) | New script | Triangles (near / mid / far) | Texture | Screenshot | What it must keep | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Super Destroyer interior | HERO | not started | js/units/v2/sdinterior.js `buildInterior` (stair tower, upper deck: lobby, mess, barracks, armoury, briefing; lower deck: engine rooms, generators, pumps; dock bay with hoist and water; bridge consoles, helm, chart table), `interiorMats`, `signGeo` | | | | | `PLAN` drives walls, decks (`in: 1`), blocks and posts; `zones` (camera inside), `hole` (no sea drawn), alert lighting (`setAlert`), sign plates (`SIGN`) | Shown only while the camera is at the ship. |
| Ship compartments (patrol 1 cabin, corvette 8, battlecruiser 12, carrier 9 to 11) | MAJOR | not started | js/units/v2/cabins.js `addCabins` (passage, mess tables and benches, bunks, lockers, consoles, chart table, notice and status boards, open watertight door) | | | | | layout computed from the deckhouse block size; door on the side with more deck; `interior` { group, mats, zones, hole, door, rooms } | One code path for four ships; furniture generated by room size. |
| Ship bridge view (first person) | MAJOR | not started | cabins.js `buildBridgeView` (windows, wipers, console, helm and binnacle, overhead panel, chair, chart table) | | | | | built round `view.bridge`, shown by js/sim/player.js `camera()` | |
| Aircraft cockpit, first person (jet and helicopter) | MAJOR | not started | js/sim/camrig.js `buildCockpit(kind)` | | | | | placed at `model.cockpit`; must not block the forward view | Not in the owner's list. Today plain boxes and bars in one dark material. |
| Carrier catapults (tracks, shuttles, bow fittings) | MAJOR | not started | carrier.js `make` (catapults section) | | | | | track lines at x -8.5 / 8.5, z -161 to -64 (`catapults` length 95) | Shuttle does not move. |
| Carrier blast-deflector panels | MAJOR | not started | carrier.js `make` | | | | | at z -52 behind each catapult | Static (flat on deck). |
| Carrier arresting wires and sheaves | MAJOR | not started | carrier.js `make` (`WIRES` z 105, 113, 121, 129) | | | | | across the angled strip (`stripX`) | |
| Carrier deck-edge elevators and hangar doors | MAJOR | not started | carrier.js `make` (`ELEVATORS`, 3) | | | | | `elevators` rectangles at deck height | Static. |
| Carrier tow tractors (2) | MAJOR | not started | carrier.js `make` (`tractor`) | | | | | | |
| Carrier crash crane | MAJOR | not started | carrier.js `make` (at x 21, z -108) | | | | | | |
| Carrier optical landing aid | MAJOR | not started | carrier.js `make` (at x -44.4, z 40) | | | | | lamp colours | |
| Islands and coastline (5 islands) | MAJOR | not started | js/world/world.js `buildIslands` (one vertex-coloured mesh each from `terrain()`), `ISLANDS` | | | | | the shape comes from `islandH` / `world.terrain()`, which also drives walking, collision, ship grounding and `ocean.setIslands` | |
| Island trees | MINOR | not started | world.js `buildIslands` (instanced 6-sided cones, `MAT.foliage`) | | | | | instanced, placed by seed 99 | |
| Island landing pads and bunkers (2 pads) | MAJOR | not started | world.js `buildIslands` (`PADS`: concrete disc, H marking, one box bunker each) | | | | | pad positions and height `y` 9 (marine fights) | |

## 8. Minor props and debris

Ship fittings are written once in their own coordinates in js/units/v2/shipkit.js and placed by `ShipKit.at` /
`frame` on every ship; they are merged into the ship's draw calls today (vertex-coloured), so a rebuilt prop should
come in as an instanced or merged mesh per ship.

| Model | Tier | Status | Where it is built today (file and function) | New script | Triangles (near / mid / far) | Texture | Screenshot | What it must keep | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Watertight door | MINOR | not started | shipkit.js `door` | | | | | wall-frame origin at the foot | Cabin doors are open leaves in cabins.js `leaf`. |
| Porthole | MINOR | not started | shipkit.js `porthole` | | | | | | |
| Vertical ladder | MINOR | not started | shipkit.js `ladder` | | | | | | Decoration only (not climbable). |
| Inclined ladder (ship's stairs) | MINOR | not started | shipkit.js `stairs` | | | | | | Decoration only. |
| Deck hatch | MINOR | not started | shipkit.js `hatch` | | | | | | |
| Mushroom vent | MINOR | not started | shipkit.js `vent` | | | | | | |
| Gooseneck air pipe | MINOR | not started | shipkit.js `gooseneck` | | | | | | |
| Life raft canister and cradle | MINOR | not started | shipkit.js `liferaft` (turrets.js has its own copy, `raft`) | | | | | | |
| Life ring | MINOR | not started | shipkit.js `lifering` | | | | | | |
| Fire station | MINOR | not started | shipkit.js `firebox` | | | | | | |
| Mooring bitts | MINOR | not started | shipkit.js `bitts` | | | | | | |
| Chock / fairlead | MINOR | not started | shipkit.js `chock` | | | | | | |
| Capstan | MINOR | not started | shipkit.js `capstan` | | | | | | |
| Anchor windlass | MINOR | not started | shipkit.js `windlass` | | | | | | |
| Stowed anchor and hawse pipe | MINOR | not started | shipkit.js `anchor` | | | | | | |
| Whip aerial | MINOR | not started | shipkit.js `whip` (turrets.js `aerial`) | | | | | | |
| Radome | MINOR | not started | shipkit.js `dome` | | | | | | |
| Searchlight | MINOR | not started | shipkit.js `searchlight` | | | | | | |
| Flood light | MINOR | not started | shipkit.js `flood` | | | | | | |
| Navigation light | MINOR | not started | shipkit.js `navlight` | | | | | red / green / white lens colours | |
| Deck locker | MINOR | not started | shipkit.js `locker` | | | | | | |
| Cable / hose reel | MINOR | not started | shipkit.js `reel` | | | | | | |
| Flag staff | MINOR | not started | shipkit.js `staff` | | | | | | |
| Rigid inflatable boat | MINOR | not started | shipkit.js `rhib` | | | | | | Largest prop (6 to 8.4 m). |
| Boat davit | MINOR | not started | shipkit.js `davit` | | | | | | |
| Deck crane (boat crane) | MINOR | not started | shipkit.js `crane` | | | | | | |
| Propeller and rudder | MINOR | not started | shipkit.js `screw` | | | | | | Static, mostly under water. |
| Guard rails | MINOR | not started | shipkit.js `rail` (and `net`, `lattice4`, `breakwater`, `strake` for nets, lattice masts, breakwaters, rubbing strakes) | | | | | follows deck-edge polylines (`hull.edge`) | Thousands of thin rods today: a big part of each ship's triangles. |
| Aircraft wreck pieces | MINOR | not started | js/sim/wreck.js `template` (cuts the near model into zones by x / z), `meshes` | | | | | levels light / medium / heavy / crash; spinners whole; scorched material copies | Owner asks for pre-split wreck pieces: the new aircraft need break lines. |
| Small debris fragments | MINOR | not started | wreck.js `init` (one instanced box, `spray`) | | | | | instanced | |
| Ship hit scorch marks | MINOR | not started | js/sim/unit.js `addScorch` (circle decals on the near model) | | | | | | The only ship damage state today. |
| Ejected pilot under parachute | MINOR | not started | wreck.js `eject` (half-sphere canopy, capsule figure, 6 lines) | | | | | | Not in the owner's list. |
| Spent rifle casings | MINOR | not started | js/sim/v2/fpview.js (8 pooled cylinders) | | | | | | |
| Muzzle flash cards (first person) | MINOR | not started | fpview.js (3 planes, `kit.flash`) | | | | | | |
| Tracer streak | MINOR | not started | js/sim/weapons.js `init` (instanced box, `MAT.tracer`) | | | | | instanced, up to `MAXB` | |
| Ceremonial White flags | MINOR | not started | js/gfx/paint.js `flag` | | | | | placed at the model's highest point | |
| Shark-mouth decal | MINOR | not started | paint.js `sharkMouth` (generated from the airframe's side triangles) | | | | | uses `model.nose`; the new airframes must still give it side faces near the nose | |

## Not drawn any more (no rebuild needed)

- js/units/battlecruiser.js, bomber.js, carrier.js, corvette.js, fighter.js, helicopters.js, marine.js, patrolboat.js,
  reconplane.js, submarines.js: nothing imports them (js/sim/factory.js uses js/units/v2/ directly; its `?v2` switch
  is now redundant). js/units/builders.js is still imported for `slab()` (carrier deck) and `PartBuilder` (placeholder
  missile, bomb and torpedo shapes in weapons.js `init`, replaced on the next line). js/units/human.js only re-exports
  v2/human.js.
- js/sim/crew.js: its capsule figures are never drawn (`init` is not called); only `attend()` is used, by rearm.js.
- ordnance.js `buildRocket` and `buildShell`: not used anywhere.

## Not models, tracked elsewhere

| Item | Status | Notes |
|---|---|---|
| Marines clip through buildings, turrets and walls | fixed, live in Beta 0.7.1 | People on foot are now stopped by every turret and mount (`model.rings`, one circle each), by everything else that stands still above a deck (boxes marked `auto: 1`, cut from the model at build time by js/units/v2/solids.js), and by island bunkers and trees (`solids` in js/world/world.js). A model only types in its big `blocks` and `decks`; the rest is derived, so new models get it without extra work. Test: tools/tests/clipcheck.js (walks through, before to after: patrol boat 5 to 0, corvette 15 to 0, battlecruiser 139 to 0, carrier 142 to 0, Super Destroyer 58 to 0, island bunkers 16 to 0). Not solid yet: gun barrels past the turret ring, things lower than 1.3 m, overhead structure met in mid-jump. |
| Staged loading with a progress bar, caching after the first visit, play starts before every model has loaded (lower detail first) | not started | Today start-up waits for people.bin / people.json / six skins and the standard helmet (`loadGear` `standard`), everything else loads in the background. No service worker is allowed (CLAUDE.md), so caching has to come from HTTP caching or another browser store. |
| Total download size, before | measured 26 Nov 2026 (commit fcd0f9b, files on disk, before gzip) | Everything a full session fetches: 7,515,436 bytes (7.5 MB). Code 2,325,332: index.html 4,730, css 33,164, 57 js modules 1,095,172 (debug.js only with `devtest`), three.js and add-ons 941,390, Draco decoder (wrapper + wasm) 250,876. Assets 5,190,104: people 3,344,994 (people.bin 2,367,784, people.json 11,328, six skins 965,882), cosmetics 1,500,806 (diver 498,340; heavy 485,612 + 94,644; combat 357,344 + 64,866), sounds 344,304. `assets/` on disk is 5,276,459 (also holds steel-tide-share.jpg, 86,355, not fetched by the game). The live Beta 0.7.0 lacks the heavy and combat files (1,002,466), so about 6.5 MB. |
| Total download size, after | not measured | Fill in when the rebuild is done: total, and what must load before play starts. |

## Melee weapons (run 5 of the Mega Build)

| Model | Tier | Status | Where it is built today (file and function) | New script | Triangles (near / mid / far) | Texture | Screenshot | What it must keep | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Navy Knife (`navyknife`) | HERO | checked in the game | assets/weapons/melee/navyknife.glb via js/units/v2/melee.js `buildMelee`; stand-in `standIn` there | tools/weapons/melee.py | 1,245 / 397 / 179 | 1024 WebP set | report/mega-phase2/m-turn-navyknife-*.jpg, m-fp-navyknife.jpg | a plain fixed-blade service knife: clip-point blade with a ground edge and a fuller, steel guard, ribbed rubber grip, steel pommel with a lanyard hole | 97 KB (45 KB small). Everyone's default. |
| Machete (`machete`) | HERO | checked in the game | assets/weapons/melee/machete.glb; stand-in in melee.js | tools/weapons/melee.py | 1,630 / 520 / 200 | 1024 WebP set | m-turn-machete-*.jpg, m-fp-machete.jpg | long broad blade widening to the point, coated with the edge ground bright, moulded checkered grip with a hooked pommel, three rivets, lanyard hole with a tube | 188 KB (64 KB small). Carried across the back. |
| Tactical Hatchet (`hatchet`) | HERO | checked in the game | assets/weapons/melee/hatchet.glb; stand-in in melee.js | tools/weapons/melee.py | 1,892 / 642 / 200 | 1024 WebP set | m-turn-hatchet-*.jpg, m-fp-hatchet.jpg | one piece of 6 mm steel: cut-outs in the head, a spike at the back, a slot in the shaft, a ground bit, a cord-wrapped grip, lanyard hole | 119 KB (54 KB small). |
| Karambit (`karambit`) | HERO | checked in the game | assets/weapons/melee/karambit.glb; stand-in in melee.js | tools/weapons/melee.py | 1,622 / 582 / 220 | 1024 WebP set | m-turn-karambit-*.jpg, m-fp-karambit.jpg, m-strip-karambit-equip.jpg, m-strip-karambit-inspect.jpg | curved claw blade, edge on the inside of the curve, finger ring at the pommel; node `ap_ring` (its Z = the ring's axis, property `r`) | 152 KB (63 KB small). Drawn 1.3x in the hand. |
| Butterfly Knife (`butterfly`) | HERO | checked in the game | assets/weapons/melee/butterfly.glb; stand-in in melee.js | tools/weapons/melee.py | 7,558 / 3,022 / 348 | 1024 WebP set | m-turn-butterfly-*.jpg, m-fp-butterfly.jpg, m-strip-butterfly-equip.jpg, m-strip-butterfly-inspect.jpg | three moving parts on their own pins as nodes `blade`, `handle_safe`, `handle_bite`, plus `latch`; two tang pins; skeletonised channel handles forked at the pivot | 276 KB (157 KB small). Drawn 1.25x in the hand. The handles are the heavy part (five windows and a slot each). |
| Excalibur (`excalibur`) | HERO | not started | listed in js/core/arsenal.js `MELEE` with `ready: false` | | | | | the owner's price and words; god mode (the standing brief, 2.6) | The Armory shows it as "Not available yet". |

## First-person arms (run 7 of the Mega Build)

| Model | Tier | Status | Where it is built today (file and function) | New script | Triangles (near / mid / far) | Texture | Screenshot | What it must keep | Notes |
|---|---|---|---|---|---|---|---|---|---|
| First-person arm, sleeve + cuff + glove (`fparms`) | HERO | checked in the game | assets/people/fparms.glb (the right arm; mirrored for the left), drawn by js/units/v2/fparms.js on the first-person arms of js/sim/v2/fpview.js | tools/people/fparms.py | about 9,300 an arm, one level | 512 x 1024 WebP normal + occlusion/roughness, drawn by the script on a second UV set (phone 256 x 512); colour is the uniform's, from the game | 7-blender-*.jpg, 7-holds.jpg, 7-posetest-*.jpg, 7-close-*.jpg | stands on the body's uarm / larm / hand bones (human.js `SK`); every uniform's sleeve and glove colours | 22 bones: elbow helper, two forearm twist bones, palm cup, three bones a finger, thumb with its base joint. Phone copy: tools/mobile/build.py -- --arms (the model as it is, 70 KB; maps halved). Seams, stitching and pad edges are in the normal map, not the mesh. |
