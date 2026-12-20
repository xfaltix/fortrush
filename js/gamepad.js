import { input, press as keyDown, release as keyUp } from './input.js';
import { settings } from './settings.js';
import * as SFX from './audio.js';

export const padEvents = new EventTarget();
export const pad = { active: false, connected: false, name: '', cx: innerWidth / 2, cy: innerHeight / 2 };

const prev = new Array(16).fill(false);
const held = new Map();
const click = { down: false, btn: 0, el: null, range: null };
let ui = null, cursor = null, ring = null, lastX = 0, lastY = 0;

const CSS = `
#padcursor { position: fixed; left: 0; top: 0; width: 30px; height: 30px; z-index: 2147483000; pointer-events: none; display: none; filter: drop-shadow(0 2px 3px rgba(0,0,0,.7)); }
#padfocus { position: fixed; z-index: 2147482999; pointer-events: none; display: none; border: 3px solid #ffe600; box-shadow: 0 0 14px rgba(255,230,0,.7); box-sizing: border-box; }
body.padon, body.padon * { cursor: none !important; }
`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const app = () => window.app;

function radial(x, y, dead) {
  const m = Math.hypot(x, y);
  if (m <= dead) return [0, 0, 0];
  const k = Math.min(1, (m - dead) / (1 - dead));
  return [(x / m) * k, (y / m) * k, k];
}

function sendKey(code, down) {
  if (!code) return;
  if (code.startsWith('Mouse')) { if (down) keyDown(code); else keyUp(code); return; }
  window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
}
const tap = (code) => { sendKey(code, true); sendKey(code, false); };

function act(action, down, st) {
  const m = app().match, K = settings.keys;
  switch (action) {
    case 'none': return;
    case 'prevWeapon':
    case 'nextWeapon': if (down && m) input.wheel += action === 'nextWeapon' ? 1 : -1; return;
    case 'pause': if (down) tap('Escape'); return;
    case 'map':
    case 'inventory': if (down) tap(K[action]); return;
    case 'switchMode': if (down && m) { if (m.buildMode) m.selectSlot(m.inv.sel); else tap(K.wall); } return;
    case 'reloadUse':
      if (down) { st.t = 0; st.used = false; }
      else if (st.used) sendKey(K.interact, false);
      else tap(K.reload);
      return;
    default: sendKey(K[action], down);
  }
}

function releaseAll() {
  for (const h of held.values()) act(h.action, false, h);
  held.clear();
}

function uiMode() {
  const a = app(), m = a.match;
  if (a.settingsUI?.open) return true;
  if (!m) return true;
  return !!(m.paused || m.over || m.result || m.invOpen || m.mapOpen);
}

function fire(type, x, y, o = {}) {
  const el = document.elementFromPoint(x, y) || document.body;
  const base = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: o.button || 0, buttons: o.buttons || 0, shiftKey: !!o.shift };
  const ev = type.startsWith('pointer') ? new PointerEvent(type, { ...base, pointerId: 77, pointerType: 'mouse', isPrimary: true }) : new MouseEvent(type, base);
  el.dispatchEvent(ev);
  return el;
}

function pointerDown(btn, shift) {
  const { cx, cy } = pad, o = { button: btn, buttons: btn === 2 ? 2 : 1, shift };
  const el = fire('pointerdown', cx, cy, o);
  fire('mousedown', cx, cy, o);
  if (btn === 2) {
    fire('contextmenu', cx, cy, o);
    fire('pointerup', cx, cy, { button: 2, shift });
    fire('mouseup', cx, cy, { button: 2, shift });
    return;
  }
  click.down = true; click.btn = btn; click.el = el;
  click.range = el.tagName === 'INPUT' && el.type === 'range' ? el : null;
  if (click.range) dragRange();
}

function pointerUp() {
  if (!click.down) return;
  const { cx, cy } = pad;
  click.down = false;
  const el = fire('pointerup', cx, cy, { button: click.btn });
  fire('mouseup', cx, cy, { button: click.btn });
  const d = click.el;
  if (!click.range && d && (el === d || d.contains(el) || el.contains(d))) fire('click', cx, cy, { button: click.btn });
  click.range = null; click.el = null;
}

function dragRange() {
  const el = click.range;
  if (!el || !el.isConnected) return;
  const r = el.getBoundingClientRect(), mn = +el.min, mx = +el.max, st = +el.step || 1;
  const v = clamp(mn + clamp((pad.cx - r.left) / r.width, 0, 1) * (mx - mn), mn, mx);
  const snapped = clamp(Math.round((v - mn) / st) * st + mn, mn, mx);
  const val = String(+snapped.toFixed(4));
  if (el.value !== val) { el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); }
}

function scrollAt(dy) {
  let el = document.elementFromPoint(pad.cx, pad.cy);
  while (el && el !== document.body) {
    const s = getComputedStyle(el);
    if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 2) { el.scrollTop += dy; return; }
    el = el.parentElement;
  }
}

const FOCUS = 'button, a, input, select, textarea, [data-tab], [data-k], [data-b], [data-row], [data-act], .tab, .slot, .bslot, label';
function showFocus(on) {
  if (!on) { ring.style.display = 'none'; return; }
  const el = document.elementFromPoint(pad.cx, pad.cy)?.closest?.(FOCUS);
  if (!el) { ring.style.display = 'none'; return; }
  const r = el.getBoundingClientRect();
  if (r.width > innerWidth * 0.7 || r.height > innerHeight * 0.5) { ring.style.display = 'none'; return; }
  Object.assign(ring.style, { display: 'block', left: r.left - 2 + 'px', top: r.top - 2 + 'px', width: r.width + 4 + 'px', height: r.height + 4 + 'px' });
}

