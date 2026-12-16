// FORTRUSH · Freunde-System
// Eigenständiges Modul: Klick auf ein "+" in der Lobby (oder auf "Win More With Friends" / den Freunde-Zähler)
// öffnet das Social-Panel. Freundesliste wird pro Account im Browser gespeichert (localStorage).
// Anwesenheit, Anfragen und Einladungen laufen serverlos über einen eigenen Trystero-Raum (WebRTC).
// Einbinden: in js/main.js ganz oben `import './friends.js';` (Styles sind eingebettet, keine weitere Datei nötig)
import { APP_ID, SKINS } from './config.js';
import * as SFX from './audio.js';

const LS = 'fortrush.friends.';
const TRYSTERO = 'https://esm.sh/trystero@0.21.8/nostr';
const CSS = `
/* ---------- FORTRUSH · Freunde-System (Social-Panel) ---------- */
#fr-panel {
  --fr-rail: #0a2a8c;
  --fr-rail-on: #1f6bff;
  --fr-bg: #0a1d62;
  --fr-bar: #061246;
  --fr-row: #0d2672;
  --fr-cyan: #5fd0ff;
  position: fixed; top: 0; right: 0; bottom: 0; z-index: 40;
  width: min(430px, 100vw); display: flex;
  font-family: var(--font); color: #fff; text-shadow: none;
  transform: translateX(104%); transition: transform .22s cubic-bezier(.2,.8,.2,1);
  box-shadow: -10px 0 40px rgba(0,0,20,.55); pointer-events: auto;
  border-top: 2px solid #2a7dff;
}
#fr-panel.on { transform: none; }

/* linke Icon-Leiste */
.fr-rail { width: 62px; flex: none; display: flex; flex-direction: column; align-items: center; background: linear-gradient(#0c2f9e, #071d68); padding: 8px 0 10px; }
.fr-me { position: relative; width: 38px; height: 38px; margin: 2px 0 12px; }
.fr-av { position: relative; flex: none; width: 38px; height: 38px; border-radius: 50%; overflow: hidden; border: 2px solid rgba(255,255,255,.9); background: #2a92e0; }
.fr-av::before { content: ""; position: absolute; inset: 0; background: linear-gradient(var(--c1, #3a8ae0) 0 52%, var(--c2, #1c4e9a) 52% 100%); }
.fr-av::after { content: ""; position: absolute; left: 50%; top: 18%; width: 38%; height: 38%; transform: translateX(-50%); border-radius: 50%; background: rgba(255,230,205,.95); box-shadow: 0 0 0 1px rgba(0,0,0,.15); }
.fr-dot { position: absolute; right: -2px; bottom: -2px; width: 12px; height: 12px; border-radius: 50%; border: 2px solid #071d68; background: #46d65a; }
.fr-dot.away { background: #f2c230; } .fr-dot.off { background: #7a8aae; } .fr-dot.match { background: #ff7a3a; }
.fr-rbtn { position: relative; width: 62px; height: 52px; display: flex; align-items: center; justify-content: center; color: #bcd2ff; background: none; border: 0; cursor: pointer; }
.fr-rbtn svg { width: 26px; height: 26px; fill: currentColor; }
.fr-rbtn:hover { color: #fff; background: rgba(255,255,255,.08); }
.fr-rbtn.on { color: #fff; background: var(--fr-rail-on); }
.fr-rbtn .n { position: absolute; right: 8px; bottom: 8px; min-width: 16px; padding: 0 4px; font: 800 11px/16px var(--font); background: #ff3a4a; color: #fff; border-radius: 8px; text-align: center; }
.fr-rbtn .n:empty, .fr-rbtn .n[data-n="0"] { display: none; }
.fr-grow { flex: 1; }
.fr-rbtn.exit { color: #ff6a78; }

/* Hauptbereich */
.fr-main { flex: 1; min-width: 0; display: flex; flex-direction: column; background: var(--fr-bg); }
.fr-head { flex: none; height: 70px; display: flex; align-items: center; padding: 0 18px; background: linear-gradient(100deg, #0d36c4 0%, #0a2a96 60%, #0a2278 100%); position: relative; overflow: hidden; }
.fr-head::after { content: ""; position: absolute; right: -30px; top: -20px; width: 150px; height: 120px; background: rgba(255,255,255,.07); transform: skew(-18deg); }
.fr-head h2 { font: italic 800 31px/1 var(--font); letter-spacing: .5px; text-transform: uppercase; text-shadow: 0 2px 0 rgba(0,0,40,.4); }
.fr-bar { flex: none; height: 30px; display: flex; align-items: center; justify-content: space-between; padding: 0 0 0 12px; background: var(--fr-bar); font: 800 12.5px var(--font); letter-spacing: .4px; text-transform: uppercase; }
.fr-bar .cnt { display: flex; align-items: center; gap: 6px; height: 100%; padding: 0 12px; background: #0c2a86; }
.fr-bar .cnt .k { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: #fff; color: #0a2a86; font: 800 11px var(--font); }
.fr-body { flex: 1; overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; scrollbar-color: #e8eefc #07174f; }
.fr-body::-webkit-scrollbar { width: 9px; } .fr-body::-webkit-scrollbar-track { background: #07174f; } .fr-body::-webkit-scrollbar-thumb { background: #e8eefc; border-radius: 2px; }

/* Leerer Zustand */
.fr-empty { padding: 26px 30px 22px; text-align: center; }
.fr-empty svg { width: 120px; height: 100px; fill: #6cc4ff; margin-bottom: 10px; }
.fr-empty p { font: 700 15px/1.35 var(--font); color: #e8f0ff; margin: 0 auto 16px; max-width: 280px; }
.fr-cta { display: block; width: 100%; padding: 11px 8px; border: 0; border-radius: 22px; font: 800 14px var(--font); letter-spacing: .4px; text-transform: uppercase; color: #fff; cursor: pointer; background: linear-gradient(#2a86ff, #1a5fe0); box-shadow: 0 2px 0 rgba(0,0,40,.35); }
.fr-cta:hover { filter: brightness(1.12); }

/* Abschnitte */
.fr-sec > .h { display: flex; align-items: center; justify-content: space-between; height: 30px; padding: 0 12px; background: var(--fr-bar); font: 800 12.5px var(--font); letter-spacing: .3px; text-transform: uppercase; cursor: pointer; border-top: 2px solid #0a1d62; }
.fr-sec > .h:hover { background: #0a1c64; }
.fr-sec > .h .r { display: flex; align-items: center; gap: 4px; font-weight: 700; }
.fr-sec > .h .r svg { width: 14px; height: 14px; fill: #fff; }
.fr-sec > .h .chev { width: 10px; height: 10px; transition: transform .15s; }
.fr-sec.shut > .h .chev { transform: rotate(-90deg); }
.fr-sec.shut > .list { display: none; }

/* Zeilen */
.fr-row { position: relative; display: flex; align-items: center; gap: 12px; padding: 9px 12px; background: var(--fr-row); border-top: 1px solid rgba(0,0,0,.18); cursor: pointer; }
.fr-row:hover { background: #123088; }
.fr-row .av { position: relative; flex: none; }
.fr-row .av .fr-av { width: 40px; height: 40px; border-color: rgba(255,255,255,.75); }
.fr-row .av .fr-dot { width: 13px; height: 13px; border-color: #0d2672; }
.fr-row.blocked .fr-av { filter: grayscale(1) brightness(.8); }
.fr-row.blocked .fr-av::after { background: rgba(190,200,225,.8); }
.fr-row .t { min-width: 0; flex: 1; }
.fr-row .nm { display: block; font: 700 14.5px/1.2 var(--font); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fr-row .st { display: block; margin-top: 2px; font: 600 12px/1.2 var(--font); color: var(--fr-cyan); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fr-row .st.off { color: #8da0cf; } .fr-row .st.away { color: #f2c230; } .fr-row .st.match { color: #ff9a5a; } .fr-row .st.here { color: #7aff6a; }
.fr-row .lv { flex: none; font: 800 11px var(--font); color: #cfe0ff; background: rgba(0,0,0,.28); padding: 2px 6px; border-radius: 3px; }
.fr-acts { display: none; flex-wrap: wrap; gap: 5px; padding: 0 12px 10px 64px; background: var(--fr-row); }
.fr-acts.on { display: flex; }
.fr-chip { padding: 4px 10px; border: 0; font: 700 11.5px var(--font); color: #fff; background: #07174f; cursor: pointer; transform: skew(-8deg); }
.fr-chip > * { display: inline-block; transform: skew(8deg); }
.fr-chip:hover { background: #1b4bc8; }
.fr-chip.ok { background: #1f9a48; } .fr-chip.ok:hover { background: #28b85a; }
.fr-chip.bad:hover { background: #c4283a; }
.fr-chip[disabled] { opacity: .4; pointer-events: none; }
.fr-inline { display: flex; gap: 6px; flex: none; }
.fr-inline .fr-chip { padding: 6px 12px; }

/* Freund hinzufügen */
.fr-add { padding: 16px 14px 8px; }
.fr-add label { display: block; font: 800 12px var(--font); letter-spacing: .4px; text-transform: uppercase; color: #bcd2ff; margin-bottom: 6px; }
.fr-add .line { display: flex; gap: 8px; }
.fr-add input { flex: 1; min-width: 0; padding: 10px 12px; font: 600 15px var(--font); color: #fff; background: #07174f; border: 1.5px solid #2e5bd0; outline: none; user-select: text; -webkit-user-select: text; }
.fr-add input:focus { border-color: #5fa0ff; }
.fr-add .fr-cta { width: auto; padding: 0 18px; flex: none; border-radius: 3px; }
.fr-msg { min-height: 18px; margin: 8px 0 4px; font: 600 12.5px var(--font); color: #8fe0ff; }
.fr-msg.err { color: #ff8a96; }
.fr-hint { padding: 8px 14px 14px; font: 500 11.5px/1.45 var(--font); color: #9fb4e6; }
.fr-note { padding: 10px 14px; font: 600 12.5px/1.4 var(--font); color: #ffd36a; background: rgba(0,0,0,.25); }

/* Toasts */
#fr-toasts { position: fixed; top: 74px; right: 14px; z-index: 60; display: flex; flex-direction: column; gap: 8px; width: min(330px, 92vw); pointer-events: none; }
.fr-toast { pointer-events: auto; display: flex; align-items: center; gap: 10px; padding: 10px 12px; background: linear-gradient(#123a9c, #0a2270); border-left: 4px solid #5fd0ff; box-shadow: 0 8px 24px rgba(0,0,20,.55); font: 600 13px/1.3 var(--font); animation: fr-in .22s ease-out; }
.fr-toast b { color: #fff; } .fr-toast .t { flex: 1; min-width: 0; color: #dbe8ff; }
.fr-toast.out { opacity: 0; transform: translateX(30px); transition: .25s; }
@keyframes fr-in { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: none; } }

/* Hinweis-Punkt am Plus in der Lobby */
.plus-slot.fr-ping::after, .cur.fr-ping::after { content: ""; position: absolute; right: -5px; top: -5px; width: 11px; height: 11px; border-radius: 50%; background: #ff3a4a; border: 2px solid #fff; }
.cur { position: relative; }

#lobby:not(.on) ~ #fr-panel { display: none; }
@media (max-width: 560px) { #fr-panel { width: 100vw; } }
`;
const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom', 'wss://relay.nostr.band', 'wss://offchain.pub'];
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:global.stun.twilio.com:3478' }];
const PRES_MS = 4000, STALE_MS = 11000;

