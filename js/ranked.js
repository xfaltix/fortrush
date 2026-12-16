// Rebirth-Rangliste: speichern, abgleichen, anzeigen.
// Mit RANKED_API (config.js) rechnet und speichert der Server (server/worker.js).
// Ohne Server liegt alles im Browser und wird zwischen Spielern direkt ausgetauscht.
import { RANKED_API } from './config.js';
import { send } from './net.js';
import { RANKS, rankIndex, score } from './rebirthrules.js';

const KEY = 'fortrush.rebirth.v1', app = () => window.app;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const rnd = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); };
const num = (v, max) => Math.max(0, Math.min(max, Math.round(+v || 0)));
const clean = (e) => (e && typeof e.id === 'string' && /^[a-f0-9]{16}$/.test(e.id) ? { id: e.id, name: String(e.name || 'Player').slice(0, 16), pts: num(e.pts, 1e6), m: num(e.m, 1e6), k: num(e.k, 1e7), d: num(e.d, 1e7), w: num(e.w, 1e6) } : null);

let mem = null;
function db() {
  if (mem) return mem;
  try { mem = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* */ }
  if (!mem || typeof mem !== 'object') mem = {};
  mem.me ||= {}; mem.known ||= {}; mem.queue ||= [];
  return mem;
}
function store() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* */ } }
function me() {
  const D = db(), u = app()?.lobby?.user || 'gast';
  if (!Object.hasOwn(D.me, u)) { D.me[u] = { id: rnd(8), key: rnd(24), pts: 0, m: 0, k: 0, d: 0, w: 0, done: [] }; store(); }
  return D.me[u];
}
const myName = () => app()?.lobby?.profile?.name || 'Player';
const mine = () => { const s = me(); return { id: s.id, name: myName(), pts: s.pts, m: s.m, k: s.k, d: s.d, w: s.w }; };
async function api(path, body) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(RANKED_API.replace(/\/$/, '') + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: c.signal } : { signal: c.signal });
    const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || r.status); e.status = r.status; throw e; } return j;
  } finally { clearTimeout(t); }
}
const take = (s, p) => { Object.assign(s, { pts: p.pts, m: p.m, k: p.k, d: p.d, w: p.w }); store(); };

export const RANKED = {
  server: !!RANKED_API,
  stats: () => me(),
  begin(match, peer, T) {
    const s = me(); s.cur = match; store();
    if (RANKED_API) this._start = api('/start', { id: s.id, key: s.key, name: myName(), match, peer, ...(T || {}) }).then((p) => take(s, p)).catch((e) => console.warn('Rangliste: Start nicht gemeldet', e.message));
  },
  /** Ergebnis melden. Jedes Match zählt nur einmal. */
  async finish(match, d) {
    const s = me(); s.done ||= [];
    if (s.done.includes(match)) return null;
    s.done.push(match); s.done = s.done.slice(-50); store();
    if (RANKED_API) {
      const body = { id: s.id, key: s.key, match, ...d };
      await this._start;
      try { const r = await api('/end', body); take(s, r.player); return r.score; } catch (e) { if (!e.status) { db().queue.push({ body, t: Date.now() }); store(); } console.warn('Rangliste: Ergebnis nicht gespeichert', e.message); return null; }
    }
    const r = score(d, s.pts);
    take(s, { pts: r.after, m: s.m + 1, k: s.k + d.elims.length, d: s.d + d.deaths.length, w: s.w + (d.place === 1 ? 1 : 0) });
    this.share();
    return r;
  },
  /** nicht gesendete Ergebnisse nachreichen */
  async flush() {
    const D = db(); if (!RANKED_API || !D.queue.length || this._fl) return; this._fl = true;
    for (const q of [...D.queue]) { try { await api('/end', q.body); } catch (e) { if (!e.status && Date.now() - q.t < 6e7) break; } D.queue.splice(D.queue.indexOf(q), 1); store(); }
    this._fl = false;
  },
  // ---- Austausch ohne Server ----
  share(target) { if (RANKED_API) return; const own = mine(), L = Object.values(db().known).sort((a, b) => b.pts - a.pts).slice(0, 100); send('rk', { me: own.m ? own : null, l: L }, target); },
  receive(d) {
    if (RANKED_API || !d) return; const D = db(), own = new Set(Object.values(D.me).map((x) => x.id)); let ch = false;
    for (const x of [d.me, ...(Array.isArray(d.l) ? d.l.slice(0, 100) : [])]) { const e = clean(x); if (!e || !e.m || own.has(e.id) || (D.known[e.id] && D.known[e.id].m >= e.m)) continue; D.known[e.id] = e; ch = true; }
    const ids = Object.keys(D.known); if (ids.length > 300) for (const id of ids.sort((a, b) => D.known[a].pts - D.known[b].pts).slice(0, ids.length - 300)) delete D.known[id];
    if (ch) store();
  },
  /** { list, pos, me, total } */
  async top(n) {
    const s = me();
    if (RANKED_API) { await this.flush(); const r = await api(`/top?n=${n}&id=${s.id}`); if (r.me) take(s, r.me); return { list: r.list.map(clean).filter(Boolean), pos: r.pos, me: mine(), total: r.total }; }
    const D = db(), own = Object.entries(D.me).filter(([, x]) => x.m && x !== s).map(([u, x]) => ({ ...x, name: u })), all = [...Object.values(D.known), ...own]; const M = mine(); if (M.m) all.push(M);
    all.sort((a, b) => b.pts - a.pts || b.w - a.w || b.k - a.k);
    const i = all.findIndex((x) => x.id === s.id); return { list: all.slice(0, n), pos: i < 0 ? null : i + 1, me: M, total: all.length };
  },
};

