import * as THREE from 'three';
import { makeWeaponModel, makeGlider } from './models.js';
import { SKINS } from './config.js';

// Stylised, rounded hero rig (Fortnite-like proportions) built from primitives.
// Joints: hips > spine > neck/head, shoulders > elbows > hands, hips > thighs > knees > feet.

const mats = new Map();
function S(c, rough = 0.72) {
  const k = c + ':' + rough;
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0 }));
  return mats.get(k);
}
function part(geo, color, parent, x, y, z, rough) {
  const m = new THREE.Mesh(geo, S(color, rough));
  m.position.set(x, y, z); m.castShadow = true;
  parent.add(m);
  return m;
}
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
const G = {
  pelvis: (() => { const g = cap(0.13, 0.16); g.rotateZ(Math.PI / 2); g.scale(1, 1, 0.78); return g; })(),
  torso: (() => { const g = cap(0.2, 0.24); g.scale(1.12, 1, 0.66); return g; })(),
  chest: (() => { const g = cap(0.205, 0.1); g.scale(1.14, 0.8, 0.7); return g; })(),
  belt: new THREE.CylinderGeometry(0.205, 0.2, 0.07, 14).scale(1, 1, 0.75),
  buckle: new THREE.BoxGeometry(0.07, 0.05, 0.02),
  neck: new THREE.CylinderGeometry(0.055, 0.065, 0.1, 8),
  head: new THREE.SphereGeometry(0.165, 18, 14).scale(0.94, 1.08, 1),
  eye: new THREE.SphereGeometry(0.026, 8, 6).scale(0.8, 1.3, 0.45),
  glint: new THREE.SphereGeometry(0.008, 4, 3),
  brow: new THREE.BoxGeometry(0.06, 0.013, 0.02),
  mouth: new THREE.BoxGeometry(0.055, 0.011, 0.01),
  nose: new THREE.SphereGeometry(0.022, 6, 5),
  ear: new THREE.SphereGeometry(0.03, 6, 5).scale(0.5, 1, 0.8),
  hairCap: new THREE.SphereGeometry(0.178, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
  hairBack: (() => { const g = cap(0.11, 0.18); g.scale(1.3, 1, 0.7); return g; })(),
  pony: cap(0.05, 0.16),
  spike: new THREE.ConeGeometry(0.05, 0.12, 5),
  helmet: new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 0.95, 1.05),
  visor: new THREE.TorusGeometry(0.2, 0.018, 4, 18, Math.PI),
  hood: new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1.02, 1.08, 1.08),
  upper: cap(0.068, 0.17),
  fore: cap(0.06, 0.15),
  hand: new THREE.SphereGeometry(0.062, 10, 8).scale(0.9, 1.05, 0.8),
  thigh: cap(0.088, 0.24),
  shin: cap(0.074, 0.24),
  boot: (() => { const g = cap(0.075, 0.12); g.rotateX(Math.PI / 2); g.scale(1.05, 0.75, 1); return g; })(),
  pack: (() => { const g = cap(0.14, 0.14); g.scale(1.15, 1, 0.55); return g; })(),
  packFlap: new THREE.BoxGeometry(0.26, 0.08, 0.06),
  strap: new THREE.TorusGeometry(0.2, 0.02, 4, 14, Math.PI),
  wing: (() => { const g = new THREE.ConeGeometry(0.12, 0.42, 3); g.rotateZ(Math.PI / 2); g.scale(1, 1, 0.25); return g; })(),
  cape: new THREE.PlaneGeometry(0.42, 0.7, 1, 4).translate(0, -0.35, 0),
};

// hair / head-gear style per skin index
const STYLE = ['helmet', 'short', 'pony', 'helmet', 'spiky', 'long', 'hood', 'bald'];
const BLING = ['pack', 'pack', 'wings', 'pack', 'cape', 'wings', 'cape', 'pack'];

// pose helpers
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (x) => x * x * (3 - 2 * x);

export const EMOTES = [
  { id: 'dance', name: 'Default Dance', dur: 6.0 },
  { id: 'floss', name: 'Floss', dur: 5.0 },
  { id: 'wave', name: 'Wave', dur: 2.6 },
  { id: 'takel', name: 'Take the L', dur: 4.0 },
  { id: 'clap', name: 'Slow Clap', dur: 3.0 },
  { id: 'salute', name: 'Salute', dur: 2.4 },
];

