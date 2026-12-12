import { dress, lookOut } from './gearLook';
import type { GearSlot, Item, Style } from '../engine/loot';
// The paper doll's warrior: the real knight model in a small 3D view of its own (idle, softly lit, on a transparent
// background), made when the Character screen opens and thrown away when it closes. The game isn't drawing then, so a
// second small renderer costs little.
import * as THREE from 'three';
import { loop, makeFigure, type ModelKey } from './models';

/** Spinning the doll: radians per pixel dragged, and how much of its spin it keeps each second after you let go. */
const SPIN = { perPx: 0.014, slow: 0.04 };
let turn = 0.45; // which way he faces, kept between visits to the screen

export class Portrait {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  private mixer: THREE.AnimationMixer;
  private raf = 0;
  private last = performance.now();

  constructor(canvas: HTMLCanvasElement, key: ModelKey = 'knight', worn: Partial<Record<GearSlot, Item>> = {}, style: Style = 'shield') {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    const w = canvas.clientWidth || 120, h = canvas.clientHeight || 180;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    // Lit like a character sheet: a warm key light, a cool rim from behind, soft fill.
    this.scene.add(new THREE.HemisphereLight(0xc8d4e8, 0x2a2016, 1.2));
    const key1 = new THREE.DirectionalLight(0xffd8a8, 2.6); key1.position.set(2, 3, 4); this.scene.add(key1);
    const rim = new THREE.DirectionalLight(0x8ab0ff, 1.8); rim.position.set(-3, 2.5, -3); this.scene.add(rim);
    const f = makeFigure(key);
    if (key === 'knight' || key === 'rogue') dress(f, worn, style);
    f.root.rotation.y = turn; // turned a little, like a character sheet (or as you last left him)
    this.scene.add(f.root);
    if (location.hash.includes('autotest')) (window as unknown as { __dollFig: unknown }).__dollFig = f; // (for checks)
    this.mixer = f.mixer;
    loop(f, f.actions.Idle_Combat ? 'Idle_Combat' : 'Idle', 0);
    // Frame the whole figure.
    const box = new THREE.Box3().setFromObject(f.root, true), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const dist = (size.y * 0.62) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.position.set(mid.x, mid.y + size.y * 0.08, mid.z + dist);
    this.camera.lookAt(mid.x, mid.y, mid.z);
    // Swipe him left or right to spin him round; he carries on a little after you let go, slowing to a stop.
    let dragging = false, lastX = 0, spin = 0;
    // (caught by the canvas's parent, his column: the canvas itself reaches over the gear slots and lets taps through)
    const pad = canvas.parentElement ?? canvas;
    pad.style.touchAction = 'pan-y'; // (up and down still scrolls the page)
    pad.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; spin = 0; pad.setPointerCapture(e.pointerId); });
    pad.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - lastX; lastX = e.clientX;
      f.root.rotation.y += dx * SPIN.perPx; spin = dx * SPIN.perPx * 60;
    });
    const up = () => { dragging = false; };
    pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
    const tick = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      if (!dragging && Math.abs(spin) > 0.01) { f.root.rotation.y += spin * dt; spin *= Math.pow(SPIN.slow, dt); }
      turn = f.root.rotation.y;
      this.mixer.update(dt);
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** The HUD's portrait: his head and shoulders as he's dressed, live in a tiny view of its own (redrawn ~20 times a
 *  second): idling, blinking every few seconds and now and then rolling his neck. The model has no eyelids, so a blink
 *  is drawn: his eyes are found once (the darkest spots on his face, pinned to the head so they follow it) and covered
 *  with skin for a moment. */
