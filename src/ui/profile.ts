import type { RageAbility } from '../engine/tuning';
// The character, kept between runs in the browser: level and XP, talents, gear worn and the bag (items go in as
// they're picked up), the run level picked and the best run level completed.
import { GEAR_SLOTS, kitOf, starterGear, slotsFor, upgradeItem, usable, type ClassId, type GearSlot, type Item, type Stat, type Style } from '../engine/loot';
import { MAX_LEVEL, RUN, runOpen, validTalents, type Build, type Talents } from '../engine/talents';
import type { State } from '../engine/types';
import { markSaved } from './cloud';

const KEY = 'warrior-character';
export const BAG_SIZE = 24;

export interface Profile {
  cls: ClassId; // Knight or Archer (characters from before classes are Knights)
  level: number; xp: number; talents: Talents;
  worn: Partial<Record<GearSlot, Item>>; bag: Item[]; nextItem: number;
  runLevel: number; bestRun?: number; // (no longer used: run levels open by character level)
  rageAbility?: RageAbility; // which rage ability sits in the fourth slot (Whirlwind, the only one for now)
  upgrade?: boolean; // an item better than what's worn has gone in the bag since the Character screen was last open (the dot)
  style?: Style; // the fighting style last used (a run starts in it if its weapons are still worn)
  name?: string; // the character's name (chosen when made; editable on the Change character screen)
}

/** The longest a name may be. */
export const NAME_MAX = 16;
/** Names to start from (our own, medieval-sounding): his for the Knight, hers for the Archer. */
const NAMES: Record<ClassId, string[]> = {
  knight: ['Aldric', 'Bram', 'Cedric', 'Doran', 'Edwin', 'Gareth', 'Godric', 'Roland', 'Osric', 'Tristan', 'Leofric', 'Alaric', 'Bertram', 'Corwin', 'Darian', 'Rowan', 'Halden', 'Wystan', 'Torvald', 'Emrys', 'Kenric', 'Aldous', 'Merrick', 'Sigurd'],
  archer: ['Elowen', 'Lyra', 'Maren', 'Wren', 'Sylvi', 'Ashlin', 'Brynn', 'Kestra', 'Isolde', 'Tamsin', 'Ysolde', 'Faela', 'Seren', 'Ailith', 'Rhosyn', 'Liesl', 'Nessa', 'Orla', 'Wynne', 'Eira', 'Saoirse', 'Thea', 'Mirren', 'Aveline'],
};
/** A random name for a new character of a class (not `not`, the one just shown). */
export const randomName = (cls: ClassId, not = '') => { const l = NAMES[cls].filter(n => n !== not); return l[Math.floor(Math.random() * l.length)]; };
/** A name as typed, tidied: trimmed, spaces squeezed, at most NAME_MAX letters. */
export const cleanName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
/** What a character's called (one from before names: their class). */
export const nameOf = (p: { name?: string | null; cls: ClassId }) => p.name?.trim() || (p.cls === 'archer' ? 'Archer' : 'Knight');

const fresh = (cls: ClassId = 'knight'): Profile => ({ cls, level: 1, xp: 0, talents: {}, worn: starterGear(cls), bag: [], nextItem: 3, runLevel: 1 }); // (a poor sword and shield, or dagger and bow)

export function loadProfile(): Profile {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Profile>, cls: ClassId = stored.cls === 'archer' ? 'archer' : 'knight';
    const p = { ...fresh(cls), ...stored, cls } as Profile; // (a new character is stored as just its class: roster.ts)
    p.level = Math.max(1, Math.min(MAX_LEVEL, p.level));
    p.talents = validTalents(p.talents, p.level, p.cls);
    if (!runOpen(p.runLevel, p.level)) p.runLevel = 1;
    // Gear from before plate: the weapon slot is the main hand, and every item in today's terms.
    const worn = p.worn as Record<string, unknown>, out: Profile['worn'] = {};
    for (const [k, v] of Object.entries(worn)) { const it = upgradeItem(v as Record<string, unknown>); const slot = (k === 'weapon' ? 'main' : k) as GearSlot; if (it && GEAR_SLOTS.includes(slot) && slotsFor(it.kind).includes(slot)) out[slot] = it; }
    p.worn = out;
    p.bag = p.bag.map(v => upgradeItem(v as unknown as Record<string, unknown>)).filter((x): x is Item => !!x);
    return p;
  } catch { return fresh(); }
}

export function saveProfile(p: Profile) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); markSaved(true); } catch { /* storage unavailable */ }
}

export const worn = (p: Profile) => GEAR_SLOTS.map(s => p.worn[s]).filter((x): x is Item => !!x);

