import * as THREE from 'three';
import { RARITY } from './config.js';
import { TEX } from './textures.js';
import { CHAR } from './charmesh.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const matCache = new Map();
function M(color, opts = {}) {
  const k = color + JSON.stringify(opts);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial({ color, ...opts }));
  return matCache.get(k);
}
function box(w, h, d, color, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.012, w * 0.3, h * 0.3, d * 0.3)), M(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}
function cyl(r, h, color, x, y, z, parent, rotX = Math.PI / 2) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), M(color));
  m.position.set(x, y, z); m.rotation.x = rotX; m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}

const FMat = new Map();
function F(color) {
  if (!FMat.has(color)) FMat.set(color, new THREE.MeshLambertMaterial({ color, flatShading: true }));
  return FMat.get(color);
}
function put(geo, color, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, F(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
function pr(pts, w, color, parent, x = 0, hole) {
  const s = new THREE.Shape();
  pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  if (hole) {
    const h = new THREE.Path();
    hole.forEach(([z, y], i) => (i ? h.lineTo(z, y) : h.moveTo(z, y)));
    s.holes.push(h);
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: w - 0.01, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelOffset: -0.002, bevelSegments: 2 });
  geo.rotateY(-Math.PI / 2);
  geo.translate(w / 2 - 0.005, 0, 0);
  return put(geo, color, parent, x, 0, 0);
}
function tb(rb, rf, len, color, parent, z, y, x = 0, sides = 18) {
  const geo = new THREE.CylinderGeometry(rb, rf, len, sides);
  geo.rotateX(Math.PI / 2);
  return put(geo, color, parent, x, y, z);
}
function rd(z1, y1, z2, y2, r, color, parent, x = 0, sides = 6) {
  const len = Math.hypot(z2 - z1, y2 - y1);
  const m = put(new THREE.CylinderGeometry(r, r, len, sides), color, parent, x, (y1 + y2) / 2, (z1 + z2) / 2);
  m.rotation.x = Math.atan2(z2 - z1, y2 - y1);
  return m;
}
function bx(w, h, d, color, parent, x, y, z, rx = 0) {
  const m = put(new RoundedBoxGeometry(w, h, d, 1, Math.min(0.005, w * 0.3, h * 0.3, d * 0.3)), color, parent, x, y, z);
  m.rotation.x = rx;
  return m;
}

// Alle Einzelteile einer Waffe zu einem Mesh mit Lack-/Metallmaterial verschmelzen (schneller und schöner)
let gunMat = null; const gunCache = new Map();
function gunMaterial() {
  if (gunMat) return gunMat;
  gunMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.2 });
  gunMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: TEX.noise }; sh.uniforms.uRim = CHAR.uRim; sh.uniforms.uRimCol = CHAR.uRimCol;
    sh.vertexShader = 'varying vec3 vGp; varying vec3 vGn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGp = position; vGn = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vGp; varying vec3 vGn; uniform sampler2D uNoise; uniform float uRim; uniform vec3 uRimCol; float gWear;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gw = abs(vGn); vec4 gn = gw.x > 0.5 ? texture2D(uNoise, vGp.zy * 2.6) : gw.y > 0.5 ? texture2D(uNoise, vGp.xz * 2.6) : texture2D(uNoise, vGp.xy * 2.6);
        // abgeriebene Kanten, Kratzer und ein Verlauf nach unten
        float edge = 1.0 - max(gw.x, max(gw.y, gw.z)); gWear = clamp(smoothstep(0.12, 0.32, edge) * smoothstep(0.34, 0.6, gn.r) + smoothstep(0.72, 0.9, gn.b) * 0.25, 0.0, 1.0);
        diffuseColor.rgb *= (0.8 + 0.4 * gn.r) * (0.86 + 0.2 * smoothstep(-0.2, 0.15, vGp.y)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6 + vec3(0.2, 0.2, 0.19), gWear * 0.6);`)
      .replace('#include <opaque_fragment>', `float rim = pow(1.0 - max(dot(normalize(vViewPosition), normal), 0.0), 2.6); outgoingLight += (diffuseColor.rgb * 0.8 + 0.06) * uRimCol * rim * uRim * 1.6 + diffuseColor.rgb * uRim * 0.1;\n #include <opaque_fragment>`);
  };
  gunMat.customProgramCacheKey = () => 'gun1';
  return gunMat;
}
function mergeGun(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), geos = [], keep = [];
  for (const m of [...g.children]) {
    if (!m.isMesh || m.material.isMeshBasicMaterial) { keep.push(m); continue; }
    let q = m.geometry.clone(); q = q.index ? q.toNonIndexed() : q; for (const n of Object.keys(q.attributes)) if (!['position', 'normal'].includes(n)) q.deleteAttribute(n);
    q.applyMatrix4(m.matrixWorld.clone().premultiply(inv)); q.clearGroups(); const c = m.material.color, n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); geos.push(q);
  }
  const geo = mergeGeometries(geos), n = geo.attributes.normal; geo.userData.keep = true; // wird von allen Kopien der Waffe geteilt: nie freigeben
  for (let i = 0; i < n.count; i++) if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 1e-4)) n.setXYZ(i, 0, 1, 0);
  return { geo, keep, scale: g.scale.x };
}
export function makeWeaponModel(type, rarity = 0) {
  const key = type + ':' + rarity; let e = gunCache.get(key);
  if (!e) gunCache.set(key, (e = mergeGun(buildWeapon(type, rarity))));
  const g = new THREE.Group(), m = new THREE.Mesh(e.geo, gunMaterial()); m.castShadow = true; g.add(m);
  for (const k of e.keep) g.add(k.clone()); g.scale.setScalar(e.scale);
  return g;
}

