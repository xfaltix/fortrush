// Rebirth-Modus im Match: Respawns, Timer und HUD. Der Host entscheidet über Respawns, alle anderen prüfen mit.
import * as THREE from 'three';
import { send, on } from './net.js';
import { REBIRTH, score, rankIndex, RANKS } from './rebirthrules.js';
import { RANKED, rankIcon } from './ranked.js';
import { WEAPONS } from './config.js';
import * as SFX from './audio.js';

const $ = (s) => document.querySelector(s);
const clock = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export const RebirthMixin = {
  setupRebirth() {
    this.rb = { closed: false, elims: [], deaths: [], settled: null, before: RANKED.stats().pts };
    for (const e of this.ents.values()) { e.lives = REBIRTH.respawns; e.life = 0; e.waiting = false; }
    RANKED.begin(this.opts.matchId, this.selfId, this.duo ? { team: this.local.team, size: this.teamSize } : null);
  },
  setupRebirthNet() {
    on('rb', (d, peer) => {
      const e = this.ents.get(d?.v); if (!e || !e.waiting || !Array.isArray(d.p) || !d.p.every(Number.isFinite)) return;
      const over = this.mt - e.respawnAt;
      // nur der Host darf zurückholen, und nie zu früh oder nach dem Ende der Phase
      if ((peer === this.hostId || (peer === e.id && over > 2)) && over > -1.5 && this.mt < REBIRTH.phase + 1.5) this.respawn(e, d.p);
    });
  },
  /** Nach einer Eliminierung: true = kommt zurück */
  rebirthDeath(v, k) {
    const R = this.rb;
    if (v.isLocal) R.deaths.push({ t: Math.round(this.mt), by: k && k !== v ? k.id : null });
    if (k && k.isLocal && k !== v) R.elims.push({ v: v.id, b: v.isBot ? 1 : 0, t: Math.round(this.mt) });
    if (R.closed || this.mt >= REBIRTH.phase || v.lives <= 0) return false;
    v.lives--; v.waiting = true; v.respawnAt = this.mt + REBIRTH.wait;
    if (v.isLocal) {
      if (this.editing) this.endEdit(false);
      if (this.emote) this.stopEmote();
      if (this.wheel) { this.wheel = null; this.hud.emoteWheel(false); }
      if (this.invOpen) this.hud.invUI.close();
      this.stopActions(); this.buildMode = false; this.aiming = false; this.prompt = null; this.chestOpen = null;
      this.world.builds.showGhost(null); SFX.setChest(0);
      this.spectate = (this.duo && this.nearestMate(v, (m) => this.standing(m))) || (k && k !== v && k.alive ? k : null); R.by = k && k !== v ? k.name : null;
    }
    return true;
  },
  tickRebirth() {
    const R = this.rb, mt = this.mt; if (!R || this.over) return;
    if (!R.closed && mt >= REBIRTH.phase) {
      // Phase vorbei: laufende Timer abbrechen, übrige Respawns verfallen
      R.closed = true;
      const wait = [...this.ents.values()].filter((e) => e.waiting).sort((a, b) => a.respawnAt - b.respawnAt || (a.id < b.id ? -1 : 1));
      for (const e of this.ents.values()) e.lives = 0;
      this.hud.toast(`Respawns are over! Last ${this.duo ? 'team' : 'one'} standing wins`); SFX.sfxStormWarn();
      for (const e of wait) { this.checkEnd(); if (this.over) return; e.waiting = false; if (e.isLocal) this.onLocalDeath(null); }
      this.checkEnd();
      return;
    }
    if (R.closed) return;
    for (const e of this.ents.values()) {
      if (!e.waiting || mt < e.respawnAt) continue;
      if (this.isHost || (e.isLocal && mt > e.respawnAt + 3)) { const p = this.respawnPoint(e); send('rb', { v: e.id, p }); this.respawn(e, p); }
    }
  },
  /** Punkt in der nächsten sicheren Zone, über Land und möglichst weit weg von Gegnern */
  respawnPoint(me) {
    const s = this.storm.state; let cx = s.nx, cz = s.nz, r = Math.max(6, s.nr * 0.8), best = null, bs = -1e9;
    // im Team: über einem stehenden Mitspieler abspringen, solange der nicht im Sturm steht
    const M = this.duo && this.nearestMate(me, (m) => this.standing(m) && m.phase === 'ground' && !this.storm.outside(m.pos.x, m.pos.z)); if (M) { cx = M.pos.x; cz = M.pos.z; r = 22; }
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, h = this.world.heightAt(x, z);
      let near = 160; for (const e of this.ents.values()) if (e !== me && e.alive && e.phase !== 'bus' && !this.sameTeam(e, me)) near = Math.min(near, Math.hypot(e.pos.x - x, e.pos.z - z));
      const v = near - (h < Math.max(1.5, this.world.waterLevelAt(x, z) + 0.3) ? 500 : 0);
      if (v > bs) { bs = v; best = [+x.toFixed(1), +(Math.max(h, 0) + 95).toFixed(1), +z.toFixed(1)]; }
    }
    return best;
  },
  respawn(e, p) {
    e.waiting = false; e.alive = true; e.life++; e.phase = 'sky'; e.hp = 100; e.shield = 0; e.dieT = 0; e.downed = false; e.revive = null; e.downBy = null; e.rv = false;
    e.pos.set(p[0], p[1], p[2]); e.tpos.copy(e.pos); e.vel.set(0, -5, 0); e.onGround = false; e.slide = null; e.mantle = null; e.crouch = false; e.emoteId = null;
    e.weapon = { type: 'pickaxe', rarity: 0 }; e.lastSeen = performance.now();
    e.avatar.body.scale.set(1, 1, 1); e.avatar.root.visible = true;
    if (e.ai) Object.assign(e.ai, { target: null, hurtBy: null, goal: null, land: { x: p[0] + (Math.random() - 0.5) * 30, z: p[2] + (Math.random() - 0.5) * 30 }, think: 0, pickT: 0, reload: 0 });
    if (e.isLocal) {
      // Startausrüstung, damit man sofort wieder mitspielen kann
      const inv = this.inv;
      inv.slots = [{ kind: 'weapon', type: 'ar', rarity: 0, qty: 1, mag: WEAPONS.ar.mag }, { kind: 'consumable', type: 'minishield', rarity: 1, qty: 2, mag: 0 }, null, null, null]; inv.sel = -1;
      for (const k in inv.ammo) inv.ammo[k] = 0; inv.ammo.medium = 60; for (const k in inv.mats) inv.mats[k] = 0; inv.mats.wood = 50;
      this.spectate = null; this.fireCd = 0.4;
      
      SFX.sfxBusHorn(); this.hud.toast(e.lives ? `You are back! ${e.lives} respawn left` : 'You are back! This is your last life');
    }
  },
  /** place = Platz des Teams. Für die Punkte wird er auf 40 Spieler umgerechnet (Trio: 2. Team = Platz 4). */
  rebirthData(teamPlace) {
    const place = Math.min(40, (teamPlace - 1) * this.teamSize + 1);
    const R = this.rb, l = this.local, end = R.deaths.length && !l.alive && !l.waiting ? R.deaths.at(-1).t : this.mt;
    return { place, elims: R.elims, alive: Math.max(0, Math.round(end - (R.deaths.length - (l.alive || l.waiting ? 0 : 1)) * REBIRTH.wait)), damage: Math.round(this.stats.damage), respawns: Math.max(0, l.life), deaths: R.deaths };
  },
  /** Genau einmal pro Match: Punkte berechnen und gutschreiben */
  settleRebirth(place) {
    const R = this.rb; if (!R || R.settled) return;
    const d = this.rebirthData(place); R.settled = score(d, R.before); R.settled.place0 = place;
    RANKED.finish(this.opts.matchId, d).then((r) => { if (r) { R.settled = r; } this.rebirthSummary(); });
    this.rebirthSummary();
  },
  rebirthSummary() {
    const s = this.rb.settled; if (!s) return;
    const a = RANKS[rankIndex(this.rb.before)], b = RANKS[rankIndex(s.after)], i = rankIndex(s.after), nx = RANKS[i + 1], sg = (n) => (n > 0 ? '+' : '') + n;
    const rows = [['Placement', s.place], ['Eliminations', s.elim], ['Survival', s.time], ['Damage', s.perf], ['Respawns used', s.respawn], ['Entry fee', s.fee]].filter(([n, v]) => v || n === 'Placement' || n === 'Eliminations');
    const html = `<div class="rbs"><div class="rbs-l">${rankIcon(i)}<b>${b.name}</b>${b.ab > a.ab ? '<em class="up">RANK UP!</em>' : b.ab < a.ab ? '<em class="dn">RANK DOWN</em>' : ''}</div>
      <div class="rbs-r">${rows.map(([n, v]) => `<div><span>${n}</span><b class="${v < 0 ? 'neg' : ''}">${sg(v)}</b></div>`).join('')}<div class="sum"><span>${s.after} points</span><b class="${s.total < 0 ? 'neg' : ''}">${sg(s.total)}</b></div>
      <div class="rbbar"><i style="width:${nx ? Math.min(100, ((s.after - b.ab) / (nx.ab - b.ab)) * 100) : 100}%"></i></div></div></div>`;
    document.querySelectorAll('.rb-sum').forEach((e) => { e.innerHTML = html; });
  },
  hudRebirth() {
    const box = $('#rebirth'), wait = $('#rbwait'); if (!box) return;
    const R = this.rb, on_ = !!R && !this.result; box.classList.toggle('on', on_); $('#hud').classList.toggle('rbwaiting', !!(on_ && this.local.waiting)); wait.classList.toggle('on', !!(on_ && this.local.waiting));
    if (!on_) return;
    const l = this.local, left = REBIRTH.phase - this.mt, set = (s, t) => { const e = $(s); if (e.textContent !== t) e.textContent = t; };
    const pips = Array.from({ length: REBIRTH.respawns }, (_, i) => `<i class="${i < l.lives && !R.closed ? 'a' : ''}"></i>`).join(''); if (box._p !== pips) { box._p = pips; $('#rb-pips').innerHTML = pips; }
    set('#rb-left', R.closed ? 'OFF' : String(l.lives)); set('#rb-time', R.closed ? 'RESPAWNS OFF' : clock(left)); box.classList.toggle('late', !R.closed && left < 60); box.classList.toggle('off', R.closed);
    const pts = score(this.rebirthData(this.duo ? this.aliveTeams().size : this.aliveCount()), R.before).total; set('#rb-pts', (pts > 0 ? '+' : '') + pts);
    const ri = rankIndex(R.before); if (box._r !== ri) { box._r = ri; $('#rb-rank').innerHTML = rankIcon(ri); }
    if (l.waiting) {
      const t = l.respawnAt - this.mt, dead = l.respawnAt >= REBIRTH.phase;
      set('#rbw-t', String(Math.max(0, Math.ceil(t)))); set('#rbw-by', R.by ? `Eliminated by ${R.by}` : 'You were eliminated');
      set('#rbw-n', dead ? `Respawns end in ${clock(left)}, before your timer runs out` : l.lives ? `${l.lives} respawn left after this one` : 'This is your last respawn'); wait.classList.toggle('bad', dead);
      $('#rbwait circle:last-child').style.strokeDashoffset = String(283 * (1 - Math.max(0, Math.min(1, t / REBIRTH.wait))));
    }
  },
};
void THREE;

