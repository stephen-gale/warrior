// Every number that shapes how combat feels, in one place. Distances in metres, times in seconds.

export const TICK = 1 / 60;

/** Camps wake when you come within `wake` m, fall back asleep beyond `sleep` m if untouched, chase you up to `leash` m
 *  from home, notice you within `aggro` m, and come back `respawn` s after being cleared (once you're out of sight). */
/** The crypt's skeletons lie among the bones until you come close, then get up (a beat apart) before they fight. */
export const AWAKEN = { range: 9.5, time: 1.5, stagger: 0.45 };
/** Camp mobs waiting for you pace about their spot, as in WoW, so they look alive: a slow walk to a point up to `radius`
 *  m from home (where there's ground to stand on), then a pause of `wait` to `wait + waitMore` s, and again. */
/** The Hearthstone: its cast (seconds; no cooldown), and how far a hit sets the cast back. Quest givers are spoken to
 *  from within `talk` m. */
export const HEARTH = { cast: 5, pushback: 1, talk: 5 };
export const WANDER = { radius: 7, near: 0.35, speed: 1.1, wait: 2.5, waitMore: 5 }; // (each walk goes to a spot `near`..1 × radius from home)
export const CAMP = { wake: 48, sleep: 64, aggro: 8.5, leash: 22, respawn: 45, away: 52 }; // (wake: well out of sight, so camps are already standing there when they come into view; they come back after clearing only once you're further off than that) // respawn: s after clearing, once you're `away` m off

export const PLAYER = {
  radius: 0.45,
  hp: 100,
  speed: 5.6,
  accel: 45, // reach full speed in ~0.12 s
  decel: 60,
  turn: 20, // radians per second towards where you're going
  blockSpeed: 0.4, // fraction of speed while blocking
  hurtInvuln: 0.35,
  regenAfter: 5, // seconds without being hurt before health comes back
  regen: 8, // health per second
};

/** Auto-aim: the nearest enemy within this range, favouring the one you're pushing towards. */
export const AIM_RANGE = 4.5;

export const CHARGE = {
  cooldown: 5,
  range: 14, // finds a target this far away
  min: 0, // and no nearer
  speed: 24,
  noTargetDist: 4,
  maxTime: 0.5,
  damage: 30,
  stun: 1.1,
  splash: 1.6, // radius around the impact
  knock: 5,
  hitstop: 0.08,
  recover: 0.2,
};

/** A parried enemy's stagger (a hit of yours it parried doesn't stagger it: this is when you parry its blow). */
export const PARRY = { stagger: 0.5 };

// ── WoW-style combat ──────────────────────────────────────────────────────────────────────────────────────────
// Auto attack swings on a timer at whoever you've attacked while they're in reach; abilities spend rage and share a
// global cooldown (GCD); Heroic Strike and Cleave replace your next main-hand swing instead. Every style and weapon
// deals the same auto-attack damage over time (a test checks); they differ in how it comes.
export type Style = 'shield' | 'two' | 'dual';
export type Weapon = 'sword' | 'axe' | 'mace' | 'spear' | 'bow' | 'crossbow';
/** Auto attack by style: seconds between swings and damage per swing (level 1, a level-1 weapon). Dual wield swings
 *  both blades, the off hand for half (its timer half a swing behind). */
export const AUTO: Record<Style, { speed: number; damage: number; off?: number }> = {
  shield: { speed: 1.8, damage: 43 },
  two: { speed: 2.8, damage: 67 },
  dual: { speed: 1.8, damage: 29, off: 14.5 },
};
/** A swing's animation: the hit lands after `windup`; he can't move until `recover` is over. `reach` is added to both
 *  radii. Two-handed swings also hit `splash` more enemies in reach for half. */
/** The styles' trade: two-handed and dual wield deal more (everything: swings and abilities) and take more than
 *  weapon and shield, which keeps its block and the best parry (as WoW's Defensive against Battle and Berserker). */