// Weapon models: barrel points to -z, origin = grip
function buildWeapon(type, rarity = 0) {
  const g = new THREE.Group();
  const rc = new THREE.Color(RARITY[rarity]?.color || '#888').getHex();
  const dark = 0x2a2c30, mid = 0x4a4e55, light = 0x9aa0a8;
  const G1 = 0x7c838c, G2 = 0x555a62, G3 = 0xa9aeb4, RED = 0xb23c28, CREAM = 0xe6dfc4, WOOD = 0x6a4424, TAN = 0x9a8a62;
  if (type === 'pickaxe') {
    const hg = new THREE.CylinderGeometry(0.03, 0.042, 0.95, 8);
    put(hg, 0x7a5a3a, g, 0, 0.37, 0);
    for (const y of [0.04, 0.11, 0.18, 0.25]) put(new THREE.CylinderGeometry(0.046, 0.046, 0.04, 8), 0x8a2a20, g, 0, y, 0);
    put(new THREE.CylinderGeometry(0.055, 0.05, 0.05, 8), 0x2a2c30, g, 0, -0.1, 0);
    put(new THREE.CylinderGeometry(0.045, 0.036, 0.1, 8), 0x555a62, g, 0, 0.72, 0);
    pr([[-0.46, 0.7], [-0.32, 0.79], [-0.12, 0.835], [0, 0.845], [0.12, 0.835], [0.32, 0.79], [0.46, 0.7], [0.3, 0.76], [0.1, 0.8], [0, 0.805], [-0.1, 0.8], [-0.3, 0.76]], 0.055, 0xa9aeb4, g);
    pr([[-0.2, 0.8], [-0.1, 0.835], [0.1, 0.835], [0.2, 0.8], [0.1, 0.78], [-0.1, 0.78]], 0.07, 0x7c838c, g);
    bx(0.085, 0.1, 0.13, 0x8a62d0, g, 0, 0.8, 0);
    return g;
  }
  if (type === 'ar') {
    pr([[0.13, 0.0], [0.13, 0.11], [0.02, 0.14], [-0.22, 0.13], [-0.22, 0.0], [-0.03, -0.03]], 0.07, G1, g);
    pr([[0.11, 0.11], [0.09, 0.16], [-0.2, 0.16], [-0.22, 0.12]], 0.05, G2, g);
    bx(0.03, 0.04, 0.03, dark, g, 0, 0.19, 0.1);
    bx(0.03, 0.012, 0.16, rc, g, 0, 0.166, -0.06);
    tb(0.052, 0.05, 0.38, RED, g, -0.41, 0.065);
    for (const z of [-0.35, -0.4, -0.45]) tb(0.059, 0.059, 0.026, CREAM, g, z, 0.065);
    tb(0.014, 0.014, 0.4, dark, g, -0.42, 0.14);
    bx(0.05, 0.07, 0.05, G1, g, 0, 0.11, -0.63);
    bx(0.012, 0.04, 0.03, G2, g, 0.02, 0.17, -0.63);
    bx(0.012, 0.04, 0.03, G2, g, -0.02, 0.17, -0.63);
    tb(0.018, 0.018, 0.36, dark, g, -0.77, 0.065);
    tb(0.05, 0.058, 0.18, G1, g, -1.0, 0.065);
    tb(0.036, 0.036, 0.01, dark, g, -1.09, 0.065);
    pr([[-0.05, -0.02], [-0.14, -0.02], [-0.15, -0.25], [-0.07, -0.25]], 0.05, G3, g);
    for (const z of [-0.085, -0.1, -0.115]) bx(0.056, 0.17, 0.008, G2, g, 0, -0.135, z);
    pr([[0.04, -0.02], [0.09, -0.02], [0.14, -0.2], [0.07, -0.22]], 0.046, RED, g);
    bx(0.052, 0.015, 0.015, G2, g, 0, -0.07, 0.085);
    pr([[-0.01, -0.02], [-0.03, -0.07], [0.03, -0.07], [0.04, -0.02]], 0.012, G2, g);
    rd(0.13, 0.07, 0.4, 0.0, 0.013, G2, g);
    pr([[0.4, 0.09], [0.46, 0.09], [0.47, -0.12], [0.41, -0.12]], 0.05, G1, g, 0, [[0.425, 0.06], [0.445, 0.06], [0.45, -0.09], [0.43, -0.09]]);
    g.scale.setScalar(0.85);
  } else if (type === 'scar') {
    const OL = 0x56633f;
    pr([[0.22, 0.02], [0.24, 0.12], [0.14, 0.155], [-0.32, 0.155], [-0.36, 0.12], [-0.36, 0.03], [-0.04, 0.0]], 0.075, OL, g);
    pr([[0.2, 0.03], [0.2, -0.03], [0.0, -0.04], [-0.18, -0.04], [-0.2, 0.0], [-0.2, 0.04]], 0.07, dark, g);
    bx(0.077, 0.03, 0.07, dark, g, 0, 0.1, 0.0);
    bx(0.036, 0.02, 0.62, dark, g, 0, 0.17, -0.07);
    for (let i = 0; i < 10; i++) bx(0.042, 0.012, 0.022, dark, g, 0, 0.18, 0.2 - i * 0.058);
    bx(0.05, 0.02, 0.1, dark, g, 0, 0.19, -0.1);
    bx(0.008, 0.07, 0.1, dark, g, 0.02, 0.225, -0.1);
    bx(0.008, 0.07, 0.1, dark, g, -0.02, 0.225, -0.1);
    bx(0.05, 0.012, 0.1, dark, g, 0, 0.265, -0.1);
    const lens = bx(0.032, 0.05, 0.004, 0x44ccff, g, 0, 0.228, -0.15);
    lens.material = new THREE.MeshBasicMaterial({ color: 0x44ccff });
    bx(0.025, 0.025, 0.05, G1, g, 0.05, 0.12, 0.12);
    tb(0.058, 0.05, 0.34, OL, g, -0.53, 0.075);
    bx(0.036, 0.02, 0.34, dark, g, 0, 0.15, -0.53);
    for (const z of [-0.45, -0.52, -0.59, -0.66]) bx(0.112, 0.018, 0.03, dark, g, 0, 0.075, z);
    tb(0.062, 0.062, 0.02, rc, g, -0.38, 0.075);
    bx(0.04, 0.05, 0.05, dark, g, 0, 0.115, -0.72);
    bx(0.012, 0.06, 0.012, dark, g, 0, 0.165, -0.72);
    tb(0.017, 0.017, 0.16, dark, g, -0.78, 0.075);
    tb(0.03, 0.036, 0.1, dark, g, -0.9, 0.075, 0, 6);
    tb(0.037, 0.037, 0.02, G3, g, -0.95, 0.075, 0, 6);
    pr([[-0.06, -0.04], [-0.17, -0.04], [-0.2, -0.14], [-0.23, -0.24], [-0.3, -0.3], [-0.22, -0.31], [-0.12, -0.25], [-0.08, -0.15]], 0.05, dark, g);
    bx(0.056, 0.012, 0.1, G2, g, 0, -0.28, -0.24, 0.45);
    pr([[0.03, -0.02], [0.1, -0.02], [0.1, -0.08], [0.15, -0.18], [0.09, -0.2], [0.03, -0.12]], 0.046, dark, g);
    pr([[-0.02, -0.03], [-0.04, -0.08], [0.02, -0.09], [0.04, -0.04]], 0.012, dark, g);
    bx(0.01, 0.04, 0.012, G1, g, 0, -0.05, 0.0, 0.3);
    pr([[-0.46, 0.02], [-0.52, 0.02], [-0.56, -0.11], [-0.5, -0.11]], 0.04, dark, g);
    rd(0.22, 0.1, 0.42, 0.1, 0.012, dark, g, 0.03);
    rd(0.22, 0.1, 0.42, 0.1, 0.012, dark, g, -0.03);
    pr([[0.4, 0.13], [0.5, 0.15], [0.56, 0.1], [0.58, -0.09], [0.5, -0.13], [0.4, -0.05]], 0.055, dark, g, 0, [[0.45, 0.08], [0.52, 0.07], [0.53, -0.05], [0.47, -0.03]]);
    bx(0.06, 0.2, 0.025, G2, g, 0, 0.0, 0.59, -0.1);
  } else if (type === 'pump') {
    pr([[0.05, 0.06], [0.5, 0.04], [0.52, -0.1], [0.4, -0.13], [0.1, -0.03]], 0.06, WOOD, g);
    pr([[0.0, -0.02], [0.07, -0.02], [0.1, -0.15], [0.03, -0.15]], 0.05, WOOD, g);
    pr([[0.12, 0.0], [0.12, 0.1], [-0.1, 0.1], [-0.1, 0.0]], 0.07, G2, g);
    bx(0.072, 0.035, 0.08, dark, g, 0, 0.06, 0.0);
    tb(0.03, 0.03, 0.7, G1, g, -0.45, 0.065);
    tb(0.024, 0.024, 0.55, G2, g, -0.37, 0.0);
    tb(0.046, 0.046, 0.2, WOOD, g, -0.3, 0.0);
    for (const z of [-0.23, -0.27, -0.31, -0.35]) tb(0.05, 0.05, 0.012, dark, g, z, 0.0);
    tb(0.05, 0.05, 0.025, rc, g, -0.43, 0.0);
    tb(0.034, 0.034, 0.03, dark, g, -0.8, 0.065);
    bx(0.01, 0.025, 0.01, rc, g, 0, 0.115, -0.78);
  } else if (type === 'tac') {
    // Tactical Shotgun: Gehäuse, belüfteter Laufmantel, Röhrenmagazin, Pistolengriff, Patronenhalter
    const BK = 0x23262b, GR = 0x3b4047, ST = 0x6f767e, SH = 0xb5322a, BR = 0xc9a14a;
    pr([[0.17, -0.005], [0.17, 0.075], [0.12, 0.112], [-0.17, 0.112], [-0.19, 0.09], [-0.19, 0.0], [-0.05, -0.02], [0.1, -0.02]], 0.068, GR, g);
    bx(0.072, 0.034, 0.1, ST, g, 0, 0.072, -0.06); bx(0.03, 0.016, 0.03, ST, g, 0.045, 0.074, -0.02); // Auswurf + Ladehebel
    bx(0.03, 0.016, 0.3, BK, g, 0, 0.12, -0.02); for (let i = 0; i < 7; i++) bx(0.036, 0.009, 0.02, BK, g, 0, 0.13, 0.1 - i * 0.04);
    bx(0.07, 0.014, 0.17, rc, g, 0, 0.022, -0.085);
    tb(0.021, 0.021, 0.74, BK, g, -0.54, 0.078); tb(0.029, 0.026, 0.06, ST, g, -0.92, 0.078);
    tb(0.034, 0.034, 0.46, GR, g, -0.43, 0.082); for (let i = 0; i < 7; i++) for (const x of [-0.033, 0.033]) bx(0.008, 0.016, 0.036, 0x0e1013, g, x, 0.086, -0.27 - i * 0.055);
    tb(0.023, 0.023, 0.6, BK, g, -0.47, 0.012); tb(0.027, 0.027, 0.04, ST, g, -0.77, 0.012); bx(0.03, 0.095, 0.024, ST, g, 0, 0.045, -0.7);
    pr([[-0.22, -0.03], [-0.22, 0.04], [-0.47, 0.036], [-0.48, -0.016], [-0.44, -0.034]], 0.076, BK, g); for (let i = 0; i < 6; i++) bx(0.081, 0.05, 0.01, GR, g, 0, 0.004, -0.255 - i * 0.034);
    bx(0.01, 0.036, 0.012, BK, g, 0, 0.114, -0.86); bx(0.008, 0.01, 0.008, rc, g, 0, 0.136, -0.86);
    for (let i = 0; i < 5; i++) { const z = 0.1 - i * 0.034; put(new THREE.CylinderGeometry(0.0115, 0.0115, 0.056, 10), SH, g, -0.047, 0.058, z); put(new THREE.CylinderGeometry(0.0125, 0.0125, 0.016, 10), BR, g, -0.047, 0.024, z); } bx(0.008, 0.02, 0.18, BK, g, -0.056, 0.05, 0.032);
    pr([[0.02, -0.015], [0.095, -0.015], [0.145, -0.17], [0.075, -0.185]], 0.046, BK, g); for (let i = 0; i < 3; i++) bx(0.05, 0.01, 0.05, GR, g, 0, -0.07 - i * 0.034, 0.083 + i * 0.011, 0.3);
    pr([[-0.07, -0.015], [-0.08, -0.07], [0.02, -0.075], [0.035, -0.015]], 0.014, BK, g, 0, [[-0.058, -0.022], [-0.064, -0.06], [0.012, -0.064], [0.022, -0.022]]); bx(0.01, 0.034, 0.01, ST, g, 0, -0.036, -0.015, 0.25);
    pr([[0.16, 0.07], [0.3, 0.06], [0.5, 0.058], [0.52, -0.09], [0.46, -0.105], [0.3, -0.02], [0.16, 0.0]], 0.052, BK, g); bx(0.058, 0.168, 0.026, 0x15171a, g, 0, -0.02, 0.522, -0.1); bx(0.056, 0.016, 0.12, GR, g, 0, 0.05, 0.39);
  } else if (type === 'smg') {
    pr([[0.15, 0.0], [0.15, 0.12], [-0.25, 0.12], [-0.25, 0.0]], 0.07, dark, g);
    bx(0.035, 0.025, 0.4, G2, g, 0, 0.135, -0.05);
    bx(0.074, 0.02, 0.14, rc, g, 0, 0.075, -0.1);
    tb(0.04, 0.04, 0.2, G2, g, -0.35, 0.06);
    for (const z of [-0.3, -0.35, -0.4]) tb(0.043, 0.043, 0.01, dark, g, z, 0.06);
    tb(0.015, 0.015, 0.14, dark, g, -0.52, 0.06);
    pr([[-0.03, -0.01], [-0.1, -0.01], [-0.1, -0.28], [-0.04, -0.28]], 0.045, G3, g);
    pr([[0.05, -0.01], [0.11, -0.01], [0.15, -0.16], [0.09, -0.16]], 0.042, G2, g);
    pr([[-0.2, 0.0], [-0.26, 0.0], [-0.27, -0.12], [-0.22, -0.12]], 0.035, dark, g);
    rd(0.15, 0.09, 0.4, 0.05, 0.01, G2, g);
    pr([[0.38, 0.09], [0.42, 0.09], [0.42, -0.04], [0.38, -0.04]], 0.04, dark, g);
    bx(0.03, 0.03, 0.04, dark, g, 0, 0.16, 0.08);
    bx(0.012, 0.03, 0.012, dark, g, 0, 0.16, -0.22);
  } else if (type === 'pistol') {
    pr([[0.09, 0.05], [0.09, 0.12], [-0.2, 0.12], [-0.21, 0.09], [-0.21, 0.05]], 0.045, G1, g);
    pr([[0.09, 0.05], [-0.15, 0.05], [-0.15, 0.01], [-0.04, 0.01], [0.0, -0.02], [0.09, -0.02]], 0.04, G2, g);
    pr([[0.01, 0.02], [0.09, 0.02], [0.12, -0.14], [0.04, -0.14]], 0.042, dark, g);
    pr([[-0.02, 0.02], [-0.04, -0.03], [0.03, -0.03], [0.03, 0.02]], 0.012, G2, g);
    tb(0.014, 0.014, 0.04, dark, g, -0.225, 0.085);
    bx(0.012, 0.02, 0.012, dark, g, 0, 0.13, 0.08);
    bx(0.01, 0.018, 0.01, dark, g, 0, 0.13, -0.19);
    bx(0.047, 0.018, 0.09, rc, g, 0, 0.065, -0.06);
  } else if (type === 'knockback') {
    const wood = 0x6a4020, brass = 0xc89838;
    box(0.07, 0.19, 0.08, wood, 0, -0.06, 0.04, g).rotation.x = -0.45;
    box(0.075, 0.08, 0.26, wood, 0, 0.04, -0.08, g);
    cyl(0.035, 0.34, brass, 0, 0.09, -0.22, g);
    cyl(0.06, 0.07, brass, 0, 0.09, -0.41, g);
    box(0.03, 0.09, 0.04, dark, 0, 0.11, 0.02, g).rotation.x = 0.5;
    box(0.085, 0.03, 0.12, rc, 0, 0.04, -0.1, g);
  } else if (type === 'ak47') {
    const wood = 0x8a4a22;
    box(0.085, 0.12, 0.42, dark, 0, 0.05, -0.14, g);
    box(0.09, 0.09, 0.24, wood, 0, 0.04, -0.46, g);
    cyl(0.018, 0.34, dark, 0, 0.05, -0.74, g);
    cyl(0.016, 0.26, mid, 0, 0.11, -0.52, g);
    box(0.02, 0.09, 0.02, dark, 0, 0.11, -0.86, g);
    box(0.05, 0.16, 0.09, mid, 0, -0.08, -0.22, g).rotation.x = 0.3;
    box(0.05, 0.12, 0.085, mid, 0, -0.19, -0.29, g).rotation.x = 0.75;
    box(0.055, 0.16, 0.07, wood, 0, -0.07, 0.04, g).rotation.x = -0.25;
    box(0.075, 0.13, 0.3, wood, 0, 0.0, 0.22, g);
    box(0.09, 0.03, 0.2, rc, 0, 0.12, -0.14, g);
  } else if (type === 'famas') {
    box(0.09, 0.14, 0.72, mid, 0, 0.04, -0.02, g);
    box(0.095, 0.18, 0.2, dark, 0, 0.01, 0.32, g);
    box(0.035, 0.035, 0.52, dark, 0, 0.2, -0.14, g);
    box(0.035, 0.1, 0.04, dark, 0, 0.15, -0.38, g);
    box(0.035, 0.1, 0.04, dark, 0, 0.15, 0.1, g);
    box(0.055, 0.2, 0.09, dark, 0, -0.1, 0.18, g);
    box(0.05, 0.15, 0.06, dark, 0, -0.08, -0.08, g).rotation.x = -0.25;
    box(0.05, 0.03, 0.2, dark, 0, -0.12, -0.17, g);
    cyl(0.018, 0.24, dark, 0, 0.05, -0.49, g);
    box(0.095, 0.035, 0.34, rc, 0, 0.05, -0.18, g);
  } else if (type === 'sniper' || type === 'zapotron') {
    const zap = type === 'zapotron';
    const body = zap ? 0xd8d8d0 : 0x5a3e24;
    pr([[0.2, 0.07], [0.62, 0.05], [0.64, -0.1], [0.5, -0.14], [0.3, -0.06], [0.05, -0.06]], 0.055, body, g);
    pr([[0.05, 0.03], [-0.45, 0.03], [-0.45, -0.05], [0.05, -0.06]], 0.05, body, g);
    pr([[0.2, 0.0], [0.2, 0.1], [-0.2, 0.1], [-0.2, 0.0]], 0.06, G2, g);
    bx(0.062, 0.02, 0.2, rc, g, 0, 0.05, -0.05);
    pr([[-0.02, 0.0], [-0.12, 0.0], [-0.12, -0.08], [-0.02, -0.08]], 0.04, dark, g);
    tb(0.022, 0.016, 0.8, dark, g, -0.65, 0.06);
    tb(0.03, 0.03, 0.1, G2, g, -1.08, 0.06);
    tb(0.035, 0.035, 0.3, dark, g, -0.02, 0.19);
    tb(0.035, 0.05, 0.07, dark, g, -0.2, 0.19);
    tb(0.05, 0.035, 0.06, dark, g, 0.17, 0.19);
    tb(0.042, 0.042, 0.004, 0x4aa0d0, g, -0.236, 0.19);
    bx(0.03, 0.07, 0.03, G2, g, 0, 0.135, -0.1);
    bx(0.03, 0.07, 0.03, G2, g, 0, 0.135, 0.1);
    const bolt = put(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), G3, g, 0.06, 0.07, 0.1);
    bolt.rotation.z = Math.PI / 2;
    put(new THREE.SphereGeometry(0.02, 6, 4), G3, g, 0.115, 0.07, 0.1);
    if (zap) {
      const coil = tb(0.04, 0.04, 0.3, 0x5ff0ff, g, -0.55, 0.06);
      coil.material = new THREE.MeshBasicMaterial({ color: 0x5ff0ff });
      for (const z of [-0.45, -0.55, -0.65]) {
        const ring = tb(0.048, 0.048, 0.02, 0x2a8aa0, g, z, 0.06);
        ring.material = new THREE.MeshBasicMaterial({ color: 0x2a8aa0 });
      }
    }
  }
  return g;
}

