import { describe, expect, it } from 'vitest';
import { giverAt, mobAvoid, newGame, objective, objectives, questDef, setStyle, step } from './sim';
import { along, route } from './nav';
import { type QuestId, ARCHER_TALENTS, addFx, MOB, QUEST, QUESTS, RUN, campLevel, con, dealtBy, mobScale, questLevel, takenFrom, xpFor, SHRINE, TALENTS, XP, canLearn, talent, mods, runOpen, runScale, talentFx, validTalents, weaponFactor, xpToNext } from './talents';
import { BRACKETS, LEATHER_BRACKETS, LOOT, OWN_RATING, SUFFIXES, armourFor, bracketOf, itemFx, kitOf, ratingFor, rollItem, usable, type Item } from './loot';
import { CHUNKS, WORLD, collide, dungeonAt, inCave, standable, zone } from './world';
import { inTown } from './town';
import { PLACE_NAMES } from './names';
import { HEARTH, ABILITIES, ABILITY_IDS, AUTO, AWAKEN, CAMP, CHARGE, DEFENCE, ENEMIES, BOSSES, GCD, MOUNT, MOUNT_LEVEL, PLAYER, RAGE, STYLE_LEVEL, SWING, THUNDERCLAP, TICK, WANDER, WEAPON_TYPES, type EnemyType } from './tuning';
import type { Enemy, GameEvent, Input, State } from './types';

const idle: Input = { move: { x: 0, z: 0 }, strike: false, ability: null };

/** A fight in the middle of a cleared camp's clearing (open ground), with the given enemies placed exactly relative
 *  to the warrior, already risen and chasing. Every camp is cleared, so nothing else wakes. */
// The test arena: the forest camp nearest the middle of the default world (clear of its edges).
const C3 = [...zone(7).camps].filter(c => !c.cave).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0], CI = C3.id - 1, O = { x: C3.x, z: C3.z };
function arena(...placed: [EnemyType, number, number][]): State {
  const s = newGame(1);
  s.shrines.forEach(sh => { sh.used = true; }); // no shrine buffs unless a test wants one
  for (const c of s.camps) { c.status = 'cleared'; c.timer = 999; }
  s.player.pos = { ...O }; s.player.facing = Math.PI;
  s.enemies = placed.map(([type, x, z], k): Enemy => ({ id: k + 1, type, level: s.level, camp: C3.id, home: { x: O.x + x, z: O.z + z }, pos: { x: O.x + x, z: O.z + z }, knock: { x: 0, z: 0 }, facing: 0, hp: ENEMIES[type].hp, maxHp: ENEMIES[type].hp, state: 'chase', t: 0, cd: 99, token: false, orbit: 1, slow: 0, bleed: 0, bleedT: 0, bleedDmg: 0, sunderT: 0 }));
  return s;
}

function run(s: State, ticks: number, input: Partial<Input> | ((k: number) => Partial<Input>) = {}) {
  const all: GameEvent[] = [];
  for (let k = 0; k < ticks; k++) {
    const r = step(s, { ...idle, ...(typeof input === 'function' ? input(k) : input) });
    s = r.state; all.push(...r.events);
  }
  return { s, events: all };
}
const secs = (t: number) => Math.ceil(t / TICK);
/** Kill the first enemy: one hit is enough (auto attack, a few seconds, in case a swing is dodged). */
const kill = (s: State) => { s.enemies[0].hp = 1; return run(s, secs(5), { strike: true }); };
/** No chance in it: the enemies can't dodge or parry (three levels below you) and you can't dodge, parry or block. */
const sure = (s: State) => { for (const e of s.enemies) e.level = s.level - 3; s.fx = { ...s.fx, dodge: -1, parry: -1, block: -1, expertise: 1 }; return s; };
/** A character of `level` (abilities known by level), in the arena. */
const at = (level: number, ...placed: [EnemyType, number, number][]) => { const s = arena(...placed); s.level = level; for (const e of s.enemies) e.level = level; return s; };
/** Take a quest from the first giver (the others' left on offer), `have` of it done already. */
const take = (s: State, id: QuestId, have = 0) => { s.givers = [{ quest: id, have, status: 'taken' }, ...s.givers.slice(1).map(g => ({ ...g, status: 'offer' as const }))]; return s; };
/** Walk up to a giver and speak to them. */
const talkTo = (s: State, k: number) => { s.player.pos = { ...giverAt(s, k) }; s.enemies = []; return run(s, 1, { talk: k }); };
const press = (id: Input['ability']) => (k: number): Partial<Input> => ({ ability: k === 0 ? id : null });

describe('combat', () => {
  it('left alone, the warrior never moves; he attacks by himself only once an enemy fighting him is in reach, or attacks him', () => {
    const s = arena(['brute', 0, -5]); s.enemies[0].state = 'stunned'; s.enemies[0].t = 99;
    const { events, s: after } = run(s, secs(2));
    expect(after.player.pos).toEqual(O);
    expect(events.some(e => e.type === 'swing')).toBe(false);
    // One comes up to him: auto attack starts.
    const c = sure(arena(['goblin', 0, -4])); c.enemies[0].cd = 99; c.enemies[0].hp = 999;
    const cr = run(c, secs(3));
    expect(cr.s.player.pos).toEqual(O);
    expect(cr.events.some(e => e.type === 'autoOn')).toBe(true); expect(cr.events.some(e => e.type === 'swing')).toBe(true);
    // An archer shoots at him: auto attack is on, at the archer.
    const a = arena(['archer', 0, -8]); a.enemies[0].cd = 0;
    const ar = run(a, secs(3));
    expect(ar.s.player.auto).toBe(true); expect(ar.s.player.target).toBe(1);
  });

  it('Attack starts auto attack on the nearest enemy: a swing on its timer while it is in reach, and none out of reach', () => {
    const s = sure(arena(['brute', 0, -1.6])); s.enemies[0].hp = 9999; s.enemies[0].cd = 99;
    const r = run(s, secs(AUTO.shield.speed * 3 - 0.1), k => ({ strike: k === 0 }));
    expect(r.s.player.auto).toBe(true); expect(r.s.player.target).toBe(1);
    expect(r.events.filter(e => e.type === 'swing')).toHaveLength(3); // at 0, 1.8 and 3.6 s
    expect(r.events.filter(e => e.type === 'hit').map(e => (e as { damage: number }).damage)[0]).toBe(Math.round(AUTO.shield.damage * dealtBy(s.level - 3, s.level)));
    // Out of reach: no swings, though auto attack stays on.
    const e = r.s.enemies[0]; e.pos = { x: O.x, z: O.z - 6 }; e.state = 'stunned'; e.t = 99;
    const away = run(r.s, secs(4));
    expect(away.events.some(x => x.type === 'swing')).toBe(false); expect(away.s.player.auto).toBe(true);
  });

  it('tapping an enemy makes it your target and turns auto attack on at it', () => {
    const s = sure(arena(['goblin', 0, -1.4], ['goblin', 1.1, -1.1])); s.enemies.forEach(e => { e.cd = 99; e.hp = 999; });
    let r = run(s, secs(0.5), k => ({ strike: k === 0 }));
    expect(r.s.player.target).toBe(1);
    r = run(r.s, secs(2), k => ({ target: k === 0 ? 2 : null }));
    expect(r.s.player.target).toBe(2); expect(r.s.player.auto).toBe(true);
    expect(r.events.some(e => e.type === 'hit' && e.id === 2)).toBe(true);
  });

  it('with the target dead, auto attack turns on the next enemy fighting you, or stops', () => {
    const s = sure(arena(['goblin', 0, -1.4], ['goblin', 1.2, -1.2])); s.enemies.forEach(e => { e.cd = 99; }); s.enemies[0].hp = 1; s.enemies[1].hp = 9999;
    const r = run(s, secs(1), k => ({ strike: k === 0 }));
    expect(r.s.enemies[0].hp).toBeLessThanOrEqual(0); expect(r.s.player.target).toBe(2); expect(r.s.player.auto).toBe(true);
    const lone = sure(arena(['goblin', 0, -1.4])); lone.enemies[0].hp = 1;
    expect(run(lone, secs(1), k => ({ strike: k === 0 })).s.player.auto).toBe(false);
  });

  it('a hit interrupts a goblin\'s wind-up, but not a brute\'s', () => {
    let s = sure(arena(['goblin', 0, -1.4])); s.enemies[0].state = 'windup'; s.enemies[0].t = 0.6; s.enemies[0].hp = 999;
    s = run(s, secs(SWING.windup + 0.02), k => ({ strike: k === 0 })).s;
    expect(s.enemies[0].state).toBe('hurt');
    s = sure(arena(['brute', 0, -1.6])); s.enemies[0].state = 'windup'; s.enemies[0].t = 0.6; s.enemies[0].hp = 999;
    s = run(s, secs(SWING.windup + 0.02), k => ({ strike: k === 0 })).s;
    expect(s.enemies[0].state).toBe('windup');
  });

  it('only three enemies attack at once; the rest wait their turn', () => {
    const s = arena(['goblin', 0, -3], ['goblin', 1, -3], ['goblin', -1, -3], ['goblin', 2, -3], ['goblin', -2, -3]);
    expect(run(s, 30).s.enemies.filter(e => e.token)).toHaveLength(3);
  });
});

describe('the hit table', () => {
  it('enemies dodge your blows, more the higher their level above yours; armed ones parry too; well below you, rarely', () => {
    const e = (type: EnemyType, level: number) => ({ type, level } as Enemy);
    expect(mobAvoid(e('wolf', 5), 5)).toBeCloseTo(DEFENCE.mob);
    expect(mobAvoid(e('wolf', 8), 5)).toBeGreaterThan(mobAvoid(e('wolf', 5), 5));
    expect(mobAvoid(e('wolf', 1), 5)).toBe(DEFENCE.mobMin); // (even well below you, now and then)
    // Over many swings at a same-level goblin (armed): dodges and parries both turn up; a wolf only dodges.
    const tally = (type: EnemyType) => {
      const s = arena([type, 0, -1.4]); s.fx = { dodge: -1, parry: -1, block: -1 }; s.enemies[0].hp = 99999; s.enemies[0].maxHp = 99999; s.enemies[0].cd = 99;
      const r = run(s, secs(160), k => ({ strike: k === 0 }));
      return { dodge: r.events.filter(x => x.type === 'miss' && x.how === 'dodge').length, parry: r.events.filter(x => x.type === 'miss' && x.how === 'parry').length, swings: r.events.filter(x => x.type === 'swing').length };
    };
    const g = tally('goblin'), w = tally('wolf');
    expect(g.dodge).toBeGreaterThan(0); expect(g.parry).toBeGreaterThan(0); expect(w.parry).toBe(0);
    expect(g.dodge / g.swings).toBeLessThan(0.15);
  });

  it('you dodge (more with Agility), parry (by style) and block (with a shield, stopping most of the hit)', () => {
    const s = arena(); expect(mods(s).dodge).toBeCloseTo(DEFENCE.dodge); expect(mods(s).parry).toBeCloseTo(DEFENCE.parry.shield); expect(mods(s).blockChance).toBeGreaterThan(0);
    // One blow, over many seeds; each chance pushed to its cap (30% for dodge and parry, 50% for block).
    const hit = (fx: object, seed: number) => { const t = arena(['goblin', 0, -1.3]); t.seed = Math.imul(seed, 0x9e3779b9); t.fx = { dodge: -1, parry: -1, block: -1, ...fx }; const e = t.enemies[0]; e.state = 'windup'; e.t = 0.05; return run(t, 10); };
    const seeds = Array.from({ length: 80 }, (_, k) => k + 1);
    const share = (fx: object, type: GameEvent['type']) => seeds.map(k => hit(fx, k)).filter(r => r.events.some(e => e.type === type));
    const d = share({ dodge: 2 }, 'dodge'); expect(d.length / 80).toBeGreaterThan(0.15); expect(d.length / 80).toBeLessThan(0.45); expect(d.every(r => r.s.player.hp === 100)).toBe(true);
    const p = share({ parry: 2 }, 'parry'); expect(p.length / 80).toBeGreaterThan(0.15); expect(p.every(r => r.s.player.hp === 100)).toBe(true);
    const b = share({ block: 2 }, 'blocked'); expect(b.length / 80).toBeGreaterThan(0.3); expect(b.length / 80).toBeLessThan(0.7);
    const gob = ENEMIES.goblin.damage * mobScale(1).damage; // (a level-1 goblin: Run I's gentler)
    expect(100 - b[0].s.player.hp).toBe(Math.round(gob * defencePct(b[0].s) * (1 - DEFENCE.blockReduce)));
    const full = hit({}, 1); expect(100 - full.s.player.hp).toBe(Math.round(gob * defencePct(full.s)));
    // Only a shield blocks.
    const two = arena(); two.kit = kitOf({ two: { id: 1, kind: 'two', name: 'x', level: 1, weapon: 'axe', damage: 10, suffixes: [], stats: {} } }); two.level = 12; setStyle(two, 'two');
    expect(mods(two).blockChance).toBe(0); expect(mods(two).parry).toBeLessThan(mods(arena()).parry); // (the shield parries most: two-handed is the riskier style)
  });
});
const defencePct = (s: State) => 1 - mods(s).armour / (mods(s).armour + DEFENCE.armourK);

