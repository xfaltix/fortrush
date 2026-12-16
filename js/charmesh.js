// Baut die Spielfiguren: eine zusammenhängende, weich animierte Figur pro Skin (Skinned Mesh) mit
// modelliertem Gesicht, Haarsträhnen, Kleidung und Ausrüstung. Alles prozedural, keine Modelldateien nötig.
// Ausrichtung in der Grundpose: Blick nach -z, Arme hängen gerade nach unten, Füße auf y = 0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TEX } from './textures.js';
import { mulberry32 } from './util.js';
import { PEOPLE } from './people.js';

export const CHAR = { uRim: { value: 0.25 }, uRimCol: { value: new THREE.Color(0.6, 0.75, 1) }, uFill: { value: 0 } }; // uFill: Grundlicht auf Figuren bei Nacht

// Knochen-Reihenfolge (muss zu character.js passen)
export const BONES = ['hips', 'spine', 'head', 'armL', 'elbowL', 'handL', 'armR', 'elbowR', 'handR', 'legL', 'kneeL', 'footL', 'legR', 'kneeR', 'footR', 'lids', 'pony', 'cape'];
const BI = Object.fromEntries(BONES.map((n, i) => [n, i]));
const HEAD_Y = 1.64, HC = HEAD_Y + 0.135; // Kopfgelenk / Kopfmitte
export const JOINT = { lids: [0, 0.153, -0.084], pony: [0, 0.185, 0.112] }; // relativ zum Kopfgelenk

// Oberflächen: [Rauheit, Metall, Muster]
const SKIN = [0.56, 0, 0], CLOTH = [0.88, 0, 1], CAMO = [0.88, 0, 2], LEATHER = [0.58, 0, 3], HARD = [0.45, 0.15, 4], STEEL = [0.34, 0.45, 4], HAIR = [0.6, 0, 5], GLOW = [0.4, 0, 7], PLAIN = [0.7, 0, 0], GLOSS = [0.14, 0, 0];

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const sst = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let UV_WHITE = [0.94, 0.5];

class Builder {
  constructor(q) { this.q = q; this.p = []; this.n = []; this.c = []; this.m = []; this.uv = []; this.si = []; this.sw = []; this.ix = []; }
  // geo: Geometrie in Grundpose. o: {c Farbe, s Oberfläche, b Knochen | w(x,y,z)->[[Knochen, Gewicht],..], cf(x,y,z)->Helligkeit, keepUv}
  add(geo, o) {
    if (o.m) geo.applyMatrix4(o.m);
    if (!geo.attributes.normal || o.smooth) geo.computeVertexNormals();
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, base = this.p.length / 3, col = new THREE.Color(o.c ?? 0xffffff), s = o.s || PLAIN;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = o.cf ? o.cf(x, y, z, i) : 1;
      this.p.push(x, y, z); this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      if (Array.isArray(k)) this.c.push(...k); else this.c.push(col.r * k, col.g * k, col.b * k);
      this.m.push(s[0], s[1], s[2]);
      if (o.keepUv) this.uv.push(U.getX(i), U.getY(i)); else this.uv.push(...UV_WHITE);
      const w = o.w ? o.w(x, y, z) : [[o.b, 1]]; const a = [0, 0], b = [0, 0]; w.slice(0, 2).forEach(([n, v], j) => { a[j] = BI[n]; b[j] = v; });
      const t = b[0] + b[1] || 1; this.si.push(a[0], a[1], 0, 0); this.sw.push(b[0] / t, b[1] / t, 0, 0);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.ix.push(base + geo.index.getX(i)); else for (let i = 0; i < P.count; i++) this.ix.push(base + i);
  }
  box(w, h, d, x, y, z, o, r = 0.012, rx = 0, ry = 0, rz = 0) {
    const g = new RoundedBoxGeometry(w, h, d, this.q > 0.6 ? 2 : 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
    this.add(g, { ...o, m: new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)) });
  }
  // fertiges Netz einer echten Person übernehmen (Stufe l)
  person(H, l) {
    const map = new Map(), base = this.p.length / 3; let k = 0;
    for (const v of H.i[l]) { let j = map.get(v); if (j === undefined) { j = k++; map.set(v, j); this.p.push(H.p[v * 3], H.p[v * 3 + 1], H.p[v * 3 + 2]); this.n.push(H.n[v * 3], H.n[v * 3 + 1], H.n[v * 3 + 2]); this.c.push(H.c[v * 3], H.c[v * 3 + 1], H.c[v * 3 + 2]); this.m.push(H.m[v * 3], H.m[v * 3 + 1], H.m[v * 3 + 2]); this.uv.push(H.u[v * 2], H.u[v * 2 + 1]); for (let q = 0; q < 4; q++) { this.si.push(H.j[v * 4 + q]); this.sw.push(H.w[v * 4 + q]); } } this.ix.push(base + j); }
  }
  build() {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('aM', F(this.m, 3)); g.setAttribute('uv', F(this.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', F(this.sw, 4)); g.setIndex(this.ix);
    // entartete Normalen reparieren (sonst NaN im Shader)
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 1e-4)) n.setXYZ(i, 0, 1, 0);
    g.boundingSphere = new THREE.Sphere(V(0, 1, 0), 1.8);
    return g;
  }
}

