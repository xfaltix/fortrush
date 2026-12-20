// FORTRUSH · Lobby-Skin im Look der Fortnite-Lobby (Chapter 1 / Season 1)
// Legt sich über die bestehende Lobby (js/lobby.js bleibt unverändert):
// blauer Kristall-Hintergrund, Freunde-Box oben links, Tabs als reiner Text, Chapter/Level-Panel mit
// Medal Punchcard + XP Missions, Spieler-Name über dem Charakter, Plus-Slots, SOLO / CHANGE / PLAY!, dunkle Leiste unten.
// Einbinden: in js/main.js ganz oben `import './lobbyskin.js';`
import * as THREE from 'three';
import { CHALLENGES } from './challenges.js';
import { openModeSelect } from './modeselect.js';
import * as SFX from './audio.js';

const PLUS_SVG = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><path d='M5 9 L60 4 L56 58 L8 55 Z' fill='rgba(255,255,255,0.20)' stroke='#ffffff' stroke-width='4' stroke-linejoin='round'/><path d='M27 17h10v10h10v10H37v10H27V37H17V27h10z' fill='#d4eeff'/></svg>";
const PLUS = 'url("data:image/svg+xml,' + encodeURIComponent(PLUS_SVG) + '")';

const CSS = `
#lobby.on { font-family: var(--font); background: radial-gradient(ellipse at 50% 46%, transparent 62%, rgba(0,12,70,.38) 100%); }
#lobby.on .logo, #lobby.on .friends-btn { display: none; }

/* ---- oben: Freunde, Tabs, V-Bucks, Menü, Region ---- */
#lobby.on .lb-top { height: 9vh; }
#lobby.on .lb-right { padding: 1.8vh .8vw; gap: .6vw; align-items: flex-start; }
#lobby.on .cur { height: 4.6vh; padding: 0 1.6vh; gap: 1vh; border: 3px solid #2f7dff; border-radius: 0; background: #0a3fcf; font: 800 3vh/1 var(--font); color: #fff; box-shadow: none; }
#lobby.on .cur svg { width: 3.4vh; height: 3.4vh; }
#lobby.on .cur .plus { display: none; }
#lobby.on .cur.fx-vb { min-width: 7vw; }
#lobby.on .cur.fx-friends { position: fixed; left: .8vw; top: 1.8vh; cursor: pointer; }
#lobby.on .cur.fx-friends svg { color: #38d8ff; }
#lobby.on .burger { width: max(48px, 3.4vw); height: 4.6vh; padding: 0; gap: .55vh; align-items: center; justify-content: center; border: 3px solid #2f7dff; background: #0a3fcf; }
#lobby.on .burger i { width: 62%; height: max(3px, .5vh); background: #22e0ff; }
#lobby.on .lb-region { top: 8.4vh; right: .8vw; padding: .3vh 1.8vh; border: 2.5px solid #fff; background: #0a2a9a; font: 800 2.1vh/1.15 var(--font); letter-spacing: .3px; opacity: 1; text-align: center; transform: skewX(-12deg); }

#lobby.on .tabs { top: 2.5vh; left: 46%; gap: 0; }
#lobby.on .tab { height: 3.7vh; padding: 0 min(1.8vh, 1vw); background: none; color: #fff; font: 800 min(1.7vh, 1vw)/3.7vh var(--font); letter-spacing: .2px; text-transform: uppercase; text-shadow: 0 1px 3px rgba(0,10,60,.5); }
#lobby.on .tab:hover { background: rgba(255,255,255,.16); }
#lobby.on .tab.on { background: #fff; color: #0a1f78; text-shadow: none; }
#lobby.on .tab .bang { top: -1.6vh; right: -.6vh; font-size: 1.9vh; line-height: 2.4vh; padding: 0 .6vh; background: #fff700; color: #000; }
#lobby.on .tab[data-tab="LOBBY"] { order: 1; } #lobby.on .tab[data-tab="BATTLE PASS"] { order: 2; } #lobby.on .tab[data-tab="CHALLENGES"] { order: 3; }
#lobby.on .tab[data-tab="LEADERBOARDS"] { order: 4; } #lobby.on .tab[data-tab="LOCKER"] { order: 5; } #lobby.on .tab[data-tab="ITEM SHOP"] { order: 6; }
#lobby.on .tab[data-tab="PROFILE"] { order: 7; } #lobby.on .tab[data-tab="DOWNLOAD"] { order: 8; }

/* ---- links: Chapter / Level / Punchcard / Missions ---- */
#lobby.on .lb-left { top: 11vh; left: .8vh; width: 40.6vh; height: 75.6vh; padding: .2vh 3vh 0; overflow: hidden; text-align: center;
  background: linear-gradient(180deg, rgba(36,122,236,.55), rgba(20,84,206,.5)); clip-path: polygon(0 0, 100% 2.4%, 93% 97%, 0 100%); }
#lobby.on .lp-ch { font: italic 800 4.7vh/5vh var(--font); letter-spacing: -.1vh; white-space: nowrap; text-shadow: 0 .5vh 0 rgba(0,20,100,.35); }
#lobby.on .lp-se { font: italic 800 2.5vh/2.8vh var(--font); }
#lobby.on .lp-lv { font: italic 800 2.7vh/3.2vh var(--font); color: #22e0ff; }
#lobby.on .lp-lv b { font: inherit; }
#lobby.on .lp-xp { display: flex; align-items: center; gap: 2vh; height: 6.6vh; margin-top: 1.3vh; padding-left: 1vh; }
#lobby.on .lp-xp .xpbar { flex: 1; height: 1.8vh; border: 0; background: #0a2a7e; }
#lobby.on .lp-xp .xpbar i { background: linear-gradient(#b4e84a, #6fb82a); min-width: 0; }
#lobby.on .lp-rw { flex: none; width: 7vh; height: 6.4vh; display: grid; place-items: center; transform: skewX(-10deg); background: linear-gradient(135deg, #7ed321, #2e8b1e); border: .35vh solid #9bef4a; }
#lobby.on .lp-rw svg { width: 80%; height: 80%; }
#lobby.on .lp-xpn { display: none; }
#lobby.on .lp-t { margin-top: 2vh; font: italic 800 2.6vh/3vh var(--font); color: #22d0ff; text-transform: uppercase; }
#lobby.on .lp-s { font: italic 800 1.8vh/2.2vh var(--font); text-transform: uppercase; }
#lobby.on .lp-hex { display: grid; grid-template-columns: repeat(5, 5.7vh); justify-content: center; gap: .9vh 1vh; margin-top: 2.2vh; }
#lobby.on .hx { position: relative; width: 5.7vh; height: 6.1vh; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); background: #2f72e4; display: grid; place-items: center; }
#lobby.on .hx::before { content: ""; position: absolute; inset: 3px; clip-path: inherit; background: linear-gradient(#1a46b0, #12328a); }
#lobby.on .hx span { position: relative; font: 800 1.35vh/1.05 var(--font); text-align: center; }
#lobby.on .hx.gold { background: #ffd14a; }
#lobby.on .hx.gold::before { background: linear-gradient(#f2a81c, #c97d0a); }
#lobby.on .hx.gold span { font-size: 2.8vh; color: #3a2200; }
#lobby.on .lp-ms { margin-top: 2.6vh; text-align: left; }
#lobby.on .ms { height: 7.05vh; }
#lobby.on .ms .mt { font: 700 1.75vh/2.4vh var(--font); color: #cfe4ff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#lobby.on .ms .mb { display: flex; align-items: center; gap: 1.4vh; margin-top: .5vh; }
#lobby.on .ms .mb i { flex: none; width: 22vh; height: .8vh; background: #0a2a7e; }
#lobby.on .ms .mb u { display: block; width: 0; height: 100%; background: #1fb4ff; }
#lobby.on .ms .mb b { font: italic 700 1.9vh/2.2vh var(--font); color: #cfe6ff; white-space: nowrap; }

/* ---- Spielername über dem Charakter ---- */
#lobby.on .lb-name { left: calc(50% - 10vh); top: 11.4vh; transform: none; }
#lobby.on .lb-name .nm { position: relative; display: block; min-height: 3.6vh; padding: 0 0 0 5vh; border: 0; }
#lobby.on .lb-name .nm > svg { position: absolute; left: 0; top: 0; width: 3.6vh; height: 2.4vh; }
#lobby.on .lb-name .sq { position: absolute; left: 0; top: 2.3vh; width: 3.6vh; height: 4.2vh; margin: 0; background: linear-gradient(#5ff0e0, #14a89a); clip-path: polygon(0 0, 100% 0, 100% 66%, 50% 100%, 0 66%); }
#lobby.on .lb-name .nm::after { content: attr(data-lv); position: absolute; left: -1.2vh; top: 5vh; font: 800 1.9vh/1 var(--font); color: #fff; }
#lobby.on .lb-name .nm b { display: block; padding-top: .7vh; font: 700 2.1vh/2.6vh var(--font); white-space: nowrap; text-shadow: 0 2px 4px rgba(0,10,60,.55); }
#lobby.on .lb-name:hover .nm b { color: #fff700; }
#lobby.on .lb-name .spk { display: none; }
#lobby.on .ready { display: block; margin: -.3vh 0 0 5vh; padding: 0; background: none; font: 700 2vh/2.4vh var(--font); color: #ff7b7b; text-shadow: 0 2px 4px rgba(0,10,60,.5); }
#lobby.on .ready.ok { color: #7aff6a; }
#lobby.on.xmas .ready:not(.ok) { color: #ffe0e0; }

/* ---- Plus-Slots ---- */
#lobby.on .plus-slot { width: 4.4vh; height: 4.4vh; border: 0; background: ${PLUS} center / contain no-repeat; font-size: 0; color: transparent; filter: drop-shadow(0 .3vh .6vh rgba(0,20,100,.45)); transition: transform .1s, filter .1s; }
#lobby.on .plus-slot:hover { background: ${PLUS} center / contain no-repeat; filter: brightness(1.25) drop-shadow(0 0 1vh rgba(120,220,255,.8)); transform: translate(-50%, -50%) scale(1.08); }

/* ---- rechts: SOLO / CHANGE / PLAY! ---- */
#lobby.on .lb-mode { right: 0; bottom: auto; top: 39.8vh; width: 36.5vh; padding: 2.4vh 3vh 2.6vh; text-align: center; background: linear-gradient(180deg, rgba(10,60,170,.0), rgba(10,60,170,.32) 20%, rgba(10,60,170,.32) 80%, rgba(10,60,170,0)); clip-path: polygon(8% 0, 100% 0, 100% 100%, 0 100%); }
#lobby.on .newmode, #lobby.on .gm small { display: none; }
#lobby.on .gm { padding: 0; background: none; }
#lobby.on .gm b { font: italic 800 min(6.6vh, 4.2vw)/1 var(--font); letter-spacing: .5px; text-shadow: 0 .5vh 0 rgba(0,20,100,.3); }
#lobby.on .chg, #lobby.on .chg:hover { display: block; width: 92%; height: 5.6vh; margin: 2.2vh auto 0; padding: 0; border: 0; background: #27e1ff; color: #000; font-size: 0; transform: skewX(-6deg) rotate(-1deg); }
#lobby.on .chg:hover { background: #6af0ff; }
#lobby.on .chg::after { content: "CHANGE"; font: italic 800 min(2.8vh, 1.8vw)/5.6vh var(--font); }
#lobby.on .play, #lobby.on .play:hover { display: block; width: 100%; height: 8.6vh; margin-top: 1.4vh; border: 0; outline: 0; background: #fff700; color: #000; font-size: 0; transform: skewX(-6deg) rotate(-1deg); transition: filter .08s, transform .08s; }
#lobby.on .play:hover { filter: brightness(1.06); transform: skewX(-6deg) rotate(-1deg) scale(1.03); }
#lobby.on .play::after { content: "PLAY!"; font: italic 800 min(6.4vh, 4vw)/8.6vh var(--font); letter-spacing: -.5px; }
#lobby.on .play.q { background: #ff6040; }
#lobby.on .play.q::after { content: "CANCEL"; font-size: min(4.8vh, 3vw); color: #fff; }
#lobby.on .mm { border-left-color: #fff700; background: rgba(5,20,90,.8); }

/* ---- unten ---- */
#lobby.on .lb-bottom { height: 6vh; padding: 0 1vw; gap: .8vw; background: #0a1048; font-size: min(1.9vh, 1.15vw); }
#lobby.on .lb-bottom .glob { display: none; }
#lobby.on .lb-bottom::before { content: ""; position: absolute; left: 0; top: .8vh; bottom: 0; width: 37%; background: rgba(120,140,220,.13); }
#lobby.on .lb-bottom .un { position: relative; opacity: .55; }
#lobby.on .lb-bottom button { min-width: 0; height: 4.2vh; padding: 0 min(1.8vh, 1.2vw); border: 2px solid rgba(150,172,230,.75); border-radius: .5vh; background: rgba(20,32,110,.55); color: #dfe8ff; font: 500 min(2vh, 1.2vw) var(--font); }
#lobby.on .lb-bottom button:hover { background: rgba(70,100,210,.6); border-color: #fff; color: #fff; }

/* ---- Unterseiten (Locker, Shop …) ---- */
#lobby.on .panel { top: 9.5vh; left: .8vw; right: calc(22vw + .8vw); bottom: 8vh; background: linear-gradient(180deg, rgba(14,70,190,.82), rgba(10,50,150,.78)); }
#lobby.on .panel h2 { font: italic 800 4vh/1 var(--font); }
@media (max-width: 900px) { #lobby.on .lb-left { display: none; } #lobby.on .panel { right: .8vw; } }
`;

