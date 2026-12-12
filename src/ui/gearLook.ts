// What the warrior's wearing, on him: each armour piece in its class's colours (the knight's own palette with the
// metal and cloth recoloured: public/models/armour_N.webp, made by scripts/make-armour.py), and the weapons of the
// style he's fighting in (a model per class and weapon type, tinted to the class's metal). Empty armour slots show
// him unarmoured: bare-headed, a brown cloth shirt (no cape), brown cloth trousers, bare hands and sandals; empty
// hands show the knight's own sword and round shield.
import * as THREE from 'three';
import { bracketOf, type GearSlot, type Item, type Style, type WeaponType } from '../engine/loot';
import type { Figure } from './models';
import { propGroup } from './world';

// ── Armour ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** The knight's parts by slot: the helmet, the body (and cape, in the chest's cloth), and the arms and legs split in
 *  two at the elbow and the knee (shoulders and gloves, leggings and boots). */
const PART: Record<string, GearSlot | ['shoulders' | 'legs', 'hands' | 'feet', number]> = {
  Knight_Helmet: 'head', Knight_Body: 'chest', Knight_Cape: 'chest',
  // (split by how far along the arm or down the leg a triangle is: the arm's first 62% from the shoulder; the leg's top 55%)
  Knight_ArmLeft: ['shoulders', 'hands', 0.62], Knight_ArmRight: ['shoulders', 'hands', 0.62],
  Knight_LegLeft: ['legs', 'feet', 0.45], Knight_LegRight: ['legs', 'feet', 0.45],
  // The Archer (the Rogue): her hood is the helm (a head of its own, shown in place of her bare head).
  Rogue_Head_Hooded: 'head', Rogue_Body: 'chest', Rogue_Cape: 'chest',
  Rogue_ArmLeft: ['shoulders', 'hands', 0.62], Rogue_ArmRight: ['shoulders', 'hands', 0.62],
  Rogue_LegLeft: ['legs', 'feet', 0.45], Rogue_LegRight: ['legs', 'feet', 0.45],
};
const textures: Partial<Record<'armour' | 'leather', THREE.Texture[]>> = {};
/** Plate's six classes (on the Knight: armour_N, scripts/make-armour.py) or leather's (on the Rogue: leather_N,
 *  scripts/make-leather.py). */
function armourTextures(kind: 'armour' | 'leather' = 'armour'): THREE.Texture[] {
  if (textures[kind]) return textures[kind];
  const loader = new THREE.TextureLoader();
  return (textures[kind] = Array.from({ length: 6 }, (_, i) => {
    const t = loader.load(`${import.meta.env.BASE_URL}models/${kind}_${i}.webp`);
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; // (as glTF textures are)
    return t;
  }));
}

/** Split a part's triangles into two groups, the first (shoulder or thigh) then the second (glove or boot), once per
 *  geometry (clones share it). */
function splitGeometry(g: THREE.BufferGeometry, along: 'x' | 'y', cut: number) {
  if (g.userData.split) return;
  const pos = g.getAttribute('position'), idx = g.getIndex();
  if (!idx) return;
  g.computeBoundingBox();
  const bb = g.boundingBox!, a = along === 'x' ? 0 : 1;
  const lo = a ? bb.min.y : Math.min(Math.abs(bb.min.x), Math.abs(bb.max.x)), hi = a ? bb.max.y : Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x));
  const first: number[] = [], second: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    let c = 0;
    for (let k = 0; k < 3; k++) { const v = idx.getX(i + k); c += a ? pos.getY(v) : Math.abs(pos.getX(v)); }
    const t = (c / 3 - lo) / (hi - lo || 1);
    // arms: near the shoulder first; legs: near the hip (high up) first
    ((a ? 1 - t : t) < cut ? first : second).push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
  }
  const arr = idx.array.constructor as new (n: number) => Uint16Array | Uint32Array, out = new arr(idx.count);
  out.set(first, 0); out.set(second, first.length);
  g.setIndex(new THREE.BufferAttribute(out, 1));
  g.clearGroups(); g.addGroup(0, first.length, 0); g.addGroup(first.length, second.length, 1);
  g.userData.split = true;
}

/** His hair is black, not the model's blond: the head's own material gets a copy of its texture with the hair's
 *  triangles (those on the atlas's blond hair swatch) painted near-black. Done once per head; only shows with no helm. */
