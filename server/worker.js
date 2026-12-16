// FORTRUSH · Ranglisten-Server für den Modus „Rebirth“ (Cloudflare Worker + D1-Datenbank).
// Der Browser schickt nur, was im Match passiert ist. Geprüft, gerechnet und gespeichert wird hier.
// Einrichtung: siehe ANLEITUNG.md. Die Datenbank muss unter dem Namen „DB“ verbunden sein.

// ---- dieselben Werte wie in js/rebirthrules.js ----
const REBIRTH = { respawns: 2, wait: 20, phase: 330 };
const POINTS = { human: 20, bot: 10, repeat: [1, 0.5, 0.25], place: [[1, 100], [2, 80], [3, 70], [5, 60], [10, 45], [15, 30], [25, 15]], minute: 3, minuteMax: 21, dmg: 2, dmgMax: 20, respawn: -15 };
const RANKS = [[0, 0], [250, 0], [600, 10], [1000, 15], [1500, 25], [2200, 35], [3200, 45], [4500, 60], [6500, 75], [9000, 90]]; // [ab Punkte, Einsatz]
const LEAGUES = [4500, 1500, 0];
const PLAYERS = 40;

const fee = (pts) => { let f = 0; for (const [ab, x] of RANKS) if (pts >= ab) f = x; return f; };
export function score(d, before = 0) {
  const n = new Map(); let elim = 0;
  for (const e of d.elims) { const c = n.get(e.v) || 0; n.set(e.v, c + 1); elim += (e.b ? POINTS.bot : POINTS.human) * (POINTS.repeat[c] || 0); }
  const f = fee(before), r = {
    elim: Math.round(elim), place: (POINTS.place.find(([p]) => d.place <= p) || [0, 0])[1],
    time: Math.min(POINTS.minuteMax, Math.floor(d.alive / 60) * POINTS.minute), perf: Math.min(POINTS.dmgMax, Math.floor(d.damage / 100) * POINTS.dmg),
    respawn: d.respawns ? d.respawns * POINTS.respawn : 0, fee: f ? -f : 0,
  };
  r.total = r.elim + r.place + r.time + r.perf + r.respawn + r.fee;
  r.after = Math.max(LEAGUES.find((x) => before >= x) || 0, before + r.total);
  return r;
}

const TABLES = [
  'CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, hash TEXT NOT NULL, name TEXT NOT NULL, pts INTEGER NOT NULL DEFAULT 0, m INTEGER NOT NULL DEFAULT 0, k INTEGER NOT NULL DEFAULT 0, d INTEGER NOT NULL DEFAULT 0, w INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS runs (match TEXT NOT NULL, id TEXT NOT NULL, peer TEXT NOT NULL, start INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, place INTEGER, deaths TEXT, team TEXT, PRIMARY KEY (match, id))',
  'CREATE TABLE IF NOT EXISTS wins (match TEXT PRIMARY KEY, team TEXT NOT NULL, at INTEGER NOT NULL)', // pro Match gewinnt genau ein Team
  'DROP INDEX IF EXISTS one_winner',
  'CREATE UNIQUE INDEX IF NOT EXISTS one_peer ON runs (match, peer)',
  'CREATE INDEX IF NOT EXISTS by_pts ON players (pts DESC)',
];
// ältere Datenbank (vor den Trios) nachrüsten
async function prepare(db) { await db.batch(TABLES.map((t) => db.prepare(t))); try { await db.prepare('SELECT team FROM runs LIMIT 1').first(); } catch (e) { await db.prepare('ALTER TABLE runs ADD COLUMN team TEXT').run(); } }
let ready = null;
const HEAD = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HEAD });
class Bad extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
const need = (ok, msg, status) => { if (!ok) throw new Bad(msg, status); };
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const pub = (p) => ({ id: p.id, name: p.name, pts: p.pts, m: p.m, k: p.k, d: p.d, w: p.w });

