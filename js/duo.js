// Duo-Modus: Teams bilden, K.-o.-System (am Boden krabbeln), Wiederbeleben und Verhalten der Team-Bots.
// Regeln: Wer auf 0 fällt, geht zu Boden, solange der Partner noch steht. Am Boden verliert man langsam Leben.
// Steht keiner im Team mehr, scheidet das ganze Team aus.
import { send, on } from './net.js';
import { input } from './input.js';
import { K as KB } from './settings.js';
import { angDiff } from './util.js';
import * as SFX from './audio.js';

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
/** Teams einteilen: erst Wunschpartner (eingeladene Freunde), dann der Reihe nach. list: [{ id, name, want, nf }] */
export function pairTeams(list, priv = false) {
  const L = [...list].sort((a, b) => (a.id < b.id ? -1 : 1)), team = new Map(); let n = 0;
  const pair = (a, b) => { team.set(a.id, n); team.set(b.id, n); n++; };
  const wants = (a, b) => a.want && key(a.want) === key(b.name);
  for (const both of [true, false]) for (const a of L) {
    if (team.has(a.id)) continue;
    const b = L.find((x) => x !== a && !team.has(x.id) && (both ? wants(a, x) && wants(x, a) : wants(a, x) || wants(x, a)));
    if (b) pair(a, b);
  }
  const free = L.filter((a) => !team.has(a.id) && (priv || !a.nf));
  for (let i = 0; i + 1 < free.length; i += 2) pair(free[i], free[i + 1]);
  for (const a of L) if (!team.has(a.id)) team.set(a.id, n++);
  return L.map((a) => ({ ...a, team: team.get(a.id) }));
}

export const DuoMixin = {
  sameTeam(a, b) { return !!(this.duo && a && b && a !== b && a.team === b.team); },
  owns(e) { return e.isLocal || (e.isBot && this.isHost); },
  standing(e) { return !!(e && e.alive && !e.downed); },
  aliveTeams() { const s = new Set(); for (const e of this.ents.values()) if (e.alive) s.add(e.team); return s; },

  /** Nach dem Anlegen aller Spieler: Bots auf offene Teams verteilen, Partner verknüpfen. */
  setupTeams() {
    const size = new Map(); let next = 0;
    for (const e of this.ents.values()) if (!e.isBot) { if (!Number.isFinite(e.team)) e.team = 500 + next++; size.set(e.team, (size.get(e.team) || 0) + 1); }
    const open = [...this.ents.values()].filter((e) => !e.isBot && size.get(e.team) === 1 && !e.noFill);
    let t = 1000, half = null;
    for (const b of this.bots) {
      const h = open.shift();
      if (h) { b.team = h.team; b.ai.lead = h; b.ai.skill = Math.max(b.ai.skill, 0.5); b.ai.jumpAt = 1e9; } else if (half) { b.team = half.team; b.ai.lead = half; b.ai.jumpAt = half.ai.jumpAt + 0.4; b.ai.land = { x: half.ai.land.x + 4, z: half.ai.land.z + 3 }; half = null; } else { b.team = t++; half = b; }
    }
    for (const a of this.ents.values()) for (const b of this.ents.values()) if (a !== b && a.team === b.team) a.mate = b;
  },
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
  canGoDown(e) { return !!(this.duo && !e.downed && e.phase === 'ground' && this.standing(e.mate)); },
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
    if (this.local && e === this.local.mate) { this.hud.toast(`${e.name} is down! Help them up`); SFX.sfxStormWarn(); }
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
      if (!this.standing(e.mate)) { this.onKill(e.id, e.downBy, e.downW || 'down', true); continue; }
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
    const l = this.local, M = l.mate;
    const near = !!(M && M.alive && M.downed && l.onGround && Math.hypot(M.pos.x - l.pos.x, M.pos.z - l.pos.z) < DOWN.range + (this.reviving ? 0.6 : 0) && Math.abs(M.pos.y - l.pos.y) < 2);
    this.nearDown = near ? M : null;
    if (!near || !input.keys.has(KB.interact) || this.paused || this.mapOpen || this.invOpen || this.wheel) { this.cancelRevive(); return false; }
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
    const ai = b.ai, M = b.mate;
    b.crouch = false; b.rv = false; ai.help = false;
    if (b.downed) {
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
    if (!M || !M.alive || !M.downed || M.phase !== 'ground') { ai.reviveT = 0; return false; }
    const dx = M.pos.x - b.pos.x, dz = M.pos.z - b.pos.z, d = Math.hypot(dx, dz), hurt = mt - ai.lastHurt < 1.6;
    if (d > 90 || hurt) { if (ai.reviveT > 0) { ai.reviveT = 0; M.revive = null; send('rev', { v: M.id, b: b.id, s: 0 }); } return false; }
    ai.help = true;
    if (d > 1.6 || Math.abs(M.pos.y - b.pos.y) > 1.6) { ai.reviveT = 0; ai.target = null; ai.goal = { x: M.pos.x, z: M.pos.z }; return false; }
    const other = M.revive && M.revive.by !== b.id; // schon jemand dran
    b.crouch = true; b.rv = true; b.building = false; b.emoteId = null;
    b.yaw += angDiff(b.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 8); b.pitch = -0.3;
    this.moveEnt(b, 0, 0, false, dt);
    this.botStorm(b, dt);
    if (other || !b.alive) return true;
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