const hairTex = new Map<THREE.Texture, THREE.Texture>();
function blackHair(head: THREE.Mesh | undefined) {
  if (!head?.isMesh || head.userData.blackHair) return;
  const mat = head.material as THREE.MeshStandardMaterial, src = mat.map, img = src?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!src || !img?.width) return; // (not loaded yet: tried again next time he's dressed)
  head.userData.blackHair = true;
  let tex = hairTex.get(src);
  if (!tex) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
    const uv = head.geometry.getAttribute('uv'), idx = head.geometry.getIndex();
    const tri = (k: number) => (idx ? idx.getX(k) : k);
    const at = (i: number) => [uv.getX(i) * c.width, (src.flipY ? 1 - uv.getY(i) : uv.getY(i)) * c.height];
    g.fillStyle = '#17120f';
    const n = idx ? idx.count : uv.count;
    for (let k = 0; k < n; k += 3) {
      const p = [at(tri(k)), at(tri(k + 1)), at(tri(k + 2))], cx = (p[0][0] + p[1][0] + p[2][0]) / 3, cy = (p[0][1] + p[1][1] + p[2][1]) / 3;
      if (cx >= c.width / 8 && cx < c.width / 4 && cy < c.height / 8) { // (the atlas's hair swatch: second along the top row; the skin is the first)
        g.beginPath(); g.moveTo(p[0][0], p[0][1]); g.lineTo(p[1][0], p[1][1]); g.lineTo(p[2][0], p[2][1]); g.closePath(); g.fill();
        g.fillRect(cx - 1, cy - 1, 2, 2);
      }
    }
    tex = new THREE.CanvasTexture(c); tex.flipY = src.flipY; tex.colorSpace = src.colorSpace; tex.magFilter = src.magFilter; tex.minFilter = src.minFilter;
    hairTex.set(src, tex);
  }
  const m = mat.clone(); m.map = tex; head.material = m;
}

/** Unarmoured, slot by slot: a brown cloth shirt (its sleeves on the upper arms), brown trousers, bare hands,
 *  leather sandals. (The helmet is simply hidden.) */
const BARE: Partial<Record<GearSlot, number>> = { chest: 0x7a5232, shoulders: 0x7a5232, legs: 0x5a3e26, hands: 0xd9a983, feet: 0x8a6440, head: 0xffffff };

interface Dressing { mats: Partial<Record<GearSlot, THREE.MeshStandardMaterial>>; own: THREE.Texture | null }
/** Give each slot its own material on the knight (once per figure). */
function prepare(f: Figure): Dressing {
  if (f.body.userData.dressing) return f.body.userData.dressing as Dressing;
  const d: Dressing = { mats: {}, own: null };
  const mat = (slot: GearSlot, from: THREE.MeshStandardMaterial) => {
    if (!d.mats[slot]) { const m = from.clone(); m.userData.metal = m.metalness; m.userData.rough = m.roughness; d.mats[slot] = m; f.materials.push(m); d.own ??= from.map; }
    return d.mats[slot]!;
  };
  f.body.traverse(o => {
    const m = o as THREE.SkinnedMesh, part = PART[o.name];
    if (!m.isMesh || !part) return;
    const base = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    if (typeof part === 'string') { m.material = mat(part, base); return; }
    splitGeometry(m.geometry, part[0] === 'shoulders' ? 'x' : 'y', part[2]);
    m.material = [mat(part[0], base), mat(part[1], base)];
  });
  f.body.userData.dressing = d;
  return d;
}

// ── Weapons ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** Each class's metal, to tint its weapons and shields (a multiply on the model's colours: light for steel, warm for
 *  Recruit's, blued for Knight's, dark for Reinforced, gold for Champion's). */
const METAL = [0xcab8a2, 0xc4c8cc, 0xffffff, 0xd2deff, 0x80848e, 0xffe2a0];
/** The model for each class (Recruit's … Champion's) of each kind of weapon, and its scale (two-handed versions of
 *  one-handed models are drawn bigger). */
