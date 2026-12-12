# Warrior: mechanics

Every rule and number in the game. Numbers live in code (`src/engine/tuning.ts`, `src/engine/talents.ts`,
`src/engine/loot.ts`, `src/engine/world.ts`); keep this file in step with them. `src/engine/mechanics.test.ts` checks
the talent, shrine, suffix and enemy tables against the code. (The Mage is out of the game for now: `docs/mage.md`.) Why things are the way they are: `docs/design.md`.

## The character (kept between runs)
Early-WoW style: the character levels up for good, talents change the abilities, and gear (greens only, for now) adds
stats. Everything is saved in the browser (`warrior-character`).
- **Levels 1–30.** **Quests** give most of the XP, kills a little; it's kept whatever happens to the run (died or
  quit). The first levels come quickly: **5, 14, 36, 50 and 650 XP** to reach levels 2 to 6 (about one camp to level 2,
  two more to 3, four to 4, five to 5). From level 6 a level takes `860 × 1.6^((level − 1) / 6)` XP, × (1 + 0.12 per level past
  11), rounded to 10 (1,380 at level 7, 1,640 at 11, 2,740 at 15, 4,610 at 20). A pair of quests (one of each
  kind) at the run level meant for you gives about 580 × that run level's XP (260 + 200, the Chieftain 60, kills the
  rest; a boss quest gives 320), so a level is a grind of about **a pair and a half of quests up to level 11** (roughly two of the old runs),
  and more and more after.
- **The ding:** each level heals you fully and raises your attributes: **+3 Strength, +2 Stamina, +1 Agility, +1
  Spirit** (from 20 / 20 / 15 / 15 at level 1; only what's above the level-1 values counts, the same as gear's
  points). That's +3% damage, +4 max health, +0.4% crit and 3% faster health back per level, plus a **talent point**. No menu: the fight carries on.
- **Level power:** with that Strength, your damage grows **×1.5 every six levels** (the same as enemies' health from
  one run level to the next), so at the level meant for a run level a fight takes the same number of hits whichever
  run it is. A camp mob takes about **sixteen swings' worth** there (enemy health is doubled for the WoW-style fight:
  fewer with abilities); a few only when you go back down a run level or two.
- **Talents** (on the Character screen, under the inventory; the button appears at level 2): **one point per level up**, the first at level 2 (29 at level 30), spent in a tree of six rows of
  three (below); Reset is free.
  Talents are on the home screen and in the **pause menu**, so a point can be spent mid-run and works straight away
  (a gold dot on the pause button means one is waiting).
- **The horse** (from **level 20**): run for **3 s** (moving, not fighting, not hurt) and
  you're instantly mounted: a horse under you, **60% faster**. You stay up standing still; fighting, any ability, or
  being hurt, puts you straight back on foot (and stopping before you're up starts
  the count again). Nothing changes its speed (MOUNT in tuning.ts). No timer takes it away.