const st = document.createElement('style');
st.id = 'lobby-skin';
st.textContent = CSS;
document.head.appendChild(st); // nach style.css -> überschreibt das alte Layout (auch das Weihnachts-Theme)

/* ---------- Kamera und Plätze (Kulisse: lobbyscene.js) ---------- */
const PEDS = [ // x, z, Radius-Faktor
  [0, 0, 0.40], [-0.80, -1.32, 0.37], [0.71, -1.43, 0.37], [1.51, -2.16, 0.37],
];
function beamTexture() {
  const W = 128, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W - 0.5, v = y / (H - 1);
    const side = Math.exp(-Math.pow(u / 0.25, 2) * 1.6);
    const up = Math.pow(1 - v, 0.5) * Math.pow(v, 2.2) / 0.275;
    const a = side * Math.min(1, up * 1.15);
    const i = (y * W + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}
function discTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function setupSlotBeam(L) {
  if (L.slotBeam) return;
  const col = L.xmas ? 0xffe2b0 : 0x9ae6ff;
  const mat = (tex) => new THREE.MeshBasicMaterial({ map: tex, color: col, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const grp = new THREE.Group(); grp.visible = false;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 5.2), mat(beamTexture())); plane.position.y = 2.6;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.85, 32), mat(discTexture())); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02;
  grp.add(plane, disc); L.scene.add(grp);
  const B = L.slotBeam = { grp, plane, disc, a: 0, to: 0, idx: -1, raf: 0, last: 0 };
  const tick = (now) => {
    const dt = Math.min(0.05, (now - B.last) / 1000 || 0.016); B.last = now;
    B.a += (B.to - B.a) * Math.min(1, dt * (B.to ? 7 : 5));
    if (B.to === 0 && B.a < 0.01) { B.a = 0; grp.visible = false; B.raf = 0; return; }
    plane.material.opacity = B.a * 0.7; disc.material.opacity = B.a * 0.55;
    plane.scale.set(0.85 + 0.15 * B.a, 0.55 + 0.45 * B.a, 1);
    plane.position.y = 2.6 * plane.scale.y;
    B.raf = requestAnimationFrame(tick);
  };
  B.run = () => { if (!B.raf) { B.last = performance.now(); B.raf = requestAnimationFrame(tick); } };
}
function showSlotBeam(L, i, on) {
  setupSlotBeam(L);
  const B = L.slotBeam, ped = PEDS[i + 1]; if (!ped) return;
  if (on) { B.idx = i; B.to = 1; B.grp.visible = true; B.grp.position.set(ped[0], 0.225, ped[1]); }
  else if (B.idx === i) B.to = 0;
  B.run();
}
function paintScene(L) {
  L.cam.fov = 24; L.cam.position.set(0, 1.58, 6.77); L.cam.rotation.set(0, 0, 0);
  L.cam.setViewOffset(1, 1, 0, 96 / 1080, 1, 1); // Bildmitte nach oben schieben, ohne die Kamera zu kippen
  L.resize();
}