// Querschnitte entlang einer Achse zu einem Körper verbinden.
// keys: [s, cx, cz, rx, vorne, hinten, Ecken(2 = Ellipse)]; axis 'y': s = Höhe, axis 'z': s = Tiefe und cz/vorne/hinten = Höhe/unten/oben
function loft(keys, rings, segs, { axis = 'y', grow = 0, from, to, fn, cap = true } = {}) {
  const n = keys.length, s0 = from ?? keys[0][0], s1 = to ?? keys[n - 1][0], dir = Math.sign(keys[n - 1][0] - keys[0][0]);
  const at = (s) => { let i = 0; while (i < n - 2 && (s - keys[i + 1][0]) * dir > 0) i++; const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i + 1], d = keys[Math.min(n - 1, i + 2)], t = clamp((s - b[0]) / (c[0] - b[0])), o = [s];
    for (let k = 1; k < 7; k++) { const A = a[k] ?? 2, B = b[k] ?? 2, C = c[k] ?? 2, D = d[k] ?? 2; o.push(0.5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - D) * t * t + (3 * B - A - 3 * C + D) * t * t * t)); } return o; };
  const pos = [], idx = [], W = segs + 1;
  for (let j = 0; j <= rings; j++) {
    const s = s0 + (s1 - s0) * (j / rings), k = at(s), e = 2 / Math.max(1.6, k[6]);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), ux = Math.sign(ca) * Math.pow(Math.abs(ca), e), uz = Math.sign(sa) * Math.pow(Math.abs(sa), e);
      const g = fn ? grow + fn(s, a, ca, sa) : grow, x = k[1] + ux * (k[3] + g), z = k[2] + uz * ((uz < 0 ? k[4] : k[5]) + g);
      if (axis === 'y') pos.push(x, s, z); else pos.push(x, z, s);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
  if (cap) for (const j of [0, rings]) { const k = at(j ? s1 : s0), c = pos.length / 3; if (axis === 'y') pos.push(k[1], j ? s1 : s0, k[2]); else pos.push(k[1], k[2], j ? s1 : s0); for (let i = 0; i < segs; i++) { const a = j * W + i; if (j) idx.push(a, c, a + 1); else idx.push(a, a + 1, c); } }
  return orient(pos, idx, W, rings);
}
function orient(pos, idx, W, rings) { // Vorzeichen des Volumens -> Dreiecke nach außen drehen
  let vol = 0; const m = [0, 0, 0], c = pos.length / 3; for (let i = 0; i < pos.length; i++) m[i % 3] += pos[i] / c;
  for (let i = 0; i < idx.length; i += 3) { const [a, b, d] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], A = [0, 1, 2].map((k) => pos[a + k] - m[k]), B = [0, 1, 2].map((k) => pos[b + k] - m[k]), D = [0, 1, 2].map((k) => pos[d + k] - m[k]);
    vol += A[0] * (B[1] * D[2] - B[2] * D[1]) - A[1] * (B[0] * D[2] - B[2] * D[0]) + A[2] * (B[0] * D[1] - B[1] * D[0]); }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // Naht glätten
  const N = g.attributes.normal; if (W) for (let j = 0; j <= rings; j++) { const a = j * W, b = a + W - 1, v = V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
// flache, spitz zulaufende Strähne/Band entlang einer Kurve
function strand(p0, p1, p2, w, th, up, n = 5, tip = 0.05) {
  const pos = [], idx = [], S = 6;
  for (let j = 0; j <= n; j++) {
    const t = j / n, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t, p = V(0, 0, 0).addScaledVector(p0, a).addScaledVector(p1, b).addScaledVector(p2, c);
    const d = V(0, 0, 0).addScaledVector(p0, -2 * (1 - t)).addScaledVector(p1, 2 - 4 * t).addScaledVector(p2, 2 * t).normalize(), side = d.clone().cross(up).normalize(), nn = side.clone().cross(d), k = Math.max(tip, Math.sin(Math.PI * (0.28 + 0.72 * t)) ** 0.8);
    for (let i = 0; i < S; i++) { const q = (i / S) * 6.2832; const v = p.clone().addScaledVector(side, Math.cos(q) * w * k).addScaledVector(nn, Math.sin(q) * th * k); pos.push(v.x, v.y, v.z); }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + ((i + 1) % S), c = a + S, d = b + S; idx.push(a, c, b, b, c, d); }
  const c = pos.length / 3; pos.push(p0.x, p0.y, p0.z, p2.x, p2.y, p2.z); for (let i = 0; i < S; i++) { idx.push(i, (i + 1) % S, c); idx.push(n * S + i, c + 1, n * S + ((i + 1) % S)); }
  return orient(pos, idx);
}

// Band entlang mehrerer Punkte [Punkt, Normale]
function ribbon(pts, w, th) {
  const pos = [], idx = [], S = 6, n = pts.length - 1;
  pts.forEach(([p, nn], j) => { const d = pts[Math.min(n, j + 1)][0].clone().sub(pts[Math.max(0, j - 1)][0]).normalize(), side = d.clone().cross(nn).normalize(); for (const [a, b] of [[-1, -0.6], [-1, 0.5], [-0.75, 1], [0.75, 1], [1, 0.5], [1, -0.6]]) { const v = p.clone().addScaledVector(side, a * w).addScaledVector(nn, b * th); pos.push(v.x, v.y, v.z); } });
  for (let j = 0; j < n; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + ((i + 1) % S), c = a + S, d = b + S; idx.push(a, c, b, b, c, d); }
  return orient(pos, idx);
}

// ---------- Kopf ----------
// Punkt auf der Gesichtsoberfläche für Azimut a (0 = vorne) und Höhenwinkel e
function headPoint(a, e, fem) {
  const ce = Math.cos(e), dx = Math.sin(a) * ce, dy = Math.sin(e), dz = -Math.cos(a) * ce;
  const low = Math.max(0, -dy), jaw = fem ? 0.34 : 0.2;
  let x = dx * (fem ? 0.101 : 0.106) * (1 - jaw * Math.pow(low, 1.7)), y = dy * 0.145, z = dz * (dz < 0 ? 0.112 : 0.128);
  if (!fem) x *= 1 + 0.09 * Math.exp(-(((dy + 0.5) / 0.22) ** 2)); // kantiger Kiefer
  if (dz > 0 && dy < 0) z *= 1 - 0.35 * sst(0.1, 0.8, low); // Nacken
  if (dz < 0) z *= 1 + 0.12 * Math.pow(low, 1.2); // Kinn nach vorne
  if (dz < 0.2) {
    const f = sst(0.2, -0.3, dz), G = (cx, cy, sx, sy) => Math.exp(-(((Math.abs(x) - cx) / sx) ** 2) - (((y - cy) / sy) ** 2)); let d = 0, w = 0;
    d -= 0.011 * G(0, 0.012, 0.0105, 0.026) + 0.0215 * G(0, -0.026, 0.0125, 0.0125) + 0.0075 * G(0.0135, -0.031, 0.0075, 0.0075); // Nase
    d -= (fem ? 0.0035 : 0.0075) * G(0.034, 0.042, 0.026, 0.011); // Brauenbogen
    d += 0.0115 * G(0.0355, 0.017, 0.0185, 0.013); // Augenhöhle
    d -= 0.006 * G(0.056, -0.012, 0.02, 0.018); w += 0.003 * G(0.07, -0.012, 0.02, 0.02); // Wangenknochen
    d += 0.0055 * G(0.05, -0.058, 0.018, 0.025); // Wange
    d -= (fem ? 0.0075 : 0.0045) * G(0, -0.0615, 0.0215, 0.006) + (fem ? 0.0085 : 0.0055) * G(0, -0.0765, 0.0175, 0.0068); d += 0.005 * G(0, -0.069, 0.024, 0.0028); // Lippen
    d += 0.0035 * G(0, -0.09, 0.02, 0.007); d -= (fem ? 0.007 : 0.012) * G(0, -0.113, fem ? 0.015 : 0.024, 0.016); // Kinn
    z += d * f; x += Math.sign(x) * w * f;
  }
  return V(x, y + HC, z);
}
const EYE = [0.0355, HC + 0.018, -0.084], EYE_R = 0.0215;

function buildHead(B, S) {
  const q = B.q, nA = q > 0.6 ? 60 : q > 0.3 ? 26 : 16, nE = q > 0.6 ? 50 : q > 0.3 ? 20 : 12, pos = [], uv = [], idx = [], W = nA + 1;
  for (let j = 0; j <= nE; j++) for (let i = 0; i <= nA; i++) {
    const u = (i / nA) * 2 - 1, a = Math.PI * (0.42 * u + 0.58 * u * u * u), e = (j / nE - 0.5) * Math.PI * 0.998, p = headPoint(a, e, S.fem);
    pos.push(p.x, p.y, p.z); const back = Math.abs(a) > 1.45;
    uv.push((back ? Math.sign(a) * 0.118 : clamp(p.x, -0.118, 0.118)) / 0.24 * 0.5 + 0.25, clamp((p.y - HC) / 0.32 + 0.5, 0.01, 0.99));
  }
  for (let j = 0; j < nE; j++) for (let i = 0; i < nA; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = orient(pos, idx, W, nE); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const ao = (x, y, z) => 1 - 0.35 * sst(HC - 0.07, HC - 0.15, y) * sst(-0.1, 0.02, z);
  B.add(g, { c: 0xffffff, s: SKIN, b: 'head', keepUv: true, cf: ao });
  // Augäpfel und Lider
  for (const sx of [-1, 1]) {
    const eg = new THREE.SphereGeometry(EYE_R, q > 0.6 ? 16 : 8, q > 0.6 ? 12 : 6), p = eg.attributes.position, u = eg.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setXY(i, 0.625 + clamp(p.getX(i) / EYE_R + sx * 0.04, -1, 1) * 0.12, 0.75 + clamp(p.getY(i) / EYE_R, -1, 1) * 0.24);
    B.add(eg, { s: GLOSS, b: 'head', keepUv: true, cf: (x, y, z) => (z > EYE[2] ? 0.2 : 1), m: new THREE.Matrix4().makeTranslation(sx * EYE[0], EYE[1], EYE[2]) });
    const lid = (from, tilt, bone, lash) => { const l = new THREE.SphereGeometry(EYE_R + 0.0016, q > 0.6 ? 16 : 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), lp = l.attributes.position, ys = Array.from({ length: lp.count }, (_, i) => lp.getY(i)); const sc = new THREE.Color(S.skin).multiplyScalar(0.86), dk = new THREE.Color(lash ? 0x140d0a : S.skin).multiplyScalar(lash ? 1 : 0.7);
      l.rotateX(tilt); if (from < 0) l.rotateZ(Math.PI); l.rotateZ(sx * -0.1);
      B.add(l, { s: SKIN, b: bone, cf: (x, y, z, i) => { const c = ys[i] < 0.003 ? dk : sc; return [c.r, c.g, c.b]; }, m: new THREE.Matrix4().makeTranslation(sx * EYE[0], EYE[1], EYE[2]) }); };
    lid(1, S.fem ? 0.36 : 0.27, 'lids', true); lid(-1, 0.6, 'head', false);
    // Ohr
    const ear = loft([[-0.03, 0, 0, 0.004, 0.006, 0.006], [-0.02, 0, -0.002, 0.008, 0.012, 0.011], [0.005, 0.002, 0, 0.011, 0.015, 0.018], [0.024, 0.003, 0.003, 0.01, 0.014, 0.018], [0.034, 0.002, 0.004, 0.004, 0.008, 0.01]], 7, 8);
    B.add(ear, { c: S.skin, s: SKIN, b: 'head', m: new THREE.Matrix4().makeRotationY(sx * 0.35).setPosition(sx * (S.fem ? 0.096 : 0.101), HC + 0.003, 0.012) });
  }
}

function faceTexture(S) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), rnd = mulberry32(S.id + 3);
  const X = (x) => (x / 0.24 + 0.5) * 512, Y = (y) => (0.5 - y / 0.32) * 512, k = new THREE.Color(S.skin), css = (m, a = 1, r = 0, gg = 0, b = 0) => { const q = k.clone(); const s = q.getHex(THREE.SRGBColorSpace); return `rgba(${clamp(((s >> 16) & 255) * m + r, 0, 255) | 0},${clamp(((s >> 8) & 255) * m + gg, 0, 255) | 0},${clamp((s & 255) * m + b, 0, 255) | 0},${a})`; };
  g.fillStyle = css(1); g.fillRect(0, 0, 512, 512);
  const soft = (x, y, rx, ry, col) => { g.save(); g.translate(X(x), Y(y)); g.scale(rx / 0.24 * 512, ry / 0.32 * 512); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, col); r.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
  for (const s of [-1, 1]) { soft(s * 0.056, -0.028, 0.034, 0.03, css(1, 0.45, 18, -22, -20)); soft(s * 0.036, 0.02, 0.034, 0.026, css(0.66, 0.6, 6, 0, 0)); soft(s * 0.06, -0.068, 0.03, 0.035, css(0.82, 0.4)); soft(s * 0.056, 0.0, 0.02, 0.012, css(1.12, 0.4)); soft(s * 0.013, -0.037, 0.006, 0.004, css(0.4, 0.8)); }
  soft(0, -0.022, 0.016, 0.018, css(1.02, 0.5, 16, -10, -10)); soft(0, 0.075, 0.07, 0.04, css(1.06, 0.45)); soft(0, -0.092, 0.024, 0.007, css(0.75, 0.5)); soft(0, -0.14, 0.09, 0.03, css(0.7, 0.6));
  for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < 0.5 ? css(0.8, 0.07) : css(1.2, 0.06); g.beginPath(); g.arc(rnd() * 512, rnd() * 512, 1 + rnd() * 2.5, 0, 7); g.fill(); }
  if (S.stubble) for (let i = 0; i < 5200; i++) { const x = (rnd() - 0.5) * 0.2, y = -0.035 - rnd() * 0.12, ax = Math.abs(x); if ((ax < 0.052 && y > -0.05) || (ax < 0.024 && y > -0.083 && y < -0.054) || y > -0.03 - (0.085 - ax) * 0.5) continue; g.fillStyle = `rgba(40,28,20,${0.1 + rnd() * 0.16})`; g.fillRect(X(x), Y(y), 1.5, 3); }
  // Lippen
  const lip = S.fem ? css(0.8, 0.9, 34, -22, -12) : css(0.8, 0.75, 12, -12, -8);
  g.fillStyle = lip; g.beginPath(); g.moveTo(X(-0.027), Y(-0.069)); g.quadraticCurveTo(X(-0.013), Y(-0.054), X(0), Y(-0.0585)); g.quadraticCurveTo(X(0.013), Y(-0.054), X(0.027), Y(-0.069)); g.quadraticCurveTo(X(0), Y(S.fem ? -0.092 : -0.087), X(-0.027), Y(-0.069)); g.fill();
  g.strokeStyle = css(0.32, 0.9); g.lineWidth = 3; g.beginPath(); g.moveTo(X(-0.028), Y(-0.068)); g.quadraticCurveTo(X(0), Y(-0.0715), X(0.029), Y(-0.067)); g.stroke(); soft(0, -0.079, 0.012, 0.004, css(1.25, 0.35));
  // Augenbrauen aus einzelnen Härchen
  const hb = new THREE.Color(S.brow ?? S.hair).multiplyScalar(0.7).getStyle();
  for (const s of [-1, 1]) for (let i = 0; i < 150; i++) { const t = rnd(), th = (S.fem ? 0.0042 : 0.0068) * (1 - t * 0.6), x = 0.013 + t * 0.048, y = 0.0375 + Math.sin(t * 2.3) * (S.fem ? 0.011 : 0.006) - t * 0.004 + (rnd() - 0.5) * th * 2; g.strokeStyle = hb; g.globalAlpha = 0.75; g.lineWidth = 2; g.beginPath(); g.moveTo(X(s * x), Y(y)); g.lineTo(X(s * (x + 0.006)), Y(y + 0.0025 - t * 0.005)); g.stroke(); }
  g.globalAlpha = 1;
  if (S.scar) { g.strokeStyle = css(1.15, 0.9, 10, -14, -14); g.lineWidth = 4; g.beginPath(); g.moveTo(X(0.05), Y(0.062)); g.lineTo(X(0.062), Y(-0.03)); g.stroke(); g.strokeStyle = css(0.7, 0.5); g.lineWidth = 1.5; g.stroke(); }
  if (S.paint != null) { g.fillStyle = new THREE.Color(S.paint).getStyle(); g.globalAlpha = 0.85; for (const s of [-1, 1]) for (const d of [0, 0.013]) { g.beginPath(); g.moveTo(X(s * 0.034), Y(-0.013 - d)); g.lineTo(X(s * 0.078), Y(-0.004 - d)); g.lineTo(X(s * 0.078), Y(-0.011 - d)); g.lineTo(X(s * 0.034), Y(-0.02 - d)); g.fill(); } g.globalAlpha = 1; }
  // Auge (rechts oben im Atlas)
  const ex = 640, ey = 128; g.fillStyle = '#e9e4dc'; g.fillRect(512, 0, 256, 256); const ir = new THREE.Color(S.eye ?? 0x4a7a9a);
  const r1 = g.createRadialGradient(ex, ey, 10, ex, ey, 58); r1.addColorStop(0, ir.clone().multiplyScalar(1.5).getStyle()); r1.addColorStop(0.7, ir.getStyle()); r1.addColorStop(1, ir.clone().multiplyScalar(0.2).getStyle()); g.fillStyle = r1; g.beginPath(); g.arc(ex, ey, 58, 0, 7); g.fill();
  g.fillStyle = '#070606'; g.beginPath(); g.arc(ex, ey, 25, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(ex - 18, ey - 22, 11, 0, 7); g.fill();
  g.fillStyle = '#ffffff'; g.fillRect(768, 0, 256, 512); g.fillRect(512, 256, 512, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- Haare ----------
function scalp(a, e, off, fem) { const p = headPoint(a, e, fem), c = V(0, HC, 0), d = p.clone().sub(c).normalize(); return [p.addScaledVector(d, off), d]; }
function hairCap(B, S, thick, line = 0, fade = 0) { // Grundhaube mit Haaransatz
  const nA = B.q > 0.6 ? 44 : 20, nE = B.q > 0.6 ? 22 : 10, pos = [], idx = [], W = nA + 1, deep = [];
  for (let j = 0; j <= nE; j++) for (let i = 0; i <= nA; i++) {
    const a = (i / nA * 2 - 1) * Math.PI, aa = Math.abs(a), e = -0.75 + (j / nE) * (Math.PI / 2 + 0.748);
    const hl = line + (aa < 0.95 ? 0.56 - 0.1 * Math.cos(aa * 3.2) * (S.fem ? 0.4 : 1) : aa < 1.35 ? 0.56 - 0.72 * sst(0.95, 1.3, aa) : aa < 1.75 ? -0.16 + 0.34 * sst(1.35, 1.65, aa) : 0.18 - 0.72 * sst(1.75, 2.2, aa));
    const k = sst(hl - 0.05, hl + 0.16, e), t = thick * (1 - fade * sst(0.75, 0.1, e)), ridge = 1 + 0.16 * Math.sin(a * 17 + e * 4) * k; const [p] = scalp(a, e, -0.008 + k * (0.011 + t * ridge), S.fem); pos.push(p.x, p.y, p.z); deep.push(0.62 + 0.45 * sst(0, 1.2, e));
  }
  for (let j = 0; j < nE; j++) for (let i = 0; i < nA; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
  B.add(orient(pos, idx, W, nE), { c: S.hair, s: HAIR, b: 'head', cf: (x, y, z, i) => deep[i] });
}
function hair(B, S) {
  const rnd = mulberry32(S.id + 11), st = S.hairStyle, n = B.q > 0.6 ? 1 : B.q > 0.3 ? 0.5 : 0.3, lock = (a, e, len, w, flow, lift, bone = 'head', off = 0.012, stick = 1) => {
    const [p, d] = scalp(a, e, off, S.fem), f = flow.clone().addScaledVector(d, -flow.dot(d) * 0.8).normalize(), p1 = p.clone().addScaledVector(d, lift).addScaledVector(f, len * 0.5), p2 = p.clone().addScaledVector(d, lift * 0.5).addScaledVector(f, len); if (stick) for (const [q, h] of [[p1, lift + off], [p2, lift * 0.35 + off]]) { const v = q.clone().sub(V(0, HC, 0)).normalize(); q.copy(scalp(Math.atan2(v.x, -v.z), Math.asin(clamp(v.y * 0.97, -1, 1)), h, S.fem)[0]); } const t = 0.78 + rnd() * 0.5;
    B.add(strand(p, p1, p2, w, w * 0.42, d, 5), { c: S.hair, s: HAIR, b: bone, cf: (x, y, z) => t * (0.75 + 0.35 * sst(HC - 0.05, HC + 0.17, y)) }); };
  if (st === 'none') return;
  if (st === 'buzz') { hairCap(B, S, 0.004, 0, 0.5); return; }
  if (st === 'swept') { hairCap(B, S, 0.012, 0, 0.75); for (let i = 0; i < 46 * n; i++) { const a = (rnd() * 2 - 1) * 1.25, e = 0.66 + rnd() * 0.8; lock(a, e, 0.05 + rnd() * 0.04, 0.013 + rnd() * 0.007, V(0.75, 0.15, 0.55 - (e < 0.9 ? 0.5 : 0)), 0.03 + (1.5 - e) * 0.016); } }
  if (st === 'crop') { hairCap(B, S, 0.014, 0, 0.6); for (let i = 0; i < 44 * n; i++) { const a = (rnd() * 2 - 1) * 2.4, e = 0.75 + rnd() * 0.75; lock(a, e, 0.03 + rnd() * 0.02, 0.011 + rnd() * 0.005, V(rnd() - 0.5, 0.3, -0.9), 0.016); } }
  if (st === 'mohawk') { hairCap(B, S, 0.004, 0, 0.8); for (let i = 0; i < 40 * n; i++) { const k = i / (40 * n), a = k < 0.5 ? (rnd() - 0.5) * 0.5 : Math.PI + (rnd() - 0.5) * 0.5, e = k < 0.5 ? 0.62 + k * 1.8 : 1.5 - (k - 0.5) * 1.9; lock(a, e, 0.045 + rnd() * 0.03, 0.013, V((rnd() - 0.5) * 0.5, 1, 0.7), 0.06 * (1.1 - Math.abs(k - 0.4)), 'head', 0.004, 0); } }
  if (st === 'meow') { // fransiger Pony, spitze Seitensträhnen, langes Nackenhaar
    hairCap(B, S, 0.018, 0);
    const tuft = (a, b, c, w, t = 1) => B.add(strand(V(...a), V(...b), V(...c), w, 0.002, V(0, 0, -1), 7, 0.3), { c: S.hair, s: HAIR, b: 'head', cf: () => t });
    [[-0.085, 0.0], [-0.052, 0.035], [-0.014, -0.025], [0.02, 0.05], [0.056, 0.03], [0.088, -0.005]].forEach(([x, y], i) => tuft([x * 0.35, HC + 0.155, -0.075], [x * 0.8, HC + 0.11, -0.155], [x, HC + y, -0.132], 0.028, 0.9 + (i % 3) * 0.12));
    for (const s of [-1, 1]) {
      tuft([s * 0.07, HC + 0.11, -0.08], [s * 0.135, HC, -0.1], [s * 0.095, HC - 0.2, -0.09], 0.03);
      tuft([s * 0.09, HC + 0.09, -0.02], [s * 0.16, HC - 0.03, -0.02], [s * 0.15, HC - 0.17, 0], 0.035, 0.85);
    }
    for (let i = 0; i < 11; i++) { const k = i / 5 - 1; tuft([k * 0.07, HC + 0.11, 0.09], [k * 0.15, HC - 0.04, 0.17], [k * 0.17, HC - 0.3 + (i % 2) * 0.07, 0.14], 0.04, 0.78 + (i % 3) * 0.14); }
    tuft([0, HC + 0.16, 0], [0.01, HC + 0.22, -0.01], [0.045, HC + 0.205, -0.02], 0.009, 1.15);
  }
  if (st === 'bob' || st === 'long') {
    hairCap(B, S, 0.017, 0); const L = st === 'long' ? 0.21 : 0.115;
    for (let i = 0; i < 64 * n; i++) { const s = rnd() < 0.5 ? -1 : 1, a = s * (1.0 + rnd() * 2.1), e = 0.1 + rnd() * 0.55, [p, d] = scalp(a, e, 0.016, S.fem), side = Math.abs(a) < 1.45, t = 0.78 + rnd() * 0.45, end = V(p.x * (st === 'long' ? 1.02 : 0.98) + s * 0.006, HC - 0.035 - L + (side && st === 'long' ? 0.05 : 0) + rnd() * 0.03, p.z * (st === 'long' ? 0.8 : 0.85) + (side ? 0.012 : 0.004)), mid = V(p.x * 1.2, (p.y + end.y) / 2 + 0.01, p.z * 1.14);
      B.add(strand(p, mid, end, 0.017 + rnd() * 0.009, 0.008, d, 6, 0.12), { c: S.hair, s: HAIR, b: 'head', cf: (x, y) => t * (0.62 + 0.45 * sst(HC - 0.17, HC + 0.12, y)) }); }
    for (let i = 0; i < 18 * n; i++) { const s = i % 3 ? 1 : -1; lock(s * (0.1 + rnd() * 0.7), 0.8 + rnd() * 0.25, 0.09 + rnd() * 0.04, 0.017, V(s * 1, -0.55, 0.25), 0.016, 'head', 0.015); }
    for (let i = 0; i < 22 * n; i++) lock((rnd() * 2 - 1) * 3, 0.95 + rnd() * 0.5, 0.08, 0.018, V(rnd() - 0.5, -0.4, 0.5), 0.014);
  }
  if (st === 'braid') {
    hairCap(B, S, 0.012, 0); for (let i = 0; i < 42 * n; i++) { const a = (rnd() * 2 - 1) * 1.7, e = 0.45 + rnd() * 0.9; lock(a, e, 0.09, 0.014, V(-Math.sin(a) * 0.35, 0.3, 1), 0.012); }
    for (let i = 0; i < 9; i++) { const y = HEAD_Y + 0.185 - 0.012 - i * 0.033, z = 0.125 + Math.sin(i * 0.34) * 0.035, r = 0.026 * (1 - i * 0.065); for (const s of [-1, 1]) B.add(strand(V(s * r * 1.25, y + 0.02, z), V(s * r * 1.1, y, z + 0.012), V(-s * r * 0.3, y - 0.03, z), r * 0.85, r * 0.75, V(0, 0, 1), 5, 0.3), { c: i === 8 ? S.accent : S.hair, s: HAIR, b: 'pony', cf: () => 0.8 + rnd() * 0.3 }); }
  }
}

// ---------- Kopfbedeckungen ----------
function shell(B, o, eMin, off, fem, nA = 32, nE = 14, fn) { const pos = [], idx = [], W = nA + 1; for (let j = 0; j <= nE; j++) for (let i = 0; i <= nA; i++) { const a = (i / nA * 2 - 1) * Math.PI, e0 = typeof eMin === 'function' ? eMin(Math.abs(a)) : eMin, e = e0 + (j / nE) * (Math.PI / 2 - 0.002 - e0), y = Math.max(e, -0.2), c = Math.cos(e), s = Math.sin(e), k = fn ? fn(a, e, j / nE) : 0; void y; pos.push(Math.sin(a) * c * (0.106 + off + k), HC + s * (0.15 + off + k), -Math.cos(a) * c * (0.124 + off + k)); }
  for (let j = 0; j < nE; j++) for (let i = 0; i < nA; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); } B.add(orient(pos, idx, W, nE), { b: 'head', ...o }); }
function headgear(B, S) {
  const hd = { b: 'head' };
  const band = (y, h, grow, o, tilt = 0) => { const g = loft([[y - h, 0, 0, 0.1, 0.117, 0.126, 2.1], [y, 0, 0, 0.102, 0.119, 0.128, 2.1], [y + h, 0, 0, 0.1, 0.117, 0.126, 2.1]], 4, 28, { grow }); if (tilt) { g.translate(0, -y, 0); g.rotateX(tilt); g.translate(0, y, 0); } B.add(g, { ...hd, ...o }); };
  const goggles = (y, z, c, lens, tilt) => { for (const s of [-1, 1]) { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2 + tilt, 0, s * -0.22, 'YXZ')); m.setPosition(s * 0.037, y, z); B.add(new THREE.CylinderGeometry(0.029, 0.034, 0.026, 18), { ...hd, c, s: HARD, m }); const m2 = m.clone(); m2.setPosition(s * 0.037 + s * 0.002, y + Math.sin(tilt) * 0.012, z - 0.0125); B.add(new THREE.SphereGeometry(0.025, 14, 6, 0, 6.3, 0, 1.3).scale(1, 0.4, 1), { ...hd, c: lens, s: S.glowLens ? GLOW : GLOSS, m: new THREE.Matrix4().makeRotationX(-Math.PI / 2 + tilt).setPosition(s * 0.039, y, z - 0.011) }); } B.box(0.02, 0.012, 0.016, 0, y, z - 0.004, { ...hd, c, s: HARD }, 0.004); };
  const gear = S.gear;
  if (gear === 'catears') for (const s of [-1, 1]) {
    const m = new THREE.Matrix4().makeRotationZ(-s * 0.4).setPosition(s * 0.082, HC + 0.175, 0);
    B.add(new THREE.ConeGeometry(0.052, 0.12, 4).scale(1, 1, 0.55), { ...hd, c: 0x3a2620, s: HAIR, m });
    B.add(new THREE.ConeGeometry(0.03, 0.08, 4).scale(1, 1, 0.3).translate(0, -0.012, -0.022), { ...hd, c: 0xf0e4dc, s: HAIR, m: m.clone() });
  }
  if (gear === 'horns') { // Krone aus Basalt mit glühenden Spitzen
    band(HC + 0.085, 0.02, 0.018, { c: S.helmet, s: HARD }, 0.1); band(HC + 0.085, 0.004, 0.024, { c: 0xff5a10, s: GLOW }, 0.1);
    for (const s of [-1, 1]) { const a = V(s * 0.1, HC + 0.1, -0.05), m = V(s * 0.2, HC + 0.15, -0.07), e = V(s * 0.17, HC + 0.3, -0.12); B.add(strand(a, m, e, 0.03, 0.026, V(0, 0, 1), 10, 0.25), { ...hd, c: S.helmet, s: HARD }); const p = V(s * 0.182, HC + 0.235, -0.1); B.add(strand(p, V(s * 0.181, HC + 0.28, -0.112), V(s * 0.168, HC + 0.325, -0.128), 0.013, 0.012, V(0, 0, 1), 6, 0.1), { ...hd, c: 0xff5a10, s: GLOW });
      for (let i = 0; i < 3; i++) { const x = s * (0.028 + i * 0.033); B.add(new THREE.ConeGeometry(0.014, 0.075 - i * 0.012, 5), { ...hd, c: S.helmet, s: HARD, m: new THREE.Matrix4().makeRotationX(0.15).setPosition(x, HC + 0.135, -0.128 + i * 0.012) }); } }
  }
  if (gear === 'helmet') {
    shell(B, { c: S.helmet, s: HARD, cf: (x, y) => 0.8 + 0.3 * sst(HC, HC + 0.17, y) }, (a) => (a < 0.9 ? 0.42 : 0.42 - 0.5 * sst(0.9, 1.5, a)), 0.027, S.fem, 36, 14, (a, e, t) => (t < 0.08 ? 0.006 : 0) + 0.004 * Math.max(0, Math.cos(a * 2)) * Math.cos(e));
    band(HC + 0.062, 0.011, 0.031, { c: 0x23211e, s: CLOTH }); B.box(0.05, 0.045, 0.02, 0, HC + 0.112, -0.137, { ...hd, c: 0x2a2c2e, s: HARD }, 0.006, -0.35);
    for (const s of [-1, 1]) { B.box(0.012, 0.03, 0.1, s * 0.137, HC + 0.042, 0.01, { ...hd, c: 0x2a2c2e, s: HARD }, 0.004); B.add(strand(V(s * 0.112, HC + 0.03, -0.012), V(s * 0.108, HC - 0.06, -0.03), V(s * 0.015, HC - 0.142, -0.085), 0.0075, 0.003, V(s, 0, -0.3), 7, 0.9), { ...hd, c: 0x2a2620, s: CLOTH }); }
    goggles(HC + 0.085, -0.15, 0x26282a, S.accent, 0.25);
  } else if (gear === 'pilot') {
    shell(B, { c: S.helmet, s: LEATHER, cf: (x, y) => 0.85 + 0.25 * sst(HC, HC + 0.17, y) }, (a) => (a < 0.8 ? 0.5 : 0.5 - 1.05 * sst(0.8, 1.35, a)), 0.014, S.fem, 36, 18, (a) => 0.003 * Math.abs(Math.sin(a * 3)));
    for (const s of [-1, 1]) { B.add(new THREE.CylinderGeometry(0.034, 0.038, 0.024, 16), { ...hd, c: 0x35363a, s: HARD, m: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.117, HC, 0.012) }); B.add(new THREE.CylinderGeometry(0.02, 0.02, 0.028, 14), { ...hd, c: S.accent, s: HARD, m: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.119, HC, 0.012) }); }
    band(HC + 0.07, 0.012, 0.016, { c: 0x1c1a19, s: CLOTH }); goggles(HC + 0.08, -0.135, 0x8a6a3a, S.accent, 0.3);
  } else if (gear === 'hood') {
    shell(B, { c: S.helmet, s: CLOTH, cf: (x, y, z) => (z < -0.08 ? 0.75 : 1) }, (a) => (a < 0.75 ? 0.62 : 0.62 - 1.75 * sst(0.75, 1.15, a)), 0.03, S.fem, 40, 22, (a, e, t) => (t < 0.06 ? 0.007 : 0) + 0.004 * Math.sin(e * 9 + a * 2) + (Math.abs(a) > 2.4 ? 0.012 : 0));
    // Maske und Schutzbrille
    const mask = loft([[HC - 0.135, 0, 0, 0.07, 0.1, 0.06], [HC - 0.1, 0, 0, 0.088, 0.122, 0.06], [HC - 0.05, 0, 0, 0.098, 0.128, 0.06], [HC - 0.018, 0, 0, 0.1, 0.12, 0.06]], 9, 28, { cap: false, fn: (s, a, ca, sa) => (sa < 0 ? 0.012 * Math.exp(-((ca / 0.16) ** 2)) : 0) }); B.add(mask, { ...hd, c: 0x24242c, s: CLOTH }); for (const s of [-1, 1]) B.add(new THREE.CylinderGeometry(0.017, 0.02, 0.018, 12), { ...hd, c: 0x3a3a46, s: HARD, m: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2, 0, s * -0.7, 'YXZ')).setPosition(s * 0.05, HC - 0.075, -0.112) });
    goggles(HC + 0.02, -0.118, 0x2a2a34, S.accent, 0);
  } else if (gear === 'plate') { // weiße Schutzmaske mit Visier
    shell(B, { c: S.helmet, s: HARD }, (a) => (a < 1 ? 0.3 : 0.3 - 0.75 * sst(1, 1.5, a)), 0.02, S.fem, 36, 16, (a, e) => 0.006 * Math.exp(-((a / 0.16) ** 2)) * Math.cos(e));
    const m = loft([[HC - 0.15, 0, 0, 0.05, 0.1, 0.02, 2.6], [HC - 0.11, 0, 0, 0.083, 0.132, 0.02, 2.4], [HC - 0.05, 0, 0, 0.11, 0.138, 0.03, 2.3], [HC - 0.005, 0, 0, 0.12, 0.134, 0.04, 2.2]], 10, 32, { fn: (s, a, ca, sa) => (sa < 0 ? 0.008 * Math.exp(-((ca / 0.2) ** 2)) : 0) }); B.add(m, { ...hd, c: S.helmet, s: HARD });
    B.add(loft([[HC - 0.008, 0, 0, 0.112, 0.13, 0.05, 2.3], [HC + 0.02, 0, 0, 0.114, 0.136, 0.05, 2.3], [HC + 0.052, 0, 0, 0.113, 0.134, 0.05, 2.3]], 5, 32), { ...hd, c: 0x0c0e12, s: GLOSS });
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) B.box(0.006, 0.026, 0.01, s * (0.02 + i * 0.013), HC - 0.095, -0.139 + i * 0.004, { ...hd, c: 0x1a1c20, s: HARD }, 0.002); B.box(0.014, 0.05, 0.05, s * 0.122, HC - 0.02, 0, { ...hd, c: 0x2a2d33, s: HARD }, 0.005); }
  } else if (gear === 'headset') {
    for (const s of [-1, 1]) { B.add(new THREE.CylinderGeometry(0.032, 0.036, 0.03, 18), { ...hd, c: 0x22252c, s: HARD, m: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.118, HC + 0.004, 0.012) }); B.add(new THREE.CylinderGeometry(0.02, 0.02, 0.034, 16), { ...hd, c: S.accent, s: GLOW, m: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.12, HC + 0.004, 0.012) }); }
    const arc = new THREE.TorusGeometry(0.128, 0.008, 6, 28, Math.PI).scale(1, 1.36, 1.8); B.add(arc, { ...hd, c: 0x22252c, s: HARD, m: new THREE.Matrix4().makeTranslation(0, HC + 0.012, 0.012) }); B.add(strand(V(-0.118, HC - 0.01, 0), V(-0.115, HC - 0.07, -0.08), V(-0.03, HC - 0.08, -0.134), 0.004, 0.004, V(0, 1, 0), 7, 0.9), { ...hd, c: 0x22252c, s: HARD });
  } else if (gear === 'band') { band(HC + 0.078, 0.017, 0.012, { c: S.accent, s: CLOTH }, 0.14); for (const s of [-1, 1]) B.add(strand(V(s * 0.012, HC + 0.06, 0.15), V(s * 0.03, HC + 0.02, 0.175), V(s * 0.04, HC - 0.05, 0.16), 0.013, 0.003, V(0, 0, 1), 5, 0.5), { ...hd, c: S.accent, s: CLOTH }); }
}

