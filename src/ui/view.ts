import { baked } from './bake';
import { dress, lookOut } from './gearLook';
import type { ClassId, GearSlot, Item, Style } from '../engine/loot';
// Draws the game: interpolates positions between ticks, picks each model's animation from its state (attacks are
// scrubbed frame-exactly to the combat timings), shows wind-up telegraphs, and turns events into hits you can feel.
import * as THREE from 'three';
import { ABILITY_ICON, ARCHER_GLYPH } from './layout';
import { bothHands } from './ik';
import { heightAt, setTerrain } from './terrain';
import type { Weapon } from '../engine/tuning';
import type { ShrineKind } from '../engine/talents';
import { AWAKEN, ENEMIES, isBoss, THUNDERCLAP, type EnemyType, SWING, STRIKE, SWING_CLIPS, ABILITY_CLIPS } from '../engine/tuning';
import { CELL, depthIn, dungeonAt, zone, type Cave, type DungeonKind } from '../engine/world';
import { inTown } from '../engine/town';
import { QUESTS, con, type Con } from '../engine/talents';
import { GAME_ICONS, ICON_TURN, TURN_MATRIX } from './gameIcons';
import type { Rarity } from '../engine/loot';
import type { Enemy, GameEvent, Shot, State, Vec } from '../engine/types';
import { buzz, groundOf, sfx } from './audio';
import { Fx } from './fx';
import { attach, figureOf, flash, loop, makeFigure, makeProp, once, scrub, type Figure, type ModelKey } from './models';
import { SwordTrail } from './trail';
import { Folk, type GiverMark } from './folk';
import { SEE, WorldView, propGroup } from './world';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** Map a combat timeline onto a clip: wind-up plays [from → impact], the rest plays [impact → to]. */
function clipTime(t: number, windup: number, rest: number, from: number, impact: number, to: number) {
  if (t < windup) return lerp(from, impact, t / windup);
  return lerp(impact, to, Math.min(1, (t - windup) / rest));
}

interface EnemyView {
  fig: Figure; type: EnemyType; shadow: THREE.Mesh;
  zone: THREE.Group; zoneFill: THREE.Mesh;
  stars: THREE.Group; bar: THREE.Group; barFill: THREE.Mesh; lvl: THREE.Mesh; lvlKey: string; quest: THREE.Mesh; debuffs: Record<Debuff, THREE.Mesh>; order: Debuff[]; // debuffs: Rend's and Sunder Armour's icons over the bar, in the order they went on // quest: the sword by its level (one of the quest's mobs)
  flashT: number; last: string; lastPos: THREE.Vector2; deadT: number; spawnT: number; lain: boolean; // lain: was lying on the crypt floor (so it gets up rather than climbing out)
}

/** Loot's colours by rarity: the beam, the gem, the comet's head and its trail in the sky. */
type LootColours = { beam: number; gem: number; head: number; trail: number };
/** Adaptive resolution: pixel ratio bounds, how often to check (s), the frame rates (fps) below which it drops and
 *  above which it may rise, and how many good checks in a row before it rises. */
/** Where the guide arrow may sit: px in from the sides, below the top of the screen (the bars) and above its bottom
 *  (the buttons). */
/** The size of a mob's level by its health bar (m). */
const LEVEL_TAG = 0.75;
type Debuff = 'rend' | 'sunder' | 'sting' | 'mark'; // (sting and mark: the Archer's)
const DEBUFFS: Debuff[] = ['rend', 'sunder', 'sting', 'mark'];
/** How far over the warrior's feet his health and rage bars sit (m). */
const VITALS_HEIGHT = 2.25;
const GUIDE = { side: 26, top: 110, bottom: 300 };
const RES = { max: 1.75, min: 1, every: 1, slow: 50, fast: 58, calm: 4 };
export const LOOT_COLOURS: Record<Rarity, LootColours> = {
  poor: { beam: 0x9d9d9d, gem: 0xc8c8c8, head: 0xe0e0e0, trail: 0xb0b0b0 },
  green: { beam: 0x30ff50, gem: 0x8aff9a, head: 0xb0ffb8, trail: 0x40ff60 },
  blue: { beam: 0x2a7cff, gem: 0x9ac8ff, head: 0xb8d8ff, trail: 0x3a8cff },
};

/** The shrines' ring of runes on the ground (white, tinted per shrine): two circles with angular runes between. */
let runeTex: THREE.Texture | null = null;
function runeTexture() {
  if (runeTex) return runeTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.translate(128, 128); g.strokeStyle = '#fff'; g.lineCap = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 6;
  g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 118, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 92, 0, Math.PI * 2); g.stroke();
  // Twelve runes, each a few strokes from a fixed set, between the circles.
  const strokes = [[[-6, -9], [6, 9]], [[-6, 9], [0, -9], [6, 9]], [[0, -9], [0, 9], [6, 3]], [[-6, -9], [-6, 9], [6, -3]], [[-6, 0], [6, 0], [0, -9]], [[-6, -9], [6, -9], [-6, 9], [6, 9]]];
  g.lineWidth = 2.5;
  for (let n = 0; n < 12; n++) {
    g.save(); g.rotate(n / 12 * Math.PI * 2); g.translate(0, -105);
    const sh = strokes[(n * 5) % strokes.length];
    g.beginPath(); sh.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    g.restore();
  }
  // A faint fill inside.
  const r = g.createRadialGradient(0, 0, 10, 0, 0, 92); r.addColorStop(0, '#ffffff30'); r.addColorStop(1, '#ffffff05');
  g.fillStyle = r; g.beginPath(); g.arc(0, 0, 90, 0, Math.PI * 2); g.fill();
  return (runeTex = baked(c));
}

/** Each shrine's colour: Power red, Frenzy orange, Warding blue, Storms violet. */
export const SHRINE_COLOUR: Record<ShrineKind, number> = { power: 0xff4030, frenzy: 0xffa020, warding: 0x40a0ff, storm: 0xb070ff };

/** An enemy's figure, armed. The Chieftain is a brute twice as tall; his guards are brutes a little taller than usual,
 *  with swords. The Lich is a skeleton mage grown as tall; the other bosses their own (big) models, at that height too. */
export function enemyFigure(type: EnemyType): Figure {
  const fig = type === 'chieftain' ? makeFigure('brute', 3.6) : type === 'guard' ? makeFigure('brute', 2.8) : type === 'hobgoblin' ? makeFigure('goblin', 2.7)
    : type === 'lich' ? makeFigure('skelmage', 4.2) : isBoss(type) ? makeFigure(type as ModelKey, 3.6) : makeFigure(type as ModelKey);
  if (type === 'raider') attach(fig, 'Fist.R', makeProp('axe'));
  if (type === 'bandit' || type === 'woodbandit') attach(fig, 'Fist.R', makeProp('blade'));
  if (type === 'minion' || type === 'guard') attach(fig, 'handslot.r', makeProp('blade'));
  if (type === 'brute' || type === 'chieftain') attach(fig, 'handslot.r', makeProp('axe'));
  if (type === 'archer') attach(fig, 'handslot.r', makeProp('crossbow'));
  if (type === 'skelmage' || type === 'lich') attach(fig, 'handslot.r', makeProp('staff'));
  return fig;
}
/** The clip an enemy stands about in. */
export const idleClip = (type: EnemyType) => CLIPS[type].idle;

const CLIPS: Record<EnemyType, { idle: string; run: string; hurt: string; stun: string; death: string; spawn?: string; runScale: number }> = {
  archer: { idle: 'Idle_Combat', run: 'Running_C', hurt: 'Hit_A', stun: 'Hit_A', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 1 },
  skelmage: { idle: 'Idle_Combat', run: 'Running_C', hurt: 'Hit_A', stun: 'Hit_A', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 1 },
  wolf: { idle: 'Idle', run: 'Gallop', hurt: 'Idle_HitReact_Left', stun: 'Idle_HitReact_Left', death: 'Death', runScale: 0.6 },
  rat: { idle: 'Rat_Idle', run: 'Rat_Run', hurt: 'Rat_Jump', stun: 'Rat_Idle', death: 'Rat_Death', runScale: 0.7 },
  wasp: { idle: 'Wasp_Flying', run: 'Wasp_Flying', hurt: 'Wasp_Flying', stun: 'Wasp_Flying', death: 'Wasp_Death', runScale: 1 },
  snake: { idle: 'Snake_Idle', run: 'Snake_Walk', hurt: 'Snake_Jump', stun: 'Snake_Idle', death: 'Snake_Jump', runScale: 0.8 },
  frog: { idle: 'Frog_Idle', run: 'Frog_Jump', hurt: 'Frog_Jump', stun: 'Frog_Idle', death: 'Frog_Death', runScale: 0.8 },
  zombie: { idle: 'Idle', run: 'Walk', hurt: 'RecieveHit', stun: 'RecieveHit', death: 'Death', runScale: 0.9 },
  bandit: { idle: 'Idle', run: 'Run', hurt: 'RecieveHit', stun: 'RecieveHit', death: 'Death', runScale: 1.0 },
  woodbandit: { idle: 'Idle', run: 'Run', hurt: 'RecieveHit', stun: 'RecieveHit', death: 'Death', runScale: 1.0 },
  ogre: { idle: 'Idle', run: 'Walk', hurt: 'HitReact', stun: 'HitReact', death: 'Death', runScale: 0.7 },
  bat: { idle: 'Bat_Flying', run: 'Bat_Flying', hurt: 'Bat_Hit', stun: 'Bat_Hit', death: 'Bat_Death', runScale: 1 },
  prickling: { idle: 'Idle', run: 'Walk', hurt: 'HitRecieve', stun: 'HitRecieve', death: 'Death', runScale: 1.0 },
  thornhulk: { idle: 'Idle', run: 'Walk', hurt: 'HitReact', stun: 'HitReact', death: 'Death', runScale: 0.9 },
  spider: { idle: 'Spider_Idle', run: 'Spider_Walk', hurt: 'Spider_Jump', stun: 'Spider_Idle', death: 'Spider_Death', runScale: 0.9 },
  hobgoblin: { idle: 'Idle', run: 'Run', hurt: 'RecieveHit', stun: 'RecieveHit', death: 'Death', runScale: 0.8 },
  goblin: { idle: 'Idle', run: 'Run', hurt: 'RecieveHit', stun: 'RecieveHit', death: 'Death', runScale: 1.1 },
  minion: { idle: 'Idle_Combat', run: 'Running_C', hurt: 'Hit_A', stun: 'Hit_B', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 1 },
  guard: { idle: 'Idle_Combat', run: 'Running_C', hurt: 'Block_Hit', stun: 'Block_Hit', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 0.9 },
  chieftain: { idle: 'Idle_Combat', run: 'Walking_D_Skeletons', hurt: 'Block_Hit', stun: 'Block_Hit', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 1 },
  snowling: { idle: 'Idle', run: 'Walk', hurt: 'HitRecieve', stun: 'HitRecieve', death: 'Death', runScale: 1.0 },
  icewolf: { idle: 'Idle', run: 'Gallop', hurt: 'Idle_HitReact_Left', stun: 'Idle_HitReact_Left', death: 'Death', runScale: 0.6 },
  raider: { idle: 'Idle', run: 'Run', hurt: 'RecieveHit', stun: 'RecieveHit', death: 'Death', runScale: 1.0 },
  yeti: { idle: 'Idle', run: 'Walk', hurt: 'HitReact', stun: 'HitReact', death: 'Death', runScale: 0.9 },
  sporeking: { idle: 'Idle', run: 'Walk', hurt: 'HitReact', stun: 'HitReact', death: 'Death', runScale: 0.7 },
  lich: { idle: 'Idle_Combat', run: 'Running_C', hurt: 'Hit_A', stun: 'Hit_A', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 0.7 },
  bogtyrant: { idle: 'Idle', run: 'Walk', hurt: 'HitReact', stun: 'HitReact', death: 'Death', runScale: 0.8 },
  sandreaver: { idle: 'Idle', run: 'Run', hurt: 'HitReact', stun: 'HitReact', death: 'Death', runScale: 0.8 },
  rimefiend: { idle: 'Idle', run: 'Walk', hurt: 'HitReact', stun: 'HitReact', death: 'Death', runScale: 0.7 },
  brute: { idle: 'Idle_Combat', run: 'Walking_D_Skeletons', hurt: 'Hit_A', stun: 'Block_Hit', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 1.2 },
};