describe('abilities', () => {
  it('learned by level: Charge 1, Heroic Strike 2, Cleave 4, Rend 6, Sunder Armour 8, Overpower 12, Thunder Clap 14, Execute 18; the horse at 20', () => {
    expect(Object.fromEntries([...ABILITY_IDS, 'sunder' as const].map(k => [k, ABILITIES[k].level]))).toEqual({ heroic: 2, charge: 1, cleave: 4, rend: 6, sunder: 8, overpower: 12, thunderclap: 14, execute: 18 });
    const s = at(ABILITIES.heroic.level - 1, ['goblin', 0, -1.4]); s.player.rage = 100;
    expect(run(s, 5, press('heroic')).s.player.next).toBeNull();
    expect(run(at(ABILITIES.heroic.level, ['goblin', 0, -1.4]), 1, k => ({ ability: k === 0 ? 'heroic' : null })).s.player.next).toBeNull(); // (no rage)
    const h = at(ABILITIES.heroic.level, ['goblin', 0, -1.4]); h.player.rage = 100;
    expect(run(h, 1, press('heroic')).s.player.next).toBe('heroic');
    expect(mods(at(19)).riding).toBe(false); expect(mods(at(MOUNT_LEVEL)).riding).toBe(true);
  });

  it('Heroic Strike replaces the next main-hand swing: more damage, paid as it lands, and that swing gives no rage', () => {
    const s = sure(at(2, ['brute', 0, -1.6])); s.enemies[0].hp = 9999; s.enemies[0].cd = 99; s.player.rage = 50;
    const r = run(s, secs(0.5), k => ({ strike: k === 0, ability: k === 0 ? 'heroic' : null }));
    const hit = r.events.find(e => e.type === 'hit') as { damage: number; kind: string };
    expect(hit.kind).toBe('heroic');
    expect(hit.damage).toBe(Math.round((AUTO.shield.damage + 43 * ABILITIES.heroic.bonus) * dealtBy(s.level - 3, s.level) * mods(s).out));
    expect(r.s.player.rage).toBeCloseTo(50 - ABILITIES.heroic.rage);
    expect(r.s.player.next).toBeNull();
    // A plain swing gives rage.
    const p = sure(at(2, ['brute', 0, -1.6])); p.enemies[0].hp = 9999; p.enemies[0].cd = 99;
    expect(run(p, secs(0.5), k => ({ strike: k === 0 })).s.player.rage).toBeCloseTo(RAGE.swing * AUTO.shield.speed);
  });

  it('Cleave: the next main-hand swing hits two (more with Improved Cleave)', () => {
    const make = (cleave = 0) => { const s = sure(at(6, ['goblin', 0, -1.3], ['goblin', 1, -1], ['goblin', -1, -1])); s.enemies.forEach(e => { e.hp = 999; e.cd = 99; }); s.player.rage = 50; if (cleave) s.fx = { ...s.fx, ...talentFx({ cleave }) }; return s; };
    const hits = (s: State) => run(s, secs(0.5), k => ({ strike: k === 0, ability: k === 0 ? 'cleave' : null })).events.filter(e => e.type === 'hit' && e.kind === 'cleave').length;
    expect(hits(make())).toBe(2); expect(hits(make(1))).toBe(3);
  });

  it('the global cooldown: an instant ability starts it, and no other goes until it is over', () => {
    const s = sure(at(18, ['brute', 0, -1.6])); s.enemies[0].hp = 9999; s.enemies[0].cd = 99; s.player.rage = 100; s.player.overpowerT = 1;
    let r = run(s, 2, press('rend'));
    expect(r.s.player.gcd).toBeGreaterThan(GCD - 0.1);
    r = run(r.s, 2, press('overpower'));
    expect(r.events.some(e => e.type === 'overpower')).toBe(false);
    r = run(r.s, secs(GCD));
    expect(run(r.s, 2, press('overpower')).events.some(e => e.type === 'overpower')).toBe(true);
  });

  it('Rend: a bleed, three ticks three seconds apart', () => {
    const s = sure(at(8, ['brute', 0, -1.6])); s.enemies[0].hp = 9999; s.enemies[0].maxHp = 9999; s.enemies[0].cd = 99; s.player.rage = 50;
    const first = run(s, 2, press('rend'));
    expect(first.s.player.rage).toBeCloseTo(50 - ABILITIES.rend.rage);
    const r = run(first.s, secs(7));
    expect([...first.events, ...r.events].filter(e => e.type === 'hit' && e.kind === 'bleed')).toHaveLength(ABILITIES.rend.ticks);
  });

  it('Sunder Armour (a passive): Heroic Strike makes its target take more from everything for a while', () => {
    const s = sure(at(ABILITIES.sunder.level, ['brute', 0, -1.6])); s.enemies[0].hp = 99999; s.enemies[0].maxHp = 99999; s.enemies[0].cd = 99; s.player.rage = 50;
    const r = run(s, secs(2.5), press('heroic'));
    expect(r.events.some(e => e.type === 'sunder')).toBe(true);
    expect(r.s.enemies[0].sunderT).toBeGreaterThan(ABILITIES.sunder.time - 3);
    const before = sure(at(ABILITIES.sunder.level - 1, ['brute', 0, -1.6])); before.enemies[0].hp = 99999; before.enemies[0].cd = 99; before.player.rage = 50;
    expect(run(before, secs(2.5), press('heroic')).events.some(e => e.type === 'sunder')).toBe(false);
    // A swing on it hits harder by the bonus.
    const hitOn = (sundered: boolean) => { const t = sure(at(1, ['brute', 0, -1.6])); t.enemies[0].hp = 99999; t.enemies[0].cd = 99; t.enemies[0].sunderT = sundered ? 10 : 0; return (run(t, secs(0.4), k => ({ strike: k === 0 })).events.find(e => e.type === 'hit') as { damage: number }).damage; };
    expect(hitOn(true)).toBe(Math.round(hitOn(false) * (1 + ABILITIES.sunder.bonus)));
    expect(run(r.s, secs(ABILITIES.sunder.time)).s.enemies[0].sunderT).toBe(0);
  });

  it('Thunder Clap: damage to everything near you and slowed attacks; a short cooldown', () => {
    const s = sure(at(ABILITIES.thunderclap.level, ['goblin', 0, -2], ['brute', 3, 1], ['goblin', 0, 8])); s.enemies.forEach(e => { e.hp = 999; e.cd = 99; }); s.player.rage = 60;
    const r = run(s, secs(THUNDERCLAP.windup + 0.1), press('thunderclap'));
    expect(r.events.filter(e => e.type === 'hit' && e.kind === 'clap')).toHaveLength(2);
    expect(r.s.enemies[0].slow).toBeGreaterThan(5); expect(r.s.enemies[2].slow).toBe(0);
    expect(r.s.player.rage).toBeCloseTo(60 - ABILITIES.thunderclap.rage);
    expect(r.s.player.clapCd).toBeGreaterThan(0);
  });

  it('Overpower: ready once your target dodges or parries, can\'t be dodged, keeps until used', () => {
    const s = sure(at(ABILITIES.overpower.level, ['minion', 0, -1.5])); s.enemies[0].hp = 999; s.enemies[0].cd = 99; s.player.rage = 50;
    expect(run(s, 3, press('overpower')).events.some(e => e.type === 'overpower')).toBe(false);
    s.player.overpowerT = 1;
    const r = run(s, secs(0.5), press('overpower'));
    expect(r.events.some(e => e.type === 'hit' && e.kind === 'overpower')).toBe(true);
    expect(r.s.player.overpowerT).toBe(0);
    // A dodge readies it (once you know it), and it waits.
    const d = arena(['wolf', 0, -1.4]); d.level = 14; d.enemies[0].level = 30; d.enemies[0].hp = 99999; d.enemies[0].cd = 99;
    const dr = run(d, secs(30), k => ({ strike: k === 0 }));
    expect(dr.events.some(e => e.type === 'overpowerReady')).toBe(true);
    expect(dr.s.player.overpowerT).toBe(1);
  });

  it('Execute: only on a target under 20% health, for a heavy blow', () => {
    const s = sure(at(ABILITIES.execute.level, ['brute', 0, -1.6])); s.enemies[0].hp = 999; s.enemies[0].maxHp = 999; s.enemies[0].cd = 99; s.player.rage = 50;
    expect(run(s, 3, press('execute')).events.some(e => e.type === 'hit')).toBe(false);
    s.enemies[0].hp = 150;
    const r = run(s, secs(0.5), press('execute'));
    expect(r.events.some(e => e.type === 'hit' && e.kind === 'execute')).toBe(true);
  });

  it('Charge rushes an enemy (however close), stuns everyone near the impact, gives rage and goes on cooldown', () => {
    const s = sure(at(4, ['minion', 0, -6], ['minion', 1, -6.6], ['minion', 4, 6])); s.enemies.forEach(e => { e.hp = 999; e.cd = 99; });
    const { s: after, events } = run(s, secs(0.6), press('charge'));
    expect(events.filter(x => x.type === 'hit' && x.kind === 'charge')).toHaveLength(2);
    expect(after.enemies.filter(e => e.state === 'stunned')).toHaveLength(2);
    expect(after.player.pos.z).toBeLessThan(O.z - 4.5);
    expect(after.player.rage).toBeGreaterThanOrEqual(ABILITIES.heroic.rage); // (costs none, gives enough for a Heroic Strike)
    expect(after.player.chargeCd).toBeGreaterThan(CHARGE.cooldown - 1);
    expect(after.player.auto).toBe(true);
    const near = at(4, ['minion', 0, -1.5]);
    expect(run(near, 3, press('charge')).events.some(x => x.type === 'charge')).toBe(true);
  });
});

