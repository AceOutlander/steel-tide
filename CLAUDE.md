# Steel Tide

A 3D modern naval warfare game for PC browsers (keyboard and mouse) and for phones and tablets (touch, landscape),
served at https://hunteracedev.com/steel-tide/.
The home page entry lives in the site repo (`aceoutlander.github.io`, `index.html` plus `assets/steel-tide-cover-*`).

## How it is built

- No build step. `index.html` loads `js/main.js` as an ES module; an import map points `three` at the copy vendored in
  `vendor/three/` (r180, with the few add-ons the game uses). Nothing is loaded from a CDN.
- Everything is generated in code: models (`js/units/`), textures and materials (`js/gfx/materials.js`), sound
  (`js/audio/audio.js`) and music (`js/audio/music.js`). The files in `assets/` (people, weapons, cosmetics, three CC0
  sound recordings) are listed in CREDITS.md; there are no music files yet (see "Music").
- Module map: `js/core` (config, input, save, maths), `js/gfx` (renderer + quality presets, materials, ocean, effects, look: screen effects and rain),
  `js/units` (one model module per unit class + the shared builders), `js/sim` (ship/sub, jet, heli, soldier, weapons, rearming in `rearm.js`,
  AI, crew, player controls and cameras), `js/world` (the maps in `maps.js`; islands: heightmaps in `islands.js`, trees and rocks in `trees.js`, buildings and oil platforms in `landmarks.js`, the area edge in `edge.js`, stars, moon and lightning in `weather.js`; detection, battle flow), `js/ui` (HUD, menus).
- The Super Destroyer (`js/units/v2/superdestroyer.js`) is the one unit with rooms inside: `js/units/v2/sdinterior.js`
  builds them and adds their floors and walls to the ship's `decks` and `blocks` lists (marked `in: 1`). It is also the
  one unit that has to be unlocked (`unlock` in `js/core/config.js`, owned as `unit.superdestroyer` in the save).
- All paths are relative, so the game works from `/steel-tide/` on the live domain and from any local folder.
- Phones and tablets play too (see "Touch and mobile" below): an inline script in `index.html` marks them with the
  `<html>` classes `mobile` / `tablet` before anything is drawn. There is no "made for PC" screen any more.
- Saves: one localStorage key, `steelTide.save.v1` (settings, last nation and unit, lifetime stats). Bump the key's version
  if the shape changes, and never rename the repo: the address is part of where saves live.

## Rules

- Never call the computer-controlled forces NPCs, bots or AI anywhere a player can see. They are sailors, crew, pilots,
  marines, or a unit name and nation.
- Fictional nations only (Aethia, Extro). No real flags, insignia or military designations as unit names.
- Nothing personal in the repo: no local paths, no personal email addresses. Commits use the owner's GitHub no-reply address.
- No service worker.

## Previewing locally

