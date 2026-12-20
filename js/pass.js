// Battle Pass, Item Shop, Bucks und XP-Boosts.
// Alles gehört zum Profil (bei Konten im Browser gespeichert): bucks, own (Skins), emo (Tänze), wheel (Emote-Rad), pass, claimed.
import * as THREE from 'three';
import { Avatar, EMOTES } from './character.js';
import { SKINS } from './config.js';
import { ICON } from './icons.js';

import * as SFX from './audio.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- Werte zum Einstellen ---------- */
export const WIN_BUCKS = 50;     // Bucks pro Sieg
export const PASS_PRICE = 250;   // Preis des Battle Pass
export const MAX_LEVEL = 100;    // Level im Battle Pass
export const XP_PER_LEVEL = 100; // XP pro Level
const BOOST = 5;                 // jeder XP-Boost: +5 % XP, dauerhaft
const DANCE_PRICE = 50;
export const WHEEL_MAX = 8;
const START_EMOTES = ['dance', 'floss', 'wave', 'takel', 'clap', 'salute'];
const SHOP_DANCES = ['chicken', 'glide'];

export const RAR = [['Common', '#b1b9c4', '#5f6873'], ['Uncommon', '#5ee03a', '#1f7a1c'], ['Rare', '#38b6ff', '#0b55b8'], ['Epic', '#c45cff', '#5f1ba6'], ['Legendary', '#f5a43a', '#a3520d']];
const DANCE_RAR = { shuffle: 1, disco: 2, robot: 2, guitar: 3, lowkick: 2, ocean: 2, drum: 2, frost: 3, spin: 3, stomp: 3, chicken: 2, glide: 2 };

/* ---------- 100 Belohnungen ---------- */
const PASS_SKINS = { 1: 10, 10: 16, 20: 11, 30: 17, 40: 12, 50: 18, 60: 13, 70: 19, 80: 14, 90: 20, 100: 15 };
const PASS_DANCES = { 5: 'shuffle', 15: 'disco', 25: 'robot', 35: 'guitar', 45: 'lowkick', 55: 'ocean', 65: 'drum', 75: 'frost', 85: 'spin', 95: 'stomp' };
export const REWARDS = [null];
for (let l = 1; l <= MAX_LEVEL; l++) {
  REWARDS[l] = PASS_SKINS[l] != null ? { k: 'skin', id: PASS_SKINS[l] } : PASS_DANCES[l] ? { k: 'dance', id: PASS_DANCES[l] }
    : l % 5 === 2 ? { k: 'xp', n: BOOST } : { k: 'bucks', n: l % 5 === 4 ? 10 : 5 };
}

/* ---------- Profil ---------- */
export const freshWallet = () => ({ bucks: 0, own: [0, 1], emo: [...START_EMOTES], wheel: [...START_EMOTES], pass: false, claimed: 0 });
/** Fehlende oder kaputte Werte auffüllen (auch bei alten Konten von vor dem Battle Pass). */
export function fixProfile(p) {
  const f = freshWallet(), int = (v) => Math.max(0, Math.floor(+v || 0)), ids = new Set(EMOTES.map((e) => e.id));
  p.bucks = int(p.bucks); p.claimed = Math.min(MAX_LEVEL, int(p.claimed)); p.pass = !!p.pass;
  p.level = Math.max(1, int(p.level)); p.xp = int(p.xp); if (p.level >= MAX_LEVEL) { p.level = MAX_LEVEL; p.xp = 0; }
  p.own = [...new Set([...f.own, ...(Array.isArray(p.own) ? p.own : [])])].filter((i) => SKINS[i]);
  p.emo = [...new Set([...START_EMOTES, ...(Array.isArray(p.emo) ? p.emo : [])])].filter((i) => ids.has(i));
  p.wheel = [...new Set(Array.isArray(p.wheel) ? p.wheel : f.wheel)].filter((i) => p.emo.includes(i)).slice(0, WHEEL_MAX); if (!p.wheel.length) p.wheel = f.wheel;
  if (!p.own.includes(p.skin)) p.skin = 0;
  return p;
}
export const boostOf = (p) => { let n = 0; if (p.pass) for (let l = 1; l <= p.claimed; l++) if (REWARDS[l].k === 'xp') n += REWARDS[l].n; return n; };
/** XP gutschreiben (mit Boost). Gibt die wirklich erhaltenen XP zurück. */
export function giveXp(p, n) {
  const got = Math.round(n * (1 + boostOf(p) / 100)); p.xp += got;
  while (p.xp >= XP_PER_LEVEL && p.level < MAX_LEVEL) { p.xp -= XP_PER_LEVEL; p.level++; }
  if (p.level >= MAX_LEVEL) p.xp = 0;
  return got;
}
/** Alle erreichten, noch nicht abgeholten Belohnungen gutschreiben. */
function claim(p) {
  const out = []; if (!p.pass) return out;
  while (p.claimed < Math.min(MAX_LEVEL, p.level)) {
    const r = REWARDS[++p.claimed]; out.push(r);
    if (r.k === 'skin' && !p.own.includes(r.id)) p.own.push(r.id);
    if (r.k === 'dance' && !p.emo.includes(r.id)) { p.emo.push(r.id); if (p.wheel.length < WHEEL_MAX) p.wheel.push(r.id); }
    if (r.k === 'bucks') p.bucks += r.n;
  }
  return out;
}

/* ---------- Beschreibung eines Gegenstands ---------- */
const emoteName = (id) => EMOTES.find((e) => e.id === id)?.name || id;
export function info(it) {
  if (it.k === 'skin') { const s = SKINS[it.id]; return { name: s.name, type: 'Outfit', rar: s.rar, text: s.tag || 'Ready for anything the island throws at you.' }; }
  if (it.k === 'dance') return { name: emoteName(it.id), type: 'Emote', rar: DANCE_RAR[it.id] ?? 1, text: 'Show it off in the lobby and on the island.' };
  if (it.k === 'xp') return { name: `+${it.n}% XP`, type: 'XP Boost', rar: 1, text: `Earn ${it.n}% more XP from every match and mission, for good. Boosts add up.` };
  return { name: `${it.n} Bucks`, type: 'Currency', rar: 2, text: 'Spend them in the Item Shop.' };
}
const owned = (p, it) => (it.k === 'skin' ? p.own.includes(it.id) : it.k === 'dance' ? p.emo.includes(it.id) : false);