- **Character** (home screen and pause menu): a paper doll with the six armour slots round the warrior (helm,
  shoulders and chest on the left; gloves, leggings and boots on the right), level and XP under him, then one row of
  weapon slots: **Main hand, Off hand, Two hand, Shield** (Two hand only from level 10 and Off hand from 16, when those
  styles are learned, unless something's already in them) (the main hand serves both weapon and shield and dual wield;
  the slots the style in use lit), then stats (health, damage bonus, crit, armour and what it takes off a hit from
  your level, dodge, parry, block; Strength,
  Stamina, Agility and Spirit: your level's, and gear's in green), then the **inventory** of **24**: a grid of item
  icons, each with a green ▲ or red ▼ when it's worth more or less than what's worn in its slot (for a one-handed
  weapon, the lesser of the two hands; none when equal; ▲ for an empty slot). Its worth is its item level plus its
  attributes, weighted by class: each point of the main attribute (a Knight's Strength, an Archer's Agility) 1, of
  Stamina 0.5, of the other one (a Knight's Agility, an Archer's Strength) 0.3, of Spirit 0.25. Tap one to compare it with
  what's worn (base and stat differences) and Equip it (a one-handed weapon: Main hand or Off hand) or Discard it;
  tap a worn piece to see it. **Sell all** empties the
  inventory, blues too (what's worn stays), after an "Are you sure?" (Sell all / Cancel). Changes made from the pause menu work straight away.
- **A new character** starts with a poor (grey) **Worn Shortsword** and **Battered Buckler** on and nothing else.
  Unarmoured, he shows no helm, a brown cloth shirt (no cape), brown cloth trousers, bare hands and sandals.
- Greens go into the inventory **the moment you pick them up**: on if their slot is empty (working at once; armour,
  shields and two-handed weapons only: a one-handed weapon always goes into the inventory, so you choose main hand or
  off hand), otherwise into the inventory; with it full they're lost ("Bag full"; the summary says how many).

## Run levels
Shown in Roman numerals (Run II), so they're never confused with the character's level. Picked under New town
with the arrows (shown once more than one is open); reaching the level that opens the next says so in the level-up banner ("Run II unlocked"). Each is a band of **mob levels** (Run I's mobs, levels 1–5, have 70% of the health and damage, to learn on) (Run I: 1–5, Run II: 6–10, III: 12–16, IV: 18–22, V: 24–28; shown under it,
coloured by how the band's middle compares with your level) and drops better greens. Run level N (up to **5**) opens once your character reaches level
its own lowest level, **6 × (N − 1)** (6, 12, 18, 24), and nothing else, so you move up only after a good deal of progress. You can always go back
down.

## A run
- You start in **a town**, just inside its main gate, at full health, with your level, talents and gear; its name comes
  up. Its main gate opens onto the forest or onto the way into one of the five areas (one in
  six each, picked with the map).
- **Quest givers**, as in WoW: **three townsfolk** about the town's square each offer a quest, a gold **!** over their
  head (and on the maps). **Tap one** within **5 m** to see their quest (its name, what it asks, its reward): **Accept**
  takes it (its name and what it asks show in a banner); further off, "You are too far away!" in red. All three can be on at once, and **every quest taken counts each kill** that it wants (two on goblins both go up). A taken quest's
  giver has a grey **?**; once it's done (a banner: "Objectives complete") a gold **?**: go back and tap them to
  **Complete Quest** for its XP and reward. The next quest then comes from **someone else**: one of six spots about
  the square where givers stand, picked at random from those no one's giving quests at (the others are just townsfolk
  till then). Hand them in one at a time or all together.
  On Run I a quest asks half as many, rounded up. Each is picked at random from those the map has enough of the right
  mobs for (at least 0.9 × need ÷ chance across its camps; cleared camps come back), never one another giver has or the
  one just handed in. A boss quest is a quest like any other (every map has every boss's lair, so they can always come
  up), though the first three never are, and only one giver at a time offers one:

  | Quest | Kind | Asks | From | Chance a kill | XP |
  |---|---|---|---|---|---|
  | Rattling Bones | collect | 10 skeleton bones | the crypt's skeletons (any kind) | 65% | 260 |
  | Goblin Trophies | collect | 12 goblin ears | goblins | 45% | 260 |
  | Grey Pelts | collect | 8 wolf pelts | wolves | 50% | 260 |
  | Rat Tails | collect | 10 rat tails | the cave's rats | 65% | 260 |
  | Spider Silk | collect | 5 silk glands | the cave's spiders | 70% | 260 |
  | Wasp Stingers | collect | 10 stingers | the swamp's wasps | 60% | 260 |
  | Venom Fangs | collect | 6 snake fangs | the swamp's snakes | 60% | 260 |
  | Rotting Hearts | collect | 8 rotting hearts | the crypt's zombies | 60% | 260 |
  | Bandit Colours | collect | 10 bandit scarves | bandits (the desert's or the forest's) | 55% | 260 |
  | Cactus Spines | collect | 10 spines | the desert's pricklings | 65% | 260 |
  | Yeti Furs | collect | 6 yeti furs | the snowfields' yetis | 60% | 260 |
  | Raider Axes | collect | 10 raider axes | the snowfields' frost raiders | 55% | 260 |
  | Hobgoblin Tusks | collect | 3 hobgoblin tusks | hobgoblins | 60% | 260 |
  | Ogre Hides | collect | 2 ogre hides | the forest's ogres | 80% | 260 |
  | Bat Wings | collect | 10 bat wings | the cave's bats | 60% | 260 |
  | Thin the Rabble | slay | slay 15 goblins | goblins | every kill | 200 |
  | Wolves at the Door | slay | slay 10 wolves | wolves | every kill | 200 |
  | Lay Them to Rest | slay | slay 12 skeletons | the crypt's skeletons | every kill | 200 |
  | Cold Blood | slay | slay 8 snakes | the swamp's snakes | every kill | 200 |
  | Sand and Steel | slay | slay 12 bandits | bandits (the desert's or the forest's) | every kill | 200 |
  | Raiders in the Snow | slay | slay 12 raiders | the snowfields' frost raiders | every kill | 200 |
  | Break the Warband | slay | slay 6 hobgoblins | hobgoblins | every kill | 200 |
  | Ogre Hunt | slay | slay 2 ogres | the forest's ogres | every kill | 200 |
  | The Chieftain | boss | defeat him in his lair | the forest's ruins | — | 320 |
  | The Hollow King | boss | defeat him in his lair | the cave's far room | — | 320 |
  | The Lich | boss | defeat him in his lair | the crypt's far room | — | 320 |
  | The Bog Tyrant | boss | defeat him in his lair | the swamp's far room | — | 320 |
  | The Sand Reaver | boss | defeat him in his lair | the desert's far room | — | 320 |
  | The Rime Fiend | boss | defeat him in his lair | the snowfields' far room | — | 320 |

  A collect quest's items float up in quest yellow from the kill with a chime; the bar at the top counts them
  (Skeleton bones 3 / 10), or a slay quest's kills (Goblins slain 4 / 15); a slay quest ends on its last kill, with no
  boss. A **boss quest** sends you to **his lair** on his own ground (the guide arrow leads there): the forest's boss in
  the ruins, each area's in its room farthest from its first mouth. As you come within **48 m** of it he rises there
  with **two escorts** either side of him (in a narrow tunnel or room, in front of and behind him; always on open
  ground, never in a wall; at least 480 health each at level 1, by their level); the banner names him and the bar
  shows his health. They **wait in the lair** like a camp and come for you within 8.5 m (giving up past 22 m and
  walking back, healing). Leave him be and go **64 m** away and they sink back, to rise again whole when you return.
  He's a strong mob like any other (60 XP, no drop of his own); defeating him completes the quest (hand it in to its giver). Each fights his own
  way:

  | Where | Boss | Escort | How he fights |
  |---|---|---|---|
  | The forest | The Chieftain | two Chieftain's Guards | the plain heavy hitter: a slow, hard axe |
  | The cave | The Hollow King | two cave spiders | slow, with a huge, wide slam (3.2 m, a broad arc) |
  | The crypt | The Lich | two brutes | stands off about 9 m and hurls fireballs: parry them back |
  | The swamp | The Bog Tyrant | two mire snakes | a long, narrow lunge (3.6 m) |
  | The desert | The Sand Reaver | two thornhulks | quick: short wind-ups and lighter hits, coming often |
  | The snowfields | The Rime Fiend | two yetis | the toughest: a wide, crushing blow |
- **A quest handed in** gives its XP (by its level, as below) and a **reward**: an item flung from its giver,
  landing out of your reach so you see it fall, its colour showing what it is: a **blue
  10%** of the time, else a green (two-handed weapons only drop from level 10, when you can use them). Walk over it to pick it up, or it comes to you by itself 1.6 s after it lands, so
  it's never left behind.
- **The Hearthstone** (a round button bottom left, shown out of town): a **5 s** cast, then you're back in town by
  the tavern's door (a short fade while the town comes in). **No cooldown.** Moving, attacking, an ability, tapping an
  enemy stops it ("Interrupted"); each hit you take sets it back 1 s. It takes you off the horse and
  turns auto attack off. A cast bar shows over his head.
- **The run goes on** until you fall or quit (pause → Leave town); either way a summary shows the quests completed, time,
  enemies defeated (and of each type), XP gained and the greens found.
- **Greens:** a cleared camp drops one **10%** of the time (camps no longer count towards anything else). It flies up out of the camp in an arc, trailing green light
  across the sky, and lands up to 2.5 m away under a tall green beam; walk within **2.6 m** to pick it up.
- **Shrines:** four per map, one of each kind, on the path (halfway along three of its legs and at the bend of a side
  trail): an old pillar with a glowing crystal. **Walk up to one** (within 2.2 m; no button) and its buff lasts
  **15 kills** (no timer), shown under his frame's bars, short ("Warding · 10 left", a bar for the kills left); a new shrine replaces the buff. Each shrine works once a run.
- **The arrow** (off unless switched on: Settings → Waypoint arrow, `warrior-guide`) is a guide, as in Diablo III, sitting at the edge of the screen on the side the target is (clear of the
  bars at the top and the buttons at the bottom). It **always** points to the nearest of the taken quests' mobs (one already
  up, or the nearest camp of them), or a giver with a quest done (or, with nothing taken, one with a quest on offer), **down the way you'd walk**: it finds the shortest way along the paths and trails
  and through the areas' passages and open cells (never across a ridge or an area's wall) and points at a spot 12 m
  along it, worked out four times a second. While a boss is up it points to him. Hidden once the target's on screen, or within 12 m.
- Health comes back at **8 per second** after **5 s** without being hurt.
- **Dying ends the run** (summary: XP gained, kills, time, greens found), back to the home screen. You keep the XP and
  the greens.
- Stats (the bar-chart button on the home screen) shows time played in runs, enemies defeated and a count of each
  enemy type over all runs (it also tracks greens found and shrines used).

