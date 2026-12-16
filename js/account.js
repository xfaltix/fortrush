// Einfache lokale Konten: Fortschritt wird pro Benutzer im Browser (localStorage) gespeichert.
import { hashStr } from './util.js';

const KEY = 'fortrush.accounts', SESSION = 'fortrush.session';
const FIELDS = ['name', 'skin', 'level', 'xp', 'wins', 'matches', 'kills', 'ch', 'bucks', 'own', 'emo', 'wheel', 'pass', 'claimed'];

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
}
function write(all) {
  try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch (e) { return false; }
}
function setSession(id) {
  try { id ? localStorage.setItem(SESSION, id) : localStorage.removeItem(SESSION); } catch (e) { /* ignore */ }
}
const pick = (p) => Object.fromEntries(FIELDS.map((f) => [f, p[f]]));

async function hash(pass, salt) {
  if (!globalThis.crypto?.subtle) return 'f' + hashStr(salt + pass).toString(16); // nur bei http ohne localhost
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + '|' + pass));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function register(user, pass, profile) {
  const id = user.trim().toLowerCase();
  if (!/^[a-z0-9_.\-]{3,16}$/.test(id)) return { error: 'Username: 3–16 characters (a-z, 0-9, _ . -)' };
  if (pass.length < 4) return { error: 'Password: at least 4 characters' };
  const all = read();
  if (Object.hasOwn(all, id)) return { error: 'Username already exists' };
  const salt = Math.random().toString(36).slice(2, 10);
  // bisheriger Gast-Fortschritt wird ins neue Konto übernommen
  all[id] = { salt, hash: await hash(pass, salt), data: pick({ ...profile, name: user.trim() }) };
  if (!write(all)) return { error: 'Browser storage is blocked' };
  setSession(id);
  return { id, data: all[id].data };
}

export async function login(user, pass) {
  const id = user.trim().toLowerCase();
  const all = read();
  const a = Object.hasOwn(all, id) ? all[id] : null;
  if (!a || a.hash !== (await hash(pass, a.salt))) return { error: 'Wrong username or password' };
  setSession(id);
  return { id, data: a.data };
}

export function resume() {
  let id = null;
  try { id = localStorage.getItem(SESSION); } catch (e) { /* ignore */ }
  const all = read();
  return id && Object.hasOwn(all, id) ? { id, data: all[id].data } : null;
}

export function saveProgress(id, profile) {
  if (!id) return; // Gast
  const all = read();
  if (!Object.hasOwn(all, id)) return;
  all[id].data = pick(profile);
  write(all);
}

export function logout() { setSession(null); }
