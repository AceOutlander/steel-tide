# Steel Tide

A 3D modern naval warfare game for PC browsers (keyboard and mouse), served at https://hunteracedev.com/steel-tide/.
The home page entry lives in the site repo (`aceoutlander.github.io`, `index.html` plus `assets/steel-tide-cover-*`).

## How it is built

- No build step. `index.html` loads `js/main.js` as an ES module; an import map points `three` at the copy vendored in
  `vendor/three/` (r180, with the few add-ons the game uses). Nothing is loaded from a CDN.
- Everything is generated in code: models (`js/units/`), textures and materials (`js/gfx/materials.js`), sound
  (`js/audio/audio.js`). There are no model, texture or audio files. The only image is the share picture in `assets/`.
- Module map: `js/core` (config, input, save, maths), `js/gfx` (renderer + quality presets, materials, ocean, effects),
  `js/units` (one model module per unit class + the shared builders), `js/sim` (ship/sub, jet, heli, soldier, weapons, rearming in `rearm.js`,
  AI, crew, player controls and cameras), `js/world` (islands, detection, battle flow), `js/ui` (HUD, menus).
- The Super Destroyer (`js/units/v2/superdestroyer.js`) is the one unit with rooms inside: `js/units/v2/sdinterior.js`
  builds them and adds their floors and walls to the ship's `decks` and `blocks` lists (marked `in: 1`). It is also the
  one unit that has to be unlocked (`unlock` in `js/core/config.js`, owned as `unit.superdestroyer` in the save).
- All paths are relative, so the game works from `/steel-tide/` on the live domain and from any local folder.
- Phones and tablets get a "made for PC" screen from an inline script in `index.html`; the engine is never loaded there.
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
   no console errors, and the "made for PC" screen at a phone size.
2. Commit on `main`.
3. `git push origin main`.
   Sound: test pages must be silent (`?devtest=1` mutes the game). To check a sound, measure it with
   `await __steelTide.dev.listen(() => __steelTide.audio.gun('heavy', { pos, own: true }), 6)` instead of playing it.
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
accessories are still built in code; gear written for the old head goes through `headFix`. To look at a figure:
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
- XP comes from the Credits events and nothing else, counted from the pay before any bonus: `XP_RATE` (kills, assists and
  the win bonus 1 XP a Credit; taking part 3 a Credit = 900 XP). `xpForBattle(summary)` is the battle's XP, worked out from
  the same five numbers the battle report sends, so the server can count it itself. `xpMultiplier()` is where a
  subscription's XP bonus plugs in (1 today).
- `js/core/economy.js` is the only code that adds XP (`addXp`) and pays rank rewards (`settleRanks`): `econ.rankPaid` is the
  highest rank already paid, only goes up, and is saved with the Credits it paid. The Credits bonus is the highest reached
  (not a sum), added with any other bonus in one function, `creditsBonus()`, and fixed for a battle when the player joins it.
  The summary keeps base pay (`ships` ... `total`) apart from `bonus` and `rankCredits`.
- A save without `xp` is converted once from its service record (`adoptServiceRecord`): kills at hull value, battles at 900.
- Shown by: the bar in the Credits box and the PROMOTED banner (`js/ui/hud.js` `rankBar`, `promote`), the results screen and
  the rank page (`js/ui/menus.js`, screen `ranks`; its Rank Up Now area is drawn only when `store.enabled`). The player's
  name in the kill feed and on the Tab sheet comes from `playerIdentity()` (`{ name, rank, sub }`); a feed line may be a
  list of parts (`world.say([text, identity, text])`). Crews worked by the computer are named by their unit and carry no badge.
- Rank-only looks: `rankOnly: <rank>` in `js/core/cosmetics.js` (owned by having the rank, never bought, never in `owned`).
  `ART_READY` hides an item whose art is not made yet (`paint.rank_ltcdr`, `uniform.rank_radm`): add the art, set it true.
  Emblems (`kind: 'emblem'`, `js/gfx/emblem.js`) replace the nation insignia decal on the player's own unit only; a new
  emblem needs a painter in `PAINTERS` and a catalogue line. Keep `insignia_` at the start of the texture name.
- Checks: `node tools/tests/rankcheck.node.mjs` (or `rankcheck.js` `run()` on a devtest page). Behind the passcode lock:
  `dev.xp(n)` adds XP, `dev.xp(n, true)` sets it, `dev.sortie(type, mode, duty)` plays a measured battle.
- With accounts on, XP and rank rewards must be the server's (`store.adopt` already takes `me.xp`); nothing in the game
  may send an XP or rank number for the server to trust.
