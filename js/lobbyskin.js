// FORTRUSH · Lobby-Skin im Look der Fortnite-Lobby (Chapter 2 / Season 1)
// Legt sich über die bestehende Lobby (js/lobby.js bleibt unverändert):
// blauer Kristall-Hintergrund, Freunde-Box oben links, Tabs als reiner Text, Chapter/Level-Panel mit
// Medal Punchcard + XP Missions, Spieler-Name über dem Charakter, Plus-Slots, SOLO / CHANGE / PLAY!, dunkle Leiste unten.
// Einbinden: in js/main.js ganz oben `import './lobbyskin.js';`
import * as THREE from 'three';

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

#lobby.on .tabs { top: 2.3vh; gap: 0; }
#lobby.on .tab { height: 3.9vh; padding: 0 min(1.9vh, 1.1vw); background: none; color: #fff; font: 800 min(2.1vh, 1.2vw)/3.9vh var(--font); letter-spacing: .2px; text-transform: uppercase; text-shadow: 0 1px 3px rgba(0,10,60,.5); }
#lobby.on .tab:hover { background: rgba(255,255,255,.16); }
#lobby.on .tab.on { background: #fff; color: #0a1f78; text-shadow: none; }
#lobby.on .tab .bang { top: -.8vh; right: -.3vh; background: #fff700; color: #000; }
#lobby.on .tab[data-tab="LOBBY"] { order: 1; } #lobby.on .tab[data-tab="BATTLE PASS"] { order: 2; } #lobby.on .tab[data-tab="CHALLENGES"] { order: 3; }
#lobby.on .tab[data-tab="LEADERBOARDS"] { order: 4; } #lobby.on .tab[data-tab="LOCKER"] { order: 5; } #lobby.on .tab[data-tab="ITEM SHOP"] { order: 6; }
#lobby.on .tab[data-tab="PROFILE"] { order: 7; } #lobby.on .tab[data-tab="STORE"] { order: 8; }

/* ---- links: Chapter / Level / Punchcard / Missions ---- */
#lobby.on .lb-left { top: 11.8vh; left: .5vw; width: clamp(250px, 22.5vw, 460px); height: 75.5vh; padding: 2vh 1.6vw 2vh 1.6vw; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; text-align: center;
  background: linear-gradient(180deg, rgba(36,122,236,.52), rgba(20,84,206,.5)); clip-path: polygon(0 0, 100% 3.6%, 92.5% 100%, 0 97.5%); }
#lobby.on .lp-ch { font: italic 800 min(5.6vh, 3.6vw)/1 var(--font); letter-spacing: -.5px; text-shadow: 0 .5vh 0 rgba(0,20,100,.35); }
#lobby.on .lp-se { margin-top: .7vh; font: italic 800 min(3vh, 2vw)/1 var(--font); }
#lobby.on .lp-lv { margin-top: .9vh; font: italic 800 min(3.2vh, 2.1vw)/1 var(--font); color: #22e0ff; }
#lobby.on .lp-lv b { font: inherit; }
#lobby.on .lp-xp { display: flex; align-items: center; gap: 1.2vw; margin-top: 1.6vh; padding-left: 1vw; }
#lobby.on .lp-xp .xpbar { flex: 1; height: 2.4vh; border: 0; background: #0a2a7e; }
#lobby.on .lp-xp .xpbar i { background: linear-gradient(#b4e84a, #6fb82a); min-width: 0; }
#lobby.on .lp-rw { flex: none; width: 6.4vh; height: 6.4vh; display: grid; place-items: center; transform: rotate(-4deg); background: linear-gradient(135deg, #7ed321, #2e8b1e); border: .35vh solid #9bef4a; }
#lobby.on .lp-rw svg { width: 76%; height: 76%; }
#lobby.on .lp-xpn { margin-top: .5vh; font: 700 1.5vh var(--font); color: #bfe0ff; text-align: left; padding-left: 1vw; }
#lobby.on .lp-t { font: italic 800 min(3vh, 2vw)/1.05 var(--font); color: #22b8ff; text-transform: uppercase; }
#lobby.on .lp-s { margin-top: .5vh; font: italic 800 min(2.1vh, 1.4vw)/1 var(--font); text-transform: uppercase; }
#lobby.on .lp-hex { display: grid; grid-template-columns: repeat(5, 1fr); gap: .5vh .4vw; margin-top: 1.4vh; justify-items: center; }
#lobby.on .hx { position: relative; width: min(7.4vh, 4.6vw); aspect-ratio: .88; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); background: #2f72e4; display: grid; place-items: center; }
#lobby.on .hx::before { content: ""; position: absolute; inset: 3px; clip-path: inherit; background: linear-gradient(#1a46b0, #12328a); }
#lobby.on .hx span { position: relative; font: 800 min(1.7vh, 1.1vw)/1.05 var(--font); text-align: center; }
#lobby.on .hx.gold { background: #ffd14a; }
#lobby.on .hx.gold::before { background: linear-gradient(#f2a81c, #c97d0a); }
#lobby.on .hx.gold span { font-size: min(3.4vh, 2.2vw); color: #3a2200; }
#lobby.on .lp-ms { margin-top: 1.1vh; text-align: left; padding: 0 .4vw; }
#lobby.on .ms { margin-top: 1.5vh; }
#lobby.on .ms .mt { font: 600 min(1.9vh, 1.25vw)/1.15 var(--font); color: #dcebff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#lobby.on .ms .mb { display: flex; align-items: center; gap: 1.2vw; margin-top: .6vh; }
#lobby.on .ms .mb i { flex: 1; height: .8vh; background: #0a2a7e; }
#lobby.on .ms .mb b { flex: none; width: 4.4vw; font: italic 700 min(2.4vh, 1.6vw)/1 var(--font); color: #cfe6ff; text-align: left; }

