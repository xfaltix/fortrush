// Persistent game settings (Fortnite-style categories). Falls back to memory if storage is blocked.
import { padPreset, mergePad } from './padmap.js';

export const KEY_DEFAULTS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD',
  jump: 'Space', crouch: 'ShiftLeft', reload: 'KeyR', interact: 'KeyE',
  edit: 'KeyG', rotate: 'KeyR', wall: 'KeyQ', floor: 'KeyX', stair: 'KeyC', cone: 'KeyV',
  pickaxe: 'KeyF', map: 'KeyM', emote: 'KeyB', ping: 'KeyT', marker: 'KeyN', inventory: 'Tab',
  fire: 'Mouse0', aim: 'Mouse2',
  slot1: 'Digit1', slot2: 'Digit2', slot3: 'Digit3', slot4: 'Digit4', slot5: 'Digit5',
};
export const KEY_LABELS = {
  forward: 'Move Forward', back: 'Move Backward', left: 'Move Left', right: 'Move Right',
  jump: 'Jump', crouch: 'Crouch / Slide', reload: 'Reload', interact: 'Use / Pick Up',
  edit: 'Edit', rotate: 'Rotate Building', wall: 'Wall', floor: 'Floor', stair: 'Stairs', cone: 'Roof',
  pickaxe: 'Harvesting Tool', map: 'Map', emote: 'Emote', ping: 'Ping', marker: 'Place Marker', inventory: 'Inventory',
  fire: 'Fire / Select', aim: 'Aim / Reset',
  slot1: 'Weapon Slot 1', slot2: 'Weapon Slot 2', slot3: 'Weapon Slot 3', slot4: 'Weapon Slot 4', slot5: 'Weapon Slot 5',
};

export const DEFAULTS = {
  // video
  preset: 'auto',        // auto | low | medium | high | epic
  renderScale: 100,      // % of native (capped by preset)
  shadows: true,
  bloom: true,
  colorBoost: true,
  viewDistance: 'far',   // near | medium | far | epic
  fov: 80,
  showFps: true,
  // game
  sens: 1.0,
  adsSens: 0.65,
  invertY: false,
  editOnRelease: false,
  damageNumbers: true,
  crosshair: 'white',
  cameraShake: true,
  healthUi: 'v1',
  hudScale: 100,
  minimapSize: 212,
  minimapZoom: 'normal',
  showCompass: true,
  showSquad: true,
  showStats: true,
  // audio
  master: 0.5,
  music: 0.5,
  visualSfx: true,
  // controls
  keys: { ...KEY_DEFAULTS },
  // controller
  padSens: 1.0,
  padAdsSens: 0.7,
  padDead: 0.15,
  padCursor: 1.0,
  padInvertY: false,
  pad: padPreset('oldschool'),
};

const LS = 'fortrush.settings.v1';
function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { s = {}; }
  return { ...DEFAULTS, ...s, keys: { ...KEY_DEFAULTS, ...(s.keys || {}) }, pad: mergePad(s.pad) };
}
export const settings = load();
const listeners = new Set();
export function onSettings(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function saveSettings() {
  try { localStorage.setItem(LS, JSON.stringify(settings)); } catch (e) { /* storage blocked */ }
  for (const fn of listeners) fn(settings);
}
export function setSetting(k, v) { settings[k] = v; saveSettings(); }
export function resetSettings(group) {
  if (group === 'keys') settings.keys = { ...KEY_DEFAULTS };
  else if (group === 'pad') settings.pad = padPreset('oldschool');
  else for (const k of group) settings[k] = DEFAULTS[k];
  saveSettings();
}
export const K = settings.keys; // live reference (mutated in place)
export function keyName(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'M4', Mouse4: 'M5', Space: 'Space', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', Tab: 'Tab', CapsLock: 'Caps', Backquote: '`', Escape: 'Esc' }[code] || code.replace('Arrow', '↑').replace('Numpad', 'Num ');
}
export const CROSSHAIR_COLORS = { white: '#ffffff', green: '#3cff5a', yellow: '#fff23c', cyan: '#3ce8ff', pink: '#ff4fd8', red: '#ff3c3c' };
// view distance → fog / grass ranges (grass = Faktor auf den Gras-Radius)
export const VIEW = {
  near: { fogNear: 80, fogFar: 560, grass: 0.7, far: 1200 },
  medium: { fogNear: 110, fogFar: 900, grass: 0.85, far: 1800 },
  far: { fogNear: 130, fogFar: 1350, grass: 1, far: 2400 },
  epic: { fogNear: 160, fogFar: 1900, grass: 1.15, far: 3000 },
};
