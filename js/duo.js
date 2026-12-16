// Team-Modi (Duo, Trio, Rebirth Trio): Teams bilden, K.-o.-System (am Boden krabbeln), Wiederbeleben und Verhalten der Team-Bots.
// Regeln: Wer auf 0 fällt, geht zu Boden, solange der Partner noch steht. Am Boden verliert man langsam Leben.
// Steht keiner im Team mehr, scheidet das ganze Team aus.
import { send, on } from './net.js';
import { input } from './input.js';
import { K as KB } from './settings.js';
import { angDiff } from './util.js';
import * as SFX from './audio.js';

/** Spielmodi: Name, Teamgröße, mit Respawns? */
export const MODES = { solo: { name: 'SOLO', title: 'Solo', team: 1 }, duos: { name: 'DUOS', title: 'Duos', team: 2 }, trios: { name: 'TRIOS', title: 'Trios', team: 3 }, rebirth: { name: 'REBIRTH', title: 'Rebirth', team: 1, rebirth: true }, 'rebirth-trios': { name: 'REBIRTH TRIOS', title: 'Rebirth Trios', team: 3, rebirth: true } };
export const okMode = (m) => (Object.hasOwn(MODES, m) ? m : 'solo');

export const DOWN = {
  hp: 100,        // Leben am Boden
  bleed: 1.8,     // Verlust pro Sekunde (ca. 55 s, pausiert beim Wiederbeleben)
  revive: 8,      // Sekunden zum Hochholen
  hpAfter: 30,    // Leben danach
  range: 2.2,     // Reichweite zum Hochholen (m)
  crawl: 1.7,     // Krabbel-Tempo (m/s)
  safe: 0.7,      // kurz unverwundbar nach dem Umfallen
};

const key = (n) => String(n || '').trim().toLowerCase().slice(0, 16);
/** Teams einteilen: erst eingeladene Freunde zusammen, dann auffüllen. list: [{ id, name, want: 'Name|Name', nf }] */
export function makeTeams(list, priv = false, size = 2) {
  const L = [...list].sort((a, b) => (a.id < b.id ? -1 : 1)), done = new Set(), groups = [];
  const wants = (a, b) => String(a.want || '').split('|').some((n) => n && key(n) === key(b.name)), link = (a, b) => wants(a, b) || wants(b, a);
  for (const a of L) {
    if (done.has(a.id)) continue;
    const g = [a]; done.add(a.id);
    for (let i = 0; i < g.length && g.length < size; i++) for (const b of L) if (g.length < size && !done.has(b.id) && link(g[i], b)) { g.push(b); done.add(b.id); }
    groups.push(g);
  }
  const teams = [];
  for (const g of groups.sort((a, b) => b.length - a.length || (a[0].id < b[0].id ? -1 : 1))) {
    const alone = !priv && g.some((x) => x.nf), t = alone ? null : teams.find((x) => !x.alone && x.length + g.length <= size);
    if (t) t.push(...g); else { const n = [...g]; n.alone = alone; teams.push(n); }
  }
  const team = new Map(); teams.forEach((t, i) => t.forEach((x) => team.set(x.id, i)));
  return L.map((a) => ({ ...a, team: team.get(a.id) }));
}

