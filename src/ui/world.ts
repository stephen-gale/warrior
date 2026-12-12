import { baked } from './bake';
// The world on screen: a painted ground (grass, with the path and clearings worn to dirt) and scenery streamed in
// 16 m chunks around the warrior. Each chunk draws its trees, rocks and ruins as instanced meshes (one draw per kind
// of model), built when you come near and thrown away once you're well past.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { paintGround, grainFloor } from './ground';
import { heightAt } from './terrain';
import { CELL, CHUNKS, WORLD, cellProps, openness, zone, type Prop } from '../engine/world';

const CHUNK = 24; // metres; 6 × 6 scenery cells (bigger chunks, fewer draw calls)
/** Props shorter than this (metres) don't cast shadows. */
const SHADOW_HEIGHT = 1.3;
const LOAD = 68; // build chunks whose centre is this close (past the fog's start, so nothing pops in where you can see it)
const UNLOAD = 88; // drop chunks further than this

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const props = new Map<string, Promise<GLTF>>();
export const loadProp = (kind: string) => {
  let p = props.get(kind);
  if (!p) { p = loader.loadAsync(`${import.meta.env.BASE_URL}models/props/${kind}.glb`); props.set(kind, p); }
  return p;
};

/** The meshes inside a prop model, each with its transform relative to the model's root. */
/** Seeing him through scenery (the behind camera): anything standing between the camera and him is dithered away in a
 *  soft-edged tube along the line from the camera to his chest, widening towards him, so walls, trees and rocks that
 *  would hide him fade out (they still cast their shadows). The view sets these every frame. */
export const SEE = { player: { value: new THREE.Vector3() }, cam: { value: new THREE.Vector3() }, on: { value: 0 } };
function seeThrough(mat: THREE.Material) {
  if (mat.userData.see) return;
  mat.userData.see = true;
  const before = mat.onBeforeCompile.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    sh.uniforms.uSeePlayer = SEE.player; sh.uniforms.uSeeCam = SEE.cam; sh.uniforms.uSeeOn = SEE.on;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeeWorld;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 seeW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    seeW = instanceMatrix * seeW;
  #endif
  vSeeWorld = (modelMatrix * seeW).xyz;
  #ifdef TERRAIN
    vSeeWorld.y += terrainH(vSeeWorld.xz);
  #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeeWorld;\nuniform vec3 uSeePlayer;\nuniform vec3 uSeeCam;\nuniform float uSeeOn;')
      .replace('void main() {', `void main() {
  if (uSeeOn > 0.5 && vSeeWorld.y > uSeePlayer.y - 0.65) { // (not the ground: above his feet's level)
    vec3 seeD = uSeePlayer - uSeeCam; float seeL = length(seeD); vec3 seeN = seeD / seeL;
    vec3 seeP = vSeeWorld - uSeeCam; float seeT = dot(seeP, seeN);
    if (seeT > 0.0 && seeT < seeL - 0.3) {
      float seeR = 0.9 + 2.3 * seeT / seeL;
      float seeA = (1.0 - smoothstep(seeR * 0.5, seeR, length(seeP - seeN * seeT))) * 0.92;
      float seeB = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (seeB < seeA) discard;
    }
  }`);
    before(sh, r); // (then the hills: terrain.ts)
  };
  mat.customProgramCacheKey = () => 'see';
  mat.needsUpdate = true;
}

/** The town's walls and gates: their flat grey faces drawn as laid stone (courses of blocks, staggered, each a shade
 *  of its own, in darker mortar), worked out from where each point is in the world, so it lines up across sections. Only
 *  the stone (the palette's greys) is dressed; wood, banners and roofs keep their colours. */