Serve the repo folder with any static file server and open `index.html` (ES modules need http, not file://).
Useful URL switches: `?auto=<unit>&nation=<aethia|extro>` starts straight in a battle (units: patrol, corvette,
battlecruiser, carrier, superdestroyer (only once it is unlocked), reconsub, attacksub, fighter, bomber, recon,
transport, attackheli, marine; add `&dock=1` to start a submarine in the battlecruiser dock), and `?nolock=1` plays without pointer lock for automated checks.
`window.__steelTide.app.advance(seconds)` runs the simulation forward synchronously.

## Developer checks and the DEBUG panel (passcode)

- `?devtest=1` loads `js/debug.js` as `window.__steelTide.dev` and mutes the game. Its picture, spawn, bench, survey and
  sound-measuring helpers need no passcode: unattended checks depend on them.
- `?debugtest` also shows a small **DEBUG locked** box (bottom left) asking for the owner's passcode. Only the right code
  builds the DEBUG panel (Grant 50,000 / Grant 500,000: local-save Credits), for that page load only: nothing is stored,
  a reload locks it again. A wrong code says "Wrong code."; from the third wrong try there is a wait that doubles
  (5 s, 10 s, 20 s ... up to 10 minutes). Until the lock is open the panel is not in the page and `dev.grant()` does nothing.
- The lock is `js/core/devlock.js`. It holds only a salted SHA-256 of the passcode (the same salt and hash as the Tin Hats
  admin panel, so one passcode opens both). The passcode itself is never written in a file, a commit, a test or a chat.
- The rule for new helpers: anything that grants Credits, unlocks a unit or a look, switches or points the store, or
  edits the save goes behind `devlock.open` (and its button inside `buildPanel()`). Today that is `dev.grant`, playing a
  locked unit (`app.play` in `js/main.js`) and the test backend address `steelTide.devApi` (`js/core/store.js`); the last
  two are also allowed on the local test server with a developer flag (`devlock.trusted`), never by a flag on the live site.
- Checks that need the open lock: on `localhost` / `127.0.0.1` only, `dev.lockHash(dev.codeHash('<throwaway text>'))` makes
  the lock compare against that throwaway code, then `dev.unlock('<the same text>')` opens it. On any other address
  `lockHash` returns false and changes nothing. `dev.lockState()` shows `{ open, wait, fails, local }`.
- What this is not: the game runs in the player's browser with a local save, so someone who edits the JavaScript or their
  own saved data can still change local Credits. Credits held by an account live on the server (`steel-tide-server`):
  the game has no request that adds to them except a checked battle result, and `dev.grant` refuses when signed in.

## Push to live

1. Preview locally: title screen, a battle in at least one ship, one aircraft and the marine, Fast Graphics on and off,
   no console errors, and the same at a phone size (see "Touch and mobile": the touch check and the layout check).
2. Commit on `main`.
3. `git push origin main`.
   Sound: test pages must be silent (`?devtest=1` mutes the game). To check a sound, measure it with
   `await __steelTide.dev.listen(() => __steelTide.audio.gun('heavy', { pos, own: true }), 6)` instead of playing it.
   The marines' guns: `tools/tests/soundshots.js` (`measure`, `sheet` of waveforms and spectrograms, `mix` against the music).
   The music: `tools/tests/musiccheck.js` (`levels`, `sheet`, `cpu`, `flow`; see "Music").
4. The push starts the `Deploy to GitHub Pages` workflow (`.github/workflows/pages.yml`), which publishes exactly
   that commit. Wait for it: `gh run list -R AceOutlander/steel-tide -L 1` until it says `completed success`.
   (Pages is set to deploy from GitHub Actions, not from a branch: the branch build skipped or mis-built pushes.)
   If no run appears for the commit, start one by hand: `gh workflow run pages.yml -R AceOutlander/steel-tide`.
5. Load https://hunteracedev.com/steel-tide/ (add `?v=<something>` to skip caches) and check it starts.

## People (since Beta 0.5.0)

Every figure is built by `js/units/v2/human.js` on the MakeHuman base in `assets/people/` (`js/units/v2/people.js` loads
it at start-up, before anything is built). The files are made by `tools/people/build.py`, run in Blender 5.1 with the
MPFB extension installed:

    blender -b --python tools/people/build.py -- assets/people <folder of MakeHuman skins> [folder for preview pictures]

`tools/people/fit.py` holds the game's skeleton (keep it the same as `SK` in human.js) and moves the MakeHuman body
onto it: arms and legs straight down, joints on the skeleton's joints. Cloth (shirt, trousers) is exported as the bare
body surface; human.js pushes it out and creases it per uniform (`clothShape`, `U.fit`). Helmets, vests, boots and
accessories are still built in code; gear written for the old head goes through `headFix`.
**Accessories from files** (every accessory now; `docs/MODELS.md` has a row for each): `GEAR_ITEMS['acc.<key>']` in
`js/units/v2/gear.js` (kind `acc`, fetched the first time one is worn, the code-built shape drawn until then) and
`addAcc` in human.js, each in its own figure slot. How an entry places its file: `side` + `out` / `outCode` (a hip or leg
item moved sideways per uniform), `wrap` (its `_opt` straps scaled about a limb), `chest` (a chest item modelled on the
plate carrier and moved to each uniform's chest front; with `back` / `backs` a pack or tank set moved to each
uniform's back: the code-built `zb` is 1 to 3 cm too far out, so `backs` and addAcc use measured numbers), `inst` (the
file is ONE pouch drawn at several places: `vest`, `plain`, or a uniform's own list), `spread` (a two-sided item:
`out` moves each side away from the middle), `chest.dArm` / `dPlain` (an item on the TOP of the chest: corrections to the
code-built chest fronts at that height), `wrap.both` (a strap round each thigh; a wrap entry may add a sideways and a
forward move, and a code-built uniform may have its own entry), `optAnchor` (the `_opt` part is modelled on the origin
and rides on the helmet's anchor of that name: the strobe; with `blink` its lamp flashes once a second from ONE shared
number, `STROBE` in gear.js. **When night vision is built as a view, the strobe must show bright through it**), `glow` (the colour map also lights the item: the light
sticks). `ACC_SETS` lists an accessory that is drawn with other accessories' files (the Pad Set). Scripts:
`tools/cosmetics/acc_*.py` on `acckit.py` (fit check against the uniform files, `body_tree` / `ray` to measure a
uniform file, shared materials, bake, export, pictures), then `tools/mobile/build.py -- <file>`. To see and measure them worn: `tools/tests/accshots.js` in a
battle page (`sheet()`: one cell per uniform and view, saved through the test server; `probe()`: rays against a
figure in its bind pose, the code-built vest included, which the Blender fit check cannot see). To look at a figure:
`dev.person({ role, nation, skin, helmet, uniform, acc, state })` and `dev.lineup([...])` save pictures through the
local test server. Only CC0 sources (see CREDITS.md).

### Blender-built uniforms (cosmetics)

A uniform can be a file, `assets/cosmetics/<file>.glb`, made by a script in `tools/cosmetics/` (`fatigues.py`, with the
shared garment library `garment.py` and `kit.py`; run like the helmet scripts:
`blender -b --python tools/cosmetics/fatigues.py [-- --probe --preview <folder>]`, `--probe` stops after the geometry and
saves quick Workbench views). Conventions:

- Declared in `js/units/v2/gear.js` `GEAR_ITEMS` as `'uniform.<UNIFORMS key>'` with `kind: 'uniform'`, `nations` (extra
  colourways, `<file>_<nation>.webp`), `standard: true` if start-up must wait for it, and flags for what the file brings:
  `gloves` (the hands are left out), `boots` (no code-built boots), `belt` (no code-built belt or buckle), `armour: { zf, zb }`
  (the file has its own body armour: no code-built vest; chest and back accessories sit at those depths; the Heavy suit).
  Accessories a uniform cannot take are blocked in `js/core/cosmetics.js` `UCLASH` (with a message). While the file is
  loading or missing, the code-built shirt and trousers are drawn; figures are rebuilt when it arrives (`WAITING` in
  human.js, first-person arms included).
- What it replaces: the body's `shirt` and `trousers` parts and every code-built cloth detail (collar, pockets, sleeve
  pocket, cuffs). The head part (with the neck down under the collar) and, without `gloves`, the hands stay. There is no
  skin body under it, so nothing can poke through. Vests, accessories and helmets are still drawn on top by the code
  (`vest()` and the rest read `U.fit` and the measured torso; the uniform's cloth stands 9 to 14 mm off the body).
- The file: meshes `<file>_lod0/1/2` skinned to the 23 bones (at most two a vertex), materials `<file>` (boots, gloves,
  belt, tapes...) and `<file>_camo` (camouflage cloth). The `_camo` faces' baked colour is shading only (0.8 = no change);
  the game multiplies it by the nation's digital camouflage tile (humankit `digitalCamo`, 0.55 m a tile) read through the
  file's second UV map (`TEXCOORD_1`, which human.js carries as the vertex attribute `cuv`) and adds a fine weave to the
  normal (`camoMaterial` in gear.js). Figure slots `uni` and `unicamo`.
- Boots and gloves are part of each uniform file, not shared items: they differ per uniform (laced combat boots, armoured
  boots...), the trousers are bloused into the boot tops and the sleeves close over the glove cuffs, so each pair is
  modelled to fit its own uniform.
- Skinning: the cloth is the body's own surface pushed out, so each vertex keeps the body's weights; parts sewn on take
  the weights of the cloth under them; small rigid parts (buttons, buckles, eyelets) one set for the whole part.
  Textures are baked with the arms out and the legs apart (`garment.bake_pose`), so limbs leave no shadows on the body.
- First person: `parts: 'arms'` keeps only the uniform's triangles whose three vertices hang mainly on arm or hand bones
  (sleeves, cuffs, gloves). Crowds (`bakeFigure`): vertex colours are the baked colour times the camouflage under the
  vertex (gear.js), per nation.
- To look: `dev.person({ uniform, vest: false, ... }, name, 'cosmetics')`, and `dev.poses(opts, [{ state, t, phase,
  head: [yaw, pitch] }, ...], name, 'cosmetics')` for a deformation mosaic.
- Always look in the game, not only at Blender renders: the first in-game check (29 Nov 2026) found the code-built hand
  still drawn under every uniform's gloves, which no render could show. A uniform with `gloves` draws no hand at all.
- A helmet file may hang parts on other bones: the Elite Diver's supply hose is skinned from the head to the chest along
  its length (its top third stays with the head) and ends in a fitting on the chest bone; `backPush` in its `GEAR_ITEMS`
  entry moves that fitting out over a vest or an armoured uniform's back plate (as `chestPush` does in front). Keep such
  a hose long (20 cm here): a short one stretches to a thread when the head turns. Do not skin it through the neck bone.
- `glass.thick` (the Elite Diver's faceplate): dark tint, reflections at full strength, nearly a mirror at grazing angles.
  The glass's ground bevel is opaque and part of the shell, so the pane shows its thickness.

## Interiors (since Beta 0.6.0)

Every ship model may carry `model.interior = { group, mats, zones, hole }`: the group is drawn only while the camera
is at the ship (`Ship.updateLod`), `zones` say when a person or camera is inside, `hole` is where the sea is not drawn.
The Super Destroyer builds its own (`js/units/v2/sdinterior.js`, which also holds the shared interior materials and
their steel and deck textures). Every other ship gets compartments from `js/units/v2/cabins.js`, called by
`finishShip()`: it finds the biggest deckhouse block on the main deck, puts a door on the side with more deck, lays
out a passage and rooms from the block's size, and carves the walk-in space out of that block. A builder can opt out
with `S.cabins = false`. What people on foot cannot walk through is worked out at build time by
`js/units/v2/solids.js` (`addSolids(S)`, called by `finishShip()` and the submarines): `model.rings` (one circle per
turret or mount) and `auto: 1` boxes cut from the model above each deck; islands carry `solids` in
`js/world/world.js`. `js/sim/surface.js` (`blocked`, `blockedWorld`, `slide`) uses them; the test is
`tools/tests/clipcheck.js`. To look: `dev.cabins(type, nation)` saves six views to `C:\dev\steel-tide-covers\interiors\`.

## Ranks

- One table: `RANKS` in `js/core/ranks.js` (number, name, total XP, reward Credits, Credits bonus percent, rank-only item
  ids, nametag, the Rank Up Now price in CAD as display data). A rank is never stored: it is always `rankOf(xp)` of one
  saved number, `save.data.econ.xp`, so a bought rank (later: XP lifted to that rank's threshold) is the same as an earned one.
- XP comes from the Credits events and nothing else, counted from the pay before any bonus. Every number is in ONE block,
  `XP` in `js/core/ranks.js`: `participation` (2,000), `win` (400), `unit` (XP per Credit of kill and assist pay, by the
  unit type the player was in: from 1.5 for the Patrol Boat and the marine down to 0.07 for the Super Destroyer), `other`, the soft
  cap `soft` (`xpEase`: full up to 3,000 XP a battle, then span x ln(1 + over / span): never a wall) and `legacy` (old
  saves). The aim is 2,000 to 3,000 XP for a normal battle in any unit; the rates were set from 53 measured twelve-minute
  battles (the comment above the block has the numbers). Credits are untouched by it. `xpForBattle(summary)` is the
  battle's XP, worked out from numbers the battle report sends (the five totals plus `by`, the kill pay split by unit
  type, which must add up to ships + aircraft + infantry or it is ignored), so the server can count it itself.
  During a battle `xpDuringBattle` ticks the kills' share up; the end adds the rest, never less than nothing.
  `xpMultiplier()` is where a subscription's XP bonus plugs in (1 today). To retune: change `XP`, then the measured
  table in `tools/tests/rankcheck.js` (`NORMAL`, `GREAT`) says whether every unit still lands in range.
- `js/core/economy.js` is the only code that adds XP (`addXp`) and pays rank rewards (`settleRanks`): `econ.rankPaid` is the
  highest rank already paid, only goes up, and is saved with the Credits it paid. The Credits bonus is the highest reached
  (not a sum), added with any other bonus in one function, `creditsBonus()`, and fixed for a battle when the player joins it.
  The summary keeps base pay (`ships` ... `total`) apart from `bonus` and `rankCredits`.
- A save without `xp` is converted once from its service record (`adoptServiceRecord`): kills at hull value, battles at 900.
- Shown by: the bar in the Credits box and the PROMOTED banner (`js/ui/hud.js` `rankBar`, `promote`), the results screen and
  the rank page (`js/ui/menus.js`, screen `ranks`; its Rank Up Now area is drawn only when `store.enabled`). The player's
  name in the kill feed and on the Tab sheet comes from `playerIdentity()` (`{ name, rank, sub }`: the name is the callsign,
  see "Names" below); a feed line may be a list of parts (`world.say([text, identity, text])`). Crews worked by the computer
  are named by their unit and carry no badge.
- Rank-only looks: `rankOnly: <rank>` in `js/core/cosmetics.js` (owned by having the rank, never bought, never in `owned`).
  `ART_READY` hides an item whose art is not made yet (`paint.rank_ltcdr`, `uniform.rank_radm`): add the art, set it true.
  Emblems (`kind: 'emblem'`, `js/gfx/emblem.js`) replace the nation insignia decal on the player's own unit only; a new
  emblem needs a painter in `PAINTERS` and a catalogue line. Keep `insignia_` at the start of the texture name.
- Checks: `node tools/tests/rankcheck.node.mjs` (or `rankcheck.js` `run()` on a devtest page; it also holds the XP rule's
  checks: every unit 2,000 to 3,000 for a normal battle, the soft cap, XP only rising). Behind the passcode lock:
  `dev.xp(n)` adds XP, `dev.xp(n, true)` sets it, `dev.sortie(type, mode, duty)` plays a measured battle.
- With accounts on, XP and rank rewards must be the server's (`store.adopt` already takes `me.xp`); nothing in the game
  may send an XP or rank number for the server to trust.

## Names: callsign, unit names, the filter, reports

- **The filter:** `js/core/namefilter.js` (imports nothing, so the server can run the same file). `NAME_RULES` (3 to 16
  characters; letters, digits, space, `_`, `-`), the word lists (`ANYWHERE`: refused inside any word and across spaces;
  `WHOLE`: refused only as a word of its own, because "torpedo", "cockpit" and "sextant" must pass), `RESERVED`, the digit
  swaps. `checkName(text)` gives `{ ok, reason, code, name }`; the reason never repeats the word. Every name a player types
  goes through it, and a stored name it refuses (an edited save) is not shown.
- **Callsign:** `js/core/names.js` keeps it in `save.data.profile` (`callsign`, `picked`, `asked`). `names.init()` (called
  right after `save.load()`) gives a save without one a guest name, "Sailor" and four digits, which then stays. The title
  screen asks once (`menus.show('title')` turns into the `callsign` screen while `names.ask`); Skip keeps the guest name.
  Settings has a Callsign row. It is free. Shown with the rank badge by `playerIdentity()` (kill feed, Tab sheet) and by
  `meTag()` in `js/ui/menus.js` (title, Settings, results, Ranks).
- **Unit names:** one per ship, submarine or aircraft type per nation (`names.NAMEABLE`: not the marine), in
  `save.data.econ.names[nation][type]`. Prices are `NAME_PRICES` in `js/core/economy.js` (first 5,000, rename 2,000), paid
  with `econ.spend` in the same save write as the name (`names.setUnit`). The Hangar's Names tab is the shop (type, press:
  the name is checked and a Confirm asked; press again: paid). `player.setUnit` puts the name on the unit the player
  takes (`unit.customName`), `battle.releasePlayer` takes it off. A kill by a named unit reads "<victim> was destroyed by
  <name>! <badge + callsign>: <pay>" (`Unit.kill` in `js/sim/unit.js`); it is also on the HUD status box, the unit card and
  the results screen ("Fought in", from `summary.units` and `summary.by`).
- **Reports:** `reportName({ name, kind, where })` in `js/core/report.js` queues to `save.data.reports` (20 at most) and
  posts only when `store.wireReports()` finds a backend switched on (never today). The button is
  `js/ui/reportbtn.js` (`reportControl` / `reportHtml` + `reportClick`): two presses, no hover. It is placed NOWHERE yet:
  the game shows no other player's name today. Put it beside every callsign or unit name that is not the player's own
  the day such names appear.
- **With an account** (off today) the server has the last word: `store.setCallsign`, `store.nameUnit` and what `store.adopt`
  takes from `me.callsign` / `me.names` are written against endpoints that do not exist yet.
- Old saves load as they are: the new fields get defaults in `save.load()`.
- Check: `node tools/tests/namecheck.node.mjs` (or `namecheck.js` `await run()` on a devtest page).

## The marine shuttle

The transport helicopter under its own crew (`HeliAI.planTransport` in `js/sim/ai.js`; numbers in `SHUTTLE_CFG`): load on
the carrier's pad 0, fly to its side's island pad, unload, fly back, load again. "Arrived" means on the ground (not on
a deck) near the pad. `dev.shuttleLog()` switches on a log of every leg (takeoff, landed at the island, leaving the
island, back on the carrier, landed short, lost) for both nations; `dev.rearmLog()` is the landing log.

## Marine movement

- **Numbers:** `js/core/movecfg.js` (imports nothing; `placeholder: true` until the owner sets them): `MOVE` (speeding up,
  slowing down, air and water control, how much a heavier gun slows both, the sprint-out delay, the crouch's eye ease, the
  jump scatter) and `GAIT` (the third-person stride per gait). The top speeds are the old ones (walk 2.6, crouch 1.4, swim
  1.6 m/s, run `def.speed`) times the gun's `move` and the aiming (`HANDLING.adsMove`) / shield factors.
- **Momentum:** `Soldier.update` (`js/sim/soldier.js`) eases his own velocity over the deck or ground (`mvx`, `mvz`,
  `ownV`) toward the wanted one; `moving` is `ownV` over the wanted top speed. Computer-controlled marines move the same way.
  Off the ground he can hardly steer (`MOVE.airAccel`): a jump keeps the speed it was taken at.
- **Sprint-out:** `sprintT` (no firing until the gun is back up) is `MOVE.sprintOut`, longer with a heavier gun.
- **Crouch:** `crouchK` eases 0..1; `eye()` (the first-person camera, the third-person camera's target and where rounds
  start) goes smoothly between 1.68 and 1.15 m.
- **Lying down and leaning (keys: Q is quick melee and E is use, so these took free keys):** B (touch PRONE, a tap)
  toggles `ctl.prone`; the crouch, a jump or a run with movement gets him up. `proneK` eases over `MOVE.proneTime`: crawl
  speed, eye 0.38 m, hit box top 0.6 m, tighter scatter, no firing while getting down or up, not swimming or behind a shield.
  Figure poses `prone` and `crawl` (human.js). Z / X (touch LEAN R / LEAN L, held: a column right of the SPRINT column, PRONE beside them) set `ctl.lean`; `leanStep` eases `leanK`,
  never while sprinting, swimming, lying down, with the blade in hand (X is then inspect) or behind a shield, and stops (with a gun, a TAP of X under `INSPECT.tap` s is the gun inspect, item 13; lean right waits out that tap window)
  short of a wall. `eye()` moves out to the side (so rounds start there too); first person tilts the view
  (`MOVE.leanRoll`); the figure bends at the spine and chest (`ex.lean`). The hit box does not lean (known).
- **First-person view on foot:** `player.footView`: a small head bob (`MOVE.headBob`, the Settings slider "Head bob", 0 =
  off; less while aiming), the lean's tilt, and on a ship's open deck the view takes `MOVE.deckRock` of the deck's roll and
  pitch (both views). The weapon's own sway, bob and landing dip are fpview's, as before. The third-person camera follows
  `eye()` and never bobs.
- **Footsteps:** `Soldier.footsteps`: one step each half stride of the gait (so they keep time with the figure's feet),
  every `len` metres crawling or swimming. The sound by surface (`stepSteel` on a deck, `stepWood` on a deck whose model says
  `woodDeck` (none yet), `stepSand` / `stepGrass` on an island below / above `MOVE.sandUp`, `stepWater` swimming;
  synthesized in js/audio/audio.js), louder at a run (`MOVE.steps[gait].vol`). Every step sets `noiseT` / `noiseR`
  (`MOVE.steps[gait].heard`: walk 14 m, run 30, crouch-walk 5, crawl 3) unless a louder noise is fresh, so enemy marines hear it.
- **What computer-controlled marines notice** (`knows()` in js/sim/ai.js): they SEE only ahead of them (`AWARE.cone`, about
  104 degrees either side) or within `AWARE.near` (4 m); behind them an enemy is known only by ear (a shot, footsteps) or
  by a hit. With nobody known and nowhere to go they look about them (a new way every 1.5 to 3 s). Check:
  `moveshots.js` `await hearing()` -> `{ still: false, crouch: false, walk: true, run: true }`.
- **Jumping:** each jump adds `MOVE.jumpAdd` to `jumpPen` (up to `jumpMax`), which widens `spread()` and dies away on the
  ground: no accurate spam-jumping. The landing dips the first-person gun (fpview, as before) and the figure's hips.
- **Third-person stride (the old bounce is gone):** `animateSoldier` (`js/units/v2/human.js`) gets the marine's real speed
  (`ex.speed`, `ex.vx`, `ex.vf`); for walk, run and crouch-walk (`GAIT`) the hips stay at one height and `strideLegs` reaches
  both legs (thigh, shin, a level foot) to feet that are put down and stay put on the deck while the body passes over them;
  the cadence is the speed over the stride's length, so they do not slide. Blends with standing and the other poses as
  before (`rig.gait.w`). Crew figures without a gun (patrol, jog) and baked crowds keep the old clock-driven legs.
- **Check:** `tools/tests/moveshots.js`: `await gait('walk' | 'run' | 'crouch')` gives the hips' rise and fall (cm, 0 now;
  was 10 / 30 / 9) and a planted foot's slide (cm/s, under 2 now; was 139 / 236 / 69); `tpStrip` and `fpStrip` make the
  pictures, `pair` a before / after pair.

## Marine weapons

- **One config file:** `js/core/arsenal.js` (imports nothing). Every gun (`GUNS`: id, display `name`, nation, class,
  slot `main` / `side`, `stats`, attachment `slots`, `defaults`, `price` / `unlock`, `ready`), every attachment
  (`ATTACHMENTS`: slot, `mul` stat changes, what it switches on, `unlock`), the reticle colours (`RETICLES`), the
  flashlight, what marines notice (`AWARE`), handling (`HANDLING`), recoil (`RECOIL_RULES`, `RECOIL` per gun), the Gunsmith's bars and `TRADEMARKS`. No weapon
  number, name or price lives anywhere else. `placeholder: true` marks what the owner has not set. A gun with
  `ready: false` is hidden everywhere; today the four defaults are ready (M4A1 and USP .45 for Extro, AUG A3 and
  Glock 17 for Aethia) and the first two BUYABLE guns, the submachine guns (MP5 for Extro, MPX for Aethia: 12,000
  Credits or 60 hip-fire kills with the nation's rifle, both placeholders; sidegrades). They take the ten 1x sights
  (no magnifying one), the four under-barrel parts, the three barrel parts, and have a **stock slot**: empty = drawn
  out ("Stock extended"), `collapsed` = pushed in (faster to aim and move, more recoil). In the file the stock is a
  part of its own (`stock_lod0..2`) and `ap_stockin` says how far it moves; `guns.js` moves it in first person, on a
  figure, in the welded far levels and on the Gunsmith's bench (`userData.stockZ`, `butt`). Small parts of their own
  (`OWN_PARTS`: the MP5's `cock`, the MPX's `charge` and `bolt`, near and mid levels) are drawn where they are modelled
  and handed out as `userData.parts`; nothing moves them yet (the M4A1 moves only its magazine, in a reload). `CREW_GUNS` (placeholder):
  12 in 100 computer-controlled marines of a nation carry its buyable main gun (`loadout.crew`, rolled last so the
  older rolls are unchanged), and 10 in 100 its machine pistol in place of the pistol (rolled after that).
  **The machine pistols** (the second buyable pair: TEC-9 for Extro, MAC-11 for Aethia; 8,000 Credits or 40 kills
  with the nation's pistol, placeholders; class `mpistol`) are SIDEARMS: `slot: 'side'`, carried in place of the
  pistol, drawn with 2, automatic, held like a pistol in two hands (`MODELS.<id>.pistol`; the firing hand fitted to each grip, `tec9Grip` / `mac11Grip` in handposes.js `PISTOL_BY`, the support hand the pistol's;
  the file's origin over the front strap of the grip). Sights by the pistols' rule (Red Dot B, Reflex A, Reflex C,
  pistol-sized files); the MAC-11 also takes the four Holo variants (full-size files on its top rail). TEC-9: laser
  or flashlight, NO barrel slot, no stock. MAC-11: laser or flashlight, suppressor or muzzle brake, and a stock slot
  that works the other way round from the SMGs': empty = "No stock" (the default), `wirestock` = the wire stock
  fitted (less recoil, slower to aim). Its stock is a part of the gun's own file (`stock_lod0..2`) drawn ONLY when
  fitted (`MODELS.mac11.stockOn`, exported as `STOCK_ON`); its suppressor is its own model, the big two-stage can
  (`att/mac11_supp.glb`, `MODELS.mac11.parts`, exported as `GUN_PARTS`; tools/weapons/attachments.py `mac11_supp`).
  Both have `cock` and `bolt` as parts of their own. A machine pistol says where it ends at the back
  (`MODELS.<id>.rear`, `stockRear` -> `userData.rearZ`): the Gunsmith's bench centres and sizes it by that. With the
  stock fitted a FIGURE holds the MAC-11 in to the shoulder (`MODELS.mac11.stockButt` becomes `userData.butt`); in
  first person it stays at a pistol's distance, the stock running back out of the picture. Held fire keeps a gun's stated rate: the cool-down carries over what was left when it ran
  out within a step (`Soldier.shoot`, `stepDt`); before, whole 1/60 s steps made 9 a second fire as 8.57 and 12 as 10.
  Nothing is carried after a pause (no faster first round, no faster tapping). An unlock is `{ credits, challenge: { kind, n, text } }`: either one unlocks it.
- **Sights: types and variants.** The non-magnifying sights are three TYPES in `SIGHT_TYPES` (Red Dot, Holo, Reflex),
  each with letter VARIANTS (Red Dot A B C, Holo A B C D, Reflex A B C). A variant is a housing and a reticle shape and
  nothing else: there is ONE stat block a type and none on a variant, so stats cannot differ within a type. The ten
  variants become `ATTACHMENTS` entries (`holo_b`: `type`, `letter`, `housing`, `shape`, `reticle`, `file`, `was`). The
  type's `unlock` (per gun: Credits or a challenge) brings the type's first variant that fits the gun (`sightBase`: A on
  a rifle, Red Dot B on a pistol); any other variant is cosmetic, its own `look` unlock on top (999 Credits or a
  challenge: placeholders). Read both through `unlockFor(gun, sight)` (`needs` = the type that must come first).
  Which gun takes what: rifles all ten plus the ACOG, the 2x and 2.5x Compact, the 3x and the 4x Prism (item 8); pistols
  Reflex A, Reflex C and Red Dot B only. The A of each type is called by the type's plain name (Red Dot, Holographic,
  Reflex; the Holo type is "Holographic" since item 8); B, C, D keep their letter.
  Magnifying sights (ACOG 1.5x, 2x / 2.5x Compact, 3x, 4x Prism, and the 4x and 6x / 12x of guns not built) are plain entries with `zoom` above 1.
  The old sights map by `was`: holographic -> Holo A, reflex -> Reflex A, cobra -> Red Dot B (`OLD_SIGHTS`).
- **Buying with an account:** signed in, the Credits are the server's, so the server sells: the Gunsmith and the
  Armory ask `loadout.quote(...)` what a purchase would be (`gun.mp5`, `att.m4a1:holo`, `ret.green`, `shield.heavy`,
  `melee.karambit` and its price) and `store.buyArmory(id)` posts it to `/armory/buy`; the server checks the balance,
  takes the Credits and answers with the account's `owned` list, which REPLACES the bought lists here
  (`loadout.adoptServer`: an account starts fresh, a guest's purchases stay with the guest's save). The server's price
  list is generated from `js/core/arsenal.js`: **after adding a gun, an attachment, a shield or a melee weapon, or
  changing a price, run `node tools/gen-armory.mjs` in `C:\dev\steel-tide-server` and deploy it**, or signed-in
  players are told the server does not sell the new thing yet. Every refusal has words (`loadout.why`,
  `store.whyNot`): never a bare "could not".
- **Owned and carried:** `js/core/loadout.js`, kept in `save.data.econ.guns` (bought guns, attachments as
  `gun:attachment`, reticle colours, challenge counters, the loadout per nation). An old save has no block and gets the
  defaults. Credits go through `econ.spend`. Challenge counters advance in `Unit.kill` (`js/sim/unit.js`) from the
  player's own kills with a gun. Real-money items (`money: true`: Prismatic) cannot be bought: "Coming soon". An
  `exclusive` reticle colour (Candy Cane: the advent calendar's day 10 prize) has no price and is owned only once its id
  is in the save's `ret` list. Sights: `gun:<type id>` = the type is unlocked on that gun, `gun:<variant id>` = a cosmetic
  variant is (`ownsType`, `ownsAtt`); `migrate()` carries an older save's three sights, unlocks and fits over on every load.
- **In battle:** `js/sim/soldier.js`. `u.guns` (two carried guns, each with `st` = `gunStats()`, its own `mag` and
  `reloadT`), `u.w` the one in hand, `u.selKey` `'main'` / `'side'` (1 / 2, the wheel, WEAPON), `u.ads`, `u.spread()`,
  `u.lightOn`. `setLoadout(loadout.carry(nation))` for the player (`js/world/battle.js`), `loadout.crew(nation)` for
  marines worked by the computer. A shot sets `noiseT` / `noiseR` (who hears it: `knows()` in `js/sim/ai.js`) and,
  unless suppressed, `flashT` / `flashR` (`world.detects` returns `'flash'`; the radar draws a ring).
- **Recoil (run 6B of the Mega Build, our own design, every number a placeholder):** `RECOIL_RULES` and `RECOIL` in
  `arsenal.js`. The VIEW climbs by the `recoil` stat a round and drifts sideways by `drift` (a stat: grips change it) times
  the gun's own pattern `side` (a knot every `knot` rounds, repeating, the same every burst so it can be learned), plus a
  small random share; the first rounds kick `first` of a full one, growing over `build` rounds (`js/sim/player.js` foot()).
  `during` of the climb settles while firing; once no round has come for `rest` s, the gun's `recover` share (a stat:
  stocks change it) is back, at `rate`/s; pulling down uses it up (no overshoot). The soldier keeps `burstN` (rounds in
  this burst); the player's aimed scatter is `firstShot` of the `ads` stat on the first round, + `bloom` a round, up to
  `bloomMax` (`spread()`, `bloomNow`; `bloomShot` = what the last round was fired with; the HUD's cross shows it). The
  GUN in the hands (`js/sim/v2/fpview.js`) punches `back`, rises `rise` and twists `twist` toward the pattern's side,
  scaled by the fitted recoil against the bare gun's; a short view shake (`shake`, the Head bob setting scales it) is in
  `footView`. The Gunsmith shows Vertical kick, Side drift and Recovery bars, and a part's card lists its recoil changes in
  percent. `tools/tests/recoilshots.js` draws sprays at 15 m, first-shot numbers and first-person kick strips.
- **Models:** `js/units/v2/guns.js` `buildGun(id, fit, { lod, fp, ret })`: a file from `assets/weapons/` when
  `assets/weapons/index.json` lists it (the two rifles, the two pistols and all sixteen attachment files, made by the
  Blender scripts in `tools/weapons/`), else a code-built stand-in (any file that fails to load). A pistol takes its
  own pistol-sized file of a part the rifles also take (`att/p_<id>.glb`, `PISTOL_PARTS`); the attachment's id,
  stats, price and unlock are the same.
  **docs/WEAPONS.md is the contract** (axes, origin, `ap_*` nodes, the `reticle` plane, budgets) and says how to
  rebuild a file. Weapon files are never fetched at game start: they are asked for at the first real need
  (`guns.need()`: the player is a marine, the Armory shows a marine or the Gunsmith, or a marine is drawn near the
  camera after the player has deployed), the stand-in is drawn meanwhile, and `guns.onLoad` tells the holders (first
  person, every armed figure, the Gunsmith's bench) to rebuild once. Phones and Fast Graphics take the copies in `assets/weapons/m/`
  (`tools/mobile/build.py -- --weapons`). Every sight has a model file of its own id (`att/reddot_a.glb` ... `reflex_c.glb`,
  `acog`, `compact2`, `compact25`, `scope3`, `prism4`; a pistol's three are miniatures, `p_reflex_a`, `p_reflex_c`, `p_reddot_b`), all built by
  `tools/weapons/sights.py`; the code-built housings (`ATTB`) are only the fallback when a file is missing. A file's
  `glass*` meshes are drawn with `sightGlass` (see-through, tinted, a coating that shifts blue to amber; no reflection
  on phones or Fast Graphics). `scopeEye` is the scope shadow: `fpview.js` sets how far the eye is off a magnifying
  sight's axis, and its zoom eases in and out (`js/sim/player.js`). `?assets=m` forces the phone files. A magnifying sight's lens is drawn first and masks the gun behind it. First
  person: `js/sim/v2/fpview.js` (it also owns the ONE flashlight spot light, the player's, hidden when off). Third
  person: `opts.gun` / `setFigureGun` in `js/units/v2/human.js`.
- **Reticles** are ONE shader on the sight's plane, no textures (`RF` in guns.js; `uKind` = the shape's place in
  `RETICLE_SHAPES`: ten wholly lit shapes for the ten variants, the ACOG's lit ring and chevron over black stadia, the
  telescopic's black etched lines with a lit centre dot, two arcs and a segmented outer ring). ETCHED lines are always
  black; LIT parts take the reticle colour and glow, and are a term of their own in the shader (`emis`, `uGain`) for a
  later night-vision pass to keep. A gradient runs ACROSS the lit parts (first colour at the top), `bands` repeats the
  two colours on a slant (Candy Cane), Prismatic is a slow rainbow wave, No Reticle lights nothing (etched lines stay).
  THIN AND SMALL (item 8): sizes in `RETICLE_SIZE` (arsenal.js): a dot about 3 pixels, lines about a pixel, rings 12-24
  pixels from the middle at 1080p, glow at most 3 pixels, never a filled shape; drawn up to 2.2x larger in angle on a
  coarse (phone) canvas so rings stay rings. Brightness follows the background a little (`reticleAdapt`, fpview.js).
  Kinds 0 to 9 are collimated; the lens kinds sit on the lens's axis.
  A new shape: a name in `RETICLE_SHAPES`, a branch in `RF`, its reach in `RETICLE_REACH`, a drawing in
  `js/ui/sighticons.js` `GLYPH`, and `tools/tests/guncheck.js` `reticles()` checks it in every colour.
- **How a gun is held** lives with its model (`MODELS` in guns.js; `file: {}` holds the numbers used while the file
  is drawn): `wristR`, `hip`, `butt`; a long gun's left hand cradles the handguard (`cradle`), takes a fitted grip,
  and moves back behind a laser or flashlight (`back`); a pistol is held in two hands (`hand`, `wristL`, `armsZ`).
  A figure aiming lifts the gun until its sight line meets the eye (pose key `eye` in human.js). A figure's gun at
  the mid and far levels is ONE mesh with vertex colours taken from the file's texture (`mergedGeometry`;
  `guns.setMerge(false)` undoes it for measuring); the first-person gun and the near level keep their parts.
- **The Gunsmith** is an Armory tab (see "Hangar and Armory" below): `js/ui/gunsmith.js`, drawn by `js/ui/menus.js`
  from the shared Hangar parts. On its bench a fitted laser shows its unit but never its beam or dot. The sight slot is
  two lists of cards, NON-MAGNIFYING and MAGNIFYING (`sightCards`: name, lock state and price, a selection circle, and
  the sight's icon from `js/ui/sighticons.js`: a white silhouette drawn as SVG with its reticle in the player's colour).
  The mouse over a card shows that sight on the bench (`gunsmith.hover`); a click selects it (fits it when owned); by
  touch the first tap shows it, a second tap on the same card fits it. The Reticle page's picture is
  `js/ui/retpreview.js`: the chosen sight's own reticle, large, through its housing over a painted sky and sea, drawn by
  the game's renderer with the sight's own material into a corner of the main canvas before the frame and copied to the
  page's canvas (no second graphics context); a row of small icons picks the sight it is seen through.
- **Touch:** WEAPON changes gun, AIM is the sight, `light` (LIGHT) shows only while the gun in hand has a flashlight,
  SHIELD only while a shield is carried.
- **To look and to check:** behind the passcode lock, `dev.gun(mainFit, sideFit, reticle)` and `dev.aim(true)`;
  `dev.uishot(name, dir, 2, true)` keeps the first-person gun in the picture. `node tools/tests/guncheck.node.mjs`
  (config: sidegrades, every attachment has a cost, the owner's reticle table, the sight types and their rules), and
  `guncheck.js` `await run()` on a `?devtest&auto=marine` page (switching, magazines, unlocks, loadouts, an old save's
  sights carried over, every sight aimed with its reticle on the middle of the screen, effects, the crews' guns; it
  works on a copy of the save and puts the real one back), `await armory()` on a title page (the Armory, the sight
  picker by mouse and by touch, the Reticle page) and `await reticles()` on any devtest page (the shader's own pixels:
  every shape in every colour). Pictures without the lock: `tools/tests/sightshots.js` (`aimed`, `sheet`, `grounds`,
  `icons`, `frame` for milliseconds a frame aimed through a sight). The files themselves: `node tools/tests/gunfiles.node.mjs` (the contract,
  and guns.js putting every fit of all four guns together), and `blender -b --python tools/weapons/fitcheck.py -- <folder>`
  (pictures of each rifle fitted, from the side and through every sight with the first-person camera's numbers).
  **Look through every new sight in the game** (nothing may lie between `ap_eye` and the `reticle` plane), and look
  at the hands from outside the first-person scene (render the `fpview` scene with a camera of your own).


## Shields

Two shields a marine can carry (Heavy Ballistic Shield 8,999 Credits, Tactical Shield 5,999: the owner's prices).

- **One config block:** `SHIELDS` in `js/core/arsenal.js`, beside the guns. Every number, name and trade-off is there,
  with `placeholder: [...]` naming the keys the owner has not set (sizes, speeds, cover, scatter, the cracking of the
  glass, the computer-controlled marines' `SHIELD_AI`). The owner's: the prices; the Heavy's 3.5 s to raise and to put
  away, and no firing, sprint, jump or crouch behind it; the Tactical's pistol only, no sprint, crouch allowed and
  about 0.3 s between hip fire and aiming. The model's own measures (`w`, `h`, `t`, `bow`, `win`, `gripL`, `gripR`) are
  in the config AND in `DIMS` in `tools/weapons/shields.py`: change both together.
- **Owned and carried:** `js/core/loadout.js` (`econ.guns.sh` = shields bought, `load[nation].shield` = the one in the
  slot, `''` for none; an older save has neither and carries none). Bought with Credits in the Armory's Loadout
  (`shieldList` / `shieldInfo` in `js/ui/menus.js`); nothing here touches real money.
- **In battle:** `js/sim/soldier.js`. `u.shield` is `null` or `{ id, cfg, want, k (0 on the back .. 1 raised), up (it
  covers), busy, aim (the Tactical: 0 hip .. 1 over the corner), rect, marks, stage, hits, ver }`. `setShield(id)`,
  `toggleShield()` (G, or the SHIELD touch button: `shield` in `DEFAULT_KEYS` and in `js/ui/touch.js`), `shieldStep`
  (what it forbids each frame), `switchTo` (the Tactical brings the pistol out and puts itself away when the main gun
  is asked for; the Heavy allows no gun). While `k` is between 0 and 1 there is no cover and no firing.
- **The hit test** is pure arithmetic in arsenal.js, so Node can check it: `shieldRect(id, crouch, aim)` is where the
  slab stands in the marine's own frame (its middle, half sizes, its cant while aiming), `shieldRound(...)` says what a
  round does: `'stop'` (the slab takes it), `'hit'` (it reaches an open part: legs under the standing Tactical, the head
  while aiming, the very edges of the shoulders crouched), `'past'`, or `'open'` (not from the front: the shield plays
  no part). `js/sim/weapons.js` asks `u.shieldTest` for every round that would hit a marine with a raised shield, the
  player's and the computer's alike, so it is fair both ways. Only rounds up to `stops` damage are stopped (every
  marine's gun); `blast()` still hurts (`blast` share) and calls `u.knock` (a shove that dies away).
- **Models:** `js/units/v2/shields.js` `buildShield(id, nation, { lod, fp })`: a file from
  `assets/weapons/shield/<id>_<nation>.glb` when `assets/weapons/index.json` lists it under `"shields"` (made by
  `blender -b --python tools/weapons/shields.py [-- heavy|tactical aethia|extro --probe --preview <folder>]`: meshes
  `shield_lod0/1/2` and `glass`; origin the middle of the bottom edge, the face toward -Z), else a code-built stand-in.
  Never fetched at game start: `shields.need()` (the player carries one, the Armory shows one, a carrier is drawn near
  the camera after the player has deployed). Phones and Fast Graphics take `assets/weapons/m/shield/`
  (`tools/mobile/build.py -- --weapons`). `shieldDamage(group, S)` paints impact marks (one instanced mesh a shield,
  made at the first hit) and the Tactical's cracked window (a small canvas picture per cracked pane).
- **Third person:** `setFigureShield`, `shieldPose`, `shieldGun` in `js/units/v2/human.js` (`animateSoldier`'s
  `ex.shield`): on the back when down, and raised it stands exactly where `shieldRect` has it. **First person:**
  `shieldView` in `js/sim/v2/fpview.js` (the window in front of the eyes; the Heavy hides the gun).
- **Computer-controlled marines:** `loadout.crew()` gives `SHIELD_AI.share` of them a shield; `MarineAI` in
  `js/sim/ai.js` raises the Tactical for a known enemy near by (and fights on with the pistol), the Heavy only while
  rounds come in from the front, and lowers either after `SHIELD_AI.hold` seconds of quiet.
- **HUD:** `#h-shield` (`shieldInfo` in `js/ui/hud.js`): a ring that fills while it is raised or put away, then "SHIELD UP".
- **To look and to check:** `dev.lineup([{ nation, state, shield: 'tactical', aim: 1, up: 1, marks, stage }, ...])`
  (no passcode); behind the lock, `dev.shield(id, up)` and `dev.shieldHits(n, glass)`. `node
  tools/tests/shieldcheck.node.mjs` (config and hit geometry) and `shieldcheck.js` `await run()` on a
  `?devtest&auto=marine` page (buying, both shields in the player's hands with real rounds from all round, explosions,
  the computer-controlled carriers; it works on a copy of the save and opens no lock).
- **Known, and not changed:** a round fired at a marine who stands on a ship of his own side is taken by that ship's
  hit box, which reaches above its deck (`Unit.hitTest` in `js/sim/unit.js`, the carrier's box tops out 2 m over the
  flight deck), so on his own deck a marine is only hit by explosions; on an island or an enemy deck rounds reach him
  and his shield as written above. `shieldcheck.js` sets the ship's box aside for the rounds it fires.
- **Also known:** the crouched figure's head is drawn higher than the crouched hit box (1.25 m), so a crouched carrier's
  helmet shows above the Tactical's top edge although no round can hit it there.

## Melee

Six melee weapons in the owner's table (Navy Knife, Machete, Tactical Hatchet, Karambit, Butterfly Knife; Excalibur is listed
and NOT built: `ready: false`, "Not available yet"). **Every strike that lands kills in one.**

- **One config block:** `MELEE`, `MELEE_RULES`, `MELEE_AI` in `js/core/arsenal.js`, beside the shields. The owner's: the
  names, prices and descriptions (word for word), one strike kills, the bigger hit area of the Machete and the Tactical
  Hatchet, the Karambit and the Butterfly Knife having the Navy Knife's numbers. Everything else is a placeholder
  (`placeholder: [...]`): reach, width, every timing, the computer-controlled marines' chance and cool-down.
  `meleeHits` and `meleeBlocked` are pure arithmetic there, so Node can check them.
- **Owned and carried:** `js/core/loadout.js` (`econ.guns.ml` = weapons bought, `load[nation].melee` = the one in the slot;
  an older save has neither and carries the Navy Knife). Bought with Credits in the Armory's Loadout, the melee slot.
- **Keys:** 3 (or the wheel, or WEAPON) takes it in hand as the third weapon; then fire swings (left and right in turn),
  aim is the second attack (a stab; a chop for the two heavy blades) and X / INSPECT (`inspect`) looks at it. Q / the MELEE
  touch button (`melee`) is quick melee: one strike from either gun and back to the gun, never the long draw.
- **In battle:** `js/sim/soldier.js`. `u.melee` = `{ id, cfg, held, quick, anim, t, len, hitAt, hit, next, n, seq, last }`;
  `switchTo(2)`, `strike('swing' | 'second')`, `quickMelee()`, `inspect()`, `meleeStep` (the clock, the sound cues, the
  strike landing at its moment), `meleeLand` (the nearest enemy marine inside reach and width dies). `u.w` stays the gun
  that was put away while the blade is in hand; `u.meleeOn` says a blade is out.
- **Shields:** a raised shield stops a strike that comes from its front (the same slab test as for a round); from the
  side or from behind it lands. Behind a raised or moving Heavy there is no striking at all; behind the Tactical quick
  melee is allowed, and asking for the melee slot puts the Tactical away first.
- **Computer-controlled marines** (`MarineAI` in `js/sim/ai.js`) quick-strike only at an enemy marine within reach, and only
  when their gun is empty, being reloaded, or the enemy is within `MELEE_AI.touch`.
- **Models:** `js/units/v2/melee.js` `buildMelee(id, { lod, fp })`: a file from `assets/weapons/melee/<id>.glb` when
  `assets/weapons/index.json` lists it under `"melee"` (made by `tools/weapons/melee.py`), else a code-built stand-in.
  Never fetched at game start (`melee.need()`). The same file holds how a weapon sits in a hand (`MOUNT`, `seatMelee`)
  and on the body (`CARRY`). In a hand the three small knives are drawn 12 to 30% larger than their real-size files
  (`MOUNT.scale`): the game's gloved fist is 12 cm across. **docs/WEAPONS.md has the file contract.**
- **Animations are data:** `js/sim/v2/meleeanim.js` (imports nothing): named keyframe tracks (hand, weapon, the
  Butterfly Knife's `blade` and `bite`, fingers, camera sway, sound cues) for every draw, inspect, swing, second attack
  and quick strike. `js/sim/v2/meleeview.js` plays them on first-person arms (the battle's, in `fpview.js`, and the
  Armory preview's own pair, in `menus.js`); `meleeFigure` in `js/units/v2/human.js` plays the same tracks on a figure
  seen from outside. The Karambit hangs on the first-person right index finger's own bone (`idxR`, `idx2R`: two bones
  added to the first-person arms only, `indexGeo` in human.js), so its spin is always about the ring on the finger.
- **Gun sound (run 6C, our own synthesis, every number a placeholder in `js/core/soundcfg.js`):** `audio.small(gunId, { pos,
  own, sup, inside, n })` from `weapons.fireGun` for every marine gun (`def.key === 'small'`): four layers per `GUN_SOUND[id]`
  (punch, crack, mech, tail), through the gun bus like the ships' guns (round the compressor, the Effects slider scales it).
  The tail is the shooter's place: `GUN_SOUND_RULES.deck` (slaps and a long wash) or `.inside` (close reflections, a short
  boxy ring) by `soldier.inside`. Beyond `farFrom` m: a distant crack (`far`) and a dull boom, late by the speed of sound.
  Suppressed: `sup` (quieter, duller, never silent). The player's spent case every `casing.every` rounds. The cues are
  `CUES` (made into `SOUNDS` entries): `magOut` / `magIn` / `charge` at `GUN_SOUND_RULES.reload` shares of a reload
  (soldier update), `equip` on a gun change, `dryFire` on an empty trigger, and the player's `hitTick` (a hit with a
  marine's weapon) and `kill` (`unit.damage`).
- **Tracers (re-checked in run 6C):** `weapons.update` draws each streak back from the round along its velocity, never
  past the muzzle; a round younger than `YOUNG` (its first step) is drawn from just ahead of the muzzle so the streak
  starts there and not metres out. `tools/tests/tracershots.js` (`marines`, `vehicle(type)`, `sheet`) forces tracers,
  fires and measures each streak against the muzzle, the gun's line and the shooter's body (first and third person,
  a ship's turret, the helicopter and the jet).
- **Sounds:** `swish`, `meleeBody`, `meleeHard`, `knifeDraw`, `ringSpin`, `knifeCatch`, `baliTick`, `baliClack` in
  `js/audio/audio.js`, all made in code. No gore: a struck marine falls like any other.
- **To look and to check:** `tools/tests/meleeshots.js` (`strip`, `held`, `sheet`, `outside`: pictures through the test
  server, no lock); `node tools/tests/meleecheck.node.mjs` (config, geometry, tracks, the files' nodes) and
  `meleecheck.js` `await run()` on a `?devtest&auto=marine` page and `await armory()` on any devtest page (they work on a
  copy of the save; `run()` ends by letting the player's marine be struck down and deploys a fresh one).

## First-person arms and hands

- **The model:** `assets/people/fparms.glb` (made by `tools/people/fparms.py`; the right arm, mirrored in the game for the
  left; the phone copy in `assets/people/m/` is made by `tools/mobile/build.py -- --arms`: the same model, its maps halved). Two layers in one skinned mesh: a ring-built sleeve ending
  in a folded cuff with an inner lip, and a glove (hand, gauntlet that runs up inside the cuff, knuckle pads, wrist strap)
  joined into one surface. Two detail maps drawn by the script on the model's second UV set (the arm unwrapped: angle round it,
  length along it): `fparms_n.webp` (folds, seams, stitching, pad edges, strap) and `fparms_orm.webp` (occlusion, roughness).
  Vertex colours carry the darker parts; the sleeve wears the
  uniform's cloth (`kit.cloth`, the nation's camouflage tile or the dyed colour) and the glove the uniform's glove colour.
- **In the game:** `js/units/v2/fparms.js`. The first-person arms are still a `buildSoldier(..., { parts: 'arms' })` figure
  and its shoulder, elbow and wrist bones are still posed by `holdRifle`, `poseArms` and `reachArm` in human.js: the new
  model hangs on those three bones an arm (`fparms.dress(arms)`, which hides the figure's own arm meshes), so where a gun
  sits and where the wrists go did not change. Bones added and driven by `fparms.apply`: `elbow` (turned by half the
  forearm's bend so the joint keeps its volume: three.js has no dual-quaternion skinning), `tw1` / `tw2` (since the wrist run half and
  all of the forearm's roll, WRIST.twist), `palm` (the cup), three bones a finger (`idx`, `mid`, `rng`, `pnk`) and the thumb's three.
  Until the file is in, the code-built arms are drawn.
- **Hand poses are data:** `js/sim/v2/handposes.js` (imports nothing): every finger joint of each named pose, in degrees,
  for the right hand. `gunHands(id, pistol, under)` names a gun's firing hand, the same with the finger on the trigger, and
  its support hand (the M4A1's handguard, the AUG's foregrip, the MP5's and the MPX's own fore-ends, a vertical or an
  angled grip; `FIRING` names a gun's own firing-hand poses); `MELEE_HANDS` and
  `SHIELD_HANDS` the rest. `fpview.js` sets them a frame (`fparms.set` / `mix`), eased between; a melee animation's
  `fingers`, `index` and `thumb` tracks open and close their own part of the weapon's hold (`meleeview.js`). The index
  finger lies along the frame and goes onto the trigger while firing.
- **Each hold's finger angles are fitted to its own handle** with `fit()` in `tools/tests/handshots.js` (every joint closed until
  its finger bone touches the weapon in the game): after moving a grip, a mount or a wrist point, run it again and copy the
  numbers. A vertical grip is held upright in the fist (`QVG` in guns.js); on a long gun the modelled right hand sits 3 cm
  further onto the pistol grip than the wrist point says (`GRIP_IN` in fpview.js). The AUG's model has no folding grip: its
  `foregrip` pose is a hand under the short fore-end.
- **Hands run 2 (3 Dec 2026): the holds are MEASURED.** `tools/tests/hands2.js`: `pads(hold)` gives each finger's and the
  thumb's distance to the grip's surface in mm (+ air, - cutting in; the gloved finger's radius taken off); `wrapFit(hold)`
  bends all three joints of each finger together until it meets the grip (so a finger wraps instead of bending only at the
  knuckle), then the two outer joints on until the pad touches; `thumbFit(hold)` lays the thumb on the grip and over the
  fingers (kept a finger's width off the index finger's axis); `triggerFit(hold)` lays the trigger finger straight along
  the frame, never in it. `all('after')` takes the close-ups of every grip type (Armory and first person). The knife holds'
  thumbs swing up to 130 degrees at the base about y: the model's thumb rests pointing along the fingers (meleecheck allows
  135 for that one number). In first person the Navy Knife, Machete, Hatchet and Butterfly Knife sit deeper in the palm
  (`MOUNT.seat` in melee.js, used by `seatMelee(..., fp)` only: the figure seen from outside keeps `MOUNT.palm`). The
  Butterfly Knife's tracks keep the index finger and thumb on the safe handle in every frame but the fan and the toss.
- **Hands run 3** (3 Dec 2026): the glove's hand is reshaped in tools/people/fparms.py (knuckles, joint creases, pads, a cupped
  palm, the thumb web; 9,000 glove triangles; `--prefix` renders the mesh close-ups and the wrist bends). Each long gun and
  pistol file's `ap_grip_r` (extras `grip: 1`) is the right wrist on the grip, read by guns.js as `wristR`
  (tools/weapons/gripnodes.node.mjs writes it without a rebuild); the hand's turns stay typed. The MP5 and TEC-9 seats moved
  (MODELS `file.wristR`). A shield whose handle is a level bar rolls the left hand by `gripRoll` and puts the wrist at
  `handOff` from the handle (arsenal.js; the Tactical: -90 degrees, [-0.03, 0.06, 0.06]); hands2.js `shieldSearch` measures it.
- **The Karambit** hangs on the modelled index finger's first bone (`MOUNT.finger2` in melee.js), its ring on the finger.
  Karambit run (4 Dec 2026): a new small model (tools/weapons/melee.py), drawn at true size; the reverse grip (the ring at the
  index finger's root, KG 0.58 in meleeanim.js, the fist upright, the blade hooked down out of its bottom); its own light
  (diagonal, alternating) and heavy (wind-up and hook) attacks with every finger closed and no after-images; its strikes
  reach along the blade's path (`strikeArc`, used by soldier.js meleeLand). First person lights the hand and blade with the
  view's own key light (fpview.js `key`, see "Look" below; it took over the old melee `fill` light), so the hand is never a
  dark shape against the sky.
- **Melee run (4 Dec 2026):** every ready melee weapon's strikes (both light swings, the stab or chop, quick melee from a
  gun) now reach along its blade tip's path: meleeanim.js `TIPS` (the tip in the hand's frame, one per weapon) and
  `strikeArc(id, anim)` (the bearings the tip sweeps from 0.08 s before the hit to 0.06 s after it, padded by `PADS`:
  0.26 rad for the Machete and the Hatchet, 0.2 for the rest). arsenal.js `meleeHits` keeps the old fixed cone only for a
  weapon without `TIPS` (Excalibur, not built). The plain attacks (`plain()`) were raised so the fist stays on screen (the
  Machete chop, the stab's draw-back); no animation has a blur track any more (no after-images); the Butterfly Knife
  attacks with its handles closed. Third person plays the same tracks (human.js), so its swing matches the first person.
  Pictures: covers mega-phase2 `m5-pair-*.jpg`.
- **Wrist run (4 Dec 2026): no twisted wrists.** human.js `armIK` (every arm: first person, third person, guns, blades,
  shields) splits the turn a pose asks of the hand against its forearm into a twist about the forearm (the roll: + palm up)
  and a swing (bend: + toward the palm; side: + toward the thumb). Limits in `WRIST` (js/sim/v2/handposes.js, placeholders):
  bend ±70, side ±25, roll -90 .. +90. First the elbow swings round the shoulder-wrist line (up to `swivel` 80 degrees, kept
  near last frame's place by `stick`) to where the wrist is least beyond its range; what is still beyond is held at the limit,
  the hand turning about the middle of its palm (`palm`: the wrist moves, so the palm stays on the handle) and the arm reaching
  again. The roll is the forearm's: on the first-person arm model (rig.tw) the forearm bone stays on its hinge and fparms.js
  gives tw1 half and tw2 (the cuff) all of it, so the hand has only bend and side against the cuff; a figure without twist
  bones puts `share3p` (0.7) on the forearm bone. Set `rig.wrist = {}` to read each arm's asked angles (tests).
  Re-posed: the Navy Knife, Machete, Hatchet and Butterfly Knife are seated the other way round in the fist (melee.js
  `MOUNT.grip`, TIPS moved with them) and held in front, the hand straight on a forearm that comes in from the lower right
  (meleeanim.js idle `hand.rot` and the new `arm.pole` track, 1.6: the elbow out to the side); the Karambit the same way with
  85 degrees of supination. Every animation key is now the held turn turned further about the camera's axes (`turnBy`), not
  angles added one by one. Pistols: the shoulders 28 cm behind the eyes (`armsZ`) and the support hand turned (`hand.l`); long
  guns: the support hand turned about its palm (`palmTurn` in MODELS). `tools/tests/wristshots.js` measures and pictures it all
  (`all('after')`, `strip`, `natural(id, bend, side, roll)` gives a hand.rot). Pictures: mega-phase2 `w-pair-*.jpg`.
- **To look:** `dev.hands()` on a devtest page (`js/sim/v2/handtest.js`: every pose, the elbow / wrist / finger sweeps, every
  uniform of both nations) and `tools/tests/handshots.js` in a battle (`holds`; `close`: the camera on the hand, in section along the handle). `node tools/tests/meleecheck.node.mjs`
  checks the poses and the arm file too (60 checks, eight of them the hands').

## Hangar and Armory

Two main-menu screens side by side on the title screen (`.menurow`), both in `js/ui/menus.js` and both built from the
same parts (`.unitsel`, `.unitlist`, `.hitem`, `.unitinfo`, `.hact`, the turntable `showroomSet` / `renderShowroom`).

- **Hangar (`hangar`): ships, submarines and aircraft only.** Tabs Paint, Emblems, Names (`hg.tab`). Nothing a marine
  carries or wears is listed here; a line under the list opens the Armory.
- **Armory (`armory`): marines only.** State `am = { tab, slot, kind }`; it shares the Hangar's nation, selection,
  purchase messages and turntable (`hg`), so `shop()` (either screen is open) and `tabNow()` (the tab as the shared
  parts read it) are what the shared code asks. Tabs: **Loadout** (`LOADOUT_SLOTS`: primary, pistol, melee, shield,
  night vision, parachute; a gun slot shows the gun carried with its fitted parts and "Open in the Gunsmith"; a slot
  whose item is not built says "Not available yet", never "Coming soon": those words are kept for real-money items),
  **Gunsmith** (`js/ui/gunsmith.js`, moved whole) and **Outfits** (Helmets, Uniforms, Accessories: `am.kind`).
- **The studio** behind the Armory (item 9, replacing the locker room of boxes) is `js/ui/studio.js`, one "display
  case" for the Loadout, the Gunsmith and the Outfits: a screen-space vignette backdrop (centre to near black), an unlit
  floor fading into it, a lathe-turned dark-metal turntable with a glow ring and a soft floor halo in the rim colour, a
  contact shadow (in `show.pivot`, so a gun's long shadow turns with it), a white key light from above-front and a rim
  light from behind (Aethia blue, Extro orange, eased over `rim.ease` s when the nation tab changes), a haze glow,
  faint blurred racks far back and an edge vignette quad. Every number is in `STUDIO` (all `placeholder`). Sizes are
  in pedestal radii: `armoryLook(on, bench, nation)` calls `studio.place()` so a marine stands on a 0.75 m pedestal and
  a gun hovers over one half its length across. `studio.render()` replaces the plain render in the Armory: on PC
  presets it first draws the item and the turntable mirrored under the floor (the subtle reflection: the floor is
  drawn over it at `1 - floor.reflect`); on Mobile, Fast and Low that pass and the racks are skipped (about ten flat
  draws in all, frame time unchanged at 740x360). The item turns by itself (`turn.speed`, slower for a gun), stops
  while dragged (mouse or touch, `hg.drag`) and starts again `turn.resume` s after the last touch or a new item
  (`studio.hold()`). Built the first time the Armory opens; no files, nothing at game start; `menus.showing.room` is
  the studio. Pictures and frame times: `tools/tests/studioshots.js` (`go`, `shot`, `frame`, `all`, `pair`, `strip`).
- A new marine item goes in the Armory; a new vehicle look goes in the Hangar. Text that sends a player to either
  place: the title buttons, How to Play (both versions), the Pay and Get Credits screens, `store.html`, the marine's
  blurb in `js/core/config.js`.

## Touch and mobile (since Phase 1.5)

Every later phase must also work on a phone: check it at a phone size before pushing.

- **Who is a phone:** the inline script at the top of `<body>` in `index.html` (the same rule as `js/gfx/perf.js`): a touch
  screen and either a finger as the main pointer or a mobile browser. It sets `html.mobile` (and `html.tablet` when the
  short side of the screen is 600 px or more). A laptop with a touch screen stays a PC. `?mobile=1` / `?mobile=0` forces it.
- **One input, three hands.** `js/core/input.js` holds the state every control feeds: keys and mouse as before, plus what
  the touch layer adds: `input.act(action, down)` / `input.hitAct(action)` (the same action names the key bindings use),
  the joystick `sx`, `sy` (read through `axis()` and `on()`), the look `tx`, `ty` in radians, `tlmb` / `trmb`, the plane
  throttle slider `thr` / `ab` and the helicopter collective `coll`. `js/sim/player.js` reads only `input`, so it never
  knows which hand a command came from. `input.mode` is `'touch'` or `'mouse'`: touch on a phone from the start and on any
  device from the first touch pointer; back to mouse after about a second of real mouse movement or key presses with no
  finger down (never on a phone). Pointer lock is never asked for while the mode is touch (`input.lock()` then only
  marks the game as running). Pointer Events with `pointerType` are used throughout, never the old touch events.
- **The controls:** `js/ui/touch.js`. `CONTROLS` says what each control is (icon, label, the action it drives, `hold` /
  `tap` / `toggle` / `fire` / `slider` / `call`, and `when(c)` it shows); `LAYOUTS` says where each unit class (`ship`,
  `sub`, `jet`, `heli`, `soldier`) has it by default: `[control, anchor, x, y, size]`, the centre measured from a corner of
  the safe area in units of 1% of the screen height (capped at 480 px). **To add a button: one entry in `CONTROLS`, one row
  in each class's `LAYOUTS` list.** Icons are inline SVG in `ICON` (no emoji, no files). Contextual actions (E, T, U, B)
  show when the HUD prompt names their key (`c.k.has('E')`); `hud.promptFilter` rewrites `<kbd>E</kbd>` and friends as the
  button names while the mode is touch. The SHIELD control (a tap raises the shield, a tap puts it away) shows only while the marine carries one (`u.shield`).
  The left 45% of the screen is the floating joystick, the rest is look-drag; ships and submarines need a firm push for
  the throttle (`STICKS`). A finger that leaves or is cancelled always lets go of what it held (`releaseAll`).
- **Options and layouts are per device**, in localStorage key `steelTide.touch.v1` (not in the save, so an account never
  carries one phone's layout to another): `touch.opts` (`gyro`, `assist`, `haptics`, `sens`, `opacity`) and
  `layouts[class][control] = { a, x, y, k }` (anchor corner, offset, size factor). Customize controls (Settings) is the
  touch layer in its editing mode under a small panel (`customizeOpen` / `customizeClose`).
- **Gyro** (off by default) turns the view by the angle the phone turns (`deviceorientation`, turned into the screen's
  axes with `screen.orientation.angle`); iPhones need `DeviceOrientationEvent.requestPermission()` inside a tap, and a
  refusal switches the option back off with a message. **Aim assist on touch** (off by default) slows touch look to 55%
  while an enemy is under the reticle and pulls slightly toward it only while a finger is moving the view; the mouse is
  never touched by it. **Vibration** uses `navigator.vibrate` (iPhone Safari has none: the row says so).
- **The screen:** `js/ui/phone.js`: the rotate screen (`#rotate`, shown for `html.mobile.portrait`; the battle pauses under
  it and resumes when turned back), fullscreen and a landscape lock on the first tap of Play / Deploy / Resume where the
  browser has them (not on iOS; nothing depends on it; skipped with `?nolock`), pause on `pagehide`, no pinch zoom, pull
  to refresh or double-tap zoom, and the two tap stand-ins for hover: a `title` or `data-tip` shows as a bubble, and a
  subscriber badge or name (or anything marked `data-glint`) gets the class `tapped` for 2.5 s and its picture reloaded.
  **A hover effect written later must also apply under `.tapped`.**
- **Layout:** `css/touch.css`. `html.mobile` raises the UI scale (`--u`), gives 44 px tap targets, and lays out the
  menus and the HUD for a landscape phone (667 x 375 to 932 x 430) and tablets; safe areas are `--sl`, `--sr`, `--st`,
  `--sb`. **A new screen built from the shared parts (`.screen`, `.panel` with `.actions`, `.btn`, `.seg`, `.row`,
  `.stat`, `.switch`, `.unitsel` with `.unitlist` and `.unitinfo`) is touch-friendly without rules of its own:** panels
  scroll with a swipe and keep their `.actions` in reach, and the main button of a details column stays in view. Give
  anything else that scrolls `data-scroll`, or the page will not let it move. No information may be hover-only.
  `html.touch-on` (the touch controls are up, on any device) hides the keyboard hint line.
- **How to Play** has a touch version and a keyboard version (`howtoTouch` in `js/ui/menus.js`), picked from `input.mode`
  with a switch: when a control changes, change both.
- **Checks** (a `?devtest` page; `resize_window` to 740 x 360, or `?mobile=1` at a tablet size):
  `dev.touch` (`js/ui/touchdev.js`) makes touch pointers: `tap('fire')`, `down` / `move` / `up` / `cancel`, `stick(fx, fy)`,
  `look(dx, dy)`, `slide('thr', 0..1)`, `click(selector)` for menus. `dev.uishot(name, dir)` saves a picture of the whole
  page (game and HTML) through the local test server. `tools/tests/touchcheck.js`:
  `const m = await import('./tools/tests/touchcheck.js'); await m.all('aethia')` plays every unit type by touch and
  asserts on game state; `await m.layoutAll()` reports any HUD box under a control, any two controls overlapping, any
  control under 44 px or off the screen. Run both at 667 x 375, 740 x 360 and 932 x 430 after touching the HUD or a layout.
- **Only a real phone can show:** iPhone Safari (no Fullscreen API, the address bar and `100dvh`, the notch insets, the
  motion-permission prompt, audio starting on the first tap), Android Chrome's fullscreen and orientation lock, real
  multi-touch and palm rejection, vibration strength, and whether the gyro's directions feel right in both landscape ways.

## Look: gun lighting, screen effects, time of day, rain (item 7 run B, 4 Dec 2026)

- **Numbers:** `LOOK` in js/core/config.js (all `placeholder: true`), sample counts per preset in `QUALITY` (`ssao`, `rays`,
  `finish`). Tone mapping stays ACES filmic (renderer.js; exposure per time of day). WebGPU: not done. The game is on
  three.js r180's WebGLRenderer with EffectComposer, ShaderMaterial and onBeforeCompile shaders everywhere (ocean, sky,
  clouds, reticles, rain); WebGPURenderer needs TSL node materials and its own post chain, so a switch is a rewrite of every
  custom shader, not a flag. Left for later.
- **The gun in hand** (js/sim/v2/fpview.js `lights`): the world sun at `vm.sunShare` of its strength, the sky light, the
  environment x `vm.env`, plus a **key** light (behind and above the right shoulder) and a cool **rim** light (ahead, left),
  both fixed in the view: strength = own number + a share of the world sun, so the gun is lit at sunset, in rain and in shadow.
  Its own field of view: `vm.fovHip` / `vm.fovAds` (was 58 / 46).
- **The effects pass** (js/gfx/look.js `AtmosPass`, High and Ultra only: the effects chain's picture now has a depth
  texture): SSAO from depth (QUALITY ssao samples), height haze warmer toward the sun, screen-space god rays (QUALITY rays
  samples; light only from open sky near the sun, so the island, aircraft and rotors cast streaks; strongest with the sun
  low and in front, none in rain), the wet deck (rain: level surfaces above 3 m darkened, mirroring the grey sky, puddles and
  ripple rings fixed to the ship underfoot via `gfx.deck`), and a slight depth of field while aiming (`gfx.aim` = the
  sight's travel; focus = what is at the screen's middle). Chain: RenderPass, AtmosPass, bloom, motion blur, OutputPass.
- **Grain and vignette** (`gfx.finish()`, Medium and up, not under water): one blended triangle over the finished frame,
  drawn by main.js after the first-person gun, so the gun gets them too.
- **Time of day and weather** are settings (`timeOfDay`: map | day | sunset | night, `weather`: map | clear | rain; at the
  battle set-up under Choose your nation, and Settings > Graphics). 'map' takes the map's own (`MAPS[id].look`, handed
  over by `gfx.setMapLook`); `gfx.wantLook()` resolves them. Night: the moon is the light, the sky shader's sun below the
  horizon (`skyElev`), stars and the moon's disc (weather.js), lit windows and lighthouse beams (`lights`), the sea's own
  colour dimmed (`water`, ocean uLum), the edge curtain too. Rain at night is `LOOK.time.rainNight`. Saves from before the
  maps had Midday / Clear and are moved to 'map' once (`lookV`). `gfx.setLook(tod, rain)` moves the sun, sets the three skies, lights, air colour, exposure, the water's glint
  (`gfx.sunGlint`) and redraws the reflections; `gfx.render` calls it when a setting changes. Under water and back keeps the
  look's own sun, sky light and fog (`gfx.base`). Rain on every preset: streaks drawn around the camera (`makeRain`, none
  while indoors: `gfx.indoors`), grey sky, denser fog; the overcast sky, wet deck and ripples need High or Ultra.
- **Pictures and frame times:** `tools/tests/gfxshots.js` (`shot`, `frameTimes`, `presetShots`, `pair`). Frame times on the
  test PC (RTX 5070) are a few ms on every preset: they only compare presets; the effects pass costs under 0.2 ms at 1024 x 768.

## Mobile performance (since Phase 1.5)

- **Which device.** `js/gfx/perf.js` `device.mobile`: a touch screen AND (the main pointer is a finger with no hover, OR the
  browser says it is a mobile one; an iPad says "Macintosh" but has touch points). Never the user agent alone; a laptop
  with a touch screen stays a PC. `?mobile=1` / `?mobile=0` force it, `?preset=<name>` forces a preset for one page
  load, `?assets=m|full` the file tier. perf.js must import nothing (see the loading bullet).
- **The Mobile preset** (`QUALITY.mobile` in js/core/config.js) sits below Fast: 0.75 of the CSS size and never more than
  420,000 pixels a frame (`px`), 256 px textures, no shadows, no effects chain, the simple sea, view 6.5 km, near models
  given up at 0.3 x their distance, a fifth of the crew, a quarter of the particles, three wakes, every second parked
  aircraft (`parked`). On a phone or tablet "Auto" and Fast Graphics both mean Mobile; a preset picked by name in Settings is
  used as picked, but textures never go above 1024 and the picture never above about 1080p there (renderer.js `texSize`,
  `resize`). Ships and aircraft have only a near and a far model, so the near one is still drawn up close; people are
  drawn from their mid level (the small files below have no near level).
- **The quality guard** (perf.js `guard`; main.js feeds it the frame rate once a second): while a battle is being played
  and the page is in view it keeps 12 seconds; 10 of them under 27 frames a second and it goes down ONE notch, then waits
  6 s (5 s after a battle starts, 3 s after a pause or a hidden page). Notches: resolution x 0.85, x 0.7, then fewer crew
  and particles with a shorter view, then one preset at a time down to Mobile. It never goes up by itself; changing a
  graphics setting or switching "Auto-adjust graphics" off starts from the top. One notice the first time ("Graphics
  lowered to keep the game smooth", with "Keep quality" to switch it off). A phone remembers its notch
  (`settings.guardStep`) and starts the next visit one above it. `?devtest` pages never run it unless a test sets
  `__steelTide.guard.test = true`.
- **Small files.** `tools/mobile/build.py` (Blender, only for its WebP reader) cuts `assets/people/m/` and
  `assets/cosmetics/m/` out of the finished full-size files: no `_lod0`, textures halved (cosmetics 512, skin atlases
  1024 x 768), the mid and far levels byte for byte. RUN IT AGAIN after any script in tools/people or tools/cosmetics
  writes a file, and commit both. `assetTier()` picks the tier once per page load: `m` on Mobile and Fast, the full files
  otherwise; raising the quality shows a notice with "Restart now" (the full files come with the next start). On the
  small tier the standard items are waited for and the Hangar items follow one at a time behind the game (a figure that
  needs one sooner asks for it: `gear.load`).
- **Loading.** `js/core/loading.js` is the bar: scripts (15%, counted by js/boot.js), files (40%, by bytes:
  `loading.fetch` / `loading.track`), building (45%: main.js reports each step and builds the models one class at a
  time with a frame's pause between, so the bar is drawn). `js/boot.js` has its own `<script type="module">` after the
  import map and starts the people files while the engine is still arriving. It only runs early because boot.js,
  loading.js, perf.js and people.js import nothing from the engine: one import of config.js, save.js, util.js or three
  and it waits for all of three.js (that happened once). No service worker and no "?v=" on files: the browser's cache
  keeps them and asks the server whether they changed; a changed file is simply the same name with new contents.
- **Add to Home Screen.** `manifest.webmanifest` (fullscreen, landscape, start and scope `/steel-tide/`), icons and
  iPhone start-up pictures in `assets/icons/` (art: `node tools/icons/build.mjs`, then tools/icons/render.html on the
  test server turns the SVG into the PNG files), `js/pwa.js` the hint (phones only, title screen only, never again once
  closed or installed: localStorage `steelTide.a2hs`).
- **iPhone limits the code is written to** (WebGL 2, iOS 16 to 18): every canvas counts against one memory limit, so
  textures are painted once at the preset's size, scratch canvases are handed back (`width = height = 0`), and phones
  stop at 1024; half-float render targets are checked before use (sky cube falls back to 8 bits, the effects chain is
  built only when a preset needs it); a lost graphics context is survived (renderer.js redraws the sky cube and the
  reflection map: anything else drawn once into a render target must register with `gfx.onRestore`); no WebAssembly
  (Lockdown Mode) falls back to the JavaScript Draco decoder; `createImageBitmap` has an `<img>` fallback; sound left
  "interrupted" is resumed on the next touch (audio.js). New shaders: declare `precision highp float` in fragment code
  that shares a uniform with the vertex shader, no `gl_FragDepth`, no float (32-bit) render targets, no linear filtering
  of 32-bit float textures.
- **`?diag`** (js/diag.js, no passcode, nothing private): device, WebGL limits and extensions with pass or fail, format
  tests, what the game chose, start-up times, errors, and a render self-test (sea and sky, a ship, a person, the screen
  itself) with "Copy report". It opens even when the game fails to start. Ask for it first when a phone misbehaves.
- **Measuring.** `dev.bench(frames)` now includes Mobile. The test PC is not a phone: its numbers only compare presets.
  The Playwright Chromium in the Tin Hats tools folder can slow the CPU (`Emulation.setCPUThrottlingRate`, 4 to 6 for a
  mid-range phone) with the real graphics card; that measures the game's own work, not a phone's graphics chip.

## Sea, islands and the edge of the area (item 10 run A, 5 Dec 2026)

- **Sea to the horizon** (js/gfx/ocean.js, numbers in `SEA`, `placeholder`): past the 26 km wave grid a far "skirt" disc
  runs to 400 km, curved down with the Earth (`earthR`), drawn first (renderOrder -3, depth pinned near the far plane, no
  depth writes) so it never clips anything. Both the grid and the skirt fade into horizon haze sampled from the sky cube
  (`gfx.skyCube`), so there is no straight cut or flat band. The cloud layer fades out above 3 to 4 km camera height.
- **Maps** (js/world/maps.js, `MAPS`): Aethian Outer Isles (`isles`), Ironport Strait (`strait`), Open Sea Storm (`storm`).
  Each: its islands (the first is the centre island with the marine pads), what is built on them (`marks`), levelled
  ground for factories (`flats`), oil platforms (`rigs`), `edge` kind, `sea` (swell height x, `ocean.setSea`), `fleetX`
  (the fleets' start squeezed toward the centre line), `look`, `air` (fog x and tint), `lightning`. Chosen at the battle
  set-up (`save.settings.map`; `?map=<id>` on a test page overrides it); `battle.start` calls `world.setMap(wantedMap())`,
  which rebuilds only on a change (about 0.1-0.5 s) and frees the old meshes; `app.play` starts a new battle when the map
  differs. Picking a map on the title screen moves the battle behind the menu at once.
- **Landmarks** (js/world/landmarks.js, `MARKS`): Aethia's villages (a chapel with a bell tower each), lighthouses with a
  keeper's house, docks, ruined forts; Extro's bunkers, factories (halls, smokestacks, tanks, a concrete quay with gantry
  cranes and container stacks) and oil platforms. Sites come from the island's heightmap and seed (+ - * / sqrt only);
  houses, walls, tanks, containers are solids (axis-aligned boxes or circles) in `is.solids`; trees and rocks stay out of
  `is.keep`. A quay and a platform deck are `world.blocks`: `world.terrain` returns their height, so marines walk on them,
  shells burst and ships stop; platforms are in `world.avoid` for the captains (ai.js). One merged mesh a island plus one
  unlit mesh for windows and lamps (`LOOK.time.lights`), hidden past `MARKS.far`; beams turn at night; flares flicker;
  smoke is camera-facing puffs moved on the graphics card. `is.sites` lists what was built (pictures: `siteShots`).
- **Islands** (js/world/islands.js, `ISLES` config): each island of the map has a `seed`; `generate(is)`
  builds its heightmap (in `world.setMap`) from integer hash value noise (only + - * / sqrt floor, no sin/pow, so every
  machine gets the same ground): warped outline with coves and headlands, hills, ridges, ragged cliffs on part of the
  coast, beaches of varying width, reef shelves. Pads and flats are flattened into the heightmap (each at its own `y`; flats keep land out to `land`). `heightAt` is the one height
  function: `world.terrain()`, walking, collision, grounding and the shore map all read it. Meshes are a dense even grid
  (diagonal picked per cell) in a THREE.LOD per island: near step from `QUALITY.isle` (cells of 5 m times the step),
  then `ISLES.lod` steps and distances. The ground material is a `MAT.island` clone with vertex colours (sand, wet sand,
  grass, rock by height and slope) and an anti-tiling two-scale map.
- **Shore map:** `shoreTexture` packs one 256 px height tile per island (-30 to 10 m) into an R8 texture;
  `ocean.setIslands` hands it to the sea shader, which draws shallows, sand, reefs, surf bands and wash from the real
  ground instead of circles.
- **Trees and rocks** (js/world/trees.js, `TREES`): palms near the beach, pines and broadleaf in forests with clearings,
  lone trees, boulders; placed by seed, instanced, near/far models swapped by camera distance (`QUALITY.treeNear`,
  `treeFar`). Trunks and rocks are solids in a 16 m grid per island (`is.sgrid`), read by `blockedWorld`.
- **Edge of the area** (js/world/edge.js, `EDGE`): the line is a rounded square (`outside(x, z)`, corner radius
  `round`). Past it a fog bank (default), a storm wall, or an Extro minefield with buoys (`edge.setKind`, set by the map).
  The scene fog thickens near the line (`gfx.edgeFog`). Crossing it shows LEAVING COMBAT AREA and a `grace` countdown,
  then damage (`burn`) only while the vehicle keeps heading out; mines explode on contact. Units are hard-stopped
  `EDGE.hard` past the line (unit.js). The radar and big map draw the real island outlines (`islandMask`) and the line.
- **Pictures and frame times:** tools/tests/mapshots.js (fixed cameras: `shots`, `edgeShots`, `pair`, `frameTimes`;
  `useMap(id, tod, weather)`, `siteShots`, `view`).

## Story (item 11, 5 Dec 2026)

- **The lore** is `docs/STORY.md` (the nations, the war, the three chapters from both sides, names of our own, what is
  left open). **Every word a player reads** of it is in `js/core/story.js` (imports nothing, so js/boot.js can use it):
  `INTRO`, `STORY_TEXT`, `NATION_LORE`, `CHAPTERS` (one per map, `map` = a `MAPS` id), `LORE` (four lines per map per
  side) and the rules `STORY_RULES` (placeholders: page and fade seconds, seconds between lore lines, and `unlock`).
  Change the two files together. Both sides fair; no real countries, flags or people; no named leaders yet.
- **Intro:** `js/ui/intro.js`, the menu screen `intro` (so the HUD stays off and the menu camera circles the live
  battle). Shown by main.js after loading on the first launch of a save (`save.data.story.intro`, set when it ends or is
  skipped), else the title. Skip button, Esc, a click / tap for the next page; about 35 s. **Test pages never see it**
  (`?devtest`, `?debugtest`, `?auto=`), unless `?intro=1` (and `?intro=0` turns it off anywhere).
- **Lore lines:** the loading screen (`#boot-lore` in index.html, filled by js/boot.js straight from the saved map and
  last nation) and the unit screen before a battle (`loreBox` in menus.js, the middle column). Do not give `#boot-lore`
  a `data-nation` or `data-map`: menus and checks find buttons by those.
- **War Report:** screen `warreport` (title screen button): the war so far, chapter cards (`chapterState`: chapter 1
  always open; 2 and 3 open after `battles` finished battles, `econ.data.battles`, OR on `date`, whichever comes
  first), the chosen nation's view (`data-wrnation`), Fight here (sets the map, opens the battle set-up) and Replay the
  intro. Pictures: mega-phase2 `i11-*.jpg` (`tools/tests/storyshots.js`).

## Music (item 12, 5 Dec 2026)

- **Where:** `js/audio/music.js` (the manager and our own pieces) and `js/core/musiccfg.js` (every number, placeholders).
  Neither is in the start-up download: `audio.init()` (the first click) imports music.js, and the music starts there.
  audio.js only remembers what is wanted (`audio.music('menu' | 'battle' | 'off')`, `audio.screen(name, nation)` from
  `menus.show`) and hands it to the manager when it exists.
- **Slots** (`MUSIC`): `menu` (main theme), `menu_aethia`, `menu_extro`, `armory` (Hangar, Armory, Get Credits),
  `battle` (with a `high` layer), and the stingers `victory` and `defeat`. `MUSIC_SCREENS` maps menu screens to slots
  (`'nation'`: the side being played: unit select, results, pause, War Report). Other screens play `menu`.
- **Recordings:** a slot with `file` streams it through an `<audio>` element made the first time the slot is wanted
  (MediaElementSource). `battle.stems` (`{ base, high }`) are fetched and decoded when first wanted, and started on
  the same frame. Stinger files are fetched when a battle starts. If a file fails, our own piece plays instead.
  Recordings must be CC0 (or clearly royalty-free, with the owner's OK), listed in CREDITS.md, OGG/Opus at about 96 kbps.
  Candidates: `First Test/report/item12-music-candidates.md`.
- **Our own pieces** (`SONGS` in music.js, Web Audio synthesis): a bar-by-bar sequencer, each slot scheduling itself
  `MUSIC_RULES.lookahead` s ahead every `tick` ms. It skips ahead rather than piling bars up after held-back timers.
  The instruments are in the `Kit` class. Drums, metal, cymbal, timpani and pluck are synthesized once per sample rate
  into short buffers (`makeHits`) and played as one buffer each. Chords share one filter, and the hall reverb is one
  mono convolver. At a Music slider of zero (`setAudible(false)`), every voice stops and nothing is scheduled. The
  battle's high layer is not scheduled at all while it is silent.
- **Crossfades:** `MUSIC_RULES.fade` s between slots. A faded slot stops every voice it started.
- **Battle intensity:** main.js `fightNow()` sends `audio.fight(metres to the nearest live enemy, kind, seconds since
  hit)` four times a second in a battle. `audio.small` and `audio.gun` with `own` count as the player firing. The heat
  (`MUSIC_RULES.heat`: near / hit / fire weights, a rise in `rise` s and a fall in `fall` s) fades the high layer in
  between `heat.high[0]` and `[1]`.
- **Stingers:** `battle.finish` calls `audio.stinger('victory' | 'defeat')`. The music ducks to `stinger.duck` under
  it. With the Music slider at zero, the old short `win` / `lose` effect plays instead.
- **Voice slider:** Settings, Sound, "Voice volume" (`save.settings.voice`, default 0.8) sets `voiceBus` (to the master).
  The game has no voice or radio lines yet. A future line connects to `audio.voiceOut`.
- **Checks (silent):** `tools/tests/musiccheck.js` (`levels()` peak and RMS per slot through the whole chain,
  `sheet(name)` waveforms and meters, `cpu()` offline render time, `flow()` the live paths: 15 checks, `bytes()`).
  For a render inside `audio.offline`, use `audio.musicInto(slot, secs, heat)`.
  At the default sliders (Music 35%): peaks 0.15 to 0.36 and RMS -30 to -26 dBFS for every slot.

## Weapon skins (item 13 run A, 5 Dec 2026)

- **Where:** `js/core/skins.js` (tiers, the catalogue, drop odds, trade-up, fairness limits; imports nothing, runs under
  Node), `js/core/skininv.js` (the inventory in `save.data.econ.skins`), `js/units/v2/skinlook.js` (the looks),
  `js/ui/skinsui.js` + `css/skins.css` (the Armory's Skins tab, drop chances, drop screen). Every number is a placeholder.
- **Never money:** skins come from free drops after a battle and from trade-up only. `SOURCES` has shop, battlepass and
  event `false`: the UI shows "Coming soon" for them. No paid boxes, no trading or selling, no cash-out. skinsui.js,
  skins.js and skininv.js make no store, Stripe, fetch or `econ.spend` call (skincheck.node checks that).
- **Tiers** (`RARITIES`, 11): Common, Uncommon, Rare, Epic, Legendary (#E6C35C), Mythic, Elite, Exotic (shimmer border),
  Ethereal (particles), Sovereign, Godly (prismatic border, rainbow name, its own drop reveal). `STRUCTURE` says what each
  tier may change: paint and materials up to Legendary, then small glowing add-ons (Mythic), replaced parts (Elite), a
  changed silhouette (Exotic), moving and floating parts (Ethereal), most of the gun rebuilt (Sovereign), nearly
  unrecognisable (Godly).
- **Catalogue** (`SKINS`): the M4A1 ladder (Rusted, Green Camo, Digital Ocean, Deepfreeze, Glass, Prismatic, Pulse Rifle,
  Kraken, Phantom Tide, Crown Forge, Leviathan) and the Karambit (Tidal, Abyss, Gilded, Molten, Aethian Dawn). Ids are
  `item.name`. Knives are Exotic and up only.
- **Inventory:** `{ items: [{ u, s, kc, t, src }], eq: { item: u }, week, n, seq, last }`. `kc` is the Kill Counter
  (null on a plain copy, a count per copy). `skinInv.look(item)` gives the equipped `{ skin, kc }`. unit.js `kill()`
  counts the player's kills with the gun or knife in hand (`countKill`).
- **Drops:** `DROPS` (weights per tier, `knife` chance and `knifeWeights`, `perWeek` cap, `killCounter` share). main.js
  `onBattleEnd` calls `dropAfterBattle(played)`; a drop opens the `skindrop` screen and the results line says what came.
  The week is Monday-based (`weekKey`). The "Drop chances" panel (`skinodds` screen) is reached from the Skins tab and
  the drop screen and is built from `dropChances()`, so it always shows the live numbers.
- **Trade-up:** `TRADEUP.n` (10) skins of one tier give one random skin of the next tier. From `knifeFrom` (Elite) up,
  `TRADEUP.knife` of the results are a knife of the next tier.
- **Looks** (skinlook.js): `buildGun(id, fit, { skin, kc })` / `buildMelee(id, { skin })` dress the built model.
  Shader patches (`onBeforeCompile` on cloned materials, cached per source and look) make the paint in the model's own
  space. Code-built add-ons (`skin-*` meshes) do the rest: a see-through body with parts inside (Glass), an energy cell
  (Pulse Rifle), barnacles, coral and a tentacle (Kraken), drifting mist (Phantom Tide), a crystal stock, shroud and
  orbiting shards (Crown Forge), scales, jaws that open on a shot, eyes and fins (Leviathan). One shared clock
  (`skinClock`; `holdSkinClock(t)` for pictures). No lights. Glow is capped at `FAIR.glow`. From `FAIR.far` (lod 1) up,
  paint only, no add-ons. The Kill Counter is a small screen on the left of the receiver.
- **Where it shows:** the first-person gun and knife (fpview, meleeview), the player's own figure (`soldier.figGun`), the
  Armory's Skins tab (gun bench, `knife` stand, or the knife in first-person hands), the Loadout bench.
- **Inspect:** Armory: drag to turn, wheel / pinch to zoom (the item 9 studio). In battle: a tap of X (or the touch
  INSPECT button) with a gun runs `INSPECT.len` s of the gun inspect (fpview `INSP` keys). ADS, reload, sprint, melee or a
  shot end it. With the knife, X is the knife's own inspect.
- **Fairness** (`FAIR`): `tools/tests/skincheck.js` `run()` (any ?devtest page, 137 checks) renders each skin beside the
  plain model: same muzzle, sight, eye, hands; reach <= `FAIR.grow` past the plain model from three sides over time and
  after a shot; ADS through the iron sights covers <= plain + `FAIR.ads`, and the middle (`FAIR.centre`) no more; particles
  start within `FAIR.reach`; no lights; far levels plain. Mist fades within 0.65 m of the eye so it never clouds the sight.
- **Pictures:** `tools/tests/skinshots.js` (grantAll / restore keep the real save in `steelTide.save.v1.skinbak`).
- **A server version** (not built): drops and trade-ups rolled by the server, the inventory on the account, the weekly cap
  and Kill Counter counted from checked battle results, the client never trusted for what it owns. See docs/SKINS.md.