/* ---------- Vorschaubilder (nach und nach, damit nichts ruckelt) ---------- */
const pics = new Map(), queue = []; let shooter = null, working = false;
function makeShooter() {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x7080b0, 1.9));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.6); key.position.set(1.6, 3, 4); const rim = new THREE.DirectionalLight(0x9fd0ff, 2.4); rim.position.set(-3, 2.4, -2.5); sc.add(key, rim);
  return { r, sc, cam: new THREE.PerspectiveCamera(26, 1, 0.1, 30) };
}
// Schlüssel: b12 = Brustbild Skin 12, f12 = Figur bis zum Knie, e_robot = Tanzpose
function shoot(k) {
  const { r, sc, cam } = shooter, bust = k[0] === 'b', em = k[0] === 'e', w = bust ? 200 : 320, h = bust ? 240 : em ? 320 : 430, av = new Avatar(em ? 1 : +k.slice(1));
  r.setSize(w, h, false); cam.aspect = w / h; av.setWeapon(null); av.root.rotation.y = Math.PI + (bust ? 0 : 0.28); sc.add(av.root);
  if (em) { const id = k.slice(2), T = { shuffle: 0.23, disco: 0.2, robot: 0.4, guitar: 1.1, lowkick: 0.23, ocean: 1.3, drum: 0.26, frost: 0.2, spin: 1.3, stomp: 0.5, chicken: 0.25, glide: 0.5 }[id] ?? 0.4; av.playEmote(id); const st = { speed: 0, phase: 'ground', pitch: 0, unarmed: true, idle: true }; av.emoteT = T; for (let i = 0; i < 30; i++) { av.emoteT = T - 0.02; av.update(0.02, st); } cam.position.set(0, 1.05, 5.1); cam.lookAt(0, 0.98, 0); }
  else { for (let i = 0; i < 12; i++) av.update(0.05, { speed: 0, phase: 'ground', pitch: 0, unarmed: true, idle: true }); if (bust) { cam.position.set(0, 1.5, 3.1); cam.lookAt(0, 1.42, 0); } else { cam.position.set(0, 1.25, 4.15); cam.lookAt(0, 1.12, 0); } }
  cam.updateProjectionMatrix(); r.render(sc, cam); sc.remove(av.root); return r.domElement.toDataURL('image/png');
}
function work() {
  const k = queue.shift();
  if (!k) { working = false; if (shooter) { shooter.r.dispose(); shooter.r.forceContextLoss(); shooter = null; } return; }
  if (!window.app?.match) { // im Match keine Bilder rechnen
    try { shooter ||= makeShooter(); pics.set(k, shoot(k)); } catch (e) { console.warn('Vorschaubild', k, e.message); pics.set(k, ''); }
    $$(`img[data-th="${k}"]`).forEach((i) => { if (pics.get(k)) { i.src = pics.get(k); i.classList.add('in'); } });
  } else { queue.unshift(k); setTimeout(work, 3000); return; }
  setTimeout(work, 16);
}
/** Vorschaubild sofort berechnen (auch im Match, z. B. fuer die Team-Anzeige); Ergebnis wird zwischengespeichert. */
export function picNow(k) {
  if (pics.has(k) && pics.get(k)) return pics.get(k);
  let own = false;
  try { if (!shooter) { shooter = makeShooter(); own = true; } const u = shoot(k); pics.set(k, u); return u; }
  catch (e) { console.warn('Vorschaubild', k, e.message); return ''; }
  finally { if (own && shooter) { shooter.r.dispose(); shooter.r.forceContextLoss(); shooter = null; } }
}
export function pic(k, first) {
  if (pics.has(k)) return `<img data-th="${k}" class="in" src="${pics.get(k)}" alt="">`;
  if (!queue.includes(k)) first ? queue.unshift(k) : queue.push(k);
  if (!working) { working = true; setTimeout(work, 60); }
  return `<img data-th="${k}" alt="">`;
}
const art = (it, big) => (it.k === 'skin' ? pic((big ? 'f' : 'b') + it.id) : it.k === 'dance' ? pic('e_' + it.id) : it.k === 'xp' ? `<span class="xpi"><b>+${it.n}%</b><i>XP</i></span>` : `<span class="bki">${ICON.bucks}<b>${it.n}</b></span>`);