async function auth(db, b, create) {
  need(typeof b.id === 'string' && /^[a-f0-9]{16}$/.test(b.id) && typeof b.key === 'string' && /^[a-f0-9]{48}$/.test(b.key), 'ungültiger Spieler');
  need(typeof b.match === 'string' && /^[a-z0-9]{4,16}$/i.test(b.match), 'ungültiges Match');
  const hash = await sha(b.id + '|' + b.key);
  let p = await db.prepare('SELECT * FROM players WHERE id = ?').bind(b.id).first();
  if (!p && create) { await db.prepare('INSERT OR IGNORE INTO players (id, hash, name) VALUES (?, ?, ?)').bind(b.id, hash, 'Player').run(); p = await db.prepare('SELECT * FROM players WHERE id = ?').bind(b.id).first(); }
  need(p && p.hash === hash, 'Anmeldung fehlgeschlagen', 403);
  return p;
}

async function start(db, b, now) {
  const p = await auth(db, b, true);
  need(typeof b.peer === 'string' && b.peer.length <= 64, 'ungültige Verbindung');
  const name = String(b.name || 'Player').replace(/[^\p{L}\p{N}_\- .]/gu, '').trim().slice(0, 16) || 'Player';
  // Trio: höchstens 3 Spieler pro Team, sonst zählt man allein
  let team = p.id;
  if (b.size === 3 && Number.isInteger(b.team)) { const t = 't' + b.team, n = (await db.prepare('SELECT COUNT(*) AS n FROM runs WHERE match = ? AND team = ? AND id != ?').bind(b.match, t, p.id).first()).n; if (n < 3) team = t; }
  await db.batch([
    db.prepare('UPDATE players SET name = ?, seen = ? WHERE id = ?').bind(name, now, p.id),
    db.prepare('INSERT OR IGNORE INTO runs (match, id, peer, start, team) VALUES (?, ?, ?, ?, ?)').bind(b.match, p.id, b.peer, now, team),
    db.prepare('DELETE FROM wins WHERE at < ?').bind(now - 7 * 864e5),
    db.prepare('DELETE FROM runs WHERE start < ?').bind(now - 7 * 864e5),
  ]);
  return pub({ ...p, name });
}

async function end(db, b, now) {
  const p = await auth(db, b, false);
  const run = await db.prepare('SELECT * FROM runs WHERE match = ? AND id = ?').bind(b.match, p.id).first();
  need(run, 'Match wurde nie gestartet', 409); need(!run.done, 'Match ist schon gewertet', 409);
  const secs = (now - run.start) / 1000 + 12; // etwas Spielraum für Verzögerungen
  need(Number.isInteger(b.place) && b.place >= 1 && b.place <= PLAYERS, 'ungültige Platzierung');
  need(Array.isArray(b.deaths) && b.deaths.length <= REBIRTH.respawns + 1, 'zu viele Tode');
  need(Array.isArray(b.elims) && b.elims.length <= PLAYERS * 3, 'zu viele Eliminierungen');
  // Tode: Reihenfolge, 20 s Wartezeit, Respawns nur während der Phase
  let last = -1e9; const deaths = b.deaths.map((x, i) => {
    const t = Math.round(+x?.t); need(Number.isFinite(t) && t >= 0 && t <= secs, 'ungültiger Todeszeitpunkt');
    if (i) need(t >= last + REBIRTH.wait - 2 && last + REBIRTH.wait <= REBIRTH.phase + 2, 'unerlaubter Respawn');
    last = t; return { t, by: typeof x.by === 'string' ? x.by.slice(0, 64) : null };
  });
  const respawns = Math.max(0, Math.min(REBIRTH.respawns, deaths.length, Math.max(deaths.length - 1, b.respawns | 0)));
  // Eliminierungen: Zeit, Häufigkeit, und echte Gegner müssen im selben Match angemeldet sein
  const others = (await db.prepare('SELECT peer, done, place, deaths, team FROM runs WHERE match = ? AND id != ?').bind(b.match, p.id).all()).results;
  const peers = new Map(others.map((o) => [o.peer, o])), count = new Map(), elims = [];
  for (const e of b.elims) {
    const v = String(e?.v || ''), t = +e?.t, c = count.get(v) || 0; if (!v || !(t >= 0 && t <= secs) || c > REBIRTH.respawns) continue;
    const bot = /^b\d{1,2}$/.test(v);
    if (!bot) { const o = peers.get(v); if (!o || o.team === run.team) continue; if (o.done && JSON.parse(o.deaths || '[]').filter((x) => x.by === run.peer).length <= c) continue; } // Gegner bestätigt es nicht
    count.set(v, c + 1); elims.push({ v, b: bot ? 1 : 0 });
  }
  let place = b.place;
  if (place === 1) { need(secs >= 60, 'Sieg zu früh'); const t = run.team || p.id; await db.prepare('INSERT OR IGNORE INTO wins (match, team, at) VALUES (?, ?, ?)').bind(b.match, t, now).run(); if ((await db.prepare('SELECT team FROM wins WHERE match = ?').bind(b.match).first()).team !== t) place = 2; }
  const d = { place, elims, alive: Math.max(0, Math.min(secs, +b.alive || 0)), damage: Math.max(0, Math.min(secs * 60, elims.length * 400 + 2000, +b.damage || 0)), respawns };
  const s = score(d, p.pts);
  const mark = async (pl) => (await db.prepare('UPDATE runs SET done = 1, place = ?, deaths = ? WHERE match = ? AND id = ? AND done = 0').bind(pl, JSON.stringify(deaths), b.match, p.id).run()).meta.changes;
  const got = await mark(place);
  need(got === 1, 'Match ist schon gewertet', 409); // schützt vor doppelten Punkten
  const floor = LEAGUES.find((x) => p.pts >= x) || 0;
  await db.prepare('UPDATE players SET pts = MAX(?, pts + ?), m = m + 1, k = k + ?, d = d + ?, w = w + ?, seen = ? WHERE id = ?').bind(floor, s.total, elims.length, deaths.length, place === 1 ? 1 : 0, now, p.id).run();
  return { score: s, player: pub(await db.prepare('SELECT * FROM players WHERE id = ?').bind(p.id).first()) };
}