// ---------- Körper ----------
function buildBody(B, S) {
  const F = S.fem, hi = B.q > 0.6, R = (n) => Math.max(3, Math.round(n * (hi ? 1 : B.q > 0.3 ? 0.45 : 0.3))), J = F ? 0.245 : 0.27, pants = S.camo ? CAMO : CLOTH;
  const wr = (amp, f = 60) => (s, a) => amp * (Math.sin(s * f + Math.sin(a * 2 + s * 14) * 2) * 0.6 + Math.sin(s * f * 0.47 + a * 3) * 0.4); // Stofffalten
  const torso = F
    ? [[0.83, 0, 0.005, 0.12, 0.08, 0.1, 2.3], [0.89, 0, 0.005, 0.165, 0.1, 0.13, 2.2], [0.97, 0, 0.002, 0.158, 0.098, 0.118], [1.05, 0, 0, 0.128, 0.09, 0.088], [1.12, 0, 0, 0.12, 0.089, 0.083], [1.22, 0, 0, 0.14, 0.104, 0.094], [1.31, 0, 0, 0.162, 0.136, 0.104, 2.2], [1.38, 0, 0, 0.172, 0.138, 0.108, 2.2], [1.46, 0, 0.004, 0.19, 0.102, 0.108, 2.2], [1.515, 0, 0.01, 0.195, 0.072, 0.09], [1.55, 0, 0.014, 0.13, 0.056, 0.074], [1.59, 0, 0.014, 0.054, 0.048, 0.054], [1.66, 0, 0.008, 0.047, 0.044, 0.05], [1.7, 0, 0.004, 0.05, 0.045, 0.054]]
    : [[0.83, 0, 0.005, 0.12, 0.085, 0.1, 2.3], [0.89, 0, 0.005, 0.163, 0.105, 0.125, 2.3], [0.97, 0, 0.002, 0.16, 0.108, 0.112, 2.2], [1.05, 0, 0, 0.15, 0.104, 0.098, 2.2], [1.14, 0, 0, 0.155, 0.11, 0.1, 2.2], [1.25, 0, 0, 0.178, 0.126, 0.114, 2.3], [1.36, 0, 0, 0.2, 0.142, 0.127, 2.4], [1.44, 0, 0.004, 0.214, 0.132, 0.13, 2.4], [1.515, 0, 0.012, 0.222, 0.092, 0.112, 2.2], [1.56, 0, 0.016, 0.15, 0.068, 0.09], [1.59, 0, 0.016, 0.076, 0.06, 0.07], [1.66, 0, 0.008, 0.062, 0.056, 0.062], [1.7, 0, 0.004, 0.06, 0.054, 0.062]];
  const tw = (x, y) => { const k = sst(0.94, 1.1, y); if (y > 1.62) { const h = sst(1.62, 1.69, y); return [['spine', 1 - h], ['head', h]]; } return [['hips', 1 - k], ['spine', k]]; };
  const tAo = (x, y, z) => (0.72 + 0.34 * sst(0.95, 1.45, y)) * (z < 0 ? 1 : 0.92);
  B.add(loft(torso, R(8), R(26), { from: S.collar === 'low' ? 1.5 : 1.578, to: 1.7, cap: false }), { c: S.skin, s: SKIN, w: tw, cf: (x, y) => 0.66 + 0.34 * sst(1.67, 1.56, y) });
  const neckline = S.collar === 'low' ? 1.535 : 1.585; B.add(loft(torso, R(30), R(28), { from: S.meow ? 1.23 : 1.02, to: neckline, grow: 0.007, cap: false, fn: wr(0.0022, 55) }), { c: S.top, s: CLOTH, w: tw, cf: tAo });
  if (S.meow) B.add(loft(torso, R(10), R(28), { from: 1.0, to: 1.235, grow: 0.002, cap: false }), { c: S.skin, s: SKIN, w: tw, cf: tAo });
  B.add(loft(torso, R(14), R(26), { from: 0.84, to: 1.015, grow: 0.009, fn: wr(0.002) }), { c: S.pants, s: pants, w: tw, cf: (x, y) => 0.7 + 0.3 * sst(0.84, 0.96, y) });
  for (const s of [-1, 1]) { const e = new THREE.SphereGeometry(1, hi ? 16 : 8, hi ? 12 : 6).scale(F ? 0.066 : 0.078, F ? 0.05 : 0.06, F ? 0.068 : 0.085); B.add(e, { c: S.meow ? S.skin : S.top, s: S.meow ? SKIN : CLOTH, b: 'spine', m: new THREE.Matrix4().makeRotationZ(-s * 0.35).setPosition(s * (F ? 0.172 : 0.19), F ? 1.492 : 1.49, 0.006) }); }
  // Punkt auf der Körperoberfläche (Höhe y, Winkel a: 0 = vorne) mit Normale
  const onBody = (y, a, off) => { let i = 0; while (i < torso.length - 2 && y > torso[i + 1][0]) i++; const p = torso[i], q = torso[i + 1], t = clamp((y - p[0]) / (q[0] - p[0])), k = p.map((v, j) => v + ((q[j] ?? 2) - v) * t), e = 2 / (k[6] || 2), ca = Math.sin(a), sa = -Math.cos(a), P = (o) => V(Math.sign(ca) * Math.abs(ca) ** e * (k[3] + o), y, k[2] + Math.sign(sa) * Math.abs(sa) ** e * ((sa < 0 ? k[4] : k[5]) + o)), A0 = P(off), N = P(off + 0.02).sub(A0).normalize(); return [A0, N]; };
  B.onBody = onBody;
  // Kragen / Schal
  const nk = [[1.545, 0, 0.012, 0.098, 0.07, 0.088], [1.575, 0, 0.012, 0.082, 0.072, 0.08], [1.605, 0, 0.006, 0.076, 0.074, 0.076], [1.63, 0, 0.004, 0.072, 0.07, 0.074]];
  if (S.collar === 'scarf') { const sk = [[1.5, 0, -0.005, 0.13, 0.12, 0.1], [1.54, 0, 0, 0.125, 0.115, 0.112], [1.585, 0, 0.004, 0.102, 0.1, 0.1], [1.62, 0, 0.004, 0.085, 0.088, 0.086], [1.638, 0, 0.004, 0.072, 0.074, 0.074]]; B.add(loft(sk, R(16), R(30), { fn: wr(0.005, 130), grow: F ? -0.01 : 0 }), { c: S.accent, s: CLOTH, b: 'spine', cf: (x, y) => 0.7 + 0.35 * sst(1.5, 1.62, y) }); }
  if (S.collar === 'high') B.add(loft(nk, R(6), R(24), { cap: false, grow: F ? -0.008 : 0.004 }), { c: S.top, s: CLOTH, b: 'spine', cf: () => 0.85 });
  if (S.collar === 'low') B.add(loft(torso, 2, R(26), { from: 1.525, to: 1.545, grow: 0.01, cap: false }), { c: S.top, s: CLOTH, b: 'spine', cf: () => 0.7 });

  // Weste mit Taschen
  if (S.vest != null) {
    const vf = (s, a, ca) => (Math.abs(ca) > 0.86 ? -0.004 : 0); B.add(loft(torso, R(20), R(30), { from: 1.09, to: 1.455, grow: 0.021, fn: vf }), { c: S.vest, s: S.vestHard ? HARD : CLOTH, b: 'spine', cf: (x, y, z) => tAo(x, y, z) * (Math.abs(x) > (F ? 0.125 : 0.15) ? 0.7 : 1) });
    const zf = F ? -0.148 : -0.155; B.box(F ? 0.19 : 0.23, 0.17, 0.024, 0, 1.345, zf - 0.002, { c: S.vest, s: S.vestHard ? HARD : CLOTH, b: 'spine', cf: () => 1.08 }, 0.02, F ? 0.02 : 0.06);
    for (const s of [-1, 1]) { B.add(strand(V(s * 0.1, 1.42, zf + 0.012), V(s * 0.118, 1.58, -0.03), V(s * 0.1, 1.43, 0.14), 0.026, 0.009, V(0, 1, 0), 9, 0.95), { c: S.vest, s: CLOTH, b: 'spine', cf: () => 0.85 }); B.box(0.034, 0.022, 0.012, s * 0.103, 1.475, -0.112, { c: 0x8a8f94, s: STEEL, b: 'spine' }, 0.004, -0.5); }
    for (const x of F ? [-0.062, 0, 0.062] : [-0.073, 0, 0.073]) { B.box(0.058, 0.098, 0.034, x, 1.175, (F ? -0.115 : -0.14), { c: S.vest, s: CLOTH, b: 'spine', cf: (X, y) => 0.78 + 0.3 * sst(1.12, 1.22, y) }, 0.009); B.box(0.06, 0.034, 0.039, x, 1.214, (F ? -0.117 : -0.142), { c: S.vest, s: CLOTH, b: 'spine', cf: () => 0.68 }, 0.007); B.box(0.013, 0.012, 0.006, x, 1.203, (F ? -0.138 : -0.163), { c: 0xb09a60, s: STEEL, b: 'spine' }, 0.003); }
    B.box(0.05, 0.02, 0.008, -0.055, 1.395, zf - 0.016, { c: S.accent, s: CLOTH, b: 'spine' }, 0.003); for (let i = 0; i < 2; i++) B.box(F ? 0.17 : 0.2, 0.012, 0.006, 0, 1.33 - i * 0.035, zf - 0.016, { c: 0x25241f, s: CLOTH, b: 'spine' }, 0.002);
    B.box(0.03, 0.07, 0.028, F ? 0.1 : 0.115, 1.41, zf + 0.004, { c: 0x22252a, s: HARD, b: 'spine' }, 0.006); B.add(new THREE.CylinderGeometry(0.003, 0.004, 0.09, 6), { c: 0x16181a, s: HARD, b: 'spine', m: new THREE.Matrix4().makeTranslation(F ? 0.108 : 0.123, 1.485, zf + 0.008) });
  }
  if (S.jacket) { // offene Jacke: Reißverschluss, Saum, Aufschlag
    B.add(loft(torso, R(5), R(28), { from: 1.0, to: 1.045, grow: 0.018 }), { c: S.top, s: CLOTH, w: tw, cf: () => 0.72 });
    if (S.vest == null) {
      B.add(ribbon(Array.from({ length: 16 }, (_, i) => onBody(1.0 + i * 0.037, 0, 0.0085)), 0.012, 0.0035), { c: S.top, s: CLOTH, w: tw, cf: () => 0.6 }); B.add(ribbon(Array.from({ length: 16 }, (_, i) => onBody(1.0 + i * 0.037, 0, 0.0115)), 0.0048, 0.003), { c: 0xb8a878, s: STEEL, w: tw });
      for (const s of [-1, 1]) { const [p] = onBody(1.365, s * 0.5, 0.009); B.box(0.066, 0.06, 0.014, p.x, p.y, p.z, { c: S.top, s: CLOTH, b: 'spine', cf: () => 0.85 }, 0.006, 0, s * -0.3); B.box(0.069, 0.02, 0.017, p.x, p.y + 0.024, p.z, { c: S.top, s: CLOTH, b: 'spine', cf: () => 0.68 }, 0.005, 0, s * -0.3); B.add(ribbon(Array.from({ length: 10 }, (_, i) => onBody(1.05 + i * 0.045, s * (1.05 - i * 0.02), 0.008)), 0.004, 0.003), { c: S.top, s: CLOTH, w: tw, cf: () => 0.6 }); }
    }
  }
  // Gurt quer über die Brust
  if (S.sash) {
    const path = (t, o) => { const a = -0.95 + t * Math.PI * 2, y = 1.3 + 0.19 * Math.cos(t * Math.PI * 2 - 0.15); return onBody(y, a, o); };
    B.add(ribbon(Array.from({ length: 37 }, (_, i) => path(i / 36, 0.012)), 0.021, 0.005), { c: S.sash, s: LEATHER, b: 'spine' });
    for (let i = 0; i < 9; i++) { const [p, n] = path(0.035 + i * 0.027, 0.024), q = path(0.045 + i * 0.027, 0.024)[0].sub(p).normalize(), up = n.clone().cross(q).normalize(); B.add(new THREE.CapsuleGeometry(0.0068, 0.032, 3, 8), { c: 0xc89a3c, s: STEEL, b: 'spine', m: new THREE.Matrix4().makeBasis(up.clone().cross(n), up, n).setPosition(p) }); }
  }

  // Gürtel, Schnalle, Taschen
  B.add(loft(torso, 3, R(28), { from: 0.985, to: 1.03, grow: 0.018 }), { c: S.belt ?? 0x2c2219, s: LEATHER, b: 'hips' });
  B.box(0.062, 0.05, 0.016, 0, 1.008, -0.13, { c: 0xa8a294, s: STEEL, b: 'hips' }, 0.006); B.box(0.036, 0.026, 0.02, 0, 1.008, -0.132, { c: 0x3a342a, s: STEEL, b: 'hips' }, 0.004);
  if (!S.meow) for (const [x, z, ry, w] of [[0.145, -0.055, -1.0, 0.07], [0.165, 0.035, -1.7, 0.08], [-0.16, 0.03, 1.65, 0.085]]) { B.box(w, 0.085, 0.045, x * (F ? 0.96 : 1.04), 0.985, z * 1.2, { c: S.pouch ?? 0x4a4436, s: CLOTH, b: 'hips', cf: (X, y) => 0.8 + 0.25 * sst(0.95, 1.02, y) }, 0.011, 0, ry); B.box(w + 0.004, 0.032, 0.05, x * (F ? 0.96 : 1.04), 1.018, z * 1.2, { c: S.pouch ?? 0x4a4436, s: CLOTH, b: 'hips', cf: () => 0.7 }, 0.008, 0, ry); }

  // Arme
  const A = F ? [[1.56, 0.012, 0.014], [1.55, 0.034, 0.036], [1.52, 0.051, 0.056], [1.48, 0.055, 0.06], [1.43, 0.05, 0.054], [1.34, 0.046, 0.051], [1.25, 0.039, 0.042], [1.18, 0.042, 0.044], [1.08, 0.034, 0.036], [1.0, 0.026, 0.03], [0.965, 0.024, 0.03]] : [[1.572, 0.015, 0.018], [1.56, 0.044, 0.048], [1.525, 0.066, 0.073], [1.48, 0.072, 0.079], [1.43, 0.065, 0.072], [1.34, 0.061, 0.07], [1.25, 0.049, 0.054], [1.18, 0.055, 0.058], [1.08, 0.045, 0.047], [1.0, 0.033, 0.037], [0.965, 0.03, 0.036]];
  for (const s of [-1, 1]) {
    const L = s < 0 ? 'L' : 'R', ak = A.map(([y, rx, rz]) => [y, s * (J - (F ? 0.034 : 0.036) * sst(1.46, 1.565, y)), 0.004, rx, rz, rz * (y < 1.24 ? 0.92 : 1.02)]), aw = (x, y) => { if (y > 1.5) { const k = 0.42 * sst(1.5, 1.58, y); return [['arm' + L, 1 - k], ['spine', k]]; } if (y > 1.1) { const k = sst(1.29, 1.19, y); return [['arm' + L, 1 - k], ['elbow' + L, k]]; } const k = sst(1.02, 0.965, y); return [['elbow' + L, 1 - k], ['hand' + L, k]]; };
    B.add(loft(ak, R(30), R(16), { from: S.sleeve ? 1.49 : undefined }), { c: S.skin, s: SKIN, w: aw, cf: (x, y, z) => 0.82 + 0.2 * sst(-s * 0.2, 0.3, (x - s * J) * s * 8) });
    const sl = S.sleeve; // 0 = ärmellos, 1 = kurz, 2 = hochgekrempelt, 3 = lang
    if (sl) { const end = [0, 1.36, 1.15, 1.015][sl]; B.add(loft(ak, R(sl > 1 ? 34 : 14), R(18), { from: S.meow ? 1.43 : F ? 1.558 : 1.57, to: end, grow: sl === 1 ? 0.009 : 0.011, cap: true, fn: (y, a) => (sl > 1 ? 0.0046 : 0.002) * (Math.sin(y * 75 + Math.sin(a * 2 + y * 14) * 2) * 0.6 + Math.sin(y * 35 + a * 3) * 0.4) * sst(1.5, 1.38, y) }), { c: S.sleeveCol ?? S.top, s: CLOTH, w: aw, cf: (x, y) => 0.74 + 0.3 * sst(1.0, 1.5, y) }); if (sl < 3) B.add(loft(ak, 3, R(18), { from: end + 0.035, to: end - 0.004, grow: 0.018 }), { c: S.sleeveCol ?? S.top, s: CLOTH, w: aw, cf: () => 0.72 }); else B.add(loft(ak, 3, R(16), { from: 1.035, to: 1.0, grow: 0.013 }), { c: S.sleeveCol ?? S.top, s: CLOTH, w: aw, cf: () => 0.62 }); }
    if (S.shoulder === 2 || S.shoulder === s) { for (let i = 0; i < 2; i++) B.add(loft([[1.6 - i * 0.05, s * (J + 0.004), 0.004, 0.03, 0.03, 0.03, 2.6], [1.585 - i * 0.05, s * (J + 0.006), 0.004, 0.075, 0.078, 0.078, 2.6], [1.53 - i * 0.05, s * (J + 0.012), 0.004, 0.089, 0.094, 0.094, 2.7], [1.49 - i * 0.05, s * (J + 0.016), 0.004, 0.09, 0.094, 0.094, 2.7]], R(8), R(20), { grow: F ? -0.016 : 0 }), { c: i ? S.armor : S.armor, s: HARD, b: 'arm' + L, cf: () => (i ? 0.8 : 1.05) }); }
    if (S.armband != null && s < 0) B.add(loft(ak, 3, R(18), { from: 1.44, to: 1.395, grow: sl ? 0.02 : 0.008, fn: wr(0.003, 160) }), { c: S.armband, s: CLOTH, b: 'arm' + L });
    if (S.elbow) B.add(loft([[1.285, s * J, 0.012, 0.03, 0.02, 0.045], [1.25, s * J, 0.01, 0.052, 0.02, 0.07, 2.4], [1.21, s * J, 0.01, 0.05, 0.02, 0.066, 2.4], [1.18, s * J, 0.012, 0.03, 0.02, 0.05]], R(8), R(14), { grow: F ? -0.002 : 0.008 }), { c: S.armor ?? 0x33363a, s: HARD, b: 'elbow' + L });
    // Handschuh: Stulpe, Handfläche, Finger in Griffhaltung
    const gl = S.glove ?? 0x2a2a2c, hk = F ? 0.88 : 1, hb = 'hand' + L, x0 = s * J; B.add(loft(ak, 5, R(16), { from: 1.05, to: 0.985, grow: 0.0075 }), { c: gl, s: LEATHER, w: aw }); B.add(loft(ak, 2, R(16), { from: 1.035, to: 1.018, grow: 0.0105 }), { c: S.accent, s: CLOTH, b: 'elbow' + L, cf: () => 0.8 });
    B.add(loft([[0.99, x0, 0, 0.024, 0.03, 0.03, 2.4], [0.96, x0, 0, 0.023, 0.04, 0.036, 2.6], [0.925, x0 - s * 0.003, 0, 0.021, 0.043, 0.041, 2.8], [0.898, x0 - s * 0.006, 0, 0.016, 0.04, 0.04, 2.8]], R(9), R(16), { grow: F ? -0.003 : 0.001 }), { c: gl, s: LEATHER, b: hb });
    B.box(0.01, 0.034, 0.062 * hk, x0 + s * 0.019, 0.93, 0, { c: gl, s: HARD, b: hb, cf: () => 1.5 }, 0.004);
    const fr = 0.0105 * hk; for (let i = 0; i < 4; i++) { const z = (-0.031 + i * 0.0205) * hk, l = [0.95, 1.05, 1, 0.82][i], a = V(x0 - s * 0.004, 0.902, z), b = V(x0 - s * 0.007, 0.902 - 0.037 * l, z), c = V(x0 - s * 0.034, 0.902 - 0.05 * l, z), d = V(x0 - s * 0.05, 0.902 - 0.03 * l, z); const tip = S.fingerless ? S.skin : gl, ts = S.fingerless ? SKIN : LEATHER;
      B.add(strand(a, V((a.x + b.x) / 2, (a.y + b.y) / 2, z), b, fr * 1.12, fr * 1.12, V(0, 0, 1), 2, 1), { c: gl, s: LEATHER, b: hb }); B.add(strand(b.clone().add(V(0, 0.004, 0)), V(x0 - s * 0.012, 0.902 - 0.052 * l, z), c, fr, fr, V(0, 0, 1), 3, 1), { c: tip, s: ts, b: hb }); B.add(strand(c, V(x0 - s * 0.046, 0.902 - 0.049 * l, z), d, fr * 0.95, fr * 0.95, V(0, 0, 1), 3, 0.7), { c: tip, s: ts, b: hb }); }
    B.add(strand(V(x0 - s * 0.008, 0.965, -0.03 * hk), V(x0 - s * 0.022, 0.94, -0.058 * hk), V(x0 - s * 0.04, 0.9, -0.05 * hk), 0.0125 * hk, 0.0125 * hk, V(s, 0, 0), 5, 0.75), { c: S.fingerless ? S.skin : gl, s: S.fingerless ? SKIN : LEATHER, b: hb });
  }

  // Beine
  const LX = 0.1, K = F ? [[0.95, 0.07, 0.07, 0.09], [0.88, 0.083, 0.088, 0.112], [0.78, 0.081, 0.088, 0.1], [0.64, 0.068, 0.074, 0.076], [0.53, 0.055, 0.06, 0.056], [0.47, 0.051, 0.058, 0.05], [0.4, 0.052, 0.05, 0.062], [0.31, 0.053, 0.047, 0.07], [0.2, 0.043, 0.04, 0.052], [0.1, 0.037, 0.037, 0.042]] : [[0.95, 0.07, 0.075, 0.085], [0.88, 0.086, 0.094, 0.108], [0.78, 0.085, 0.096, 0.1], [0.64, 0.076, 0.085, 0.082], [0.53, 0.062, 0.068, 0.061], [0.47, 0.058, 0.066, 0.055], [0.4, 0.059, 0.057, 0.067], [0.31, 0.06, 0.053, 0.076], [0.2, 0.05, 0.045, 0.058], [0.1, 0.043, 0.042, 0.047]];
  const baggy = S.tight ? 0.004 : 0.013, bh = S.bootH ?? 0.3;
  for (const s of [-1, 1]) {
    const L = s < 0 ? 'L' : 'R', lk = K.map(([y, rx, f, b]) => [y, s * (LX + (y > 0.8 ? 0 : 0.004)), 0.004, rx, f, b]), lw = (x, y) => { if (y > 0.7) { const k = sst(0.95, 0.8, y); return [['hips', 1 - k], ['leg' + L, k]]; } if (y > 0.3) { const k = sst(0.545, 0.425, y); return [['leg' + L, 1 - k], ['knee' + L, k]]; } const k = sst(0.12, 0.07, y); return [['knee' + L, 1 - k], ['foot' + L, k]]; };
    const fold = wr(S.tight ? 0.0015 : 0.0042, 62), bunch = (y, a, ca, sa) => fold(y, a) + (S.tight ? 0 : 0.011 * Math.exp(-(((y - bh - 0.035) / 0.035) ** 2)) + 0.003 * Math.sin(y * 170 + a) * sst(bh + 0.12, bh, y));
    B.add(loft(lk, R(46), R(20), { from: 0.95, to: bh - 0.05, grow: S.meow ? 0 : baggy, fn: S.meow ? undefined : bunch, cap: false }), { c: S.meow ? S.skin : S.pants, s: S.meow ? SKIN : pants, w: lw, cf: (x, y) => 0.76 + 0.28 * sst(0.2, 0.75, y) - (S.meow ? 0 : 0.16) * Math.exp(-(((x * s - 0.02) / 0.03) ** 2)) });
    if (S.cargo) { B.box(0.03, 0.125, 0.1, s * (LX + 0.094 + baggy), 0.7, 0.005, { c: S.pants, s: pants, b: 'leg' + L, cf: (x, y) => 0.8 + 0.2 * sst(0.64, 0.76, y) }, 0.011, 0, 0, s * 0.05); B.box(0.034, 0.04, 0.106, s * (LX + 0.096 + baggy), 0.752, 0.005, { c: S.pants, s: pants, b: 'leg' + L, cf: () => 0.72 }, 0.008, 0, 0, s * 0.05); }
    const strap = (y, c, o = 0.006) => B.add(loft(lk, 2, R(20), { from: y + 0.014, to: y - 0.014, grow: baggy + o }), { c, s: CLOTH, w: lw });
    if (S.holster === s) { strap(0.79, 0x24221f); strap(0.7, 0x24221f); B.box(0.035, 0.17, 0.075, s * (LX + 0.1 + baggy), 0.755, -0.005, { c: 0x2a2825, s: HARD, b: 'leg' + L }, 0.012, 0, 0, s * 0.06); B.box(0.026, 0.07, 0.04, s * (LX + 0.104 + baggy), 0.86, 0.015, { c: 0x17181a, s: HARD, b: 'leg' + L }, 0.008, 0.35); }
    if (S.knee === 2 || S.knee === s) { const c = S.armor ?? 0x3c4046; B.add(loft([[0.575, s * (LX + 0.004), -0.006, 0.035, 0.06, 0.01, 2.4], [0.545, s * (LX + 0.004), -0.006, 0.058, 0.078, 0.012, 2.6], [0.49, s * (LX + 0.004), -0.008, 0.066, 0.086, 0.014, 2.7], [0.43, s * (LX + 0.004), -0.004, 0.056, 0.076, 0.012, 2.6], [0.405, s * (LX + 0.004), -0.002, 0.035, 0.06, 0.01, 2.4]], R(12), R(18), { grow: F ? -0.002 : 0.005 }), { c, s: HARD, b: 'knee' + L, cf: (x, y) => 0.85 + 0.25 * sst(0.42, 0.53, y) }); B.box(0.05, 0.045, 0.012, s * (LX + 0.004), 0.49, F ? -0.095 : -0.101, { c, s: HARD, b: 'knee' + L, cf: () => 0.65 }, 0.005); strap(0.545, 0x24221f, 0.005); strap(0.425, 0x24221f, 0.005); }
    if (S.shin === 2 || S.shin === s) { const c = S.armor ?? 0x3c4046; B.add(loft([[0.385, s * (LX + 0.004), 0, 0.045, 0.062, 0.01, 2.6], [0.35, s * (LX + 0.004), 0, 0.066, 0.079, 0.012, 2.7], [0.22, s * (LX + 0.004), 0.004, 0.061, 0.07, 0.012, 2.7], [0.14, s * (LX + 0.004), 0.004, 0.05, 0.06, 0.012, 2.6]], R(12), R(18), { grow: 0.006 }), { c, s: HARD, b: 'knee' + L }); for (const y of [0.31, 0.2]) B.add(loft(lk, 2, R(18), { from: y + 0.011, to: y - 0.011, grow: 0.026 }), { c: S.accent, s: CLOTH, b: 'knee' + L }); }
    // Stiefel: Schaft, Fuß, Sohle, Schnürung
    const bc = S.boots ?? 0x2b2622, bx = s * (LX + 0.004), fw = F ? 0.9 : 1, bt = { c: bc, s: LEATHER };
    B.add(loft(lk, R(14), R(18), { from: bh, to: 0.07, grow: 0.011, fn: (y, a) => 0.0025 * Math.sin(y * 120 + Math.sin(a)) * sst(0.2, 0.1, y) }), { ...bt, w: lw, cf: (x, y) => 0.8 + 0.25 * sst(0.1, bh, y) }); B.add(loft(lk, 3, R(18), { from: bh + 0.008, to: bh - 0.02, grow: 0.017 }), { ...bt, b: 'knee' + L, cf: () => 0.65 });
    const fk = [[0.092, bx, 0.055, 0.028, 0.03, 0.04], [0.075, bx, 0.055, 0.042, 0.035, 0.05, 2.4], [0.03, bx, 0.055, 0.047, 0.035, 0.07, 2.3], [-0.02, bx, 0.052, 0.047, 0.033, 0.062, 2.3], [-0.075, bx, 0.047, 0.05, 0.028, 0.04, 2.4], [-0.13, bx, 0.044, 0.053, 0.026, 0.03, 2.5], [-0.17, bx, 0.042, 0.046, 0.024, 0.026, 2.4], [-0.195, bx, 0.04, 0.028, 0.018, 0.016]].map((k) => [k[0] * fw, k[1], k[2], k[3] * fw, ...k.slice(4)]);
    B.add(loft(fk, R(18), R(16), { axis: 'z' }), { ...bt, b: 'foot' + L, cf: (x, y, z) => (z < -0.12 * fw ? 0.82 : 1) });
    const sk = fk.map((k) => [k[0] * 1.03, k[1], 0.014, k[3] + 0.005, 0.014, 0.012, 3.4]); B.add(loft(sk, R(16), R(16), { axis: 'z' }), { c: 0x17150f, s: PLAIN, b: 'foot' + L }); if (hi) for (let i = 0; i < 5; i++) B.box(0.104 * fw, 0.014, 0.018, bx, 0.005, (-0.155 + i * 0.05) * fw, { c: 0x12100c, s: PLAIN, b: 'foot' + L }, 0.003);
    if (hi) for (let i = 0; i < 6; i++) { const y = 0.098 + i * 0.032; if (y > bh - 0.02) break; B.add(strand(V(bx - 0.023, y, (i ? -0.052 : -0.06) * (F ? 0.88 : 1)), V(bx, y + 0.007, (i ? -0.068 : -0.078) * (F ? 0.88 : 1)), V(bx + 0.023, y, (i ? -0.052 : -0.06) * (F ? 0.88 : 1)), 0.0032, 0.0032, V(0, 1, 0), 4, 1), { c: S.lace ?? 0x8a7f6a, s: CLOTH, b: i < 1 ? 'foot' + L : 'knee' + L }); }
  }
}

