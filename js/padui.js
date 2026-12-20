import { settings, saveSettings } from './settings.js';
import { PAD_ACTIONS, PAD_BUILD_LABELS, PAD_BTN, PAD_LAYOUT, PAD_PRESETS, PAD_PRESET_ORDER, padPreset } from './padmap.js';
import { pad, padEvents } from './gamepad.js';
import * as SFX from './audio.js';

export const PAD_STICK_KEYS = ['padSens', 'padAdsSens', 'padDead', 'padCursor', 'padInvertY'];

const PAGES = [
  { id: 'combat', name: 'Combat Controls', icon: '<svg viewBox="0 0 24 24"><path d="M5 19L19 5M5 5l14 14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>' },
  { id: 'build', name: 'Building Controls', icon: '<svg viewBox="0 0 24 24"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" fill="currentColor"/></svg>' },
  { id: 'sticks', name: 'Sticks & Sensitivity', icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>' },
];

const SLIDERS = [
  { k: 'padSens', label: 'Look Sensitivity', min: 0.3, max: 3, step: 0.05, fmt: (v) => v.toFixed(2) },
  { k: 'padAdsSens', label: 'Targeting Sensitivity (ADS)', min: 0.2, max: 1.5, step: 0.05, fmt: (v) => v.toFixed(2) },
  { k: 'padDead', label: 'Stick Dead Zone', min: 0.05, max: 0.4, step: 0.01, fmt: (v) => Math.round(v * 100) + '%' },
  { k: 'padCursor', label: 'Menu Cursor Speed', min: 0.5, max: 2, step: 0.05, fmt: (v) => v.toFixed(2) },
  { k: 'padInvertY', label: 'Invert Look (Y)', bool: true },
];

const ARM = { up: 'M9 2h6v7H9z', down: 'M9 15h6v7H9z', left: 'M2 9h7v6H2z', right: 'M15 9h7v6h-7z' };
const dpad = (dir) => `<svg viewBox="0 0 24 24"><path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" fill="none" stroke="#9db8ff" stroke-width="1.4"/><path d="${ARM[dir]}" fill="#fff"/></svg>`;

const CONTROLLER = `<svg class="pd-svg" viewBox="0 0 360 240">
<path d="M82 62C50 62 28 118 22 172c-4 34 20 50 46 38 22-10 34-36 52-46h120c18 10 30 36 52 46 26 12 50-4 46-38-6-54-28-110-60-110z" fill="rgba(110,165,255,.34)" stroke="#d6e6ff" stroke-width="3"/>
<path d="M72 60c0-14 12-22 28-22h20M288 60c0-14-12-22-28-22h-20" fill="none" stroke="#d6e6ff" stroke-width="5" stroke-linecap="round"/>
<circle cx="100" cy="102" r="24" fill="rgba(10,30,110,.55)" stroke="#d6e6ff" stroke-width="2.5"/><circle cx="100" cy="102" r="13" fill="#d6e6ff"/>
<circle cx="232" cy="156" r="24" fill="rgba(10,30,110,.55)" stroke="#d6e6ff" stroke-width="2.5"/><circle cx="232" cy="156" r="13" fill="#d6e6ff"/>
<path d="M142 140h12v12h12v12h-12v12h-12v-12h-12v-12h12z" fill="rgba(10,30,110,.55)" stroke="#d6e6ff" stroke-width="2.5" stroke-linejoin="round"/>
<g font-family="sans-serif" font-weight="800" font-size="12" text-anchor="middle" fill="#fff">
<circle cx="266" cy="82" r="11" fill="#e8b800"/><text x="266" y="86.5">Y</text>
<circle cx="287" cy="103" r="11" fill="#d23a3a"/><text x="287" y="107.5">B</text>
<circle cx="266" cy="124" r="11" fill="#3aa84a"/><text x="266" y="128.5">A</text>
<circle cx="245" cy="103" r="11" fill="#2f7be0"/><text x="245" y="107.5">X</text></g>
<circle cx="180" cy="72" r="14" fill="rgba(10,30,110,.55)" stroke="#d6e6ff" stroke-width="2.5"/>
<text x="180" y="77" font-family="sans-serif" font-weight="900" font-style="italic" font-size="15" text-anchor="middle" fill="#fff">F</text>
<rect x="152" y="104" width="14" height="8" rx="4" fill="#d6e6ff"/><rect x="194" y="104" width="14" height="8" rx="4" fill="#d6e6ff"/>
</svg>`;

const CSS = `
#settings .pd { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; padding: clamp(6px, 1.4vh, 14px) clamp(8px, 1.5vw, 24px) 0; color: #fff; overflow: hidden; --prh: clamp(26px, 4.6vh, 40px); }
#settings .pd-ttl { font: italic 800 clamp(18px, 3.4vh, 30px)/1 var(--font, sans-serif); text-shadow: 0 2px 0 rgba(0,0,40,.4); margin-bottom: clamp(5px, 1vh, 10px); }
#settings .pd-nav { display: flex; gap: 10px; margin-bottom: clamp(6px, 1.4vh, 14px); }
#settings .pd-nav button { width: clamp(38px, 5.6vh, 54px); height: clamp(38px, 5.6vh, 54px); padding: 0; display: grid; place-items: center; background: rgba(8, 20, 80, .55); border: 0; color: #cfe0ff; cursor: pointer; }
#settings .pd-nav button:hover { background: rgba(255,255,255,.2); color: #fff; }
#settings .pd-nav button.on { background: #fff; color: #0a1a55; }
#settings .pd-nav svg { width: 58%; height: 58%; }
#settings .pd-main { flex: 1; min-height: 0; width: 100%; max-width: 1240px; display: grid; grid-template-columns: clamp(118px, 13vw, 180px) 1fr minmax(220px, 30%) 1fr; align-items: center; gap: clamp(8px, 1.2vw, 18px); }
#settings .pd-side { align-self: center; display: flex; flex-direction: column; gap: 3px; }
#settings .pd-side h5 { margin: 0 0 6px; font: 800 clamp(11px, 1.7vh, 15px) var(--font, sans-serif); color: #cfe0ff; }
#settings .pd-pre { height: clamp(28px, 4.8vh, 42px); display: flex; align-items: center; padding: 0 12px; background: #0a1858; border: 0; color: #fff; font: 800 clamp(10px, 1.6vh, 13px) var(--font, sans-serif); letter-spacing: .3px; text-align: left; cursor: pointer; }
#settings .pd-pre:hover { background: #fff; color: #0a1650; }
#settings .pd-pre.on { background: #fff; color: #0a1650; }
#settings .pd-pre.dim { opacity: .45; cursor: default; }
#settings .pd-pre.dim:hover { background: #0a1858; color: #fff; }
#settings .pd-rst { display: flex; align-items: center; gap: 6px; margin-top: 2px; padding: 5px 8px; background: #0a1858; font: 700 clamp(9px, 1.4vh, 12px) var(--font, sans-serif); cursor: pointer; }
#settings .pd-rst:hover { background: #fff; color: #0a1650; }
#settings .pd-col { display: flex; flex-direction: column; gap: 3px; min-width: 0; align-self: center; }
#settings .pd-mid { display: flex; flex-direction: column; align-items: center; gap: clamp(10px, 2.4vh, 24px); min-width: 0; }
#settings .pd-svg { width: 100%; max-height: 40vh; filter: drop-shadow(0 6px 10px rgba(0,0,60,.35)); }
#settings .pd-mid .pd-row { width: 100%; }
#settings .pd-row { display: flex; height: var(--prh); min-width: 0; background: #0a1858; cursor: pointer; }
#settings .pd-row.sp { margin-top: clamp(8px, 2vh, 20px); }
#settings .pd-row:hover { background: #fff; color: #0a1650; }
#settings .pd-row.flash { outline: 3px solid #5fd3ff; outline-offset: -3px; }
#settings .pd-bd { flex: 0 0 calc(var(--prh) * 1.35); display: grid; place-items: center; background: #06103a; font-style: normal; }
#settings .pd-bd b { display: grid; place-items: center; font: 800 clamp(9px, 1.4vh, 12px) var(--font, sans-serif); color: #fff; }
#settings .pd-bd b.a, #settings .pd-bd b.b, #settings .pd-bd b.x, #settings .pd-bd b.y, #settings .pd-bd b.st { width: calc(var(--prh) * .68); height: calc(var(--prh) * .68); border-radius: 50%; border: 2px solid; }
#settings .pd-bd b.a { border-color: #3fd35a; color: #3fd35a; } #settings .pd-bd b.b { border-color: #ff5a5a; color: #ff5a5a; }
#settings .pd-bd b.x { border-color: #4da3ff; color: #4da3ff; } #settings .pd-bd b.y { border-color: #ffd84a; color: #ffd84a; }
#settings .pd-bd b.st { border-color: #cfe0ff; }
#settings .pd-bd b.sh, #settings .pd-bd b.mn { padding: 0 6px; height: calc(var(--prh) * .52); border: 2px solid #cfe0ff; border-radius: 6px; }
#settings .pd-bd svg { width: calc(var(--prh) * .66); height: calc(var(--prh) * .66); }
#settings .pd-t { flex: 1; min-width: 0; display: flex; align-items: center; padding: 0 10px; font: 700 clamp(10px, 1.55vh, 13px) var(--font, sans-serif); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#settings .pd-t em { font-style: normal; color: #5fd3ff; margin-left: .3em; }
#settings .pd-row:hover .pd-t em { color: #1a6fd0; }
#settings .pd-row.none .pd-t { opacity: .55; }
#settings .pd-stat { padding: clamp(6px, 1vh, 10px) 0; font: 700 clamp(10px, 1.5vh, 13px) var(--font, sans-serif); color: #cfe0ff; text-align: center; }
#settings .pd-stat b { color: #fff; }
#settings .pd-sticks { flex: 1; width: min(760px, 94%); overflow-y: auto; }
#settings .pd-pickbg { position: absolute; inset: 0; z-index: 5; display: grid; place-items: center; background: rgba(2, 8, 40, .74); }
#settings .pd-pick { width: min(740px, 92vw); max-height: 80vh; overflow-y: auto; padding: 14px; background: #0a1858; border: 2px solid #7cc4ff; }
#settings .pd-pick h4 { margin: 0 0 10px; font: 800 15px var(--font, sans-serif); color: #cfe0ff; }
#settings .pd-opts { display: grid; grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: 4px; }
#settings .pd-opts button { padding: 10px 12px; border: 0; background: #08123f; color: #fff; text-align: left; font: 700 13px var(--font, sans-serif); cursor: pointer; }
#settings .pd-opts button em { font-style: normal; color: #5fd3ff; }
#settings .pd-opts button:hover { background: #fff; color: #0a1650; }
#settings .pd-opts button.on { background: #ffe600; color: #111; }
@media (max-width: 900px) { #settings .pd-main { grid-template-columns: 1fr 1fr; } #settings .pd-mid { display: none; } #settings .pd-side { grid-column: 1 / -1; flex-direction: row; flex-wrap: wrap; } }
`;
const st = document.createElement('style');
st.id = 'pad-skin';
st.textContent = CSS;
document.head.appendChild(st);

const label = (page, a) => (page === 'build' && PAD_BUILD_LABELS[a]) || PAD_ACTIONS[a];

function badge(i) {
  const b = PAD_BTN[i];
  if (b.c.startsWith('dp')) return `<i class="pd-bd">${dpad(b.c.split(' ')[1])}</i>`;
  return `<i class="pd-bd"><b class="${b.c}">${b.t}</b></i>`;
}

function row(page, map, i, sp) {
  const a = map[i] || 'none';
  return `<div class="pd-row${a === 'none' ? ' none' : ''}${sp ? ' sp' : ''}" data-b="${i}">${badge(i)}<span class="pd-t">${label(page, a)}</span></div>`;
}

function sliderRow(r) {
  const v = settings[r.k];
  const ctl = r.bool
    ? `<span class="st-sel"><button data-pstep="${r.k}">‹</button><b>${v ? 'On' : 'Off'}</b><button data-pstep="${r.k}">›</button></span>`
    : `<span class="st-range"><input type="range" data-pk="${r.k}" min="${r.min}" max="${r.max}" step="${r.step}" value="${v}"><b>${r.fmt(v)}</b></span>`;
  return `<div class="st-row" data-pr="${r.k}"><span class="st-l">${r.label}</span><span class="st-c">${ctl}</span></div>`;
}

export function padBody(ui) {
  const page = ui.padPage || 'combat';
  ui.padPage = page;
  const info = PAGES.find((p) => p.id === page);
  const status = pad.connected ? `Controller connected: <b>${pad.name || 'Gamepad'}</b>` : 'No controller detected. Connect one and press any button.';
  const head = `<div class="pd-ttl">${info.name}</div><div class="pd-nav">${PAGES.map((p) => `<button class="${p.id === page ? 'on' : ''}" data-ppage="${p.id}" title="${p.name}">${p.icon}</button>`).join('')}</div>`;
  if (page === 'sticks') return `<div class="pd">${head}<div class="pd-sticks">${SLIDERS.map(sliderRow).join('')}</div><div class="pd-stat">${status}</div></div>`;
  const map = settings.pad[page], L = PAD_LAYOUT;
  const custom = settings.pad.preset === 'custom';
  const side = `<div class="pd-side"><h5>Controller Configurations</h5>${PAD_PRESET_ORDER.map((id) => `<button class="pd-pre${settings.pad.preset === id ? ' on' : ''}" data-ppre="${id}">${PAD_PRESETS[id].name.toUpperCase()}</button>`).join('')}<div class="pd-pre ${custom ? 'on' : 'dim'}">CUSTOM</div>${custom ? '<div class="pd-rst" data-preset-reset><i class="pd-bd" style="flex-basis:22px;background:none"><b class="x" style="width:20px;height:20px;border-radius:50%;border:2px solid #4da3ff;color:#4da3ff;display:grid;place-items:center;font-size:10px">X</b></i>To Reset</div>' : ''}</div>`;
  const left = `<div class="pd-col">${L.left.map((i) => row(page, map, i, i === 12 || i === 10)).join('')}</div>`;
  const right = `<div class="pd-col">${L.right.map((i) => row(page, map, i, i === 3 || i === 11)).join('')}</div>`;
  const mid = `<div class="pd-mid">${CONTROLLER}<div style="width:100%;display:flex;flex-direction:column;gap:3px">${L.center.map((i) => row(page, map, i, false)).join('')}</div></div>`;
  let pick = '';
  if (ui.padPick != null) {
    const cur = map[ui.padPick];
    pick = `<div class="pd-pickbg" data-ppickbg><div class="pd-pick"><h4>Select action for ${PAD_BTN[ui.padPick].t || 'D-Pad'}</h4><div class="pd-opts">${Object.keys(PAD_ACTIONS).map((a) => `<button data-papick="${a}" class="${cur === a ? 'on' : ''}">${label(page, a)}</button>`).join('')}</div></div></div>`;
  }
  return `<div class="pd">${head}<div class="pd-main">${side}${left}${mid}${right}</div><div class="pd-stat">${status}</div></div>${pick}`;
}

function assign(ui, page, b, action) {
  const map = settings.pad[page], old = map[b] || 'none';
  if (action !== 'none') {
    const other = Object.keys(map).find((k) => +k !== b && map[k] === action);
    if (other !== undefined) map[other] = old;
  }
  map[b] = action;
  settings.pad.preset = 'custom';
  saveSettings();
  SFX.sfxClick();
  ui.padPick = null;
  ui.render();
}

export function bindPad(ui) {
  const el = ui.el, page = ui.padPage;
  el.querySelectorAll('[data-ppage]').forEach((b) => b.onclick = () => { ui.padPage = b.dataset.ppage; ui.padPick = null; SFX.sfxClick(); ui.render(); });
  el.querySelectorAll('[data-ppre]').forEach((b) => b.onclick = () => { settings.pad = padPreset(b.dataset.ppre); saveSettings(); SFX.sfxClick(); ui.render(); });
  const rst = el.querySelector('[data-preset-reset]');
  if (rst) rst.onclick = () => { settings.pad = padPreset('oldschool'); saveSettings(); SFX.sfxClick(); ui.render(); };
  el.querySelectorAll('.pd-row').forEach((r) => r.onclick = () => { ui.padPick = +r.dataset.b; SFX.sfxClick(); ui.render(); });
  el.querySelectorAll('[data-papick]').forEach((b) => b.onclick = () => assign(ui, page, ui.padPick, b.dataset.papick));
  const bg = el.querySelector('[data-ppickbg]');
  if (bg) bg.onclick = (e) => { if (e.target === bg) { ui.padPick = null; ui.render(); } };
  el.querySelectorAll('[data-pstep]').forEach((b) => b.onclick = () => { settings[b.dataset.pstep] = !settings[b.dataset.pstep]; saveSettings(); SFX.sfxClick(); ui.render(); });
  el.querySelectorAll('[data-pk]').forEach((inp) => {
    inp.oninput = () => {
      const r = SLIDERS.find((x) => x.k === inp.dataset.pk);
      settings[r.k] = +inp.value;
      inp.nextElementSibling.textContent = r.fmt(+inp.value);
      saveSettings();
    };
  });
}

padEvents.addEventListener('btn', (e) => {
  const ui = window.app?.settingsUI;
  if (!ui || !ui.open || ui.tab !== 'pad') return;
  const r = ui.el.querySelector(`.pd-row[data-b="${e.detail}"]`);
  if (!r) return;
  r.classList.add('flash');
  setTimeout(() => r.classList.remove('flash'), 300);
});