/* ---------- 3D-Bühne: blauer Hintergrund, Figur oder Gegenstand in der Mitte ---------- */
class Stage {
  constructor(L) {
    this.L = L; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(24, innerWidth / innerHeight, 0.1, 60); this.spin = 0; this.item = null;
    this.scene.add(new THREE.HemisphereLight(0xe4f1ff, 0x3a5fc0, 1.7));
    const key = new THREE.DirectionalLight(0xfff2e0, 2.7); key.position.set(2.2, 3.4, 4); const rimA = new THREE.DirectionalLight(0x9ed8ff, 3); rimA.position.set(-3.5, 2.5, -3); const rimB = new THREE.DirectionalLight(0x6fa8ff, 1.8); rimB.position.set(3.5, 1.5, -3); this.scene.add(key, rimA, rimB);
    this.hold = new THREE.Group(); this.scene.add(this.hold); this.word = ''; this.bg = document.createElement('canvas'); this.bg.width = 1600; this.bg.height = 900; this.bgT = new THREE.CanvasTexture(this.bg); this.bgT.colorSpace = THREE.SRGBColorSpace; this.scene.background = this.bgT; this.scene.backgroundIntensity = 0.95;
    // weicher Schatten unter den Füßen
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 4, 64, 64, 64); q.addColorStop(0, 'rgba(0,10,60,.6)'); q.addColorStop(1, 'rgba(0,10,60,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128);
    this.sh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false })); this.sh.rotation.x = -Math.PI / 2; this.sh.position.y = 0.004; this.scene.add(this.sh);
  }
  paint(word) {
    if (word === this.word) return; this.word = word; const g = this.bg.getContext('2d'), W = 1600, H = 900, q = g.createRadialGradient(W * 0.5, H * 0.42, 60, W * 0.5, H * 0.5, W * 0.62); q.addColorStop(0, '#2fa2f7'); q.addColorStop(0.45, '#1672e4'); q.addColorStop(1, '#0a3fb4'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = 0.06; g.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * 220 - 160, H); g.lineTo(i * 220 + 130, 0); g.lineTo(i * 220 + 190, 0); g.lineTo(i * 220 - 60, H); g.fill(); } g.restore();
    g.font = 'italic 800 200px "Noto Sans", sans-serif'; g.textAlign = 'center'; const tw = g.measureText(word).width, k = Math.min(1.3, 1380 / tw); g.save(); g.translate(W / 2, 330); g.scale(k, 1.25); g.fillStyle = 'rgba(10,60,190,.30)'; g.fillText(word, 0, 0); g.restore(); this.bgT.needsUpdate = true;
  }
  show(it) {
    const key = it.k + (it.id ?? it.n) + (it.k === 'dance' ? ':' + this.L.profile.skin : ''); if (this.key === key) return; this.key = key; this.item = it; this.hold.clear(); this.av = null; this.spin = 0; this.vel = 0;
    if (it.k === 'skin' || it.k === 'dance') { const a = this.av = new Avatar(it.k === 'skin' ? it.id : this.L.profile.skin); a.setWeapon(null); if (it.k === 'dance') a.playEmote(it.id); this.hold.add(a.root); }
    else this.hold.add(it.k === 'xp' ? this.xpModel(it) : this.coins(it));
    this.sh.visible = !!this.av;
  }
  face(txt, bg, fg, size) { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 256, 256); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 800 ${size}px "Noto Sans", sans-serif`; txt.split('\n').forEach((l, i, a) => g.fillText(l, 124, 134 + (i - (a.length - 1) / 2) * size * 0.95)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  coin() {
    if (!this._coin) { const gold = new THREE.MeshStandardMaterial({ color: 0xf2b21e, metalness: 0.35, roughness: 0.32, emissive: 0x6a3c00, emissiveIntensity: 0.35 }), f = new THREE.MeshStandardMaterial({ map: this.face('B', '#ffd24a', '#a85c00', 190), metalness: 0.2, roughness: 0.35 }); const g = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 48).rotateX(Math.PI / 2), gold), ring = new THREE.TorusGeometry(0.285, 0.026, 12, 48); g.add(body); for (const s of [-1, 1]) { const r = new THREE.Mesh(ring, gold); r.position.z = s * 0.032; const p = new THREE.Mesh(new THREE.CircleGeometry(0.265, 40), f); p.position.z = s * 0.033; if (s < 0) p.rotation.y = Math.PI; g.add(r, p); } this._coin = g; }
    return this._coin.clone();
  }
  coins(it) { const g = new THREE.Group(), n = it.n >= 10 ? 3 : 1; for (let i = 0; i < n; i++) { const c = this.coin(); c.position.set(n > 1 ? (i - 1) * 0.42 : 0, 1.18 + (n > 1 && i === 1 ? 0.12 : 0), n > 1 && i !== 1 ? -0.14 : 0); c.rotation.y = n > 1 ? (1 - i) * -0.3 : 0; if (n === 1) c.scale.setScalar(1.35); g.add(c); } return g; }
  xpModel(it) {
    const s = new THREE.Shape(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.44, Math.sin(a) * 0.48); }
    const g = new THREE.Group(), m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3 }), new THREE.MeshStandardMaterial({ color: 0x4fc21c, roughness: 0.35, metalness: 0.2, emissive: 0x1a5a00, emissiveIntensity: 0.4 })); m.position.z = -0.05;
    const f = new THREE.ShapeGeometry(s), uv = f.attributes.uv, p = f.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 1.0 + 0.5, p.getY(i) / 1.0 + 0.5); g.add(m);
    for (const k of [1, -1]) { const q = new THREE.Mesh(f, new THREE.MeshStandardMaterial({ map: this.face(`+${it.n}%\nXP`, '#8bea3e', '#0d3d08', 78), roughness: 0.5 })); q.scale.setScalar(0.9); q.position.z = k * 0.09; if (k < 0) q.rotation.y = Math.PI; g.add(q); } g.position.y = 1.18; return g;
  }
  render(dt, t) {
    this.cam.aspect = innerWidth / innerHeight; const narrow = Math.max(1, 1.5 / this.cam.aspect), dance = this.item?.k === 'dance', free = this.L.el.classList.contains('bp-free'), far = this.av ? (free ? 5.4 : dance ? 6.1 : 4.9) : 4.6, y = this.av ? (free ? 0.95 : dance ? 0.78 : 1.09) : 1.02;
    this.cam.position.set(0, y + 0.12, far * narrow); this.cam.lookAt(0, y, 0); this.cam.updateProjectionMatrix();
    if (!this.drag) { this.spin += (this.vel || 0) * dt; this.vel = (this.vel || 0) * Math.exp(-3 * dt); }
    if (this.av) { this.av.root.rotation.y = Math.PI + 0.22 + this.spin; this.av.update(dt, { speed: 0, phase: 'ground', pitch: 0, unarmed: true, idle: true }); this.hold.position.y = 0; this.hold.rotation.y = 0; }
    else { this.hold.rotation.y = Math.sin(t * 0.8) * 0.55 + this.spin; this.hold.position.y = Math.sin(t * 1.6) * 0.04; }
    this.L.app.render(this.scene, this.cam);
  }
}
export function stage(L) {
  if (L.stage3d) return L.stage3d; const S = L.stage3d = new Stage(L);
  // Ziehen mit der Maus oder dem Finger dreht die Figur
  L.el.addEventListener('pointerdown', (e) => { if (L.page3d && !e.target.closest('button, .bp-track, .sh-card, .modal')) { S.drag = e.clientX; } });
  addEventListener('pointermove', (e) => { if (S.drag == null || S.drag === false) return; const d = (e.clientX - S.drag) * 0.011; S.spin += d; S.vel = d * 30; S.drag = e.clientX; });
  addEventListener('pointerup', () => { S.drag = false; }); S.drag = false; return S;
}

/* ---------- gemeinsame Teile der Oberfläche ---------- */
const infoBox = (it, btns, note = '') => { const f = info(it), R = RAR[f.rar]; return `<div class="pi-tag" style="--rc:${R[1]};--rd:${R[2]}"><span>${R[0]} <i>|</i> ${f.type}</span></div><h3>${f.name}</h3><p>${f.text}</p>${note ? `<small>${note}</small>` : ''}<div class="pi-btns">${btns}</div>`; };
const price = (n) => `${ICON.bucks}<b>${n}</b>`;
function dance(L, it) { SFX.stopEmoteMusic(); if (it?.k === 'dance') SFX.sfxEmote(it.id); }
/** Seite verlassen: Musik aus, Bühne weg. */
export function leavePage(L) { if (L.page3d) SFX.stopEmoteMusic(); L.page3d = false; L.el.classList.remove('fullpage', 'bp-free', 'shop'); if (L._shopT) { clearInterval(L._shopT); L._shopT = 0; } if (L.avatar) L.avatar.root.visible = true; }
const guestNote = (L) => (L.user ? '' : 'You are playing as a guest. Log in so your Bucks and items are saved.');

/** Nachfragen, bezahlen, gutschreiben. */
function buy(L, cost, what, done) {
  const p = L.profile;
  if (p.bucks < cost) { SFX.sfxDry(); const miss = cost - p.bucks, w = Math.ceil(miss / WIN_BUCKS); L.modal(`<h3>NOT ENOUGH BUCKS</h3><p><b>${what}</b> costs ${cost} Bucks. You have ${p.bucks}.</p><p>You need ${miss} more. That is ${w} ${w === 1 ? 'win' : 'wins'} at ${WIN_BUCKS} Bucks each.</p><button class="mbtn" data-close>OK</button>`); return; }
  const m = L.modal(`<h3>CONFIRM PURCHASE</h3><p>Buy <b>${what}</b> for <b>${cost} Bucks</b>?</p><p class="small">You have ${p.bucks} Bucks, ${p.bucks - cost} left afterwards. ${guestNote(L)}</p><button class="mbtn" id="pi-yes">BUY</button><button class="mbtn" data-close>CANCEL</button>`);
  $('#pi-yes', m).onclick = () => { m.classList.remove('on'); if (p.bucks < cost) return; p.bucks -= cost; done(); L.save(); L.refreshProfile(); SFX.sfxConfirm(); };
}
/** Fenster mit neuen Belohnungen. */
export function showRewards(L, list, title = 'REWARDS UNLOCKED') {
  if (!list.length) return; const big = list.filter((r) => r.k === 'skin' || r.k === 'dance'), b = list.reduce((s, r) => s + (r.k === 'bucks' ? r.n : 0), 0), x = list.reduce((s, r) => s + (r.k === 'xp' ? r.n : 0), 0), all = [...big]; if (x) all.push({ k: 'xp', n: x }); if (b) all.push({ k: 'bucks', n: b });
  L.modal(`<h3>${title}</h3><div class="rw-grid">${all.map((r) => { const f = info(r); return `<div class="rw" style="--rc:${RAR[f.rar][1]};--rd:${RAR[f.rar][2]}">${art(r)}<b>${f.name}</b></div>`; }).join('')}</div><button class="mbtn" data-close>NICE!</button>`); SFX.sfxConfirm();
}
/** Nach einem Match oder Kauf: erreichte Belohnungen abholen. */
export function claimAll(L, title) { const got = claim(L.profile); if (got.length) { L.save(); L.refreshProfile(); showRewards(L, got, title); } return got; }
/** Bilder für das Emote-Rad schon in der Lobby rechnen. */
export const warmWheel = (p) => p.wheel.forEach((id) => { if (!START_EMOTES.includes(id)) pic('e_' + id); });
export const passDot = (p) => !p.pass && p.bucks >= PASS_PRICE;

/* ---------- Battle Pass ---------- */
export function passPage(L, el) {
  const p = L.profile, S = stage(L); L.page3d = true; L.el.classList.add('fullpage'); L._bpSel ||= Math.min(MAX_LEVEL, p.pass ? Math.max(1, p.level) : MAX_LEVEL); let sel = L._bpSel; S.paint('BATTLE PASS');
  const card = (l) => { const r = REWARDS[l], f = info(r), got = p.pass && l <= p.claimed; return `<button class="bp-c${got ? ' got' : ''}${p.level >= l ? ' rch' : ''}${r.k === 'skin' ? ' big' : ''}" data-l="${l}" style="--rc:${RAR[f.rar][1]};--rd:${RAR[f.rar][2]}" title="${f.name}">${art(r)}${r.k === 'skin' && SKINS[r.id].base != null ? '<em>+STYLE</em>' : ''}${got ? '<u>&#10004;</u>' : p.pass ? '' : `<s>${ICON.lock}</s>`}</button>`; };
  el.innerHTML = `<div class="bpp"><div class="bp-l"><h4>Chapter 1</h4><h2>Season 1</h2><div class="bp-lv">Level <b>${p.level}</b> / ${MAX_LEVEL}</div><div class="bp-bar"><i style="width:${p.level >= MAX_LEVEL ? 100 : p.xp / XP_PER_LEVEL * 100}%"></i></div><div class="bp-xp">${p.level >= MAX_LEVEL ? 'Max level reached' : `${p.xp} / ${XP_PER_LEVEL} XP`}<span>Boost <b>+${boostOf(p)}%</b></span></div>${p.pass ? '<div class="bp-own">&#10004; Battle Pass active</div>' : `<button class="bp-buy" id="bp-buy"><span>Get Battle Pass</span><em>${price(PASS_PRICE)}</em></button><div class="bp-hint">${p.bucks >= PASS_PRICE ? 'You have enough Bucks!' : `${p.bucks} / ${PASS_PRICE} Bucks · ${WIN_BUCKS} per win`}</div>`}</div>
    <div class="pi" id="bp-info"></div><button class="pi-back" id="bp-back">Back</button>
    <div class="bp-track"><button class="bp-ar l" data-d="-1" aria-label="Back">&#9664;</button><div class="bp-sc" id="bp-sc"><div class="bp-row">${REWARDS.slice(1).map((r, i) => `<div class="bp-i">${card(i + 1)}<span class="bp-n${p.level > i ? ' on' : ''}">${i + 1}</span></div>`).join('')}</div></div><button class="bp-ar r" data-d="1" aria-label="Next">&#9654;</button></div></div>`;
  const sc = $('#bp-sc', el), box = $('#bp-info', el);
  const pick = (l, smooth = true) => {
    sel = L._bpSel = Math.max(1, Math.min(MAX_LEVEL, l)); const r = REWARDS[sel], got = p.pass && sel <= p.claimed, worn = r.k === 'skin' && p.skin === r.id;
    $$('.bp-c', el).forEach((c) => c.classList.toggle('on', +c.dataset.l === sel)); const c = $(`.bp-c[data-l="${sel}"]`, el).parentNode; sc.scrollTo({ left: c.offsetLeft + c.offsetWidth / 2 - sc.clientWidth / 2, behavior: smooth ? 'smooth' : 'instant' });
    box.innerHTML = `<div class="pi-no">${sel} of ${MAX_LEVEL}</div>` + infoBox(r, `<button class="pi-a" id="pi-view">View Reward</button>${got && r.k === 'skin' ? `<button class="pi-b" id="pi-eq"${worn ? ' disabled' : ''}>${worn ? 'Equipped' : 'Equip'}</button>` : ''}`, got ? 'Unlocked' : p.pass ? `Unlocks at level ${sel}` : `Battle Pass · Level ${sel}`);
    $('#pi-view', box).onclick = () => { SFX.sfxClick(); L.el.classList.add('bp-free'); }; const eq = $('#pi-eq', box); if (eq) eq.onclick = () => { SFX.sfxConfirm(); L.setSkin(r.id); pick(sel); };
    S.show(r); dance(L, r);
  };
  L._bpPick = (d) => { SFX.sfxHover(); pick(sel + d); };
  sc.onclick = (e) => { const c = e.target.closest('.bp-c'); if (c) { SFX.sfxClick(); pick(+c.dataset.l); } };
  sc.addEventListener('wheel', (e) => { e.preventDefault(); sc.scrollLeft += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 1.2; }, { passive: false });
  $$('.bp-ar', el).forEach((b) => b.onclick = () => { SFX.sfxClick(); sc.scrollBy({ left: +b.dataset.d * sc.clientWidth * 0.8, behavior: 'smooth' }); });
  $('#bp-back', el).onclick = () => { SFX.sfxClick(); L.el.classList.remove('bp-free'); };
  const b = $('#bp-buy', el); if (b) b.onclick = () => { SFX.sfxClick(); buy(L, PASS_PRICE, 'Battle Pass', () => { p.pass = true; const got = claim(p); L._bpSel = p.level; passPage(L, el); showRewards(L, got, 'BATTLE PASS UNLOCKED'); }); };
  el.classList.add('on'); pick(sel, false); keys(L);
}

