import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mulberry32, clamp, angDiff } from './util.js';
import { net, send, on } from './net.js';
import * as SFX from './audio.js';

const KINDS = {
  strawberry: { name: 'Strawberry Ghost', icon: '🍓', color: '#ff4f45', body: 0xff4f45, power: 'Heilt dich unter 35 HP' },
  pumpkin: { name: 'Pumpkin Ghost', icon: '🎃', color: '#ff8a1f', body: 0xff8a1f, power: 'Feuerexplosion: 25 Schaden' },
  cherry: { name: 'Cherry Ghost', icon: '🍒', color: '#e0245e', body: 0xd81e52, power: 'Nach Kill 15 s schneller' },
};
const PER_KIND = 2;
const WALK = 1.5;
const BERRY_HP = 10, BERRY_COUNT = 4, BERRY_CD = 20;
const FIRE_DMG = 25, FIRE_CD = 8, FIRE_RANGE = 22, FIRE_RADIUS = 3.5;
export const BOOST_TIME = 15;

const GREEN = 0x1f9e22, DARK_GREEN = 0x157016, BLACK = 0x141214, WHITE = 0xffffff;
const mats = new Map();
function mat(color) {
  if (!mats.has(color)) mats.set(color, new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.12) }));
  return mats.get(color);
}
function add(parent, geo, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, z); m.castShadow = true;
  parent.add(m);
  return m;
}
const ball = (parent, r, color, x, y, z, sz = 1) => { const m = add(parent, new THREE.SphereGeometry(r, 14, 10), color, x, y, z); m.scale.z = sz; return m; };
function starGeo(outer, inner, points = 6) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? inner : outer;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 });
  g.center();
  return g;
}

function makeGhost(kind) {
  const g = new THREE.Group();
  const K = KINDS[kind];
  add(g, new RoundedBoxGeometry(0.72, 0.9, 0.52, 4, 0.22), K.body, 0, 0.55, 0);
  const front = -0.265;
  for (const sx of [-1, 1]) {
    ball(g, 0.095, BLACK, sx * 0.19, 0.67, front, 0.4);
    ball(g, 0.033, WHITE, sx * 0.19 - 0.03, 0.705, front - 0.035, 0.5);
    ball(g, 0.015, WHITE, sx * 0.19 + 0.03, 0.645, front - 0.037, 0.5);
    ball(g, 0.085, K.body, sx * 0.4, 0.44, 0, 1);
    ball(g, 0.095, K.body, sx * 0.21, 0.11, -0.06, 1.2);
  }
  add(g, new THREE.BoxGeometry(0.11, 0.022, 0.02), BLACK, 0, 0.63, front - 0.005);
  const crest = add(g, starGeo(0.34, 0.14), GREEN, 0, 1.02, -0.09);
  crest.rotation.x = -Math.PI / 2 - 0.5;
  if (kind === 'strawberry') {
    const b = ball(g, 0.14, 0xff6a5c, 0, 0.32, front + 0.01, 0.3); b.scale.y = 1.1;
    add(g, starGeo(0.11, 0.045, 5), DARK_GREEN, 0, 0.46, front - 0.04);
    for (const sx of [-1, 1]) { const e = ball(g, 0.018, BLACK, sx * 0.045, 0.32, front - 0.035, 0.5); e.scale.y = 1.8; }
  } else if (kind === 'pumpkin') {
    for (const sx of [-1, 0, 1]) add(g, new THREE.BoxGeometry(0.025, 0.66, 0.54), 0xd8690c, sx * 0.3, 0.55, 0.01).scale.z = sx ? 0.82 : 0.9;
    const stem = add(g, new THREE.CylinderGeometry(0.045, 0.065, 0.2, 8), 0x6b4a22, 0, 1.13, 0);
    stem.rotation.z = 0.25;
    ball(g, 0.13, 0xff9d3a, 0, 0.32, front - 0.01, 0.35);
    add(g, new THREE.BoxGeometry(0.04, 0.06, 0.03), DARK_GREEN, 0, 0.46, front - 0.03);
    for (const sx of [-1, 1]) add(g, new THREE.ConeGeometry(0.025, 0.045, 3), BLACK, sx * 0.045, 0.34, front - 0.065);
  } else {
    const stem = add(g, new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6), DARK_GREEN, 0.06, 1.16, 0);
    stem.rotation.z = -0.5;
    for (const sx of [-1, 1]) {
      ball(g, 0.085, 0x9c0f38, sx * 0.085, 0.28, front - 0.02, 0.45);
      add(g, new THREE.BoxGeometry(0.018, 0.17, 0.02), DARK_GREEN, sx * 0.045, 0.4, front - 0.03).rotation.z = sx * 0.55;
    }
    add(g, starGeo(0.07, 0.03, 4), GREEN, 0, 0.48, front - 0.04);
  }
  g.scale.setScalar(0.95);
  return g;
}

