// Keyboard + mouse input with pointer-lock and drag fallback
import { settings } from './settings.js';

export const input = {
  keys: new Set(),
  pressed: new Set(),
  dx: 0, dy: 0,
  lmb: false, rmb: false,
  lmbPressed: false, rmbPressed: false,
  wheel: 0,
  locked: false,
  sensitivity: 1.0,
  enabled: false,
  canvas: null,
  everLocked: false,
  padX: 0, padY: 0, padLX: 0, padLY: 0,
};

export function initInput(canvas) {
  input.canvas = canvas;
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (input.enabled && (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || Object.values(settings.keys).includes(e.code))) e.preventDefault();
    press(e.code);
  });
  window.addEventListener('keyup', (e) => { release(e.code); });
  window.addEventListener('blur', () => { input.keys.clear(); input.lmb = input.rmb = false; });
  canvas.addEventListener('mousedown', (e) => {
    if (!input.enabled) return;
    if (e.button !== 0) e.preventDefault();
    if (!input.locked) tryLock();
    press('Mouse' + e.button);
  });
  window.addEventListener('mouseup', (e) => {
    if (input.enabled && e.button > 2) e.preventDefault();
    release('Mouse' + e.button);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* */ } });
  window.addEventListener('mousemove', (e) => {
    if (!input.enabled) return;
    // with pointer lock, movementX is unbounded; without, we still use movement deltas (cursor hidden)
    if (!input.locked && input.everLocked) return; // Maus ist gerade frei (Esc, Alt+Tab): Kamera nicht mitdrehen
    moveMouse(e.movementX || 0, e.movementY || 0, e.timeStamp);
  });
  window.addEventListener('wheel', (e) => { if (input.enabled) input.wheel += Math.sign(e.deltaY); }, { passive: true });
  document.addEventListener('pointerlockchange', () => { input.locked = document.pointerLockElement === canvas; if (input.locked) input.everLocked = true; held = null; flow = 0; input.dx = input.dy = 0; skipUntil = performance.now() + 60; });
}

// Browser melden bei gesperrter Maus ab und zu einen einzelnen riesigen Sprung, dann dreht sich die Figur plötzlich weg.
// Ungewöhnlich große Sprünge zählen deshalb erst, wenn die nächste Bewegung sie bestätigt (gleiche Richtung, ähnliche Größe).
let held = null, skipUntil = 0, lastMove = 0, flow = 0;
export function moveMouse(x, y, t) {
  const gap = Math.max(1, t - lastMove), size = Math.hypot(x, y); lastMove = t;
  if (t < skipUntil || !size) return; // direkt nach dem Sperren kommt oft ein Scheinwert
  if (gap > 120) flow = 0;
  const limit = 45 + 3 * flow + 3.5 * Math.min(gap, 34); // flow = wie schnell die Maus gerade wirklich unterwegs ist
  if (held) {
    const h = held; held = null;
    if (t - h.t < 90 && size > h.size * 0.25 && x * h.x + y * h.y > 0.7 * size * h.size) { flow = Math.min(h.size, size); input.dx += h.x + x; input.dy += h.y + y; return; }
  }
  if (size > limit) { held = { x, y, size, t }; return; }
  flow += (size - flow) * 0.35;
  input.dx += x; input.dy += y;
}

export function press(code) {
  if (!input.keys.has(code)) input.pressed.add(code);
  input.keys.add(code);
  if (!input.enabled) return;
  if (code === settings.keys.fire && !input.lmb) { input.lmb = true; input.lmbPressed = true; }
  if (code === settings.keys.aim && !input.rmb) { input.rmb = true; input.rmbPressed = true; }
}

export function release(code) {
  input.keys.delete(code);
  if (code === settings.keys.fire) input.lmb = false;
  if (code === settings.keys.aim) input.rmb = false;
}

export function tryLock() {
  if (input.touch || document.pointerLockElement) return; // Touch: keine Maus-Sperre
  const c = input.canvas; if (!c.requestPointerLock) return;
  // Rohe Mausdaten ohne Windows-Beschleunigung: damit entstehen die Sprünge gar nicht erst. Kann der Browser das nicht, normale Sperre.
  const plain = () => { try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* */ } };
  try {
    const p = rawMouse ? c.requestPointerLock({ unadjustedMovement: true }) : plain();
    if (p && p.catch) p.catch((e) => { if (e && e.name === 'NotSupportedError') { rawMouse = false; plain(); } });
  } catch (e) { rawMouse = false; plain(); }
}
let rawMouse = true;
export function unlock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* */ } }

export function endFrame() {
  input.dx = input.dy = 0;
  input.pressed.clear();
  input.lmbPressed = input.rmbPressed = false;
  input.wheel = 0;
}
