import * as THREE from 'three';
import { makeWeaponModel, makeItemModel, makeGlider } from './models.js';
import { SKINS, WEAPONS, CONSUMABLES } from './config.js';
import { BONES, JOINT, characterAssets } from './charmesh.js';
import { DANCES, poseDance } from './dances.js';

// Animiertes Skelett. Das Aussehen (Körper, Gesicht, Kleidung) kommt aus charmesh.js.
// Gelenke: hips > spine > head, shoulders > elbows > hands, hips > thighs > knees > feet.

// wo die Hände die Waffe greifen (Waffen-Koordinaten): [rechts, links]
const GRIP = {
  ar: [[0, -0.09, 0.1], [0, 0.015, -0.36]], scar: [[0, -0.1, 0.09], [0, -0.02, -0.4]], pump: [[0, -0.06, 0.08], [0, -0.04, -0.3]], smg: [[0, -0.08, 0.1], [0, -0.05, -0.24]],
  pistol: [[0, -0.06, 0.07], [-0.025, -0.09, 0.05]], knockback: [[0, -0.08, 0.05], [-0.025, -0.11, 0.03]], ak47: [[0, -0.07, 0.04], [0, 0, -0.42]], famas: [[0, -0.08, -0.07], [0, -0.02, -0.3]],
  sniper: [[0, -0.04, 0.16], [0, -0.05, -0.34]], zapotron: [[0, -0.04, 0.16], [0, -0.05, -0.34]], pickaxe: [[0, 0.02, 0], [0, 0.26, 0]], tac: [[0, -0.09, 0.1], [0, -0.03, -0.34]],
  bandage: [[0.1, 0.1, 0.04], [-0.1, 0.1, 0.04]], medkit: [[0.24, 0.2, 0.02], [-0.24, 0.2, 0.02]], minishield: [[0.05, 0.12, 0.09], null], shield: [[0.07, 0.17, 0.13], null],
};
// Magazin bzw. Ladeöffnung, zu der die linke Hand beim Nachladen greift
const MAG = { ar: [0, -0.2, -0.1], scar: [0, -0.24, -0.2], smg: [0, -0.22, -0.07], pistol: [0, -0.16, 0.08], knockback: [0, 0.05, -0.3], ak47: [0, -0.2, -0.28], famas: [0, -0.16, 0.18], sniper: [0, -0.1, -0.07], zapotron: [0, -0.1, -0.07], pump: [0, -0.04, -0.06], tac: [0, -0.04, -0.1] };
const _w = new THREE.Vector3(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion();
const step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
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
  ...DANCES, // aus Battle Pass und Shop (Reihenfolge nicht ändern: die Nummer wird im Netz übertragen)
];