export function makeItemModel(item) {
  const g = new THREE.Group();
  if (item.kind === 'weapon') {
    const w = makeWeaponModel(item.type, item.rarity);
    w.rotation.y = Math.PI / 2; w.position.y = 0.15;
    w.scale.setScalar(1.4);
    g.add(w);
  } else if (item.kind === 'ammo') {
    box(0.35, 0.22, 0.25, 0x3a5a2a, 0, 0.11, 0, g);
    box(0.36, 0.05, 0.26, 0xd0b040, 0, 0.2, 0, g);
  } else if (item.kind === 'mat') {
    const c = item.type === 'wood' ? 0xa8784a : item.type === 'stone' ? 0xa86048 : 0x9aa4ae;
    for (let i = 0; i < 3; i++) box(0.5, 0.12, 0.25, c, 0, 0.07 + i * 0.13, (i % 2) * 0.05, g);
  } else if (item.kind === 'consumable') {
    const t = item.type;
    if (t === 'bandage') {
      const rz = (r, len, color, x, y, z) => { const geo = new THREE.CylinderGeometry(r, r, len, 10); geo.rotateZ(Math.PI / 2); return put(geo, color, g, x, y, z); };
      rz(0.13, 0.12, 0xf2f2f2, 0, 0.13, 0);
      rz(0.136, 0.03, 0xe0dccc, -0.04, 0.13, 0);
      rz(0.136, 0.03, 0xe0dccc, 0.04, 0.13, 0);
      rz(0.138, 0.036, 0xd03030, 0, 0.13, 0);
      rz(0.05, 0.125, 0x3a3a3a, 0, 0.13, 0);
      bx(0.11, 0.008, 0.22, 0xf2f2f2, g, 0, 0.006, 0.2);
      bx(0.11, 0.008, 0.03, 0xd03030, g, 0, 0.007, 0.3);
    }
    else if (t === 'medkit') {
      pr([[-0.15, 0.04], [-0.11, 0], [0.11, 0], [0.15, 0.04], [0.15, 0.22], [0.11, 0.26], [-0.11, 0.26], [-0.15, 0.22]], 0.45, 0xf2f2f2, g);
      bx(0.456, 0.012, 0.304, 0xc4c8cc, g, 0, 0.17, 0);
      for (const x of [-0.09, 0.09]) bx(0.03, 0.06, 0.03, 0x7c838c, g, x, 0.29, 0);
      bx(0.22, 0.03, 0.04, 0x30343a, g, 0, 0.335, 0);
      for (const z of [0.152, -0.152]) { bx(0.05, 0.15, 0.012, 0xd02020, g, 0, 0.12, z); bx(0.15, 0.05, 0.012, 0xd02020, g, 0, 0.12, z); }
      for (const x of [0.226, -0.226]) { bx(0.012, 0.13, 0.04, 0xd02020, g, x, 0.12, 0); bx(0.012, 0.04, 0.13, 0xd02020, g, x, 0.12, 0); }
      for (const x of [-0.15, 0.15]) bx(0.045, 0.06, 0.018, 0x7c838c, g, x, 0.17, 0.152);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(0.05, 0.05, 0.05, 0xb01818, g, sx * 0.2, 0.025, sz * 0.12);
    }
    else {
      const big = t === 'shield';
      const k = big ? 1 : 0.65;
      const glass = new THREE.MeshPhongMaterial({ color: 0x3aa8ff, emissive: 0x1a5aff, emissiveIntensity: 0.5, transparent: true, opacity: 0.9, flatShading: true });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.2 * k, 8, 6), glass);
      body.position.y = 0.2 * k; body.castShadow = true; g.add(body);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * k, 0.085 * k, 0.16 * k, 8), glass);
      neck.position.y = 0.4 * k; g.add(neck);
      put(new THREE.CylinderGeometry(0.075 * k, 0.075 * k, 0.03 * k, 8), 0xe0b030, g, 0, 0.49 * k, 0);
      put(new THREE.CylinderGeometry(0.05 * k, 0.04 * k, 0.07 * k, 8), 0x8a5a2a, g, 0, 0.545 * k, 0);
      const shine = new THREE.Mesh(new THREE.BoxGeometry(0.04 * k, 0.1 * k, 0.012), new THREE.MeshBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.7 }));
      shine.position.set(-0.07 * k, 0.26 * k, 0.17 * k); shine.rotation.z = 0.4; g.add(shine);
      if (big) {
        const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: 0xbfe4ff }));
        badge.position.set(0, 0.2, 0.19); badge.scale.set(1, 1.2, 0.3); g.add(badge);
      }
    }
  }
  return g;
}