export const STYLE_RISK: Record<Style, { dealt: number; taken: number }> = { shield: { dealt: 1, taken: 1 }, two: { dealt: 1.15, taken: 1.15 }, dual: { dealt: 1.15, taken: 1.15 } };
export const SWING = { windup: 0.16, recover: 0.26, reach: 1.7, knock: 2, hitstop: 0.05, splash: { shield: 0, two: 1, dual: 0 } as Record<Style, number> };
/** Weapon types: `speed` (slower swings hit harder by as much: damage over time stays the same), and what each adds to
 *  auto attacks: a sword's crit chance, an axe's swing also striking another enemy in reach (half damage), a mace's
 *  chance to stagger (not a boss), a spear's reach. */
export const WEAPON_TYPES: Record<Weapon, { speed: number; crit: number; splash: number; stagger: number; reach: number }> = {
  sword: { speed: 1, crit: 0.05, splash: 0, stagger: 0, reach: 0 },
  axe: { speed: 1.1, crit: 0, splash: 1, stagger: 0, reach: 0 },
  mace: { speed: 1.2, crit: 0, splash: 0, stagger: 0.1, reach: 0 },
  spear: { speed: 1, crit: 0, splash: 0, stagger: 0, reach: 1.2 },
  // Ranged (the Archer's Auto Shot; `speed` as for swings: a crossbow's slower shots hit harder by as much)
  bow: { speed: 1, crit: 0, splash: 0, stagger: 0, reach: 0 },
  crossbow: { speed: 1.35, crit: 0.03, splash: 0, stagger: 0, reach: 0 },
};
/** The swings' animations by style (they take turns; the off hand has its own), and Heroic Strike's and Cleave's. */
export interface Clip { clip: string; from: number; impact: number; to: number }
export const SWING_CLIPS: Record<Style, { main: Clip[]; off?: Clip; heroic: Clip; cleave: Clip }> = {
  shield: {
    main: [{ clip: '1H_Melee_Attack_Slice_Diagonal', from: 0.2, impact: 0.42, to: 0.85 }, { clip: '1H_Melee_Attack_Slice_Horizontal', from: 0.1, impact: 0.3, to: 0.8 }],
    heroic: { clip: '1H_Melee_Attack_Chop', from: 0.2, impact: 0.55, to: 1.0 }, cleave: { clip: '1H_Melee_Attack_Slice_Horizontal', from: 0.05, impact: 0.28, to: 0.85 },
  },
  two: {
    main: [{ clip: '2H_Melee_Attack_Slice', from: 0.12, impact: 0.38, to: 0.85 }, { clip: '2H_Melee_Attack_Chop', from: 0.35, impact: 0.72, to: 1.3 }],
    heroic: { clip: '2H_Melee_Attack_Chop', from: 0.3, impact: 0.72, to: 1.35 }, cleave: { clip: '2H_Melee_Attack_Slice', from: 0.05, impact: 0.38, to: 0.9 },
  },
  dual: {
    main: [{ clip: 'Dualwield_Melee_Attack_Slice', from: 0.3, impact: 0.55, to: 0.95 }, { clip: 'Dualwield_Melee_Attack_Chop', from: 0.3, impact: 0.55, to: 0.8 }],
    off: { clip: 'Dualwield_Melee_Attack_Chop', from: 0.62, impact: 0.85, to: 1.15 },
    heroic: { clip: 'Dualwield_Melee_Attack_Stab', from: 0.15, impact: 0.38, to: 0.8 }, cleave: { clip: 'Dualwield_Melee_Attack_Slice', from: 0.2, impact: 0.55, to: 1.0 },
  },
};
/** Abilities, learned by level. Damage is in units of a normal swing (43 at level 1 with a level-1 weapon; × the
 *  style's `ABILITY_SCALE`). Heroic Strike and Cleave go on your next main-hand swing (no rage from that swing); the
 *  rest are instant on the GCD. */
export type AbilityId = 'heroic' | 'charge' | 'cleave' | 'rend' | 'sunder' | 'thunderclap' | 'overpower' | 'execute'
  | 'arcane' | 'concussive' | 'multishot' | 'sting' | 'mark' | 'pierce' | 'trap' | 'rapidfire' | 'killshot'; // (the Archer's)