export class Avatar {
  constructor(skinIdx = 0) {
    const s = SKINS[skinIdx % SKINS.length];
    this.skin = s;
    this.skinIdx = skinIdx % SKINS.length;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const b = this.body;
    const glove = s.glove ?? 0x2a2a2a, bootC = s.boots ?? 0x2a2420;
    // hips
    this.hips = new THREE.Group(); this.hips.position.y = 0.92; b.add(this.hips);
    part(G.pelvis, s.pants, this.hips, 0, 0.02, 0);
    part(G.belt, 0x2a2018, this.hips, 0, 0.1, 0);
    part(G.buckle, 0xd8c070, this.hips, 0, 0.1, -0.152, 0.35);
    // spine / torso
    this.spine = new THREE.Group(); this.spine.position.y = 0.1; this.hips.add(this.spine);
    this.torsoG = this.spine; // compat
    part(G.torso, s.top, this.spine, 0, 0.24, 0);
    part(G.chest, s.top, this.spine, 0, 0.4, -0.005);
    const strap = part(G.strap, s.accent, this.spine, 0, 0.3, 0); strap.rotation.set(Math.PI / 2, 0, 0.5); strap.scale.set(1.1, 0.72, 1);
    // back bling
    const bl = BLING[this.skinIdx];
    this.bling = new THREE.Group(); this.bling.position.set(0, 0.32, 0.17); this.spine.add(this.bling);
    if (bl === 'pack') { part(G.pack, s.pack ?? 0x4a4a3a, this.bling, 0, 0, 0.02); part(G.packFlap, s.accent, this.bling, 0, 0.12, 0.06); }
    else if (bl === 'wings') { for (const sx of [-1, 1]) { const w = part(G.wing, s.accent, this.bling, sx * 0.2, 0.08, 0.04, 0.4); w.rotation.set(0, 0, sx * 0.5); w.scale.x = sx; } }
    else { this.cape = new THREE.Mesh(G.cape, new THREE.MeshStandardMaterial({ color: s.accent, roughness: 0.8, side: THREE.DoubleSide })); this.cape.position.set(0, 0.2, 0.02); this.cape.castShadow = true; this.bling.add(this.cape); }
    // neck + head
    part(G.neck, s.skin, this.spine, 0, 0.58, 0);
    this.headG = new THREE.Group(); this.headG.position.y = 0.62; this.spine.add(this.headG);
    part(G.head, s.skin, this.headG, 0, 0.14, 0, 0.6);
    part(G.nose, s.skin, this.headG, 0, 0.11, -0.163, 0.6);
    for (const sx of [-1, 1]) {
      part(G.ear, s.skin, this.headG, sx * 0.158, 0.13, 0.01, 0.6);
      part(G.eye, 0x16120f, this.headG, sx * 0.058, 0.155, -0.146, 0.2);
      part(G.glint, 0xffffff, this.headG, sx * 0.058 + 0.008, 0.167, -0.157, 0.2);
      const br = part(G.brow, s.hair, this.headG, sx * 0.062, 0.205, -0.148); br.rotation.z = sx * -0.12;
    }
    this.mouth = part(G.mouth, 0x5a2a22, this.headG, 0, 0.055, -0.155);
    const st = STYLE[this.skinIdx];
    if (st === 'helmet') {
      part(G.helmet, s.helmet ?? 0x4b5a32, this.headG, 0, 0.17, 0, 0.6);
      const v = part(G.visor, s.accent, this.headG, 0, 0.19, 0, 0.5); v.rotation.set(-Math.PI / 2, 0, 0); v.scale.set(1, 1.05, 1);
    } else if (st === 'hood') {
      part(G.hood, s.helmet ?? 0x20202a, this.headG, 0, 0.13, 0.025, 0.85);
    } else if (st !== 'bald') {
      part(G.hairCap, s.hair, this.headG, 0, 0.16, 0.012, 0.85);
      if (st === 'long') part(G.hairBack, s.hair, this.headG, 0, 0.06, 0.08, 0.85);
      if (st === 'pony') { const p = part(G.pony, s.hair, this.headG, 0, 0.12, 0.2, 0.85); p.rotation.x = 0.5; this.pony = p; }
      if (st === 'spiky') for (let i = 0; i < 5; i++) { const sp = part(G.spike, s.hair, this.headG, (i - 2) * 0.055, 0.3 - Math.abs(i - 2) * 0.02, 0.0, 0.85); sp.rotation.set(-0.3, 0, (i - 2) * -0.25); }
    }
    // arms: shoulder > elbow > hand
    const mkArm = (sx) => {
      const sh = new THREE.Group(); sh.position.set(sx * 0.27, 0.5, 0); this.spine.add(sh);
      part(G.upper, s.top, sh, 0, -0.13, 0);
      const el = new THREE.Group(); el.position.y = -0.28; sh.add(el);
      part(G.fore, s.sleeve ?? s.skin, el, 0, -0.11, 0);
      const hd = new THREE.Group(); hd.position.y = -0.25; el.add(hd);
      part(G.hand, glove, hd, 0, -0.02, 0);
      return [sh, el, hd];
    };
    [this.armL, this.elbowL, this.handL] = mkArm(-1);
    [this.armR, this.elbowR, this.handR] = mkArm(1);
    // legs: hip > knee > foot
    const mkLeg = (sx) => {
      const th = new THREE.Group(); th.position.set(sx * 0.105, -0.02, 0); this.hips.add(th);
      part(G.thigh, s.pants, th, 0, -0.2, 0);
      const kn = new THREE.Group(); kn.position.y = -0.42; th.add(kn);
      part(G.shin, s.pants, kn, 0, -0.18, 0);
      const ft = new THREE.Group(); ft.position.y = -0.41; kn.add(ft);
      part(G.boot, bootC, ft, 0, -0.02, -0.04, 0.6);
      return [th, kn, ft];
    };
    [this.legL, this.kneeL, this.footL] = mkLeg(-1);
    [this.legR, this.kneeR, this.footR] = mkLeg(1);
    // weapon pivot in front of the chest
    this.gunPivot = new THREE.Group(); this.gunPivot.position.set(0.18, 0.42, -0.25); this.spine.add(this.gunPivot);
    this.glider = makeGlider([0xff7a30, 0x30a0ff, 0xffd030, 0xe040a0, 0x40e080, 0xff4060, 0x8050ff, 0xffffff][this.skinIdx % 8]);
    this.glider.visible = false;
    this.root.add(this.glider);
    this.weaponType = null;
    this.t = Math.random() * 10;
    this.ph = 0;
    this.swing = 0;
    this.recoil = 0;
    this.land = 0;
    this.wasAir = false;
    this.emote = null; this.emoteT = 0;
    this.blink = 2 + Math.random() * 3;
    this.eyes = this.headG.children.filter((c) => c.geometry === G.eye);
  }