const ICONS = {
  friends: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.6"/><circle cx="17" cy="9" r="2.8"/><path d="M2 20c0-3.9 3.1-6.6 7-6.6s7 2.7 7 6.6zM15.5 14c3.4 0 6.5 2 6.5 5.5h-4.2c0-2-.8-3.7-2.3-5.5z"/></svg>',
  add: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.8"/><path d="M1.5 20c0-4 3.3-6.6 7.5-6.6s7.5 2.6 7.5 6.6z"/><path d="M19 6v3h-3v2h3v3h2v-3h3V9h-3V6z"/></svg>',
  req: '<svg viewBox="0 0 24 24"><circle cx="10" cy="7.5" r="3.8"/><path d="M2.5 20c0-4 3.3-6.6 7.5-6.6 1.2 0 2.3.2 3.3.6V20z"/><path d="M17 12a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm-.8 2h1.6v2.6l1.8 1-.8 1.3-2.6-1.5z"/></svg>',
  exit: '<svg viewBox="0 0 24 24"><path d="M10 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-8v-2h8V6h-8zM9 7l-5 5 5 5v-3.5h6v-3H9z"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 10 10"><path d="M1 3l4 4 4-4z" fill="#fff"/></svg>',
};

const $ = (s, r = document) => r.querySelector(s);
const h = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const cl = (n, a, b) => Math.max(a, Math.min(b, n));
const hex = (n) => '#' + ((n >>> 0) & 0xffffff).toString(16).padStart(6, '0');
const key = (n) => String(n || '').trim().toLowerCase().slice(0, 16);
const clean = (n) => String(n || '').replace(/[^\w\- .]/g, '').trim().slice(0, 16);
const app = () => window.app;
const lobby = () => window.app?.lobby;
const click = () => { try { SFX.sfxClick?.(); } catch (e) { /* ignore */ } };