/* ---- Spielername über dem Charakter ---- */
#lobby.on .lb-name { left: 44%; top: 11vh; transform: none; }
#lobby.on .lb-name .nm { position: relative; display: block; min-height: 6.4vh; padding: 0 0 0 5.4vh; border: 0; }
#lobby.on .lb-name .nm > svg { position: absolute; left: 0; top: -2.5vh; width: 3.8vh; height: 3.8vh; }
#lobby.on .lb-name .sq { position: absolute; left: 0; top: .8vh; width: 3.8vh; height: 5.6vh; margin: 0; background: linear-gradient(#e9eef6 0 12%, #8e98a8 12% 100%); clip-path: polygon(0 0, 100% 0, 100% 66%, 50% 100%, 0 66%); }
#lobby.on .lb-name .sq::after { content: attr(data-lv); position: absolute; left: -2.6vh; bottom: -.4vh; font: 800 2.4vh/1 var(--font); color: #fff; }
#lobby.on .lb-name .nm b { display: block; padding-top: .6vh; font: 600 min(3.2vh, 2vw)/1.15 var(--font); text-shadow: 0 2px 4px rgba(0,10,60,.55); }
#lobby.on .lb-name:hover .nm b { color: #fff700; }
#lobby.on .lb-name .spk { display: none; }
#lobby.on .ready { display: block; margin: 0 0 0 5.4vh; padding: 0; background: none; font: 600 min(2.8vh, 1.8vw)/1.1 var(--font); color: #ff7b7b; text-shadow: 0 2px 4px rgba(0,10,60,.5); }
#lobby.on .ready.ok { color: #7aff6a; }

/* ---- Plus-Slots ---- */
#lobby.on .plus-slot { width: 4.4vh; height: 4.4vh; border: 0; background: ${PLUS} center / contain no-repeat; font-size: 0; color: transparent; filter: drop-shadow(0 .3vh .6vh rgba(0,20,100,.45)); transition: transform .1s, filter .1s; }
#lobby.on .plus-slot:hover { background: ${PLUS} center / contain no-repeat; filter: brightness(1.25) drop-shadow(0 0 1vh rgba(120,220,255,.8)); transform: translate(-50%, -50%) scale(1.08); }

/* ---- rechts: SOLO / CHANGE / PLAY! ---- */
#lobby.on .lb-mode { right: 0; bottom: auto; top: 41vh; width: clamp(230px, 22vw, 420px); padding: 2.4vh 2.4vw 2.6vh; text-align: center; background: linear-gradient(180deg, rgba(10,60,170,.0), rgba(10,60,170,.32) 20%, rgba(10,60,170,.32) 80%, rgba(10,60,170,0)); clip-path: polygon(8% 0, 100% 0, 100% 100%, 0 100%); }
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
#lobby.on .lb-bottom .un { opacity: .55; }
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

