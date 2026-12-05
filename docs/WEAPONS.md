# Steel Tide: marine weapons, and the contract for their model files

Numbers, names, prices and unlocks: `js/core/arsenal.js` (the one file to edit). What the player owns and carries:
`js/core/loadout.js`. The models: `js/units/v2/guns.js`. This file is the contract between that code and the Blender
files, and says how the files are made (`tools/weapons/`, at the end). A code-built stand-in (`MODELS` and `ATTB` in
guns.js) exists for every gun and attachment; a file replaces it with no code change, one gun or one part at a time.

**Made so far:** the two rifles (`m4a1`, `aug`) and the ten rifle attachments (`holo`, `acog`, `scope3`, `vgrip`,
`agrip`, `laser`, `light`, `fhider`, `supp`, `brake`) in run 3b; the two pistols (`usp45`, `glock17`), their two
sights (`cobra`, `reflex`) and pistol-sized makes of the laser, flashlight, suppressor and muzzle brake in run 3c.
**Pistol-sized parts:** an attachment id the rifles also take keeps its id, name, stats, price and unlock in
arsenal.js; only the FILE differs: `assets/weapons/att/p_<id>.glb` (`p_laser`, `p_light`, `p_supp`, `p_brake`), which
guns.js takes when the gun is a pistol (`PISTOL_PARTS`). Nothing is a stand-in any more unless its file fails to load.

