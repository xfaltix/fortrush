import * as THREE from 'three';
import { HALF, MAP_SIZE } from './config.js';
import { clamp } from './util.js';
import { net, send, on } from './net.js';
import * as SFX from './audio.js';

export const TEAM_COLORS = ['#00e5ff', '#ffd400', '#ff3dd0', '#5dff4f'];
const PING_TTL = 8, PING_FADE = 1.5, COOLDOWN = 0.35, RANGE = 900, TOGGLE_DIST = 8;

export function slotOf(e) {
  const ids = [e.id, ...(e.mates || []).map((x) => x.id)].sort();
  return Math.max(0, ids.indexOf(e.id));
}
export const teamColor = (e) => TEAM_COLORS[slotOf(e) % TEAM_COLORS.length];

const GEO = {
  beam: new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0),
  gem: new THREE.OctahedronGeometry(1, 0),
  ring: new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2),
};
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _f = new THREE.Vector3(), _v = new THREE.Vector3();

export class Pings {
  constructor(m) {
    this.m = m;
    this.items = new Map();
    this.t = 0;
    this.cool = -9;
    this.box = document.createElement('div');
    this.box.id = 'pingpins';
    m.hud.el.appendChild(this.box);
    on('mk', (d, peer) => this.recv(d, peer));
  }

  ground(x, z) {
    const W = this.m.world, h = W.heightAt(x, z);
    return W.waterLevelAt ? Math.max(h, W.waterLevelAt(x, z)) : h;
  }