/* ---------- Hintergrund: blauer Kristall-Look ---------- */
function rng(seed) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function crystalTexture() {
  const W = 1600, H = 900, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); if (!g) return null;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0a36ae'); bg.addColorStop(0.5, '#1561d6'); bg.addColorStop(1, '#0c3ea6');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * 0.5, H * 0.58, 20, W * 0.5, H * 0.58, W * 0.42);
  glow.addColorStop(0, 'rgba(70,215,255,.75)'); glow.addColorStop(0.5, 'rgba(30,150,235,.35)'); glow.addColorStop(1, 'rgba(20,100,220,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  const r = rng(20);
  for (let i = 0; i < 46; i++) { // Kristall-Splitter
    const x = r() * W, y = r() * H * 0.8, s = 90 + r() * 330, a = r() * Math.PI * 2;
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s * 0.7);
    g.lineTo(x + Math.cos(a + 1.1 + r()) * s * 0.8, y + Math.sin(a + 1.1) * s);
    g.closePath();
    g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${0.03 + r() * 0.08})` : `rgba(0,25,130,${0.1 + r() * 0.2})`;
    g.fill();
  }
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1.2; // feines Netz
  for (let i = 0; i < 60; i++) { g.beginPath(); const x = r() * W, y = r() * H; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 520, y + (r() - 0.5) * 360); g.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function paintScene(L) {
  const s = L.scene; if (!s) return;
  const tex = crystalTexture(); if (tex) s.background = tex;
  if (s.fog) s.fog.color.set(0x1a5cd0);
  if (!L.xmas) s.traverse((o) => { if (o.isMesh && o.geometry?.type === 'CircleGeometry' && o.geometry.parameters?.radius === 30) o.material.color.set(0x3b5f9a); });
}

/* ---------- linkes Panel neu aufbauen (IDs bleiben erhalten) ---------- */
const HEX = ['gold', '+2k', '+2k', '+2k', '+4k', '+2k', '+2k', '+2k', '+2k', '+4k'];
const MISSIONS = [['Discover Named Locations', 10], ['Eliminations at Lazy Lake or Misty M', 3], ['Discover Landmarks', 10]];
function buildLeft(el) {
  const left = el.querySelector('.lb-left'); if (!left || left.dataset.skinned) return;
  const season = (left.querySelector('.season')?.textContent || 'SEASON 1').split('·')[0].trim().toUpperCase();
  left.dataset.skinned = '1';
  left.innerHTML = `<div>
      <div class="lp-ch">CHAPTER 1</div><div class="lp-se">${season}</div><div class="lp-lv">LEVEL <b id="lb-level">1</b></div>
      <div class="lp-xp"><div class="xpbar"><i id="lb-xpbar"></i></div><div class="lp-rw"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="none" stroke="#5b6b5e" stroke-width="5"/><path d="M14 17l10 17 10-17-5 0-5 8-5-8z" fill="#5b6b5e"/></svg></div></div>
      <div class="lp-xpn"><span id="lb-xp">0</span> / 100 XP</div>
    </div>
    <div><div class="lp-t">MEDAL PUNCHCARD</div><div class="lp-s">3H 15M</div>
      <div class="lp-hex">${HEX.map((h) => h === 'gold' ? '<div class="hx gold"><span>✔</span></div>' : `<div class="hx"><span>${h}<br>XP</span></div>`).join('')}</div></div>
    <div><div class="lp-t">XP MISSIONS</div><div class="lp-s">NEW WORLD</div>
      <div class="lp-ms">${MISSIONS.map(([t, n]) => `<div class="ms"><div class="mt">${t}</div><div class="mb"><i></i><b>0 / ${n}</b></div></div>`).join('')}</div></div>`;
}

function hook(L) {
  const el = L.el;
  buildLeft(el);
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
  const rg = el.querySelector('.lb-region'); if (rg) rg.textContent = 'FORTRUSH EU';
  // Level-Zahl am Namens-Schild
  const sync = () => { const sq = el.querySelector('.lb-name .sq'), lv = el.querySelector('#lb-level'); if (sq && lv) sq.dataset.lv = lv.textContent; };
  sync(); setInterval(sync, 800);
  paintScene(L);
  console.info('[LobbySkin] ready');
}

const wait = setInterval(() => {
  const L = window.app?.lobby;
  if (L?.el && L.scene && L.el.querySelector('.lb-left')) { clearInterval(wait); try { hook(L); } catch (e) { console.error('[LobbySkin] init failed', e); } }
}, 300);