/* ---------- Item Shop ---------- */
const DAY = 864e5, dayNo = () => Math.floor(Date.now() / DAY);
/** Täglich neu gemischt (Wechsel um 0 Uhr UTC, bei allen gleich): 3 große Outfits, 5 weitere, 1 Tanz. */
export function shopToday(day = dayNo()) {
  const ids = SKINS.map((s, i) => i).filter((i) => SKINS[i].from === 'shop'); let s = (day * 2654435761) >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const it = ids.map((id) => ({ k: 'skin', id, price: SKINS[id].price })); return { featured: it.slice(0, 3), daily: [...it.slice(3, 8), { k: 'dance', id: SHOP_DANCES[day % SHOP_DANCES.length], price: DANCE_PRICE }] };
}
export function shopPage(L, el, view) {
  const p = L.profile; L.el.classList.add('fullpage', 'shop'); if (L._shopT) clearInterval(L._shopT); L._shopT = 0;
  if (view) { // Einzelansicht in 3D
    const S = stage(L); L.page3d = true; S.paint('ITEM SHOP'); const have = owned(p, view), worn = view.k === 'skin' && p.skin === view.id;
    el.innerHTML = `<div class="bpp"><div class="pi">${infoBox(view, have ? (view.k === 'skin' ? `<button class="pi-b" id="pi-eq"${worn ? ' disabled' : ''}>${worn ? 'Equipped' : 'Equip'}</button>` : '') + '<button class="pi-a" id="pi-x">Back to Shop</button>' : `<button class="pi-b" id="pi-buy">${price(view.price)}<span>Purchase</span></button><button class="pi-a" id="pi-x">Back to Shop</button>`, have ? 'Owned' : '')}</div></div>`;
    const back = L._shopBack = () => { SFX.sfxClick(); SFX.stopEmoteMusic(); L.page3d = false; L._shopBack = null; shopPage(L, el); }; $('#pi-x', el).onclick = back;
    const e = $('#pi-eq', el); if (e) e.onclick = () => { SFX.sfxConfirm(); L.setSkin(view.id); shopPage(L, el, view); };
    const b = $('#pi-buy', el); if (b) b.onclick = () => { SFX.sfxClick(); buy(L, view.price, info(view).name, () => { if (view.k === 'skin') p.own.push(view.id); else { p.emo.push(view.id); if (p.wheel.length < WHEEL_MAX) p.wheel.push(view.id); } shopPage(L, el, view); }); };
    el.classList.add('on'); S.show(view); dance(L, view); keys(L); return;
  }
  L.page3d = false; L._shopBack = null; L.avatar.root.visible = false; const today = dayNo(), T = shopToday(today);
  const card = (it, big) => { const f = info(it), have = owned(p, it); return `<button class="sh-card${big ? ' big' : ''}${have ? ' have' : ''}" data-k="${it.k}" data-id="${it.id}" style="--rc:${RAR[f.rar][1]};--rd:${RAR[f.rar][2]}"><span class="sh-art">${art(it, big || it.k === 'skin')}</span><span class="sh-t"><b>${f.name}</b><small>${have ? '&#10004; Owned' : price(it.price)}</small></span></button>`; };
  const clock = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="13.5" r="8"/><path d="M12 9v4.5l3 2M9.5 2.5h5M12 2.5v3"/></svg>', head = (t) => `<div class="sh-h"><b>${t}</b><span>${clock}<i class="sh-cd"></i></span></div>`;
  el.innerHTML = `<div class="shop-page"><div class="sh-cols"><section class="sh-f">${head('Featured Items')}<div>${T.featured.map((i) => card(i, true)).join('')}</div></section><section class="sh-d">${head('Daily Items')}<div>${T.daily.map((i) => card(i)).join('')}</div></section></div><div class="sh-note"><b>Note:</b> These items are cosmetic only and grant no competitive advantage. Every win earns you ${WIN_BUCKS} Bucks. ${guestNote(L)}</div></div>`;
  const tick = () => { if (dayNo() !== today) { shopPage(L, el); return; } const s = Math.ceil((DAY - (Date.now() % DAY)) / 1000), z = (n) => String(n).padStart(2, '0'), t = `${Math.floor(s / 3600)}:${z(Math.floor(s / 60) % 60)}:${z(s % 60)}`; $$('.sh-cd', el).forEach((e) => { e.textContent = t; }); };
  L._shopT = setInterval(tick, 1000); tick();
  $$('.sh-card', el).forEach((c) => c.onclick = () => { SFX.sfxClick(); const all = [...T.featured, ...T.daily], it = all.find((i) => i.k === c.dataset.k && String(i.id) === c.dataset.id); shopPage(L, el, it); });
  el.classList.add('on');
}
function keys(L) {
  if (L._passKeys) return; L._passKeys = true;
  window.addEventListener('keydown', (e) => {
    if (!L.el.classList.contains('on') || !L.el.classList.contains('fullpage') || L.app.match || L.app.settingsUI?.open || e.target.tagName === 'INPUT' || $('#lb-modal.on', L.el)) return;
    const pass = !L.el.classList.contains('shop');
    if (e.key === 'Escape') { if (L.el.classList.contains('bp-free')) L.el.classList.remove('bp-free'); else if (L._shopBack) L._shopBack(); else L.tab('LOBBY'); }
    else if (pass && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); L._bpPick?.(e.key === 'ArrowRight' ? 1 : -1); }
  });
}