const S = {
  owner: null, friends: {}, blocked: {}, inbox: {}, outbox: {},
  open: false, view: 'friends', shut: { blocked: true }, expanded: null, confirm: null,
  room: null, send: {}, peers: new Map(), net: 'idle', msg: '', msgErr: false, addBuilt: false, lastReq: new Map(),
};
let panel, body, bar, rail, toasts;

/* ---------- Persistenz ---------- */
function ownerId() { try { return localStorage.getItem('fortrush.session') || 'guest'; } catch (e) { return 'guest'; } }
function load(force) {
  const o = ownerId();
  if (!force && o === S.owner) return;
  S.owner = o;
  let d = {};
  try { d = JSON.parse(localStorage.getItem(LS + o)) || {}; } catch (e) { /* ignore */ }
  for (const f of ['friends', 'blocked', 'inbox', 'outbox']) S[f] = d[f] && typeof d[f] === 'object' ? d[f] : {};
  S.expanded = null; S.addBuilt = false;
}
function save() {
  try { localStorage.setItem(LS + S.owner, JSON.stringify({ friends: S.friends, blocked: S.blocked, inbox: S.inbox, outbox: S.outbox })); } catch (e) { /* ignore */ }
}
const meName = () => lobby()?.profile?.name || 'Player';
const meKey = () => key(meName());
const myCode = () => lobby()?.code || '';

