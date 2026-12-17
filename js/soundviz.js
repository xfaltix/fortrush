import { settings, onSettings } from './settings.js';
import { onSoundViz, getListener } from './audio.js';

const SVG = {
  step: '<ellipse cx="8" cy="15.5" rx="3.1" ry="4.6"/><circle cx="5.6" cy="8.6" r="1.1"/><circle cx="8" cy="7.6" r="1.1"/><circle cx="10.4" cy="8.6" r="1.1"/><ellipse cx="16" cy="11.5" rx="3.1" ry="4.6"/><circle cx="13.6" cy="4.6" r="1.1"/><circle cx="16" cy="3.6" r="1.1"/><circle cx="18.4" cy="4.6" r="1.1"/>',
  gun: '<path d="M12 2c3 2.2 4.2 5.6 4.2 9v7.5H7.8V11c0-3.4 1.2-6.8 4.2-9z"/><rect x="7" y="19.5" width="10" height="2.5" rx="1"/>',
  build: '<path d="M3 5h18v14H3z" fill="none" stroke="#fff" stroke-width="2"/><path d="M3 12h18M9 5v7M15 12v7" fill="none" stroke="#fff" stroke-width="2"/>',
  chest: '<path d="M3 11a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v9H3z"/><path d="M3 12h18" stroke="#0a1650" stroke-width="1.6"/><rect x="10.2" y="11" width="3.6" height="4" rx="1" fill="#0a1650"/>',
  axe: '<path d="M11 8h2l1 14h-4z"/><path d="M2.5 9.5C6 3.5 18 3.5 21.5 9.5c-3-2-6-2.6-9.5-2.6S5.5 7.500 2.500 9.500z"/>',
  boom: '<path d="M12 1l2.6 6.2L21 5l-3 6 5.5 3.5-6.5.5L15.5 22 12 16.5 8.5 22 7 15l-6.5-.5L6 11 3 5l6.4 2.2z"/>',
};
const LIFE = 1.5, MAX = 12;
let box = null, evs = [], raf = 0;

function ensure() {
  if (box) return box;
  box = document.createElement('div');
  box.id = 'sviz';
  box.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:14;overflow:hidden';
  document.body.appendChild(box);
  const css = document.createElement('style');
  css.textContent = '.sv{position:absolute;left:0;top:0;width:42px;height:42px;margin:-21px 0 0 -21px;border-radius:50%;background:rgba(8,18,70,.62);border:2px solid #fff;display:grid;place-items:center;will-change:transform,opacity}.sv svg{width:24px;height:24px;fill:#fff}.sv i{position:absolute;left:50%;top:50%;width:0;height:0;border:5px solid transparent;border-bottom:8px solid #fff;margin:-33px 0 0 -5px;transform-origin:5px 33px}';
  document.head.appendChild(css);
  return box;
}
function clearAll() { for (const e of evs) e.el.remove(); evs = []; }

function emit(kind, pos, closeness) {
  if (!settings.visualSfx || !SVG[kind]) return;
  const now = performance.now() / 1000;
  for (const e of evs) if (e.kind === kind && now - e.t < 0.4 && Math.hypot(e.x - pos.x, e.z - pos.z) < 3) { e.t = now; e.c = Math.max(e.c, closeness); return; }
  if (evs.length >= MAX) { evs[0].el.remove(); evs.shift(); }
  const el = document.createElement('div');
  el.className = 'sv';
  el.innerHTML = '<i></i><svg viewBox="0 0 24 24">' + SVG[kind] + '</svg>';
  ensure().appendChild(el);
  evs.push({ kind, x: pos.x, z: pos.z, t: now, c: closeness, el, rot: el.querySelector('i') });
  if (!raf) raf = requestAnimationFrame(tick);
}

function tick() {
  raf = 0;
  const now = performance.now() / 1000, L = getListener();
  const fl = Math.hypot(L.dx || 0, L.dz || 0) || 1, fx = (L.dx || 0) / fl, fz = (L.dz || 0) / fl;
  const w = innerWidth, h = innerHeight, cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.2;
  for (let i = evs.length - 1; i >= 0; i--) {
    const e = evs[i], age = now - e.t;
    if (age >= LIFE || !settings.visualSfx) { e.el.remove(); evs.splice(i, 1); continue; }
    const dx = e.x - L.x, dz = e.z - L.z;
    const th = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz);
    const pop = Math.min(1, age / 0.12), fade = 1 - Math.pow(age / LIFE, 2);
    const rr = R * (0.92 + 0.08 * pop);
    e.el.style.transform = 'translate(' + (cx + Math.sin(th) * rr).toFixed(1) + 'px,' + (cy - Math.cos(th) * rr).toFixed(1) + 'px) scale(' + (0.55 + 0.45 * pop) * (0.8 + 0.3 * e.c) + ')';
    e.el.style.opacity = (fade * (0.5 + 0.5 * e.c)).toFixed(2);
    e.rot.style.transform = 'rotate(' + (th * 180 / Math.PI).toFixed(1) + 'deg)';
  }
  if (evs.length) raf = requestAnimationFrame(tick);
}

onSoundViz(emit);
onSettings(() => { if (!settings.visualSfx) clearAll(); });