describe('the world', () => {
  const near = (s: State, id: number, d: number) => { const c = zone(s.worldSeed).camps.find(x => x.id === id)!; s.player.pos = { x: c.x, z: c.z + d }; return c; };
  const sleep = (s: State) => { for (const c of s.camps) { c.status = 'cleared'; c.timer = 999; } return s; };

  it('starts in a town in the first chunk, just inside its main gate, which opens onto the forest or any of the areas', () => {
    const s = newGame(3);
    expect(s.player.pos).toEqual(zone(s.worldSeed).start);
    expect(s.enemies).toHaveLength(0);
    expect(s.camps.every(c => c.status === 'dormant')).toBe(true);
    const seen = new Set<string>(), names = new Set<string>(), colours = new Set<string>();
    for (let seed = 1; seed < 80; seed++) {
      const z = zone(seed * 31), t = z.town, g = t.gates[0];
      seen.add(z.startIn); names.add(t.name); colours.add(t.colour);
      // Inside the walls, a few steps from the main gate, on open ground, with buildings in sight (within 12 m).
      expect(inTown(t, z.start)).toBe(true);
      expect(Math.hypot(z.start.x - g.at.x, z.start.z - g.at.z)).toBeLessThan(5);
      const v = { ...z.start }; collide(seed * 31, v, PLAYER.radius); expect(Math.hypot(v.x - z.start.x, v.z - z.start.z)).toBeLessThan(0.01);
      expect(t.pieces.filter(p => /^t_(home|tavern|blacksmith|church|market|well|windmill|lumbermill)/.test(p.kind) && Math.hypot(p.x - z.start.x, p.z - z.start.z) < 12).length).toBeGreaterThanOrEqual(2);
      expect(t.pieces.filter(p => /^t_(home|tavern)/.test(p.kind)).length).toBeGreaterThanOrEqual(4);
      // No camp in the town, and none near it.
      for (const c of z.camps) expect(inTown(t, c, 6)).toBe(false);
      if (z.startIn !== 'forest') {
        // The main gate looks onto that area's first way in, a short walk off.
        const d = z.dungeons.find(dg => dg.kind === z.startIn)!;
        expect(Math.hypot(d.mouths[0].at.x - g.at.x, d.mouths[0].at.z - g.at.z)).toBeLessThan(14);
        expect(z.camps.filter(c => dungeonAt(z, c) === d).every(c => c.tier <= 1)).toBe(true);
      }
    }
    expect(seen.size).toBe(6); // the forest and all five areas
    expect(names.size).toBeGreaterThan(10); expect(colours.size).toBe(4); // a different town each time
  });

  it('names every place afresh each run: each area, and each separate stretch of forest (no name twice in a run)', () => {
    const seenNames = new Set<string>();
    let split = 0;
    for (let seed = 1; seed < 60; seed++) {
      const z = zone(seed * 37), names = [...z.dungeons.map(d => d.name), ...z.woods.map(w => w.name)];
      for (const d of z.dungeons) expect(PLACE_NAMES[d.kind]).toContain(d.name);
      for (const w of z.woods) expect(PLACE_NAMES.forest).toContain(w.name);
      expect(new Set(names).size).toBe(names.length);
      names.forEach(n => seenNames.add(n));
      // Every forest chunk belongs to a stretch, and chunks side by side share one.
      for (let i = 0; i < CHUNKS.w; i++) for (let j = 0; j < CHUNKS.h; j++) {
        if (z.chunks[i][j] !== 'forest') continue;
        expect(z.woodOf.has(`${i},${j}`)).toBe(true);
      }
      if (z.woods.length > 1) split++;
    }
    expect(seenNames.size).toBeGreaterThan(40); // (different every run)
    expect(split).toBeGreaterThanOrEqual(0);
  });

  it('walking out of the town names the forest, with what kind of place it is under it', () => {
    const z = zone(7), g = z.town.gates[0], o = { n: { x: 0, z: -1 }, s: { x: 0, z: 1 }, e: { x: 1, z: 0 }, w: { x: -1, z: 0 } }[g.side];
    const s = newGame(1, 7); s.enemies = []; s.camps.forEach(c => { c.status = 'cleared'; c.timer = 1e9; });
    const r = run(s, 200, { move: o });
    const e = r.events.find(x => x.type === 'cave');
    expect(e).toBeTruthy();
    if (e?.type === 'cave') expect([...z.woods.map(w => w.name), ...z.dungeons.map(d => d.name)]).toContain(e.name), expect(['Forest', 'Cave', 'Crypt', 'Swamp', 'Desert', 'Snowfields']).toContain(e.label);
  });

  it('from level 20, running 3 s mounts the horse (60% faster); attacking or being hurt puts you back on foot', () => {
    const open = (riding = 1) => { const s = newGame(1, 7); s.level = riding ? MOUNT_LEVEL : MOUNT_LEVEL - 1; s.enemies = []; s.camps.forEach(c => { c.status = 'cleared'; c.timer = 1e9; }); s.player.pos = { x: 0, z: 0 }; return s; };
    const away = { move: { x: 1, z: 0 } };
    // Not without it.
    expect(run(open(0), secs(5), away).s.player.mounted).toBe(false);
    let r = run(open(), secs(2.9), away);
    expect(r.s.player.mounted).toBe(false);
    r = run(r.s, secs(0.2), away);
    expect(r.s.player.mounted).toBe(true);
    expect(r.events.filter(e => e.type === 'mount' && e.on)).toHaveLength(1);
    r = run(r.s, secs(1), away);
    expect(Math.hypot(r.s.player.vel.x, r.s.player.vel.z)).toBeCloseTo(PLAYER.speed * mods(r.s).move * (1 + MOUNT.speed), 1);
    // Standing still, you stay up; a Strike puts you down.
    r = run(r.s, secs(0.5));
    expect(r.s.player.mounted).toBe(true);
    r = run(r.s, 2, { strike: true });
    expect(r.s.player.mounted).toBe(false);
    expect(r.events.some(e => e.type === 'mount' && !e.on)).toBe(true);
    // Stopping resets the count.
    r = run(open(), secs(2), away); r = run(r.s, secs(0.3)); r = run(r.s, secs(2), away);
    expect(r.s.player.mounted).toBe(false);
  });

  it('walking straight out of the main gate leaves the town', () => {
    for (const ws of [7, 101, 202, 303]) {
      const z = zone(ws), g = z.town.gates[0], o = { n: { x: 0, z: -1 }, s: { x: 0, z: 1 }, e: { x: 1, z: 0 }, w: { x: -1, z: 0 } }[g.side];
      const s = newGame(1, ws); s.enemies = []; s.camps.forEach(c => { c.status = 'cleared'; c.timer = 1e9; });
      const r = run(s, 150, { move: o });
      expect(inTown(z.town, r.s.player.pos, 1), `${ws}`).toBe(false);
    }
  });

  it('a camp wakes as you approach: its enemies rise and wait until you come close, then all of them come', () => {
    let s = sleep(newGame(1)); s.camps[0].status = 'dormant';
    const c = near(s, 1, 20);
    let r = run(s, 1);
    expect(r.events.some(e => e.type === 'campWoke')).toBe(true);
    expect(r.s.enemies.map(e => e.type)).toEqual(c.enemies);
    r = run(r.s, secs(2.5));
    expect(r.s.enemies.every(e => e.state === 'idle')).toBe(true);
    s = r.s; s.player.pos = { x: c.x, z: c.z + 7 };
    expect(run(s, 2).s.enemies.every(e => e.state === 'chase')).toBe(true);
  });

  it('chase too far from their camp and they give up and walk home, healing', () => {
    const s = arena(['goblin', 0, -1.5]);
    s.enemies[0].hp = 5; s.enemies[0].home = { x: O.x, z: O.z - 30 };
    const after = run(s, 2).s.enemies[0];
    expect(after.state).toBe('home');
    expect(after.hp).toBeGreaterThan(5);
  });

  it('clearing a camp says so; it comes back a minute later, once you are out of sight', () => {
    const s = arena(['goblin', 0, -1.2]);
    s.camps[CI].status = 'awake'; s.enemies[0].hp = 1;
    const cleared = run(sure(s), secs(0.4), { strike: true });
    expect(cleared.events.some(e => e.type === 'campCleared' && e.id === C3.id)).toBe(true);
    const c = cleared.s.camps[CI];
    expect(c.status).toBe('cleared');
    c.timer = 0.01;
    expect(run(cleared.s, 3).s.camps[CI].status).toBe('cleared'); // still in sight
    const away = cleared.s; away.player.pos = { x: O.x + (O.x < 0 ? 1 : -1) * (CAMP.away + 5), z: O.z };
    expect(run(away, 3).s.camps[CI].status).toBe('dormant');
  });

  it('you can\'t leave the zone', () => {
    for (const seed of [7, 101, 202]) {
      const z = zone(seed);
      // Forest chunks on the east edge of the world: walking east stops 4 m short of it.
      for (let j = 0; j < CHUNKS.h; j++) if (z.chunks[CHUNKS.w - 1][j] === 'forest') {
        const v = { x: WORLD.hw - 1, z: -WORLD.hh + (j + 0.5) * CHUNKS.size }; collide(seed, v, 0.45);
        expect(v.x).toBeLessThanOrEqual(WORLD.hw - 4);
      }
      // And walking into an area's wall anywhere but a mouth puts you back outside.
      for (const d of z.dungeons) {
        const v = { x: d.box.cx0 * 4 + 0.3, z: (d.box.cz0 + 10) * 4 + 2 }, i = (d.box.cx0 * 4 + WORLD.hw) / CHUNKS.size - 1, j = (d.box.cz0 * 4 + WORLD.hh) / CHUNKS.size + 1;
        if (i < 0 || z.chunks[i][j] !== 'forest' || d.mouths.some(m => Math.hypot(m.at.x - v.x, m.at.z - v.z) < 8)) continue; // (forest to its west)
        collide(seed, v, 0.45); expect(dungeonAt(z, v)).toBeUndefined();
      }
    }
  });

  it('health comes back after a few seconds out of the fight', () => {
    const s = arena(); s.player.hp = 40; s.player.calm = 0;
    expect(run(s, secs(3)).s.player.hp).toBe(40);
    expect(run(s, secs(8)).s.player.hp).toBeGreaterThan(60);
  });

  it('dying ends the run', () => {
    const s = arena(['brute', 0, -1.5]);
    s.player.hp = 0;
    const dead = run(s, 1);
    expect(dead.events.some(e => e.type === 'die')).toBe(true);
    expect(dead.s.phase).toBe('dead');
  });

  it('the sim is deterministic for a seed', () => {
    const a = run(newGame(42), 600, k => ({ move: { x: 0.2, z: -1 }, strike: k % 40 < 5 })).s;
    const b = run(newGame(42), 600, k => ({ move: { x: 0.2, z: -1 }, strike: k % 40 < 5 })).s;
    expect(a).toEqual(b);
  });
});