/* ---------- Präsenz-Daten ---------- */
function live(k) {
  const now = performance.now(); let best = null;
  for (const r of S.peers.values()) if (r.k === k && now - r.seen < STALE_MS && (!best || r.seen > best.seen)) best = r;
  return best;
}
function idsOf(k) { return [...S.peers].filter(([, r]) => r.k === k).map(([id]) => id); }
function sendTo(action, data, k) { const ids = idsOf(k); if (!ids.length || !S.send[action]) return false; try { S.send[action](data, ids); } catch (e) { return false; } return true; }
function status(k) {
  const p = live(k);
  if (!p) return { cls: 'off', dot: 'off', txt: 'Offline', grp: 'offline' };
  if (p.st === 'away') return { cls: 'away', dot: 'away', txt: 'Away', grp: 'away' };
  if (p.st === 'match') return { cls: 'match', dot: 'match', txt: 'In Match', grp: 'online' };
  if (myCode() && p.c === myCode()) return { cls: 'here', dot: '', txt: 'In your lobby', grp: 'online' };
  return { cls: '', dot: '', txt: 'Online – Lobby', grp: 'online' };
}
function parsePres(d) {
  if (!d || typeof d !== 'object') return null;
  const n = clean(d.n), k = key(n); if (!k) return null;
  return { k, n, s: cl((+d.s || 0) | 0, 0, SKINS.length - 1), l: cl((+d.l || 1) | 0, 1, 999), st: ['lobby', 'match', 'away'].includes(d.st) ? d.st : 'lobby', c: String(d.c || '').replace(/\s+/g, '').toLowerCase().slice(0, 20), seen: performance.now() };
}
function sendPres(to) {
  const L = lobby(); if (!L || !S.send.pres) return;
  const d = { n: meName(), s: L.profile.skin | 0, l: L.profile.level | 0, st: app().match ? 'match' : document.hidden ? 'away' : 'lobby', c: myCode() };
  try { to ? S.send.pres(d, to) : S.send.pres(d); } catch (e) { /* ignore */ }
}

/* ---------- Netzwerk ---------- */
async function startNet() {
  if (S.room || S.net === 'starting') return;
  S.net = 'starting';
  try {
    const t = await Promise.race([import(TRYSTERO), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))]);
    const room = t.joinRoom({ appId: APP_ID + '-social', relayUrls: RELAYS, relayRedundancy: RELAYS.length, rtcConfig: { iceServers: ICE } }, 'social');
    const mk = (n, fn) => { const [snd, get] = room.makeAction(n); S.send[n] = snd; get((d, p) => { try { fn(d, p); } catch (e) { console.warn('friends', n, e); } }); };
    mk('pres', onPres); mk('frq', onReq); mk('fra', onAccept); mk('frd', onDrop); mk('inv', onInvite);
    room.onPeerJoin((p) => sendPres(p));
    room.onPeerLeave((p) => { S.peers.delete(p); render(); });
    S.room = room; S.net = 'on';
    sendPres();
    addEventListener('pagehide', () => { try { room.leave(); } catch (e) { /* ignore */ } });
  } catch (e) {
    console.warn('Friends: network unavailable', e);
    S.net = 'off'; S.room = null;
    setTimeout(() => { S.net = 'idle'; startNet(); }, 30000);
  }
  render();
}