export class Sprites {
  constructor(match) {
    this.m = match;
    this.world = match.world;
    this.root = new THREE.Group();
    match.root.add(this.root);
    this.list = [];
    this.fx = [];
    this.boostUntil = 0;
    this.cd = 0;
    this.berries = null;
    this.badge = null;
    this.badgeHtml = '';
    this.spawn();
    on('sprite', (d, peer) => {
      const s = this.list[d.i];
      if (!s) return;
      if (d.on) s.owner = peer;
      else if (s.owner === peer) s.owner = null;
    });
    on('spfx', (d) => this.playFx(d.k, new THREE.Vector3(...d.a), new THREE.Vector3(...d.b)));
  }

  walkable(a, b) {
    const W = this.world, p = new THREE.Vector3();
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)));
    for (let i = 0; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
      const y = W.heightAt(x, z);
      if (y < W.waterLevelAt(x, z) + 0.3) return false;
      p.set(x, y, z);
      W.collide(p, 0.6, 1.1);
      if (Math.hypot(p.x - x, p.z - z) > 0.05) return false;
    }
    return true;
  }

  makePath(r, poi) {
    for (let tries = 0; tries < 60; tries++) {
      const a = r() * Math.PI * 2, d = poi.r * (0.4 + r() * 1.2);
      const cx = poi.x + Math.cos(a) * d, cz = poi.z + Math.sin(a) * d;
      const pts = [];
      for (let k = 0; k < 4; k++) {
        const b = (k / 4) * Math.PI * 2 + r() * 0.8, q = 7 + r() * 10;
        pts.push({ x: cx + Math.cos(b) * q, z: cz + Math.sin(b) * q });
      }
      if (pts.every((p, k) => this.walkable(p, pts[(k + 1) % pts.length]))) return pts;
    }
    return null;
  }

  spawn() {
    const r = mulberry32(this.m.seed + 411);
    const pois = [...this.world.pois].map((p) => [r(), p]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    const kinds = Object.keys(KINDS);
    let next = 0;
    for (let i = 0; i < kinds.length * PER_KIND; i++) {
      let path = null;
      while (!path && next < pois.length) path = this.makePath(r, pois[next++]);
      if (!path) break;
      const lens = path.map((p, k) => Math.hypot(path[(k + 1) % path.length].x - p.x, path[(k + 1) % path.length].z - p.z));
      const kind = kinds[i % kinds.length];
      const mesh = makeGhost(kind);
      this.root.add(mesh);
      const s = { i, kind, mesh, path, lens, total: lens.reduce((a, b) => a + b, 0), phase: r() * 100, owner: null, pos: new THREE.Vector3(), yaw: 0 };
      this.pathPos(s, this.m.mt, s.pos);
      this.list.push(s);
    }
  }

  pathPos(s, mt, out) {
    let d = (mt * WALK + s.phase) % s.total, k = 0;
    if (d < 0) d += s.total;
    while (k < s.lens.length - 1 && d > s.lens[k]) d -= s.lens[k++];
    const a = s.path[k], b = s.path[(k + 1) % s.path.length], t = s.lens[k] ? d / s.lens[k] : 0;
    const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
    return out.set(x, this.world.heightAt(x, z), z);
  }

  get mine() { return this.list.find((s) => s.owner === this.m.selfId) || null; }
  get boosted() { return this.m.mt < this.boostUntil; }
  info(s) { return KINDS[s.kind]; }

  nearby(pos, range = 2.6) {
    let best = null, bd = range;
    for (const s of this.list) {
      if (s.owner) continue;
      const d = Math.hypot(s.pos.x - pos.x, s.pos.z - pos.z);
      if (d < bd && Math.abs(s.pos.y - pos.y) < 2.5) { bd = d; best = s; }
    }
    return best;
  }

  collect(s) {
    const old = this.mine;
    if (old) { old.owner = null; send('sprite', { i: old.i, on: 0 }); }
    s.owner = this.m.selfId;
    send('sprite', { i: s.i, on: 1 });
    this.cd = 1;
    this.berries = null;
    SFX.sfxPickup();
    this.m.hud.toast(`${KINDS[s.kind].icon} ${KINDS[s.kind].name}: ${KINDS[s.kind].power}`);
  }

  onKill() {
    const s = this.mine;
    if (!s || s.kind !== 'cherry') return;
    this.boostUntil = this.m.mt + BOOST_TIME;
    this.m.hud.toast(`🍒 Speed-Boost ${BOOST_TIME} s`);
  }

  launch(k, from, to, hit) {
    this.playFx(k, from, to, hit);
    send('spfx', { k, a: from.toArray(), b: to.toArray() });
  }

  playFx(k, from, to, hit) {
    const mesh = new THREE.Group();
    if (k === 'berry') {
      ball(mesh, 0.13, 0xff3a3a, 0, 0, 0);
      add(mesh, starGeo(0.1, 0.04, 5), GREEN, 0, 0.13, 0).rotation.x = -Math.PI / 2;
    } else if (k === 'fire') {
      mesh.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffa020 })));
    } else return;
    mesh.position.copy(from);
    this.root.add(mesh);
    this.fx.push({ k, mesh, from: from.clone(), to: to.clone(), t: 0, dur: k === 'berry' ? 0.55 : 0.45, hit });
  }

  explode(p, damage) {
    const m = this.m, l = m.local;
    m.burst(p, 0xff7a10, 22, 8, 0.6);
    m.burst(p, 0xffd040, 12, 5, 0.45);
    const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff8a20, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    flash.position.copy(p);
    this.root.add(flash);
    this.fx.push({ k: 'flash', mesh: flash, t: 0, dur: 0.35 });
    SFX.sfxBoom(p);
    if (!damage || !l.alive) return;
    const from = p.clone().setY(p.y + 0.3), dir = new THREE.Vector3();
    for (const e of m.ents.values()) {
      if (e === l || !e.alive || e.phase !== 'ground') continue;
      dir.set(e.pos.x, e.pos.y + 1, e.pos.z).sub(from);
      const d = dir.length();
      if (d > FIRE_RADIUS) continue;
      const wall = d > 0.5 && this.world.raycast(from, dir.clone().normalize(), d);
      if (wall && wall.t < d - 0.5) continue;
      const shielded = e.shield > 0;
      m.dealDamage(e, FIRE_DMG, l, 'pumpkin', false);
      m.stats.damage += FIRE_DMG;
      m.hud.damageNumber(e.pos.clone().setY(e.pos.y + 1.6), FIRE_DMG, false, shielded);
      m.hud.hitmarker(false);
    }
  }

  updatePowers(dt) {
    const m = this.m, l = m.local, s = this.mine;
    this.cd = Math.max(0, this.cd - dt);
    if (!s || !l.alive || l.phase !== 'ground' || m.over) { this.berries = null; return; }
    const hand = s.pos.clone(); hand.y += 0.9;
    if (s.kind === 'strawberry') {
      if (!this.berries && this.cd <= 0 && l.hp < 35) this.berries = { left: BERRY_COUNT, t: 0 };
      const q = this.berries;
      if (q) {
        q.t -= dt;
        if (q.t <= 0) {
          this.launch('berry', hand, l.pos.clone().setY(l.pos.y + 1.1), true);
          q.t = 0.35;
          if (--q.left <= 0) { this.berries = null; this.cd = BERRY_CD; }
        }
      }
    } else if (s.kind === 'pumpkin' && this.cd <= 0) {
      let best = null, bd = FIRE_RANGE;
      const dir = new THREE.Vector3();
      for (const e of m.ents.values()) {
        if (e === l || !e.alive || e.phase !== 'ground') continue;
        const d = e.pos.distanceTo(l.pos);
        if (d >= bd) continue;
        dir.set(e.pos.x, e.pos.y + 1, e.pos.z).sub(hand);
        const len = dir.length();
        const wall = this.world.raycast(hand, dir.normalize(), len);
        if (wall && wall.t < len - 0.6) continue;
        bd = d; best = e;
      }
      if (best) {
        this.launch('fire', hand, best.pos.clone().setY(best.pos.y + 0.6), true);
        this.cd = FIRE_CD;
      }
    }
  }

  updateFx(dt) {
    const l = this.m.local;
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      if (f.k === 'flash') { f.mesh.scale.setScalar(0.4 + k * FIRE_RADIUS); f.mesh.material.opacity = 0.8 * (1 - k); }
      else {
        if (f.k === 'berry' && f.hit && l.alive) f.to.set(l.pos.x, l.pos.y + 1.1, l.pos.z);
        f.mesh.position.lerpVectors(f.from, f.to, k);
        f.mesh.position.y += Math.sin(k * Math.PI) * 1.6;
        f.mesh.rotation.x += dt * 8;
      }
      if (k < 1) continue;
      this.fx.splice(i, 1);
      this.root.remove(f.mesh);
      if (f.k === 'fire') this.explode(f.to, f.hit);
      if (f.k === 'berry' && f.hit && l.alive) {
        l.hp = Math.min(100, l.hp + BERRY_HP);
        this.m.burst(f.to, 0xff6a7a, 6, 3, 0.4);
        SFX.sfxHeal();
      }
    }
  }

  update(dt, t) {
    const m = this.m, mt = m.mt, cam = m.camera.position;
    const goal = new THREE.Vector3();
    for (const s of this.list) {
      let o = s.owner ? m.ents.get(s.owner) : null;
      if (s.owner && (!o || !o.alive)) { s.owner = null; o = null; }
      if (o && o.phase !== 'bus') goal.set(o.pos.x + Math.sin(o.yaw) * 1.3 - Math.cos(o.yaw) * 1.1, o.pos.y, o.pos.z + Math.cos(o.yaw) * 1.3 + Math.sin(o.yaw) * 1.1);
      else this.pathPos(s, mt, goal);
      const dx = goal.x - s.pos.x, dz = goal.z - s.pos.z, d = Math.hypot(dx, dz);
      const step = (o ? Math.max(3, d * 4) : 5) * dt;
      if (d > 40 || d <= step) s.pos.set(goal.x, s.pos.y, goal.z);
      else { s.pos.x += dx / d * step; s.pos.z += dz / d * step; }
      const gy = o ? o.pos.y : this.world.groundAt(s.pos.x, s.pos.z, this.world.heightAt(s.pos.x, s.pos.z) + 0.5, 0.6);
      s.pos.y += (gy - s.pos.y) * (1 - Math.exp(-12 * dt));
      if (Math.abs(gy - s.pos.y) > 8) s.pos.y = gy;
      const moving = d > 0.02;
      const want = moving ? Math.atan2(-dx, -dz) : o ? o.yaw : s.yaw;
      s.yaw += angDiff(s.yaw, want) * clamp(dt * 8, 0, 1);
      s.mesh.visible = Math.hypot(s.pos.x - cam.x, s.pos.z - cam.z) < 160;
      s.mesh.position.set(s.pos.x, s.pos.y + (moving ? Math.abs(Math.sin(t * 7 + s.i)) * 0.14 : Math.sin(t * 2 + s.i) * 0.03 + 0.03), s.pos.z);
      s.mesh.rotation.set(0, s.yaw, moving ? Math.sin(t * 7 + s.i) * 0.1 : 0);
    }
    this.updatePowers(dt);
    this.updateFx(dt);
    this.updateBadge();
  }

  updateBadge() {
    if (!this.badge) {
      this.badge = document.createElement('div');
      this.badge.id = 'sprite-badge';
      this.m.hud.el.appendChild(this.badge);
    }
    const s = this.m.local.alive ? this.mine : null;
    let html = '';
    if (s) {
      const K = KINDS[s.kind];
      let state = 'Bereit';
      if (s.kind === 'cherry') state = this.boosted ? `Boost ${Math.ceil(this.boostUntil - this.m.mt)} s` : 'Wartet auf Kill';
      else if (this.cd > 0) state = `${Math.ceil(this.cd)} s`;
      html = `<i>${K.icon}</i><div><b style="color:${K.color}">${K.name}</b><span>${state}</span></div>`;
    } else if (this.m.local.alive && this.boosted) html = `<i>🍒</i><div><b style="color:${KINDS.cherry.color}">Speed-Boost</b><span>${Math.ceil(this.boostUntil - this.m.mt)} s</span></div>`;
    if (html === this.badgeHtml) return;
    this.badgeHtml = html;
    this.badge.innerHTML = html;
    this.badge.classList.toggle('on', !!html);
  }

  drawMap(c, toS, r) {
    for (const s of this.list) {
      if (s.owner) continue;
      const [x, y] = toS(s.pos.x, s.pos.z);
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = KINDS[s.kind].color; c.fill();
      c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke();
    }
  }

  dispose() {
    on('sprite', null); on('spfx', null);
    this.badge?.remove();
    this.m.root.remove(this.root);
  }
}
