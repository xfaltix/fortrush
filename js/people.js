// Echte Menschen: Körper, Gesichter, Haare und Kleidung aus freien MakeHuman-Daten (CC0), fertig auf das Spielskelett gerechnet.
// Pro Figur: <n>.bin (Netz mit 3 Detailstufen), <n>.webp (Haut, Stoff, Haare, Augen) und <n>_n.webp (Stofffalten).
import * as THREE from 'three';
import { SKINS } from './config.js';
import { settings } from './settings.js';

export const PEOPLE = [];
const BASE = new URL('../assets/models/people/', import.meta.url).href;

// Texturgröße je nach Grafikstufe (spart Grafikspeicher auf schwächeren Geräten)
const SIZE = () => (matchMedia?.('(pointer: coarse)').matches ? 768 : { low: 768, medium: 1024, epic: 2048 }[settings.preset] || 1536);
async function texture(file, srgb) {
  const size = srgb ? SIZE() : SIZE() / 2;
  const r = await fetch(BASE + file); if (!r.ok) throw new Error(file + ' ' + r.status);
  const bmp = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: size, resizeHeight: size, resizeQuality: 'high' });
  const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t;
}
async function person(n) {
  const [buf, map, nmap] = await Promise.all([fetch(BASE + n + '.bin').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(n + '.bin ' + r.status)))), texture(n + '.webp', true), texture(n + '_n.webp', false)]);
  const hl = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), at = (k, T) => new T(buf, 4 + hl + h.b[k][0], h.b[k][1]);
  const f = (a, k) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * k; return o; };
  const am = f(at('m', Uint8Array), 1 / 255); for (let i = 2; i < am.length; i += 3) am[i] *= 255;
  PEOPLE[n] = { p: f(at('p', Int16Array), 2.2 / 32767), n: f(at('n', Int8Array), 1 / 127), u: f(at('u', Uint16Array), 1 / 65535), c: f(at('c', Uint16Array), 1 / 65535), m: am, j: at('j', Uint8Array), w: f(at('w', Uint8Array), 1 / 255), i: [0, 1, 2].map((k) => at('i' + k, Uint16Array)), jx: h.jx, jy: h.jy, eye: h.eye, head: h.head, map, nmap };
}
/** Alle Figuren laden. Fehlt eine, benutzt das Spiel dafür die einfache Figur aus charmesh.js. */
export async function loadPeople(onProgress) {
  let done = 0; const list = SKINS.map((s, i) => i).filter((i) => SKINS[i].base == null), n = list.length;
  await Promise.all(list.map((i) => person(i).catch((e) => console.warn('Figur fehlt:', e.message)).then(() => onProgress && onProgress(++done / n))));
  SKINS.forEach((s, i) => { if (s.base != null && PEOPLE[s.base]) PEOPLE[i] = PEOPLE[s.base]; }); // Farbvarianten teilen sich Netz und Texturen
}
