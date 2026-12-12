// The whole fight, as pure functions: step(state, input) advances one fixed tick and returns the new state plus what
// happened, for the UI to turn into animation, sound and screen effects. No DOM, no timing, no Math.random.
import { rand } from './rng';
import {
  ABILITIES, AIM_RANGE, ARMED, WANDER, ATTACKERS, AWAKEN, CAMP, CHARGE, CIRCLE_DIST, DEFENCE, ENEMIES, GCD, HEARTH, PARRY, PLAYER, RAGE, RAGE_ABILITIES, RANGED, BOSSES, isBoss, SHOT, STRIKE, SWING, WEAPON_TYPES, type Ground, SLOWED, THUNDERCLAP, TICK, type EnemyType, type AbilityId,
} from './tuning';
import type { Enemy, GameEvent, HitKind, Input, Player, Shot, State, Vec } from './types';
import { MAX_LEVEL, QUEST, QUESTS, SHRINE, XP, type QuestId, addFx, bossLevel, campLevel, dealtBy, defence, mobScale, questLevel, takenFrom, xpFor, mods, talentFx, validTalents, xpToNext, type Build } from './talents';
import { LOOT, gearFxOf, kitOf, rollItem, stylesOf } from './loot';
import { along, route } from './nav';
import { GIVER_SPOTS, inTown } from './town';
import { BIOME_LABEL } from './names';
import { CHUNKS, WORLD, WORLD_SEED, woodAt, collide, depthIn, dungeonAt, inCave, standable, zone } from './world';

const len = (v: Vec) => Math.hypot(v.x, v.z);
const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, z: a.z - b.z });
const angleOf = (v: Vec) => Math.atan2(v.x, v.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const turnTo = (from: number, to: number, max: number) => { const d = wrap(to - from); return from + Math.max(-max, Math.min(max, d)); };
const alive = (e: Enemy) => e.state !== 'dead';
const targetable = (e: Enemy) => alive(e) && e.state !== 'spawn' && e.state !== 'lying';

export function newPlayer(at: Vec): Player {
  return { pos: { ...at }, vel: { x: 0, z: 0 }, facing: Math.PI, hp: PLAYER.hp, maxHp: PLAYER.hp, calm: 99, action: { kind: 'none' },
    auto: false, target: null, swingT: 0, offT: 0, swings: 0, next: null, shotT: 0, rapidT: 0, trapCd: 0, gcd: 0, chargeCd: 0, clapCd: 0, overpowerT: 0, invuln: 0, rage: 0, mounted: false, runT: 0, hearthT: 0 };
}

/** A new run: the character (its level, talents and gear from `build`) at the start of a zone laid out from
 *  `worldSeed`, every camp asleep. */
export function newGame(seed: number, worldSeed = WORLD_SEED, build: Build = { level: 1, xp: 0 }): State {
  const cls = build.cls ?? build.kit?.cls ?? 'knight';
  const level = Math.max(1, Math.min(MAX_LEVEL, build.level)), z = zone(worldSeed), kit = build.kit ?? kitOf({}, cls), style = build.style && stylesOf(kit, level).includes(build.style) ? build.style : 'shield', gear = gearFxOf(kit, style);
  const runLevel = Math.max(1, build.runLevel ?? 1), talents = validTalents(build.talents, level, cls);
  const s: State = { tick: 0, seed, worldSeed, shots: [], phase: 'fight', player: newPlayer(z.start), enemies: [], nextId: 1,
    camps: z.camps.map(c => ({ id: c.id, status: 'dormant', timer: 0 })),
    level, xp: build.xp, xpRun: 0, runLevel, rageAbility: RAGE_ABILITIES.includes(build.rageAbility ?? 'whirlwind') ? build.rageAbility ?? 'whirlwind' : RAGE_ABILITIES[0], talents, gear, fx: addFx(talentFx(talents, cls), gear), kit, style, cls, loot: [], found: [],
    kills: 0, killsBy: {}, givers: [], quests: 0, boss: null,
    shrines: z.shrines.map(sh => ({ id: sh.id, kind: sh.kind, used: false })), buff: null, zapT: 0, place: 'town' };
  s.player.hp = s.player.maxHp = mods(s).maxHp;
  // (The first quests from numbers of their own, so the run's own come out as they would.)
  const keep = s.seed; s.seed = (seed ^ 0x5bd1e995) | 0;
  for (let k = 0; k < 3; k++) s.givers.push({ quest: pickQuest(s, s.givers.map(g => g.quest), true), have: 0, status: 'offer', at: k });
  [, s.seed] = rand(keep); // (as the one quest drawn at the start used to)
  return s;
}

/** A quest, with how many it needs: half on Run I (rounded up), to learn on. */
export const questDef = (s: State, id: QuestId) => { const q = QUESTS.find(q => q.id === id)!; return s.runLevel === 1 ? { ...q, need: Math.ceil(q.need * QUEST.easy) } : q; };

/** A quest for a giver to offer: one this map has enough of the right mobs for, none another giver has (nor `not`, the
 *  one just handed in), and a boss only if no other giver has one (and not among the first three: a run starts on
 *  ordinary quests). */
function pickQuest(s: State, not: QuestId[], first = false): QuestId {
  const all = zone(s.worldSeed).camps.flatMap(c => c.enemies);
  const held = [...not, ...s.givers.map(g => g.quest)], bossHeld = held.some(id => QUESTS.find(q => q.id === id)!.kind === 'boss');
  let can = QUESTS.filter(q => !held.includes(q.id) && (q.kind === 'boss' ? !first && !bossHeld : all.filter(e => q.from.includes(e)).length >= q.need / q.chance * QUEST.supply));
  if (!can.length) can = QUESTS.filter(q => q.kind !== 'boss' && !held.includes(q.id));
  let r: number; [r, s.seed] = rand(s.seed);
  return can[Math.floor(r * can.length)].id;
}

/** Where a quest giver stands. */
export const giverAt = (s: State, k: number): Vec => zone(s.worldSeed).town.givers[s.givers[k].at ?? k];

/** Speak to a quest giver (within reach): take the quest they offer, or hand in the one that's done. */
function talk(s: State, k: number, ev: GameEvent[]) {
  const g = s.givers[k], at = g && giverAt(s, k);
  if (!g || !at || len(sub(at, s.player.pos)) > HEARTH.talk) return;
  if (g.status === 'offer') { g.status = 'taken'; g.have = 0; ev.push({ type: 'questAccept', id: g.quest, giver: k }); }
  else if (g.status === 'done') handIn(s, ev, k);
}

/** A quest handed in: its XP, its reward (flung from the giver, landing by you and coming to you a moment later; a
 *  blue now and then), and a new quest on offer from them. */
function handIn(s: State, ev: GameEvent[], k: number) {
  const g = s.givers[k], ql = questLevel(s.runLevel), q = questDef(s, g.quest), xp = Math.round(q.xp * mobScale(ql).xp * xpFor(ql, s.level, true));
  s.quests++;
  ev.push({ type: 'questDone', id: q.id, xp, giver: k });
  gainXp(s, xp, s.player.pos, ev, true);
  for (let n = 0; n < LOOT.quest; n++) dropItem(s, giverAt(s, k), ev, LOOT.blueChance, true);
  // The next quest comes from someone else: a giver's spot picked afresh (none of the others', nor this one).
  const used = s.givers.map((g, j) => g.at ?? j), free = [...Array(GIVER_SPOTS).keys()].filter(i => !used.includes(i));
  let r: number; [r, s.seed] = rand(s.seed);
  s.givers[k] = { quest: q.id, have: 0, status: 'offer', at: free[Math.floor(r * free.length)] ?? used[k] }; // (held while the next is picked, so it isn't offered again)
  s.givers[k].quest = pickQuest(s, []);
}

/** A taken quest's done: back to its giver to hand it in. */
function questReady(g: State['givers'][number], ev: GameEvent[]) {
  g.status = 'done';
  ev.push({ type: 'questReady', id: g.quest });
}

/** XP goes to the character; each level (the ding) makes it a little stronger and heals it fully. */
function gainXp(s: State, amount: number, at: Vec, ev: GameEvent[], quest = false) {
  s.xpRun += amount;
  ev.push({ type: 'xp', amount, pos: { ...at }, ...(quest ? { quest: true as const } : {}) });
  if (s.level >= MAX_LEVEL) return;
  s.xp += amount;
  while (s.level < MAX_LEVEL && s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level); s.level++;
    s.player.hp = s.player.maxHp = mods(s).maxHp;
    ev.push({ type: 'levelUp', level: s.level });
  }
  if (s.level >= MAX_LEVEL) s.xp = 0;
}

/** Walking into an area or back out to the forest: its name comes up (nothing moves you: the areas are joined to the
 *  forest by their passages). */