const MASONRY = new Set(['t_gate', 't_wall']);
function masonry(mat: THREE.Material) {
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  {
    vec3 mc = diffuseColor.rgb, wn = normalize(cross(dFdx(vSeeWorld), dFdy(vSeeWorld)));
    float sat = max(mc.r, max(mc.g, mc.b)) - min(mc.r, min(mc.g, mc.b)), lum = dot(mc, vec3(0.299, 0.587, 0.114));
    if (sat < 0.14 && lum > 0.12 && abs(wn.y) < 0.6) {
      vec2 uv = vec2(abs(wn.x) > abs(wn.z) ? vSeeWorld.z : vSeeWorld.x, vSeeWorld.y) / vec2(1.05, 0.5);
      float row = floor(uv.y); uv.x += mod(row, 2.0) * 0.5;
      vec2 cell = floor(uv), f = fract(uv);
      float id = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
      float edge = min(min(f.x, 1.0 - f.x) * 1.05, min(f.y, 1.0 - f.y) * 0.5);
      float mortar = 1.0 - smoothstep(0.012, 0.03, edge);
      diffuseColor.rgb *= (0.9 + id * 0.16) * mix(1.0, 0.68, mortar);
    }
  }`);
  };
}

const partsCache = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }[]>();
function parts(kind: string, g: GLTF) {
  let p = partsCache.get(kind);
  if (p) return p;
  g.scene.updateMatrixWorld(true);
  const list: { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }[] = [];
  g.scene.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let material = m.material as THREE.Material;
    // Models shipped without normals (the simplified nature trees) are drawn flat-shaded: faceted, as made.
    if (!m.geometry.attributes.normal) { material = material.clone(); (material as THREE.MeshStandardMaterial).flatShading = true; }
    const dressed = MASONRY.has(kind);
    if (dressed) { material = material.clone(); masonry(material); }
    seeThrough(material);
    if (dressed) material.customProgramCacheKey = () => 'see-masonry';
    list.push({ geometry: m.geometry, material, matrix: m.matrixWorld.clone() });
  });
  partsCache.set(kind, list);
  return list;
}

/** One prop as an ordinary group of meshes (for the odd piece placed by hand, such as a shrine's plinth). */
/** Flat things lifted a hair off the ground, so they don't flicker against it as the camera moves. */
const LIFT: Record<string, number> = { hw_dirt_grave: 0.04, floor_tile: 0.09 }; // (the crypt's tiles sit over its floor, which sits over the forest's ground)

export async function propGroup(kind: string): Promise<THREE.Group> {
  const g = await loadProp(kind), out = new THREE.Group();
  for (const part of parts(kind, g)) {
    const m = new THREE.Mesh(part.geometry, part.material);
    m.applyMatrix4(part.matrix); m.castShadow = true; m.receiveShadow = true;
    out.add(m);
  }
  return out;
}

/** The ground: grass, worn to dirt along the paths and in clearings, stone in the ruins. */
/** The forest floor: grass, worn to soil along the paths, round the camps and in the ruins. Worked out at about 1 m a
 *  pixel (a million openness checks at full size took seconds on a phone; the paths are 5 m wide and the detail
 *  texture adds the grain), stretched smoothly over the whole world (the areas have floors of their own over it). */
export const GROUND = { w: WORLD.hw * 2, h: WORLD.hh * 2 };
function groundTexture(seed: number): THREE.Texture {
  const z = zone(seed), NX = 280, NZ = Math.round(280 * GROUND.h / GROUND.w);
  const img = new ImageData(NX, NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = -GROUND.w / 2 + (i + 0.5) / NX * GROUND.w, zz = -GROUND.h / 2 + (j + 0.5) / NZ * GROUND.h;
    const open = openness(z, { x, z: zz });
    const ruin = Math.hypot(x - z.ruins.x, zz - z.ruins.z) < z.ruins.r;
    const n = (Math.sin(x * 0.37 + zz * 0.21) + Math.sin(x * 0.11 - zz * 0.29) * 1.4) * 0.5;
    const dirt = ruin ? 1 : Math.max(0, Math.min(1, 1 - open / 1.6 + n * 0.15));
    const grass = [74 + n * 10, 104 + n * 14, 52 + n * 6], soil = ruin ? [96, 92, 98] : [122 + n * 8, 98 + n * 6, 70 + n * 4];
    const k = (j * NX + i) * 4;
    for (let ch = 0; ch < 3; ch++) img.data[k + ch] = grass[ch] * (1 - dirt) + soil[ch] * dirt;
    img.data[k + 3] = Math.round(dirt * 255);
  }
  // Straight into a texture (not through the canvas, which would spoil the colours where alpha is low): alpha says how
  // much is soil, for ground.ts.
  const data = new Uint8Array(NX * NZ * 4), row = NX * 4;
  for (let j = 0; j < NZ; j++) data.set(img.data.subarray(j * row, (j + 1) * row), (NZ - 1 - j) * row);
  const t = new THREE.DataTexture(data, NX, NZ, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

interface Chunk { group: THREE.Group; ready: boolean }

export class WorldView {
  readonly group = new THREE.Group();
  private chunks = new Map<string, Chunk>();
  private last = '';

  constructor(scene: THREE.Scene, private seed: number) {
    scene.add(this.group);
    const mat = new THREE.MeshStandardMaterial({ map: groundTexture(seed), roughness: 1 });
    paintGround(mat); // (painted grass and soil up close: ground.ts)
    // The ground, rolling (terrain.ts): a 2 m grid lifted here, with its normals, so the hills catch the light (its own
    // shader isn't lifted again: it doesn't hand on to the terrain's).
    const geo = new THREE.PlaneGeometry(GROUND.w, GROUND.h, Math.round(GROUND.w / 2), Math.round(GROUND.h / 2));
    geo.rotateX(-Math.PI / 2);
    const gp = geo.getAttribute('position');
    for (let k = 0; k < gp.count; k++) gp.setY(k, heightAt(gp.getX(k), gp.getZ(k)));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, mat); // (east and west of it are the areas, with floors of their own)
    ground.receiveShadow = true;
    this.group.add(ground);
    // Underground floors: rough dark stone in the cave, cold grey flagstones under the crypt's tiles; black rock
    // elsewhere, with soft edges.
    for (const dg of zone(seed).dungeons) {
      // Each area's floor covers its box (and on past it, away from the forest and the other area on that side).
      const b = dg.box, X0 = b.cx0, X1 = b.cx1;
      const Z0 = b.cz0, Z1 = b.cz1;
      // The open ground drawn a few pixels to the cell, then scaled up smoothly for soft edges (a canvas blur filter
      // per cell took seconds on a phone), with a scatter of specks for grain.
      const W = X1 - X0 + 1, H = Z1 - Z0 + 1, PX = 16, LO = 4;
      const small = document.createElement('canvas'); small.width = W * LO; small.height = H * LO;
      const s = small.getContext('2d')!;
      s.fillStyle = dg.kind === 'cave' ? '#1e1610' : dg.kind === 'swamp' ? '#141c10' : dg.kind === 'desert' ? '#7a5a38' : dg.kind === 'snow' ? '#8c98a6' : '#141c22'; s.fillRect(0, 0, small.width, small.height);
      s.fillStyle = dg.kind === 'cave' ? '#6e5a46' : dg.kind === 'swamp' ? '#4c4630' : dg.kind === 'desert' ? '#c09a64' : dg.kind === 'snow' ? '#e2e8f0' : '#56606a'; // (the swamp: brown mud)
      for (const k of dg.open) { const [cx, cz] = k.split(',').map(Number); s.fillRect((cx - X0) * LO, (cz - Z0) * LO, LO, LO); }
      const c = document.createElement('canvas'); c.width = W * PX; c.height = H * PX;
      const g = c.getContext('2d')!;
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, c.width, c.height);
      let s2 = 5; const rr = () => { s2 = (s2 * 16807) % 2147483647; return s2 / 2147483647; };
      for (let k = 0; k < 2200; k++) { g.fillStyle = rr() < 0.5 ? '#00000022' : '#ffffff10'; g.fillRect(rr() * c.width, rr() * c.height, 1 + rr() * 3, 1 + rr() * 3); }
      // Where it meets the forest, it fades into the forest's ground over three cells (12 m) instead of a hard edge.
      const z = zone(seed), FADE = 3 * PX;
      const chunkAt = (x: number, zz: number) => z.chunks[Math.floor((x + WORLD.hw) / CHUNKS.size)]?.[Math.floor((zz + WORLD.hh) / CHUNKS.size)];
      const forestBy = (pts: [number, number][]) => pts.some(([x, zz]) => chunkAt(x, zz) === 'forest');
      const x0m = X0 * CELL, x1m = (X1 + 1) * CELL, z0m = Z0 * CELL, z1m = (Z1 + 1) * CELL, q1 = (x0m * 3 + x1m) / 4, q3 = (x0m + x1m * 3) / 4, r1 = (z0m * 3 + z1m) / 4, r3 = (z0m + z1m * 3) / 4;
      const sides: [boolean, number, number, number, number][] = [
        [forestBy([[x0m - 1, r1], [x0m - 1, r3]]), 0, 0, FADE, 0], [forestBy([[x1m + 1, r1], [x1m + 1, r3]]), c.width, 0, c.width - FADE, 0],
        [forestBy([[q1, z0m - 1], [q3, z0m - 1]]), 0, 0, 0, FADE], [forestBy([[q1, z1m + 1], [q3, z1m + 1]]), 0, c.height, 0, c.height - FADE],
      ];
      g.globalCompositeOperation = 'destination-in';
      for (const [on, ax, ay, bx, by] of sides) {
        if (!on) continue;
        const grad = g.createLinearGradient(ax, ay, bx, by); grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,1)');
        g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
      }
      g.globalCompositeOperation = 'source-over';
      const tex = baked(c); tex.colorSpace = THREE.SRGBColorSpace;
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * CELL, H * CELL), new THREE.MeshStandardMaterial({ map: tex, roughness: 1, transparent: true }));
      grainFloor(floor.material as THREE.MeshStandardMaterial, dg.kind);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set((X0 + W / 2) * CELL, 0.02, (Z0 + H / 2) * CELL); // (over the forest's ground; the crypt's tiles are lifted over it) // (under the crypt's tiles, so they don't flicker against it)
      floor.receiveShadow = true;
      this.group.add(floor);
    }
  }

  /** Call every frame with the warrior's position: builds chunks coming into range and drops ones left behind. */
  update(x: number, z: number) {
    const key = `${Math.floor(x / CHUNK)}:${Math.floor(z / CHUNK)}`;
    if (key === this.last) return;
    this.last = key;
    const r = Math.ceil(LOAD / CHUNK) + 1;
    const cx0 = Math.floor(x / CHUNK), cz0 = Math.floor(z / CHUNK);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const cx = cx0 + i, cz = cz0 + j, k = `${cx}:${cz}`;
      if (this.chunks.has(k)) continue;
      if (Math.hypot((cx + 0.5) * CHUNK - x, (cz + 0.5) * CHUNK - z) > LOAD) continue;
      this.build(cx, cz, k);
    }
    for (const [k, c] of this.chunks) {
      const [cx, cz] = k.split(':').map(Number);
      if (Math.hypot((cx + 0.5) * CHUNK - x, (cz + 0.5) * CHUNK - z) > UNLOAD) {
        this.group.remove(c.group);
        c.group.traverse(o => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
        this.chunks.delete(k);
      }
    }
  }

  /** Build the chunks round a point and resolve once those within `near` m are ready (or after a few seconds anyway). */
  whenReady(x: number, z: number, near = 34): Promise<void> {
    this.last = ''; this.update(x, z);
    const mine = [...this.chunks.entries()].filter(([k]) => { const [cx, cz] = k.split(':').map(Number); return Math.hypot((cx + 0.5) * CHUNK - x, (cz + 0.5) * CHUNK - z) < near; }).map(([, c]) => c);
    return new Promise(res => {
      const t0 = performance.now();
      const check = () => (mine.every(c => c.ready) || performance.now() - t0 > 6000 ? res() : setTimeout(check, 40));
      check();
    });
  }

  /** How many chunks are loaded and built (for checks). */
  get loaded() { return [...this.chunks.values()].filter(c => c.ready).length; }

  private build(cx: number, cz: number, key: string) {
    const chunk: Chunk = { group: new THREE.Group(), ready: false };
    this.chunks.set(key, chunk);
    const per = CHUNK / CELL, list: Prop[] = [];
    for (let i = 0; i < per; i++) for (let j = 0; j < per; j++) list.push(...cellProps(this.seed, cx * per + i, cz * per + j));
    const kinds = [...new Set(list.map(p => p.kind))].filter(k => !k.startsWith('_')); // (`_`: invisible, the town walls' collision)
    void Promise.all(kinds.map(k => loadProp(k).then(g => [k, g] as const))).then(loaded => {
      if (this.chunks.get(key) !== chunk) return; // dropped while loading
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      for (const [kind, g] of loaded) {
        const mine = list.filter(p => p.kind === kind);
        for (const part of parts(kind, g)) {
          const inst = new THREE.InstancedMesh(part.geometry, part.material, mine.length);
          inst.name = kind;
          mine.forEach((p, n) => {
            q.setFromAxisAngle(up, p.rot);
            m.compose(new THREE.Vector3(p.x, LIFT[kind] ?? 0, p.z), q, new THREE.Vector3(p.scale, p.scale * (p.sy ?? 1), p.scale)).multiply(part.matrix);
            inst.setMatrixAt(n, m);
          });
          inst.computeBoundingSphere();
          // Only things taller than the knight's waist cast shadows (grass, bones, pebbles and tiles don't: the shadow
          // pass draws everything again, so small casters cost a lot for nothing you'd notice). Flat things receive them.
          if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
          const tall = (part.geometry.boundingBox!.max.y - part.geometry.boundingBox!.min.y) * new THREE.Vector3().setFromMatrixScale(part.matrix).y * Math.max(...mine.map(p => p.scale * (p.sy ?? 1)));
          inst.castShadow = tall > SHADOW_HEIGHT && !kind.startsWith('f_grass') && kind !== 'floor_tile';
          inst.receiveShadow = kind === 'floor_tile' || kind.startsWith('rubble');
          chunk.group.add(inst);
        }
      }
      chunk.ready = true;
      this.group.add(chunk.group);
    });
  }
}