export const ABILITY_IDS: AbilityId[] = ['heroic', 'charge', 'cleave', 'rend', 'thunderclap', 'overpower', 'execute']; // (the buttons; Sunder Armour is a passive, below)
/** The Archer's, in the order of the keys 1–8 (as ABILITY_IDS is the Knight's). */
export const ARCHER_IDS: AbilityId[] = ['arcane', 'concussive', 'multishot', 'sting', 'trap', 'rapidfire', 'killshot'];
export const CLASS_ABILITIES = { knight: ABILITY_IDS, archer: ARCHER_IDS } as const;
/** Learned by level but with no button: Sunder Armour (Heroic Strike sunders), Hunter's Mark (Arcane Shot marks),
 *  Piercing Shots (Auto Shot carries on into the next enemy). */
export const PASSIVES = { knight: ['sunder'] as AbilityId[], archer: ['mark', 'pierce'] as AbilityId[] } as const;
export const ABILITIES = {
  heroic: { name: 'Heroic Strike', level: 2, rage: 15, bonus: 0.9 }, // + this many swings' damage
  charge: { name: 'Charge', level: 1, rage: -15 }, // gives rage (the resource builder, from level 1)
  cleave: { name: 'Cleave', level: 4, rage: 20, bonus: 0.4, targets: 2, radius: 2.6 }, // the swing hits this many, each + bonus
  rend: { name: 'Rend', level: 6, rage: 10, ticks: 3, every: 3, damage: 0.4 }, // a bleed: each tick
  sunder: { name: 'Sunder Armour', level: 8, rage: 0, bonus: 0.15, time: 20 }, // a passive: Heroic Strike's target takes +bonus damage for `time` seconds
  overpower: { name: 'Overpower', level: 12, rage: 5, damage: 1.6, crit: 0.25 }, // after a target dodges or parries
  thunderclap: { name: 'Thunder Clap', level: 14, rage: 20, cooldown: 4, radius: 5, damage: 0.9, slow: 10 }, // slow: seconds of slowed attacks
  execute: { name: 'Execute', level: 18, rage: 15, below: 0.2, damage: 3 }, // a target under 20% health
  // The Archer's (Focus for rage): all ranged (no melee moves or weapons). Shots are instant (no stopping), at her target
  // anywhere in Auto Shot's range; each `damage` is in normal shots (an ability's unit).
  arcane: { name: 'Arcane Shot', level: 2, rage: 15, bonus: 0.9 }, // on her next Auto Shot (as Heroic Strike): + this many units
  concussive: { name: 'Concussive Shot', level: 1, rage: -15, damage: 0.3, daze: 4, cooldown: 5 }, // as Charge: gives Focus, a light shot slowing everything the target does for `daze` s
  multishot: { name: 'Multi-Shot', level: 4, rage: 20, share: 0.8, targets: 3, radius: 7 }, // on her next Auto Shot (as Cleave): an arrow each at her target and the nearest others round it, each `share` of the shot
  sting: { name: 'Poison Sting', level: 6, rage: 10, ticks: 3, every: 3, damage: 0.4 }, // poison: each tick (as Rend)
  mark: { name: "Hunter's Mark", level: 8, rage: 0, bonus: 0.15, time: 20 }, // a passive, as Sunder Armour: Arcane Shot's target takes +bonus for `time` s
  pierce: { name: 'Piercing Shots', level: 10, rage: 0, share: 0.5 }, // a passive (as two-handed's splash): Auto Shot's arrow carries on into the next enemy for `share`
  trap: { name: 'Frost Trap', level: 14, rage: 15, trigger: 2.2, radius: 5, slow: 10, cooldown: 4 }, // set at her feet: the first enemy to come within `trigger` m springs it, slowing the attacks of all within `radius` m for `slow` s (as Thunder Clap)
  rapidfire: { name: 'Rapid Fire', level: 12, rage: 5, damage: 1.6, barrage: 3.5 }, // after she crits: another instant shot (barrage: the Barrage talent's reach round the target, m)
  killshot: { name: 'Kill Shot', level: 18, rage: 15, below: 0.2, damage: 3 }, // a target under 20% health (as Execute)
} as const;
export const NORMAL_SWING = 43;
export const ABILITY_SCALE: Record<Style, number> = { shield: 1, two: 1.3, dual: 0.85 };
/** The global cooldown: seconds after an instant ability before another. */
export const GCD = 1.2;
/** An instant ability's animation (Rend, Overpower, Execute): the hit after `windup`. */
export const STRIKE = { windup: 0.12, recover: 0.3, knock: 4, hitstop: 0.1 };
export const ABILITY_CLIPS: Record<'rend' | 'sunder' | 'overpower' | 'execute', Record<Style, Clip>> = {
  rend: { shield: SWING_CLIPS.shield.cleave, two: SWING_CLIPS.two.cleave, dual: SWING_CLIPS.dual.cleave },
  sunder: { shield: SWING_CLIPS.shield.heroic, two: SWING_CLIPS.two.heroic, dual: SWING_CLIPS.dual.heroic },
  overpower: { shield: { clip: '1H_Melee_Attack_Stab', from: 0.15, impact: 0.38, to: 0.9 }, two: { clip: '2H_Melee_Attack_Stab', from: 0.15, impact: 0.38, to: 0.9 }, dual: SWING_CLIPS.dual.heroic },
  execute: { shield: SWING_CLIPS.shield.heroic, two: SWING_CLIPS.two.heroic, dual: { clip: 'Dualwield_Melee_Attack_Chop', from: 0.3, impact: 0.55, to: 1.0 } },
};
/** Styles open by level (two-handed and dual wield specialisations), and the horse. */
export const STYLE_LEVEL: Record<Style, number> = { shield: 1, two: 10, dual: 16 };
export const MOUNT_LEVEL = 20;
/** Defence and the hit table. Yours: dodge (base + Agility), parry (by style + Strength), block (a shield: base + per
 *  class of shield) stopping `blockReduce` of a hit; armour cuts what lands (armour / (armour + armourK × the
 *  attacker's level scale): a set of your level's takes off about a fifth). Theirs: every enemy dodges, armed ones
 *  parry too, more the higher their level above yours. */