type Look = [string, number];
const ONE: Partial<Record<WeaponType, Look[]>> = {
  sword: [['aw_sword_1h', 1], ['fw_sword_a', 1], ['fw_sword_c', 1], ['fw_sword_b', 1], ['fw_sword_d', 1], ['fw_sword_e', 1]],
  axe: [['aw_axe_1h', 1], ['fw_axe_a', 1], ['sk_axe', 1], ['fw_axe_b', 1], ['fw_axe_c', 1], ['fw_axe_c', 1]],
  mace: [['fw_hammer_a', 1], ['fw_hammer_a', 1], ['fw_hammer_b', 1], ['fw_hammer_b', 1], ['fw_hammer_c', 1], ['fw_hammer_c', 1]],
  spear: [['fw_spear', 1], ['fw_spear', 1], ['fw_spear', 1], ['fw_spear', 1], ['fw_spear', 1], ['fw_spear', 1]],
};
/** The Archer's ranged weapons, held when she shoots. */
const RANGED: Partial<Record<WeaponType, Look[]>> = {
  bow: [['fw_bow_a', 1], ['fw_bow_a', 1], ['fw_bow_b', 1], ['fw_bow_a', 1], ['fw_bow_b', 1], ['fw_bow_b', 1]],
  crossbow: [['aw_crossbow_1h', 1], ['aw_crossbow_1h', 1], ['aw_crossbow_2h', 1], ['sk_crossbow', 1], ['aw_crossbow_2h', 1], ['aw_crossbow_2h', 1]],
};
/** Bows' and crossbows' wood, by class. */
const WOOD = [0xc8b8a0, 0xd8b890, 0xffffff, 0xe0ecd8, 0x8a8078, 0xffe2a0];
const TWO: Partial<Record<WeaponType, Look[]>> = {
  sword: [['aw_sword_2h', 1], ['aw_sword_2h', 1], ['fw_sword_b', 1.45], ['aw_sword_2h_c', 1], ['fw_sword_d', 1.45], ['fw_sword_e', 1.45]],
  axe: [['aw_axe_2h', 1], ['aw_axe_2h', 1], ['fw_axe_b', 1.45], ['fw_axe_a', 1.45], ['fw_axe_c', 1.45], ['fw_axe_c', 1.45]],
  mace: [['fw_hammer_a', 1.45], ['fw_hammer_a', 1.45], ['fw_hammer_b', 1.45], ['fw_hammer_b', 1.45], ['fw_hammer_c', 1.45], ['fw_hammer_c', 1.45]],
  spear: [['fw_spear', 1], ['fw_spear', 1], ['fw_halberd', 1], ['fw_spear', 1], ['fw_halberd', 1], ['fw_halberd', 1]],
};
const SHIELDS: Look[] = [['aw_shield_round', 1], ['aw_shield_square', 1], ['fw_shield_a', 1], ['aw_shield_badge', 1], ['aw_shield_spikes', 1], ['fw_shield_c', 1]];
/** Weapons and shields grow with their class: modest early on, full size only at the end (Reinforced, Champion's), and
 *  a rare (blue) one of those bigger still: the super-sized look is kept for the end game's rare items. */
const GROWTH = [0.82, 0.85, 0.9, 0.95, 1, 1];
const RARE_SIZE = 1.12;
/** An item's model, scale and tint. */
export function lookOf(it: Item): { key: string; scale: number; tint: number } {
  const b = bracketOf(it.level);
  const w = it.weapon ?? 'sword';
  const [key, scale] = it.kind === 'shield' ? SHIELDS[b] : it.kind === 'two' ? (TWO[w] ?? TWO.sword!)[b] : it.kind === 'ranged' ? (RANGED[w] ?? RANGED.bow!)[b] : (ONE[w] ?? ONE.sword!)[b];
  return { key, scale: scale * GROWTH[b] * (it.rarity === 'blue' && b >= 4 ? RARE_SIZE : 1), tint: it.kind === 'ranged' ? WOOD[b] : METAL[b] };
}

/** Hang an item's model where the knight's own piece of that kind sits (`ref`: his sword, off-hand sword, two-handed
 *  sword or shield, keeping its place in the hand), replacing what was there; `own` is his own piece there, shown when
 *  the hand is otherwise empty and `useOwn` is set. The Fantasy Weapons models face the other way and sit at the hand
 *  itself, so they're turned to match (`fw`: from the hand's frame into `ref`'s). */