export class Avatar {
  constructor(skinIdx = 0) {
    const s = SKINS[skinIdx % SKINS.length];
    this.skin = s;
    this.skinIdx = skinIdx % SKINS.length;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const A = characterAssets(this.skinIdx, s), jx = A.jx ?? (A.look.fem ? 0.245 : 0.27);
    const bone = (parent, x, y, z) => { const o = new THREE.Bone(); o.position.set(x, y, z); parent.add(o); return o; };
    this.hips = bone(this.body, 0, 0.92, 0);
    this.spine = this.torsoG = bone(this.hips, 0, 0.1, 0);
    this.headG = bone(this.spine, 0, 0.62, 0);
    this.lids = bone(this.headG, ...(A.lids ?? JOINT.lids)); this.lidK = A.lids ? 0.55 : 1; this.az = A.jx ? 0.42 : 1; // echte Körper halten die Arme näher am Körper
    this.mouth = new THREE.Object3D();
    const arm = (sx) => { const sh = bone(this.spine, sx * jx, A.jy ?? 0.5, 0), el = bone(sh, 0, -0.28, 0); return [sh, el, bone(el, 0, -0.25, 0)]; };
    const leg = (sx) => { const th = bone(this.hips, sx * 0.105, -0.02, 0), kn = bone(th, 0, -0.42, 0); return [th, kn, bone(kn, 0, -0.41, 0)]; };
    [this.armL, this.elbowL, this.handL] = arm(-1); [this.armR, this.elbowR, this.handR] = arm(1);
    [this.legL, this.kneeL, this.footL] = leg(-1); [this.legR, this.kneeR, this.footR] = leg(1);
    this.ponyB = bone(this.headG, ...JOINT.pony); this.capeB = bone(this.spine, 0, 0.5, 0.14);
    this.cape = A.look.back === 'cape' ? { rotation: { x: 0 } } : null; this.pony = A.look.hairStyle === 'braid' ? { rotation: { x: 0 } } : null;
    const by = { hips: this.hips, spine: this.spine, head: this.headG, armL: this.armL, elbowL: this.elbowL, handL: this.handL, armR: this.armR, elbowR: this.elbowR, handR: this.handR, legL: this.legL, kneeL: this.kneeL, footL: this.footL, legR: this.legR, kneeR: this.kneeR, footR: this.footR, lids: this.lids, pony: this.ponyB, cape: this.capeB };
    this.ownHat = !!A.look.ownHat; // trägt schon Hut oder Krone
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
    // weiche Übergänge: gemerkte Drehung pro Gelenk
    this.joints = [this.hips, this.spine, this.headG, this.legL, this.legR, this.kneeL, this.kneeR, this.footL, this.footR, this.body];
    this.arms = [this.armL, this.elbowL, this.handL, this.armR, this.elbowR, this.handR];
    this.sm = new Map(); for (const j of [...this.joints, ...this.arms, this.gunPivot]) this.sm.set(j, new THREE.Quaternion());
    this.smHip = new THREE.Vector3(0, 0.92, 0); this.smBody = new THREE.Vector3(); this.smGun = new THREE.Vector3(); this.fresh = true;
    this.lastPos = new THREE.Vector3(); this.mvF = 0; this.mvR = 0; this.vy = 0; this.hipYaw = 0;
    this.equipT = 0; this.fireT = 9; this.ikR = 0; this.ikL = 0; this.low = 0; this.reT = 0; this.useT = 0;
    this.blink = 2 + Math.random() * 3;
  }

