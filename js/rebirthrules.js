// Rebirth: Regeln, Punkte und Ränge. Alles zentral hier einstellbar.
// Achtung: server/worker.js enthält dieselben Werte. Wer hier etwas ändert, muss es dort auch ändern.
export const REBIRTH = {
  respawns: 2,    // zusätzliche Leben pro Match
  wait: 20,       // Sekunden bis zum Respawn
  phase: 330,     // Ende der Respawn-Phase in Sekunden (5:30)
};
export const POINTS = {
  human: 20, bot: 10,                 // pro Eliminierung
  repeat: [1, 0.5, 0.25],             // derselbe Gegner zum 1., 2., 3. Mal
  place: [[1, 100], [2, 80], [3, 70], [5, 60], [10, 45], [15, 30], [25, 15]], // bis Platz x
  minute: 3, minuteMax: 21,           // pro überlebter Minute
  dmg: 2, dmgMax: 20,                 // pro 100 Schaden
  respawn: -15,                       // pro benutztem Respawn
};
// ab = nötige Punkte, fee = Einsatz pro Match (wie das Busgeld in der Arena)
export const RANKS = [
  { name: 'Open I', ab: 0, fee: 0, color: '#c98a52' }, { name: 'Open II', ab: 250, fee: 0, color: '#c98a52' }, { name: 'Open III', ab: 600, fee: 10, color: '#c98a52' }, { name: 'Open IV', ab: 1000, fee: 15, color: '#c98a52' },
  { name: 'Contender I', ab: 1500, fee: 25, color: '#b9c6dc' }, { name: 'Contender II', ab: 2200, fee: 35, color: '#b9c6dc' }, { name: 'Contender III', ab: 3200, fee: 45, color: '#b9c6dc' },
  { name: 'Champion I', ab: 4500, fee: 60, color: '#ffc93c' }, { name: 'Champion II', ab: 6500, fee: 75, color: '#ffc93c' }, { name: 'Champion III', ab: 9000, fee: 90, color: '#ffc93c' },
];
const LEAGUES = [4500, 1500, 0]; // unter die eigene Liga fällt man nicht zurück

export function rankIndex(pts) { let i = 0; while (i + 1 < RANKS.length && pts >= RANKS[i + 1].ab) i++; return i; }
export const floorOf = (pts) => LEAGUES.find((x) => pts >= x) || 0;

/** d: { place, elims: [{ v, b }], alive (s), damage, respawns }, before = Punkte vor dem Match */
export function score(d, before = 0) {
  const n = new Map(); let elim = 0;
  for (const e of d.elims) { const c = n.get(e.v) || 0; n.set(e.v, c + 1); elim += (e.b ? POINTS.bot : POINTS.human) * (POINTS.repeat[c] || 0); }
  const r = {
    elim: Math.round(elim),
    place: (POINTS.place.find(([p]) => d.place <= p) || [0, 0])[1],
    time: Math.min(POINTS.minuteMax, Math.floor(d.alive / 60) * POINTS.minute),
    perf: Math.min(POINTS.dmgMax, Math.floor(d.damage / 100) * POINTS.dmg),
    respawn: d.respawns ? d.respawns * POINTS.respawn : 0,
    fee: RANKS[rankIndex(before)].fee ? -RANKS[rankIndex(before)].fee : 0,
  };
  r.total = r.elim + r.place + r.time + r.perf + r.respawn + r.fee;
  r.after = Math.max(floorOf(before), before + r.total);
  return r;
}