// ---------- Meow: Rock, Jacke, Ketten, Schriftzug ----------
function meowOutfit(B, S) {
  const gold = { c: S.accent, s: STEEL }, dark = 0x1d1c22, blue = 0x2450b8;
  const skirt = [[0.73, 0, 0.004, 0.198, 0.122, 0.142, 2.5], [0.86, 0, 0.004, 0.187, 0.118, 0.148, 2.3], [0.97, 0, 0.002, 0.168, 0.108, 0.13], [1.035, 0, 0, 0.14, 0.098, 0.1]];
  const sw = (x, y) => { const k = 0.6 * sst(0.95, 0.75, y), l = sst(-0.06, 0.06, x); return [['hips', 1 - k], ['legL', k * (1 - l)], ['legR', k * l]]; };
  B.add(loft(skirt, 14, 32, { cap: false }), { c: S.pants, s: LEATHER, w: sw, cf: (x, y) => 0.8 + 0.25 * sst(0.73, 1.0, y) });
  // Goldener Reißverschluss endet am Rocksaum
  B.add(ribbon([[0.985, -0.128], [0.9, -0.13], [0.82, -0.133], [0.74, -0.127]].map(([y, z], i) => [V(0.055 - i * 0.022, y, z), V(0, 0, -1)]), 0.008, 0.004), { ...gold, w: sw });
  const link = (p, b, ry) => B.add(new THREE.TorusGeometry(0.011, 0.0035, 5, 9), { ...gold, b, m: new THREE.Matrix4().makeRotationY(ry).setPosition(p) });
  const chain = (a, m, c, n, b) => { const path = new THREE.QuadraticBezierCurve3(a, m, c); for (let i = 0; i <= n; i++) link(path.getPoint(i / n), b, i % 2 ? 1.1 : 0); };
  for (const [y, o] of [[1.47, 0.02], [1.41, 0.02]]) { const [l] = B.onBody(1.555, -0.6, 0.014), [r] = B.onBody(1.555, 0.6, 0.014), [f] = B.onBody(y, 0, o); chain(l, V(0, 2 * y - 1.555, f.z * 2 - l.z), r, 18, 'spine'); }
  chain(V(-0.15, 1.0, -0.1), V(-0.11, 0.85, -0.19), V(-0.045, 0.98, -0.14), 12, 'hips');
  B.add(new THREE.TorusGeometry(0.033, 0.006, 6, 18), { ...gold, b: 'hips', m: new THREE.Matrix4().makeTranslation(-0.055, 0.875, -0.158) });
  for (const d of [-0.011, 0.011]) { B.box(0.058, 0.006, 0.006, -0.055, 0.875 + d, -0.158, { ...gold, b: 'hips' }, 0.002); B.box(0.006, 0.058, 0.006, -0.055 + d, 0.875, -0.158, { ...gold, b: 'hips' }, 0.002); }
  // Halsband
  B.add(loft([[1.6, 0, 0.012, 0.059, 0.055, 0.06], [1.63, 0, 0.01, 0.056, 0.052, 0.058]], 2, 24, { cap: false }), { c: dark, s: LEATHER, b: 'spine' });
  for (const x of [-0.03, 0, 0.03]) B.box(0.009, 0.009, 0.006, x, 1.615, -0.047, { ...gold, b: 'spine' }, 0.002);
  // Brustband mit MEOW
  B.add(loft([[1.215, 0, 0, 0.148, 0.118, 0.103], [1.265, 0, 0, 0.161, 0.138, 0.11]], 3, 32, { cap: false }), { c: dark, s: LEATHER, b: 'spine' });
  const glyph = { M: [[0, 0, 0, 1], [0, 1, 0.5, 0.4], [0.5, 0.4, 1, 1], [1, 1, 1, 0]], E: [[0, 0, 0, 1], [0, 1, 1, 1], [0, 0.5, 0.8, 0.5], [0, 0, 1, 0]], O: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]], W: [[0, 1, 0.25, 0], [0.25, 0, 0.5, 0.6], [0.5, 0.6, 0.75, 0], [0.75, 0, 1, 1]] };
  // Figur schaut nach -z: vom Betrachter aus läuft die Schrift von +x nach -x
  [...'MEOW'].forEach((ch, i) => { for (const [x1, y1, x2, y2] of glyph[ch]) { const P = (x, y) => { const px = 0.047 - i * 0.026 - x * 0.018; return V(px, 1.227 + y * 0.026, -0.139 + px * px * 3); }; const a = P(x1, y1), b = P(x2, y2); B.add(strand(a, a.clone().lerp(b, 0.5), b, 0.0028, 0.0028, V(0, 0, 1), 2, 1), { ...gold, b: 'spine' }); } });
  for (const s of [-1, 1]) {
    const L = s < 0 ? 'L' : 'R', arm = 'arm' + L;
    // heruntergerutschte Jacke: blauer Kragen um die Oberarme mit Goldkante
    B.add(loft([[1.35, s * 0.238, 0.008, 0.066, 0.072, 0.072], [1.43, s * 0.242, 0.008, 0.082, 0.088, 0.088], [1.47, s * 0.24, 0.008, 0.07, 0.076, 0.076]], 5, 7, { cap: false }), { c: blue, s: CLOTH, b: arm });
    B.add(loft([[1.466, s * 0.24, 0.008, 0.073, 0.079, 0.079], [1.48, s * 0.24, 0.008, 0.069, 0.075, 0.075]], 2, 7, { cap: false }), { ...gold, b: arm });
    // Rückenteil und offene Vorderkanten
    B.add(strand(V(s * 0.21, 1.44, 0.06), V(s * 0.13, 1.4, 0.16), V(0, 1.37, 0.145), 0.055, 0.012, V(0, 0, 1), 8, 0.8), { c: blue, s: CLOTH, b: 'spine' });
    B.add(strand(V(s * 0.215, 1.44, -0.07), V(s * 0.19, 1.34, -0.1), V(s * 0.165, 1.23, -0.09), 0.02, 0.014, V(0, 0, 1), 8, 0.4), { c: blue, s: CLOTH, b: 'spine' });
    // Ärmelbund mit Schnalle
    B.add(loft([[1.09, s * 0.245, 0.004, 0.058, 0.062, 0.062], [1.04, s * 0.245, 0.004, 0.052, 0.056, 0.056]], 2, 12, { cap: false }), { c: dark, s: LEATHER, b: 'elbow' + L });
    B.box(0.042, 0.04, 0.012, s * 0.245, 1.065, -0.062, { ...gold, b: 'elbow' + L }, 0.004); B.box(0.022, 0.02, 0.016, s * 0.245, 1.065, -0.063, { c: dark, s: LEATHER, b: 'elbow' + L }, 0.002);
    for (const x of [0.03, 0.075, 0.115]) B.box(0.01, 0.01, 0.006, s * x, 1.008, -0.128 + x * x * 3, { ...gold, b: 'hips' }, 0.002);
  }
}