describe('a run', () => {

  it('starts at level 1; kills give XP', () => {
    const s = arena(['goblin', 0, -1.2]);
    expect(s.level).toBe(1);
    const r = kill(s);
    expect(r.s.xp).toBe(XP.goblin);
    expect(r.s.kills).toBe(1);
  });

  it('a level-up is the ding: it heals fully and makes the character stronger, and the fight carries on', () => {
    const s = arena(['goblin', 0, -1.2], ['goblin', 3, -3]);
    s.xp = xpToNext(1) - 1; s.player.hp = 40;
    const r = kill(s);
    expect(r.events.some(e => e.type === 'levelUp' && e.level === 2)).toBe(true);
    expect(r.s.level).toBe(2);
    expect(r.s.player.maxHp).toBe(104);
    expect(r.s.player.hp).toBe(104);
    expect(mods(r.s).out / weaponFactor(OWN_RATING, 2)).toBeCloseTo(Math.pow(RUN.hp, 1 / 6)); // level power keeps pace with the run levels' health (×1.5 every six levels; his own sword falls behind)
    expect(run(r.s, 30, { move: { x: 1, z: 0 } }).s.player.pos).not.toEqual(r.s.player.pos);
  });

  it('level and XP carry over from the character into the run, and XP gained is counted', () => {
    const s = newGame(1, 7, { level: 5, xp: 120 });
    expect(s.level).toBe(5); expect(s.xp).toBe(120);
    expect(s.player.maxHp).toBe(116);
  });
  it('quest names are each their own (the Chieftain\'s aren\'t all "The Chieftain\'s …")', () => {
    expect(new Set(QUESTS.map(q => q.name.split(' ')[0])).size).toBeGreaterThan(QUESTS.length / 2);
    expect(QUESTS.filter(q => q.kind === 'slay').every(q => !q.name.startsWith('The Chieftain'))).toBe(true);
  });

  it('a collect quest: its last item makes it done (nothing yet); handed in to its giver, its XP and a reward, and they offer another', () => {
    const q = QUESTS.find(x => x.id === 'ears')!;
    let r!: ReturnType<typeof run>;
    for (let seed = 1; seed < 60; seed++) {
      const s = arena(['goblin', 0, -1.2]); s.seed = seed;
      take(s, 'ears', questDef(s, 'ears').need - 1); // (Run I asks half)
      r = kill(s);
      if (r.events.some(e => e.type === 'questReady')) break;
    }
    expect(r.s.givers[0].status).toBe('done');
    expect(r.events.some(e => e.type === 'questDone' || e.type === 'drop')).toBe(false);
    expect(objectives(r.s)).toEqual([giverAt(r.s, 0)]); // back to the giver
    const h = talkTo(r.s, 0);
    const done = h.events.find(e => e.type === 'questDone');
    expect(done && done.type === 'questDone' && done.xp).toBe(Math.round(q.xp * mobScale(questLevel(1)).xp * xpFor(questLevel(1), 1, true))); // (its level's XP, by how it compares with yours)
    expect(h.events.filter(e => e.type === 'drop')).toHaveLength(LOOT.quest);
    expect(h.s.quests).toBe(1);
    expect(h.s.givers[0].status).toBe('offer');
    expect(h.s.givers[0].quest).not.toBe('ears'); // something new on offer
    const spots = h.s.givers.map((g, k) => g.at ?? k);
    expect(spots[0]).not.toBe(r.s.givers[0].at ?? 0); expect(new Set(spots).size).toBe(3); // (from someone else, standing elsewhere)
    expect(h.events.some(e => e.type === 'bossRises')).toBe(false);
  });

  it('three givers each offer a quest of their own; one is taken by speaking to them from close by, and any number can be on at once', () => {
    for (const seed of [7, 101, 202]) {
      const s = newGame(seed, seed);
      expect(s.givers).toHaveLength(3);
      expect(new Set(s.givers.map(g => g.quest)).size).toBe(3);
      expect(s.givers.every(g => g.status === 'offer' && QUESTS.find(q => q.id === g.quest)!.kind !== 'boss')).toBe(true); // (a run starts on ordinary quests)
      expect(objectives(s)).toEqual(s.givers.map((_, k) => giverAt(s, k))); // (nothing taken yet: the givers)
    }
    const s = newGame(7, 7); s.runLevel = 2;
    s.player.pos = { x: giverAt(s, 1).x + HEARTH.talk + 1, z: giverAt(s, 1).z };
    expect(run(s, 1, { talk: 1 }).s.givers[1].status).toBe('offer'); // (too far)
    let r = talkTo(s, 1);
    expect(r.s.givers[1].status).toBe('taken'); expect(r.events.some(e => e.type === 'questAccept')).toBe(true);
    r = talkTo(r.s, 0); r = talkTo(r.s, 2);
    expect(r.s.givers.every(g => g.status === 'taken')).toBe(true);
    // Speaking again to one whose quest isn't done does nothing.
    const again = talkTo(r.s, 1);
    expect(again.s.givers[1]).toEqual(r.s.givers[1]); expect(again.events.some(e => e.type === 'questDone')).toBe(false);
  });

  it('on Run I one quest at a time: the others wait till it\'s handed in', () => {
    const s = newGame(7, 7);
    let r = talkTo(s, 0); r = talkTo(r.s, 1);
    expect(r.s.givers.map(g => g.status)).toEqual(['taken', 'offer', 'offer']);
    r.s.givers[0].status = 'done'; r.s.givers[0].have = 99;
    expect(talkTo(r.s, 2).s.givers[2].status).toBe('offer');
    r = talkTo(r.s, 0); r = talkTo(r.s, 2);
    expect(r.s.givers[2].status).toBe('taken');
  });

  it('a kill counts for every quest taken that wants it (not those only on offer)', () => {
    const s = sure(arena(['goblin', 0, -1.2]));
    s.givers = [{ quest: 'chiefGoblins', have: 0, status: 'taken' }, { quest: 'chiefWolves', have: 0, status: 'taken' }, { quest: 'ears', have: 0, status: 'offer' }];
    expect(kill(s).s.givers.map(g => g.have)).toEqual([1, 0, 0]);
    let both = false;
    for (let seed = 1; seed < 40 && !both; seed++) {
      const t = structuredClone(s); t.seed = seed; t.givers[2].status = 'taken';
      const h = kill(t).s.givers.map(g => g.have);
      expect(h[0]).toBe(1);
      both = h[2] === 1;
    }
    expect(both).toBe(true);
  });

  it('the Hearthstone: a cast, then back in town by the tavern; moving stops it, a hit sets it back, and it can be used again straight away', () => {
    const s = arena(), z = zone(s.worldSeed);
    let r = run(s, 1, { hearth: true });
    expect(r.s.player.hearthT).toBeGreaterThan(HEARTH.cast - 0.1);
    r = run(r.s, secs(HEARTH.cast - 0.5));
    expect(r.s.player.pos).toEqual(O); // (still casting)
    r = run(r.s, secs(0.6));
    expect(r.events.some(e => e.type === 'hearthed')).toBe(true);
    expect(Math.hypot(r.s.player.pos.x - z.town.hearth.x, r.s.player.pos.z - z.town.hearth.z)).toBeLessThan(1.5);
    expect(inTown(z.town, r.s.player.pos)).toBe(true);
    // Moving stops it; it can be cast again at once (no cooldown).
    const m = run(run(s, 1, { hearth: true }).s, 2, { move: { x: 1, z: 0 } });
    expect(m.s.player.hearthT).toBe(0); expect(m.events.some(e => e.type === 'hearth' && !e.on)).toBe(true);
    expect(run(m.s, 1, { hearth: true }).s.player.hearthT).toBeGreaterThan(0);
    // A hit sets it back.
    const g = sure(arena(['goblin', 0, -1.2])); g.enemies[0].cd = 0; g.fx = { ...g.fx, dodge: -1, parry: -1, block: -1 };
    let c = run(g, 1, { hearth: true });
    c = run(c.s, secs(3));
    expect(c.events.some(e => e.type === 'hurt')).toBe(true);
    expect(c.s.player.hearthT).toBeGreaterThan(HEARTH.cast - 3 + 0.5);
  });

  it('on Run I a quest asks half as many (rounded up)', () => {
    const s = arena();
    expect(questDef(s, 'tails').need).toBe(5); s.runLevel = 2; expect(questDef(s, 'tails').need).toBe(10);
  });

  it('a slay quest counts its kills and finishes on the last, with no boss', () => {
    const q = QUESTS.find(x => x.id === 'chiefWolves')!;
    const s = arena(['wolf', 0, -1.2]); take(s, q.id, questDef(s, q.id).need - 1);
    const r = kill(s);
    expect(r.events.some(e => e.type === 'bossRises')).toBe(false);
    expect(r.events.some(e => e.type === 'questReady')).toBe(true);
    expect(r.s.boss).toBeNull();
  });

  it('a boss quest: he waits in his lair (the forest\'s in the ruins) with two guards, rising as you near it; defeating him finishes it, and the run goes on', () => {
    const q = QUESTS.find(x => x.id === 'bossForest')!, z = zone(7);
    const s = take(newGame(1, 7), q.id); s.shrines.forEach(sh => { sh.used = true; });
    s.camps.forEach(c => { c.status = 'cleared'; c.timer = 999; });
    const far = run(s, 2);
    expect(far.s.boss).toBeNull(); // (not while you're far off)
    expect(objective(far.s)!.target).toEqual(z.lairs.forest); // the arrow leads to his lair
    s.player.pos = { x: z.lairs.forest.x, z: z.lairs.forest.z + 20 };
    let r = run(s, 2);
    expect(r.events.some(e => e.type === 'bossRises')).toBe(true);
    const boss = r.s.enemies.find(e => e.id === r.s.boss)!;
    expect(boss.type).toBe('chieftain');
    expect(Math.hypot(boss.pos.x - z.lairs.forest.x, boss.pos.z - z.lairs.forest.z)).toBeLessThan(10);
    const guards = r.s.enemies.filter(e => e.type === 'guard');
    expect(guards).toHaveLength(2);
    for (const g of guards) { expect(g.maxHp).toBeGreaterThan(ENEMIES.brute.hp); expect(g.maxHp).toBeLessThan(boss.maxHp / 2); }
    // He waits for you rather than coming for you.
    r = run(r.s, secs(3));
    expect(['spawn', 'idle']).toContain(r.s.enemies.find(e => e.id === r.s.boss)!.state);
    // Leave him be and he sinks back; come back and he's there again.
    const away = run({ ...r.s, player: { ...r.s.player, pos: { x: z.lairs.forest.x, z: z.lairs.forest.z + 60 } } }, 2);
    expect(away.s.boss).toBeNull(); expect(away.s.enemies.filter(e => e.camp === 0)).toHaveLength(0);
    const t = r.s, lvl = t.level; t.enemies = [{ ...boss, pos: { x: t.player.pos.x, z: t.player.pos.z - 1.6 }, state: 'chase', hp: 1 }];
    r = run(t, secs(5), { strike: true });
    expect(r.events.some(e => e.type === 'bossDown')).toBe(true);
    expect(r.events.some(e => e.type === 'questReady')).toBe(true);
    expect(r.events.filter(e => e.type === 'drop')).toHaveLength(0); // nothing of his own: the quest's reward comes from its giver
    expect(r.s.boss).toBeNull();
    expect(r.s.phase).toBe('fight');
    const h = talkTo(structuredClone(r.s), 0), done = h.events.find(e => e.type === 'questDone');
    expect([0, 1, 2, 3, 4, 5, 6].map(k => Math.round(q.xp * mobScale(questLevel(1)).xp * xpFor(questLevel(1), lvl + k, true)))).toContain(done && done.type === 'questDone' && done.xp);
    expect(h.s.givers[0].quest).not.toBe(q.id);
    expect(run(r.s, 30, { move: { x: 1, z: 0 } }).s.player.pos).not.toEqual(r.s.player.pos);
  });

  it('every new game lays out a different map; the same seed gives the same one', () => {
    const a = zone(101), b = zone(202), a2 = zone(101);
    expect(a.camps.map(c => [Math.round(c.x), Math.round(c.z)])).not.toEqual(b.camps.map(c => [Math.round(c.x), Math.round(c.z)]));
    expect(a2.camps).toEqual(a.camps);
    for (const z of [a, b]) {
      expect(z.camps.length).toBeGreaterThanOrEqual(10);
      for (const c of z.camps) if (!c.cave) { expect(Math.abs(c.x)).toBeLessThan(WORLD.hw - 7); expect(Math.abs(c.z)).toBeLessThan(WORLD.hh - 7); expect(dungeonAt(z, c)).toBeUndefined(); }
      // The areas are somewhere new each run.
      expect(a.dungeons.map(d => d.box)).not.toEqual(b.dungeons.map(d => d.box));
      expect(inTown(z.town, z.start)).toBe(true);
    }
  });
});