/* ---------- linkes Panel neu aufbauen (IDs bleiben erhalten) ---------- */
const HEX = ['gold', '+2k', '+2k', '+2k', '+4k', '+2k', '+2k', '+2k', '+2k', '+4k'];
function buildLeft(el) {
  const left = el.querySelector('.lb-left'); if (!left || left.dataset.skinned) return;
  const season = (left.querySelector('.season')?.textContent || 'SEASON 1').split('·')[0].trim().toUpperCase();
  left.dataset.skinned = '1';
  left.innerHTML = `<div>
      <div class="lp-ch">CHAPTER 1</div><div class="lp-se">${season}</div><div class="lp-lv">LEVEL <b id="lb-level">1</b></div>
      <div class="lp-xp"><div class="xpbar"><i id="lb-xpbar"></i></div><div class="lp-rw"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="none" stroke="#5b6b5e" stroke-width="5"/><path d="M14 17l10 17 10-17-5 0-5 8-5-8z" fill="#5b6b5e"/></svg></div></div>
      <div class="lp-xpn"><span id="lb-xp">0</span> / 100 XP</div>
    </div>
    <div><div class="lp-t">MEDAL PUNCHCARD</div><div class="lp-s">3H 11M</div>
      <div class="lp-hex">${HEX.map((h) => h === 'gold' ? '<div class="hx gold"><span>✔</span></div>' : `<div class="hx"><span>${h}<br>XP</span></div>`).join('')}</div></div>
    <div><div class="lp-t">XP MISSIONS</div><div class="lp-s">NEW WORLD</div>
      <div class="lp-ms">${CHALLENGES.map((c) => `<div class="ms" data-ch="${c.id}"><div class="mt" title="${c.name}">${c.name}</div><div class="mb"><i><u></u></i><b>0 / ${c.goal}</b></div></div>`).join('')}</div></div>`;
}

