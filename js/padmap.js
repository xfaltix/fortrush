export const PAD_LAYOUT = { left: [6, 4, 12, 15, 13, 14, 10], right: [7, 5, 3, 2, 1, 0, 11], center: [9, 8] };

export const PAD_BTN = {
  0: { t: 'A', c: 'a' }, 1: { t: 'B', c: 'b' }, 2: { t: 'X', c: 'x' }, 3: { t: 'Y', c: 'y' },
  4: { t: 'LB', c: 'sh' }, 5: { t: 'RB', c: 'sh' }, 6: { t: 'LT', c: 'sh' }, 7: { t: 'RT', c: 'sh' },
  8: { t: 'VIEW', c: 'mn' }, 9: { t: 'MENU', c: 'mn' }, 10: { t: 'L3', c: 'st' }, 11: { t: 'R3', c: 'st' },
  12: { t: '', c: 'dp up' }, 13: { t: '', c: 'dp down' }, 14: { t: '', c: 'dp left' }, 15: { t: '', c: 'dp right' },
};

export const PAD_ACTIONS = {
  none: 'Unbound',
  fire: 'Attack / Confirm',
  aim: 'Aim Down Sights',
  reloadUse: 'Reload / <em>Interact</em>',
  reload: 'Reload',
  interact: 'Interact',
  jump: 'Jump',
  crouch: 'Crouch / <em>Slide</em>',
  pickaxe: 'Toggle Pickaxe',
  switchMode: 'Switch Mode',
  prevWeapon: 'Previous Weapon',
  nextWeapon: 'Next Weapon',
  slot1: 'Weapon Slot 1',
  slot2: 'Weapon Slot 2',
  slot3: 'Weapon Slot 3',
  slot4: 'Weapon Slot 4',
  slot5: 'Weapon Slot 5',
  inventory: 'Inventory',
  emote: 'Emote',
  marker: 'Place Marker',
  ping: 'Ping',
  map: 'Map',
  pause: 'Game Menu',
  wall: 'Wall',
  floor: 'Floor',
  stair: 'Stairs',
  cone: 'Roof',
  edit: 'Edit',
  rotate: 'Rotate Building',
};

export const PAD_BUILD_LABELS = { fire: 'Place / Confirm', aim: 'Switch Material / <em>Reset</em>' };

const COMBAT = { 6: 'aim', 7: 'fire', 4: 'prevWeapon', 5: 'nextWeapon', 3: 'pickaxe', 2: 'reloadUse', 1: 'switchMode', 0: 'jump', 11: 'crouch', 12: 'inventory', 15: 'none', 13: 'marker', 14: 'emote', 10: 'ping', 9: 'pause', 8: 'map' };
const BUILD = { 6: 'aim', 7: 'fire', 4: 'cone', 5: 'stair', 3: 'wall', 2: 'floor', 1: 'switchMode', 0: 'jump', 11: 'edit', 10: 'rotate', 12: 'inventory', 15: 'none', 13: 'marker', 14: 'none', 9: 'pause', 8: 'map' };

export const PAD_PRESETS = {
  oldschool: { name: 'Old School', combat: COMBAT, build: BUILD },
  quickbuilder: { name: 'Quick Builder', combat: { ...COMBAT, 1: 'wall', 4: 'floor', 5: 'stair', 14: 'prevWeapon', 15: 'nextWeapon', 10: 'emote' }, build: BUILD },
  combatpro: { name: 'Combat Pro', combat: { ...COMBAT, 4: 'jump', 5: 'crouch', 0: 'nextWeapon', 1: 'prevWeapon', 11: 'switchMode' }, build: BUILD },
  builderpro: { name: 'Builder Pro', combat: COMBAT, build: { ...BUILD, 4: 'wall', 5: 'floor', 3: 'stair', 2: 'cone', 1: 'edit', 11: 'switchMode', 10: 'rotate' } },
};
export const PAD_PRESET_ORDER = ['oldschool', 'quickbuilder', 'combatpro', 'builderpro'];

export function padPreset(id) {
  const p = PAD_PRESETS[id] || PAD_PRESETS.oldschool;
  return { preset: PAD_PRESETS[id] ? id : 'oldschool', combat: { ...p.combat }, build: { ...p.build } };
}

export function mergePad(s) {
  const base = padPreset('oldschool');
  if (!s || typeof s !== 'object') return base;
  const ok = (m) => Object.fromEntries(Object.entries(m || {}).filter(([k, v]) => k in PAD_BTN && v in PAD_ACTIONS));
  return { preset: s.preset === 'custom' || PAD_PRESETS[s.preset] ? s.preset : 'oldschool', combat: { ...base.combat, ...ok(s.combat) }, build: { ...base.build, ...ok(s.build) } };
}
