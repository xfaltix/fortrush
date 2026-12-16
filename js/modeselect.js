// FORTRUSH · Vollbild-Modusauswahl (Kachel-Raster, Info rechts, FILL / ACCEPT, Leiste unten).
// Vorschaubilder werden aus den eigenen Spielfiguren gerendert. Spielbar sind SOLO, DUOS, TRIOS, REBIRTH und REBIRTH TRIOS.
import * as THREE from 'three';
import { Avatar } from './character.js';
import { MAX_PLAYERS, SKINS } from './config.js';
import * as SFX from './audio.js';

const ROWS = [160, 368, 578, 788], ROW3 = [64, 274, 484, 692, 902];
// size = Team-Symbol, skins = Figuren auf der Kachel, bg = Farbverlauf
const MODES = [
  { id: 'solo', name: 'SOLO', x: ROWS[0], y: 46, team: 1, skins: [3], bg: ['#38b6ff', '#1556c8'], text: `${MAX_PLAYERS} players, last one standing wins. Bots fill empty slots.` },
  { id: 'duos', name: 'DUOS', x: ROWS[1], y: 46, team: 2, skins: [1, 2], bg: ['#38b6ff', '#1556c8'], text: 'Team up with a partner and outlast every other duo. Knocked-out teammates can crawl and be revived. FILL gives you a partner (player or bot), DON\'T FILL means you play alone.' },
  { id: 'trios', name: 'TRIOS', x: ROWS[2], y: 46, team: 3, skins: [4, 0, 5], bg: ['#38b6ff', '#1556c8'], text: 'Teams of three. Knocked-out teammates can crawl and be revived. FILL completes your team with players or bots, DON\'T FILL means you play alone.' },
  { id: 'rumble', name: 'TEAM RUMBLE', sub: 'SQUADS', x: ROWS[3], y: 46, team: 3, skins: [2, 3], bg: ['#5a78d8', '#1c2464'], text: 'Two big teams, respawns on. First team to the goal wins.' },
  { id: 'creative', name: 'CREATIVE', x: ROWS[0], y: 286, skins: [1], bg: ['#9fd8ff', '#3a86c8'], text: 'Build whatever you like on your own island.' },
  { id: 'lab', name: 'BATTLE LAB', x: ROWS[1], y: 286, skins: [4], bg: ['#ffc25a', '#b8327a'], text: 'Practice and try out custom match settings.' },
  { id: 'arena-duos', name: 'ARENA', sub: 'DUOS', x: ROWS[2], y: 286, team: 2, skins: [0, 5], bg: ['#6affb0', '#22b8b0'], tint: 0x8a4cff, text: 'Competitive duos. Climb the divisions.' },
  { id: 'rebirth', name: 'REBIRTH', sub: 'RANKED', x: ROWS[3], y: 286, team: 1, skins: [1], bg: ['#6affb0', '#22b8b0'], tint: 0x8a4cff, text: 'Ranked solos with 2 extra lives. Come back 20 seconds after an elimination, but only during the first 5:30. Earn points, climb the ranks and the leaderboard.' },
  { id: 'arsenal', name: 'ARSENAL', sub: 'SOLO', x: ROW3[0], y: 522, team: 1, skins: [3, 4], bg: ['#c8e4ff', '#5a88c0'], text: 'Every elimination gives you a new weapon.' },
  { id: 'storm', name: 'STEADY STORM', sub: 'DUOS', x: ROW3[1], y: 522, team: 2, skins: [2, 0], bg: ['#8fd0ff', '#2a5aa8'], text: 'The storm never stops moving.' },
  { id: 'party', name: 'PARTY ROYALE', sub: 'SQUADS', x: ROW3[2], y: 522, team: 3, skins: [], logo: 'PARTY<small>ROYALE</small>', bg: ['#ff5a6a', '#d8246a'], text: 'No fighting. Hang out with friends.' },
  { id: 'realistic', name: 'REALISTIC SOLOS', x: ROW3[3], y: 522, skins: [5], bg: ['#ffd8a0', '#7a5aa8'], text: 'Solo matches with realistic weapons and less health.' },
  { id: 'rebirth-trios', name: 'REBIRTH', sub: 'TRIOS', x: ROW3[4], y: 522, team: 3, skins: [8, 9, 1], bg: ['#6affb0', '#22b8b0'], tint: 0x8a4cff, text: 'Ranked teams of three. Everyone has 2 extra lives and drops back in over a teammate after 20 seconds, but only during the first 5:30. Your team is out when nobody is left.' },
];
const PLAYABLE = new Set(['solo', 'duos', 'trios', 'rebirth', 'rebirth-trios']);

const people = (n) => `<svg viewBox="0 0 ${8 + n * 7} 20">${Array.from({ length: n }, (_, i) => `<g transform="translate(${i * 7})"><circle cx="7.5" cy="4" r="3.4"/><path d="M3 8h9v7h-2v5H5v-5H3z"/></g>`).join('')}</svg>`;

