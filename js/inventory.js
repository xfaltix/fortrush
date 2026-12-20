// Inventory screen (Tab) – Fortnite Battle-Royale style:
// left: item info card (rarity header, x-quantity badge, stats, description)
// right: "Resources", "Traps", "Ammo", "Equipment" with item tiles, big selected tile + Sort/Split/Drop
// bottom right: [ESC] Back
import { ICON } from './icons.js';
import { RARITY, WEAPONS, CONSUMABLES, AMMO, MAT_HP, MAT_BUILD_TIME } from './config.js';
import { unlock, tryLock } from './input.js';
import { settings } from './settings.js';
import * as SFX from './audio.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LABEL = ['#d3d9e0', '#9cff6a', '#47dcff', '#e79bff', '#ffc863']; // rarity word colour in the card header
const MAT_NAME = { wood: 'Wood', stone: 'Stone', metal: 'Metal' };
const MAT_ICON = { wood: ICON.wood, stone: ICON.stone, metal: ICON.metal };

// ---- small inline icons ----
const bullet = (x, y, w, h, rot = 0, fill = 'currentColor') =>
  `<g transform="translate(${x} ${y}) rotate(${rot} ${w / 2} ${h})"><path d="M0 ${h * 0.3}Q0 0 ${w / 2} 0Q${w} 0 ${w} ${h * 0.3}V${h}H0Z" fill="${fill}"/><rect y="${h * 0.78}" width="${w}" height="${h * 0.07}" fill="rgba(0,0,0,.28)"/></g>`;
const AMMO_ICON = {
  light: `<svg viewBox="0 0 32 32" style="color:#eef2f8">${[-38, -14, 10, 34].map((r, i) => bullet(13 + (i - 1.5) * 0.5, 4 + Math.abs(i - 1.5) * 1.5, 5, 17, r)).join('')}</svg>`,
  medium: `<svg viewBox="0 0 32 32" style="color:#eef2f8">${bullet(6, 8, 6, 20)}${bullet(13, 4, 6, 24)}${bullet(20, 8, 6, 20)}</svg>`,
  heavy: `<svg viewBox="0 0 32 32" style="color:#eef2f8">${bullet(7, 3, 8, 25)}${bullet(17, 7, 8, 21)}</svg>`,
  shells: `<svg viewBox="0 0 32 32"><g><rect x="6" y="6" width="9" height="21" rx="1.5" fill="#d8453a"/><rect x="6" y="21" width="9" height="6" fill="#d9b85a"/><rect x="17" y="6" width="9" height="21" rx="1.5" fill="#d8453a"/><rect x="17" y="21" width="9" height="6" fill="#d9b85a"/></g></svg>`,
};
const GUN_ICON = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 12.5 3.5 10H12l2-2h5l1 2h2v3.2h-6.2l-1.1 3.8h-3.2l-.5-3.8H7l-.7 4.5H3.5z"/></svg>';
const MELEE_ICON = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 20 14 10l1.4 1.4-10 10zM10 4c4 0 8 2 10 6-3-2-6-2.6-8-2.4z"/></svg>';
const POTION_ICON = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 2h6v3l-1 1v3.3l4.6 7.7A2.4 2.4 0 0 1 16.5 21h-9a2.4 2.4 0 0 1-2.1-4L10 9.3V6L9 5z"/></svg>';
const DPS_ICON = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 8h3.5v12H4zM10.2 4h3.5v16h-3.5zM16.5 8H20v12h-3.5z"/></svg>';

const fix = (n, d = 1) => Number(n).toFixed(d);
const stars = (r) => '★'.repeat(r + 1);