  setWeapon(type, rarity) {
    const key = type + ':' + rarity;
    if (this.weaponKey === key) return;
    this.weaponKey = key;
    if (this.weapon) this.gunPivot.remove(this.weapon);
    this.weapon = null;
    if (!type) return;
    this.weapon = makeWeaponModel(type, rarity);
    this.weaponType = type;
    if (type === 'pickaxe') { this.weapon.rotation.set(-0.3, 0, 0); this.weapon.position.set(0.05, -0.25, 0.1); }
    this.gunPivot.add(this.weapon);
  }

  hit() { this.flash = 0.12; }

  playEmote(id) {
    const e = EMOTES.find((x) => x.id === id);
    if (!e) { this.emote = null; return; }
    if (this.emote && this.emote.id === id) return;
    this.emote = e; this.emoteT = 0;
  }
  stopEmote() { this.emote = null; }

  // reset all joints to rest
  rest() {
    for (const j of [this.armL, this.armR, this.elbowL, this.elbowR, this.handL, this.handR, this.legL, this.legR, this.kneeL, this.kneeR, this.footL, this.footR, this.spine, this.headG, this.body, this.hips]) j.rotation.set(0, 0, 0);
    this.body.position.set(0, 0, 0);
    this.hips.position.set(0, 0.92, 0);
    this.spine.scale.set(1, 1, 1);
    if (this.mouth) this.mouth.scale.set(1, 1, 1);
    this.armL.rotation.z = 0.12; this.armR.rotation.z = -0.12;
    this.elbowL.rotation.x = 0.15; this.elbowR.rotation.x = 0.15;
  }