function updateCave(s: State, ev: GameEvent[]) {
  const z = zone(s.worldSeed), here: string = dungeonAt(z, s.player.pos)?.kind ?? (inTown(z.town, s.player.pos) ? 'town' : `forest:${woodAt(z, s.player.pos)}`);
  if (here === s.place) return;
  // Named once you're a few steps in (or out), so wavering at the edge doesn't flash it back and forth.
  const p = s.player.pos, inside = dungeonAt(z, p);
  if (inside ? depthIn(inside, p) < 3 : z.dungeons.some(d => d.mouths.some(m => Math.hypot(p.x - m.at.x, p.z - m.at.z) < 3))) return;
  if (here !== 'town' && inTown(z.town, p, 2.5)) return; // (just out of the gate: a few steps more)
  // (Between two stretches of forest: named once you're a few steps into the new one's chunk.)
  if (here.startsWith('forest:') && s.place?.startsWith('forest:')) { const C = CHUNKS.size, fx = (((p.x + WORLD.hw) % C) + C) % C, fz = (((p.z + WORLD.hh) % C) + C) % C; if (Math.min(fx, C - fx, fz, C - fz) < 3) return; }
  s.place = here;
  const forest = here.startsWith('forest:'), kind = forest ? 'forest' : here as keyof typeof BIOME_LABEL;
  const name = forest ? z.woods[woodAt(z, p)].name : here === 'town' ? z.town.name : z.dungeons.find(g => g.kind === here)!.name;
  ev.push({ type: 'cave', enter: !forest && here !== 'town', at: { ...s.player.pos }, name, label: BIOME_LABEL[kind] });
}
/** Drop an item on the ground near `at`: a green, or (the Chieftain's, sometimes) a blue. */
function dropItem(s: State, at: Vec, ev: GameEvent[], blueChance = 0, clear = false) {
  let item, a: number, b: number;
  [b, s.seed] = rand(s.seed);
  [item, s.seed] = rollItem(s.seed, s.runLevel, s.nextId++, b < blueChance ? 'blue' : 'green', s.level, s.cls ?? 'knight');
  [a, s.seed] = rand(s.seed);
  let pos = { x: at.x + Math.sin(a * 6.283) * 2.5, z: at.z + Math.cos(a * 6.283) * 2.5 };
  // `clear`: land it out of your reach (on the far side of the mob from you), so it's picked up by walking over it, not
  // the moment it drops.
  const p = s.player.pos;
  if (clear && Math.hypot(pos.x - p.x, pos.z - p.z) < LOOT.reach + 1.2) {
    // (From a quest giver you're standing by: off to one side.)
    const l = Math.hypot(at.x - p.x, at.z - p.z), dx = l > 0.5 ? (at.x - p.x) / l : Math.sin(a * 6.283), dz = l > 0.5 ? (at.z - p.z) / l : Math.cos(a * 6.283), far = LOOT.reach + 1.6;
    pos = { x: p.x + dx * far + (a - 0.5) * 1.5, z: p.z + dz * far + (b - 0.5) * 1.5 };
  }
  collide(s.worldSeed, pos, 0.3);
  s.loot.push({ id: item.id, pos, item, ...(clear ? { reward: LOOT.rewardAfter } : {}) });
  ev.push({ type: 'drop', id: item.id, from: { x: at.x, z: at.z }, pos: { ...pos }, item });
}

/** Walk over an item to pick it up. A quest's reward comes to you by itself a moment after it lands, so it's never
 *  left behind. */
function updateLoot(s: State, ev: GameEvent[], all = false) {
  s.loot = s.loot.filter(l => {
    if (l.reward !== undefined) l.reward -= TICK;
    if (!all && len(sub(l.pos, s.player.pos)) > LOOT.reach && !(l.reward !== undefined && l.reward <= 0)) return true;
    s.found.push(l.item);
    ev.push({ type: 'pickup', id: l.id, item: l.item });
    return false;
  });
}

/** Shrines: walk up to an unused one and its buff starts (replacing any other). Shrine of Storms zaps nearby enemies
 *  while it lasts. */
function updateShrines(s: State, ev: GameEvent[]) {
  const p = s.player, z = zone(s.worldSeed);
  for (const sh of s.shrines) {
    if (sh.used) continue;
    const at = z.shrines.find(d => d.id === sh.id)!;
    if (len(sub(p.pos, at)) > SHRINE.reach) continue;
    sh.used = true; s.buff = { kind: sh.kind, kills: SHRINE.kills }; s.zapT = 0;
    ev.push({ type: 'shrine', id: sh.id, kind: sh.kind });
  }
  if (!s.buff) return;
  if (s.buff.kind === 'storm') {
    s.zapT -= TICK;
    if (s.zapT <= 0) {
      const st = SHRINE.storm, near = s.enemies.filter(e => targetable(e) && len(sub(e.pos, p.pos)) < st.range)
        .sort((a, b) => len(sub(a.pos, p.pos)) - len(sub(b.pos, p.pos))).slice(0, st.targets);
      if (near.length) {
        s.zapT = st.every;
        ev.push({ type: 'zap', from: { ...p.pos }, to: near.map(e => ({ ...e.pos })) });
        for (const e of near) damageEnemy(s, e, st.damage, norm(sub(e.pos, p.pos)), 1, false, 'zap', 0, ev);
      }
    }
  }
  if (s.buff.kills <= 0) { ev.push({ type: 'buffEnd', kind: s.buff.kind }); s.buff = null; }
}