/* ---------- Emote-Rad in der Lobby zusammenstellen ---------- */
export function emoteModal(L) {
  const p = L.profile, m = L.modal(`<h3>EMOTES</h3><p>Click a name to preview it. The button puts it on your wheel (up to ${WHEEL_MAX}).</p><div class="em-list"></div><p class="small">In game: hold <kbd>B</kbd> and flick the mouse.</p><button class="mbtn" data-close>CLOSE</button>`), list = $('.em-list', m);
  const draw = () => { list.innerHTML = p.emo.map((id) => { const i = p.wheel.indexOf(id); return `<div class="em${i >= 0 ? ' on' : ''}"><button data-p="${id}">${emoteName(id)}</button><button data-w="${id}">${i >= 0 ? 'Slot ' + (i + 1) : '+ Add'}</button></div>`; }).join(''); };
  list.onclick = (e) => { const a = e.target.dataset.p, w = e.target.dataset.w; if (a) { SFX.sfxClick(); L.avatar.stopEmote(); L.avatar.playEmote(a); } if (w) { const i = p.wheel.indexOf(w); if (i >= 0) { if (p.wheel.length > 1) p.wheel.splice(i, 1); } else if (p.wheel.length < WHEEL_MAX) p.wheel.push(w); else { SFX.sfxDry(); return; } SFX.sfxClick(); L.save(); draw(); } };
  draw();
}