// ---------- Rücken ----------
function backBling(B, S) {
  const o = { b: 'spine' };
  if (S.back === 'pack') {
    B.box(0.27, 0.34, 0.14, 0, 1.32, 0.215, { ...o, c: S.pack, s: CLOTH, cf: (x, y) => 0.75 + 0.35 * sst(1.15, 1.48, y) }, 0.045); B.box(0.285, 0.1, 0.155, 0, 1.462, 0.213, { ...o, c: S.pack, s: CLOTH, cf: () => 0.82 }, 0.04); B.box(0.18, 0.13, 0.06, 0, 1.235, 0.295, { ...o, c: S.pack, s: CLOTH, cf: () => 0.95 }, 0.022); B.box(0.186, 0.045, 0.065, 0, 1.285, 0.296, { ...o, c: S.pack, s: CLOTH, cf: () => 0.7 }, 0.015);
    for (const s of [-1, 1]) { B.box(0.055, 0.15, 0.09, s * 0.155, 1.25, 0.21, { ...o, c: S.pack, s: CLOTH, cf: () => 0.85 }, 0.02); B.box(0.02, 0.2, 0.006, s * 0.075, 1.37, 0.287, { ...o, c: 0x24221f, s: CLOTH }, 0.002); B.box(0.026, 0.018, 0.012, s * 0.075, 1.4, 0.291, { ...o, c: 0xa09a8c, s: STEEL }, 0.004); if (S.vest == null) { const f = [1.16, 1.22, 1.29, 1.36, 1.43, 1.49].map((y) => B.onBody(y, s * (0.98 - (y - 1.16) * 0.9), 0.012)), r = [1.49, 1.42, 1.34].map((y) => B.onBody(y, s * (Math.PI - 0.7), 0.012)); B.add(ribbon([...f, [V(s * 0.135, 1.572, -0.035), V(0, 1, -0.3).normalize()], [V(s * 0.135, 1.578, 0.05), V(0, 1, 0.3).normalize()], ...r], 0.021, 0.006), { ...o, c: S.pack, s: CLOTH, cf: () => 1.25 }); const [p, n] = B.onBody(1.4, s * 0.78, 0.02); B.box(0.034, 0.024, 0.012, p.x, p.y, p.z, { ...o, c: 0xa09a8c, s: STEEL }, 0.004, 0, Math.atan2(-n.x, -n.z)); } }
    const roll = new THREE.CapsuleGeometry(0.052, 0.22, 4, 14); B.add(roll, { ...o, c: S.accent, s: CLOTH, cf: () => 0.75, m: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 1.55, 0.205) }); for (const s of [-1, 1]) B.add(new THREE.CylinderGeometry(0.055, 0.055, 0.018, 16), { ...o, c: 0x24221f, s: CLOTH, m: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.08, 1.55, 0.205) });
  } else if (S.back === 'wings') { // Gleit-Aggregat mit eingeklappten Segeln
    B.box(0.16, 0.27, 0.08, 0, 1.36, 0.185, { ...o, c: 0x2c3036, s: HARD }, 0.02); B.add(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 20), { ...o, c: S.accent, s: GLOW, m: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 1.39, 0.226) });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = 0.35 + i * 0.36, L = 0.36 - i * 0.05, p = V(s * 0.06, 1.44 - i * 0.05, 0.2 + i * 0.012), d = V(s * Math.sin(a + 0.55), Math.cos(a + 0.55), 0.12); B.add(strand(p, p.clone().addScaledVector(d, L * 0.5).add(V(0, 0.05, 0.03)), p.clone().addScaledVector(d, L), 0.05, 0.005, V(0, 0, 1), 8, 0.12), { ...o, c: S.accent, s: HARD, cf: () => 1.05 - i * 0.16 }); B.add(strand(p, p.clone().addScaledVector(d, L * 0.48).add(V(0, 0.052, 0.033)), p.clone().addScaledVector(d, L * 0.93), 0.008, 0.011, V(0, 0, 1), 8, 0.2), { ...o, c: 0x2c3036, s: STEEL }); }
  } else if (S.back === 'cape') {
    const nx = 22, ny = 16, pos = [], idx = []; for (const f of [0, 1]) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, v = j / ny, w = 0.19 + v * 0.08; pos.push(u * w, 1.535 - v * 0.82 + 0.02 * Math.abs(Math.sin(u * 6)) * v, 0.135 + 0.03 * (1 - u * u) + v * 0.05 + Math.sin(u * 9.5) * 0.02 * (0.3 + v) + f * 0.008); }
    const W = nx + 1, N = W * (ny + 1); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); const e = N; idx.push(a + e, b + e, c + e, b + e, d + e, c + e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); idx.forEach(() => 0); const fl = []; for (let i = 0; i < idx.length; i += 3) fl.push(idx[i], idx[i + 2], idx[i + 1]); g.setIndex(fl); g.computeVertexNormals();
    if (g.attributes.normal.getZ(N + W * 8 + 11) < 0) { g.setIndex(idx); g.computeVertexNormals(); }
    B.add(g, { c: S.accent, s: CLOTH, w: (x, y) => { const k = sst(1.5, 1.2, y); return [['spine', 1 - k], ['cape', k]]; }, cf: (x, y) => 0.62 + 0.35 * sst(0.75, 1.45, y) - (y < 0.765 ? 0.25 : 0) });
    for (const s of [-1, 1]) { B.add(new THREE.CylinderGeometry(0.022, 0.024, 0.014, 14), { ...o, c: 0xb8a46a, s: STEEL, m: new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.5).setPosition(s * 0.12, 1.515, -0.088) }); B.add(strand(V(s * 0.12, 1.515, -0.085), V(s * 0.17, 1.6, 0.03), V(s * 0.17, 1.52, 0.14), 0.03, 0.009, V(0, 1, 0), 8, 0.9), { ...o, c: S.accent, s: CLOTH, cf: () => 0.75 }); }
  }
}