export const DEFENCE = {
  armourK: 128, max: 0.3, blockMax: 0.5,
  dodge: 0.05, parry: { shield: 0.08, two: 0.05, dual: 0.05 } as Record<Style, number>, block: 0.1, blockPer: 0.01, blockReduce: 0.6,
  mob: 0.06, mobPer: 0.02, mobMin: 0.03, mobMax: 0.25, // (even mobs below you dodge now and then, so Overpower comes up)
};

/** Rage: 0–100. Your main-hand swings give `swing` × the swing's seconds (the off hand half), taking damage gives
 *  `taken` × the share of your health it took, and Charge gives its own; abilities spend it. It never drains (no time
 *  pressure: docs/design.md). */
export const RAGE = { max: 100, swing: 3.2, taken: 40 };

/** Thunderclap, the rage ability: slam the ground, hitting and stunning everything around you (the Chieftain only
 *  takes the damage). */
export const THUNDERCLAP = {
  knock: 4, hitstop: 0.12, // (the rest in ABILITIES.thunderclap)
  windup: 0.32, recover: 0.38,
  clip: '2H_Melee_Attack_Chop', clipFrom: 0.3, clipImpact: 0.78, clipTo: 1.4,
};

/** (Left from when the rage ability was chosen: saves still carry it. Thunder Clap is an ability now.) */
export type RageAbility = 'thunderclap' | 'whirlwind';
export const RAGE_ABILITIES: RageAbility[] = ['thunderclap'];

/* Enemy health (ENEMIES below) is set so a camp mob takes about three times the hits it used to at the character
 * level meant for its run level (your level's power keeps pace with the run levels: talents.ts levelPower); one- and
 * two-hit kills are for going back to lower runs. The Chieftain and his guards have twice their old health, and the
 * big hits (Charge, Overpower, Thunderclap, Whirlwind, shrine lightning) were raised to match. */
export type EnemyType = 'goblin' | 'minion' | 'brute' | 'chieftain' | 'archer' | 'skelmage' | 'guard' | 'wolf' | 'hobgoblin' | 'rat' | 'spider' | 'wasp' | 'snake' | 'frog' | 'zombie' | 'bandit' | 'thornhulk' | 'prickling' | 'woodbandit' | 'ogre' | 'bat'
  | 'snowling' | 'icewolf' | 'raider' | 'yeti' | 'sporeking' | 'lich' | 'bogtyrant' | 'sandreaver' | 'rimefiend';

