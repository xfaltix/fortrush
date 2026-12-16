import * as THREE from 'three';
import { Avatar, EMOTES } from './character.js';
import { settings } from './settings.js';
import { SKINS, MAX_PLAYERS, MATCHMAKING_WAIT, GAME_NAME } from './config.js';
import { net, initNet, joinRoom, leaveRoom, send, on } from './net.js';
import { ICON } from './icons.js';
import * as ACC from './account.js';
import * as SFX from './audio.js';
import { esc } from './game.js';
import { pairTeams } from './duo.js';
import { RANKED, renderBoard } from './ranked.js';
const MODE_NAMES = { solo: 'SOLO', duos: 'DUOS', rebirth: 'REBIRTH' }, okMode = (m) => (Object.hasOwn(MODE_NAMES, m) ? m : 'solo');
import { CHALLENGES, CHALLENGE_XP, progress } from './challenges.js';

const $ = (s, r = document) => r.querySelector(s);

const DISCOVER_TIME = 6; // s nach Lobby-Beitritt, bevor gestartet werden darf
const JOIN_GRACE = 5;    // s nach dem zuletzt dazugekommenen Spieler
const CUSTOM_WAIT = 60;  // s max. Wartezeit auf Freunde im Custom-Key

// Weihnachts-Theme: automatisch den ganzen Dezember (Monat 11), sonst Standard.
// Zum Testen: ?xmas=1 (erzwingen) oder ?xmas=0 (ausschalten) an die URL hängen.
const SEASON_NAME = 'SEASON 1';
function isChristmas() {
  try { const q = new URLSearchParams(location.search).get('xmas'); if (q === '1') return true; if (q === '0') return false; } catch (e) { /* ignore */ }
  return new Date().getMonth() === 11;
}

export class Lobby {
  constructor(app) {
    this.app = app;
    this.el = $('#lobby');
    this.profile = { name: 'Player' + Math.floor(1000 + Math.random() * 9000), skin: 0, level: 1, xp: 0, wins: 0, matches: 0, kills: 0 };
    this.code = '';
    this.mode = 'solo'; this.modeT = 0; this.fill = true; this.partner = ''; // partner = Name des Wunschpartners (eingeladener Freund)
    this.queued = false;
    this.peers = new Map();
    this.xmas = isChristmas();
    this.user = null;
    this.guest = false;
    this.buildScene();
    this.buildUI();
    const session = ACC.resume();
    if (session) this.useAccount(session);
  }

  save() { ACC.saveProgress(this.user, this.profile); }

  useAccount({ id, data }) {
    this.user = id;
    this.profile.ch = {}; // Missionen gehören zum Konto, nicht zum Gast davor
    Object.assign(this.profile, data);
    $('#lb-pname', this.el).textContent = this.profile.name;
    $('#lb-account', this.el).textContent = 'Logout';
    this.setSkin(this.profile.skin);
    this.refreshProfile();
  }

  loginModal() {
    const m = this.modal(`<h3>LOGIN</h3><p>Log in to save your progress in this browser.</p><input id="lb-user" maxlength="16" placeholder="Username" autocomplete="username"><input id="lb-pass" type="password" maxlength="64" placeholder="Password" autocomplete="current-password"><p id="lb-err"></p><button class="mbtn" id="lb-login">LOGIN</button><button class="mbtn" id="lb-register">REGISTER</button><button class="mbtn" id="lb-guest">PLAY AS GUEST (no saving)</button>`);
    m.onclick = null; // Klick daneben schließt das Login nicht
    const user = $('#lb-user', m), pass = $('#lb-pass', m);
    const run = async (fn) => {
      const r = await fn(user.value, pass.value, this.profile);
      if (r.error) { $('#lb-err', m).textContent = r.error; return; }
      m.classList.remove('on');
      this.useAccount(r);
      SFX.initAudio(); SFX.sfxClick();
    };
    $('#lb-login', m).onclick = () => run(ACC.login);
    $('#lb-register', m).onclick = () => run(ACC.register);
    $('#lb-guest', m).onclick = () => { this.guest = true; m.classList.remove('on'); };
    pass.onkeydown = (e) => { if (e.key === 'Enter') run(ACC.login); };
    user.focus();
  }

  logout() {
    if (this.queued) this.cancelQueue();
    this.save();
    ACC.logout();
    this.user = null;
    this.guest = false;
    Object.assign(this.profile, { name: 'Player' + Math.floor(1000 + Math.random() * 9000), skin: 0, level: 1, xp: 0, wins: 0, matches: 0, kills: 0, ch: {} });
    $('#lb-pname', this.el).textContent = this.profile.name;
    $('#lb-account', this.el).textContent = 'Login';
    this.tab('LOBBY');
    this.setSkin(0);
    this.refreshProfile();
    this.loginModal();
  }