describe('rage', () => {
  it('your swings give rage, and so does being hit; it never drains', () => {
    const s = sure(at(2, ['brute', 0, -1.6])); s.enemies[0].hp = 9999; s.enemies[0].cd = 99;
    expect(run(s, secs(0.4), k => ({ strike: k === 0 })).s.player.rage).toBeCloseTo(RAGE.swing * AUTO.shield.speed);
    const h = at(2, ['goblin', 0, -1.2]); h.fx = { dodge: -1, parry: -1, block: -1 }; h.enemies[0].cd = 0; h.enemies[0].token = true;
    const hr = run(h, secs(1.5));
    expect(hr.s.player.hp).toBeLessThan(100);
    expect(hr.s.player.rage).toBeGreaterThanOrEqual(RAGE.taken * (100 - hr.s.player.hp) / 100 - 0.01); // (and he hits back, which gives more)
    const k = arena(); k.player.rage = 50;
    expect(run(k, secs(60)).s.player.rage).toBe(50);
  });

  it('Battle Fury adds damage only at half rage or more', () => {
    const s = arena(); s.fx = talentFx({ battleFury: 3 });
    s.player.rage = 49; const low = mods(s).out;
    s.player.rage = 50; expect(mods(s).out).toBeCloseTo(low * 1.15);
  });
});

describe('talents', () => {
  it('a point every level up (the first at level 2); rows of three, each opening after 5 points per row above (so a row opens all at once); some talents need every rank of one above', () => {
    expect(TALENTS.every(x => TALENTS.filter(y => y.tier === x.tier).length === 3)).toBe(true);
    expect(TALENTS.every(x => !x.level)).toBe(true); // (nothing on a row waits for a level of its own)
    expect(canLearn({}, 1, 'cruelty')).toBe(false); // no point at level 1
    expect(canLearn({}, 2, 'cruelty')).toBe(true); // the first at level 2
    expect(canLearn({ cruelty: 4 }, 6, 'flurry')).toBe(false); // row 2 needs 5 points above
    expect(canLearn({ cruelty: 2, toughness: 3 }, 7, 'flurry')).toBe(true); // (any of the rows above count)
    expect(talent('cleave')!.max).toBe(3);
    // Impale needs every rank of Cruelty.
    const base = { toughness: 5, flurry: 5, cleave: 3, bloodCraze: 2 };
    expect(canLearn({ ...base, cruelty: 4 }, 22, 'impale')).toBe(false);
    expect(canLearn({ ...base, cruelty: 5 }, 22, 'impale')).toBe(true);
    expect(canLearn({ cruelty: 5 }, 10, 'cruelty')).toBe(false);
    expect(validTalents({ cruelty: 2, whirlwind: 1 }, 9)).toEqual({ cruelty: 2 }); // (talents that went are given back)
  });

  it('there are more ranks than points, so the tree is a choice', () => {
    expect(TALENTS.reduce((a, t) => a + t.max, 0)).toBeGreaterThan(30);
  });

  it('talents do what they say', () => {
    const fx = talentFx({ toughness: 5, cruelty: 3 });
    expect(fx.hp).toBe(40); expect(fx.crit).toBeCloseTo(0.06);
    const s = newGame(1, 7, { level: 6, xp: 0, talents: { toughness: 5 } });
    expect(s.player.maxHp).toBe(100 + 40 + 20);
  });

  it('Shockwave: Charge stuns everything near where you land', () => {
    const s = sure(at(4, ['brute', 0, -6], ['minion', 2.2, -6.5])); s.fx = { ...s.fx, ...talentFx({ shockwave: 1 }) };
    s.enemies[1].cd = 99;
    const r = run(s, secs(0.6), press('charge'));
    expect(r.events.some(e => e.type === 'shock')).toBe(true);
    expect(r.s.enemies[1].state).toBe('stunned');
  });

  it('Sweeping Strikes: Overpower hits everything around you', () => {
    const s = sure(at(14, ['minion', 0, -1.6], ['minion', 0, 1.6])); s.fx = { ...s.fx, ...talentFx({ sweep: 1 }) };
    s.enemies.forEach(e => { e.hp = 999; e.cd = 99; });
    s.player.overpowerT = 1; s.player.rage = 50;
    const r = run(s, secs(0.5), press('overpower'));
    expect(r.events.filter(e => e.type === 'hit' && e.kind === 'overpower')).toHaveLength(2);
  });
});

describe('the guide at an area\'s mouth', () => {
  it('heading in for something inside, it points on in, never back out to the trail', () => {
    let bad = 0, n = 0;
    for (const seed of [7, 11, 23, 42, 99]) {
      const z = zone(seed);
      for (const d of z.dungeons) for (const m of d.mouths) for (const back of [-3, -1, 1, 3, 5]) {
        const p = { x: m.at.x + m.dir.x * back, z: m.at.z + m.dir.z * back };
        if (!standable(z, p)) continue;
        const r = route(z, p, [z.lairs[d.kind]]);
        if (!r) continue;
        const a = along(p, r.way, 12); n++;
        if ((a.x - p.x) * m.dir.x + (a.z - p.z) * m.dir.z < 0) bad++;
      }
    }
    expect(n).toBeGreaterThan(100); expect(bad).toBe(0);
  });
});

describe('fighting styles and weapon types', () => {
  const weapon = (kind: 'one' | 'two', w: 'sword' | 'axe' | 'mace' | 'spear', id = 1): Item => ({ id, kind, name: 'x', level: 1, weapon: w, damage: ratingFor(1), suffixes: [], stats: {} });

  it('two-handed and dual wield deal more and take more than weapon and shield', () => {
    const s = arena(); s.level = 18; s.kit = kitOf({ two: { id: 1, kind: 'two', name: 'x', level: 1, weapon: 'sword', damage: 10, suffixes: [], stats: {} }, off: { id: 2, kind: 'one', name: 'y', level: 1, weapon: 'sword', damage: 10, suffixes: [], stats: {} } });
    const at = (st: 'shield' | 'two' | 'dual') => { setStyle(s, st); const m = mods(s); return { out: m.out, taken: m.taken, parry: m.parry, block: m.blockChance }; };
    const sh = at('shield');
    for (const st of ['two', 'dual'] as const) {
      const x = at(st);
      expect(x.out, st).toBeGreaterThan(sh.out); expect(x.taken, st).toBeGreaterThan(sh.taken);
      expect(x.parry, st).toBeLessThan(sh.parry); expect(x.block, st).toBe(0);
    }
  });

  it('every style and weapon deals the same auto-attack damage over time', () => {
    const base = AUTO.shield.damage / AUTO.shield.speed;
    for (const style of ['shield', 'two', 'dual'] as const) for (const w of ['sword', 'axe', 'mace', 'spear'] as const) {
      const a = AUTO[style], wt = WEAPON_TYPES[w];
      const dps = a.damage * wt.speed / (a.speed * wt.speed) + (a.off ? a.off / a.speed : 0);
      expect(dps / base, `${style} ${w}`).toBeGreaterThan(0.98); expect(dps / base, `${style} ${w}`).toBeLessThan(1.02);
    }
  });

  it('the style button switches to the next style you have the weapons and the level for', () => {
    const s = arena(); s.kit = kitOf({ two: weapon('two', 'axe'), off: weapon('one', 'mace', 2) });
    expect(run(s, 2, k => ({ swap: k === 0 })).s.style).toBe('shield'); // (level 1: neither yet)
    s.level = STYLE_LEVEL.two;
    let r = run(s, 2, k => ({ swap: k === 0 }));
    expect(r.s.style).toBe('two'); expect(r.events.some(e => e.type === 'swapStyle')).toBe(true);
    r = run(r.s, 2, k => ({ swap: k === 0 })); expect(r.s.style).toBe('shield'); // (dual wield waits for level 18)
    r.s.level = STYLE_LEVEL.dual;
    r = run(r.s, 2, k => ({ swap: k === 0 })); r = run(r.s, 2, k => ({ swap: k === 0 })); expect(r.s.style).toBe('dual');
    expect(mods(r.s).offTime).toBeGreaterThan(0);
  });

  it('dual wield swings the off hand too, for half', () => {
    const s = at(18, ['brute', 0, -1.6]); s.kit = kitOf({ off: weapon('one', 'sword') }); setStyle(s, 'dual'); sure(s); s.enemies[0].hp = 99999; s.enemies[0].cd = 99;
    const r = run(s, secs(4), k => ({ strike: k === 0 }));
    expect(r.events.filter(e => e.type === 'swing' && e.hand === 'off').length).toBeGreaterThan(1);
  });

  it('two-handed swings catch a second enemy in reach for half; a spear reaches further', () => {
    const s = at(10, ['goblin', 0, -1.3], ['goblin', 0.9, -1.1]); s.kit = kitOf({ two: weapon('two', 'sword') }); setStyle(s, 'two'); sure(s); s.enemies.forEach(e => { e.hp = 999; e.cd = 99; }); // (sure after the style: it sets the effects afresh)
    expect(run(s, secs(0.4), k => ({ strike: k === 0 })).events.filter(e => e.type === 'hit')).toHaveLength(2);
    expect(mods((() => { const t = at(10); t.kit = kitOf({ two: weapon('two', 'spear') }); setStyle(t, 'two'); return t; })()).reach).toBeGreaterThan(mods(arena()).reach);
  });
});