export function makeChestModel() {
  const g = new THREE.Group();
  const wood = 0x7a4e24, wood2 = 0x8a5a2a, gold = 0xe0b030, gold2 = 0xf0d050, iron = 0x3a3a40;
  bx(1.0, 0.46, 0.6, wood, g, 0, 0.25, 0);
  bx(1.04, 0.06, 0.64, iron, g, 0, 0.03, 0);
  for (const y of [0.14, 0.26, 0.38]) bx(1.012, 0.012, 0.612, 0x5a3818, g, 0, y, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(0.09, 0.5, 0.09, iron, g, sx * 0.48, 0.25, sz * 0.28);
  for (const x of [-0.3, 0.3]) bx(0.09, 0.46, 0.64, gold, g, x, 0.25, 0);
  bx(1.04, 0.06, 0.64, gold, g, 0, 0.49, 0);
  const lid = new THREE.Group();
  lid.position.set(0, 0.52, 0.3);
  const arc = (k) => { const pts = []; for (let i = 0; i <= 6; i++) { const a = Math.PI * i / 6; pts.push([-0.3 + 0.3 * k * Math.cos(a), 0.24 * k * Math.sin(a)]); } return pts; };
  pr(arc(1), 1.0, wood2, lid);
  for (const x of [-0.3, 0.3]) pr(arc(1.06), 0.09, gold, lid, x);
  pr(arc(1.03), 0.06, iron, lid, -0.48);
  pr(arc(1.03), 0.06, iron, lid, 0.48);
  bx(0.2, 0.17, 0.05, gold2, lid, 0, 0.02, -0.61);
  bx(0.05, 0.06, 0.012, iron, lid, 0, 0.02, -0.64);
  bx(0.2, 0.04, 0.05, gold, lid, 0, 0.12, -0.6);
  g.add(lid);
  g.userData.lid = lid;
  return g;
}

// Battle Bus: rounded blue bus hanging under a striped hot-air balloon, with turbines and thrusters.
// front = -z. userData.update(t, dt) animates fans, flames and the balloon.
export function makeBus() {
  const g = new THREE.Group();
  const bus = new THREE.Group(); g.add(bus);
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15, ...o });
  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = bus) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const blue = std(0x2a7fe8), dark = std(0x1b4f9c), white = std(0xf4f6fa), chrome = std(0xd8dde4, { metalness: 0.85, roughness: 0.25 });
  const glass = std(0x7fc4ff, { roughness: 0.08, metalness: 0.3, emissive: 0x0a2a4a }), black = std(0x1c1f24, { roughness: 0.8 });
  const L = 10.5, W = 3.7, Hh = 3.3;
  // body
  mesh(new RoundedBoxGeometry(W, Hh, L, 3, 0.5), blue, 0, 0, 0);
  mesh(new RoundedBoxGeometry(W + 0.04, 0.95, L + 0.04, 2, 0.35), dark, 0, -Hh / 2 + 0.5, 0);
  mesh(new RoundedBoxGeometry(W - 0.3, 0.32, L - 0.6, 2, 0.15), white, 0, Hh / 2 + 0.05, 0);
  mesh(new THREE.BoxGeometry(W + 0.08, 0.16, L - 0.8), white, 0, -0.35, 0); // belt stripe
  // side windows + pillars
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = -3.3 + i * 1.45;
      mesh(new THREE.BoxGeometry(0.06, 1.15, 1.2), glass, sx * (W / 2 + 0.01), 0.55, z);
      mesh(new THREE.BoxGeometry(0.08, 1.3, 0.12), white, sx * (W / 2 + 0.02), 0.55, z + 0.66);
    }
    mesh(new THREE.BoxGeometry(0.08, 0.1, 8.9), white, sx * (W / 2 + 0.02), 1.18, -0.05);
    mesh(new THREE.BoxGeometry(0.08, 0.1, 8.9), white, sx * (W / 2 + 0.02), -0.08, -0.05);
    // door (right side front)
    if (sx > 0) mesh(new THREE.BoxGeometry(0.07, 2.2, 1.0), glass, W / 2 + 0.01, -0.15, -4.55);
    // wheel arches + wheels
    for (const z of [-3.3, 3.2]) {
      mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.12, 20, 1, false, 0, Math.PI), black, sx * (W / 2 + 0.02), -Hh / 2 + 0.05, z).rotation.set(0, 0, Math.PI / 2);
      const wh = new THREE.Group(); wh.position.set(sx * (W / 2 - 0.25), -Hh / 2 - 0.15, z); bus.add(wh);
      mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.6, 20), black, 0, 0, 0, wh).rotation.z = Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.64, 14), chrome, 0, 0, 0, wh).rotation.z = Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.7, 8), dark, 0, 0, 0, wh).rotation.z = Math.PI / 2;
    }
  }
  // front: windshield, grille, headlights, bumper
  const fz = -L / 2 - 0.01;
  mesh(new THREE.BoxGeometry(W - 0.5, 1.35, 0.06), glass, 0, 0.6, fz);
  mesh(new THREE.BoxGeometry(0.12, 1.4, 0.08), white, 0, 0.6, fz - 0.02);
  mesh(new THREE.BoxGeometry(W - 0.4, 0.4, 0.08), white, 0, 1.45, fz - 0.01);
  const sign = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d');
    x.fillStyle = '#10213f'; x.fillRect(0, 0, 256, 48); x.fillStyle = '#ffd23c'; x.font = '900 34px Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('BATTLE BUS', 128, 26);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  mesh(new THREE.PlaneGeometry(2.4, 0.42), new THREE.MeshBasicMaterial({ map: sign }), 0, 1.45, fz - 0.06).rotation.y = Math.PI;
  mesh(new THREE.BoxGeometry(1.9, 0.75, 0.12), chrome, 0, -0.75, fz - 0.03);
  for (let i = 0; i < 5; i++) mesh(new THREE.BoxGeometry(1.7, 0.06, 0.06), black, 0, -1.02 + i * 0.13, fz - 0.1);
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 1.6 });
  for (const sx of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 16), chrome, sx * 1.35, -0.75, fz - 0.04).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 16), lightMat, sx * 1.35, -0.75, fz - 0.06).rotation.x = Math.PI / 2;
    mesh(new THREE.BoxGeometry(0.1, 0.5, 0.1), black, sx * (W / 2 + 0.15), 0.8, fz + 0.2); // mirror arm
    mesh(new THREE.BoxGeometry(0.15, 0.45, 0.3), black, sx * (W / 2 + 0.25), 0.95, fz + 0.1);
  }
  mesh(new RoundedBoxGeometry(W + 0.2, 0.32, 0.4, 2, 0.12), chrome, 0, -Hh / 2 + 0.05, -L / 2 - 0.12);
  mesh(new RoundedBoxGeometry(W + 0.2, 0.32, 0.4, 2, 0.12), chrome, 0, -Hh / 2 + 0.05, L / 2 + 0.12);
  // rear window + tail lights
  mesh(new THREE.BoxGeometry(W - 0.8, 1.0, 0.06), glass, 0, 0.65, L / 2 + 0.01);
  const tail = new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2010, emissiveIntensity: 1.2 });
  for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.35, 0.5, 0.08), tail, sx * 1.5, -0.6, L / 2 + 0.03);
  // side turbines (spinning fans) + rear thrusters with flames
  const fans = [], flames = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const innerMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0 });
  for (const sx of [-1, 1]) {
    const tg = new THREE.Group(); tg.position.set(sx * (W / 2 + 0.9), 0.9, 1.5); bus.add(tg);
    mesh(new THREE.BoxGeometry(0.9, 0.25, 1.2), dark, -sx * 0.5, 0, 0, tg);
    const shell = mesh(new THREE.CylinderGeometry(0.75, 0.62, 2.4, 20, 1, true), std(0xe9edf2, { side: THREE.DoubleSide, metalness: 0.6, roughness: 0.3 }), 0, 0, 0, tg); shell.rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.75, 0.09, 8, 24), chrome, 0, 0, -1.2, tg);
    mesh(new THREE.TorusGeometry(0.64, 0.08, 8, 24), dark, 0, 0, 1.2, tg);
    const fan = new THREE.Group(); fan.position.z = -0.9; tg.add(fan); fans.push(fan);
    for (let k = 0; k < 6; k++) { const bl = mesh(new THREE.BoxGeometry(0.16, 0.66, 0.04), std(0x3a4350), 0, 0.33, 0, fan); bl.parent.remove(bl); const piv = new THREE.Group(); piv.rotation.z = (k / 6) * Math.PI * 2; piv.add(bl); bl.rotation.y = 0.5; fan.add(piv); }
    mesh(new THREE.SphereGeometry(0.18, 12, 8), chrome, 0, 0, -0.95, tg);
    mesh(new THREE.CircleGeometry(0.58, 20), innerMat, 0, 0, 1.15, tg);
    const fl = mesh(new THREE.ConeGeometry(0.5, 2.0, 16, 1, true), flameMat, 0, 0, 2.2, tg); fl.rotation.x = Math.PI / 2; fl.castShadow = false; flames.push(fl);
  }
  // balloon (lathe with coloured gores)
  const prof = [];
  for (let i = 0; i <= 24; i++) {
    const a = i / 24; // 0 bottom -> 1 top
    const y = -4.6 + a * 10.2;
    const r = a < 0.12 ? 1.1 + a * 9 : Math.sin(Math.min(1, (a - 0.02) / 0.98) * Math.PI * 0.92 + 0.14) * 5.6 * (1 - Math.pow(Math.max(0, a - 0.75) / 0.25, 3) * 0.95);
    prof.push(new THREE.Vector2(Math.max(0.05, r), y));
  }
  const lg = new THREE.LatheGeometry(prof, 24);
  const cols = [], pos = lg.attributes.position;
  const gc = [new THREE.Color(0x2f8ff0), new THREE.Color(0xffffff), new THREE.Color(0x63b8ff), new THREE.Color(0xffffff)];
  const band = new THREE.Color(0xffd23c);
  for (let i = 0; i < pos.count; i++) {
    const ang = Math.atan2(pos.getZ(i), pos.getX(i)) + Math.PI, gore = Math.floor((ang / (Math.PI * 2)) * 12 + 0.0001) % 4;
    const y = pos.getY(i);
    const c = Math.abs(y - (-1.4)) < 0.35 ? band : gc[gore];
    cols.push(c.r, c.g, c.b);
  }
  lg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  lg.computeVertexNormals();
  const balloon = new THREE.Group(); balloon.position.y = 11.2; g.add(balloon);
  const bm = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })); bm.castShadow = true; balloon.add(bm);
  // burner ring + ropes to the bus roof
  mesh(new THREE.TorusGeometry(1.15, 0.1, 8, 24), dark, 0, -4.6, 0, balloon).rotation.x = Math.PI / 2;
  const burner = mesh(new THREE.ConeGeometry(0.45, 1.1, 12, 1, true), flameMat, 0, -4.2, 0, balloon); burner.castShadow = false; flames.push(burner);
  const pts = [];
  for (const [x, z] of [[-1.5, -4.2], [1.5, -4.2], [-1.5, 4.2], [1.5, 4.2], [-1.6, 0], [1.6, 0]]) {
    const ang = Math.atan2(z, x);
    pts.push(x, Hh / 2 + 0.2, z, Math.cos(ang) * 1.1, 11.2 - 4.6, Math.sin(ang) * 1.1);
    pts.push(Math.cos(ang) * 1.1, 11.2 - 4.6, Math.sin(ang) * 1.1, Math.cos(ang) * 4.2, 11.2 - 2.2, Math.sin(ang) * 4.2 * 1.0);
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x2a2a2a })));
  for (const [x, z] of [[-1.5, -4.2], [1.5, -4.2], [-1.5, 4.2], [1.5, 4.2]]) mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.35, 8), chrome, x, Hh / 2 + 0.3, z);
  g.userData.update = (t, dt) => {
    for (const f of fans) f.rotation.z += dt * 18;
    flames.forEach((f, i) => { const k = 0.85 + Math.sin(t * 31 + i * 2) * 0.12 + Math.random() * 0.08; f.scale.set(k, 0.9 + (k - 0.85) * 2, k); });
    balloon.rotation.y = Math.sin(t * 0.4) * 0.05;
    bus.rotation.z = Math.sin(t * 1.3) * 0.025; bus.rotation.x = Math.sin(t * 0.9) * 0.015;
  };
  g.scale.setScalar(1.3);
  return g;
}