// ---------- Skins: eigene Figuren, Farben kommen aus config.js ----------
const LOOK = [
  { gear: 'helmet', hairStyle: 'buzz', collar: 'high', vest: 0x5b5d43, sleeve: 2, camo: 1, cargo: 1, knee: 2, holster: 1, back: 'pack', pack: 0x55523a, stubble: 1, eye: 0x5a6a3a, fingerless: 1, armor: 0x4a4d40, boots: 0x3a2c20 },
  { fem: 1, hairStyle: 'bob', collar: 'high', vest: 0x2c3a38, sleeve: 3, cargo: 1, shin: 2, holster: 1, back: 'pack', pack: 0x3e4a42, eye: 0x3f8f6a, armor: 0x4c555a, boots: 0x3a342c, glove: 0x3b332a, freckles: 1 },
  { fem: 1, hairStyle: 'braid', gear: 'band', collar: 'high', jacket: 1, sleeve: 3, sash: 0x3a2618, knee: 1, holster: -1, back: 'wings', eye: 0x4a88b0, armor: 0x6a4a30, boots: 0x4a3220, glove: 0x4a3322, tight: 1, bootH: 0.36, paint: 0xd8702c },
  { gear: 'pilot', hairStyle: 'none', collar: 'scarf', jacket: 1, sleeve: 3, sash: 0x5a3a20, cargo: 1, back: 'pack', pack: 0x3a3632, stubble: 1, eye: 0x5a3418, boots: 0x2a2320, glove: 0x4a3424, elbow: 0 },
  { hairStyle: 'mohawk', collar: 'low', vest: 0x2c2c34, sleeve: 1, knee: 2, elbow: 1, back: 'cape', scar: 1, stubble: 1, eye: 0x9a6a2a, armor: 0x7a3030, fingerless: 1, boots: 0x3a2a22, armband: 0xd8a830 },
  { fem: 1, hairStyle: 'long', collar: 'high', jacket: 1, sleeve: 3, shoulder: -1, knee: 2, holster: 1, back: 'wings', eye: 0x7a3a2a, armor: 0x33343c, boots: 0x18181e, glove: 0x1e1e24, tight: 1, bootH: 0.38, belt: 0x1c1618 },
  { gear: 'hood', hairStyle: 'none', collar: 'scarf', scarfDark: 1, vest: 0x2a2a38, sleeve: 3, knee: 2, shin: 2, shoulder: 1, back: 'cape', glowLens: 1, armor: 0x2e2e3c, boots: 0x18181e, glove: 0x1c1c24, pouch: 0x26263a },
  { gear: 'plate', hairStyle: 'none', collar: 'high', vest: 0x414a55, vestHard: 1, sleeve: 3, shoulder: 2, knee: 2, shin: 2, elbow: 1, holster: 1, back: 'pack', pack: 0x26282e, armor: 0x5b6672, boots: 0x1a1b1f, glove: 0x1e1f24, pouch: 0x26282e, skinCol: 0xb98e70, accentCol: 0xb8c4cc, helmetCol: 0xcfc8ba },
  { hairStyle: 'swept', gear: 'headset', collar: 'high', jacket: 1, sleeve: 2, vest: 0x1e2a3c, cargo: 1, shoulder: 1, knee: -1, back: 'cape', eye: 0x20a0c0, armor: 0x2a3a54, boots: 0x20242c, fingerless: 1, pouch: 0x24304a },
  // Meow: Renegade-Figur (weiblich) mit Katzenohren, bauchfrei, Rock und offener Jacke
  { meow: 1, fem: 1, hairStyle: 'meow', gear: 'catears', collar: 'low', sleeve: 3, sleeveCol: 0x1d1c22, eye: 0x2456c8, brow: 0x2c4a90, boots: 0x5a70a8, lace: 0x5a70a8, glove: 0x18171c, fingerless: 1, tight: 1, bootH: 0.14, belt: 0x17161b },
  // Battle Pass
  { gear: 'helmet', collar: 'high', back: 'pack', pack: 0x5a4028, vest: 0xf07a12 },
  { fem: 1, gear: 'headset', back: 'pack', pack: 0x1d1b26 },
  { ownHat: 1 },
  { fem: 1, gear: 'band', back: 'cape' },
  { gear: 'plate' },
  { gear: 'horns', back: 'cape', accentCol: 0x7a1a0c, ownHat: 1 },
];