function hold(hand: THREE.Object3D | undefined, slotName: string, it: Item | undefined, ref: THREE.Object3D | undefined, own: THREE.Object3D | undefined, useOwn: boolean, fw: THREE.Matrix4) {
  if (!hand) return;
  const want = it ? `${it.id}:${lookOf(it).key}` : null;
  const name = `wielded-${slotName}`, old = hand.getObjectByName(name);
  if (own) own.visible = !it && useOwn;
  if ((hand.userData[name] ?? null) === want) return;
  hand.userData[name] = want;
  if (old) hand.remove(old);
  if (!it) return;
  const { key, scale, tint } = lookOf(it);
  void propGroup(key).then(g => {
    if (hand.userData[name] !== want) return; // (changed again while it loaded)
    const holder = new THREE.Group(); holder.name = name;
    if (ref) { holder.position.copy(ref.position); holder.quaternion.copy(ref.quaternion); holder.scale.copy(ref.scale); }
    if (!key.startsWith('aw_')) g.applyMatrix4(fw);
    g.scale.multiplyScalar(scale);
    g.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.material = (Array.isArray(m.material) ? m.material : [m.material]).map(x => { const c = (x as THREE.MeshStandardMaterial).clone(); c.color.multiply(new THREE.Color(tint)); return c; })[0];
    });
    holder.add(g);
    hand.add(holder);
  }).catch(() => { if (own && hand.userData[name] === want) own.visible = useOwn; });
}

/** Dress the knight (or the Archer) in what's worn, holding the weapons of `style`. */
export function dress(f: Figure, worn: Partial<Record<GearSlot, Item>>, style: Style) {
  if (f.body.getObjectByName('Rogue_Body')) { dressArcher(f, worn); return; }
  const d = prepare(f), tex = armourTextures();
  for (const [slot, m] of Object.entries(d.mats) as [GearSlot, THREE.MeshStandardMaterial][]) {
    const it = worn[slot], map = it ? tex[bracketOf(it.level)] : null;
    if (m.map !== map) { m.map = map; m.needsUpdate = true; }
    m.color.setHex(it ? 0xffffff : BARE[slot] ?? 0xffffff);
    m.metalness = it ? m.userData.metal ?? m.metalness : 0; m.roughness = it ? m.userData.rough ?? m.roughness : 0.95;
  }
  // No helm: his head shows. No chest piece: no cape either.
  const helm = f.body.getObjectByName('Knight_Helmet'), cape = f.body.getObjectByName('Knight_Cape');
  if (helm) helm.visible = !!worn.head;
  visorFor(f);
  blackHair(f.body.getObjectByName('Knight_Head') as THREE.Mesh | undefined);
  if (cape) cape.visible = !!worn.chest;
  // His own pieces mark where things go (three.js loads 'handslot.r' as 'handslotr'); the off-hand and two-handed
  // swords are only markers.
  const sword = f.body.getObjectByName('1H_Sword'), shield = f.body.getObjectByName('Round_Shield');
  const offRef = f.body.getObjectByName('1H_Sword_Offhand'), twoRef = f.body.getObjectByName('2H_Sword');
  if (offRef) offRef.visible = false;
  if (twoRef) twoRef.visible = false;
  const right = sword?.parent ?? f.body.getObjectByName('handslotr'), left = shield?.parent ?? f.body.getObjectByName('handslotl');
  // A Fantasy Weapons model sat straight on the hand, turned half round, matched his own sword: so inside his sword's
  // place it's that, undone by his sword's own turn.
  const fw = sword ? new THREE.Matrix4().compose(sword.position, sword.quaternion, sword.scale).invert().multiply(new THREE.Matrix4().makeRotationY(Math.PI)) : new THREE.Matrix4().makeRotationY(Math.PI);
  hold(right, 'main', style === 'two' ? undefined : worn.main, sword, sword, style !== 'two', fw);
  hold(twoRef?.parent ?? right, 'two', style === 'two' ? worn.two : undefined, twoRef, undefined, false, fw);
  hold(left, 'shield', style === 'shield' ? worn.shield : undefined, shield, shield, style === 'shield', fw);
  hold(offRef?.parent ?? left, 'off', style === 'dual' ? worn.off : undefined, offRef, undefined, false, fw);
}

