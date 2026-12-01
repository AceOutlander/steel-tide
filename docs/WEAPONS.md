# Steel Tide: marine weapons, and the contract for their model files

Numbers, names, prices and unlocks: `js/core/arsenal.js` (the one file to edit). What the player owns and carries:
`js/core/loadout.js`. The models: `js/units/v2/guns.js`. This file is the contract between that code and the Blender
files of run 3b and later. Today every gun and attachment is a code-built stand-in (`MODELS` and `ATTB` in guns.js);
a file replaces a stand-in with no code change, one gun or one attachment at a time.

## Where files go, and how the game finds them

| What | File | Listed in |
|---|---|---|
| A gun | `assets/weapons/<gun id>.glb` (`m4a1`, `aug`, `usp45`, `glock17`, later `mp5`, `mpx`, ...) | `"guns"` in `assets/weapons/index.json` |
| An attachment | `assets/weapons/att/<attachment id>.glb` (`holo`, `acog`, `scope3`, `cobra`, `reflex`, `vgrip`, `agrip`, `laser`, `light`, `fhider`, `supp`, `brake`, later `bipod`, ...) | `"att"` in the same file |

`assets/weapons/index.json` is `{ "guns": ["m4a1"], "att": ["holo"] }`. The game asks only for files the list names
(no request, and no console error, for a model that does not exist yet), loads them behind the start-up, and rebuilds
any gun already on screen when one arrives (`guns.version`). Ids are the `id` fields in arsenal.js: never the display
name, so renaming a gun for the player does not rename a file. Draco-compressed `.glb` with WebP textures, like the
cosmetics. A mixed state is fine: a file gun with stand-in attachments, or the other way round.

## Axes, scale, origin (the same for guns and attachments)

