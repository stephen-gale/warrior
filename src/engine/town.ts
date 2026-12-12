// The town you set out from: a small walled market town in the run's first chunk, laid out afresh every run (its name,
// its roof colour, which buildings it has and where), so each run feels like setting out from somewhere new. You start
// just inside a gate, with houses round you, and run out of it to begin. Built from KayKit's Medieval Hexagon pack.
import type { Vec } from './types';
import { rand } from './rng';

/** How big the pack's pieces are drawn: a wall section 8 m long and 4.4 m high, a cottage about 3.7 m tall. */
export const TOWN_SCALE = 4;
/** The walls: a rectangle WIDE (x) by DEEP (z), in 8 m sections (4 along the north and south, 3 along the sides). */
export const TOWN = { wide: 32, deep: 24, seg: 8 };

export type Side = 'n' | 's' | 'e' | 'w';
export const SIDE_OUT: Record<Side, Vec> = { n: { x: 0, z: -1 }, s: { x: 0, z: 1 }, w: { x: -1, z: 0 }, e: { x: 1, z: 0 } };

// (Not the world's own Prop, to keep this file free of world.ts: the same shape.)
interface Piece { kind: string; x: number; z: number; rot: number; scale: number; r: number; sy?: number }

/** How many spots quest givers can stand at (three of them giving quests at a time). */
export const GIVER_SPOTS = 6;

export interface Town {
  name: string;
  colour: 'blue' | 'red' | 'green' | 'yellow';
  x: number; z: number; // the middle (the square)
  gates: { side: Side; at: Vec }[]; // the gates, the first the one you start by
  start: Vec; // just inside the first gate
  pieces: Piece[]; // walls, towers, buildings and clutter; kinds starting `_` are invisible (the walls' collision)
  /** The townsfolk (only for show: nothing in the game touches them): where each stands and faces, and for those who
   *  walk the streets, the points they walk between, back and forth. */
  folk: { kind: string; at: Vec; face: number; walk?: Vec[]; giver?: number }[];
  /** Where quest givers can stand (among the folk, `giver` their index): six spots, three in use at a time. */
  givers: Vec[];
  /** Where the Hearthstone brings you: outside the tavern's door. */
  hearth: Vec;
}

export const FOLK = ['v_chef', 'v_elder', 'v_lady', 'v_worker', 'v_workwoman', 'v_man', 'v_woman', 'v_lass'];

const NAMES = ['Ashford', 'Brindlemere', 'Cobble Hythe', 'Dunwick', 'Elderholt', 'Fallowmere', 'Greystone', 'Hollowbrook', 'Ivyreach',
  'Kestrel Cross', 'Larkspur', 'Millbridge', 'Northfold', 'Oakhollow', 'Pennycross', 'Quillford', 'Ravensmoor', 'Saltmarsh', 'Thornbury',
  'Underhill', 'Vale End', 'Westmere', 'Wyncombe', 'Yarrowby'];

/** Each building's footprint (a radius, in m, at TOWN_SCALE: how much room it wants and what you bump into). */
const SIZE: Record<string, number> = { home_a: 2.0, home_b: 2.3, tavern: 2.9, blacksmith: 2.9, church: 2.5, market: 3.8, well: 1.5, windmill: 2.4, lumbermill: 3.0 };

const segDist = (p: Vec, a: Vec, b: Vec) => {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
};

/** Is a point inside the town's walls (pad: metres beyond them)? */
export const inTown = (t: Town, p: Vec, pad = 0) => Math.abs(p.x - t.x) < TOWN.wide / 2 + pad && Math.abs(p.z - t.z) < TOWN.deep / 2 + pad;

/** Where on a side its gate goes: the section nearest `toward` (on the north and south, never a corner section if it
 *  can help it; the sides have a middle one). */