/** The Archer: leather on the Rogue (only leather goes on; anything else is ignored), the hood for a helm, her bow (in
 *  her left hand) or crossbow (her right) always in hand, her quiver on her back. */
function dressArcher(f: Figure, worn: Partial<Record<GearSlot, Item>>) {
  const d = prepare(f), tex = armourTextures('leather');
  const mine = (it: Item | undefined) => (it && it.material === 'leather' ? it : undefined);
  for (const [slot, m] of Object.entries(d.mats) as [GearSlot, THREE.MeshStandardMaterial][]) {
    const it = mine(worn[slot]), map = it ? tex[bracketOf(it.level)] : null;
    if (m.map !== map) { m.map = map; m.needsUpdate = true; }
    m.color.setHex(it ? 0xffffff : BARE[slot] ?? 0xffffff);
    m.metalness = 0; m.roughness = it ? m.userData.rough ?? m.roughness : 0.95;
  }
  // A hood: her hooded head in place of her bare one. No chest piece: no cape.
  const hood = f.body.getObjectByName('Rogue_Head_Hooded'), head = f.body.getObjectByName('Rogue_Head'), cape = f.body.getObjectByName('Rogue_Cape');
  // (In town her hood's down: lookOut, below.)
  const hooded = !!mine(worn.head) && f.root.userData.out !== false;
  f.root.userData.hood = !!mine(worn.head);
  if (hood) hood.visible = hooded;
  if (head) head.visible = !hooded;
  if (cape) cape.visible = !!mine(worn.chest);
  // Her own pieces mark where things go: her off-hand knife (the bow's hand) and two-handed crossbow; none show.
  const knife = f.body.getObjectByName('Knife'), offRef = f.body.getObjectByName('Knife_Offhand');
  const cb1 = f.body.getObjectByName('1H_Crossbow'), cb2 = f.body.getObjectByName('2H_Crossbow');
  for (const o of [knife, offRef, cb1, cb2]) if (o) o.visible = false;
  const right = knife?.parent ?? f.body.getObjectByName('handslotr'), left = offRef?.parent ?? f.body.getObjectByName('handslotl');
  const fw = knife ? new THREE.Matrix4().compose(knife.position, knife.quaternion, knife.scale).invert().multiply(new THREE.Matrix4().makeRotationY(Math.PI)) : new THREE.Matrix4().makeRotationY(Math.PI);
  const r = worn.ranged?.kind === 'ranged' ? worn.ranged : undefined, bow = r?.weapon !== 'crossbow';
  hold(left, 'ranged-bow', bow ? r : undefined, offRef, undefined, false, fw);
  hold(cb2?.parent ?? right, 'ranged-xbow', bow ? undefined : r, cb2, undefined, false, fw);
  quiverOn(f, worn.quiver?.kind === 'quiver' ? worn.quiver : undefined);
}

/** Her quiver, on her back (on the chest bone, behind and over her left shoulder). */
function quiverOn(f: Figure, it: Item | undefined) {
  const chest = f.body.getObjectByName('chest');
  if (!chest) return;
  const want = it ? `${it.id}` : null;
  if ((chest.userData.quiver ?? null) === want) return;
  chest.userData.quiver = want;
  chest.getObjectByName('worn-quiver')?.removeFromParent();
  if (!it) return;
  void propGroup('aw_quiver').then(g => {
    if (chest.userData.quiver !== want) return;
    const holder = new THREE.Group(); holder.name = 'worn-quiver';
    holder.position.set(QUIVER.x, QUIVER.y, QUIVER.z); holder.rotation.set(QUIVER.rx, 0, QUIVER.rz);
    g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.material = (m.material as THREE.MeshStandardMaterial).clone(); (m.material as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(WOOD[bracketOf(it.level)])); } });
    holder.add(g); chest.add(holder);
  });
}
/** Where the quiver sits on the chest bone (its frame: y up the spine, z out of her front). */
export const QUIVER = { x: 0.1, y: 0.35, z: -0.4, rx: 0, rz: -0.5 };

// ── Out in the wilds ─────────────────────────────────────────────────────────────────────────────────────────────
/** Leaving town he pulls his visor down and she pulls her hood up; back in town, visor up and hood down. The visor is
 *  our own: a pointed plate with an eye slit, shaped to the helmet's open face (in the helmet's own space), on a hinge at
 *  the sides; up, it sits raised over his brow. It eases between the two (VISOR.ease s). */