function pick() {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const g of list) if (g && g.connected) return g;
  return null;
}

function updateUi(b, ax, dt, settingsOpen) {
  const [mx, my, mag] = radial(ax[0], ax[1], settings.padDead);
  if (mag) {
    const k = 1100 * settings.padCursor * Math.pow(mag, 1.5) * dt / mag;
    pad.cx = clamp(pad.cx + mx * k, 0, innerWidth - 1);
    pad.cy = clamp(pad.cy + my * k, 0, innerHeight - 1);
  }
  const [, sy] = radial(ax[2], ax[3], 0.2);
  if (sy) scrollAt(sy * 900 * dt);
  const edge = (i) => b[i] && !prev[i], rel = (i) => !b[i] && prev[i];
  const K = settings.keys;
  if (edge(0)) pointerDown(0, false);
  if (rel(0)) pointerUp();
  if (edge(3)) pointerDown(2, false);
  if (edge(2)) { if (settingsOpen) tap('KeyR'); else if (app().match?.mapOpen) pointerDown(0, true); }
  if (rel(2) && !settingsOpen) pointerUp();
  if (edge(1) || edge(9)) tap('Escape');
  if (settingsOpen) { if (edge(4)) tap('KeyQ'); if (edge(5)) tap('KeyE'); }
  if (edge(8) && app().match?.mapOpen) tap(K.map);
  if (click.down && (pad.cx !== lastX || pad.cy !== lastY)) {
    fire('pointermove', pad.cx, pad.cy, { buttons: 1 });
    fire('mousemove', pad.cx, pad.cy, { buttons: 1 });
    if (click.range) dragRange();
  }
  lastX = pad.cx; lastY = pad.cy;
}

function updateGame(b, ax, dt) {
  const m = app().match, K = settings.keys;
  const [lx, ly] = radial(ax[0], ax[1], settings.padDead);
  const [rx, ry, rm] = radial(ax[2], ax[3], settings.padDead);
  input.padX = lx; input.padY = ly;
  const curve = rm ? Math.pow(rm, 1.8) / rm : 0;
  if (m?.wheel) {
    input.dx += rx * curve * 900 * dt;
    input.dy += ry * curve * 900 * dt;
    input.padLX = input.padLY = 0;
  } else {
    input.padLX = rx * curve; input.padLY = ry * curve;
  }
  const map = settings.pad[m && (m.buildMode || m.editing) ? 'build' : 'combat'];
  for (let i = 0; i < 16; i++) {
    if (b[i] && !prev[i]) {
      const a = map[i];
      if (a && a !== 'none') { const h = { action: a, t: 0, used: false }; held.set(i, h); act(a, true, h); }
    } else if (!b[i] && prev[i]) {
      const h = held.get(i);
      if (h) { act(h.action, false, h); held.delete(i); }
    }
  }
  for (const h of held.values()) if (h.action === 'reloadUse' && !h.used && (h.t += dt) > 0.25) { h.used = true; sendKey(K.interact, true); }
}

export function padUpdate(dt) {
  const gp = pick();
  if (!gp) {
    if (pad.connected) { pad.connected = false; pad.name = ''; releaseAll(); input.padX = input.padY = input.padLX = input.padLY = 0; document.body.classList.remove('padon'); cursor.style.display = ring.style.display = 'none'; }
    return;
  }
  if (!pad.connected) { pad.connected = true; pad.name = gp.id.replace(/\s*\(.*$/, '').slice(0, 48); prev.fill(true); }
  const b = gp.buttons.map((x) => x.pressed || x.value > 0.5);
  const ax = [gp.axes[0] || 0, gp.axes[1] || 0, gp.axes[2] || 0, gp.axes[3] || 0];
  for (let i = 0; i < 16; i++) if (b[i] && !prev[i]) { SFX.initAudio(); padEvents.dispatchEvent(new CustomEvent('btn', { detail: i })); }
  if (b.some(Boolean) || Math.hypot(ax[0], ax[1]) > 0.4 || Math.hypot(ax[2], ax[3]) > 0.4) pad.active = true;
  const mode = uiMode();
  if (mode !== ui) {
    releaseAll(); pointerUp();
    input.padX = input.padY = input.padLX = input.padLY = 0;
    ui = mode;
    if (!mode) prev.splice(0, 16, ...b);
  }
  document.body.classList.toggle('padon', pad.active);
  const show = pad.active && mode;
  cursor.style.display = show ? 'block' : 'none';
  if (pad.active) {
    if (mode) updateUi(b, ax, dt, !!app().settingsUI?.open);
    else updateGame(b, ax, dt);
  }
  if (show) { cursor.style.transform = `translate(${pad.cx - 4}px, ${pad.cy - 2}px)`; showFocus(true); } else showFocus(false);
  prev.splice(0, 16, ...b);
}

export function initGamepad() {
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  cursor = document.createElement('div');
  cursor.id = 'padcursor';
  cursor.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 2l15 10-6.5 1.3L9 20z" fill="#fff" stroke="#0a1a55" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  ring = document.createElement('div');
  ring.id = 'padfocus';
  document.body.append(cursor, ring);
  window.addEventListener('mousemove', (e) => { if (e.isTrusted && (e.movementX || e.movementY)) pad.active = false; }, true);
  window.addEventListener('keydown', (e) => { if (e.isTrusted) pad.active = false; }, true);
  window.addEventListener('mousedown', (e) => { if (e.isTrusted) pad.active = false; }, true);
}
