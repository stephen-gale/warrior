export type DungeonKindName = 'cave' | 'crypt' | 'swamp' | 'desert' | 'snow';
import type { QuestId } from './talents';
import type { AbilityId, RageAbility } from './tuning';
import type { ClassId, Item, Kit, Style } from './loot';
import type { Effects, ShrineKind, Talents } from './talents';
import type { EnemyType } from './tuning';

export interface Vec { x: number; z: number }

export type PlayerAction =
  | { kind: 'none' }
  | { kind: 'swing'; hand: 'main' | 'off'; t: number; target: number | null; hit: boolean; with: 'auto' | 'heroic' | 'cleave'; n: number } // n: which of the style's swings (for the animation)
  | { kind: 'charge'; t: number; target: number | null; dir: Vec; hit: boolean }
  | { kind: 'recover'; t: number; dur: number }
  | { kind: 'ability'; id: 'rend' | 'sunder' | 'overpower' | 'execute'; t: number; target: number | null; hit: boolean }
  | { kind: 'clap'; t: number; hit: boolean };

/** Anything flying: archers' bolts, skeleton mages' fireballs, and shots parried back. */
export interface Shot {
  id: number; kind: 'bolt' | 'fireball' | 'arrow'; // (arrow: the Archer's)
  through?: boolean; // (Piercing Shots: an Auto Shot arrow that's hit one enemy, going on into another)
  ability?: 'arcane' | 'concussive' | 'multishot' | 'sting' | 'mark' | 'rapidfire' | 'killshot'; // an Archer's ability's arrow (else Auto Shot)
  target?: number; // (Multi-Shot's: the enemy it's for, so it passes others by)
  mine: boolean; // the player's (or reflected by the player)
  owner: number; // who fired it (an enemy id, or 0 for the player)
  pos: Vec; vel: Vec; damage: number; life: number;
  pierce: number; hit: number[]; // enemies it has already hit
}

export interface Player {
  pos: Vec; vel: Vec; facing: number; hp: number; maxHp: number;
  calm: number; // seconds since last hurt (health comes back after a while)
  action: PlayerAction;
  /** Auto attack: on, at whom, and each hand's swing timer (seconds to the next swing; it waits at 0 until the target is
   *  in reach). `next`: Heroic Strike or Cleave queued on the next main-hand swing. */
  auto: boolean; target: number | null; swingT: number; offT: number; swings: number; next: 'heroic' | 'cleave' | 'arcane' | 'multishot' | null; // (the Archer's on her next Auto Shot)
  shotT: number; // the Archer: seconds to the next Auto Shot
  rapidT: number; // > 0: Rapid Fire ready (she crit); it keeps until used
  trapCd: number; // seconds till Frost Trap can be set again
  gcd: number; // seconds left of the global cooldown
  chargeCd: number; clapCd: number; invuln: number;
  overpowerT: number; // > 0: Overpower ready (a target dodged or parried); it keeps until used
  rage: number; // kept for the whole run: it never drains
  mounted: boolean; runT: number; // on the horse; seconds run (moving, not fighting) toward mounting
  hearthT: number; // > 0: casting the Hearthstone, seconds left (moving or using anything stops it; a hit sets it back)
}

/** A quest giver in town: the quest they offer (!), or the one you've taken from them (a grey ? till it's done, then a
 *  gold ? to hand it in). */
export interface Giver { quest: QuestId; have: number; status: 'offer' | 'taken' | 'done'; at?: number } // (at: which of the town's giver spots they stand at; a quest handed in, the next comes from a spot picked afresh)

export type EnemyState = 'lying' | 'spawn' | 'idle' | 'home' | 'chase' | 'windup' | 'strike' | 'recover' | 'hurt' | 'stunned' | 'staggered' | 'dead';

export interface Enemy {
  id: number; type: EnemyType; camp: number; home: Vec;
  level: number; // its level (shown by its health bar, coloured by how it compares with yours)
  pos: Vec; knock: Vec; facing: number; hp: number; maxHp: number;
  state: EnemyState; t: number; cd: number; token: boolean;
  orbit: number; // which way it circles while waiting
  slow: number; // seconds left of being slowed (Thunder Clap: everything it does at a little over half speed)
  bleed: number; bleedT: number; bleedDmg: number; // Rend: ticks left, seconds to the next, and each tick's damage
  sunderT: number; // Sunder Armour: seconds left of taking more damage
  markT?: number; // Hunter's Mark: the same, the Archer's
  poison?: boolean; // its damage over time is Poison Sting's (shown so), not Rend's
  wander?: Vec; // waiting at camp: where it's pacing to
}

export type Phase = 'fight' | 'dead'; // (a run goes on, quest after quest, until you fall or quit)

/** A camp sleeps until you come near, wakes (its enemies rise), and once cleared comes back after a while. */
export interface CampState { id: number; status: 'dormant' | 'awake' | 'cleared'; timer: number }