function onPres(d, peer) {
  const r = parsePres(d); if (!r || r.k === meKey()) return;
  S.peers.set(peer, r);
  const f = S.friends[r.k];
  if (f && (f.n !== r.n || f.s !== r.s || f.l !== r.l)) { f.n = r.n; f.s = r.s; f.l = r.l; save(); }
  if (S.outbox[r.k] && !S.blocked[r.k]) pushReq(peer, r.k);
  render();
}
function pushReq(peer, k) {
  const now = performance.now(); if (now - (S.lastReq.get(peer) || 0) < 6000) return;
  S.lastReq.set(peer, now);
  try { S.send.frq?.({ n: meName() }, peer); } catch (e) { /* ignore */ }
}
function who(d, peer) {
  const k = key(clean(d?.n)); if (!k || k === meKey()) return null;
  const r = S.peers.get(peer); if (r && r.k !== k) return null; // Absender passt nicht zur Präsenz
  return { k, n: clean(d.n), s: r?.s || 0, l: r?.l || 1 };
}
function onReq(d, peer) {
  const w = who(d, peer); if (!w || S.blocked[w.k]) return;
  load();
  if (S.friends[w.k]) { sendTo('fra', { n: meName() }, w.k); return; }
  if (S.outbox[w.k]) { addFriend(w); delete S.outbox[w.k]; save(); sendTo('fra', { n: meName() }, w.k); toast(w.n, 'is now your friend.'); render(); return; }
  if (S.inbox[w.k]) return;
  S.inbox[w.k] = { n: w.n, s: w.s, l: w.l, t: Date.now() }; save();
  toast(w.n, 'sent you a friend request.', [{ label: 'ACCEPT', cls: 'ok', fn: () => accept(w.k) }, { label: 'LATER', fn: () => { openPanel('req'); } }]);
  render();
}
function onAccept(d, peer) {
  const w = who(d, peer); if (!w || S.blocked[w.k]) return;
  if (!S.outbox[w.k] && !S.friends[w.k]) return; // nur Antworten auf eigene Anfragen
  const was = !!S.friends[w.k];
  addFriend(w); delete S.outbox[w.k]; delete S.inbox[w.k]; save();
  if (!was) { toast(w.n, 'accepted your friend request.'); SFX.sfxConfirm?.(); }
  render();
}
function onDrop(d, peer) {
  const w = who(d, peer); if (!w) return;
  const was = !!S.friends[w.k];
  delete S.friends[w.k]; delete S.outbox[w.k]; delete S.inbox[w.k]; save();
  if (was) toast(w.n, 'removed you from their friends.');
  render();
}
function onInvite(d, peer) {
  const w = who(d, peer); if (!w || S.blocked[w.k] || !S.friends[w.k]) return;
  const c = String(d.c || '').replace(/\s+/g, '').toLowerCase().slice(0, 20); if (!c) return;
  if (app().match) return;
  toast(w.n, 'invited you to their lobby.', [{ label: 'JOIN', cls: 'ok', fn: () => applyCode(c) }, { label: '✕' }], 14000);
}

/* ---------- Aktionen ---------- */
function addFriend(w) { S.friends[w.k] = { n: w.n, s: w.s || 0, l: w.l || 1, t: Date.now() }; }
function applyCode(c) {
  const L = lobby(); if (!L) return;
  if (L.queued) L.cancelQueue();
  L.code = c; L.connect(); render();
}
function sendRequest(raw) {
  const n = clean(raw), k = key(n);
  const fail = (m) => { S.msg = m; S.msgErr = true; render(); };
  if (!k) return fail('Enter a player name.');
  if (k === meKey()) return fail("That's you!");
  if (S.friends[k]) return fail(`${S.friends[k].n} is already your friend.`);
  if (S.blocked[k]) return fail('Unblock this player first.');
  if (S.outbox[k]) return fail('Request already pending.');
  if (S.inbox[k]) { const nn = S.inbox[k].n; accept(k); S.msg = `You are now friends with ${nn}.`; S.msgErr = false; render(); return; }
  const p = live(k);
  S.outbox[k] = { n: p?.n || n, t: Date.now() }; save();
  if (p) idsOf(k).forEach((id) => pushReq(id, k));
  S.msg = p ? `Request sent to ${p.n}.` : `Request saved – it is delivered when ${n} is online.`; S.msgErr = false;
  click(); render();
}
function accept(k) {
  const f = S.inbox[k]; if (!f) return;
  addFriend({ k, ...f }); delete S.inbox[k]; save();
  sendTo('fra', { n: meName() }, k); SFX.sfxConfirm?.(); render();
}
function decline(k) { delete S.inbox[k]; save(); sendTo('frd', { n: meName() }, k); click(); render(); }
function cancelOut(k) { delete S.outbox[k]; save(); click(); render(); }
function removeFriend(k) { delete S.friends[k]; save(); sendTo('frd', { n: meName() }, k); S.expanded = null; S.confirm = null; click(); render(); }
function block(k) {
  const n = S.friends[k]?.n || S.inbox[k]?.n || S.outbox[k]?.n || k;
  S.blocked[k] = { n, s: S.friends[k]?.s || 0 };
  delete S.friends[k]; delete S.inbox[k]; delete S.outbox[k]; save();
  sendTo('frd', { n: meName() }, k); S.expanded = null; S.confirm = null; click(); render();
}
function unblock(k) { delete S.blocked[k]; save(); click(); render(); }
function invite(k) {
  const L = lobby(); if (!L) return;
  if (!myCode()) applyCode('p' + Math.random().toString(36).slice(2, 7));
  L.partners = [...L.partners.filter((x) => x !== k), k].slice(-4); // in Team-Modi zusammen ins Team
  const ok = sendTo('inv', { n: meName(), c: myCode() }, k);
  toast(S.friends[k]?.n || k, ok ? 'was invited to your lobby.' : 'could not be reached.'); click();
}