/* ---------- Vorschaubilder ---------- */
let thumbs = null;
function renderThumbs() {
  if (thumbs) return thumbs;
  thumbs = {};
  let r;
  try { r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); } catch (e) { return thumbs; }
  r.setSize(372, 380);
  r.outputColorSpace = THREE.SRGBColorSpace;
  const cam = new THREE.PerspectiveCamera(28, 372 / 380, 0.1, 30);
  cam.position.set(0, 1.45, 4.3); cam.lookAt(0, 1.22, 0);
  for (const m of MODES) {
    if (!m.skins.length) continue;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x55608a, 2.0));
    const key = new THREE.DirectionalLight(0xfff0dc, 1.8); key.position.set(2, 3, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(m.tint || 0x60d0ff, 2.2); rim.position.set(-3, 2, -2); scene.add(rim);
    if (m.tint) key.color.set(0xc8a0ff);
    const n = m.skins.length;
    m.skins.forEach((skin, i) => {
      const a = new Avatar(skin % SKINS.length);
      const mid = i === (n === 3 ? 1 : 0);
      a.setWeapon(m.id === 'creative' ? 'pickaxe' : 'ar', 3);
      for (let k = 0; k < 20; k++) a.update(0.05, { speed: 0, phase: 'ground', pitch: 0, idle: true });
      const x = n === 1 ? 0 : n === 2 ? (i ? 0.45 : -0.45) : (i - 1) * 0.68;
      a.root.position.set(x, 0, n > 1 && !mid ? -0.45 : 0);
      a.root.rotation.y = Math.PI + (n === 1 ? 0.45 : -x * 0.6);
      scene.add(a.root);
    });
    r.render(scene, cam);
    thumbs[m.id] = r.domElement.toDataURL();
  }
  r.dispose(); r.forceContextLoss();
  return thumbs;
}

/* ---------- Oberfläche ---------- */
const CSS = `
#modes { position: fixed; inset: 0; z-index: 40; overflow: hidden; background: linear-gradient(100deg, #3f9fe6 0%, #2b7fd8 45%, #2a6cc8 100%); font-family: var(--font); color: #fff; }
#modes .ms-stage { position: absolute; left: 50%; top: 50%; width: 1478px; height: 830px; transform: translate(-50%, -50%) scale(var(--k, 1)); }
#modes .ms-side { position: absolute; left: 1136px; top: -1000px; bottom: 48px; width: 1400px; background: #2f62b4; }
#modes .ms-title { position: absolute; right: 88px; top: 18px; display: flex; align-items: center; gap: 12px; white-space: nowrap; font: italic 800 42px/50px var(--font); }
#modes .ms-title svg { height: 36px; fill: #fff; }
#modes .ms-desc { position: absolute; left: 1158px; top: 86px; width: 280px; font: 700 17px/22px var(--font); }
#modes .ms-note { display: block; margin-top: 14px; color: #fff700; }
#modes .ms-tile { position: absolute; width: 186px; height: 190px; padding: 0; border: 0; overflow: hidden; cursor: pointer; color: #fff; box-shadow: 0 4px 10px rgba(0,20,80,.3); transition: transform .08s; }
#modes .ms-tile:hover { transform: scale(1.04); z-index: 1; }
#modes .ms-tile.sel { outline: 6px solid #fff; outline-offset: 0; z-index: 2; }
#modes .ms-tile img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
#modes .ms-cap { position: absolute; left: 0; right: 0; bottom: 0; height: 58px; display: flex; flex-direction: column; align-items: center; justify-content: center; background: linear-gradient(rgba(6,20,60,0), rgba(6,20,60,.82) 45%); white-space: nowrap; }
#modes .ms-cap b { display: flex; align-items: center; gap: 6px; font: italic 800 19px/22px var(--font); }
#modes .ms-cap small { display: flex; align-items: center; gap: 4px; font: italic 800 13px/15px var(--font); }
#modes .ms-cap svg { height: 16px; fill: #fff; }
#modes .ms-cap small svg { height: 12px; }
#modes .ms-logo { position: absolute; left: 0; right: 0; top: 40px; text-align: center; transform: rotate(-6deg); font: italic 800 46px/44px var(--font); }
#modes .ms-logo small { display: block; font-size: 26px; line-height: 28px; }
#modes .ms-soon { position: absolute; left: 0; top: 10px; padding: 1px 10px; background: rgba(6,20,60,.8); font: italic 800 12px/18px var(--font); }
#modes .ms-line { position: absolute; left: 56px; top: 728px; width: 1004px; height: 5px; background: #fff; }
#modes .ms-btn { position: absolute; border: 0; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 14px; color: #000; transform: skewX(-6deg) rotate(-1deg); }
#modes .ms-btn:hover { filter: brightness(1.08); }
#modes .ms-fill { left: 1152px; top: 532px; width: 286px; height: 34px; background: #27e1ff; font: italic 800 20px/34px var(--font); }
#modes .ms-ok { left: 1150px; top: 584px; width: 290px; height: 66px; background: #fff700; font: italic 800 36px/66px var(--font); }
#modes .ms-ok:disabled { cursor: not-allowed; filter: grayscale(.8) brightness(.8); }
#modes .ms-btn kbd, #modes .ms-bar kbd { min-width: 24px; height: 24px; display: inline-grid; place-items: center; padding: 0 5px; border-radius: 5px; background: #111a3a; color: #fff; font: 800 11px var(--font); }
#modes .ms-bar { position: absolute; left: -1000px; right: -1000px; top: 782px; height: 1048px; background: #0d1a78; }
#modes .ms-acts { position: absolute; right: 26px; top: 782px; height: 48px; display: flex; align-items: center; gap: 30px; }
#modes .ms-acts button { display: flex; align-items: center; gap: 8px; padding: 0; border: 0; background: none; color: #fff; font: 800 15px var(--font); cursor: pointer; }
#modes .ms-acts button:hover { color: #27e1ff; }
#modes .ms-acts kbd { min-width: 24px; height: 22px; display: inline-grid; place-items: center; padding: 0 4px; border: 1.5px solid #fff; border-radius: 5px; font: 800 10px var(--font); }
`;

