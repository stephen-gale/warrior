# Farstead: design

## The pitch
A satisfying fight you can play **one-handed in portrait**, with minimal moving. Not twitchy like Hades: the fight
is WoW's: auto attack on a target, instant abilities on a global cooldown, and dodge, parry and block are chances, not
timing. The grind is
the game, as in WoW, so progression has to stay enticing; moment to moment it should feel good, not demanding.

**No time pressure.** Nothing the player has earned or built may run out with time: no buff timers, no draining
bars (rage keeps), no countdowns to beat. Time limits add stress the game doesn't want. If something needs to end,
end it by what the player does (shrine buffs last a number of kills). Cooldowns on abilities are fine; they don't take
anything away.

## Controls (one thumb)
- The warrior only moves and attacks when you tell him to.
- **Drag anywhere above the buttons** (below the top of his head) to move (a stick appears under your thumb): any nudge
  past a few pixels runs at full speed, however far you push. **Swipe left or right above him** to turn the camera
  round him (he stays put; a swipe across the screen turns it about 200°, grabbing the world).
- **Buttons (Diablo Immortal style):** a cluster in the bottom-right corner: a big **Charge** in the corner (from level 4;
  dragging it walks too) and the other abilities in one arc round its upper left, each appearing at the level it's
  learned: Heroic Strike, Rend, Cleave, Thunder Clap. **Auto attack has no button**: it starts by itself when an
  enemy fighting you is in reach or attacks you, and a red glow breathes round the screen's edge while it's on.
  Overpower and Execute pop up gold **under the warrior** only while they can be used.
- **Pause** at the top left (Resume, Character, Talents, Quit run); the game also pauses when the app goes to the background.

## Progression: early WoW
Why progress feels worth it (from comparing WoW and Diablo 3 with Archero and Deep Rock Survivor): loot that changes
how you play, a character that's yours and keeps growing, outgrowing content then choosing harder content, several
overlapping goals, and big reward moments. Archero-style run upgrades were cut: three layers changing the same numbers
made every choice mushy and stopped the fight with menus.

So it's early WoW: the character's level (to 30) and XP are kept between runs and never wasted; each level is a ding
and a talent point, and **talents are what change the abilities** (Cleave, Shockwave, Sweeping Strikes). Gear is
greens with WoW-style suffixes ("of the Bear") and the Chieftain's occasional named blues; epic and legendary items and
set bonuses come later. **Run levels** are the difficulty tiers: each much harder, with more XP and better greens, opening only after a
good deal of progress. **Shrines** give a buff for 15 kills when you walk up to them (no button, no timer). A green flies out in an arc
trailing green light across the sky and lands under a beam, as Diablo does for legendaries.

## The world, a run and combat
Every rule and number is in `docs/mechanics.md`. In short: one open zone (Gloomwood), laid out afresh each run and
streamed in 16 m chunks; camps fill a rift bar that summons the Chieftain, whose death completes the run. Warrior
only for now (the Mage is recorded in `docs/mage.md`). Scenery: KayKit Forest Nature Pack (trees, bushes, rocks,
grass), Medieval Hexagon (camps, the edge), Dungeon Remastered (the ruins).

- **Home:** the character's level, **New town** (starts a run), the **run level** (arrows), **Character** (gear and bag) and
  **Talents** (with a badge for points to spend); a gear for Settings (Stats: time played in runs and enemies
  defeated, more tracked in `src/ui/stats.ts`; and Credits).