/* ---------- Toasts ---------- */
function toast(name, text, btns = [], ms = 7000) {
  if (!toasts) return;
  const t = h('div', 'fr-toast'), m = h('div', 't'); m.append(h('b', '', name), ' ' + text);
  t.append(m);
  const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 260); };
  if (btns.length) { const b = h('div', 'fr-inline'); for (const x of btns) { const c = h('button', 'fr-chip ' + (x.cls || ''), ''); c.append(h('span', '', x.label)); c.onclick = () => { click(); x.fn?.(); kill(); }; b.append(c); } t.append(b); }
  toasts.append(t); while (toasts.children.length > 4) toasts.firstChild.remove();
  setTimeout(kill, ms);
}

/* ---------- UI ---------- */
function mkAvatar(skin, dot) {
  const a = h('div', 'av'), f = h('div', 'fr-av'), sk = SKINS[skin] || SKINS[0];
  f.style.setProperty('--c1', hex(sk.top)); f.style.setProperty('--c2', hex(sk.accent));
  a.append(f); if (dot != null) a.append(h('i', 'fr-dot ' + dot));
  return a;
}
function chip(label, fn, cls = '') { const c = h('button', 'fr-chip ' + cls); c.append(h('span', '', label)); c.onclick = (e) => { e.stopPropagation(); fn(); }; return c; }
function row(k, rec, st, kind) {
  const w = h('div'), r = h('div', 'fr-row' + (kind === 'blocked' ? ' blocked' : ''));
  r.append(mkAvatar(rec.s, kind === 'blocked' ? 'off' : st.dot));
  const t = h('div', 't'); t.append(h('span', 'nm', rec.n));
  t.append(h('span', 'st ' + (kind === 'blocked' ? 'off' : st.cls), kind === 'blocked' ? 'Blocked' : st.txt)); r.append(t);
  if (kind === 'friend' && st.grp !== 'offline' && live(k)) r.append(h('span', 'lv', 'LVL ' + live(k).l));
  w.append(r);
  const acts = h('div', 'fr-acts' + (S.expanded === k ? ' on' : ''));
  if (kind === 'blocked') acts.append(chip('UNBLOCK', () => unblock(k)));
  else {
    const p = live(k), inMatch = app().match;
    if (p && p.st === 'lobby' && !inMatch) {
      acts.append(chip('INVITE', () => invite(k), 'ok'));
      if (p.c && p.c !== myCode()) acts.append(chip('JOIN LOBBY', () => applyCode(p.c)));
    }
    acts.append(chip(S.confirm === k + ':rm' ? 'SURE?' : 'REMOVE', () => { if (S.confirm === k + ':rm') removeFriend(k); else { S.confirm = k + ':rm'; render(); } }, 'bad'));
    acts.append(chip(S.confirm === k + ':bl' ? 'SURE?' : 'BLOCK', () => { if (S.confirm === k + ':bl') block(k); else { S.confirm = k + ':bl'; render(); } }, 'bad'));
  }
  w.append(acts);
  r.onclick = () => { click(); S.expanded = S.expanded === k ? null : k; S.confirm = null; render(); };
  return w;
}
function section(id, title, items) {
  const s = h('div', 'fr-sec' + (S.shut[id] ? ' shut' : '')), hd = h('div', 'h'), l = h('div', 'list');
  hd.append(h('span', '', title));
  const rg = h('span', 'r'); rg.innerHTML = ICONS.friends; rg.append(String(items.length)); rg.insertAdjacentHTML('beforeend', ICONS.chev); hd.append(rg);
  hd.onclick = () => { S.shut[id] = !S.shut[id]; click(); render(); };
  items.forEach((x) => l.append(x)); s.append(hd, l);
  return s;
}

