# Steel Tide: the story

The lore behind the game. What a player reads in the game (the intro, the loading lines, the War Report) is in
`js/core/story.js`; keep the two in step. Both sides are playable and both are told fairly: neither is the villain.
Everything here is invented. No real country, flag, person or navy stands behind either nation.

## The setting

Two nations share one cold, grey sea. To the west lies Extro, a hard coast of mines, mills and shipyards. To the east
lie the islands of Aethia, scattered across the water like stepping stones. Between them run deep channels, reefs,
fog banks and the open swell of the Hollow Sea, where the autumn gales are the worst anyone remembers.

The two have traded, argued and glared at each other for as long as either has kept records. Extro builds; Aethia
sails. Each thinks the other is the problem.

## Extro

**The people.** Millions of workers, engineers and shipwrights packed into smoke-grey cities. Furnaces that never go
out, smog that never quite lifts, ration cards that never quite go away. Extro's people are proud of what they make:
the biggest hulls, the longest quays, the tallest cranes on the sea. They are also tired: of dirty air, of short
supplies, of being told that next year things will be better.

**The places.** *Kelmouth*, the capital, at the mouth of a black river, where the Council of Works sits in a hall built
of its own steel. *Ironport*, the great naval yards on the strait that bears its name, which launch a new hull every
week. *The factory coast*: smokestacks, oil tanks, gantry cranes and concrete harbours, mile after mile.

**The navy.** The biggest fleet on the grey sea. Heavy, rugged hulls in charcoal and sea green, the red and orange
chevron on every one, and every ship named for a storm: the carrier *Monsoon*, the *Maelstrom* battlecruisers, the
corvette *Squall*, the patrol boat *Gust*. Its newest secret is the *Tempest*, a super destroyer bigger than anything
afloat. Extro's sailors trust steel and numbers: more guns, thicker plate, one more ship than the enemy.

**What it wants.** Ore, oil and room to grow. Extro's own mines are running dry, and the cities need more every year.
The seabed under Aethia's Outer Isles holds ore, oil and gas, and the islands themselves would give the factory towns
room to breathe.

**How it sees the war.** A hard step, but a needed one. For years the Council of Works asked Aethia for drilling
rights and offered good money; for years Aethia refused, and charged Extro's ships heavy tolls to pass its waters.
Aethia sat on riches it never used while Extro's children grew up under smoke. The Council promised its people a short
war with few losses, and promised the islanders fair treatment once the islands were Extro's. Most Extro sailors
believe it. Some are not so sure.

## Aethia

**The people.** Islanders: sailors, fishermen, lighthouse keepers, boatbuilders, net makers. Small towns, close
families, chapels with bell towers, and everyone knows someone at sea. Aethians are stubborn, weather-wise and slow to
anger. They read the sky before they read the news.

**The places.** *Seldhaven*, the harbour capital on the Inner Isles. The Outer Isles, which every Aethian calls *the
Lantern Chain*, because a lighthouse stands on nearly every headland. *Port Corvel*, the chain's biggest town, known
for its bells. *Fennick Light*, on the farthest rock, the last light a ship sees before the open sea.

**The navy.** Small but proud. Haze-grey stealthy hulls with the blue and white roundel, every ship named for a sea
bird: the carrier *Lammergeier*, the *Shearwater* battlecruisers, the corvette *Lanner*, the patrol boat *Tern*. Its
newest secret is the *Condor*, Aethia's own super destroyer. Aethian crews train in the worst weather on purpose, and
their charts of the reefs and currents are the best anyone has drawn. They cannot match Extro ship for ship, so they
fight where they know the water better.

**What it wants.** To keep its islands and its way of life, and to decide for itself who fishes and drills its waters.

**How it sees the war.** An invasion, plain and simple. Aethia was not blameless: it shut Extro out of the seabed,
charged hard tolls, and its smugglers made a living off Extro's shortages. But no toll is worth a war, and nobody asked
the fishermen of the Lantern Chain whether they wanted to become Extro's. Every lighthouse lit again is a promise kept.

## The war so far

The talks over the seabed failed in the spring. Through the summer the tolls rose, the patrols grew, and both navies
practised for a fight they said would never come.

Then, at dawn on an autumn morning, Extro's fleet crossed the line without a warning. Its staff called the plan
**Operation Steel Tide**: a wave of steel to take the Outer Isles in days, before the gales, before Aethia could gather.
Aethian sailors have their own name for it, *the grey tide*. The game's name comes from that morning.

This is the early naval war. Extro has more ships and more steel. Aethia knows the waters and fights from the islands.
Nobody knows yet how it ends.

## The chapters

One chapter per map. They open one after another (the rule is `STORY_RULES.unlock` in `js/core/story.js`).

