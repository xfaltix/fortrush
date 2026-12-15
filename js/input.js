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
  mx: -1, my: -1, inside: false, outX: 0, outY: 0,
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
  window.addEventListener('mouseover', () => { input.inside = true; input.outX = input.outY = 0; });
  canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* */ } });
  window.addEventListener('mousemove', (e) => {
    if (!input.enabled) return;
    // with pointer lock, movementX is unbounded; without, we still use movement deltas (cursor hidden)
    input.dx += e.movementX || 0;
    input.dy += e.movementY || 0;
  });
  window.addEventListener('wheel', (e) => { if (input.enabled) input.wheel += Math.sign(e.deltaY); }, { passive: true });
  document.addEventListener('pointerlockchange', () => { input.locked = document.pointerLockElement === canvas; });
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
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* sandboxed: fallback */ }
}
export function unlock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* */ } }

function edgeOut() {
  // remember on which side the cursor left the game, keep turning that way until it comes back
  const W = innerWidth, H = innerHeight, x = input.mx, y = input.my;
  input.inside = false;
  input.outX = x < W * 0.25 ? -1 : x > W * 0.75 ? 1 : 0;
  input.outY = y < H * 0.2 ? -1 : y > H * 0.8 ? 1 : 0;
}

/** Edge turning: without mouse lock the cursor stops at the screen border, so the camera keeps
 *  turning while the cursor rests near (or beyond) the edge of the game. Returns pixel deltas. */
export function edgeTurn(dt) {
  if (input.touch || input.locked || !input.enabled || input.mx < 0) return [0, 0];
  const W = innerWidth, H = innerHeight;
  const zx = Math.max(40, W * 0.07), zy = Math.max(30, H * 0.07);
  let ex = 0, ey = 0;
  if (!input.inside) { ex = input.outX; ey = input.outY * 0.6; }
  else {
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