describe('gear', () => {
  it('no two-handed weapons drop before level 10, when you can use them', () => {
    let seed = 5, two = 0;
    for (let k = 0; k < 400; k++) { let it; [it, seed] = rollItem(seed, 2, k, 'green', 9); if (it.kind === 'two') two++; }
    expect(two).toBe(0);
    for (let k = 0; k < 400; k++) { let it; [it, seed] = rollItem(seed, 2, k, 'green', 10); if (it.kind === 'two') two++; }
    expect(two).toBeGreaterThan(0);
  });

  it('greens: within the run level\'s six item levels, stats from the suffix, weapons with more', () => {
    let seed = 5;
    for (let k = 0; k < 200; k++) {
      const run = 1 + (k % 5);
      let it; [it, seed] = rollItem(seed, run, k);
      expect(it.level).toBeGreaterThanOrEqual(RUN.level(run));
      expect(it.level).toBeLessThan(RUN.level(run) + 6);
      expect(Object.keys(it.stats).length).toBeGreaterThan(0);
      expect(it.name).toMatch(/ of /);
      const archers = it.material === 'leather' || it.kind === 'quiver' || ['bow', 'crossbow'].includes(it.weapon ?? '');
      expect(it.name.startsWith((archers ? LEATHER_BRACKETS : BRACKETS)[bracketOf(it.level)])).toBe(true); // its class, by item level (every five)
      expect(it.suffixes).toHaveLength(1);
      if (it.kind === 'one' || it.kind === 'two' || it.kind === 'ranged') { expect(it.weapon).toBeDefined(); expect(it.damage).toBe(ratingFor(it.level)); }
      else if (it.kind !== 'quiver') expect(it.armour).toBe(armourFor(it.kind, it.level, it.material)); // (a quiver: its stats alone)
      if (it.kind === 'one') expect(it.weapon).not.toBe('spear'); // (spears are two-handed only)
    }
  });

  it('blues: two different suffixes, a name of their own, more points than a green', () => {
    let seed = 9; const names = new Set<string>();
    for (let k = 0; k < 120; k++) {
      let b, g; [b, seed] = rollItem(seed, 2, k, 'blue'); const s2 = seed; [g] = rollItem(s2, 2, k);
      expect(b.rarity).toBe('blue'); expect(b.name).not.toMatch(/ of /);
      expect(b.suffixes).toHaveLength(2); expect(b.suffixes[0]).not.toBe(b.suffixes[1]);
      names.add(b.name);
      const pts = (it: typeof b) => Object.values(it.stats).reduce((a, x) => a + x, 0);
      if (g.kind === b.kind && g.level === b.level) expect(pts(b)).toBeGreaterThan(pts(g));
    }
    expect(names.size).toBeGreaterThan(40);
  });

  it('a quest\'s reward is a blue about one time in ten', () => {
    let blues = 0, n = 0;
    const base = newGame(1);
    for (let seed = 1; seed <= 300; seed++) {
      const s = structuredClone(base); s.seed = seed; s.givers[0] = { quest: 'ears', have: 6, status: 'done' };
      const r = talkTo(s, 0);
      const drops = r.events.filter(e => e.type === 'drop');
      if (!drops.length) continue;
      n++; expect(drops).toHaveLength(LOOT.quest);
      if (drops.some(e => e.type === 'drop' && e.item.rarity === 'blue')) blues++;
    }
    expect(n).toBeGreaterThan(250);
    expect(blues / n).toBeGreaterThan(0.05); expect(blues / n).toBeLessThan(0.16);
    const s = arena(['chieftain', 0, -1.8]); s.enemies[0].hp = 1; // (not the quest's: just a strong mob)
    expect(run(s, secs(0.5), { strike: true }).events.some(e => e.type === 'drop')).toBe(false);
  });

  it('stats turn into effects; armour cuts hits; only the style in use counts its weapons', () => {
    const helm: Item = { id: 1, kind: 'head', name: 'Recruit\'s Helm of the Bear', level: 3, armour: 60, suffixes: ['of the Bear'], stats: { str: 2, sta: 3 } };
    const fx = itemFx(helm);
    expect(fx.hp).toBe(6); expect(fx.damage).toBeCloseTo(0.02); expect(fx.armour).toBe(60);
    const axe: Item = { id: 2, kind: 'two', name: 'Iron Greataxe of the Bull', level: 8, weapon: 'axe', damage: ratingFor(8), suffixes: ['of Strength'], stats: { str: 5 } };
    const kit = kitOf({ head: helm, two: axe });
    expect(Object.keys(kit.styles).sort()).toEqual(['shield', 'two']);
    const s = arena(['goblin', 0, -1.3]); s.kit = kit;
    setStyle(s, 'two'); expect(s.fx.damage).toBeCloseTo(0.07);
    setStyle(s, 'shield'); expect(s.fx.damage).toBeCloseTo(0.02); expect(s.fx.armour).toBe(60);
    // Armour (60, a lot for level 1) against a same-level hit: about a third off.
    s.fx = { ...s.fx, dodge: -1, parry: -1, block: -1 };
    const e = s.enemies[0]; e.state = 'windup'; e.t = 0.05;
    const before = s.player.hp, hurt = before - run(s, 10).s.player.hp;
    const gd = ENEMIES.goblin.damage * mobScale(1).damage;
    expect(hurt).toBeLessThan(gd * 0.8); expect(hurt).toBeGreaterThan(gd * 0.5);
  });

  it('every suffix gives one attribute or two different ones', () => {
    for (const s of SUFFIXES) { expect(s.stats.length).toBeGreaterThan(0); expect(new Set(s.stats).size).toBe(s.stats.length); }
  });

  it('camp mobs waiting for you pace about their spot, never far from it', () => {
    let s = arena(['goblin', 0, -22], ['wolf', 3, -23]);
    for (const e of s.enemies) e.state = 'idle';
    s = run(s, 1).s; for (const e of s.enemies) { e.home = { ...e.pos }; e.wander = undefined; } // (settled: out of any scenery they were put in)
    let far = 0, moved = false;
    for (let k = 0; k < 30; k++) {
      s = run(s, 60).s;
      for (const e of s.enemies) {
        expect(e.state).toBe('idle');
        const d = Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z);
        far = Math.max(far, d); if (d > 0.3) moved = true;
      }
    }
    expect(moved).toBe(true);
    expect(far).toBeLessThanOrEqual(WANDER.radius + 0.6); // (a little give: bodies push each other apart)
  });
  it('cleared camps sometimes drop a green; walking over it picks it up', () => {
    let drops = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = arena(['goblin', 0, -1.2]); s.seed = seed;
      s.camps[CI].status = 'awake';
      const r = kill(s);
      const d = r.events.find(e => e.type === 'drop');
      if (!d || d.type !== 'drop') continue;
      drops++;
      const t = r.s; t.player.pos = { ...d.pos };
      const p = run(t, 2); // (it may already have been picked up: it lands right by the warrior)
      expect([...r.events, ...p.events].filter(e => e.type === 'pickup')).toHaveLength(1);
      expect(p.s.found).toHaveLength(1);
    }
    expect(drops).toBeGreaterThan(200 * LOOT.campChance * 0.5);
    expect(drops).toBeLessThan(200 * LOOT.campChance * 1.6);
  }, 20000);
});

describe('shrines', () => {
  it('walking up to one starts its buff (no button), once; it lasts a number of kills, not a time', () => {
    const s = newGame(1), sh = zone(7).shrines.find(x => x.id === s.shrines[0].id)!;
    s.player.pos = { x: sh.x + 1.5, z: sh.z };
    let r = run(s, 2);
    expect(r.events.some(e => e.type === 'shrine')).toBe(true);
    expect(r.s.buff?.kind).toBe(s.shrines[0].kind);
    r.s.enemies = []; r.s.camps.forEach(c => { c.status = 'cleared'; c.timer = 999; });
    r = run(r.s, secs(60));
    expect(r.s.buff?.kills).toBe(SHRINE.kills); // no timer: it waits for kills
    expect(r.events.some(e => e.type === 'shrine')).toBe(false);
    r.s.buff!.kills = 1;
    r.s.enemies = arena(['goblin', 0, -1.2]).enemies.map(e => ({ ...e, pos: { x: r.s.player.pos.x, z: r.s.player.pos.z - 1.2 } }));
    r = kill(r.s);
    expect(r.s.buff).toBeNull();
    expect(r.events.some(e => e.type === 'buffEnd')).toBe(true);
  });

  it('Power doubles damage, Warding halves damage taken, Storms zaps nearby enemies', () => {
    const s = sure(arena(['minion', 0, -1.4])); s.enemies[0].hp = 999;
    const dmg = (t: State) => (run(t, secs(0.4), k => ({ strike: k === 0 })).events.find(e => e.type === 'hit') as { damage: number }).damage;
    const base = dmg(structuredClone(s));
    s.buff = { kind: 'power', kills: 10 };
    expect(Math.abs(dmg(s) - base * 2)).toBeLessThanOrEqual(1); // (each rounded)
    const w = arena(['brute', 0, -1.6]); w.fx = { dodge: -1, parry: -1, block: -1 }; w.enemies[0].cd = 0; w.enemies[0].token = true; w.buff = { kind: 'warding', kills: 10 };
    expect(100 - run(w, secs(2.5)).s.player.hp).toBe(Math.round(ENEMIES.brute.damage * mobScale(1).damage / 2));
    const z = arena(['goblin', 3, -3], ['goblin', -3, -3]); z.buff = { kind: 'storm', kills: 10 };
    const zr = run(z, secs(1));
    expect(zr.events.filter(e => e.type === 'zap').length).toBeGreaterThan(0);
    expect(zr.events.some(e => e.type === 'hit' && e.kind === 'zap')).toBe(true);
  });

  it('every map has four, one of each kind, on open ground', () => {
    for (const seed of [7, 101, 202]) {
      const z = zone(seed);
      expect(new Set(z.shrines.map(s => s.kind)).size).toBe(4);
    }
  });
});

