import * as THREE from 'three';
import { RARITY } from './config.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const matCache = new Map();
function M(color, opts = {}) {
  const k = color + JSON.stringify(opts);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial({ color, ...opts }));
  return matCache.get(k);
}
function box(w, h, d, color, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}
function cyl(r, h, color, x, y, z, parent, rotX = Math.PI / 2) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), M(color));
  m.position.set(x, y, z); m.rotation.x = rotX; m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}

// Weapon models: barrel points to -z, origin = grip
export function makeWeaponModel(type, rarity = 0) {
  const g = new THREE.Group();
  const rc = new THREE.Color(RARITY[rarity]?.color || '#888').getHex();
  const dark = 0x2a2c30, mid = 0x4a4e55, light = 0x9aa0a8;
  if (type === 'pickaxe') {
    cyl(0.035, 0.9, 0x7a5a3a, 0, 0.35, 0, g, 0);
    const head = box(0.08, 0.08, 0.7, light, 0, 0.78, 0, g);
    head.rotation.x = 0.15;
    box(0.1, 0.1, 0.12, 0x8a62d0, 0, 0.78, 0, g);
    return g;
  }
  if (type === 'ar' || type === 'scar') {
    box(0.08, 0.12, 0.75, type === 'scar' ? 0x8a7a5a : dark, 0, 0.05, -0.25, g);
    box(0.06, 0.18, 0.08, dark, 0, -0.07, -0.05, g);
    box(0.05, 0.16, 0.07, mid, 0, -0.08, -0.28, g).rotation.x = 0.3;
    box(0.07, 0.11, 0.28, type === 'scar' ? 0x8a7a5a : mid, 0, 0.03, 0.22, g);
    cyl(0.018, 0.3, dark, 0, 0.06, -0.75, g);
    box(0.04, 0.05, 0.16, rc, 0, 0.14, -0.2, g);
    box(0.085, 0.03, 0.3, rc, 0, 0.0, -0.35, g);
  } else if (type === 'pump') {
    box(0.09, 0.11, 0.55, 0x5a3a20, 0, 0.04, 0.05, g);
    cyl(0.03, 0.75, dark, 0, 0.08, -0.45, g);
    cyl(0.028, 0.6, mid, 0, 0.02, -0.4, g);
    box(0.08, 0.07, 0.18, rc, 0, 0.0, -0.45, g);
    box(0.06, 0.16, 0.07, 0x5a3a20, 0, -0.08, 0.05, g);
  } else if (type === 'smg') {
    box(0.08, 0.13, 0.45, dark, 0, 0.04, -0.12, g);
    box(0.05, 0.22, 0.06, mid, 0, -0.12, -0.12, g);
    box(0.05, 0.15, 0.06, dark, 0, -0.07, 0.05, g);
    cyl(0.02, 0.18, dark, 0, 0.06, -0.42, g);
    box(0.085, 0.03, 0.2, rc, 0, 0.12, -0.15, g);
  } else if (type === 'pistol') {
    box(0.06, 0.09, 0.26, dark, 0, 0.05, -0.08, g);
    box(0.05, 0.15, 0.06, mid, 0, -0.05, 0.02, g).rotation.x = -0.2;
    box(0.065, 0.025, 0.1, rc, 0, 0.1, -0.08, g);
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
    const body = type === 'zapotron' ? 0xd8d8d0 : 0x5a3e24;
    box(0.08, 0.12, 0.7, body, 0, 0.03, -0.05, g);
    cyl(0.022, 0.75, dark, 0, 0.06, -0.75, g);
    cyl(0.045, 0.35, 0x222222, 0, 0.17, -0.12, g);
    box(0.05, 0.15, 0.07, body, 0, -0.08, 0.0, g);
    box(0.085, 0.03, 0.3, rc, 0, -0.02, -0.3, g);
    if (type === 'zapotron') { const coil = cyl(0.05, 0.25, 0x3fe0ff, 0, 0.05, -0.55, g); coil.material = new THREE.MeshBasicMaterial({ color: 0x5ff0ff }); }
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
    if (t === 'bandage') { const b = cyl(0.12, 0.12, 0xf0f0f0, 0, 0.12, 0, g, 0); b.rotation.z = Math.PI / 2; box(0.05, 0.05, 0.26, 0xd03030, 0, 0.12, 0, g); }
    else if (t === 'medkit') { box(0.45, 0.28, 0.3, 0xf2f2f2, 0, 0.14, 0, g); box(0.2, 0.06, 0.32, 0xd02020, 0, 0.14, 0, g); box(0.06, 0.2, 0.32, 0xd02020, 0, 0.14, 0, g); }
    else {
      const big = t === 'shield';
      const m = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.2 : 0.13, 12, 8), new THREE.MeshPhongMaterial({ color: 0x3aa8ff, emissive: 0x1a5aff, emissiveIntensity: 0.5, transparent: true, opacity: 0.9 }));
      m.position.y = big ? 0.2 : 0.13; g.add(m);
      cyl(0.05, 0.12, 0xd0d0d0, 0, big ? 0.43 : 0.3, 0, g, 0);
    }
  }
  return g;
}

export function makeChestModel() {
  const g = new THREE.Group();
  box(1.0, 0.5, 0.6, 0x7a4e24, 0, 0.25, 0, g);
  box(1.04, 0.08, 0.64, 0xe0b030, 0, 0.5, 0, g);
  const lid = new THREE.Group();
  lid.position.set(0, 0.52, 0.3);
  box(1.0, 0.22, 0.6, 0x8a5a2a, 0, 0.1, -0.3, lid);
  box(1.04, 0.05, 0.64, 0xe0b030, 0, 0.22, -0.3, lid);
  box(0.14, 0.18, 0.06, 0xf0d050, 0, 0.0, -0.62, lid);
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