  setWeapon(type, rarity) {
    const key = type + ':' + rarity;
    if (this.weaponKey === key) return;
    this.weaponKey = key;
    if (this.weapon) this.gunPivot.remove(this.weapon);
    this.weapon = null;
    if (!type) return;
    this.rarity = rarity; this.equipT = 1; this.reT = 0;
    this.item = !!CONSUMABLES[type];
    if (this.item) { this.weapon = makeItemModel({ kind: 'consumable', type, rarity: 0 }); this.weapon.scale.setScalar(type === 'medkit' ? 0.62 : type === 'bandage' ? 0.8 : 0.68); }
    else this.weapon = makeWeaponModel(type, rarity);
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
  // Hände an die Waffe legen. Nachladen: Magazin raus, Griff an den Gürtel, neues rein, zurück an den Vorderschaft
  holdWeapon(dt, st) {
    const w = this.weapon, g = GRIP[this.weaponType], on = !!(w && g && this.gunPivot.visible);
    const k = Math.min(1, dt * 11);
    const wantL = on && !!g[1] && !(this.weaponType === 'pickaxe' && !(this.swing > 0.05));
    this.ikR = on ? Math.min(1, this.ikR + k) : 0; this.ikL = wantL ? Math.min(1, this.ikL + k) : Math.max(0, this.ikL - k);
    if (!on) return;
    this.gunPivot.updateMatrix(); w.updateMatrix(); const m = _m2.multiplyMatrices(this.gunPivot.matrix, w.matrix);
    _w.set(...g[0]);
    const ty = this.weaponType, since = this.fireT;
    if ((ty === 'sniper' || ty === 'zapotron') && !st.reload) { // Repetieren: Hand zum Verschluss, zurückziehen, vorschieben
      const c = step(0.18, 0.32, since) * (1 - step(0.75, 0.9, since)), pull = step(0.32, 0.46, since) * (1 - step(0.5, 0.64, since));
      _w.lerp(_x.set(0.12, 0.07, 0.1 + pull * 0.12), c);
    }
    this.armTo(1, _T.copy(_w).applyMatrix4(m), this.ikR);
    if (!g[1] || this.ikL <= 0) return;
    _w.set(...g[1]);
    if (ty === 'pump' && !st.reload) _w.z += 0.13 * step(0.2, 0.32, since) * (1 - step(0.36, 0.5, since)); // Vorderschaft durchziehen
    if (ty === 'bandage' && st.use) { _w.x = -0.02 + Math.sin(this.t * 7) * 0.1; _w.y = 0.12 + Math.cos(this.t * 7) * 0.1; }
    _T.copy(_w).applyMatrix4(m);
    if (st.reload && MAG[ty]) {
      const W = WEAPONS[ty], per = W.type === 'Shotgun', tot = W.reload[Math.min(this.rarity, W.reload.length - 1)], p = per ? (this.reT / (tot / W.mag)) % 1 : Math.min(1, this.reT / tot);
      const mag = new THREE.Vector3(...MAG[ty]).applyMatrix4(m), belt = new THREE.Vector3(-0.17, 0.02, -0.17);
      if (per) _T.copy(belt).lerp(mag, step(0.12, 0.5, p) * (1 - step(0.68, 1, p)));
      else {
        _T.lerp(mag, step(0, 0.14, p));
        _T.lerp(belt, step(0.2, 0.36, p) * (1 - step(0.46, 0.64, p)));
        if (p > 0.64) _T.y += 0.035 * Math.sin(step(0.64, 0.76, p) * Math.PI); // Magazin einschlagen
        if (p > 0.8) { const grip = new THREE.Vector3(...g[1]).applyMatrix4(m); _T.lerp(grip, step(0.8, 0.95, p)); }
      }
    }
    this.armTo(-1, _T, this.ikL);
  }
  // Arm per IK setzen und mit der freien Pose mischen; das Ergebnis wird gemerkt, damit das Loslassen weich ist
  armTo(side, t, k) {
    const sh = side < 0 ? this.armL : this.armR, el = side < 0 ? this.elbowL : this.elbowR;
    const a = sh.quaternion.clone(), b = el.quaternion.clone();
    this.reach(side, t);
    if (k < 1) { const e = k * k * (3 - 2 * k); sh.quaternion.copy(a.slerp(sh.quaternion, e)); el.quaternion.copy(b.slerp(el.quaternion, e)); }
    this.sm.get(sh).copy(sh.quaternion); this.sm.get(el).copy(el.quaternion);
  }

  // Bewegungsrichtung aus der tatsächlichen Position (gilt so auch für Mitspieler und Bots)
  motion(dt, st) {
    const p = this.root.position;
    if (dt <= 0) return;
    const dx = p.x - this.lastPos.x, dy = p.y - this.lastPos.y, dz = p.z - this.lastPos.z, jump = this.fresh || dx * dx + dz * dz > 9;
    this.lastPos.copy(p);
    let f = 0, r = 0, v = 0;
    if (!jump) { const y = this.root.rotation.y, sn = Math.sin(y), cs = Math.cos(y); f = (-dx * sn - dz * cs) / dt; r = (dx * cs - dz * sn) / dt; v = dy / dt; }
    const k = 1 - Math.exp(-12 * dt); this.mvF += (f - this.mvF) * k; this.mvR += (r - this.mvR) * k; this.vy += (v - this.vy) * (1 - Math.exp(-16 * dt));
    const sp = Math.hypot(this.mvF, this.mvR);
    this.dirF = sp > 0.6 ? this.mvF / sp : 1; this.dirR = sp > 0.6 ? this.mvR / sp : 0;
    this.back = this.dirF < -0.3;
    let want = sp > 0.6 && st.phase === 'ground' ? Math.atan2(-this.dirR, this.dirF) : 0;
    if (this.back) want -= Math.sign(want || 1) * Math.PI;
    this.hipYaw += (clamp(want, -1.15, 1.15) * 0.85 - this.hipYaw) * (1 - Math.exp(-10 * dt));
  }

  smooth(dt, st) {
    const f = this.fresh || dt > 0.25, run = st.speed > 2;
    const kB = f ? 1 : 1 - Math.exp(-(run ? 26 : 15) * dt), kA = f ? 1 : 1 - Math.exp(-17 * dt), kG = f ? 1 : 1 - Math.exp(-22 * dt);
    for (const j of this.joints) { const q = this.sm.get(j); q.slerp(j.quaternion, kB); j.quaternion.copy(q); }
    for (const j of this.arms) { const q = this.sm.get(j); q.slerp(j.quaternion, kA); j.quaternion.copy(q); }
    this.smHip.lerp(this.hips.position, kB); this.hips.position.copy(this.smHip);
    this.smBody.lerp(this.body.position, kB); this.body.position.copy(this.smBody);
    const g = this.gunPivot, q = this.sm.get(g); _q.copy(g.quaternion);
    q.slerp(_q, kG); g.quaternion.copy(q); this.smGun.lerp(g.position, kG); g.position.copy(this.smGun);
    this.fresh = false;
  }

  // Ausscheiden: k läuft von 0 bis 1
  die(dt, k) {
    this.rest(); this.gunPivot.visible = false; this.glider.visible = false;
    const a = step(0, 0.35, k), b = step(0.2, 0.75, k), e = step(0.78, 1, k);
    this.legL.rotation.set(0.9 * a, 0, -0.12); this.legR.rotation.set(0.6 * a, 0, 0.12); this.kneeL.rotation.x = -1.7 * a + 0.5 * b; this.kneeR.rotation.x = -1.4 * a + 0.5 * b;
    this.hips.position.y = 0.92 - 0.3 * a - 0.27 * b; this.spine.rotation.x = -0.35 * a + 0.5 * b; this.headG.rotation.x = -0.5 * a + 0.7 * b;
    this.armL.rotation.set(0.3 + b * 0.5, 0, -0.3 - b * 0.9); this.armR.rotation.set(0.3 + b * 0.3, 0, 0.3 + b * 1.0);
    this.body.rotation.x = 1.25 * b; this.body.position.y = 0.1 * b;
    this.smooth(dt, { speed: 0 });
    this.body.scale.set(1 - e * 0.96, 1 - e * 0.96, 1 - e * 0.96);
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
    if (this.recoil >= 1) this.fireT = 0; else this.fireT += dt;
    this.motion(dt, st);
    this.reT = st.reload ? this.reT + dt : 0; this.useT = st.use ? Math.min(1, this.useT + dt * 5) : Math.max(0, this.useT - dt * 5);
    this.equipT = Math.max(0, this.equipT - dt * 4);
    this.pose(dt, st);
    const em = this.emote && this.emote.id, out = (...j) => { for (const b of j) b.rotation.z = -b.rotation.z; };
    if (st.phase === 'sky' || st.phase === 'glide') out(this.armL, this.armR, this.elbowL, this.elbowR, this.legL, this.legR);
    else if (em === 'dance') out(this.armL, this.armR, this.legL, this.legR);
    else if (em === 'wave') out(this.armL, this.armR, this.elbowR);
    else if (em === 'takel') out(this.armR);
    else if (em === 'floss') { this.armL.rotation.z -= 0.7; this.armR.rotation.z += 0.7; this.legL.rotation.z -= 0.16; this.legR.rotation.z += 0.16; }
    const hold = !em && !st.downed && !st.revive && !st.unarmed && !st.building && !st.mantle && st.phase !== 'sky' && st.phase !== 'glide';
    this.smooth(dt, st);
    if (hold && !this.item && this.weaponType !== 'pickaxe') { const r = this.recoil; this.gunPivot.position.z += r * 0.055; this.gunPivot.rotateX(r * 0.1); } // Rückstoß ungeglättet = knackig
    if (hold) this.holdWeapon(dt, st); else { this.ikL = this.ikR = 0; }
    // Umhang und Zopf schwingen vom Körper weg
    if (this.cape) this.capeB.rotation.x = -Math.min(1.1, this.cape.rotation.x * 0.8) + (st.crouch ? 0.2 : 0);
    if (this.pony) this.ponyB.rotation.x = -(this.pony.rotation.x - 0.5);
  }
  pose(dt, st) {
    this.t += dt;
    const sp = clamp(st.speed / 7, 0, 1.3);
    this.ph += dt * (4 + st.speed * 1.15) * (this.back && st.speed > 0.5 ? -1 : 1);
    const ph = this.ph;
    this.glider.visible = st.phase === 'glide';
    this.recoil = Math.max(0, this.recoil - dt * 8);
    this.swing = Math.max(0, this.swing - dt * 2.3);
    this.land = Math.max(0, this.land - dt * 3.5);
    if (this.wasAir && !st.air && st.phase === 'ground') this.land = 1;
    this.wasAir = !!st.air || st.phase === 'glide';
    // blink
    this.blink -= dt;
    this.lids.rotation.x = this.blink < 0.12 ? -0.62 * this.lidK * Math.sin((clamp(this.blink, 0, 0.12) / 0.12) * Math.PI) : 0;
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

    if (st.downed) { this.emote = null; this.poseDowned(dt, st); return; }
    if (st.revive) {
      // neben dem Partner knien, beide Hände arbeiten
      const w = Math.sin(this.t * 5.5), w2 = Math.sin(this.t * 5.5 + 1.8);
      this.hips.position.y = 0.5; this.hips.rotation.x = -0.12;
      this.legL.rotation.set(1.45, 0, -0.16); this.kneeL.rotation.x = -1.5; this.footL.rotation.x = 0.1;
      this.legR.rotation.set(0.05, 0, 0.14); this.kneeR.rotation.x = -1.5; this.footR.rotation.x = -0.6;
      this.spine.rotation.x = -0.6 + w * 0.03; this.headG.rotation.x = -0.1;
      this.armL.rotation.set(1.15 + w * 0.16, 0, 0.12); this.elbowL.rotation.x = 0.45 - w * 0.2;
      this.armR.rotation.set(1.15 + w2 * 0.16, 0, -0.12); this.elbowR.rotation.x = 0.45 - w2 * 0.2;
      this.gunPivot.visible = false;
      return;
    }

    // ---- emotes (ground only, standing still) ----
    if (this.emote && (st.speed > 0.8 || st.air || st.building)) this.emote = null;
    if (this.emote) {
      this.emoteT += dt;
      this.gunPivot.visible = false;
      if (!this.emote.loop && this.emoteT > this.emote.dur && this.emote.id !== 'dance' && this.emote.id !== 'floss') { this.emote = null; }
      else { this.poseEmote(this.emote.id, this.emoteT); return; }
    }

    this.gunPivot.visible = !st.building;
    const crouch = st.crouch ? 1 : 0;
    const land = ease(this.land);
    // ---- legs ----
    if (st.air) {
      const up = step(-3, 5, this.vy), dn = 1 - up, fw = Math.min(1, sp), fl = Math.sin(this.t * 9) * 0.05 * dn;
      this.legL.rotation.x = 0.95 * up + (0.45 + fl) * dn; this.kneeL.rotation.x = -1.35 * up - 0.65 * dn;
      this.legR.rotation.x = -0.35 * fw * up + (0.1 - fl) * dn; this.kneeR.rotation.x = -0.55 * up - 0.4 * dn;
      this.legL.rotation.z = -0.08 * dn; this.legR.rotation.z = 0.1 * dn;
      this.footL.rotation.x = -0.15 * up + 0.25 * dn; this.footR.rotation.x = -0.5 * up + 0.2 * dn;
      this.spine.rotation.x = -0.16 * up + 0.04 * dn;
      this.hips.rotation.y = this.hipYaw * 0.7; this.spine.rotation.y = -this.hipYaw * 0.7;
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
      // Hüfte dreht in Laufrichtung (seitwärts / schräg / rückwärts), Oberkörper bleibt auf dem Ziel
      const dF = this.dirF ?? 1, dR = this.dirR ?? 0, w1 = Math.min(1, sp);
      this.hips.rotation.order = 'YXZ'; this.hips.rotation.y += this.hipYaw; this.spine.rotation.order = 'YXZ'; this.spine.rotation.y -= this.hipYaw;
      this.spine.rotation.x += 0.12 * w1 * (1 - clamp(dF, -0.4, 1)); this.spine.rotation.z -= dR * 0.07 * w1;
      if (crouch) { this.footL.rotation.x += 0.4; this.footR.rotation.x += 0.4; }
    } else {
      // idle stance, weight shifting
      const sway = Math.sin(this.t * 0.9) * 0.02;
      const ls = (st.unarmed ? 1 : 0.6) * (this.az < 1 ? 0.62 : 1); this.legL.rotation.set(0.1 + crouch * 0.95, 0.3, -0.13 * ls); this.legR.rotation.set(-0.07 + crouch * 0.95, -0.34, 0.15 * ls);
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
      const rl = 1 - aSp; this.armL.rotation.set(Math.sin(ph) * -0.7 * aSp - 0.06 * rl + breath * 0.02, 0.35 * rl, (-0.24 * rl - 0.06) * this.az); this.elbowL.rotation.set(0.2 + aSp * 0.6 + rl * 0.32, 0, 0.12 * rl);
      this.armR.rotation.set(Math.sin(ph) * 0.7 * aSp - 0.06 * rl - breath * 0.02, -0.35 * rl, (0.24 * rl + 0.06) * this.az); this.elbowR.rotation.set(0.2 + aSp * 0.6 + rl * 0.32, 0, -0.12 * rl);
      this.gunPivot.visible = false;
    } else if (st.building) {
      this.armR.rotation.set(1.1 + pitch * 0.6, 0, -0.15); this.elbowR.rotation.x = 0.5;
      this.armL.rotation.set(0.25 + Math.sin(ph) * 0.45 * aSp, 0, 0.15); this.elbowL.rotation.x = 0.35;
      this.gunPivot.visible = false;
    } else if (isPick) {
      const q = this.swing > 0 ? 1 - this.swing : 1; // Ausholen - Schlag - Zurück
      const wind = step(0, 0.16, q) * (1 - step(0.16, 0.36, q)), hit = step(0.16, 0.36, q) * (1 - step(0.5, 1, q));
      this.armR.rotation.set(0.6, 0, 0.1); this.elbowR.rotation.x = 0.6;
      this.armL.rotation.set(0.15 + Math.sin(ph) * -0.6 * aSp, 0, -0.14); this.elbowL.rotation.x = 0.35 + aSp * 0.6;
      const bob = Math.sin(ph * 2) * 0.015 * aSp;
      this.gunPivot.rotation.order = 'YXZ'; this.gunPivot.rotation.set(0.35 + wind * 1.0 - hit * 1.5 + pitch * 0.3 * hit, (wind - hit * 0.6) * -0.35, 0.12 * aSp + wind * -0.3);
      this.gunPivot.position.set(0.27 - (wind + hit) * 0.14, 0.26 + wind * 0.28 - hit * 0.02 + bob, -0.38 - hit * 0.1 + wind * 0.08);
      this.spine.rotation.y += wind * -0.45 + hit * 0.5; this.spine.rotation.x += wind * 0.12 - hit * 0.3; this.hips.rotation.y += wind * -0.12 + hit * 0.15;
    } else if (this.item) {
      // Heilitem in der Hand: Trank trinken, Verband wickeln, Koffer öffnen
      const u = ease(this.useT), drink = this.weaponType === 'shield' || this.weaponType === 'minishield', two = !drink;
      this.armR.rotation.set(0.7, 0, 0.1); this.elbowR.rotation.x = 0.9;
      this.armL.rotation.set(0.1 + Math.sin(ph) * -0.5 * aSp, 0, -0.14); this.elbowL.rotation.x = 0.35 + aSp * 0.5;
      const gulp = Math.sin(this.t * 8) * 0.05 * u;
      this.gunPivot.rotation.order = 'YXZ';
      if (two) { this.gunPivot.position.set(0, 0.1 + u * 0.06 + Math.sin(this.t * 5) * 0.012 * u, -0.36); this.gunPivot.rotation.set(0.1 + u * 0.15, 0, 0); this.headG.rotation.x = 0; }
      else { this.gunPivot.position.set(0.2 - u * 0.17, 0.2 + u * (this.weaponType === 'shield' ? 0.42 : 0.44), -0.34 + u * 0.02); this.gunPivot.rotation.set(u * 1.25 + gulp, 0, 0); }
      this.spine.rotation.x += two ? -0.08 * u : 0.08 * u;
    } else {
      // two-handed weapon hold, aims with pitch
      const aim = 1.35 + pitch * 0.9;
      const rc = this.recoil;
      this.armR.rotation.set(aim - 0.25 + rc * 0.25, -0.15, -0.05); this.elbowR.rotation.x = 0.55;
      this.armL.rotation.set(aim + rc * 0.25, 0.45, 0.35); this.elbowL.rotation.x = 0.35;
      // beim Sprinten Waffe schräg tragen, beim Zielen/Schießen sofort hoch
      const lowT = sp > 0.6 && (this.dirF ?? 1) > 0.2 && !st.aim && this.fireT > 1 && !st.reload && !st.slide ? 1 : 0; this.low += (lowT - this.low) * (1 - Math.exp(-(lowT ? 6 : 16) * dt));
      const yaw = 0.5, pis = this.weaponType === 'pistol' || this.weaponType === 'knockback'; // Schulter zum Gegner gedreht, Waffe zeigt geradeaus
      this.gunPivot.rotation.order = 'YXZ'; const lo = this.low, re = st.reload ? step(0, 0.18, this.reT) : 0, bx = Math.sin(ph) * 0.014 * aSp, by = Math.sin(ph * 2) * 0.012 * aSp;
      this.gunPivot.rotation.set(pitch * 0.9 * (1 - lo * 0.6) + re * 0.22 - lo * 0.38, yaw + re * 0.2 + lo * 0.5, re * 0.42 + lo * 0.12);
      this.gunPivot.position.set((pis ? 0.0 : 0.1) + bx + lo * 0.03, 0.44 + pitch * 0.12 - re * 0.05 - lo * 0.12 + by, (pis ? -0.46 : -0.3) + re * 0.04 + lo * 0.03);
      this.spine.rotation.x += rc * 0.03;
      this.spine.rotation.y -= yaw;
      this.headG.rotation.y = yaw * 0.85;
    }
    if (this.equipT > 0 && !st.building) { const e = this.equipT * this.equipT; this.gunPivot.position.y -= e * 0.3; this.gunPivot.rotation.x -= e * 0.9; }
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
    this.headG.rotation.x = pitch * 0.55 - clamp(this.spine.rotation.x, -0.5, 0.3) * 0.7 + (st.slide ? -0.35 : 0) + (this.item ? ease(this.useT) * (this.weaponType === 'shield' || this.weaponType === 'minishield' ? 0.3 : -0.35) : 0);
    if (st.idle) this.headG.rotation.y = Math.sin(this.t * 0.5) * 0.18;
    if (this.flash > 0) this.flash -= dt;
  }

  // am Boden: auf allen vieren krabbeln
  poseDowned(dt, st) {
    const mv = clamp(st.speed / 1.5, 0, 1), b = Math.sin(this.t * 2.6) * 0.02;
    this.crawl = (this.crawl || 0) + dt * (2 + st.speed * 3.4) * mv;
    const s = Math.sin(this.crawl) * mv, c = Math.cos(this.crawl) * mv, T = 1.3;
    this.body.position.z = 0.28;
    this.hips.position.y = 0.47 + Math.abs(c) * 0.015; this.hips.rotation.set(-T, s * 0.1, 0);
    this.spine.rotation.set(0.05 + b, 0, -s * 0.12);
    this.legL.rotation.set(T + 0.05 + s * 0.42, 0, -0.1); this.legR.rotation.set(T + 0.05 - s * 0.42, 0, 0.1);
    this.kneeL.rotation.x = -1.5 - Math.max(0, c) * 0.25; this.kneeR.rotation.x = -1.5 - Math.max(0, -c) * 0.25;
    this.footL.rotation.x = -0.75; this.footR.rotation.x = -0.75;
    this.armL.rotation.set(T + 0.1 - s * 0.36, 0, -0.12); this.armR.rotation.set(T + 0.1 + s * 0.36, 0, 0.12);
    this.elbowL.rotation.x = 0.12 + Math.max(0, -c) * 0.5; this.elbowR.rotation.x = 0.12 + Math.max(0, c) * 0.5;
    this.headG.rotation.x = 0.75 + (st.pitch || 0) * 0.3 + b * 2;
    this.gunPivot.visible = false;
    if (this.cape) this.cape.rotation.x = 0.1;
  }

  poseEmote(id, t) {
    const b = this.body;
    if (this.emote?.loop) { poseDance(this, id, t); return; }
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
