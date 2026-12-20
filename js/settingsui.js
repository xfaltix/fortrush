// Fortnite-style settings screen: tabs (Video / Game / Audio / Controls), arrow selectors, sliders and key rebinding.
import { settings, saveSettings, resetSettings, KEY_LABELS, keyName, CROSSHAIR_COLORS } from './settings.js';
import * as SFX from './audio.js';
import { padBody, bindPad, PAD_STICK_KEYS } from './padui.js';

const ICONS = {
  video: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 21h8M12 17v4" stroke="currentColor" stroke-width="2"/></svg>',
  game: '<svg viewBox="0 0 24 24"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 4-2.2-.6-.5-1.3 1.1-2-2.1-2.1-2 1.1-1.3-.5L13.4 3h-2.8l-.6 2.2-1.3.5-2-1.1L4.6 6.7l1.1 2-.5 1.3L3 10.6v2.8l2.2.6.5 1.3-1.1 2 2.1 2.1 2-1.1 1.3.5.6 2.2h2.8l.6-2.2 1.3-.5 2 1.1 2.1-2.1-1.1-2 .5-1.3 2.2-.6z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  audio: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8a5 5 0 0 1 0 8M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  controls: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 10h2M10 10h2M14 10h2M18 10h0M7 14h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};

ICONS.pad = '<svg viewBox="0 0 24 24"><path d="M7 7h10c3 0 5 3 5.5 7s-1.8 5-3.5 4l-2.5-2h-9L5 18c-1.700 1-4 0-3.500-4S4 7 7 7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7.500 10.500v3M6 12h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="11" r="1.200" fill="currentColor"/><circle cx="18" cy="13" r="1.200" fill="currentColor"/></svg>';

const TABS = [
  { id: 'video', name: 'Video', rows: [
    { h: 'Display' },
    { k: 'preset', label: 'Quality Presets', type: 'sel', opts: [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['epic', 'Epic']], tip: 'Auto lowers the quality if the frame rate drops.' },
    { k: 'renderScale', label: '3D Resolution', type: 'range', min: 50, max: 100, step: 5, fmt: (v) => v + '%', tip: 'Renders the world at a lower resolution for more FPS.' },
    { k: 'viewDistance', label: 'View Distance', type: 'sel', opts: [['near', 'Near'], ['medium', 'Medium'], ['far', 'Far'], ['epic', 'Epic']] },
    { k: 'fov', label: 'Field of View', type: 'range', min: 65, max: 100, step: 1, fmt: (v) => v + '°' },
    { h: 'Graphics' },
    { k: 'shadows', label: 'Shadows', type: 'bool' },
    { k: 'bloom', label: 'Bloom / Post Processing', type: 'bool', tip: 'Glow on bright lights, storm and loot (High/Epic).' },
    { k: 'colorBoost', label: 'Vibrant Colors', type: 'bool', tip: 'Fortnite-like saturated color grading and vignette.' },
    { k: 'showFps', label: 'Show FPS', type: 'bool' },
  ] },
  { id: 'game', name: 'Game', rows: [
    { h: 'Mouse' },
    { k: 'sens', label: 'Mouse Sensitivity', type: 'range', min: 0.2, max: 3, step: 0.05, fmt: (v) => v.toFixed(2) },
    { k: 'adsSens', label: 'Targeting Sensitivity (ADS)', type: 'range', min: 0.2, max: 1.5, step: 0.05, fmt: (v) => v.toFixed(2) },
    { k: 'invertY', label: 'Invert View', type: 'bool' },
    { h: 'Building' },
    { k: 'editOnRelease', label: 'Confirm Edit on Release', type: 'bool', tip: 'Finish an edit as soon as you release the select button.' },
    { h: 'HUD' },
    { k: 'healthUi', label: 'Health UI', type: 'sel', opts: [['v1', 'V1'], ['v2', 'V2']], tip: 'V1: centered bars. V2: slanted bars in the bottom left corner.' },
    { k: 'hudScale', label: 'HUD Scale', type: 'range', min: 80, max: 130, step: 5, fmt: (v) => v + '%' },
    { k: 'minimapSize', label: 'Minimap Size', type: 'range', min: 160, max: 280, step: 4, fmt: (v) => v + 'px' },
    { k: 'minimapZoom', label: 'Minimap Zoom', type: 'sel', opts: [['near', 'Near'], ['normal', 'Normal'], ['far', 'Far']] },
    { k: 'showCompass', label: 'Show Compass', type: 'bool' },
    { k: 'showSquad', label: 'Show Name Plate', type: 'bool' },
    { k: 'showStats', label: 'Show Match Stats', type: 'bool' },
    { k: 'damageNumbers', label: 'Show Damage Numbers', type: 'bool' },
    { k: 'crosshair', label: 'Reticle Color', type: 'sel', opts: Object.keys(CROSSHAIR_COLORS).map((c) => [c, c[0].toUpperCase() + c.slice(1)]) },
  ] },
  { id: 'audio', name: 'Audio', rows: [
    { h: 'Volume' },
    { k: 'master', label: 'Master Volume', type: 'range', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%' },
    { k: 'music', label: 'Music Volume', type: 'range', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%' },
    { h: 'Accessibility' },
    { k: 'visualSfx', label: 'Visualize Sound Effects', type: 'bool', tip: 'Shows icons around your crosshair that point toward nearby footsteps, gunshots, chests, building, harvesting and explosions.' },
  ] },
  { id: 'controls', name: 'Keyboard Controls', rows: [{ h: 'Movement' }, 'forward', 'back', 'left', 'right', 'jump', 'crouch', { h: 'Combat' }, 'fire', 'aim', 'reload', 'interact', 'pickaxe', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5', { h: 'Building' }, 'wall', 'floor', 'stair', 'cone', 'rotate', 'edit', { h: 'Communication' }, 'map', 'emote', 'ping', 'marker', { h: 'Menus' }, 'inventory'].map((r) => (typeof r === 'string' ? { key: r, label: KEY_LABELS[r], type: 'key' } : r)) },
  { id: 'pad', name: 'Wireless Controller', custom: true, rows: [] },
];
const GROUP_KEYS = { video: ['preset', 'renderScale', 'viewDistance', 'fov', 'shadows', 'bloom', 'colorBoost', 'showFps'], game: ['sens', 'adsSens', 'invertY', 'editOnRelease', 'damageNumbers', 'crosshair', 'healthUi', 'hudScale', 'minimapSize', 'minimapZoom', 'showCompass', 'showSquad', 'showStats'], audio: ['master', 'music', 'visualSfx'] };

export class SettingsUI {
  constructor(app) {
    this.app = app;
    this.tab = 'video';
    this.el = document.createElement('div');
    this.el.id = 'settings';
    document.body.appendChild(this.el);
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    window.addEventListener('keydown', (e) => this.onKey(e), true);
    window.addEventListener('mousedown', (e) => {
      if (!this.open || !this.binding) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.bind('Mouse' + e.button);
    }, true);
    window.addEventListener('mouseup', (e) => { if (this.open && e.button > 2) e.preventDefault(); }, true);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  get open() { return this.el.classList.contains('on'); }
  show(onClose) {
    this.onClose = onClose;
    this.render();
    this.el.classList.add('on');
  }
  hide() {
    this.el.classList.remove('on');
    this.binding = null;
    this.padPick = null;
    const cb = this.onClose; this.onClose = null;
    cb && cb();
  }
  onKey(e) {
    if (!this.open) return;
    e.stopImmediatePropagation();
    if (this.binding) {
      e.preventDefault();
      this.bind(e.code);
      return;
    }
    if (this.padPick != null) {
      if (e.code === 'Escape') { e.preventDefault(); this.padPick = null; this.render(); }
      return;
    }
    if (e.code === 'Escape') { e.preventDefault(); this.hide(); }
    if (e.code === 'KeyR') { this.resetTab(); SFX.sfxClick(); this.render(); }
    if (e.code === 'KeyQ' || e.code === 'KeyE') {
      const i = TABS.findIndex((t) => t.id === this.tab);
      this.tab = TABS[(i + (e.code === 'KeyE' ? 1 : TABS.length - 1)) % TABS.length].id;
      SFX.sfxHover(); this.render();
    }
  }
  bind(code) {
    if (code !== 'Escape') {
      const k = this.binding;
      // Rotate (build mode only) and Reload (weapon mode only) never act at the same time, so they may share a key
      const shared = (a, b) => (a === 'rotate' && b === 'reload') || (a === 'reload' && b === 'rotate');
      const other = Object.keys(settings.keys).find((x) => x !== k && settings.keys[x] === code && !shared(k, x));
      if (other) settings.keys[other] = settings.keys[k];
      settings.keys[k] = code;
      saveSettings();
      SFX.sfxClick();
    }
    this.binding = null;
    this.render();
  }
  render() {
    const tab = TABS.find((t) => t.id === this.tab);
    const row = (r) => {
      if (r.h) return `<div class="st-h">${r.h}</div>`;
      if (r.type === 'key') return `<div class="st-row" data-key="${r.key}"><span class="st-l">${r.label}</span><span class="st-c"><button class="st-key${this.binding === r.key ? ' wait' : ''}" data-bind="${r.key}">${this.binding === r.key ? 'Press key or button…' : keyName(settings.keys[r.key])}</button></span></div>`;
      const v = settings[r.k];
      let ctl = '';
      if (r.type === 'bool') ctl = `<span class="st-sel"><button data-step="-1" data-k="${r.k}">‹</button><b>${v ? 'On' : 'Off'}</b><button data-step="1" data-k="${r.k}">›</button></span>`;
      else if (r.type === 'sel') { const o = r.opts.find((x) => x[0] === v) || r.opts[0]; ctl = `<span class="st-sel"><button data-step="-1" data-k="${r.k}">‹</button><b>${o[1]}</b><button data-step="1" data-k="${r.k}">›</button></span>`; }
      else ctl = `<span class="st-range"><input type="range" data-k="${r.k}" min="${r.min}" max="${r.max}" step="${r.step}" value="${v}"><b>${r.fmt(v)}</b></span>`;
      return `<div class="st-row" data-row="${r.k}"><span class="st-l">${r.label}</span><span class="st-c">${ctl}</span></div>`;
    };
    const hover = this.hoverK ? tab.rows.find((r) => r.k && r.k === this.hoverK) : null;
    this.el.innerHTML = `<div class="st-top"><span class="st-qe">Q</span>${TABS.map((t) => `<button class="st-tab${t.id === this.tab ? ' on' : ''}" data-tab="${t.id}" title="${t.name}">${ICONS[t.id]}</button>`).join('')}<span class="st-qe">E</span></div>
      <div class="st-title">${tab.name.toUpperCase()}</div>
      ${tab.custom ? padBody(this) : `<div class="st-body"><div class="st-list">${tab.rows.map(row).join('')}</div>
      <div class="st-info"><h4>${hover ? hover.label : tab.name}</h4><p>${hover?.tip || (this.tab === 'controls' ? 'Click a binding, then press a key or mouse button. Keys already in use are swapped.' : 'Changes are applied immediately and saved for your next session.')}</p></div></div>`}
      <div class="st-bottom"><button class="st-b" data-act="back"><kbd>ESC</kbd> Back</button><button class="st-b" data-act="reset"><kbd>R</kbd> Reset to Default</button></div>`;
    this.el.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { this.tab = b.dataset.tab; SFX.sfxClick(); this.render(); });
    this.el.querySelectorAll('[data-step]').forEach((b) => b.onclick = () => this.step(b.dataset.k, +b.dataset.step));
    this.el.querySelectorAll('input[type=range]').forEach((inp) => {
      inp.oninput = () => { const r = tab.rows.find((x) => x.k === inp.dataset.k); settings[r.k] = +inp.value; inp.nextElementSibling.textContent = r.fmt(+inp.value); saveSettings(); };
    });
    this.el.querySelectorAll('[data-bind]').forEach((b) => b.onclick = () => { this.binding = b.dataset.bind; SFX.sfxClick(); this.render(); });
    this.el.querySelectorAll('[data-row]').forEach((r) => r.onmouseenter = () => { if (this.hoverK !== r.dataset.row) { this.hoverK = r.dataset.row; const t = TABS.find((x) => x.id === this.tab).rows.find((x) => x.k === this.hoverK); const inf = this.el.querySelector('.st-info'); if (t) inf.innerHTML = `<h4>${t.label}</h4><p>${t.tip || 'Changes are applied immediately and saved for your next session.'}</p>`; } });
    this.el.querySelector('[data-act=back]').onclick = () => { SFX.sfxClick(); this.hide(); };
    this.el.querySelector('[data-act=reset]').onclick = () => { this.resetTab(); SFX.sfxClick(); this.render(); };
    if (tab.custom) bindPad(this);
  }
  resetTab() {
    if (this.tab === 'pad') resetSettings(this.padPage === 'sticks' ? PAD_STICK_KEYS : 'pad');
    else resetSettings(this.tab === 'controls' ? 'keys' : GROUP_KEYS[this.tab]);
  }
  step(k, d) {
    const r = TABS.flatMap((t) => t.rows).find((x) => x.k === k);
    if (r.type === 'bool') settings[k] = !settings[k];
    else { const i = r.opts.findIndex((o) => o[0] === settings[k]); settings[k] = r.opts[(i + d + r.opts.length) % r.opts.length][0]; }
    saveSettings(); SFX.sfxClick(); this.render();
  }
}