/** Rangabzeichen: Liga = Farbe, Stufe = Anzahl Winkel */
export function rankIcon(i) {
  const r = RANKS[i], n = i < 4 ? i + 1 : i < 7 ? i - 3 : i - 6, c = r.color, champ = i >= 7;
  const v = Array.from({ length: n }, (_, k) => { const y = 34 + (k - (n - 1) / 2) * 8; return `<path d="M17 ${y - 4}l13 7 13-7v5l-13 7-13-7z" fill="#fff"/>`; }).join('');
  return `<svg viewBox="0 0 60 66"><path d="M30 2 56 12v26c0 13-12 21-26 26C16 59 4 51 4 38V12z" fill="${c}"/><path d="M30 7 51 15v23c0 10-10 17-21 21z" fill="rgba(0,0,0,.22)"/><path d="M30 7 51 15v23c0 10-10 17-21 21-11-4-21-11-21-21V15z" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2"/>${v}${champ ? '<path d="M20 17l5 4 5-7 5 7 5-4-2 9H22z" fill="#fff"/>' : ''}</svg>`;
}

let topN = 10;
/** Bestenliste in ein Element zeichnen (Lobby-Seite oder Fenster im Match) */
export async function renderBoard(el) {
  const s = mine(), i = rankIndex(s.pts), r = RANKS[i], nx = RANKS[i + 1];
  el.innerHTML = `<div class="rkb"><div class="rk-me">${rankIcon(i)}<div class="rk-n"><small>REBIRTH RANK</small><b>${r.name}</b><div class="rbbar"><i style="width:${nx ? ((s.pts - r.ab) / (nx.ab - r.ab)) * 100 : 100}%"></i></div><span>${s.pts} points${nx ? ` · ${nx.ab - s.pts} to ${nx.name}` : ' · highest rank'}</span></div>
    <div class="rk-pos"><small>YOUR POSITION</small><b>…</b></div><div class="rk-tabs">${[10, 25, 100].map((n) => `<button data-n="${n}" class="${n === topN ? 'on' : ''}">Top ${n}</button>`).join('')}</div></div>
    <div class="rk-wrap"><table><thead><tr><th>#</th><th class="l">Player</th><th class="l">Rank</th><th>Points</th><th>Matches</th><th>Elims</th><th>Deaths</th><th>K/D</th><th>Wins</th></tr></thead><tbody></tbody></table><p class="rk-msg">Loading…</p></div></div>`;
  el.querySelectorAll('[data-n]').forEach((b) => { b.onclick = () => { topN = +b.dataset.n; renderBoard(el); }; });
  const q = (x) => el.querySelector(x), token = (el._tk = {});
  let d; try { d = await RANKED.top(topN); } catch (e) { if (el._tk === token) q('.rk-msg').textContent = 'The leaderboard server cannot be reached right now.'; return; }
  if (el._tk !== token || !q('tbody')) return;
  const row = (p, pos) => { const k = rankIndex(p.pts); return `<tr class="${p.id === d.me.id ? 'me' : ''}"><td class="p${pos}">${pos}</td><td class="l">${esc(p.name)}</td><td class="l rk">${rankIcon(k)}${RANKS[k].name}</td><td><b>${p.pts}</b></td><td>${p.m}</td><td>${p.k}</td><td>${p.d}</td><td>${(p.k / Math.max(1, p.d)).toFixed(2)}</td><td>${p.w}</td></tr>`; };
  q('.rk-pos b').textContent = d.pos ? `#${d.pos}` : '–';
  q('tbody').innerHTML = d.list.map((p, k) => row(p, k + 1)).join('') + (d.pos > d.list.length ? row(d.me, d.pos) : '');
  q('.rk-msg').textContent = d.list.length ? '' : 'No matches yet. Play a round of Rebirth to enter the leaderboard.';
}
export function openBoard() {
  let o = document.getElementById('rk-over'); if (o) { o.remove(); return; }
  o = document.createElement('div'); o.id = 'rk-over'; o.innerHTML = '<div class="rk-box"><div class="rk-top"><h2>REBIRTH LEADERBOARD</h2><button>✕</button></div><div class="rk-in"></div></div>';
  document.body.appendChild(o); const close = () => { o.remove(); removeEventListener('keydown', key, true); };
  const key = (e) => { if (e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } };
  o.querySelector('.rk-top button').onclick = close; o.onclick = (e) => { if (e.target === o) close(); }; addEventListener('keydown', key, true);
  renderBoard(o.querySelector('.rk-in'));
}

