import * as THREE from 'three';
import { trackChest, trackElimination, trackLocation } from './challenges.js';
import { WEAPONS, CONSUMABLES, RARITY, LOOT_WEAPONS, RARITY_WEIGHT, MAT_HP, HALF, BUS_HEIGHT, GRAVITY, BOT_NAMES, SKINS, TILE, WALL_H, MAP_SIZE } from './config.js';
import { mulberry32, clamp, lerp, angDiff, raySphere, rayCylinder } from './util.js';
import { Avatar, EMOTES } from './character.js';
import { makeItemModel, makeChestModel, makeBus } from './models.js';
import { Storm } from './storm.js';
import { Sprites } from './sprites.js';
import { BuildSystem } from './building.js';
import { input, unlock } from './input.js';
import { settings, K as KB } from './settings.js';
import { net, send, on } from './net.js';
import * as SFX from './audio.js';
import { DuoMixin, DOWN, MODES } from './duo.js';
import { RebirthMixin } from './rebirth.js';
import { Pings } from './pings.js';

const PR = 0.4, PH = 1.8;
const DIE_T = 0.95; // Dauer der Ausscheide-Animation
const WCODES = ['pickaxe', 'ar', 'scar', 'pump', 'smg', 'pistol', 'sniper', 'zapotron', 'knockback', 'ak47', 'famas', 'tac', 'bandage', 'medkit', 'minishield', 'shield'];
const PHASES = ['bus', 'sky', 'glide', 'ground', 'dead'];
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _dir = new THREE.Vector3();

function killVerb(w) {
  if (w === 'pump' || w === 'tac') return 'shotgunned';
  if (w === 'sniper' || w === 'zapotron') return 'sniped';
  if (w === 'smg') return 'lit up';
  if (w === 'knockback') return 'blasted';
  if (w === 'pumpkin') return 'roasted';
  if (w === 'pickaxe') return 'pickaxed';
  if (w === 'storm') return 'storm';
  if (w === 'fall') return 'fall';
  return 'eliminated';
}

function rollWeapon(rand, minR = 0, bonus = 0) {
  const total = LOOT_WEAPONS.reduce((a, w) => a + w[3], 0);
  let r = rand() * total, pick = LOOT_WEAPONS[0];
  for (const w of LOOT_WEAPONS) { r -= w[3]; if (r <= 0) { pick = w; break; } }
  const [type, lo, hi] = pick;
  let rar = lo, rr = rand() * RARITY_WEIGHT.slice(lo, hi + 1).reduce((a, w) => a + w, 0);
  while (rar < hi && (rr -= RARITY_WEIGHT[rar]) > 0) rar++;
  if (rand() < bonus && rar < 3) rar = Math.min(hi, rar + 1);
  rar = Math.max(rar, Math.min(hi, minR));
  return { kind: 'weapon', type, rarity: rar, qty: 1, mag: WEAPONS[type].mag };
}
function ammoFor(type) { return WEAPONS[type].ammo; }
function rollConsumable(rand) {
  const r = rand();
  const type = r < 0.38 ? 'bandage' : r < 0.6 ? 'minishield' : r < 0.82 ? 'shield' : 'medkit';
  return { kind: 'consumable', type, rarity: CONSUMABLES[type].rarity, qty: CONSUMABLES[type].give };
}
const AMMO_GIVE = { light: 30, medium: 30, heavy: 6, shells: 5 };

class Ent {
  constructor(id, name, skin, opts = {}) {
    this.id = id; this.name = name; this.skin = skin;
    this.isBot = !!opts.bot; this.isLocal = !!opts.local; this.human = !opts.bot;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.tpos = new THREE.Vector3(); this.tyaw = 0;
    this.yaw = 0; this.pitch = 0;
    this.hp = 100; this.shield = 0; this.alive = true; this.phase = 'bus';
    this.weapon = { type: 'pickaxe', rarity: 0 };
    this.onGround = false; this.crouch = false; this.building = false; this.speed = 0;
    this.kills = 0; this.lastSeen = 0; this.everSeen = !!opts.local || !!opts.bot;
    this.avatar = new Avatar(skin);
    this.dive = 0;
  }
}

let glowTex = null, glowPlane = null, glowRing = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.5)'); r.addColorStop(0.7, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowPlane = new THREE.PlaneGeometry(1, 1); glowPlane.userData.keep = true;
  glowRing = new THREE.RingGeometry(0.47, 0.5, 40); glowRing.userData.keep = true;
  return glowTex;
}

export class Match {
  constructor(app, opts) {
    this.app = app;
    this.scene = app.scene; this.camera = app.camera; this.world = app.world; this.hud = app.hud;
    this.world.builds.onCollapse = (p) => {
      const c = p.mat === 'wood' ? 0xa87a4a : p.mat === 'stone' ? 0x9a6050 : 0xa0a8b0;
      this.burst(_v.set((p.box[0] + p.box[3]) / 2, (p.box[1] + p.box[4]) / 2, (p.box[2] + p.box[5]) / 2), c, 6, 4, 0.6);
      SFX.sfxBuild(p.mat, { x: _v.x, y: _v.y, z: _v.z });
    };
    this.opts = opts;
    this.seed = opts.seed;
    this.rand = mulberry32(opts.seed);
    this.t0 = opts.t0;
    this.selfId = opts.selfId;
    this.hostId = opts.hostId;
    this.online = opts.online;
    const MD = MODES[opts.mode] || MODES.solo; this.teamSize = MD.team; this.duo = MD.team > 1; this.rebirth = !!MD.rebirth; // duo = Team-Modus (2 oder 3)
    this.reviving = null; this.nearDown = null;
    this.ents = new Map();
    this.items = new Map();
    this.chests = [];
    this.effects = [];
    this.feed = [];
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.over = false;
    this.result = null;
    this.camYaw = 0; this.camPitch = -0.1;
    this.inv = { slots: [null, null, null, null, null], sel: -1, ammo: { light: 0, medium: 0, heavy: 0, shells: 0 }, mats: { wood: 0, stone: 0, metal: 0 }, mat: 'wood' };
    this.buildMode = false; this.buildType = 'wall'; this.buildRot = 0;
    this.editing = null; this.editTarget = null;
    this.emote = null; this.wheel = null;
    this.fireCd = 0; this.burstQ = null; this.reloading = null; this.using = null; this.chestOpen = null;
    this.aiming = false;
    this.mapOpen = false;
    this.invOpen = false;
    this.paused = false;
    this.stats = { damage: 0, kills: 0, built: 0, mats: 0 };
    this.lastNet = 0; this.lastBotNet = 0;
    this.pendingShots = [];
    this.stepT = 0;
    this.stormTick = 0;
    this.spectate = null;
    this.message = null;

    this.storm = new Storm(this.scene, this.world, this.seed);
    this.setupBus();
    this.setupEntities();
    this.setupLoot();
    this.setupEffects();
    if (this.rebirth) this.setupRebirth();
    this.setupNet();
    this.sprites = new Sprites(this);
    this.hud.enterMatch(this);
  }

  get mt() { return (Date.now() + (this.app.timeSkew || 0) - this.t0) / 1000; }
  get isHost() { return this.hostId === this.selfId; }
  get local() { return this.ents.get(this.selfId); }
  aliveCount() { let n = 0; for (const e of this.ents.values()) if (e.alive || e.waiting) n++; return n; } // Rebirth: wer auf den Respawn wartet, ist noch dabei

  // ---------------- setup ----------------
  setupBus() {
    const r = mulberry32(this.seed + 3);
    const a = r() * Math.PI * 2;
    const off = (r() - 0.5) * 300;
    const px = -Math.sin(a) * off, pz = Math.cos(a) * off;
    this.busStart = new THREE.Vector3(Math.cos(a) * 720 + px, BUS_HEIGHT, Math.sin(a) * 720 + pz);
    this.busEnd = new THREE.Vector3(-Math.cos(a) * 720 + px, BUS_HEIGHT, -Math.sin(a) * 720 + pz);
    this.busLen = this.busStart.distanceTo(this.busEnd);
    this.busSpeed = 34;
    this.busDur = this.busLen / this.busSpeed;
    this.bus = makeBus();
    this.root.add(this.bus);
    this.busYaw = Math.atan2(-(this.busEnd.x - this.busStart.x), -(this.busEnd.z - this.busStart.z));
    this.bus.rotation.y = this.busYaw;
  }
  busPos(t, out) {
    const k = clamp(t * this.busSpeed / this.busLen, 0, 1);
    return out.copy(this.busStart).lerp(this.busEnd, k);
  }
  overIsland(p) { return Math.abs(p.x) < HALF - 30 && Math.abs(p.z) < HALF - 30; }

  setupEntities() {
    const roster = this.opts.roster;
    for (const p of roster) {
      const e = new Ent(p.id, p.name, p.skin, { local: p.id === this.selfId });
      e.team = this.duo && Number.isFinite(p.team) ? p.team : NaN; e.noFill = !!p.nf; e.mates = [];
      this.ents.set(p.id, e);
      this.root.add(e.avatar.root);
      if (e.isLocal) e.avatar.root.visible = false;
    }
    const nBots = Math.max(0, this.opts.maxPlayers - roster.length);
    const r = mulberry32(this.seed + 17);
    const names = [...BOT_NAMES].sort(() => r() - 0.5);
    this.bots = [];
    for (let i = 0; i < nBots; i++) {
      const e = new Ent('b' + i, names[i % names.length] + (i >= names.length ? i : ''), Math.floor(r() * SKINS.length), { bot: true });
      e.ai = { jumpAt: 4 + r() * (this.busDur * 0.8), land: null, goal: null, target: null, think: 0, strafe: r() < 0.5 ? 1 : -1, strafeT: 0, stuck: 0, skill: 0.15 + r() * 0.5, react: 0, seen: null, buildCd: 0, lastHurt: -99, mag: 0, reload: 0, fireCd: 0, mats: 150, lastPos: new THREE.Vector3(), pickT: 0 };
      // landing spot: random POI weighted or random spot
      const poi = this.world.pois[Math.floor(r() * this.world.pois.length)];
      const ang = r() * Math.PI * 2, d = r() * poi.r;
      e.ai.land = { x: poi.x + Math.cos(ang) * d, z: poi.z + Math.sin(ang) * d };
      if (r() < 0.25) e.ai.land = { x: (r() - 0.5) * MAP_SIZE * 0.8, z: (r() - 0.5) * MAP_SIZE * 0.8 };
      e.mates = [];
      this.ents.set(e.id, e);
      this.bots.push(e);
      this.root.add(e.avatar.root);
    }
    if (this.duo) this.setupTeams();
    for (const e of this.ents.values()) { this.busPos(0, e.pos); e.tpos.copy(e.pos); e.avatar.root.visible = false; }
  }

