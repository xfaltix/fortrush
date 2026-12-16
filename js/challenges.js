// FORTRUSH · XP-Missionen mit echtem Fortschritt. Gespeichert in profile.ch (bei Konten im localStorage).
export const CHALLENGE_XP = 50; // Belohnung pro abgeschlossener Mission
const ELIM_AT = ['Uptown Towers', 'Market Row'];
export const CHALLENGES = [
  { id: 'poi', name: 'Discover Named Locations', goal: 10 },
  { id: 'elim', name: 'Eliminate in Uptown or Market Row', goal: 3 },
  { id: 'chest', name: 'Search Chests', goal: 7 },
];

const state = (p) => (p.ch ||= {});
export const progress = (p, c) => Math.min(c.goal, (c.id === 'poi' ? p.ch?.pois?.length : p.ch?.[c.id]) || 0);
const poiAt = (match, pos, margin = 0) => match.world.pois.find((q) => Math.hypot(pos.x - q.x, pos.z - q.z) <= q.r + margin);

function advance(match, c, change) {
  const lobby = match.app.lobby, p = lobby.profile;
  const before = progress(p, c);
  if (before >= c.goal) return;
  change(state(p));
  const now = progress(p, c);
  if (now === before) return;
  if (now >= c.goal) { const got = lobby.addXp(CHALLENGE_XP); match.hud.toast(`Mission complete: ${c.name} · +${got} XP`); }
  lobby.save();
}

// jeden Frame: neuen Ort entdeckt? (nur am Boden, nicht aus dem Bus oder beim Gleiten)
export function trackLocation(match) {
  const l = match.local;
  if (!l?.alive || l.phase !== 'ground') return;
  const q = poiAt(match, l.pos);
  if (q) advance(match, CHALLENGES[0], (s) => { s.pois ||= []; if (!s.pois.includes(q.name)) s.pois.push(q.name); });
}
export function trackElimination(match, victim) {
  const q = poiAt(match, victim.pos, 15);
  if (q && ELIM_AT.includes(q.name)) advance(match, CHALLENGES[1], (s) => { s.elim = (s.elim || 0) + 1; });
}
export function trackChest(match) {
  advance(match, CHALLENGES[2], (s) => { s.chest = (s.chest || 0) + 1; });
}