export function gateAt(c: Vec, side: Side, toward: Vec): Vec {
  const { wide, deep, seg } = TOWN;
  if (side === 'n' || side === 's') {
    const z = c.z + (side === 'n' ? -deep / 2 : deep / 2), k = Math.max(1, Math.min(2, Math.floor((toward.x - (c.x - wide / 2)) / seg)));
    return { x: c.x - wide / 2 + seg / 2 + k * seg, z };
  }
  return { x: c.x + (side === 'w' ? -wide / 2 : wide / 2), z: c.z };
}

/** Lay out a town round `c` with gates on `sides` (toward the given points; the first is where you start). */
export function layTown(r: () => number, c: Vec, sides: { side: Side; toward: Vec }[]): Town {
  const pick = <T,>(list: T[]) => list[Math.min(list.length - 1, Math.floor(r() * list.length))];
  const colour = pick(['blue', 'red', 'green', 'yellow'] as const), name = pick(NAMES);
  const { wide, deep, seg } = TOWN, S = TOWN_SCALE, pieces: Piece[] = [];
  const gates = sides.map(s => ({ side: s.side, at: gateAt(c, s.side, s.toward) }));
  const x0 = c.x - wide / 2, x1 = c.x + wide / 2, z0 = c.z - deep / 2, z1 = c.z + deep / 2;
  // The walls, a section at a time (a gate where there's one), with a run of invisible posts along them to bump into.
  const wallRun = (side: Side) => {
    const ns = side === 'n' || side === 's', n = (ns ? wide : deep) / seg;
    for (let k = 0; k < n; k++) {
      const at = ns ? { x: x0 + seg / 2 + k * seg, z: side === 'n' ? z0 : z1 } : { x: side === 'w' ? x0 : x1, z: z0 + seg / 2 + k * seg };
      const gate = gates.find(g => g.side === side && Math.hypot(g.at.x - at.x, g.at.z - at.z) < 0.5);
      // (The south wall faces the camera: kept low, as the areas' south walls are, so it never hides the town; a gate in
      // it is a plain gap, so the way out shows from above.)
      if (gate && side === 's') continue;
      pieces.push({ kind: gate ? 't_gate' : 't_wall', ...at, rot: ns ? 0 : Math.PI / 2, scale: S, r: 0, ...(side === 's' ? { sy: 0.4 } : {}) });
      for (let f = -seg / 2; f <= seg / 2; f += 1.6) {
        if (gate && Math.abs(f) < 2.4) continue; // (the way through)
        pieces.push({ kind: '_wall', x: ns ? at.x + f : at.x, z: ns ? at.z : at.z + f, rot: 0, scale: 1, r: 1 });
      }
    }
  };
  (['n', 's', 'w', 'e'] as Side[]).forEach(wallRun);
  // A tower at each corner, the south ones low; banners in the town's colour either side of each gate.
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) pieces.push({ kind: `t_tower_${colour}`, x, z, rot: r() * 6.28, scale: S, r: 2, ...(z === z1 ? { sy: 0.45 } : {}) });
  for (const g of gates) {
    const o = SIDE_OUT[g.side], along = { x: -o.z, z: o.x };
    for (const s of [-1, 1]) pieces.push({ kind: `t_flag_${colour}`, x: g.at.x + along.x * 3.4 * s - o.x * 1.6, z: g.at.z + along.z * 3.4 * s - o.z * 1.6, rot: Math.atan2(o.x, o.z) + Math.PI / 2, scale: S * 2.2, r: 0 });
  }
  // The streets: from each gate in to the square in the middle.
  const inner = gates.map(g => ({ x: g.at.x - SIDE_OUT[g.side].x * 3, z: g.at.z - SIDE_OUT[g.side].z * 3 }));
  const streets: [Vec, Vec][] = gates.map((g, k) => [g.at, inner[k]] as [Vec, Vec]).concat(inner.map(p => [p, c] as [Vec, Vec]));
  const g0 = gates[0], start = { x: g0.at.x - SIDE_OUT[g0.side].x * 4.5, z: g0.at.z - SIDE_OUT[g0.side].z * 4.5 };
  // The buildings: the well (or a market) by the square, a tavern, homes, perhaps a smithy, church, mill or windmill; set
  // down where they fit (clear of the streets, the walls and each other), facing the nearest street. Two homes go
  // first near the gate you start by, so the town's round you from the first moment.
  const placed: { x: number; z: number; rr: number }[] = [];
  const room = (p: Vec, rr: number) =>
    p.x - rr > x0 + 1.6 && p.x + rr < x1 - 1.6 && p.z - rr > z0 + 1.6 && p.z + rr < z1 - 1.6
    && streets.every(([a, b]) => segDist(p, a, b) > rr + 1.9)
    && Math.hypot(p.x - start.x, p.z - start.z) > rr + 1.8
    && placed.every(q => Math.hypot(q.x - p.x, q.z - p.z) > q.rr + rr + 0.8)
    && [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].every(([x, z]) => Math.hypot(p.x - x, p.z - z) > rr + 3);
  const face = (p: Vec) => {
    let best = c, bd = Infinity;
    for (const [a, b] of streets) {
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0;
      const q = { x: a.x + dx * t, z: a.z + dz * t }, d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) { bd = d; best = q; }
    }
    return Math.atan2(best.x - p.x, best.z - p.z);
  };
  const put = (kind: string, near: Vec | null, spread: number, tries = 60) => {
    const rr = SIZE[kind];
    for (let k = 0; k < tries; k++) {
      const p = near ? { x: near.x + (r() - 0.5) * spread * 2, z: near.z + (r() - 0.5) * spread * 2 } : { x: x0 + r() * wide, z: z0 + r() * deep };
      if (!room(p, rr)) continue;
      placed.push({ ...p, rr });
      pieces.push({ kind: `t_${kind}_${colour}`, ...p, rot: face(p), scale: S, r: rr * 0.85 });
      // Clutter by its door: a barrel, crates or sacks (nothing to bump into).
      const a = face(p) + (r() - 0.5) * 1.6, d = rr + 0.6;
      for (let n = 0; n < 1 + Math.floor(r() * 3); n++) {
        const b = a + (r() - 0.5) * 2.2, kd = pick(['t_barrel', 't_crate', 't_crate_b', 't_sack', 't_bucket', 't_barrel']);
        pieces.push({ kind: kd, x: p.x + Math.sin(b) * d, z: p.z + Math.cos(b) * d, rot: r() * 6.28, scale: S, r: 0 });
      }
      return true;
    }
    return false;
  };
  put(pick(['home_a', 'home_b']), start, 7); put(pick(['home_a', 'home_b']), start, 8);
  put(r() < 0.75 ? 'well' : 'market', c, 5);
  put('tavern', null, 0);
  const extras = ['home_a', 'home_b', 'home_a', 'home_b', pick(['blacksmith', 'church', 'lumbermill', 'blacksmith']), 'home_a', r() < 0.4 ? 'windmill' : 'home_b', 'home_a', 'home_b'];
  for (const k of extras) put(k, null, 0, 30);
  // Stores by the walls: lumber, long crates and the odd wheelbarrow.
  for (let n = 0; n < 6; n++) {
    const p = { x: x0 + 2 + r() * (wide - 4), z: z0 + 2 + r() * (deep - 4) };
    if (!room(p, 0.9)) continue;
    pieces.push({ kind: pick(['t_lumber', 't_crates_long', 't_wheelbarrow', 't_barrel']), ...p, rot: r() * 6.28, scale: S, r: 0 });
  }
  // The townsfolk: two guards inside the main gate, either side of the street; someone at a few of the doors; two
  // chatting by the square; two or three walking the streets between the gates and the square.
  const folk: Town['folk'] = [];
  // (The tavern's door: where the Hearthstone brings you.)
  const tav = pieces.find(q => q.kind.startsWith('t_tavern_')), hearth = tav ? { x: tav.x + Math.sin(tav.rot) * (SIZE.tavern + 1.6), z: tav.z + Math.cos(tav.rot) * (SIZE.tavern + 1.6) } : { ...c };
  const o0 = SIDE_OUT[g0.side], al = { x: -o0.z, z: o0.x };
  for (const s of [-1, 1]) {
    const at = { x: g0.at.x - o0.x * 1.4 + al.x * 2.6 * s, z: g0.at.z - o0.z * 1.4 + al.z * 2.6 * s };
    folk.push({ kind: 'v_guard', at, face: Math.atan2(-o0.x, -o0.z) });
  }
  for (const p of pieces.filter(q => /^t_(home|tavern|blacksmith|church|lumbermill)/.test(q.kind))) {
    if (r() > 0.45) continue;
    const rr = SIZE[p.kind.split('_').slice(1, -1).join('_')] ?? 2, at = { x: p.x + Math.sin(p.rot) * (rr + 1.1), z: p.z + Math.cos(p.rot) * (rr + 1.1) };
    if (Math.hypot(at.x - start.x, at.z - start.z) < 2.5) continue;
    folk.push({ kind: pick(FOLK), at, face: p.rot + (r() - 0.5) * 1.2 });
  }
  const a = r() * 6.28, sq = { x: c.x + Math.cos(a) * 3.2, z: c.z + Math.sin(a) * 3.2 };
  for (const s of [-1, 1]) {
    const at = { x: sq.x + Math.cos(a + Math.PI / 2) * 0.8 * s, z: sq.z + Math.sin(a + Math.PI / 2) * 0.8 * s };
    folk.push({ kind: pick(FOLK), at, face: Math.atan2(sq.x - at.x, sq.z - at.z) });
  }
  for (let n = 0; n < 2 + Math.floor(r() * 2); n++) {
    const from = inner[Math.floor(r() * inner.length)], other = inner.length > 1 ? inner.filter(p => p !== from)[Math.floor(r() * (inner.length - 1))] : null;
    const walk = other ? [from, c, other] : [from, c];
    folk.push({ kind: pick(FOLK), at: walk[0], face: 0, walk });
  }
  // The quest givers' spots: six about the square, a few steps apart, off the streets and clear of the others, each facing
  // the square. (Their own random numbers, from where the town is, so adding them changed nothing else.)
  let gs = (Math.round(c.x * 7919 + c.z * 104729) >>> 0) || 1;
  const gr = () => { let v: number; [v, gs] = rand(gs); return v; };
  const givers: Vec[] = [], standing = folk.filter(f => !f.walk).map(f => f.at);
  for (let k = 0; k < 600 && givers.length < GIVER_SPOTS; k++) {
    const a = gr() * 6.28, d = 3 + gr() * (k < 200 ? 5 : 9), p = { x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d };
    if (!room(p, k < 200 ? 0.7 : 0.2) || [...givers, ...standing].some(g => Math.hypot(g.x - p.x, g.z - p.z) < (givers.includes(g) ? 4 : 1.8))) continue;
    givers.push(p); placed.push({ ...p, rr: 1.2 });
  }
  for (let k = givers.length; k < GIVER_SPOTS; k++) givers.push({ x: c.x + (k - 2.5) * 2.5, z: c.z + 2.5 }); // (never short of room, but just in case)
  const giverKinds = ['v_elder', 'v_lady', 'v_chef', 'v_worker', 'v_workwoman', 'v_man', 'v_woman', 'v_elder', 'v_lady'];
  givers.forEach((g, k) => folk.push({ kind: giverKinds.splice(Math.floor(gr() * giverKinds.length), 1)[0], at: g, face: Math.atan2(c.x - g.x, c.z - g.z), giver: k }));
  return { name, colour, x: c.x, z: c.z, gates, start, pieces, folk, givers, hearth };
}