  // ---------------- loot ----------------
  setupLoot() {
    const r = mulberry32(this.seed + 99);
    const pts = this.world.lootPoints;
    pts.forEach((p, i) => {
      if (r() > 0.93) return;
      const roll = r();
      let item;
      if (roll < 0.55) item = rollWeapon(r);
      else if (roll < 0.78) item = rollConsumable(r);
      else { const t = ['light', 'medium', 'heavy', 'shells'][Math.floor(r() * 4)]; item = { kind: 'ammo', type: t, rarity: 0, qty: AMMO_GIVE[t] * 1 }; }
      this.spawnItem({ id: 'f' + i, ...item, x: p[0], y: p[1], z: p[2] });
      if (item.kind === 'weapon') {
        const t = ammoFor(item.type);
        this.spawnItem({ id: 'f' + i + 'a', kind: 'ammo', type: t, rarity: 0, qty: AMMO_GIVE[t] * 2, x: p[0] + 0.7, y: p[1], z: p[2] + 0.3 });
      }
    });
    const chestMat = new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    this.world.chestPoints.forEach((c, i) => {
      const m = makeChestModel();
      m.position.set(c[0], c[1], c[2]);
      m.rotation.y = c[3] * Math.PI / 2;
      const glow = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 8), chestMat);
      glow.position.y = 0.4; glow.scale.y = 0.7; m.add(glow);
      m.userData.glow = glow;
      this.root.add(m);
      this.chests.push({ id: i, mesh: m, open: false, x: c[0], y: c[1], z: c[2] });
    });
  }

  spawnItem(d) {
    if (!d || this.items.has(d.id)) return;
    // validate (items can come from other peers)
    const okType = { weapon: WEAPONS, consumable: CONSUMABLES, ammo: { light: 1, medium: 1, heavy: 1, shells: 1 }, mat: { wood: 1, stone: 1, metal: 1 } };
    if (typeof d.id !== 'string' && typeof d.id !== 'number') return;
    if (!okType[d.kind] || typeof d.type !== 'string' || !Object.prototype.hasOwnProperty.call(okType[d.kind], d.type)) return;
    const num = (v) => (Number.isFinite(+v) ? +v : 0);
    d = { ...d, qty: Math.max(0, Math.min(9999, num(d.qty) | 0)), rarity: Math.max(0, Math.min(RARITY.length - 1, num(d.rarity) | 0)), x: num(d.x), y: num(d.y), z: num(d.z) };
    if (d.mag !== undefined) d.mag = Math.max(0, num(d.mag) | 0);
    const wl = this.world.waterLevelAt(d.x, d.z) + 0.15; // weapons / loot never sink below the water surface
    if (d.y < wl) d.y = wl;
    const it = { ...d, mesh: null, bob: Math.random() * 6 };
    this.items.set(d.id, it);
    return it;
  }
  makeItemMesh(it) {
    const g = makeItemModel(it);
    const r = it.rarity || 0, col = RARITY[r].glow, tex = glowTexture();
    const mat = (o) => { const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o }); m.userData.own = true; return m; };
    const big = it.kind === 'weapon';
    const pool = new THREE.Mesh(glowPlane, mat({ map: tex, opacity: 0.7 }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.04; pool.scale.setScalar(big ? 2.6 : 1.9);
    const ring = new THREE.Mesh(glowRing, mat({ opacity: 0.5 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.scale.setScalar(big ? 1.5 : 1.1);
    const sm = new THREE.SpriteMaterial({ map: tex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    sm.userData.own = true;
    const halo = new THREE.Sprite(sm);
    halo.position.y = 0.5; halo.scale.setScalar(big ? 2.4 : 1.5);
    const wrap = new THREE.Group();
    wrap.add(pool, ring, halo, g);
    wrap.position.set(it.x, it.y, it.z);
    const k = 0.75 + r * 0.07;
    Object.assign(wrap.userData, { model: g, pool, ring, halo, pBase: 0.7 * k, rBase: 0.5 * k, hBase: 0.42 * k });
    this.root.add(wrap);
    it.mesh = wrap;
  }
  removeItem(id) {
    const it = this.items.get(id);
    if (!it) return;
    if (it.mesh) { this.root.remove(it.mesh); it.mesh.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.material && o.material.userData.own) o.material.dispose(); }); }
    this.items.delete(id);
  }
  dropItems(list, broadcast = true) {
    for (const d of list) this.spawnItem(d);
    if (broadcast) send('drop', list.map((d) => ({ id: d.id, kind: d.kind, type: d.type, rarity: d.rarity, qty: d.qty, mag: d.mag, x: d.x, y: d.y, z: d.z })));
  }
  scatterPos(base, i, n) {
    const a = (i / Math.max(1, n)) * Math.PI * 2 + Math.random() * 0.4;
    const x = base.x + Math.cos(a) * 1.4, z = base.z + Math.sin(a) * 1.4;
    const y = this.world.groundAt(x, z, base.y + 1, 1.5) + 0.12;
    return { x, y, z };
  }

  openChest(ch, byNet = false) {
    if (ch.open) return;
    ch.open = true;
    ch.mesh.userData.lid.rotation.x = -1.9;
    ch.mesh.userData.glow.visible = false;
    if (byNet) { SFX.sfxChestOpen(ch.mesh.position); return; }
    SFX.sfxChestOpen();
    send('chest', ch.id);
    trackChest(this);
    const r = Math.random;
    const w = rollWeapon(r, 1, 0.4);
    const list = [w, { kind: 'ammo', type: ammoFor(w.type), rarity: 0, qty: AMMO_GIVE[ammoFor(w.type)] * 3 }, rollConsumable(r), { kind: 'mat', type: 'wood', rarity: 0, qty: 30 }];
    const base = { x: ch.x, y: ch.y, z: ch.z };
    this.dropItems(list.map((it, i) => ({ id: `c${ch.id}_${i}`, ...it, ...this.scatterPos(base, i, list.length) })));
  }

  // ---------------- effects ----------------
  setupEffects() {
    this.tracerMat = new THREE.LineBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.9 });
    this.zapMat = new THREE.LineBasicMaterial({ color: 0x60f0ff, transparent: true, opacity: 1 });
    this.partGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    this.flash = new THREE.PointLight(0xffd080, 0, 8);
    this.root.add(this.flash);
  }
  tracer(a, b, zap) {
    const g = new THREE.BufferGeometry().setFromPoints([a.clone(), b.clone()]);
    const l = new THREE.Line(g, (zap ? this.zapMat : this.tracerMat).clone());
    this.root.add(l);
    this.effects.push({ obj: l, t: zap ? 0.25 : 0.07, max: zap ? 0.25 : 0.07, kind: 'line' });
  }
  burst(p, color, n = 6, speed = 4, life = 0.5) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true });
    for (let i = 0; i < n; i++) {
      const o = new THREE.Mesh(this.partGeo, m);
      o.position.copy(p);
      this.root.add(o);
      this.effects.push({ obj: o, t: life, max: life, kind: 'part', v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed, (Math.random() - 0.5) * speed) });
    }
  }
  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const f = this.effects[i];
      f.t -= dt;
      if (f.kind === 'part') { f.v.y -= 12 * dt; f.obj.position.addScaledVector(f.v, dt); f.obj.material.opacity = f.t / f.max; f.obj.rotation.x += dt * 5; }
      else f.obj.material.opacity = f.t / f.max;
      if (f.t <= 0) { this.root.remove(f.obj); if (f.kind === 'line') f.obj.geometry.dispose(); this.effects.splice(i, 1); }
    }
    if (this.flash.intensity > 0) this.flash.intensity = Math.max(0, this.flash.intensity - dt * 60);
  }

  // ---------------- networking ----------------
  setupNet() {
    net.filter = (peer) => this.ents.has(peer);
    on('st', (d, peer) => {
      let e = this.ents.get(peer);
      if (!e) return;
      e.everSeen = true; e.lastSeen = performance.now();
      e.tpos.set(d.p[0], d.p[1], d.p[2]); e.tyaw = d.y; e.pitch = d.pi;
      if (e.alive) e.phase = PHASES[d.ph] || 'ground';
      e.weapon.type = WCODES[d.w] || 'pickaxe'; e.weapon.rarity = d.r;
      e.hp = d.hp; e.shield = d.sh; e.building = !!d.b; e.crouch = d.c === 1 || d.c === 2; e.slideNet = d.c === 2; e.mantleNet = d.c === 3; e.speed = d.s; e.emoteId = d.em ? EMOTES[d.em - 1]?.id : null; e.reloadingNet = d.rl === 1; e.useNet = d.rl === 2; e.rv = !!d.rv;
      if (this.duo && e.alive && !!d.dn !== !!e.downed) { if (d.dn) this.goDown(e, null, null, false); else { e.downed = false; e.revive = null; } }
      if (e.pos.distanceTo(e.tpos) > 12 || e.pos.lengthSq() === 0) e.pos.copy(e.tpos);
    });
    on('bots', (d, peer) => {
      if (this.isHost || peer !== this.hostId) return;
      for (const s of d.s) {
        const e = this.ents.get('b' + s[0]);
        if (!e) continue;
        e.tpos.set(s[1], s[2], s[3]); e.tyaw = s[4]; e.pitch = s[5];
        e.phase = PHASES[s[6]]; e.hp = s[7]; e.shield = s[8];
        e.weapon.type = WCODES[s[9]]; e.weapon.rarity = s[10];
        e.speed = s[12]; e.building = !!s[13]; e.emoteId = s[14] ? EMOTES[s[14] - 1]?.id : null;
        if (!s[11] && e.alive && !this.rebirth) { e.alive = false; }
        if (this.duo) { e.downed = !!s[15] && e.alive; e.rv = !!s[16]; e.crouch = e.rv; if (!e.downed) e.revive = null; }
        if (e.pos.distanceTo(e.tpos) > 12) e.pos.copy(e.tpos);
      }
      for (const f of d.f || []) this.showShot(f[0], f[1], f[2], f[3], f[4], f[5], WCODES[f[6]], f[7]);
    });
    on('hit', (d) => {
      const e = this.ents.get(d.t);
      if (!e || !e.alive) return;
      if (e.isLocal || (e.isBot && this.isHost)) this.takeDamage(e, d.d, d.a, d.w, d.h);
    });
    on('kill', (d, peer) => {
      const e = this.ents.get(d?.v);
      if (this.rebirth && (!e || (peer !== e.id && !e.isBot) || (d.n | 0) !== e.life)) return; // nur das Opfer selbst meldet seinen Tod, und nur einmal pro Leben
      this.onKill(d.v, d.k, d.w, false, d.m);
    });
    on('build', (d, peer) => { this.world.builds.add({ ...d, world: false, owner: peer }, false); SFX.sfxBuild(d.mat, { x: (d.ix + 0.5) * TILE, y: d.iy * WALL_H + 1, z: (d.iz + 0.5) * TILE }); });
    on('edit', (d) => { const p = this.world.builds.setEdit(d.k, d.m); if (p && this.editing && this.editing.piece === p) this.endEdit(false); });
    on('bdmg', (d) => this.damagePiece(d.k, d.d, false));
    on('res', (d) => this.damageRes(d.id, d.d, false));
    on('take', (id) => this.removeItem(id));
    on('drop', (list) => { for (const it of list) this.spawnItem(it); });
    on('chest', (id) => { const c = this.chests.find((c) => c.id === id); if (c) this.openChest(c, true); });
    on('shot', (d) => this.showShot(d[0], d[1], d[2], d[3], d[4], d[5], WCODES[d[6]], d[7]));
    if (this.duo) this.setupDuoNet();
    if (this.rebirth) this.setupRebirthNet();
    this.pings = new Pings(this);
    net.onLeave = (peer) => {
      const e = this.ents.get(peer);
      if (this.pings) this.pings.clearOwner(peer);
      if (e && (e.alive || e.waiting)) { e.alive = e.waiting = false; e.avatar.root.visible = false; this.addFeed(`<b>${esc(e.name)}</b> left the match`); }
      this.electHost();
      this.checkEnd();
    };
    net.onJoin = () => {};
  }
  electHost() {
    const ids = [this.selfId, ...net.peers].filter((id) => this.ents.has(id)).sort();
    const nh = ids[0];
    if (nh !== this.hostId) {
      this.hostId = nh;
      if (this.isHost) for (const b of this.bots) { b.pos.copy(b.tpos); b.yaw = b.tyaw; b.ai.think = 0; }
    }
  }
  sendState() {
    const e = this.local;
    send('st', { p: [+e.pos.x.toFixed(2), +e.pos.y.toFixed(2), +e.pos.z.toFixed(2)], y: +e.yaw.toFixed(3), pi: +e.pitch.toFixed(2), ph: PHASES.indexOf(e.phase), w: WCODES.indexOf(e.weapon.type), r: e.weapon.rarity, hp: Math.round(e.hp), sh: Math.round(e.shield), b: this.buildMode ? 1 : 0, c: e.mantle ? 3 : e.slide ? 2 : e.crouch ? 1 : 0, s: +e.speed.toFixed(1), em: this.emote ? EMOTES.findIndex((x) => x.id === this.emote) + 1 : 0, rl: this.reloading ? 1 : this.using ? 2 : 0, dn: e.downed ? 1 : 0, rv: this.reviving ? 1 : 0 });
  }
  sendBots() {
    const s = this.bots.map((b, i) => [i, +b.pos.x.toFixed(2), +b.pos.y.toFixed(2), +b.pos.z.toFixed(2), +b.yaw.toFixed(2), +b.pitch.toFixed(2), PHASES.indexOf(b.phase), Math.round(b.hp), Math.round(b.shield), WCODES.indexOf(b.weapon.type), b.weapon.rarity, b.alive ? 1 : 0, +b.speed.toFixed(1), b.building ? 1 : 0, b.emoteId && b.emoteUntil > this.mt ? EMOTES.findIndex((x) => x.id === b.emoteId) + 1 : 0, b.downed ? 1 : 0, b.rv ? 1 : 0]);
    send('bots', { s, f: this.pendingShots.splice(0) });
  }
  showShot(ox, oy, oz, ex, ey, ez, w, quiet) {
    _v.set(ox, oy, oz); _v2.set(ex, ey, ez);
    this.tracer(_v, _v2, w === 'zapotron');
    if (!quiet) SFX.sfxShot(w, _v);
    let who = null, bd = 2.2; for (const e of this.ents.values()) { if (e.isLocal || !e.alive) continue; const d = Math.hypot(e.pos.x - ox, e.pos.z - oz) + Math.abs(e.pos.y + 1.4 - oy) * 0.5; if (d < bd) { bd = d; who = e; } }
    if (who) who.avatar.recoil = 1;
    this.burst(_v2, 0xddccaa, 3, 3, 0.3);
  }

  // ---------------- damage / kill ----------------
  dealDamage(target, dmg, attacker, w, hs) {
    if (!target.alive || this.sameTeam(target, attacker)) return; // kein Schaden am eigenen Team
    if (target.isLocal || (target.isBot && this.isHost)) this.takeDamage(target, dmg, attacker.id, w, hs);
    else send('hit', { t: target.id, d: dmg, a: attacker.id, w, h: hs ? 1 : 0 }, target.isBot ? this.hostId : target.id);
  }
  takeDamage(e, dmg, attackerId, w, hs, bypassShield = false) {
    if (!e.alive || (e.downed && this.mt - e.downAt < DOWN.safe)) return;
    let rem = dmg;
    if (!bypassShield && e.shield > 0) {
      const a = Math.min(e.shield, rem);
      e.shield -= a; rem -= a;
      if (e.isLocal && e.shield <= 0 && a > 0) SFX.sfxShieldBreak();
    }
    e.hp -= rem;
    if (e.isLocal) { SFX.sfxHurt(); this.hud.hurt(attackerId ? this.ents.get(attackerId) : null); this.using = null; }
    if (e.isBot && e.ai) { e.ai.lastHurt = this.mt; if (attackerId && this.ents.has(attackerId)) { e.ai.target = this.ents.get(attackerId); e.ai.hurtBy = e.ai.target; } }
    e.avatar.hit();
    const push = WEAPONS[w]?.knockTarget, from = attackerId ? this.ents.get(attackerId) : null;
    if (push && from && from !== e && e.hp > 0) {
      const dx = e.pos.x - from.pos.x, dz = e.pos.z - from.pos.z, d = Math.hypot(dx, dz) || 1;
      this.knockback(e, dx / d * push, 6, dz / d * push);
    }
    if (e.hp <= 0) {
      if (this.canGoDown(e)) { this.goDown(e, attackerId, w, true); return; }
      e.hp = 0;
      if (e.downed && e.downBy) { attackerId = e.downBy; w = e.downW || w; } // zählt für den, der ihn zu Boden gebracht hat
      this.onKill(e.id, attackerId, w, true);
    }
  }
  knockback(e, vx, vy, vz) {
    if (e.phase !== 'ground') return;
    e.slide = null; e.mantle = null;
    e.vel.set(vx, clamp(Math.max(e.vel.y, 0) + vy, -6, 18), vz);
    e.onGround = false; e.airMomentum = 0.8;
  }
  onKill(vid, kid, w, authoritative, dist0 = 0) {
    const v = this.ents.get(vid);
    if (!v || !v.alive) return;
    if (v.isLocal) this.cancelRevive();
    v.alive = false; v.phase = 'dead'; v.hp = 0; v.downed = false; v.revive = null; v.rv = false;
    const kp = kid ? this.ents.get(kid) : null;
    const dist = authoritative ? (kp && kp !== v ? Math.round(kp.pos.distanceTo(v.pos)) : 0) : Math.max(0, Math.min(9999, Math.round(+dist0 || 0)));
    if (authoritative) send('kill', { v: vid, k: kid, w, m: dist, n: v.life | 0 });
    this.burst(_v.copy(v.pos).setY(v.pos.y + 1), 0x7ad0ff, 18, 6, 0.9);
    if (v.avatar.root.visible && !v.isLocal && this.camera.position.distanceTo(v.pos) < 120) v.dieT = DIE_T; else v.avatar.root.visible = false;
    const k = kid ? this.ents.get(kid) : null;
    if (k) k.kills++;
    const verb = killVerb(w);
    const nm = (e) => `<span class="${e.isLocal ? 'me' : e === v ? 'victim' : ''}">${esc(e.name)}</span>`;
    let text;
    if (verb === 'storm') text = `${nm(v)} was lost in the Storm`;
    else if (verb === 'fall') text = `${nm(v)} fell to their death`;
    else if (k && k !== v) text = `${nm(k)} ${verb} ${nm(v)} <span class="dist">${dist} m</span>`;
    else text = `${nm(v)} was eliminated`;
    this.addFeed(text, k && k.isLocal, v.isLocal);
    // drops
    if (authoritative) this.dropOnDeath(v);
    if (authoritative && k && k.isBot && k !== v && Math.random() < 0.35) { k.emoteId = EMOTES[Math.floor(Math.random() * 4)].id; k.emoteUntil = this.mt + 3 + Math.random() * 2; }
    if (k && k.isLocal && v !== k) { this.stats.kills++; this.sprites.onKill(); this.hud.elimBanner(v.name); SFX.sfxElim(); trackElimination(this, v); }
    const back = this.rebirth && this.rebirthDeath(v, k);
    if (v.isLocal && !back) this.onLocalDeath(k);
    this.checkEnd();
  }
  dropOnDeath(v) {
    const list = [];
    const base = v.pos.clone();
    if (v.isLocal) {
      for (const s of this.inv.slots) if (s) list.push({ ...s });
      for (const [t, q] of Object.entries(this.inv.ammo)) if (q > 0) list.push({ kind: 'ammo', type: t, rarity: 0, qty: q });
      for (const [t, q] of Object.entries(this.inv.mats)) if (q > 0) list.push({ kind: 'mat', type: t, rarity: 0, qty: q });
    } else if (v.isBot) {
      if (v.weapon.type !== 'pickaxe') { list.push({ kind: 'weapon', type: v.weapon.type, rarity: v.weapon.rarity, qty: 1, mag: WEAPONS[v.weapon.type].mag }); list.push({ kind: 'ammo', type: ammoFor(v.weapon.type), rarity: 0, qty: AMMO_GIVE[ammoFor(v.weapon.type)] * 2 }); }
      list.push({ kind: 'mat', type: 'wood', rarity: 0, qty: 50 });
      if (Math.random() < 0.5) list.push(rollConsumable(Math.random));
    }
    this.dropItems(list.map((it, i) => ({ id: `d${v.id}_${Math.floor(this.mt)}_${i}`, ...it, ...this.scatterPos(base, i, list.length) })));
  }
  onLocalDeath(killer) {
    const mateAlive = this.duo && this.local.mates.some((m) => this.standing(m) || m.waiting);
    const place = mateAlive ? null : this.duo ? this.otherTeams() + 1 : this.aliveCount() + 1;
    if (this.editing) this.endEdit(false);
    this.buildMode = false;
    this.world.builds.showGhost(null);
    this.result = { place, mateAlive, killer: killer && killer !== this.local ? killer.name : null, kills: this.stats.kills };
    this.spectate = mateAlive ? this.nearestMate(this.local, (m) => this.standing(m)) : killer && killer !== this.local && killer.alive ? killer : null;
    this.hud.showDeath(this.result);
    if (this.rebirth && place) this.settleRebirth(place); // im Trio erst, wenn das ganze Team raus ist
    unlock();
  }
  checkEnd() {
    const l = this.local;
    const won = this.duo ? (this.teamIn(l) || l.mates.some((m) => this.teamIn(m))) && this.aliveTeams().size <= 1 : l && (l.alive || l.waiting) && this.aliveCount() <= 1;
    // ich bin schon raus und jetzt auch der Letzte aus meinem Team
    if (!won && !this.over && this.duo && this.result?.mateAlive && !l.mates.some((m) => this.teamIn(m))) {
      this.result.mateAlive = false; this.result.place = this.otherTeams() + 1; this.hud.showDeath(this.result);
      if (this.rebirth) this.settleRebirth(this.result.place);
    }
    if (won && !this.over) {
      this.over = true;
      this.result = { place: 1, kills: this.stats.kills, victory: true };
      SFX.sfxVictory();
      this.app.payWin?.(this); this.hud.showVictory(this.result);
      if (this.rebirth) this.settleRebirth(1);
      unlock();
    }
  }
  addFeed(html, mine = false, victim = false) {
    this.hud.feed(html, mine, victim);
  }

  // ---------------- emotes ----------------
  startEmote(id) {
    const l = this.local;
    if (!l.alive || l.phase !== 'ground' || l.downed) return;
    if (this.editing) this.endEdit(false);
    this.buildMode = false; this.reloading = null; this.using = null; this.aiming = false;
    this.world.builds.showGhost(null);
    this.emote = id;
    l.avatar.playEmote(id);
    SFX.sfxEmote && SFX.sfxEmote(id);
  }
  stopEmote() {
    this.emote = null;
    this.local.avatar.stopEmote();
    SFX.stopEmoteMusic && SFX.stopEmoteMusic();
  }

  // ---------------- edit mode ----------------
  camRay() {
    const o = this.camera.position.clone();
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    return { o, d };
  }
  findEditTarget() {
    const l = this.local;
    if (!l.alive || l.phase !== 'ground') return null;
    const { o, d } = this.camRay();
    const camDist = o.distanceTo(l.pos);
    const h = this.world.builds.raycast(o, d, camDist + 6);
    if (!h) return null;
    const p = h.piece;
    if (!this.world.builds.editable(p) || p.owner !== this.selfId) return null;
    // the piece must be close to the player, not just the camera
    const b = p.box;
    const cx = Math.max(b[0], Math.min(l.pos.x, b[3])), cy = Math.max(b[1], Math.min(l.pos.y + 1, b[4])), cz = Math.max(b[2], Math.min(l.pos.z, b[5]));
    if (Math.hypot(cx - l.pos.x, cy - l.pos.y - 1, cz - l.pos.z) > 5.5) return null;
    return p;
  }
  beginEdit(p) {
    const B = this.world.builds;
    this.editing = { piece: p, sel: p.edit || 0, start: p.edit || 0, hover: -1, drag: null, wasBuild: this.buildMode };
    this.buildMode = false; this.reloading = null; this.using = null; this.aiming = false;
    B.showGhost(null);
    B.setHidden(p, true);
    SFX.sfxClick();
  }
  endEdit(confirm) {
    const e = this.editing;
    if (!e) return;
    this.editing = null;
    const B = this.world.builds;
    B.showEdit(null);
    const p = e.piece;
    if (p.dead) return;
    B.setHidden(p, false);
    let m = e.sel;
    if (m === B.fullMask(p.type)) m = e.start; // can't remove every tile
    if (confirm && m !== (p.edit || 0)) {
      B.setEdit(p.key, m);
      send('edit', { k: p.key, m });
      SFX.sfxBuild(p.mat);
    }
    this.buildMode = e.wasBuild;
    this.fireCd = Math.max(this.fireCd, 0.15);
  }
  updateEdit(dt) {
    const e = this.editing, p = e.piece, B = this.world.builds;
    const l = this.local;
    if (p.dead || !l.alive) { this.endEdit(false); return; }
    // walked away: confirm like Fortnite does when you leave edit range
    const b = p.box;
    const cx = Math.max(b[0], Math.min(l.pos.x, b[3])), cz = Math.max(b[2], Math.min(l.pos.z, b[5]));
    if (Math.hypot(cx - l.pos.x, cz - l.pos.z) > 9) { this.endEdit(true); return; }
    const { o, d } = this.camRay();
    e.hover = B.tileHit(p, o, d);
    if (input.rmbPressed) {
      // reset: restore the full piece
      e.sel = 0;
      this.endEdit(true);
      return;
    }
    if (input.lmbPressed && e.hover >= 0) { e.drag = !((e.sel >> e.hover) & 1); e.armed = true; SFX.sfxClick(); }
    if (!input.lmb) e.drag = null;
    if (e.drag !== null && e.hover >= 0) {
      const was = (e.sel >> e.hover) & 1;
      if (e.drag && !was) { e.sel |= 1 << e.hover; SFX.sfxClick(); }
      if (!e.drag && was) { e.sel &= ~(1 << e.hover); SFX.sfxClick(); }
    }
    B.showEdit(p, e.sel, e.hover);
  }

  // ---------------- pieces & resources ----------------
  damagePiece(key, d, broadcast = true) {
    const p = this.world.builds.pieces.get(key);
    if (!p) return null;
    p.hp -= d;
    if (broadcast) send('bdmg', { k: key, d });
    if (p.hp <= 0) {
      this.world.builds.remove(key);
      this.world.builds.queueSupportCheck(p);
      const c = p.mat === 'wood' ? 0xa87a4a : p.mat === 'stone' ? 0x9a6050 : 0xa0a8b0;
      this.burst(_v.set((p.box[0] + p.box[3]) / 2, (p.box[1] + p.box[4]) / 2, (p.box[2] + p.box[5]) / 2), c, 10, 5, 0.7);
    }
    return p;
  }
  damageRes(id, d, broadcast = true) {
    const r = this.world.resources[id];
    if (!r || r.dead) return;
    r.hp -= d;
    if (broadcast) send('res', { id, d });
    if (r.hp <= 0) { this.world.destroyRes(id); this.burst(_v.set(r.x, r.y + 1.5, r.z), r.kind === 'tree' ? 0x5a9a3a : 0x9a9a90, 12, 5, 0.8); }
  }

  // ---------------- hitscan ----------------
  // returns {t, ent?, head?, world hit}
  hitscan(o, d, range, shooter) {
    const wh = this.world.raycast(o, d, range);
    let best = wh ? wh.t : range, res = wh ? { ...wh } : { t: range, kind: 'none' };
    for (const e of this.ents.values()) {
      if (e === shooter || !e.alive || e.phase === 'bus' || this.sameTeam(e, shooter)) continue;
      const p = e.pos;
      const dx = p.x - o.x, dz = p.z - o.z;
      if (dx * dx + dz * dz > (best + 3) * (best + 3)) continue;
      if (e.downed) { // krabbelt: flach, Kopf vorne
        const hx = p.x - Math.sin(e.yaw) * 0.5, hz = p.z - Math.cos(e.yaw) * 0.5;
        const h = raySphere(o.x, o.y, o.z, d.x, d.y, d.z, hx, p.y + 0.82, hz, 0.24), c = rayCylinder(o.x, o.y, o.z, d.x, d.y, d.z, p.x, p.z, p.y, p.y + 0.85, 0.5, best);
        if (h >= 0 && h < best) { best = h; res = { t: h, kind: 'ent', ent: e, head: true }; } else if (c >= 0 && c < best) { best = c; res = { t: c, kind: 'ent', ent: e, head: false }; }
        continue;
      }
      const crouchOff = e.crouch ? 0.3 : 0;
      const th = raySphere(o.x, o.y, o.z, d.x, d.y, d.z, p.x, p.y + 1.72 - crouchOff, p.z, 0.24);
      if (th >= 0 && th < best) { best = th; res = { t: th, kind: 'ent', ent: e, head: true }; continue; }
      const tb = rayCylinder(o.x, o.y, o.z, d.x, d.y, d.z, p.x, p.z, p.y, p.y + 1.5 - crouchOff, 0.42, best);
      if (tb >= 0 && tb < best) { best = tb; res = { t: tb, kind: 'ent', ent: e, head: false }; }
    }
    res.t = best;
    return res;
  }

  fireWeapon(shooter, origin, dir, wtype, rarity, isLocal, spreadMul = 1, quiet = false) {
    const W = WEAPONS[wtype];
    const pellets = W.pellets || 1;
    const baseDmg = W.dmg[Math.min(rarity, W.dmg.length - 1)];
    const perPellet = baseDmg / pellets * (W.pellets ? 1.0 : 1);
    const spread = (this.aiming && isLocal ? W.aimSpread : W.spread) * spreadMul;
    const agg = new Map();
    let lastEnd = null;
    const muzzle = isLocal ? this.muzzlePos() : _v2.set(shooter.pos.x, shooter.pos.y + 1.4, shooter.pos.z).clone();
    for (let i = 0; i < pellets; i++) {
      _dir.copy(dir);
      if (spread > 0) {
        _dir.x += (Math.random() - 0.5) * 2 * spread; _dir.y += (Math.random() - 0.5) * 2 * spread; _dir.z += (Math.random() - 0.5) * 2 * spread;
        _dir.normalize();
      }
      const h = this.hitscan(origin, _dir, W.range, shooter);
      const end = origin.clone().addScaledVector(_dir, h.t);
      lastEnd = end;
      if (i < 3 || pellets === 1) {
        this.tracer(muzzle, end, wtype === 'zapotron');
        if (isLocal || shooter.isBot) {
          const sh = [+muzzle.x.toFixed(1), +muzzle.y.toFixed(1), +muzzle.z.toFixed(1), +end.x.toFixed(1), +end.y.toFixed(1), +end.z.toFixed(1), WCODES.indexOf(wtype), quiet ? 1 : 0];
          if (isLocal && i === 0) send('shot', sh);
          else if (shooter.isBot && i === 0) this.pendingShots.push(sh);
        }
      }
      let dmg = perPellet;
      if (W.pellets) dmg *= h.t < 8 ? 1 : Math.max(0.25, 1 - (h.t - 8) / 30);
      if (!isLocal && shooter.isBot) dmg *= 0.45;
      if (h.kind === 'ent') {
        const a = agg.get(h.ent) || { dmg: 0, head: false, p: end };
        a.dmg += h.head ? dmg * W.head : dmg; a.head = a.head || h.head; a.p = end;
        agg.set(h.ent, a);
        this.burst(end, 0xff5050, 2, 3, 0.25);
      } else if (h.kind === 'piece') {
        const p = this.damagePiece(h.piece.key, Math.round(dmg * (W.type === 'Sniper Rifle' ? 1.2 : 1)));
        this.burst(end, 0xc0b090, 2, 3, 0.25);
        if (isLocal && p && p.hp > 0) this.hud.pieceHp(p);
      } else if (h.kind !== 'none') this.burst(end, 0xc8b898, 2, 3, 0.25);
    }
    for (const [ent, a] of agg) {
      const d = Math.round(a.dmg);
      this.dealDamage(ent, d, shooter, wtype, a.head);
      if (isLocal) {
        this.stats.damage += d;
        this.hud.damageNumber(a.p, d, a.head, ent.shield > 0);
        a.head ? SFX.sfxCrit() : SFX.sfxHitmarker(false);
        this.hud.hitmarker(a.head);
      }
    }
    if (W.knockSelf) this.knockback(shooter, -dir.x * W.knockSelf, 5 - dir.y * W.knockSelf, -dir.z * W.knockSelf);
    return lastEnd;
  }

  shootLocal(cur, quiet = false) {
    const l = this.local, W = WEAPONS[cur.type];
    cur.mag--;
    const o = this.camera.position.clone();
    this.camera.getWorldDirection(_dir);
    const headDist = Math.max(0, _v.copy(l.pos).setY(l.pos.y + 1.5).sub(o).dot(_dir));
    o.addScaledVector(_dir, headDist + 0.3);
    let sm = 1;
    if (l.speed > 1) sm *= 1.5;
    if (!l.onGround) sm *= 2;
    if (l.crouch) sm *= 0.7;
    if (W.scope && !this.aiming) sm *= 1.5;
    this.fireWeapon(l, o, _dir.clone(), cur.type, cur.rarity, true, sm, quiet);
    if (!quiet) SFX.sfxShot(cur.type);
    l.avatar.recoil = 1;
    this.hud.kick(W.kick ?? (W.type === 'Sniper Rifle' ? 1 : W.pellets ? 0.8 : 0.3));
    this.camPitch += W.type === 'Sniper Rifle' ? 0.03 : W.pellets ? 0.025 : W.kick ? 0.016 : 0.006;
    this.flash.position.copy(this.muzzlePos()); this.flash.intensity = 3;
  }

  muzzlePos() {
    const l = this.local;
    const right = _v2.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    return new THREE.Vector3(l.pos.x + right.x * 0.35 - Math.sin(this.camYaw) * 0.8, l.pos.y + 1.45 + Math.sin(this.camPitch) * 0.6, l.pos.z + right.z * 0.35 - Math.cos(this.camYaw) * 0.8);
  }

  // ---------------- movement ----------------
  moveEnt(e, wx, wz, jump, dt) {
    const W = this.world;
    if (e.phase === 'bus') return;
    if (e.phase === 'sky' || e.phase === 'glide') {
      const glide = e.phase === 'glide';
      const hs = glide ? 15 : 18 + e.dive * 14;
      e.vel.x = lerp(e.vel.x, wx * hs, 1 - Math.exp(-3 * dt));
      e.vel.z = lerp(e.vel.z, wz * hs, 1 - Math.exp(-3 * dt));
      const vy = glide ? -5 : -(15 + e.dive * 14);
      e.vel.y = lerp(e.vel.y, vy, 1 - Math.exp(-4 * dt));
      e.pos.addScaledVector(e.vel, dt);
      const g = W.groundAt(e.pos.x, e.pos.z, e.pos.y + 2, 2);
      const above = e.pos.y - g;
      if (!glide && (above < 75 || (jump && above < 160))) { e.phase = 'glide'; if (e.isLocal) SFX.sfxClick(); }
      if (e.pos.y <= g + 0.05) { e.pos.y = g; e.phase = 'ground'; e.vel.set(0, 0, 0); e.onGround = true; }
      e.speed = Math.hypot(e.vel.x, e.vel.z);
      return;
    }
    if (e.phase !== 'ground') { e.slide = null; e.mantle = null; return; }
    if (e.mantle) { this.updateMantle(e, dt); return; }
    let speed = e.crouch ? 4.2 : 7.2;
    if (e.isBot) speed = e.ai.lead && !e.ai.lead.isBot && e.pos.distanceTo(e.ai.lead.pos) > 18 ? 7.8 : 6.6;
    if (e.downed) speed = DOWN.crawl;
    if (e.isLocal && this.aiming) speed *= 0.75;
    if (e.isLocal && this.using) speed *= 0.4;
    if (e.isLocal && this.sprites.boosted) speed *= 1.35;
    if (e.slide) this.slideVel(e, wx, wz, jump, dt);
    else {
      const ctrl = e.onGround ? 14 : (e.airMomentum > 0 ? 1.2 : 3);
      e.vel.x = lerp(e.vel.x, wx * speed, 1 - Math.exp(-ctrl * dt));
      e.vel.z = lerp(e.vel.z, wz * speed, 1 - Math.exp(-ctrl * dt));
      if (jump && e.onGround) { e.vel.y = 8.8; e.onGround = false; }
    }
    if (e.airMomentum > 0) e.airMomentum -= dt;
    e.vel.y -= GRAVITY * dt;
    const oldY = e.pos.y;
    const px0 = e.pos.x, pz0 = e.pos.z;
    // sub-steps so fast movement / low frame rates can't tunnel through thin walls
    const mv = Math.hypot(e.vel.x, e.vel.z) * dt, nSub = Math.min(10, Math.max(1, Math.ceil(mv / 0.2)));
    for (let i = 0; i < nSub; i++) { e.pos.x += e.vel.x * dt / nSub; e.pos.z += e.vel.z * dt / nSub; W.collide(e.pos, PR, PH, e.onGround ? 0.75 : 0.3); }
    if (e.slide && dt > 0) { const real = Math.hypot(e.pos.x - px0, e.pos.z - pz0) / dt; if (real < e.slide.sp * 0.6) e.slide.sp = Math.max(0, real); }
    e.pos.y += e.vel.y * dt;
    // ceiling
    if (e.vel.y > 0) {
      const c = W.builds.ceilingAt(e.pos.x, e.pos.z, oldY + PH - 0.3);
      if (e.pos.y + PH > c) { e.pos.y = c - PH; e.vel.y = 0; }
    }
    const step = e.onGround ? 0.75 : 0.3;
    let g = W.groundAt(e.pos.x, e.pos.z, Math.max(oldY, e.pos.y), step);
    if (g > oldY + 0.02 && W.builds.ceilingAt(e.pos.x, e.pos.z, oldY + PH - 0.05) < g + PH) {
      // walking up a ramp / ledge would push the head into a floor or ramp above: block the move instead of clipping through
      e.pos.x = px0; e.pos.z = pz0; e.vel.x = e.vel.z = 0;
      g = W.groundAt(px0, pz0, Math.max(oldY, e.pos.y), step);
    }
    if (e.pos.y <= g) {
      if (e.vel.y < -21 && !e.onGround) {
        const fd = Math.round((-e.vel.y - 21) * 6);
        if (fd > 0 && (e.isLocal || (e.isBot && this.isHost))) this.takeDamage(e, fd, null, 'fall', false, true);
      }
      e.pos.y = g; e.vel.y = 0; e.onGround = true;
    } else if (e.onGround && e.vel.y <= 0 && e.pos.y - g < 0.8) {
      e.pos.y = g; e.vel.y = 0;
    } else e.onGround = false;
    const wl = W.waterLevelAt(e.pos.x, e.pos.z) - 1.0;
    if (e.pos.y < wl) { e.pos.y = wl; e.vel.y = Math.max(0, e.vel.y); e.onGround = true; }
    const lim = HALF + 120;
    e.pos.x = clamp(e.pos.x, -lim, lim); e.pos.z = clamp(e.pos.z, -lim, lim);
    e.speed = Math.hypot(e.vel.x, e.vel.z);
  }

  // ---------------- sliding / mantling ----------------
  startSlide(e) {
    const sp = Math.hypot(e.vel.x, e.vel.z) || 1;
    e.slide = { t: 0, air: 0, dx: e.vel.x / sp, dz: e.vel.z / sp, sp: Math.max(sp, 7.2) + 5 };
    if (e.isLocal) SFX.sfxSlide();
  }
  slideVel(e, wx, wz, jump, dt) {
    const W = this.world, s = e.slide;
    s.t += dt;
    // limited steering toward input direction
    if (wx || wz) {
      const a = Math.atan2(s.dx, s.dz), b = Math.atan2(wx, wz);
      let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) < 2.4) { const na = a + clamp(d, -2.2 * dt, 2.2 * dt); s.dx = Math.sin(na); s.dz = Math.cos(na); }
    }
    let slope = 0;
    if (e.onGround) {
      s.air = 0;
      const g0 = W.groundAt(e.pos.x, e.pos.z, e.pos.y + 0.4, 0.8);
      const g1 = W.groundAt(e.pos.x + s.dx * 0.8, e.pos.z + s.dz * 0.8, e.pos.y + 0.4, 0.8);
      slope = clamp((g0 - g1) / 0.8, -1.2, 1.2); // >0 = downhill
      s.sp += (slope * GRAVITY * 0.5 - (slope > 0.12 ? 0.6 : 3.4)) * dt;
    } else s.air += dt;
    s.sp = Math.min(s.sp, 18);
    s.slope = slope;
    e.vel.x = s.dx * s.sp; e.vel.z = s.dz * s.sp;
    if (jump && e.onGround) {
      // slide jump keeps the momentum
      e.vel.y = 8.8; e.onGround = false; e.airMomentum = 0.7; e.slide = null;
    } else if (s.air > 0.35) { e.airMomentum = 0.5; e.slide = null; }
  }
  tryMantle(e, fx, fz) {
    const W = this.world;
    if (e.pos.y - W.heightAt(e.pos.x, e.pos.z) > 40) return false;
    for (const d of [0.5, 0.75, 1.0]) {
      const px = e.pos.x + fx * d, pz = e.pos.z + fz * d;
      const h = W.groundAt(px, pz, e.pos.y + 1.95, 0);
      const rel = h - e.pos.y;
      if (!(rel > 0.5 && rel < 1.95)) continue;
      if (W.builds.ceilingAt(px, pz, h + 0.05) < h + PH) continue;
      // a floor / ramp above your head blocks the climb (otherwise you pop up through it)
      if (W.builds.ceilingAt(e.pos.x, e.pos.z, e.pos.y + PH - 0.05) < h + PH) continue;
      // the surface must not rise towards you (back / underside of a ramp): you can't climb up through an overhang
      if (W.groundAt(px - fx * 0.2, pz - fz * 0.2, h + 1.5, 0) > h + 0.15) continue;
      const test = new THREE.Vector3(px, h + 0.02, pz);
      W.collide(test, PR, PH);
      if (Math.hypot(test.x - px, test.z - pz) > 0.25) continue;
      if (W.groundAt(test.x, test.z, h + 0.3, 0.3) < h - 0.3) continue;
      // the way there has to be free as well: up from where you are, then across onto the ledge
      if (this.mantleBlocked(e.pos, test.x, h, test.z)) continue;
      e.mantle = { t: 0, dur: 0.24 + rel * 0.13, fx: e.pos.x, fy: e.pos.y, fz: e.pos.z, tx: test.x, ty: h, tz: test.z };
      e.vel.set(0, 0, 0); e.slide = null;
      e.mantles = (e.mantles || 0) + 1;
      if (e.isLocal) SFX.sfxMantle();
      return true;
    }
    return false;
  }
  // is a wall, floor, ramp or roof in the way of a mantle? (the animation itself has no collision, so check up front)
  mantleBlocked(from, tx, ty, tz) {
    const B = this.world.builds;
    // does a build piece cover the point (x,z) anywhere between the heights lo and hi?
    const solid = (x, z, lo, hi) => B.nearby(x, z, 1).some((p) => {
      if (p.type === 'stair' || p.type === 'cone') {
        const s = B.surfaceAt(p, x, z);
        return s !== -Infinity && s > lo && s - 0.3 < hi;
      }
      return (p.subBoxes || [p.box]).some((b) => x > b[0] && x < b[3] && z > b[2] && z < b[5] && b[4] > lo && b[1] < hi);
    });
    const top = ty + PH - 0.05, r = PR * 0.75;
    // 1) straight up: the whole body width, so nothing above (or already around) the head gets skipped
    for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]])
      if (solid(from.x + ox, from.z + oz, from.y + 0.6, top)) return true;
    // 2) across at ledge height, in steps smaller than a wall is thick
    const dx = tx - from.x, dz = tz - from.z, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
    for (let i = 1; i <= n; i++) if (solid(from.x + dx * i / n, from.z + dz * i / n, ty + 0.3, top)) return true;
    return false;
  }
  updateMantle(e, dt) {
    const m = e.mantle;
    m.t += dt;
    const k = Math.min(1, m.t / m.dur);
    const ky = 1 - Math.pow(1 - Math.min(1, k / 0.7), 2);
    const kh = Math.max(0, (k - 0.3) / 0.7), kk = kh * kh * (3 - 2 * kh);
    e.pos.set(lerp(m.fx, m.tx, kk), lerp(m.fy, m.ty + 0.02, ky), lerp(m.fz, m.tz, kk));
    e.onGround = false; e.speed = 3;
    if (k >= 1) {
      e.pos.set(m.tx, m.ty, m.tz); e.mantle = null; e.onGround = true;
      const fx = m.tx - m.fx, fz = m.tz - m.fz, fl = Math.hypot(fx, fz) || 1;
      e.vel.set(fx / fl * 3, 0, fz / fl * 3);
      e.mantleCd = 0.25;
      if (e.isLocal) SFX.sfxLand();
    }
  }

  // ---------------- inventory ----------------
  curItem() { return this.inv.sel >= 0 ? this.inv.slots[this.inv.sel] : null; }
  selectSlot(i) {
    const inv = this.inv;
    if (i >= 0 && !inv.slots[i]) { if (this.buildMode) { if (this.editing) this.endEdit(true); this.buildMode = false; } return; } // leere Slots lassen sich nicht ausrüsten
    if (inv.sel === i && !this.buildMode) return;
    if (this.editing) this.endEdit(true);
    if (inv.sel !== i) this.prevItem = this.curItem();
    inv.sel = i; this.buildMode = false; this.stopActions();
    this.fireCd = Math.max(this.fireCd, 0.25);
    SFX.sfxClick();
  }
  /** Nachladen, Benutzen und laufenden Feuerstoß abbrechen. */
  stopActions() { this.reloading = null; this.using = null; this.burstQ = null; this.fireBuf = 0; }
  /** Der ausgerüstete Gegenstand ist weg: zurück zur letzten Waffe, sonst erste Waffe, sonst Spitzhacke. */
  fixSelection() {
    const inv = this.inv;
    if (inv.sel < 0 || inv.slots[inv.sel]) return;
    this.stopActions();
    let i = this.prevItem ? inv.slots.indexOf(this.prevItem) : -1;
    if (i < 0) i = inv.slots.findIndex((s) => s && s.kind === 'weapon');
    inv.sel = i; this.fireCd = Math.max(this.fireCd, 0.25);
  }
  newItemId() { return `x${this.selfId}_${Date.now().toString(36)}_${this.itemN = (this.itemN || 0) + 1}`; }
  /** Gegenstand vor die Füße legen; eigene Munition/Materialien werden nicht sofort wieder eingesammelt. */
  throwItem(item, at = null) {
    const id = this.newItemId(), p = at || this.scatterPos(this.local.pos, Math.random() * 6, 6);
    this.dropItems([{ id, ...item, ...p }]);
    const it = this.items.get(id); if (it) it.dropped = true;
  }
  /** Inventory: move/swap/merge backpack slot i onto slot j. The equipped item stays equipped. */
  moveSlot(i, j) {
    const inv = this.inv;
    if (i === j || !inv.slots[i] || j < 0 || j >= inv.slots.length || i < 0 || i >= inv.slots.length) return false;
    const a = inv.slots[i], b = inv.slots[j];
    if (b && a.kind === 'consumable' && b.kind === 'consumable' && a.type === b.type) {
      // same consumable → merge stacks
      const room = CONSUMABLES[b.type].stack - b.qty, take = Math.min(room, a.qty);
      if (take > 0) {
        b.qty += take; a.qty -= take;
        if (a.qty <= 0) { inv.slots[i] = null; if (inv.sel === i) inv.sel = j; if (this.using && this.using.slot === a) this.using.slot = b; }
        return true;
      }
    }
    inv.slots[i] = b; inv.slots[j] = a;
    if (inv.sel === i) inv.sel = j; else if (inv.sel === j) inv.sel = i;
    return true;
  }
  /** Inventory: sort backpack. mode: 'type' | 'rarity' | 'name'. Equipped item stays equipped. */
  sortSlots(mode = 'type') {
    const inv = this.inv;
    let held = inv.sel >= 0 ? inv.slots[inv.sel] : null;
    const name = (s) => (s.kind === 'weapon' ? WEAPONS[s.type].name : CONSUMABLES[s.type].name);
    const grp = (s) => (s.kind === 'weapon' ? 0 : CONSUMABLES[s.type].kind === 'shield' ? 1 : 2);
    const cmp = {
      type: (x, y) => grp(x) - grp(y) || (x.type < y.type ? -1 : x.type > y.type ? 1 : 0) || y.rarity - x.rarity || y.qty - x.qty,
      rarity: (x, y) => y.rarity - x.rarity || grp(x) - grp(y) || name(x).localeCompare(name(y)),
      name: (x, y) => name(x).localeCompare(name(y)) || y.rarity - x.rarity,
    }[mode] || ((x, y) => 0);
    // merge partial consumable stacks first
    const items = inv.slots.filter(Boolean);
    for (const s of items) {
      if (s.kind !== 'consumable' || s.qty <= 0) continue;
      for (const o of items) {
        if (o === s || o.kind !== 'consumable' || o.type !== s.type || o.qty <= 0 || s.qty <= 0) continue;
        const take = Math.min(CONSUMABLES[s.type].stack - s.qty, o.qty);
        if (take > 0) { s.qty += take; o.qty -= take; if (o.qty <= 0) { if (held === o) held = s; if (this.using && this.using.slot === o) this.using.slot = s; } }
      }
    }
    const list = items.filter((s) => s.qty > 0 || s.kind === 'weapon').sort(cmp);
    inv.slots = list.concat(new Array(inv.slots.length - list.length).fill(null));
    inv.sel = held ? inv.slots.indexOf(held) : inv.sel;
    if (held && inv.sel < 0) inv.sel = -1;
    return true;
  }
  canPickup(it) {
    const inv = this.inv, held = this.curItem();
    if (it.kind === 'ammo') return inv.ammo[it.type] < 999;
    if (it.kind === 'mat') return inv.mats[it.type] < 999;
    if (inv.slots.some((s) => !s)) return true;
    if (it.kind === 'consumable') {
      if (inv.slots.some((s) => s.kind === 'consumable' && s.type === it.type && s.qty < CONSUMABLES[s.type].stack)) return true;
      return !!held && !(held.kind === 'consumable' && held.type === it.type); // voller Stapel gegen vollen Stapel tauschen bringt nichts
    }
    return !!held;
  }
  pickup(it) {
    if (!this.items.has(it.id)) return;
    const inv = this.inv;
    if (it.kind === 'ammo' || it.kind === 'mat') {
      const pool = it.kind === 'ammo' ? inv.ammo : inv.mats, take = Math.min(999 - pool[it.type], it.qty);
      if (take <= 0) return; // voll: liegen lassen
      pool[it.type] += take;
      this.takeItem(it);
      if (it.qty > take) this.leaveRest(it, it.qty - take);
      SFX.sfxPickup();
      return;
    }
    if (it.kind === 'consumable') {
      const max = CONSUMABLES[it.type].stack; let left = it.qty;
      // erst angefangene Stapel auffüllen, dann freie Slots benutzen
      for (const s of inv.slots) if (left > 0 && s && s.kind === 'consumable' && s.type === it.type && s.qty < max) { const n = Math.min(max - s.qty, left); s.qty += n; left -= n; }
      for (let i = 0; i < inv.slots.length && left > 0; i++) if (!inv.slots[i]) { const n = Math.min(max, left); inv.slots[i] = { kind: it.kind, type: it.type, rarity: it.rarity, qty: n, mag: 0 }; left -= n; }
      if (left < it.qty) { this.takeItem(it); if (left > 0) this.leaveRest(it, left); SFX.sfxPickup(); return; }
    }
    let slot = inv.slots.findIndex((s) => !s);
    const fresh = { kind: it.kind, type: it.type, rarity: it.rarity, qty: it.qty, mag: it.mag ?? (it.kind === 'weapon' ? WEAPONS[it.type].mag : 0) };
    if (slot < 0) {
      if (!this.canPickup(it)) { this.hud.toast(inv.sel < 0 ? 'Backpack full! Select the item you want to swap' : 'Stack is full'); return; }
      // Rucksack voll: gegen den Gegenstand in der Hand tauschen
      slot = inv.sel;
      const old = inv.slots[slot];
      this.stopActions(); this.fireCd = Math.max(this.fireCd, 0.3);
      inv.slots[slot] = fresh;
      this.takeItem(it);
      this.throwItem({ ...old });
      SFX.sfxPickup();
      return;
    }
    inv.slots[slot] = fresh;
    if (inv.sel < 0 && it.kind === 'weapon') { if (this.buildMode || this.editing) inv.sel = slot; else this.selectSlot(slot); }
    this.takeItem(it);
    SFX.sfxPickup();
  }
  takeItem(it) { this.removeItem(it.id); send('take', it.id); }
  /** Was nicht mehr reinpasst, bleibt für alle sichtbar liegen. */
  leaveRest(it, qty) { this.dropItems([{ id: this.newItemId(), kind: it.kind, type: it.type, rarity: it.rarity, qty, mag: 0, x: it.x, y: it.y, z: it.z }]); }
  /** Inventory screen: drop (or split in half) the entry 'slot:i' | 'ammo:type' | 'mat:type'. Returns a label or null. */
  dropFromInventory(k, half = false) {
    const inv = this.inv, l = this.local;
    if (!l || !l.alive || this.over) return null;
    if (l.phase !== 'ground') { this.hud.toast("You can't drop items in the air"); return null; }
    const [t, a] = String(k).split(':');
    let item = null, label = '';
    if (t === 'slot') {
      const i = +a, s = inv.slots[i];
      if (!s) return null;
      label = s.kind === 'weapon' ? WEAPONS[s.type].name : CONSUMABLES[s.type].name;
      if (half) {
        if (s.kind !== 'consumable' || s.qty < 2) return null;
        const q = Math.floor(s.qty / 2); s.qty -= q;
        item = { kind: s.kind, type: s.type, rarity: s.rarity, qty: q, mag: 0 };
      } else {
        item = { kind: s.kind, type: s.type, rarity: s.rarity, qty: s.qty, mag: s.mag };
        inv.slots[i] = null;
        this.fixSelection();
      }
    } else if (t === 'ammo' || t === 'mat') {
      const pool = t === 'ammo' ? inv.ammo : inv.mats;
      const n = pool[a] | 0, q = half ? Math.floor(n / 2) : n;
      if (q <= 0) return null;
      pool[a] -= q;
      item = { kind: t, type: a, rarity: 0, qty: q, mag: 0 };
      label = t === 'mat' ? a : a + ' ammo';
    } else return null;
    this.throwItem(item);
    return label;
  }
  /** Nachladen und Heilen laufen weiter, auch wenn Inventar oder Karte offen sind. */
  tickActions(dt) {
    const inv = this.inv, l = this.local, cur = this.curItem(), R = this.reloading, U = this.using;
    if (R) {
      if (R.slot !== cur) this.reloading = null;
      else if ((R.t -= dt) <= 0) {
        const W = WEAPONS[cur.type], take = Math.max(0, Math.min(W.shells ? 1 : W.mag - cur.mag, inv.ammo[W.ammo]));
        cur.mag += take; inv.ammo[W.ammo] -= take;
        if (W.shells && cur.mag < W.mag && inv.ammo[W.ammo] > 0) { R.t += R.total; SFX.sfxShell(); } else this.reloading = null;
      }
    }
    if (U) {
      if (U.slot !== cur) this.using = null;
      else if ((U.t -= dt) <= 0) {
        const C = CONSUMABLES[cur.type];
        if (C.kind === 'heal') l.hp = Math.min(C.max, l.hp + C.heal); else l.shield = Math.min(C.max, l.shield + C.shield);
        this.using = null; SFX.sfxPickup();
        cur.qty--; if (cur.qty <= 0) { inv.slots[inv.sel] = null; this.fixSelection(); }
      }
    }
  }
  /** Was die Figur in der Hand hält (auch für die anderen Spieler). */
  syncHeld() {
    const cur = this.curItem(), w = this.local.weapon;
    w.type = cur ? cur.type : 'pickaxe'; w.rarity = cur && cur.kind === 'weapon' ? cur.rarity : 0;
  }

  // ---------------- local player update ----------------
  updateLocal(dt) {
    const l = this.local;
    const inv = this.inv;
    const mt = this.mt;
    const K = input.keys, P = input.pressed;
    const B0 = this.world.builds;
    // Umschauen: nur die Maus dreht die Kamera. Nach dem Match und nach einem Ruckler bleibt sie stehen.
    const sens = 0.0022 * settings.sens * (this.aiming ? (this.curItem() && WEAPONS[this.curItem().type]?.scope ? 0.55 : 1) * settings.adsSens : 1);
    if (!this.mapOpen && !this.paused && !this.invOpen && !this.wheel && !this.over && !this.app.hitch) {
      this.camYaw -= input.dx * sens;
      this.camPitch = clamp(this.camPitch - input.dy * sens * (settings.invertY ? -1 : 1), -1.35, 1.25);
    }
    if ((input.padLX || input.padLY) && !this.mapOpen && !this.paused && !this.invOpen && !this.wheel && !this.over && !this.app.hitch) {
      const adsF = this.aiming ? (this.curItem() && WEAPONS[this.curItem().type]?.scope ? 0.55 : 1) * settings.padAdsSens : 1;
      const r = 3 * settings.padSens * adsF * dt;
      this.camYaw -= input.padLX * r;
      this.camPitch = clamp(this.camPitch - input.padLY * r * (settings.padInvertY ? -1 : 1), -1.35, 1.25);
    }
    if (!l.alive) { if (this.emote) this.stopEmote(); return; }
    if (!this.emote) { l.yaw = this.camYaw; l.pitch = this.camPitch; }
    const fwd = clamp((K.has(KB.forward) ? 1 : 0) - (K.has(KB.back) ? 1 : 0) - input.padY, -1, 1);
    const str = clamp((K.has(KB.right) ? 1 : 0) - (K.has(KB.left) ? 1 : 0) + input.padX, -1, 1);
    const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw);
    let wx = -sy * fwd + cy * str, wz = -cy * fwd - sy * str;
    const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
    if (this.mapOpen || this.paused || this.invOpen || this.reviving || (l.downed && l.revive)) { wx = wz = 0; }
    if (this.pings && !this.mapOpen && !this.paused && !this.invOpen && !l.downed) {
      if (P.has(KB.ping)) this.pings.aim('p');
      if (P.has(KB.marker)) this.pings.aim('m');
    }

    if (l.phase === 'bus') {
      this.busPos(mt, l.pos);
      if ((P.has(KB.jump) && mt > 2 && this.overIsland(l.pos)) || mt > this.busDur - 1) this.jumpFromBus(l);
      return;
    }
    if (l.phase === 'sky') l.dive = clamp(-this.camPitch * 1.2, 0, 1) * (fwd > 0 ? 1 : 0.3);
    // slide: crouch while running (Fortnite Chapter 3+)
    if (l.mantleCd > 0) l.mantleCd -= dt;
    if (this.slideCd > 0) this.slideCd -= dt;
    if (l.phase !== 'ground') l.slide = null;
    if (P.has(KB.crouch) && !l.downed && !this.reviving && !this.paused && !this.invOpen && l.phase === 'ground' && l.onGround && !l.slide && !l.mantle && !(this.slideCd > 0) && Math.hypot(l.vel.x, l.vel.z) > 5.6 && fwd > 0) this.startSlide(l);
    if (l.slide && (!K.has(KB.crouch) || l.slide.sp < 4.2)) { l.slide = null; this.slideCd = 0.3; }
    l.crouch = (K.has(KB.crouch) || !!l.slide || !!this.reviving) && l.phase === 'ground' && !l.downed;
    this.moveEnt(l, wx, wz, K.has(KB.jump) && !this.paused && !this.invOpen && !l.downed && !this.reviving, dt);
    // mantle: grab ledges when jumping/falling into them while moving forward
    if (l.phase === 'ground' && !l.downed && !l.onGround && !l.mantle && fwd > 0 && !this.paused && !this.invOpen && l.vel.y < 7 && !(l.mantleCd > 0)) this.tryMantle(l, -sy, -cy);
    if (l.phase !== 'ground') { SFX.setWind(clamp(l.speed / 30 + (l.phase === 'sky' ? 0.6 : 0.3), 0, 1)); return; }
    SFX.setWind(0);
    // footsteps
    if (l.onGround && l.speed > 2 && !l.slide && !l.mantle) { this.stepT -= dt * l.speed / 7; if (this.stepT <= 0) { this.stepT = 0.36; SFX.sfxStep(this.surfaceOf(l), null, l.crouch ? 0.5 : 1); } }

    this.localStorm(dt);
    if (!l.alive) return;
    if (l.downed) { if (this.invOpen) this.hud.invUI.close(); this.prompt = null; this.aiming = false; this.buildMode = false; l.weapon.type = 'pickaxe'; return; }
    if (this.duo && this.updateRevive(dt)) return;
    if (this.paused || this.mapOpen || this.invOpen) { this.aiming = false; B0.showGhost(null); this.tickActions(dt); this.fireCd -= dt; this.syncHeld(); if (this.wheel) { this.wheel = null; this.hud.emoteWheel(false); } return; }
    const EW = this.app.lobby?.profile?.wheel || EMOTES.slice(0, 6).map((e) => e.id), keysSlots = EW.map((_, i) => 'Digit' + (i + 1));
    // emote wheel: hold the emote key, flick the mouse toward an emote and release (or tap + click / 1-6)
    if (P.has(KB.emote) && !this.wheel && l.onGround) { this.wheel = { x: 0, y: 0, sel: -1, t: 0, sticky: false }; this.hud.emoteWheel(true, -1); SFX.sfxClick(); }
    else if (this.wheel) {
      const w = this.wheel;
      w.t += dt; w.x += input.dx; w.y += input.dy;
      const r = Math.hypot(w.x, w.y);
      if (r > 28) { const a = Math.atan2(w.x, -w.y); w.sel = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2 / EW.length)) % EW.length; if (r > 110) { w.x *= 110 / r; w.y *= 110 / r; } }
      let pick = false, close = false;
      keysSlots.forEach((k, i) => { if (P.has(k)) { w.sel = i; pick = true; } });
      if (input.lmbPressed && w.sel >= 0) pick = true;
      if (input.rmbPressed) close = true;
      if (!K.has(KB.emote) && !w.sticky) { if (w.sel >= 0) pick = true; else if (w.t < 0.35) w.sticky = true; else close = true; }
      if (w.sticky && P.has(KB.emote)) { if (w.sel >= 0) pick = true; else close = true; }
      this.hud.emoteWheel(true, w.sel);
      if (pick || close) {
        this.wheel = null; this.hud.emoteWheel(false);
        if (pick && w.sel >= 0) this.startEmote(EW[w.sel]);
        this.fireCd = Math.max(this.fireCd, 0.2);
      }
      return;
    }
    if (this.emote) {
      const keyPressed = [...P].some((k) => k !== KB.emote);
      if (wl > 0.01 || keyPressed || input.lmbPressed || input.rmbPressed || !l.avatar.emote || !l.onGround) this.stopEmote();
      else { this.buildMode = false; B0.showGhost(null); return; }
    }
    // slots
    [KB.slot1, KB.slot2, KB.slot3, KB.slot4, KB.slot5].forEach((k, i) => { if (P.has(k)) this.selectSlot(i); });
    if (P.has(KB.pickaxe)) this.selectSlot(-1);
    if (input.wheel && !this.buildMode) {
      const order = [-1, 0, 1, 2, 3, 4];
      let idx = order.indexOf(inv.sel);
      for (let k = 0; k < 6; k++) { idx = (idx + input.wheel + 6) % 6; if (order[idx] === -1 || inv.slots[order[idx]]) break; }
      this.selectSlot(order[idx]);
    }
    const bkeys = { [KB.wall]: 'wall', [KB.floor]: 'floor', [KB.stair]: 'stair', [KB.cone]: 'cone' };
    for (const [k, t] of Object.entries(bkeys)) if (P.has(k)) {
      if (this.editing) this.endEdit(true);
      if (this.buildMode && this.buildType === t && k === KB.wall) { this.buildMode = false; }
      else { this.buildMode = true; this.buildType = t; this.reloading = null; this.using = null; }
      SFX.sfxClick();
    }
    // edit mode (G): edit own structures like in Fortnite
    const B = this.world.builds;
    this.editTarget = this.editing ? this.editing.piece : this.findEditTarget();
    if (P.has(KB.edit) || (settings.editOnRelease && this.editing && this.editing.armed && !input.lmb)) {
      if (this.editing) this.endEdit(true);
      else if (this.editTarget) this.beginEdit(this.editTarget);
    }
    if (this.editing) { this.updateEdit(dt); return; }

    // build mode
    if (this.buildMode) {
      this.aiming = false;
      if (input.rmbPressed) { const ms = ['wood', 'stone', 'metal']; inv.mat = ms[(ms.indexOf(inv.mat) + 1) % 3]; SFX.sfxClick(); }
      if (P.has(KB.rotate)) { this.buildRot = (this.buildRot + 1) & 3; SFX.sfxClick(); } // rotate stairs (key is rebindable in settings)
      const plc = B.placement(this.buildType, l.pos, this.camYaw, this.camPitch, this.buildRot);
      const key = BuildSystem.key(plc.type, plc.ix, plc.iy, plc.iz, plc.dir);
      const valid = B.canPlace(plc) && inv.mats[inv.mat] >= 10;
      B.showGhost(this.buildType, plc, valid);
      this.ghostPlc = plc;
      if (input.lmb && valid && this.fireCd <= 0) {
        inv.mats[inv.mat] -= 10;
        B.add({ ...plc, mat: inv.mat, owner: this.selfId });
        send('build', { ...plc, mat: inv.mat, key });
        SFX.sfxBuild(inv.mat);
        this.stats.built++;
        this.fireCd = 0.12;
      }
      this.fireCd -= dt;
      return;
    }
    B.showGhost(null);

    const cur = this.curItem();
    const wtype = cur && cur.kind === 'weapon' ? cur.type : cur ? null : 'pickaxe';
    this.fireCd -= dt;
    this.aiming = input.rmb && !!wtype && wtype !== 'pickaxe';
    this.fireBuf = input.lmbPressed ? 0.16 : Math.max(0, (this.fireBuf || 0) - dt); // Klick kurz merken: kein verschluckter Schuss
    if (cur && cur.kind === 'weapon') {
      const W = WEAPONS[cur.type];
      if ((P.has(KB.reload) || cur.mag <= 0) && !this.reloading && cur.mag < W.mag && inv.ammo[W.ammo] > 0) {
        const t = W.reload[cur.rarity] / (W.shells ? W.mag : 1); // Schrotpatronen einzeln
        this.reloading = { t, total: t, slot: cur };
        SFX.sfxReload(cur.type);
      }
      const q = this.burstQ;
      if (q) {
        q.t -= dt;
        if (q.slot !== cur || this.reloading || cur.mag <= 0 || mt > q.until) this.burstQ = null;
        else if (q.t <= 0) {
          this.shootLocal(cur, true);
          q.t += W.burstDelay;
          if (--q.left <= 0) this.burstQ = null;
        }
      }
      const wantFire = W.auto ? input.lmb || this.fireBuf > 0 : this.fireBuf > 0;
      if (wantFire && W.shells && this.reloading && cur.mag > 0) this.reloading = null; // Nachladen durch Schießen abbrechen
      if (input.lmbPressed && cur.mag <= 0 && inv.ammo[W.ammo] <= 0) { SFX.sfxDry(); this.hud.toast('Out of ammo'); }
      if (wantFire && this.fireCd <= 0 && !this.burstQ && !this.reloading && cur.mag > 0) {
        this.fireCd = 1 / W.rof; this.fireBuf = 0;
        this.shootLocal(cur);
        if (W.burst) this.burstQ = { slot: cur, left: W.burst - 1, t: W.burstDelay, until: mt + 0.5 };
      }
    } else if (wtype === 'pickaxe') {
      if (input.lmb && this.fireCd <= 0) {
        this.fireCd = 1 / WEAPONS.pickaxe.rof;
        l.avatar.swing = 1;
        this.swingPickaxe(l);
      }
    } else if (cur && cur.kind === 'consumable') {
      const C = CONSUMABLES[cur.type];
      if (input.lmbPressed && !this.using) {
        const full = C.kind === 'heal' ? l.hp >= C.max : l.shield >= C.max;
        if (full) this.hud.toast(C.kind === 'heal' ? 'Health is full' : 'Shield is full');
        else { this.using = { slot: cur, t: C.time, total: C.time }; SFX.sfxHeal(); }
      }
    }
    this.tickActions(dt);

    // interact / pickups
    this.prompt = null;
    let nearest = null, nd = 2.6;
    for (const it of this.items.values()) {
      const d = Math.hypot(it.x - l.pos.x, it.z - l.pos.z);
      if (Math.abs(it.y - l.pos.y) > 2) continue;
      if (it.dropped && d > 2.3) it.dropped = false; // selbst Weggeworfenes erst wieder einsammeln, wenn man weg war
      if ((it.kind === 'ammo' || it.kind === 'mat') && !it.dropped) { if (d < 1.6) this.pickup(it); continue; }
      if (d < nd) { nd = d; nearest = it; }
    }
    let nearChest = null, cd = 2.6, chestDist = 99;
    for (const c of this.chests) {
      const d = Math.hypot(c.x - l.pos.x, c.z - l.pos.z);
      if (!c.open && Math.abs(c.y - l.pos.y) < 3) chestDist = Math.min(chestDist, d);
      if (!c.open && d < cd && Math.abs(c.y - l.pos.y) < 2) { cd = d; nearChest = c; }
    }
    SFX.setChest(clamp(1 - chestDist / 14, 0, 1) * 0.6);
    if (nearChest && (!nearest || cd < nd)) {
      this.prompt = { kind: 'chest', progress: this.chestOpen ? 1 - this.chestOpen.t / 0.5 : 0 };
      if (K.has(KB.interact)) {
        if (!this.chestOpen || this.chestOpen.c !== nearChest) this.chestOpen = { c: nearChest, t: 0.5 };
        this.chestOpen.t -= dt;
        if (this.chestOpen.t <= 0) { this.openChest(nearChest); this.chestOpen = null; }
      } else this.chestOpen = null;
    } else if (nearest) {
      this.prompt = { kind: 'item', item: nearest, full: !this.canPickup(nearest) || ((nearest.kind === 'weapon' || nearest.kind === 'consumable') && !inv.slots.some((s) => !s || (s.kind === 'consumable' && s.type === nearest.type && s.qty < CONSUMABLES[s.type].stack))) };
      if (P.has(KB.interact)) this.pickup(nearest);
    } else {
      const s = this.sprites.nearby(l.pos);
      if (s) {
        this.prompt = { kind: 'sprite', sprite: s, info: this.sprites.info(s) };
        if (P.has(KB.interact)) this.sprites.collect(s);
      }
    }

    if (this.nearDown) this.prompt = { kind: 'revive', e: this.nearDown };

    // equipped weapon for avatar/net
    this.syncHeld();
  }

  // Sturm wirkt immer, auch beim Bauen, am Boden oder mit offenem Inventar
  localStorm(dt) {
    const l = this.local;
    this.stormTick -= dt;
    const st = this.storm.state;
    if (this.storm.outside(l.pos.x, l.pos.z)) {
      SFX.setStorm(1);
      if (this.stormTick <= 0) { this.stormTick = 1; this.takeDamage(l, st.dmg, null, 'storm', false, true); this.hud.damageNumber(_v.copy(l.pos).setY(l.pos.y + 2), st.dmg, false, false, true); }
    } else SFX.setStorm(0);
  }

  swingPickaxe(e) {
    const o = this.camera.position.clone();
    this.camera.getWorldDirection(_dir);
    const headDist = Math.max(0, _v.copy(e.pos).setY(e.pos.y + 1.5).sub(o).dot(_dir));
    o.addScaledVector(_dir, headDist);
    const h = this.hitscan(o, _dir.clone(), WEAPONS.pickaxe.range + 0.6, e);
    if (h.kind === 'none' || h.kind === 'terrain') { SFX.sfxPickaxe(null); return; }
    const end = o.clone().addScaledVector(_dir, h.t);
    if (h.kind === 'ent') {
      this.dealDamage(h.ent, 20, e, 'pickaxe', false);
      this.hud.damageNumber(end, 20, false, h.ent.shield > 0); SFX.sfxHitmarker(false);
      return;
    }
    if (h.kind === 'piece') {
      const p = h.piece;
      const crit = Math.random() < 0.35;
      const d = crit ? 100 : WEAPONS.pickaxe.bdmg;
      const pp = this.damagePiece(p.key, d);
      if (p.world) { const g = crit ? 12 : 6; this.inv.mats[p.mat] = Math.min(999, this.inv.mats[p.mat] + g); this.hud.matGain(p.mat, g); this.stats.mats += g; }
      if (pp && pp.hp > 0) this.hud.pieceHp(pp);
      SFX.sfxPickaxe(p.mat); if (crit) SFX.sfxCrit();
      this.burst(end, 0xd0b080, 4, 3, 0.4);
      return;
    }
    if (h.kind === 'res') {
      const r = h.res;
      const crit = Math.random() < 0.35;
      this.damageRes(r.id, crit ? 100 : 50);
      const g = (r.kind === 'tree' ? 10 : r.kind === 'rock' ? 9 : 8) * (crit ? 2 : 1);
      this.inv.mats[r.mat] = Math.min(999, this.inv.mats[r.mat] + g);
      this.hud.matGain(r.mat, g); this.stats.mats += g;
      this.hud.pieceHp({ hp: Math.max(0, r.hp), maxHp: r.maxHp });
      SFX.sfxPickaxe(r.mat); if (crit) SFX.sfxCrit();
      r.shake = 0.3;
      this.burst(end, r.kind === 'tree' ? 0x8a6a3a : 0x9a9a9a, 5, 3, 0.4);
    }
  }

  jumpFromBus(e) {
    e.phase = 'sky';
    this.busPos(this.mt, e.pos);
    e.pos.y -= 4;
    e.vel.set(0, -5, 0);
    e.avatar.root.visible = !e.isLocal;
    if (e.isLocal) { e.avatar.root.visible = true; SFX.sfxClick(); }
  }

  // ---------------- bots (host) ----------------
  updateBots(dt) {
    const mt = this.mt;
    for (const b of this.bots) {
      if (!b.alive) continue;
      const ai = b.ai;
      if (this.duo) ai.lead = this.leadOf(b);
      if (b.phase === 'bus') {
        this.busPos(mt, b.pos);
        if (ai.lead && !ai.lead.isBot && ai.jumpAt > 1e8 && ai.lead.phase !== 'bus') ai.jumpAt = mt + 0.5; // springt mit dem Partner ab
        if ((mt > ai.jumpAt && this.overIsland(b.pos)) || mt > this.busDur - 1) this.jumpFromBus(b);
        continue;
      }
      if (b.phase === 'sky' || b.phase === 'glide') {
        if (ai.lead && !ai.lead.isBot && ai.lead.alive && ai.lead.phase !== 'bus') ai.land = { x: ai.lead.pos.x + 2.5 * (ai.slot || 1), z: ai.lead.pos.z + 2.5 };
        const dx = ai.land.x - b.pos.x, dz = ai.land.z - b.pos.z, d = Math.hypot(dx, dz);
        b.yaw = Math.atan2(-dx, -dz);
        b.dive = d < 120 ? 1 : 0.4;
        this.moveEnt(b, d > 3 ? dx / d : 0, d > 3 ? dz / d : 0, false, dt);
        if (b.phase === 'ground') ai.goal = null;
        continue;
      }
      if (this.duo && this.botDuo(b, dt, mt)) continue;
      this.botGround(b, dt, mt);
    }
  }

  botGround(b, dt, mt) {
    const ai = b.ai;
    if (b.emoteUntil > mt && mt - ai.lastHurt > 0.5) { b.speed = 0; this.moveEnt(b, 0, 0, false, dt); return; }
    b.emoteId = null;
    const st = this.storm.state;
    ai.think -= dt; ai.fireCd -= dt; ai.buildCd -= dt; ai.reload -= dt; ai.strafeT -= dt;
    if (ai.think <= 0) {
      ai.think = 0.35 + Math.random() * 0.2;
      // find target
      const range = b.weapon.type === 'pickaxe' ? 12 : 75;
      let best = null, bd = range;
      for (const e of this.ents.values()) {
        if (e === b || !e.alive || e.phase !== 'ground' || this.sameTeam(e, b)) continue;
        const d = e.pos.distanceTo(b.pos) + (e.downed ? 55 : 0); // wer schon liegt, ist selten das erste Ziel
        if (d < bd) { bd = d; best = e; }
      }
      if (ai.hurtBy && ai.hurtBy.alive && ai.hurtBy.pos.distanceTo(b.pos) < 110 && mt - ai.lastHurt < 6 && !this.sameTeam(ai.hurtBy, b) && !(ai.hurtBy.downed && best)) best = ai.hurtBy;
      if (ai.help && mt - ai.lastHurt > 1.6) best = null; // erst dem Partner helfen
      if (best) {
        _v.set(b.pos.x, b.pos.y + 1.6, b.pos.z);
        _dir.set(best.pos.x, best.pos.y + 1.2, best.pos.z).sub(_v);
        const dist = _dir.length(); _dir.normalize();
        const h = this.world.raycast(_v, _dir, dist);
        ai.los = !h || h.t > dist - 0.6;
        ai.target = ai.los || ai.target === best ? best : null;
        if (!ai.los && Math.random() < 0.5) ai.target = null;
      } else ai.target = null;
      if (ai.target !== ai.seen) { ai.seen = ai.target; ai.react = mt + 0.6 + (1 - ai.skill) * 0.7; }
      else if (ai.target && !ai.los) ai.react = Math.max(ai.react, mt + 0.4);
      // goals
      if (!ai.goal || Math.hypot(ai.goal.x - b.pos.x, ai.goal.z - b.pos.z) < 3) ai.goal = this.botGoal(b);
      if (st.shown && this.storm.outsideNext(b.pos.x, b.pos.z, 10) && (st.status === 'shrink' || st.timeLeft < 45)) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * st.nr * 0.6;
        if (this.storm.outsideNext(ai.goal.x, ai.goal.z, 10)) ai.goal = { x: st.nx + Math.cos(a) * r, z: st.nz + Math.sin(a) * r };
      }
      if (this.duo && !ai.help && ai.lead && !ai.target && Math.hypot(ai.lead.pos.x - ai.goal.x, ai.lead.pos.z - ai.goal.z) > (ai.lead.isBot ? 28 : 16)) ai.goal = this.followGoal(b) || ai.goal;
      if (b.weapon.type === 'pickaxe' && !ai.target && !ai.help) {
        let wi = null, wd = 45;
        for (const it of this.items.values()) {
          if (it.kind !== 'weapon') continue;
          const d = Math.hypot(it.x - b.pos.x, it.z - b.pos.z);
          if (d < wd && Math.abs(it.y - b.pos.y) < 6) { wd = d; wi = it; }
        }
        if (wi) ai.goal = { x: wi.x, z: wi.z, item: wi.id };
      }
      if (ai.help) ai.goal = { x: ai.help.pos.x, z: ai.help.pos.z };
      // heal when safe
      if (mt - ai.lastHurt > 7 && !ai.target) { if (b.hp < 100) b.hp = Math.min(100, b.hp + 8); else if (b.shield < 50 && Math.random() < 0.3) b.shield = Math.min(100, b.shield + 10); }
      // stuck check
      if (ai.lastPos.distanceTo(b.pos) < 0.4 && !ai.target) { ai.stuck++; if (ai.stuck > 4) { ai.goal = this.botGoal(b); ai.stuck = 0; } }
      else ai.stuck = 0;
      ai.lastPos.copy(b.pos);
    }
    // pick up items
    ai.pickT -= dt;
    if (ai.pickT <= 0) {
      ai.pickT = 0.3;
      for (const it of this.items.values()) {
        if (Math.hypot(it.x - b.pos.x, it.z - b.pos.z) > 1.8 || Math.abs(it.y - b.pos.y) > 2) continue;
        if (it.kind === 'weapon' && (b.weapon.type === 'pickaxe' || it.rarity > b.weapon.rarity + 1)) {
          b.weapon = { type: it.type, rarity: it.rarity }; ai.mag = WEAPONS[it.type].mag;
          this.takeItem(it); ai.goal = null; break;
        }
        if (it.kind === 'consumable' && Math.random() < 0.5) {
          const C = CONSUMABLES[it.type];
          if (C.kind === 'shield' && b.shield < C.max) { b.shield = Math.min(C.max, b.shield + C.shield * it.qty); this.takeItem(it); break; }
          if (C.kind === 'heal' && b.hp < C.max) { b.hp = Math.min(C.max, b.hp + C.heal * it.qty); this.takeItem(it); break; }
        }
      }
    }
    let wx = 0, wz = 0, jump = false;
    b.building = false;
    const T = ai.target;
    if (T && T.alive) {
      const dx = T.pos.x - b.pos.x, dz = T.pos.z - b.pos.z, d = Math.hypot(dx, dz);
      const want = Math.atan2(-dx, -dz);
      b.yaw += angDiff(b.yaw, want) * Math.min(1, dt * (3 + ai.skill * 5));
      b.pitch = Math.atan2(T.pos.y - b.pos.y, d);
      const W = WEAPONS[b.weapon.type];
      const ideal = (W && W.type === 'Shotgun') || b.weapon.type === 'knockback' || b.weapon.type === 'pickaxe' ? 3 : W && W.scope ? 45 : 18;
      const fx = dx / (d || 1), fz = dz / (d || 1);
      const k = d > ideal + 4 ? 1 : d < ideal - 4 ? -0.6 : 0;
      if (ai.strafeT <= 0) { ai.strafeT = 0.6 + Math.random() * 1.2; ai.strafe = Math.random() < 0.5 ? 1 : -1; if (Math.random() < 0.25) jump = true; }
      wx = fx * k + -fz * ai.strafe * 0.8; wz = fz * k + fx * ai.strafe * 0.8;
      const aligned = Math.abs(angDiff(b.yaw, want)) < 0.15;
      if (b.weapon.type === 'pickaxe') {
        if (d < 2.5 && ai.fireCd <= 0) { ai.fireCd = 0.7; this.dealDamage(T, 20 * 0.6, b, 'pickaxe', false); b.avatar.swing = 1; }
      } else if (aligned && ai.los && mt >= ai.react && ai.fireCd <= 0 && ai.reload <= 0) {
        ai.fireCd = 1 / W.rof * (1.5 + (1 - ai.skill) * 1.7);
        if (!W.auto) ai.fireCd += 0.15;
        this.botShoot(b, T, d);
        if (W.burst) ai.burst = { left: W.burst - 1, t: W.burstDelay, type: b.weapon.type };
      }
      const q = ai.burst;
      if (q) {
        q.t -= dt;
        if (q.type !== b.weapon.type || ai.reload > 0 || !ai.los) ai.burst = null;
        else if (q.t <= 0) {
          this.botShoot(b, T, d, true);
          q.t += W.burstDelay;
          if (--q.left <= 0) ai.burst = null;
        }
      }
      // panic build when hurt
      if (mt - ai.lastHurt < 0.6 && ai.buildCd <= 0 && ai.mats >= 10 && Math.random() < 0.5 * ai.skill + 0.15) {
        ai.buildCd = 2 + Math.random() * 3;
        this.botBuild(b, Math.random() < 0.6 ? 'wall' : 'stair');
      }
    } else if (ai.goal) {
      const dx = ai.goal.x - b.pos.x, dz = ai.goal.z - b.pos.z, d = Math.hypot(dx, dz);
      if (d > 1) { wx = dx / d; wz = dz / d; }
      const want = Math.atan2(-dx, -dz);
      b.yaw += angDiff(b.yaw, want) * Math.min(1, dt * 5);
      b.pitch *= 0.9;
      if (ai.stuck > 1) jump = true;
      // jump over small obstacles
      _v.set(b.pos.x + wx * 1.2, 0, b.pos.z + wz * 1.2);
      if (this.world.groundAt(_v.x, _v.z, b.pos.y + 3, 3) > b.pos.y + 0.8) jump = true;
    }
    this.moveEnt(b, wx, wz, jump, dt);
    if (this.botStorm(b, dt) && !T) ai.goal = { x: this.storm.state.x, z: this.storm.state.z };
  }
  botStorm(b, dt) {
    if (!b.alive || !this.storm.outside(b.pos.x, b.pos.z)) return false;
    const ai = b.ai;
    ai.stormT = (ai.stormT || 0) - dt;
    if (ai.stormT <= 0) { ai.stormT = 1; this.takeDamage(b, this.storm.state.dmg, null, 'storm', false, true); }
    return true;
  }

  botShoot(b, T, d, quiet = false) {
    const ai = b.ai, W = WEAPONS[b.weapon.type];
    ai.mag--;
    if (ai.mag <= 0) { ai.reload = W.reload[b.weapon.rarity]; ai.mag = W.mag; }
    const o = new THREE.Vector3(b.pos.x, b.pos.y + 1.55, b.pos.z);
    const tgt = new THREE.Vector3(T.pos.x, T.pos.y + (T.downed ? 0.5 : Math.random() < 0.05 * ai.skill ? 1.72 : 1.1), T.pos.z);
    const dir = tgt.sub(o).normalize();
    const err = (0.045 + (1 - ai.skill) * 0.085) * (1 + d / 60) * (T.speed > 3 ? 1.4 : 1);
    dir.x += (Math.random() - 0.5) * err * 2; dir.y += (Math.random() - 0.5) * err * 2; dir.z += (Math.random() - 0.5) * err * 2;
    dir.normalize();
    o.addScaledVector(dir, 0.6);
    this.fireWeapon(b, o, dir, b.weapon.type, b.weapon.rarity, false, 0.6, quiet);
    b.avatar.recoil = 1;
    if (!quiet) SFX.sfxShot(b.weapon.type, b.pos);
  }

  botGoal(b) {
    const f = this.followGoal(b); if (f) return f;
    const st = this.storm.state;
    const cx = st.shown ? st.nx : b.pos.x, cz = st.shown ? st.nz : b.pos.z;
    const r = st.shown ? st.nr * 0.8 : 60;
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (this.world.heightAt(x, z) > 1) return { x, z };
    }
    return { x: cx, z: cz };
  }

  botBuild(b, type) {
    const B = this.world.builds;
    const plc = B.placement(type, b.pos, b.yaw, 0);
    const key = BuildSystem.key(plc.type, plc.ix, plc.iy, plc.iz, plc.dir);
    if (B.has(key)) return;
    b.ai.mats -= 10;
    B.add({ ...plc, mat: 'wood', owner: b.id });
    send('build', { ...plc, mat: 'wood', key });
    SFX.sfxBuild('wood', b.pos);
    b.building = true;
  }

  // ---------------- remote interpolation ----------------
  updateRemote(dt) {
    const now = performance.now();
    for (const e of this.ents.values()) {
      if (e.isLocal || (e.isBot && this.isHost)) continue;
      if (!e.alive) continue;
      const k = 1 - Math.exp(-14 * dt);
      if (e.phase === 'bus') { this.busPos(this.mt, e.pos); continue; }
      e.pos.lerp(e.tpos, k);
      e.yaw += angDiff(e.yaw, e.tyaw) * k;
      if (e.human && e.everSeen && now - e.lastSeen > 15000) { e.alive = false; e.avatar.root.visible = false; this.addFeed(`<b>${esc(e.name)}</b> disconnected`); this.checkEnd(); }
    }
    // humans who never connected
    if (this.mt > 25) for (const e of this.ents.values()) if (e.human && !e.isLocal && !e.everSeen && e.alive) { e.alive = false; this.checkEnd(); }
  }

  surfaceOf(e) {
    const W = this.world, th = W.heightAt(e.pos.x, e.pos.z);
    if (e.pos.y - th > 0.3) { const p = W.builds.surfacePiece ? W.builds.surfacePiece(e.pos) : null; return p && p.mat === 'stone' ? 'stone' : p && p.mat === 'metal' ? 'stone' : 'wood'; }
    if (W.snowAt && W.snowAt(e.pos.x, e.pos.z) > 0.5 && !(W.roadDist && W.roadDist(e.pos.x, e.pos.z) < 3)) return 'snow';
    return W.roadDist && W.roadDist(e.pos.x, e.pos.z) < 3 ? 'stone' : 'grass';
  }

  updateAvatars(dt) {
    const cam = this.camera.position;
    for (const e of this.ents.values()) {
      const a = e.avatar;
      if (!e.alive && e.dieT > 0) { e.dieT -= dt; a.root.visible = e.dieT > 0; a.die(dt, 1 - e.dieT / DIE_T); continue; }
      if (!e.alive || e.phase === 'bus') { a.root.visible = false; continue; }
      if (e.isLocal) {
        a.root.visible = !(this.aiming && this.curItem() && WEAPONS[this.curItem().type]?.scope);
      } else {
        const d = cam.distanceTo(e.pos);
        a.root.visible = d < 320;
        if (!a.root.visible) continue;
      }
      a.root.position.copy(e.pos);
      a.root.rotation.y = e.yaw;
      if (!e.isLocal && e.phase === 'ground' && e.speed > 2 && !e.crouch && !e.mantleNet) {
        e.stepT = (e.stepT ?? Math.random() * 0.36) - dt * e.speed / 7;
        if (e.stepT <= 0) { e.stepT = 0.36; if (cam.distanceTo(e.pos) < 38) SFX.sfxStep(this.surfaceOf(e), e.pos); }
      }
      a.setWeapon(e.weapon.type, e.weapon.rarity);
      if (!e.isLocal && (e.emoteId || null) !== (a.netEmote || null)) { a.netEmote = e.emoteId || null; if (e.emoteId) a.playEmote(e.emoteId); else a.stopEmote(); }
      a.update(dt, { speed: e.speed, air: e.isLocal || (e.isBot && this.isHost) ? !e.onGround && e.phase === 'ground' : e.phase === 'ground' && e.tpos && e.tpos.y - this.world.groundAt(e.tpos.x, e.tpos.z, e.tpos.y + 0.5, 0.6) > 0.6, phase: e.phase, pitch: e.pitch, crouch: e.crouch, slide: !!(e.slide || e.slideNet), mantle: !!(e.mantle || e.mantleNet), building: e.isLocal ? this.buildMode || !!this.editing : e.building, dive: e.dive, reload: e.isLocal ? !!this.reloading : !!e.reloadingNet, use: e.isLocal ? !!this.using : !!e.useNet, aim: e.isLocal && this.aiming, downed: !!e.downed, revive: e.isLocal ? !!this.reviving : !!e.rv });
    }
  }

  updateItems(dt, t) {
    const cam = this.camera.position;
    this._itemTick = (this._itemTick || 0) - dt;
    const check = this._itemTick <= 0;
    if (check) this._itemTick = 0.4;
    for (const it of this.items.values()) {
      if (check) {
        const d = Math.hypot(it.x - cam.x, it.z - cam.z);
        if (d < 70 && !it.mesh) this.makeItemMesh(it);
        if (it.mesh) it.mesh.visible = d < 80;
      }
      if (it.mesh && it.mesh.visible) {
        const m = it.mesh.userData.model;
        m.rotation.y = t * 1.2 + it.bob;
        m.position.y = 0.25 + Math.sin(t * 2.4 + it.bob) * 0.08;
        const u = it.mesh.userData, w = 0.5 + 0.5 * Math.sin(t * 2.2 + it.bob);
        u.pool.material.opacity = u.pBase * (0.78 + 0.22 * w);
        u.ring.material.opacity = u.rBase * (0.7 + 0.3 * w);
        u.halo.material.opacity = u.hBase * (0.72 + 0.28 * w);
      }
    }
    for (const c of this.chests) {
      if (c.open) continue;
      const g = c.mesh.userData.glow;
      g.material.opacity = 0.25 + Math.sin(t * 4) * 0.1;
      if (check) c.mesh.visible = Math.hypot(c.x - cam.x, c.z - cam.z) < 120;
    }
    // shake trees when harvested
    const W = this.world;
    for (const r of W.resNearby(cam.x, cam.z, 2)) {
      if (!(r.shake > 0) || r.kind !== 'tree') continue;
      r.shake -= dt;
      const m = r.m0.clone();
      if (r.shake > 0) m.elements[12] += Math.sin(t * 70) * r.shake * 0.35;
      W.trunks.setMatrixAt(r.inst, m); (r.pine ? W.pines : W.leaves).setMatrixAt(r.inst, m);
      W.trunks.instanceMatrix.needsUpdate = true; (r.pine ? W.pines : W.leaves).instanceMatrix.needsUpdate = true;
    }
  }

  // ---------------- camera ----------------
  updateCamera(dt) {
    const cam = this.camera;
    const l = this.local;
    let target = l;
    if (!l.alive || this.over) {
      if (!l.alive && this.duo && !(this.spectate?.alive && this.sameTeam(this.spectate, l))) this.spectate = this.nearestMate(l, (m) => this.standing(m)) || this.nearestMate(l, (m) => m.alive) || this.spectate;
      if (this.spectate && this.spectate.alive) target = this.spectate;
      else if (!l.alive) { const alive = [...this.ents.values()].filter((e) => e.alive && e.phase !== 'bus'); this.spectate = alive.length ? alive[Math.floor(Math.random() * alive.length)] : null; if (this.spectate) target = this.spectate; }
    }
    const cur = this.curItem();
    const scope = this.aiming && cur && WEAPONS[cur.type]?.scope;
    const bf = settings.fov;
    let fov = scope ? 22 : this.aiming ? bf * 0.74 : bf;
    let dist = this.aiming ? 1.9 : 3.3, side = 0.75, up = 1.7;
    if (target.phase === 'bus') { dist = 22; side = 0; up = 10; }
    if (target.phase === 'sky') { dist = 6.5; side = 0; up = 1.8; fov = bf + 7; }
    if (target.phase === 'glide') { dist = 7.5; side = 0; up = 2.4; fov = bf + 2; }
    if (target === this.local && this.emote) { dist = 4.4; side = 0; up = 1.3; }
    if (target.crouch) up -= 0.35;
    if (target.downed) { up = 1.05; side = 0.4; dist = 3.5; }
    if (target.slide || target.slideNet) { up -= 0.2; if (!this.aiming) fov += 6; }
    if (scope) { dist = 0.1; side = 0; up = 1.62; }
    cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-14 * dt));
    cam.updateProjectionMatrix();
    const pitch = this.camPitch;
    const yaw = this.camYaw;
    const piv = _v.set(target.pos.x, target.pos.y + up, target.pos.z);
    if (target.phase === 'bus') this.busPos(this.mt, piv).y += up;
    const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const shoulder = piv.clone().addScaledVector(right, side);
    const want = shoulder.clone().addScaledVector(back, dist);
    // camera collision
    _dir.copy(want).sub(shoulder);
    const len = _dir.length();
    if (len > 0.2 && target.phase === 'ground') {
      _dir.divideScalar(len);
      const h = this.world.raycast(shoulder, _dir, len);
      if (h && h.t < len) want.copy(shoulder).addScaledVector(_dir, Math.max(0.3, h.t - 0.25));
    }
    cam.position.copy(want);
    const look = shoulder.clone().addScaledVector(back, -10);
    cam.lookAt(look);
    // shadow follows camera
    this.app.atmo.placeSun(target.pos);
  }

  // ---------------- main update ----------------
  update(dt, t) {
    const mt = this.mt;
    const st = this.storm.update(mt);
    // bus
    this.busPos(Math.min(mt, this.busDur), this.bus.position);
    this.bus.position.y += Math.sin(t * 2) * 0.4;
    this.bus.visible = mt < this.busDur + 2;
    if (this.bus.visible && this.bus.userData.update) this.bus.userData.update(t, dt);
    this.updateLocal(dt);
    trackLocation(this);
    if (this.isHost) this.updateBots(dt);
    this.tickDown(dt);
    if (this.rebirth) this.tickRebirth();
    this.updateRemote(dt);
    this.updateCamera(dt);
    this.camera.getWorldDirection(_dir); SFX.setListener && SFX.setListener(this.camera.position, _dir);
    this.updateAvatars(dt);
    this.updateItems(dt, t);
    this.sprites.update(dt, t);
    this.updateEffects(dt);
    // network
    const now = performance.now();
    if (now - this.lastNet > 66) { this.lastNet = now; if (this.local.alive) this.sendState(); }
    if (this.isHost && now - this.lastBotNet > 100) { this.lastBotNet = now; this.sendBots(); }
    if (this.pings) this.pings.update(dt);
    this.hud.update(this, dt);
    void st;
  }

  dispose() {
    net.filter = null;
    for (const a of ['st', 'bots', 'hit', 'kill', 'build', 'edit', 'bdmg', 'res', 'take', 'drop', 'chest', 'shot', 'down', 'up', 'rev', 'rb']) on(a, null);
    net.onLeave = net.onJoin = null;
    if (this.pings) this.pings.dispose();
    this.scene.remove(this.root);
    this.storm.dispose();
    this.sprites.dispose();
    this.world.builds.showGhost(null);
    this.world.builds.showEdit(null);
    SFX.setWind(0); SFX.setStorm(0); SFX.setChest(0);
  }

  // debugging text for automated testing
  toText() {
    const l = this.local;
    return JSON.stringify({ mt: +this.mt.toFixed(1), phase: l.phase, pos: [l.pos.x.toFixed(1), l.pos.y.toFixed(1), l.pos.z.toFixed(1)], hp: l.hp, shield: l.shield, build: this.buildMode, edit: this.editing ? { key: this.editing.piece.key, sel: this.editing.sel, hover: this.editing.hover } : this.editTarget ? { target: this.editTarget.key } : null, alive: this.aliveCount(), downed: !!l.downed, lives: l.lives, waiting: !!l.waiting, mates: l.mates.map((m) => ({ name: m.name, alive: m.alive, downed: !!m.downed, waiting: !!m.waiting, hp: Math.round(m.hp) })), slots: this.inv.slots.map((s) => s && s.type), mats: this.inv.mats, storm: { r: this.storm.state.r.toFixed(0), status: this.storm.state.status } });
  }
}

Object.assign(Match.prototype, DuoMixin, RebirthMixin, { escName: (s) => esc(s) });

export function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
export { WCODES, TILE, WALL_H, MAT_HP };