  // st: {speed, air, phase, pitch, crouch, building, dive, reload, emote, idle}
  update(dt, st) {
    this.t += dt;
    const sp = clamp(st.speed / 7, 0, 1.3);
    this.ph += dt * (4 + st.speed * 1.15);
    const ph = this.ph;
    this.glider.visible = st.phase === 'glide';
    this.recoil = Math.max(0, this.recoil - dt * 8);
    this.swing = Math.max(0, this.swing - dt * 3.2);
    this.land = Math.max(0, this.land - dt * 3.5);
    if (this.wasAir && !st.air && st.phase === 'ground') this.land = 1;
    this.wasAir = !!st.air || st.phase === 'glide';
    // blink
    this.blink -= dt;
    const bl = this.blink < 0.12 ? 0.15 : 1;
    if (this.blink < 0) this.blink = 2 + Math.random() * 4;
    for (const e of this.eyes) e.scale.y = bl;
    this.rest();
    const isPick = this.weaponType === 'pickaxe';
    const breath = Math.sin(this.t * 2.2);
    if (this.cape) { this.cape.rotation.x = 0.15 + sp * 0.6 + Math.sin(this.t * 6) * 0.05 * (0.3 + sp); }
    if (this.pony) this.pony.rotation.x = 0.5 + sp * 0.4 + Math.sin(ph * 2) * 0.1 * sp;

    if (st.phase === 'sky') {
      const dv = st.dive || 0;
      this.body.rotation.x = -1.35 - dv * 0.2;
      this.body.position.y = 0.9;
      const w = Math.sin(this.t * 7) * 0.08;
      this.armL.rotation.set(-0.2 - dv * 0.6, 0, 1.5 - dv * 1.1 + w);
      this.armR.rotation.set(-0.2 - dv * 0.6, 0, -1.5 + dv * 1.1 - w);
      this.elbowL.rotation.set(0, 0, 0.5 * (1 - dv)); this.elbowR.rotation.set(0, 0, -0.5 * (1 - dv));
      this.legL.rotation.set(-0.15, 0, 0.3 * (1 - dv) + 0.05); this.legR.rotation.set(-0.15, 0, -0.3 * (1 - dv) - 0.05);
      this.kneeL.rotation.x = -0.6 * (1 - dv) - 0.1 + w; this.kneeR.rotation.x = -0.5 * (1 - dv) - 0.1 - w;
      this.headG.rotation.x = 0.9;
      this.gunPivot.visible = false;
      if (this.cape) this.cape.rotation.x = 1.3;
      return;
    }
    if (st.phase === 'glide') {
      const sw = Math.sin(this.t * 2.4);
      this.armL.rotation.set(Math.PI - 0.15, 0, 0.3); this.armR.rotation.set(Math.PI - 0.15, 0, -0.3);
      this.elbowL.rotation.x = 0.25; this.elbowR.rotation.x = 0.25;
      this.legL.rotation.set(0.25 + sw * 0.15, 0, 0.05); this.legR.rotation.set(0.1 - sw * 0.15, 0, -0.05);
      this.kneeL.rotation.x = -0.45 - sw * 0.1; this.kneeR.rotation.x = -0.6 + sw * 0.1;
      this.body.rotation.z = sw * 0.04;
      this.glider.rotation.z = Math.sin(this.t * 2) * 0.08;
      this.glider.rotation.x = Math.sin(this.t * 1.3) * 0.04;
      this.gunPivot.visible = false;
      if (this.cape) this.cape.rotation.x = 0.9 + sw * 0.1;
      return;
    }

    // ---- emotes (ground only, standing still) ----
    if (this.emote && (st.speed > 0.8 || st.air || st.building)) this.emote = null;
    if (this.emote) {
      this.emoteT += dt;
      this.gunPivot.visible = false;
      if (this.emoteT > this.emote.dur && this.emote.id !== 'dance' && this.emote.id !== 'floss') { this.emote = null; }
      else { this.poseEmote(this.emote.id, this.emoteT); return; }
    }

    this.gunPivot.visible = !st.building;
    const crouch = st.crouch ? 1 : 0;
    const land = ease(this.land);
    // ---- legs ----
    if (st.air) {
      this.legL.rotation.x = 0.75; this.kneeL.rotation.x = -1.2;
      this.legR.rotation.x = 0.15; this.kneeR.rotation.x = -0.7;
      this.footL.rotation.x = 0.3; this.footR.rotation.x = 0.4;
      this.spine.rotation.x = -0.12;
    } else if (sp > 0.05) {
      const A = (0.55 + 0.25 * Math.min(1, sp)) * Math.min(1, sp * 1.5) * (crouch ? 0.6 : 1);
      const tl = Math.sin(ph), tr = Math.sin(ph + Math.PI);
      this.legL.rotation.x = tl * A + crouch * 0.95;
      this.legR.rotation.x = tr * A + crouch * 0.95;
      this.kneeL.rotation.x = -(0.15 + Math.max(0, Math.cos(ph)) * 1.1) * Math.min(1, sp * 1.4) - crouch * 1.5;
      this.kneeR.rotation.x = -(0.15 + Math.max(0, Math.cos(ph + Math.PI)) * 1.1) * Math.min(1, sp * 1.4) - crouch * 1.5;
      this.footL.rotation.x = Math.max(0, -tl) * 0.4; this.footR.rotation.x = Math.max(0, -tr) * 0.4;
      this.hips.position.y = 0.92 - 0.025 * sp + Math.abs(Math.cos(ph)) * 0.05 * Math.min(1, sp) - crouch * 0.27;
      this.hips.rotation.y = Math.sin(ph) * 0.12 * Math.min(1, sp);
      this.spine.rotation.y = -Math.sin(ph) * 0.2 * Math.min(1, sp);
      this.spine.rotation.x = -0.12 * Math.min(1, sp) - crouch * 0.35;
      this.hips.rotation.z = Math.sin(ph) * 0.04 * Math.min(1, sp);
    } else {
      // idle stance, weight shifting
      const sway = Math.sin(this.t * 0.9) * 0.02;
      this.legL.rotation.set(0.04 + crouch * 0.95, 0.12, 0.06); this.legR.rotation.set(-0.02 + crouch * 0.95, -0.12, -0.06);
      this.kneeL.rotation.x = -0.08 - crouch * 1.55; this.kneeR.rotation.x = -0.05 - crouch * 1.55;
      this.footL.rotation.x = crouch * 0.6; this.footR.rotation.x = crouch * 0.6;
      this.hips.position.y = 0.915 + breath * 0.004 - crouch * 0.27;
      this.hips.rotation.z = sway;
      this.spine.rotation.z = -sway;
      this.spine.rotation.x = -crouch * 0.3 + breath * 0.012;
      this.spine.scale.y = 1 + breath * 0.008;
    }
    if (land > 0 && !st.air) {
      this.hips.position.y -= land * 0.18;
      this.legL.rotation.x += land * 0.5; this.legR.rotation.x += land * 0.5;
      this.kneeL.rotation.x -= land * 0.9; this.kneeR.rotation.x -= land * 0.9;
      this.footL.rotation.x += land * 0.4; this.footR.rotation.x += land * 0.4;
      this.spine.rotation.x -= land * 0.25;
    }
    // ---- arms / upper body ----
    const pitch = st.pitch || 0;
    const aSp = Math.min(1, sp);
    if (st.unarmed) {
      this.armL.rotation.set(Math.sin(ph) * -0.7 * aSp + 0.05 + breath * 0.02, 0, 0.14); this.elbowL.rotation.x = 0.2 + aSp * 0.6;
      this.armR.rotation.set(Math.sin(ph) * 0.7 * aSp + 0.05 - breath * 0.02, 0, -0.14); this.elbowR.rotation.x = 0.2 + aSp * 0.6;
      this.gunPivot.visible = false;
    } else if (st.building) {
      this.armR.rotation.set(1.1 + pitch * 0.6, 0, -0.15); this.elbowR.rotation.x = 0.5;
      this.armL.rotation.set(0.25 + Math.sin(ph) * 0.45 * aSp, 0, 0.15); this.elbowL.rotation.x = 0.35;
      this.gunPivot.visible = false;
    } else if (isPick) {
      const s = this.swing;
      const arc = s > 0 ? Math.sin((1 - s) * Math.PI) : 0;
      this.armR.rotation.set(0.6 + arc * 1.9, 0, -0.15); this.elbowR.rotation.x = 0.6 - arc * 0.4;
      this.armL.rotation.set(0.15 + Math.sin(ph) * 0.6 * aSp, 0, 0.15); this.elbowL.rotation.x = 0.3 + aSp * 0.5;
      this.gunPivot.rotation.set(0.6 - arc * 1.6, 0, 0);
      this.gunPivot.position.set(0.3, 0.1 - arc * 0.2, -0.3);
      this.spine.rotation.y += arc * 0.35; this.spine.rotation.x -= arc * 0.15;
      if (!sp) { this.armR.rotation.x = 0.35 + arc * 2.1; }
    } else {
      // two-handed weapon hold, aims with pitch
      const aim = 1.35 + pitch * 0.9;
      const rc = this.recoil;
      this.armR.rotation.set(aim - 0.25 + rc * 0.25, -0.15, -0.05); this.elbowR.rotation.x = 0.55;
      this.armL.rotation.set(aim + rc * 0.25, 0.45, 0.35); this.elbowL.rotation.x = 0.35;
      if (st.reload) {
        const r = Math.sin(this.t * 9);
        this.armL.rotation.set(0.9 + pitch * 0.4 + r * 0.15, 0.3, 0.3); this.elbowL.rotation.x = 1.0 + r * 0.25;
      }
      this.gunPivot.rotation.set(pitch * 0.9 + rc * 0.25 - (st.reload ? 0.35 : 0), st.reload ? 0.3 : 0, st.reload ? 0.2 : 0);
      this.gunPivot.position.set(0.12, 0.38, -0.42 + rc * 0.08);
      this.spine.rotation.y -= 0.12;
      this.headG.rotation.y = 0.1;
    }
    if (st.slide) {
      // slide: lean back, lead leg extended, trailing leg tucked
      this.hips.position.y = 0.5; this.hips.rotation.set(0, 0, 0);
      this.spine.rotation.set(0.55, 0, 0);
      this.legL.rotation.set(1.45, 0.1, 0.05); this.kneeL.rotation.x = -0.15; this.footL.rotation.x = -0.2;
      this.legR.rotation.set(0.75, -0.15, -0.1); this.kneeR.rotation.x = -1.7; this.footR.rotation.x = 0.4;
      if (st.unarmed || st.building) { this.armL.rotation.set(0.4, 0, 0.9); this.elbowL.rotation.x = 0.3; }
    }
    if (st.mantle) {
      // mantle: both hands reach up onto the ledge, knees pulled up
      const k = Math.sin(this.t * 14) * 0.08;
      this.armL.rotation.set(2.7 + k, 0.2, 0.25); this.elbowL.rotation.x = 0.4;
      this.armR.rotation.set(2.7 - k, -0.2, -0.25); this.elbowR.rotation.x = 0.4;
      this.legL.rotation.x = 1.2; this.kneeL.rotation.x = -1.6;
      this.legR.rotation.x = 0.4; this.kneeR.rotation.x = -1.0;
      this.spine.rotation.x = -0.35;
      this.gunPivot.visible = false;
    }
    this.headG.rotation.x = -pitch * 0.45 + (st.slide ? -0.35 : 0);
    if (st.idle) this.headG.rotation.y = Math.sin(this.t * 0.5) * 0.18;
    if (this.flash > 0) this.flash -= dt;
  }