/** Whether something of radius `r` can stand at `c` (its middle and its edges all on open ground). */
const fits = (z: ReturnType<typeof zone>, c: Vec, r: number) =>
  standable(z, c) && [[r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => standable(z, { x: c.x + dx, z: c.z + dz }));

/** A boss quest's boss rises in his lair (as you come within sight of it), an escort either side, and waits there for
 *  you like a camp. */
function spawnBoss(s: State, ev: GameEvent[], ground: Ground) {
  const z = zone(s.worldSeed), { boss, escort } = BOSSES[ground], lair = z.lairs[ground];
  let at = { ...lair };
  for (let k = 0; k < 24 && !fits(z, at, ENEMIES[boss].radius); k++) at = { x: lair.x + Math.sin(k * 2.4) * (1 + k * 0.4), z: lair.z + Math.cos(k * 2.4) * (1 + k * 0.4) };
  const d = ENEMIES[boss], level = bossLevel(s.runLevel), hp = Math.round(d.hp * mobScale(level).hp);
  const id = s.nextId++;
  s.enemies.push({ id, type: boss, level, camp: 0, home: { ...at }, pos: { ...at }, knock: { x: 0, z: 0 }, facing: Math.PI, hp, maxHp: hp,
    state: 'spawn', t: d.spawn, cd: 1, token: false, orbit: 1, slow: 0, bleed: 0, bleedT: 0, bleedDmg: 0, sunderT: 0 });
  s.boss = id;
  ev.push({ type: 'spawn', id }, { type: 'bossRises', id, pos: { ...at } });
  // His escort rises either side of him: two of his ground's toughest, as hardy as the Chieftain's guards.
  const g = ENEMIES[escort], glevel = bossLevel(s.runLevel, true), ghp = Math.round(Math.max(g.hp, ENEMIES.guard.hp) * mobScale(glevel).hp);
  for (const side of [-1, 1]) {
    // Either side of him if there's room; in a narrow tunnel, in front of or behind him instead; never inside a wall.
    const tries = [[side * 2.6, 0.8], [side * 1.6, 0.6], [0, side * 2.4], [side * 1.2, side * 1.6], [0, side * 1.4]];
    const off = tries.find(([dx, dz]) => fits(z, { x: at.x + dx, z: at.z + dz }, g.radius)) ?? [0, 0];
    const pos = { x: at.x + off[0], z: at.z + off[1] };
    collide(s.worldSeed, pos, g.radius);
    const gid = s.nextId++;
    s.enemies.push({ id: gid, type: escort, level: glevel, camp: 0, home: { ...pos }, pos, knock: { x: 0, z: 0 }, facing: Math.PI, hp: ghp, maxHp: ghp,
      state: 'spawn', t: g.spawn, cd: 1.5, token: false, orbit: side, slow: 0, bleed: 0, bleedT: 0, bleedDmg: 0, sunderT: 0 });
    ev.push({ type: 'spawn', id: gid });
  }
}

/** A boss quest: its boss rises in his lair as you come within sight of it, and (if you leave him be) sinks back once
 *  you're well away, to rise again when you return, whole. */
function updateLair(s: State, ev: GameEvent[]) {
  const g = s.givers.find(g => g.status === 'taken' && questDef(s, g.quest).kind === 'boss');
  if (!g || s.phase !== 'fight') return;
  const q = questDef(s, g.quest);
  const lair = zone(s.worldSeed).lairs[q.ground!], dist = len(sub(lair, s.player.pos));
  if (s.boss === null) { if (dist < CAMP.wake) spawnBoss(s, ev, q.ground!); return; }
  const mine = s.enemies.filter(e => e.camp === 0);
  if (dist > CAMP.sleep && mine.some(e => e.id === s.boss) && mine.every(e => e.state === 'idle' || e.state === 'spawn' || e.state === 'home' || e.state === 'dead')) {
    s.enemies = s.enemies.filter(e => e.camp !== 0);
    s.boss = null;
  }
}

/** The Hearthstone's cast: a hit sets it back a little; when it's done, you're back in town by the tavern. */
function updateHearth(s: State, hp0: number, ev: GameEvent[]) {
  const p = s.player;
  if (p.hearthT <= 0) return;
  if (p.hp < hp0) p.hearthT = Math.min(HEARTH.cast, p.hearthT + HEARTH.pushback);
  p.hearthT -= TICK;
  if (p.hearthT > 0) return;
  p.hearthT = 0;
  const to = { ...zone(s.worldSeed).town.hearth };
  collide(s.worldSeed, to, 0.4);
  ev.push({ type: 'hearthed', from: { ...p.pos }, to: { ...to } });
  p.pos = to; p.vel = { x: 0, z: 0 }; p.auto = false; p.target = null; p.next = null;
}

/** Whether an ability has an enemy in range to use it on (its button lit, rage or Focus permitting): in reach for the
 *  Knight's blows, Thunder Clap's radius for it, Charge's range (not too close) for it, bow range for the Archer's
 *  shots; Frost Trap any time. */
export function inRangeFor(s: State, id: AbilityId): boolean {
  const p = s.player, m = mods(s);
  const near = (r: number, min = 0) => s.enemies.some(e => { const d = len(sub(e.pos, p.pos)); return targetable(e) && d <= r + ENEMIES[e.type].radius && d >= min; });
  if (id === 'trap') return true;
  if (s.cls === 'archer') return near(RANGED.range);
  if (id === 'charge') return near(CHARGE.range + (WEAPON_TYPES[m.weapon].reach ? 3 : 0), CHARGE.min);
  if (id === 'thunderclap') return near(ABILITIES.thunderclap.radius);
  return near(m.reach + PLAYER.radius + 0.5);
}

/** Advance one tick. */
export function step(prev: State, input: Input): { state: State; events: GameEvent[] } {
  const s: State = structuredClone(prev);
  const ev: GameEvent[] = [];
  s.tick++;
  if (s.phase !== 'fight') return { state: s, events: ev }; // run over
  const p = s.player, hp0 = p.hp;
  updatePlayer(s, p, input, ev);
  if (input.talk !== undefined && input.talk !== null) talk(s, input.talk, ev);
  for (const e of s.enemies) updateEnemy(s, e, ev);
  updateShots(s, ev);
  updateHearth(s, hp0, ev);
  updateTrap(s, ev);
  assignTokens(s);
  separate(s);
  s.enemies = s.enemies.filter(e => !(e.state === 'dead' && e.t > 4));
  updateCamps(s, ev);
  updateLair(s, ev);
  if (s.phase === 'fight') { updateShrines(s, ev); updateLoot(s, ev); updateCave(s, ev); }
  if (p.hp <= 0) { s.phase = 'dead'; ev.push({ type: 'die' }); }
  return { state: s, events: ev };
}

// ---------------------------------------------------------------------------------------------------------------- player

/** Auto-aim: the enemy nearest to you, weighted towards the direction you're pushing (or facing). */
/** An enemy that's up and after you (not asleep, lying, rising or going home). */
const hostile = (e: Enemy) => e.state !== 'idle' && e.state !== 'home' && e.state !== 'spawn' && e.state !== 'lying';

export function pickTarget(s: State, range: number, aim: number, ok: (e: Enemy) => boolean = () => true): Enemy | null {
  let best: Enemy | null = null, bestScore = Infinity;
  for (const e of s.enemies) {
    if (!targetable(e) || !ok(e)) continue;
    const d = sub(e.pos, s.player.pos), dist = len(d);
    if (dist > range) continue;
    const score = dist + Math.abs(wrap(angleOf(d) - aim)) * 1.6;
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best;
}

/** How far a target can get before you lose it. */
const LOSE_TARGET = 14;

function updatePlayer(s: State, p: Player, input: Input, ev: GameEvent[]) {
  const mv = len(input.move) > 0.12 ? input.move : { x: 0, z: 0 };
  const moving = len(mv) > 0;
  const aim = moving ? angleOf(mv) : p.facing;
  // The Hearthstone: its cast begins (off the horse, auto attack off); moving or using anything else stops it.
  if (input.hearth && p.hearthT <= 0) {
    p.hearthT = HEARTH.cast; p.auto = false; p.next = null;
    if (p.mounted) { p.mounted = false; p.runT = 0; ev.push({ type: 'mount', on: false }); }
    ev.push({ type: 'hearth', on: true });
  } else if (p.hearthT > 0 && (moving || input.strike || input.ability || input.swap || (input.target !== undefined && input.target !== null))) {
    p.hearthT = 0; ev.push({ type: 'hearth', on: false });
  }
  p.chargeCd = Math.max(0, p.chargeCd - TICK);
  p.invuln = Math.max(0, p.invuln - TICK);
  // Out of the fight for a while, health comes back.
  p.calm += TICK;
  const m = mods(s);
  if (p.calm > m.regenAfter && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + m.regen * TICK);
  // Timers: the swing timers, the GCD and cooldowns run all the time.
  p.swingT = Math.max(0, p.swingT - TICK); p.offT = Math.max(0, p.offT - TICK); p.shotT = Math.max(0, (p.shotT ?? 0) - TICK); p.trapCd = Math.max(0, (p.trapCd ?? 0) - TICK);
  p.gcd = Math.max(0, p.gcd - TICK); p.clapCd = Math.max(0, p.clapCd - TICK);
  const a = p.action;
  const busy = a.kind === 'charge' || a.kind === 'clap' || a.kind === 'ability';
  const archer = s.cls === 'archer';

  // The style button: on to the next fighting style you have the weapons (and the level) for, any time but mid-charge
  // or mid-ability. Its gear comes with it; the swing timers start afresh.
  if (input.swap && !busy) {
    const all = stylesOf(s.kit, s.level), next = all[(all.indexOf(s.style) + 1) % all.length];
    if (next && next !== s.style) {
      setStyle(s, next);
      if (p.action.kind === 'swing' || p.action.kind === 'recover') p.action = { kind: 'none' };
      p.swingT = m.swingTime * 0.5; p.offT = m.offTime;
      ev.push({ type: 'swapStyle', style: next });
    }
  }
  const mm = mods(s); // (after a switch)

  // Your target: kept while it lives and stays near; a dead or lost one gives way to the nearest enemy fighting you.
  const lose = archer ? RANGED.lose : LOSE_TARGET;
  let tgt = s.enemies.find(e => e.id === p.target && targetable(e) && len(sub(e.pos, p.pos)) < lose);
  if (!tgt && p.auto) {
    const near = pickTarget(s, AIM_RANGE, aim, e => e.state !== 'idle' && e.state !== 'home');
    p.target = near?.id ?? null; tgt = near ?? undefined;
    if (!near) { p.auto = false; p.next = null; } else ev.push({ type: 'autoOn', target: near.id });
  }
  const inReach = (e: Enemy | undefined, extra = 0) => !!e && len(sub(e.pos, p.pos)) <= mm.reach + PLAYER.radius + ENEMIES[e.type].radius + extra;
  /** Turn auto attack on at an enemy (the one asked for, or yours, or the nearest you're pushing at). */
  const attack = (e?: Enemy) => {
    const t = e ?? (tgt && (inReach(tgt, 1) || !inReach(pickTarget(s, AIM_RANGE, aim) ?? undefined)) ? tgt : pickTarget(s, AIM_RANGE, aim) ?? undefined);
    if (!t) return undefined;
    if (!p.auto || p.target !== t.id) ev.push({ type: 'autoOn', target: t.id });
    p.auto = true; p.target = t.id; tgt = t;
    return t;
  };

  // Auto attack (no button: J on a keyboard, for testing): it starts by itself once an enemy fighting you is in reach
  // (or attacks you, below).
  const tapped = input.target != null ? s.enemies.find(e => e.id === input.target && targetable(e) && len(sub(e.pos, p.pos)) < lose) : undefined;
  if (tapped) attack(tapped); // (tapped: your target now, and auto attack on it)
  else if (input.strike) attack(pickTarget(s, AIM_RANGE, aim) ?? undefined);
  else if (!p.auto && s.phase === 'fight') {
    // (the Archer: an enemy fighting her anywhere in bow range)
    const close = archer ? pickTarget(s, RANGED.range, aim, hostile) : pickTarget(s, mm.reach + 1.2, aim, e => hostile(e) && inReach(e));
    if (close) attack(close);
  }

  // Abilities.
  const want = input.ability;
  if (want) {
    const id = want, cost = mm.cost(id);
    const fail = () => ev.push({ type: 'noRage', id });
    if (!mm.knows(id)) { /* not learned yet: the button isn't there */ }
    else if (archer) archerAbility(s, p, id, tgt, aim, mm, attack, fail, ev);
    else if (p.gcd > 0 || busy) { /* on the global cooldown */ }
    else if (id === 'heroic' || id === 'cleave') {
      // A blow of its own straight away, on the global cooldown (paid now; the swing timer carries on as it was).
      const t = tgt && inReach(tgt, 0.5) ? tgt : pickTarget(s, mm.reach + 1.5, aim) ?? undefined;
      if (!t || !inReach(t, 0.5) || p.rage < cost) fail();
      else {
        attack(t);
        p.rage -= cost; p.gcd = GCD; p.facing = angleOf(sub(t.pos, p.pos));
        p.action = { kind: 'swing', hand: 'main', t: 0, target: t.id, hit: false, with: id, n: p.swings++ };
        ev.push({ type: 'ability', id }, { type: 'swing', step: p.swings, hand: 'main', with: id });
      }
    }
    else if (id === 'charge') {
      const t = pickTarget(s, CHARGE.range + (WEAPON_TYPES[mm.weapon].reach ? 3 : 0), aim);
      if (p.chargeCd > 0 || !t || len(sub(t.pos, p.pos)) < CHARGE.min) fail();
      else {
        const dir = norm(sub(t.pos, p.pos));
        p.action = { kind: 'charge', t: 0, target: t.id, dir, hit: false };
        p.chargeCd = mm.chargeCd; p.gcd = GCD; p.facing = angleOf(dir);
        addRage(s, -ABILITIES.charge.rage);
        attack(t);
        ev.push({ type: 'charge' }, { type: 'ability', id });
      }
    } else if (id === 'thunderclap') {
      if (p.rage < cost || p.clapCd > 0) fail();
      else { p.rage -= cost; p.gcd = GCD; p.clapCd = ABILITIES.thunderclap.cooldown; p.action = { kind: 'clap', t: 0, hit: false }; ev.push({ type: 'ability', id }); }
    } else {
      // Rend, Sunder Armour, Overpower, Execute: at your target (or the nearest) in reach.
      const t = tgt && inReach(tgt, 0.5) ? tgt : pickTarget(s, mm.reach + 1.5, aim) ?? undefined;
      if (id !== 'rend' && id !== 'sunder' && id !== 'overpower' && id !== 'execute') return; // (the Archer's are above)
      const ok = !!t && inReach(t, 0.5) && p.rage >= cost
        && (id !== 'overpower' || p.overpowerT > 0) && (id !== 'execute' || t.hp <= t.maxHp * ABILITIES.execute.below);
      if (!ok) fail();
      else {
        attack(t);
        p.rage -= cost; p.gcd = GCD;
        if (id === 'overpower') p.overpowerT = 0;
        p.facing = angleOf(sub(t!.pos, p.pos));
        p.action = { kind: 'ability', id, t: 0, target: t!.id, hit: false };
        ev.push({ type: 'ability', id });
        if (id === 'overpower') ev.push({ type: 'overpower' });
      }
    }
  }

  // Auto attack: each hand swings when its timer's up and the target's in reach (it waits at 0 till then). (Not the
  // Archer: her auto attack is Auto Shot, below; her blades are for Raptor Strike.)
  if (!archer && p.auto && tgt && p.action.kind === 'none' && inReach(tgt)) {
    const off = mm.offTime > 0 && p.offT <= 0 && p.swingT > TICK * 4;
    if (p.swingT <= 0 || off) {
      const hand = off ? 'off' : 'main', w = 'auto' as const;
      p.facing = angleOf(sub(tgt.pos, p.pos));
      p.action = { kind: 'swing', hand, t: 0, target: tgt.id, hit: false, with: w, n: p.swings++ };
      if (hand === 'main') p.swingT = mm.swingTime; else p.offT = mm.offTime;
      ev.push({ type: 'swing', step: p.swings, hand, with: w });
    }
  }

  // The Archer's Auto Shot: at her target anywhere in range (close up too), moving or not, when the shot timer's up.
  const inRange = (e: Enemy | undefined) => !!e && len(sub(e.pos, p.pos)) <= RANGED.range + ENEMIES[e.type].radius;
  if (archer && p.auto && tgt && (p.action.kind === 'none' || p.action.kind === 'recover') && inRange(tgt) && p.shotT <= 0) {
    p.shotT = mm.shotTime;
    fire(s, { kind: 'arrow', mine: true, owner: 0, from: p.pos, dir: norm(sub(tgt.pos, p.pos)), speed: RANGED.arrow, damage: mm.shotDamage }, ev);
    ev.push({ type: 'shoot' });
    if (!moving) p.facing = angleOf(sub(tgt.pos, p.pos));
  }

  // Run the current action.
  const act = p.action;
  let speed = 0;
  if (act.kind === 'swing') {
    const t2 = s.enemies.find(e => e.id === act.target && targetable(e));
    act.t += TICK; damp(p, 0.6);
    if (t2) p.facing = turnTo(p.facing, angleOf(sub(t2.pos, p.pos)), PLAYER.turn * 2 * TICK);
    if (!act.hit && act.t >= SWING.windup) {
      act.hit = true;
      if (t2) autoHit(s, p, t2, act.hand, act.with, ev);
    }
    if (act.t >= SWING.windup + SWING.recover) p.action = { kind: 'none' };
  } else if (act.kind === 'charge') {
    act.t += TICK;
    const t2 = s.enemies.find(e => e.id === act.target && alive(e));
    if (t2) act.dir = norm(sub(t2.pos, p.pos));
    p.vel = { x: act.dir.x * CHARGE.speed, z: act.dir.z * CHARGE.speed };
    p.facing = angleOf(act.dir);
    p.invuln = Math.max(p.invuln, 0.1);
    const contact = t2 && len(sub(t2.pos, p.pos)) <= PLAYER.radius + ENEMIES[t2.type].radius + 0.25;
    if (contact || act.t >= (t2 ? CHARGE.maxTime : CHARGE.noTargetDist / CHARGE.speed)) {
      if (t2 || contact) chargeImpact(s, p, ev);
      p.vel = { x: p.vel.x * 0.15, z: p.vel.z * 0.15 };
      p.action = { kind: 'recover', t: 0, dur: CHARGE.recover };
    }
  } else if (act.kind === 'ability') {
    const t2 = s.enemies.find(e => e.id === act.target && targetable(e));
    act.t += TICK; damp(p, 0.6);
    if (t2) p.facing = turnTo(p.facing, angleOf(sub(t2.pos, p.pos)), PLAYER.turn * 3 * TICK);
    if (!act.hit && act.t >= STRIKE.windup) {
      act.hit = true;
      if (t2) abilityHit(s, p, t2, act.id, ev);
    }
    if (act.t >= STRIKE.windup + STRIKE.recover) p.action = { kind: 'none' };
  } else if (act.kind === 'clap') {
    const c = THUNDERCLAP, d = ABILITIES.thunderclap;
    act.t += TICK; damp(p, 0.6);
    if (!act.hit && act.t >= c.windup) {
      act.hit = true;
      ev.push({ type: 'thunderclap', pos: { ...p.pos }, radius: d.radius });
      let hits = 0;
      for (const e of s.enemies) {
        if (!targetable(e) || len(sub(e.pos, p.pos)) > d.radius + ENEMIES[e.type].radius) continue;
        damageEnemy(s, e, mm.unit * d.damage, norm(sub(e.pos, p.pos)), c.knock, true, 'clap', hits ? 0 : c.hitstop, ev);
        hits++;
        if (alive(e)) e.slow = d.slow; // its attacks (everything it does) slowed
      }
      if (mm.rageHeal) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * mm.rageHeal); // Fervour
      if (mm.rampage && hits >= 3) p.rage = Math.min(mm.rageMax, p.rage + 15);
    }
    if (act.t >= c.windup + c.recover) p.action = { kind: 'none' };
  } else if (act.kind === 'recover') {
    act.t += TICK; damp(p, 0.8);
    if (act.t >= act.dur) p.action = { kind: 'none' };
  } else {
    speed = PLAYER.speed * mm.move;
  }

  // The horse: run a while (moving, not fighting) and you're mounted; fighting or being hurt puts you back on foot.
  const fighting = p.action.kind !== 'none' || input.strike || !!input.ability || (p.auto && p.target !== null), hurt = p.calm < TICK * 1.5;
  if (p.mounted && (fighting || hurt || s.phase !== 'fight')) { p.mounted = false; p.runT = 0; ev.push({ type: 'mount', on: false }); }
  else if (!p.mounted) {
    p.runT = moving && !fighting && !hurt && m.riding ? p.runT + TICK : 0; // (the horse, from level 20)
    if (p.runT >= m.mountAfter) { p.mounted = true; ev.push({ type: 'mount', on: true }); }
  }
  // Free movement: accelerate towards the stick, ease to a stop, turn smoothly. He only moves when you drag.
  const go = mv, going = moving;
  if (p.action.kind === 'none') {
    const ride = p.mounted ? m.mountSpeed : 1;
    const want = { x: go.x * speed * ride, z: go.z * speed * ride };
    const dv = sub(want, p.vel), dl = len(dv);
    const rate = (going ? PLAYER.accel : PLAYER.decel) * TICK;
    if (dl <= rate) p.vel = want; else p.vel = { x: p.vel.x + dv.x / dl * rate, z: p.vel.z + dv.z / dl * rate };
    // Standing with a target in reach he faces it (to swing); moving, he faces the way he goes.
    if (going) p.facing = turnTo(p.facing, angleOf(go), PLAYER.turn * TICK);
    else if (p.auto && tgt && (inReach(tgt, 1) || (archer && inRange(tgt)))) p.facing = turnTo(p.facing, angleOf(sub(tgt.pos, p.pos)), PLAYER.turn * TICK);
  }
  p.pos = { x: p.pos.x + p.vel.x * TICK, z: p.pos.z + p.vel.z * TICK };
  collide(s.worldSeed, p.pos, PLAYER.radius);
}

/** An Archer's ability (tapped): her shots, instant, at her target anywhere in range (moving or not); Frost Trap at her
 *  feet. */
function archerAbility(s: State, p: Player, id: AbilityId, tgt: Enemy | undefined, aim: number, mm: ReturnType<typeof mods>,
  attack: (e?: Enemy) => Enemy | undefined, fail: () => void, ev: GameEvent[]) {
  const cost = mm.cost(id), busy = p.action.kind !== 'none' && p.action.kind !== 'recover';
  if (p.gcd > 0 || busy) return; // (on the global cooldown)
  if (id === 'concussive' && p.chargeCd > 0) { fail(); return; } // (Concussive Shot, as Charge: a cooldown, and it gives Focus)
  if (p.rage < cost) { fail(); return; }
  if (id === 'trap') {
    // Frost Trap: set at her feet (a fresh one replaces the last), waiting for the first enemy to come near.
    if (p.trapCd > 0) { fail(); return; }
    s.trap = { ...p.pos }; p.trapCd = ABILITIES.trap.cooldown; p.rage -= cost; p.gcd = GCD;
    ev.push({ type: 'ability', id });
    return;
  }
  const inRange = (e: Enemy) => len(sub(e.pos, p.pos)) <= RANGED.range + ENEMIES[e.type].radius;
  const t = tgt && inRange(tgt) ? tgt : pickTarget(s, RANGED.range, aim) ?? undefined;
  if (!t || (id === 'rapidfire' && p.rapidT <= 0) || (id === 'killshot' && t.hp > t.maxHp * ABILITIES.killshot.below)) { fail(); return; }
  attack(t);
  p.rage -= cost; p.gcd = GCD;
  if (id === 'concussive') { p.chargeCd = mm.concCd; addRage(s, -ABILITIES.concussive.rage); } // (gives Focus, as Charge gives rage)
  if (id === 'rapidfire') p.rapidT = 0;
  if (id === 'arcane' || id === 'multishot') {
    // Arcane Shot: one hard arrow. Multi-Shot: her target and the nearest others round it (Improved Multi-Shot: more).
    const loose = (e: Enemy, damage: number) => fire(s, { kind: 'arrow', mine: true, owner: 0, from: p.pos, dir: norm(sub(e.pos, p.pos)), speed: RANGED.arrow * 1.2, damage, ability: id, target: e.id }, ev);
    if (id === 'arcane') loose(t, mm.shotDamage + mm.shotUnit * ABILITIES.arcane.bonus);
    else {
      const d = ABILITIES.multishot, near = s.enemies.filter(o => targetable(o) && o !== t && len(sub(o.pos, t.pos)) <= d.radius && inRange(o))
        .sort((a, b) => len(sub(a.pos, t.pos)) - len(sub(b.pos, t.pos))).slice(0, mm.multiTargets - 1);
      for (const o of [t, ...near]) loose(o, mm.shotDamage * d.share);
    }
    ev.push({ type: 'ability', id }, { type: 'shoot' });
    if (!len(p.vel)) p.facing = angleOf(sub(t.pos, p.pos));
    return;
  }
  const shoot = (e: Enemy) => fire(s, { kind: 'arrow', mine: true, owner: 0, from: p.pos, dir: norm(sub(e.pos, p.pos)), speed: RANGED.arrow * 1.2, damage: 0, ability: id as Shot['ability'], target: e.id }, ev);
  shoot(t);
  ev.push({ type: 'ability', id }, { type: 'shoot' });
  if (!len(p.vel)) p.facing = angleOf(sub(t.pos, p.pos));
}

/** Frost Trap: sprung by the first enemy fighting her (or not) to come within reach of it, slowing the attacks of all
 *  round it (as Thunder Clap does). */
function updateTrap(s: State, ev: GameEvent[]) {
  const t = s.trap, d = ABILITIES.trap, m = mods(s);
  if (!t || !s.enemies.some(e => targetable(e) && len(sub(e.pos, t)) <= d.trigger + ENEMIES[e.type].radius)) return;
  for (const e of s.enemies) if (targetable(e) && len(sub(e.pos, t)) <= d.radius + ENEMIES[e.type].radius) {
    e.slow = d.slow; aggroCamp(s, e.camp);
    if (m.trapStun && !isBoss(e.type)) { e.state = 'stunned'; e.t = m.trapStun; e.token = false; } // (Entrapment)
  }
  if (m.trapHeal) s.player.hp = Math.min(s.player.maxHp, s.player.hp + s.player.maxHp * m.trapHeal); // (Frost Ward)
  ev.push({ type: 'trap', pos: { ...t }, radius: d.radius });
  s.trap = null;
}

/** An Archer's ability arrow landing (it can be dodged, as the Knight's blows can). */
function abilityArrow(s: State, sh: Shot, e: Enemy, ev: GameEvent[]) {
  const m = mods(s), dir = norm(sh.vel), id = sh.ability!;
  aggroCamp(s, e.camp);
  if (avoided(s, e, ev)) return;
  if (id === 'sting') {
    const d = ABILITIES.sting;
    e.bleed = d.ticks; e.bleedT = 0; e.poison = true; e.bleedDmg = Math.max(1, Math.round(m.shotUnit * d.damage * m.out * dealtBy(e.level, s.level)));
    return;
  }
  if (id === 'concussive') { e.slow = Math.max(e.slow, ABILITIES.concussive.daze); ev.push({ type: 'daze', id: e.id, pos: { ...e.pos } }); }
  if (id === 'arcane' && m.knows('mark')) { e.markT = ABILITIES.mark.time; ev.push({ type: 'sunder', id: e.id, pos: { ...e.pos } }); } // (Hunter's Mark: Arcane Shot marks)
  if (id === 'arcane' || id === 'multishot') {
    // Her Auto Shot, made Arcane Shot or Multi-Shot: its damage carried on the arrow; it gives no Focus (as Heroic Strike's swing gives no rage).
    damageEnemy(s, e, sh.damage, dir, RANGED.knock * (id === 'arcane' ? 2 : 1), id === 'arcane', id === 'arcane' ? 'heroic' : 'strike', id === 'arcane' ? STRIKE.hitstop * 1.4 : RANGED.hitstop, ev, { crit: m.shotCrit });
    return;
  }
  const dmg = id === 'concussive' ? m.concDamage : id === 'rapidfire' ? m.rapidfire : ABILITIES.killshot.damage;
  const BARRAGE = ABILITIES.rapidfire.barrage;
  if (id === 'rapidfire' && m.barrage) {
    // Barrage: everything near the target too.
    ev.push({ type: 'shock', pos: { ...e.pos }, radius: BARRAGE });
    for (const o of s.enemies) if (targetable(o) && o !== e && len(sub(o.pos, e.pos)) <= BARRAGE + ENEMIES[o.type].radius) damageEnemy(s, o, m.shotUnit * dmg, norm(sub(o.pos, e.pos)), RANGED.knock, false, 'strike', 0, ev, { crit: m.shotCrit });
  }
  const big = id === 'killshot';
  damageEnemy(s, e, m.shotUnit * dmg, dir, RANGED.knock * (big ? 2 : 1), big, big ? 'heroic' : 'strike', big ? STRIKE.hitstop * 1.4 : RANGED.hitstop, ev, { crit: m.shotCrit });
}

/** Launch a projectile. */
function fire(s: State, o: { kind: Shot['kind']; mine: boolean; owner: number; from: Vec; dir: Vec; speed: number; damage: number; pierce?: number; ability?: Shot['ability']; target?: number }, ev: GameEvent[]) {
  const id = s.nextId++;
  const sh: Shot = { id, kind: o.kind, mine: o.mine, owner: o.owner, pos: { x: o.from.x + o.dir.x * 0.6, z: o.from.z + o.dir.z * 0.6 },
    vel: { x: o.dir.x * o.speed, z: o.dir.z * o.speed }, damage: o.damage, life: SHOT.life, pierce: o.pierce ?? 0, hit: [] };
  if (o.ability) sh.ability = o.ability;
  if (o.target !== undefined) sh.target = o.target;
  s.shots.push(sh);
  ev.push({ type: 'shot', id, kind: o.kind, mine: o.mine });
}

/** Move every projectile; the player's hit enemies, enemies' hit the player, who can block them (holding Block) or
 *  send them back at the shooter (Block pressed just as one arrives). */
function updateShots(s: State, ev: GameEvent[]) {
  const p = s.player, m = mods(s), keep: Shot[] = [];
  for (const sh of s.shots) {
    sh.pos = { x: sh.pos.x + sh.vel.x * TICK, z: sh.pos.z + sh.vel.z * TICK };
    sh.life -= TICK;
    let gone = sh.life <= 0;
    if (sh.mine) {
      for (const e of s.enemies) {
        if (gone || !targetable(e) || sh.hit.includes(e.id)) continue;
        if (len(sub(e.pos, sh.pos)) > ENEMIES[e.type].radius + SHOT.radius) continue;
        if (sh.kind === 'arrow') {
          // The Archer's arrow: Auto Shot's like a swing (it can be dodged; it gives Focus), only the first enemy it meets;
          // an ability's (for its own target, if it has one) does what the ability does.
          if (sh.target !== undefined && sh.target !== e.id && s.enemies.some(o => o.id === sh.target && targetable(o))) continue;
          // Piercing Shots: an Auto Shot arrow carries on through its first enemy into the next, for half.
          const through = !sh.ability && !sh.through && m.knows('pierce');
          gone = !through; sh.hit.push(e.id);
          if (sh.through) {
            ev.push({ type: 'shotHit', kind: sh.kind, pos: { ...sh.pos } });
            damageEnemy(s, e, sh.damage * ABILITIES.pierce.share, norm(sh.vel), RANGED.knock, false, 'strike', 0, ev, { crit: m.shotCrit });
            gone = true; continue;
          }
          if (through) sh.through = true;
          ev.push({ type: 'shotHit', kind: sh.kind, pos: { ...sh.pos } });
          if (sh.ability) { abilityArrow(s, sh, e, ev); continue; }
          if (avoided(s, e, ev)) continue;
          addRage(s, RAGE.swing * m.shotTime * m.speed);
          damageEnemy(s, e, sh.damage, norm(sh.vel), RANGED.knock, false, 'strike', RANGED.hitstop, ev, { crit: m.shotCrit });
          continue;
        }
        damageEnemy(s, e, sh.damage, norm(sh.vel), 4, true, 'strike', 0.08, ev);
        sh.hit.push(e.id);
        ev.push({ type: 'shotHit', kind: sh.kind, pos: { ...sh.pos } });
        if (sh.pierce-- <= 0) gone = true;
      }
    } else if (!gone && len(sub(p.pos, sh.pos)) < PLAYER.radius + SHOT.radius && s.phase === 'fight') {
      if (p.action.kind === 'charge' || p.invuln > 0) { keep.push(sh); continue; }
      gone = true;
      const shooter = s.enemies.find(e => e.id === sh.owner), def = defence(s, shooter?.level ?? s.level); // (armour against the shooter's level)
      const how = defend(s, false);
      if (how === 'dodge') ev.push({ type: 'dodge', id: sh.owner });
      else if (how === 'block') {
        const dmg = Math.round(sh.damage * def * (1 - m.blockReduce) * m.taken);
        p.hp -= dmg; p.calm = 0; p.facing = angleOf({ x: -sh.vel.x, z: -sh.vel.z });
        addRage(s, RAGE.taken * dmg / p.maxHp);
        ev.push({ type: 'blocked', id: sh.owner, damage: dmg });
      } else {
        const dmg = Math.round(sh.damage * def * m.taken);
        p.hp -= dmg; p.invuln = PLAYER.hurtInvuln; p.calm = 0;
        addRage(s, RAGE.taken * dmg / p.maxHp);
        ev.push({ type: 'hurt', damage: dmg }, { type: 'shotHit', kind: sh.kind, pos: { ...sh.pos } });
      }
    }
    if (!gone) keep.push(sh);
  }
  s.shots = keep;
}

/** Where the arrow points: the Chieftain while he's up, otherwise the nearest camp you haven't cleared. */
/** Where the guide arrow points: the Chieftain while he's up, else the nearest of the quest's mobs (one already up, or a
 *  camp of them that isn't cleared), found along the paths and through the areas' mouths (`route`). Gives the target
 *  and a point 12 m down the way there (what the arrow points at), or null if there's nothing to find. */
/** Where the quest can be done: the boss if he's up, his lair for a boss quest, else the camps (not cleared) with its
 *  mobs. (Also what the maps mark.) */
export function objectives(s: State, mobs = true): Vec[] {
  const z = zone(s.worldSeed);
  const boss = s.boss === null ? undefined : s.enemies.find(e => e.id === s.boss && alive(e));
  if (boss) return [boss.pos];
  const out: Vec[] = [];
  for (const g of s.givers) {
    if (g.status !== 'taken') continue;
    const q = questDef(s, g.quest);
    if (q.kind === 'boss') { out.push(z.lairs[q.ground!]); continue; }
    if (mobs) out.push(...s.enemies.filter(e => alive(e) && e.state !== 'home' && q.from.includes(e.type)).map(e => e.pos));
    out.push(...s.camps.filter(c => c.status !== 'cleared').map(c => z.camps.find(x => x.id === c.id)!).filter(d => d.enemies.some(e => q.from.includes(e))).map(d => ({ x: d.x, z: d.z })));
  }
  // A quest done: back to its giver. Nothing taken (or nothing left to find): the givers with quests on offer.
  s.givers.forEach((g, k) => { if (g.status === 'done') out.push(giverAt(s, k)); });
  if (!out.length) s.givers.forEach((g, k) => { if (g.status === 'offer') out.push(giverAt(s, k)); });
  return out;
}

export function objective(s: State): { at: Vec; target: Vec } | null {
  const z = zone(s.worldSeed), p = s.player.pos;
  const targets = objectives(s);
  if (!targets.length) return null;
  const r = route(z, p, targets);
  if (!r) return { at: { ...targets[0] }, target: { ...targets[0] } };
  return { at: along(p, r.way, 12), target: { ...r.target } };
}

/** The nearest enemy that can be hit. */
export function nearest(s: State): Enemy | null {
  let best: Enemy | null = null, bd = Infinity;
  for (const e of s.enemies) {
    if (!targetable(e)) continue;
    const d = len(sub(e.pos, s.player.pos));
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

const damp = (p: Player, k: number) => { p.vel = { x: p.vel.x * k, z: p.vel.z * k }; };
const norm = (v: Vec): Vec => { const l = len(v) || 1; return { x: v.x / l, z: v.z / l }; };

/** A melee swing: everything in its reach and arc, nearest first, up to `most` of them (Strike: one, more with Cleave). */
/** Fight in another style: its weapons' stats come in (and its block, combo, Overpower and Charge); health keeps its
 *  share of the most. */
export function setStyle(s: State, style: State['style']) {
  const p = s.player, before = p.maxHp;
  s.style = style;
  s.gear = gearFxOf(s.kit, style);
  s.fx = addFx(talentFx(s.talents, s.cls ?? 'knight'), s.gear);
  p.maxHp = mods(s).maxHp;
  p.hp = Math.max(1, Math.min(p.maxHp, Math.round(p.hp * p.maxHp / before)));
}

/** A hit's extras: + chance to crit, a stagger (seconds) whatever its poise (not a boss), and whether the enemy can
 *  dodge or parry it (your swings and Rend and Execute: yes; Overpower, Charge, Thunder Clap: no). */
interface HitExtra { crit?: number; stagger?: number }

/** An enemy's chance to dodge your blow (any enemy) and to parry it (armed ones): more the higher it is above you. */
export const mobAvoid = (e: Enemy, me: number) => Math.max(DEFENCE.mobMin, Math.min(DEFENCE.mobMax, DEFENCE.mob + DEFENCE.mobPer * (e.level - me)));
/** Your blow against an enemy's hit table: dodged, parried (armed enemies) or landed. A dodge or parry readies
 *  Overpower (once you know it). */
function avoided(s: State, e: Enemy, ev: GameEvent[]): boolean {
  const c = Math.max(0, mobAvoid(e, s.level) - (s.fx.expertise ?? 0));
  let r: number; [r, s.seed] = rand(s.seed);
  const how = r < c ? 'dodge' : ARMED.includes(e.type) && r < c * 2 ? 'parry' : null;
  if (!how) return false;
  ev.push({ type: 'miss', id: e.id, pos: { ...e.pos }, how });
  aggroCamp(s, e.camp);
  if (mods(s).knows('overpower') && s.player.overpowerT <= 0) { s.player.overpowerT = 1; ev.push({ type: 'overpowerReady' }); }
  return true;
}

/** An auto-attack swing landing (or Heroic Strike's or Cleave's in its place). */
function autoHit(s: State, p: Player, e: Enemy, hand: 'main' | 'off', w: 'auto' | 'heroic' | 'cleave', ev: GameEvent[]) {
  const m = mods(s), base = hand === 'main' ? m.swingDamage : m.offDamage, dir = norm(sub(e.pos, p.pos));
  // (Heroic Strike and Cleave were paid as they were used; their blows give no rage.)
  const kind = w;
  if (w === 'auto') addRage(s, RAGE.swing * (hand === 'main' ? m.swingTime : m.offTime * 0.5) * m.speed);
  if (kind === 'cleave') {
    // Cleave: the target and the nearest others in reach, each the swing and a bit.
    const near = s.enemies.filter(o => targetable(o) && o !== e && len(sub(o.pos, p.pos)) <= ABILITIES.cleave.radius + ENEMIES[o.type].radius)
      .sort((a, b) => len(sub(a.pos, p.pos)) - len(sub(b.pos, p.pos))).slice(0, m.cleaveTargets - 1);
    for (const [k, o] of [e, ...near].entries()) if (!avoided(s, o, ev)) damageEnemy(s, o, base + m.unit * ABILITIES.cleave.bonus, norm(sub(o.pos, p.pos)), SWING.knock * 1.5, true, 'cleave', k ? 0 : SWING.hitstop * 1.6, ev);
    return;
  }
  if (avoided(s, e, ev)) return;
  const heroic = kind === 'heroic';
  if (heroic && m.knows('sunder')) { e.sunderT = ABILITIES.sunder.time; ev.push({ type: 'sunder', id: e.id, pos: { ...e.pos } }); } // (Sunder Armour: Heroic Strike sunders)
  damageEnemy(s, e, base + (heroic ? m.unit * ABILITIES.heroic.bonus : 0), dir, heroic ? SWING.knock * 2 : SWING.knock, heroic, heroic ? 'heroic' : 'strike', heroic ? SWING.hitstop * 1.8 : SWING.hitstop, ev, { crit: m.swingCrit, stagger: m.swingStagger && rnd(s) < m.swingStagger ? 0.8 : 0 });
  // Two-handed swings, and axes, catch others in reach for half.
  if (hand === 'main' && m.splash > 0) {
    const others = s.enemies.filter(o => targetable(o) && o !== e && len(sub(o.pos, p.pos)) <= m.reach + PLAYER.radius + ENEMIES[o.type].radius)
      .sort((a, b) => len(sub(a.pos, p.pos)) - len(sub(b.pos, p.pos))).slice(0, m.splash);
    for (const o of others) damageEnemy(s, o, base * 0.5, norm(sub(o.pos, p.pos)), SWING.knock, false, 'strike', 0, ev);
  }
}
const rnd = (s: State) => { let r: number; [r, s.seed] = rand(s.seed); return r; };

/** Rend, Overpower or Execute landing. */
function abilityHit(s: State, p: Player, e: Enemy, id: 'rend' | 'sunder' | 'overpower' | 'execute', ev: GameEvent[]) {
  const m = mods(s), dir = norm(sub(e.pos, p.pos));
  if (id === 'overpower') {
    // Can't be dodged or parried; Sweeping Strikes takes it all the way round.
    const all = m.sweep ? s.enemies.filter(o => targetable(o) && len(sub(o.pos, p.pos)) <= m.reach + 1 + PLAYER.radius + ENEMIES[o.type].radius) : [e];
    if (m.sweep) ev.push({ type: 'shock', pos: { ...p.pos }, radius: m.reach + 1 });
    all.forEach((o, k) => damageEnemy(s, o, m.unit * m.overpower, norm(sub(o.pos, p.pos)), STRIKE.knock * 2, true, 'overpower', k ? 0 : STRIKE.hitstop * 1.4, ev, { crit: ABILITIES.overpower.crit }));
    return;
  }
  if (avoided(s, e, ev)) return;
  if (id === 'execute') { damageEnemy(s, e, m.unit * ABILITIES.execute.damage, dir, STRIKE.knock * 2, true, 'execute', STRIKE.hitstop * 1.6, ev); return; }
  // Sunder Armour: its armour cracked, it takes more from everything for a while (a fresh one starts it again).
  if (id === 'sunder') { e.sunderT = ABILITIES.sunder.time; aggroCamp(s, e.camp); ev.push({ type: 'sunder', id: e.id, pos: { ...e.pos } }); return; }
  // Rend: a bleed, ticking every few seconds (a fresh one replaces it).
  const d = ABILITIES.rend;
  e.bleed = d.ticks; e.bleedT = 0; e.poison = false; e.bleedDmg = Math.max(1, Math.round(m.unit * d.damage * m.out * dealtBy(e.level, s.level))); // (the first tick at once)
  aggroCamp(s, e.camp);
}

function chargeImpact(s: State, p: Player, ev: GameEvent[]) {
  let first = true;
  const m = mods(s), shock = m.shock;
  // Shockwave: everything near where you land is stunned too.
  if (shock) {
    for (const e of s.enemies) if (targetable(e) && len(sub(e.pos, p.pos)) < shock.radius) { e.state = 'stunned'; e.t = shock.stun; e.token = false; }
    ev.push({ type: 'shock', pos: { ...p.pos }, radius: shock.radius });
  }
  for (const e of s.enemies) {
    if (!targetable(e)) continue;
    const d = sub(e.pos, p.pos);
    if (len(d) > CHARGE.splash + ENEMIES[e.type].radius) continue;
    damageEnemy(s, e, m.chargeDamage, norm(d), CHARGE.knock, true, 'charge', first ? CHARGE.hitstop : 0, ev);
    if (alive(e)) { e.state = 'stunned'; e.t = CHARGE.stun; e.token = false; }
    first = false;
  }
}

/** Add rage (Unbridled Wrath adds more), up to the most you can hold. */
/** Rage (the Archer's Focus): none at all until there's something to spend it on (Heroic Strike or Arcane Shot, level
 *  2), so it starts from nothing then. */
function addRage(s: State, amount: number) {
  const m = mods(s);
  if (!m.knows(s.cls === 'archer' ? 'arcane' : 'heroic')) { s.player.rage = 0; return; }
  s.player.rage = Math.min(m.rageMax, s.player.rage + amount * m.rageGain);
}

function damageEnemy(s: State, e: Enemy, damage: number, dir: Vec, knock: number, heavy: boolean, kind: HitKind, hitstop: number, ev: GameEvent[], extra: HitExtra = {}) {
  const d = ENEMIES[e.type], m = mods(s);
  aggroCamp(s, e.camp);
  // Keen Edge: a chance to hit twice as hard. Bloodthirst: heal a little on every hit.
  let r: number; [r, s.seed] = rand(s.seed);
  const crit = kind !== 'thorns' && kind !== 'bleed' && r < m.crit + (extra.crit ?? 0);
  if (kind !== 'bleed') damage = Math.round(damage * m.out * dealtBy(e.level, s.level) * (crit ? m.critMult : 1));
  // Rapid Fire: an Archer's crit readies another quick shot.
  if (crit && m.archer && m.knows('rapidfire') && s.player.rapidT <= 0) { s.player.rapidT = 1; ev.push({ type: 'overpowerReady' }); } // (harder on lower-level mobs, softer on higher; a bleed was worked out when applied)
  if (e.sunderT > 0) damage = Math.round(damage * (1 + ABILITIES.sunder.bonus));
  if ((e.markT ?? 0) > 0) damage = Math.round(damage * (1 + ABILITIES.mark.bonus)); // (Hunter's Mark: the same, the Archer's) // (Sunder Armour: everything hits it harder)
  if (kind !== 'thorns' && kind !== 'bleed' && m.leech) s.player.hp = Math.min(s.player.maxHp, s.player.hp + m.leech);
  e.hp -= damage;
  const k = knock * d.knockScale;
  e.knock = { x: e.knock.x + dir.x * k, z: e.knock.z + dir.z * k };
  ev.push({ type: 'hit', id: e.id, damage, pos: { ...e.pos }, heavy: heavy || crit, hitstop: crit ? Math.max(hitstop, 0.07) : hitstop, kind, crit });
  if (e.hp <= 0) {
    e.hp = 0; e.state = 'dead'; e.t = 0; e.token = false;
    e.knock = { x: e.knock.x * 1.6, z: e.knock.z * 1.6 };
    ev.push({ type: 'kill', id: e.id, pos: { ...e.pos } });
    s.kills++;
    s.killsBy[e.type] = (s.killsBy[e.type] ?? 0) + 1;
    if (s.buff) s.buff.kills--; // a shrine's buff wears off after so many kills
    const xp = Math.round(XP[e.type] * mobScale(e.level).xp * xpFor(e.level, s.level));
    if (xp > 0) gainXp(s, Math.max(1, xp), e.pos, ev); // (grey mobs give none)
    // The quest: a collect quest's mobs each have a chance of giving one of its items; a slay quest counts its kills; a
    // boss quest ends with him. With them all (or him dead), it's done.
    // (Every quest taken counts: two on the same mobs both go up.)
    for (const g of s.givers) {
      const q = questDef(s, g.quest);
      if (g.status !== 'taken' || q.kind === 'boss' || g.have >= q.need || !q.from.includes(e.type)) continue;
      let r = 0;
      if (q.chance < 1) [r, s.seed] = rand(s.seed);
      if (r >= q.chance) continue;
      g.have++;
      if (q.kind === 'collect') ev.push({ type: 'questItem', id: q.id, pos: { ...e.pos }, have: g.have, need: q.need });
      if (g.have >= q.need) questReady(g, ev);
    }
    // A boss: a strong mob like any other (his quest, handed in, gives the reward).
    if (isBoss(e.type) && e.id === s.boss) {
      s.boss = null;
      ev.push({ type: 'bossDown', pos: { ...e.pos }, boss: e.type });
      const g = s.givers.find(g => g.status === 'taken' && questDef(s, g.quest).kind === 'boss');
      if (g) { g.have = 1; questReady(g, ev); }
    }
    return;
  }
  // A stagger (a mace's finisher, Overpower's) holds it still, poise or not; bosses only take the damage.
  const st = extra.stagger ?? 0;
  if (st && !isBoss(e.type) && e.state !== 'stunned' && !(e.state === 'staggered' && e.t > st)) { e.state = 'staggered'; e.t = st; e.token = false; return; }
  // A hit interrupts a wind-up, unless the enemy has poise; stuns and staggers keep running.
  if (e.state === 'stunned' || e.state === 'staggered') return;
  if (d.poise && (e.state === 'windup' || e.state === 'strike')) return;
  e.state = 'hurt'; e.t = d.hurt * (heavy ? 1.6 : 1);
  if (d.poise) e.t = d.hurt;
}

// --------------------------------------------------------------------------------------------------------------- enemies

function updateEnemy(s: State, e: Enemy, ev: GameEvent[]) {
  const d = ENEMIES[e.type], p = s.player;
  // Knockback slides and fades.
  e.pos = { x: e.pos.x + e.knock.x * TICK, z: e.pos.z + e.knock.z * TICK };
  const fade = Math.pow(0.0015, TICK);
  e.knock = { x: e.knock.x * fade, z: e.knock.z * fade };
  collide(s.worldSeed, e.pos, d.radius);
  // Slowed: everything it does runs at a little over half speed.
  const pace = e.slow > 0 ? SLOWED : 1;
  e.slow = Math.max(0, e.slow - TICK);
  // Rend: a bleed ticking every few seconds.
  if (e.sunderT > 0) e.sunderT = Math.max(0, e.sunderT - TICK);
  if ((e.markT ?? 0) > 0) e.markT = Math.max(0, e.markT! - TICK);
  if (e.bleed > 0 && e.state !== 'dead') {
    e.bleedT -= TICK;
    if (e.bleedT <= 0) { e.bleed--; e.bleedT = ABILITIES.rend.every; damageEnemy(s, e, e.bleedDmg, { x: 0, z: 0 }, 0, false, 'bleed', 0, ev); if (!alive(e)) return; }
  }
  e.t -= TICK * pace; e.cd -= TICK * pace;
  if (e.state === 'dead') { e.t += TICK * (2 + pace); return; }
  // You've gone through a cave mouth: nothing follows you; whatever was after you goes home.
  if (inCave(e.pos) !== inCave(p.pos) && e.state !== 'idle' && e.state !== 'home' && e.state !== 'spawn' && e.state !== 'lying') { e.state = 'home'; e.token = false; }
  const to = sub(p.pos, e.pos), dist = len(to), face = angleOf(to);
  const touch = d.radius + PLAYER.radius;
  switch (e.state) {
    case 'lying':
      // On the crypt floor among the bones: you come close and the whole camp gets up.
      if (s.phase === 'fight' && dist < AWAKEN.range) for (const o of s.enemies) if (o.camp === e.camp && o.state === 'lying') {
        let r: number; [r, s.seed] = rand(s.seed);
        o.state = 'spawn'; o.t = AWAKEN.time + r * AWAKEN.stagger;
        ev.push({ type: 'awaken', id: o.id });
      }
      break;
    case 'spawn': if (e.t <= 0) { e.state = 'idle'; e.facing = face; } break; // (then waits: a camp, or a boss in his lair)
    case 'idle':
      // Waiting at camp until you come close, pacing about its spot (a boss waits still in his lair).
      if (s.phase === 'fight' && dist < CAMP.aggro) { aggroCamp(s, e.camp); e.wander = undefined; break; }
      if (e.camp === 0 || isBoss(e.type)) break;
      if (e.wander) {
        const g = sub(e.wander, e.pos), gl = len(g);
        if (gl < 0.15) { let r: number; [r, s.seed] = rand(s.seed); e.wander = undefined; e.t = WANDER.wait + r * WANDER.waitMore; break; }
        const m = Math.min(WANDER.speed * pace * TICK, gl);
        e.pos = { x: e.pos.x + g.x / gl * m, z: e.pos.z + g.z / gl * m };
        e.facing = turnTo(e.facing, angleOf(g), 5 * TICK);
      } else if (e.t <= 0) {
        let a: number, r: number, w: number; [a, s.seed] = rand(s.seed); [r, s.seed] = rand(s.seed); [w, s.seed] = rand(s.seed);
        const rr = WANDER.radius * (WANDER.near + (1 - WANDER.near) * Math.sqrt(r)), to = { x: e.home.x + Math.cos(a * Math.PI * 2) * rr, z: e.home.z + Math.sin(a * Math.PI * 2) * rr };
        if (w < 0.25 || !standable(zone(s.worldSeed), to)) e.t = WANDER.wait * w * 2; // (now and then it stays put a while longer; not into a wall)
        else e.wander = to;
      }
      break;
    case 'home': {
      // Gave up the chase: walk home, healing on the way.
      const g = sub(e.home, e.pos), gl = len(g);
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.5 * TICK);
      if (gl < 0.3) { e.state = 'idle'; e.hp = e.maxHp; break; }
      const m = Math.min(d.speed * 1.2 * TICK, gl);
      e.pos = { x: e.pos.x + g.x / gl * m, z: e.pos.z + g.z / gl * m };
      e.facing = turnTo(e.facing, angleOf(g), 8 * TICK);
      break;
    }
    case 'hurt': case 'stunned': case 'staggered': if (e.t <= 0) { e.state = 'chase'; e.cd = Math.max(e.cd, 0.3); } break;
    case 'chase': {
      if (s.phase === 'dead') break;
      // Too far from home: the whole camp gives up and goes back.
      if (e.camp !== 0 && Math.hypot(p.pos.x - e.home.x, p.pos.z - e.home.z) > CAMP.leash) {
        for (const o of s.enemies) if (o.camp === e.camp && o.state === 'chase') { o.state = 'home'; o.token = false; }
        break;
      }
      if (d.ranged) {
        // Ranged: keep your distance (back off if too close, close in if too far), then shoot.
        const want = d.ranged.range, off = dist - want;
        let mv: Vec = { x: 0, z: 0 };
        if (off > 1) mv = { x: to.x / dist, z: to.z / dist };
        else if (off < -2) mv = { x: -to.x / dist, z: -to.z / dist };
        else mv = { x: -to.z / dist * e.orbit * 0.5, z: to.x / dist * e.orbit * 0.5 };
        const sp = d.speed * pace * TICK;
        e.pos = { x: e.pos.x + mv.x * sp, z: e.pos.z + mv.z * sp };
        e.facing = turnTo(e.facing, face, 8 * TICK);
        if (e.cd <= 0 && dist < want + 4) { e.state = 'windup'; e.t = d.windup; e.facing = face; ev.push({ type: 'windup', id: e.id }); }
        break;
      }
      let goal: Vec;
      if (e.token) {
        if (dist <= d.reach * 0.8 + touch - 0.4 && e.cd <= 0) { e.state = 'windup'; e.t = d.windup; e.facing = face; ev.push({ type: 'windup', id: e.id }); break; }
        goal = dist > d.reach * 0.7 + touch - 0.4 ? p.pos : e.pos;
      } else {
        // Wait your turn: hold a ring around the player, drifting round it.
        const ang = Math.atan2(-to.x, -to.z) + e.orbit * 0.35;
        goal = { x: p.pos.x + Math.sin(ang) * CIRCLE_DIST, z: p.pos.z + Math.cos(ang) * CIRCLE_DIST };
      }
      const g = sub(goal, e.pos), gl = len(g);
      const sp = d.speed * pace * (e.token ? 1 : 0.55);
      if (gl > 0.15) { const m = Math.min(sp * TICK, gl); e.pos = { x: e.pos.x + g.x / gl * m, z: e.pos.z + g.z / gl * m }; }
      e.facing = turnTo(e.facing, face, 8 * TICK);
      break;
    }
    case 'windup':
      // Tracks you for most of the wind-up, then commits: that's your moment to dodge or parry.
      if (e.t > d.windup * 0.35) e.facing = turnTo(e.facing, face, 6 * TICK);
      if (e.t <= 0) { e.state = 'strike'; e.t = d.active; enemyStrike(s, e, ev); }
      break;
    case 'strike': if (e.t <= 0) { e.state = 'recover'; e.t = d.recover; } break;
    case 'recover': if (e.t <= 0) { e.state = 'chase'; let r: number; [r, s.seed] = rand(s.seed); e.cd = d.cooldown + r * 0.5; } break;
  }
}

function enemyStrike(s: State, e: Enemy, ev: GameEvent[]) {
  const d = ENEMIES[e.type], p = s.player;
  ev.push({ type: 'enemySwing', id: e.id });
  // Attacked: auto attack turns on at the attacker, if it wasn't already on.
  if (!p.auto && s.phase === 'fight') { p.auto = true; p.target = e.id; ev.push({ type: 'autoOn', target: e.id }); }
  if (d.ranged) {
    // Shoot where you are now (it's up to you to block, parry or step aside).
    fire(s, { kind: d.ranged.shot, mine: false, owner: e.id, from: e.pos, dir: norm(sub(p.pos, e.pos)), speed: d.ranged.speed, damage: d.damage * mobScale(e.level).damage * takenFrom(e.level, s.level) }, ev);
    return;
  }
  const to = sub(p.pos, e.pos), dist = len(to);
  if (dist > d.reach + PLAYER.radius || Math.abs(wrap(angleOf(to) - e.facing)) > d.arc / 2) return;
  if (p.action.kind === 'charge' || p.invuln > 0) return;
  const m = mods(s), hit = d.damage * mobScale(e.level).damage * takenFrom(e.level, s.level) * defence(s, e.level); // (harder from higher-level mobs; armour and damage reduction take some off)
  // Your hit table: dodge, parry, block (with a shield), or it lands. A parry knocks it off balance for a moment.
  const how = defend(s, true);
  if (how === 'dodge') { ev.push({ type: 'dodge', id: e.id }); return; }
  if (how === 'parry') {
    p.facing = angleOf(sub(e.pos, p.pos));
    e.state = 'staggered'; e.t = PARRY.stagger; e.token = false;
    ev.push({ type: 'parry', id: e.id, pos: { ...e.pos } });
    return;
  }
  if (how === 'block') {
    p.facing = angleOf(sub(e.pos, p.pos));
    const dmg = Math.round(hit * (1 - m.blockReduce) * m.taken);
    p.hp -= dmg; p.calm = 0;
    // Spiked Shield: blocked hits hurt the attacker.
    if (m.thorns) damageEnemy(s, e, m.thorns, norm(sub(e.pos, p.pos)), 1, false, 'thorns', 0, ev);
    const away = norm(sub(p.pos, e.pos)), push = d.poise ? 4 : 1.5;
    p.vel = { x: p.vel.x + away.x * push, z: p.vel.z + away.z * push };
    addRage(s, RAGE.taken * dmg / p.maxHp);
    ev.push({ type: 'blocked', id: e.id, damage: dmg });
    return;
  }
  const dmg = Math.round(hit * m.taken);
  p.hp -= dmg; p.invuln = PLAYER.hurtInvuln; p.calm = 0;
  const away = norm(sub(p.pos, e.pos)), push = d.poise ? 6 : 2;
  p.vel = { x: p.vel.x + away.x * push, z: p.vel.z + away.z * push };
  addRage(s, RAGE.taken * dmg / p.maxHp);
  ev.push({ type: 'hurt', damage: dmg });
}

/** Your hit table against an enemy's blow (a shot can't be parried): dodge, parry, block, or null (it lands). */
function defend(s: State, melee: boolean): 'dodge' | 'parry' | 'block' | null {
  const m = mods(s), r = rnd(s);
  if (r < m.dodge) return 'dodge';
  if (melee && r < m.dodge + m.parry) return 'parry';
  if (r < m.dodge + (melee ? m.parry : 0) + m.blockChance) return 'block';
  return null;
}

/** The nearest few enemies get to attack; the rest wait. Anyone mid-swing keeps their turn. */
function assignTokens(s: State) {
  const p = s.player;
  const ready = s.enemies.filter(e => alive(e) && e.state !== 'spawn' && e.state !== 'lying');
  const keep = ready.filter(e => e.token && (e.state === 'windup' || e.state === 'strike' || e.state === 'recover'));
  const rest = ready.filter(e => !keep.includes(e) && e.state === 'chase' && !ENEMIES[e.type].ranged)
    .sort((a, b) => len(sub(a.pos, p.pos)) - len(sub(b.pos, p.pos)));
  for (const e of ready) e.token = keep.includes(e);
  for (const e of rest.slice(0, Math.max(0, ATTACKERS - keep.length))) e.token = true;
}

/** Nobody overlaps: enemies push each other apart, and the player shoves them. */
function separate(s: State) {
  const bodies = s.enemies.filter(e => alive(e) && e.state !== 'spawn' && e.state !== 'lying');
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i], ra = ENEMIES[a.type].radius;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j], d = sub(b.pos, a.pos), dist = len(d) || 0.01, min = ra + ENEMIES[b.type].radius;
      if (dist < min) { const push = (min - dist) / 2; a.pos.x -= d.x / dist * push; a.pos.z -= d.z / dist * push; b.pos.x += d.x / dist * push; b.pos.z += d.z / dist * push; }
    }
    const p = s.player, d = sub(a.pos, p.pos), dist = len(d) || 0.01, min = ra + PLAYER.radius;
    if (dist < min && p.action.kind !== 'charge') {
      const push = min - dist;
      a.pos.x += d.x / dist * push * 0.75; a.pos.z += d.z / dist * push * 0.75;
      p.pos.x -= d.x / dist * push * 0.25; p.pos.z -= d.z / dist * push * 0.25;
    }
  }
}

