// FORTRUSH · Touch-Steuerung und Handy-HUD (Querformat). Aktiv auf Touch-Geräten, zum Testen ?mobile=1 / ?mobile=0.
import { input, press, release } from './input.js';
import { settings } from './settings.js';
import { CHALLENGES, progress } from './challenges.js';
import * as SFX from './audio.js';
import { EMOTES } from './character.js';

const svg = (d) => `<svg viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  fire: svg('<path d="M13 40V20q0-8 4-12 4 4 4 12v20zM27 40V20q0-8 4-12 4 4 4 12v20zM13 33h8M27 33h8"/>'),
  jump: svg('<path d="M24 38V12M13 22l11-11 11 11"/>'),
  crouch: svg('<path d="M24 10v26M13 26l11 11 11-11"/>'),
  aim: svg('<circle cx="24" cy="24" r="13"/><circle cx="24" cy="24" r="2" fill="#fff"/><path d="M24 7v6M24 35v6M7 24h6M35 24h6"/>'),
  reload: svg('<path d="M37 19a14 14 0 1 0 1 9M38 9v11H27"/>'),
  build: svg('<path d="M10 38l18-18M22 11l15 15M19 14l8-6 13 13-6 8"/>'),
  pack: svg('<path d="M13 19c0-7 5-11 11-11s11 4 11 11v21H13zM18 29h12v11H18zM20 8h8"/>'),
  emote: svg('<path d="M7 10h34v23H23l-10 8v-8H7zM24 15v8M24 28v.5"/>'),
  pin: svg('<path d="M24 8l8 9-8 9-8-9zM24 26v9M13 39h22"/>'),
  menu: svg('<path d="M8 13h32M8 24h32M8 35h32"/>'),
  edit: svg('<path d="M10 38l3-10 20-20 7 7-20 20zM29 12l7 7"/>'),
};

const CSS = `
body.mobile { --u: min(calc(100vh / 414), calc(100vw / 800)); touch-action: none; overscroll-behavior: none; -webkit-touch-callout: none; }
#touch { position: absolute; inset: 0; pointer-events: auto; touch-action: none; }
#touch.off { display: none; }
#touch button { position: absolute; display: grid; place-items: center; padding: 0; border: calc(1.5 * var(--u)) solid rgba(255,255,255,.45); border-radius: 50%; background: rgba(30,30,30,.28); color: #fff; touch-action: none; }
#touch button svg { width: 62%; height: 62%; filter: drop-shadow(0 1px 2px rgba(0,0,0,.6)); pointer-events: none; }
#touch button.down, #touch button.act { background: rgba(255,255,255,.34); border-color: #fff; }
#touch .stick { position: absolute; left: calc(44 * var(--u)); bottom: calc(34 * var(--u)); width: calc(106 * var(--u)); height: calc(106 * var(--u)); border-radius: 50%; border: calc(1.5 * var(--u)) solid rgba(255,255,255,.35); background: rgba(20,20,20,.2); touch-action: none; }
#touch .stick i { position: absolute; left: 25%; top: 25%; width: 50%; height: 50%; border-radius: 50%; background: rgba(255,255,255,.45); pointer-events: none; }
#touch [data-b=edit] { display: none; }
#hud.canedit #touch [data-b=edit], #hud.editing #touch [data-b=edit] { display: grid; }

body.mobile #hud #tr { left: calc(31 * var(--u)); right: auto; top: calc(9 * var(--u)); width: calc(110 * var(--u)); zoom: 1; align-items: flex-start; }
body.mobile #minimap { width: calc(110 * var(--u)); height: calc(110 * var(--u)); }
body.mobile #stats { margin-top: calc(3 * var(--u)); gap: calc(7 * var(--u)); justify-content: flex-start; white-space: nowrap; }
body.mobile #stats .st { gap: calc(3 * var(--u)); font-size: calc(10 * var(--u)); }
body.mobile #stats i { width: calc(12 * var(--u)); height: calc(12 * var(--u)); }
body.mobile #fps, body.mobile #matchid, body.mobile #matsrow, body.mobile .slot .key, body.mobile .bkey, body.mobile .bslot.trap, body.mobile #hud .sqbars, body.mobile #squad .spk, body.mobile #edithint, body.mobile .pside kbd, body.mobile .bm-help { display: none !important; }
body.mobile #hud #squad { left: calc(160 * var(--u)); top: calc(6 * var(--u)); zoom: 1; font-size: calc(11 * var(--u)); pointer-events: none; }
body.mobile #hud #vitals { left: calc(150 * var(--u)); right: auto; top: calc(22 * var(--u)); bottom: auto; width: calc(140 * var(--u)); transform: none; zoom: 1; pointer-events: none; }
body.mobile #hud #vitals .vrow { height: calc(10 * var(--u)); margin-top: calc(1.5 * var(--u)); }
body.mobile #hud #vitals .vrow.hp { height: calc(13 * var(--u)); }
body.mobile #hud #vitals .vrow > i { width: calc(14 * var(--u)); }
body.mobile #hud #vitals .vrow > i svg { width: calc(11 * var(--u)); height: calc(11 * var(--u)); }
body.mobile #hud #vitals .vrow .bar { left: calc(17 * var(--u)); right: calc(24 * var(--u)); }
body.mobile #hud #vitals .vrow .nums { position: absolute; right: 0; width: calc(20 * var(--u)); margin: 0; z-index: auto; font: italic 800 calc(10 * var(--u)) var(--font); }
body.mobile #hud #vitals .vrow .nums em { display: none; }
body.mobile #hud #ammo { position: fixed; left: calc(50% - 40 * var(--u)); bottom: calc(76 * var(--u)); width: calc(80 * var(--u)); justify-content: center; padding: 0; font-size: calc(19 * var(--u)); }
body.mobile #ammo span { font-size: calc(12 * var(--u)); }
body.mobile #compass { width: calc(300 * var(--u)); height: calc(28 * var(--u)); }

