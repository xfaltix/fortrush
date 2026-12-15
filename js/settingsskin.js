// FORTRUSH · Settings-Skin im Look von Fortnites "Game UI"-Menü
// Legt sich über das bestehende Settings-Menü (js/settingsui.js bleibt unverändert):
// blaues Menü, dunkle Zeilen mit Pfeil-Buttons und Wert-Feld, Slider mit Füllbalken,
// Beschreibung + Optionsliste (OFF / ON) rechts, Hinweisleiste unten.
// Einbinden: in js/main.js ganz oben `import './settingsskin.js';`
import { settings, saveSettings, CROSSHAIR_COLORS } from './settings.js';
import * as SFX from './audio.js';

const CSS = `
#settings { --rh: clamp(30px, 4.8vh, 46px); --navy: #0a1858; --navy2: #08123f; --cyan: #5fd3ff; --fs: clamp(10px, 1.65vh, 14px);
  background: radial-gradient(ellipse at 78% 18%, #2a6cf0 0%, #1449d8 36%, #0b2fa8 74%, #08227c 100%); }

/* ---- obere Leiste ---- */
#settings .st-top { height: clamp(44px, 6.4vh, 60px); padding: 0; gap: 0; align-items: stretch; background: #071346; box-shadow: 0 2px 0 rgba(0,0,20,.3); }
#settings .st-tab { width: clamp(46px, 5vw, 64px); height: auto; clip-path: none; background: transparent; color: #cfd9f3; display: grid; place-items: center; padding: 0; }
#settings .st-tab svg { width: 52%; height: 52%; max-width: 30px; max-height: 30px; }
#settings .st-tab:hover { background: rgba(255,255,255,.12); color: #fff; }
#settings .st-tab.on { background: #c9d5ee; color: #0a1a55; }
#settings .st-qe { align-self: center; width: auto; height: auto; margin: 0 12px; padding: 3px 7px; border: 0; border-radius: 4px; background: #1c2f86; color: #e4ecff; font: 800 11px var(--font, sans-serif); opacity: 1; }
#settings .st-title { position: absolute; top: 0; left: clamp(14px, 1.6vw, 26px); z-index: 1; height: clamp(44px, 6.4vh, 60px); display: flex; align-items: center; margin: 0; text-align: left; font: 800 clamp(14px, 2.2vh, 20px) var(--font, sans-serif); letter-spacing: .3px; text-shadow: none; }

/* ---- Liste links ---- */
#settings .st-body { gap: 0; padding: clamp(8px, 1.4vh, 16px) 0 0 clamp(6px, .8vw, 12px); }
#settings .st-list { flex: 0 0 49%; max-width: none; padding: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #fff rgba(255,255,255,.28); }
#settings .st-list::-webkit-scrollbar { width: 7px; }
#settings .st-list::-webkit-scrollbar-track { background: rgba(255,255,255,.28); }
#settings .st-list::-webkit-scrollbar-thumb { background: #fff; border-radius: 0; }
#settings .st-h { margin: clamp(8px, 1.4vh, 14px) 0 clamp(4px, .7vh, 8px) 2px; padding: 0; border: 0; font: italic 800 clamp(12px, 1.9vh, 17px) var(--font, sans-serif); letter-spacing: .2px; color: #7cc4ff; }
#settings .st-row, #settings .st-row:hover { height: var(--rh); min-height: 0; margin: 0 0 2px; padding: 0; gap: 2px; align-items: stretch; justify-content: flex-start; background: none; box-shadow: none; }
#settings .st-l { flex: 1; min-width: 0; display: flex; align-items: center; padding: 0 8px; background: var(--navy); font: 800 var(--fs) var(--font, sans-serif); letter-spacing: .2px; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#settings .st-row:hover .st-l, #settings .st-row.fx-sel .st-l { background: #fff; color: #0a1650; }
#settings .st-c { flex: 0 0 49%; display: flex; min-width: 0; }

/* Pfeil-Auswahl (On/Off, Presets …) */
#settings .st-sel { flex: 1; display: flex; gap: 2px; min-width: 0; }
#settings .st-sel b { position: relative; flex: 1; min-width: 0; display: grid; place-items: center; padding-bottom: 3px; background: var(--navy2); font: 800 clamp(10px, 1.6vh, 13px) var(--font, sans-serif); letter-spacing: .3px; text-transform: uppercase; }
#settings .st-sel b::after { content: ""; position: absolute; left: 8%; right: 8%; bottom: clamp(3px, .6vh, 6px); height: 2px; background: linear-gradient(90deg, #fff 0 40%, transparent 40% 60%, #fff 60% 100%); }
#settings .st-sel b[data-v="off"]::after { background: linear-gradient(90deg, #fff 0 40%, transparent 40% 60%, rgba(255,255,255,.3) 60% 100%); }
#settings .st-sel button, #settings .st-sel button:hover { position: relative; flex: 0 0 clamp(26px, 3.3vw, 40px); width: auto; height: auto; border: 1px solid #6aa2ff; background: linear-gradient(#2d77ff, #1a4fd6); color: #fff; font-size: 0; cursor: pointer; }
#settings .st-sel button:hover { background: linear-gradient(#5b9aff, #2f6af0); }
#settings .st-sel button::before { content: ""; position: absolute; left: 50%; top: 50%; width: 7px; height: 7px; border: solid #e6f0ff; border-width: 0 3px 3px 0; }
#settings .st-sel button[data-step="1"]::before { transform: translate(-65%, -50%) rotate(-45deg); }
#settings .st-sel button[data-step="-1"]::before { transform: translate(-35%, -50%) rotate(135deg); }

/* Slider mit Füllbalken */
#settings .st-range { position: relative; flex: 1; display: block; min-width: 0; gap: 0; }
#settings .st-range input { -webkit-appearance: none; appearance: none; display: block; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; outline: 0; cursor: pointer; background: linear-gradient(90deg, var(--cyan) var(--p, 50%), var(--navy2) var(--p, 50%)); }
#settings .st-range input::-webkit-slider-runnable-track { height: 100%; background: transparent; }
#settings .st-range input::-moz-range-track { height: 100%; background: transparent; }
#settings .st-range input::-webkit-slider-thumb { -webkit-appearance: none; width: 3px; height: var(--rh); background: #fff; border: 0; border-radius: 0; }
#settings .st-range input::-moz-range-thumb { width: 3px; height: var(--rh); background: #fff; border: 0; border-radius: 0; }
#settings .st-range b { position: absolute; inset: 0; min-width: 0; display: grid; place-items: center; text-align: center; pointer-events: none; font: 800 clamp(10px, 1.6vh, 13px) var(--font, sans-serif); text-shadow: 0 1px 2px rgba(0,0,30,.7); }

/* Tastenbelegung */
#settings .st-key, #settings .st-key:hover { flex: 1; min-width: 0; height: 100%; border: 0; background: var(--navy2); color: #fff; font: 800 clamp(10px, 1.6vh, 13px) var(--font, sans-serif); }
#settings .st-key:hover { background: #14297e; }
#settings .st-key.wait { background: var(--cyan); color: #0a1a55; }

/* ---- Info rechts ---- */
#settings .st-info { flex: 1; width: auto; margin: clamp(2px, .6vh, 8px) 0 0; padding: 0 clamp(18px, 3vw, 44px); background: none; border: 0; }
#settings .st-info h4 { margin: 0 0 6px; font: italic 800 clamp(18px, 3vh, 32px) var(--font, sans-serif); text-transform: uppercase; letter-spacing: .2px; }
#settings .st-info p { margin: 0; max-width: 560px; font: 600 clamp(11px, 1.6vh, 15px)/1.35 var(--font, sans-serif); color: #67c9ff; }
#settings .fx-opts { margin-top: clamp(10px, 1.6vh, 18px); display: flex; flex-direction: column; align-items: flex-start; }
#settings .fx-opt { display: flex; align-items: center; width: clamp(110px, 14vw, 190px); height: clamp(22px, 3.2vh, 30px); padding: 0 0 0 clamp(10px, 1vw, 16px); border: 0; background: none; color: #fff; font: 800 clamp(11px, 1.6vh, 15px) var(--font, sans-serif); text-transform: uppercase; text-align: left; cursor: pointer; }
#settings .fx-opt:hover { background: rgba(255,255,255,.14); }
#settings .fx-opt.on { background: #3db6ff; padding-left: clamp(4px, .5vw, 8px); }
#settings .fx-opt.on::before { content: "\\25B8"; margin-right: 6px; font-size: .85em; }

/* ---- untere Leiste ---- */
#settings .st-bottom { flex-direction: row-reverse; gap: clamp(10px, 1.6vw, 26px); padding: 0 clamp(14px, 2vw, 32px); height: clamp(34px, 5.4vh, 48px); align-items: center; background: #071346; }
#settings .st-b, #settings .st-b:hover { gap: 7px; padding: 0; background: none; font: 800 clamp(10px, 1.55vh, 13px) var(--font, sans-serif); letter-spacing: .3px; }
#settings .st-b:hover { color: var(--cyan); }
#settings .st-b kbd { min-width: 22px; height: 22px; padding: 0 3px; display: inline-grid; place-items: center; border: 2px solid #fff; border-radius: 50%; font: 800 8px var(--font, sans-serif); background: transparent; }
#settings .st-b[data-act="back"] kbd { border-color: #ff5a5a; color: #ff5a5a; }
#settings .st-b[data-act="reset"] kbd { border-color: #e86ab4; color: #e86ab4; }
@media (max-width: 1100px) { #settings .st-list { flex-basis: 100%; } }
@media (max-width: 760px) { #settings .st-title { display: none; } }
`;