  poseEmote(id, t) {
    const b = this.body;
    if (id === 'dance') {
      // "Default Dance": punchy alternating arm pumps + side-step bounce
      const bt = t * Math.PI * 2 * 1.05, k = Math.sin(bt), side = Math.sin(bt / 2);
      this.hips.position.y = 0.88 + Math.abs(k) * 0.05;
      b.position.x = side * 0.08;
      this.hips.rotation.z = side * 0.08;
      this.spine.rotation.z = -side * 0.12;
      this.spine.rotation.x = -0.1;
      const up = side > 0;
      this.armR.rotation.set(up ? 2.6 : 0.6, 0, up ? -0.35 : -0.7); this.elbowR.rotation.x = up ? 0.15 : 1.4;
      this.armL.rotation.set(!up ? 2.6 : 0.6, 0, !up ? 0.35 : 0.7); this.elbowL.rotation.x = !up ? 0.15 : 1.4;
      this.legL.rotation.x = 0.15 + Math.max(0, k) * 0.5; this.kneeL.rotation.x = -0.2 - Math.max(0, k) * 0.9;
      this.legR.rotation.x = 0.15 + Math.max(0, -k) * 0.5; this.kneeR.rotation.x = -0.2 - Math.max(0, -k) * 0.9;
      this.legL.rotation.z = 0.08; this.legR.rotation.z = -0.08;
      this.headG.rotation.z = side * 0.15; this.headG.rotation.x = Math.abs(k) * 0.12;
      this.mouth.scale.set(1.2, 2.5, 1);
    } else if (id === 'floss') {
      const f = Math.sin(t * Math.PI * 2 * 1.6), beat = Math.sin(t * Math.PI * 2 * 3.2);
      // arms swing side to side, alternating in front/behind the hips
      this.armL.rotation.set(beat * 0.35, 0, 0.35 + f * 0.75);
      this.armR.rotation.set(-beat * 0.35, 0, -0.35 + f * 0.75);
      this.elbowL.rotation.x = 0.05; this.elbowR.rotation.x = 0.05;
      this.hips.rotation.z = -f * 0.2; b.position.x = -f * 0.08;
      this.hips.rotation.y = f * 0.2;
      this.spine.rotation.z = f * 0.2;
      this.legL.rotation.z = 0.08 + f * 0.1; this.legR.rotation.z = -0.08 + f * 0.1;
      this.kneeL.rotation.x = -0.15; this.kneeR.rotation.x = -0.15;
      this.headG.rotation.z = -f * 0.12;
      this.mouth.scale.set(1, 1.5, 1);
    } else if (id === 'wave') {
      const w = Math.sin(t * 12);
      this.armR.rotation.set(0.25, 0, -2.6); this.elbowR.rotation.set(0, 0, -0.3 + w * 0.45);
      this.armL.rotation.set(0.05, 0, 0.12);
      this.headG.rotation.set(-0.05, -0.15, 0.08);
      this.spine.rotation.z = 0.05;
      this.mouth.scale.set(1.4, 1.6, 1);
    } else if (id === 'takel') {
      const hop = Math.sin(t * Math.PI * 2 * 1.3), kick = Math.sin(t * Math.PI * 2 * 1.3 + 0.6);
      this.armL.rotation.set(2.75, 0.2, 0.35); this.elbowL.rotation.x = 1.9; this.handL.rotation.z = 1.3;
      this.armR.rotation.set(0.2, 0, -0.6 - Math.max(0, hop) * 0.4); this.elbowR.rotation.x = 0.4;
      this.hips.position.y = 0.92 + Math.max(0, hop) * 0.07;
      this.legL.rotation.x = Math.max(0, kick) * 0.9; this.kneeL.rotation.x = -Math.max(0, kick) * 0.5;
      this.legR.rotation.x = Math.max(0, -kick) * 0.9; this.kneeR.rotation.x = -Math.max(0, -kick) * 0.5;
      this.spine.rotation.x = 0.08; this.headG.rotation.set(-0.15, 0, hop * 0.1);
      this.mouth.scale.set(1.5, 2.2, 1);
    } else if (id === 'clap') {
      const c = Math.max(0, Math.sin(t * Math.PI * 2 * 0.9));
      this.armL.rotation.set(1.15, 0.8, 0.55 - c * 0.25); this.elbowL.rotation.x = 0.8;
      this.armR.rotation.set(1.15, -0.8, -0.55 + c * 0.25); this.elbowR.rotation.x = 0.8;
      this.headG.rotation.set(0.05, 0, Math.sin(t * 2) * 0.05);
      this.spine.rotation.x = 0.04;
    } else if (id === 'salute') {
      const k = Math.min(1, t * 4) * Math.min(1, (2.4 - t) * 3);
      this.armR.rotation.set(1.6 * k, -0.4 * k, -0.9 * k); this.elbowR.rotation.x = 0.15 + 2.1 * k;
      this.armL.rotation.set(0, 0, 0.08);
      this.spine.rotation.x = 0.05 * k;
      this.legL.rotation.z = 0.02; this.legR.rotation.z = -0.02;
      this.headG.rotation.x = -0.05 * k;
    }
  }
}