body.mobile #hud #br { position: static; zoom: 1; }
body.mobile #mats { position: absolute; right: calc(12 * var(--u)); top: calc(42 * var(--u)); margin: 0; pointer-events: auto; }
body.mobile .mat { width: calc(22 * var(--u)); font-size: calc(9 * var(--u)); }
body.mobile .mat svg { width: calc(18 * var(--u)); height: calc(18 * var(--u)); }
body.mobile #hotbar, body.mobile #buildbar { position: absolute; left: 50%; bottom: calc(22 * var(--u)); transform: translateX(-50%); gap: calc(2 * var(--u)); margin: 0; pointer-events: auto; }
body.mobile #hud.build #hotbar { display: none; }
body.mobile .slot, body.mobile .slot.sel, body.mobile .bslot { width: calc(44 * var(--u)); height: calc(44 * var(--u)); margin: 0; }
body.mobile .slot.sel { outline-offset: 0; }
body.mobile .slot .cnt { font-size: calc(11 * var(--u)); }

body.mobile #hud #feed { left: calc(12 * var(--u)); bottom: auto; top: calc(152 * var(--u)); font-size: calc(9 * var(--u)); pointer-events: none; }
body.mobile .fi { font-size: calc(9 * var(--u)); }
body.mobile #centermsg { top: 42%; font-size: calc(12 * var(--u)); pointer-events: none; }
body.mobile #toast { bottom: calc(100 * var(--u)); font-size: calc(11 * var(--u)); }
body.mobile #prompt { pointer-events: auto; transform: scale(.62); transform-origin: top left; top: calc(50% - 40 * var(--u)); }
body.mobile #buildmat { top: calc(50% + 70 * var(--u)); font-size: calc(17 * var(--u)); }
body.mobile #bigmap { pointer-events: auto; }
body.mobile #bigmap canvas { max-width: 86vh; max-height: 86vh; }

body.mobile #compass .tri { top: 0; }
body.mobile #lobby.xmas::before { display: none; }
body.mobile #lobby.on .tab { height: calc(24 * var(--u)); padding: 0 calc(7 * var(--u)); font-size: calc(10.5 * var(--u)); line-height: calc(24 * var(--u)); }

