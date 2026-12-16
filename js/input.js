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
  mx: -1, my: -1, inside: false, everLocked: false, lockFailed: false,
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
  // cursor tracking for edge turning (used when the mouse cannot be locked)
  window.addEventListener('pointermove', (e) => { input.mx = e.clientX; input.my = e.clientY; input.inside = true; });
  document.addEventListener('mouseleave', () => { edgeOut(); });
  window.addEventListener('mouseout', (e) => { if (!e.relatedTarget) edgeOut(); });
  window.addEventListener('mouseover', () => { input.inside = true; });
  canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* */ } });
  window.addEventListener('mousemove', (e) => {
    if (!input.enabled) return;
    // with pointer lock, movementX is unbounded; without, we still use movement deltas (cursor hidden)
    if (!input.locked && input.everLocked) return; // Maus ist gerade frei (Esc, Alt+Tab): Kamera nicht mitdrehen
    moveMouse(e.movementX || 0, e.movementY || 0, e.timeStamp);
  });
  window.addEventListener('wheel', (e) => { if (input.enabled) input.wheel += Math.sign(e.deltaY); }, { passive: true });
  document.addEventListener('pointerlockchange', () => { input.locked = document.pointerLockElement === canvas; if (input.locked) input.everLocked = true; held = null; skipUntil = performance.now() + 60; });
  document.addEventListener('pointerlockerror', () => { input.lockFailed = true; });
}

// Browser melden bei gesperrter Maus ab und zu einen einzelnen riesigen Sprung, dann dreht sich die Figur plötzlich weg.
// Ungewöhnlich große Sprünge zählen deshalb erst, wenn die nächste Bewegung sie bestätigt (gleiche Richtung, ähnliche Größe).
let held = null, skipUntil = 0, lastMove = 0;
export function moveMouse(x, y, t) {
  const gap = Math.max(1, t - lastMove), size = Math.hypot(x, y); lastMove = t;
  if (t < skipUntil || !size) return; // direkt nach dem Sperren kommt oft ein Scheinwert
  if (held) {
    const h = held; held = null;
    if (t - h.t < 70 && size > h.size * 0.25 && x * h.x + y * h.y > 0.6 * size * h.size) { input.dx += h.x + x; input.dy += h.y + y; return; }
  }
  if (size > 100 + 8 * Math.min(gap, 25)) { held = { x, y, size, t }; return; }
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
  if (input.touch) return; // Touch: keine Maus-Sperre
  try {
    const p = input.canvas.requestPointerLock && input.canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => { input.lockFailed = true; });
    else if (!input.canvas.requestPointerLock) input.lockFailed = true;
  } catch (e) { input.lockFailed = true; }
}
export function unlock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* */ } }

function edgeOut() {
  input.inside = false;
}

/** Edge turning: without mouse lock the cursor stops at the screen border, so the camera keeps
 *  turning while the cursor rests near (or beyond) the edge of the game. Returns pixel deltas. */
export function edgeTurn(dt) {
  // nur ein Notbehelf, wenn der Browser die Maus gar nicht sperren kann, und nie außerhalb des Fensters
  if (input.touch || input.locked || input.everLocked || !input.lockFailed || !input.inside || !input.enabled || input.mx < 0) return [0, 0];
  const W = innerWidth, H = innerHeight;
  const zx = Math.max(40, W * 0.07), zy = Math.max(30, H * 0.07);
  let ex = 0, ey = 0;
  {
    const x = input.mx, y = input.my;
    if (x < zx) ex = -(1 - x / zx); else if (x > W - zx) ex = 1 - (W - x) / zx;
    if (y < zy) ey = -(1 - y / zy) * 0.6; else if (y > H - zy) ey = (1 - (H - y) / zy) * 0.6;
  }
  const speed = 1100; // px per second at the very edge
  return [Math.sign(ex) * ex * ex * speed * dt, Math.sign(ey) * ey * ey * speed * dt];
}

export function endFrame() {
  input.dx = input.dy = 0;
  input.pressed.clear();
  input.lmbPressed = input.rmbPressed = false;
  input.wheel = 0;
}
