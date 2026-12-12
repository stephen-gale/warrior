import * as THREE from 'three';
import { heightAt } from './ui/terrain';
// Fonts (bundled, so it works offline): Cinzel for titles, banners and buttons; Alegreya Sans for the rest.
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya-sans/latin-800.css';
// The loop: a fixed 60 Hz simulation with rendering interpolated between ticks (smooth on 90/120 Hz screens too),
// plus hit-stop (the world freezes for a beat on a big hit) and slow motion after a parry.
import { MAX_LEVEL, MOB, RUN, SHRINE, con, mobScale, questLevel, xpFor, type QuestDef, SHRINE_NAMES, CLASS_TALENTS, addFx, canLearn, defence, talentFx, mods, pointsAt, runOpen, spent, tierOpen, xpToNext } from './engine/talents';
import { ARMOUR_SLOTS, CLASS_NAMES, QUIVER_LEVEL, CLASSES, KIND_NAMES, SLOT_NAMES, STAT_NAMES, STYLE_NAMES, armourType, baseLine, baseStat, gearFxOf, kitOf, onlyFor, slotsFor, statLine, statText, stylesOf, usable, type ClassId, type GearSlot, type Item, type Stat, type Style } from './engine/loot';
import { canTake, giverAt, setStyle, newGame, objective, objectives, questDef, step } from './engine/sim';
import { WORLD_SEED, cellProps, zone } from './engine/world';
import { ABILITIES, CLASS_ABILITIES, PASSIVES, ENEMY_NAMES, GCD, HEARTH, isBoss, MOUNT_LEVEL, STYLE_LEVEL, TICK, type AbilityId, type EnemyType, type Weapon } from './engine/tuning';
import { talentIcon } from './ui/talentIcons';
import { BAG_SIZE, NAME_MAX, absorb, addItem, buildOf, cleanName, compare, discard, equip, loadProfile, nameOf, nextRun, randomName, saveProfile, sellAll, against } from './ui/profile';
import { itemIcon, slotIcon } from './ui/itemIcons';
import { ICON_AUTHORS, gameIcon } from './ui/gameIcons';
import { Face, Portrait, TargetFace } from './ui/portrait';
import { formatTime, freezeStats, getAccountStats, getStats, saveStats, track, trackRunEnd, trackRunStart, trackTime } from './ui/stats';
import type { Input, State } from './engine/types';
import { groundOf, hushAudio, isMuted, setMuted, setMusic, sfx, unlockAudio } from './ui/audio';
import { Controls } from './ui/input';
import { ABILITY_ICON, ARC_IDS, ARCHER_ARC, ARCHER_POPUPS, NAMES, iconFor, POPUPS, PROCS, STRIKE, STYLE_BTN, VITALS_BELOW, fan } from './ui/layout';
import { figureOf, loadModels, type ModelKey } from './ui/models';
import { View, SHRINE_COLOUR, LOOT_COLOURS, enemyFigure, idleClip } from './ui/view';
import { MiniMap, type Goal, type Mark } from './ui/minimap';
import type { GiverMark } from './ui/folk';
import { GIVER_SPOTS, inTown } from './engine/town';
import { applyBundle, isNewer, lastPushedAt, onSync, pullBundle, pushNow, type SyncResult } from './ui/cloud';
import { checkToken, getToken, setToken } from './ui/github';
import { clearRun, loadRun, saveRun, type RunSave } from './ui/runSave';
import { characters, deleteCharacter, isStale, newCharacter, renameCharacter, selectCharacter } from './ui/roster';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const overlay = $('overlay'), banner = $('banner'), buffEl = $('buff');
const frames = $('frames'), rageFill = $('ragefill'), hpFill = $('hpfill'), hpText = $('hptext'), lvl = $('lvl'), xpFill = $('xpfill');
const questsEl = $('quests'), hearthBtn = $('hearth'), targetEl = $('target'), tgtFill = $('tgtfill'), tgtHp = $('tgthp'), tgtName = $('tgtname'), tgtLvl = $('tgtlvl'), castbar = $('castbar'), errEl = $('err'), questCard = $('questcard');
const bStyle = $('b-style'), bStrike = $('b-charge'); // (the big button: Charge)
const procs = $('procs'), swingBar = document.querySelector('#vitals .swing') as HTMLElement, swingFill = $('swingfill');
/** Camera: behind him (WoW's third person) or the original top-down view; kept in the browser (Settings → Camera). */
const CAMERA_KEY = 'warrior-camera';
const cameraMode = (): 'behind' | 'top' => (localStorage.getItem(CAMERA_KEY) === 'top' ? 'top' : 'behind');
/** Camera zoom, 70–160% (more is closer: the camera's distance is divided by it), in steps of 10; kept in the browser. */
/** The mini map turns with the view, unless set to keep north up (Settings → Mini map). */
const MAP_KEY = 'warrior-mapnorth';
/** The waypoint arrow at the screen's edge pointing to the quest: off unless switched on (Settings → Waypoint arrow). */
const GUIDE_KEY = 'warrior-guide';
const guideOn = () => localStorage.getItem(GUIDE_KEY) === '1';
const mapNorth = () => localStorage.getItem(MAP_KEY) === '1';
const ZOOM_KEY = 'warrior-zoom', ZOOM = { min: 0.7, max: 1.6, step: 0.1 };
const zoomLevel = () => { const z = Number(localStorage.getItem(ZOOM_KEY)); return z >= ZOOM.min && z <= ZOOM.max ? z : 1; };
/** The class being played (fixed for the page: switching characters reloads). */
const CLS = loadProfile().cls;
/** Its moves, and its big button's: Charge, or the Archer's Arcane Shot (on the same big button). */
const MY_IDS: readonly AbilityId[] = CLASS_ABILITIES[CLS], BIG: AbilityId = CLS === 'archer' ? 'concussive' : 'charge';
const abilityBtn = Object.fromEntries(MY_IDS.map(id => [id, $(id === BIG ? 'b-charge' : `b-${id}`)])) as Record<AbilityId, HTMLElement>;
// (the other class's buttons stay hidden)
for (const el of document.querySelectorAll<HTMLElement>('#buttons .ab, #procs .ab')) if (!Object.values(abilityBtn).includes(el)) el.classList.add('hidden', 'other');
const MY_ARC: readonly AbilityId[] = CLS === 'archer' ? ARCHER_ARC : ARC_IDS, MY_POPS: readonly AbilityId[] = CLS === 'archer' ? ARCHER_POPUPS : POPUPS;
/** Run levels are written in Roman numerals (Run II), so they're never confused with the character's level. */
/** A moment of slow motion (on a parry). */
const SLOWMO = { time: 0.25, scale: 0.4 };
const roman = (n: number) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] ?? String(n);

/** Menu icons (game-icons.net, credited). */
const STATS_ICON = gameIcon('stats'), SETTINGS_ICON = gameIcon('settings');
const SPEAKER = (off: boolean) => gameIcon(off ? 'muted' : 'sound');

/** New town's icon: two crossed swords. */
const SWORDS = gameIcon('start', 'swords');
/** HTML-safe text (names are typed in). */
const esc = (t: string) => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** A die (roll another name). */
const DICE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8.5" cy="8.5" r="1.6"/><circle cx="15.5" cy="8.5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="8.5" cy="15.5" r="1.6"/><circle cx="15.5" cy="15.5" r="1.6"/></svg>`;
/** A close cross (top right of a screen). */
const CLOSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.6 4.2 12 10.6l6.4-6.4 1.4 1.4-6.4 6.4 6.4 6.4-1.4 1.4-6.4-6.4-6.4 6.4-1.4-1.4 6.4-6.4-6.4-6.4z"/></svg>`;
/** The Hearthstone: a smooth grey-blue stone with a glowing rune on it (our own drawing). */
const HEARTH_ICON = `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="hs" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#c9d2dc"/><stop offset=".6" stop-color="#7d8b9a"/><stop offset="1" stop-color="#3c4652"/></radialGradient><radialGradient id="hg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#d8f0ff"/><stop offset=".5" stop-color="#5fb0ff"/><stop offset="1" stop-color="#1e5fbf" stop-opacity="0"/></radialGradient></defs>`
  + `<path d="M32 6C46 6 56 16 57 31 58 47 47 58 32 58 17 58 6 47 7 31 8 16 18 6 32 6Z" fill="url(#hs)" stroke="#1b2028" stroke-width="3"/>`
  + `<circle cx="32" cy="33" r="17" fill="url(#hg)" opacity=".85"/>`
  + `<path d="M32 19c7 0 12 5 12 12 0 5-4 9-9 9-4 0-7-3-7-6.5 0-3 2.5-5.5 5.5-5.5 2.4 0 4 1.8 4 3.8" fill="none" stroke="#eaf6ff" stroke-width="3.6" stroke-linecap="round"/></svg>`;


// Fill the buttons with their icons, and put them in their places (src/ui/layout.ts).
let iconWeapon: Weapon = 'sword';
/** The on-next-attack moves (Heroic Strike, Cleave; Arcane Shot, Multi-Shot) glow while they wait for the swing or
 *  shot, and always for at least QUEUE_SHOW_MS: pressed just as it was due (or to start the fight) it went off the same
 *  moment, so the glow never showed, and it seemed to come and go. */
const ON_NEXT: AbilityId[] = ['heroic', 'cleave', 'arcane', 'multishot'];
const QUEUE_SHOW_MS = 450;
const queuedUntil: Partial<Record<AbilityId, number>> = {}, wasNext: Partial<Record<AbilityId, boolean>> = {};
function dressButtons(weapon: Weapon = 'sword') {
  for (const id of MY_IDS) {
    const el = abilityBtn[id];
    el.querySelectorAll(':scope > svg, :scope > img, :scope > .paint').forEach(n => n.remove());
    el.insertAdjacentHTML('beforeend', iconFor(id, weapon));
    el.setAttribute('aria-label', NAMES[id]);
  }
}
dressButtons();
// Sound starts on the first touch anywhere (browsers need one), so the menus have sound too.
addEventListener('pointerdown', () => unlockAudio(), { once: true, capture: true });
const at = (el: HTMLElement, x: number, y: number) => { el.style.left = `${x}px`; el.style.bottom = `${y}px`; };
/** The abilities you have, fanned out evenly round the Charge button (redone when you learn one). Until Charge is
 *  learned, Heroic Strike takes the big button's place and size; when Charge comes, it glides out to its place in the
 *  fan (the buttons ease between places: `#buttons.anim`). */
let arcKey = '';
function placeArc(known: AbilityId[], heroicBig = false) {
  const k = `${known.join()}|${heroicBig}`; if (k === arcKey) return; arcKey = k;
  const inFan = heroicBig ? known.filter(id => id !== 'heroic') : known, pos = fan(inFan);
  for (const id of inFan) { at(abilityBtn[id], pos[id]!.x, pos[id]!.y); abilityBtn[id].classList.remove('big'); }
  if (heroicBig) { at(abilityBtn.heroic, STRIKE.x, STRIKE.y); abilityBtn.heroic.classList.add('big'); }
}
setTimeout(() => $('buttons').classList.add('anim'), 2500); // (no gliding as the game first lays them out)
function placeButtons() {
  at(bStrike, STRIKE.x, STRIKE.y);
  placeArc([...MY_ARC]);
  procs.style.gap = `${PROCS.gap}px`;
  at(bStyle, STYLE_BTN.x, STYLE_BTN.y);
}
placeButtons();