export class Face {
  private gl = document.createElement('canvas');
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 0.05, 20);
  private fig: ReturnType<typeof makeFigure> | null = null;
  private head: THREE.Object3D | null = null;
  private neck: THREE.Object3D | null = null;
  private neckRest = new THREE.Euler();
  private eyes: { p: THREE.Vector3; skin: string; r: number }[] | null = null;
  private seek = 0; // frames left before looking for his eyes (once his textures have loaded)
  private t = 0; private nextBlink = 2.5; private blinkT = -1; private nextRoll = 6; private rollT = -1;
  /** Out in the wilds (visor down, hood up) or in town. */
  lookOut(on: boolean) { if (this.fig) lookOut(this.fig, on); }
  private last = performance.now(); private acc = 0;
  private g: CanvasRenderingContext2D;

  constructor(private out: HTMLCanvasElement) {
    this.g = out.getContext('2d')!;
    const S = 128; this.gl.width = this.gl.height = S;
    try { this.renderer = new THREE.WebGLRenderer({ canvas: this.gl, antialias: true, alpha: true }); } catch { return; }
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.25;
    this.scene.add(new THREE.HemisphereLight(0xc8d4e8, 0x2a2016, 1.3));
    const key = new THREE.DirectionalLight(0xffd8a8, 2.8); key.position.set(2, 3, 4); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x8ab0ff, 1.6); rim.position.set(-3, 2.5, -3); this.scene.add(rim);
  }

  /** Dress him (again): a new figure in what he wears and the style he fights in. */
  dressAs(worn: Partial<Record<GearSlot, Item>>, style: Style, key: ModelKey = 'knight') {
    if (!this.renderer) return;
    if (this.fig) this.scene.remove(this.fig.root);
    const f = makeFigure(key); dress(f, worn, style);
    f.root.rotation.y = 0.35; this.scene.add(f.root);
    loop(f, f.actions.Idle ? 'Idle' : 'Idle_Combat', 0); f.mixer.update(0.01); f.root.updateMatrixWorld(true);
    this.fig = f; this.head = f.root.getObjectByName('Knight_Head') ?? [f.root.getObjectByName('Rogue_Head_Hooded'), f.root.getObjectByName('Rogue_Head')].find(o => o?.visible) ?? null; this.neck = f.root.getObjectByName('head') ?? this.head;
    if (this.neck) this.neckRest.copy(this.neck.rotation);
    const box = new THREE.Box3().setFromObject(this.head ?? f.root, true), mid = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).y || 1;
    this.camera.position.set(mid.x + 0.25 * h, mid.y + 0.1 * h, mid.z + h * 3.6); this.camera.lookAt(mid.x, mid.y - 0.12 * h, mid.z);
    this.eyes = null; this.seek = 1;
  }

  /** Called every frame while the game shows; draws at ~20 fps. */
  tick() {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (!this.renderer || !this.fig) return;
    this.acc += dt; if (this.acc < 0.05) return;
    const step = this.acc; this.acc = 0; this.t += step;
    // (the neck's own pose put back first: the idle may not move it, so the roll mustn't build up)
    if (this.neck) this.neck.rotation.copy(this.neckRest);
    this.fig.mixer.update(step);
    if (this.neck) this.neckRest.copy(this.neck.rotation);
    // Now and then a slow roll of the neck: down, round and back, 1.6 s.
    if (this.rollT < 0 && this.t > this.nextRoll) { this.rollT = 0; this.nextRoll = this.t + 7 + Math.random() * 6; }
    if (this.rollT >= 0 && this.neck) {
      this.rollT += step; const u = this.rollT / 1.6;
      if (u >= 1) this.rollT = -1;
      else { const a = u * Math.PI * 2, e = Math.sin(u * Math.PI); this.neck.rotation.z += Math.sin(a) * 0.32 * e; this.neck.rotation.x += (1 - Math.cos(a)) * 0.16 * e; }
    }
    this.fig.root.updateMatrixWorld(true);
    this.renderer.render(this.scene, this.camera);
    const S = this.out.width = this.out.height = 128, g = this.g;
    g.clearRect(0, 0, S, S); g.drawImage(this.gl, 0, 0);
    // His eyes: looked for once the armour's and his own textures have loaded.
    if (!this.eyes && this.seek > 0 && this.ready()) { if (++this.seek > 3) { this.findEyes(); this.seek = 0; } }
    // A blink every 2–6 s (sometimes two), 0.14 s.
    if (this.blinkT < 0 && this.t > this.nextBlink) { this.blinkT = 0; this.nextBlink = this.t + 2 + Math.random() * 4; if (Math.random() < 0.2) this.nextBlink = this.t + 0.35; }
    if (this.blinkT >= 0) {
      this.blinkT += step; const shut = Math.sin(Math.min(1, this.blinkT / 0.14) * Math.PI);
      if (this.blinkT > 0.14) this.blinkT = -1;
      else if (this.eyes && this.head) for (const e of this.eyes) {
        const w = this.head.localToWorld(e.p.clone()).project(this.camera), x = (w.x + 1) / 2 * S, y = (1 - w.y) / 2 * S;
        g.fillStyle = e.skin; g.beginPath(); g.ellipse(x, y - e.r * (1 - shut), e.r * 1.3, e.r * shut + 0.5, 0, 0, Math.PI * 2); g.fill();
      }
    }
  }

  private ready() {
    let ok = true;
    this.fig!.body.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; const img = m?.map?.image as HTMLImageElement | undefined; if (m?.map && !(img && (img.width || (img as unknown as { complete?: boolean }).complete))) ok = false; });
    return ok;
  }

  /** Find his eyes: the two darkest small spots in the middle of his face, pinned to the head mesh. */
  private findEyes() {
    if (!this.head) return;
    const S = 128, d = this.g.getImageData(0, 0, S, S).data;
    const box = new THREE.Box3().setFromObject(this.head, true);
    const corners = [box.min, box.max].map(v => v.clone().project(this.camera)).map(v => ({ x: (v.x + 1) / 2 * S, y: (1 - v.y) / 2 * S }));
    const x0 = Math.max(0, Math.min(corners[0].x, corners[1].x)), x1 = Math.min(S, Math.max(corners[0].x, corners[1].x));
    const y0 = Math.max(0, Math.min(corners[0].y, corners[1].y)), y1 = Math.min(S, Math.max(corners[0].y, corners[1].y));
    const lum = (x: number, y: number) => { const k = (Math.round(y) * S + Math.round(x)) * 4; return d[k + 3] < 200 ? 999 : d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11; };
    // Dark spots in the face's middle band, with lighter (skin) just above them.
    const spots: { x: number; y: number; v: number }[] = [];
    for (let y = y0 + (y1 - y0) * 0.35; y < y0 + (y1 - y0) * 0.8; y++) for (let x = x0 + (x1 - x0) * 0.2; x < x1 - (x1 - x0) * 0.2; x++) {
      const v = lum(x, y), above = lum(x, y - 4);
      if (v < 45 && above > 110 && above < 999) spots.push({ x, y, v });
    }
    if (spots.length < 2) return;
    spots.sort((a, b) => a.x - b.x);
    const midX = (spots[0].x + spots[spots.length - 1].x) / 2;
    const sides = [spots.filter(s => s.x < midX), spots.filter(s => s.x >= midX)];
    if (sides.some(s => !s.length)) return;
    const ray = new THREE.Raycaster(), eyes: NonNullable<Face['eyes']> = [];
    for (const side of sides) {
      const cx = side.reduce((a, s) => a + s.x, 0) / side.length, cy = side.reduce((a, s) => a + s.y, 0) / side.length;
      const k = (Math.round(cy - 4) * S + Math.round(cx)) * 4, skin = `rgb(${d[k]},${d[k + 1]},${d[k + 2]})`;
      const r = Math.max(1.5, Math.sqrt(side.length / Math.PI) + 0.8);
      ray.setFromCamera(new THREE.Vector2(cx / S * 2 - 1, 1 - cy / S * 2), this.camera);
      const hit = ray.intersectObject(this.head, true)[0];
      if (!hit) return;
      eyes.push({ p: this.head.worldToLocal(hit.point.clone()), skin, r });
    }
    this.eyes = eyes;
  }
}

