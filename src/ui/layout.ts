import type { AbilityId, Weapon } from '../engine/tuning';
import { gameIcon } from './gameIcons';
// The button cluster, Diablo Immortal style: Charge big in the bottom-right corner, the other abilities in an arc
// round it, and the fighting-style button. (Auto attack has no button: it starts by itself.)

/** What each button is called. */
export const NAMES: Record<AbilityId, string> = {
  heroic: 'Heroic Strike', charge: 'Charge', cleave: 'Cleave', rend: 'Rend', sunder: 'Sunder Armour', thunderclap: 'Thunder Clap', overpower: 'Overpower', execute: 'Execute',
  arcane: 'Arcane Shot', concussive: 'Concussive Shot', multishot: 'Multi-Shot', sting: 'Poison Sting', mark: "Hunter's Mark", pierce: 'Piercing Shots', trap: 'Frost Trap', rapidfire: 'Rapid Fire', killshot: 'Kill Shot',
};
/** The Archer's moves: game-icons glyphs (credited) on a painted ground of each move's colour, till icons are drawn for them. */
export const ARCHER_GLYPH: Partial<Record<AbilityId, [string, string]>> = {
  arcane: ['#7a4ad8', '#201040'], concussive: ['#c86a2a', '#3a1608'], multishot: ['#3aa86a', '#0c2a18'], sting: ['#6aa82a', '#16280a'],
  mark: ['#d8a02a', '#3a2606'], trap: ['#6ad8f0', '#0a2a3a'], pierce: ['#2a8ad8', '#0a2040'], rapidfire: ['#e0d040', '#3a3008'], killshot: ['#d83a3a', '#3a0a0a'],
};
/** The buttons' icons: game-icons.net (credited), except Charge's two chevrons, which Steve chose. */
/** Icons rendered from the game's own low-poly models (`tools/icons.ts`, saved by `scripts/make-ability-icons.py`): one
 *  per weapon type (your main hand's type decides). */
/** (Icons are drawn for the Knight's weapons.) */
const ICON_WEAPONS: Weapon[] = ['sword', 'axe', 'mace', 'spear'];
export const ABILITY_ICON = (id: AbilityId, weapon: Weapon = 'sword') => `${import.meta.env.BASE_URL}abilities/${id}_${ICON_WEAPONS.includes(weapon) ? weapon : 'sword'}.webp`;
/** A small second glyph in a move's corner, saying what it does to its target (none now). */
const BADGE: Partial<Record<AbilityId, string>> = {};
/** Twinkles: four-pointed stars round Arcane Shot's arrow (it's imbued with magic). [x, y, size] in a 100 box. */
const TWINKLES: [number, number, number][] = [[22, 24, 13], [78, 20, 9], [80, 70, 12], [30, 78, 8], [52, 12, 6], [88, 45, 6]];
const star = (x: number, y: number, r: number) => `M${x} ${y - r}Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y}Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r}Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y}Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r}Z`;
const EXTRA: Partial<Record<AbilityId, string>> = { arcane: `<svg class="twinkles" viewBox="0 0 100 100"><path d="${TWINKLES.map(([x, y, r]) => star(x, y, r)).join('')}"/></svg>` };

/** The Archer's painted icons (in place of a glyph): Concussive Shot's vortex (scripts/make-vortex.py). */
const PAINTED: Partial<Record<AbilityId, string>> = { concussive: 'concussive' };
export const iconFor = (id: AbilityId, weapon: Weapon = 'sword') => { if (PAINTED[id]) return `<img class="paint" src="${import.meta.env.BASE_URL}abilities/${PAINTED[id]}.webp" alt="">`; const g = ARCHER_GLYPH[id], b = BADGE[id]; return g ? `<span class="paint glyph${b ? ' badged' : ''}" style="--a:${g[0]};--b:${g[1]}">${gameIcon(`ab_${id}`)}${b ? gameIcon(b, 'fxbadge') : ''}${EXTRA[id] ?? ''}</span>` : `<img class="paint" src="${ABILITY_ICON(id, weapon)}" alt="">`; };

/** The cluster sits in the bottom-right corner (300 × 280): Charge big in the corner (dragging it also walks); round
 *  its upper left a fan 120 px out, 34° apart, centred on 135° (straight up-left), so it widens evenly both ways as more
 *  are learned (all four: Heroic Strike 186°, Rend 152°, Cleave 118°, Thunder Clap 84°), 60 px buttons;
 *  the style button (52 px) at the far left. Positions are centres in px from the cluster's bottom-left corner. */
export const CLUSTER = { w: 300, h: 280 };
export const STRIKE = { x: 222, y: 80, size: 104 };
export const SLOT_SIZE = 60;
const at = (r: number, deg: number) => ({ x: Math.round(STRIKE.x + Math.cos(deg * Math.PI / 180) * r), y: Math.round(STRIKE.y + Math.sin(deg * Math.PI / 180) * r) });
/** Overpower and Execute aren't in the cluster: they pop up under the warrior only while they can be used. */
export const POPUPS = ['overpower', 'execute'] as const;
export type ArcAbility = AbilityId;
export const ARC_IDS: ArcAbility[] = ['heroic', 'cleave', 'rend', 'thunderclap'];
export const FAN = { r: 120, step: 34, mid: 135 };
/** Where the abilities you have sit: a fan centred on `FAN.mid`, `FAN.step` apart, in ARC_IDS order (lower left first). */
export const fan = (ids: ArcAbility[]): Partial<Record<ArcAbility, { x: number; y: number }>> =>
  Object.fromEntries(ids.map((id, i) => [id, at(FAN.r, FAN.mid + ((ids.length - 1) / 2 - i) * FAN.step)]));
/** The Archer's: Concussive Shot big in the corner (her first move, as Charge is the Knight's), the rest in the fan,
 *  Rapid Fire and Kill Shot popping up under her. */
export const ARCHER_ARC: ArcAbility[] = ['arcane', 'multishot', 'sting', 'trap'];
export const ARCHER_POPUPS = ['rapidfire', 'killshot'] as const;
/** All four learned. */
export const SLOTS = fan(ARC_IDS) as Record<ArcAbility, { x: number; y: number }>;
/** The pop-ups' row: centred this far (px, to the buttons' centres) under the warrior's feet, 60 px buttons 14 px apart. */
export const PROCS = { below: 90, gap: 14 }; // (under his bars, clear of his feet and of whoever he's fighting)
/** His frame and his target's (their tops): this many px under his feet (negative: beside his legs, so their bars clear the
 *  ability cluster). */
export const VITALS_BELOW = -34;
/** The fighting-style button (shown once you have a second style's weapons and level): tap for the next style. */
export const STYLE_BTN = { x: 30, y: 192, size: 52 };
