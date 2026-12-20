import * as THREE from 'three';
import { ICON } from './icons.js';
import { RARITY, WEAPONS, CONSUMABLES, AMMO, HALF, MAP_SIZE, worldToUV } from './config.js';
import { esc } from './game.js';
import { input } from './input.js';
import { settings, keyName, onSettings } from './settings.js';
import { EMOTES } from './character.js';
import { pic, picNow, WIN_BUCKS } from './pass.js';
import { InventoryUI } from './inventory.js';
import { DOWN } from './duo.js';
import { openBoard } from './ranked.js';
import { teamColor } from './pings.js';
import * as SFX from './audio.js';

const $ = (s, r = document) => r.querySelector(s);
const EMOTE_ICON = {
  dance: '<svg viewBox="0 0 24 24"><circle cx="12" cy="4" r="2.3"/><path d="M12 7l-1 6 3 3-1 5M11 13l-3 3-2 4M12 8l5-3M11 9L6 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  floss: '<svg viewBox="0 0 24 24"><circle cx="12" cy="4" r="2.3"/><path d="M12 7v7l-3 7M12 14l3 7M12 9l6 4M12 9l-6 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  wave: '<svg viewBox="0 0 24 24"><path d="M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5a1.5 1.5 0 0 1 3 0v8c0 4-2 7-6 7-3 0-4-2-6-5l-1-2a1.5 1.5 0 0 1 2.5-1.5L8 13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  takel: '<svg viewBox="0 0 24 24"><path d="M7 3v15h10" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>',
  clap: '<svg viewBox="0 0 24 24"><path d="M9 21l-5-6 2-2 3 3V5a1.5 1.5 0 0 1 3 0v6M12 11V4a1.5 1.5 0 0 1 3 0v7l2-2 2 2-6 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M17 3l1-2M20 5l2-1M19 8h2" stroke="currentColor" stroke-width="1.6"/></svg>',
  salute: '<svg viewBox="0 0 24 24"><path d="M4 12l7-7 2 2-5 5 9 9-2 2-9-9z" fill="currentColor"/><path d="M14 3l2 2M18 4l1 1M19 8l2 1" stroke="currentColor" stroke-width="1.6"/></svg>',
};
const fmtT = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export class HUD {
  constructor(app) {
    this.app = app;
    this.el = $('#hud');
    this.el.innerHTML = TEMPLATE;
    this.mm = $('#minimap canvas', this.el); this.mmc = this.mm.getContext('2d');
    this.cmp = $('#compass canvas', this.el); this.cmpc = this.cmp.getContext('2d');
    this.big = $('#bigmap canvas', this.el); this.bigc = this.big.getContext('2d');
    this.dmgPool = [];
    this.dmg = [];
    this.fpsAcc = 0; this.fpsN = 0; this.fps = 60; this.fpsT = 0;
    this.slow = 0;
    this.toastT = 0;
    this.feedItems = [];
    this.kickV = 0;
    this.buildHotbar();
    this.invUI = new InventoryUI(this);
    $('#btn-lobby', this.el).onclick = () => app.returnToLobby();
    $('#btn-lobby2', this.el).onclick = () => app.returnToLobby();
    $('#pm-board', this.el).onclick = () => openBoard();
    $('#btn-spec', this.el).onclick = () => { $('#death', this.el).classList.add('min'); };
    $('#pm-resume', this.el).onclick = () => app.togglePause(false);
    $('#pm-lobby', this.el).onclick = () => app.returnToLobby();
    $('#pm-settings', this.el).onclick = () => { $('#pause', this.el).classList.add('hidden'); app.openSettings(() => $('#pause', this.el).classList.remove('hidden')); };
    this.big.addEventListener('pointerdown', (e) => { const m = this.m; if (!m || !m.mapOpen || !m.pings) return; e.stopPropagation(); m.pings.mapClick(e, this.big); this.drawBigMap(m); });
    this.big.addEventListener('contextmenu', (e) => e.preventDefault());
    this.buildEmoteWheel();
    this.updateKeyLabels();
    this.applyHudSettings();
    onSettings(() => { this.updateKeyLabels(); this.applyHudSettings(); });
  }

  applyHudSettings() {
    const s = settings, size = s.minimapSize;
    this.el.classList.toggle('hp-v2', s.healthUi === 'v2');
    this.el.classList.toggle('nocompass', !s.showCompass);
    this.el.classList.toggle('nosquad', !s.showSquad);
    this.el.classList.toggle('nostats', !s.showStats);
    this.el.style.setProperty('--hs', s.hudScale / 100);
    this.el.style.setProperty('--mm', size + 'px');
    if (this.mm.width !== size - 4) this.mm.width = this.mm.height = size - 4;
    this.slow = 0;
  }

  buildEmoteWheel() {
    const w = $('#emotewheel', this.el);
    const list = (this.app.lobby?.profile?.wheel || EMOTES.slice(0, 6).map((e) => e.id)).map((id) => EMOTES.find((e) => e.id === id)), n = list.length; this.ewList = list; this._ewSel = null;
    let h = '<svg viewBox="-200 -200 400 400">';
    for (let i = 0; i < n; i++) {
      const a0 = ((i - 0.5) / n) * Math.PI * 2 - Math.PI / 2, a1 = ((i + 0.5) / n) * Math.PI * 2 - Math.PI / 2;
      const p = (a, r) => `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
      h += `<path class="seg" data-i="${i}" d="M${p(a0 + 0.02, 62)} L${p(a0 + 0.02, 190)} A190,190 0 0 1 ${p(a1 - 0.02, 190)} L${p(a1 - 0.02, 62)} A62,62 0 0 0 ${p(a0 + 0.02, 62)}Z"/>`;
    }
    h += '</svg>';
    if (n === 1) h = '<svg viewBox="-200 -200 400 400"><circle class="seg" data-i="0" r="126" style="fill:none;stroke-width:120;stroke:rgba(10,20,50,.62)"/></svg>';
    list.forEach((e, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      h += `<div class="ew-it" data-i="${i}" style="left:calc(50% + ${(Math.cos(a) * 126).toFixed(0)}px);top:calc(50% + ${(Math.sin(a) * 126).toFixed(0)}px)"><span class="ew-ic">${EMOTE_ICON[e.id] || pic('e_' + e.id)}</span><span class="ew-n">${i + 1}</span></div>`;
    });
    h += '<div class="ew-center"><b>EMOTE</b><span id="ew-name">Select</span></div>';
    w.innerHTML = h;
  }
  emoteWheel(open, sel = -1) {
    const w = $('#emotewheel', this.el);
    w.classList.toggle('on', open);
    if (!open) return;
    const want = this.app.lobby?.profile?.wheel; if (want && want.join() !== this.ewList.map((e) => e.id).join()) this.buildEmoteWheel();
    if (this._ewSel === sel) return;
    this._ewSel = sel;
    w.querySelectorAll('[data-i]').forEach((el) => el.classList.toggle('sel', +el.dataset.i === sel));
    $('#ew-name', this.el).textContent = sel >= 0 ? this.ewList[sel].name : 'Select';
  }

  updateKeyLabels() {
    const K = settings.keys;
    const pk = $('#hotbar .slot.pick .key', this.el); if (pk) pk.textContent = keyName(K.pickaxe);
    $('#edithint .ek', this.el).textContent = keyName(K.edit);
    (this.bEls || []).forEach((el) => { const t = el.dataset.t; if (t && K[t]) el.querySelector('.bkey').textContent = keyName(K[t]); });
    const ek = $('#editbar', this.el).querySelectorAll('kbd');
    ek[0].textContent = keyName(K.fire);
    ek[1].textContent = keyName(K.edit);
    ek[2].textContent = keyName(K.aim);
    (this.slotEls || []).forEach((el) => { const i = +el.dataset.i; if (i >= 0) el.querySelector('.key').textContent = keyName(K['slot' + (i + 1)]); });
  }

  buildHotbar() {
    const hb = $('#hotbar', this.el);
    let h = `<div class="slot pick" data-i="-1"><div class="ic">${ICON.pickaxeRed}</div><span class="key">${keyName(settings.keys.pickaxe)}</span></div>`;
    for (let i = 0; i < 5; i++) h += `<div class="slot" data-i="${i}"><div class="ic"></div><span class="cnt"></span><span class="key">${keyName(settings.keys['slot' + (i + 1)])}</span></div>`;
    hb.innerHTML = h;
    this.slotEls = [...hb.querySelectorAll('.slot')];
    const bb = $('#buildbar', this.el);
    const K = settings.keys;
    const pieces = [['wall', keyName(K.wall), ICON.bWall], ['floor', keyName(K.floor), ICON.bFloor], ['stair', keyName(K.stair), ICON.bStair], ['cone', keyName(K.cone), ICON.bCone]];

    bb.innerHTML = `<div class="bicon">${ICON.trapTarget}</div>` + pieces.map(([t, k, ic]) => `<div class="bslot" data-t="${t}"><span class="bkey">${k}</span>${ic}</div>`).join('') + '<div class="bslot trap"><span class="bkey">Y</span></div>';
    this.bEls = [...bb.querySelectorAll('.bslot')];
  }

  enterMatch(m) {
    this.m = m;
    this.el.classList.add('on');
    this.el.classList.remove('dead', 'victory', 'build');
    $('#death', this.el).className = 'overlay';
    $('#victory', this.el).className = 'overlay';
    $('#feed', this.el).innerHTML = '';
    $('#matchid', this.el).textContent = (m.seed >>> 0).toString(16) + 'a50dd74943a3e71d8d84fa3068'.slice(0, 18);
    $('#sq-name', this.el).textContent = m.local.name;
    const me = $('#squad .tmrow.me', this.el); me.style.setProperty('--mc', teamColor(m.local)); $('#sq-av', this.el).innerHTML = this.skinPic(m.local);
    this.lastSlots = '';
    this.el.querySelectorAll('.rb-sum').forEach((e) => { e.innerHTML = ''; }); this._rb = true;
    $('#death', this.el).classList.remove('min');
    const T = m.duo ? m.local.mates : [];
    $('#mates', this.el).innerHTML = T.map((M, i) => `<div class="mate tmrow" style="--mc:${teamColor(M)}"><div class="tm-av">${this.skinPic(M)}</div><div class="tm-col"><b>${esc(M.name)}</b><em></em><div class="sqbars"><div class="tm-line sh"><div class="tm-bar"><i></i></div><span class="tm-n">0</span></div><div class="tm-line hp"><div class="tm-bar"><i></i></div><span class="tm-n">0</span></div></div></div></div>`).join('');
    $('#matepins', this.el).innerHTML = T.map((M, i) => `<div class="matepin" style="--mc:${teamColor(M)}"><b>${esc(M.name)}</b><small></small><i></i></div>`).join('');
    $('#downed', this.el).classList.remove('on');
  }
  /** Skin-Brustbild eines Spielers fuer die Team-Anzeige (Fallback: Personen-Symbol) */
  skinPic(e) {
    let src = ''; try { src = picNow('b' + e.skin); } catch (err) { src = ''; }
    return src ? `<img src="${src}" alt="">` : ICON.person;
  }
  /** Duo: Partner-Anzeige, Marker in der Welt und K.-o.-Bildschirm */
  updateDuo(m) {
    const l = m.local, dn = $('#downed', this.el), boxes = $('#mates', this.el).children, pins = $('#matepins', this.el).children;
    const set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
    l.mates.forEach((M, k) => {
      const box = boxes[k], pin = pins[k]; if (!box || !pin) return;
      const state = M.waiting ? 'wait' : !M.alive ? 'out' : M.downed ? 'down' : ''; if (box.dataset.s !== state) box.dataset.s = state;
      const bars = box.querySelectorAll('.tm-bar i'), nums = box.querySelectorAll('.tm-n'), msh = M.alive ? M.shield : 0, mhp = M.alive ? M.hp : 0; bars[0].style.width = msh + '%'; bars[1].style.width = mhp + '%'; set(nums[0], String(Math.round(msh))); set(nums[1], String(Math.round(mhp)));
      set(box.querySelector('em'), M.waiting ? `RESPAWN ${Math.max(0, Math.ceil(M.respawnAt - m.mt))}s` : !M.alive ? 'ELIMINATED' : M.downed ? (M.revive ? 'BEING REVIVED' : 'KNOCKED OUT') : '');
      const show = M.alive && M.phase !== 'bus' && l.phase !== 'bus' && l.alive;
      if (show) {
        const cam = this.app.camera, p = this._pin || (this._pin = M.pos.clone()); p.copy(M.pos); p.y += M.downed ? 1.35 : 2.25; p.project(cam);
        let x = p.x, y = -p.y; if (p.z > 1) { x = -x; y = 0.8; }
        x = Math.max(-0.94, Math.min(0.94, x)); y = Math.max(-0.82, Math.min(0.8, y));
        pin.style.transform = `translate(${(x * 0.5 + 0.5) * innerWidth}px, ${(y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
        const d = Math.round(M.pos.distanceTo(l.pos)); set(pin.querySelector('small'), M.downed ? `${Math.max(0, Math.ceil(M.hp))} HP · ${d} m` : `${d} m`);
      }
      const cl = 'matepin' + (show ? ' on' : '') + (M.downed ? ' down' : ''); if (pin.className !== cl) pin.className = cl;
    });
    const on = l.alive && !!l.downed; dn.classList.toggle('on', on); this.el.classList.toggle('isdown', on);
    if (on) {
      const r = l.revive, by = r && m.ents.get(r.by), t = r ? `${by ? by.name : 'Teammate'} is reviving you` : `Crawl to ${m.nearestMate(l, (x) => m.standing(x))?.name || 'your teammate'}`;
      const e = dn.querySelector('span'); if (e.textContent !== t) e.textContent = t;
      dn.querySelector('i').style.width = (r ? r.p * 100 : Math.max(0, l.hp)) + '%'; dn.classList.toggle('rev', !!r);
    }
  }
  exit() { this.invUI.hide(); this.el.classList.remove('on'); this.m = null; $('#bigmap', this.el).classList.remove('on'); $('#pause', this.el).classList.remove('on'); }

  iconFor(it) { return this.app.iconFor(it); }

  feed(html, mine, victim) {
    const f = $('#feed', this.el);
    const d = document.createElement('div');
    d.className = 'fi' + (mine ? ' mine' : '') + (victim ? ' victim' : '');
    d.innerHTML = html;
    f.appendChild(d);
    while (f.children.length > 6) f.removeChild(f.firstChild);
    setTimeout(() => d.classList.add('out'), 6000);
    setTimeout(() => d.remove(), 6600);
  }
  toast(t) { const e = $('#toast', this.el); e.textContent = t; e.classList.add('on'); this.toastT = 1.6; }
  elimBanner(name, label = 'ELIMINATED') {
    const e = $('#elim', this.el);
    e.innerHTML = `<span class="lbl">${label}</span> <span class="nm">${esc(name)}</span>`;
    e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
  }
  hurt() { const e = $('#hurt', this.el); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  hitmarker(head) { const e = $('#hitmarker', this.el); e.className = head ? 'on head' : 'on'; clearTimeout(this._hm); this._hm = setTimeout(() => (e.className = ''), 120); }
  kick(v) { this.kickV = Math.min(1.5, this.kickV + v); }
  matGain(mat, n) {
    const e = document.createElement('div');
    e.className = 'matgain'; e.innerHTML = `${ICON[mat]}<b>+${n}</b>`;
    $('#matgains', this.el).appendChild(e);
    setTimeout(() => e.remove(), 900);
  }
  pieceHp(p) { const e = $('#piecehp', this.el); e.textContent = `${Math.max(0, Math.round(p.hp))} HP`; e.classList.add('on'); clearTimeout(this._ph); this._ph = setTimeout(() => e.classList.remove('on'), 900); }

  damageNumber(pos, amount, head, shield, self) {
    if (!settings.damageNumbers) return;
    let el = this.dmgPool.pop();
    if (!el) { el = document.createElement('div'); el.className = 'dmgnum'; $('#dmgnums', this.el).appendChild(el); }
    el.textContent = amount;
    el.className = 'dmgnum' + (head ? ' head' : '') + (shield ? ' shield' : '') + (self ? ' self' : '');
    el.style.display = 'block';
    this.dmg.push({ el, pos: pos.clone(), t: 0, ox: (Math.random() - 0.5) * 40 });
  }

  showDeath(r) {
    this.el.classList.add('dead');
    const d = $('#death', this.el);
    $('#d-place', d).textContent = r.place ? '#' + r.place : 'OUT';
    $('.dtitle', d).textContent = r.mateAlive ? 'YOUR TEAM IS STILL FIGHTING' : this.m.duo ? (this.m.teamSize === 2 ? 'YOUR DUO PLACED' : 'YOUR TEAM PLACED') : 'YOU PLACED';
    $('#btn-spec', d).textContent = r.mateAlive ? 'Watch Teammate' : 'Spectate';
    $('#d-by', d).innerHTML = r.killer ? `Eliminated by <b>${esc(r.killer)}</b>` : 'You were eliminated';
    $('#d-kills', d).textContent = r.kills;
    $('#d-dmg', d).textContent = this.m.stats.damage;
    $('#d-built', d).textContent = this.m.stats.built;
    d.className = 'overlay on' + (d.classList.contains('min') ? ' min' : '');
  }
  showVictory(r) {
    this.el.classList.remove('dead'); $('#death', this.el).className = 'overlay';
    this.el.classList.add('victory');
    $('#victory', this.el).className = 'overlay on';
    $('#v-kills', this.el).textContent = r.kills; $('.bk-win', this.el).innerHTML = `${ICON.bucks}+${WIN_BUCKS} BUCKS`;
  }

  update(m, dt) {
    // fps
    const nowT = performance.now(); this.fpsN++;
    if (!this.fpsT) this.fpsT = nowT;
    if (nowT - this.fpsT > 500) { this.fps = Math.round((this.fpsN * 1000) / (nowT - this.fpsT)); this.fpsT = nowT; this.fpsN = 0; this.app.onFps && this.app.onFps(this.fps); $('#fps', this.el).textContent = this.fps + ' FPS'; }
    const l = m.local;
    const inv = m.inv;
    const st = m.storm.state;
    const mt = m.mt;
    this.invUI.update(m);
    this.el.classList.toggle('build', m.buildMode);
    this.el.classList.toggle('editing', !!m.editing);
    this.el.classList.toggle('canedit', !m.editing && !!m.editTarget);
    this.el.classList.toggle('scoped', !!(m.aiming && m.curItem() && WEAPONS[m.curItem().type]?.scope));
    // vitals
    const sh = Math.round(l.shield), hp = Math.round(l.hp);
    $('#v-sh-n', this.el).textContent = sh; $('#v-hp-n', this.el).textContent = hp;
    $('#v-sh-b', this.el).style.width = sh + '%'; $('#v-hp-b', this.el).style.width = hp + '%';
    $('#sq-sh', this.el).style.width = sh + '%'; $('#sq-hp', this.el).style.width = hp + '%'; $('#sq-shn', this.el).textContent = sh; $('#sq-hpn', this.el).textContent = hp;
    // stats
    $('#s-alive', this.el).textContent = m.aliveCount();
    $('#s-kills', this.el).textContent = m.stats.kills;
    const stIcon = $('#s-storm-ic', this.el);
    const shrinking = st.status === 'shrink';
    stIcon.innerHTML = shrinking ? ICON.storm : st.shown ? ICON.storm : ICON.stormSafe;
    stIcon.classList.toggle('pulse', shrinking);
    $('#s-storm', this.el).textContent = fmtT(st.timeLeft);
    // center messages
    let msg = '';
    if (l.phase === 'bus') msg = mt < 2 ? 'The Battle Bus doors open in ' + Math.ceil(2 - mt) : m.overIsland(l.pos) ? input.touch ? 'Tap JUMP ⬆ to leave the Battle Bus' : `Press <kbd>${keyName(settings.keys.jump)}</kbd> to jump from the Battle Bus` : 'Wait until the bus is over the island';
    else if (l.phase === 'sky') msg = input.touch ? 'Tap JUMP ⬆ to deploy glider' : `Press <kbd>${keyName(settings.keys.jump)}</kbd> to deploy glider`;
    else if (st.shown && l.alive) {
      if (st.status === 'wait' && st.timeLeft < 60 && st.timeLeft > 0 && Math.floor(mt) % 20 < 5) msg = `Storm eye shrinks in <b>${fmtT(st.timeLeft)}</b>`;
      if (st.status === 'shrink' && Math.floor(mt) % 20 < 4) msg = '<span class="purple">The storm eye is shrinking!</span>';
    }
    const warn = msg && l.phase === 'ground' && st.shown ? st.status : '';
    if (warn && warn !== this.stormWarn) SFX.sfxStormWarn();
    this.stormWarn = warn;
    const cm = $('#centermsg', this.el);
    if (cm._v !== msg) { cm.innerHTML = msg; cm._v = msg; cm.classList.toggle('on', !!msg); }
    // in storm vignette
    this.el.classList.toggle('instorm', l.alive && l.phase !== 'bus' && m.storm.outside(l.pos.x, l.pos.z));
    // hotbar
    const key = JSON.stringify(inv.slots.map((s) => s && [s.type, s.rarity, s.qty])) + inv.sel + JSON.stringify(inv.ammo);
    if (key !== this.lastSlots) {
      this.lastSlots = key;
      this.slotEls.forEach((el) => {
        const i = +el.dataset.i;
        el.classList.toggle('sel', i === inv.sel && !m.buildMode);
        if (i < 0) return;
        const s = inv.slots[i];
        const ic = el.querySelector('.ic'), cnt = el.querySelector('.cnt');
        if (!s) { el.style.removeProperty('--rc'); el.style.removeProperty('--rd'); el.classList.add('empty'); ic.innerHTML = ''; cnt.textContent = ''; return; }
        el.classList.remove('empty');
        const R = RARITY[s.rarity];
        el.style.setProperty('--rc', R.color); el.style.setProperty('--rd', R.dark);
        ic.innerHTML = `<img src="${this.iconFor(s)}" alt="">`;
        cnt.textContent = s.kind === 'weapon' ? inv.ammo[WEAPONS[s.type].ammo] : s.qty;
      });
    }
    this.slotEls.forEach((el) => el.classList.toggle('sel', +el.dataset.i === inv.sel && !m.buildMode));
    this.bEls.forEach((el) => el.classList.toggle('sel', m.buildMode && el.dataset.t === m.buildType));
    // mats
    for (const k of ['wood', 'stone', 'metal']) { const e = $('#mat-' + k, this.el); e.querySelector('b').textContent = inv.mats[k]; e.classList.toggle('sel', inv.mat === k); }
    $('#buildmat', this.el).innerHTML = `${ICON[inv.mat]}<b>${inv.mats[inv.mat]}</b>`;
    // ammo
    const cur = m.curItem();
    const ae = $('#ammo', this.el);
    if (cur && cur.kind === 'weapon' && !m.buildMode) { ae.innerHTML = `<b>${cur.mag}</b><span>${inv.ammo[WEAPONS[cur.type].ammo]}</span>`; ae.classList.add('on'); }
    else ae.classList.remove('on');
    // crosshair
    const ch = $('#crosshair', this.el);
    this.kickV = Math.max(0, this.kickV - dt * 4);
    const wt = cur && cur.kind === 'weapon' ? cur.type : 'none';
    ch.dataset.w = m.buildMode || m.editing ? 'build' : wt === 'pump' || wt === 'tac' ? 'pump' : wt;
    const spread = 8 + (l.speed > 1 ? 8 : 0) + (!l.onGround ? 10 : 0) + this.kickV * 14 - (m.aiming ? 5 : 0);
    ch.style.setProperty('--sp', Math.max(3, spread) + 'px');
    // progress ring
    const pr = $('#progress', this.el);
    let prog = null, label = '';
    if (m.reloading) { prog = 1 - m.reloading.t / m.reloading.total; label = 'Reloading'; }
    if (m.using) { prog = 1 - m.using.t / m.using.total; label = 'Using ' + CONSUMABLES[m.using.slot.type].name; }
    if (m.chestOpen) { prog = 1 - m.chestOpen.t / 0.5; label = 'Searching'; }
    const rv = m.reviving || (l.downed && l.revive ? { t: l.revive.p * DOWN.revive } : null), left = rv ? DOWN.revive - rv.t : null;
    if (rv) { prog = rv.t / DOWN.revive; label = m.reviving ? 'Reviving ' + m.reviving.e.name : 'Being revived'; }
    if (prog !== null) { pr.classList.add('on'); pr.style.setProperty('--p', prog); $('#progress span', this.el).textContent = label + ' ' + Math.max(0, (left ?? m.reloading?.t ?? m.using?.t ?? m.chestOpen?.t ?? 0)).toFixed(1); }
    else pr.classList.remove('on');
    // prompt
    this.updatePrompt(m);
    if (m.rebirth || this._rb) { this._rb = m.rebirth; m.hudRebirth(); }
    if (m.duo) this.updateDuo(m); else this.el.classList.remove('isdown');
    // toast
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('#toast', this.el).classList.remove('on'); }
    // damage numbers
    const cam = this.app.camera;
    const W = innerWidth, H = innerHeight;
    for (let i = this.dmg.length - 1; i >= 0; i--) {
      const d = this.dmg[i];
      d.t += dt;
      const p = d.pos.clone().project(cam);
      if (d.t > 0.9 || p.z > 1) { d.el.style.display = 'none'; this.dmgPool.push(d.el); this.dmg.splice(i, 1); continue; }
      const x = (p.x * 0.5 + 0.5) * W + d.ox * d.t, y = (-p.y * 0.5 + 0.5) * H - d.t * 60;
      d.el.style.transform = `translate(${x}px, ${y}px) scale(${1.4 - Math.min(0.4, d.t * 2)})`;
      d.el.style.opacity = d.t > 0.6 ? (0.9 - d.t) / 0.3 : 1;
    }
    // compass + minimap
    this.drawCompass(m);
    this.slow -= dt;
    if (this.slow <= 0) { this.slow = 1 / 30; this.drawMinimap(m); if (m.mapOpen) this.drawBigMap(m); }
  }

  updatePrompt(m) {
    const el = $('#prompt', this.el);
    const p = m.prompt;
    if (!p || !m.local.alive) { el.classList.remove('on'); this._pk = null; return; }
    const it = p.item;
    const key = p.kind === 'chest' ? 'chest' : p.kind === 'sprite' ? 'sprite' + p.sprite.i : p.kind === 'revive' ? 'revive' + p.e.id : it.id + p.full;
    if (this._pk !== key) {
      this._pk = key;
      if (p.kind === 'chest') {
        el.innerHTML = `<div class="pcard chest"><div class="ph">${input.touch ? 'Hold here' : `Hold <kbd>${keyName(settings.keys.interact)}</kbd>`} to Search</div><div class="pn">CHEST</div></div>`;
      } else if (p.kind === 'revive') {
        el.innerHTML = `<div class="pcard chest revive"><div class="ph">${input.touch ? 'Hold here' : `Hold <kbd>${keyName(settings.keys.interact)}</kbd>`} to Revive</div><div class="pn">${esc(p.e.name)}</div></div>`;
      } else if (p.kind === 'sprite') {
        el.innerHTML = `<div class="pcard chest"><div class="ph"><kbd>${keyName(settings.keys.interact)}</kbd> Mitnehmen · ${p.info.power}</div><div class="pn">${p.info.icon} ${p.info.name.toUpperCase()}</div></div>`;
      } else {
        const R = RARITY[it.rarity || 0];
        let sub = '', stats = '', title = '', name = '';
        if (it.kind === 'weapon') {
          const W = WEAPONS[it.type];
          title = `${R.name} | Ranged Weapon`;
          name = W.name;
          sub = `<div class="pl">${ICON.bolt}<span>Ranged | ${W.type}</span></div><div class="pl am">Ammo: ${AMMO[W.ammo].name}</div>`;
          stats = `<div class="pst"><span class="dm">${ICON.bolt}<b>${W.dmg[Math.min(it.rarity, W.dmg.length - 1)]}</b></span><span class="r">R</span><span class="stars">${'★'.repeat(it.rarity + 1)}<i>${'★'.repeat(4 - it.rarity)}</i></span><span class="lv">LV ${1 + it.rarity * 4}</span></div>`;
        } else if (it.kind === 'consumable') {
          const C = CONSUMABLES[it.type];
          title = `${R.name} | Consumable`; name = C.name;
          sub = `<div class="pl">${C.kind === 'heal' ? `Restores ${C.heal} Health (max ${C.max})` : `Grants ${C.shield} Shield (max ${C.max})`}</div><div class="pl am">Use time: ${C.time}s</div>`;
          stats = `<div class="pst"><span class="dm">x<b>${Number(it.qty) | 0}</b></span></div>`;
        } else { title = 'Resource'; name = it.type; }
        el.innerHTML = `${p.full ? `<div class="pfull">${ICON.pack}Backpack full!</div>` : ''}<div class="pside"><span>${it.qty > 1 && it.kind !== 'weapon' ? (Number(it.qty) | 0) + ' ×' : ''}</span><span><kbd>${keyName(settings.keys.interact)}</kbd> ${p.full ? 'SWAP' : 'PICK UP'}</span></div><div class="pcard" style="--rc:${R.color};--rd:${R.dark}"><div class="ph" style="color:${R.color}">${title}</div><div class="pn">${esc(name.toUpperCase())}</div>${sub}${stats}</div>`;
      }
    }
    el.classList.add('on');
  }

  drawCompass(m) {
    const c = this.cmpc, W = this.cmp.width, H = this.cmp.height;
    c.clearRect(0, 0, W, H);
    const yaw = m.camYaw;
    let head = ((-yaw * 180) / Math.PI) % 360; if (head < 0) head += 360;
    const span = 110; // degrees visible
    c.textAlign = 'center';
    for (let d = Math.floor((head - span / 2) / 15) * 15; d <= head + span / 2; d += 15) {
      const x = W / 2 + ((d - head) / span) * W;
      const a = Math.abs(x - W / 2) / (W / 2);
      c.globalAlpha = Math.max(0, 1 - a * a);
      const dd = ((d % 360) + 360) % 360;
      const L = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[dd];
      c.fillStyle = '#fff';
      c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 4;
      if (L) { c.font = L.length === 1 ? '700 30px Oswald' : '500 22px "Noto Sans"'; c.fillText(L, x, 40); }
      else { c.font = '500 13px "Noto Sans"'; c.fillText(dd, x, 42); c.fillRect(x - 1, 12, 2, 10); }
    }
    c.globalAlpha = 1;
  }

  drawMinimap(m) {
    const c = this.mmc, S = this.mm.width;
    const l = m.local;
    const tgt = !l.alive && m.spectate ? m.spectate : l;
    const img = this.app.world.mapLabeled;
    const ppm = img.width / MAP_SIZE; // px per meter
    const view = { near: 160, normal: 230, far: 340 }[settings.minimapZoom] || 230;
    const [u, v] = worldToUV(tgt.pos.x, tgt.pos.z);
    const sx = u * img.width - (view * ppm) / 2, sy = v * img.height - (view * ppm) / 2;
    c.fillStyle = '#2f8fd0'; c.fillRect(0, 0, S, S);
    c.drawImage(img, sx, sy, view * ppm, view * ppm, 0, 0, S, S);
    const toS = (x, z) => [((x / MAP_SIZE + 0.5) * img.width - sx) / (view * ppm) * S, ((z / MAP_SIZE + 0.5) * img.height - sy) / (view * ppm) * S];
    const k = S / view;
    this.drawStorm(c, m, toS, k, S);
    // bus path
    if (l.phase === 'bus' || l.phase === 'sky') this.drawBusLine(c, m, toS);
    // player arrow
    const [px, py] = toS(tgt.pos.x, tgt.pos.z);
    if (m.pings) m.pings.drawMap(c, toS, S, 7);
    this.drawMate(c, m, toS, S, 7);
    this.drawArrow(c, px, py, m.camYaw, 9);
  }

  drawStorm(c, m, toS, k, S) {
    const st = m.storm.state;
    if (!st.shown) return;
    const [cx, cy] = toS(st.x, st.z);
    c.save();
    c.beginPath(); c.rect(-10, -10, S + 20, S + 20); c.arc(cx, cy, st.r * k, 0, Math.PI * 2, true);
    c.fillStyle = 'rgba(176, 70, 255, 0.45)'; c.fill();
    c.beginPath(); c.arc(cx, cy, st.r * k, 0, Math.PI * 2); c.strokeStyle = '#3a4fff'; c.lineWidth = 3; c.stroke();
    const [nx, ny] = toS(st.nx, st.nz);
    c.beginPath(); c.arc(nx, ny, st.nr * k, 0, Math.PI * 2); c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.stroke();
    c.restore();
  }
  drawBusLine(c, m, toS) {
    const a = toS(m.busStart.x, m.busStart.z), b = toS(m.busEnd.x, m.busEnd.z);
    c.save(); c.setLineDash([8, 6]); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.restore();
  }
  drawArrow(c, x, y, yaw, s) {
    c.save(); c.translate(x, y); c.rotate(-yaw);
    c.beginPath(); c.moveTo(0, -s * 1.2); c.lineTo(s * 0.8, s); c.lineTo(0, s * 0.45); c.lineTo(-s * 0.8, s); c.closePath();
    c.fillStyle = '#fff'; c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 2; c.stroke(); c.fill(); c.restore();
  }

  drawMate(c, m, toS, S, s) {
    if (!m.duo) return;
    m.local.mates.forEach((M, i) => { if (M.alive && M !== m.spectate) this.drawOne(c, M, toS, S, s, teamColor(M)); });
  }
  drawOne(c, M, toS, S, s, col) {
    let [x, y] = toS(M.pos.x, M.pos.z); x = Math.max(s, Math.min(S - s, x)); y = Math.max(s, Math.min(S - s, y));
    c.save(); c.translate(x, y); c.strokeStyle = 'rgba(0,0,0,.75)'; c.lineWidth = 2;
    if (M.downed) { c.fillStyle = '#ff4a4a'; c.beginPath(); c.arc(0, 0, s, 0, 7); c.stroke(); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-s * 0.5, 0); c.lineTo(s * 0.5, 0); c.moveTo(0, -s * 0.5); c.lineTo(0, s * 0.5); c.stroke(); } else { c.rotate(-M.yaw); c.fillStyle = col; c.beginPath(); c.moveTo(0, -s * 1.2); c.lineTo(s * 0.8, s); c.lineTo(0, s * 0.45); c.lineTo(-s * 0.8, s); c.closePath(); c.stroke(); c.fill(); }
    c.restore();
  }

  drawBigMap(m) {
    const c = this.bigc, S = this.big.width;
    const img = this.app.world.mapLabeled;
    c.drawImage(img, 0, 0, S, S);
    const toS = (x, z) => [(x / MAP_SIZE + 0.5) * S, (z / MAP_SIZE + 0.5) * S];
    this.drawStorm(c, m, toS, S / MAP_SIZE, S);
    if (m.mt < m.busDur + 5) this.drawBusLine(c, m, toS);
    // grid
    c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 1;
    c.fillStyle = 'rgba(255,255,255,.9)'; c.font = '600 14px "Noto Sans"'; c.textAlign = 'center';
    for (let i = 1; i < 10; i++) { const p = (i / 10) * S; c.beginPath(); c.moveTo(p, 0); c.lineTo(p, S); c.moveTo(0, p); c.lineTo(S, p); c.stroke(); }
    const l = m.local;
    const tgt = !l.alive && m.spectate ? m.spectate : l;
    const [px, py] = toS(tgt.pos.x, tgt.pos.z);
    if (m.pings) m.pings.drawMap(c, toS, S, 9);
    this.drawMate(c, m, toS, S, 9);
    this.drawArrow(c, px, py, m.camYaw, 11);
  }
  setMap(open) { $('#bigmap', this.el).classList.toggle('on', open); if (open && this.m) this.drawBigMap(this.m); }
  setPause(open) { if (open) this.invUI.hide(); $('#pause', this.el).classList.toggle('on', open); }
}