export function makeGlider(color = 0xff7a30) {
  // curved parafoil canopy with alternating stripes, like the default glider
  const g = new THREE.Group();
  const W = 3.8, D = 1.5, SX = 12;
  const geo = new THREE.BoxGeometry(W, 0.08, D, SX, 1, 2);
  const pos = geo.attributes.position, cols = [];
  const c1 = new THREE.Color(color), c2 = new THREE.Color(0xffffff), c3 = new THREE.Color(color).multiplyScalar(0.55);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), u = x / (W / 2);
    pos.setY(i, pos.getY(i) - u * u * 0.55 + Math.cos((z / D) * Math.PI) * 0.06);
    pos.setZ(i, z * (1 - Math.abs(u) * 0.25));
    const seg = Math.floor(((x + W / 2) / W) * SX - 1e-4);
    const c = pos.getY(i) < -u * u * 0.55 ? c3 : seg % 3 === 1 ? c2 : c1;
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const wing = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, side: THREE.DoubleSide }));
  wing.position.set(0, 3.0, -0.15); wing.castShadow = true;
  g.add(wing);
  // cords from the canopy to the hands
  const pts = [];
  for (const sx of [-1, 1]) for (const k of [0.3, 0.65, 1]) { pts.push(sx * 0.22, 1.95, -0.05, sx * k * W / 2 * 0.95, 3.0 - k * k * 0.55, -0.15 + (k - 0.6) * 0.2); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x222222 })));
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6), M(0x333333)); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.95, -0.05); g.add(bar);
  return g;
}