const OPTS = {
  preset: [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['epic', 'Epic']],
  viewDistance: [['near', 'Near'], ['medium', 'Medium'], ['far', 'Far'], ['epic', 'Epic']],
  healthUi: [['v1', 'V1'], ['v2', 'V2']],
  minimapZoom: [['near', 'Near'], ['normal', 'Normal'], ['far', 'Far']],
  crosshair: Object.keys(CROSSHAIR_COLORS).map((c) => [c, c[0].toUpperCase() + c.slice(1)]),
};
const BOOL = [[false, 'Off'], [true, 'On']];

const st = document.createElement('style');
st.id = 'settings-skin';
st.textContent = CSS;
document.head.appendChild(st); // nach style.css eingefügt -> überschreibt die alten Werte

let obs = null;
function decorate(el) {
  if (!el.classList.contains('on')) return;
  obs.disconnect();
  try {
    el.querySelectorAll('input[type=range]').forEach((i) => {
      const mn = +i.min, mx = +i.max;
      i.style.setProperty('--p', (((+i.value - mn) / (mx - mn)) * 100).toFixed(1) + '%');
    });
    el.querySelectorAll('.st-sel b').forEach((b) => { b.dataset.v = b.textContent.trim().toLowerCase(); });
    const ui = window.app?.settingsUI;
    let k = ui?.hoverK;
    // Wie im Original: die erste Zeile ist vorausgewählt
    if (ui && (!k || !el.querySelector(`[data-row="${k}"]`))) {
      const first = el.querySelector('[data-row]');
      if (first) { first.dispatchEvent(new MouseEvent('mouseenter')); k = ui.hoverK; }
    }
    el.querySelectorAll('.st-row.fx-sel').forEach((r) => r.classList.remove('fx-sel'));
    const row = k && el.querySelector(`[data-row="${k}"]`);
    const inf = el.querySelector('.st-info');
    if (row && inf) {
      row.classList.add('fx-sel');
      const opts = OPTS[k] || (typeof settings[k] === 'boolean' ? BOOL : null);
      const box = inf.querySelector('.fx-opts');
      const sig = k + ':' + settings[k];
      if (!opts) box?.remove();
      else if (!box || box.dataset.sig !== sig) {
        box?.remove();
        const nb = document.createElement('div');
        nb.className = 'fx-opts'; nb.dataset.sig = sig;
        for (const [v, label] of opts) {
          const b = document.createElement('button');
          b.className = 'fx-opt' + (settings[k] === v ? ' on' : '');
          b.textContent = label;
          b.onclick = () => { settings[k] = v; saveSettings(); try { SFX.sfxClick?.(); } catch (e) { /* ignore */ } ui.render(); };
          nb.appendChild(b);
        }
        inf.appendChild(nb);
      }
    }
  } finally {
    obs.observe(el, { childList: true, subtree: true });
  }
}

function hook(el) {
  obs = new MutationObserver(() => decorate(el));
  // Slider: Füllbalken live mitführen
  el.addEventListener('input', (e) => {
    const i = e.target;
    if (i && i.type === 'range') { const mn = +i.min, mx = +i.max; i.style.setProperty('--p', (((+i.value - mn) / (mx - mn)) * 100).toFixed(1) + '%'); }
  });
  obs.observe(el, { childList: true, subtree: true });
  new MutationObserver(() => decorate(el)).observe(el, { attributes: true, attributeFilter: ['class'] });
  decorate(el);
  console.info('[SettingsSkin] ready');
}

const wait = setInterval(() => {
  const el = document.getElementById('settings');
  if (el) { clearInterval(wait); try { hook(el); } catch (e) { console.error('[SettingsSkin] init failed', e); } }
}, 300);