/** The behind-the-back camera: how far back and up, where it looks, and how fast it swings round behind him. */
/** How it swings round behind him, gently enough not to make you queasy (the usual third-person tricks):
 *  - it follows the way he's running (smoothed), not the way he faces, so turning to an enemy never moves it;
 *  - a dead zone: it starts turning only once he's run more than `start` off its line for `wait` s, then keeps on till
 *    it's within `stop` (so small steering never sways it, and it settles squarely behind him);
 *  - a critically damped spring (`spring`, 1/s) with a top speed (`most`, rad/s): it eases into a turn and out of it,
 *    never jerking. */
const CAM_BEHIND = { back: 17, up: 14, ahead: 1.5, lookY: 0.4, start: 0.45, stop: 0.05, wait: 0.35, spring: 2.2, most: 1.1, heading: 4 };

/** The swamp's water as masks over the box round its wet cells: the cells' squares, lobed and jittered, blurred, then
 *  cut off with a little noise so the shore wanders instead of running along the grid; the mud's mask the same, wider
 *  and softer. White where there's water (alphaMap reads green). */
function shoreMask(cells: Set<string>) {
  const ks = [...cells].map(k => k.split(',').map(Number));
  const x0 = Math.min(...ks.map(k => k[0])) - 1, z0 = Math.min(...ks.map(k => k[1])) - 1, x1 = Math.max(...ks.map(k => k[0])) + 2, z1 = Math.max(...ks.map(k => k[1])) + 2;
  const PPM = 4, W = (x1 - x0) * CELL * PPM, H = (z1 - z0) * CELL * PPM, C = CELL * PPM;
  let seed = ks.length * 7919 + Math.abs(x0 * 31 + z0) + 1; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const a = document.createElement('canvas'); a.width = W; a.height = H;
  const g = a.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff';
  for (const [cx, cz] of ks) {
    const px = (cx - x0) * C, pz = (cz - z0) * C;
    g.fillRect(px + C * 0.08, pz + C * 0.08, C * 0.84, C * 0.84);
    for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(px + C * (0.2 + r() * 0.6), pz + C * (0.2 + r() * 0.6), C * (0.3 + r() * 0.3), 0, Math.PI * 2); g.fill(); } // (lobes)
  }
  const blurred = (px: number) => { const b = document.createElement('canvas'); b.width = W; b.height = H; const bg = b.getContext('2d')!; bg.filter = `blur(${px}px)`; bg.drawImage(a, 0, 0); return bg.getImageData(0, 0, W, H).data; };
  const sharp = blurred(C * 0.28), soft = blurred(C * 0.5);
  // Value noise on a grid of about 1.5 m, smoothly interpolated.
  const N = 6, gw = Math.ceil(W / N) + 2, gh = Math.ceil(H / N) + 2, grid = Array.from({ length: gw * gh }, r);
  const noise = (x: number, y: number) => { const gx = x / N, gy = y / N, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const v = (i: number, j: number) => grid[(iy + j) * gw + ix + i]; return (v(0, 0) * (1 - sx) + v(1, 0) * sx) * (1 - sy) + (v(0, 1) * (1 - sx) + v(1, 1) * sx) * sy; };
  const ss = (e0: number, e1: number, v: number) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const water = new Uint8Array(W * H * 4), mud = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, n = noise(x, y) - 0.5, j = ((H - 1 - y) * W + x) * 4; // (rows flipped: the plane's v runs up)
    const wv = ss(0.46, 0.56, sharp[i] / 255 + n * 0.22) * 255, mv = ss(0.18, 0.42, soft[i] / 255 + n * 0.25) * 200;
    water[j] = water[j + 1] = water[j + 2] = wv; water[j + 3] = 255;
    mud[j] = mud[j + 1] = mud[j + 2] = mv; mud[j + 3] = 255;
  }
  const tex = (d: Uint8Array) => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return { x: x0 * CELL, z: z0 * CELL, w: (x1 - x0) * CELL, h: (z1 - z0) * CELL, water: tex(water), mud: tex(mud) };
}

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(44, 1, 0.3, 140);
  readonly fx: Fx;
  world: WorldView;
  private folk: Folk;
  private worldSeed: number;
  private arrow: HTMLElement;
  private player: Figure;
  /** The warrior's horse, under him once he's mounted; how high he sits in the saddle. */
  private horse: Figure;
  private standY = 0;
  private cls: ClassId = 'knight';
  private shotAt = -1; // seconds since the Archer's last arrow (for the shooting clip)
  /** The Archer's Frost Trap, set on the ground: a frosted ring with a snowflake. */
  private trapMesh = (() => {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 24), new THREE.MeshBasicMaterial({ color: 0x9ae0ff, transparent: true, opacity: 0.75, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; g.add(ring);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), new THREE.MeshBasicMaterial({ color: 0x3a8ab8, transparent: true, opacity: 0.35, depthWrite: false }));
    core.rotation.x = -Math.PI / 2; core.position.y = -0.005; g.add(core);
    for (let k = 0; k < 3; k++) { const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.1), new THREE.MeshBasicMaterial({ color: 0xe0f6ff, transparent: true, opacity: 0.85, depthWrite: false })); bar.rotation.set(-Math.PI / 2, 0, k * Math.PI / 3); g.add(bar); }
    g.visible = false; g.position.y = 0.06;
    return g;
  })();
  private seat = { y: 0.9, z: 0.38 };
  private playerShadow: THREE.Mesh;
  private enemies = new Map<number, EnemyView>();
  private camPos = new THREE.Vector3();
  private playerFlash = 0;
  private cheer = false;
  private dead = false;
  private sun!: THREE.DirectionalLight;
  private beams = new Map<number, THREE.Group>(); // items on the ground
  // Greens on their way down: a glowing comet arcing through the sky from where it dropped, trailing green light.
  private comets: { id: number; from: THREE.Vector3; to: THREE.Vector3; t: number; head: THREE.Sprite; c: LootColours }[] = [];
  private glows: { s: THREE.Sprite; life: number; max: number; size: number }[] = [];
  private glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, '#ffffff'); r.addColorStop(0.25, '#d0d0d0'); r.addColorStop(0.6, '#ffffff22'); r.addColorStop(1, '#00000000'); // white: tinted per rarity
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return baked(c);
  })();
  private shrineViews = new Map<number, { g: THREE.Group; gem: THREE.Group; glow: THREE.Sprite; light: THREE.Mesh; motes: THREE.Sprite[]; gemMat: THREE.MeshStandardMaterial }>();
  private aura: THREE.Mesh;
  private hearthGlow = 0; // > 0: the Hearthstone being cast (seconds)
  private hemi: THREE.HemisphereLight;
  private under: DungeonKind | null = null; // in the cave, crypt or swamp (their own light and haze), and which
  private caveBits = new THREE.Group(); // torch flames and their glow, the cave mouths, the lantern
  private flames: { s: THREE.Sprite; pool: THREE.Mesh; k: number }[] = [];
  private lantern!: THREE.Mesh;
  private lastStep: { x: number; z: number; walked: number } | null = null; // the shrine buff, round the warrior's feet
  private shots = new Map<number, THREE.Object3D>();
  private bang: THREE.Sprite;
  private trail: SwordTrail;
  private time = 0;

  constructor(canvas: HTMLCanvasElement, popLayer: HTMLElement, seed: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.3;
    // Shadows: one 1024 px map from the sun, following the warrior, so everything near you casts one.
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // The forest at midday: bright sky light, a high warm sun with short shadows, and a pale green haze in the distance
    // (it also hides where the world stops loading). A light CSS vignette softens the edges (no post-processing: too
    // slow on phones).
    const mist = 0x9cb8ac;
    this.scene.background = new THREE.Color(mist);
    this.scene.fog = new THREE.Fog(mist, 48, 100);
    this.hemi = new THREE.HemisphereLight(0xe8f0ff, 0x4a5638, 1.45);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xffe8c4, 2.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 26, bottom: -14, near: 1, far: 70 });
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
    this.scene.add(sun, sun.target);
    this.sun = sun;
    setTerrain(this.renderer, seed, zone(seed)); // (the hills: before the world's built on them)
    this.world = new WorldView(this.scene, seed);
    this.worldSeed = seed;
    this.folk = new Folk(this.scene);
    this.folk.reset(zone(seed).town);
    // The guide arrow: a golden chevron at the edge of the screen, on the side where the target is.
    this.arrow = document.getElementById('guide')!;
    // (level tags drawn before the game's font had loaded are redrawn once it has)
    void document.fonts?.ready.then(() => { this.tags.clear(); for (const v of this.enemies.values()) v.lvlKey = ''; });
    this.fx = new Fx(this.scene, this.camera, popLayer);
    this.fx.warm(this.renderer);
    this.player = makeFigure('knight');
    this.scene.add(this.player.root);
    this.horse = makeFigure('horse');
    this.horse.root.visible = false;
    this.player.root.add(this.horse.root);
    this.standY = this.player.body.position.y;
    loop(this.horse, 'Idle');
    this.playerShadow = this.blob(0.55);
    loop(this.player, 'Idle');
    this.trail = new SwordTrail(this.player.body.getObjectByName('1H_Sword')!); // (still tracks the hand when another weapon is shown)
    this.scene.add(this.trail.mesh);
    this.cls = 'knight';
    this.scene.add(this.trapMesh);
    // The red arrow over the enemy you're attacking, pointing down at it, bobbing slowly.
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.beginPath(); g.moveTo(40, 14); g.lineTo(88, 14); g.lineTo(88, 58); g.lineTo(112, 58); g.lineTo(64, 116); g.lineTo(16, 58); g.lineTo(40, 58); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#1a0606'; g.stroke(); g.fillStyle = '#ffffff'; g.fill();
    const tex = baked(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.bang = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, color: 0xff5a3c }));
    this.bang.scale.setScalar(0.9); this.bang.renderOrder = 20; this.bang.visible = false;
    this.scene.add(this.bang);
    this.aura = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.aura.rotation.x = -Math.PI / 2; this.aura.visible = false;
    this.scene.add(this.aura);
  }

  /** Where on screen (px) to put the health and rage bars: just over the warrior's head. */
  /** An enemy's debuffs, in the order they went on (as over its health bar). */
  debuffsOf(id: number): readonly string[] { return this.enemies.get(id)?.order ?? []; }

  /** What each quest giver has over their head. */
  giverMarks(marks: GiverMark[]) { this.folk.setMarks(marks); }
  /** The quest giver drawn nearest a point on the screen, if any. */
  giverAt(x: number, y: number) { const c = this.renderer.domElement; return this.folk.giverAt(x, y, this.camera, c.clientWidth, c.clientHeight); }

  /** The enemy drawn nearest a point on the screen (within 56 px of its body), for tapping one to target it. */
  enemyAt(x: number, y: number): number | null {
    const c = this.renderer.domElement;
    let best: number | null = null, bestD = 56;
    for (const [id, v] of this.enemies) {
      if (!v.bar.visible) continue; // (dead, lying)
      const p = v.fig.root.position.clone(); p.y += v.stars.position.y * 0.5 + heightAt(p.x, p.z); p.project(this.camera);
      if (p.z > 1) continue;
      const d = Math.hypot((p.x + 1) / 2 * c.clientWidth - x, (1 - p.y) / 2 * c.clientHeight - y);
      if (d < bestD) { bestD = d; best = id; }
    }
    return best;
  }

  /** Where his feet are on screen (for the pop-ups under him). */
  underFeet(): { x: number; y: number } {
    const v = this.player.root.position.clone(); v.y += heightAt(v.x, v.z);
    v.project(this.camera);
    const c = this.renderer.domElement;
    return { x: (v.x + 1) / 2 * c.clientWidth, y: (1 - v.y) / 2 * c.clientHeight };
  }

  overHead(): { x: number; y: number } {
    const v = this.player.root.position.clone(); v.y += VITALS_HEIGHT + heightAt(v.x, v.z);
    v.project(this.camera);
    const c = this.renderer.domElement;
    return { x: (v.x + 1) / 2 * c.clientWidth, y: (1 - v.y) / 2 * c.clientHeight };
  }

  private lvlGeo = new THREE.PlaneGeometry(LEVEL_TAG, LEVEL_TAG);
  /** The quest-yellow sword shown beside the level of a mob the quest you're on asks for (drawn once). */
  private questMat = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d')!, path = new Path2D(GAME_ICONS.strike);
    g.translate(6, 6); g.scale(52 / 512, 52 / 512);
    g.lineWidth = 60; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.stroke(path); g.fillStyle = '#ffd24a'; g.fill(path);
    const tex = baked(cv); tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  })();
  private tags = new Map<string, THREE.Texture>();
  /** A mob's level as a little picture (made once per level and colour): the number in its colour with a dark edge, or
   *  a red skull for one 10+ levels above you. */
  /** The debuffs' icons: each ability's own button icon (the same file, so it always matches), in a dark red frame, as
   *  WoW shows a debuff. */
  private debuffImg: Partial<Record<Debuff, HTMLImageElement>> = {};
  private debuffMat = Object.fromEntries(DEBUFFS.map(id => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d')!;
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const glyph = ARCHER_GLYPH[id];
    if (glyph) {
      // The Archer's: her button's glyph on its colour (layout.ts), in the same frame.
      const grad = g.createRadialGradient(26, 20, 4, 32, 32, 40); grad.addColorStop(0, glyph[0]); grad.addColorStop(1, glyph[1]);
      g.fillStyle = '#0a0607'; g.fillRect(0, 0, 64, 64); g.fillStyle = grad; g.fillRect(5, 5, 54, 54);
      g.save(); g.translate(12, 12); g.scale(40 / 512, 40 / 512); g.fillStyle = '#fff6e0'; const key = `ab_${id}`, turn = ICON_TURN[key], path = new Path2D(); path.addPath(new Path2D(GAME_ICONS[key]), turn ? new DOMMatrix([...TURN_MATRIX[turn]]) : undefined); g.fill(path); g.restore();
      g.strokeStyle = '#c0281c'; g.lineWidth = 4; g.strokeRect(3, 3, 58, 58);
      return [id, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false })];
    }
    const img = new Image();
    img.onload = () => {
      g.fillStyle = '#0a0607'; g.fillRect(0, 0, 64, 64); g.drawImage(img, 5, 5, 54, 54);
      g.strokeStyle = '#c0281c'; g.lineWidth = 4; g.strokeRect(3, 3, 58, 58);
      t.needsUpdate = true;
    };
    this.debuffImg[id] = img; img.src = ABILITY_ICON(id);
    return [id, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false })];
  })) as Record<Debuff, THREE.MeshBasicMaterial>;
  /** The debuffs follow their buttons: the icons for the weapon type in your main hand. */
  rendIcon(weapon: Weapon) {
    for (const [id, img] of Object.entries(this.debuffImg) as [Debuff, HTMLImageElement][]) { const src = ABILITY_ICON(id, weapon); if (!img.src.endsWith(src.replace(/^\.\//, ''))) img.src = src; }
  }

  private levelTag(level: number, c: Con) {
    const key = `${level}|${c}`;
    let tex = this.tags.get(key);
    if (tex) return tex;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d')!;
    const colour = { grey: '#9d9d9d', green: '#40c040', white: '#f2ead8', red: '#ff3a2a', skull: '#ff3a2a' }[c];
    if (c === 'skull') {
      g.translate(6, 6); g.scale(52 / 512, 52 / 512);
      const path = new Path2D(GAME_ICONS.skull);
      g.lineWidth = 60; g.strokeStyle = '#000'; g.stroke(path); g.fillStyle = colour; g.fill(path);
    } else {
      g.font = `700 ${level > 9 ? 40 : 46}px "Alegreya Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 8; g.strokeStyle = '#000'; g.lineJoin = 'round'; g.strokeText(String(level), 32, 34);
      g.fillStyle = colour; g.fillText(String(level), 32, 34);
    }
    tex = baked(cv); tex.colorSpace = THREE.SRGBColorSpace;
    this.tags.set(key, tex);
    return tex;
  }

  /** Point the guide arrow at the objective, from the edge of the screen on its side (clear of the bars at the top and
   *  the buttons at the bottom); hidden when the target's in view or you're close. */
  /** `goal`: the target (the arrow hides once it's near or on screen) and the point down the way there to point at. */
  pointTo(goal: { at: { x: number; z: number }; target: { x: number; z: number } } | null, dead: boolean) {
    const p = this.player.root.position, el = this.arrow;
    const hide = () => { if (!el.hidden) el.hidden = true; };
    if (!goal || dead || Math.hypot(goal.target.x - p.x, goal.target.z - p.z) < 12) return hide();
    const at = goal.at, d = Math.max(0.1, Math.hypot(at.x - p.x, at.z - p.z));
    const w = this.renderer.domElement.clientWidth, h = this.renderer.domElement.clientHeight;
    const screen = (x: number, z: number) => { const v = new THREE.Vector3(x, 1 + heightAt(x, z), z).project(this.camera); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, behind: v.z > 1 }; };
    const me = screen(p.x, p.z), there = screen(goal.target.x, goal.target.z);
    const box = { l: GUIDE.side, r: w - GUIDE.side, t: GUIDE.top, b: h - GUIDE.bottom };
    if (!there.behind && there.x > box.l && there.x < box.r && there.y > box.t && there.y < box.b) return hide();
    // From you towards it, out to the edge of that box. The way on screen comes from a point a few metres from you
    // towards it (always in view: the target itself can be past the camera's far plane, which flips its projection).
    const k0 = 4 / d, toward = screen(p.x + (at.x - p.x) * k0, p.z + (at.z - p.z) * k0);
    let dx = toward.x - me.x, dy = toward.y - me.y;
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    const ox = Math.min(box.r, Math.max(box.l, me.x)), oy = Math.min(box.b, Math.max(box.t, me.y));
    const tx = dx > 0 ? (box.r - ox) / dx : dx < 0 ? (box.l - ox) / dx : Infinity;
    const ty = dy > 0 ? (box.b - oy) / dy : dy < 0 ? (box.t - oy) / dy : Infinity;
    const k = Math.min(tx, ty), bob = Math.sin(this.time * 5) * 4;
    el.hidden = false;
    el.style.transform = `translate(${ox + dx * (k + bob)}px, ${oy + dy * (k + bob)}px) rotate(${Math.atan2(dy, dx)}rad)`;
  }

  marker(id: number | null, now: boolean) {
    const v = id === null ? undefined : this.enemies.get(id);
    this.bang.visible = !!v;
    if (!v) return;
    const top = isBoss(v.type) ? 4.6 : v.type === 'brute' ? 3.3 : 2.6;
    this.bang.position.set(v.fig.root.position.x, top + 1.05 + Math.sin(this.time * 2.4) * 0.18, v.fig.root.position.z); // (above its health bar)
    (this.bang.material as THREE.SpriteMaterial).color.setHex(now ? 0xffd040 : 0xff2a1c);
    this.bang.scale.setScalar(0.75);
  }

  private blob(r: number) {
    // A faint contact shadow right under the feet; the sun casts the real one.
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.015;
    this.scene.add(m);
    return m;
  }

  // Resolution follows the frame rate: it starts at up to 1.75× (sharp on a phone) and steps down a quarter at a time
  // while frames run slow (to 1×, plain CSS pixels), and back up once there's been plenty of headroom for a while.
  private ratio = Math.min(devicePixelRatio, RES.max);
  private frames = 0; private spent = 0; private calm = 0;
  private adapt(realDt: number) {
    if (realDt > 0.25) return; // (a tab switch or a stall loading something: not the steady frame rate)
    this.frames++; this.spent += realDt;
    if (this.spent < RES.every) return;
    const avg = this.spent / this.frames; this.frames = 0; this.spent = 0;
    const was = this.ratio;
    if (avg > 1 / RES.slow) { this.ratio = Math.max(RES.min, this.ratio - 0.25); this.calm = 0; }
    else if (avg < 1 / RES.fast && ++this.calm >= RES.calm) { this.ratio = Math.min(Math.min(devicePixelRatio, RES.max), this.ratio + 0.25); this.calm = 0; }
    if (this.ratio !== was) { const s = this.renderer.getSize(new THREE.Vector2()); this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(s.x, s.y, false); }
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Everything round the start ready to show (the town's scenery and its folk), so nothing pops in. */
  prepare(s: State) { return Promise.all([this.world.whenReady(s.player.pos.x, s.player.pos.z), this.folk.loaded]).then(() => {}); }

  /** A fresh room: drop the old enemies' models. */
  reset(s: State) {
    // Each run has its own map: rebuild the world when the seed changes.
    if (s.worldSeed !== this.worldSeed) {
      this.scene.remove(this.world.group);
      setTerrain(this.renderer, s.worldSeed, zone(s.worldSeed));
      this.scene.traverse(o => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) x.needsUpdate = true; }); // (new hills: every shader again; setTerrain does the cached ones)
      this.world = new WorldView(this.scene, s.worldSeed);
      this.worldSeed = s.worldSeed;
      this.folk.reset(zone(s.worldSeed).town);
    }
    for (const v of this.enemies.values()) this.removeEnemy(v);
    this.enemies.clear();
    this.cheer = false; this.dead = false;
    for (const o of this.shots.values()) this.scene.remove(o);
    this.shots.clear();
    for (const g of this.beams.values()) this.scene.remove(g);
    this.beams.clear();
    for (const c of this.comets) this.scene.remove(c.head);
    for (const g of this.glows) this.scene.remove(g.s);
    this.comets = []; this.glows = [];
    this.buildCaveBits(s);
    for (const v of this.shrineViews.values()) this.scene.remove(v.g);
    this.shrineViews.clear();
    for (const sh of zone(s.worldSeed).shrines) this.addShrine(sh.id, sh.x, sh.z, sh.kind);
    loop(this.player, 'Idle', 0);
    this.camPos.set(s.player.pos.x, 0, s.player.pos.z);
  }

  private removeEnemy(v: EnemyView) {
    this.scene.remove(v.fig.root, v.shadow, v.zone);
  }

  private addEnemy(e: Enemy): EnemyView {
    const fig = enemyFigure(e.type);
    this.scene.add(fig.root);
    const d = ENEMIES[e.type];
    // The strike zone: a faint wedge showing where the hit will land, filling up as the wind-up runs.
    const sector = (opacity: number) => {
      const g = new THREE.CircleGeometry(d.reach + 0.45, 28, -d.arc / 2, d.arc);
      g.rotateX(-Math.PI / 2); g.rotateY(-Math.PI / 2);
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity, depthWrite: false }));
    };
    const zone = new THREE.Group();
    zone.add(sector(0.18));
    const zoneFill = sector(0.4);
    zone.add(zoneFill);
    zone.position.y = 0.03; zone.visible = false;
    this.scene.add(zone);
    // Dizzy stars for stunned and staggered enemies.
    const stars = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: 0xffe25a }));
      st.position.set(Math.cos(k * 2.09) * 0.32, 0, Math.sin(k * 2.09) * 0.32);
      stars.add(st);
    }
    stars.visible = false;
    fig.root.add(stars);
    stars.position.y = isBoss(e.type) ? 3.7 : e.type === 'brute' ? 2.4 : 1.9;
    // A health bar, with its level to the left (coloured as WoW does by how it compares with yours; a skull for 10+
    // above), shown while it's up.
    const bar = new THREE.Group();
    // Thin and dark-framed, in a deep red.
    // (Drawn in the transparent pass, after the ground: the areas' floors fade at their edges, so they're drawn there too
    // and would cover an opaque bar.)
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.07), new THREE.MeshBasicMaterial({ color: 0x080506, depthTest: false, depthWrite: false, transparent: true }));
    const fillGeo = new THREE.PlaneGeometry(0.76, 0.04); fillGeo.translate(0.38, 0, 0);
    const barFill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0xb02a1c, depthTest: false, depthWrite: false, transparent: true }));
    barFill.position.set(-0.38, 0, 0.001);
    bg.renderOrder = 10; barFill.renderOrder = 11;
    const lvl = new THREE.Mesh(this.lvlGeo, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }));
    lvl.position.set(-0.4 - LEVEL_TAG / 2, 0, 0.002); lvl.renderOrder = 12;
    const quest = new THREE.Mesh(this.lvlGeo, this.questMat);
    quest.scale.setScalar(0.8); quest.position.set(-0.4 - LEVEL_TAG * 1.25, 0, 0.002); quest.renderOrder = 12; quest.visible = false;
    // The debuffs (Rend, Sunder Armour): icons in a row on the bar's top edge while they last, in the order they went on.
    const debuffs = Object.fromEntries(DEBUFFS.map(id => {
      const m = new THREE.Mesh(this.lvlGeo, this.debuffMat[id]);
      m.scale.setScalar(0.85); m.position.set(0.3, LEVEL_TAG * 0.62, 0.003); m.renderOrder = 12; m.visible = false;
      return [id, m];
    })) as unknown as Record<Debuff, THREE.Mesh>;
    bar.add(bg, barFill, lvl, quest, ...Object.values(debuffs));
    bar.position.y = stars.position.y + 0.25;
    bar.visible = false;
    fig.root.add(bar);
    const v: EnemyView = { fig, type: e.type, shadow: this.blob(d.radius * 1.15), zone, zoneFill, stars, bar, barFill, flashT: 0, last: '', lastPos: new THREE.Vector2(e.pos.x, e.pos.z), deadT: 0, spawnT: 0, lain: false, lvl, lvlKey: '', quest, debuffs, order: [] };
    this.enemies.set(e.id, v);
    return v;
  }

  /** Draw a frame between two ticks. `dt` is animation time (0 during hit-stop). */
  render(prev: State, cur: State, alpha: number, dt: number, realDt: number) {
    this.time += dt;
    const p0 = prev.player, p1 = cur.player;
    // Through a cave mouth: no sliding across the gap, and the camera jumps with you.
    const jump = Math.hypot(p1.pos.x - p0.pos.x, p1.pos.z - p0.pos.z) > 8;
    const px = jump ? p1.pos.x : lerp(p0.pos.x, p1.pos.x, alpha), pz = jump ? p1.pos.z : lerp(p0.pos.z, p1.pos.z, alpha);
    if (jump || Math.hypot(this.camPos.x - px, this.camPos.z - pz) > 30) this.camPos.set(px, 0, pz);
    { const pos = { x: px, z: pz }, dg = dungeonAt(zone(cur.worldSeed), pos); this.caveMode(dg?.kind ?? null, dg ? depthIn(dg, pos) : 0); }
    this.drawCave(px, pz, realDt);
    this.player.root.position.set(px, 0, pz);
    this.player.root.rotation.y = lerpAngle(p0.facing, p1.facing, alpha);
    this.playerShadow.position.set(px, 0.015, pz);
    // Footsteps: one every 1.4 m walked (not while charging).
    if (this.lastStep) {
      const d = Math.hypot(px - this.lastStep.x, pz - this.lastStep.z);
      if (d > 3) this.lastStep = { x: px, z: pz, walked: 0 }; // a teleport or a new run
      else if (p1.action.kind !== 'charge') {
        this.lastStep.walked += d; this.lastStep.x = px; this.lastStep.z = pz;
        if (this.lastStep.walked > (p1.mounted ? 1.1 : 1.4)) { this.lastStep.walked = 0; const g = groundOf(cur.place); if (p1.mounted) sfx.hoof(g); else sfx.step(g); } // (hooves on the horse)
      } else { this.lastStep.x = px; this.lastStep.z = pz; }
    } else this.lastStep = { x: px, z: pz, walked: 0 };
    this.animatePlayer(cur);
    this.player.mixer.update(dt);
    if (this.shotAt >= 0) this.shotAt += dt;
    const tr = cur.trap; this.trapMesh.visible = !!tr; if (tr) { this.trapMesh.position.set(tr.x, 0.06, tr.z); this.trapMesh.rotation.y += dt * 0.6; }
    if (cur.style === 'two' && !p1.mounted) bothHands(this.player.root); // (both hands on a two-handed weapon)
    if (this.horse.root.visible) this.horse.mixer.update(dt);
    this.folk.update(dt, { x: px, z: pz }, this.time);
    // The swoosh follows the blade from just before the hit through the follow-through (the Warrior's sword only).
    const a = p1.action;
    const swinging = a.kind === 'swing' ? a.t > SWING.windup * 0.4 && a.t < SWING.windup + SWING.recover * 0.5
      : a.kind === 'ability' ? a.t > STRIKE.windup * 0.4 && a.t < STRIKE.windup + STRIKE.recover * 0.5
      : a.kind === 'clap' ? a.t > THUNDERCLAP.windup * 0.4 && a.t < THUNDERCLAP.windup + 0.08 : false;
    this.trail.update(realDt, swinging, a.kind === 'ability' || a.kind === 'clap' ? 1 : a.kind === 'swing' && a.with !== 'auto' ? 0.6 : 0,
      a.kind === 'swing' && a.with === 'heroic' ? 0xff2a18 : a.kind === 'swing' && a.with === 'cleave' ? 0x3cff70 : null); // (Heroic Strike red, Cleave green)
    this.drawLoot(cur, realDt);
    this.drawShrines(cur, px, pz, realDt);
    this.drawShots(prev, cur, alpha, realDt);
    this.playerFlash = Math.max(0, this.playerFlash - realDt);
    flash(this.player, this.playerFlash > 0 ? 0.9 : 0, 0xff2020);

    const seen = new Set<number>(), wanted = cur.boss === null ? cur.givers.filter(g => g.status === 'taken').flatMap(g => QUESTS.find(q => q.id === g.quest)?.from ?? []) : []; // (with the Chieftain up, he alone)
    for (const e of cur.enemies) {
      seen.add(e.id);
      const v = this.enemies.get(e.id) ?? this.addEnemy(e);
      const e0 = prev.enemies.find(x => x.id === e.id) ?? e;
      const x = lerp(e0.pos.x, e.pos.x, alpha), z = lerp(e0.pos.z, e.pos.z, alpha);
      v.fig.root.position.set(x, 0, z);
      v.fig.root.rotation.y = lerpAngle(e0.facing, e.facing, alpha);
      v.shadow.position.set(x, 0.015, z);
      this.animateEnemy(v, e, x, z, dt);
      v.fig.mixer.update(dt);
      v.flashT = Math.max(0, v.flashT - realDt);
      flash(v.fig, v.flashT > 0 ? 0.55 : e.state === 'staggered' ? 0.25 + Math.sin(this.time * 18) * 0.15 : 0, e.state === 'staggered' && v.flashT <= 0 ? 0xffd040 : 0xffffff);
      v.bar.visible = e.state !== 'dead' && e.state !== 'lying';
      v.barFill.scale.x = Math.max(0.001, e.hp / e.maxHp);
      // Debuffs on: added to the end of the row as they go on, dropped as they wear off.
      for (const [id, on] of [['rend', e.bleed > 0 && !e.poison], ['sunder', e.sunderT > 0], ['sting', e.bleed > 0 && !!e.poison], ['mark', (e.markT ?? 0) > 0]] as [Debuff, boolean][]) {
        const k = v.order.indexOf(id);
        if (on && k < 0) v.order.push(id); else if (!on && k >= 0) v.order.splice(k, 1);
      }
      for (const id of DEBUFFS) v.debuffs[id].visible = false;
      v.order.forEach((id, k) => { const m = v.debuffs[id]; m.visible = true; m.position.x = 0.3 + k * LEVEL_TAG * 0.9; });
      v.quest.visible = wanted.includes(e.type) || e.id === cur.boss; // one the quest needs (or the Chieftain, while he's up)
      const c = con(e.level, cur.level), key = `${e.level}|${c}`;
      if (key !== v.lvlKey) { v.lvlKey = key; (v.lvl.material as THREE.MeshBasicMaterial).map = this.levelTag(e.level, c); (v.lvl.material as THREE.MeshBasicMaterial).needsUpdate = true; }
      v.bar.quaternion.copy(this.camera.quaternion);
      v.bar.quaternion.premultiply(v.fig.root.quaternion.clone().invert());
    }
    for (const [id, v] of this.enemies) if (!seen.has(id)) { this.removeEnemy(v); this.enemies.delete(id); }

    this.world.update(px, pz);
    // The sun (and its shadow map) follows the warrior; snapped to texels so shadows don't shimmer as you move.
    const snap = 40 / 1024, sx = Math.round(px / snap) * snap, sz = Math.round(pz / snap) * snap;
    this.sun.position.set(sx - 8, 26, sz + 6); // high, a little west: short midday shadows
    this.sun.target.position.set(sx, 0, sz - 4);
    this.fx.update(realDt);
    this.updateCamera(px, pz, realDt);
    this.renderer.render(this.scene, this.camera);
    this.adapt(realDt);
  }

  private animatePlayer(s: State) {
    const p = s.player, a = p.action, f = this.player;
    // On the horse: up in the saddle, the horse galloping (or standing) under him; his shadow grows to the horse's.
    this.horse.root.visible = p.mounted;
    f.body.position.set(0, this.standY + (p.mounted ? this.seat.y : 0), p.mounted ? this.seat.z : 0);
    this.playerShadow.scale.setScalar(p.mounted ? 2 : 1);
    if (p.mounted) {
      const speed = Math.hypot(p.vel.x, p.vel.z);
      loop(f, 'Sit_Chair_Pose', 0.08);
      if (speed > 0.6) loop(this.horse, 'Gallop', 0.15, Math.max(0.7, speed / 9)); else loop(this.horse, 'Idle', 0.2);
      return;
    }
    if (s.phase === 'dead') { if (!this.dead) { this.dead = true; once(f, 'Death_A', 0.1); } return; }
    // The Archer: her bow out while she shoots, or has a target out of reach and stands to shoot it.
    // The Archer: standing with a target, she shoots (the clip from each arrow loosed) or holds aim; moving, she runs
    // (her arrows fly all the same).
    if (s.cls === 'archer' && p.auto && p.target !== null && a.kind === 'none' && Math.hypot(p.vel.x, p.vel.z) < 0.6) {
      if (this.shotAt >= 0 && this.shotAt < 0.75) { scrub(f, '2H_Ranged_Shoot', 0.3 + this.shotAt, 0.06); return; }
      loop(f, '2H_Ranged_Aiming', 0.15); return;
    }
    if (a.kind === 'swing') {
      // Auto attack's swings take turns through the style's (the off hand its own); Heroic Strike and Cleave theirs.
      const c = SWING_CLIPS[s.style], k = a.hand === 'off' ? c.off ?? c.main[0] : a.with === 'heroic' ? c.heroic : a.with === 'cleave' ? c.cleave : c.main[a.n % c.main.length];
      scrub(f, k.clip, clipTime(a.t, SWING.windup, SWING.recover, k.from, k.impact, k.to), 0.05);
      return;
    }
    if (a.kind === 'ability') {
      const k = ABILITY_CLIPS[a.id][s.style];
      scrub(f, k.clip, clipTime(a.t, STRIKE.windup, STRIKE.recover, k.from, k.impact, k.to), 0.04);
      return;
    }
    if (a.kind === 'clap') {
      const c = THUNDERCLAP;
      scrub(f, c.clip, clipTime(a.t, c.windup, c.recover, c.clipFrom, c.clipImpact, c.clipTo), 0.04);
      return;
    }
    if (a.kind === 'charge') { scrub(f, 'Blocking', 0.4, 0.05); return; }
    if (a.kind === 'recover') { scrub(f, 'Block_Attack', 0.35 + a.t * 2, 0.04); return; }
    if (this.cheer && Math.hypot(p.vel.x, p.vel.z) < 0.2 && p.action.kind === 'none') { this.cheer = false; once(f, 'Cheer', 0.2); return; }
    if (f.current === f.actions.Cheer && f.actions.Cheer.isRunning() && Math.hypot(p.vel.x, p.vel.z) < 0.2) return;
    const speed = Math.hypot(p.vel.x, p.vel.z);
    if (speed > 0.6) loop(f, 'Running_A', 0.12, Math.max(0.7, speed / 5.6 * 1.15));
    else if (f.current === f.actions.Hit_A && f.actions.Hit_A.isRunning()) return;
    else loop(f, s.style === 'two' ? '2H_Melee_Idle' : 'Idle', 0.18); // (two-handed: the weapon held ready)
  }

  private animateEnemy(v: EnemyView, e: Enemy, x: number, z: number, dt: number) {
    const c = CLIPS[e.type], d = ENEMIES[e.type], f = v.fig;
    const moved = Math.hypot(x - v.lastPos.x, z - v.lastPos.y) / Math.max(dt, 1e-4);
    v.lastPos.set(x, z);
    v.zone.visible = e.state === 'windup';
    v.stars.visible = e.state === 'stunned' || e.state === 'staggered';
    if (v.stars.visible) v.stars.rotation.y += dt * 6;
    const changed = v.last !== e.state;
    v.last = e.state;
    switch (e.state) {
      case 'lying':
        // Lying among the bones, still as the rest of them.
        v.lain = true; f.root.scale.setScalar(1);
        if (f.actions.Skeletons_Inactive_Floor_Pose) scrub(f, 'Skeletons_Inactive_Floor_Pose', 0, 0);
        else scrub(f, c.death, f.actions[c.death].getClip().duration - 0.01, 0); // (a zombie lies as it fell)
        break;
      case 'spawn': {
        v.spawnT += dt;
        if (v.lain && f.actions.Skeletons_Awaken_Floor) {
          // Getting up off the floor: the whole clip over the time the engine gives it.
          const dur = f.actions.Skeletons_Awaken_Floor.getClip().duration;
          scrub(f, 'Skeletons_Awaken_Floor', Math.min(dur - 0.01, v.spawnT / AWAKEN.time * dur), 0.1);
          f.root.scale.setScalar(1);
          break;
        }
        if (v.lain) {
          // A zombie getting up: its death run backwards.
          const dur = f.actions[c.death].getClip().duration;
          scrub(f, c.death, Math.max(0, dur - 0.01 - v.spawnT / AWAKEN.time * dur), 0.1);
          f.root.scale.setScalar(1);
          break;
        }
        if (c.spawn) scrub(f, c.spawn, Math.min(3.5, v.spawnT / d.spawn * 2.2), 0);
        else loop(f, c.idle, 0);
        f.root.scale.setScalar(c.spawn ? 1 : Math.min(1, 0.3 + v.spawnT / d.spawn));
        break;
      }
      case 'windup': case 'strike': case 'recover': {
        f.root.scale.setScalar(1);
        const t = e.state === 'windup' ? d.windup - e.t : e.state === 'strike' ? d.windup + (d.active - e.t) : d.windup + d.active + (d.recover - e.t);
        scrub(f, d.clipAttack, clipTime(t, d.windup, d.active + d.recover, d.clipFrom, d.clipImpact, d.clipTo), 0.08);
        if (e.state === 'windup') {
          v.zone.position.set(x, 0.03, z);
          v.zone.rotation.y = e.facing;
          v.zoneFill.scale.setScalar(Math.max(0.05, 1 - e.t / d.windup));
        }
        break;
      }
      case 'hurt': if (changed) once(f, c.hurt, 0.04, 1.4); break;
      case 'stunned': case 'staggered': if (changed) once(f, c.stun, 0.05, 0.7); break;
      case 'dead':
        if (changed) { once(f, c.death, 0.05, e.type === 'goblin' ? 1.6 : 1.3); v.deadT = 0; }
        v.deadT += dt;
        v.shadow.visible = v.deadT < 2.5;
        if (v.deadT > 2.5) f.root.position.y = -(v.deadT - 2.5) * 0.8; // sink away
        break;
      default:
        f.root.scale.setScalar(1);
        // (Pacing about camp at a walk: the run slowed to match, not a sprint on the spot.)
        if (moved > 0.5) loop(f, c.run, 0.15, c.runScale * (e.state === 'idle' ? Math.max(0.45, Math.min(1, moved / ENEMIES[e.type].speed)) : 1)); else loop(f, c.idle, 0.2);
    }
  }

  /** 'behind': WoW's third person, the camera following behind him as he turns; 'top': the original high Diablo
   *  Immortal view, always looking north. A setting (Settings → Camera), so it's one tap back. */
  cameraMode: 'behind' | 'top' = 'behind';
  /** How far out the camera sits: 1 as designed, less is closer (1 / Settings → Zoom). */
  zoom = 1;
  /** The way the camera looks (radians, as the engine's facing: 0 = +z), eased round behind him. */
  camYaw = Math.PI;
  private lastCam = new THREE.Vector3();
  private camH = 0;
  private heading = Math.PI; private yawVel = 0; private offT = 0; private turning = false;
  /** Turn the camera round him by hand (a swipe above him): it stays there till he runs off another way. */
  look(dYaw: number) {
    if (this.cameraMode !== 'behind') return;
    const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    this.camYaw = wrapA(this.camYaw + dYaw); this.heading = this.camYaw; this.yawVel = 0; this.turning = false; this.offT = 0;
  }
  private updateCamera(px: number, pz: number, dt: number) {
    // Follow the warrior, eased.
    const k = 1 - Math.exp(-dt * 7);
    this.camPos.x += (px - this.camPos.x) * k;
    this.camPos.z += (pz - this.camPos.z) * k;
    const s = this.fx.shake;
    if (this.cameraMode === 'behind') {
      // Swing round behind the way he's running (CAM_BEHIND above), then sit 17 m back and 14 m up, looking at a
      // point just ahead of him.
      const C = CAM_BEHIND, mx = px - this.lastCam.x, mz = pz - this.lastCam.z, moving = dt > 0 && Math.hypot(mx, mz) > dt * 1.5;
      this.lastCam.set(px, 0, pz);
      const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
      if (moving) { const h = Math.atan2(mx, mz); this.heading += wrapA(h - this.heading) * (1 - Math.exp(-dt * C.heading)); }
      const off = wrapA(this.heading - this.camYaw);
      if (!moving) this.offT = 0;
      else if (Math.abs(off) > C.start) this.offT += dt; else if (!this.turning) this.offT = 0;
      if (moving && this.offT >= C.wait) this.turning = true;
      if (this.turning && (Math.abs(off) < C.stop || !moving)) this.turning = false;
      const goal = this.turning ? off : 0;
      this.yawVel += (C.spring * C.spring * goal - 2 * C.spring * this.yawVel) * dt;
      this.yawVel = Math.max(-C.most, Math.min(C.most, this.yawVel));
      this.camYaw = wrapA(this.camYaw + this.yawVel * dt);
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
      const z = this.zoom, gh = this.camH = this.camH + (heightAt(this.camPos.x, this.camPos.z) - this.camH) * k; // (rising and falling with the ground, eased)
      this.camera.position.set(this.camPos.x - fx * CAM_BEHIND.back * z + s.x, gh + CAM_BEHIND.up * z + s.y, this.camPos.z - fz * CAM_BEHIND.back * z + s.z);
      this.camera.lookAt(this.camPos.x + fx * CAM_BEHIND.ahead, gh + CAM_BEHIND.lookY, this.camPos.z + fz * CAM_BEHIND.ahead);
      // Fade what stands between the camera and him.
      SEE.on.value = 1; SEE.cam.value.copy(this.camera.position); SEE.player.value.set(px, heightAt(px, pz) + 1.0, pz);
      return;
    }
    this.camYaw = Math.PI; // (looking north)
    SEE.on.value = 0;
    // About 50° down and far back, so characters are small on screen as in Diablo Immortal.
    const gh = this.camH = this.camH + (heightAt(this.camPos.x, this.camPos.z) - this.camH) * k;
    this.camera.position.set(this.camPos.x + s.x, gh + 22.5 * this.zoom + s.y, this.camPos.z + 19 * this.zoom + s.z);
    this.camera.lookAt(this.camPos.x + s.x * 0.5, gh, this.camPos.z - 0.8);
  }

  /** Turn events into feel: sound, buzz, sparks, flashes, shake, numbers. Returns hit-stop seconds wanted. */
  /** Show the weapon he has on in his hand. */
  /** What's worn, on the warrior, holding the weapons of the style he's fighting in. */
  dress(worn: Partial<Record<GearSlot, Item>>, style: Style) { dress(this.player, worn, style); }
  /** The character's class: the Knight's figure, or the Rogue for the Archer (once, as the game starts). */
  setClass(cls: ClassId) {
    if (cls === this.cls) return;
    this.cls = cls;
    const old = this.player;
    this.scene.remove(old.root); old.root.remove(this.horse.root);
    this.player = makeFigure(figureOf(cls));
    this.scene.add(this.player.root);
    this.player.root.add(this.horse.root);
    this.standY = this.player.body.position.y;
    loop(this.player, 'Idle');
    this.scene.remove(this.trail.mesh);
    this.trail = new SwordTrail(this.player.body.getObjectByName(cls === 'archer' ? 'Knife' : '1H_Sword')!);
    this.scene.add(this.trail.mesh);
  }

  handle(events: GameEvent[], s: State): { hitstop: number; slowmo: boolean } {
    let hitstop = 0, slowmo = false;
    const at = (x: number, z: number, y = 1) => new THREE.Vector3(x, y, z);
    const p = s.player;
    for (const e of events) {
      switch (e.type) {
        case 'swing': sfx.swing(e.with === 'auto' ? (e.hand === 'off' ? 1 : 0) : 2); break;
        case 'hit': {
          const v = this.enemies.get(e.id);
          if (v) v.flashT = e.heavy ? 0.1 : 0.07;
          const dir = new THREE.Vector3(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize();
          const where = at(e.pos.x, e.pos.z, 1);
          this.fx.sparksAt(where, dir, e.heavy ? 14 : 7, e.kind === 'overpower' ? 0xffd27a : 0xfff0c0);
          this.fx.text(where, e.crit ? `${e.damage}!` : String(e.damage), e.crit ? 'big crit' : e.kind === 'overpower' ? 'big gold' : e.heavy ? 'big' : '');
          if (e.kind === 'charge') { this.fx.ring(at(p.pos.x, p.pos.z), 1.6, 0xffe0a0, 0.35, 0.18); sfx.chargeHit(); }
          else sfx.hit(e.heavy);
          this.fx.kick(e.kind === 'overpower' ? 0.75 : e.heavy ? 0.4 : 0.18);
          buzz(e.kind === 'overpower' ? 45 : e.heavy ? 22 : 10);
          hitstop = Math.max(hitstop, e.hitstop);
          break;
        }
        case 'kill': sfx.kill(); break;
        case 'charge': sfx.charge(); this.fx.ring(at(p.pos.x, p.pos.z), 0.9, 0xffffff, 0.25, 0.1, 0.5); break;
        case 'shot': if (!e.mine) { if (e.kind === 'bolt') sfx.twang(); else sfx.fireball(); } else if (e.kind === 'arrow') sfx.twang(); break;
        case 'shoot': this.shotAt = 0; break;
        case 'shotHit': this.fx.sparksAt(at(e.pos.x, e.pos.z, 1.1), new THREE.Vector3(0, 0.5, 0), 8, e.kind === 'fireball' ? 0xff8a30 : 0xfff0c0); break;
        case 'miss': {
          // Your blow dodged or parried: the word over it, and a clink for a parry.
          const v = this.enemies.get(e.id);
          if (e.how === 'parry') sfx.blocked();
          this.fx.text(at(e.pos.x, e.pos.z, 0.3), e.how === 'dodge' ? 'Dodge' : 'Parry', 'miss');
          if (v) v.flashT = 0.04;
          break;
        }
        case 'dodge': this.fx.text(at(p.pos.x, p.pos.z), 'Dodge', 'miss'); sfx.swing(1); break;
        case 'sunder': { // its armour cracks: a clank, a flash and the word over it
          const v = this.enemies.get(e.id);
          sfx.blocked(); this.fx.text(at(e.pos.x, e.pos.z, 0.3), 'Sunder', 'parry'); this.fx.ring(at(e.pos.x, e.pos.z, -0.9), 1.2, 0x9ab0c8, 0.3, 0.14); buzz(8);
          if (v) v.flashT = 0.06;
          break;
        }
        case 'overpowerReady': this.fx.text(at(p.pos.x, p.pos.z, 0.4), this.cls === 'archer' ? 'Rapid Fire!' : 'Overpower!', 'parry'); buzz(10); break;
        case 'daze': { const v = this.enemies.get(e.id); this.fx.text(at(e.pos.x, e.pos.z, 0.3), 'Dazed', 'parry'); if (v) v.flashT = 0.06; break; }
        case 'trap': // Frost Trap springs: a cold ring out to its reach and a flurry of frost
          sfx.blocked(); buzz(20); this.trapMesh.visible = false;
          this.fx.ring(at(e.pos.x, e.pos.z), e.radius, 0x8ad8ff, 0.5, 0.35);
          this.fx.sparksAt(at(e.pos.x, e.pos.z, 0.4), new THREE.Vector3(0, 0.8, 0), 22, 0xc8f0ff);
          break;
        case 'ability': if (e.id === 'heroic' || e.id === 'cleave') sfx.equip(); break;
        case 'shock':
          sfx.blast(); buzz(35); this.fx.kick(0.5);
          this.fx.ring(at(e.pos.x, e.pos.z), e.radius, 0xffe0a0, 0.5, 0.35);
          this.fx.sparksAt(at(e.pos.x, e.pos.z, 0.4), new THREE.Vector3(0, 0.8, 0), 18, 0xffe0a0);
          break;
        case 'zap': sfx.zap(); for (const to of e.to) this.fx.bolt(at(e.from.x, e.from.z, 1.2), at(to.x, to.z, 1)); break;
        case 'mount': {
          // Up onto the horse (or down): a puff of dust and the creak of the saddle.
          const pos = this.player.root.position;
          this.fx.ring(new THREE.Vector3(pos.x, 0.05, pos.z), e.on ? 1.6 : 1.1, 0xd8c8a0, 0.45, 0.25, 0.6);
          this.fx.sparksAt(new THREE.Vector3(pos.x, 0.3, pos.z), new THREE.Vector3(0, 0.6, 0), e.on ? 14 : 8, 0xc8b890);
          if (e.on) sfx.mount(); else sfx.dismount();
          buzz(e.on ? 18 : 10);
          break;
        }
        case 'shrine': {
          sfx.shrine(); buzz([20, 30, 40]);
          const v = this.shrineViews.get(e.id), c = SHRINE_COLOUR[e.kind];
          if (v) { this.fx.ring(v.g.position.clone().setY(0.05), 2.4, c, 0.7, 0.35); this.fx.sparksAt(v.g.position.clone().setY(1.4), new THREE.Vector3(0, 1.5, 0), 30, c); }
          this.fx.ding(at(p.pos.x, p.pos.z, 0), c);
          break;
        }
        case 'drop': sfx.drop(); this.launch(e.id, e.from.x, e.from.z, e.pos.x, e.pos.z, e.item.rarity); break;
        case 'pickup': {
          sfx.pickup(); buzz(15);
          const g = this.beams.get(e.id);
          if (g && s.phase === 'fight') { this.fx.sparksAt(g.position.clone().setY(0.6), new THREE.Vector3(0, 1, 0), 12, LOOT_COLOURS[e.item.rarity ?? 'green'].trail); this.scene.remove(g); this.beams.delete(e.id); }
          this.fx.text(at(p.pos.x, p.pos.z, 1.6), e.item.name, e.item.rarity === 'blue' ? 'loot rare' : 'loot');
          break;
        }
        case 'questAccept': sfx.questAccept(); buzz(12); break;
        case 'questReady': sfx.questItem(true); buzz([15, 30, 15]); break;
        case 'questDone': sfx.questDone(); buzz([20, 30, 40]); this.fx.ding(at(p.pos.x, p.pos.z, 0)); break;
        case 'hearth': sfx.hearth(e.on); this.hearthGlow = e.on ? 0.001 : 0; break;
        case 'hearthed': sfx.hearthed(); buzz([20, 40, 20]); this.hearthGlow = 0; this.fx.ding(at(e.to.x, e.to.z, 0), 0x7fb8ff); this.fx.ring(at(e.to.x, e.to.z, 0.05), 2.2, 0x7fb8ff, 0.7, 0.3); break;
        case 'questItem': {
          // One of the quest's items: its name floats up gold from the kill, with a soft chime.
          const q = QUESTS.find(x => x.id === e.id)!;
          this.fx.text(at(e.pos.x, e.pos.z, 0.6), `${q.item} ${e.have}/${e.need}`, 'quest');
          sfx.questItem(e.have >= e.need);
          break;
        }
        case 'awaken': {
          // A skeleton stirs: a rattle and a puff of dust off the floor.
          const v = this.enemies.get(e.id);
          if (v) { sfx.awaken(); this.fx.sparksAt(v.fig.root.position.clone().setY(0.2), new THREE.Vector3(0, 0.5, 0), 8, 0xb8b0a0); }
          break;
        }
        case 'thunderclap': {
          // The slam: a crack of thunder, a bright shockwave out to its full reach, dust and sparks, a big shake.
          sfx.thunderclap(); buzz([40, 30, 60]); this.fx.kick(0.85);
          const c = at(e.pos.x, e.pos.z, 0);
          this.fx.ring(c, e.radius, 0xbfe0ff, 0.5, 0.45);
          this.fx.ring(c, e.radius * 0.65, 0xffffff, 0.4, 0.3);
          this.fx.ring(c, 1.2, 0xfff2c0, 0.3, 0.25);
          this.fx.sparksAt(at(e.pos.x, e.pos.z, 0.3), new THREE.Vector3(0, 0.6, 0), 30, 0xd8ecff);
          for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; this.fx.bolt(at(e.pos.x, e.pos.z, 2.2), at(e.pos.x + Math.sin(a) * e.radius * 0.8, e.pos.z + Math.cos(a) * e.radius * 0.8, 0.1)); }
          break;
        }
        case 'noRage': sfx.noRage(); break;
        case 'overpower': sfx.overpower(); break;
        case 'swapStyle': sfx.equip(); break;
        case 'windup': if (this.enemies.get(e.id)?.type === 'brute') sfx.windup(); break;
        case 'hurt': sfx.hurt(); buzz(40); this.playerFlash = 0.15; this.fx.kick(0.35); this.fx.text(at(p.pos.x, p.pos.z), `-${e.damage}`, 'hurt');
          if (p.action.kind === 'none') once(this.player, 'Hit_A', 0.05, 1.5);
          break;
        case 'blocked': sfx.blocked(); buzz(12); this.fx.kick(0.15); this.fx.sparksAt(at(p.pos.x, p.pos.z, 1.1), new THREE.Vector3(0, 0, -1), 5, 0xc8d8ff);
          once(this.player, 'Block_Hit', 0.04, 1.6); break;
        case 'parry':
          sfx.parry(); buzz([15, 30, 25]);
          this.fx.ring(at(p.pos.x, p.pos.z), 1.2, 0xfff2a0, 0.45, 0.16);
          this.fx.ring(at(e.pos.x, e.pos.z), 0.9, 0xffd040, 0.5, 0.12);
          this.fx.sparksAt(at((p.pos.x + e.pos.x) / 2, (p.pos.z + e.pos.z) / 2, 1.2), new THREE.Vector3(0, 1, 0), 18, 0xfff6c0);
          this.fx.text(at(p.pos.x, p.pos.z), 'PARRY!', 'parry');
          this.fx.kick(0.3);
          hitstop = Math.max(hitstop, 0.08); slowmo = true;
          break;
        case 'campCleared': sfx.clear(); this.cheer = true; break;
        // (Its own class names: a pop classed 'xp' picked up the XP bar's 3 px height and vanished.)
        // A kill's XP comes up a little below the other pops over the mob (a quest item, say); a quest's over you, higher,
        // a moment later, so the two don't land on each other.
        case 'xp': if (e.quest) { const q = at(e.pos.x, e.pos.z, 1.6); setTimeout(() => this.fx.text(q, `+${e.amount} XP`, 'xpquest'), 350); } else this.fx.text(at(e.pos.x, e.pos.z, -0.5), `+${e.amount} XP`, 'xpgain'); break;
        case 'levelUp': sfx.ding(); buzz([30, 40, 30, 40, 80]); this.fx.levelUp(at(p.pos.x, p.pos.z, 0)); this.cheer = true; break;
        case 'bossRises': sfx.bossRises(); buzz([80, 60, 120]); this.fx.kick(0.6); this.fx.ring(at(e.pos.x, e.pos.z), 3, 0x8a2aff, 1, 0.3); break;
        case 'bossDown': this.fx.kick(0.8); this.fx.ring(at(e.pos.x, e.pos.z), 3.5, 0xffd040, 0.9, 0.35); break;
        case 'die': sfx.die(); buzz([60, 40, 120]); break;
      }
    }
    return { hitstop, slowmo };
  }

  /** Projectiles: crossbow bolts (the arrow model) and fireballs, each with a little trail. */
  private drawShots(prev: State, cur: State, alpha: number, dt: number) {
    const seen = new Set<number>();
    for (const sh of cur.shots) {
      seen.add(sh.id);
      let o = this.shots.get(sh.id);
      if (!o) { o = this.makeShot(sh); this.shots.set(sh.id, o); this.scene.add(o); }
      const p0 = prev.shots.find(x => x.id === sh.id) ?? sh;
      o.position.set(p0.pos.x + (sh.pos.x - p0.pos.x) * alpha, 1.1, p0.pos.z + (sh.pos.z - p0.pos.z) * alpha);
      o.rotation.y = Math.atan2(sh.vel.x, sh.vel.z);
      o.rotation.z += dt * 8;
      if (Math.random() < 0.6) this.fx.sparksAt(o.position.clone(), new THREE.Vector3(-sh.vel.x, 0, -sh.vel.z).normalize().multiplyScalar(0.2), 1,
        sh.kind === 'fireball' ? 0xffa040 : 0xfff0c0);
    }
    for (const [id, o] of this.shots) if (!seen.has(id)) { this.scene.remove(o); this.shots.delete(id); }
  }

  private makeShot(sh: Shot): THREE.Object3D {
    if (sh.kind === 'bolt' || sh.kind === 'arrow') {
      const g = new THREE.Group(), arrow = makeProp('arrow');
      arrow.scale.setScalar(1.6); arrow.rotation.x = Math.PI / 2; g.add(arrow);
      if (sh.mine && sh.kind === 'bolt') g.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })));
      return g;
    }
    const colour = 0xff7a20, core = 0xffe080;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: core })));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })));
    return g;
  }

  /** The light and haze where you are: the forest's midday, or an area's own (lit like WoW's caves and dungeons rather
   *  than Diablo's: bright, coloured ambient light so every room reads, a tinted haze at the edges instead of black, the
   *  torches as warm accents), blending from one to the other over the first 10 m you walk into an area. (The camera
   *  sits about 29 m away.) */
  private static LIGHT: Record<'forest' | DungeonKind, [fog: number, near: number, far: number, hemi: number, hemiColour: number, sun: number, sunColour: number]> = {
    forest: [0x9cb8ac, 48, 100, 1.45, 0xe8f0ff, 2.9, 0xffe8c4], // midday: bright sky, a high warm sun, a pale green haze
    cave: [0x2a2018, 46, 100, 1.8, 0xe0c49c, 2.2, 0xffd8a8], // warm amber
    crypt: [0x1c2830, 46, 100, 1.9, 0x9cc4d4, 2.0, 0xc8e4f0], // cool blue-green
    swamp: [0x1f2c22, 42, 92, 1.25, 0xc8d4b8, 1.6, 0xf0ecd0], // a green murk under a dull sky
    desert: [0xb89468, 50, 110, 1.2, 0xf4e0c0, 2.2, 0xfff0d0], // hard sun, a pale dusty haze
    snow: [0xa8b8c8, 48, 104, 1.35, 0xd8e4f4, 1.9, 0xeef4ff], // a cold, pale light and a blue-grey haze
  };
  private lightKey = '';
  private caveMode(under: DungeonKind | null, depth: number) {
    const t = under ? Math.min(1, depth / 10) : 0, key = `${under}:${t.toFixed(2)}`;
    if (key === this.lightKey) return;
    this.lightKey = key; this.under = t > 0.5 ? under : null;
    const a = View.LIGHT.forest, b = View.LIGHT[under ?? 'forest'], mix = (i: number) => a[i] + (b[i] - a[i]) * t;
    const col = (i: number, out: THREE.Color) => out.setHex(a[i]).lerp(new THREE.Color(b[i]), t);
    const fog = this.scene.fog as THREE.Fog;
    col(0, fog.color); col(0, this.scene.background as THREE.Color); fog.near = mix(1); fog.far = mix(2);
    this.hemi.intensity = mix(3); col(4, this.hemi.color); this.sun.intensity = mix(5); col(6, this.sun.color);
    if (this.lantern) this.lantern.visible = t > 0.4 && (under === 'cave' || under === 'crypt');
  }

  /** The cave's lights and mouths: every torch gets a flickering flame and a warm pool of light on the floor round it
   *  (drawn, not real lights: they'd cost too much on a phone); in the forest each mouth is a dark opening in a heap of
   *  rocks with a torch either side; and underground a soft lantern glow follows you so you can always see. */
  private buildCaveBits(s: State) {
    this.scene.remove(this.caveBits);
    this.caveBits = new THREE.Group(); this.flames = [];
    this.scene.add(this.caveBits);
    for (const c of zone(s.worldSeed).dungeons) this.buildDungeonBits(c);
    this.lantern = this.pool(5.5, 0xffc890, 0.18); this.lantern.visible = this.under === 'cave' || this.under === 'crypt'; this.caveBits.add(this.lantern);
  }

  private pool(r: number, colour: number, opacity: number) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ map: this.glowTex, color: colour, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; return m;
  }

  /** A mouth's frame: its turn, and a point in it (x across the way in, z out from the area: −z goes in). */
  private frame(m: { at: Vec; dir: Vec }) {
    const turn = Math.atan2(-m.dir.x, -m.dir.z), c = Math.cos(turn), s = Math.sin(turn);
    return { turn, at: (lx: number, lz: number) => ({ x: m.at.x + lx * c + lz * s, z: m.at.z - lx * s + lz * c }) };
  }

  /** The swamp's own bits: murky water over its wet cells, a soft glow round each glowing toadstool, and its ways in
   *  from the forest (a trail into the reeds between two lantern posts). */
  private buildSwamp(c: Cave) {
    // Water: pools with soft, wandering shores (shoreMask), dark and glossy just over the mud, on a band of darker wet
    // mud round them.
    if (c.water.size) {
      const sh = shoreMask(c.water);
      const plane = (y: number, mat: THREE.Material) => {
        const g = new THREE.PlaneGeometry(sh.w, sh.h); g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, mat); m.position.set(sh.x + sh.w / 2, y, sh.z + sh.h / 2); m.receiveShadow = true;
        this.caveBits.add(m);
      };
      plane(0.035, new THREE.MeshStandardMaterial({ color: 0x1c1a10, roughness: 0.6, alphaMap: sh.mud, transparent: true, depthWrite: false }));
      plane(0.05, new THREE.MeshStandardMaterial({ color: 0x1a3a44, emissive: 0x0c2026, roughness: 0.08, metalness: 0.35, alphaMap: sh.water, transparent: true, depthWrite: false }));
    }
    // The toadstools' glow.
    for (const t of c.torches) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0x9affd0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.position.set(t.x, 0.9, t.z); s.scale.setScalar(1.4);
      const p = this.pool(3.6, 0x6affb0, 0.32); p.position.set(t.x, 0.06, t.z);
      this.caveBits.add(s, p); this.flames.push({ s, pool: p, k: Math.random() * 10 });
    }
    // The ways in: the trail runs into the reeds between two lantern posts.
    for (const mo of c.mouths) {
      const { at } = this.frame(mo);
      for (const side of [-1, 1]) {
        const g = new THREE.Group(), q = at(side * 2.6, 1.2); g.position.set(q.x, 0, q.z);
        void propGroup('hw_post_lantern').then(model => { model.scale.setScalar(1.1); g.add(model); }).catch(() => {});
        const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffc070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        f.position.set(0, 1.9, 0); f.scale.setScalar(0.8); g.add(f);
        const p = this.pool(3, 0xffa050, 0.35); p.position.set(0, 0.05, 0); g.add(p);
        this.caveBits.add(g);
      }
      for (let k = 0; k < 6; k++) {
        const g = new THREE.Group(), across = (k % 2 ? 1 : -1) * (3.6 + (k >> 1) * 0.9), along = -2.5 + (k >> 1) * 1.6;
        const q = at(across, -along); g.position.set(q.x, 0, q.z);
        void propGroup(k % 3 ? 'sw_reed_4' : 'sw_bush_4').then(model => { model.scale.setScalar(k % 3 ? 1.8 : 1.4); model.rotation.y = k; g.add(model); }).catch(() => {});
        this.caveBits.add(g);
      }
    }
  }

  /** The desert's own bits: braziers where the cave has torches, and its ways in from the forest (a patch of sand
   *  running into the trees between boulders and cacti, a brazier either side). */
  private buildDesert(c: Cave, torch: (x: number, z: number) => void) {
    for (const t of c.torches) torch(t.x, t.z);
    for (const mo of c.mouths) {
      const { at } = this.frame(mo);
      // Sand running out over the forest floor, boulders and cacti either side of the way in.
      const sp = at(0, 2), sand = this.pool(4, 0xc09a64, 0.85); (sand.material as THREE.MeshBasicMaterial).blending = THREE.NormalBlending; sand.position.set(sp.x, 0.03, sp.z);
      this.caveBits.add(sand);
      for (const [along, across, kind, s] of [[-1, -3.4, 'rock_b', 0.9], [-0.6, 3.5, 'rock_d', 0.8], [-3, -4.2, 'ds_cactus_3', 2.4], [-2.6, 4.4, 'ds_cactus_4', 2.0], [-4.6, -3.2, 'ds_grass_4', 2.2], [-4.4, 3.4, 'ds_cactus_2', 2.4]] as const) {
        const g = new THREE.Group(), q = at(across, -along); g.position.set(q.x, 0, q.z);
        void propGroup(kind).then(model => { model.scale.setScalar(s); model.rotation.y = along; g.add(model); }).catch(() => {});
        this.caveBits.add(g);
      }
      for (const lx of [-2.4, 2.4]) { const q = at(lx, 1.4); torch(q.x, q.z); }
    }
  }

  /** The snowfields' own bits: torches, and its ways in from the forest (snow drifting out over the forest floor between
   *  snowy rocks and pines, a torch either side). */
  private buildSnow(c: Cave, torch: (x: number, z: number) => void) {
    for (const t of c.torches) torch(t.x, t.z);
    for (const mo of c.mouths) {
      const { at } = this.frame(mo);
      const sp = at(0, 2), snow = this.pool(4.2, 0xe4ecf4, 0.9); (snow.material as THREE.MeshBasicMaterial).blending = THREE.NormalBlending; snow.position.set(sp.x, 0.03, sp.z);
      this.caveBits.add(snow);
      for (const [along, across, kind, s] of [[-1, -3.4, 'sn_rock_1', 3], [-0.6, 3.5, 'sn_rock_4', 3], [-3, -4.2, 'sn_pine_2', 1.6], [-2.6, 4.4, 'sn_pine_4', 1.7], [-4.6, -3.2, 'sn_bush_1', 1.4], [-4.4, 3.4, 'sn_pine_1', 1.8]] as const) {
        const g = new THREE.Group(), q = at(across, -along); g.position.set(q.x, 0, q.z);
        void propGroup(kind).then(model => { model.scale.setScalar(s); model.rotation.y = along; g.add(model); }).catch(() => {});
        this.caveBits.add(g);
      }
      for (const lx of [-2.4, 2.4]) { const q = at(lx, 1.4); torch(q.x, q.z); }
    }
  }

  private buildDungeonBits(c: Cave) {
    const pool = (r: number, colour: number, opacity: number) => this.pool(r, colour, opacity);
    const flame = c.kind === 'crypt' ? 0x9fe0c8 : 0xffa040, glow = c.kind === 'crypt' ? 0x6ad0b0 : 0xff9a40; // the crypt's torches burn a ghostly green
    const torch = (x: number, z: number) => {
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: flame, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      f.position.set(x, 1.55, z); f.scale.setScalar(0.9);
      const p = pool(4.2, glow, 0.4); p.position.set(x, 0.05, z);
      this.caveBits.add(f, p); this.flames.push({ s: f, pool: p, k: Math.random() * 10 });
    };
    if (c.kind === 'swamp') { this.buildSwamp(c); return; }
    if (c.kind === 'desert') { this.buildDesert(c, torch); return; }
    if (c.kind === 'snow') { this.buildSnow(c, torch); return; }
    for (const t of c.torches) torch(t.x, t.z);
    // Daylight spilling in at the two ways in.
    for (const at of [c.start, c.end]) { const d = pool(3.2, 0xbcd4ff, 0.5); d.position.set(at.x, 0.05, at.z); this.caveBits.add(d); }
    // The mouths at the forest's edge, each facing the trail: the crypt's are arched gates in a stretch of wall (a
    // mausoleum in the graveyard outside), the cave's openings between heaps of rock. (In a mouth's own frame, x runs
    // across the way in and -z goes in.)

    if (c.kind === 'crypt') {
      for (const mo of c.mouths) {
        const { turn, at } = this.frame(mo), m = mo.at;
        // An open gateway, nothing across it: gateposts either side of the 4 m way through and wall beyond. A gate on the
        // crypt's south side faces the camera, so it's kept low (broken walls, short posts), as the crypt's own south
        // walls are, and you can see the way through and yourself in it.
        const low = mo.dir.z < -0.5;
        for (const [kind, lx] of [[low ? 'wall_broken' : 'wall', -4.2], [low ? 'wall_broken' : 'wall', 4.2], ['pillar', -2.2], ['pillar', 2.2]] as const) {
          const g = new THREE.Group(), q = at(lx, 0); g.position.set(q.x, 0, q.z); g.rotation.y = turn;
          if (low) g.scale.y = kind === 'pillar' ? 0.5 : 0.35;
          void propGroup(kind).then(model => g.add(model)).catch(() => {});
          this.caveBits.add(g);
        }
        if (m === c.entrance) {
          const g = new THREE.Group(), q = at(-7.5, 6.5); g.position.set(q.x, 0, q.z); g.rotation.y = turn + Math.PI / 2;
          void propGroup('hw_crypt').then(model => {
            const box = new THREE.Box3().setFromObject(model), sz = box.getSize(new THREE.Vector3()), k = 4.4 / Math.max(sz.x, sz.z);
            model.scale.setScalar(k); model.position.set(-(box.min.x + sz.x / 2) * k, -box.min.y * k, -(box.min.z + sz.z / 2) * k);
            g.add(model);
          }).catch(() => {});
          this.caveBits.add(g);
        }
        for (const lx of [-2.6, 2.6]) { const q = at(lx, 0.8); torch(q.x, q.z); }
      }
      return;
    }
    for (const mo of c.mouths) {
      const { turn, at } = this.frame(mo), m = mo.at;
      // Rocks heaped either side of the way in, rising behind; the passage beyond fading into the dark.
      const g = new THREE.Group(); g.position.set(m.x, 0, m.z); g.rotation.y = turn;
      const dark = pool(3.4, 0x000000, 0.6); (dark.material as THREE.MeshBasicMaterial).blending = THREE.NormalBlending; dark.position.set(0, 0.03, -4); g.add(dark);
      void propGroup('rock_b').then(rock => {
        const box = new THREE.Box3().setFromObject(rock), sz = box.getSize(new THREE.Vector3());
        // Each rock sized exactly (width, height, depth), all clear of the 4 m passage.
        for (const [x, z, w, h, d] of [[-3, -0.6, 1.8, 2.2, 1.6], [3, -0.6, 1.8, 2.0, 1.6], [-3.2, -2.4, 2, 2.8, 1.6], [3.2, -2.5, 2, 2.7, 1.6],
          [-4.5, -1.2, 1.5, 1.4, 1.4], [4.5, -1.0, 1.5, 1.3, 1.4], [-3.1, -4.3, 2, 2.4, 1.6], [3.1, -4.3, 2, 2.4, 1.6]] as const) {
          const hh = at(x, z).z - m.z > 0.5 ? Math.min(h, 1.1) : h; // (low on the side towards the camera, so the way in shows)
          const r = rock.clone(true); r.scale.set(w / sz.x, hh / sz.y, d / sz.z); r.position.set(x - (box.min.x + sz.x / 2) * w / sz.x, -box.min.y * hh / sz.y, z - (box.min.z + sz.z / 2) * d / sz.z);
          g.add(r);
        }
      }).catch(() => {});
      this.caveBits.add(g);
      for (const lx of [-2.2, 2.2]) { const q = at(lx, 0.8); torch(q.x, q.z); }
    }
  }

  private drawCave(px: number, pz: number, dt: number) {
    for (const f of this.flames) {
      f.k += dt * 9;
      const flick = 0.85 + Math.sin(f.k) * 0.08 + Math.sin(f.k * 2.3) * 0.06;
      f.s.scale.setScalar(0.9 * flick); (f.pool.material as THREE.MeshBasicMaterial).opacity = 0.5 * flick;
    }
    if (this.lantern) this.lantern.position.set(px, 0.04, pz);
  }

  /** A green item on the ground: a tall beam of green light you can see from afar, and a spinning gem. */
  private addBeam(id: number, x: number, z: number, rarity: Rarity = 'green') {
    const lc = LOOT_COLOURS[rarity];
    const g = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 9, 16, 1, true), new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(lc.beam) }, t: { value: 0 } },
      vertexShader: 'varying float vY; void main() { vY = position.y / 9.0 + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 c; uniform float t; varying float vY; void main() { float a = pow(clamp(1.0 - vY, 0.0, 1.0), 1.6) * (0.75 + 0.25 * sin(t * 4.0)); gl_FragColor = vec4(c * a, a); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    beam.position.y = 4.5; beam.name = 'beam';
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: lc.gem }));
    gem.position.y = 0.55; gem.name = 'gem';
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24), new THREE.MeshBasicMaterial({ color: lc.beam, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.03;
    g.add(beam, gem, pool);
    g.position.set(x, 0, z);
    g.scale.set(1, 0.01, 1); // grows up out of the ground
    this.scene.add(g);
    this.beams.set(id, g);
  }

  /** A green flies up out of the camp (or the fallen Chieftain), arcs high through the sky leaving a trail of green
   *  light, and comes down where it lands; its beam rises there. As Diablo does for legendaries. */
  launch(id: number, fx: number, fz: number, tx: number, tz: number, rarity: Rarity = 'green') {
    const c = LOOT_COLOURS[rarity];
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: c.head, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    head.scale.setScalar(rarity === 'blue' ? 1.7 : 1.3);
    this.scene.add(head);
    this.comets.push({ id, from: new THREE.Vector3(fx, 1, fz), to: new THREE.Vector3(tx, 0.3, tz), t: 0, head, c });
  }

  private flyComets(s: State, dt: number) {
    const DUR = 1.25, APEX = 7;
    const at = (c: typeof this.comets[number], k: number) => {
      const p = c.from.clone().lerp(c.to, k);
      p.y = c.from.y + (c.to.y - c.from.y) * k + Math.sin(k * Math.PI) * APEX;
      return p;
    };
    for (const c of this.comets) {
      const k0 = c.t;
      c.t = Math.min(1, c.t + dt / DUR);
      c.head.position.copy(at(c, c.t));
      // The trail: soft green glows laid evenly along the arc it just flew (however slow the frame), fading out.
      const steps = Math.max(1, Math.ceil((c.t - k0) * 90));
      for (let n = 1; n <= steps; n++) {
        const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: c.c.trail, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        g.position.copy(at(c, k0 + (c.t - k0) * n / steps));
        this.scene.add(g);
        const life = 1.1 + Math.random() * 0.3;
        this.glows.push({ s: g, life, max: life, size: 0.8 });
      }
      if (c.t >= 1) {
        this.scene.remove(c.head);
        // Landed: a burst, and the beam (unless it was picked up mid-flight).
        this.fx.ring(c.to.clone().setY(0.05), 1.1, c.c.trail, 0.45, 0.2);
        this.fx.sparksAt(c.to.clone().setY(0.5), new THREE.Vector3(0, 1, 0), 14, c.c.gem);
        sfx.pickup();
        if (s.loot.some(l => l.id === c.id) || s.phase !== 'fight') this.addBeam(c.id, c.to.x, c.to.z, c.c === LOOT_COLOURS.blue ? 'blue' : 'green');
      }
    }
    this.comets = this.comets.filter(c => c.t < 1);
    for (const g of this.glows) {
      g.life -= dt;
      const k = g.life / g.max;
      g.s.scale.setScalar(g.size * (0.4 + 0.6 * k));
      g.s.material.opacity = k * k;
      if (g.life <= 0) { this.scene.remove(g.s); g.s.material.dispose(); }
    }
    this.glows = this.glows.filter(g => g.life > 0);
  }

  private drawLoot(s: State, dt: number) {
    this.flyComets(s, dt);
    for (const l of s.loot) if (!this.beams.has(l.id) && !this.comets.some(c => c.id === l.id)) this.addBeam(l.id, l.pos.x, l.pos.z, l.item.rarity);
    for (const [id, g] of this.beams) {
      if (!s.loot.some(l => l.id === id) && s.phase === 'fight') { this.scene.remove(g); this.beams.delete(id); continue; }
      g.scale.y = Math.min(1, g.scale.y + dt * 3);
      const gem = g.getObjectByName('gem')!; gem.rotation.y += dt * 2.5; gem.position.y = 0.55 + Math.sin(this.time * 3 + id) * 0.08;
      ((g.getObjectByName('beam') as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.t.value += dt;
    }
  }

  /** A shrine: a stepped stone plinth with three standing stones round it and the old carved pillar on top, a cluster
   *  of faceted crystals floating over it in the shrine's colour with a soft halo, a slowly turning ring of runes on
   *  the ground and motes of light drifting up. Once used, the crystals go dark and the magic fades. */
  private addShrine(id: number, x: number, z: number, kind: ShrineKind) {
    const c = SHRINE_COLOUR[kind], g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0x77716a, roughness: 0.95, flatShading: true });
    // The stepped plinth.
    for (const [r, h, y] of [[1.25, 0.22, 0.11], [0.95, 0.2, 0.32]] as const) {
      const step = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, h, 10), stone);
      step.position.y = y; step.castShadow = step.receiveShadow = true; g.add(step);
    }
    // The carved pillar on top, and three standing stones round the plinth.
    void propGroup('pillar_dec').then(base => {
      const box = new THREE.Box3().setFromObject(base), k = 1.15 / Math.max(0.01, box.max.y - box.min.y);
      base.scale.set(k * 1.4, k, k * 1.4); base.position.y = 0.42 - box.min.y * k;
      g.add(base);
    }).catch(() => {});
    void propGroup('rock_c').then(rock => {
      const box = new THREE.Box3().setFromObject(rock), k = 0.95 / Math.max(0.01, box.max.y - box.min.y);
      for (let n = 0; n < 3; n++) {
        const s2 = rock.clone(true), a = n / 3 * Math.PI * 2 + 0.5 + id;
        s2.scale.set(k * 0.6, k * (0.9 + (n % 2) * 0.3), k * 0.6); s2.position.set(Math.sin(a) * 1.75, -box.min.y * k, Math.cos(a) * 1.75);
        s2.rotation.y = a + 0.4; g.add(s2);
      }
    }).catch(() => {});
    // The crystals: a tall six-sided one and two smaller ones leaning out from its foot, glowing from inside.
    const crystalGeo = (h: number, r: number) => new THREE.LatheGeometry([new THREE.Vector2(0, -h / 2), new THREE.Vector2(r, -h * 0.28), new THREE.Vector2(r * 0.9, h * 0.3), new THREE.Vector2(0, h / 2)], 6);
    const gemMat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.92 });
    const gem = new THREE.Group();
    gem.add(new THREE.Mesh(crystalGeo(0.95, 0.2), gemMat));
    for (const [dx, tilt, h] of [[0.16, 0.5, 0.5], [-0.15, -0.45, 0.42]] as const) {
      const m = new THREE.Mesh(crystalGeo(h, 0.11), gemMat); m.position.set(dx, -0.22, 0.04); m.rotation.z = -tilt; gem.add(m);
    }
    // A soft halo round the crystals.
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: c, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(2.4);
    // The rune ring on the ground: runes drawn round a double circle.
    const light = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshBasicMaterial({ map: runeTexture(), color: c, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    light.rotation.x = -Math.PI / 2; light.position.y = 0.035;
    // Motes of light drifting up round it.
    const motes: THREE.Sprite[] = [];
    for (let n = 0; n < 9; n++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: c, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.scale.setScalar(0.18); m.userData.k = n / 9; motes.push(m); g.add(m);
    }
    gem.scale.setScalar(1.4);
    g.add(gem, glow, light);
    g.position.set(x, 0, z);
    this.scene.add(g);
    this.shrineViews.set(id, { g, gem, glow, light, motes, gemMat });
  }

  private drawShrines(s: State, px: number, pz: number, dt: number) {
    const top = 2.25;
    for (const sh of s.shrines) {
      const v = this.shrineViews.get(sh.id);
      if (!v) continue;
      const live = !sh.used;
      v.glow.visible = v.light.visible = live;
      for (const m of v.motes) m.visible = live;
      // Used: the crystals go dark and settle.
      v.gemMat.emissiveIntensity = live ? 0.75 + Math.sin(this.time * 2.5 + sh.id) * 0.2 : 0;
      v.gemMat.color.setHex(live ? v.gemMat.emissive.getHex() : 0x3a3640);
      v.gem.rotation.y += dt * (live ? 0.8 : 0);
      v.gem.position.y = v.glow.position.y = live ? top + Math.sin(this.time * 1.6 + sh.id) * 0.1 : top - 0.15;
      v.glow.scale.setScalar(2.4 + Math.sin(this.time * 2.5 + sh.id) * 0.25);
      v.light.rotation.z += dt * 0.25;
      if (live) for (const m of v.motes) {
        const k = (m.userData.k + this.time * 0.18) % 1, a = m.userData.k * 40 + this.time * 0.6;
        m.position.set(Math.sin(a) * (0.6 + k * 0.5), 0.5 + k * 2.6, Math.cos(a) * (0.6 + k * 0.5));
        (m.material as THREE.SpriteMaterial).opacity = Math.sin(k * Math.PI) * 0.85;
      }
    }
    // The Hearthstone's cast: a blue light gathering round him, motes rising.
    if (this.hearthGlow > 0) {
      this.hearthGlow += dt;
      if (Math.random() < dt * 14) { const a = Math.random() * 6.28, r = 0.4 + Math.random() * 0.5; this.fx.sparksAt(new THREE.Vector3(px + Math.sin(a) * r, 0.2 + heightAt(px, pz), pz + Math.cos(a) * r), new THREE.Vector3(0, 1.6, 0), 1, 0x8cc4ff); }
      if (Math.random() < dt * 1.6) this.fx.ring(new THREE.Vector3(px, 0.05 + heightAt(px, pz), pz), 1.1, 0x7fb8ff, 0.6, 0.1, 0.5);
    }
    lookOut(this.player, !inTown(zone(s.worldSeed).town, s.player.pos, 1), dt); // (visor down, hood up, out of town)
    this.aura.visible = !!s.buff;
    if (s.buff) {
      const mat = this.aura.material as THREE.MeshBasicMaterial;
      mat.color.setHex(SHRINE_COLOUR[s.buff.kind]);
      mat.opacity = s.buff.kills <= 3 ? 0.3 + 0.3 * Math.sin(this.time * 16) : 0.55; // flickers near the end
      this.aura.position.set(px, 0.04, pz);
      this.aura.rotation.z += dt * 1.5;
    }
  }

  /** Overpower's and Execute's shockwave the moment they land (the sword trail covers every swing). */
  impacts(prev: State, cur: State) {
    const a = cur.player.action, b = prev.player.action, pos = new THREE.Vector3(cur.player.pos.x, 0, cur.player.pos.z);
    if (a.kind === 'ability' && a.id !== 'rend' && a.id !== 'sunder' && a.hit && !(b.kind === 'ability' && b.hit)) this.fx.ring(pos, 1.5, a.id === 'execute' ? 0xff5040 : 0xffc040, 0.35, 0.16);
    // Heroic Strike: red streaks slashing down; Cleave: a wide green sweep across, as the swing lands.
    if (a.kind === 'swing' && a.hit && !(b.kind === 'swing' && b.hit && b.t <= a.t)) {
      const f = cur.player.facing, ahead = pos.clone().add(new THREE.Vector3(Math.sin(f), 0, Math.cos(f)).multiplyScalar(1.1));
      if (a.with === 'heroic') for (const k of [-0.4, 0, 0.4]) this.fx.slash(ahead.clone().add(new THREE.Vector3(Math.cos(f) * k, 0, -Math.sin(f) * k)), f, 1.3, 1.9, 0xff2a18, Math.PI / 2);
      if (a.with === 'cleave') for (const r of [2.3, 2.9, 3.4]) this.fx.slash(pos, f, 2.8, r, 0x3cff70);
    }
  }
}