const CSS = `
#rebirth { position: absolute; left: 50%; top: 64px; transform: translateX(-50%); display: none; align-items: stretch; font: 800 15px/1 var(--font); color: #fff; background: rgba(8,20,64,.72); border-bottom: 3px solid #27e1ff; text-shadow: 0 1px 2px rgba(0,0,0,.6); }
#rebirth.on { display: flex; } #rebirth.late { border-color: #ffb02e; } #rebirth.off { border-color: #ff5a4a; }
#rebirth > div { display: flex; align-items: center; gap: 7px; padding: 7px 13px; } #rebirth > div + div { border-left: 1px solid rgba(255,255,255,.18); }
#rebirth small { font: 700 10px/1 var(--font); letter-spacing: .5px; opacity: .8; } #rebirth svg { width: 22px; height: 24px; }
#rb-pips { display: flex; gap: 4px; } #rb-pips i { width: 11px; height: 11px; transform: rotate(45deg); background: rgba(255,255,255,.2); margin: 0 2px; } #rb-pips i.a { background: #27e1ff; box-shadow: 0 0 8px #27e1ff; }
#rebirth.late #rb-time { color: #ffc65a; } #rebirth.off #rb-time { color: #ff8a7a; } #rb-pts { color: #fff700; }
#rbwait { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 8px; pointer-events: none; text-align: center; background: radial-gradient(ellipse at center, rgba(6,16,60,.35), rgba(6,16,60,.78)); color: #fff; text-shadow: 0 2px 5px rgba(0,0,0,.6); }
#rbwait.on { display: flex; } #rbwait h3 { margin: 0; font: italic 800 clamp(26px,5.4vh,46px)/1 var(--font); } #rbwait .ring { position: relative; width: clamp(96px,20vh,150px); aspect-ratio: 1; margin: 8px 0; }
#rbwait svg { width: 100%; height: 100%; transform: rotate(-90deg); } #rbwait circle { fill: none; stroke: rgba(255,255,255,.2); stroke-width: 7; } #rbwait circle:last-child { stroke: #27e1ff; stroke-dasharray: 283; }
#rbwait .ring b { position: absolute; inset: 0; display: grid; place-items: center; font: italic 800 clamp(34px,8vh,60px)/1 var(--font); } #rbw-by { font: 700 17px var(--font); } #rbw-n { font: 700 15px var(--font); color: #9fe8ff; }
#rbwait.bad circle:last-child { stroke: #ff6a5a; } #rbwait.bad #rbw-n { color: #ffb0a6; }
#hud.rbwaiting #br, #hud.rbwaiting #crosshair, #hud.rbwaiting #prompt { visibility: hidden; }
.rbs { display: flex; gap: 22px; align-items: center; justify-content: center; margin-top: 14px; padding: 12px 16px; background: rgba(8,20,64,.78); color: #fff; font: 700 14px/1.2 var(--font); text-align: left; }
.rbs-l { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 104px; } .rbs-l svg { width: 62px; height: 68px; } .rbs em { font: italic 800 14px var(--font); } .rbs em.up { color: #7aff5a; } .rbs em.dn { color: #ff8a7a; }
.rbs-r { width: 250px; } .rbs-r > div:not(.rbbar) { display: flex; justify-content: space-between; padding: 2px 0; } .rbs-r span { opacity: .85; } .rbs-r b { color: #9fe8ff; } .rbs-r b.neg { color: #ff8a7a; } .rbs-r .sum { margin-top: 4px; padding-top: 6px !important; border-top: 1px solid rgba(255,255,255,.25); font-size: 17px; } .rbs-r .sum b { color: #fff700; }
.rbbar { height: 7px; margin-top: 7px; background: rgba(255,255,255,.16); } .rbbar i { display: block; height: 100%; background: linear-gradient(90deg,#27e1ff,#fff700); }
#victory .rb-sum { position: absolute; left: 50%; bottom: 90px; transform: translateX(-50%); } .rb-sum:empty { display: none; }
body.mobile #rebirth { top: calc(26 * var(--u)); transform: translateX(-50%) scale(.72); transform-origin: top center; }
`;
const st = document.createElement('style'); st.id = 'rebirth-css'; st.textContent = CSS; document.head.appendChild(st);