document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());

declare global { interface Window { __game?: () => State; __set?: (fn: (s: State) => void) => void; __tp?: (x: number, z: number) => void; __zone?: () => unknown; __drop?: () => void; __doll?: (k: string) => void } }

async function start() {
  overlay.classList.add('on');
  overlay.innerHTML = `<img class="logo" src="${import.meta.env.BASE_URL}logo.webp" alt=""><h1>Farstead</h1><div class="bar"><i id="load"></i></div>`;
  // Progress saved to GitHub from another device: if it's newer than this one's, take it and start again with it.
  if (getToken()) {
    const remote = await Promise.race([pullBundle().catch(() => null), new Promise<null>(r => setTimeout(() => r(null), 5000))]);
    if (remote && isNewer(remote)) { applyBundle(remote); location.reload(); return; }
  }
  await loadModels(import.meta.env.BASE_URL, (d, t) => { $('load').style.width = `${d / t * 100}%`; });

  const view = new View(canvas, $('pops'), WORLD_SEED);
  view.setClass(loadProfile().cls); // (the Knight, or the Archer)
  const minimap = new MiniMap($('minimap') as HTMLCanvasElement);
  /** On the maps: shrines not yet used, and loot lying about to pick up (not a quest's reward, which comes to you). */
  const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
  const mapMarks = (): Mark[] => {
    const z = zone(state.worldSeed), used = new Set(state.shrines.filter(s => s.used).map(s => s.id));
    return [
      ...z.shrines.filter(s => !used.has(s.id)).map(s => ({ x: s.x, z: s.z, kind: 'shrine' as const, colour: hex(SHRINE_COLOUR[s.kind]) })),
      ...state.loot.filter(l => l.reward === undefined).map(l => ({ x: l.pos.x, z: l.pos.z, kind: 'loot' as const, colour: hex(LOOT_COLOURS[l.item.rarity ?? 'green'].beam) })),
      // The quest givers, as one mark (they stand close together): a gold ? if one has a quest done, else a gold ! if one
      // has a quest you can take, else a grey ? (yours, not yet done).
      ...(giverGlyph() ? [{ ...giversAt(), kind: 'giver' as const, ...giverGlyph()! }] : []),
    ];
  };
  /** Where to go: the quest's objectives; a giver's shows their ! or ? (so it's clear it's them). */
  const mapGoals = (): Goal[] => {
    const town = zone(state.worldSeed).town, goals = objectives(state, false);
    const mine = goals.filter(o => !town.givers.some(g => g.x === o.x && g.z === o.z));
    const g = giverGlyph();
    return mine.length < goals.length && g ? [...mine, { ...giversAt(), glyph: g.glyph }] : mine;
  };
  /** Where the givers stand (their middle), and the mark they share on the maps. */
  const giversAt = () => { const gs = state.givers.map((_, k) => giverAt(state, k)); return { x: gs.reduce((a, g) => a + g.x, 0) / gs.length, z: gs.reduce((a, g) => a + g.z, 0) / gs.length }; };
  const giverGlyph = (): { glyph: string; colour: string } | null =>
    state.givers.some(g => g.status === 'done') ? { glyph: '?', colour: '#ffd200' }
      : state.givers.some(g => g.status === 'offer') && canTake(state) ? { glyph: '!', colour: '#ffd200' }
      : state.givers.some(g => g.status === 'taken') ? { glyph: '?', colour: '#a8a8a8' } : null;
  // Tap the mini map: the whole map takes over the screen (the game waits); × or a tap closes it.
  const worldmap = $('worldmap');
  $('minimap').addEventListener('click', () => {
    if (paused || state.phase !== 'fight') return;
    paused = true; worldmap.hidden = false;
    minimap.drawAll(worldmap.querySelector('canvas')!, state.player.pos, state.player.facing, mapGoals(), mapMarks());
  });
  worldmap.addEventListener('click', () => { worldmap.hidden = true; paused = false; last = performance.now(); });
  /** What a level brings that you didn't have: an ability, a fighting style or the horse. */
  const LEARN_LINE: Record<string, string> = {
    heroic: 'Your next swing hits harder', charge: 'Rush an enemy and stun it', cleave: 'Your next swing hits two',
    rend: 'Your target bleeds', thunderclap: 'Hit and slow all around you', overpower: 'After a dodge or parry: a heavy blow',
    arcane: 'An instant, heavy shot', concussive: 'Slow your target and gain Focus', multishot: 'Shoot your target and two near it', sting: 'Your target is poisoned',
    mark: 'Arcane Shot makes its target take more damage', rapidfire: 'After a crit: another quick shot', pierce: 'Auto Shot carries on into the next enemy', sunder: 'Heroic Strike makes its target take more damage', killshot: 'Finish a target under 20% health', trap: 'A trap that slows enemies\' attacks', quiver: 'Wear a quiver',
    execute: 'Finish a target under 20% health', two: 'Two-handed weapons', dual: 'A weapon in each hand', riding: 'Run a moment to mount up',
  };
  const learnedAt = (level: number) => [
    ...MY_IDS.filter(id => ABILITIES[id].level === level).map(id => ({ icon: iconFor(id, mods(state).weapon), name: NAMES[id], kind: 'New ability', line: LEARN_LINE[id] })),
    ...PASSIVES[CLS].filter(id => ABILITIES[id].level === level).map(id => ({ icon: iconFor(id, mods(state).weapon), name: NAMES[id], kind: 'Learned', line: LEARN_LINE[id] })),
    ...(CLS === 'archer' && level === QUIVER_LEVEL ? [{ icon: gameIcon('quiver'), name: 'Quiver', kind: 'New slot', line: LEARN_LINE.quiver }] : []),
    ...(CLS === 'archer' ? [] as const : ['two', 'dual'] as const).filter(st => STYLE_LEVEL[st] === level).map(st => ({ icon: gameIcon(`style_${st}`), name: STYLE_NAMES[st], kind: 'New fighting style', line: LEARN_LINE[st] })),
    ...(level === MOUNT_LEVEL ? [{ icon: gameIcon('riding'), name: 'Riding', kind: 'Learned', line: LEARN_LINE.riding }] : []),
  ];
  /** The next thing a level will bring after `level`: its level and name. */
  const nextLearned = (level: number) => {
    const all = [...[...MY_IDS, ...PASSIVES[CLS]].map(id => ({ level: ABILITIES[id].level, name: NAMES[id] })),
      ...(CLS === 'archer' ? [] : [{ level: STYLE_LEVEL.two, name: STYLE_NAMES.two }]), (CLS === 'archer' ? { level: QUIVER_LEVEL, name: 'Quiver' } : { level: STYLE_LEVEL.dual, name: STYLE_NAMES.dual }), { level: MOUNT_LEVEL, name: 'Riding' }];
    return all.filter(a => a.level > level).sort((a, b) => a.level - b.level)[0];
  };
  const learnQueue: ReturnType<typeof learnedAt> = [];
  let learnOpen = false, learnSoon = false;
  const learnEl = $('learned');
  /** Pause and show the next thing learned; × or OK carries on (or shows the next). */
  function showLearned() {
    const n = learnQueue.shift();
    if (!n || state.phase !== 'fight') { learnQueue.length = 0; return; }
    if (paused && !learnOpen) { learnQueue.unshift(n); setTimeout(showLearned, 500); return; } // (a menu's open: wait)
    learnOpen = true; paused = true;
    const nx = nextLearned(state.level);
    learnEl.innerHTML = `<div class="card"><button class="x" aria-label="Close">×</button><p class="kind">${n.kind}</p><div class="ic">${n.icon}</div><h2>${n.name}</h2><p>${n.line}</p>${nx ? `<p class="next">Next move learned at level ${nx.level}: ${nx.name}</p>` : ''}<button class="ok">OK</button></div>`;
    learnEl.hidden = false;
    const close = () => { learnEl.hidden = true; if (learnQueue.length) { learnOpen = false; paused = false; showLearned(); return; } learnOpen = false; paused = false; last = performance.now(); };
    learnEl.querySelector('.x')!.addEventListener('click', close); learnEl.querySelector('.ok')!.addEventListener('click', close);
  }
  view.cameraMode = cameraMode(); view.zoom = 1 / zoomLevel();
  /** The stick pushes relative to the camera: up the screen is the way it looks (north, top-down). The camera's way is
   *  taken when the push starts and kept till you let go, so as the camera swings round behind him a held push keeps
   *  him running straight, never chasing the camera round in circles. */
  let frameYaw: number | null = null;
  const toWorld = (i: Input): Input => {
    const pushing = i.move.x !== 0 || i.move.z !== 0;
    if (!pushing) frameYaw = null; else frameYaw ??= view.camYaw;
    const yaw = frameYaw ?? view.camYaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), { x, z } = i.move;
    return { ...i, move: { x: -fz * x - fx * z, z: fx * x - fz * z } };
  };
  const taps = Object.fromEntries(MY_IDS.filter(id => id !== BIG).map(id => [id, abilityBtn[id]]));
  const controls = new Controls($('stickzone'), $('stick'), $('knob'), { big: bStrike, style: bStyle, ...taps });
  controls.keyIds = MY_IDS; controls.big = BIG;
  controls.onFirstTouch = unlockAudio;
  controls.enemyAt = (x, y) => view.enemyAt(x, y);
  controls.npcAt = (x, y) => {
    if (paused || state.phase !== 'fight') return false;
    const spot = view.giverAt(x, y), k = state.givers.findIndex((g, j) => (g.at ?? j) === spot);
    if (spot === null || k < 0) return false; // (a giver's spot no one's giving quests at just now)
    const at = giverAt(state, k), p = state.player.pos;
    if (Math.hypot(at.x - p.x, at.z - p.z) > HEARTH.talk) showErr('You are too far away!');
    else openQuest(k, true);
    return true;
  };
  controls.lookAbove = () => (view.cameraMode === 'behind' ? view.overHead().y : -1); // (the top-down view doesn't turn)
  controls.onLook = d => view.look(d);
  const resize = () => view.resize(innerWidth, innerHeight);
  addEventListener('resize', resize); resize();

  let seed = (Date.now() % 100000) + 1;
  let state = newGame(seed), prev = state;
  let acc = 0, hitstop = 0, slowmo = 0, paused = true;
  /** The last boss slain, and a boss's name with its article ("The Chieftain", "The Lich"). */
  let lastBoss: EnemyType = 'chieftain';
  const bossName = (b: EnemyType) => (ENEMY_NAMES[b].startsWith('The ') ? ENEMY_NAMES[b] : `The ${ENEMY_NAMES[b]}`);
  view.reset(state);
  if (location.hash.includes('autotest')) { window.__game = () => state; (window as unknown as { __view: unknown; __THREE: unknown }).__view = view; (window as unknown as { __THREE: unknown }).__THREE = THREE; window.__set = fn => { fn(state); prev = state; }; window.__tp = (x, z) => { state.player.pos = { x, z }; prev = state; view.reset(state); }; window.__zone = () => zone(state.worldSeed); (window as unknown as { __h: unknown }).__h = heightAt; (window as unknown as { __props: unknown }).__props = (cx: number, cz: number) => cellProps(state.worldSeed, cx, cz);
    // A green dropping 6 m ahead of the warrior, to see its flight.
    window.__doll = (k: string) => { dollKey = k as ModelKey; characterScreen(); };
    window.__drop = () => { const p = state.player.pos, to = { x: p.x + 2, z: p.z - 3 }; state.loot.push({ id: 990, pos: to, item: { id: 990, kind: 'feet', name: 'Recruit\'s Sabatons of the Wolf', level: 3, armour: 4, suffixes: ['of the Wolf'], stats: { agi: 1, spi: 1 } } }); prev = state; view.launch(990, p.x - 2, p.z - 7, to.x, to.z); }; }

  const showBanner = (text: string, sub = '') => {
    banner.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
    banner.classList.toggle('levelup', !!sub);
    banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show');
  };

  /** A red line at the top, as WoW's errors ("You are too far away!"), fading after a moment. */
  const showErr = (text: string) => { errEl.textContent = text; errEl.classList.remove('show'); void errEl.offsetWidth; errEl.classList.add('show'); };

  // Quests: three givers in town, each with a quest on offer (!); taken ones are listed on the right (a grey ? over the
  // giver till done, then a gold ? to hand it in). Tap a giver to see theirs: Accept, or Complete Quest.
  /** What a quest asks, and how far along it is. */
  const askLine = (q: QuestDef) => q.kind === 'collect' ? `Collect ${q.need} ${q.items.toLowerCase()}` : q.kind === 'slay' ? `Slay ${q.need} ${q.items.split(' ')[0].toLowerCase()}` : `Defeat ${q.items.replace(/^The /, 'the ')}`;
  const goalLine = (q: QuestDef, have: number) => q.kind === 'boss' ? `${q.item} slain: ${have}/1` : `${q.items}: ${Math.min(have, q.need)}/${q.need}`;
  const questXp = (q: QuestDef) => { const ql = questLevel(state.runLevel); return Math.round(q.xp * mobScale(ql).xp * xpFor(ql, state.level, true)); };
  /** Inputs from the HUD, handed to the next tick: a giver spoken to, the Hearthstone used. */
  let pendingTalk: number | null = null, pendingHearth = false;
  const closeQuest = () => { questCard.hidden = true; paused = false; last = performance.now(); };
  /** A quest's card: what it asks (and how far along, if taken) and its reward; by its giver, Accept or Complete Quest. */
  const openQuest = (k: number, byGiver: boolean) => {
    const g = state.givers[k], q = questDef(state, g.quest);
    const act = byGiver && g.status === 'offer' && canTake(state) ? 'Accept' : byGiver && g.status === 'done' ? 'Complete Quest' : '';
    paused = true;
    questCard.innerHTML = `<div class="card"><button class="x" aria-label="Close">×</button><p class="kind">${g.status === 'done' ? 'Quest complete' : 'Quest'}</p><h2>${q.name}</h2>`
      + `<p>${askLine(q)}</p>${g.status !== 'offer' ? `<p class="prog${g.status === 'done' ? ' done' : ''}">${goalLine(q, g.have)}</p>` : ''}`
      + `<p class="reward">Reward: <b>${questXp(q)} XP</b> and an item</p><button class="ok">${act || 'OK'}</button></div>`;
    questCard.hidden = false;
    questCard.querySelector('.x')!.addEventListener('click', closeQuest);
    questCard.querySelector('.ok')!.addEventListener('click', () => { if (act) pendingTalk = k; else sfx.pick(); closeQuest(); });
    sfx.learn();
  };
  /** The quest log, right side: each taken quest's name and how it's going (redrawn only when that changes). */
  let questsKey = '';
  const drawQuests = () => {
    const list = state.givers.map((g, k) => ({ g, k })).filter(x => x.g.status !== 'offer');
    const key = list.map(x => `${x.k}:${x.g.quest}:${x.g.have}:${x.g.status}`).join('|');
    if (key === questsKey) return;
    questsKey = key;
    questsEl.innerHTML = list.map(({ g, k }) => { const q = questDef(state, g.quest); return `<button class="q${g.status === 'done' ? ' done' : ''}" data-giver="${k}"><b>${q.name}</b><span>${g.status === 'done' ? 'Complete' : goalLine(q, g.have)}</span></button>`; }).join('');
  };
  questsEl.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-giver]'); if (b && !paused && state.phase === 'fight') openQuest(Number(b.dataset.giver), false); });
  hearthBtn.innerHTML = HEARTH_ICON;
  hearthBtn.addEventListener('click', () => { if (!paused && state.phase === 'fight') pendingHearth = true; });

  const pauseBtn = $('pause'), statsBtn = $('statsbtn');
  // Stats: a bar-chart button in the top right of the home screen.
  // Settings: the gear top right of the home screen (and the pause menu), holding Stats and Credits.
  statsBtn.innerHTML = SETTINGS_ICON; statsBtn.setAttribute('aria-label', 'Settings');
  statsBtn.addEventListener('click', () => settingsScreen());
  let runTime = 0;
  const profile = loadProfile();
  /** Talent points to spend. */
  const freePoints = () => pointsAt(profile.level) - spent(profile.talents);
  /** Show a screen in the overlay; `page` screens scroll from the top (Character, Talents). */
  /** Mute or unmute, swapping just the button's icon. */
  const toggleMute = () => {
    setMuted(!isMuted());
    for (const id of ['mute', 'gmute']) { const b = document.getElementById(id); if (b) { b.innerHTML = SPEAKER(isMuted()); b.setAttribute('aria-label', isMuted() ? 'Unmute' : 'Mute'); } }
  };
  // (The one in a run, beside pause.)
  { const g = $('gmute'); g.innerHTML = SPEAKER(isMuted()); g.setAttribute('aria-label', isMuted() ? 'Unmute' : 'Mute'); g.addEventListener('click', toggleMute); }
  let portrait: Portrait | null = null; // the paper doll's 3D knight, while the Character screen is up
  /** `refresh`: the same screen updated (a talent picked, an item equipped): no entrance animation, and it stays
   *  scrolled where it was. */
  const show = (html: string, page = false, refresh = false) => {
    portrait?.dispose(); portrait = null;
    const scroll = overlay.scrollTop;
    overlay.innerHTML = html; overlay.classList.add('on'); overlay.classList.toggle('page', page);
    overlay.scrollTop = refresh ? scroll : 0;
    overlay.classList.remove('enter');
    if (!refresh) { void overlay.offsetWidth; overlay.classList.add('enter'); } // ease in
  };
  // The run in progress is kept in the browser (and with it on GitHub) so you carry on where you left off.
  let live = false; // a run is under way
  // Another copy of the game open on this phone (an old tab, or the app from before the move to /farstead/: they share
  // this browser's saves) that changed character: this one is stale, so it reloads rather than writing its old run or
  // level over the other character's (an Archer once came back level 17 with the Knight's run that way).
  const stale = () => { if (isStale()) { location.reload(); return true; } return false; };
  window.addEventListener('storage', e => { if (e.key === 'warrior-roster') stale(); });
  const keepRun = () => { if (live && !ended && state.phase === 'fight' && !stale()) saveRun({ state, runTime, runLost }); };
  // If the phone takes the graphics away (WebGL context lost: low memory, or the app left in the background), the scene
  // goes black. Keep the run, and reload once the graphics come back, carrying on where you were.
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); keepRun(); });
  canvas.addEventListener('webglcontextrestored', () => { keepRun(); location.reload(); });
  /** Carry on a saved run: just as it was, paused, with the character's talents and gear as they are now (they may have
   *  changed on another device). */
  const resumeRun = (r: RunSave) => {
    statsBtn.classList.add('hidden');
    ended = false; live = true; runLost = r.runLost; runTime = r.runTime;
    state = r.state; seed = state.seed;
    state.talents = { ...profile.talents }; state.rageAbility = profile.rageAbility ?? state.rageAbility;
    state.cls = profile.cls; state.player.shotT ??= 0;
    state.kit = kitOf(profile.worn, profile.cls, profile.level); if (!stylesOf(state.kit, state.level).includes(state.style)) state.style = 'shield';
    state.gear = gearFxOf(state.kit, state.style); state.fx = addFx(talentFx(state.talents, profile.cls), state.gear);
    const max = mods(state).maxHp; state.player.maxHp = max; state.player.hp = Math.min(max, state.player.hp);
    prev = state; view.reset(state); view.dress(profile.worn, state.style);
    document.body.classList.remove('menu'); pauseBtn.classList.remove('hidden');
    // Straight back in (as WoW's logging back in), unless something's fighting him: then the pause menu, to choose when.
    if (fighting()) { paused = true; pauseMenu(); } else { paused = false; overlay.classList.remove('on', 'page'); } // (the loading card goes; the frame clock starts below, after this runs at load)
  };
  /** Whether anything's fighting him (not just standing about at its camp, or walking home). */
  const fighting = () => state.enemies.some(e => !['lying', 'spawn', 'idle', 'home', 'dead'].includes(e.state));
  /** Paused by going to the background (not by him): back in, it carries on by itself if he's safe. */
  let autoPaused = false;
  /** A newer version deployed while he's in a run: it's loaded at the home screen, never mid-run. */
  let updateReady = false;
  /** Start Run: a loading card first (the new map takes a moment to lay out), painted before the work begins. */
  let starting = false;
  const startRun = () => {
    if (starting) return;
    starting = true; unlockAudio();
    // (Then the map's laid out and its scenery and folk load; the town's name comes once you're there.)
    show(`<h1 id="loadname">Writing your adventure</h1><div class="bar"><i class="busy"></i></div>`);
    requestAnimationFrame(() => setTimeout(() => {
      seed = (Math.floor(Math.random() * 1e9) % 1000000) + 1;
      zone(seed); // (lays the map out)
      requestAnimationFrame(() => setTimeout(() => { void beginRun().finally(() => { starting = false; }); }, 0));
    }, 0));
  };
  const beginRun = async () => {
    live = true;
    statsBtn.classList.add('hidden');
    // A new map every run: the world's seed is the run's seed.
    ended = false; runLost = 0;
    state = newGame(seed, seed, buildOf(profile)); prev = state; view.reset(state); view.dress(profile.worn, state.style); runTime = 0;
    paused = true;
    await view.prepare(state); // (the town's scenery and folk, so nothing pops in)
    trackRunStart();
    overlay.classList.remove('on', 'page'); document.body.classList.remove('menu'); pauseBtn.classList.remove('hidden'); paused = false;
    // The town you're setting out from, then the first quest, and where (Run II and up).
    showBanner(zone(state.worldSeed).town.name, state.runLevel > 1 ? `Town · Run ${roman(state.runLevel)}` : 'Town');
  };
  /** The run is over (complete, died or quit): the character keeps its XP and what it found. */
  let ended = false;
  const endRun = () => { if (ended || stale()) return; ended = true; live = false; clearRun(); absorb(profile, state); void pushNow(); };
  let runLost = 0; // greens left behind this run because the bag was full
  const xpBar = () => profile.level >= MAX_LEVEL ? '' : `<div class="bar lvlbar"><i style="width:${profile.xp / xpToNext(profile.level) * 100}%"></i></div>`;
  /** An item's name in its rarity's colour (green, or blue for the Chieftain's rares). */
  const green = (it: Item) => `<b class="${it.rarity ?? 'green'}">${it.name}</b>`;
  // Home: the character's level, New town (start a run), the run level, Character and Talents; Stats top right.
  /** `swap`: only the run level changed (the chevrons), so redraw in place and move just its text. */
  const title = (swap = false) => {
    if (updateReady) { location.reload(); return; } // (a newer version: loaded now, between runs)
    paused = true; questCard.hidden = true;
    pauseBtn.classList.add('hidden');
    const free = freePoints(), rl = profile.runLevel, nx = nextRun(profile);
    const canDown = rl > 1, canUp = !!nx && runOpen(nx.n, profile.level);
    // The run level switcher only shows once there's more than one level to pick from.
    const levels = canDown || canUp;
    show(`<button id="mute" class="corner" aria-label="${isMuted() ? 'Unmute' : 'Mute'}">${SPEAKER(isMuted())}</button><div class="home"><img class="logo" src="${import.meta.env.BASE_URL}logo.webp" alt=""><h1>Farstead</h1><div class="char"><b class="cname">${esc(nameOf(profile))}</b>Level ${profile.level} ${CLASS_NAMES[profile.cls]}${xpBar()}</div></div>
      <button id="go" class="start">${SWORDS}<span>New town</span></button>
      ${levels ? `<div class="runlevel${swap ? ' swap' : ''}"><button id="rldown" class="arrow" ${canDown ? '' : 'disabled'} aria-label="Lower run level">‹</button>
        <div><b>Run ${roman(rl)}</b><small class="con ${con(questLevel(rl), profile.level)}">Level ${RUN.level(rl)}–${RUN.level(rl) + MOB.band}</small></div>
        <button id="rlup" class="arrow" ${canUp ? '' : 'disabled'} aria-label="Raise run level">›</button></div>` : ''}
      <div class="row homerow"><button id="charbtn" class="alt${profile.upgrade || free > 0 ? ' dot' : ''}">Character</button></div>
      <button id="chars" class="alt">Change character</button>`, false, swap);
    if (levels) $('rldown').addEventListener('click', () => { if (canDown) { profile.runLevel--; saveProfile(profile); title(true); } });
    if (levels) $('rlup').addEventListener('click', () => { if (canUp) { profile.runLevel++; saveProfile(profile); title(true); } });
    $('charbtn').addEventListener('click', () => characterScreen());
    $('chars').addEventListener('click', () => charactersScreen());
    document.body.classList.add('menu');
    $('mute').addEventListener('click', toggleMute);
    $('go').addEventListener('click', startRun);
    statsBtn.classList.remove('hidden');
  };

  // Character (home screen and pause menu): a paper doll with the six slots round the warrior, stats under it, then
  // the inventory as a grid of icons, each with a green up or red down arrow for a higher or lower item level than
  // what's worn. Tap an item to compare it and put it on; Sell all empties it (after an "Are you sure?").
  let charFrom: 'home' | 'pause' = 'home';
  let dollKey: ModelKey = 'knight'; // (autotest can show another model here, to check proportions)
  /** Gear changed mid-run: the run picks it up straight away. */
  const applyGear = (live = charFrom === 'pause') => {
    if (!live) return;
    state.kit = kitOf(profile.worn, profile.cls, profile.level);
    if (!stylesOf(state.kit, state.level).includes(state.style)) state.style = 'shield';
    state.gear = gearFxOf(state.kit, state.style);
    view.dress(profile.worn, state.style);
    state.fx = addFx(talentFx(state.talents, profile.cls), state.gear);
    const max = mods(state).maxHp;
    state.player.hp = Math.min(max, Math.max(1, state.player.hp + max - state.player.maxHp)); state.player.maxHp = max;
    prev = state;
  };
  const LEFT: GearSlot[] = ['head', 'shoulders', 'chest'], RIGHT: GearSlot[] = ['hands', 'legs', 'feet'];
  /** The weapon slots under the doll (the main hand serves both sword and shield and dual wield); those of the style in
   *  use are lit. */
  const WEAPON_ROW: Record<ClassId, GearSlot[]> = { knight: ['main', 'shield', 'off', 'two'], archer: ['ranged', 'quiver'] };
  /** The Knight's styles, by the slot whose Equip button picks it (shield first: known from level 1). */
  const STYLE_OF: Partial<Record<GearSlot, Style>> = { shield: 'shield', two: 'two', off: 'dual' };
  const STYLE_USES: Record<ClassId, Record<Style, GearSlot[]>> = {
    knight: { shield: ['main', 'shield'], two: ['two'], dual: ['main', 'off'] },
    archer: { shield: ['ranged', 'quiver'], two: ['ranged', 'quiver'], dual: ['ranged', 'quiver'] }, // (her bow and quiver: all she fights with)
  };
  const characterScreen = (from: 'home' | 'pause' = charFrom, refresh = false) => {
    charFrom = from;
    statsBtn.classList.add('hidden');
    const b = buildOf(profile), style = from === 'pause' ? state.style : (stylesOf(b.kit!, profile.level).includes(profile.style ?? 'shield') ? profile.style ?? 'shield' : 'shield');
    const s = { cls: profile.cls, fx: addFx(talentFx(from === 'pause' ? state.talents : b.talents ?? {}, profile.cls), gearFxOf(b.kit!, style)), kit: b.kit, style, level: from === 'pause' ? state.level : b.level, buff: null } as unknown as State, m = mods(s);
    // Gear's attributes, from what's worn (armour, and the weapons of the style in use).
    const tot: Record<Stat, number> = { str: 0, sta: 0, agi: 0, spi: 0 };
    const counted = [...ARMOUR_SLOTS, ...STYLE_USES[profile.cls][style]];
    for (const sl of counted) { const it = profile.worn[sl]; if (it && usable(profile.cls, it)) for (const [k, v] of Object.entries(it.stats)) tot[k as Stat] += v as number; }
    const slot = (sl: GearSlot, size = 60) => { const it = profile.worn[sl]; return `<button class="slot" ${it ? `data-worn="${sl}"` : 'disabled'} aria-label="${SLOT_NAMES[sl]}">${it ? itemIcon(it, size) : slotIcon(sl, size)}</button>`; };
    // Armour against a mob of your own level, as the share of a hit it takes off.
    const armourCut = Math.round((1 - defence(s, s.level)) * 100);
    show(`<button id="chclose" class="corner right" aria-label="Close">${CLOSE_ICON}</button><h1>Character</h1>
      <div class="doll"><div class="col">${LEFT.map(sl => slot(sl)).join('')}</div>
        <div class="figure"><canvas class="knight" id="doll3d"></canvas><b class="cname">${esc(nameOf(profile))}</b><b>Level ${s.level}</b>${xpBar()}</div>
        <div class="col">${RIGHT.map(sl => slot(sl)).join('')}</div></div>
      <div class="wslots">${WEAPON_ROW[profile.cls].filter(sl => (sl !== 'two' || profile.level >= STYLE_LEVEL.two) && (sl !== 'off' || profile.level >= STYLE_LEVEL.dual) && (sl !== 'quiver' || profile.level >= QUIVER_LEVEL) || profile.worn[sl]).map(sl => { const st = profile.cls === 'knight' ? STYLE_OF[sl] : undefined, can = !!st && stylesOf(s.kit, s.level).includes(st);
        return `<div class="wstyle${STYLE_USES[profile.cls][style].includes(sl) ? ' on' : ''}"><small>${SLOT_NAMES[sl]}</small><div>${slot(sl, 52)}</div>${st ? `<button class="equip${st === style ? ' using' : ''}" data-style="${st}" ${can && st !== style ? '' : 'disabled'}>${st === style ? 'Equipped' : 'Equip'}</button>` : ''}</div>`; }).join('')}</div>
      <div class="derived"><span>Health <b>${m.maxHp}</b></span><span>Damage <b>+${Math.round((m.out - 1) * 100)}%</b></span><span>Crit <b>${Math.round(m.crit * 100)}%</b></span>
        <span>Armour <b>${Math.round(m.armour)} <i>−${armourCut}%</i></b></span>
        <span>Dodge <b>${(m.dodge * 100).toFixed(1)}%</b></span>${m.parry ? `<span>Parry <b>${(m.parry * 100).toFixed(1)}%</b></span>` : ''}${m.blockChance ? `<span>Block <b>${(m.blockChance * 100).toFixed(0)}%</b></span>` : ''}</div>
      <div class="attrs">${(Object.keys(STAT_NAMES) as Stat[]).map(k => `<div><small>${STAT_NAMES[k]}</small><b>${baseStat(k, s.level, profile.cls)}</b>${tot[k] ? `<i>+${tot[k]}</i>` : '<i></i>'}</div>`).join('')}</div>
      <h2>Inventory <small>${profile.bag.length} / ${BAG_SIZE}</small></h2>
      ${profile.bag.length ? `<div class="grid">${profile.bag.map(it => { const c = compare(profile, it);
        return `<button class="cell" data-item="${it.id}" aria-label="${it.name}">${itemIcon(it, 52)}${c === 'same' ? '' : `<i class="${c}">${c === 'up' ? '▲' : c === 'no' ? '✕' : '▼'}</i>`}</button>`; }).join('')}</div>`
        : ''}
      ${profile.level >= 2 ? `<button id="talbtn" class="alt" style="position:relative">Talents${freePoints() > 0 ? `<i class="badge">${freePoints()}</i>` : ''}</button>` : ''}
      <div class="row"><button id="sellall" class="alt half" ${profile.bag.length ? '' : 'disabled'}>Sell all</button><button id="back" class="half">Back</button></div>`, true, refresh);
    $('talbtn')?.addEventListener('click', () => talentScreen(from)); // (talents live on the Character screen; none till level 2)
    overlay.querySelectorAll<HTMLElement>('[data-item]').forEach(el => el.addEventListener('click', () => itemTip(el, Number(el.dataset.item))));
    portrait = new Portrait($('doll3d') as HTMLCanvasElement, dollKey === 'knight' ? figureOf(profile.cls) : dollKey, profile.worn, style);
    overlay.querySelectorAll<HTMLElement>('[data-worn]').forEach(el => el.addEventListener('click', () => wornTip(el, el.dataset.worn as GearSlot)));
    // Equip under a weapon: fight in its style (weapon and shield, two-handed, dual wield), now and in runs to come.
    overlay.querySelectorAll<HTMLElement>('[data-style]').forEach(el => el.addEventListener('click', () => {
      const st = el.dataset.style as Style;
      profile.style = st; saveProfile(profile); sfx.equip();
      if (from === 'pause') {
        setStyle(state, st); const p = state.player;
        if (p.action.kind === 'swing' || p.action.kind === 'recover') p.action = { kind: 'none' };
        p.swingT = mods(state).swingTime * 0.5; p.offT = mods(state).offTime; prev = state;
        view.dress(profile.worn, st);
      }
      characterScreen(from, true);
    }));
    // Sell all: everything in the inventory goes (blues too), once you've said you're sure.
    $('sellall').addEventListener('click', () => {
      const box = document.createElement('div'); box.className = 'confirm';
      box.innerHTML = `<div><h2>Are you sure?</h2><button id="syes" class="danger">Sell all</button><button id="sno" class="alt">Cancel</button></div>`;
      overlay.appendChild(box);
      $('syes').addEventListener('click', () => { if (sellAll(profile)) sfx.sell(); characterScreen(charFrom, true); });
      $('sno').addEventListener('click', () => box.remove());
    });
    $('chclose').addEventListener('click', () => $('back').click());
    $('back').addEventListener('click', () => {
      // Leaving the Character screen: whatever was new has been seen, so the dot goes.
      if (profile.upgrade) { profile.upgrade = false; saveProfile(profile); }
      if (from === 'pause') pauseMenu(); else title();
    });
  };
  /** A tooltip over the Character screen, by the item tapped (above it if there's room, else below): tap outside to
   *  close it. The page itself stays put. */
  const tip = (anchor: HTMLElement, html: string) => {
    closeTip();
    const cover = document.createElement('div'); cover.className = 'tipcover';
    const box = document.createElement('div'); box.className = 'tip'; box.innerHTML = html;
    overlay.append(cover, box);
    anchor.classList.add('sel');
    const a = anchor.getBoundingClientRect(), o = overlay.getBoundingClientRect(), b = box.getBoundingClientRect();
    const above = a.top - b.height - 10 > 8;
    const top = (above ? a.top - b.height - 10 : a.bottom + 10) - o.top + overlay.scrollTop;
    const left = Math.max(8, Math.min(o.width - b.width - 8, a.left + a.width / 2 - b.width / 2 - o.left));
    box.style.top = `${top}px`; box.style.left = `${left}px`;
    box.classList.add(above ? 'up' : 'down');
    cover.addEventListener('click', closeTip);
    return box;
  };
  const closeTip = () => { overlay.querySelectorAll('.tip, .tipcover').forEach(n => n.remove()); overlay.querySelectorAll('.sel').forEach(n => n.classList.remove('sel')); };
  const WEAPON_NAMES: Record<string, string> = { sword: 'Sword', axe: 'Axe', mace: 'Mace', spear: 'Polearm', bow: 'Bow', crossbow: 'Crossbow' };
  /** What an item is: "Leather Helm", "One-handed Axe", "Ranged Crossbow". */
  const kindLine = (it: Item) => { const a = armourType(it); return a ? `${a === 'leather' ? 'Leather' : 'Plate'} ${KIND_NAMES[it.kind]}` : `${KIND_NAMES[it.kind]}${it.weapon ? ` ${WEAPON_NAMES[it.weapon]}` : ''}`; };
  /** The other class's: in red, whose it is. */
  const notMine = (it: Item) => usable(profile.cls, it, profile.level) ? '' : usable(profile.cls, it) ? `<span class="nouse">Requires level ${QUIVER_LEVEL}</span>` : `<span class="nouse">${CLASS_NAMES[onlyFor(it) ?? (profile.cls === 'knight' ? 'archer' : 'knight')]} only</span>`;
  const itemCard = (it: Item) => `<div class="itemcard ${it.rarity ?? 'green'}">${itemIcon(it, 56)}<div>${green(it)}<span>${kindLine(it)} · item level ${it.level}</span>${notMine(it)}${baseLine(it) ? `<span class="base">${baseLine(it)}</span>` : ''}<span>${statLine(it)}</span></div></div>`;
  const wornTip = (el: HTMLElement, sl: GearSlot) => {
    const it = profile.worn[sl];
    if (it) tip(el, `<small class="hint">Equipped · ${SLOT_NAMES[sl]}</small>${itemCard(it)}`);
  };
  /** How a bag item changes your stats against one worn item (or none). */
  const diffLines = (it: Item, cur: Item | null | undefined) => {
    const lines: string[] = [];
    const base = (it.armour ?? 0) - (cur?.armour ?? 0), dmg = (it.damage ?? 0) - (cur?.damage ?? 0);
    if ((it.armour !== undefined || cur?.armour !== undefined) && base) lines.push(`<span class="${base > 0 ? 'plus' : 'minus'}">${base > 0 ? '+' : '−'}${Math.abs(base)} Armour</span>`);
    if ((it.damage !== undefined || cur?.damage !== undefined) && dmg) lines.push(`<span class="${dmg > 0 ? 'plus' : 'minus'}">${dmg > 0 ? '+' : '−'}${Math.abs(dmg)} Damage</span>`);
    for (const k of Object.keys(STAT_NAMES) as Stat[]) {
      const d = (it.stats[k] ?? 0) - (cur?.stats[k] ?? 0);
      if (d) lines.push(`<span class="${d > 0 ? 'plus' : 'minus'}">${d > 0 ? statText(k, d) : `−${-d} ${STAT_NAMES[k]}`}</span>`);
    }
    return lines.length ? lines.join('') : '<span class="same">No change</span>';
  };
  /** A bag item: its card, how it changes your stats against what's worn, and Equip / Discard. A one-handed weapon gets
   *  a column for each hand, its change against what that hand holds over that hand's button. */
  const itemTip = (el: HTMLElement, id: number) => {
    const it = profile.bag.find(i => i.id === id);
    if (!it) return;
    const hands = slotsFor(it.kind);
    const body = !usable(profile.cls, it, profile.level) ? '<button class="tdiscard alt slim">Discard</button>' : hands.length > 1
      ? `<div class="hands">${hands.map(h => `<div class="hand"><small class="hint">vs ${profile.worn[h]?.name ?? `empty ${SLOT_NAMES[h].toLowerCase()}`}</small><div class="diff">${diffLines(it, profile.worn[h])}</div><button class="tequip" data-hand="${h}">${SLOT_NAMES[h]}</button></div>`).join('')}</div>
        <button class="tdiscard alt slim">Discard</button>`
      : `<div class="diff">${diffLines(it, against(profile, it))}</div><div class="row"><button class="tequip half">Equip</button><button class="tdiscard alt half">Discard</button></div>`;
    const box = tip(el, `${itemCard(it)}${body}`);
    box.querySelectorAll<HTMLElement>('.tequip').forEach(bt => bt.addEventListener('click', () => { equip(profile, id, bt.dataset.hand as GearSlot | undefined); applyGear(); sfx.equip(); characterScreen(charFrom, true); }));
    box.querySelector('.tdiscard')!.addEventListener('click', () => { discard(profile, id); characterScreen(charFrom, true); });
  };

  // Talents: a point per level past the first. Tap a talent to see it, then Learn; tiers open as points go in above.
  const TREE = CLASS_TALENTS[CLS]; // (this character's tree)
  let picked = TREE[0].id;
  /** Talents can be spent mid-run too (from the pause menu): they take effect straight away. */
  let inRun = false;
  const applyTalents = () => {
    if (!inRun) return;
    state.talents = { ...profile.talents };
    state.fx = addFx(talentFx(state.talents, profile.cls), state.gear);
    const max = mods(state).maxHp;
    state.player.hp = Math.min(max, Math.max(1, state.player.hp + max - state.player.maxHp)); state.player.maxHp = max;
    prev = state;
  };
  const talentScreen = (from: 'home' | 'pause' = 'home', refresh = false) => {
    inRun = from === 'pause';
    statsBtn.classList.add('hidden');
    const t = profile.talents, free = pointsAt(profile.level) - spent(t), d = TREE.find(x => x.id === picked) ?? TREE[0];
    const tiers = [...new Set(TREE.map(x => x.tier))].sort((a, b) => a - b);
    if (!TREE.some(x => x.id === picked)) picked = TREE[0].id;
    show(`<h1>Talents</h1>
      <small class="hint">${free} point${free === 1 ? '' : 's'} to spend</small>
      <div class="tree">${tiers.map(tier => {
        // A row of three. A new ability (one rank) is framed in gold. What can't be had yet is greyed out.
        return `<div class="tier${tierOpen(t, tier, profile.cls) ? '' : ' locked'}">${[0, 1, 2].map(col => {
        const x = TREE.find(y => y.tier === tier && y.col === col);
        if (!x) return '<span></span>';
        const r = t[x.id] ?? 0;
        return `<button class="tal${r ? ' has' : ''}${r === x.max ? ' max' : ''}${x.id === picked ? ' sel' : ''}${canLearn(t, profile.level, x.id, profile.cls) ? ' can' : ''}${x.level ? ' ability' : ''}${x.req ? ' req' : ''}" data-tal="${x.id}" aria-label="${x.name}">${talentIcon(x.id, 46)}<i>${r}/${x.max}</i></button>`;
      }).join('')}</div>`; }).join('')}</div>
      <div class="talinfo${refresh ? ' swap' : ''}"><b>${d.name}</b><span>${d.text}${d.max > 1 ? ' per rank' : ''}</span><small>Rank ${t[d.id] ?? 0} / ${d.max}</small></div>
      <button id="learn" ${canLearn(t, profile.level, picked, profile.cls) ? '' : 'disabled'}>Learn</button>
      <div class="row"><button id="reset" class="alt half" ${spent(t) ? '' : 'disabled'}>Reset</button><button id="back" class="alt half">Back</button></div>`, true, refresh);
    overlay.querySelectorAll<HTMLElement>('[data-tal]').forEach(b => b.addEventListener('click', () => { picked = b.dataset.tal!; talentScreen(from, true); }));
    $('learn').addEventListener('click', () => {
      if (!canLearn(profile.talents, profile.level, picked, profile.cls)) return;
      profile.talents[picked] = (profile.talents[picked] ?? 0) + 1; saveProfile(profile); applyTalents(); sfx.learn(); talentScreen(from, true);
    });
    $('reset').addEventListener('click', () => { profile.talents = {}; saveProfile(profile); applyTalents(); talentScreen(from, true); });
    $('back').addEventListener('click', () => characterScreen(from)); // (back to the Character screen it opens from)
  };
  /** Kills by enemy type, in the game's order, leaving out types with none. */
  const ORDER = Object.keys(ENEMY_NAMES) as EnemyType[];
  const breakdown = (by: Partial<Record<string, number>>) => ORDER.filter(t => by[t])
    .map(t => `<span>${ENEMY_NAMES[t]}</span><b>${by[t]!.toLocaleString('en-GB')}</b>`).join('');
  const settingsScreen = (from: 'home' | 'pause' = 'home') => {
    statsBtn.classList.add('hidden');
    show(`<h1>Settings</h1><button id="scam" class="alt">${gameIcon('camera')}<span>Camera: ${cameraMode() === 'behind' ? 'Behind' : 'Top-down'}</span></button><button id="sguide" class="alt">${gameIcon('waypoint')}<span>Waypoint arrow: ${guideOn() ? 'On' : 'Off'}</span></button><button id="smap" class="alt">${gameIcon('map')}<span>Mini map: ${mapNorth() ? 'North up' : 'Turns'}</span></button><div class="row zoom"><button id="zout" class="alt" aria-label="Zoom out">−</button><span>Zoom ${Math.round(zoomLevel() * 100)}%</span><button id="zin" class="alt" aria-label="Zoom in">+</button></div><button id="sstats" class="alt">${STATS_ICON}<span>Stats</span></button><button id="sgit" class="alt">${gameIcon('cloud')}<span>Cloud save</span></button><button id="scredits" class="alt">${gameIcon('credits')}<span>Credits</span></button><button id="back">Back</button><div class="build">${location.pathname.replace(/\/$/, '').split('/').pop() || 'farstead'} · ${new Date(__BUILT_AT__).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>`);
    const zoomBy = (d: number) => { const z = Math.round(Math.min(ZOOM.max, Math.max(ZOOM.min, zoomLevel() + d)) * 10) / 10; localStorage.setItem(ZOOM_KEY, String(z)); view.zoom = 1 / z; settingsScreen(from); };
    $('zin').addEventListener('click', () => zoomBy(ZOOM.step)); $('zout').addEventListener('click', () => zoomBy(-ZOOM.step));
    $('sguide').addEventListener('click', () => { localStorage.setItem(GUIDE_KEY, guideOn() ? '0' : '1'); settingsScreen(from); });
    $('smap').addEventListener('click', () => { localStorage.setItem(MAP_KEY, mapNorth() ? '0' : '1'); settingsScreen(from); });
    $('scam').addEventListener('click', () => { localStorage.setItem(CAMERA_KEY, cameraMode() === 'behind' ? 'top' : 'behind'); view.cameraMode = cameraMode(); settingsScreen(from); });
    $('sstats').addEventListener('click', () => statsScreen(from));
    $('sgit').addEventListener('click', () => githubScreen(from));
    $('scredits').addEventListener('click', () => creditsScreen(from));
    $('back').addEventListener('click', () => (from === 'pause' ? pauseMenu() : title()));
  };
  /** Credits: everyone whose work is in the game. */
  const creditsScreen = (from: 'home' | 'pause') => {
    const who = (title: string, lines: string[]) => `<div class="credit"><h2>${title}</h2>${lines.map(l => `<p>${l}</p>`).join('')}</div>`;
    show(`<h1>Credits</h1>
      ${who('Models', ['KayKit by Kay Lousberg: Adventurers, Skeletons, Dungeon, Medieval Hexagon, Forest Nature, Resource Bits, Halloween Bits, Fantasy Weapons Bits (CC0)', 'Quaternius: goblin, Ultimate Animated Animals, Ultimate Animated Character Pack, Ultimate Monsters, Fantasy Props MegaKit, Ultimate Nature Pack, Easy Animated Enemy Pack, Nature Crops Pack (CC0)'])}
      ${who('Sound', ['Kenney: Impact Sounds, RPG Audio', 'MedicineStorm: Medieval Weapon Sounds', 'StarNinjas, Almitory, EZduzziteh, qubodup, TinyWorlds, IgnasD, HaelDB, untamedpixels (OpenGameArt, CC0)'])}
      ${who('Music', ['Ragnar Random: Orchestral and World Music Pack', 'RandomMind: Medieval: Harvest Season, The Bard\'s Tale, The Old Tower Inn, King\'s Feast', 'Mageonduty: Pretty Maiden', 'Tsorthan Grove: The Deeper Caverns', 'Tozan: Ooskla Swamplands', 'Jonathan So: Fields of Ice (OpenGameArt, CC0)'])}
      ${who('Icons', [`game-icons.net by ${ICON_AUTHORS.map(a => a[0].toUpperCase() + a.slice(1)).join(', ')} (CC BY 3.0)`])}
      ${who('Fonts', ['Cinzel by Natanael Gama, Alegreya Sans by Huerta Tipográfica (SIL Open Font License)'])}
      <button id="back">Back</button>`, true);
    $('back').addEventListener('click', () => settingsScreen(from));
  };
  /** Saving to GitHub: link a token (this device only), save now, or load GitHub's copy. */
  const githubScreen = (from: 'home' | 'pause', note = '') => {
    statsBtn.classList.add('hidden');
    const at = lastPushedAt(), when = at ? new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    const linked = !!getToken();
    show(`<h1>Cloud save</h1>${linked
      ? `<div class="statlist"><span>Last saved</span><b>${when || '—'}</b></div><button id="gsave">Save now</button><button id="gload" class="alt">Load from GitHub</button><button id="gunlink" class="alt">Unlink</button>`
      : `<input id="gtoken" type="password" placeholder="GitHub token" autocomplete="off"><button id="glink">Link</button>`}
      ${note ? `<small class="hint">${note}</small>` : ''}<button id="back">Back</button>`);
    $('back').addEventListener('click', () => settingsScreen(from));
    const said: Record<SyncResult, string> = { saved: 'Saved', 'no-token': 'No token', 'bad-token': 'Token refused', failed: 'Couldn\'t reach GitHub' };
    if (!linked) {
      $('glink').addEventListener('click', async () => {
        const tok = ($('gtoken') as HTMLInputElement).value.trim();
        if (!tok) return;
        const ok = await checkToken(tok);
        if (ok !== 'ok') { githubScreen(from, ok === 'bad-token' ? 'Token refused' : ok === 'no-access' ? 'No write access to the repo' : 'Couldn\'t reach GitHub'); return; }
        setToken(tok);
        // GitHub already has a newer save (from another device): offer it rather than overwrite it.
        const remote = await pullBundle().catch(() => null);
        if (remote && isNewer(remote)) { githubScreen(from, 'GitHub has a newer save: Load from GitHub to use it'); return; }
        const r = await pushNow(true); githubScreen(from, said[r]);
      });
      return;
    }
    $('gsave').addEventListener('click', async () => { keepRun(); const r = await pushNow(true); githubScreen(from, said[r]); });
    $('gload').addEventListener('click', async () => {
      if (!confirmLoad) { confirmLoad = true; githubScreen(from, 'Tap again to replace this device\'s save'); return; }
      confirmLoad = false;
      const remote = await pullBundle().catch(() => null);
      if (!remote) { githubScreen(from, 'Nothing saved on GitHub yet'); return; }
      live = false; freezeStats(); applyBundle(remote); location.reload();
    });
    $('gunlink').addEventListener('click', () => { setToken(null); githubScreen(from); });
  };
  let confirmLoad = false;
  /** Characters: New character, then a row each (level, average item level, time played; tap one to play it), then
   *  Delete character, which puts a bin on each row; a bin asks first. */
  const charactersScreen = (deleting = false, asking: string | null = null, refresh = false) => {
    statsBtn.classList.add('hidden');
    saveStats(); // (so the one in play shows its time so far)
    const rows = characters();
    show(`<h1>Change character</h1><button id="cnew">New character</button>
      <div class="chars">${rows.map(r => `<button class="charrow alt${r.active ? ' on' : ''}" data-id="${r.id}">
        ${gameIcon(`cls_${r.cls}`, 'clsicon')}<b>${esc(nameOf(r))}<small>Level ${r.level} ${CLASS_NAMES[r.cls]}</small></b><span>Item level ${r.itemLevel ?? '—'}</span><span>${formatTime(r.played)}</span>${deleting ? '' : `<i class="edit" data-id="${r.id}" role="button" aria-label="Edit name">Edit</i>`}
        ${deleting ? `<i class="bin" data-id="${r.id}" aria-label="Delete">${gameIcon('trash')}</i>` : ''}</button>`).join('')}</div>
      <button id="cdel" class="alt">${deleting ? 'Done' : 'Delete character'}</button><button id="back">Back</button>
      ${asking ? `<div class="confirm"><div><h2>Are you sure?</h2><button id="cyes" class="danger">Delete</button><button id="cno" class="alt">Cancel</button></div></div>` : ''}`, true, refresh);
    const reload = () => { freezeStats(); location.reload(); };
    $('back').addEventListener('click', () => title());
    $('cnew').addEventListener('click', () => classScreen());
    $('cdel').addEventListener('click', () => charactersScreen(!deleting, null, true));
    for (const el of overlay.querySelectorAll<HTMLElement>('.charrow')) el.addEventListener('click', e => {
      const id = el.dataset.id!;
      if (deleting) { if ((e.target as HTMLElement).closest('.bin')) charactersScreen(true, id, true); return; }
      if ((e.target as HTMLElement).closest('.edit')) { const r = rows.find(x => x.id === id)!; askName(nameOf(r), r.cls, name => { if (r.active) { profile.name = name; saveProfile(profile); } else renameCharacter(id, name); charactersScreen(false, null, true); }); return; }
      if (el.classList.contains('on')) { title(); return; }
      saveStats(); selectCharacter(id); reload();
    });
    if (asking) {
      $('cno').addEventListener('click', () => charactersScreen(true, null, true));
      $('cyes').addEventListener('click', () => {
        const wasActive = rows.find(r => r.id === asking)?.active;
        saveStats(); deleteCharacter(asking);
        if (wasActive) reload(); else charactersScreen(rows.length > 2, null, true);
      });
    }
  };
  /** New character: pick a class. */
  const classScreen = () => {
    const BLURB: Record<ClassId, string> = { knight: 'Plate · Strength · melee', archer: 'Leather · Agility · bow' };
    show(`<h1>New character</h1><div class="classes">${CLASSES.map(c => `<button class="classpick alt" data-cls="${c}">${gameIcon(`cls_${c}`)}<b>${CLASS_NAMES[c]}</b><small>${BLURB[c]}</small></button>`).join('')}</div><button id="back" class="alt">Back</button>`);
    $('back').addEventListener('click', () => charactersScreen());
    for (const el of overlay.querySelectorAll<HTMLElement>('.classpick')) el.addEventListener('click', () => nameScreen(el.dataset.cls as ClassId));
  };
  /** New character, then: a name (a random one to start from; edit it, or roll another). */
  const nameScreen = (cls: ClassId, name = randomName(cls)) => {
    show(`<h1>Name your ${CLASS_NAMES[cls]}</h1><div class="namerow"><input id="cname" maxlength="${NAME_MAX}" value="${esc(name)}" autocomplete="off" spellcheck="false" aria-label="Name"><button id="croll" class="alt" aria-label="Another name">${DICE_ICON}</button></div>
      <button id="cmake">Create</button><button id="back" class="alt">Back</button>`, false, true);
    const input = $('cname') as HTMLInputElement;
    $('croll').addEventListener('click', () => { input.value = randomName(cls, input.value); });
    $('back').addEventListener('click', () => classScreen());
    $('cmake').addEventListener('click', () => { saveStats(); newCharacter(cls, cleanName(input.value) || randomName(cls)); freezeStats(); location.reload(); });
  };
  /** Change a name: a box over the screen, Save or Cancel. */
  const askName = (now: string, cls: ClassId, done: (name: string) => void) => {
    const box = document.createElement('div'); box.className = 'confirm';
    box.innerHTML = `<div><h2>Name</h2><div class="namerow"><input id="rname" maxlength="${NAME_MAX}" value="${esc(now)}" autocomplete="off" spellcheck="false" aria-label="Name"><button id="rroll" class="alt" aria-label="Another name">${DICE_ICON}</button></div><button id="rsave">Save</button><button id="rno" class="alt">Cancel</button></div>`;
    overlay.appendChild(box);
    const input = box.querySelector('input')!;
    box.querySelector('#rroll')!.addEventListener('click', () => { input.value = randomName(cls, input.value); });
    box.querySelector('#rno')!.addEventListener('click', () => box.remove());
    box.querySelector('#rsave')!.addEventListener('click', () => { const n = cleanName(input.value); box.remove(); if (n) done(n); });
  };
  onSync(() => {});
  /** Stats: two tabs, this character's and the account's (every character rolled up, kept after one is deleted). */
  const statsScreen = (from: 'home' | 'pause' = 'home', tab: 'character' | 'account' = 'character') => {
    statsBtn.classList.add('hidden');
    saveStats();
    const st = tab === 'account' ? getAccountStats() : getStats(), by = breakdown(st.kills);
    show(`<h1>Stats</h1><div class="tabs"><button id="tchar" class="${tab === 'character' ? 'on' : 'alt'}">Character</button><button id="tacct" class="${tab === 'account' ? 'on' : 'alt'}">Account</button></div>
      <div class="statlist"><span>Time played</span><b>${formatTime(st.timePlayed)}</b><span>Enemies defeated</span><b>${st.enemiesDefeated.toLocaleString('en-GB')}</b></div>
      ${by ? `<div class="statlist sub">${by}</div>` : ''}<button id="back">Back</button>`, false, true);
    $('tchar').addEventListener('click', () => statsScreen(from, 'character'));
    $('tacct').addEventListener('click', () => statsScreen(from, 'account'));
    $('back').addEventListener('click', () => settingsScreen(from));
  };
  const saved = loadRun();
  if (saved) resumeRun(saved); else title();
  // The HUD's portrait: redrawn when what he wears or his style changes; tapping it opens the Character screen.
  let faceKey = '';
  const face = new Face($('facecv') as HTMLCanvasElement);
  const refreshFace = () => {
    const k = `${state.style}|${Object.values(profile.worn).map(i => i?.id).join(',')}`;
    if (k !== faceKey) { faceKey = k; face.dressAs(profile.worn, state.style, figureOf(profile.cls)); }
    face.tick();
  };
  // The target frame, top middle: what you've targeted (its portrait, level coloured by how it compares with yours,
  // its name and health); a boss's and his escort's framed in gold, as WoW's elites.
  const tface = new TargetFace($('tgtcv') as HTMLCanvasElement);
  let tgtKey = '';
  const drawTarget = (e: State['enemies'][number] | undefined) => {
    targetEl.hidden = !e || state.phase !== 'fight';
    if (!e) return;
    const k = `${e.id}|${e.type}`;
    if (k !== tgtKey) {
      tgtKey = k;
      tface.show(e.type, () => enemyFigure(e.type), idleClip(e.type));
      tgtName.textContent = ENEMY_NAMES[e.type]; tgtName.classList.toggle('long', ENEMY_NAMES[e.type].length > 13);
      targetEl.classList.toggle('elite', e.camp === 0 || isBoss(e.type));
    }
    const c = con(e.level, state.level);
    tgtLvl.textContent = c === 'skull' ? '??' : String(e.level); tgtLvl.className = `con ${c}`;
    tgtFill.style.width = `${Math.max(0, e.hp / e.maxHp) * 100}%`;
    tgtHp.textContent = `${Math.max(0, Math.ceil(e.hp))} / ${e.maxHp}`;
    // Its debuffs under its health, as over its bar (Rend, Sunder Armour; the Archer's Poison Sting, Hunter's Mark).
    const db = view.debuffsOf(e.id), dk = `${db.join()}|${mods(state).weapon}`;
    if (dk !== tgtDebuffs) { tgtDebuffs = dk; $('tdebuffs').innerHTML = db.map(id => `<img src="${ABILITY_ICON(id as AbilityId, mods(state).weapon)}" alt="">`).join(''); }
    tface.tick();
  };
  let tgtDebuffs = '';
  $('face').addEventListener('click', () => {
    if (paused || state.phase !== 'fight') return;
    paused = true; keepRun(); void pushNow();
    characterScreen('pause');
  });
  pauseBtn.addEventListener('click', () => {
    if (paused || state.phase === 'dead') return;
    paused = true;
    keepRun(); void pushNow();
    pauseMenu();
  });
  function pauseMenu() {
    const free = freePoints();
    show(`<button id="mute" class="corner" aria-label="${isMuted() ? 'Unmute' : 'Mute'}">${SPEAKER(isMuted())}</button><button id="pstats" class="corner right" aria-label="Settings">${SETTINGS_ICON}</button><h1>Paused</h1>
      <div class="runlevel"><div><b>Run ${roman(state.runLevel)}</b><small class="con ${con(questLevel(state.runLevel), state.level)}">Level ${RUN.level(state.runLevel)}–${RUN.level(state.runLevel) + MOB.band}</small></div></div><button id="resume">Resume</button>
      <button id="charbtn" class="alt${profile.upgrade || free > 0 ? ' dot' : ''}">Character</button>
      <button id="quit" class="alt">Leave town</button>`);
    $('mute').addEventListener('click', toggleMute);
    $('pstats').addEventListener('click', () => settingsScreen('pause'));
    $('charbtn').addEventListener('click', () => characterScreen('pause'));
    $('resume').addEventListener('click', () => { overlay.classList.remove('on', 'page'); inRun = false; charFrom = 'home'; paused = false; last = performance.now(); });
    $('quit').addEventListener('click', () => { inRun = false; charFrom = 'home'; runOver(); });
  }
  // Pause by itself when the app goes to the background.
  // Leaving the app: everything's saved here and sent to GitHub.
  document.addEventListener('visibilitychange', () => {
    saveStats();
    hushAudio(document.hidden); // (no music playing on in the background)
    if (!document.hidden) {
      void checkVersion();
      if (autoPaused && live && state.phase === 'fight' && !fighting()) { overlay.classList.remove('on', 'page'); document.body.classList.remove('menu'); inRun = false; charFrom = 'home'; paused = false; last = performance.now(); }
      autoPaused = false;
      return;
    }
    if (!paused && state.phase !== 'dead') { paused = true; autoPaused = true; pauseMenu(); }
    keepRun(); void pushNow();
  });
  /** Back from the background (a phone keeps the old page alive, so it never reloads by itself): if a newer version
   *  has been deployed since, reload into it. The run was saved on the way out and carries on, paused. */
  const checkVersion = async () => {
    if (!import.meta.env.PROD || !location.protocol.startsWith('http')) return;
    try {
      const res = await fetch(`version.txt?t=${Date.now()}`, { cache: 'no-store' });
      const v = res.ok ? (await res.text()).trim() : '';
      if (v && v !== __BUILT_AT__) { if (live && !ended) updateReady = true; else { keepRun(); location.reload(); } }
    } catch { /* offline: carry on */ }
  };
  setInterval(() => { if (paused && !document.hidden) void checkVersion(); }, 120000); // (and now and then on a menu)
  setInterval(saveStats, 5000);
  setInterval(() => { if (!paused) keepRun(); }, 10000);

  /** What a run brought: XP and the greens found (and any that didn't fit in a full bag). */
  const haul = () => `${state.found.length ? `<div class="loot">${state.found.map(green).join('')}</div>` : ''}
    ${runLost ? `<small class="hint">Bag full: ${runLost} left behind</small>` : ''}`;
  const died = () => {
    questCard.hidden = true;
    trackRunEnd(state, runTime, true);
    endRun();
    setTimeout(() => {
      paused = true;
      pauseBtn.classList.add('hidden');
      document.body.classList.add('menu');
      show(`<h1>You fell</h1><div class="statlist"><span>Quests completed</span><b>${state.quests}</b><span>XP gained</span><b>${state.xpRun}</b><span>Enemies defeated</span><b>${state.kills}</b><span>Time</span><b>${formatTime(runTime)}</b></div>${haul()}<button id="go">Home</button>`);
      $('go').addEventListener('click', () => title());
    }, 1400);
  };

  // Quitting: the run's over (it goes on quest after quest until you fall or quit); a summary, then home.
  const runOver = () => {
    trackRunEnd(state, runTime, false);
    endRun();
    paused = true; pauseBtn.classList.add('hidden'); document.body.classList.add('menu');
    const by = breakdown(state.killsBy);
    show(`<h1>Run over</h1><div class="statlist"><span>Quests completed</span><b>${state.quests}</b><span>Time</span><b>${formatTime(runTime)}</b><span>Enemies defeated</span><b>${state.kills}</b><span>XP gained</span><b>${state.xpRun}</b></div>
      ${by ? `<div class="statlist sub">${by}</div>` : ''}${haul()}<button id="go">Home</button>`);
    $('go').addEventListener('click', () => title());
  };

  let last = performance.now();
  let goal: ReturnType<typeof objective> = null, goalAt = 0, goalQuest = '';
  const frame = (now: number) => {
    const realDt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let animDt = 0;
    if (!paused) {
      if (hitstop > 0) hitstop -= realDt;
      else {
        const scale = slowmo > 0 ? SLOWMO.scale : 1;
        slowmo = Math.max(0, slowmo - realDt);
        acc += realDt * scale; animDt = realDt * scale;
        if (state.phase === 'fight') { runTime += realDt; trackTime(realDt); }
        while (acc >= TICK) {
          prev = state;
          const inp = toWorld(controls.read());
          if (pendingTalk !== null) { inp.talk = pendingTalk; pendingTalk = null; }
          if (pendingHearth) { inp.hearth = true; pendingHearth = false; }
          const r = step(state, inp);
          state = r.state;
          acc -= TICK;
          view.impacts(prev, state);
          track(r.events, prev);
          const fx = view.handle(r.events, state);
          if (fx.slowmo) slowmo = SLOWMO.time;
          for (const e of r.events) {
            if (e.type === 'die') died();
            if (e.type === 'ability' && ON_NEXT.includes(e.id)) queuedUntil[e.id] = performance.now() + QUEUE_SHOW_MS;
            if (e.type === 'hurt') { document.body.classList.remove('hurt'); void document.body.offsetWidth; document.body.classList.add('hurt'); }
            if (e.type === 'levelUp') {
              // The ding: a big banner, a golden flash over the screen and a moment of slow motion.
              // Reaching a run level's level opens it: the banner says so.
              const opens = [2, 3, 4, 5].find(n => n <= RUN.max && RUN.level(n) === e.level);
              showBanner(`Level ${e.level}`, opens ? `Talent point gained · Run ${roman(opens)} unlocked` : 'Talent point gained');
              document.body.classList.remove('ding'); void document.body.offsetWidth; document.body.classList.add('ding');
              slowmo = Math.max(slowmo, 0.5); profile.level = state.level; profile.xp = state.xp; saveProfile(profile);
              learnQueue.push(...learnedAt(e.level)); }
            if (e.type === 'shrine') showBanner(SHRINE_NAMES[e.kind].name);
            if (e.type === 'questDone') {
              setTimeout(() => { keepRun(); void pushNow(); }, 0); // (once this tick's state is in)
              showBanner('Quest complete', `+${e.xp} XP`);
            }
            if (e.type === 'questAccept') { const q = questDef(state, e.id); showBanner(q.name, askLine(q)); setTimeout(keepRun, 0); }
            if (e.type === 'questReady') { const q = questDef(state, e.id); showBanner(q.kind === 'boss' ? `${bossName(lastBoss)} slain!` : q.name, 'Objectives complete'); }
            if (e.type === 'hearth' && !e.on) { castbar.classList.add('stopped'); castbar.querySelector('span')!.textContent = 'Interrupted'; setTimeout(() => { castbar.classList.remove('stopped'); castbar.querySelector('span')!.textContent = 'Hearthstone'; }, 900); }
            if (e.type === 'hearthed') {
              // Home: a moment's fade while the town comes in round you.
              const fade = $('fade'); fade.classList.add('on'); paused = true;
              void Promise.all([view.prepare(state), new Promise(r => setTimeout(r, 350))]).then(() => { fade.classList.remove('on'); paused = false; last = performance.now(); setTimeout(keepRun, 0); });
            }
            if (e.type === 'cave') {
              // Walked into somewhere new: its name, and what kind of place it is.
              showBanner(e.name, e.label);
            }
            if (learnQueue.length && !learnOpen && !learnSoon) { learnSoon = true; setTimeout(() => { learnSoon = false; showLearned(); }, 700); } // (after the ding's moment)
            if (e.type === 'noRage') { const b = abilityBtn[e.id]; b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); setTimeout(() => b.classList.remove('nope'), 300); } // (taken off after its shake: left on, it overrode the queued glow's pulse for good)
            if (e.type === 'pickup') {
              setTimeout(keepRun, 0); // (so a closed app can't hand the same item over twice)
              const where = addItem(profile, e.item);
              if (where === 'lost') { runLost++; showBanner('Bag full'); }
              if (where === 'worn') applyGear(true); // an empty slot: on it goes, working at once
            }
            if (e.type === 'swapStyle') { profile.style = e.style; saveProfile(profile); view.dress(profile.worn, e.style); }
            if (e.type === 'bossDown') lastBoss = e.boss;
            if (e.type === 'bossRises') showBanner(`${bossName(state.enemies.find(x => x.id === e.id)?.type ?? 'chieftain')} rises!`);
          }
          if (fx.hitstop > 0) { hitstop = fx.hitstop; acc = Math.min(acc, TICK * 0.5); break; }
        }
      }
    }
    // Nothing to draw behind the menu screens (they're opaque).
    if (!(paused && document.body.classList.contains('menu'))) view.render(prev, state, Math.min(1, acc / TICK), animDt, realDt);
    // The music of the ground you're on (none on the home screen; quieter while paused or fallen).
    const home = document.body.classList.contains('menu');
    setMusic(home ? null : groundOf(state.place), paused || state.phase === 'dead');
    // HUD.
    const p = state.player, hp = Math.max(0, p.hp);
    hpFill.style.width = `${hp / p.maxHp * 100}%`; hpText.textContent = `${Math.ceil(hp)} / ${p.maxHp}`;
    hpFill.parentElement!.classList.toggle('low', hp < p.maxHp * 0.3);
    lvl.textContent = String(state.level); refreshFace(); $('pname').textContent = nameOf(profile);
    $('face').classList.toggle('dot', freePoints() > 0 || !!profile.upgrade); // (the portrait opens the Character screen, where both are)
    xpFill.style.width = `${state.xp / xpToNext(state.level) * 100}%`;
    // The quest log, and what each giver has over their head.
    drawQuests();
    const open = canTake(state); // (Run I: one quest at a time, so no ! while one's on)
    const marks: GiverMark[] = Array(GIVER_SPOTS).fill(null);
    state.givers.forEach((g, k) => { marks[g.at ?? k] = g.status === 'offer' ? (open ? '!' : null) : g.status === 'done' ? '?' : 'grey?'; });
    view.giverMarks(marks);
    // The Hearthstone: out of town; its cast bar while casting.
    hearthBtn.classList.toggle('hidden', inTown(zone(state.worldSeed).town, p.pos, 2) && p.hearthT <= 0);
    hearthBtn.classList.toggle('casting', p.hearthT > 0);
    castbar.classList.toggle('on', p.hearthT > 0 || castbar.classList.contains('stopped'));
    if (p.hearthT > 0) (castbar.firstElementChild as HTMLElement).style.width = `${(1 - p.hearthT / HEARTH.cast) * 100}%`;
    // The abilities: learned ones shown (by level), greyed without the rage or on the global cooldown, Charge's and
    // Thunder Clap's cooldowns sweeping round; Overpower and Execute only while they can be used. A queued Heroic Strike
    // or Cleave glows.
    const m0 = mods(state), tgt = state.enemies.find(e => e.id === p.target && e.state !== 'dead');
    // The swing timer under the rage bar: a thin white line filling to the next main-hand swing while auto attack is on a target.
    const swinging = p.auto && !!tgt;
    swingBar.classList.toggle('on', swinging);
    if (swinging) swingFill.style.width = `${(1 - Math.min(1, CLS === 'archer' ? p.shotT / m0.shotTime : p.swingT / m0.swingTime)) * 100}%`; // (the Archer's: to her next Auto Shot)
    placeArc(MY_ARC.filter(id => m0.knows(id)), CLS === 'knight' && !m0.knows('charge')); // (the fan widens as you learn more; Heroic Strike big till Charge)
    if (m0.weapon !== iconWeapon) { iconWeapon = m0.weapon; dressButtons(iconWeapon); view.rendIcon(iconWeapon); } // (icons for the weapon in hand)
    for (const id of MY_IDS) {
      const b = abilityBtn[id], known = m0.knows(id);
      const usable = id === 'overpower' ? p.overpowerT > 0 : id === 'rapidfire' ? p.rapidT > 0 : id === 'execute' || id === 'killshot' ? !!tgt && tgt.hp <= tgt.maxHp * ABILITIES.execute.below : true;
      b.classList.toggle('hidden', !known || (MY_POPS.includes(id) && !usable));
      if (!known) continue;
      const cd = id === 'charge' ? p.chargeCd / m0.chargeCd : id === 'thunderclap' ? p.clapCd / ABILITIES.thunderclap.cooldown : id === 'concussive' ? p.chargeCd / m0.concCd : 0;
      const gcd = id === 'heroic' || id === 'cleave' ? 0 : p.gcd / GCD;
      b.style.setProperty('--cd', String(Math.max(cd, gcd)));
      b.classList.toggle('cooling', cd > 0 || gcd > 0);
      b.classList.toggle('poor', p.rage < m0.cost(id));
      if (p.next === id && !wasNext[id]) queuedUntil[id] = performance.now() + QUEUE_SHOW_MS; // (however it came to be queued)
      wasNext[id] = p.next === id;
      b.classList.toggle('queued', p.next === id || (queuedUntil[id] ?? 0) > performance.now());
    }
    document.body.classList.toggle('fighting', p.auto && !!tgt && state.phase === 'fight'); // (and a glow round the screen's edge)
    rageFill.style.width = `${p.rage / m0.rageMax * 100}%`;
    rageFill.parentElement!.classList.toggle('hidden', !m0.knows(MY_IDS[0])); // (no rage shown until he has something to spend it on)
    rageFill.parentElement!.classList.toggle('focus', CLS === 'archer'); // (the Archer's Focus: its own colour)
    // Health and rage over his head.
    const uf = view.underFeet(), oh = view.overHead(); frames.style.transform = `translateY(${Math.round(uf.y + VITALS_BELOW)}px)`; // (under him: his frame and his target's)
    castbar.style.transform = `translate(${Math.round(oh.x - 70)}px, ${Math.round(oh.y - 30)}px)`; // (over his head)
    drawTarget(tgt);
    face.lookOut(!inTown(zone(state.worldSeed).town, p.pos, 1)); // (his portrait too: visor down, hood up, out of town)
    // Overpower and Execute over his head.
    procs.style.transform = `translate(calc(${Math.round(oh.x)}px - 50%), ${Math.round(oh.y - 84)}px)`; // (over his head, clear of the frames under him)
    // The style button: once there's a second style to switch to; it shows the style in use.
    const styles = stylesOf(state.kit, state.level);
    bStyle.classList.add('hidden'); void styles; // (no style button in the game view: styles are picked on the Character screen)
    if (bStyle.dataset.style !== state.style) { bStyle.dataset.style = state.style; bStyle.innerHTML = gameIcon(`style_${state.style}`); bStyle.setAttribute('aria-label', STYLE_NAMES[state.style]); }
    view.marker(p.auto ? p.target : null, false); // (your target, marked)
    minimap.setWorld(state.worldSeed, zone(state.worldSeed)); minimap.draw(p.pos, p.facing, mapNorth() ? Math.PI : view.camYaw, mapGoals(), mapMarks());
    // The way to the quest's mobs, worked out four times a second (routing over the paths is too much for every frame).
    const gk = `${state.givers.map(g => `${g.quest}:${g.status}`).join(',')}:${state.boss}`;
    if (now - goalAt > 250 || goalQuest !== gk) { goal = objective(state); goalAt = now; goalQuest = gk; }
    view.pointTo(guideOn() ? goal : null, state.phase === 'dead'); // (the waypoint arrow, if switched on in Settings)
    // The shrine buff and how many kills it has left.
    buffEl.classList.toggle('on', !!state.buff);
    if (state.buff) { buffEl.dataset.kind = state.buff.kind; const k = Math.max(0, state.buff.kills); buffEl.textContent = `${SHRINE_NAMES[state.buff.kind].text} · ${k} kill${k === 1 ? '' : 's'} left`; buffEl.style.setProperty('--left', String(k / SHRINE.kills)); }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

void start();

// Installable and playable offline (production builds only).
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && import.meta.env.PROD) {
  // Check for a new version on every launch; when one takes over, reload once so it shows straight away.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
}