const VISOR = { up: -0.8, ease: 0.35, w: 0.66, top: 0.1, bottom: -0.62, slit: [-0.19, -0.1] as const, cols: 14, rows: 12 };
function visorGeometry(helm: THREE.Mesh) {
  // Its colour: the helmet's own metal, from the middle of its brow.
  const pos = helm.geometry.getAttribute('position'), uv = helm.geometry.getAttribute('uv');
  let best = 0, bd = Infinity;
  for (let i = 0; i < pos.count; i++) { const d = Math.hypot(pos.getX(i), pos.getY(i) - 0.3, pos.getZ(i) - 0.9); if (d < bd) { bd = d; best = i; } }
  const u = uv ? uv.getX(best) : 0, v = uv ? uv.getY(best) : 0;
  const P: number[] = [], U: number[] = [], I: number[] = [];
  const front = (x: number, y: number, inset: number) => {
    const t = Math.abs(x) / VISOR.w, curve = Math.sqrt(Math.max(0, 1 - (x / 0.92) ** 2)), snout = 0.14 * (1 - t) * (1 - Math.abs((y + 0.25) / 0.45));
    return [x * (1 - inset * 0.3), y, (0.84 + snout) * curve - inset];
  };
  const C = VISOR.cols, R = VISOR.rows;
  for (const inset of [0, 0.05]) for (let r = 0; r <= R; r++) for (let c = 0; c <= C; c++) {
    const x = -VISOR.w + (2 * VISOR.w * c) / C, y = VISOR.bottom + ((VISOR.top - VISOR.bottom) * r) / R;
    P.push(...front(x, y, inset)); U.push(u, v);
  }
  const at = (layer: number, r: number, c: number) => layer * (R + 1) * (C + 1) + r * (C + 1) + c;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const y = VISOR.bottom + ((VISOR.top - VISOR.bottom) * (r + 0.5)) / R, x = -VISOR.w + (2 * VISOR.w * (c + 0.5)) / C;
    if (y > VISOR.slit[0] && y < VISOR.slit[1] && Math.abs(x) < VISOR.w * 0.78) continue; // (the eye slit)
    I.push(at(0, r, c), at(0, r, c + 1), at(0, r + 1, c + 1), at(0, r, c), at(0, r + 1, c + 1), at(0, r + 1, c)); // (outside)
    I.push(at(1, r, c), at(1, r + 1, c + 1), at(1, r, c + 1), at(1, r, c), at(1, r + 1, c), at(1, r + 1, c + 1)); // (inside)
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}
/** The visor on the helmet (made the first time, then kept): on a hinge in the helmet's own space (it rides on his head). */
function visorFor(f: Figure) {
  const helm = f.body.getObjectByName('Knight_Helmet') as THREE.Mesh | undefined;
  if (!helm?.isMesh) return;
  let hinge = f.root.userData.visor as THREE.Group | undefined;
  if (!hinge) {
    hinge = new THREE.Group();
    const plate = new THREE.Mesh(visorGeometry(helm), helm.material as THREE.Material);
    plate.castShadow = true; hinge.add(plate); helm.add(hinge);
    hinge.rotation.x = f.root.userData.out === false ? VISOR.up : 0;
    f.root.userData.visor = hinge;
  }
  (hinge.children[0] as THREE.Mesh).material = helm.material as THREE.Material; // (the helmet's metal, as dressed)
}
/** In the wilds (out) or in town: visor down or up, hood up or down. Call every frame with dt to ease the visor. */
export function lookOut(f: Figure, out: boolean, dt = 1) {
  f.root.userData.out = out;
  const hood = f.body.getObjectByName('Rogue_Head_Hooded'), head = f.body.getObjectByName('Rogue_Head');
  if (hood && head) { const up = !!f.root.userData.hood && out; hood.visible = up; head.visible = !up; return; }
  const hinge = f.root.userData.visor as THREE.Group | undefined;
  if (!hinge) return;
  const want = out ? 0 : VISOR.up, step = (Math.abs(VISOR.up) / VISOR.ease) * dt;
  hinge.rotation.x += Math.max(-step, Math.min(step, want - hinge.rotation.x));
}