const cache = new Map();
// Punkt auf der Oberfläche der Person (Höhe y, Winkel a: 0 = vorne) mit Normale
function onPerson(H) {
  return (y, a, off) => { const dx = Math.sin(a), dz = -Math.cos(a); let b = -1, bs = -1; for (let i = 0; i < H.p.length; i += 3) { const x = H.p[i], z = H.p[i + 2], dy = Math.abs(H.p[i + 1] - y); if (dy > 0.03 || (H.j[i / 3 * 4] > 2 && H.j[i / 3 * 4] < 9)) continue; const al = x * dx + z * dz, side = Math.abs(x * dz - z * dx); if (side < 0.03 && al - side * 2 - dy > bs) { bs = al - side * 2 - dy; b = i; } } const r = b < 0 ? 0.12 : H.p[b] * dx + H.p[b + 2] * dz, N = b < 0 ? V(dx, 0, dz) : V(H.n[b], H.n[b + 1], H.n[b + 2]); return [V(dx * (r + off), y, dz * (r + off)), N]; };
}
function charMaterial(map, nmap, style) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, metalness: 1 });
  if (nmap) { m.normalMap = nmap; m.normalScale.set(0.9, 0.9); m.alphaTest = 0.32; m.alphaToCoverage = true; m.side = THREE.DoubleSide; }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: { value: TEX.noise }, uRim: CHAR.uRim, uRimCol: CHAR.uRimCol, uFill: CHAR.uFill, uSty: { value: new THREE.Vector4(style?.h || 0, style?.s ?? 1, style?.v ?? 1, style?.m || 0) }, uStyT: { value: new THREE.Color(style?.t ?? 0xffffff) } });
    sh.vertexShader = 'attribute vec3 aM; varying vec3 vAM; varying vec3 vBp; varying vec3 vBn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAM = aM; vBp = position; vBn = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vAM; varying vec3 vBp; varying vec3 vBn; uniform vec4 uSty; uniform vec3 uStyT; uniform sampler2D uNoise; uniform float uRim, uFill; uniform vec3 uRimCol; float gH; float gGlow;
      vec4 tri(vec3 p, float s){ vec3 w = abs(normalize(vBn)); w /= w.x + w.y + w.z; return texture2D(uNoise, p.zy * s) * w.x + texture2D(uNoise, p.xz * s) * w.y + texture2D(uNoise, p.xy * s) * w.z; }
      vec3 bumpN(vec3 n, vec3 pos, float h, float s){ vec3 dx = dFdx(pos), dy = dFdy(pos); vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); vec3 r = abs(det) * n - s * g; float l = length(r); return l > 1e-12 ? r / l : n; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float pt = floor(vAM.z + 0.5); gH = 0.0;
        #ifdef STYLED // Farbvariante: nur Kleidung und Ausrüstung, nicht Haut, Haare und Augen
        if (pt > 0.5 && (pt < 5.5 || pt == 7.0)) { vec3 q = sqrt(max(diffuseColor.rgb, 0.0)); float an = uSty.x * 6.28318, cs = cos(an), sn = sin(an); vec3 k = vec3(0.57735); q = q * cs + cross(k, q) * sn + k * dot(k, q) * (1.0 - cs);
          float lu = dot(q, vec3(0.3, 0.59, 0.11)); q = max(mix(vec3(lu), q, uSty.y) * uSty.z, 0.0); if (uSty.w > 0.0 && lu > 0.12) q = mix(q, uStyT * min(1.0, 0.35 + lu * 1.7), uSty.w); diffuseColor.rgb = q * q; }
        #endif
        gGlow = 0.0; float dist = length(vViewPosition), fine = 1.0 - smoothstep(1.2, 6.0, dist);
        vec4 nA = tri(vBp, 1.7), nB = tri(vBp, 6.5); vec3 b0 = diffuseColor.rgb;
        if (pt == 1.0 || pt == 2.0) {
          if (pt == 2.0) { float c1 = tri(vBp + 3.1, 2.3).r, c2 = tri(vBp * vec3(1.0, 1.35, 1.0) + 7.7, 2.9).g, c3 = tri(vBp + 1.3, 4.1).r;
            diffuseColor.rgb = mix(diffuseColor.rgb, b0 * vec3(0.5, 0.52, 0.5), smoothstep(0.5, 0.53, c1)); diffuseColor.rgb = mix(diffuseColor.rgb, b0 * vec3(1.35, 1.32, 1.25), smoothstep(0.57, 0.6, c2)); diffuseColor.rgb = mix(diffuseColor.rgb, b0 * vec3(0.28, 0.27, 0.27), smoothstep(0.64, 0.665, c3)); }
          float weave = sin((vBp.x + vBp.z) * 1500.0) * sin(vBp.y * 1500.0); diffuseColor.rgb *= 0.86 + 0.28 * nA.r + 0.1 * (nB.b - 0.5) + weave * 0.05 * fine; gH = nA.g * 0.014 + nB.r * 0.004 + weave * 0.0002 * fine; }
        else if (pt == 3.0) { diffuseColor.rgb *= 0.8 + 0.4 * nB.r; gH = nB.g * 0.003 + nA.r * 0.005; }
        else if (pt == 4.0) { float wear = smoothstep(0.62, 0.74, nB.r * 0.6 + nA.g * 0.4); diffuseColor.rgb = mix(diffuseColor.rgb * (0.88 + 0.2 * nA.r), diffuseColor.rgb * 0.5 + vec3(0.17, 0.165, 0.155), wear * 0.55); gH = -wear * 0.0008; }
        else if (pt == 5.0) { float st = texture2D(uNoise, vec2((vBp.x * 1.0 + vBp.z * 0.8) * 9.0, vBp.y * 1.3)).b; diffuseColor.rgb *= 0.62 + 0.72 * st; gH = st * 0.0035; }
        else if (pt == 7.0) gGlow = 1.0;
        #ifdef USE_NORMALMAP
        else if (pt == 8.0) { gH = (nB.r - 0.5) * 0.0006 * fine; diffuseColor.rgb *= 0.97 + 0.06 * nA.r; }
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vAM.x, 0.08, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vAM.y;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (gH != 0.0) normal = bumpN(normal, -vViewPosition, gH, 0.7);')
      .replace('#include <opaque_fragment>', `
        // Umrisslicht: Figuren heben sich auch nachts vom Hintergrund ab
        #ifdef USE_NORMALMAP
        if (pt == 8.0) { float nv = max(dot(normalize(vViewPosition), normal), 0.0); outgoingLight *= mix(vec3(1.0), vec3(1.10, 0.97, 0.93), (1.0 - nv) * 0.8); } // Licht streut in der Haut
        else if (pt == 9.0) outgoingLight -= reflectedLight.directSpecular * 0.65;
        #endif
        float rim = pow(1.0 - max(dot(normalize(vViewPosition), normal), 0.0), 2.6) * (0.55 + 0.45 * normal.y);
        outgoingLight += (diffuseColor.rgb * 0.7 + 0.1) * uRimCol * rim * uRim * 2.2 + diffuseColor.rgb * uRim * 0.1 + diffuseColor.rgb * vec3(0.86, 0.93, 1.0) * uFill * (0.55 + 0.45 * max(dot(normalize(vViewPosition), normal), 0.0)); outgoingLight += diffuseColor.rgb * gGlow * 1.3;
        #include <opaque_fragment>`);
  };
  if (style) m.defines.STYLED = 1;
  m.customProgramCacheKey = () => 'char2' + !!nmap + !!style;
  return m;
}

