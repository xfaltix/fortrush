import * as THREE from 'three';
import { makeWeaponModel, makeGlider } from './models.js';
import { SKINS } from './config.js';
import { BONES, JOINT, characterAssets } from './charmesh.js';

// Animiertes Skelett. Das Aussehen (Körper, Gesicht, Kleidung) kommt aus charmesh.js.
// Gelenke: hips > spine > head, shoulders > elbows > hands, hips > thighs > knees > feet.

// wo die Hände die Waffe greifen (Waffen-Koordinaten): [rechts, links]
const GRIP = {
  ar: [[0, -0.09, 0.1], [0, 0.015, -0.36]], scar: [[0, -0.1, 0.09], [0, -0.02, -0.4]], pump: [[0, -0.06, 0.08], [0, -0.04, -0.3]], smg: [[0, -0.08, 0.1], [0, -0.05, -0.24]],
  pistol: [[0, -0.06, 0.07], [-0.025, -0.09, 0.05]], knockback: [[0, -0.08, 0.05], [-0.025, -0.11, 0.03]], ak47: [[0, -0.07, 0.04], [0, 0, -0.42]], famas: [[0, -0.08, -0.07], [0, -0.02, -0.3]],
  sniper: [[0, -0.04, 0.16], [0, -0.05, -0.34]], zapotron: [[0, -0.04, 0.16], [0, -0.05, -0.34]], pickaxe: [[0, 0.06, 0], null],
};
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _T = new THREE.Vector3(), _M = new THREE.Matrix4();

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
    const A = characterAssets(this.skinIdx, s), jx = A.look.fem ? 0.245 : 0.27;
    const bone = (parent, x, y, z) => { const o = new THREE.Bone(); o.position.set(x, y, z); parent.add(o); return o; };
    this.hips = bone(this.body, 0, 0.92, 0);
    this.spine = this.torsoG = bone(this.hips, 0, 0.1, 0);
    this.headG = bone(this.spine, 0, 0.62, 0);
    this.lids = bone(this.headG, ...JOINT.lids);
    this.mouth = new THREE.Object3D();
    const arm = (sx) => { const sh = bone(this.spine, sx * jx, 0.5, 0), el = bone(sh, 0, -0.28, 0); return [sh, el, bone(el, 0, -0.25, 0)]; };
    const leg = (sx) => { const th = bone(this.hips, sx * 0.105, -0.02, 0), kn = bone(th, 0, -0.42, 0); return [th, kn, bone(kn, 0, -0.41, 0)]; };
    [this.armL, this.elbowL, this.handL] = arm(-1); [this.armR, this.elbowR, this.handR] = arm(1);
    [this.legL, this.kneeL, this.footL] = leg(-1); [this.legR, this.kneeR, this.footR] = leg(1);
    this.ponyB = bone(this.headG, ...JOINT.pony); this.capeB = bone(this.spine, 0, 0.5, 0.14);
    this.cape = A.look.back === 'cape' ? { rotation: { x: 0 } } : null; this.pony = A.look.hairStyle === 'braid' ? { rotation: { x: 0 } } : null;
    const by = { hips: this.hips, spine: this.spine, head: this.headG, armL: this.armL, elbowL: this.elbowL, handL: this.handL, armR: this.armR, elbowR: this.elbowR, handR: this.handR, legL: this.legL, kneeL: this.kneeL, footL: this.footL, legR: this.legR, kneeR: this.kneeR, footR: this.footR, lids: this.lids, pony: this.ponyB, cape: this.capeB };
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(BONES.map((n) => by[n]));
    // nah: voller Detailgrad, ab 22 m die vereinfachte Figur
    const lod = new THREE.LOD(), mk = (geo) => { const m = new THREE.SkinnedMesh(geo, A.material); m.bind(this.skeleton, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.9); m.castShadow = m.receiveShadow = true; return m; };
    lod.addLevel(mk(A.near), 0); lod.addLevel(mk(A.far), 22, 0.1); lod.addLevel(mk(A.tiny), 60, 0.1); this.body.add(lod);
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

  // Arm so beugen, dass die Handfläche den Punkt t (Wirbelsäulen-Koordinaten) erreicht; Ellbogen zeigt nach unten-außen
  reach(side, t) {
    const sh = side < 0 ? this.armL : this.armR, el = side < 0 ? this.elbowL : this.elbowR, A = 0.28, B = 0.305;
    _a.copy(t).sub(sh.position); const d = clamp(_a.length(), 0.12, A + B - 0.004); _a.normalize();
    const ca = clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    _b.set(side * 0.55, -1, 0.15); _b.addScaledVector(_a, -_b.dot(_a)).normalize();
    _b.multiplyScalar(sa * A).addScaledVector(_a, ca * A); // Ellbogen relativ zur Schulter
    _y.copy(_b).normalize().negate(); _x.copy(_a).multiplyScalar(d).sub(_b).normalize(); // Unterarm-Richtung
    const bend = Math.acos(clamp(-_x.dot(_y), -1, 1));
    _z.copy(_x).addScaledVector(_y, -_x.dot(_y)); if (_z.lengthSq() < 1e-8) _z.set(0, 0, -1); _z.normalize().negate(); _x.copy(_y).cross(_z);
    sh.quaternion.setFromRotationMatrix(_M.makeBasis(_x, _y, _z)); el.rotation.set(bend, 0, 0);
  }
  holdWeapon(reload) {
    const w = this.weapon, g = GRIP[this.weaponType]; if (!w || !g || !this.gunPivot.visible) return;
    this.gunPivot.updateMatrix(); w.updateMatrix(); _M.multiplyMatrices(this.gunPivot.matrix, w.matrix); const m = _M.clone();
    this.reach(1, _T.set(...g[0]).applyMatrix4(m));
    if (g[1]) { _T.set(...g[1]); if (reload) { const k = Math.sin(this.t * 9) * 0.5 + 0.5; _T.set(-0.03, -0.16 - k * 0.14, -0.1 + k * 0.1); } this.reach(-1, _T.applyMatrix4(m)); }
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
    this.armL.rotation.z = -0.1; this.armR.rotation.z = 0.1;
    this.elbowL.rotation.x = 0.15; this.elbowR.rotation.x = 0.15;
  }

  // st: {speed, air, phase, pitch, crouch, building, dive, reload, emote, idle}
  update(dt, st) {
    this.pose(dt, st);
    const em = this.emote && this.emote.id, out = (...j) => { for (const b of j) b.rotation.z = -b.rotation.z; };
    if (st.phase === 'sky' || st.phase === 'glide') out(this.armL, this.armR, this.elbowL, this.elbowR, this.legL, this.legR);
    else if (em === 'dance') out(this.armL, this.armR, this.legL, this.legR);
    else if (em === 'wave') out(this.armL, this.armR, this.elbowR);
    else if (em === 'takel') out(this.armR);
    else if (em === 'floss') { this.armL.rotation.z -= 0.7; this.armR.rotation.z += 0.7; this.legL.rotation.z -= 0.16; this.legR.rotation.z += 0.16; }
    if (!em && !st.unarmed && !st.building && !st.mantle && st.phase !== 'sky' && st.phase !== 'glide') this.holdWeapon(st.reload);
    // Umhang und Zopf schwingen vom Körper weg
    if (this.cape) this.capeB.rotation.x = -Math.min(1.1, this.cape.rotation.x * 0.8) + (st.crouch ? 0.2 : 0);
    if (this.pony) this.ponyB.rotation.x = -(this.pony.rotation.x - 0.5);
  }
  pose(dt, st) {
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
    this.lids.rotation.x = this.blink < 0.12 ? -0.62 * Math.sin((clamp(this.blink, 0, 0.12) / 0.12) * Math.PI) : 0;
    if (this.blink < 0) this.blink = 2 + Math.random() * 4;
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
      const A = (0.46 + 0.2 * Math.min(1, sp)) * Math.min(1, sp * 1.5) * (crouch ? 0.6 : 1);
      const tl = Math.sin(ph), tr = Math.sin(ph + Math.PI);
      this.legL.rotation.x = tl * A + crouch * 0.95;
      this.legR.rotation.x = tr * A + crouch * 0.95;
      this.kneeL.rotation.x = -(0.15 + Math.max(0, Math.cos(ph)) * 1.1 + Math.max(0, -tl) * 0.55) * Math.min(1, sp * 1.4) - crouch * 1.5;
      this.kneeR.rotation.x = -(0.15 + Math.max(0, Math.cos(ph + Math.PI)) * 1.1 + Math.max(0, -tr) * 0.55) * Math.min(1, sp * 1.4) - crouch * 1.5;
      this.footL.rotation.x = Math.max(0, -tl) * 0.4; this.footR.rotation.x = Math.max(0, -tr) * 0.4;
      this.hips.position.y = 0.92 - 0.025 * sp + Math.abs(Math.cos(ph)) * 0.05 * Math.min(1, sp) - crouch * 0.27;
      this.hips.rotation.y = Math.sin(ph) * 0.12 * Math.min(1, sp);
      this.spine.rotation.y = -Math.sin(ph) * 0.2 * Math.min(1, sp);
      this.spine.rotation.x = -0.12 * Math.min(1, sp) - crouch * 0.35;
      this.hips.rotation.z = Math.sin(ph) * 0.04 * Math.min(1, sp);
    } else {
      // idle stance, weight shifting
      const sway = Math.sin(this.t * 0.9) * 0.02;
      const ls = st.unarmed ? 1 : 0.6; this.legL.rotation.set(0.1 + crouch * 0.95, 0.3, -0.13 * ls); this.legR.rotation.set(-0.07 + crouch * 0.95, -0.34, 0.15 * ls);
      this.footL.rotation.z = 0.1 * ls; this.footR.rotation.z = -0.12 * ls;
      this.kneeL.rotation.x = -0.16 - crouch * 1.55; this.kneeR.rotation.x = -0.1 - crouch * 1.55;
      this.footL.rotation.x = crouch * 0.6; this.footR.rotation.x = crouch * 0.6;
      this.hips.position.y = 0.906 + breath * 0.004 - crouch * 0.27;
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
      const rl = 1 - aSp; this.armL.rotation.set(Math.sin(ph) * -0.7 * aSp - 0.06 * rl + breath * 0.02, 0.35 * rl, -0.24 * rl - 0.06); this.elbowL.rotation.set(0.2 + aSp * 0.6 + rl * 0.32, 0, 0.12 * rl);
      this.armR.rotation.set(Math.sin(ph) * 0.7 * aSp - 0.06 * rl - breath * 0.02, -0.35 * rl, 0.24 * rl + 0.06); this.elbowR.rotation.set(0.2 + aSp * 0.6 + rl * 0.32, 0, -0.12 * rl);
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
      this.gunPivot.rotation.set(0.35 - arc * 1.7, 0, 0);
      this.gunPivot.position.set(0.27, 0.3 + arc * 0.22, -0.4);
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
      const yaw = 0.5, pis = this.weaponType === 'pistol' || this.weaponType === 'knockback'; // Schulter zum Gegner gedreht, Waffe zeigt geradeaus
      this.gunPivot.rotation.order = 'YXZ'; this.gunPivot.rotation.set(pitch * 0.9 + rc * 0.12 - (st.reload ? 0.3 : 0), yaw + (st.reload ? 0.25 : 0), st.reload ? 0.25 : 0);
      this.gunPivot.position.set(pis ? 0.0 : 0.1, 0.44 + pitch * 0.12, (pis ? -0.46 : -0.3) + rc * 0.05);
      this.spine.rotation.y -= yaw;
      this.headG.rotation.y = yaw * 0.85;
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
