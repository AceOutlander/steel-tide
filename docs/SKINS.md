# Steel Tide: weapon skins (item 13, run A)

Code: `js/core/skins.js` (all numbers, every one a placeholder), `js/core/skininv.js`, `js/units/v2/skinlook.js`,
`js/ui/skinsui.js`, `css/skins.css`. Checks: `tools/tests/skincheck.node.mjs` (rules, Node) and
`tools/tests/skincheck.js` (fairness, in the browser). Pictures: `tools/tests/skinshots.js`.

## Rules that do not change

- Skins never touch money. They come from free drops after a battle and from trade-up. Shop, Battle Pass and events are
  hooks only (`SOURCES`), shown as "Coming soon".
- No paid random boxes. No trading, selling or cash-out.
- A skin changes looks only: the same stats, size, hit box, sight line, aim point and muzzle as the plain gun.
- Our own designs and names.

## Tiers

| Tier | Colour | Border | What it may change (`STRUCTURE`) |
|---|---|---|---|
| Common | #a3acb4 | plain | paint and materials |
| Uncommon | #5cbf62 | plain | paint and materials |
| Rare | #4a8fe7 | plain | paint and materials |
| Epic | #a15ee6 | plain | paint and materials |
| Legendary | #E6C35C | plain | paint and materials |
| Mythic | #ee6fb6 | plain | small glowing add-ons |
| Elite | #e5484d | plain | parts replaced (barrel, magazine, stock) |
| Exotic | #2ccfbe | shimmer | the silhouette changes: things grow on the gun |
| Ethereal | #ff9a3d | particles | animated and floating parts |
| Sovereign | #93d6ff | slow light sweep | most of the gun rebuilt |
| Godly | #ffffff (rainbow name) | prismatic | nearly unrecognisable; its own drop reveal |

## The skins

| Skin | Tier | What it changes |
|---|---|---|
| M4A1 Rusted | Common | rust and pitted paint |
| M4A1 Green Camo | Uncommon | woodland camo |
| M4A1 Digital Ocean | Rare | blue digital camo |
| M4A1 Deepfreeze | Epic | ice with thin cracks and frost |
| M4A1 Glass | Legendary | see-through body; bolt, spring, hammer and rounds inside |
| M4A1 Prismatic | Mythic | shifting colours, glowing lines and small gems |
| M4A1 Pulse Rifle | Elite | the magazine becomes an energy cell, the flash hider an emitter, coils; flares on a shot |
| M4A1 Kraken | Exotic | barnacles, coral under the stock, a tentacle wrapping the barrel, breathing |
| M4A1 Phantom Tide | Ethereal | half see-through, drifting stock and handguard (12 mm at most), mist |
| M4A1 Crown Forge | Sovereign | crystal stock, hex barrel shroud, silver rings, spikes, side plates, orbiting shards |
| M4A1 Leviathan | Godly | scales, a jaw at the muzzle that opens on each shot, teeth, blinking eyes, fins |
| Karambit Tidal | Exotic | wave pattern on the blade |
| Karambit Abyss | Ethereal | deep-sea glow and drifting motes |
| Karambit Gilded | Sovereign | gold and engraving |
| Karambit Molten | Sovereign | glowing cracks of molten metal |
| Karambit Aethian Dawn | Godly | dawn colours and a slow halo of rays |

## Drops (placeholders)

One free drop per finished battle (`perBattle` 1), at most `perWeek` 7 a week (weeks start Monday). The Drop chances
panel shows these numbers from the live config.

| Tier | Gun | Knife | Any |
|---|---|---|---|
| Common | 39.84% | | 39.84% |
| Uncommon | 24.90% | | 24.90% |
| Rare | 14.94% | | 14.94% |
| Epic | 8.96% | | 8.96% |
| Legendary | 4.98% | | 4.98% |
| Mythic | 2.99% | | 2.99% |
| Elite | 1.59% | | 1.59% |
| Exotic | 0.80% | 0.28% | 1.08% |
| Ethereal | 0.35% | 0.08% | 0.43% |
| Sovereign | 0.17% | 0.032% | 0.20% |
| Godly | 0.08% | 0.008% | 0.088% |

A knife is 0.4% of drops. A tenth of drops (`killCounter` 0.1) are Kill Counter copies.

## Trade-up

`TRADEUP.n` (10) skins of one tier give one random skin of the next tier. From Elite up, `TRADEUP.knife` (10%) of the
results are a knife of the next tier. Godly cannot be traded up.

## Fairness (`FAIR`, checked by skincheck.js)

- Same muzzle, sight, eye, hip, wrists, butt and length as the plain model.
- From the side, top and front, over six moments and after a shot: no more than `FAIR.grow` (35 mm) past the plain
  model. Measured: Prismatic 7.5, Pulse 11.2, Kraken 15.0, Leviathan 22.5, Crown Forge 26.2, Phantom Tide 30.0 mm;
  Abyss 19.7, Aethian Dawn 11.3 mm; the rest 0.
- Aimed through the iron sights: picture covered at most plain + `FAIR.ads` (0.4%), the middle (`FAIR.centre`) no more
  than plain. Measured: plain 20.07%, worst Pulse 20.17%; the middle unchanged for all.
- Particles start within `FAIR.reach` (60 mm). Mist fades out within 0.65 m of the eye.
- No lights. Glow capped at `FAIR.glow`. From lod `FAIR.far` (1) up, paint only: nothing seen from far that the plain
  gun does not show.

## A server version (not built)

The run keeps everything in the local save, which a player can edit. For skins that matter between players:

- The server rolls drops and trade-ups (its own random numbers) and keeps the inventory on the account.
- The weekly cap and the Kill Counter are counted on the server from checked battle results, not sent by the client.
- Trade-up sends item ids; the server checks the owner, the tier and the count, removes them and adds the result.
- The client only shows what the server says it owns; equipping is a saved preference the server can check.
- The odds table the panel shows comes from the server's config, so what is shown is what is rolled.
- If Battle Pass, events or the shop ever give skins, they grant named skins on the server (never random paid boxes).