  buildScene() {
    const X = this.xmas;
    const s = new THREE.Scene();
    this.scene = s;
    const c = document.createElement('canvas'); c.width = 2; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    if (X) { gr.addColorStop(0, '#07142e'); gr.addColorStop(0.55, '#1c4272'); gr.addColorStop(1, '#8fb4d8'); }
    else { gr.addColorStop(0, '#0b1a3e'); gr.addColorStop(0.5, '#1a3a78'); gr.addColorStop(1, '#0a1530'); }
    g.fillStyle = gr; g.fillRect(0, 0, 2, 256);
    const bg = new THREE.CanvasTexture(c); bg.colorSpace = THREE.SRGBColorSpace;
    s.background = bg;
    s.fog = X ? new THREE.Fog(0x7fa3cc, 16, 44) : new THREE.Fog(0x0e2350, 14, 40);
    this.cam = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 100);
    this.cam.position.set(0, 1.7, 7.8);
    this.cam.lookAt(0, 1.15, 0);
    s.add(X ? new THREE.HemisphereLight(0xbcd8ff, 0x405070, 1.2) : new THREE.HemisphereLight(0x8ab8ff, 0x101830, 1.1));
    const key = new THREE.SpotLight(0xffffff, 60, 20, 0.45, 0.6);
    key.position.set(0, 7, 2); key.target.position.set(0, 0, 0);
    s.add(key, key.target);
    const rim = new THREE.DirectionalLight(X ? 0xff8a70 : 0x5ad0ff, 1.4); rim.position.set(-3, 3, -4); s.add(rim);
    // floor
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshLambertMaterial({ color: X ? 0xdce8f6 : 0x18284e }));
    floor.rotation.x = -Math.PI / 2; s.add(floor);
    // grid lines on floor
    // pedestals
    const ped = (x, z, main) => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.22, 48), new THREE.MeshPhongMaterial({ color: X ? 0x5a2a30 : 0x2a3550, shininess: 80 }));
      base.position.y = 0.11; grp.add(base);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: X ? (main ? 0xff4a4a : 0x3fae5a) : (main ? 0x40e8ff : 0x5070a0) }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.23; grp.add(ring);
      const top = new THREE.Mesh(new THREE.CircleGeometry(0.95, 48), new THREE.MeshBasicMaterial({ color: X ? (main ? 0xd83030 : 0x1c3a28) : (main ? 0x30c8f0 : 0x1a2a48), transparent: true, opacity: main ? 0.85 : 1 }));
      top.rotation.x = -Math.PI / 2; top.position.y = 0.225; grp.add(top);
      grp.position.set(x, 0, z);
      s.add(grp);
      return grp;
    };
    ped(0, 0, true);
    this.slots = [[-2.5, -1.3], [2.5, -1.3], [5.0, -4.0]].map(([x, z]) => { ped(x, z, false); return new THREE.Vector3(x, 1.5, z); });
    // light beam
    const gc = document.createElement('canvas'); gc.width = 4; gc.height = 128;
    const gx = gc.getContext('2d'); const gg = gx.createLinearGradient(0, 0, 0, 128);
    gg.addColorStop(0, 'rgba(255,255,255,0)'); gg.addColorStop(0.6, 'rgba(255,255,255,0.6)'); gg.addColorStop(1, 'rgba(255,255,255,1)');
    gx.fillStyle = gg; gx.fillRect(0, 0, 4, 128);
    const gtex = new THREE.CanvasTexture(gc);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.25, 7, 32, 1, true), new THREE.MeshBasicMaterial({ color: X ? 0xffe2b0 : 0x9ae6ff, alphaMap: gtex, transparent: true, opacity: 0.16, fog: false, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    beam.position.y = 3.5; s.add(beam);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 1.4, 32, 1, true), new THREE.MeshBasicMaterial({ color: X ? 0xff7a6a : 0x40e0ff, alphaMap: gtex, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.y = 0.9; glow.visible = false; s.add(glow);
    const cyan = new THREE.PointLight(X ? 0xff5a4a : 0x30d8ff, 6, 1.8, 1.5); cyan.position.set(0, 0.3, 0.4); s.add(cyan);
    this.glow = glow;
    // particles
    const pg = new THREE.BufferGeometry();
    const pts = new Float32Array(600 * 3);
    for (let i = 0; i < 600; i++) { pts[i * 3] = (Math.random() - 0.5) * 30; pts[i * 3 + 1] = Math.random() * 10; pts[i * 3 + 2] = -Math.random() * 20 + 3; }
    pg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.parts = new THREE.Points(pg, X
      ? new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.95, depthWrite: false })
      : new THREE.PointsMaterial({ color: 0x9fd8ff, size: 0.05, transparent: true, opacity: 0.8 }));
    s.add(this.parts);
    if (X) this.buildXmas(s);
    this.setSkin(this.profile.skin);
  }

  // Dezember-Deko: Tannenbäume mit blinkenden Lichtern, Geschenke, Schneehaufen
  buildXmas(s) {
    this.xmasLights = [];
    const colors = [0xff3a3a, 0xffd23a, 0x3ad0ff, 0xff8ae0, 0x6aff6a];
    const tree = (x, z, sc) => {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.6, 10), new THREE.MeshLambertMaterial({ color: 0x5a3a20 }));
      trunk.position.y = 0.3; g.add(trunk);
      const greens = [0x1f6b3a, 0x25803f, 0x2d9448];
      for (let i = 0; i < 3; i++) {
        const r = 1.5 - i * 0.4, h = 1.5;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), new THREE.MeshLambertMaterial({ color: greens[i] }));
        cone.position.y = 1.1 + i * 0.95; g.add(cone);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.42, 14), new THREE.MeshLambertMaterial({ color: 0xf2f7ff }));
        cap.position.y = cone.position.y + h * 0.3; cap.scale.setScalar(1.02); g.add(cap);
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2 + i, rr = r * (0.55 + Math.random() * 0.2);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshBasicMaterial({ color: colors[(k + i) % colors.length] }));
          bulb.position.set(Math.cos(a) * rr, cone.position.y - h * 0.18 + Math.random() * 0.2, Math.sin(a) * rr);
          bulb.userData.ph = Math.random() * 6; g.add(bulb); this.xmasLights.push(bulb);
        }
      }
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
      star.position.y = 4.15; star.userData.star = true; g.add(star); this.xmasLights.push(star);
      g.position.set(x, 0, z); g.scale.setScalar(sc); s.add(g);
    };
    tree(-7.5, -6, 1.1); tree(8, -7.5, 1.3); tree(-11, -11, 1.5); tree(3.2, -10, 1.2); tree(12, -3, 1);
    const gift = (x, z, w, h, c, rc, ry) => {
      const g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshLambertMaterial({ color: c })); b.position.y = h / 2; g.add(b);
      const m = new THREE.MeshLambertMaterial({ color: rc });
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 1.02, w * 0.18), m); r1.position.y = h / 2; g.add(r1);
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.18, h * 1.02, w * 1.02), m); r2.position.y = h / 2; g.add(r2);
      const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(w * 0.12, w * 0.04, 24, 6), m); bow.position.y = h + w * 0.1; g.add(bow);
      g.position.set(x, 0, z); g.rotation.y = ry; s.add(g);
    };
    gift(-4.6, -1.0, 0.7, 0.55, 0xd83030, 0xffe066, 0.4); gift(-5.3, -0.2, 0.5, 0.4, 0x2f9a4a, 0xffffff, -0.3);
    gift(4.4, -0.2, 0.6, 0.5, 0x3a7ae0, 0xff5a5a, 0.2); gift(5.5, -1.4, 0.8, 0.65, 0xf2f2f2, 0xd83030, -0.5);
    const mound = (x, z, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xf4f8ff })); m.scale.y = 0.45; m.position.set(x, 0, z); s.add(m); };
    mound(-3.8, -3.5, 1.1); mound(6.8, -4.2, 1.4); mound(-9, -3, 1.6); mound(0.5, -6.5, 1.3);
  }

  santaHat(av) {
    const hat = new THREE.Group();
    const red = new THREE.MeshLambertMaterial({ color: 0xd42a2a }), white = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.34, 14), red); cone.position.set(0, 0.17, 0); cone.rotation.x = -0.28; cone.position.z = 0.04;
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.04, 8, 20), white); brim.rotation.x = Math.PI / 2;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), white); ball.position.set(0, 0.33, 0.13);
    hat.add(cone, brim, ball);
    hat.position.set(0, 0.222, 0.016); hat.rotation.x = 0.1; hat.scale.setScalar(0.8); // sitzt auf dem neuen Kopf
    av.headG.add(hat);
  }

  setSkin(i) {
    this.profile.skin = i;
    if (this.avatar) this.scene.remove(this.avatar.root);
    this.avatar = new Avatar(i);
    this.avatar.setWeapon(null);
    if (this.xmas) this.santaHat(this.avatar);
    this.avatar.root.position.y = 0.23;
    this.scene.add(this.avatar.root);
    this.avatar.root.rotation.y = Math.PI + 0.25;
    this.save();
  }

  buildUI() {
    const el = this.el;
    el.classList.toggle('xmas', !!this.xmas);
    el.innerHTML = `
      <div class="lb-top">
        <div class="logo">${GAME_NAME}</div>
        <nav class="tabs">${['LOBBY', 'BATTLE PASS', 'CHALLENGES', 'LOCKER', 'ITEM SHOP', 'PROFILE', 'LEADERBOARDS', 'STORE'].map((t, i) => `<button class="tab${i === 0 ? ' on' : ''}" data-tab="${t}">${t}${t === 'LOCKER' ? '<i class="bang">!</i>' : ''}</button>`).join('')}</nav>
        <div class="lb-right"><div class="cur">${ICON.vbuck}<b>0</b><span class="plus">+</span></div><div class="cur">${ICON.friends}<b id="lb-friends">0</b></div><div class="burger"><i></i><i></i><i></i></div></div>
      </div>
      <div class="lb-region">${GAME_NAME}<br>EU</div>
      <div class="lb-left">
        <div class="season">${SEASON_NAME}${this.xmas ? ' · WINTERFEST ❄' : ''}</div>
        <div class="lvl"><div class="badge"><svg viewBox="0 0 60 70"><path d="M4 4h52v40L30 66 4 44z" fill="#cfe8ff" stroke="#fff" stroke-width="3"/><path d="M8 34c6-5 10 3 16-1s10-6 16 0 10 2 12-1v8c-4 3-8 1-12-2s-10 0-16 2-10-4-16 0z" fill="#3a8ae0"/><path d="M8 24c6-5 10 3 16-1s10-6 16 0 10 2 12-1v6c-4 3-8 1-12-2s-10 0-16 2-10-4-16 0z" fill="#3a8ae0" opacity=".7"/></svg></div>
          <div class="lvinfo"><div class="lv">LEVEL <b id="lb-level">1</b></div><div class="xp"><span id="lb-xp">0</span> / 100</div><div class="xpbar"><i id="lb-xpbar"></i></div><div class="nxt"><span>NEXT REWARD: LVL <b>5</b></span></div></div>
          <div class="stars"><span>${ICON.star}<b>2</b></span><span>${ICON.star}<b>5</b></span></div></div>
        <div class="bp locked"><span>BATTLE PASS</span><i>${ICON.lock}</i></div>
        <div class="bp free"><div><span>FREE PASS</span><small>TIER 1</small></div><b>${ICON.star} 0 / 10</b></div>
        <div class="dc"><div class="dch">DAILY CHALLENGES</div><div class="dci"><span>Outlive Opponents</span><div class="dcb"><div class="xpbar"><i id="lb-ch"></i></div><b id="lb-chn">0 / 300</b><span class="xpb">XP</span><b>500</b><span class="st">${ICON.star}</span><b>5</b></div></div></div>
      </div>
      <div class="lb-name" id="lb-name"><div class="nm"><span class="sq"></span>${ICON.crown}<b id="lb-pname"></b><span class="spk">${ICON.speaker}</span></div><div class="ready" id="lb-ready">Not Ready</div></div>
      <div class="plus-slot">+</div><div class="plus-slot">+</div><div class="plus-slot">+</div>
      <div class="lb-mate" id="lb-mate"><b></b><small></small></div>
      <button class="friends-btn">Win More With Friends</button>
      <div class="lb-mode">
        <div class="newmode">New Mode Available!</div>
        <div class="gm"><small>GAME MODE</small><b id="lb-modename">SOLO</b><button class="chg" id="lb-chg">Change Mode</button></div>
        <button class="play" id="lb-play">PLAY</button>
        <div class="mm" id="lb-mm"></div>
      </div>
      <div class="lb-bottom"><span class="glob">Global</span><span class="un" id="lb-net">Connecting…</span><span class="sp"></span><button id="lb-account">Login</button><button id="lb-emote">Emotes</button><button id="lb-settings">Settings</button><button id="lb-howto">Inspect Challenges</button><button id="lb-news">News</button><button id="lb-custom">Custom Matchmaking</button></div>
      <div class="panel" id="lb-panel"><div class="pin"></div></div>
      <div class="modal" id="lb-modal"></div>
    `;
    $('#lb-pname', el).textContent = this.profile.name;
    $('#lb-name', el).onclick = () => this.renameModal();
    $('#lb-play', el).onclick = () => { SFX.initAudio(); SFX.sfxClick(); this.queued ? this.cancelQueue() : this.queue(); };
    $('#lb-custom', el).onclick = () => this.customModal();
    $('#lb-account', el).onclick = () => { SFX.sfxClick(); this.user ? this.logout() : this.loginModal(); };
    $('.burger', el).onclick = () => { SFX.sfxClick(); this.app.openSettings(); };
    $('#lb-settings', el).onclick = () => { SFX.sfxClick(); this.app.openSettings(); };
    $('#lb-emote', el).onclick = () => {
      this.modal(`<h3>EMOTES</h3><div class="modes emotes">${EMOTES.map((e, i) => `<div class="mode" data-em="${e.id}"><b>${e.name}</b><small>Slot ${i + 1}</small></div>`).join('')}</div><p class="small">In game: hold <kbd>B</kbd> and flick the mouse.</p><button class="mbtn" data-close>CLOSE</button>`);
      document.querySelectorAll('[data-em]').forEach((d) => d.onclick = () => { this.avatar.playEmote(d.dataset.em); SFX.sfxClick(); document.querySelector('[data-close]')?.click(); });
    };
    window.addEventListener('keydown', (e) => {
      if (this.app.match || this.app.settingsUI?.open || !this.el.classList.contains('on') || e.target.tagName === 'INPUT') return;
      if (e.code === settings.keys.emote) { this._em = ((this._em ?? -1) + 1) % EMOTES.length; this.avatar.playEmote(EMOTES[this._em].id); }
    });
    $('#lb-chg', el).onclick = () => this.modal(`<h3>GAME MODES</h3><div class="modes"><div class="mode on"><b>SOLO</b><small>${MAX_PLAYERS} players · bots fill empty slots</small></div><div class="mode dis"><b>DUOS</b><small>Coming soon</small></div><div class="mode dis"><b>SQUADS</b><small>Coming soon</small></div></div><button class="mbtn" data-close>OK</button>`);
    $('#lb-news', el).onclick = () => this.modal(`<h3>NEWS</h3><p><b>${GAME_NAME} Battle Royale</b> — Drop from the Battle Bus, loot, build and be the last one standing. Real players join you peer-to-peer; empty slots are filled with bots.</p><p>Tip: Hold <kbd>RMB</kbd> to aim. In build mode, <kbd>RMB</kbd> switches material.</p><button class="mbtn" data-close>CLOSE</button>`);
    $('#lb-howto', el).onclick = () => this.controlsModal();
    el.querySelectorAll('.tab').forEach((b) => b.onclick = () => { SFX.initAudio(); SFX.sfxClick(); this.tab(b.dataset.tab); });
    el.addEventListener('mouseover', (e) => { if (e.target.closest && e.target.closest('button')) SFX.sfxHover(); });
  }

  tab(t) {
    this.el.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    const p = $('#lb-panel', this.el);
    this.el.classList.toggle('subpage', t !== 'LOBBY');
    this.el.classList.toggle('locker', t === 'LOCKER');
    this.cam.clearViewOffset();
    if (t === 'LEADERBOARDS') { p.innerHTML = '<div class="pin"><h2>REBIRTH LEADERBOARD</h2><div class="rk-page"></div></div>'; p.classList.add('on'); renderBoard($('.rk-page', p)); return; }
    if (t === 'LOBBY') { p.classList.remove('on'); return; }
    if (t === 'LOCKER') { this.locker(p); return; }
    let h = '';
    const pr = this.profile;
    if (t === 'LOCKER' || t === 'ITEM SHOP') {
      h = `<h2>${t === 'LOCKER' ? 'LOCKER' : 'ITEM SHOP'}</h2><p class="sub">${t === 'LOCKER' ? 'Select an outfit' : 'Featured items — all free in this build'}</p><div class="cards">${SKINS.map((s, i) => `<div class="card r${i % 5}${i === pr.skin ? ' on' : ''}" data-skin="${i}"><div class="sw" style="--c1:#${s.top.toString(16).padStart(6, '0')};--c2:#${s.accent.toString(16).padStart(6, '0')}"></div><b>${s.name.toUpperCase()}</b><small>${t === 'ITEM SHOP' ? `${ICON.vbuck}${[800, 1200, 1500, 2000, 800][i % 5]}` : ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'][i % 5]}</small></div>`).join('')}</div>`;
    } else if (t === 'PROFILE') {
      h = `<h2>${t}</h2><div class="statsgrid"><div><b>${pr.wins}</b><span>Wins</span></div><div><b>${pr.matches}</b><span>Matches</span></div><div><b>${pr.kills}</b><span>Eliminations</span></div><div><b>${pr.level}</b><span>Level</span></div></div><p class="sub">Name: <b>${esc(pr.name)}</b> — click your name in the lobby to change it.</p>`;
    } else if (t === 'CHALLENGES' || t === 'BATTLE PASS') {
      h = `<h2>${t}</h2><div class="chlist">${CHALLENGES.map((c) => `<div class="chi"><span>${c.name}</span><div class="xpbar"><i style="width:${(progress(pr, c) / c.goal) * 100}%"></i></div><b>${progress(pr, c)} / ${c.goal}</b><span class="st">${ICON.star}</span><b>${CHALLENGE_XP} XP</b></div>`).join('')}</div>`;
    } else h = `<h2>${t}</h2><p class="sub">Currently unavailable.</p>`;
    p.innerHTML = `<div class="pin">${h}</div>`;
    p.classList.add('on');
    p.querySelectorAll('[data-skin]').forEach((c) => c.onclick = () => { this.setSkin(+c.dataset.skin); SFX.sfxClick(); this.tab(t); });
  }

  lockerView() {
    const W = innerWidth, H = innerHeight;
    this.cam.setViewOffset(W, H, -W * 0.27, 0, W, H);
  }

  skinThumbs() {
    if (this._thumbs) return this._thumbs;
    const out = [];
    try {
      const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      r.setSize(200, 240, false);
      r.setPixelRatio(1);
      const sc = new THREE.Scene();
      sc.add(new THREE.HemisphereLight(0xffffff, 0x7080b0, 1.6));
      const dl = new THREE.DirectionalLight(0xffffff, 2.2);
      dl.position.set(1.5, 3, 4);
      sc.add(dl);
      const cam = new THREE.PerspectiveCamera(30, 200 / 240, 0.1, 20);
      cam.position.set(0, 1.5, 2.9);
      cam.lookAt(0, 1.38, 0);
      SKINS.forEach((_, i) => {
        const av = new Avatar(i);
        av.setWeapon(null);
        av.root.rotation.y = Math.PI;
        sc.add(av.root);
        r.render(sc, cam);
        out.push(r.domElement.toDataURL('image/png'));
        sc.remove(av.root);
      });
      r.dispose();
    } catch (e) { /* ignore */ }
    this._thumbs = out;
    return out;
  }

  locker(p) {
    const RAR = [['Common', '#b1b9c4'], ['Uncommon', '#5ee03a'], ['Rare', '#38b6ff'], ['Epic', '#c45cff'], ['Legendary', '#f5a43a']];
    const TAG = ['Ready for anything the island throws at you.', 'Calm under fire, sharp in the build.', 'Always the first to land and the last to leave.', 'Fast hands and a faster trigger.', 'Victory without taking a scratch.', 'Red alert. No mercy in the storm.', 'Moves unseen through the darkest zones.', 'Pure bones, pure attitude.', 'Blue skies and a bright future.'];
    const thumbs = this.skinThumbs();
    let filter = -1;
    let q = '';
    p.innerHTML = `<div class="lk"><div class="lk-left">
      <div class="lk-head"><h2>Selecting</h2><div class="lk-cat">Outfit<svg viewBox="0 0 64 64"><path d="M22 6c2 5 6 8 10 8s8-3 10-8l16 8-6 14-8-3v31H20V25l-8 3-6-14z" fill="#fff"/></svg></div></div>
      <div class="lk-filter"><span id="lk-fl">Filter - All</span><div class="lk-icons"><button class="on" data-f="-1" title="All">&#8734;</button>${RAR.map((r, i) => `<button data-f="${i}" title="${r[0]}" style="--c:${r[1]}"><i></i></button>`).join('')}</div></div>
      <div class="lk-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6"/></svg><input id="lk-q" placeholder="Search" maxlength="20" autocomplete="off"></div>
      <div class="lk-grid" id="lk-grid"></div>
      <div class="lk-btns"><button id="lk-style">Edit Style</button><button id="lk-save">Save and Exit</button></div>
    </div><div class="lk-info" id="lk-info"></div></div>`;
    const grid = $('#lk-grid', p), info = $('#lk-info', p);
    const col = (n) => '#' + n.toString(16).padStart(6, '0');
    const showInfo = () => {
      const i = this.profile.skin, s = SKINS[i], r = RAR[i % 5];
      info.style.setProperty('--rc', r[1]);
      info.innerHTML = `<div class="lk-ih"><small><em>${r[0]}</em> | Outfit</small><b>${esc(s.name)}</b></div><div class="lk-ib">${TAG[i % TAG.length]}<br>Part of the <b>${esc(s.name)}</b> set.<br>Introduced in <b>Chapter 1, Season 1</b>.</div>`;
    };
    const draw = () => {
      const ids = SKINS.map((s, i) => i).filter((i) => (filter < 0 || i % 5 === filter) && SKINS[i].name.toLowerCase().includes(q));
      grid.innerHTML = ids.length ? ids.map((i) => `<div class="lk-card${i === this.profile.skin ? ' on' : ''}" data-skin="${i}" style="--rc:${RAR[i % 5][1]}">${thumbs[i] ? `<img src="${thumbs[i]}" alt="">` : `<div class="sw" style="--c1:${col(SKINS[i].top)};--c2:${col(SKINS[i].accent)}"></div>`}<span class="flag"></span><span class="bar"></span></div>`).join('') : '<div class="lk-empty">No outfits found</div>';
      grid.querySelectorAll('[data-skin]').forEach((c) => c.onclick = () => { this.setSkin(+c.dataset.skin); SFX.sfxClick(); draw(); showInfo(); });
      $('#lk-fl', p).textContent = 'Filter - ' + (filter < 0 ? 'All' : RAR[filter][0]);
    };
    p.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { filter = +b.dataset.f; p.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === b)); SFX.sfxClick(); draw(); });
    $('#lk-q', p).oninput = (e) => { q = e.target.value.trim().toLowerCase(); draw(); };
    $('#lk-style', p).onclick = () => { SFX.sfxClick(); this.modal('<h3>EDIT STYLE</h3><p>This outfit has no selectable styles.</p><button class="mbtn" data-close>OK</button>'); };
    $('#lk-save', p).onclick = () => { SFX.sfxClick(); this.tab('LOBBY'); };
    if (!this._lkEsc) {
      this._lkEsc = true;
      window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.el.classList.contains('locker') && e.target.tagName !== 'INPUT' && !$('#lb-modal.on', this.el)) this.tab('LOBBY'); });
    }
    draw();
    showInfo();
    p.classList.add('on');
    this.lockerView();
  }

  modal(html) {
    const m = $('#lb-modal', this.el);
    m.innerHTML = `<div class="mbox">${html}</div>`;
    m.classList.add('on');
    m.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => m.classList.remove('on'));
    m.onclick = (e) => { if (e.target === m) m.classList.remove('on'); };
    return m;
  }
  renameModal() {
    const m = this.modal(`<h3>DISPLAY NAME</h3><input id="lb-nm" maxlength="16" value="${esc(this.profile.name)}"><button class="mbtn" id="lb-nm-ok">SAVE</button>`);
    const i = $('#lb-nm', m); i.focus(); i.select();
    const ok = () => { const v = i.value.trim().replace(/[^\w\- .]/g, '').slice(0, 16); if (v) this.profile.name = v; this.save(); $('#lb-pname', this.el).textContent = this.profile.name; m.classList.remove('on'); };
    $('#lb-nm-ok', m).onclick = ok;
    i.onkeydown = (e) => { if (e.key === 'Enter') ok(); };
  }
  customModal() {
    const m = this.modal(`<h3>CUSTOM MATCHMAKING</h3><p>Enter the same key as your friends to play together in a private lobby. Leave empty for public matchmaking.</p><input id="lb-key" maxlength="20" placeholder="Matchmaking key" value="${esc(this.code)}"><button class="mbtn" id="lb-key-ok">ACCEPT</button>`);
    const i = $('#lb-key', m); i.focus();
    const ok = () => { this.code = i.value.trim().replace(/\s+/g, '').toLowerCase().slice(0, 20); m.classList.remove('on'); if (this.queued) this.cancelQueue(); this.connect(); };
    $('#lb-key-ok', m).onclick = ok;
    i.onkeydown = (e) => { if (e.key === 'Enter') ok(); };
  }
  controlsModal() {
    this.modal(`<h3>CONTROLS</h3><div class="ctrl"><span><kbd>W A S D</kbd> Move</span><span><kbd>Mouse</kbd> Look (click to lock)</span><span><kbd>Space</kbd> Jump / Drop / Glider</span><span><kbd>Shift</kbd> Crouch</span><span><kbd>LMB</kbd> Fire / Place / Harvest</span><span><kbd>RMB</kbd> Aim · Change material</span><span><kbd>R</kbd> Reload</span><span><kbd>E</kbd> Pick up / Search</span><span><kbd>1-5</kbd> Weapon slots</span><span><kbd>F</kbd> Pickaxe</span><span><kbd>Q</kbd> Wall</span><span><kbd>X</kbd> Floor</span><span><kbd>C</kbd> Stairs</span><span><kbd>Tab</kbd>/<kbd>V</kbd> Cone</span><span><kbd>M</kbd> Map</span><span><kbd>Esc</kbd> Menu</span></div><button class="mbtn" data-close>GOT IT</button>`);
  }

  show() {
    this.el.classList.add('on');
    this.queued = false;
    this.updatePlay();
    this.refreshProfile();
    this.connect();
    SFX.startLobbyMusic();
    this.save();
    if (!this.user && !this.guest) this.loginModal();
  }
  hide() { this.save(); this.el.classList.remove('on'); SFX.stopLobbyMusic(); }

  refreshProfile() {
    const p = this.profile;
    $('#lb-level', this.el).textContent = p.level;
    $('#lb-xp', this.el).textContent = p.xp;
    $('#lb-xpbar', this.el).style.width = p.xp + '%';
    this.el.querySelectorAll('[data-ch]').forEach((row) => {
      const c = CHALLENGES.find((x) => x.id === row.dataset.ch), n = progress(p, c);
      row.querySelector('b').textContent = `${n} / ${c.goal}`;
      row.querySelector('u').style.width = (n / c.goal) * 100 + '%';
    });
  }
  addXp(n) {
    const p = this.profile;
    p.xp += n;
    while (p.xp >= 100) { p.xp -= 100; p.level++; }
  }

  connect() {
    const room = 'lobby-' + (this.code ? 'c-' + this.code.toLowerCase() : 'public');
    if (net.roomName !== room) this.peers = new Map();
    if (!net.online && !this._retrying) {
      // Verbindung beim Start fehlgeschlagen/zu langsam -> im Hintergrund erneut versuchen
      this._retrying = true;
      initNet().then((o) => { this._retrying = false; if (o && this.el.classList.contains('on') && !this.app.match) this.connect(); });
    }
    const had = net.roomName === room;
    const ok = joinRoom(room, this.code ? 'k-' + this.code : undefined);
    if (ok && !had) this.joinedAt = performance.now();
    this.updateNetText(ok);
    if (!ok) return;
    on('hi', (d, peer) => {
      if (!d || typeof d !== 'object') return;
      const now = performance.now(), prev = this.peers.get(peer), q = d.q ? 1 : 0;
      // qSince = wann DIESER Client den Peer zum ersten Mal als "in der Warteschlange" gesehen hat (lokale Uhr, unabhängig von der Uhr des anderen)
      this.peers.set(peer, { ...d, m: okMode(d.m), nf: d.nf ? 1 : 0, w: String(d.w || '').slice(0, 16), q, qSince: q ? (prev && prev.q ? prev.qSince : now) : 0, name: String(d.name || 'Player').slice(0, 16), skin: Math.max(0, Math.min(SKINS.length - 1, (+d.skin || 0) | 0)), seen: now });
      const mt = Math.min(+d.mt || 0, Date.now() + 60000);
      if (this.code && mt > this.modeT) { const m = okMode(d.m); if (m !== this.mode) this.setMode(m, this.fill, mt); else this.modeT = mt; }
    });
    on('rk', (d) => RANKED.receive(d));
    on('go', (d) => { if (!d || !Array.isArray(d.roster)) return; if (typeof d.delay === 'number') d.t0 = Date.now() + Math.max(0, Math.min(10000, d.delay)); d.roster = d.roster.filter((r) => r && typeof r.id === 'string').slice(0, 100).map((r) => ({ ...r, name: String(r.name || 'Player').slice(0, 16), skin: Math.max(0, Math.min(SKINS.length - 1, (+r.skin || 0) | 0)), team: Number.isFinite(+r.team) ? +r.team | 0 : undefined, nf: r.nf ? 1 : 0 })); d.mode = okMode(d.mode); d.matchId = String(d.matchId || '').replace(/[^a-z0-9]/gi, '').slice(0, 16); if (!this.app.match && d.matchId !== this.lastMatchId && d.roster.some((r) => r.id === net.selfId)) this.startFrom(d); });
    net.onJoin = (p) => { this.hello(); RANKED.share(p); };
    net.onLeave = (p) => this.peers.delete(p);
    this.peers = new Map(this.peers);
    clearInterval(this.hiTimer);
    this.hiTimer = setInterval(() => this.hello(), 1000);
  }
  /** Spielmodus wechseln. Im privaten Raum übernehmen alle die jeweils letzte Änderung. */
  setMode(mode, fill = this.fill, t = Date.now()) {
    const changed = mode !== this.mode;
    this.mode = mode; this.fill = fill; this.modeT = t;
    $('#lb-modename', this.el).textContent = MODE_NAMES[mode];
    if (changed && this.queued) this.cancelQueue(); else this.hello();
  }
  want() { return this.mode === 'duos' && this.code ? this.partner : ''; }
  hello() { send('hi', { name: this.profile.name, skin: this.profile.skin, q: this.queued ? 1 : 0, qt: this.qt || 0, m: this.mode, mt: this.modeT, nf: this.fill ? 0 : 1, w: this.want() }); this.updateNetText(); }
  updateNetText(ok = !!net.room) {
    const el = $('#lb-net', this.el); if (!el) return;
    const n = this.peers ? [...this.peers.values()].filter((p) => performance.now() - p.seen < 4000).length : 0;
    const t = !net.online ? 'Offline mode — bots only. Retrying…' : ok ? `${this.code ? `Custom key: ${this.code}` : 'Public matchmaking'} · ${n + 1} online` : 'Currently unavailable.';
    if (el.textContent !== t) el.textContent = t;
  }

  queue() {
    this.queued = true;
    this.qt = Date.now();
    this.qStart = performance.now();
    this.hello();
    this.updatePlay();
    clearInterval(this.qTimer);
    this.qTimer = setInterval(() => this.tick(), 250);
  }
  cancelQueue() { this.queued = false; this.qt = 0; clearInterval(this.qTimer); this.hello(); this.updatePlay(); }

  queuedList() {
    const now = performance.now();
    const list = [{ id: net.selfId, name: this.profile.name, skin: this.profile.skin, qt: this.qStart || now, nf: this.fill ? 0 : 1, want: this.want() }];
    for (const [id, p] of this.peers) if (p.q && p.m === this.mode && now - p.seen < 4000) list.push({ id, name: p.name, skin: p.skin, qt: p.qSince || now, nf: p.nf, want: p.w });
    return list.sort((a, b) => (a.id < b.id ? -1 : 1));
  }

  tick() {
    if (!this.queued) return;
    const list = this.queuedList();
    const now = performance.now();
    const earliest = Math.min(...list.map((p) => p.qt || now));
    const connected = net.online && net.room;
    let left = (connected ? MATCHMAKING_WAIT : 3) - (now - earliest) / 1000;
    if (connected) {
      // Kommt jemand kurz vor Schluss dazu, noch ein paar Sekunden warten, damit alle ihn sehen
      const latest = Math.max(...list.map((p) => p.qt || now));
      left = Math.max(left, JOIN_GRACE - (now - latest) / 1000);
      // Gerade erst in die Lobby gekommen: erst die anderen Spieler entdecken
      if (this.joinedAt) left = Math.max(left, DISCOVER_TIME - (now - this.joinedAt) / 1000);
    }
    // Custom Key: auf alle warten, die in der Lobby sind, aber noch nicht PLAY gedrückt haben
    const idle = this.code ? [...this.peers.values()].filter((p) => !p.q && now - p.seen < 4000).length : 0;
    if (idle) left = Math.max(left, CUSTOM_WAIT - (now - earliest) / 1000);
    const humans = Math.min(list.length, MAX_PLAYERS);
    $('#lb-mm', this.el).innerHTML = `<b>Matchmaking ${{ solo: 'Solo', duos: 'Duos', rebirth: 'Rebirth' }[this.mode]}…</b> Players found: <b>${humans}</b> / ${MAX_PLAYERS}<br><small>${idle ? `Waiting for ${idle} friend(s) to press PLAY · ` : ''}Bots fill ${MAX_PLAYERS - humans} slots in ${Math.ceil(left)}s</small>`;
    const leader = list[0].id === net.selfId;
    if (leader && (left <= 0 || list.length >= MAX_PLAYERS)) {
      const duos = this.mode === 'duos', cut = list.slice(0, MAX_PLAYERS);
      const roster = duos ? pairTeams(cut, !!this.code).map(({ id, name, skin, team, nf }) => ({ id, name, skin, team, nf })) : cut.map(({ id, name, skin }) => ({ id, name, skin }));
      const d = { matchId: Math.random().toString(36).slice(2, 10), seed: (Math.random() * 2 ** 31) | 0, delay: 5000, t0: Date.now() + 5000, roster, host: net.selfId, code: this.code, mode: this.mode };
      // mehrfach senden, falls ein Paket verloren geht (delay wird jeweils angepasst)
      send('go', d);
      for (const ms of [500, 1500]) setTimeout(() => send('go', { ...d, delay: d.delay - ms }), ms);
      this.startFrom(d);
    }
  }

  startFrom(d) {
    if (this.starting) return;
    this.starting = true;
    this.lastMatchId = d.matchId;
    clearInterval(this.qTimer); clearInterval(this.hiTimer);
    this.queued = false;
    setTimeout(() => { this.starting = false; }, 2000);
    this.app.startMatch(d);
  }

  updatePlay() {
    const b = $('#lb-play', this.el);
    b.textContent = this.queued ? 'CANCEL' : 'PLAY';
    b.classList.toggle('q', this.queued);
    $('#lb-ready', this.el).textContent = this.queued ? 'Ready' : 'Not Ready';
    $('#lb-ready', this.el).classList.toggle('ok', this.queued);
    $('#lb-mm', this.el).classList.toggle('on', this.queued);
    if (!this.queued) $('#lb-mm', this.el).innerHTML = '';
  }

  /** Duo im privaten Raum: der Partner steht neben dir in der Lobby. */
  updateMate(dt) {
    const now = performance.now();
    if (now - (this._mateT || 0) > 400) {
      this._mateT = now; let id = null;
      if (this.mode === 'duos' && this.code) {
        const L = [{ id: net.selfId, name: this.profile.name, want: this.want() }]; for (const [k, p] of this.peers) if (now - p.seen < 4000) L.push({ id: k, name: p.name, want: p.w });
        const T = pairTeams(L, true), me = T.find((x) => x.id === net.selfId), o = T.find((x) => x !== me && x.team === me.team); id = o ? o.id : null;
      }
      const p = id && this.peers.get(id), el = $('#lb-mate', this.el);
      if (!p) { if (this.mateAv) { this.scene.remove(this.mateAv.root); this.mateAv = null; } } else {
        if (!this.mateAv || this.mateAv.skinIdx !== p.skin) { if (this.mateAv) this.scene.remove(this.mateAv.root); this.mateAv = new Avatar(p.skin); this.mateAv.root.position.set(this.slots[1].x, this.avatar.root.position.y, this.slots[1].z); this.mateAv.root.rotation.y = this.avatar.root.rotation.y + 0.25; this.scene.add(this.mateAv.root); }
        el.querySelector('b').textContent = p.name; el.querySelector('small').textContent = p.q ? 'Ready' : 'Not Ready'; el.classList.toggle('ok', !!p.q);
      }
      el.classList.toggle('on', !!p);
    }
    if (!this.mateAv) return;
    this.mateAv.update(dt, { speed: 0, phase: 'ground', pitch: 0, unarmed: true, idle: true });
    const v = this.mateAv.root.position.clone(); v.y += 2.2; v.project(this.cam); const el = $('#lb-mate', this.el);
    el.style.left = ((v.x + 1) / 2) * 100 + '%'; el.style.top = ((1 - v.y) / 2) * 100 + '%';
  }

  render(renderer, dt, t) {
    this.updateMate(dt);
    this.avatar.update(dt, { speed: 0, phase: 'ground', pitch: 0, unarmed: true, idle: true });
    this.parts.rotation.y = t * 0.01;
    const pos = this.parts.geometry.attributes.position;
    if (this.xmas) {
      for (let i = 0; i < pos.count; i++) { let y = pos.getY(i) - dt * (0.6 + (i % 5) * 0.12); let x = pos.getX(i) + Math.sin(t * 0.6 + i) * dt * 0.25; if (y < 0) y = 10; pos.setY(i, y); pos.setX(i, x); }
      for (const b of this.xmasLights) { if (b.userData.star) { b.rotation.y = t * 1.2; b.scale.setScalar(1 + Math.sin(t * 3) * 0.1); } else b.visible = Math.sin(t * 2.4 + b.userData.ph) > -0.35; }
    } else for (let i = 0; i < pos.count; i++) { let y = pos.getY(i) + dt * 0.15; if (y > 10) y = 0; pos.setY(i, y); }
    pos.needsUpdate = true;
    $('#lb-friends', this.el).textContent = this.peers.size;
    if (!this.plusEls) this.plusEls = [...this.el.querySelectorAll('.plus-slot')];
    const p0 = this.slots[0].clone().project(this.cam); const rowTop = ((1 - p0.y) / 2) * 100 + '%';
    this.slots.forEach((v, i) => { const p = v.clone().project(this.cam); this.plusEls[i].style.left = ((p.x + 1) / 2) * 100 + '%'; this.plusEls[i].style.top = rowTop; const px = ((p.x + 1) / 2) * innerWidth; this.plusEls[i].style.visibility = px < 310 || px > innerWidth - 40 || (i === 1 && this.mateAv) ? 'hidden' : 'visible'; });
    this.app.render(this.scene, this.cam);
  }
  resize() { this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); if (this.el.classList.contains('locker')) this.lockerView(); }
  leave() { clearInterval(this.hiTimer); clearInterval(this.qTimer); leaveRoom(); }
}