export function characterAssets(idx, skin) {
  if (cache.has(idx)) return cache.get(idx);
  const L = LOOK[(skin.base ?? idx) % LOOK.length], S = { ...L, id: idx, top: skin.top, pants: skin.pants, skin: L.skinCol ?? skin.skin ?? 0xd8a27a, hair: skin.hair ?? 0x2a1a10, helmet: L.helmetCol ?? skin.helmet ?? 0x444444, accent: L.accentCol ?? skin.accent };
  // Stofffarben etwas gedeckter als die knalligen Skin-Farben
  for (const k of ['top', 'pants']) { const c = new THREE.Color(S[k]), h = {}; c.getHSL(h, THREE.SRGBColorSpace); S[k] = c.setHSL(h.h, h.s * 0.72, Math.max(0.115, h.l), THREE.SRGBColorSpace).getHex(); }
  { const c = new THREE.Color(S.skin), h = {}; c.getHSL(h, THREE.SRGBColorSpace); S.skin = c.setHSL(h.h, h.s * 0.85, h.l * 0.93, THREE.SRGBColorSpace).getHex(); }
  const H = PEOPLE[idx];
  if (H) {
    // echte Person + Ausrüstung. Die Ausrüstung war für den alten, größeren Kopf gebaut und wird angepasst.
    S.real = 1; UV_WHITE = [0.6015, 0.9434];
    const extras = (B) => {
      const a = B.p.length; headgear(B, S); const kx = (H.head[0] + 0.012) / 0.104, kz = (H.head[3] - H.head[2]) / 2 / 0.118, cz = (H.head[3] + H.head[2]) / 2, ky = (kx + kz) / 2, top = H.head[1] + 0.012;
      for (let i = a; i < B.p.length; i += 3) { B.p[i] *= kx; B.p[i + 1] = top + (B.p[i + 1] - (HC + 0.155)) * ky; B.p[i + 2] = cz + B.p[i + 2] * kz; }
      B.onBody = onPerson(H); backBling(B, S);
    };
    const mk = (q, l) => { const B = new Builder(q); B.person(H, l); extras(B); return B.build(); };
    const a = { near: mk(1, 0), far: mk(0.4, 1), tiny: mk(0.2, 2), material: charMaterial(H.map, H.nmap, skin.style), look: S, head: H.head, jx: H.jx, jy: H.jy, lids: [0, H.eye[1] - HEAD_Y, H.eye[2]] };
    UV_WHITE = [0.94, 0.5]; cache.set(idx, a); return a;
  }
  const make = (q) => { const B = new Builder(q); buildBody(B, S); buildHead(B, S); hair(B, S); headgear(B, S); backBling(B, S); if (S.meow) meowOutfit(B, S); return B.build(); };
  const a = { near: make(1), far: make(0.4), tiny: make(0.2), material: charMaterial(faceTexture(S), null, skin.style), look: S }; cache.set(idx, a); return a;
}