- Metres, real size. **Barrel along -Z** (the muzzle is at negative Z), **+Y up**, **+X to the shooter's right**.
  (Blender: model with the barrel along +Y and Z up, export with "+Y up": Blender's +Y becomes glTF -Z.)
- **A gun's origin is the top of the pistol grip**, where the web of the firing hand sits: on the centre line (X = 0),
  at the back of the grip, level with the underside of the receiver or slide. The right hand is placed from it.
- **An attachment's origin is its mounting point**: the middle of the underside of a sight's clamp (it sits on the top
  rail), the middle of the top of an under-barrel part's clamp (it hangs below the rail), the rear face of a muzzle
  device on the bore line (it screws on forward, toward -Z).
- All transforms applied (scale 1, no rotation) on every mesh. No armature, no animation: the game moves the parts.
- No brand names, logos, serial numbers, proof marks or trademarked text anywhere, in geometry or in a texture.

## Nodes in a gun file

Empties (or any node) by exact name. The game reads their world position; a pistol's `ap_sight`, `ap_under` and
`ap_muzzle` may carry a uniform scale, which sizes the attachment fitted there (the stand-ins use 0.72 on pistols).

| Node | Where | Used for |
|---|---|---|
| `ap_sight` | top of the rail where an optic's clamp sits | sights |
| `ap_under` | underside of the handguard or dust-cover rail | grips, laser, flashlight, bipod |
| `ap_muzzle` | the muzzle crown, on the bore line | flash hider, suppressor, brake; the muzzle flash and the round start here (moved forward by the device) |
| `ap_mag` | where the magazine sits in the well | the reload: the left hand goes here |
| `ap_grip_r` | the right wrist when holding the pistol grip | (reserved: today the hand is placed from the origin) |
| `ap_grip_l` | the point the left palm presses on (handguard, or the bottom of a pistol's grip) | the left hand, unless a grip is fitted |
| `ap_eject` | the ejection port | spent cases |
| `ap_eye` | **the sight line**: where the eye is when aiming over the iron sights, on the line from the rear sight to the front sight tip | aiming without an optic |

Meshes and parts:

- `<id>_lod0`, `<id>_lod1`, `<id>_lod2`: first person and close up, third person, far away. A file without `_lod`
  names is used whole at every distance.
- `mag`: the magazine as its own object, a direct child of the root, so it can come out in a reload. One per detail
  level is fine (`mag` under each); the game moves the one named exactly `mag`.
- `irons`: the parts that fold down or come off when an optic is fitted (rear aperture, carrying handle, a fixed front
  sight that would stand in a scope's picture). Hidden whenever the sight slot holds something.

## Nodes in an attachment file

| Node | In | Meaning |
|---|---|---|
| `ap_eye` | sights | where the eye sits when aiming through it: on the optical axis, behind the rear lens or window. The stand-ins use 15 cm behind the mount for 1x windows and 5 to 6 cm behind the rear lens for the 1.5x and 3x |
| `reticle` | sights | **the reticle plane**: a flat mesh facing +Z (toward the eye), filling the window (1x sights) or the rear lens (magnifying sights), with UVs 0 to 1 across it and the optical axis at the UV centre. The game replaces its material with the reticle shader in first person and hides it otherwise. Add the custom property `mask = 1` on a magnifying sight: that lens is then drawn first and hides the gun parts behind it, so the eye sees the world through the scope and not the inside of the tube |
| `ap_emit` | laser, flashlight | where the beam leaves, on the lens |
| `ap_muzzle` | muzzle devices | the new muzzle: the front face on the bore line |
| `<id>_lod0`, `<id>_lod1` | all | two detail levels (none far away: attachments are left off at the third level) |

Glass that the reticle shows through (a 1x window) must not write depth or be opaque: leave the window to the
`reticle` plane and give any front glass a thin transparent material. Illuminated parts are the game's (the shader
colours them from the loadout); do not bake a red dot into a texture.

## What each sight has to look like

- Iron sights: the gun's own. The M4A1 stand-in uses the carrying handle with a rear aperture and the fixed front post;
  the AUG A3 flip-up sights on its top rail; the pistols a notch and post.
- **1x holographic**: boxy body, protective hood over a rectangular window, side buttons, a two-screw rail clamp,
  battery housing. Reticle: circle with four ticks and a centre dot.
- **1.5x ACOG**: short fat prism scope with a light-gathering strip on top. Reticle: illuminated chevron over an etched
  range ladder.
- **3x telescopic**: tube, two rings, two turrets, objective bell. Etched cross-hair with heavy posts; only the centre
  dot is illuminated.
- **1x cobra** (pistols, SMGs): open sight, one tall rectangular window frame on a squat body. Chevron.
- **1x reflex** (pistols, SMGs): small dot sight with a rounded lens hood. Dot.

## Size budgets (PROPOSED, in line with docs/MODELS.md "HERO first-person rifle")

| Part | lod0 | lod1 | lod2 | Textures | File |
|---|---|---|---|---|---|
| Rifle, SMG, LMG, DMR | 30,000 triangles | 5,000 | 1,000 | 3 x 2048 (base, normal, AO-rough-metal) | 1.5 MB |
| Pistol, machine pistol | 12,000 | 2,500 | 400 | 3 x 1024 | 500 KB |
| Sniper rifle | 40,000 | 6,000 | 1,200 | 3 x 2048 | 2 MB |
| Sight | 6,000 | 1,500 | none | 3 x 1024, or a shared attachment atlas 3 x 2048 | 300 KB |
| Grip, laser, flashlight, muzzle device, bipod | 3,000 | 800 | none | the shared attachment atlas | 150 KB |

Mobile copies go through `tools/mobile/build.py` like the people and cosmetics files (no `_lod0`, textures halved);
`guns.js` does not pick a tier yet: add `assetTier()` to its path when the first file ships.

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

## To look

- In a battle as a marine on a `?devtest` page with the passcode lock open: `dev.gun({ sight: 'holo', under: 'laser',
  muzzle: 'supp' }, { sight: 'reflex' }, 'ocean')` fits the main gun and the sidearm for this battle (the save is not
  touched), `dev.aim(true)` brings the sight up, `dev.uishot(name, dir, 2, true)` saves the frame with the
  first-person gun in it.
- Third person: `dev.lineup([{ nation: 'extro', role: 'marine', state: 'aim', gun: { id: 'm4a1', fit: { sight:
  'scope3' } } }, ...], name, dir)`.
- The Gunsmith (Hangar): every gun and attachment, turned by drag.
- Checks: `node tools/tests/guncheck.node.mjs` (config), `guncheck.js` `await run()` in a marine battle (everything).