### Chapter 1: The Outer Isles fall (map: Aethian Outer Isles)

**Aethia's view.** At dawn the Extro fleet came out of the haze: more ships than Aethia had ever seen in one place.
The outer garrisons were small and the warning short. The navy fought from the coves and the lighthouse points to buy
time, while the fishing boats carried families to the Inner Isles. In three days the Lantern Chain went dark, light by
light. Aethia lost the islands. It did not lose its navy.

**Extro's view.** For years the Council asked for drilling rights, and for years Aethia said no. So the Council
stopped asking. The plan was simple: strike fast, take the islands before the autumn gales, keep losses low on both
sides. It worked, nearly. The islands fell in three days. But the Aethian fleet slipped away through reefs no Extro
chart shows, and every Extro sailor knew it would be back.

### Chapter 2: Holding the Strait (map: Ironport Strait)

**Aethia's view.** Aethia cannot win the islands back head-on, so it goes after what keeps the invaders there. Every
shell, every ton of fuel and every drilling crew bound for the Outer Isles passes through Ironport Strait, under the
smokestacks of the Extro factory coast. At dusk Aethian raiders slip out of the lighthouse coves on the far shore to hit
the convoys. Close the strait, and the garrison on the islands starves.

**Extro's view.** The Council's victory hangs on one narrow channel. Ironport's yards work day and night, the rigs in
the strait pump oil for the first time in years, and the convoys must get through. Extro has the guns, the bunkers and
the minefields. Aethia has quick ships and sailors who know every current. Hold the strait, and the Outer Isles stay
Extro's.

### Chapter 3: The storm counterattack (map: Open Sea Storm)

**Aethia's view.** Aethian sailors say the sea takes a side once a year, in the autumn storms. When the first great gale
rolled over the Hollow Sea, Aethia's fleet sailed straight into it. Rain on every radar, swell over the bows, and the
Extro squadrons strung out far from Ironport. This is the counterattack Aethia has waited for since the lights went out.

**Extro's view.** The Council's admirals were told the Aethians would never fight in the gales. They were wrong. Out on
the open sea, in rain and lightning, the Aethian fleet came at the scattered Extro squadrons from the heart of the
storm. Extro's ships are bigger and tougher, built to take a beating. Tonight they will have to be.

## Names of our own

Places: Kelmouth (Extro's capital), Ironport (its naval yards, and the strait), the factory coast, Seldhaven (Aethia's
capital), the Inner Isles, the Lantern Chain (the Outer Isles), Port Corvel, Fennick Light, the Hollow Sea.
Groups: the Council of Works (Extro's government), Operation Steel Tide / the grey tide.
Ships: the game's own (`NATIONS` in `js/core/config.js`): Extro's storm names (*Monsoon*, *Maelstrom*, *Tempest*,
*Squall*, *Gust* ...) and Aethia's bird names (*Lammergeier*, *Shearwater*, *Condor*, *Lanner*, *Tern* ...).
Checked on 5 Dec 2026 against real countries and well-known companies and game worlds; "Ashmark" was dropped (too close
to a castle in a famous fantasy series). Ironport is the map name the game already had; it is also an old company name
in computer security, which does not clash with a sea strait.

## Left open (for later chapters and nations)

- **The outcome.** Nobody wins in these three chapters. Next could be the retaking of the Lantern Chain, a raid on
  Ironport's yards, or an Extro push toward the Inner Isles and Seldhaven.
- **The super destroyers.** *Tempest* and *Condor* are each side's newest ship and an obvious chapter of their own.
- **Inside each nation.** Not every Extro worker backs the Council, and not every Aethian island wants to fight to the
  end. Either could turn into a story.
- **Other nations.** The grey sea is not the whole world. Beyond the storm belt there are other shores, traders who sell
  to both sides, and navies that are watching. A new nation can arrive from any direction: give it its own naming theme
  (as birds and storms are taken) and its own reason to care about the seabed.
- **No named people yet.** The story speaks of crews, captains and the Council, never of named leaders, so new
  characters can be added without contradicting anything.

## Where it shows in the game

- **Intro** (`js/ui/intro.js`): six short pages over the live battle scene on the first launch of a save
  (`save.data.story.intro`), about 35 s; Skip, Esc, or a click / tap for the next page. Replay it from the War Report.
  Never on a test page (`?devtest`, `?debugtest`, `?auto=`) unless `?intro=1`.
- **Lore lines** (`LORE`): four per map per side. On the loading screen (`js/boot.js`, for the saved map and the side
  last played) and on the unit screen before a battle (`js/ui/menus.js`), changing every 7 s.
- **War Report** (title screen): the war so far, the three chapters as cards (chapter 1 open; 2 and 3 locked with a
  teaser and when they open), each nation's view, and Replay the intro.