#m-quests { position: absolute; left: calc(50% - 82 * var(--u)); top: calc(52 * var(--u)); width: calc(164 * var(--u)); pointer-events: none; font: 700 calc(8 * var(--u))/1.3 var(--font); }
#m-quests h4 { margin: 0; border-bottom: 1px solid rgba(255,255,255,.6); font: italic 800 calc(9.5 * var(--u)) var(--font); }
#m-quests div { padding: calc(2 * var(--u)) 0 0 calc(10 * var(--u)); }
#m-xp { position: absolute; left: calc(31 * var(--u)); right: calc(31 * var(--u)); bottom: calc(5 * var(--u)); display: flex; align-items: flex-end; gap: calc(6 * var(--u)); pointer-events: none; font: italic 800 calc(10 * var(--u)) var(--font); color: #ffe600; }
#m-xp span { flex: 1; height: calc(3 * var(--u)); background: linear-gradient(90deg, #ffe600 var(--xp, 0%), rgba(0,0,0,.45) var(--xp, 0%)); -webkit-mask: repeating-linear-gradient(90deg, #000 0 9.6%, transparent 9.6% 10%); mask: repeating-linear-gradient(90deg, #000 0 9.6%, transparent 9.6% 10%); }
#m-rotate { display: none; position: fixed; inset: 0; z-index: 200; place-items: center; padding: 30px; background: #0a1048; color: #fff; font: 800 22px/1.4 var(--font); text-align: center; }
@media (orientation: portrait) { body.mobile #m-rotate { display: grid; } }
`;

// Positionen aus dem Vorbild (Bezugsgröße 896 x 414): [Name, Anker-x, Mitte-x, Anker-y, Mitte-y, Radius]
const BUTTONS = [
  ['menu', 'right', 32, 'top', 20, 17], ['emote', 'right', 142, 'top', 36, 16],
  ['aim', 'right', 61, 'top', 135, 28], ['crouch', 'right', 149, 'top', 141, 28],
  ['reload', 'right', 149, 'bottom', 193, 28], ['jump', 'right', 61, 'bottom', 193, 28],
  ['fire', 'right', 65, 'bottom', 65, 36], ['fire2', 'left', 64, 'bottom', 189, 26],
  ['pin', 'left', 141, 'bottom', 255, 16], ['pack', 'left', 244, 'bottom', 46, 21],
  ['build', 'right', 233, 'bottom', 46, 21], ['edit', 'right', 233, 'bottom', 112, 21],
];
const ICONS = { fire2: 'fire' };

function setup(app) {
  const hud = app.hud.el;
  input.touch = true;
  document.body.classList.add('mobile');
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const vp = document.querySelector('meta[name=viewport]');
  if (vp) vp.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  document.body.insertAdjacentHTML('beforeend', '<div id="m-rotate">Bitte drehe dein Handy ins Querformat ⟳</div>');

  const layer = document.createElement('div'); layer.id = 'touch';
  layer.innerHTML = '<div class="stick"><i></i></div>' + BUTTONS.map(([n, ax, x, ay, y, r]) =>
    `<button data-b="${n}" style="${ax}:calc(${x - r} * var(--u));${ay}:calc(${y - r} * var(--u));width:calc(${2 * r} * var(--u));height:calc(${2 * r} * var(--u))">${I[ICONS[n] || n]}</button>`).join('');
  hud.querySelector('#scope').after(layer); // vor den Overlays, damit Inventar/Pause darüber liegen
  layer.insertAdjacentHTML('beforeend', '<div id="m-quests"></div><div id="m-xp">LVL <b>1</b><span></span></div>');

  // keine emulierten Maus-Events und kein Scrollen durch Touch auf der Steuerung
  hud.addEventListener('touchstart', (e) => { if (!e.target.closest('.overlay')) e.preventDefault(); }, { passive: false });

  const held = new Set();
  const key = (action) => settings.keys[action];
  const down = (code) => { held.add(code); press(code); };
  const up = (code) => { held.delete(code); release(code); };
  const tap = (code) => { down(code); setTimeout(() => up(code), 90); };
  const match = () => app.match;
  const toggleMap = () => { const m = match(); m.mapOpen = !m.mapOpen; app.hud.setMap(m.mapOpen); };
  let emote = 0;

  // Tasten: halten = gedrückt halten, Umschauen per Ziehen auch auf den Feuerknöpfen
  const HOLD = { fire: 'fire', fire2: 'fire', jump: 'jump', crouch: 'crouch' };
  const TAP = {
    reload: () => tap(key('reload')),
    edit: () => tap(key('edit')),
    menu: () => app.togglePause(true),
    pack: () => app.hud.invUI.toggle(),
    pin: toggleMap,
    emote: () => match().startEmote(EMOTES[emote++ % EMOTES.length].id),
    build: () => { const m = match(); if (m.buildMode) m.selectSlot(m.inv.sel); else tap(key('wall')); },
    // im Bau-/Edit-Modus: einmal "rechte Maustaste" (Material / zurücksetzen), sonst Zielen an/aus
    aim: () => { const m = match(); if (m.buildMode || m.editing) return tap(key('aim')); input.rmb ? up(key('aim')) : down(key('aim')); },
  };

  const pointers = new Map(); // pointerId -> { kind, x, y }
  const stick = layer.querySelector('.stick'), knob = stick.firstChild;
  const moveKeys = ['forward', 'back', 'left', 'right'];
  const steer = (e) => {
    const r = stick.getBoundingClientRect(), max = r.width / 2;
    let x = (e.clientX - r.left - max) / max, y = (e.clientY - r.top - max) / max;
    const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }
    knob.style.transform = `translate(${x * max}px, ${y * max}px)`;
    [y < -0.35, y > 0.35, x < -0.35, x > 0.35].forEach((on, i) => { const c = key(moveKeys[i]); if (on && !held.has(c)) down(c); else if (!on && held.has(c)) up(c); });
  };
  const stopStick = () => { knob.style.transform = ''; moveKeys.forEach((a) => up(key(a))); };

  layer.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    SFX.initAudio();
    const btn = e.target.closest('button');
    let kind = 'look', name = null;
    if (e.target === stick) { kind = 'stick'; steer(e); }
    else if (btn) {
      name = btn.dataset.b; btn.classList.add('down');
      if (HOLD[name]) { kind = 'hold'; down(key(HOLD[name])); } else { kind = 'tap'; TAP[name](); }
    }
    try { layer.setPointerCapture(e.pointerId); } catch (err) { /* */ }
    pointers.set(e.pointerId, { kind, name, btn, x: e.clientX, y: e.clientY, t: performance.now() });
  });
  layer.addEventListener('pointermove', (e) => {
    e.stopPropagation();
    const p = pointers.get(e.pointerId); if (!p) return;
    if (p.kind === 'stick') return steer(e);
    if (p.kind === 'look' || p.name === 'fire' || p.name === 'fire2') { input.dx += (e.clientX - p.x) * 2.2; input.dy += (e.clientY - p.y) * 2.2; }
    p.x = e.clientX; p.y = e.clientY;
  });
  const end = (e) => {
    const p = pointers.get(e.pointerId); if (!p) return;
    pointers.delete(e.pointerId);
    p.btn?.classList.remove('down');
    if (p.kind === 'stick') stopStick();
    if (p.kind === 'hold') { const c = key(HOLD[p.name]); setTimeout(() => up(c), Math.max(0, 80 - (performance.now() - p.t))); }
  };
  layer.addEventListener('pointerup', end);
  layer.addEventListener('pointercancel', end);

  // HUD-Elemente antippbar machen
  const on = (sel, fn) => hud.querySelector(sel).addEventListener('pointerdown', (e) => { if (match()) fn(e); });
  on('#hotbar', (e) => { const s = e.target.closest('.slot'); if (s) match().selectSlot(+s.dataset.i); });
  on('#buildbar', (e) => { const s = e.target.closest('.bslot[data-t]'); if (s) tap(key({ wall: 'wall', floor: 'floor', stair: 'stair', cone: 'cone' }[s.dataset.t])); });
  on('#mats', (e) => { const s = e.target.closest('.mat'); if (s) match().inv.mat = s.id.slice(4); });
  on('#bigmap', toggleMap);
  // Aufheben / Truhe: Karte antippen bzw. gedrückt halten
  const prompt = hud.querySelector('#prompt');
  on('#prompt', (e) => { prompt.setPointerCapture?.(e.pointerId); down(key('interact')); });
  for (const ev of ['pointerup', 'pointercancel']) prompt.addEventListener(ev, () => setTimeout(() => up(key('interact')), 80));

  const releaseAll = () => { pointers.forEach((p) => p.btn?.classList.remove('down')); pointers.clear(); knob.style.transform = ''; [...held].forEach(up); };
  let last = '';
  const sync = () => {
    requestAnimationFrame(sync);
    const m = match();
    const blocked = !m || m.paused || m.invOpen || m.mapOpen || !m.local.alive || m.over;
    if (blocked !== layer.classList.contains('off')) { layer.classList.toggle('off', blocked); if (blocked) releaseAll(); }
    if (!m) return;
    layer.querySelector('[data-b=aim]').classList.toggle('act', input.rmb);
    layer.querySelector('[data-b=build]').classList.toggle('act', m.buildMode);
    const p = app.lobby.profile;
    const open = CHALLENGES.filter((c) => progress(p, c) < c.goal).slice(0, 2);
    const state = JSON.stringify([p.level, p.xp, open.map((c) => progress(p, c))]);
    if (state === last) return;
    last = state;
    layer.querySelector('#m-quests').innerHTML = open.length ? '<h4>XP MISSIONS</h4>' + open.map((c) => `<div>▪ ${c.name} &nbsp;${progress(p, c)} / ${c.goal}</div>`).join('') : '';
    layer.querySelector('#m-xp b').textContent = p.level;
    layer.querySelector('#m-xp').style.setProperty('--xp', p.xp + '%');
  };
  sync();
  // Vollbild beim Start einer Runde (wo der Browser es erlaubt)
  document.addEventListener('click', (e) => { if (e.target.closest('#lb-play')) document.documentElement.requestFullscreen?.().catch(() => {}); });
}

const flag = new URLSearchParams(location.search).get('mobile');
if (flag === '1' || (flag !== '0' && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0)) {
  const wait = setInterval(() => { if (window.app?.hud && window.app.lobby) { clearInterval(wait); setup(window.app); } }, 200);
}