function build() {
  const st = h('style'); st.id = 'fr-style'; st.textContent = CSS; document.head.append(st);
  panel = h('div'); panel.id = 'fr-panel';
  panel.innerHTML = `<div class="fr-rail"><div class="fr-me"><div class="fr-av" id="fr-meav"></div><i class="fr-dot"></i></div>
    <button class="fr-rbtn" data-v="friends" title="Friends">${ICONS.friends}</button>
    <button class="fr-rbtn" data-v="add" title="Add Friend">${ICONS.add}</button>
    <button class="fr-rbtn" data-v="req" title="Requests">${ICONS.req}<span class="n" id="fr-badge" data-n="0"></span></button>
    <div class="fr-grow"></div><button class="fr-rbtn exit" data-x title="Close">${ICONS.exit}</button></div>
    <div class="fr-main"><div class="fr-head"><h2>SOCIAL</h2></div><div class="fr-bar"><span id="fr-bt"></span><span class="cnt"><i class="k">A</i><b id="fr-bc">0</b></span></div><div class="fr-body" id="fr-body"></div></div>`;
  document.body.append(panel);
  toasts = h('div'); toasts.id = 'fr-toasts'; document.body.append(toasts);
  body = $('#fr-body', panel); bar = $('#fr-bt', panel); rail = panel;
  panel.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { click(); setView(b.dataset.v); });
  $('[data-x]', panel).onclick = () => { click(); closePanel(); };
  panel.addEventListener('mouseover', (e) => { if (e.target.closest?.('button,.fr-row')) { try { SFX.sfxHover?.(); } catch (x) { /* ignore */ } } });
}

function setView(v) { S.view = v; S.addBuilt = false; S.msg = ''; S.confirm = null; body.innerHTML = ''; render(); }

function render() {
  if (!panel) return;
  const L = lobby();
  // roter Punkt am "+" / Freunde-Zähler bei offenen Anfragen
  const pend = Object.keys(S.inbox).length;
  document.querySelectorAll('#lobby .plus-slot').forEach((e, i) => e.classList.toggle('fr-ping', pend > 0 && i === 0));
  document.querySelectorAll('#lobby .cur').forEach((e) => { if (e.querySelector('#lb-friends')) e.classList.toggle('fr-ping', pend > 0); });
  if (!S.open) return;
  // Leiste
  const sk = SKINS[L?.profile?.skin | 0] || SKINS[0], av = $('#fr-meav', panel);
  av.style.setProperty('--c1', hex(sk.top)); av.style.setProperty('--c2', hex(sk.accent));
  const badge = $('#fr-badge', panel); badge.textContent = pend || ''; badge.dataset.n = pend;
  panel.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === S.view));
  const keep = body.scrollTop;
  if (S.view === 'friends') renderFriends();
  else if (S.view === 'add') renderAdd();
  else renderReq();
  body.scrollTop = keep;
}

function renderFriends() {
  const groups = { online: [], away: [], offline: [] };
  for (const [k, f] of Object.entries(S.friends)) { const st = status(k), p = live(k); groups[st.grp].push(row(k, p ? { ...f, n: p.n, s: p.s } : f, st, 'friend')); }
  const blocked = Object.entries(S.blocked).map(([k, f]) => row(k, f, null, 'blocked'));
  bar.textContent = 'FORTRUSH ONLINE'; $('#fr-bc', panel).textContent = groups.online.length;
  body.innerHTML = '';
  if (S.net !== 'on') body.append(h('div', 'fr-note', S.net === 'off' ? 'Social network unavailable – retrying…' : 'Connecting to the social network…'));
  if (!groups.online.length) {
    const e = h('div', 'fr-empty');
    e.innerHTML = `${ICONS.add}<p></p>`; e.querySelector('p').textContent = Object.keys(S.friends).length ? 'None of your friends are online right now.' : 'Add friends to play together in a private lobby.';
    const b = h('button', 'fr-cta', 'ADD FRIEND'); b.onclick = () => { click(); setView('add'); }; e.append(b); body.append(e);
  } else body.append(section('online', 'ONLINE', groups.online));
  body.append(section('away', 'AWAY', groups.away), section('offline', 'OFFLINE', groups.offline), section('blocked', 'BLOCKED', blocked));
}