export interface State {
  tick: number; seed: number; worldSeed: number;
  shots: Shot[];
  phase: Phase; camps: CampState[];
  /** The character's level and XP (kept between runs), XP gained this run, its talents, and their effects added up
   *  with gear's. Then this run's kills, its quest and the Chieftain. */
  level: number; xp: number; xpRun: number; runLevel: number; rageAbility: RageAbility; talents: Talents; gear: Effects; fx: Effects; kills: number;
  /** What's worn (armour, and each fighting style's weapons) and the style in use: switch any time. */
  kit: Kit; style: Style;
  cls: ClassId; // the class: the Knight, or the Archer (Auto Shot from range)
  trap?: Vec | null; // the Archer's Frost Trap, set and waiting
  killsBy: Partial<Record<EnemyType, number>>; // this run's kills by type
  givers: Giver[]; // the town's three quest givers and their quests (how many of its items or kills you have)
  quests: number; // quests handed in this run
  boss: number | null; // the Chieftain's id while he's up (a Chieftain quest's kills are done)
  /** This run's shrines (where they are comes from the zone) and the buff from the last one used. */
  shrines: { id: number; kind: ShrineKind; used: boolean }[];
  buff: { kind: ShrineKind; kills: number } | null; // kills left before it wears off
  zapT: number; // Shrine of Storms: seconds to the next lightning strike
  /** Items lying on the ground (walk over one to pick it up), and those picked up this run. */
  loot: { id: number; pos: Vec; item: Item; reward?: number }[]; found: Item[]; // reward: a quest's, seconds till it comes to you by itself
  player: Player; enemies: Enemy[]; nextId: number;
  place: string | null; // where you are, named as you walk in: an area's kind, 'town', or `forest:N` (a stretch of forest)
}

export interface Input {
  move: Vec; // drag to move, length 0..1, screen up = -z
  strike: boolean; // the big button pressed this tick: auto attack on the nearest enemy (or the one you're pushing at)
  ability?: AbilityId | null; // an ability's button pressed this tick
  swap?: boolean; // the style button pressed this tick: on to the next fighting style you have the weapons for
  target?: number | null; // an enemy tapped this tick: it becomes your target and auto attack turns on at it
  talk?: number | null; // a quest giver spoken to (their index): take their quest, or hand it in
  hearth?: boolean; // the Hearthstone used this tick: back to town after its cast
}

export type GameEvent =
  | { type: 'swing'; step: number; hand: 'main' | 'off'; with: 'auto' | 'heroic' | 'cleave' }
  | { type: 'shoot' } // the Archer looses an arrow (Auto Shot)
  | { type: 'hit'; id: number; damage: number; pos: Vec; heavy: boolean; hitstop: number; kind: HitKind; crit: boolean }
  | { type: 'shot'; id: number; kind: Shot['kind']; mine: boolean }
  | { type: 'shotHit'; kind: Shot['kind']; pos: Vec }
  | { type: 'miss'; id: number; pos: Vec; how: 'dodge' | 'parry' } // your blow dodged or parried by an enemy
  | { type: 'kill'; id: number; pos: Vec }
  | { type: 'charge' }
  | { type: 'windup'; id: number }
  | { type: 'enemySwing'; id: number }
  | { type: 'hurt'; damage: number }
  | { type: 'blocked'; id: number; damage: number }
  | { type: 'parry'; id: number; pos: Vec } // you parried an enemy's blow
  | { type: 'dodge'; id: number } // you dodged an enemy's blow (or shot)
  | { type: 'sunder'; id: number; pos: Vec } // Sunder Armour cracked an enemy's armour
  | { type: 'overpowerReady' }
  | { type: 'swapStyle'; style: Style }
  | { type: 'overpower' }
  | { type: 'ability'; id: AbilityId } // an ability used (Heroic Strike and Cleave: queued)
  | { type: 'autoOn'; target: number } // auto attack started (or turned on someone new)
  | { type: 'thunderclap'; pos: Vec; radius: number }
  | { type: 'questItem'; id: QuestId; pos: Vec; have: number; need: number } // one of a collect quest's items from a kill
  | { type: 'questReady'; id: QuestId } // a quest's done: hand it in to its giver
  | { type: 'questDone'; id: QuestId; xp: number; giver: number } // a quest handed in (its XP, and its reward flies out)
  | { type: 'questAccept'; id: QuestId; giver: number } // a quest taken from a giver
  | { type: 'hearth'; on: boolean } // the Hearthstone's cast begun (on) or stopped short
  | { type: 'hearthed'; from: Vec; to: Vec } // its cast done: back in town
  | { type: 'awaken'; id: number } // a skeleton lying on the crypt floor starts to get up
  | { type: 'noRage'; id: AbilityId } // an ability pressed without enough rage (or nothing in reach)
  | { type: 'spawn'; id: number }
  | { type: 'campCleared'; id: number; boss: boolean }
  | { type: 'xp'; amount: number; pos: Vec; quest?: true } // (quest: a quest's reward XP)
  | { type: 'levelUp'; level: number }
  | { type: 'shrine'; id: number; kind: ShrineKind }
  | { type: 'mount'; on: boolean } // onto the horse (on) or back on foot
  | { type: 'cave'; enter: boolean; at: Vec; name: string; label: string } // walked into somewhere new: its name, and what kind of place (`label`)
  | { type: 'drop'; id: number; from: Vec; pos: Vec; item: Item } // flies from `from` (the camp or the Chieftain) to `pos`
  | { type: 'pickup'; id: number; item: Item }
  | { type: 'buffEnd'; kind: ShrineKind }
  | { type: 'zap'; from: Vec; to: Vec[] }
  | { type: 'shock'; pos: Vec; radius: number }
  | { type: 'trap'; pos: Vec; radius: number } // the Archer's Frost Trap springs
  | { type: 'daze'; id: number; pos: Vec } // Concussive Shot slows its target
  | { type: 'bossRises'; id: number; pos: Vec }
  | { type: 'bossDown'; pos: Vec; boss: EnemyType }
  | { type: 'campWoke'; id: number }
  | { type: 'die' };

export type HitKind = 'strike' | 'heroic' | 'cleave' | 'rend' | 'bleed' | 'execute' | 'charge' | 'overpower' | 'thorns' | 'zap' | 'clap';