export const DuoMixin = {
  sameTeam(a, b) { return !!(this.duo && a && b && a !== b && a.team === b.team); },
  owns(e) { return e.isLocal || (e.isBot && this.isHost); },
  standing(e) { return !!(e && e.alive && !e.downed); },
  teamIn(e) { return !!(e.alive || e.waiting); },                          // noch im Spiel (Rebirth: auch wer auf den Respawn wartet)
  matesStanding(e) { return e.mates.some((m) => this.standing(m)); },
  nearestMate(e, ok) { let b = null, bd = 1e9; for (const m of e.mates) if (ok(m)) { const d = m.pos.distanceTo(e.pos); if (d < bd) { bd = d; b = m; } } return b; },
  aliveTeams() { const s = new Set(); for (const e of this.ents.values()) if (this.teamIn(e)) s.add(e.team); return s; },
  otherTeams() { const s = this.aliveTeams(); s.delete(this.local.team); return s.size; },

  /** Nach dem Anlegen aller Spieler: offene Plätze mit Bots füllen, restliche Bots zu Teams machen, Mitspieler verknüpfen. */
  setupTeams() {
    const N = this.teamSize, hum = new Map(); let next = 0;
    for (const e of this.ents.values()) if (!e.isBot) { if (!Number.isFinite(e.team)) e.team = 500 + next++; if (!hum.has(e.team)) hum.set(e.team, []); hum.get(e.team).push(e); }
    const open = []; for (const [t, g] of hum) if (!g.some((e) => e.noFill)) for (let i = g.length; i < N; i++) open.push(t);
    let t = 1000, left = 0, first = null;
    for (const b of this.bots) {
      if (open.length) { b.team = open.shift(); b.ai.skill = Math.max(b.ai.skill, 0.5); b.ai.jumpAt = 1e9; b.ai.slot = open.length % 2 ? 1 : -1; continue; }
      if (!left) { t++; left = N; first = b; } else { b.ai.jumpAt = first.ai.jumpAt + 0.4 * (N - left); b.ai.land = { x: first.ai.land.x + 4 * (N - left), z: first.ai.land.z + (left % 2 ? 3 : -3) }; b.ai.slot = left % 2 ? 1 : -1; }
      b.team = t; left--;
    }
    const by = new Map(); for (const e of this.ents.values()) { if (!by.has(e.team)) by.set(e.team, []); by.get(e.team).push(e); }
    for (const g of by.values()) for (const e of g) e.mates = g.filter((x) => x !== e);
  },
  /** Anführer eines Team-Bots: ein lebender Mensch, sonst der erste lebende Bot. null = er führt selbst. */
  leadOf(b) { const g = [b, ...b.mates].filter((m) => m.alive); g.sort((x, y) => (x.isBot ? 1 : 0) - (y.isBot ? 1 : 0) || (x.id < y.id ? -1 : 1)); return g[0] === b ? null : g[0] || null; },
  setupDuoNet() {
    on('down', (d, peer) => { const e = this.ents.get(d?.v); if (e && (peer === e.id || (e.isBot && peer === this.hostId))) this.goDown(e, d.k, d.w, false); });
    on('up', (d, peer) => { const e = this.ents.get(d?.v); if (e && (peer === e.id || (e.isBot && peer === this.hostId))) this.standUp(e, d.b, false); });
    on('rev', (d, peer) => {
      const e = this.ents.get(d?.v), by = this.ents.get(d?.b);
      if (!e || !by || !e.downed || !this.sameTeam(e, by) || !this.standing(by) || (peer !== by.id && !(by.isBot && peer === this.hostId))) return;
      if (d.s === 0) e.revive = null;
      else if (d.s === 1) this.markRevive(e, by, Math.max(0, Math.min(1, +d.p || 0)));
      else if (d.s === 2 && this.owns(e) && by.tpos.distanceTo(e.pos) < 6) this.standUp(e, by.id, true);
    });
  },

  // ---------------- zu Boden gehen / aufstehen ----------------
  canGoDown(e) { return !!(this.duo && !e.downed && e.phase === 'ground' && this.matesStanding(e)); },
  goDown(e, byId, w, authoritative) {
    if (!this.duo || !e.alive || e.downed) return;
    const by = byId ? this.ents.get(byId) : null;
    e.downed = true; e.hp = DOWN.hp; e.shield = 0; e.downBy = by && by !== e ? by.id : null; e.downW = w; e.downAt = this.mt; e.revive = null;
    e.slide = null; e.mantle = null; e.crouch = false; e.emoteId = null; e.rv = false;
    if (e.ai) { e.ai.target = null; e.ai.reviveT = 0; e.ai.burst = null; }
    if (authoritative) send('down', { v: e.id, k: e.downBy, w });
    const nm = (x) => `<span class="${x.isLocal ? 'me' : x === e ? 'victim' : ''}">${this.escName(x.name)}</span>`;
    this.addFeed(e.downBy ? `${nm(by)} knocked out ${nm(e)}` : `${nm(e)} was knocked out`, by && by.isLocal, e.isLocal);
    if (by && by.isLocal && by !== e) { this.hud.elimBanner(e.name, 'KNOCKED OUT'); SFX.sfxShieldBreak(); }
    if (e.isLocal) { this.dropEverythingInHand(); SFX.sfxStormWarn(); }
    if (this.sameTeam(e, this.local)) { this.hud.toast(`${e.name} is down! Help them up`); SFX.sfxStormWarn(); }
  },
  standUp(e, byId, authoritative) {
    if (!e.alive || !e.downed) return;
    e.downed = false; e.hp = DOWN.hpAfter; e.revive = null; e.downBy = null;
    if (authoritative) send('up', { v: e.id, b: byId });
    const by = this.ents.get(byId);
    if (by) this.addFeed(`<span class="${by.isLocal ? 'me' : ''}">${this.escName(by.name)}</span> revived <span class="${e.isLocal ? 'me' : ''}">${this.escName(e.name)}</span>`, by.isLocal || e.isLocal);
    if (e.ai) { e.ai.lastHurt = this.mt; e.ai.goal = null; }
    if (e.isLocal || (by && by.isLocal)) { SFX.sfxConfirm(); SFX.sfxPickup(); this.hud.toast(e.isLocal ? 'You are back in the fight!' : `${e.name} is back up!`); }
    if (e.isLocal) this.fireCd = 0.4;
  },
  markRevive(e, by, p) { e.revive = { by: by.id, p, last: performance.now() }; },
  /** Verbluten, und Team-Aus, wenn niemand mehr steht. Nur für Spieler, die dieser Rechner verwaltet. */
  tickDown(dt) {
    if (!this.duo || this.over) return;
    for (const e of this.ents.values()) {
      if (e.revive && performance.now() - e.revive.last > 1200) e.revive = null;
      if (!e.downed || !e.alive || !this.owns(e)) continue;
      if (!this.matesStanding(e)) { this.onKill(e.id, e.downBy, e.downW || 'down', true); continue; }
      if (!e.revive) { e.hp -= DOWN.bleed * dt; if (e.hp <= 0) this.onKill(e.id, e.downBy, e.downW || 'down', true); }
    }
  },

  // ---------------- eigener Spieler ----------------
  dropEverythingInHand() {
    if (this.editing) this.endEdit(false);
    if (this.emote) this.stopEmote();
    if (this.wheel) { this.wheel = null; this.hud.emoteWheel(false); }
    if (this.invOpen) this.hud.invUI.close();
    this.cancelRevive();
    this.stopActions(); this.buildMode = false; this.aiming = false; this.prompt = null; this.chestOpen = null; this.editTarget = null;
    this.world.builds.showGhost(null); SFX.setChest(0);
    this.local.weapon.type = 'pickaxe';
  },
  cancelRevive() {
    const r = this.reviving; if (!r) return;
    this.reviving = null; r.e.revive = null;
    send('rev', { v: r.e.id, b: this.selfId, s: 0 });
  },
  /** Partner hochholen (Taste halten). true = in diesem Frame beschäftigt. */
  updateRevive(dt) {
    const l = this.local, lies = (m) => m.alive && m.downed, M = this.reviving && lies(this.reviving.e) ? this.reviving.e : this.nearestMate(l, lies);
    const near = !!(M && l.onGround && Math.hypot(M.pos.x - l.pos.x, M.pos.z - l.pos.z) < DOWN.range + (this.reviving ? 0.6 : 0) && Math.abs(M.pos.y - l.pos.y) < 2);
    this.nearDown = near ? M : null;
    if (!near || !input.keys.has(KB.interact) || this.paused || this.mapOpen || this.invOpen || this.wheel) { this.cancelRevive(); return false; }
    if (!this.reviving && M.revive && M.revive.by !== l.id) return false; // hilft schon jemand
    if (!this.reviving) {
      if (this.editing) this.endEdit(true);
      if (this.emote) this.stopEmote();
      this.stopActions(); this.buildMode = false; this.aiming = false; this.chestOpen = null;
      this.world.builds.showGhost(null);
      this.reviving = { e: M, t: 0, hb: 0 };
      SFX.sfxHeal();
    }
    const r = this.reviving;
    r.t += dt; r.hb -= dt;
    this.prompt = { kind: 'revive', e: M };
    this.markRevive(M, l, r.t / DOWN.revive);
    if (r.hb <= 0) { r.hb = 0.25; send('rev', { v: M.id, b: l.id, s: 1, p: +(r.t / DOWN.revive).toFixed(2) }); }
    if (r.t >= DOWN.revive) {
      this.reviving = null;
      if (this.owns(M)) this.standUp(M, l.id, true); else send('rev', { v: M.id, b: l.id, s: 2 });
    }
    this.syncHeld();
    return true;
  },

  // ---------------- Bots ----------------
  /** true = Bot ist mit Krabbeln oder Wiederbeleben beschäftigt. */
  botDuo(b, dt, mt) {
    const ai = b.ai;
    b.crouch = false; b.rv = false; ai.help = null;
    if (b.downed) {
      const M = this.nearestMate(b, (m) => this.standing(m));
      let wx = 0, wz = 0; b.building = false;
      if (!b.revive && M) {
        const st = this.storm.state, out = this.storm.outside(b.pos.x, b.pos.z), tx = out ? st.x : M.pos.x, tz = out ? st.z : M.pos.z;
        const dx = tx - b.pos.x, dz = tz - b.pos.z, d = Math.hypot(dx, dz);
        if (d > 1.6) { wx = dx / d; wz = dz / d; b.yaw += angDiff(b.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 4); }
      }
      this.moveEnt(b, wx, wz, false, dt);
      this.botStorm(b, dt);
      return true;
    }
    const M = this.nearestMate(b, (m) => m.alive && m.downed && m.phase === 'ground' && !(m.revive && m.revive.by !== b.id));
    if (!M) { ai.reviveT = 0; return false; }
    const dx = M.pos.x - b.pos.x, dz = M.pos.z - b.pos.z, d = Math.hypot(dx, dz), hurt = mt - ai.lastHurt < 1.6;
    if (d > 90 || hurt) { if (ai.reviveT > 0) { ai.reviveT = 0; M.revive = null; send('rev', { v: M.id, b: b.id, s: 0 }); } return false; }
    ai.help = M;
    if (d > 1.6 || Math.abs(M.pos.y - b.pos.y) > 1.6) { ai.reviveT = 0; ai.target = null; ai.goal = { x: M.pos.x, z: M.pos.z }; return false; }
    b.crouch = true; b.rv = true; b.building = false; b.emoteId = null;
    b.yaw += angDiff(b.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 8); b.pitch = -0.3;
    this.moveEnt(b, 0, 0, false, dt);
    this.botStorm(b, dt);
    if (!b.alive) return true;
    ai.reviveT = (ai.reviveT || 0) + dt; ai.revHb = (ai.revHb || 0) - dt;
    this.markRevive(M, b, ai.reviveT / DOWN.revive);
    if (ai.revHb <= 0) { ai.revHb = 0.25; send('rev', { v: M.id, b: b.id, s: 1, p: +(ai.reviveT / DOWN.revive).toFixed(2) }); }
    if (ai.reviveT >= DOWN.revive) { ai.reviveT = 0; if (this.owns(M)) this.standUp(M, b.id, true); else send('rev', { v: M.id, b: b.id, s: 2 }); }
    return true;
  },
  /** Team-Bots bleiben in der Nähe ihres Partners. */
  followGoal(b) {
    const L = b.ai.lead;
    if (!this.duo || !L || !L.alive || L.phase !== 'ground') return null;
    const a = Math.random() * 6.283, r = (L.isBot ? 7 : 4) + Math.random() * 7;
    return { x: L.pos.x + Math.cos(a) * r, z: L.pos.z + Math.sin(a) * r };
  },
};