## Look
Polished, not a mobile ad. The scene is a forest at midday (Steve missed the colour of dusk's predecessor): bright sky
light, a high warm sun with short shadows, a pale green haze, filmic tone mapping and a light CSS vignette. No post-processing (bloom, colour
grade): it made the frame rate really bad on Steve's phone, so it was taken out. The UI
is dark iron and stone with thin bronze edges and parchment text: no candy colours, no pulsing. Ability buttons are
dark enamel discs in bronze-rimmed iron rings. Fonts (bundled): **Cinzel** for titles, banners and buttons (carved
capitals), **Alegreya Sans** for everything else; damage numbers are smaller and crisper. Screens ease in (their
parts rise one after another), banners ease in between two fine rules, and enemy health bars are thin. The home and
end-of-run screens have an opaque backdrop. Characters are less chunky than the packs: smaller heads, slimmer bodies. All in `src/ui/style.css` and the renderer setup in `src/ui/view.ts`.

## Feel
- A swoosh trails every swing: a ribbon traced by the blade over the last 0.14 s, warm white with a faint ember-orange
  edge (hotter on the combo finisher and Overpower). Kept subtle because it's the basic attack.
- Camera far back and high, so characters are small on screen as in Diablo Immortal.
- Hit-stop: 50 ms on light hits, 90 on the combo finisher, 80 on charge, 140 on Overpower.
- Enemy flash, sparks, damage numbers, camera shake (trauma²), Android vibration.
- Fixed 60 Hz simulation with interpolated rendering, so movement stays smooth on 90/120 Hz screens.
- Recorded sound (CC0, `public/sounds/CREDITS.md`, built by `scripts/build-sounds.py`): real sword swings (an axe's for
  the finisher), the blade's bite on a hit, shield blocks, blade-on-blade with a bell for a parry, a grunt, a rush of air
  and rattling armour on the charge, footsteps for each kind of ground (cobbles in town, grass and leaves in the forest,
  gravel in the cave, stone in the crypt, mud in the swamp, sand, snow), hooves on the
  horse. Synthesised rumbles and chimes fill the gaps.
- Music for each kind of ground, cross-faded as you walk into another (quieter while paused; none on the home screen,
  none in the background).

## Rooms (replaced by the open world)
Five rooms that loop, enemies getting 15% more health each time round. Clearing a room raises the portcullis; walk
through it for the next room and a quarter of your health back. Death restarts from room 1.

| Room | Enemies |
|---|---|
| 1 | 4 goblins |
| 2 | 2 skeleton minions, 3 goblins |
| 3 | 1 brute, 2 minions |
| 4 | 6 goblins, 1 minion |
| 5 | 2 brutes, 2 goblins, 1 minion |

## Not in the prototype yet
Rare, epic and legendary items and set bonuses; gear shown on the knight; collections; more zones, more enemy types (chargers), a rage resource.
Charge and Overpower are WoW's ability names; rename them if this follows the healer game's own-names rule.

## Decisions
| Date | Decision |
|---|---|
| 2026-12-12 | **No on-next-attack moves**: Heroic Strike, Cleave, Arcane Shot and Multi-Shot go off at once like the rest, on the global cooldown, paid when used. Every button glows its ring colour as it's used, and is dim unless there's the rage (or Focus) **and an enemy in range**. |
| 2026-12-12 | The shrine buff sits under his bars in his frame, shortened to the shrine's name and kills left ("Warding · 10 left"). |
| 2026-12-12 | Run I no longer limits you to one quest at a time: all three givers' quests can be taken on every run. |
| 2026-12-12 | The town's walls and gates are dressed as laid stone (staggered blocks in darker mortar, drawn in their shader). Out of town the Knight pulls his visor down (our own visor plate on the helmet, raised over his brow in town) and the Archer pulls her hood up (if she wears a helm); both show on his portrait too. Debuffs show under the frames' bars (the target's: Rend, Sunder Armour, Poison Sting, Hunter's Mark). |
| 2026-12-12 | Home's **Start run** is now **New town**, and the pause menu's Exit run is **Leave town**. |
| 2026-12-12 | **Character names**: a new character is named after picking its class (a random name to start from, a die to roll another, or type your own, up to 16 letters). The name shows on the home screen, the Character screen, his frame and the Change character rows, each with an Edit button to rename. Characters from before names go by their class till renamed. |
| 2026-12-12 | A quest handed in, the next comes from a **different townsperson**, picked at random from six giver spots about the square (three giving quests at a time). |
| 2026-12-12 | **Back in at once**: reopening the game (or returning to it) carries straight on with the run, with no pause menu unless something's fighting you; new versions load between runs, never mid-run. |
| 2026-12-12 | Idle camp mobs walk further: each stroll goes 2.5–7 m from their spot (was up to 2.8 m). |
| 2026-12-12 | Pause and mute back top left (mini map and quest log up top right). The frames' bars stack under their portraits, both frames aligned at the top. Character screen: weapon slots Main hand, Shield, Off hand, Two-hand; a close cross top right. |
| 2026-12-12 | As WoW's: **his frame and his target's under him**, side by side and mirrored (portrait, name, health, rage; the target's portrait on the right). Overpower/Execute and the cast bar now sit over his head. |
| 2026-12-12 | HUD as WoW: **his portrait and the target frame together, top left**; pause and mute top right over the mini map; the Hearthstone bottom left (where the portrait was). |
| 2026-12-12 | The Hearthstone sits above the portrait. **No style button in the game view**: styles are picked on the Character screen with **Equip** under the shield, two-hander or off hand (shield first, then two-hand, then off hand). |
| 2026-12-12 | The Hearthstone's cast is **5 s** (was 10). |
| 2026-12-12 | **Quest givers and the Hearthstone**, for WoW's out-and-back rhythm: three townsfolk each offer a random quest (gold !); tap one to see it and Accept. Taken quests are listed on the right; any number at once, every kill counting for each that wants it. Done: a gold ? over the giver; tap them to Complete Quest for the XP and reward (no quest text yet: the card shows what it asks). The **Hearthstone**: a 10 s cast back to town, no cooldown, so you can hand in one at a time or all three. |
| 2026-12-12 | Quests: **Run I one at a time**, from Run II up to three at once. The givers' ! and ? are big and chunky over their heads, and show on the mini map and full map (one shared mark for the three). |
| 2026-12-12 | **A target frame**, top middle: the target's live portrait, level (con colour), name and health; bosses and escorts framed in gold, as elites. |
| 2026-12-12 | Camp mobs pace about their spot while they wait, as in WoW: a slow walk to a point up to 2.8 m from home, a pause, and again; bosses wait still. |
| 2026-12-12 | An objective beyond the mini map sits right at its edge with a gold pointer out to the rim, so it reads as far off that way rather than just ahead. |
| 2026-12-12 | The on-next-attack glow also starts whenever a move becomes queued (not only on the press). Settings shows which copy of the game it is and when it was built, to tell an old cached copy (or the old /warrior/ app) from the latest. |
| 2026-12-12 | The desert is open ground like the forest: no corridors or tunnels, just sand inside a wavy rocky rim, boulders and cactus stands here and there, two camps in each quarter. |
| 2026-12-11 | The on-next-attack glow (Heroic Strike red, Cleave and Multi-Shot green, Arcane Shot violet) always shows: at least 0.45 s from the press, then till the swing or shot (pressed just as one was due, it used to go off at once with no glow). |
| 2026-12-11 | The inventory's ▲ / ▼ weighs attributes by class, not just item level: a Knight prefers Strength over Agility, an Archer Agility over Strength (main attribute 1 a point, Stamina 0.5, the other 0.3, Spirit 0.25, on top of the item level). |
| 2026-12-11 | A mute / unmute button beside the pause button in a run (the same setting as the home and pause screens' speaker). |
| 2026-12-11 | Rock elementals removed (no model like WoW's: the Goleling had wings); the standing stones are a wolf den now. Cave bats join the cave (quick, fragile, in flocks), with a Bat Wings quest. |
| 2026-12-11 | The app icon's knight stays on his feet (there's no jumping in the game): he charges down a rise at the top left, and the camp all face him (no attacking from behind). |
| 2026-12-11 | The app icon's knight leaps down from the top left onto a goblin camp at the bottom right (a hobgoblin and three goblins before their tents), every figure at its size in the game; the knight is big because he's closest. |
| 2026-12-11 | The app icon is an RPG scene, not a town: the knight, big, charging down from the top left (sword out, dust behind him) at a goblin at the bottom right, on a forest path among trees, bushes, grass and flowers; the gold sword top right. |
| 2026-12-11 | Cleared camps keep their 10% chance of a green (alongside every quest's reward). Fix: a run is only ever carried on by the character it belongs to, and a stale copy of the game (an old tab or the old /warrior/ app) reloads instead of saving over another character (the Archer had come back level 17 with the Knight's run). |
| 2026-12-11 | The repo is now stephen-gale/farstead (the game at stephen-gale.github.io/farstead/). Camps wake well out of sight (48 m) and are simply standing there, no phasing in; the haze starts further off (forest 48–100 m, the areas in step) and scenery is built further out, so you see more at once. Woodland bandits wear red hoods and dark brown armour. The loading screen no longer shows a stats icon (the Settings gear only appears on the home screen). Fixed scenery and mobs floating or sunk after starting a second run (their shaders kept the last map's hills). |
| 2026-12-11 | Home's Roster button (and its screen's title) renamed Change character. |
| 2026-12-11 | The app icon's buildings all have red roofs (one town, one colour, as in the game), packed closer and seen closer up: house, tavern, smithy, market, well, church, windmill; the wall low and far back. |
| 2026-12-11 | The app icon shows a busy corner of the town, the buildings big: the red house in front, the tavern, a market stall and a well, the church and another house behind; the wall is far back, only a background detail. |
| 2026-12-11 | The app icon's house stands in the town now, not on its own: a dirt yard with rubble, barrels and a crate, the town wall and its towers behind, the church to one side, a dusk sky, and the gold sword top right. |
| 2026-12-11 | The ogre quests ask fewer: slay 2 ogres (1 on Run I), and 2 ogre hides at 80% (1 on Run I). |
| 2026-12-11 | New app icon: the town's red-roofed house against a dusk sky glowing amber, with the gold sword that marks the quest's mobs at the top right (the home screen's logo matches). |
| 2026-12-11 | The forest has five tracks played in turn from a random start (RandomMind's Harvest Season, The Bard's Tale, The Old Tower Inn and King's Feast, and Mageonduty's Pretty Maiden; CC0), picking up with the next each time you come back. Swiping left or right above the character turns the camera round him without moving him (the behind view); dragging below the top of his head still moves. Enemy health bars always show (they were hidden behind the areas' floors, which fade at their edges). |
| 2026-12-11 | Less grid-like forest, as Torchlight II: bigger chunks (7 × 6 of 64 m, about the same world) each holding two or three camps down short trails of their own, paths that bend, ridges that wander. Four landmark chunks: a lumber mill held by woodland bandits, an abandoned tower with an ogre's camp, a ruined farmstead, and standing stones with rock elementals. New forest mobs: woodland bandits (in gangs), ogres (each worth two hobgoblins) and rock elementals (sturdy, barely knocked back), with their own quests. The areas grow with the chunks: bigger rooms, two camps in the big ones. |
| 2026-12-11 | Renamed: the game is called **Farstead** (was Last Stand). |
| 2026-12-11 | Livelier forest music (RandomMind's Medieval: Harvest Season, CC0) in place of the lonely, melodramatic one. Health, rage and swing bars sit under the character (the pop-ups below them). Every arrow icon flies up and to the left. The swamp's water has soft, wandering shores instead of the grid's straight edges. |
| 2026-12-11 | A move waiting on the next auto attack swells, brightens and throws out a ring in its colour till it lands. Arcane Shot's icon an arrow with twinkles round it; Multi-Shot's arrows fly up and to the left; Concussive Shot's icon is a cyan vortex (painted by `scripts/make-vortex.py`; not Blizzard's). |
| 2026-12-11 | Arcane Shot and Multi-Shot work as Heroic Strike and Cleave: on the Archer's next Auto Shot, paid then, no GCD, that shot giving no Focus (Arcane +0.9 units; Multi-Shot an arrow each at three, 80% of the shot each). |
| 2026-12-11 | The Archer was too strong: each of her moves is now worth what its Knight twin is for the same rage (Arcane Shot 0.9, Multi-Shot 0.6 a target, Poison Sting 0.4 a tick, Concussive Shot 0.3), and her ability arrows can be dodged. Auto Shot unchanged (the same damage a second as his swings). |
| 2026-12-11 | Account-wide stats: every character's rolled up and kept for good (after deletes too); Stats has two tabs, Character and Account. |
| 2026-12-11 | Each class's resource builder comes first: Charge (the Knight) and Concussive Shot (the Archer, now her big button) at level 1, Heroic Strike and Arcane Shot at 2. No rage or Focus at level 1 (the bar hidden); from level 2 it shows, from 0. |
| 2026-12-11 | Two-handed and dual wield are the offensive styles: ×1.15 damage dealt and ×1.15 taken, 5% parry, no block; weapon and shield the safe one (8% parry, its block). |
| 2026-12-11 | Fewer buttons (the game's vibe): Sunder Armour and Hunter's Mark become passives (Heroic Strike sunders, Arcane Shot marks); Dash goes, for Piercing Shots at 10 (a passive: Auto Shot carries on into the next enemy for half, the twin of two-handed's splash); Frost Trap moves to 14 (Thunder Clap's twin); Concussive Shot gives Focus with a cooldown (Charge's twin), its talents in Improved Charge's and Momentum's places; a quiver carries half an item's points. Seven buttons a class. |
| 2026-12-10 | The Archer's talent tree is the Knight's slot for slot (Focus for rage, dodge for block, her moves for his: Multi-Shot for Cleave, Dash for Charge, Rapid Fire for Overpower, Frost Trap for Thunder Clap); Toughness, Fleet Foot and Blood Craze are shared. |
| 2026-12-10 | A second class, the **Archer** (the first is now the **Knight**): her own character, leather (the Knight's armour is plate; each can find but not wear the other's), Agility for damage (the Knight's Strength; each does little for the other), bows and crossbows only (no melee moves or weapons, no daggers), a quiver slot at 16. Auto Shot at any range, moving or not (a casual game). Moves: Arcane Shot 1, Concussive Shot 2, Multi-Shot 4, Poison Sting 6, Hunter's Mark 8, Frost Trap 10, Rapid Fire 12 (after a crit), Dash 14, quiver 16, Kill Shot 18, the horse 20. Drawn as the KayKit Rogue, her hood her helm. |
| 2026-12-10 | A one-handed weapon in the bag compares against each hand: a column per hand ("vs" what it holds) with its stat changes over that hand's button, Discard full width below. Item panels are fully opaque. |
| 2026-12-10 | The mini map and full map show shrines not yet used (an orb in the shrine's colour) and loot lying about to pick up (a gem in its rarity's colour; not a quest's reward, which comes to you). |
| 2026-12-10 | Painted ground up close (`src/ui/ground.ts`): grass blades and soil with stones, tiled in the shader without a visible repeat, soil on steep slopes; the areas' floors get a matching grain. |
| 2026-12-10 | Rolling ground in the forest, for looks only (rules stay flat); the town and areas stay flat. |
| 2026-12-10 | Two-handed weapons don't drop until level 10, and the Character screen shows the Two hand slot from 10 and the Off hand slot from 16 (when those styles are learned). One-handed weapons still drop for the main hand. |
| 2026-12-10 | The waypoint arrow is a setting, off by default (the mini map's quest marks show the way). |
| 2026-12-10 | The quest's objectives show on the mini map (on its rim when further) and the full map, with the gold quest sword. The world is about twice the size: 10 × 8 chunks (400 × 320 m), more camps. It costs load time (laying out the map, about 3 ms more) rather than frame rate: only the chunks round you are drawn, and the route to the objective is worked out four times a second. |
| 2026-12-10 | One-handed weapons are never put on by themselves when picked up (you choose main hand or off hand from the inventory); armour, shields and two-handers still go straight into an empty slot. |
| 2026-12-10 | A quest's reward always reaches you: it still flies out of the last mob, and comes to you by itself a moment after landing if you don't walk over it. |
| 2026-12-10 | At level 1 Heroic Strike takes the big button's place and size; when Charge is learned it glides out into the fan (the buttons ease to new places as abilities come). Run I's quests ask half as many (5 rat tails, not 10). Talents move to the Character screen, under the inventory. A red dot on the portrait when there's a talent point to spend or an upgrade in the inventory; all notification dots are red. |
| 2026-12-10 | Abilities re-levelled: Heroic Strike 1, Charge 2, Cleave 4, Rend 6, Sunder Armour 8 (new: the target takes 15% more for 20 s; a cracked-steel icon shown as a debuff like Rend's, debuffs in the order applied), two-handed 10, Overpower 12, Thunder Clap 14, dual wield 16, Execute 18, the horse 20. The learned card says what comes next. Run I's mobs have 70% health and damage; levels 2–5 take about 1, 2, 4 and 5 camps. Mobs below you still dodge now and then (3%), so Overpower comes up. |
| 2026-12-10 | Weapons and shields grow with their class (82% at Recruit's up to full size at Reinforced and Champion's), and a rare (blue) end-game one is bigger still: the super-sized look is the end game's. Two-handed weapons are held in both hands (the left arm reaches the handle whatever the animation). No torches in the desert or the snowfields. Black hair when he wears no helm. |
| 2026-12-10 | Charge's icon also comes per weapon (the weapon thrust forward with speed lines; it isn't tied to a shield). More foliage (five grass tufts a forest cell, more bushes, more desert grass; all instanced). Areas fade into the forest's ground over 12 m instead of a hard edge. The areas' tunnels are two cells (8 m) wide. |
| 2026-12-10 | The swing timer moves from round the Charge button to a thin white line under the rage bar. |
| 2026-12-10 | Ability icons come in a version for each weapon type (sword, axe, mace, polearm): the buttons, the learned card and Rend's debuff show the one for the weapon in your main hand (Overpower and Execute its two-handed cousin). Charge keeps the shield. |
| 2026-12-09 | Ability icons rendered from the game's own low-poly models (the painted set was too epic for the art style): each a weapon with a simple effect on a round backdrop in the ability's colour (Heroic Strike a sword and red slash, Charge a shield with speed lines, Cleave an axe and green sweep, Rend a sword and blood drops, Thunder Clap a hammer and rings, Overpower a greatsword in a burst, Execute a greataxe). `tools/icons.ts`, saved by `scripts/make-ability-icons.py`. |
| 2026-12-09 | The portrait is live: he idles, blinks every few seconds and now and then rolls his neck. Scenery between the behind camera and him (walls, trees, rocks, buildings) dithers away so he's always seen. The quest box is narrower (long names wrap) to stay clear of his health bar. |
| 2026-12-09 | The abilities fan out evenly round the up-left diagonal from the Charge button, a constant gap apart, so the fan widens equally both ways as more are learned. Rend's debuff over a mob shows Rend's own button icon (the same file, so it keeps matching). |
| 2026-12-09 | A portrait of his head (as he's dressed) bottom left, the level badge overlapping its frame's lower left; tapping it opens the Character screen. |
| 2026-12-09 | The mini map zoomed out 3× (126 m each way). A gold line round the Charge button fills to the next auto-attack swing. The behind camera further out (17 m back, 14 m up). |
| 2026-12-09 | The quest moves to the right side, half way down, as plain text: its name over the count ("Wolf pelts" / "5/10"; a boss's name over his health bar once he's up). The mini map takes the top-right corner. |
| 2026-12-09 | The mini map turns with the view (a setting keeps north up), and tapping it opens the full map. The ability buttons use J. W. Bjerk's Painterly Spell Icons (CC BY 3.0) as painted placeholders: Heroic Strike a red blade, Charge a winged emblem of speed (fiery streaks read as fireballs), Cleave a green slash, Rend a bloody rip, Thunder Clap a shockwave, Overpower a burst, Execute a red demon face. |
| 2026-12-09 | Coming back to the app after a deploy reloads into the new version (it checks `version.txt` when it returns from the background, and every two minutes on a menu); a run in progress carries on, paused. |
| 2026-12-09 | Pause moves to the top left (the quest bar beside it, the mini map top right). |
| 2026-12-09 | A mini map, top right: north up, the warrior a dot with an arrow his way, the paths, town and areas round him. A red arrow bobs slowly over the enemy you're attacking. Learning something at a level up (an ability, a fighting style, the horse) pauses the game on a card closed with × or OK. Run levels start at 1, 6, 12, 18, 24 and open on reaching that level (12 opens Run III). Buttons without the rage go much darker. |
| 2026-12-09 | Tapping an enemy makes it your target and starts auto attack on it. Camera zoom in Settings (70–160%, more is closer). |
| 2026-12-09 | The behind camera stays behind him, kept from swaying by the usual third-person tricks: follows his running, not his facing; a dead zone and a short wait before it turns; a damped spring with a top speed; and the stick's direction held from when a push starts, so the camera swinging round never sends him in circles. |
| 2026-12-09 | Rend shows a debuff over the enemy's health bar. Charge reaches 14 m. The behind camera sits further out (13 m back, 10.5 m up) and only swings round while he runs away from it, so strafing doesn't spin the view. New characters start with a poor sword and shield and nothing else; empty armour slots show him in a brown cloth shirt and trousers, bare-headed, in sandals. |
| 2026-12-09 | Charge is the big button; auto attack has no button and starts by itself when an enemy fighting you is in reach or attacks you. Heroic Strike's and Cleave's streaks are in the game, on the swing (a red or green sword trail, red slashes down or a green sweep across), not on a button; their buttons pulse red or green while queued. |
| 2026-12-09 | Trying a WoW-style camera: behind him, swinging round as he turns, the stick pushing relative to the view (Settings → Camera switches back to the top-down view). A queued Heroic Strike shows red streaks slashing down the Attack button and its swing red vertical slashes; Cleave green streaks across and a wide green sweep. Charge has no minimum range. |
| 2026-12-09 | Overpower and Execute pop up under the warrior (not in the cluster). Attack throbs while auto attack is on. Icons fill their buttons bar a little padding. Charge costs no rage and gives 15, enough for a Heroic Strike. The abilities in a single arc. A red glow round the screen's edge while auto attack is on. Shoulders' icon: pauldrons. |
| 2026-12-09 | WoW-style combat: Attack starts auto attack (swings only while the target is in reach), a 1.2 s global cooldown on the instant abilities, no Block button (dodge from Agility, parry from style and Strength, block with a shield), enemies dodge (more when higher level) and armed ones parry, enemy health ×2. Abilities by level: Heroic Strike 2, Charge 4, Cleave 6, Rend 8, Thunder Clap 12, Overpower 14 (on a dodge or parry), Execute 16; two-handed from 10, dual wield from 18, the horse at 20. Buttons in an arc, Overpower and Execute popping up when usable. Whirlwind and Riding left the talent tree; no talent waits for its own level. Character screen weapon slots: Main hand, Off hand, Two hand, Shield (one main hand for shield and dual wield). |
| 2026-12-09 | The cave's boss is the Hollow King ("the Sporeking" sounded like a swamp boss). The guide arrow at an area's mouth keeps pointing in. |
| 2026-12-09 | Gear gives attributes again, not direct stats: suffixes split points between Strength, Stamina, Agility and Spirit (the ten old suffixes, one pool for armour and weapons; blues two different ones). Armour stays as each piece's base; damage reduction and stagger chance went. |
| 2026-12-09 | Gear overhaul (talents untouched, a separate piece): all plate; six armour slots (helm, shoulders, chest, gloves, leggings, boots) and a new class every five item levels (Recruit's, Iron, Steel, Knight's, Reinforced, Champion's), each with its own look on the warrior (recoloured plate, piece by piece) and its own weapon models. Armour pieces have base armour, weapons a damage rating (an old weapon falls behind). Suffixes give direct stats (health, armour, damage reduction, block, regen, damage, attack speed, crit, crit damage, stagger), one pool for everything; greens one suffix, blues two different ones and a name of their own. Movement speed left out of suffixes (it stacks with the horse). Three fighting styles (weapon and shield, two-handed, dual wield) and four weapon types (sword, axe, mace; spear two-handed only) with the same damage over a combo but different swings, block (80 / 45 / 30%), Overpower and Charge; switched any time with a style button left of Charge. Old items carried over (Strength → Damage, Stamina → Health, Agility → Crit, Spirit → Regen). |
| 2026-12-07 | Block moves up the arc (186°): the same gap to Charge as to Strike, further from the XP bar. |
| 2026-12-07 | The three slots spread round Strike in an arc (195°, 135°, 75°): Block left, Charge up and to the right of it, Whirlwind above. |
| 2026-12-07 | Overpower loses its button (an experiment): any blocked hit (held Block, no timing needed; parries too) readies it, the Strike button turns gold, and the next strike at someone in reach is an Overpower. It keeps until used. Three slots now: Block, Charge, Whirlwind. |
| 2026-12-07 | The XP bar is held 28 px in from each side and lifted off the bottom, with rounded ends, so the phone's rounded corners don't hide the first bit of XP. |
| 2026-12-07 | Footsteps are just footsteps: no armour rattle over them. |
| 2026-12-07 | Audio overhaul from free CC0 libraries (Kenney, and OpenGameArt packs via GitHub mirrors): new sword swings, hits, blocks, parries and charge; footsteps by ground; hooves; a music track for each kind of ground (town, forest, cave, crypt, swamp, desert, snowfields). |
| 2026-12-07 | After Start Run the loading card says "Writing your adventure" (the town's name comes in its banner once you're there). |
| 2026-12-07 | Bosses are quests of their own: each waits in his lair on his ground (forest ruins, an area's far room) with two escorts, and the arrow leads there. Kill-count quests (e.g. Wolves at the Door) just end on the last kill, no boss. The rage bar stays hidden until Whirlwind is learned. |
| 2026-12-07 | Hobgoblin Tusks needs 3 tusks (not 6): hobgoblins are rarer and tougher than the forest's other mobs. |
| 2026-12-07 | Moving is always full speed: a nudge of the stick (past 8 px) runs, however far you push it (and the same steering from the Strike button). |
| 2026-12-07 | Back to a midday sun in the forest (bright sky light, a high warm sun, a pale green haze, a lighter vignette): the dusk lost the colour. |
| 2026-12-07 | The first levels come quickly (40, 120, 250, 450, 650 XP to levels 2–6); Talents appear at level 2; the XP bar is thicker. If the phone drops the graphics (the scene goes black), the run is kept and the game reloads into it. |
| 2026-12-07 | Whirlwind (level 10) and Riding (level 20) are talents in the tree. Only new abilities are one-rank talents; the rest go to 3, 4 or 5 ranks (no more pick-one rows). The first talent point comes at level 2. A Strike hits the nearest enemy only; each rank of Cleave adds one more (2, 3, 4, 5). Deep Reserves and Juggernaut went. |
| 2026-12-07 | The horse comes at character level 20, with no talents for it (they made it too strong): Improved Charge, Momentum (needs 5 in Improved Charge) and Juggernaut take their places. Whirlwind is the rage ability, from level 10; Thunderclap is set aside for now. |
| 2026-12-06 | Talent overhaul: rows of three (offence, defence, movement), a row opens after 5 points per row above (any above count); strong rows (rows 3, 5, 6), take one of three; rows unlock by points spent above only (no level needed), what can't be had greyed out with no explanation; Impale needs 5 in Cruelty, Swift Steed 5 in Eager Spurs. A point every level (30 in all). The old rage column, Improved Charge, Improved Overpower, Spiked Shield and Second Wind went. |
| 2026-12-06 | The horse: run 3 s (moving, not fighting) and you're instantly mounted, 60% faster; fighting or being hurt puts you on foot. Talents: Eager Spurs (mount sooner), Swift Steed (ride faster). The knight sits the horse in his chair pose (there's no riding animation in the packs). |
| 2026-12-06 | Sell trash is now Sell all: it empties the inventory (blues too), after an "Are you sure?". |
| 2026-12-06 | Steve's sword-and-red-arc art is the app icon, and sits above the title on home and the first loading card. |
| 2026-12-06 | Every place gets a random name each run (each area, each separate stretch of forest, the town), with its kind under the name when it comes up (e.g. Sludgemire / Swamp). |
| 2026-12-06 | The loading card names the town, and stays up until the town's scenery and folk are ready (nothing pops in). Quaternius's people get skin tones (they shipped with black skin). |
| 2026-12-06 | The town has townsfolk (guards at the gate, people at doors and by the square, a few walking the streets) who look round at you and wave; only for show. |
| 2026-12-06 | Every run starts in a small walled medieval town (random name, roof colour and layout, from KayKit's Medieval Hexagon pack), just inside its gate with buildings round you; you run out of the gate to begin (it opens onto the forest or the start area's way in). Kill XP pops hold for about 2 s so the number can be read. |
| 2026-12-06 | XP pops are gold, to match the XP bar (the quest sword stays quest-yellow). |
| 2026-12-06 | XP pops up in XP purple over each kill, and bigger over you when a quest's turned in. The pause menu shows the run level (and its mob levels) between Paused and the buttons. |
| 2026-12-06 | The crypt's gates are open gateways with nothing across them, kept low on its south side (facing the camera), so a gate never looks like a solid wall you can walk through. |
| 2026-12-06 | A boss for each kind of ground: who rises depends on where you finish a boss quest's kills (forest Chieftain, cave Sporeking, crypt Lich, swamp Bog Tyrant, desert Sand Reaver, snowfields Rime Fiend), each fighting his own way, with two of that ground's toughest as escort. A fifth area, the snowfields (The Frostmarch: snowlings, ice wolves, frost raiders, yetis; two new quests and a boss quest). A run can start in the forest or just inside any area (one in six each). |
| 2026-12-06 | Better trees: Quaternius's Ultimate Nature Pack oaks, birches and pines at the edge of the woods, willows in the swamp, dead trees, stumps and logs; the KayKit pines kept for the deep woods (fewer triangles where there are most trees). |
| 2026-12-06 | The guide arrow follows the way you'd walk (along paths, through mouths and passages), not a straight line. The map opened up: most forest borders open, open glades round the paths, and areas get up to four mouths. |
| 2026-12-06 | The overworld is built like Torchlight II's: a 7 × 6 grid of 40 m chunks laid out afresh each run. The cave, crypt, swamp and desert each take a random 2 × 2 block (somewhere new every run); the forest chunks are joined like a maze (open edges with paths, ridges with or without gaps), with a camp in most chunks, the ruins in the furthest and shrines in four. |
| 2026-12-06 | More than one character: Home → Roster (renamed from Characters) lists them (level, average item level, time played) with New character above and Delete character below (a bin on each row, then Are you sure? Delete / Cancel). Deleting the only one leaves a new level-1. Each keeps its own stats and run in progress. |
| 2026-12-06 | Progress saves to GitHub (a `saves` branch, as in Dungeon Healer) to play across devices, and the run in progress is saved too: closing the app (or opening it on another device) carries on right where you left off, paused. |
| 2026-12-06 | Quaternius's Fantasy Props MegaKit for dressing: wall lanterns, crates, barrels, chains and an anvil in the cave; cages and candle stands in the crypt; a cauldron and pots in the swamp; the bandits' crates, barrels and weapon stands in the desert; and more variety round forest camps. Only the props used are kept (base colours only, cut to 256 px). |
| 2026-12-06 | No more teleporting into areas: the cave, crypt, swamp and desert are walked into, lying round the forest's edges (cave SE, crypt NE, swamp SW, desert NW), each reached by trails off the path to mouths at the edge, with two ways in (a way through). The cave and crypt carry on behind their mouths, the light changing as you walk in. |
| 2026-12-06 | A desert (The Searing Sands), a fourth area off the forest: sand, boulders and cacti (Nature Crops Pack), with Dune Bandits (the character pack's sand ninja), Pricklings and Thornhulks (Quaternius's cactus monsters), and Bandit Colours, Cactus Spines and Sand and Steel quests. Zombies join the crypt's dead (Rotting Hearts quest). |
| 2026-12-06 | A swamp (Blackwater Mire), its own area off the forest like the cave and crypt: jungle walls and reeds from Quaternius's Nature Crops Pack, murky pools, glowing toadstools; frogs, wasps and snakes from the Easy Enemy pack, with Wasp Stingers, Venom Fangs and Cold Blood quests. |
| 2026-12-06 | Quaternius's Easy Animated Enemy Pack (CC0): rats and spiders in the cave (with Rat Tails and Spider Silk quests); the wasp, snake and frog are kept for a swamp or jungle. |
| 2026-12-06 | Quest names are each their own, fixed so you can tell at a glance what to do (the Chieftain quests: Thin the Rabble, Wolves at the Door, Lay Them to Rest, Break the Warband). Banners draw above the health and rage bars. |
| 2026-12-05 | Rage is points again with a max that can differ (100 base; Deep Reserves, a new tier-5 talent, +34): an ability costs 33 rage (a third of the base bar) unless talents cut it; the bar's sections follow the cost against your max. |
| 2026-12-05 | Rage abilities cost a third of the rage bar, which is drawn in sections (one per use) so you can see when one's ready. |
| 2026-12-05 | XP falls away fast below your level (−12% a level, to a tenth; grey none, a grey quest a twentieth) so lower runs and their quests aren't worth farming; a little more for higher (+5% a level, to ×1.3). |
| 2026-12-05 | HUD: health and rage float just above the warrior; the level badge sits bottom left with a thin gold XP bar along the bottom edge; the quest bar and shrine buff stay at the top. |
| 2026-12-05 | Mob levels, as in WoW: each run level is a band of levels (Run I 1–5, II 7–11…); a mob's level shows left of its health bar, coloured grey / green / white / red / skull by the gap to yours, and the gap changes damage both ways by 12% a level (grey gives no XP, skull is certain death). Replaces the old fifth-XP rule for outlevelled runs. |
| 2026-12-05 | The guide arrow sits at the edge of the screen on the target's side (hidden once the target's on screen), not over the warrior. |
| 2026-12-05 | Run levels open on character level alone (7, 13, 19, 25), announced in the level-up banner. The Chieftain quest is a quest like any other, picked at random from the pool (no alternating, nothing special for finishing it). A run never ends on its own: Exit run when you've done enough. |
| 2026-12-05 | Quests chain for as long as the run goes on (a new one taken up as soon as one's done), alternating collect and Chieftain quests (slay X of Y, then defeat him). Every quest's reward drops at your feet (10% blue). The Chieftain is a strong regular mob with no drop of his own. Finishing a Chieftain quest beats the run level. Runs end when you fall or quit; camps respawn sooner (45 s, out of sight). |
| 2026-12-05 | Quests replace camps as the run's objective: collect items from one kind of mob (a chance per kill); the quest gives most of the XP and summons the Chieftain; kills give very little. The arrow is a Diablo III-style guide, shown at the start and after 20 s without hitting a quest mob. Mobs take about 3× the hits at your level (level power keeps pace with run levels; 1–2 hits only in lower runs). Levelling is a grind: about two runs a level to 11, more after. Item info is a tooltip; a dot on Character for new upgrades; swipe to spin the paper doll. |
| 2026-12-05 | Renamed again: the game is called **Last Stand** (was Riftborne, briefly). |
| 2026-12-05 | Frame rate first: effects reuse their materials (no shader recompiles mid-fight) and sparks are one instanced mesh; only tall props cast shadows; lighter grass and tree variants; bigger scenery chunks; the resolution drops (to 1×) while frames run slow and comes back when there's headroom. |
| 2026-12-05 | The game is called **Riftborne** (was Warrior). The repo, save keys and the warrior class keep their names. |
| 2026-12-05 | Menus: a change within a page (picking a talent, the run level chevrons, selling trash) redraws in place and animates only the text that changed; only moving to another page eases the whole page in. |
| 2026-12-05 | App icon: the Strike button's sword (game-icons broadsword) on the Strike button's red. |
| 2026-12-05 | Whirlwind as a second rage ability, chosen on the Talents screen; the crypt's skeletons lie as bones and rise when you come close; the weapon he has on shows in his hand (Fantasy Weapons). |
| 2026-12-05 | Skeletons move to a crypt under a graveyard (mausoleum entrance); the cave becomes a goblin mine. Caves and dungeons are well lit, like WoW's, not dark like Diablo's. |
| 2026-12-05 | Icons from game-icons.net (CC BY 3.0, credited) for abilities (Charge keeps its two chevrons), talents, gear slots and menus, coloured to the theme (`scripts/icons.py` builds `src/ui/gameIcons.ts`). Settings (a gear, top right on home and pause) holds Stats and Credits. |
| 2026-12-05 | The cave (The Hollows): one per map, its entrance off the path's third leg and its exit off the seventh, a procedural run of five rooms and a side room joined by tunnels; its rooms count as camps; the Chieftain rises where you are; nothing follows you through. Torch-lit (drawn light pools, no real lights). Forest mobs are woodland (goblins, wolves from Quaternius's Ultimate Animated Animals, hobgoblins), cave mobs the skeletons. Ore, stone and timber (Resource Bits) and bones, skulls, candles and coffins (Halloween Bits) dress the cave. Rats, spiders and bats wait for a creature pack. |
| 2026-12-05 | Shrines look richer: a stepped stone plinth with three standing stones and the carved pillar, a floating cluster of faceted glowing crystals with a halo, a turning ring of runes on the ground and motes of light drifting up; used, the crystals go dark. |
| 2026-12-05 | Six blues per run level (30 in all), each with its own name: the Gloomwood's edge, its graves, the ruins, the storm and the warlords. |
| 2026-12-05 | Blues (rare): the Chieftain's item is a blue 10% of the time. One named blue per slot to collect (Gloomreaver, Thornwarden Helm, Oakheart Cuirass, Ironbark Grips, Rootbound Greaves, Mossrunner Boots), with their own stats and 1.5× a green's points. Shown in blue everywhere, including a blue beam and sky trail; Sell trash keeps them. |
| 2026-12-05 | Fewer drops: camps drop a green 10% of the time (was 20%), and the Chieftain drops 1 (was 2). |
| 2026-12-05 | Block back in the leftmost slot, Overpower beside it (the swap was undone). Levels take about 10 minutes each at the run level meant for you (750 XP to level 2, growing ×1.6 every 6 levels like the run levels' XP); once you're the level for the next run level, kills on the current one give a fifth of the XP, shown in red on the home screen. |
| 2026-12-05 | Attributes come from your level too (WoW-style), so the Character screen shows each one's level value with what gear adds under it in green ("47 / +10"). Stats is in the pause menu (top right), as on the home screen. The knight and skeletons keep their body size when their heads shrink (no tubby middle), stretched 6% taller and 10% slimmer: athletic. The level-up glow is a lit disc (a real light stalled the game) and the reverb is a cheap echo (the convolution was heavy on phones); at most 16 recordings play at once. |
| 2026-12-05 | Screens only ease in when you arrive at them. Updating the same screen (picking or learning a talent, Sell trash, mute) changes in place without the whole screen animating; a picked talent's description slides in quickly (0.14 s). |
| 2026-12-05 | Mute / unmute: a speaker button top left on the home screen and the pause menu; mutes all the game's sound and is remembered. |
| 2026-12-05 | Overpower moves to the leftmost slot and Block to the one beside it: the end slot is easier to hit with a quick tap than one between two others. Run levels read "Run II / × 1.5 hp / × 1.4 dmg", centred. |
| 2026-12-05 | Less chunky characters: the KayKit models' heads shrunk to 65% (the head bone, so they still animate) and bodies 6% slimmer, fitted to the same heights (`PROPORTIONS` in `src/ui/models.ts`); the goblin is left as it is. The paper doll shows the real knight model, animated. Run levels in Roman numerals ("Run II", "Run II unlocked"). The sword slice sound is gone, and recorded sounds now carry the hits, blocks, parries and thuds without synth layers drowning them. A much bigger level-up: a towering column of golden light, sparks spiralling up, three rings, a warm flash of light, a golden screen wash, a moment of slow motion, a big "Level N / Talent point gained" banner, and our own WoW-style fanfare (a boom, a swelling brass-and-choir chord, a rising run of bells, in reverb). |
| 2026-12-05 | No helper text (no empty-inventory note, no run level requirements on the home screen). The rift bar just says "N camps remaining". |
| 2026-12-05 | Rage builds faster and evenly: by how much of each enemy's health you take off (14 for a whole enemy, brutes and guards double), so a camp gives about one rage ability at any level. Items are picked up from 2.6 m (was 1.4). The Chieftain needs 6 camps (was 4) and rises with two bodyguards (240 health: more than a brute, well short of his 650). |
| 2026-12-05 | Recorded sound: Kenney's CC0 Impact Sounds and RPG Audio (63 files in `public/sounds/`: sword hits, blocks, parry ring, thuds, body falls, footsteps, leather and coins), layered with the synthesised whooshes, rumbles and chimes, through a short reverb. Swooshes, thunder, magic, ambience and music still need another source. |
| 2026-12-05 | A simpler home screen: the title and level, a big Start run with crossed swords, the run level switcher only once there's more than one level to pick, and Character and Talents set apart below. |
| 2026-12-05 | Glow (bloom) and the colour-grade pass removed: the frame rate was really bad. No post-processing; the vignette is CSS. |
| 2026-12-05 | A polish pass to look less like a mobile game: darker dusk lighting, a dark iron-and-bronze UI, Cinzel and Alegreya Sans, smaller damage numbers, screens and banners that ease in, thinner enemy health bars (see Look). Recorded sound is next, once CC0 packs are sorted. |
| 2026-12-04 | No time pressure, as a standing rule (in the pitch above): rage never drains, and nothing earned runs out with time. |
| 2026-12-04 | The home screen (and Stats and the end-of-run screens) have an opaque backdrop instead of the game behind; the game isn't drawn while they're up. |
| 2026-12-04 | Rage: a red bar under health (health is now green), built by dealing and taking damage. The existing moves cost none. Thunderclap is the rage ability (40 rage, AoE damage and stun; the Chieftain only takes damage), in the fourth slot; later players will choose one rage ability. A rage column in the talent tree whose talents work for any rage ability (more rage, lower cost, damage at half rage, a heal, a refund on big hits). The knight gains KayKit's two-handed chop for the slam. |
| 2026-12-04 | Character in the pause menu (above Talents). The Character screen is a paper doll with the gear round the warrior, stats under it, then the inventory as a grid of item icons with a green up or red down arrow for a higher or lower item level than what's worn; Sell trash discards everything that's lower. Greens go into the inventory as they're picked up, so they can be put on mid-run. |
| 2026-12-04 | Camps drop a green 20% of the time (was 40%). Shrine buffs last 15 kills instead of 30 s: time limits add unnecessary stress. |
| 2026-12-04 | Talents in the pause menu too, taking effect at once, so there's no reason to quit a run to spend a point. A gold dot on the pause button shows a point is waiting. |
| 2026-12-04 | Early-WoW progression instead of Archero-style run upgrades: a permanent character level (to 30, XP kept even on death or quitting), a talent point per level and a talent tree whose single-point talents change abilities; greens only for now (rare, epic, legendary and sets later). Run levels (1–5) on the home screen, each much harder with more XP and better greens, opening only after completing the one below and reaching character level 7 / 13 / 19 / 25. Shrines (Power, Frenzy, Warding, Storms) work when you walk up to them. A green arcs through the sky with a green trail and lands under a beam. The Mage is taken out for now, recorded in `docs/mage.md`. |
| 2026-12-04 | Build a one-room-at-a-time prototype first to judge the feel on Steve's phone before designing the rest. |
| 2026-12-04 | Killing the Chieftain completes the run: a Run complete screen with the time, enemies defeated and a count of each enemy type. Stats shows the same breakdown over all runs. Charge's icon is two chevrons pointing up. |
| 2026-12-04 | A new map every run (paths, camps and side trails from the run's seed). The rift bar counts camps cleared (4, then 2 more each time), not kills. A golden arrow at your feet points to the next camp. Stats is a bar-chart icon in the top right of the home screen. |
| 2026-12-04 | The start is on the path in a small clearing. Button icons fill the buttons (no labels; Block still says NOW). Strike's icon stays still when used as the wheel: the button tilts towards your thumb with an arc on its rim. No flags in camps (they looked like objectives). |
| 2026-12-04 | No Abilities menu: the buttons have fixed places (Block, Overpower and Charge round Strike, one slot free). |
| 2026-12-04 | Dragging the Frost Bolt button only walks (it was casting non-stop while you moved). |
| 2026-12-04 | Spamming Block (or Arcane Shield) parries and reflects: every press opens the parry window, held or not. |
| 2026-12-04 | Levels take twice the XP (80 + 60 per level after). |
| 2026-12-04 | No guide in the game. Mechanics are documented in `docs/mechanics.md` (every rule and number, checked against the code by a test); `docs/design.md` keeps the pitch, controls, feel and decisions. |
| 2026-12-04 | The Mage felt slow: Frost Bolt casts in 0.32 s (was 0.5), flies 40% faster, and she walks at 75% speed while casting; dragging the Frost Bolt button walks and keeps casting. A test keeps her damage within 20% of the Warrior's. |
| 2026-12-04 | A Mage class, chosen under Start run (Warrior / Mage, remembered): Frost Bolt (Strike, slows), Arcane Shield (Block), Fire Blast (Overpower), Blink (Charge), with its own twelve upgrades. Ranged enemies (Skeleton Archers, Skeleton Mages): holding Block stops a shot, a timed Block sends it back at the shooter, for both classes. |
| 2026-12-04 | One open world (Gloomwood) streamed in chunks instead of rooms. Runs start at level 1 with XP, a ding and three upgrades per level; a rift bar summons the Chieftain. Home screen with Start run, Stats and Guide. Strike doubles as a movement wheel. Shadows. |
| 2026-12-04 | Like Diablo Immortal: the cluster sits bottom right, characters are small on screen (camera pulled back, bigger room), and swings leave a subtle fiery swoosh. |
| 2026-12-04 | Controls follow Diablo Immortal: a big Strike in the middle with ability slots round it; Pause → Abilities chooses which ability goes in which slot. |
| 2026-12-04 | The warrior doesn't move or attack on his own: Strike is back as a held button (auto-aimed). Pause button; the start screen is just Start run, no how-to-play. Icon: the knight's sword with an extremely thick blade. |
| 2026-12-04 | One-handed, portrait, not twitchy; the grind is the game (like WoW), kept enticing. The warrior auto-fights (no Strike button), moving is optional, Charge auto-targets, Block works from any side and turns you to face the hit, and a ring-and-NOW cue on Block (plus a "!" over the attacker) shows when to press it. |