export interface EnemyDef {
  hp: number; radius: number; speed: number;
  windup: number; active: number; recover: number; cooldown: number;
  reach: number; damage: number; arc: number;
  /** Heavy enemies shrug off normal hits mid-swing; only a parry or a charge stops them. */
  poise: boolean;
  knockScale: number;
  spawn: number; // seconds to rise from the ground
  hurt: number; // flinch time
  clipAttack: string; clipFrom: number; clipImpact: number; clipTo: number;
  /** Ranged enemies keep their distance and shoot: a projectile of this kind, speed (m/s) and preferred range (m). */
  ranged?: { shot: 'bolt' | 'fireball'; speed: number; range: number };
}

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  goblin: { hp: 84, radius: 0.4, speed: 3.6, windup: 0.85, active: 0.08, recover: 0.5, cooldown: 1.0, reach: 1.25, damage: 6, arc: 1.6, poise: false, knockScale: 1.2, spawn: 0.5, hurt: 0.35, clipAttack: 'SwordSlash', clipFrom: 0.1, clipImpact: 0.5, clipTo: 1.0 },
  minion: { hp: 120, radius: 0.42, speed: 2.7, windup: 0.95, active: 0.08, recover: 0.5, cooldown: 1.3, reach: 1.4, damage: 9, arc: 1.6, poise: false, knockScale: 1, spawn: 1.6, hurt: 0.4, clipAttack: '1H_Melee_Attack_Slice_Diagonal', clipFrom: 0.1, clipImpact: 0.45, clipTo: 1.0 },
  chieftain: { hp: 1300, radius: 0.9, speed: 2.3, windup: 1.4, active: 0.12, recover: 0.9, cooldown: 1.6, reach: 2.7, damage: 30, arc: 1.6, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: '1H_Melee_Attack_Jump_Chop', clipFrom: 0.15, clipImpact: 0.8, clipTo: 1.33 },
  archer: { hp: 102, radius: 0.42, speed: 2.8, windup: 0.9, active: 0.05, recover: 0.6, cooldown: 1.6, reach: 1.2, damage: 8, arc: 1, poise: false, knockScale: 1, spawn: 1.6, hurt: 0.4, clipAttack: '1H_Ranged_Shoot', clipFrom: 0.1, clipImpact: 0.55, clipTo: 1.0, ranged: { shot: 'bolt', speed: 13, range: 8 } },
  skelmage: { hp: 135, radius: 0.42, speed: 2.4, windup: 1.1, active: 0.05, recover: 0.7, cooldown: 2.2, reach: 1.2, damage: 16, arc: 1, poise: false, knockScale: 1, spawn: 1.6, hurt: 0.4, clipAttack: 'Spellcast_Shoot', clipFrom: 0.1, clipImpact: 0.5, clipTo: 0.9, ranged: { shot: 'fireball', speed: 8.5, range: 9 } },
  // The forest's wolves: quick, fragile, in packs; a short bite with a readable lunge.
  wolf: { hp: 66, radius: 0.45, speed: 4.6, windup: 0.7, active: 0.08, recover: 0.5, cooldown: 1.0, reach: 1.3, damage: 5, arc: 1.4, poise: false, knockScale: 1.3, spawn: 0.5, hurt: 0.3, clipAttack: 'Attack', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  // The cave's vermin: rats (quick, weak, in swarms; a hit interrupts them) and spiders (heavier, a slow venomous lunge
  // that can't be interrupted).
  rat: { hp: 45, radius: 0.4, speed: 4.4, windup: 0.6, active: 0.08, recover: 0.45, cooldown: 0.9, reach: 1.1, damage: 4, arc: 1.4, poise: false, knockScale: 1.5, spawn: 0.5, hurt: 0.3, clipAttack: 'Rat_Attack', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  // The swamp's: frogs (weak hoppers), wasps (fast, fragile stingers) and snakes (a long, readable lunge; a hit can
  // stop it).
  frog: { hp: 70, radius: 0.5, speed: 3.6, windup: 0.7, active: 0.08, recover: 0.5, cooldown: 1.1, reach: 1.3, damage: 6, arc: 1.4, poise: false, knockScale: 1.3, spawn: 0.5, hurt: 0.3, clipAttack: 'Frog_Attack', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  wasp: { hp: 50, radius: 0.45, speed: 4.8, windup: 0.55, active: 0.08, recover: 0.45, cooldown: 0.9, reach: 1.3, damage: 5, arc: 1.4, poise: false, knockScale: 1.6, spawn: 0.5, hurt: 0.25, clipAttack: 'Wasp_Attack', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  snake: { hp: 140, radius: 0.55, speed: 3.2, windup: 0.95, active: 0.1, recover: 0.6, cooldown: 1.3, reach: 1.9, damage: 13, arc: 1.0, poise: false, knockScale: 0.9, spawn: 0.5, hurt: 0.3, clipAttack: 'Snake_Attack', clipFrom: 0.05, clipImpact: 0.5, clipTo: 0.95 },
  // The crypt's zombies: slow and sturdy, a heavy two-handed swing you can see coming. A hit interrupts it.
  zombie: { hp: 150, radius: 0.45, speed: 2.2, windup: 1.0, active: 0.08, recover: 0.6, cooldown: 1.4, reach: 1.4, damage: 11, arc: 1.4, poise: false, knockScale: 1, spawn: 0.5, hurt: 0.4, clipAttack: 'Punch', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  // The desert's: bandits (quick blades, in gangs), pricklings (small biting cacti) and thornhulks (big cactus brutes
  // that can't be interrupted).
  bandit: { hp: 95, radius: 0.42, speed: 3.8, windup: 0.8, active: 0.08, recover: 0.5, cooldown: 1.0, reach: 1.35, damage: 8, arc: 1.6, poise: false, knockScale: 1.1, spawn: 0.5, hurt: 0.35, clipAttack: 'SwordSlash', clipFrom: 0.1, clipImpact: 0.5, clipTo: 1.0 },
  prickling: { hp: 60, radius: 0.45, speed: 3.4, windup: 0.65, active: 0.08, recover: 0.45, cooldown: 1.0, reach: 1.2, damage: 5, arc: 1.4, poise: false, knockScale: 1.4, spawn: 0.5, hurt: 0.3, clipAttack: 'Bite_Front', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  thornhulk: { hp: 330, radius: 0.65, speed: 2.2, windup: 1.2, active: 0.1, recover: 0.8, cooldown: 1.7, reach: 1.9, damage: 20, arc: 1.4, poise: true, knockScale: 0.3, spawn: 0.6, hurt: 0.25, clipAttack: 'Punch', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  spider: { hp: 200, radius: 0.7, speed: 3.4, windup: 1.0, active: 0.1, recover: 0.7, cooldown: 1.4, reach: 1.6, damage: 14, arc: 1.2, poise: true, knockScale: 0.6, spawn: 0.6, hurt: 0.25, clipAttack: 'Spider_Attack', clipFrom: 0.05, clipImpact: 0.5, clipTo: 0.95 },
  // The forest's woodland bandits (the desert's, in green: quick blades, in gangs), and ogres (worth two hobgoblins:
  // very slow, a huge, wide club swing that can't be interrupted). The cave's bats: quick, fragile, in flocks.
  woodbandit: { hp: 95, radius: 0.42, speed: 3.8, windup: 0.8, active: 0.08, recover: 0.5, cooldown: 1.0, reach: 1.35, damage: 8, arc: 1.6, poise: false, knockScale: 1.1, spawn: 0.5, hurt: 0.35, clipAttack: 'SwordSlash', clipFrom: 0.1, clipImpact: 0.5, clipTo: 1.0 },
  ogre: { hp: 720, radius: 0.85, speed: 2.0, windup: 1.45, active: 0.12, recover: 0.95, cooldown: 2.0, reach: 2.4, damage: 34, arc: 1.8, poise: true, knockScale: 0.15, spawn: 0.6, hurt: 0.2, clipAttack: 'Weapon', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.86 },
  bat: { hp: 48, radius: 0.4, speed: 4.6, windup: 0.55, active: 0.08, recover: 0.45, cooldown: 0.9, reach: 1.3, damage: 5, arc: 1.4, poise: false, knockScale: 1.6, spawn: 0.5, hurt: 0.25, clipAttack: 'Bat_Attack', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  // The forest's heavy: a hulking goblin with an axe (the brute's job up top).
  hobgoblin: { hp: 360, radius: 0.6, speed: 2.2, windup: 1.25, active: 0.1, recover: 0.8, cooldown: 1.8, reach: 1.9, damage: 22, arc: 1.4, poise: true, knockScale: 0.3, spawn: 0.5, hurt: 0.25, clipAttack: 'SwordSlash', clipFrom: 0.1, clipImpact: 0.5, clipTo: 1.0 },
  // The snowfields': snowlings (little yetis in swarms), ice wolves (a pack hunter, a little tougher than the forest's),
  // frost raiders (axe-men, in war parties) and yetis (the heavy: a slow, crushing punch that can't be interrupted).
  snowling: { hp: 60, radius: 0.45, speed: 3.5, windup: 0.65, active: 0.08, recover: 0.45, cooldown: 1.0, reach: 1.2, damage: 5, arc: 1.4, poise: false, knockScale: 1.4, spawn: 0.5, hurt: 0.3, clipAttack: 'Bite_Front', clipFrom: 0, clipImpact: 0.25, clipTo: 0.4 },
  icewolf: { hp: 80, radius: 0.45, speed: 4.6, windup: 0.7, active: 0.08, recover: 0.5, cooldown: 1.0, reach: 1.3, damage: 6, arc: 1.4, poise: false, knockScale: 1.3, spawn: 0.5, hurt: 0.3, clipAttack: 'Attack', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  raider: { hp: 110, radius: 0.42, speed: 3.4, windup: 0.85, active: 0.08, recover: 0.5, cooldown: 1.1, reach: 1.4, damage: 9, arc: 1.6, poise: false, knockScale: 1, spawn: 0.5, hurt: 0.35, clipAttack: 'SwordSlash', clipFrom: 0.1, clipImpact: 0.5, clipTo: 1.0 },
  yeti: { hp: 380, radius: 0.65, speed: 2.2, windup: 1.25, active: 0.1, recover: 0.8, cooldown: 1.8, reach: 1.9, damage: 22, arc: 1.4, poise: true, knockScale: 0.3, spawn: 0.6, hurt: 0.25, clipAttack: 'Punch', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.86 },
  // The bosses, one to each kind of ground (BOSSES): each fights its own way. The Chieftain (the forest) is the plain
  // heavy hitter; the Hollow King (the cave) slow, with a huge, wide slam; the Lich (the crypt) stands off and hurls
  // fireballs (parry them back); the Bog Tyrant (the swamp) lunges a long way, narrowly; the Sand Reaver (the desert) is
  // quick, with short wind-ups and lighter hits; the Rime Fiend (the snowfields) toughest of all, a wide, crushing blow.
  sporeking: { hp: 1400, radius: 0.9, speed: 2.0, windup: 1.6, active: 0.12, recover: 1.0, cooldown: 1.8, reach: 3.2, damage: 32, arc: 2.6, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: 'Weapon', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.86 },
  lich: { hp: 1000, radius: 0.8, speed: 2.2, windup: 1.2, active: 0.05, recover: 0.7, cooldown: 1.8, reach: 1.6, damage: 26, arc: 1, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: 'Spellcast_Shoot', clipFrom: 0.1, clipImpact: 0.5, clipTo: 0.9, ranged: { shot: 'fireball', speed: 9, range: 9 } },
  bogtyrant: { hp: 1300, radius: 0.9, speed: 2.8, windup: 1.3, active: 0.12, recover: 0.9, cooldown: 1.6, reach: 3.6, damage: 30, arc: 1.0, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: 'Punch', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.86 },
  sandreaver: { hp: 1150, radius: 0.85, speed: 3.4, windup: 0.95, active: 0.1, recover: 0.6, cooldown: 1.0, reach: 2.4, damage: 22, arc: 1.8, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: 'Weapon', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.86 },
  rimefiend: { hp: 1500, radius: 0.9, speed: 2.2, windup: 1.5, active: 0.12, recover: 1.1, cooldown: 1.7, reach: 2.9, damage: 34, arc: 2.0, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: 'Weapon', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.86 },
  // The Chieftain's two bodyguards: tougher than any camp enemy, well short of the Chieftain.
  guard: { hp: 480, radius: 0.6, speed: 2.4, windup: 1.2, active: 0.1, recover: 0.8, cooldown: 1.7, reach: 2.0, damage: 18, arc: 1.4, poise: true, knockScale: 0.3, spawn: 1.6, hurt: 0.25, clipAttack: '1H_Melee_Attack_Jump_Chop', clipFrom: 0.15, clipImpact: 0.8, clipTo: 1.33 },
  brute: { hp: 390, radius: 0.6, speed: 2.1, windup: 1.3, active: 0.1, recover: 0.8, cooldown: 1.8, reach: 2.0, damage: 24, arc: 1.4, poise: true, knockScale: 0.3, spawn: 1.6, hurt: 0.25, clipAttack: '1H_Melee_Attack_Jump_Chop', clipFrom: 0.15, clipImpact: 0.8, clipTo: 1.33 },
};

/** At most this many enemies swing at you at once; the rest circle, waiting their turn. */
export const ATTACKERS = 3;
export const CIRCLE_DIST = 2.8;

/** What each enemy is called on screen and in docs/mechanics.md. */
export const ENEMY_NAMES: Record<EnemyType, string> = { rat: 'Rat', spider: 'Cave Spider', wasp: 'Marsh Wasp', snake: 'Mire Snake', frog: 'Bog Frog', zombie: 'Zombie', bandit: 'Dune Bandit', woodbandit: 'Woodland Bandit', ogre: 'Ogre', bat: 'Cave Bat', prickling: 'Prickling', thornhulk: 'Thornhulk', goblin: 'Goblin', minion: 'Skeleton', brute: 'Brute', chieftain: 'Chieftain', guard: 'Chieftain\'s Guard', wolf: 'Wolf', hobgoblin: 'Hobgoblin', archer: 'Skeleton Archer', skelmage: 'Skeleton Mage',
  snowling: 'Snowling', icewolf: 'Ice Wolf', raider: 'Frost Raider', yeti: 'Yeti', sporeking: 'The Hollow King', lich: 'The Lich', bogtyrant: 'The Bog Tyrant', sandreaver: 'The Sand Reaver', rimefiend: 'The Rime Fiend' };

/** Where you stand when a boss quest's last kill falls decides who rises: each kind of ground has its own boss, and two
 *  of its toughest as his escort (the forest's Chieftain his old guards). */
export type Ground = 'forest' | 'cave' | 'crypt' | 'swamp' | 'desert' | 'snow';
export const BOSSES: Record<Ground, { boss: EnemyType; escort: EnemyType }> = {
  forest: { boss: 'chieftain', escort: 'guard' }, cave: { boss: 'sporeking', escort: 'spider' }, crypt: { boss: 'lich', escort: 'brute' },
  swamp: { boss: 'bogtyrant', escort: 'snake' }, desert: { boss: 'sandreaver', escort: 'thornhulk' }, snow: { boss: 'rimefiend', escort: 'yeti' },
};
export const isBoss = (t: EnemyType) => Object.values(BOSSES).some(b => b.boss === t);

/** How much slower a slowed enemy does everything. */
export const SLOWED = 0.55;
/** The enemies with a weapon in hand: they can parry your blows (every enemy can dodge). */
export const ARMED: EnemyType[] = ['goblin', 'minion', 'brute', 'chieftain', 'guard', 'bandit', 'woodbandit', 'ogre', 'raider', 'hobgoblin', 'sandreaver', 'zombie'];

/** Projectiles: how fast a reflected shot flies back, and how hard it hits. */
export const SHOT = { reflectSpeed: 20, reflectDamage: 2.5, radius: 0.35, life: 3 };
/** The Archer's Auto Shot: at her target anywhere within `range` m (close up too), moving or standing (a casual game:
 *  no stopping to shoot). Every `speed` s (× the bow's or crossbow's speed), each arrow doing `damage` (× the same:
 *  damage over time as a one-handed swing's); arrows fly at `arrow` m/s. She loses a target past `lose` m. */
export const RANGED = { range: 16, lose: 20, speed: 2.0, damage: 47.8, arrow: 30, knock: 1.5, hitstop: 0.04 };

/** The horse, once Riding is learned (a talent, from level 20): run (moving, not fighting) for `after` seconds and you're
 *  instantly mounted, `speed` faster (a fraction); attacking, blocking or being hurt puts you back on foot. */
export const MOUNT = { after: 3, speed: 0.6 };