/** The target frame's portrait: whatever you've targeted, in a small view of its own (idling, ~12 frames a second),
 *  framed on its head. */
export class TargetFace {
  private gl = document.createElement('canvas');
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(22, 1, 0.05, 60);
  private fig: ReturnType<typeof makeFigure> | null = null;
  private key = '';
  private last = performance.now(); private acc = 0;
  private g: CanvasRenderingContext2D;

  constructor(private out: HTMLCanvasElement) {
    this.g = out.getContext('2d')!;
    this.gl.width = this.gl.height = 112;
    try { this.renderer = new THREE.WebGLRenderer({ canvas: this.gl, antialias: true, alpha: true }); } catch { return; }
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.2;
    this.scene.add(new THREE.HemisphereLight(0xc8d4e8, 0x2a2016, 1.4));
    const key = new THREE.DirectionalLight(0xffd8a8, 2.6); key.position.set(2, 3, 4); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x8ab0ff, 1.6); rim.position.set(-3, 2.5, -3); this.scene.add(rim);
  }

  /** Show this one (`key` names it; the same key keeps the figure). */
  show(key: string, make: () => ReturnType<typeof makeFigure>, idle: string) {
    if (!this.renderer || key === this.key) return;
    this.key = key;
    if (this.fig) this.scene.remove(this.fig.root);
    const f = make();
    f.root.rotation.y = 0.45; this.scene.add(f.root);
    if (f.actions[idle]) loop(f, idle, 0);
    f.mixer.update(0.3); f.root.updateMatrixWorld(true);
    this.fig = f;
    // Framed on its head (its head bone), from in front of it and a little above: upright ones their head and shoulders,
    // beasts a little more of them; without a head bone, its top third.
    const box = new THREE.Box3().setFromObject(f.body, true), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    let head: THREE.Object3D | null = null;
    f.root.traverse(o => { if (!head && o.name.toLowerCase() === 'head') head = o; });
    const upright = size.y > Math.max(size.x, size.z) * 1.1;
    const span = Math.max(0.5, upright ? size.y * 0.48 : Math.max(size.y * 0.9, Math.min(size.x, size.z) * 0.6));
    const at = head ? (head as THREE.Object3D).getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, span * 0.12, 0)) : new THREE.Vector3(mid.x, box.max.y - span * 0.5, mid.z);
    const dist = span / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)), turn = f.root.rotation.y - 0.25;
    this.camera.position.set(at.x + Math.sin(turn) * dist, at.y + dist * 0.18, at.z + Math.cos(turn) * dist);
    this.camera.lookAt(at);
    this.acc = 1;
  }

  /** Called every frame while a target is shown. */
  tick() {
    const now = performance.now(), dt = Math.min(0.2, (now - this.last) / 1000); this.last = now;
    if (!this.renderer || !this.fig) return;
    this.acc += dt; if (this.acc < 0.08) return;
    this.fig.mixer.update(this.acc); this.acc = 0;
    this.renderer.render(this.scene, this.camera);
    const S = this.out.width = this.out.height = 112;
    this.g.clearRect(0, 0, S, S); this.g.drawImage(this.gl, 0, 0);
  }
}