/** Describe the focused inventory entry for the info card (pure function, no DOM). */
export function describe(k, inv) {
  const [t, a] = String(k).split(':');
  if (t === 'pick') {
    const W = WEAPONS.pickaxe;
    return {
      rarity: 0, kind: 'Melee Weapon', name: W.name, sub: 'Melee | Pickaxe', subIcon: MELEE_ICON, stars: 1, level: 1, power: 0,
      dps: W.dmg[0] * W.rof,
      rows: [['Damage', fix(W.dmg[0])], ['Structure Damage', fix(W.bdmg)], ['Swing Rate', fix(W.rof, 2)], ['Range', `${W.range} m`], ['Durability', '∞']],
    };
  }
  if (t === 'slot') {
    const s = inv.slots[+a];
    if (!s) return null;
    if (s.kind === 'weapon') {
      const W = WEAPONS[s.type], dmg = W.dmg[s.rarity], dps = dmg * W.rof * (W.burst || 1);
      const rows = [
        ['Damage', fix(dmg)], ['Critical Hit Chance', '0%'], ['Critical Hit Damage', `${Math.round((W.head - 1) * 100)}%`],
        ['Fire Rate', fix(W.rof * (W.burst || 1), 2)], ['Magazine Size', W.mag], ['Range', `${W.range} m`], ['Durability', '∞'],
        ['Reload Time', fix(W.reload[s.rarity], 1)], ['Ammo Cost', 1], ['Impact', fix(dmg * 1.45)],
      ];
      if (W.pellets) rows.splice(4, 0, ['Pellets', W.pellets]);
      if (W.burst) rows.splice(4, 0, ['Burst', W.burst]);
      return { rarity: s.rarity, kind: 'Ranged Weapon', name: W.name, sub: `Ranged | ${W.type}`, subIcon: GUN_ICON, stars: s.rarity + 1, level: 10 + s.rarity * 10, power: Math.round(dps / 5), dps, rows, mag: s.mag };
    }
    const C = CONSUMABLES[s.type];
    return {
      rarity: C.rarity, kind: 'Consumable', name: C.name, sub: `Consumable | ${C.kind === 'heal' ? 'Healing' : 'Shield'}`, subIcon: POTION_ICON, stars: C.rarity + 1,
      qty: s.qty,
      desc: C.kind === 'heal' ? (C.heal >= 100 ? 'Works wonders. Get all health back.' : `Restores ${C.heal} health, up to ${C.max}.`) : `Restores ${C.shield} shield, up to ${C.max}.`,
      rows: [
        ['Quantity', s.qty], [C.kind === 'heal' ? 'Restores Health' : 'Restores Shield', C.heal || C.shield], [C.kind === 'heal' ? 'Max Health' : 'Max Shield', C.max],
        ['Use Time', `${fix(C.time, 1)} s`], ['Stack Size', C.stack],
      ],
    };
  }
  if (t === 'ammo') {
    const users = Object.values(WEAPONS).filter((w) => w.ammo === a).map((w) => w.name);
    return {
      rarity: 0, kind: 'Ammo', name: AMMO[a].name, sub: 'Ammo | Ranged', subIcon: GUN_ICON, qty: inv.ammo[a], desc: `Ammunition for ${users.join(', ') || 'ranged weapons'}.`,
      rows: [['Quantity', inv.ammo[a]], ['Max Stack', 999], ['Used By', users.join(', ') || '—']],
    };
  }
  if (t === 'mat') {
    return {
      rarity: 0, kind: 'Resource', name: MAT_NAME[a], sub: 'Resource | Building', subIcon: MAT_ICON[a], qty: inv.mats[a], desc: 'Used to build walls, floors, stairs and roofs.',
      rows: [['Quantity', inv.mats[a]], ['Max Stack', 999], ['Piece Health', MAT_HP[a]], ['Build Time', `${fix(MAT_BUILD_TIME[a], 2)} s`]],
    };
  }
  return null;
}