/** What the character takes into a run. */
export const buildOf = (p: Profile): Build => ({ cls: p.cls, level: p.level, xp: p.xp, runLevel: p.runLevel, rageAbility: p.rageAbility, talents: p.talents, kit: kitOf(p.worn, p.cls, p.level), style: p.style }); // (newGame keeps it to the abilities you can use)

/** An item picked up (straight away, mid-run): armour, a shield, a two-handed or a ranged weapon goes on if its slot is
 *  empty and the class can use it; a one-handed weapon never does (main hand or off hand is yours to choose), so it,
 *  and anything else, goes into the bag; with the bag full it's lost. */
export function addItem(p: Profile, it: Item): 'worn' | 'bag' | 'lost' {
  const item = { ...it, id: p.nextItem++ };
  let where: 'worn' | 'bag' | 'lost' = 'lost';
  const empty = item.kind === 'one' || !usable(p.cls, item, p.level) ? undefined : slotsFor(item.kind).find(sl => !p.worn[sl]);
  if (empty) { p.worn[empty] = item; where = 'worn'; }
  else if (p.bag.length < BAG_SIZE) { p.bag.push(item); where = 'bag'; if (compare(p, item) === 'up') p.upgrade = true; }
  saveProfile(p);
  return where;
}

/** After a run (finished, died or quit): keep the level and XP, and note a completed run level. */
export function absorb(p: Profile, s: State) {
  p.level = s.level; p.xp = s.xp;
  saveProfile(p);
}

/** Wear an item from the bag (a one-handed weapon in the hand given, else the main hand); what was worn goes into its
 *  place in the bag. */
export function equip(p: Profile, id: number, slot?: GearSlot) {
  const k = p.bag.findIndex(i => i.id === id);
  if (k < 0) return;
  const item = p.bag[k];
  if (!usable(p.cls, item, p.level)) return; // (the other class's, or a crossbow before level 10: it can't go on)
  const sl = slot && slotsFor(item.kind).includes(slot) ? slot : slotsFor(item.kind)[0], old = p.worn[sl];
  p.worn[sl] = item;
  if (old) p.bag[k] = old; else p.bag.splice(k, 1);
  saveProfile(p);
}

export function discard(p: Profile, id: number) {
  p.bag = p.bag.filter(i => i.id !== id);
  saveProfile(p);
}

/** What an item would replace: what's worn in its slot (for a one-handed weapon, the lower of the two hands, or an empty
 *  one). */
export const against = (p: Profile, it: Item): Item | undefined => {
  const ws = slotsFor(it.kind).map(sl => p.worn[sl]);
  return ws.some(w => !w) ? undefined : ws.reduce((a, b) => (worth(p.cls, b!) < worth(p.cls, a!) ? b : a));
};
/** How much an attribute point is worth to each class, against a point of item level: its main attribute the most (the
 *  Knight's Strength, the Archer's Agility), then Stamina, then the other one, then Spirit. */
export const STAT_WORTH: Record<ClassId, Record<Stat, number>> = {
  knight: { str: 1, sta: 0.5, agi: 0.3, spi: 0.25 },
  archer: { agi: 1, sta: 0.5, str: 0.3, spi: 0.25 },
};
/** An item's worth to a class: its level (armour and damage go with it) plus its attributes, weighted. */
export const worth = (cls: ClassId, it: Item) => it.level + (Object.entries(it.stats) as [Stat, number][]).reduce((t, [k, v]) => t + STAT_WORTH[cls][k] * v, 0);
/** How an item in the bag compares with what's worn in its slot (by worth, so a Knight's Strength counts for more than
 *  Agility, and the other way round for an Archer): up, down or the same (or no: the other class's, which can't be
 *  worn). */
export const compare = (p: Profile, it: Item): 'up' | 'down' | 'same' | 'no' => {
  if (!usable(p.cls, it, p.level)) return 'no';
  const w = against(p, it);
  if (!w) return 'up';
  const d = worth(p.cls, it) - worth(p.cls, w);
  return d > 0.05 ? 'up' : d < -0.05 ? 'down' : 'same';
};

/** Sell all: empty the inventory (everything in it, blues too; what's worn stays). Returns how many went. */
export function sellAll(p: Profile): number {
  const before = p.bag.length;
  p.bag = [];
  saveProfile(p);
  return before - p.bag.length;
}

/** The next run level, and the character level that opens it (for the home screen). */
export function nextRun(p: Profile): { n: number; level: number } | null {
  const n = p.runLevel + 1;
  if (n > RUN.max) return null;
  return { n, level: RUN.level(n) };
}