// ----------------------------------------------------------------------------------------------------------------- camps

/** Wake camps you come near (their enemies rise from the ground), put untouched ones back to sleep when you leave,
 *  notice when one is cleared, and bring cleared ones back after a while once you're out of sight. */
function updateCamps(s: State, ev: GameEvent[]) {
  const z = zone(s.worldSeed), p = s.player;
  for (const c of s.camps) {
    const def = z.camps.find(d => d.id === c.id)!;
    const dist = Math.hypot(p.pos.x - def.x, p.pos.z - def.z);
    const mine = s.enemies.filter(e => e.camp === c.id && alive(e));
    if (c.status === 'dormant' && dist < CAMP.wake && s.phase === 'fight') {
      const lying = def.cave && dungeonAt(z, def)?.kind === 'crypt'; // the crypt's dead lie on the floor till you come close
      def.enemies.forEach((type, k) => {
        const a = (k / def.enemies.length) * Math.PI * 2 + 0.4;
        let r: number; [r, s.seed] = rand(s.seed);
        const ring = isBoss(type) ? 0 : 2.4 + r * 1.2;
        const home = { x: def.x + Math.sin(a) * ring, z: def.z + Math.cos(a) * ring };
        const d = ENEMIES[type], level = campLevel(s.runLevel, def.tier, !!d.poise), hp = Math.round(d.hp * mobScale(level).hp);
        s.enemies.push({ id: s.nextId++, type, level, camp: c.id, home: { ...home }, pos: { ...home }, knock: { x: 0, z: 0 }, facing: r * 6.28,
          hp, maxHp: hp, state: lying ? 'lying' : 'idle', t: 0, cd: 0.5 + r * 0.5, token: false, orbit: r < 0.5 ? -1 : 1, slow: 0, bleed: 0, bleedT: 0, bleedDmg: 0, sunderT: 0 });
        // (No spawning in: the camp wakes out of sight, so they're simply standing there when you come into view.)
      });
      c.status = 'awake';
      ev.push({ type: 'campWoke', id: c.id });
    } else if (c.status === 'awake') {
      if (!mine.length) {
        c.status = 'cleared'; c.timer = CAMP.respawn; ev.push({ type: 'campCleared', id: c.id, boss: !!def.boss });
        // Sometimes a green.
        let r: number; [r, s.seed] = rand(s.seed);
        if (r < LOOT.campChance) dropItem(s, def, ev);
      }
      else if (dist > CAMP.sleep && mine.every(e => e.state === 'idle' || e.state === 'spawn' || e.state === 'home' || e.state === 'lying')) {
        s.enemies = s.enemies.filter(e => e.camp !== c.id);
        c.status = 'dormant';
      }
    } else if (c.status === 'cleared') {
      c.timer -= TICK;
      if (c.timer <= 0 && dist > CAMP.away) c.status = 'dormant'; // (back once you're out of sight of it)
    }
  }
}

/** A camp's enemies all join in once one of them notices you or gets hit. */
function aggroCamp(s: State, camp: number) {
  for (const e of s.enemies) if (e.camp === camp && (e.state === 'idle' || e.state === 'home')) e.state = 'chase';
}

export type { EnemyType };