function hook(L) {
  const el = L.el;
  buildLeft(el);
  L.refreshProfile();
  const chg = el.querySelector('#lb-chg');
  if (chg) chg.onclick = () => { SFX.sfxClick(); openModeSelect(L); };
  // Tab-Namen wie im Original
  const names = { LOBBY: 'PLAY', LEADERBOARDS: 'COMPETE', PROFILE: 'CAREER' };
  el.querySelectorAll('.tab').forEach((b) => { const n = names[b.dataset.tab]; if (n && b.firstChild?.nodeType === 3) b.firstChild.nodeValue = n; });
  // Boxen oben
  el.querySelectorAll('.lb-right .cur').forEach((c) => {
    if (c.querySelector('#lb-friends')) {
      c.classList.add('fx-friends');
      const svg = c.querySelector('svg');
      if (svg) svg.outerHTML = '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.6" fill="currentColor"/><path d="M2 20c0-3.9 3.1-6.6 7-6.6s7 2.7 7 6.6z" fill="currentColor"/><path d="M19 5v3h-3v2h3v3h2v-3h3V8h-3V5z" fill="currentColor"/></svg>';
    } else c.classList.add('fx-vb');
  });
  const rg = el.querySelector('.lb-region'); if (rg) rg.textContent = 'EUROPE';
  // Level-Zahl am Namens-Schild
  const sync = () => { const nm = el.querySelector('.lb-name .nm'), lv = el.querySelector('#lb-level'); if (nm && lv) nm.dataset.lv = lv.textContent; };
  sync(); setInterval(sync, 800);
  paintScene(L);
  setupSlotBeam(L);
  el.querySelectorAll('.plus-slot').forEach((b, i) => { b.addEventListener('pointerenter', () => showSlotBeam(L, i, true)); b.addEventListener('pointerleave', () => showSlotBeam(L, i, false)); });
  console.info('[LobbySkin] ready');
}

const wait = setInterval(() => {
  const L = window.app?.lobby;
  if (L?.el && L.scene && L.el.querySelector('.lb-left')) { clearInterval(wait); try { hook(L); } catch (e) { console.error('[LobbySkin] init failed', e); } }
}, 300);