export function cardHtml(d) {
  if (!d) return '';
  const R = RARITY[d.rarity];
  const hasPower = d.power !== undefined;
  return `<div class="ic-head" style="--c:${R.color};--d:${R.dark}">
    <div class="ic-sub"><b style="color:${LABEL[d.rarity]}">${R.name}</b> | ${esc(d.kind)}</div>
    ${d.qty > 1 ? `<span class="ic-x">x${d.qty}</span>` : ''}
    <div class="ic-name">${esc(d.name.toUpperCase())}</div>
    <div class="ic-type"><i>${d.subIcon || ''}</i>${esc(d.sub)}</div>
  </div>
  ${d.stars ? `<div class="ic-power" style="--d:${R.dark}"><span class="bolt">${ICON.bolt}<b>${hasPower ? d.power : 0}</b></span><span class="ic-stars">${stars(d.stars - 1)}</span><span class="ic-lv">${d.level ? 'LV ' + d.level : ''}</span></div>` : ''}
  ${d.dps !== undefined ? `<div class="ic-dps"><i>${DPS_ICON}</i><span>DPS</span><b>${fix(d.dps)}</b></div>` : ''}
  <div class="ic-rows">${d.rows.map(([l, v]) => `<div><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}</div>
  ${d.desc ? `<div class="ic-desc">${esc(d.desc)}</div>` : ''}`;
}

export class InventoryUI {
  constructor(hud) {
    this.hud = hud;
    this.el = $('#inventory', hud.el);
    this.open = false;
    this.focus = 'pick';
    this.key = '';
    this.el.innerHTML = `
      <div class="inv-card" id="inv-card"></div><div class="inv-ghost"></div>
      <div class="inv-right">
        <div class="inv-top">
          <section class="inv-panel res"><h3>Resources:</h3><div class="inv-grid" id="inv-res"></div></section>
          <section class="inv-panel traps"><h3>Traps:</h3><div class="inv-grid" id="inv-traps"><div class="inv-tile empty" data-k="trap:0"></div></div></section>
        </div>
        <section class="inv-panel ammo"><h3>Ammo:</h3><div class="inv-grid" id="inv-ammo"></div></section>
        <section class="inv-panel eq"><h3>Equipment:</h3><div class="inv-grid" id="inv-eq"></div></section>
        <div class="inv-foot">
          <div class="inv-big" id="inv-big"></div>
          <div class="inv-acts">
            <button class="inv-btn" id="inv-sort"><kbd>C</kbd><span id="inv-sort-l">Sort: Type</span></button>
            <div class="inv-btns">
              <button class="inv-btn" id="inv-split"><kbd>Z</kbd>Split</button>
              <button class="inv-btn" id="inv-drop"><kbd>X</kbd>Drop</button>
            </div>
          </div>
        </div>
      </div>
      <div class="inv-bar">
        <span class="inv-hint">Drag to rearrange &middot; drag out to drop &middot; 1&ndash;5 move to slot</span>
        <button class="inv-btn" id="inv-back"><kbd>ESC</kbd>Back</button>
      </div>`;
    this.card = $('#inv-card', this.el);
    this.big = $('#inv-big', this.el);
    this.grids = { res: $('#inv-res', this.el), ammo: $('#inv-ammo', this.el), eq: $('#inv-eq', this.el) };
    const tileOf = (e) => { const t = e.target.closest && e.target.closest('.inv-tile'); return t && !t.classList.contains('empty') ? t : null; };
    this.el.addEventListener('mouseover', (e) => { if (this.grab) return; const t = tileOf(e); if (t) this.setFocus(t.dataset.k, true); });
    this.el.addEventListener('click', (e) => { if (performance.now() - (this.skipClick || 0) < 60) return; const t = tileOf(e); if (t) this.setFocus(t.dataset.k, false); });
    this.el.addEventListener('dblclick', (e) => { const t = tileOf(e); if (t) this.equip(t.dataset.k); });
    this.el.addEventListener('contextmenu', (e) => { e.preventDefault(); const t = tileOf(e); if (t) this.equip(t.dataset.k); });
    // ---- Ziehen mit Maus oder Finger: umsortieren, tauschen, stapeln, nach draußen ziehen = wegwerfen ----
    // (eigene Pointer-Events statt HTML5-Drag&Drop: das hing nach dem Lösen der Maussperre und ging am Handy gar nicht)
    this.sortMode = 0;
    this.dragging = null; this.grab = null;
    this.ghost = $('.inv-ghost', this.el);
    this.el.addEventListener('pointerdown', (e) => {
      const t = tileOf(e);
      if (!this.open || e.button !== 0 || this.grab || !t || t.dataset.k === 'pick') return;
      this.grab = { k: t.dataset.k, x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    window.addEventListener('pointermove', (e) => {
      const g = this.grab;
      if (!g || e.pointerId !== g.id) return;
      if (!this.dragging) {
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return;
        const t = this.tileEl(g.k); if (!t) { this.endDrag(); return; }
        this.dragging = g.k; this.focus = g.k; if (this.hud.m) this.applyFocus(this.hud.m);
        t.classList.add('dragging');
        const r = t.getBoundingClientRect();
        this.ghost.innerHTML = t.outerHTML; this.ghost.style.setProperty('--ts', r.width + 'px'); this.ghost.classList.add('on');
      }
      this.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%) scale(1.08)`;
      const over = this.dropTarget(e.clientX, e.clientY);
      this.el.querySelectorAll('.dragover').forEach((x) => { if (x !== over.tile) x.classList.remove('dragover'); });
      if (over.tile && g.k.startsWith('slot:')) over.tile.classList.add('dragover');
      this.ghost.classList.toggle('out', over.out);
    });
    const end = (e, cancel) => {
      const g = this.grab, m = this.hud.m;
      if (!g || e.pointerId !== g.id) return;
      const was = this.dragging, over = was && !cancel ? this.dropTarget(e.clientX, e.clientY) : null;
      this.endDrag();
      if (!over || !m || !this.open) return;
      this.skipClick = performance.now();
      if (over.out) { this.focus = was; this.drop(false); } else if (over.tile && was.startsWith('slot:')) this.moveTo(+was.split(':')[1], +over.tile.dataset.k.split(':')[1]);
    };
    window.addEventListener('pointerup', (e) => end(e, false));
    window.addEventListener('pointercancel', (e) => end(e, true));
    $('#inv-sort', this.el).onclick = () => this.sort();
    $('#inv-split', this.el).onclick = () => this.drop(true);
    $('#inv-drop', this.el).onclick = () => this.drop(false);
    $('#inv-back', this.el).onclick = () => this.close();
    window.addEventListener('keydown', (e) => {
      if (!this.open || e.repeat) return;
      if (e.code === 'KeyZ') this.drop(true);
      else if (e.code === 'KeyX') this.drop(false);
      else if (e.code === 'KeyC') this.sort();
      else if (this.focus.startsWith('slot:') && [1, 2, 3, 4, 5].some((n) => settings.keys['slot' + n] === e.code)) this.moveTo(+this.focus.split(':')[1], [1, 2, 3, 4, 5].findIndex((n) => settings.keys['slot' + n] === e.code));
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') this.equip(this.focus);
    });
  }

  tileEl(k) { return this.el.querySelector(`.inv-right .inv-tile[data-k="${k}"]`); }
  /** Was liegt unter dem Zeiger? tile = Ausrüstungs-Slot, out = außerhalb der Fenster (wegwerfen). */
  dropTarget(x, y) {
    const el = document.elementFromPoint(x, y), t = el && el.closest('.inv-right .inv-tile');
    return { tile: t && t.dataset.k.startsWith('slot:') ? t : null, out: !el || !el.closest('.inv-right, .inv-card, .inv-bar') };
  }
  moveTo(i, j) {
    const m = this.hud.m;
    if (m && m.moveSlot(i, j)) { SFX.sfxClick(); this.focus = 'slot:' + j; this.update(m, true); }
  }

  endDrag() {
    this.dragging = null; this.grab = null;
    this.ghost.classList.remove('on', 'out'); this.ghost.innerHTML = '';
    this.el.querySelectorAll('.dragging,.dragover').forEach((x) => x.classList.remove('dragging', 'dragover'));
    if (this.pendingRender && this.hud.m) { this.pendingRender = false; this.update(this.hud.m, true); }
  }

  /** Sort the backpack; every click sorts by the current mode, then advances to the next mode label. */
  sort() {
    const m = this.hud.m;
    if (!m || !this.open) return;
    const modes = ['type', 'rarity', 'name'], names = ['Type', 'Rarity', 'Name'];
    m.sortSlots(modes[this.sortMode]);
    SFX.sfxConfirm();
    this.sortMode = (this.sortMode + 1) % modes.length;
    $('#inv-sort-l', this.el).textContent = 'Sort: ' + names[this.sortMode];
    const s = m.inv.sel;
    this.focus = s >= 0 && m.inv.slots[s] ? 'slot:' + s : this.focus;
    this.update(m, true);
  }

  toggle() { if (this.open) this.close(); else this.show(); }

  show() {
    const m = this.hud.m;
    if (!m || this.open || !m.local || !m.local.alive || m.over || m.result || m.paused) return;
    m.invOpen = true;
    if (m.mapOpen) { m.mapOpen = false; this.hud.setMap(false); }
    if (m.wheel) { m.wheel = null; this.hud.emoteWheel(false); }
    m.aiming = false; // Nachladen / Heilen läuft weiter
    this.open = true;
    const s = m.inv.sel;
    this.focus = s >= 0 && m.inv.slots[s] ? 'slot:' + s : 'pick';
    unlock(); // free the mouse for the menu
    this.el.classList.add('on');
    this.update(m, true);
    SFX.sfxConfirm();
  }

  /** Close with sound and re-capture the mouse. */
  close() {
    if (!this.open) return;
    this.hide();
    tryLock();
    SFX.sfxClick();
  }

  /** Close silently without touching the pointer lock (match end, pause menu, death). */
  hide() {
    if (this.grab) this.endDrag();
    this.pendingRender = false;
    this.open = false;
    this.el.classList.remove('on');
    const m = this.hud.m;
    if (m) m.invOpen = false;
  }

  setFocus(k, hover) {
    if (k === this.focus) return;
    this.focus = k;
    if (hover) SFX.sfxHover(); else SFX.sfxClick();
    if (this.hud.m) this.applyFocus(this.hud.m);
  }

  equip(k) {
    const m = this.hud.m;
    if (!m || !this.open) return;
    const [t, a] = String(k).split(':');
    if (t === 'pick') m.selectSlot(-1);
    else if (t === 'slot' && m.inv.slots[+a]) m.selectSlot(+a);
    else return;
    this.update(m, true);
  }

  drop(half) {
    const m = this.hud.m;
    if (!m || !this.open) return;
    const label = m.dropFromInventory(this.focus, half);
    if (label) { SFX.sfxDrop(); this.update(m, true); } else SFX.sfxHover();
  }

  update(m, force) {
    if (!this.open) return;
    if (!m.local || !m.local.alive || m.over || m.result || m.paused) { this.hide(); return; }
    const inv = m.inv;
    const key = JSON.stringify([inv.slots.map((s) => s && [s.type, s.rarity, s.qty, s.mag]), inv.sel, m.buildMode, inv.ammo, inv.mats]);
    if (key === this.key && !force) return;
    if (this.dragging) { this.pendingRender = true; return; } // don't rebuild the DOM mid-drag
    this.key = key;
    this.renderTiles(m);
    this.applyFocus(m);
  }

  tile(k, o = {}) {
    const R = RARITY[o.rarity || 0];
    const cls = ['inv-tile', o.empty ? 'empty' : '', o.equipped ? 'equipped' : ''].filter(Boolean).join(' ');
    return `<div class="${cls}" data-k="${k}"${k !== 'pick' && !o.empty ? ' data-drag="1"' : ''} style="--c:${R.color};--d:${R.dark}">${o.img || ''}${o.stars ? `<span class="t-stars">${stars(o.stars - 1)}</span>` : ''}${o.slot ? `<span class="t-key">${o.slot}</span>` : ''}${o.count != null ? `<span class="cnt">${o.count}${o.mini ? `<i>${o.mini}</i>` : ''}</span>` : ''}</div>`;
  }

  renderTiles(m) {
    const inv = m.inv;
    let eq = this.tile('pick', { img: `<div class="pk">${ICON.pickaxeRed}</div>`, stars: 1, equipped: inv.sel === -1 && !m.buildMode });
    for (let i = 0; i < inv.slots.length; i++) {
      const s = inv.slots[i];
      if (!s) { eq += this.tile('slot:' + i, { empty: true, slot: i + 1 }); continue; }
      const img = `<img src="${this.hud.iconFor(s)}" alt="">`;
      if (s.kind === 'weapon') eq += this.tile('slot:' + i, { img, slot: i + 1, rarity: s.rarity, stars: s.rarity + 1, count: `${s.mag}<em>/${inv.ammo[WEAPONS[s.type].ammo]}</em>`, mini: AMMO_ICON[WEAPONS[s.type].ammo], equipped: inv.sel === i && !m.buildMode });
      else eq += this.tile('slot:' + i, { img, slot: i + 1, rarity: s.rarity, stars: s.rarity + 1, count: s.qty, equipped: inv.sel === i && !m.buildMode });
    }
    this.grids.eq.innerHTML = eq;
    const res = ['wood', 'stone', 'metal'].filter((t) => inv.mats[t] > 0).map((t) => this.tile('mat:' + t, { img: `<div class="mi">${MAT_ICON[t]}</div>`, count: inv.mats[t] })).join('');
    this.grids.res.innerHTML = res || '<div class="inv-none">No resources</div>';
    const am = Object.keys(inv.ammo).filter((t) => inv.ammo[t] > 0).map((t) => this.tile('ammo:' + t, { img: `<div class="mi">${AMMO_ICON[t]}</div>`, count: inv.ammo[t] })).join('');
    this.grids.ammo.innerHTML = am || '<div class="inv-none">No ammo</div>';
  }

  applyFocus(m) {
    let t = this.el.querySelector(`.inv-tile[data-k="${this.focus}"]:not(.empty)`);
    if (!t) { // focused entry is gone (dropped) → fall back to the equipped one
      const s = m.inv.sel;
      this.focus = s >= 0 && m.inv.slots[s] ? 'slot:' + s : 'pick';
      t = this.el.querySelector(`.inv-tile[data-k="${this.focus}"]`);
    }
    this.el.querySelectorAll('.inv-tile.focus').forEach((e) => e.classList.remove('focus'));
    if (t) t.classList.add('focus');
    this.card.innerHTML = cardHtml(describe(this.focus, m.inv));
    if (t) { this.big.setAttribute('style', t.getAttribute('style') || ''); this.big.innerHTML = t.innerHTML; this.big.className = 'inv-big'; } else this.big.innerHTML = '';
  }
}