  recv(d, peer) {
    const m = this.m, e = m.ents.get(peer);
    if (!d || !e || !m.sameTeam(e, m.local)) return;
    const k = d.k === 'p' ? 'p' : 'm';
    if (d.r) { this.remove(e.id, k); return; }
    const x = +d.x, z = +d.z;
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > HALF || Math.abs(z) > HALF) return;
    let y = +d.y;
    if (!Number.isFinite(y) || y < -50 || y > 400) y = this.ground(x, z);
    this.set(e, k, x, y, z);
    SFX.sfxConfirm();
  }

  mates() {
    return this.m.local.mates.filter((x) => x.human && net.peers.has(x.id)).map((x) => x.id);
  }
  share(d) {
    const to = this.mates();
    if (to.length) send('mk', d, to);
  }

  placeLocal(k, x, y, z) {
    this.set(this.m.local, k, x, y, z);
    this.share({ k, x: +x.toFixed(1), y: +y.toFixed(1), z: +z.toFixed(1) });
    SFX.sfxConfirm();
  }
  removeLocal(k) {
    const id = this.m.local.id;
    if (!this.items.has(id + k)) return false;
    this.remove(id, k);
    this.share({ k, r: 1 });
    SFX.sfxClick();
    return true;
  }

  aim(k) {
    if (this.t - this.cool < COOLDOWN) return;
    this.cool = this.t;
    const m = this.m, cam = m.camera;
    cam.getWorldDirection(_d); _o.copy(cam.position);
    const h = m.world.raycast(_o, _d, RANGE);
    if (!h) return;
    const p = _p.copy(_o).addScaledVector(_d, h.t);
    if (k === 'm') {
      const mk = this.items.get(m.local.id + 'm');
      if (mk && Math.hypot(mk.x - p.x, mk.z - p.z) < TOGGLE_DIST) { this.removeLocal('m'); return; }
    }
    this.placeLocal(k, p.x, p.y, p.z);
  }

  mapClick(ev, canvas) {
    const r = canvas.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width - 0.5) * MAP_SIZE, z = ((ev.clientY - r.top) / r.height - 0.5) * MAP_SIZE;
    if (Math.abs(x) > HALF || Math.abs(z) > HALF) return;
    if (ev.button === 2) { this.removeLocal('m'); return; }
    if (ev.shiftKey) { this.placeLocal('p', x, this.ground(x, z), z); return; }
    const mk = this.items.get(this.m.local.id + 'm');
    if (mk && Math.hypot(mk.x - x, mk.z - z) < (14 / r.width) * MAP_SIZE) { this.removeLocal('m'); return; }
    this.placeLocal('m', x, this.ground(x, z), z);
  }

  clearOwner(id) { this.remove(id, 'm'); this.remove(id, 'p'); }

  build(color) {
    const c = new THREE.Color(color), g = new THREE.Group();
    const mat = (o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, fog: false, toneMapped: false, ...o });
    const beam = new THREE.Mesh(GEO.beam, mat({ opacity: 0.4, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const gem = new THREE.Mesh(GEO.gem, mat({ opacity: 1, depthTest: false }));
    const ring = new THREE.Mesh(GEO.ring, mat({ opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const wave = new THREE.Mesh(GEO.ring, mat({ opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    gem.renderOrder = 999;
    g.add(beam, gem, ring, wave);
    g.userData = { beam, gem, ring, wave, base: [0.4, 1, 0.85] };
    return g;
  }

  pin(e, color) {
    const el = document.createElement('div');
    el.className = 'mkpin';
    el.style.setProperty('--mc', color);
    el.innerHTML = '<b></b><small></small>';
    el.firstChild.textContent = e.isLocal ? 'You' : e.name;
    this.box.appendChild(el);
    return el;
  }

  set(e, k, x, y, z) {
    this.remove(e.id, k);
    const color = teamColor(e), g = this.build(color);
    g.position.set(x, y, z);
    this.m.root.add(g);
    const el = this.pin(e, color);
    el.classList.toggle('ping', k === 'p');
    this.items.set(e.id + k, { key: e.id + k, owner: e, k, x, y, z, t0: this.t, g, el, color, txt: '', edge: null });
  }

  remove(id, k) {
    const it = this.items.get(id + k);
    if (!it) return;
    this.items.delete(it.key);
    this.m.root.remove(it.g);
    const u = it.g.userData;
    for (const o of [u.beam, u.gem, u.ring, u.wave]) o.material.dispose();
    it.el.remove();
  }

  update(dt) {
    this.t += dt;
    const m = this.m, cam = m.camera;
    const show = !m.mapOpen && !m.paused && !m.over;
    if (show !== this._show) { this._show = show; this.box.style.display = show ? '' : 'none'; }
    if (!this.items.size) return;
    cam.updateMatrixWorld();
    cam.getWorldDirection(_f);
    for (const it of this.items.values()) {
      const age = this.t - it.t0;
      if (it.k === 'p' && age > PING_TTL) { this.remove(it.owner.id, 'p'); continue; }
      const fade = it.k === 'p' ? clamp((PING_TTL - age) / PING_FADE, 0, 1) : 1;
      const g = it.g, u = g.userData;
      const dist = cam.position.distanceTo(g.position);
      const s = clamp(dist * 0.014, 0.5, 9);
      const gy = 2.6 + s * 1.3 + Math.sin(this.t * 2.4) * 0.25 * s;
      u.beam.scale.set(clamp(dist * 0.003, 0.22, 3), 420, clamp(dist * 0.003, 0.22, 3));
      u.gem.position.y = gy;
      u.gem.scale.set(s * 0.55, s * 0.9, s * 0.55);
      u.gem.rotation.y = this.t * 1.8;
      const rs = 1.4 + s * 0.35 + Math.sin(this.t * 3) * 0.1 * s;
      u.ring.position.y = u.wave.position.y = 0.3;
      u.ring.scale.set(rs, 1, rs);
      if (it.k === 'p') {
        const ph = (this.t * 1.1) % 1;
        u.wave.scale.setScalar(rs * (1 + ph * 5));
        u.wave.material.opacity = (1 - ph) * 0.8 * fade;
      }
      u.beam.material.opacity = u.base[0] * fade;
      u.gem.material.opacity = u.base[1] * fade;
      u.ring.material.opacity = u.base[2] * fade;
      this.label(it, cam, dist, gy + s * 1.2, fade);
    }
  }

  label(it, cam, dist, top, fade) {
    _p.set(it.x, it.y + top, it.z);
    const behind = _v.copy(_p).sub(cam.position).dot(_f) < 0;
    _p.project(cam);
    let nx = _p.x, ny = -_p.y, edge = false;
    if (behind) { nx = -nx; ny = 0.8; edge = true; }
    if (Math.abs(nx) > 0.94 || Math.abs(ny) > 0.82) edge = true;
    nx = clamp(nx, -0.94, 0.94); ny = clamp(ny, -0.82, 0.8);
    const el = it.el;
    el.style.transform = `translate(${(nx * 0.5 + 0.5) * innerWidth}px, ${(ny * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    el.style.opacity = fade;
    if (edge !== it.edge) { it.edge = edge; el.classList.toggle('edge', edge); }
    const t = `${Math.round(dist)} m`;
    if (t !== it.txt) { it.txt = t; el.lastChild.textContent = t; }
  }

  drawMap(c, toS, S, s) {
    for (const it of this.items.values()) {
      let [x, y] = toS(it.x, it.z);
      x = clamp(x, s, S - s); y = clamp(y, s * 2.4, S - s);
      const age = this.t - it.t0, fade = it.k === 'p' ? clamp((PING_TTL - age) / PING_FADE, 0, 1) : 1;
      c.save();
      c.translate(x, y);
      c.globalAlpha = fade;
      if (it.k === 'p') {
        const ph = (this.t * 1.1) % 1;
        c.globalAlpha = fade * (1 - ph);
        c.strokeStyle = it.color; c.lineWidth = 3;
        c.beginPath(); c.arc(0, -s * 1.2, s * (0.8 + ph * 2.6), 0, Math.PI * 2); c.stroke();
        c.globalAlpha = fade;
      }
      c.strokeStyle = '#fff'; c.lineWidth = 2; c.fillStyle = it.color;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(-s * 0.75, -s * 1.15); c.lineTo(s * 0.75, -s * 1.15); c.closePath(); c.stroke(); c.fill();
      c.beginPath(); c.arc(0, -s * 1.75, s * 0.95, 0, Math.PI * 2); c.stroke(); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(0, -s * 1.75, s * 0.32, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }

  dispose() {
    for (const it of [...this.items.values()]) this.remove(it.owner.id, it.k);
    this.box.remove();
    on('mk', null);
  }
}