const CSS = `
.rkb { color: #fff; font: 700 14px/1.2 var(--font); text-align: left; }
.rk-me { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 18px; padding: 10px 16px; background: rgba(8,20,80,.6); } .rk-me > svg { width: 58px; height: 64px; }
.rk-n { flex: 1 1 200px; max-width: 320px; } .rk-me small { display: block; font: 700 11px var(--font); opacity: .75; } .rk-n b { display: block; font: italic 800 25px/1.1 var(--font); } .rk-n span { font-size: 12px; opacity: .85; } .rk-n .rbbar { margin: 5px 0; }
.rk-pos { text-align: center; } .rk-pos b { font: italic 800 30px/1 var(--font); color: #fff700; }
.rk-tabs { margin-left: auto; display: flex; gap: 4px; } .rk-tabs button { padding: 8px 13px; border: 0; background: rgba(255,255,255,.14); color: #fff; font: 800 13px var(--font); cursor: pointer; } .rk-tabs button.on, .rk-tabs button:hover { background: #fff700; color: #0a1650; }
.rk-wrap { max-height: min(52vh, 560px); margin-top: 8px; overflow: auto; background: rgba(8,20,80,.45); scrollbar-width: thin; }
.rkb table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; } .rkb th { position: sticky; top: 0; padding: 8px 10px; background: #0a1858; font: 800 11px var(--font); text-align: right; } .rkb td { padding: 6px 10px; text-align: right; white-space: nowrap; border-top: 1px solid rgba(255,255,255,.08); } .rkb .l { text-align: left; }
.rkb td.rk svg { display: inline-block; width: 18px; height: 20px; margin-right: 6px; vertical-align: -5px; } .rkb td b { color: #9fe8ff; } .rkb tr.me td { background: rgba(255,247,0,.16); } .rkb .p1 { color: #ffd23a; } .rkb .p2 { color: #d5deea; } .rkb .p3 { color: #e0995e; }
.rk-msg { margin: 0; padding: 18px; text-align: center; opacity: .85; } .rk-msg:empty { display: none; }
#rk-over { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; background: rgba(2,8,40,.72); } .rk-box { width: min(940px, 96vw); max-height: 94vh; overflow: hidden; background: linear-gradient(160deg,#2a6cf0,#0b2fa8 70%,#08227c); box-shadow: 0 18px 60px rgba(0,0,30,.6); } .rk-top { display: flex; align-items: center; justify-content: space-between; padding: 6px 8px 6px 18px; background: #071346; color: #fff; } .rk-top h2 { margin: 0; font: italic 800 20px var(--font); } .rk-top button { width: 40px; height: 36px; border: 0; background: none; color: #fff; font: 800 18px var(--font); cursor: pointer; } .rk-in { padding: 12px; }
.rbbar { height: 7px; background: rgba(255,255,255,.16); } .rbbar i { display: block; height: 100%; background: linear-gradient(90deg,#27e1ff,#fff700); }
`;
const st = document.createElement('style'); st.id = 'ranked-css'; st.textContent = CSS; document.head.appendChild(st);