function renderAdd() {
  bar.textContent = 'ADD FRIEND'; $('#fr-bc', panel).textContent = Object.keys(S.friends).length;
  if (!S.addBuilt) {
    body.innerHTML = '';
    const f = h('div', 'fr-add');
    f.innerHTML = '<label>Add by display name</label><div class="line"><input id="fr-in" maxlength="16" placeholder="Player name" autocomplete="off" spellcheck="false"><button class="fr-cta" id="fr-go">SEND</button></div><div class="fr-msg" id="fr-msg"></div>';
    body.append(f, h('div', 'fr-hint', 'Names are not verified – only accept players you know. Requests are delivered when both players are online.'));
    const list = h('div'); list.id = 'fr-plist'; body.append(list);
    const inp = $('#fr-in', f), go = () => { sendRequest(inp.value); if (!S.msgErr) inp.value = ''; };
    $('#fr-go', f).onclick = go; inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); };
    inp.onkeyup = (e) => e.stopPropagation();
    S.addBuilt = true; setTimeout(() => inp.focus(), 50);
  }
  const m = $('#fr-msg', body); if (m) { m.textContent = S.msg; m.classList.toggle('err', S.msgErr); }
  const list = $('#fr-plist', body); list.innerHTML = '';
  const seen = new Set(), items = [];
  for (const r of S.peers.values()) {
    if (seen.has(r.k) || S.friends[r.k] || S.blocked[r.k] || r.k === meKey() || performance.now() - r.seen > STALE_MS) continue;
    seen.add(r.k);
    const w = h('div', 'fr-row'); w.append(mkAvatar(r.s, r.st === 'away' ? 'away' : r.st === 'match' ? 'match' : ''));
    const t = h('div', 't'); t.append(h('span', 'nm', r.n), h('span', 'st', r.st === 'match' ? 'In Match' : 'Online')); w.append(t);
    w.append(S.outbox[r.k] ? h('span', 'lv', 'PENDING') : chip('+ ADD', () => sendRequest(r.n), 'ok'));
    items.push(w);
  }
  list.append(section('players', 'PLAYERS ONLINE', items));
}

function renderReq() {
  bar.textContent = 'REQUESTS'; $('#fr-bc', panel).textContent = Object.keys(S.inbox).length;
  body.innerHTML = '';
  const inc = Object.entries(S.inbox).map(([k, f]) => { const w = h('div', 'fr-row'); w.append(mkAvatar(f.s)); const t = h('div', 't'); t.append(h('span', 'nm', f.n), h('span', 'st', 'wants to be your friend')); w.append(t); const b = h('div', 'fr-inline'); b.append(chip('ACCEPT', () => accept(k), 'ok'), chip('✕', () => decline(k), 'bad')); w.append(b); return w; });
  const out = Object.entries(S.outbox).map(([k, f]) => { const w = h('div', 'fr-row'); w.append(mkAvatar(live(k)?.s || 0, live(k) ? '' : 'off')); const t = h('div', 't'); t.append(h('span', 'nm', f.n), h('span', 'st off', live(k) ? 'Request sent' : 'Waiting for them to come online')); w.append(t); w.append(chip('CANCEL', () => cancelOut(k), 'bad')); return w; });
  body.append(section('incoming', 'INCOMING', inc), section('outgoing', 'SENT', out));
}

/* ---------- Öffnen / Schließen ---------- */
function openPanel(v) { load(); S.open = true; panel.classList.add('on'); if (v && v !== S.view) setView(v); else render(); startNet(); }
function closePanel() { S.open = false; panel?.classList.remove('on'); render(); }

function init() {
  load(true); build(); render();
  document.addEventListener('click', (e) => {
    const t = e.target; if (!t.closest || t.closest('#fr-panel') || !t.closest('#lobby')) return;
    const cur = t.closest('.cur'), trg = t.closest('.plus-slot, .friends-btn') || (cur && cur.querySelector('#lb-friends') ? cur : null);
    if (!trg) return;
    e.preventDefault(); click(); S.open ? closePanel() : openPanel('friends');
  }, true);
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyO' && !e.ctrlKey && !e.altKey && !e.metaKey && e.target.tagName !== 'INPUT' && $('#lobby')?.classList.contains('on') && !app().match && !app().settingsUI?.open && !$('#lb-modal.on')) { S.open ? closePanel() : openPanel('friends'); }
  });
  addEventListener('keydown', (e) => { if (S.open && e.code === 'Escape' && !app().settingsUI?.open) { e.stopPropagation(); closePanel(); } }, true);
  setInterval(() => {
    load();
    if (app().match && S.open) closePanel();
    const now = performance.now();
    for (const [id, r] of S.peers) if (now - r.seen > STALE_MS * 2) S.peers.delete(id);
    if (S.open) render();
  }, 1500);
  setInterval(() => sendPres(), PRES_MS);
  addEventListener('beforeunload', save);
  setTimeout(startNet, 1500);
  window.fortrushFriends = { open: openPanel, close: closePanel };
  console.info('[Friends] ready – click a + in the lobby or press O');
}

const wait = setInterval(() => { if (window.app?.lobby && document.body) { clearInterval(wait); try { init(); } catch (e) { console.error('[Friends] init failed', e); } } }, 300);