let fill = true;

export function openModeSelect(lobby) {
  if (document.getElementById('modes')) return;
  if (!document.getElementById('modes-css')) {
    const st = document.createElement('style'); st.id = 'modes-css'; st.textContent = CSS; document.head.appendChild(st);
  }
  const img = renderThumbs();
  let sel = MODES.find((m) => m.id === lobby.mode) || MODES[0];
  fill = lobby.fill;
  const root = document.createElement('div'); root.id = 'modes';
  root.innerHTML = `<div class="ms-stage">
    <div class="ms-side"></div><div class="ms-bar"></div>
    <div class="ms-title"></div><div class="ms-desc"></div>
    ${MODES.map((m) => `<button class="ms-tile" data-mode="${m.id}" style="left:${m.x}px;top:${m.y}px;background:linear-gradient(160deg,${m.bg[0]},${m.bg[1]})">
      ${img[m.id] ? `<img src="${img[m.id]}" alt="">` : ''}${m.logo ? `<span class="ms-logo">${m.logo}</span>` : ''}${PLAYABLE.has(m.id) ? '' : '<span class="ms-soon">SOON</span>'}
      <span class="ms-cap"><b>${m.team && !m.sub ? people(m.team) : ''}${m.name}</b>${m.sub ? `<small>${people(m.team)}${m.sub}</small>` : ''}</span></button>`).join('')}
    <div class="ms-line"></div>
    <button class="ms-btn ms-fill"><kbd>F</kbd><span></span></button>
    <button class="ms-btn ms-ok"><kbd>⏎</kbd>ACCEPT</button>
    <div class="ms-acts"><button data-act="custom"><kbd>C</kbd>CUSTOM OPTIONS</button><button data-act="cancel"><kbd>ESC</kbd>CANCEL</button></div>
  </div>`;
  lobby.el.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const fit = () => root.style.setProperty('--k', Math.min(innerWidth / 1478, innerHeight / 830));
  const update = () => {
    root.querySelectorAll('.ms-tile').forEach((t) => t.classList.toggle('sel', t.dataset.mode === sel.id));
    $('.ms-title').innerHTML = `${sel.team ? people(sel.team) : ''}${sel.sub && sel.id !== 'rumble' ? `${sel.name} ${sel.sub}` : sel.name}`;
    $('.ms-desc').innerHTML = `${sel.text}${PLAYABLE.has(sel.id) ? '' : '<span class="ms-note">Coming soon</span>'}`;
    $('.ms-ok').disabled = !PLAYABLE.has(sel.id);
    $('.ms-fill span').textContent = fill ? 'FILL' : "DON'T FILL";
  };
  const close = () => { root.remove(); removeEventListener('resize', fit); removeEventListener('keydown', onKey, true); };
  const accept = () => { if (!PLAYABLE.has(sel.id)) return; SFX.sfxClick(); close(); lobby.setMode(sel.id, fill); };
  const toggleFill = () => { fill = !fill; SFX.sfxClick(); update(); };
  const custom = () => { SFX.sfxClick(); close(); lobby.customModal(); };
  const onKey = (e) => {
    const act = { Escape: close, Enter: accept, KeyF: toggleFill, KeyC: custom }[e.code];
    e.stopPropagation(); // Lobby-Hotkeys (Emotes) pausieren
    if (act) { e.preventDefault(); act(); }
  };
  root.querySelectorAll('.ms-tile').forEach((t) => {
    t.onclick = () => { sel = MODES.find((m) => m.id === t.dataset.mode); SFX.sfxClick(); update(); };
    t.ondblclick = accept;
  });
  $('.ms-ok').onclick = accept;
  $('.ms-fill').onclick = toggleFill;
  $('[data-act="custom"]').onclick = custom;
  $('[data-act="cancel"]').onclick = () => { SFX.sfxClick(); close(); };
  addEventListener('resize', fit); addEventListener('keydown', onKey, true);
  fit(); update();
}