const cols = 'ABCDEFGHIJ'.split('');
const TEMPLATE = `
<div id="instorm"></div>
<div id="hurt"></div>
<div id="scope"><div class="ring"></div></div>
<div id="matchid"></div>
<div id="squad">
  <div class="tmrow me" style="--mc:#00e5ff"><div class="tm-av" id="sq-av">${ICON.person}</div><div class="tm-col"><b id="sq-name">Player</b>
    <div class="sqbars"><div class="tm-line sh"><div class="tm-bar"><i id="sq-sh"></i></div><span class="tm-n" id="sq-shn">0</span></div><div class="tm-line hp"><div class="tm-bar"><i id="sq-hp"></i></div><span class="tm-n" id="sq-hpn">100</span></div></div></div></div>
  <div id="mates"></div></div>
<div id="matepins"></div>
<div id="downed"><h3>KNOCKED OUT</h3><span></span><div class="db"><i></i></div></div>
<div id="rebirth"><div id="rb-rank"></div><div><small>RESPAWNS</small><span id="rb-left">2</span><span id="rb-pips"></span></div><div><small>RESPAWNS END</small><span id="rb-time">5:30</span></div><div><small>POINTS</small><span id="rb-pts">0</span></div></div>
<div id="rbwait"><span id="rbw-by"></span><h3>RESPAWNING IN</h3><div class="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45"/><circle cx="50" cy="50" r="45"/></svg><b id="rbw-t">20</b></div><span id="rbw-n"></span></div>
<div id="feed"></div>
<div id="compass"><div class="tri"></div><canvas width="620" height="56"></canvas></div>
<div id="tr">
  <div id="minimap"><canvas width="208" height="208"></canvas></div>
  <div id="stats"><span class="st"><i id="s-storm-ic"></i><b id="s-storm">0:00</b></span><span class="st"><i>${ICON.person}</i><b id="s-alive">0</b></span><span class="st"><i>${ICON.skull}</i><b id="s-kills">0</b></span></div>
  <div id="fps">60 FPS</div>
</div>
<div id="centermsg"></div>
<div id="elim"></div>
<div id="toast"></div>
<div id="crosshair"><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><i class="dot"></i><i class="circ"></i></div>
<div id="hitmarker"></div>
<div id="dmgnums"></div>
<div id="piecehp"></div>
<div id="buildmat"></div>
<div id="matgains"></div>
<div id="progress"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle class="fg" cx="20" cy="20" r="17"/></svg><span></span></div>
<div id="prompt"></div>
<div id="emotewheel"></div>
<div id="edithint"><span class="ek">G</span><b>Edit</b></div>
<div id="editbar"><div class="et">EDIT MODE</div><div class="er"><span><kbd>LMB</kbd>Select</span><span><kbd>G</kbd>Confirm</span><span><kbd>RMB</kbd>Reset</span></div></div>
<div id="br">
  <div id="matsrow"><span class="ikey">I</span><span class="pack">${ICON.pack}<b>5</b><b class="max">5</b></span></div>
  <div id="mats"><div class="mat" id="mat-wood">${ICON.wood}<b>0</b></div><div class="mat" id="mat-stone">${ICON.stone}<b>0</b></div><div class="mat" id="mat-metal">${ICON.metal}<b>0</b></div></div>
  <div id="buildbar"></div>
  <div id="hotbar"></div>
</div>
<div id="vitals">
  <div id="ammo"></div>
  <div class="vrow sh"><i>${ICON.shield}</i><span class="nums"><b id="v-sh-n">0</b><em>100</em></span><div class="bar"><div id="v-sh-b"></div></div></div>
  <div class="vrow hp"><i>${ICON.cross}</i><span class="nums"><b id="v-hp-n">100</b><em>100</em></span><div class="bar"><div id="v-hp-b"></div></div></div>
</div>
<div id="bigmap"><div class="bm-wrap"><div class="bm-cols">${cols.map((c) => `<span>${c}</span>`).join('')}</div><div class="bm-rows">${cols.map((_, i) => `<span>${i + 1}</span>`).join('')}</div><canvas width="760" height="760"></canvas></div><div class="bm-help"><kbd>LMB</kbd> Marker &nbsp; <kbd>Shift</kbd>+<kbd>LMB</kbd> Ping &nbsp; <kbd>RMB</kbd> Remove &nbsp; <kbd>M</kbd> Close map</div></div>
<div id="inventory" class="overlay"></div>
<div id="pause" class="overlay"><div class="pm"><div class="pm-top"><h2>GAME MENU</h2></div>
  <div class="pm-body"><button id="pm-resume">Resume</button>
  <button id="pm-settings">Settings</button>
  <button id="pm-board">Rebirth Leaderboard</button>
  <h3 class="pm-h">Controls</h3>
  <div class="pm-keys"><div><kbd>WASD</kbd><span>Move</span></div><div><kbd>Space</kbd><span>Jump</span></div><div><kbd>Shift</kbd><span>Crouch</span></div><div><kbd>LMB</kbd><span>Fire</span></div><div><kbd>RMB</kbd><span>Aim</span></div><div><kbd>R</kbd><span>Reload</span></div><div><kbd>E</kbd><span>Interact</span></div><div><kbd>1–5</kbd><span>Slots</span></div><div><kbd>F</kbd><span>Pickaxe</span></div><div><kbd>Q</kbd><span>Wall</span></div><div><kbd>X</kbd><span>Floor</span></div><div><kbd>C</kbd><span>Stairs</span></div><div><kbd>V</kbd><span>Cone</span></div><div><kbd>Tab</kbd><span>Inventory</span></div><div><kbd>G</kbd><span>Edit</span></div><div><kbd>B</kbd><span>Emote</span></div><div><kbd>M</kbd><span>Map</span></div></div>
  <p class="pm-note">RMB in build mode = material · rebind in Settings</p></div>
  <div class="pm-bottom"><button id="pm-lobby" class="danger">Return to Lobby</button></div></div></div>
<div id="victory" class="overlay"><div class="vbanner"><span class="v1">#1</span><span class="vtxt">Victory Royale!</span></div><div class="bk-win"></div><div class="rb-sum"></div>
  <div class="bottombar"><span class="vk">Eliminations: <b id="v-kills">0</b></span><button><kbd>M</kbd> View Match Stats</button><button>Report Player</button><button id="btn-lobby">Return To Lobby</button></div></div>
<div id="death" class="overlay"><div class="dcard"><div class="dplace" id="d-place">#2</div><div class="dtitle">YOU PLACED</div><div class="dby" id="d-by"></div>
  <div class="dstats"><div><b id="d-kills">0</b><span>Eliminations</span></div><div><b id="d-dmg">0</b><span>Damage dealt</span></div><div><b id="d-built">0</b><span>Structures built</span></div></div><div class="rb-sum"></div></div>
  <div class="bottombar"><button id="btn-spec">Spectate</button><button>Report Player</button><button id="btn-lobby2">Return To Lobby</button></div></div>
`;