describe('caves', () => {
  it("the crypt's skeletons lie on the floor (out of reach) until you come close, then all get up", () => {
    const seed = 7, z = zone(seed), crypt = z.dungeons[1];
    const camp = z.camps.find(k => k.cave && dungeonAt(z, k) === crypt)!;
    const s = newGame(seed, seed);
    // Somewhere open, near enough to wake the camp but not to stir it.
    const spot = [...crypt.open].map(k => k.split(',').map(Number)).map(([cx, cz]) => ({ x: (cx + 0.5) * 4, z: (cz + 0.5) * 4 }))
      .find(p => { const d = Math.hypot(p.x - camp.x, p.z - camp.z); return d > AWAKEN.range + 5 && d < CAMP.wake - 2; })!;
    s.player.pos = spot;
    s.enemies = [];
    let r = run(s, 2);
    const mine = r.s.enemies.filter(e => e.camp === camp.id);
    expect(mine.length).toBe(camp.enemies.length);
    expect(mine.every(e => e.state === 'lying')).toBe(true);
    expect(r.events.some(e => e.type === 'awaken')).toBe(false);
    // Walk up: they all start to get up, and stand ready once the awakening is done.
    r.s.player.pos = { x: camp.x, z: camp.z + AWAKEN.range - 1 };
    r = run(r.s, 2);
    expect(r.events.filter(e => e.type === 'awaken')).toHaveLength(camp.enemies.length);
    expect(r.s.enemies.filter(e => e.camp === camp.id).every(e => e.state === 'spawn')).toBe(true);
    r = run(r.s, secs(AWAKEN.time + AWAKEN.stagger + 0.2));
    expect(r.s.enemies.filter(e => e.camp === camp.id).every(e => e.state !== 'lying' && e.state !== 'spawn')).toBe(true);
  });

  it('every map has a cave (rats, spiders, bats and a goblin mine), a crypt and a swamp: two mouths each in the forest, rooms joined by tunnels, four to eight camps inside', () => {
    for (const seed of [7, 101, 202, 303]) {
      const z = zone(seed);
      expect(z.dungeons.map(d => d.kind)).toEqual(['cave', 'crypt', 'swamp', 'desert', 'snow']);
      for (const c of z.dungeons) {
        expect(inCave(c.entrance)).toBe(false); expect(inCave(c.exit)).toBe(false);
        expect(Math.hypot(c.exit.x - c.entrance.x, c.exit.z - c.entrance.z)).toBeGreaterThan(20); // two ways in, apart
        const inside = z.camps.filter(k => k.cave && dungeonAt(z, k) === c);
        expect(inside.length).toBeGreaterThanOrEqual(z.startIn === c.kind ? 2 : 4); expect(inside.length).toBeLessThanOrEqual(8); // (a camp to a room, two in the big ones; none in the room beside you where you start)
        // Everything inside is reachable from where you arrive.
        const key = (p: { x: number; z: number }) => `${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`;
        const seen = new Set([key(c.start)]), todo = [key(c.start)];
        while (todo.length) {
          const [x, y] = todo.pop()!.split(',').map(Number);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + dx},${y + dy}`; if (c.open.has(k) && !seen.has(k)) { seen.add(k); todo.push(k); } }
        }
        expect(seen.has(key(c.end))).toBe(true);
        for (const k of inside) expect(seen.has(key(k))).toBe(true);
        if (c.kind === 'desert' || c.kind === 'snow') expect(c.torches).toHaveLength(0); // (light enough without)
        else expect(c.torches.length).toBeGreaterThan(c.kind === 'swamp' ? 2 : 5);
        const mobs = c.kind === 'cave' ? ['goblin', 'hobgoblin', 'rat', 'spider', 'bat'] : c.kind === 'swamp' ? ['wasp', 'snake', 'frog'] : c.kind === 'desert' ? ['bandit', 'prickling', 'thornhulk'] : c.kind === 'snow' ? ['snowling', 'icewolf', 'raider', 'yeti'] : ['minion', 'archer', 'skelmage', 'brute', 'zombie'];
        if (c.kind === 'swamp') { expect(c.water.size).toBeGreaterThan(5); for (const k of c.water) expect(c.open.has(k)).toBe(true); } // (water only on open ground: you can wade it)
        expect(inside.flatMap(k => k.enemies).every(e => mobs.includes(e)), c.kind).toBe(true);
      }
      expect(z.camps.filter(k => !k.cave).flatMap(k => k.enemies).every(e => ['goblin', 'wolf', 'hobgoblin', 'woodbandit', 'ogre'].includes(e))).toBe(true);
      // The four mouths are apart from each other.
      const mouths = z.dungeons.flatMap(d => [d.entrance, d.exit]);
      for (let i = 0; i < mouths.length; i++) for (let j = i + 1; j < mouths.length; j++) expect(Math.hypot(mouths[i].x - mouths[j].x, mouths[i].z - mouths[j].z)).toBeGreaterThan(15);
    }
  });

  it('you walk from the forest into an area along its passage, and back out (its name comes up each way)', () => {
    const s = newGame(1); s.shrines.forEach(sh => { sh.used = true; });
    const c = zone(7).cave, { at, dir } = c.mouths[0];
    s.player.pos = { x: at.x - dir.x * 8, z: at.z - dir.z * 8 };
    let r = run(s, secs(4), { move: { x: dir.x, z: dir.z } });
    expect(r.events.some(e => e.type === 'cave' && e.enter && e.name === c.name)).toBe(true);
    expect(inCave(r.s.player.pos)).toBe(true);
    r = run(r.s, secs(5), { move: { x: -dir.x, z: -dir.z } });
    expect(r.events.some(e => e.type === 'cave' && !e.enter)).toBe(true);
    expect(inCave(r.s.player.pos)).toBe(false);
  });

  it('the rock is solid: you can\'t walk out of the cave\'s open cells', () => {
    const s = newGame(1), c = zone(7).cave;
    s.player.pos = { ...c.start };
    const r = run(s, secs(4), { move: { x: 1, z: 0 } });
    const p = r.s.player.pos;
    expect(c.open.has(`${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`)).toBe(true);
  });

  it('each area\'s boss waits in its far room with two of its toughest; nothing follows you out through the mouth', () => {
    const z = zone(7);
    for (const d of z.dungeons) {
      const q = QUESTS.find(x => x.kind === 'boss' && x.ground === d.kind)!;
      const s = take(newGame(1, 7), q.id); s.shrines.forEach(sh => { sh.used = true; });
      s.camps.forEach(c => { c.status = 'cleared'; c.timer = 999; });
      s.player.pos = { ...z.lairs[d.kind] };
      const r = run(s, 2);
      const boss = r.s.enemies.find(e => e.id === r.s.boss)!;
      expect(boss.type).toBe(BOSSES[d.kind].boss);
      expect(dungeonAt(z, boss.pos)?.kind).toBe(d.kind);
      expect(r.s.enemies.filter(e => e.type === BOSSES[d.kind].escort && e.camp === 0)).toHaveLength(2);
    }
    const s = take(newGame(1, 7), 'bossCave'); s.shrines.forEach(sh => { sh.used = true; });
    s.camps.forEach(c => { c.status = 'cleared'; c.timer = 999; });
    s.player.pos = { ...z.lairs.cave };
    const r = run(s, secs(2));
    r.s.enemies.forEach(e => { if (e.camp === 0) e.state = 'chase'; });
    r.s.player.pos = { x: z.cave.entrance.x, z: z.cave.entrance.z + 4 }; // (as if just come out of the mouth)
    const out = run(r.s, secs(2));
    expect(inCave(out.s.player.pos)).toBe(false);
    for (const e of out.s.enemies) expect(inCave(e.pos)).toBe(true);
  });
});

describe('levelling pace', () => {
  it('the first levels come quickly; then a grind: about a pair and a half of quests a level up to level 11, more after', () => {
    expect(xpToNext(1)).toBeLessThanOrEqual(8 * 4 * XP.goblin); // (a few camps of goblins to level 2)
    // A pair of quests at the run level meant for you (one of each kind): their XP, the Chieftain and the kills they take
    // (about need / chance of each quest's mobs, plus as many others on the way), at that run level's XP.
    const collect = QUESTS[1], chief = QUESTS.find(q => q.id === 'chiefGoblins')!;
    const pairXp = (level: number) => {
      const n = Math.min(RUN.max, Math.floor((level - 1) / 6) + 1), kills = 2 * (collect.need / collect.chance + chief.need);
      return (collect.xp + chief.xp + XP.chieftain + kills * XP.goblin) * runScale(n).xp;
    };
    const runs = (level: number) => xpToNext(level) / pairXp(level);
    for (let l = 6; l <= 11; l++) { expect(runs(l), `level ${l}`).toBeGreaterThan(1.1); expect(runs(l), `level ${l}`).toBeLessThan(2.4); }
    expect(runs(12)).toBeGreaterThan(runs(11) * 0.95);
    expect(runs(20)).toBeGreaterThan(runs(11) * 1.4);
    expect(runs(28)).toBeGreaterThan(runs(20));
  });

  it('kills give little XP: the quest is most of a run', () => {
    const q = QUESTS[1], kills = 2 * q.need / q.chance;
    expect(kills * XP.goblin).toBeLessThan(q.xp / 2);
  });

  it('every map\'s first quests are ones it has the mobs for, and the guide arrow always points to the nearest of their mobs', () => {
    for (const seed of [7, 101, 202, 303]) {
      const s = newGame(seed, seed), z = zone(seed);
      for (const g of s.givers) {
        const q = QUESTS.find(x => x.id === g.quest)!;
        expect(z.camps.flatMap(c => c.enemies).filter(e => q.from.includes(e)).length).toBeGreaterThanOrEqual(q.need / q.chance * QUEST.supply);
      }
      expect(objective(s)).not.toBeNull(); // (shown from the start, to find them)
      expect(objective(take(s, s.givers[0].quest))).not.toBeNull();
    }
    const s = take(arena(['goblin', 0, -1.4]), 'ears');
    s.enemies[0].hp = 999; s.enemies[0].maxHp = 999; s.enemies[0].cd = 99;
    let r = run(s, secs(0.3), { strike: true });
    expect(objective(r.s)!.target).toEqual(r.s.enemies[0].pos); // fighting one: it still points to it (the screen hides it when it's in view)
  });

  it('mob levels, as in WoW: the gap to yours colours its level and changes the fight both ways (and the XP)', () => {
    expect(con(1, 11)).toBe('grey'); expect(con(2, 11)).toBe('green'); expect(con(8, 11)).toBe('green');
    expect(con(9, 11)).toBe('white'); expect(con(13, 11)).toBe('white'); expect(con(14, 11)).toBe('red');
    expect(con(20, 11)).toBe('red'); expect(con(21, 11)).toBe('skull');
    expect(dealtBy(10, 10)).toBe(1); expect(takenFrom(10, 10)).toBe(1);
    expect(dealtBy(5, 10)).toBeGreaterThan(1.7); expect(takenFrom(5, 10)).toBeLessThan(0.6); // green: easy
    expect(dealtBy(15, 10)).toBeLessThan(0.6); expect(takenFrom(15, 10)).toBeGreaterThan(1.7); // red: hard
    expect(dealtBy(25, 10)).toBe(MOB.dealt[0]); expect(takenFrom(25, 10)).toBe(MOB.taken[1]); // skull: no chance
    const at = (level: number, mob: number) => {
      const s = newGame(1, 7, { level, xp: 0, runLevel: 1 }); s.shrines.forEach(sh => { sh.used = true; });
      const p = s.player.pos; s.enemies = [{ id: 900, type: 'brute', level: mob, camp: 0, home: { ...p }, pos: { x: p.x, z: p.z - 1.6 }, knock: { x: 0, z: 0 }, facing: 0, hp: 1, maxHp: 130, state: 'chase', t: 0, cd: 99, token: false, orbit: 1, slow: 0, bleed: 0, bleedT: 0, bleedDmg: 0, sunderT: 0 }];
      return run(s, secs(6), { strike: true }).s.xpRun;
    };
    expect(at(5, 5)).toBe(Math.round(XP.brute * mobScale(5).xp));
    expect(at(5, 8)).toBeGreaterThan(at(5, 5)); // higher: more
    expect(at(10, 5)).toBeLessThan(Math.round(XP.brute * mobScale(5).xp)); // lower: less
    expect(at(15, 5)).toBe(0); // grey: none
    // Farming a lower run's quests isn't worth it: a quest two run levels down (grey) gives a twentieth, one run level
    // down (green) well under half.
    expect(xpFor(questLevel(1), 14, true)).toBe(MOB.greyQuest);
    expect(xpFor(questLevel(2), 14 + 1, true)).toBeLessThan(0.5);
  });

  it('a fight is the same at the level meant for each run level, and lower runs fall fast', () => {
    // Hits for a goblin of a camp's level at the start of a run level, by a character of `me` level (combo damage).
    const hits = (me: number, run: number) => {
      // (with a weapon of his level: an older one falls behind)
      const s = newGame(1, 7, { level: me, xp: 0, runLevel: run, kit: kitOf({ main: { id: 1, kind: 'one', name: 'x', level: me, weapon: 'sword', damage: ratingFor(me), suffixes: [], stats: {} } }) }), lv = campLevel(run, 0);
      return ENEMIES.goblin.hp * mobScale(lv).hp / (mods(s).out * dealtBy(lv, me) * 12);
    };
    for (const n of [2, 3, 4, 5]) expect(hits(RUN.level(n), n)).toBeCloseTo(hits(RUN.level(2), 2), 0);
    expect(hits(1, 1)).toBeLessThan(hits(RUN.level(2), 2) * 0.8); // (Run I is gentler, to learn on)
    expect(hits(13, 1)).toBeLessThan(hits(1, 1) / 4); // two run levels down: a few hits at most
  });

});

describe('run levels', () => {
  it('each is much harder, gives more XP and opens only after real progress', () => {
    const a = newGame(1, 7, { level: 1, xp: 0, runLevel: 1 }), b = newGame(1, 7, { level: 1, xp: 0, runLevel: 2 });
    for (const c of [a, b]) { c.camps[0].status = 'dormant'; c.player.pos = { x: zone(7).camps[0].x, z: zone(7).camps[0].z + 10 }; }
    const ea = run(a, 2).s.enemies[0], eb = run(b, 2).s.enemies[0];
    expect(eb.maxHp).toBeGreaterThan(ea.maxHp * RUN.hp * 0.9);
    expect(runOpen(2, 6)).toBe(true); expect(runOpen(3, 12)).toBe(true); // (at the run level's lowest level)
    expect(runOpen(2, 5)).toBe(false); // character level too low
    expect(runOpen(5, 24)).toBe(true); expect(runOpen(5, 23)).toBe(false);
    expect(runOpen(1, 1)).toBe(true); expect(runOpen(6, 30)).toBe(false);
  });
});

describe('shots', () => {
  const incoming = (s: State, distance: number) => {
    s.shots.push({ id: 99, kind: 'bolt', mine: false, owner: 1, pos: { x: O.x, z: O.z - distance }, vel: { x: 0, z: 13 }, damage: 8, life: 3, pierce: 0, hit: [] });
    return s;
  };

  it('an arrow that reaches you hurts (unless you dodge it, or block it with a shield: it can\'t be parried)', () => {
    for (let seed = 1; seed < 20; seed++) {
      const s = incoming(arena(['archer', 0, -9]), 3); s.seed = seed; s.fx = { dodge: -1, parry: 2, block: -1 };
      expect(run(s, secs(0.4)).s.player.hp).toBe(100 - 8);
    }
    const blocked = Array.from({ length: 20 }, (_, k) => { const b = incoming(arena(['archer', 0, -9]), 3); b.seed = Math.imul(k + 1, 0x9e3779b9); b.fx = { dodge: -1, parry: -1, block: 2 }; return run(b, secs(0.4)); })
      .filter(r => r.events.some(e => e.type === 'blocked'));
    expect(blocked.length).toBeGreaterThan(3);
    expect(blocked[0].s.player.hp).toBe(100 - Math.round(8 * (1 - DEFENCE.blockReduce)));
  });

  it('archers keep their distance and shoot', () => {
    const s = arena(['archer', 0, -3]);
    s.enemies[0].cd = 0;
    const r = run(s, secs(2.5));
    const a = r.s.enemies[0];
    expect(Math.hypot(a.pos.x - r.s.player.pos.x, a.pos.z - r.s.player.pos.z)).toBeGreaterThan(4);
    expect(r.events.some(e => e.type === 'shot' && e.kind === 'bolt')).toBe(true);
  });

});

describe('saving a run', () => {
  it('the state survives JSON (as the run save stores it): a reloaded run plays on exactly the same', () => {
    let s = newGame(5, 5);
    const input = (k: number): Partial<Input> => ({ move: { x: Math.sin(k / 50), z: -0.6 }, strike: k % 30 === 0, ability: k % 97 === 0 ? 'heroic' : null });
    s = run(s, secs(20), input).s; // walk north into a camp, fighting
    const copy = JSON.parse(JSON.stringify(s)) as State;
    expect(copy).toEqual(s);
    const a = run(s, secs(10), k => input(k + 1200)).s, b = run(copy, secs(10), k => input(k + 1200)).s;
    expect(JSON.stringify(b)).toEqual(JSON.stringify(a));
  });
});

describe('the ways into the areas', () => {
  it('walking up the trail into a mouth takes you in (both mouths of every area, on several maps)', () => {
    for (const ws of [7, 101, 202]) {
      const z = zone(ws);
      for (const d of z.dungeons) for (const { at, dir } of d.mouths) for (const off of [-1.2, 0, 1.2]) {
        const s = newGame(1, ws); s.enemies = []; s.camps.forEach(c => { c.status = 'cleared'; c.timer = 1e9; });
        s.player.pos = { x: at.x - dir.x * 9 + dir.z * off, z: at.z - dir.z * 9 + dir.x * off };
        const r = run(s, 300, { move: { x: dir.x, z: dir.z } });
        expect(dungeonAt(z, r.s.player.pos), `${ws} ${d.kind} ${at.x},${at.z} ${off}`).toBe(d);
      }
    }
  });
});

describe('quest rewards', () => {
  it('fly out from the giver as the quest is handed in, landing out of reach, and come to you by themselves a moment later', () => {
    const s = newGame(1); s.givers[0] = { quest: 'ears', have: 6, status: 'done' };
    const giver = { ...giverAt(s, 0) }, r = talkTo(s, 0);
    const drop = r.events.find(e => e.type === 'drop');
    expect(drop && drop.type === 'drop' && Math.hypot(drop.from.x - giver.x, drop.from.z - giver.z)).toBeLessThan(0.1);
    expect(drop && drop.type === 'drop' && Math.hypot(drop.pos.x - r.s.player.pos.x, drop.pos.z - r.s.player.pos.z)).toBeGreaterThan(LOOT.reach);
    // Never left behind: it's yours within a moment, wherever you are.
    const got = run(r.s, secs(LOOT.rewardAfter + 0.2));
    expect([...r.events, ...got.events].some(e => e.type === 'pickup')).toBe(true);
    expect(got.s.loot).toHaveLength(0);
  });
});

describe('finding the way', () => {
  it('routes follow the paths and the areas\' passages: every camp can be reached, and no leg cuts across an area\'s wall or a ridge', () => {
    for (const seed of [7, 101, 202, 303]) {
      const z = zone(seed);
      for (const c of z.camps) {
        const r = route(z, z.start, [{ x: c.x, z: c.z }]);
        expect(r, `${seed} camp ${c.id}`).not.toBeNull();
        let at = z.start;
        for (const p of r!.way) {
          // Each leg: sampled along, never inside an area it isn't walking through (on its open cells), never across a
          // ridge.
          for (let k = 1; k <= 20; k++) {
            const q = { x: at.x + (p.x - at.x) * k / 20, z: at.z + (p.z - at.z) * k / 20 }, dg = dungeonAt(z, q);
            if (dg) expect(dg.open.has(`${Math.floor(q.x / 4)},${Math.floor(q.z / 4)}`), `${seed} ${c.id} in ${dg.kind} at ${q.x},${q.z}`).toBe(true);
          }
          for (const rg of z.ridges) if (!rg.gap) for (let k = 1; k < rg.pts.length; k++) expect(crosses(at, p, rg.pts[k - 1], rg.pts[k]), `${seed} ${c.id} crosses a ridge`).toBe(false);
          at = p;
        }
      }
    }
  });
});
function crosses(a: { x: number; z: number }, b: { x: number; z: number }, c: { x: number; z: number }, d: { x: number; z: number }) {
  const o = (p: typeof a, q: typeof a, r: typeof a) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

describe('the Archer', () => {
  /** An Archer of `level` in the arena, with a bow of her level. */
  const archer = (level: number, ...placed: [EnemyType, number, number][]) => {
    const s = at(level, ...placed); s.cls = 'archer';
    s.kit = kitOf({ ranged: { id: 9, kind: 'ranged', name: 'bow', level, weapon: 'bow', damage: ratingFor(level), suffixes: [], stats: {} } }, 'archer');
    setStyle(s, 'shield'); s.fx = { ...s.fx, expertise: 1 }; return s; // (never dodged: the tests check what lands)
  };
  it('Auto Shot: by herself at an enemy fighting her anywhere in range, close up too, moving or not', () => {
    for (const z of [-1.4, -12]) {
      const s = archer(5, ['brute', 0, z]); s.enemies[0].hp = 99999;
      const { events } = run(s, secs(3), { move: { x: 1, z: 0 } });
      expect(events.filter(e => e.type === 'shoot').length, `at ${-z} m`).toBeGreaterThanOrEqual(1);
      expect(events.some(e => e.type === 'hit' && e.id === 1), `at ${-z} m`).toBe(true);
      expect(events.some(e => e.type === 'swing')).toBe(false); // (no melee: her auto attack is Auto Shot)
    }
  });
  it('knows only her own moves, by level (Concussive Shot first); Arcane Shot fires an instant arrow that hits hard', () => {
    expect(mods(archer(1)).knows('concussive')).toBe(true); expect(mods(archer(1)).knows('arcane')).toBe(false);
    const s = archer(2, ['brute', 0, -10]); s.enemies[0].hp = 99999; s.player.rage = 100;
    expect(mods(s).knows('arcane')).toBe(true); expect(mods(s).knows('heroic')).toBe(false);
    const r = run(s, secs(3), press('arcane')); // (on her next Auto Shot, paid then)
    expect(r.s.player.rage).toBeLessThan(100);
    expect(r.events.some(e => e.type === 'hit' && e.id === 1 && e.kind === 'heroic')).toBe(true);
  });
  it('Frost Trap waits at her feet till an enemy comes near, then slows all round it', () => {
    const s = archer(ABILITIES.trap.level, ['brute', 0, -9], ['goblin', 2, -10]); s.player.rage = 100;
    for (const e of s.enemies) { e.hp = 99999; e.state = 'stunned'; e.t = 0.5; }
    const r = run(s, 2, press('trap'));
    expect(r.s.trap).toBeTruthy();
    const after = run(r.s, secs(6));
    expect(after.events.some(e => e.type === 'trap')).toBe(true);
    expect(after.s.trap).toBeNull();
  });
  it('Concussive Shot, as Charge: gives Focus, slows its target, has a cooldown', () => {
    const s = archer(2, ['brute', 0, -8]); s.enemies[0].hp = 99999;
    const r = run(s, secs(0.6), press('concussive'));
    expect(r.s.player.rage).toBeGreaterThanOrEqual(-ABILITIES.concussive.rage);
    expect(r.s.enemies[0].slow).toBeGreaterThan(0);
    expect(r.s.player.chargeCd).toBeGreaterThan(0);
  });
  it('Piercing Shots (a passive from 10): an Auto Shot arrow carries on into the next enemy', () => {
    for (const [lv, want] of [[9, false], [10, true]] as const) {
      const s = archer(lv, ['brute', 0, -5], ['brute', 0, -9]); for (const e of s.enemies) { e.hp = 99999; e.maxHp = 99999; e.state = 'stunned'; e.t = 99; }
      s.player.auto = true; s.player.target = 1; s.fx = { ...s.fx, expertise: 1 }; for (const e of s.enemies) e.level = lv - 3;
      expect(run(s, secs(1.5)).events.some(e => e.type === 'hit' && e.id === 2), `level ${lv}`).toBe(want);
    }
  });
  it("Hunter's Mark (a passive from 8): Arcane Shot marks its target", () => {
    const s = archer(8, ['brute', 0, -8]); s.enemies[0].hp = 99999; s.player.rage = 100;
    expect(run(s, secs(3), press('arcane')).s.enemies[0].markT).toBeGreaterThan(0);
  });
  it('Kill Shot only at a target under 20% health', () => {
    const s = archer(18, ['brute', 0, -8]); s.player.rage = 100; s.enemies[0].hp = 99999; s.enemies[0].maxHp = 99999;
    expect(run(s, 2, press('killshot')).s.player.rage).toBe(100);
    const t = archer(18, ['brute', 0, -8]); t.player.rage = 100; t.enemies[0].hp = 100; t.enemies[0].maxHp = 1000;
    expect(run(t, 2, press('killshot')).s.player.rage).toBe(100 - ABILITIES.killshot.rage);
  });
  it('can only wear leather and use bows and crossbows (and a quiver from 16); the Knight not those', () => {
    const leather = { id: 1, kind: 'head', name: 'h', level: 1, material: 'leather', suffixes: [], stats: {} } as Item;
    const plate = { id: 2, kind: 'head', name: 'h', level: 1, suffixes: [], stats: {} } as Item;
    const xbow = { id: 3, kind: 'ranged', name: 'x', level: 1, weapon: 'crossbow', suffixes: [], stats: {} } as Item;
    const sword = { id: 4, kind: 'one', name: 's', level: 1, weapon: 'sword', suffixes: [], stats: {} } as Item;
    const quiver = { id: 5, kind: 'quiver', name: 'q', level: 1, suffixes: [], stats: {} } as Item;
    expect([leather, plate, xbow, sword].map(i => usable('archer', i))).toEqual([true, false, true, false]);
    expect([leather, plate, xbow, sword].map(i => usable('knight', i))).toEqual([false, true, false, true]);
    expect([15, 16].map(l => usable('archer', quiver, l))).toEqual([false, true]);
  });
  it('Agility is her damage, Strength the Knight\'s', () => {
    expect(itemFx({ id: 1, kind: 'head', name: 'h', level: 1, suffixes: [], stats: { agi: 10 } }, 'archer').damage).toBeCloseTo(0.1);
    expect(itemFx({ id: 1, kind: 'head', name: 'h', level: 1, suffixes: [], stats: { str: 10 } }, 'knight').damage).toBeCloseTo(0.1);
    expect(itemFx({ id: 1, kind: 'head', name: 'h', level: 1, suffixes: [], stats: { agi: 10 } }, 'knight').damage ?? 0).toBe(0);
  });
  it('her own talent tree, the Knight\'s slot for slot; its talents work on her moves', () => {
    expect(ARCHER_TALENTS.map(x => `${x.tier}${x.col}${x.max}${x.req ? 'r' : ''}`)).toEqual(TALENTS.map(x => `${x.tier}${x.col}${x.max}${x.req ? 'r' : ''}`));
    expect(validTalents({ cruelty: 5, lethalShots: 3 }, 10, 'archer')).toEqual({ lethalShots: 3 }); // (the Knight's don't carry over)
    const s = archer(4, ['brute', 0, -8], ['goblin', 1, -9], ['goblin', -1, -9], ['goblin', 0, -10]); s.player.rage = 100;
    for (const e of s.enemies) { e.hp = 99999; e.state = 'stunned'; e.t = 99; }
    s.talents = { impMultishot: 1 }; s.fx = addFx(talentFx(s.talents, 'archer'), s.gear);
    const r = run(s, secs(3), press('multishot')); // (on her next Auto Shot)
    expect(new Set(r.events.filter(e => e.type === 'hit').map(e => (e as { id: number }).id)).size).toBe(ABILITIES.multishot.targets + 1);
  });
  it('drops: mostly her own class\'s', () => {
    let seed = 3, own = 0;
    for (let k = 0; k < 400; k++) { let it; [it, seed] = rollItem(seed, 2, k, 'green', 20, 'archer'); if (usable('archer', it)) own++; }
    expect(own / 400).toBeGreaterThan(0.65); expect(own / 400).toBeLessThan(0.85);
  });
});