async function top(db, url) {
  const n = [10, 25, 100].includes(+url.searchParams.get('n')) ? +url.searchParams.get('n') : 10, id = url.searchParams.get('id') || '';
  const list = (await db.prepare('SELECT * FROM players WHERE m > 0 ORDER BY pts DESC, w DESC, k DESC, id LIMIT ?').bind(n).all()).results.map(pub);
  const total = (await db.prepare('SELECT COUNT(*) AS n FROM players WHERE m > 0').first()).n;
  const me = await db.prepare('SELECT * FROM players WHERE id = ?').bind(id).first();
  const pos = me && me.m > 0 ? (await db.prepare('SELECT COUNT(*) AS n FROM players WHERE m > 0 AND (pts > ?1 OR (pts = ?1 AND (w > ?2 OR (w = ?2 AND (k > ?3 OR (k = ?3 AND id < ?4))))))').bind(me.pts, me.w, me.k, me.id).first()).n + 1 : null;
  return { list, total, pos, me: me ? pub(me) : null };
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: HEAD });
    try {
      need(env.DB, 'Datenbank „DB“ ist nicht verbunden', 500);
      ready ||= prepare(env.DB); try { await ready; } catch (e) { ready = null; throw e; }
      const url = new URL(req.url), now = env.NOW ? env.NOW() : Date.now();
      if (req.method === 'GET' && url.pathname === '/top') return json(await top(env.DB, url));
      if (req.method === 'GET' && url.pathname === '/') return json({ ok: true, name: 'Fortrush Rebirth' });
      need(req.method === 'POST' && (url.pathname === '/start' || url.pathname === '/end'), 'nicht gefunden', 404);
      const text = await req.text(); need(text.length < 40000, 'zu groß', 413);
      let b; try { b = JSON.parse(text); } catch (e) { need(false, 'kein JSON'); } need(b && typeof b === 'object', 'kein JSON');
      return json(await (url.pathname === '/start' ? start : end)(env.DB, b, now));
    } catch (e) { if (!(e instanceof Bad)) console.error(e); return json({ error: e instanceof Bad ? e.message : 'Serverfehler' }, e.status || 500); }
  },
};