/* ---------- Aussehen ---------- */
const CSS = `
#lobby.on.fullpage .lb-left, #lobby.on.fullpage .lb-name, #lobby.on.fullpage .plus-slot, #lobby.on.fullpage .lb-mode, #lobby.on.fullpage .lb-region, #lobby.on.fullpage .lb-mate { display: none !important; }
#lobby.on.fullpage .panel { inset: 0; padding: 0; border: 0; background: none; overflow: hidden; pointer-events: none; clip-path: none; z-index: 2; }
#lobby.on.fullpage .lb-top, #lobby.on.fullpage .lb-bottom { z-index: 5; } #lobby.fullpage .modal { z-index: 40; }
#lobby.on.fullpage { background: none; } #lobby .panel button { font-family: var(--font); cursor: pointer; }
#lobby .cur.fx-vb b { font-variant-numeric: tabular-nums; }
#lobby .tab[data-tab="BATTLE PASS"].buyable::after { content: "!"; position: absolute; top: -1.6vh; right: -.6vh; padding: 0 .6vh; background: #fff700; color: #000; font: 800 1.9vh/2.4vh var(--font); }
.bpp { position: absolute; inset: 0; color: #fff; font-family: var(--font); }
.bpp button { border: 0; color: inherit; }
.bp-l { position: absolute; left: 3.2vw; top: 21vh; width: 25vw; pointer-events: auto; text-transform: uppercase; }
.bp-l h4 { margin: 0; font: 800 3vh/1 var(--font); color: #8fd8ff; } .bp-l h2 { margin: .3vh 0 1.6vh; font: 800 6.6vh/1 var(--font); letter-spacing: -.1vh; }
.bp-lv { font: 800 2.5vh/1 var(--font); color: #8fd8ff; } .bp-lv b { color: #fff; font-size: 3.4vh; }
.bp-bar { height: 1.5vh; margin: 1.1vh 0 .8vh; background: #0a2a7e; } .bp-bar i { display: block; height: 100%; background: linear-gradient(#c5f25a, #74c02a); }
.bp-xp { display: flex; justify-content: space-between; font: 800 1.75vh/1.2 var(--font); color: #d6ebff; } .bp-xp b { color: #b4f04a; }
.bpp .bp-buy { display: flex; align-items: center; justify-content: space-between; width: 100%; height: 6.6vh; margin-top: 2.6vh; padding: 0 1.1vw; background: #fff700; color: #0a1650; font: 800 min(2.3vh, 1.45vw)/1 var(--font); text-transform: uppercase; transition: filter .08s, transform .08s; }
.bpp .bp-buy:hover, .pi-b:hover:not(:disabled) { filter: brightness(1.06); transform: scale(1.02); } .bp-buy em { display: flex; align-items: center; gap: .6vh; font-style: normal; } .bp-buy svg { width: 3vh; height: 3vh; }
.bp-hint { margin-top: 1vh; font: 700 1.7vh/1.3 var(--font); text-transform: none; color: #d6ebff; } .bp-own { display: inline-block; margin-top: 2.4vh; padding: 1.1vh 1.6vh; background: rgba(8,40,130,.7); color: #b4f04a; font: 800 1.9vh/1 var(--font); }
.pi { position: absolute; right: 3.2vw; top: 17vh; width: 25vw; pointer-events: auto; text-align: right; text-transform: uppercase; }
.pi-no { display: inline-block; margin-bottom: 1.6vh; padding: .5vh 1.2vh; border-radius: .6vh; background: rgba(5,30,110,.6); font: 800 1.7vh/1.2 var(--font); text-transform: none; }
.pi-tag span { display: inline-block; padding: .7vh 1.6vh .7vh 2.4vh; background: linear-gradient(90deg, var(--rd), var(--rc)); font: italic 800 1.9vh/1.1 var(--font); clip-path: polygon(1.2vh 0, 100% 0, 100% 100%, 0 100%); text-shadow: 0 1px 3px rgba(0,0,30,.5); } .pi-tag i { opacity: .55; font-style: normal; }
.pi h3 { margin: .9vh 0 .6vh; font: 800 min(5vh, 3.1vw)/1.02 var(--font); letter-spacing: -.05vh; text-shadow: 0 .4vh 0 rgba(0,20,100,.25); }
.pi p { margin: 0; font: italic 600 2vh/1.35 var(--font); text-transform: none; color: #e2f0ff; } .pi small { display: block; margin-top: 1vh; font: 800 1.75vh/1.2 var(--font); color: #ffe94a; text-transform: none; }
.pi-btns { display: grid; gap: 1vh; margin-top: 2.4vh; } .pi-btns button { display: flex; align-items: center; justify-content: center; gap: .9vh; height: 5.8vh; font: 800 min(2.2vh, 1.4vw)/1 var(--font); text-transform: uppercase; transition: filter .08s, transform .08s; } .pi-btns svg { width: 3vh; height: 3vh; }
.bpp .pi-a { background: rgba(34,160,255,.85); box-shadow: inset 0 0 0 .25vh #6fd0ff; color: #fff; } .bpp .pi-a:hover { background: #4fb8ff; } .bpp .pi-b { background: #fff700; color: #0a1650; } .pi-b:disabled { background: #9fb4d8; cursor: default; }
.bpp .pi-back { display: none; position: absolute; left: 50%; bottom: 9vh; transform: translateX(-50%); width: 22vh; height: 5.6vh; background: #fff700; color: #0a1650; font: 800 2.2vh/1 var(--font); text-transform: uppercase; pointer-events: auto; }
.bp-free .bp-l, .bp-free .pi, .bp-free .bp-track { display: none; } .bp-free .bpp .pi-back { display: block; }
.bp-track { position: absolute; left: 0; right: 0; bottom: 7vh; height: 21.5vh; pointer-events: auto; }
.bp-sc { position: absolute; inset: 0 3.4vw; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; } .bp-sc::-webkit-scrollbar { display: none; }
.bp-row { position: relative; display: flex; align-items: flex-end; gap: .75vw; width: max-content; height: 100%; padding: 0 .6vw; }
.bp-i { position: relative; flex: none; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; } .bp-i::after { content: ""; position: absolute; left: -.4vw; right: -.4vw; bottom: 1.2vh; height: .5vh; background: #0a3aa8; } .bp-i:has(.bp-n.on)::after { background: #ffe94a; }
.bp-n { position: relative; z-index: 1; min-width: 3.2vh; margin-top: .9vh; padding: .2vh .6vh; background: #0a3aa8; text-align: center; font: 800 1.75vh/2.3vh var(--font); color: #bfe0ff; } .bp-n.on { background: #ffe94a; color: #0a1650; }
.bpp .bp-c { position: relative; width: 11.4vh; height: 11.4vh; padding: 0; overflow: hidden; background: linear-gradient(180deg, var(--rc), var(--rd)); box-shadow: inset 0 0 0 .35vh color-mix(in srgb, var(--rc) 75%, #fff); transition: transform .1s; } .bpp .bp-c.big { width: 12.4vh; height: 14.2vh; }
.bp-c:hover { transform: translateY(-.6vh); } .bpp .bp-c.on { box-shadow: inset 0 0 0 .5vh #fff; transform: translateY(-1vh) scale(1.06); z-index: 2; }
.bp-c img { position: absolute; left: 0; bottom: 0; width: 100%; height: 100%; object-fit: cover; object-position: center top; pointer-events: none; } img[data-th] { opacity: 0; transition: opacity .2s; } img[data-th].in { opacity: 1; }
.bp-c s { position: absolute; left: .6vh; top: .6vh; width: 2.5vh; height: 2.5vh; text-decoration: none; color: #fff; filter: drop-shadow(0 1px 2px rgba(0,0,40,.7)); } .bp-c s svg { width: 100%; height: 100%; } .bp-c u { position: absolute; right: .5vh; top: .5vh; width: 2.8vh; height: 2.8vh; display: grid; place-items: center; background: #2fb52a; text-decoration: none; font: 800 1.8vh/1 var(--font); }
.bp-c em { position: absolute; left: 0; right: 0; bottom: 0; padding: .3vh 0; background: rgba(8,20,90,.75); font: italic 800 1.4vh/1.3 var(--font); color: #ffe94a; }
.xpi { display: flex; flex-direction: column; align-items: center; justify-content: center; position: absolute; inset: 14%; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); background: linear-gradient(#b8f55a, #4da81a); color: #0c3406; text-transform: uppercase; } .xpi b { font: italic 800 2.5vh/1 var(--font); } .xpi i { font: italic 800 2.1vh/1 var(--font); }
.bki { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; } .bki svg { width: 58%; height: 58%; filter: drop-shadow(0 .4vh .5vh rgba(0,20,80,.4)); } .bki b { font: 800 2.3vh/1 var(--font); text-shadow: 0 2px 3px rgba(0,10,60,.5); }
.bpp .bp-ar { position: absolute; top: 3vh; bottom: 4.4vh; width: 2.8vw; background: rgba(8,50,160,.75); font-size: 2.6vh; } .bp-ar:hover { background: #2f8dff; } .bp-ar.l { left: 0; } .bp-ar.r { right: 0; }
.shop-page { position: absolute; inset: 10vh 0 6vh; display: flex; flex-direction: column; justify-content: center; gap: 1.6vh; color: #fff; pointer-events: auto; background: linear-gradient(180deg, rgba(4,8,40,.12), rgba(4,8,40,.5)); overflow-y: auto; }
.sh-cols { display: flex; justify-content: center; gap: 2.4vw; padding: 0 2vw; } .sh-f, .sh-d { --h: min(56vh, 28.4vw); } .sh-h { display: flex; align-items: center; justify-content: space-between; height: 4vh; margin-bottom: 1.6vh; background: rgba(74,110,160,.85); font: 800 2.3vh/4vh var(--font); text-transform: uppercase; }
.sh-h b { height: 100%; padding: 0 3vh 0 1.4vh; background: rgba(120,155,200,.9); clip-path: polygon(0 0, calc(100% - 1.8vh) 0, 100% 100%, 0 100%); } .sh-h span { display: flex; align-items: center; gap: .7vh; padding-right: 1.2vh; font-size: 2vh; } .sh-h svg { width: 2.6vh; height: 2.6vh; } .sh-h i { font-style: normal; font-variant-numeric: tabular-nums; }
.sh-f > div:last-child { display: grid; grid-template-columns: repeat(3, calc(var(--h) * .6)); gap: 1.1vw; } .sh-d > div:last-child { display: grid; grid-template-columns: repeat(3, calc(var(--h) * .43)); gap: 1.6vh .7vw; }
.sh-card { position: relative; display: flex; flex-direction: column; height: calc((var(--h) - 1.6vh) / 2); padding: 0; border: 0; overflow: hidden; background: radial-gradient(circle at 50% 38%, color-mix(in srgb, var(--rc) 80%, #fff), var(--rd) 95%); box-shadow: 0 0 0 .25vh var(--rc); color: #fff; transition: transform .1s, box-shadow .1s; } .sh-card.big { height: var(--h); }
.sh-card:hover, .sh-card:focus-visible { transform: scale(1.025); box-shadow: 0 0 0 .5vh #ffd24a; outline: 0; z-index: 1; } .sh-art { position: relative; flex: 1; min-height: 0; overflow: hidden; } .sh-art img { position: absolute; left: 0; top: 2%; width: 100%; height: 100%; object-fit: cover; object-position: center top; }
.sh-t { position: relative; flex: none; background: #15161b; border-top: .5vh solid var(--rc); } .sh-t b { display: block; padding: .8vh .4vh .3vh; overflow: hidden; font: italic 800 min(2vh, 1.25vw)/1.2 var(--font); text-transform: uppercase; white-space: nowrap; text-overflow: ellipsis; } .big .sh-t b { padding-top: 1.1vh; font-size: min(2.5vh, 1.5vw); }
.sh-t small { display: flex; align-items: center; justify-content: flex-end; gap: .5vh; height: 2.9vh; padding: 0 .8vh; background: #0b0c10; font: 800 1.75vh/1 var(--font); } .sh-card .sh-t small b { padding: 0; overflow: visible; font: 800 1.75vh/1 var(--font); } .sh-card.big .sh-t small b { font-size: 2.1vh; } .sh-t small svg { width: 2.2vh; height: 2.2vh; } .have .sh-t small { color: #8bea3e; } .sh-note { padding: 0 2vw; text-align: center; font: 600 1.85vh/1.4 var(--font); text-shadow: 0 1px 4px rgba(0,0,30,.9); }
.rw-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 8px; margin-bottom: 16px; max-height: 50vh; overflow: auto; } .rw { position: relative; height: 130px; overflow: hidden; background: linear-gradient(180deg, var(--rc), var(--rd)); } .rw img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center top; } .rw .xpi { inset: 10px 16px 34px; } .rw .bki { bottom: 26px; } .rw .bki b { display: none; } .rw > b { position: absolute; left: 0; right: 0; bottom: 0; padding: 4px 2px; background: rgba(5,12,60,.8); text-align: center; font: 800 12px/1.2 var(--font); text-transform: uppercase; }
.em-list { display: grid; gap: 3px; max-height: 44vh; margin-bottom: 14px; overflow: auto; } .em { display: flex; gap: 3px; } .em button { height: 36px; border: 0; background: #0a1858; color: #fff; font: 800 14px/1 var(--font); text-transform: uppercase; cursor: pointer; } .em button:first-child { flex: 1; padding: 0 14px; text-align: left; } .em button:last-child { width: 92px; color: #9fd6ff; } .em.on button:last-child { background: #27e1ff; color: #04103c; } .em button:first-child:hover { background: #fff; color: #0a1650; }
#victory .bk-win, #death .bk-win { position: absolute; left: 50%; top: 39%; display: flex; align-items: center; gap: 12px; transform: translateX(-50%); padding: 8px 22px; background: rgba(8,20,80,.82); font: italic 800 26px/1.2 var(--font); color: #ffe94a; } .bk-win svg { width: 34px; height: 34px; }
@media (max-width: 900px), (max-aspect-ratio: 1/1) { .shop-page { justify-content: flex-start; } .sh-cols { flex-direction: column; align-items: center; } .bp-l { top: 12vh; width: 40vw; } .pi { width: 40vw; top: 12vh; } }
`;
const st = document.createElement('style'); st.id = 'pass-skin'; st.textContent = CSS; document.head.appendChild(st);