**The five clean optics (item 8 of the Mega Build, 5 Dec 2026).** `tools/weapons/sights.py` `reddot_a`, `holo_a`,
`reflex_a`, `compact2`, `compact25`, `prism4`: our own designs, no names or logos. The A of each type (Red Dot, Holographic,
Reflex: called by the type's plain name in the game) was rebuilt: a short red-dot tube 37 mm long whose bore narrows
toward the eye (the eye sees the lens through a thin rim, not down a tunnel), a holographic window 33 x 27.5 mm under a
hood thicker over the top, a small open reflex with a 2 mm frame round a curved-top window. The 2x and 2.5x Compact (a
short scope on an integrated low mount; the 2.5x is 10 mm longer and has its power painted on the saddle) and the 4x
Prism (an eight-sided prism body) are new attachments (`compact2`, `compact25`, `prism4`; rifles only). Each sits LOW:
the optical axis 36-40 mm over the rail (the irons' height). Every pane and lens has a thin TINTED EDGE (`glass_edge`,
`glass_rear_edge`, `glass_front_edge`: a ring of glass, drawn by the game's sight glass with its own blue-green tint),
the reticle plane just behind the glass. Files: 117 to 221 KB (phone copies 56 to 113 KB).

**Sight types and variants (Mega Build run 5).** The three 1x sights became three TYPES with letter VARIANTS, ten in
all: Red Dot A B C, Holo A B C D, Reflex A B C (`SIGHT_TYPES` in arsenal.js; one stat block a type). The three files
that exist keep serving the variants the old sights became: `att/holo.glb` is **Holo A**, `att/reflex.glb` is
**Reflex A**, `att/cobra.glb` is **Red Dot B** (the variant's `file` in arsenal.js names it). The other seven
(`reddot_a`, `reddot_c`, `holo_b`, `holo_c`, `holo_d`, `reflex_b`, `reflex_c`) are **code-built stand-ins** (`ATTB` in
guns.js, shaped after the housings in `SIGHT_TYPES`, each with a tinted window and a reticle plane): the next run
makes all ten as Blender models. **A new sight file:** `assets/weapons/att/<variant id>.glb` (or any name, set as the
variant's `file`), listed in `index.json`; the contract below is unchanged. Rifles take all ten plus `acog` and
`scope3`; pistols take `reflex_a`, `reflex_c` and `reddot_b` only, so only those three need to clear a pistol's
arm's-length sight line. The reticle each one draws is the game's (below, "The reticles").

**Seen in the game (run 3c, not yet released).** Both pistols at the hip and aimed through the iron sights, the cobra
and the reflex (clear windows, the reticle on the screen's centre), with every part fitted, in third person, in the
Gunsmith, and at 740 x 360 with the small copies; `guncheck.js` 76 of 76 on both nations and at phone size, the touch
check 237 of 237 with no overlaps, `gunfiles.node.mjs` 123 of 123, no console errors. Fixed there: the hands (a pistol
is held in two hands with both palms on the grip; a handguard is cradled from underneath; the firing hand sits on each
file's grip), and figures bring the sight line to the eye, so the AUG is in the shoulder and a pistol at eye level.

**Seen in the game (Beta 0.10.1).** Both rifles and the ten attachments were looked at in first person at the hip and
aimed through the irons and each sight, in third person, in the Gunsmith and at 740 x 360 with the small copies
(`&assets=m`); `guncheck.js` 76 of 76 on both nations, the touch check 237 of 237, no console errors. One fault was
found there and nowhere else: the two magnifying sights had a solid rubber plug modelled over the lens (a `cyl` where
a ring was meant), so the eye saw black. **Nothing may lie between `ap_eye` and a sight's `reticle` plane**: model
eyepieces and ocular rings as rings (`lathe` with both caps off), and look through every new sight in the game, since
Blender's picture cannot show it. (The hands and the AUG's low hold, rough in 0.10.1, were put right in run 3c.)
To go back to the stand-ins in one step, make `assets/weapons/index.json` `{ "guns": [], "att": [] }`.

**Draw cost (run 3c).** A figure's gun at the mid and far levels is one mesh (below, "One mesh for a figure's gun").
Measured on the build PC at 1024 x 768, Ultra, with 24 marines standing 18 to 120 m away, each with a fitted rifle
(2 at the near level, 18 mid, 3 far), parts apart against welded in the same scene: 107 gun meshes against 32, 1,087
draw calls against 1,005, 5.06 ms a frame against 4.98 ms. With no marine in view (the plain carrier spawn) a frame
is 2.5 ms and 330 draw calls either way. The same crowd with no guns drawn at all takes 4.1 ms: the guns cost about
0.8 ms, mostly their triangles (a fitted rifle at the mid level is about 6,000, drawn twice with its shadow), and the
figures the rest. If phones struggle, drawing the far-level gun at the figure's mid level is the next thing to try.

## Where files go, and how the game finds them

| What | File | Listed in |
|---|---|---|
| A gun | `assets/weapons/<gun id>.glb` (`m4a1`, `aug`, `usp45`, `glock17`, `mp5`, `mpx`, later `tec9`, ...) | `"guns"` in `assets/weapons/index.json` |
| An attachment | `assets/weapons/att/<attachment id>.glb` (`holo`, `acog`, `scope3`, `cobra`, `reflex`, `vgrip`, `agrip`, `laser`, `light`, `fhider`, `supp`, `brake`, later `bipod`, ...) | `"att"` in the same file |
| The pistol-sized make of an attachment the rifles also take | `assets/weapons/att/p_<attachment id>.glb` (`p_laser`, `p_light`, `p_supp`, `p_brake`) | `"att"`, under its file id (`"p_laser"`) |

`assets/weapons/index.json` is `{ "guns": ["m4a1"], "att": ["holo"] }`. The game asks only for files the list names
(no request, and no console error, for a model that does not exist yet). **Nothing is fetched at game start** (the
battle behind the title screen builds marines too: their guns only note what they would like). The files are asked
for at the first real need, `guns.need()`: the player is a marine (fpview.js), the unit screen or the Armory shows a
marine or the Gunsmith's bench (menus.js `showroomSet`), or a marine is drawn at its near or mid level once the
player has deployed in any unit (`guns.live`; human.js `animateSoldier`). Then the list is fetched, then the files of
the guns and parts actually built. Until a file is here the stand-in is drawn, and it stays if the file fails.
Files asked for together arrive as one change of `guns.version`: the first-person view, every figure holding a gun
(`ARMED` in human.js) and the Gunsmith's bench rebuild once (`guns.onLoad`). `guns.preload([gun ids], [part ids])` asks
ahead of need; `await guns.ready` waits for whatever is on its way. Ids are the `id` fields in arsenal.js: never the
display name, so renaming a gun for the player does not rename a file. Draco-compressed `.glb` with WebP textures,
like the cosmetics. A mixed state is fine: a file gun with stand-in attachments, or the other way round. To switch
every file off, empty the two lists.

Phones and Fast Graphics (`assetTier()` in js/gfx/perf.js) take `assets/weapons/m/<id>.glb` and
`assets/weapons/m/att/<id>.glb`: the same files with half-size textures and every detail level kept, cut by
`tools/mobile/build.py` (run `blender -b --python tools/mobile/build.py -- --weapons` after any weapon script).

## Axes, scale, origin (the same for guns and attachments)

- Metres, real size. **Barrel along -Z** (the muzzle is at negative Z), **+Y up**, **+X to the shooter's right**.
  (Blender: model with the barrel along +Y and Z up, export with "+Y up": Blender's +Y becomes glTF -Z.)
- **A gun's origin is the top of the pistol grip**, where the web of the firing hand sits: on the centre line (X = 0),
  at the back of the grip, level with the underside of the receiver or slide. The right hand is placed from it.
  (As built, all four files have the origin over the FRONT strap of the grip, as the stand-ins do: the back strap,
  where the web of the hand sits, is 45 to 60 mm behind it. The hand is placed by `wristR` in `MODELS`, so this is
  only a matter of where the numbers are measured from; keep a new gun the same way.)
- **An attachment's origin is its mounting point**: the middle of the underside of a sight's clamp (it sits on the top
  rail), the middle of the top of an under-barrel part's clamp (it hangs below the rail), the rear face of a muzzle
  device on the bore line (it screws on forward, toward -Z).
- All transforms applied (scale 1, no rotation) on every mesh. No armature, no animation: the game moves the parts.
- No brand names, logos, serial numbers, proof marks or trademarked text anywhere, in geometry or in a texture.

## Nodes in a gun file

Empties (or any node) by exact name. The game reads their world position; a pistol's `ap_sight`, `ap_under` and
`ap_muzzle` may carry a uniform scale, which sizes the attachment fitted there. (The two pistol files carry none:
their parts are real-size files of their own. A stand-in part on a pistol is built at 0.72 unless the node says
otherwise.)

| Node | Where | Used for |
|---|---|---|
| `ap_sight` | top of the rail where an optic's clamp sits | sights |
| `ap_under` | underside of the handguard or dust-cover rail | grips, laser, flashlight, bipod |
| `ap_muzzle` | the muzzle crown, on the bore line | flash hider, suppressor, brake; the muzzle flash and the round start here (moved forward by the device) |
| `ap_mag` | where the magazine sits in the well | the reload: the left hand goes here |
| `ap_grip_r` | the right wrist when holding the pistol grip (no rotation: the files keep every node unturned) | read by guns.js as the gun's `wristR` when the node carries the extra `grip: 1` (hands run 3: M4A1, AUG, MP5, MPX, TEC-9, USP, Glock, MAC-11; written by the scripts' NODES and, without a rebuild, by `tools/weapons/gripnodes.node.mjs`). Still typed: the hand's turn on a long gun's grip (fpview `QGRIP_R`) and `GRIP_IN` (3 cm onto the grip), the pistols' hand turns (`hand`) and left wrists (`wristL`); `ap_grip_l` was already read as the support hand's hold |
| `ap_grip_l` | the point the left palm presses on (handguard, or the bottom of a pistol's grip) | the left hand of a long gun, unless a grip is fitted (a pistol's two wrists are `wristR` and `wristL` in `MODELS`: the node is there for the record) |
| `ap_eject` | the ejection port | spent cases |
| `ap_eye` | **the sight line**: where the eye is when aiming over the iron sights, on the line from the rear sight to the front sight tip | aiming without an optic |
| `ap_stockin` | (guns with `stock_lod<n>` only) NOT a place on the gun: its position is the MOVE the stock makes when it is pushed in | the stock slot's `collapsed` |

Meshes and parts:

- `<id>_lod0`, `<id>_lod1`, `<id>_lod2`: first person and close up, third person, far away. A file without `_lod`
  names is used whole at every distance; a missing level is drawn from the nearest one there is.
- `mag_lod0`, `mag_lod1`, `mag_lod2`: the magazine as its own object at each level, so it can come out in a reload
  (one object named exactly `mag` is used at every level). Its vertices are in the gun's frame: no offset of its own.
- `irons_lod0`, `irons_lod1` (or one `irons`): the parts that fold down or come off when an optic is fitted (the
  flip-up sights, a carrying handle, a fixed front sight that would stand in a scope's picture). Left out whenever the
  sight slot holds something, and at the far level.
- `stock_lod0`, `stock_lod1`, `stock_lod2` (the submachine guns: `mp5`, `mpx`): a stock that MOVES, as its own object
  at each level, modelled drawn out. With `collapsed` in the gun's stock slot the game moves it by the position of the
  `ap_stockin` node (0, 0, -0.15: 15 cm toward the muzzle), so its rods must be free to slide along the receiver and
  nothing of the body may stand in their way. A gun without these names has no moving stock. In tools/weapons/gunkit.py
  the parts go in with `gk.add(part, 'stock')`. (The MP5's hooded front sight is part of the gun and stays under an
  optic, low in the window; its drum rear sight is the `irons`.)
- `stock_lod0..2` on the MAC-11 (`mac11`) is a stock that is FITTED OR NOT: the wire stock, modelled drawn out, with
  no `ap_stockin`. The game draws it only when the gun's stock slot holds `wirestock` (guns.js `MODELS.mac11.stockOn`,
  `STOCK_ON`); the default is no stock, and then nothing is drawn. Nothing of the body may depend on it.
- The machine pistols (`tec9`, `mac11`) are sidearms and use a PISTOL's frame: the origin over the front strap of the
  grip, level with the underside of the lower above the trigger; `ap_eye` 0.4 m behind it on the sight line (arm's
  length); `ap_sight` a flat on top (the TEC-9's saddle on its tube, the MAC-11's rail behind the knob); `ap_under` a
  short rail (under the TEC-9's shroud, under the front of the MAC-11's lower) for the pistol-sized laser and
  flashlight; `ap_muzzle` the crown (the MAC-11's threaded stub takes `p_brake` and its own suppressor
  `att/mac11_supp.glb`: guns.js `GUN_PARTS`; the TEC-9 takes no muzzle part). Both carry `cock_lod0/1` (the TEC-9's
  knob on the left of the tube, the MAC-11's on top) and `bolt_lod0/1`. Their iron sights, front and rear, are the
  `irons`.
- `cock_lod0/1` (the MP5's cocking handle), `charge_lod0/1` (the MPX's charging handle), `bolt_lod0/1` (the MPX's bolt in
  its ejection port): small parts as objects of their own, near and mid levels only (`OWN_PARTS` in guns.js; in the gun
  kit `gk.add(part, 'cock' | 'charge' | 'bolt')`). They are drawn where they are modelled and handed out as
  `userData.parts` (first person and near figures; welded in at the mid level of a figure, gone at the far one).
  NOTHING MOVES THEM YET: in first person the M4A1 moves only its magazine (out and in during a reload, js/sim/v2/fpview.js),
  nothing when it fires, and the submachine guns do the same. The parts are there for a firing or cocking animation later.
- `hider_lod0`, `hider_lod1`, `hider_lod2` (the M4A1 since item 7): a FIXED flash hider (the A2 birdcage) over the
  bare threads, as its own object at each level. Drawn only while the muzzle slot is empty: a fitted muzzle device takes
  its place on the threads (guns.js `assemble`, welded in at the mid and far levels of a figure the same way). It changes
  no point: `ap_muzzle` stays the crown under it, and the flash (drawn 6 cm ahead of the crown, fpview) and the first
  tracer streak already start just ahead of its 45 mm. In the gun kit `gk.add(part, 'hider')`.
- One material, one texture set (base colour, normal, occlusion-roughness-metal) for all of it.
- The muzzle is bare (on the M4A1, under its A2 `hider` part): threads under a thread protector 17 mm across and about 15 mm long, its front face at `ap_muzzle`.
  Muzzle devices are built with a rear collar that reaches back over it (below). A pistol's protector is smaller
  (16.4 mm across on the USP .45, 15 mm on the Glock 17, 12 mm long) and the pistol-sized devices' collars fit it.
- A pistol's fixed sights: the rear notch is the `irons` (an optic takes its place: `ap_sight` is where it stood);
  the front blade is part of the gun and stays, low in the window of a fitted sight. `ap_eye` is 0.4 m behind the
  origin, on the sight line: arm's length. A sight fitted to a pistol keeps the eye at that distance.

## Nodes in an attachment file

| Node | In | Meaning |
|---|---|---|
| `ap_eye` | sights | where the eye sits when aiming through it: on the optical axis, behind the rear lens or window. The stand-ins use 15 cm behind the mount for 1x windows and 5 to 6 cm behind the rear lens for the 1.5x and 3x |
| `reticle` | sights | **the reticle plane**: a flat mesh facing +Z (toward the eye), filling the window (1x sights) or the rear lens (magnifying sights), with UVs 0 to 1 across it and the optical axis at the UV centre. The game replaces its material with the reticle shader in first person and hides it otherwise. Add the custom property `mask = 1` on a magnifying sight: that lens is then drawn first and hides the gun parts behind it, so the eye sees the world through the scope and not the inside of the tube |
| `ap_emit` | laser, flashlight | where the beam leaves, on the lens. On a flashlight the custom property `lamp` = the radius of the lit lens, metres |
| `ap_muzzle` | muzzle devices | the new muzzle: the front face on the bore line |
| `ap_grip_l` | vertical and angled grips | where the left hand holds: the same kind of point as a gun's `ap_grip_l` (the middle of what the palm wraps, about 25 mm inside the surface it presses on) |
| `<id>_lod0`, `<id>_lod1` | all | two detail levels (none far away: attachments are left off at the third level) |
| any other mesh (`glass`, `glass_front`, `glass_rear`) | sights | drawn at both levels: a 1x window's pane, a scope's coated lenses. A name starting `glass` gets the game's sight-glass material (below); its own colour and alpha are the tint. A scope's rear glass lies just IN FRONT of the `reticle` plane (never between it and the eye) |

Glass that the reticle shows through (a 1x window) must not write depth or be opaque: leave the window to the
`reticle` plane and give any front glass a thin transparent material. Illuminated parts are the game's (the shader
colours them from the loadout); do not bake a red dot into a texture. A magnifying sight carries an opaque dark lens
just in front of its `reticle` plane (seen from outside, where the plane is not drawn) and one in the objective.
A muzzle device's origin is the gun's muzzle crown; its rear collar (at least 10.5 mm in radius) reaches 15 mm back
(+Z) over the thread protector, so the device looks screwed on in its place.

## What each sight has to look like

- Iron sights: the gun's own. Both rifle files carry flip-up sights on the top rail (a rear aperture between two
  wings, a front post between two ears; the sight line is 36 mm above the rail and `ap_eye` is 9 cm behind the
  aperture). The M4A1 stand-in uses a carrying handle and a fixed front post; the pistols a notch and post.
- **Holo A** (`holo.glb`, the old 1x holographic): boxy body, protective hood over a rectangular window (38 x 32 mm),
  side buttons, a two-screw rail clamp, battery cap. The housing behind the window is kept low and narrow and the eye
  sits 11.5 cm behind the mount point, so the window takes about a quarter of the aimed view's height and the sight
  frames the view instead of filling it. (The owner's words for it: boxy hooded housing with four corner screws.)
- **1.5x ACOG**: compact prism sight with a light-gathering fibre along the top and two thumbscrews. The lens takes
  about 45% of the aimed view's height.
- **3x telescopic** (`scope3.glb`, rebuilt in Mega Build run 6 by `tools/weapons/sights.py`; any later magnified
  scope can use the same file): a variable-power riflescope 33 cm long: a one-inch tube, a large objective bell, two
  ring mounts each on its own rail clamp (hex nut, two cap bolts a side), an elevation turret on top and a windage
  turret on the right with numbered scales (ticks and the digits 0 to 9, paint-filled, baked into the texture), a
  wider parallax / illumination knob on the left with a battery cap, a knurled power ring with a fin and the numbers
  3 to 9 in front of the ocular, a rubber eyepiece, coated glass at both ends (`glass_front`, `glass_rear`). Matte
  black, lightly worn. No maker's marks. The lens takes about 50% of the aimed view's height; the eye is 8 cm behind
  it. **Aimed:** the rubber eyepiece frames the picture, the lens darkens to a ring at its edge, and a **scope
  shadow** (a dark crescent) closes in from one side whenever the eye is off the axis: while the gun is still coming
  up, trailing a fast look, kicking, on a step or a landing, and very slightly with the breath (`scopeEye` in guns.js,
  set by fpview.js; the reticle shader's `uEye`). The reticle stays on the middle of the screen throughout. The zoom
  of a magnifying sight eases in and out (player.js). With the eye dead centre the eyepiece hides the tube behind it,
  as a real one does: the power ring and turrets show while the gun comes up and at the hip.
- **Sight glass** (run 6): every mesh of a sight file named `glass*` is drawn with `sightGlass()` in guns.js instead
  of the file's material: see-through, the file's tint and alpha (capped at 0.6), no depth written, drawn before the
  reticle; a thin coating shows blue looking straight in and turns amber toward a grazing angle, and the sky reflects
  off it (the reflection is left out on phones and Fast Graphics). One standard material a pane: no extra pass.
- **The pistol red dots** (run 6; `p_reflex_a.glb`, `p_reflex_c.glb`, `p_reddot_b.glb`, by `pistol_dot` in
  `tools/weapons/sights.py`): on a pistol, Reflex A, Reflex C and Red Dot B are each a miniature of their own
  (`PISTOL_PARTS` in guns.js), 25 mm wide and 29 mm high, sitting FLUSH on the slide where the rear sight stood, on a
  2 mm mounting plate. A hood, thick over the top and raked back at the front, round a real pane of glass (`glass`);
  the emitter in a low block behind the window; slotted elevation and windage screws; a battery cap (in the deck, in
  a tube along the right side, or in the right wall); a brightness button on the left. Reflex A: a curved-top window.
  Reflex C: a square window. Red Dot B: a round window. The window takes 5 to 6% of the aimed view's height: the
  housing frames the view and the eye looks through the glass. (A rifle's sights are files of their own.)
- **The rifle sights rebuilt** (run 6: all ten; `tools/weapons/sights.py`; one file a variant, named by its id; each
  with a real `glass` pane or lens, a housing with bevelled edges, a rail clamp with slotted cross-bolts):
  **Holo A** `holo_a.glb`: a boxy hooded housing, a rounded window 38 x 32 mm, four cross-head screws in the corners
  of the rear face under it, a battery cap on the left, two buttons, two adjusters, a low electronics box behind.
  **Reflex A** `reflex_a.glb`: the low-profile open housing with a curved-top window (the pistol miniature's plan at
  1.35 times the size) on a short clamp. **Red Dot B** `reddot_b.glb`: a round window (29 mm) on a tall box mount with
  two battery doors in its rear face and a knob on its right. **Red Dot A** `reddot_a.glb`: a short round tube the
  eye looks through, a battery box with a slotted cap on its right side, a knurled cap on top. **Red Dot C**
  `reddot_c.glb`: a longer tube in two ring mounts, knurled turrets on top and on the right, a big illumination dial
  with a pointer and scale low on the left. The old `holo`, `reflex` and `cobra` files are gone (`OWN_FILES` in
  guns.js sends Holo A, Reflex A and Red Dot B to their own files; their arsenal entries are unchanged).
  **Holo B** `holo_b.glb`: a rounder window over a rear face with a minus and a plus button (paint-filled signs) and four small screws. **Holo C** `holo_c.glb`: a wide, low armoured housing (window 52 x 30 mm), slanted wings with an angular button on each side. **Holo D** `holo_d.glb`: a tall hooded window on a narrow riser, the battery across the back. **Reflex B** `reflex_b.glb`: a round window in a ring, a box on its left with a slotted screw, a small post at the back of the rail. **Reflex C** `reflex_c.glb`: the small boxy housing with the battery in a tube along its right side. No stand-in is drawn any more unless a file fails. **The ACOG** `acog.glb` is rebuilt on the same kit: the moulded prism body with ribs, a hooded objective and a rubber ocular ring with coated glass (`glass_front`, `glass_rear`), the fibre along the top under two bands, two knurled thumbscrews, knurled adjuster caps; lens and eye relief as before.
- (`tools/tests/gunfiles.node.mjs` prints the share of the view each sight takes and fails outside 20 to 40% for a
  Holo's window, 10 to 40% for the smaller windows of a Red Dot or a Reflex on a rifle, 30 to 60% for a lens.)
- **Red Dot B** (`cobra.glb`, the old 1x cobra; rifles and pistols): open sight, one tall rectangular window
  (30 x 27 mm) in a frame braced by two side plates, on a squat body with a battery cap and two buttons. (The owner's
  words for the model to come: round window on a tall box mount.)
- **Reflex A** (`reflex.glb`, the old 1x reflex; rifles and pistols): micro sight, a low body and a small rounded hood
  over a 22 x 17 mm window. (The owner's words: low-profile open housing with a curved-top window.)
- Both are built so that everything behind the window stays under the line from the eye to the window's lower edge,
  at a rifle's eye relief and at a pistol's arm's length. On a pistol the window takes 5 to 9% of the aimed view's
  height (the file check wants 4 to 15% there): small, and right for a sight at arm's length.
- **Modelled in run 6** (see "The rifle sights rebuilt" below; the owner's words for each): **Red Dot A** round tube with a side battery box; **Red Dot
  C** tube with top and side turrets and a big illumination dial; **Holo B** housing with minus / plus brightness
  buttons below the window; **Holo C** wide armoured housing with angular side buttons; **Holo D** tall hooded housing
  on a riser; **Reflex B** round window with a side box and a rear rail post; **Reflex C** small boxy housing with a
  side battery (pistols too). A tube sight is a real tube: the eye looks through it (`Parts.tube` in guns.js builds the
  stand-ins' bore; in Blender, a `lathe` with both caps off).

## The reticles (the game's, not the files')

One shader on the sight's `reticle` plane, no textures (`RF` in guns.js). Which shape a sight draws is its `reticle`
in arsenal.js (`RETICLE_SHAPES`); nothing about it is in a model file.

| Sight | Reticle | Lit / etched |
|---|---|---|
| Red Dot (A) | single dot | all lit |
| Red Dot B | segmented ring with a chevron | all lit |
| Red Dot C | single (finer) dot | all lit |
| Holographic (A) | thin circle with a centre dot | all lit |
| Holographic B | small ring of four arcs with a chevron | all lit |
| Holographic C | dashed level line with a centre dot | all lit |
| Holographic D | ring with a cross-hair and a centre dot | all lit |
| Reflex (A) | single dot, a touch bigger than the Red Dot's | all lit |
| Reflex B | chevron, a short post below it, two side bars | all lit |
| Reflex C | open triangle with a dot | all lit |
| 1.5x ACOG | segmented ring round a chevron, over a range ladder and two side lines | ring and chevron lit; stadia etched |
| 2x Compact | fine cross-hair open at the middle, thicker at its outer ends; a dot in a thin circle | lines etched; dot and circle lit |
| 2.5x Compact | the 2x's, with three holdover bars below the circle | lines etched; dot and circle lit |
| 4x Prism | a chevron (its tip the point of aim) over a fine cross-hair and a range ladder below | lines etched; chevron lit |
| 3x telescopic (later the 4x and the 6x / 12x) | thick outer posts thinning toward the middle, a fine centre cross-hair, mil hash marks, holdover bars below the centre; a centre dot, two curved arcs and a segmented outer ring | lines etched; dot, arcs and ring lit |

- **Etched** lines are black whatever the colour. **Lit** parts take the loadout's reticle colour and glow softly; in
  the shader they are a term of their own (`emis`, strength `aL`, brightness `uGain`) laid over everything dark, so a
  night-vision pass (not built) can keep exactly that term.
- **Colours** (`RETICLES` in arsenal.js): solid; a gradient that runs ACROSS the lit parts, the first colour at the
  top and the second at the bottom (along Holo C's line: left to right), so both show on every shape; `bands` (Candy
  Cane, an exclusive that is not for sale) repeats the two colours on a slant; Prismatic recolours the same lines and
  dot only, one hue drifting slowly through the rainbow with a little spread across the shape, never flashing, never a
  filled disc; No Reticle lights nothing and a scope's etched lines stay.
- **Thin and small** (item 8 of the Mega Build, 5 Dec 2026; before it the dot was a filled disc about 13 pixels across at
  1080p, the triangle was filled, rings reached 36 pixels from the middle and lines at least two pixels, and on a
  phone's small canvas the rings closed up into solid blobs: with Prismatic, a rainbow disc over the target). The sizes
  are `RETICLE_SIZE` in arsenal.js: a dot about 3 pixels across (1-2 minutes of angle is under a pixel on any screen,
  so the pixel floor sets it), lines about a pixel wide, rings 12 to 24 pixels from the middle at 1920 x 1080, a glow
  of at most 3 pixels, never a filled shape. On a coarse canvas (a phone) a collimated shape is drawn up to 2.2 times
  larger in angle so a ring stays a ring. Brightness follows the background a little (`reticleAdapt`, set in
  fpview.js: 0.8 over dark water, indoors and at night, 1 over a bright sky); a lit part is at most 1.0 and not tone
  mapped, far under the bloom threshold (6.5), so it never blooms.
- The ten non-magnifying shapes are collimated (drawn by the direction the eye looks along, from the sight's own
  axis), so they stay on the point of aim wherever the eye is; they must fit the smallest window they are seen
  through (a pistol's Reflex window is about 0.02 of a radian from its middle to its edge at arm's length). The two
  lens shapes are in the lens's own UVs, the eye on its axis.
- **Cost:** measured aimed through each sight on the build PC (1366 x 1256, Ultra). Before the rebuild, looking along
  the deck: iron sights 1.62 ms a frame, the old holographic 1.62, ACOG 1.61, 3x 1.59, the pistol's two sights 1.66
  and 1.67. After it, the same view: 1.63 to 1.70 for the sights measured; looking out to sea: iron sights 1.72, the
  twelve rifle sights 1.67 to 1.76, the pistol's three 1.78 to 1.82. A sight costs the same as iron sights in the same
  view: the reticle is a few thousand pixels of one shader. `tools/tests/sightshots.js` `frame(sight)` measures it again.
- **Checks:** `guncheck.js` `await reticles()` (any devtest page) draws every shape in every colour with the game's
  renderer and reads the pixels (each lights at least a small dot's pixels and at most 5% of its close-up: never a
  filled shape); `await run()` aims through every sight and finds its reticle on the middle of the
  screen. **The Gunsmith's picture** of a reticle colour is the same material, drawn large through the sight's housing
  over sky and sea (`js/ui/retpreview.js`).

## Size budgets (PROPOSED, in line with docs/MODELS.md "HERO first-person rifle")

| Part | lod0 | lod1 | lod2 | Textures | File |
|---|---|---|---|---|---|
| Rifle, SMG, LMG, DMR | 30,000 triangles | 5,000 | 1,000 | 3 x 2048 (base, normal, AO-rough-metal) | 1.5 MB |
| Pistol, machine pistol | 12,000 | 2,500 | 400 | 3 x 1024 | 500 KB |
| Sniper rifle | 40,000 | 6,000 | 1,200 | 3 x 2048 | 2 MB |
| Sight | 6,000 | 1,500 | none | 3 x 1024, or a shared attachment atlas 3 x 2048 | 300 KB |
| Grip, laser, flashlight, muzzle device, bipod | 3,000 | 800 | none | the shared attachment atlas | 150 KB |

Mobile copies go through `tools/mobile/build.py -- --weapons`: textures halved, every detail level kept (unlike the
people and cosmetics files, which lose `_lod0`: the one first-person gun is drawn from the near level on a phone too,
and the geometry is a small part of the file). `guns.js` picks the tier with `assetTier()`.

As built in runs 3b and 3c (`node tools/tests/gunfiles.node.mjs --table`; triangles of the gun body, then with
magazine and iron sights in brackets):

| File | near | mid | far | Textures | File | Small copy (m/) |
|---|---|---|---|---|---|---|
| `m4a1` (item 7, with the A2 `hider` in the brackets) | 16,560 (19,276) | 6,624 (7,706) | 1,500 (1,860) | 3 x 2048 | 1,343 KB | 3 x 1024, 659 KB |
| `aug` | 5,448 (6,536) | 2,178 (2,612) | 1,500 (1,540) | 3 x 2048 | 862 KB | 3 x 1024, 382 KB |
| `mp5` (with its stock and small parts too; item 7) | 7,202 (9,048) | 2,880 (3,614) | 1,500 (1,702) | 3 x 2048 | 1,028 KB | 3 x 1024, 463 KB |
| `mpx` (with its stock and small parts too) | 5,628 (7,802) | 2,250 (3,116) | 1,500 (1,760) | 3 x 2048 | 933 KB | 3 x 1024, 435 KB |
| the ten 1x sights (run 6: `holo_a` to `holo_d`, `reflex_a` to `reflex_c`, `reddot_a` to `reddot_c`) | 1,326 to 3,678 | 596 to 1,654 | | 3 x 1024 | 105 to 264 KB | 3 x 512, 52 to 131 KB |
| a pistol's three (`p_reflex_a`, `p_reflex_c`, `p_reddot_b`) | 1,034 to 1,088 | 464 to 488 | | 3 x 512 | 52 to 55 KB | 3 x 256, 31 to 33 KB |
| `acog` (run 6) | 3,100 | 1,394 | | 3 x 1024 | 217 KB | 3 x 512, 108 KB |
| `scope3` (run 6: the riflescope) | 7,526 | 2,557 | | 3 x 1024 | 327 KB | 3 x 512, 172 KB |
| `vgrip` | 548 | 246 | | 3 x 512 | 52 KB | 3 x 256, 23 KB |
| `agrip` | 412 | 184 | | 3 x 512 | 64 KB | 3 x 256, 22 KB |
| `laser` | 952 | 428 | | 3 x 512 | 53 KB | 3 x 256, 29 KB |
| `light` | 1,388 | 623 | | 3 x 512 | 61 KB | 3 x 256, 36 KB |
| `fhider` | 908 | 408 | | 3 x 512 | 56 KB | 3 x 256, 29 KB |
| `supp` | 1,248 | 560 | | 3 x 512 | 52 KB | 3 x 256, 30 KB |
| `brake` | 808 | 362 | | 3 x 512 | 35 KB | 3 x 256, 19 KB |
| `usp45` | 6,268 (6,668) | 1,880 (1,998) | 400 (452) | 3 x 1024 | 297 KB | 3 x 512, 149 KB |
| `glock17` | 5,242 (5,598) | 1,572 (1,678) | 400 (452) | 3 x 1024 | 268 KB | 3 x 512, 129 KB |
| `cobra` | 1,092 | 490 | | 3 x 1024 | 136 KB | 3 x 512, 62 KB |
| `reflex` | 988 | 444 | | 3 x 1024 | 98 KB | 3 x 512, 47 KB |
| `p_laser` | 1,068 | 480 | | 3 x 512 | 62 KB | 3 x 256, 35 KB |
| `p_light` | 1,196 | 538 | | 3 x 512 | 67 KB | 3 x 256, 38 KB |
| `p_supp` | 1,248 | 560 | | 3 x 512 | 56 KB | 3 x 256, 31 KB |
| `p_brake` | 1,948 | 876 | | 3 x 512 | 65 KB | 3 x 256, 37 KB |

The twelve of run 3b: 2.81 MB, and 1.33 MB for the small copies. The eight of run 3c: 1.02 MB, and 0.52 MB for the
small copies. All twenty: 3.85 MB and 1.85 MB. A battle asks only for what is carried: one side's rifle is
about 1 MB, its pistol 0.3 MB, a sight 0.1 to 0.21 MB. Each attachment has its own small texture set (not a shared atlas), so a part
that is not fitted costs nothing.

## Recoil (run 6B; numbers in `js/core/arsenal.js` RECOIL_RULES / RECOIL, all placeholders)

Nothing in a gun FILE is needed for recoil: the kick in the hands moves the whole gun (`back`, `rise`, `twist` in
`RECOIL`), from its grip, and the view's climb, drift pattern, recovery, first-shot accuracy and shake are numbers in the
config (see CLAUDE.md, Marine weapons). A new gun gets a `RECOIL` row of its own (else `RECOIL_DEFAULT`); its pattern
`side` is its own, never copied from another game's.

## How a gun is put together (guns.js `buildGun`)

`buildGun(id, fit, { lod, fp, ret })` returns a Group in the frame above with `userData`: `butt`, `muzzle`, `eject`,
`wristR`, `wristL`, `mag` and `magPos`, `rl` (the left hand's path through a reload), `eye` (where the eye goes when
aiming: the fitted sight's `ap_eye`, else the gun's), `zoom`, `hip` (where the gun sits in first person), `emit`, `beam`
(the laser), `lamp` (the flashlight's lit lens), `reticle`. The third-person figure (`human.js`: `opts.gun`,
`setFigureGun`, `figureLamp`), the first-person view (`js/sim/v2/fpview.js`) and the Gunsmith's bench
(`js/ui/menus.js` `showroomSet`) all call it. Figures that carry a rifle and are given no `gun` hold their nation's
default rifle.

Numbers that live with the stand-in and move into the file's nodes: the attach points, `eye`, `butt` (the point that
sits in the shoulder; for a pistol a point half a metre behind it, so the arms are held out), `hip`, the left hand's
hold. `hip` and `butt` have no node: they stay in `MODELS` in guns.js (add an entry for every new gun, even when its
model is a file).

**The hold (`MODELS` in guns.js; all of it can be tried live on a gun's `userData` in the first-person scene).**
- `wristR`: the firing hand's wrist. `file: { ... }` in a gun's entry holds the numbers used while its FILE is drawn
  (`wristR`, `wristL`, `hip`, `butt`, `cradle`, `back`); the entry's own are the stand-in's, so the fallback still fits.
- A long gun's left hand presses on the file's `ap_grip_l` (or on a fitted grip's). `cradle` (radians) turns that hold
  about the barrel so the palm comes up from underneath a handguard or an angled grip; a vertical grip is taken from
  the side (no turn). `back` (metres): with a laser or flashlight hung where the hand would hold, the hand moves that
  far back behind it.
- A pistol is held in two hands: `hand: { r, l, thumb }` gives both hands' turn in the gun's frame (they lie along
  the barrel, tipped down by the grip's rake) and the thumbs' turn, `wristR` / `wristL` both wrists, `armsZ` where the
  shoulders are in first person. `human.js` reads them as `userData.handR`, `handL`, `thumb` (`solve`, `holdRifle`).
  (Wrist run, 4 Dec 2026: every pistol's `armsZ` is 0.28 and its `hand.l` turned, so neither wrist is bent past its range.)
- `palmTurn: [x, y, z]` (radians, applied z, y, x in the gun's frame; a long gun's MODELS entry or its `file`): the support hand
  on the handguard turned about the middle of its own palm, so its wrist stays inside the WRIST range (js/sim/v2/handposes.js)
  hip and aimed: the M4A1, MP5 and MPX [0.3, 0.25, 0.3], the AUG [0.3, 0, 0.6] (wrist run). Not used with a vertical grip.
- **Aiming in third person, the sight comes to the eye:** `human.js` lifts the gun until `userData.sight` (the gun's
  or the fitted sight's `ap_eye`) is level with the figure's right eye (pose key `eye`, set by `aimUpper`): a long
  gun's butt rides higher in the shoulder whatever the height of its sights, a pistol comes up to eye level.

**One mesh for a figure's gun.** For a figure (never the player's first-person gun) at the mid and far levels,
`assemble` welds the file's body, magazine, iron sights and fitted parts into ONE geometry (`mergedGeometry`, kept per
gun + fit + level) drawn with the stand-ins' vertex-colour material: each vertex takes the colour its file's texture
has there, so no texture is bound and every merged gun shares one material. The magazine stays in the gun through a
reload seen from that far; at the near level it is its own mesh and comes out. `guns.setMerge(false)` puts every part
back as its own mesh (for measuring, see "Draw cost" above).

## To look

- In a battle as a marine on a `?devtest` page with the passcode lock open: `dev.gun({ sight: 'holo_a', under: 'laser',
  muzzle: 'supp' }, { sight: 'reflex_a' }, 'ocean')` fits the main gun and the sidearm for this battle (the save is not
  touched), `dev.aim(true)` brings the sight up, `dev.uishot(name, dir, 2, true)` saves the frame with the
  first-person gun in it. Without the lock: `tools/tests/sightshots.js` (`aimed(sight, colour, name)`, `sheet`,
  `grounds`, `icons`).
- Third person: `dev.lineup([{ nation: 'extro', role: 'marine', state: 'aim', gun: { id: 'm4a1', fit: { sight:
  'scope3' } } }, ...], name, dir)`.
- The Gunsmith (main menu, Armory, Gunsmith tab): every gun and attachment, turned by drag.
- Checks: `node tools/tests/guncheck.node.mjs` (config), `guncheck.js` `await run()` in a marine battle (everything),
  `node tools/tests/gunfiles.node.mjs --table` (the files against this contract, guns.js building every fit from
  them, how much of the aimed view each sight takes, and a table of triangles, texture sizes and bytes).

## How the files are made (tools/weapons/, Blender 5.1)

Everything is modelled and textured by script: no downloaded model, texture or HDRI, no hand-made `.blend`. Run from
the repo folder (Blender 5.1; the scripts use `tools/cosmetics/kit.py` for materials, UVs, baking and detail levels):

    blender -b --python tools/weapons/m4a1.py                       -> assets/weapons/m4a1.glb
    blender -b --python tools/weapons/aug.py                        -> assets/weapons/aug.glb
    blender -b --python tools/weapons/usp45.py                      -> assets/weapons/usp45.glb
    blender -b --python tools/weapons/glock17.py                    -> assets/weapons/glock17.glb
    blender -b --python tools/weapons/attachments.py [-- holo acog] -> assets/weapons/att/<id>.glb (no ids: all sixteen,
                                                                       the pistol-sized ones as p_laser, p_light, p_supp, p_brake)
    blender -b --python tools/mobile/build.py -- --weapons          -> assets/weapons/m/ (the small copies)
    node tools/tests/gunfiles.node.mjs --table                      the contract check and the size table
    blender -b --python tools/weapons/fitcheck.py -- <folder>       pictures of each rifle fitted and aimed

Options after `--`: `--probe` (geometry and unbaked materials only: two quick pictures, nothing written),
`--preview <folder>` (where the pictures go; default the system's temporary folder), `--tex <pixels>`, `--fast`
(a quick, noisy bake). A rifle takes about a minute and a half, a pistol a minute, an attachment 20 to 40 seconds.
(`fitcheck.py` knows the two rifles only: the pistols were checked in the game.)

- **`gunkit.py`** is the library. Parts are authored in the game's frame (this file's axes), mostly as outlines:
  `side(name, [(f, y), ...], width)` is a side outline made thick (f = metres FORWARD of the origin, so a drawing
  with the muzzle to the right reads straight off), `extrude` the same in any plane, `lathe` / `cyl` turned parts
  along any axis (a profile may come back inside itself for a bore), `loft` a moulded shell from rounded sections,
  `rail` a slotted rail at the real 10 mm pitch on any side of an axis, `box`, `band` (a strip along a path: trigger
  guards), `cut` (a boolean, done before the bevel). `add(part, 'body' | 'mag' | 'irons', small=True)` gives the
  part its bevel and files it; `small` parts are dropped from the far level.
- **For pistols** (run 3c): `shell` a moulded grip from level rounded sections going down the grip (front strap, back
  strap, half width), `paint` gives some of a part's faces another material (stippled side panels, checkered straps:
  the grip texture is in the normal map, `studs` and `checker`), `prebevel` puts a part's bevel on early so later
  cuts stay crisp (slide serrations are cut, not drawn), `pistol_sights` and `pistol_muzzle`.
- **Cut one cutter at a time when cutters touch each other:** `cut` joins its cutters into one mesh, and two that
  overlap (a bore and a guide-rod hole) leave nothing of the part. No error is raised: the part is just gone.
- **Materials** (`surface` in gunkit.py) are procedural and baked: a base colour with large handling blotches,
  bright wear where the Bevel node finds a convex edge (never in crevices), streaks of rubbing along the gun, pale
  dust in the crevices, a fine grain and an optional relief (ribs, stippling) in the normal. Anodised aluminium,
  parkerised steel, barrel steel, the bolt, black and olive polymer, rubber, a grey magazine, coated lenses.
- **`finish()`** joins the parts, unwraps them into ONE texture set, bakes normal, occlusion, colour, roughness and
  metal in Cycles (kit.bake), splits body / magazine / iron sights, makes the detail levels (near: weighted
  normals; mid: 40% by collapse; far: small parts dropped, then collapse to a target), writes the `.glb` (Draco,
  WebP) with the `ap_*` empties, and renders two pictures of the baked near level.
- **A new gun:** copy `m4a1.py` (or `usp45.py` for a handgun), change the parts and `NODES`, add its id to
  `assets/weapons/index.json`, give it a `MODELS` entry in guns.js (`hip`, `butt`, `wristR`, `len`; the stand-in
  `build` stays as the fallback; the hold, above), run the mobile build and the file check, then look at it in the
  game: the hands from outside the first-person scene, the sights from the eye, a figure aiming it.
- **Edge wear comes from real edges:** a part without a bevel (`bevel=0`) gets hard edges and little wear; give
  visible parts a bevel of 0.5 to 3 mm. Thin overlapping parts must not rely on the wear mask.

## The shields (since run 4 of the Mega Build)

The two shields are weapon-pipeline files too, with a contract of their own (the game side is `js/units/v2/shields.js`;
every number is `SHIELDS` in `js/core/arsenal.js`; CLAUDE.md, "Shields", has the whole picture).

- **Files:** `assets/weapons/shield/<heavy|tactical>_<aethia|extro>.glb`, listed under `"shields"` in
  `assets/weapons/index.json`; small copies in `assets/weapons/m/shield/` (textures 1024 -> 512).
- **Frame:** metres, +Y up, +X to the holder's right, the face that takes the fire toward -Z. Origin: the middle of the
  bottom edge, in the middle of the slab's thickness.
- **Meshes:** `shield_lod0`, `shield_lod1`, `shield_lod2` (one baked material: colour, normal, occlusion / roughness /
  metal) and `glass` (the viewport pane, with thickness; its UVs run 0..1 across the window, V up: the game draws the
  cracks with them and gives the pane its own material).
- **Budgets (as built):** Heavy about 20,900 / 3,210 / 700 triangles, Tactical about 13,000 / 3,164 / 520; one 1024 px set each;
  335 to 405 KB a file (185 to 235 KB for phones).
- **Script:** `tools/weapons/shields.py` (on gunkit.py): `plate()` cuts every part of a slab from the same bowed
  surface (the slab, its edge trim, bands, the back liner), `viewport()` the opening, bezel and pane, `painted()` the
  paint with the nation's emblem painted by the shader (Aethia's roundel, Extro's chevrons: the game's own), `letters()`
  the nation's name in raised letters built from the script's own strokes, no font (dropped from the mid and far
  levels). One file a nation, because the name is
  geometry. `DIMS` at its top must match the config.
- **Rebuild:** `blender -b --python tools/weapons/shields.py -- [heavy] [tactical] [aethia] [extro] [--probe]
  [--preview <folder>]`, then `blender -b --python tools/mobile/build.py -- --weapons heavy_aethia heavy_extro
  tactical_aethia tactical_extro`, then `node tools/tests/shieldcheck.node.mjs` and `shieldcheck.js` in the game.
- **Our own designs:** no maker's marks, no real insignia, nothing copied from another game.

## Melee weapons (since run 5 of the Mega Build)

Five melee weapons are weapon-pipeline files with a contract of their own (the game side is `js/units/v2/melee.js`; every
number of play is `MELEE` in `js/core/arsenal.js`; CLAUDE.md, "Melee", has the whole picture).

- **Files:** `assets/weapons/melee/<navyknife|machete|hatchet|karambit|butterfly>.glb`, listed under `"melee"` in
  `assets/weapons/index.json`; small copies in `assets/weapons/m/melee/` (textures 1024 -> 512).
- **Frame:** metres, real size. The blade toward -Z, +Y the back of the blade (the edge faces -Y), +X to the holder's
  right when it is held point forward. **Origin: the middle of the grip.** (The hatchet: the handle lies along Z, the
  head at the -Z end, its edge toward -Y.) No armature, no animation in the file: the game moves the parts.
- **One-piece weapons:** meshes `<id>_lod0`, `<id>_lod1`, `<id>_lod2`, one baked material (colour, normal,
  occlusion / roughness / metal). Every file has the empty `ap_tip` at the point.
- **Karambit:** the empty `ap_ring` at the middle of the finger ring, **its own Z axis along the ring's axis** (the
  weapon's X: the axis the weapon spins about), with the custom property `r` = the ring's inner radius in metres.
  (In Blender the empty is turned a quarter turn about Blender's Z: the +Y-up export makes that a quarter turn about Y.)
  Since the Karambit run also `ap_grip_r` (extras `grip: 1`) at the middle of the handle, and two meshes a level:
  `karambit_lod<n>` (the handle, material `karambit_handle`) and `blade_lod<n>` (blade and ring, material `karambit_blade`),
  so a skin can colour them apart.
- **Hits follow the blade** (since the Melee run, all five): a strike reaches along the tip's path, meleeanim.js
  `TIPS` (each weapon's tip in the hand's frame) and `strikeArc` (the Machete and the Hatchet padded wider, 0.26 rad, for
  their longer blades). A new melee weapon needs its `TIPS` entry, or it falls back to the fixed reach / width cone.
- **Butterfly Knife:** modelled OPEN. Four empties, **each standing on its pivot pin and each the parent of its own
  meshes** (`<node>_lod0/1/2`, whose vertices are measured from that pin): `handle_safe` and `blade` on the safe pin
  (the blade turns about it against the safe handle, the one held), `handle_bite` on the bite pin beside it on the
  blade's tang, `latch` on its pin at the far end of the bite handle. The pins' axis is X. The game turns `blade` and
  `handle_bite` half a turn each between closed and open (`setButterfly(group, a, b, latch)`); the two handles turn
  opposite ways round the blade and each joint has its stop, so no part can pass through another.
- **Budgets (as built):**

| File | near | mid | far | Textures | File | Small copy (m/) |
|---|---|---|---|---|---|---|
| `navyknife` | 1,245 | 397 | 179 | 3 x 1024 | 97 KB | 3 x 512, 45 KB |
| `machete` | 1,630 | 520 | 200 | 3 x 1024 | 188 KB | 3 x 512, 64 KB |
| `hatchet` | 1,892 | 642 | 200 | 3 x 1024 | 119 KB | 3 x 512, 54 KB |
| `karambit` | 1,834 | 658 | 198 | 3 x 1024 | 141 KB | 3 x 512, 68 KB |
| `butterfly` (blade + two handles + latch) | 7,558 | 3,022 | 348 | 3 x 1024 | 276 KB | 3 x 512, 157 KB |

  All five: 0.83 MB, and 0.38 MB for the small copies. A battle asks only for the weapons actually drawn near the camera.
- **Script:** `tools/weapons/melee.py` (on gunkit.py): `blade()` lofts a blade from its back line and its edge line with
  a ground bevel painted bright ('ground'), `ring()` the finger ring, `edge_grind()` grinds a straight edge onto a flat
  plate (the hatchet's bit), its own `finish()` splits the parts, hangs each moving part on an empty at its pin and
  keeps `ap_ring`'s turn and radius. `DIMS` at its top must match `MELEE_DIMS` in js/units/v2/melee.js (the stand-ins
  and the pivots).
- **Rebuild:** `blender -b --python tools/weapons/melee.py -- [navyknife] [machete] [hatchet] [karambit] [butterfly]
  [--probe] [--preview <folder>]`, then `blender -b --python tools/mobile/build.py -- --weapons navyknife machete hatchet
  karambit butterfly`, then `node tools/tests/meleecheck.node.mjs` and `meleecheck.js` in the game.
- **In a hand** the game draws the Navy Knife 1.12x, the Butterfly Knife 1.25x the file's size, and the Karambit at its true size (1.0, since the Karambit run)
  (`MOUNT.scale` in melee.js); on the body and in the files they are real size.
- **Our own designs:** no maker's marks, no logos, no real model names, nothing copied from another game.

## Skins (item 13)

Skins are made in code on top of the built gun (`buildGun(id, fit, { skin, kc })`, js/units/v2/skinlook.js): no new
files, and nothing a gun file has to provide. They never move the muzzle, sight, eye or hand points, and from lod 1 up
they are paint only. See docs/SKINS.md.