## The world: Gloomwood
- **Place names**, new every run: each area, and each separate stretch of forest (forest chunks touching side to side;
  the town's chunk goes with the stretch its main gate opens onto), gets a name from its kind's list (`src/engine/names.ts`:
  20 for the forest, 12 for each area; the town has its own 24), shuffled, never the same name twice in a run. About
  half of runs have the forest in two or more stretches, cut apart by the areas and the town. Walking into somewhere
  new (a few steps in) brings up its name with what kind of place it is under it (Forest, Cave, Crypt, Swamp, Desert,
  Snowfields, Town).
- **Rolling ground** (`src/ui/terrain.ts`), only for show: the forest rises and falls in gentle hills and hollows (up to
  about 8 m from top to bottom, new every run), easing down over 12 m to the town and the areas, which stay flat. The
  rules stay on the flat: walking, reach and range ignore the hills.
- **Laid out afresh every run** from the run's seed, as Torchlight II lays out its overworlds: a grid of **7 × 6
  chunks**, each 64 m square (448 × 384 m in all). Chunks are big so the grid doesn't show: each holds two or three
  camps (or a landmark), paths bend through them, and ridges wander either side of the borders. The forest's south edge stays out of sight: you can't go further south than
  near it.
- The five areas (cave, crypt, swamp, desert, snowfields) each take a **2 × 2 block of chunks**, somewhere new every
  run (never on the forest's south start chunk or the chunk north of it), placed so the forest left over stays in one
  piece and each area meets it on at least two edges. The rest (about 20 chunks) is forest.
- **The town** you set out from fills the first chunk: on the forest's south edge (its main gate the north one), or the
  forest chunk outside one of the areas' ways in (moved over toward it, its main gate straight across from it; no camp
  in the room by that way in). That chunk counts as the start for everything that grows harder further off. Each run's town is new: a
  name (one of 24), a roof colour (blue, red, green or yellow, on its towers, banners and every building) and its own
  layout.
  - Walls 32 × 24 m in 8 m sections (KayKit Medieval Hexagon, drawn 4× size) with a tower at each corner; the south
    side, facing the camera, low. A gate (doors standing open, a banner either side) toward every open edge of its
    chunk, and toward an area that needs the chunk for one of its two ways in; a gate in the south wall is a plain gap.
    The paths run out through the gates; streets from each gate meet at a square in the middle.
  - Its buildings are set down where they fit, clear of the streets, walls and each other, each facing the nearest
    street: two homes first near the main gate (so the town is round you from the start), a well (or a market) by the
    square, a tavern, then homes and perhaps a blacksmith, church, lumber mill or windmill; barrels, crates, sacks and
    buckets by their doors, and lumber, long crates and wheelbarrows by the walls. You bump into the walls, towers and
    buildings, not the clutter.
  - **Townsfolk**, only for show (nothing in the game touches them; Quaternius's characters, loaded behind the
    loading card ("Writing your adventure"), with its scenery, so nothing pops in; a range of skin tones): two guards inside the main gate, either side of the street; someone at a few of the doors; two chatting
    by the square; two or three walking the streets between the gates and the square, pausing at each end. Those
    standing turn to look at you within 6 m and wave the first time you come within 3.5 m (again after 12 s).
  - No camps, shrines or mobs inside or near it. Leaving it (a few steps out of a gate) names the forest outside, and coming
    back names the town.
- The forest's chunks are joined like a maze: a random spanning tree from the start gives the **open** edges (a path
  crosses each), and about two in three of the others open too (`OPEN_EDGES`); the rest are **ridges** of rock and trees along the border, half
  of them with a gap in the middle; a ridge wanders up to 3.5 m either side of its border. Each forest chunk has a node
  near its middle (nudged up to 10 m); paths join the nodes across the open edges, crossing each border at a random
  point and bending on the way (each leg's middle pushed aside by up to 30% of its length).
- **Camps:** the ruins sit in the forest chunk furthest from the start, with a camp inside; every other forest chunk
  (but the town's) has **two or three camps** (three in two chunks in five, and in every dead end) round its node,
  14–21 m out and at least 17 m apart, each down a short bending trail of its own. What a camp holds depends on how far
  the chunk is from the start along the paths: goblins, wolves and woodland bandits near the start, then
  hobgoblins, then ogres (an ogre takes the place of two hobgoblins). Shrines go in four forest chunks
  without a landmark, by the node, on the side away from its camps.
- **Landmarks:** four forest chunks (not the town's or the ruins') each have one, a kind to each, as one of their
  camps' spots, in a clearing of its own, its front toward the node and its camp in front of it:
  - **Lumber mill** (13 m clearing): the mill, log piles, lumber and a wheelbarrow, the stumps of felled trees round
    it. Woodland bandits, 3 to 6.
  - **Abandoned tower** (11 m): a tall tower among fallen stones, a broken wall round it open at the front. An ogre
    (with goblins from the second tier; two ogres in the last).
  - **Ruined farmstead** (12 m): the house fallen in, a well, broken fencing, a barrow, sacks and barrels. Goblins and a
    wolf, then woodland bandits and wolves, then an ogre and bandits.
  - **Standing stones** (11 m): a ring of tall rocks, open front and back. A wolf den, 3 to 6 wolves.
- Mountains ring the world's edge (not the south, behind the camera) and the areas' outer walls, leaving gaps where
  the trails come through. The forest is oaks, birches and pines (with the odd dead tree, mossy stump or fallen log) where
  you'd see them, and lighter pines deep in the woods, in open glades near the paths and camps (the odd tree within 3 m of them), thickening further off; trees and rocks block movement,
  bushes and grass don't.
- **Camps:** a camp wakes when you come within **48 m**, well out of sight (its enemies are simply standing there, no
  rising in, so they're already there when you see them; the crypt's dead lie on the floor instead). While they wait they
  **pace about their spot**, as in WoW: a slow walk (1.1 m/s) to a point 2.5–7 m from home (so a walk crosses the camp), a pause of 2.5–7.5 s,
  and again (a boss waits still in his lair). They notice you
  within **8.5 m**, and once one notices you (or is hit) the whole camp comes. Chase them more than **22 m** from their
  camp and they give up, walk home and heal. An untouched camp goes back to sleep when you're **64 m** away. A cleared
  camp comes back **45 s** later, once you're 52 m away (out of sight).

## The areas: the cave, the crypt, the swamp, the desert and the snowfields
- Every map has all five, each walled in within its block of chunks and **joined to the forest** by **two to four mouths** on
  its edges facing the forest (the furthest-apart pair, then any other edge facing another forest chunk not next to one
  taken, never into the ruins' chunk if it can help it; the **entrance** is the one nearer the start), so it's a way
  through. A **trail** runs to each mouth from the node of the forest chunk it faces, and a passage (one 4 m cell wide)
  carries on inside to the room of that chunk. **Nothing moves you**: you walk in and out. Walking into an area's wall
  anywhere else puts you back outside; at a mouth, open ground up to 1.6 m away wins, so it's forgiving.
- As you walk in, the light and haze change over the first **10 m** from the forest's midday to the area's own, and its
  name comes up once you're 3 m in (the forest's name once you're 3 m back out from a mouth). Whatever was chasing you goes home when you cross
  (a boss too), and the camps inside don't follow you out.
- The mouths: the **cave**'s is an opening between heaps of rock, torches either side, the passage beyond fading into
  the dark. The **crypt**'s is an open gateway (gateposts either side, nothing across it; kept low when it's on the crypt's south side, facing the camera) in a stretch of stone wall with green-burning torches, its
  entrance in a **graveyard** (graves, gravestones, a broken fence, dead trees, lantern posts, about 12 m across, with a
  mausoleum). The **swamp**'s is the trail running into the reeds between two lantern posts. The **desert**'s is sand
  running out over the forest floor between boulders and cacti, with a brazier either side. The **snowfields**' is snow
  drifting out over the forest floor between snowy rocks and pines, with a torch either side.
- **The snowfields**: open snow under a cold, pale light and a blue-grey haze, walled by snowbound pines, birches and
  snowy rocks (low rocks and bushes on the side facing the camera, rocks and smaller trees at the sides, tall pines and
  big rocks to the north), with the odd snowy bush, rock, stump, fallen log or dead tree, the raiders' crates, barrels,
  chests and weapon stands, and torches. Snowlings, ice wolves, frost raiders and yetis.
- **The desert**: open sand under a hard sun and a pale dusty haze, walled by sandstone boulders and cacti (low rocks
  and dry grass on the side facing the camera, tall cacti and big boulders to the north), with dry grass, small cacti,
  bleached bones and pebbles, the bandits' crates, barrels and weapon stands, and braziers. Bandits, pricklings and thornhulks. **The swamp**: walled by jungle (low
  berry bushes and reeds on the side facing the camera, bamboo and bushes at the sides, palms and tall bamboo to the
  north), with shallow pools of murky water you can wade through (never by the passages or round a camp), reeds round
  the water, grass, flowers, vines and mushrooms on the mud, now and then a cauldron or pots, and glowing toadstools; a dim green haze under a dull sky.
  Frogs, wasps and snakes.
- Inside each, laid out afresh each run: a **room in each of its four chunks** (6–9 cells wide, 5–8 deep), joined by
  winding tunnels two cells (8 m) wide round the block (one link left out half the time), each holding a **camp** (two,
  apart along its length, in a room of 48 cells or more); the passages from the mouths lead to their chunks' rooms.
  Camps are a tier harder than the forest at the entrance, one more if they're over 45 m from both mouths.
- **The desert is open** instead, as the forest is: no rooms or tunnels, the whole block sand inside a wavy rim of rock
  1–3 cells deep, with the odd big boulder or stand of tall cacti to walk round (about one cell in thirty, none within
  14 m of a way in). Two camps in each of its four quadrants, at least 16 m apart and 14 m from the ways in.
- Walls are solid (they come from each place's grid) and kept low on the side facing the camera. Both are **well lit,
  like WoW's caves and dungeons** (bright coloured light, a tinted haze, not darkness): the cave warm amber, the crypt
  cool blue-green, with **torches** along the walls (warm flames in the cave, ghostly green in the crypt) and daylight at
  the passages in.
- **The cave** is the goblins' mine gone to the vermin: rock walls, ore, stone and old timber, lanterns on the walls, crates, barrels, chains and the odd anvil; rats (in swarms), cave spiders and bats (in flocks), with goblins and hobgoblins in some rooms. **The crypt** is dressed
  stone: tiled floor, stone walls, pillars, coffins, bones, skulls and candles, iron cages and candle stands; the dead (skeletons, skeleton archers,
  skeleton mages, skeleton brutes, and zombies). The forest keeps woodland things (goblins, wolves, hobgoblins).
- **The crypt's dead lie on the floor** (skeletons as heaps of bones, zombies where they fell) until you come within **9.5 m** of one, then the whole
  camp gets up (**1.5 s**, up to 0.45 s apart) before fighting. Lying or getting up, they can't be hit.
- **A boss** waits in his lair on his own ground for his quest: the forest's in the ruins, each area's in its far room.

## The camera
- **Behind** (the default, being tried): WoW's third person, 17 m behind him and 14 m up, swinging round behind the
  way he runs. To keep it from swaying: it follows his running (smoothed), not his facing (turning to an enemy never
  moves it); it waits until he's run more than about 25° off its line for 0.35 s, then turns till it's squarely behind
  him, easing in and out (a damped spring, at most about 63°/s); and a push on the stick keeps the direction it had
  when it started until you let go, so he runs straight while the camera comes round; the stick pushes relative to the view (up is the way the camera looks). **Top-down**: the original high
  view, always looking north. With the behind camera, scenery standing between it and him dithers away round the line
  to him, so he's never hidden. Settings → Camera switches between them (kept in the browser, `warrior-camera`); Settings → Zoom brings either closer
  or further out, 70–160%, more is closer (`warrior-zoom`).

- **His frame** (beside and under him, on the left, 112 px wide and inset from the edge, as WoW's player frame: his portrait, with his name, health, rage and swing timer stacked under it; his target's frame mirrored on the right, both aligned at the top). His portrait: his head as he's dressed (live: idling, blinking, now and then rolling his neck), the level on the frame's lower left, a red dot
  on its upper right when there's a talent point to spend or an upgrade in the inventory; tap it for the Character
  screen (the game waits).
- **The quest log** (right side, under the mini map; pause and mute top left): each taken quest's name over how it's going ("Wolf pelts: 5/10",
  "Goblins slain: 4/8", "Chieftain slain: 0/1"; "Complete" in green once done). Tap one for its card.
- **The target frame** (on the right, mirrored: its portrait, then name and health under it, the health draining toward the right): what you've targeted, its portrait (live,
  framed on its head), its level coloured by how it compares with yours (?? for a skull), its name and its health (with
  numbers). A boss's and his escort's portrait has a gold, winged frame, as WoW's elites. Its debuffs (Rend, Sunder Armour, Poison Sting, Hunter's Mark) show as icons under its health, as over its health bar; his own frame has a row for his (none yet).
- **The quest's objectives** (the camps with the taken quests' mobs, not yet cleared; a boss's lair; the boss once he's
  up; a giver with a quest done, their **?**; with nothing taken, the givers' **!**) are
  marked on the mini map (the three nearest; if none is in view, the nearest right at its edge with a gold pointer out to the rim, the way to go) and the full map (all) with the gold sword the quest's mobs have by
  their health bars. The givers always show on them as **one mark** (they stand close together), big and chunky: a gold ? if a quest's done,
  else a gold ! if there's one you can take, else a grey ? (taken, not yet done). Over their heads the marks are big and
  chunky too, bobbing gently.
- **The mini map** (top-right corner, round): turns with the view (up is the way the camera looks; Settings → Mini map keeps
  north up instead, `warrior-mapnorth`), an N on its rim, the warrior a white arrow in the middle pointing his way, 126 m
  each way. Tap it for **the full map**, the whole world north up with him on it (the game waits; tap to close): the forest's paths and clearings, the rock ridges, the town and the areas (their open ground lighter, the
  swamp's water blue).

## Combat
WoW-style, protection warrior: **auto attack** plus instant abilities on a **global cooldown**. Nothing is timed: no
block button, no parry window.
- **Auto attack** has no button: it starts by itself when an enemy fighting you comes within reach, when one attacks
  you (even an archer), or when you use an ability; a ring marks your target. You swing on the weapon's timer **while
  the target is in reach**; you never walk to it yourself. When it dies, auto attack turns to the nearest enemy
  fighting you (within 4.5 m), or stops. A red arrow bobs slowly over your target. A thin white line under the rage bar fills up
  to your next swing. **Tap an enemy** to make it your target (auto attack turns on at it). A red
  glow breathes round the screen's edge while it's on.
- **Auto attack by style** (sword; damage at level 1, before level power and gear):

| Style | Swing | Damage | Damage a second |
|---|---|---|---|
| With a shield | 1.8 s | 43 | 24 |
| With a two-hander | 2.8 s | 67 | 24, and a second enemy in reach takes half |
| Dual wielding | 1.8 s | 29 main hand, 14.5 off hand | 24 |

- Reach **1.7 m**; a swing's blow lands 0.16 s in.
- **The global cooldown:** **1.2 s** after Charge, Rend, Thunder Clap, Overpower or Execute, none of them can be used
  (Heroic Strike and Cleave aren't on it). The buttons show it as a sweep.
- **Your hit table** against an enemy's blow: **dodge** 5% + 0.1% per Agility; **parry** by style (shield 5%,
  two-handed 8%, dual wield 6%) + 0.05% per Strength (talents add); each at most **30%**. A parry staggers the attacker
  for 0.5 s. With a **shield**, **block** 10% + 1% per class of the shield (Recruit's 10% … Champion's 15%; talents add),
  at most 50%: a blocked hit loses **60%** of its damage. Shots can be dodged or blocked, never parried.
- **Enemies' hit table** against your swings, Rend, Sunder Armour and Execute: they **dodge** 6% + 2% per level above
  yours (at least 3% however far below you; at most 25%), and **armed** ones (goblins, skeletons, guards, the bosses) **parry**
  as often. A dodge or parry readies **Overpower** (once learned). Overpower, Charge and Thunder Clap can't be dodged
  or parried.
- At most **three** melee enemies attack you at once; the rest circle at 2.8 m, waiting their turn. Ranged enemies
  don't wait.
- Every enemy attack has a wind-up shown by a red wedge on the ground where it will land, filling as it winds up.
- Light enemies (goblins, skeletons, archers, skeleton mages) flinch out of their wind-up when hit. Brutes and the
  bosses have **poise**: they finish their swing whatever you do.
- **Crits** (from Cruelty and Agility) double a hit's damage (more with Impale).
- Hits have hit-stop: 50 ms (a swing), 80 ms (Charge), 100–160 ms (abilities), 70 ms on a crit.

## Warrior
Abilities are learned by level (the button appears then): **Charge is the big button** in the corner (dragging it
walks, as dragging anywhere does), the rest in an arc round it; **Overpower** and **Execute** pop up, gold, **over the warrior's head** (side by side when both are ready)
only while they can be used. An ability pressed without the rage shakes and nothing happens. Their damage is
in units of a normal swing (43 at level 1): ×1 with a shield, ×1.3 two-handed, ×0.85 dual wield.

| Ability | Level | Rage | Effect |
|---|---|---|---|
| Heroic Strike | 2 | 15 | A blow of its own at once (the trail burns red, with red slashes down): a main-hand swing for +0.9 units more, at a target in reach; it gives no rage. On the GCD; the swing timer carries on |
| Charge | 1 | +15 | His first move, the rage builder: costs none, gives 15 (from level 2, when there's Heroic Strike to spend it on). Rushes an enemy up to 14 m away (however close) at 24 m/s (invulnerable), 30 damage and a 1.1 s stun to everything within 1.6 m of the impact; starts auto attack. 5 s cooldown |
| Cleave | 4 | 20 | A blow of its own at once (a green trail and a wide green sweep): a main-hand swing at two enemies within 2.6 m for +0.4 units more; it gives no rage. On the GCD |
| Rend | 6 | 10 | A bleed on your target (Rend's icon as a debuff over its health bar while it lasts): 3 ticks of 0.4 units, the first at once, then every 3 s |
| Sunder Armour | 8 | 0 | A passive (no button): every Heroic Strike cracks its target's armour: it takes 15% more from everything for 20 s (its icon a debuff over its health bar; a fresh one starts it again) |
| Overpower | 12 | 5 | Ready once your target dodges or parries (it keeps till used): 1.6 units, +25% chance to crit |
| Thunder Clap | 14 | 20 | 0.9 units to everything within 5 m, and they act at 55% speed for 10 s. 4 s cooldown |
| Execute | 18 | 15 | Only on a target under 20% health: 3 units |

- **Learning something** at a level up (an ability, a fighting style, the horse) pauses the game on a card: its
  icon, name, one line, and the next thing to come ("Next move learned at level 12: Overpower"); × or OK carries on.
- **Seven buttons a class at most**: the Knight's Charge (big), Heroic Strike, Cleave, Rend, Thunder Clap,
  and Overpower and Execute popping up; the Archer's Concussive Shot (big), Arcane Shot, Multi-Shot, Poison Sting, Frost
  Trap, and Rapid Fire and Kill Shot popping up. Sunder Armour and Hunter's Mark come with Heroic Strike and Arcane Shot.
- **Debuffs** (Rend, Sunder Armour) show as their icons in a row over the enemy's health bar, in the order they went
  on.
- **Fighting styles** are learned too: **two-handed at level 10**, **dual wield at level 16**. **The horse** at level 20.
- **No on-next-attack moves**: every ability goes off at once, on the global cooldown, paid when used. Its button is lit
  only with the rage (or Focus) for it **and an enemy in range** (in reach for the Knight's blows, Thunder Clap's radius,
  Charge's range, bow range for the Archer's shots; Frost Trap any time), dim otherwise; used, it glows and throws out a
  ring in its own colour.

## Archer
The second class: a separate character (Change character → New character → Knight or Archer), with her own level, gear, bag
and talents. She wears **leather** (60% of plate's armour) and fights only from range, with a **bow or crossbow**;
**no melee moves or weapons**. Her main attribute is **Agility** (below, Gear). Her rage is called **Focus** (the same
bar and rules, its own colour). Drawn with the KayKit Rogue: her hood is her helm.

- **Auto Shot** is her auto attack: an arrow at her target **anywhere within 16 m, close up too**, **moving or
  standing** (a casual game: no stopping to shoot), every 2 s × the weapon's speed, each for 47.8 × the same (the same
  damage a second as a one-handed swing). It starts by itself at an enemy fighting her anywhere in range (or one
  tapped); she loses a target past 20 m. An arrow can be dodged, and gives Focus as a swing gives rage.
- Her moves are instant shots at her target anywhere in range
  (moving or not; they can be dodged, as the Knight's blows), in units of a normal swing (43), each worth about what
  its Knight twin is for the same rage. **Concussive Shot is her big button** (her first move, the Focus builder, as Charge is the Knight's); **Rapid Fire** and **Kill Shot** pop up over her head as
  long as they can be used.

| Ability | Level | Rage | Effect |
|---|---|---|---|
| Arcane Shot | 2 | 15 | As Heroic Strike: an arrow of its own at once, the shot +0.9 units more; it gives no Focus. On the GCD |
| Concussive Shot | 1 | +15 | As Charge: costs none, gives 15 Focus (from level 2). 0.3 units, and the target does everything at 55% speed for 4 s ("Dazed"). 5 s cooldown |
| Multi-Shot | 4 | 20 | As Cleave: at once, an arrow each at her target and the 2 nearest others within 7 m of it, each 80% of the shot (about what Cleave gives); no Focus. On the GCD |
| Poison Sting | 6 | 10 | Poison on her target (its icon as a debuff): 3 ticks of 0.4 units, the first at once, then every 3 s |
| Hunter's Mark | 8 | 0 | A passive (no button), as Sunder Armour: every Arcane Shot marks its target: it takes 15% more from everything for 20 s (its icon a debuff) |
| Piercing Shots | 10 | 0 | A passive (no button; her twin of two-handed's swings hitting another): each Auto Shot arrow carries on through its target into the next enemy it meets, for half |
| Frost Trap | 14 | 15 | Set at her feet (one at a time); the first enemy within 2.2 m springs it: everything within 5 m attacks (and does everything) at 55% speed for 10 s. 4 s cooldown |
| Rapid Fire | 12 | 5 | Ready once she crits (it keeps till used): another instant shot, 1.6 units |
| Kill Shot | 18 | 15 | Only on a target under 20% health: 3 units |

- **The quiver** slot opens at level **16** (no quivers drop before); a quiver carries attributes only, half an item's
  worth (her twin of the Knight's dual wield, which adds a choice rather than power). **The horse**
  at level 20, as the Knight's.

## Fighting styles and weapon types
Three styles, by the weapons worn, and four weapon types. **Pick one on the Character screen** (home, or pause mid-run):
the weapon slots under the doll run Main hand, Shield, Off hand, Two-hand, with **Equip** under the shield (weapon and
shield, from level 1), the two-hander (two-handed, from level 10) and the off hand (dual wield, from level 16), once you
have that style's weapons; the one in use says Equipped. There's no style button in the game view. The style's weapons' stats come with it; health keeps its share of the most. A run starts in the style last
used. Movement is the same in every style.

**Every weapon deals the same auto-attack damage a second** at the same weapon rating, and every style's swings do
too before the style's own damage (a test checks); they differ in how it comes (above), and in what the style trades:

| Style | Parry | Block | Damage dealt | Damage taken |
|---|---|---|---|---|
| Weapon and shield | 8% | 10% + 1% per class of shield | ×1 | ×1 |
| Two-handed | 5% | none | ×1.15 | ×1.15 |
| Dual wield | 5% | none | ×1.15 | ×1.15 |

**The trade:** two-handed and dual wield hit harder (everything you deal, swings and abilities) but take more (every
hit, after armour), with less parry and no block; weapon and shield is the safe one (as WoW's Defensive stance
against Battle and Berserker).

| Weapon | Speed | Its swings |
|---|---|---|
| Sword | ×1 | +5% chance to crit |
| Axe | ×1.1 | A second enemy in reach takes half |
| Mace | ×1.2 | 10% chance to stagger what it hits for 0.8 s, poise or not (not a boss) |
| Spear | ×1 | 1.2 m more reach |
| Bow | ×1 | The Archer's Auto Shot (below) |
| Crossbow | ×1.35 | The Archer's: slower, harder shots, +3% chance to crit |

A slower weapon's swings take longer by its speed and hit harder by as much.

## Rage
- A red bar under the (green) health bar, **0–100**, empty at the start of a run. **At level 1 there's no rage at all** (nothing spends it: the bar is hidden and Charge,
  swings and hits give none); from level 2 (Heroic Strike, or the Archer's Arcane Shot) it shows, starting from 0.
- Built by your **main-hand swings** (3.2 per second of the swing: 5.8 a swing with a shield, 9 two-handed; the off
  hand half as much), by **being hit** (40 × the share of your max health it took: a tenth of your health gives 4,
  blocked hits too) and by **Charge** (15). Heroic Strike's and Cleave's swings give none.
- It **never drains**: what you build stays for the rest of the run (no time pressure).
- Every ability but Charge costs rage (above); Focused Rage takes 1 off each.

## Talents
Each class has its own tree; the Knight's:

| Talent | Row | Effect per rank | Max |
|---|---|---|---|
| Cruelty | 1 | +2% chance to crit | 5 |
| Toughness | 1 | +8 max health | 5 |
| Fleet Foot | 1 | +3% move speed | 5 |
| Flurry | 2 | +4% attack speed | 5 |
| Shield Mastery | 2 | +2% chance to block | 5 |
| Focused Rage | 2 | Abilities cost 1 less rage | 3 |
| Improved Cleave | 3 | Cleave hits one more enemy | 3 |
| Blood Craze | 3 | Heal 1 per hit | 5 |
| Improved Charge | 3 | Charge cooldown 8% shorter | 5 |
| Impale | 4 | Crits deal +20% more | 5 |
| Shockwave | 4 | Charge stuns everything near where you land for 0.5 s | 3 |
| Improved Overpower | 4 | Overpower deals +15% more | 3 |
| Battle Fury | 5 | +5% damage while at half rage or more | 3 |
| Fervour | 5 | Thunder Clap heals 5% of max health | 3 |
| Momentum | 5 | Charge deals +12% more | 5 |
| Executioner | 6 | +4% damage | 5 |
| Unbreakable | 6 | +10 max health, +1% chance to block | 5 |
| Sweeping Strikes | 6 | Overpower hits everything around you, +10% damage | 3 |

- **Rows of three**, one talent in each column for a way to play: offence (left), defence and health (middle),
  movement and the rest (right).
- A **row opens once 5 points per row above it** are spent in the rows above (any of their talents count): row 2
  needs 5, row 4 needs 15. Nothing on a row waits for a level of its own (abilities, styles and the horse come by
  level instead).
- **Impale** needs all 5 ranks of Cruelty first, and **Momentum** all 5 of Improved Charge.
- A talent that only does something with an ability you haven't learned yet can still be bought.
- What can't be had yet is greyed out. A save from before the tree changed keeps what still fits and gives the rest back
  as points.
- **Shockwave:** stuns everything within 3.5 m of where you land, 0.5 s per rank. **Sweeping Strikes:** Overpower hits
  all the way round, 1 m further. Charge's cooldown can't go below 40% (2 s). All talent damage, like everything you
  deal, is then multiplied by your level and gear bonus.

**The Archer's tree** is the Knight's slot for slot, each talent the same kind of thing for her (rage is Focus,
blocking is dodging; Cleave, Charge, Overpower and Thunder Clap are Multi-Shot, Concussive Shot, Rapid Fire and Frost
Trap).
Toughness, Fleet Foot and Blood Craze are the same talents in both.

| Talent | Row | Effect per rank | Max | The Knight's twin |
|---|---|---|---|---|
| Lethal Shots | 1 | +2% chance to crit | 5 | Cruelty |
| Swift Shots | 2 | +4% attack speed | 5 | Flurry |
| Evasion | 2 | +2% chance to dodge | 5 | Shield Mastery |
| Focused Aim | 2 | Abilities cost 1 less Focus | 3 | Focused Rage |
| Improved Multi-Shot | 3 | Multi-Shot hits one more enemy | 3 | Improved Cleave |
| Improved Concussive Shot | 3 | Concussive Shot cooldown 8% shorter | 5 | Improved Charge |
| Mortal Shots | 4 | Crits deal +20% more | 5 | Impale |
| Entrapment | 4 | Frost Trap stuns what it catches for 0.5 s | 3 | Shockwave |
| Improved Rapid Fire | 4 | Rapid Fire deals +15% more | 3 | Improved Overpower |
| Hunter's Fury | 5 | +5% damage while at half Focus or more | 3 | Battle Fury |
| Frost Ward | 5 | Frost Trap heals 5% of max health when it springs | 3 | Fervour |
| Concussive Force | 5 | Concussive Shot deals +12% more | 5 | Momentum |
| Marksman | 6 | +4% damage | 5 | Executioner |
| Survivalist | 6 | +10 max health, +1% chance to dodge | 5 | Unbreakable |
| Barrage | 6 | Rapid Fire hits everything near the target, +10% damage | 3 | Sweeping Strikes |

- **Mortal Shots** needs all 5 ranks of Lethal Shots, **Concussive Force** all 5 of Improved Concussive Shot. **Barrage:** everything
  within 3.5 m of Rapid Fire's target. **Entrapment** doesn't stun a boss. Concussive Shot's cooldown can't go below 40% (2 s).

## Gear
The Knight wears **plate** and the Archer **leather**; each class can find the other's gear (a quarter of drops: the
rest are made for your class), shown with a red ✕ in the bag and "Knight only" or "Archer only" on its card, but
can't wear it. The Knight's weapons are swords, axes, maces, polearms and shields; the Archer's bows, crossbows and
quivers. Leather's classes: Scout's, Hide, Tanned, Ranger's, Hardened, Stalker's (as plate's, every five levels).

**Attributes by class:** each class's main attribute gives **1% damage** a point (the Knight's Strength, the Archer's
Agility) and grows by 3 a level; the other grows by 1 and does far less (a Knight's Agility: 0.2% crit and 0.1% dodge;
an Archer's Strength: 0.2% damage). An Archer's Agility also gives 0.15% crit and 0.08% dodge. Stamina (2 health) and
Spirit (regen) are the same for both.

The Knight's gear: Greens (uncommon) and blues (rare) for now; no prefixes, epics or set bonuses yet. An item
has a kind (an armour piece, a one-handed weapon, a shield or a two-handed weapon), an item level, a **class** by its
item level, a base, and suffixes. Item levels follow the run level: run level 1 drops item levels 1–6, run level 2
drops 7–12, and so on (`rollItem` in loot.ts).

**Slots:** six armour pieces (helm, shoulders, chest, gloves, leggings, boots), always worn, and the weapon slots of
the three fighting styles: **main hand**, **off hand**, **shield** and **two-handed**. A one-handed weapon goes in
either hand. Only the style in use counts its weapons (armour always counts).

**Classes**, a new one every five item levels, each with its own look on the warrior (below) and its own name:

| Class | Item levels |
|---|---|
| Recruit's | 1–5 |
| Iron | 6–10 |
| Steel | 11–15 |
| Knight's | 16–20 |
| Reinforced | 21–25 |
| Champion's | 26–30 |

Names: the class, then the piece: Helm, Pauldrons, Breastplate, Gauntlets, Legplates, Sabatons, Shield; one-handed
Sword, Axe or Mace; two-handed Greatsword, Greataxe, Maul or Spear (spears are two-handed only). A green adds its
suffix ("Steel Breastplate of the Bear").

**Bases:** armour pieces and shields have **armour** = share × 8 × 1.5^((item level − 1) / 6), rounded; shares: chest
1, leggings 0.8, helm and shoulders 0.6, gloves and boots 0.5, shield 1.2 (counted only in the weapon and shield
style). Weapons have a **damage** rating = 10 × 1.5^((item level − 1) / 6). Everything you deal is multiplied by the
square root of your weapon's rating over the rating of a weapon of your level (between ×0.6 and ×1.3; dual wield
averages the two blades), so an old weapon falls behind as you level and a new class is a real upgrade. With no main
hand weapon he fights with his own sword (rating 10) and shield.

**Armour** cuts a hit by armour / (armour + 128 × 1.5^((attacker level − 1) / 6)): a full set of your level's armour
takes off about a fifth.

**Suffixes** give attributes: an item has `1 + round(0.6 × item level)` points (one-handed weapons and shields ×1.3,
two-handed weapons ×2.6, so every style's weapons add up to the same), split between the suffix's attributes (35–65%
to the first). One pool for armour and weapons:

| Suffix | Stats |
|---|---|
| of Strength | Strength |
| of Stamina | Stamina |
| of Agility | Agility |
| of Spirit | Spirit |
| of the Bear | Strength, Stamina |
| of the Tiger | Strength, Agility |
| of the Monkey | Agility, Stamina |
| of the Boar | Strength, Spirit |
| of the Whale | Stamina, Spirit |
| of the Wolf | Agility, Spirit |

| Attribute | One point gives |
|---|---|
| Strength | +1% damage |
| Stamina | +2 max health |
| Agility | +0.4% chance to crit |
| Spirit | Health comes back 3% faster (and a little sooner) |

**Blues:** a quest's reward is a blue **10%** of the time instead of a green. A blue has **two different suffixes**
(each with half of 1.5× a green's points) and a name of its own: its class's word and a word for the piece
("Gravewatch Helm", "Bonesplitter"). Blues show in blue (names, icon frames, beam, sky trail) and go only if you Sell
all.

Items saved before plate keep their slot (the old weapon slot is the main hand), item level and attribute points, and
get their class's base. Items from the brief spell of direct stats (9 December) turn back into attributes (Damage →
Strength, Health, Armour, Damage reduction and Block → Stamina, Crit and Attack speed → Agility, Regen → Spirit).

## Gear you can see
Each armour piece worn shows on the warrior in its class's colours: the knight's own plate with its metal recoloured
(Recruit's worn rust-brown iron, Iron dull iron, Steel bright steel, Knight's blued steel, Reinforced blackened steel,
Champion's gold) and its cloth too (drab, green, red, royal blue, crimson, white). The arms split at the elbow
(shoulders, gloves) and the legs at the knee (leggings, boots), so every piece shows on its own; an empty slot shows
his own steel. He holds the weapons of the style in use (sword and shield: main hand and shield; two-handed; dual
wield: a blade in each hand), a model for each class and weapon type from the KayKit packs, tinted to the class's
metal (`src/ui/gearLook.ts`). In the run and on the paper doll.


## Shrines
| Shrine | Buff for 15 kills |
|---|---|
| Shrine of Power | Double damage |
| Shrine of Frenzy | 40% faster attacks, 30% faster movement |
| Shrine of Warding | Take half damage |
| Shrine of Storms | Every 0.5 s, lightning strikes the 3 nearest enemies within 7 m for 28 |

## Enemies
| Enemy | Health | Hit | Wind-up | XP | Notes |
|---|---|---|---|---|---|
| Goblin | 84 | 6 | 0.85 s | 2 | Fast, in packs. Hitting it interrupts its swing |
| Wolf | 66 | 5 | 0.7 s | 2 | The forest's: very fast, in packs, a short bite. Hitting it interrupts it |
| Rat | 45 | 4 | 0.6 s | 1 | The cave's: quick, in swarms, a nip. Hitting it interrupts it |
| Cave Spider | 200 | 14 | 1 s | 4 | The cave's heavy: a slow venomous lunge. Can't be interrupted |
| Bog Frog | 70 | 6 | 0.7 s | 1 | The swamp's: hops in, a tongue-lash. Hitting it interrupts it |
| Marsh Wasp | 50 | 5 | 0.55 s | 2 | The swamp's: very fast and fragile, a sting. Hitting it interrupts it |
| Mire Snake | 140 | 13 | 0.95 s | 4 | The swamp's: a long lunge with a clear wind-up. Hitting it interrupts it |
| Zombie | 150 | 11 | 1 s | 3 | The crypt's: slow and sturdy, a heavy swing. Lies on the floor till you come close, then rises. Hitting it interrupts it |
| Dune Bandit | 95 | 8 | 0.8 s | 2 | The desert's: quick, in gangs, a blade. Hitting it interrupts it |
| Prickling | 60 | 5 | 0.65 s | 1 | The desert's: a small biting cactus. Hitting it interrupts it |
| Thornhulk | 330 | 20 | 1.2 s | 5 | The desert's heavy: a hulking cactus with a slow punch. Can't be interrupted |
| Hobgoblin | 360 | 22 | 1.25 s | 5 | The forest's heavy: a hulking goblin with an axe. Can't be interrupted |
| Woodland Bandit | 95 | 8 | 0.8 s | 2 | The forest's: the desert's bandit in green, quick, in gangs, a blade. Hitting it interrupts it |
| Ogre | 720 | 34 | 1.45 s | 10 | The forest's heaviest, worth two hobgoblins: very slow, a huge, wide club swing; barely moved by knockback. Can't be interrupted |
| Cave Bat | 48 | 5 | 0.55 s | 1 | The cave's: quick and fragile, flying in flocks. Hitting it interrupts it |
| Skeleton | 120 | 9 | 0.95 s | 2 | Rises from the ground. Hitting it interrupts its swing |
| Brute | 390 | 24 | 1.3 s | 5 | Can't be interrupted: block, parry or charge it |
| Snowling | 60 | 5 | 0.65 s | 1 | The snowfields': a little yeti, in swarms, a bite. Hitting it interrupts it |
| Ice Wolf | 80 | 6 | 0.7 s | 2 | The snowfields': very fast, in packs, a little tougher than the forest's. Hitting it interrupts it |
| Frost Raider | 110 | 9 | 0.85 s | 2 | The snowfields': axe-men in war parties. Hitting it interrupts it |
| Yeti | 380 | 22 | 1.25 s | 5 | The snowfields' heavy: a slow, crushing punch. Can't be interrupted |
| Chieftain | 1300 | 30 | 1.4 s | 60 | The forest's boss: waits in the ruins for his quest. Can't be interrupted |
| The Hollow King | 1400 | 32 | 1.6 s | 60 | The cave's boss: a huge, wide slam. Can't be interrupted |
| The Lich | 1000 | 26 | 1.2 s | 60 | The crypt's boss: keeps about 9 m away and hurls fireballs. Can't be interrupted |
| The Bog Tyrant | 1300 | 30 | 1.3 s | 60 | The swamp's boss: a long, narrow lunge. Can't be interrupted |
| The Sand Reaver | 1150 | 22 | 0.95 s | 60 | The desert's boss: quick, short wind-ups, often. Can't be interrupted |
| The Rime Fiend | 1500 | 34 | 1.5 s | 60 | The snowfields' boss: the toughest, a wide, crushing blow. Can't be interrupted |
| Chieftain's Guard | 480 | 18 | 1.2 s | 10 | Two rise with the Chieftain, either side of him (the other bosses bring two of their ground's toughest, with at least as much health). Can't be interrupted |
| Skeleton Archer | 102 | 8 | 0.9 s | 2 | Keeps about 8 m away and fires crossbow bolts |
| Skeleton Mage | 135 | 16 | 1.1 s | 3 | Keeps about 9 m away and throws slow, heavy fireballs |

- **Mob levels**, as in WoW. A camp's mobs are its run level's first level near the start of the map up to 4 above
  for the toughest camps (heavies one more, within the band); a boss's escort are the band's top and he's one
  above it. Each level gives ×1.5 health, ×1.35 damage and ×1.6 XP every six levels. The level shows to the left of the
  health bar (always shown while it's up; a quest-yellow sword beside it marks the mobs the quest you're on asks for, or
  the boss while he's up), coloured by the gap to yours, and the gap changes the fight both ways by
  **12% a level** (your damage × 1.12^(you − it), its damage to you × 1.12^(it − you)):

  | Colour | Its level | Your damage | Its damage | XP |
  |---|---|---|---|---|
  | Grey | 10+ below | up to ×3 | down to ×0.25 | none (a grey quest gives a twentieth) |
  | Green | 3–9 below | ×1.4–2.8 | ×0.36–0.71 | much less (−12% a level, to a tenth) |
  | White | within 2 | ×0.8–1.25 | ×0.8–1.25 | about the same |
  | Red | 3–9 above | ×0.36–0.71 | ×1.4–2.8 | a little more (+5% a level, to ×1.3) |
  | Skull (no number) | 10+ above | ×0.25 | ×4 | — you won't live to see it |

  With your level's power keeping pace (×1.5 damage every six levels), a fight at the level meant for a run level takes
  the same hits whichever run it is, and two run levels down mobs fall in one or two. Camp mobs have three times the
  health they had; the Chieftain and his guards twice. Quests have the level of the middle of their band, and their XP falls away the same way, so farming a lower run's quests isn't worth it (one run level down: well under half; two: a twentieth).

- At most **three** enemies attack at once; the rest circle, waiting their turn.
- Every attack shows a red wedge on the ground where it will land.

