import * as THREE from 'three';
import { TILE as T, WALL_H as H, MAT_HP, MAT_BUILD_TIME } from './config.js';
import { TEX } from './textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rayAABB } from './util.js';

const TYPES = ['wall', 'floor', 'stair', 'cone'];
const MATS = ['wood', 'stone', 'metal'];
const CAP = { wall: 6000, floor: 5000, stair: 1200, cone: 2500 };
const STAIR_LEN = Math.sqrt(T * T + H * H);
const STAIR_ANG = Math.atan2(H, T);
// edit grids: [cols, rows] in the piece's local frame
export const EDIT_GRID = { wall: [3, 3], floor: [3, 3], stair: [2, 2], cone: [2, 2] };
const FULL = { wall: 511, floor: 511, stair: 15, cone: 15 };
// prefab wall variants used by the map's houses (tile 4 = centre, tile 1 = bottom centre)
export const VARIANT_MASK = { win: 1 << 4, door: (1 << 1) | (1 << 4), win2: (1 << 3) | (1 << 5), shop: (1 << 3) | (1 << 4) | (1 << 5) };
const VARIANTS = { wall: ['plain', 'win', 'door', 'win2', 'shop'], stair: ['roof'] };
// local-space box (center xyz + size xyz) of an edit tile
function tileBox(type, i) {
  const [c, r] = EDIT_GRID[type];
  const col = i % c, row = Math.floor(i / c);
  if (type === 'wall') return [-T / 2 + (col + 0.5) * T / 3, -H / 2 + (row + 0.5) * H / 3, 0, T / 3, H / 3, 0.22];
  if (type === 'floor') return [-T / 2 + (col + 0.5) * T / 3, 0, -T / 2 + (row + 0.5) * T / 3, T / 3, 0.22, T / 3];
  if (type === 'stair') return [-T / 4 + col * T / 2, 0, -STAIR_LEN / 4 + row * STAIR_LEN / 2, T / 2, 0.22, STAIR_LEN / 2];
  return [-T / 4 + col * T / 2, H * 0.3, -T / 4 + row * T / 2, T / 2, H * 0.6, T / 2];
}
// tile index from a local-space point (or -1)
function tileFromLocal(type, x, y, z) {
  const [c, r] = EDIT_GRID[type];
  let u, v;
  if (type === 'wall') { u = (x + T / 2) / T; v = (y + H / 2) / H; }
  else if (type === 'stair') { u = (x + T / 2) / T; v = (z + STAIR_LEN / 2) / STAIR_LEN; }
  else { u = (x + T / 2) / T; v = (z + T / 2) / T; }
  if (u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) return -1;
  const col = Math.min(c - 1, Math.max(0, Math.floor(u * c))), row = Math.min(r - 1, Math.max(0, Math.floor(v * r)));
  return row * c + col;
}
// one cone quadrant as a 2-triangle pyramid facet pair (exact match of the full pyramid)
function coneQuadGeom(i) {
  const sx = i % 2 ? 1 : -1, sz = i >= 2 ? 1 : -1, h = H * 0.6, a = T / 2;
  const C = [sx * a, 0, sz * a], X = [0, 0, sz * a], Z = [sx * a, 0, 0], P = [0, h, 0];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...C, ...X, ...P, ...C, ...P, ...Z], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1, 0, 0, 0.5, 1, 1, 0], 2));
  g.computeVertexNormals();
  return g;
}

function makeGeom(type) {
  if (type === 'wall') return new THREE.BoxGeometry(T, H, 0.22);
  if (type === 'floor') return new THREE.BoxGeometry(T, 0.22, T);
  if (type === 'stair') {
    // ramp slab + step ridges
    const g = new THREE.BoxGeometry(T, 0.22, STAIR_LEN);
    return g;
  }
  const g = new THREE.ConeGeometry(T / Math.SQRT2, H * 0.6, 4, 1, false, Math.PI / 4);
  g.translate(0, H * 0.3, 0);
  return g;
}

const _c = new THREE.Color();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export class BuildSystem {
  constructor(scene) {
    this.scene = scene;
    this.pieces = new Map();
    this.grid = new Map(); // cellKey -> Set(piece)
    this.edgeMap = new Map();
    this.collapseQ = [];
    this.falling = [];
    this.heightAt = null;
    this.onCollapse = null;
    this.groups = {};
    this.anim = [];
    this.tileGeoms = {};
    this.decorBy = new Map();
    this.decorKinds = {};
    const white = new THREE.Color(1, 1, 1);
    for (const type of TYPES) {
      const geom = makeGeom(type);
      for (const mat of MATS) {
        const tex = TEX[mat];
        const Mat = mat === 'metal' ? THREE.MeshPhongMaterial : THREE.MeshLambertMaterial; // Metall glänzt
        const material = new Mat({ map: tex, normalMap: TEX[mat + 'N'], color: 0xffffff, ...(mat === 'metal' ? { specular: 0x55606a, shininess: 45 } : {}) });
        if (type === 'cone' && mat === 'wood') { material.map = TEX.roof; material.normalMap = TEX.roofN; }
        const mesh = new THREE.InstancedMesh(geom, material, CAP[type]);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(mesh);
        this.groups[type + mat] = { mesh, free: [], slots: [] };
        // variants (window/door walls, shingle roofs) share material + collision logic
        for (const v of VARIANTS[type] || []) {
          let vg = geom, vm = material;
          if (type === 'wall') {
            const mask = VARIANT_MASK[v] || 0, parts = [];
            if (mask) { for (let i = 0; i < 9; i++) if (!((mask >> i) & 1)) parts.push(this.tileGeom('wall', i)); vg = mergeGeometries(parts); }
            if (!this.houseMats) this.houseMats = {};
            vm = this.houseMats[mat] || (this.houseMats[mat] = mat === 'metal' ? new THREE.MeshPhongMaterial({ map: TEX.metal, normalMap: TEX.metalN, specular: 0x55606a, shininess: 45 }) : new THREE.MeshLambertMaterial({ map: mat === 'wood' ? TEX.siding : TEX[mat], normalMap: mat === 'wood' ? TEX.sidingN : TEX[mat + 'N'], color: 0xffffff }));
          } else if (v === 'roof') {
            if (!this.roofMat) this.roofMat = new THREE.MeshLambertMaterial({ map: TEX.shingle, normalMap: TEX.shingleN, color: 0xffffff });
            vm = this.roofMat;
          }
          const vmesh = new THREE.InstancedMesh(vg, vm, v === 'roof' ? 1200 : v === 'plain' ? 3000 : 1600);
          vmesh.count = 0; vmesh.frustumCulled = false; vmesh.castShadow = true; vmesh.receiveShadow = true;
          vmesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          scene.add(vmesh);
          this.groups[type + mat + v] = { mesh: vmesh, free: [], slots: [] };
        }
      }
    }
    for (const g of Object.values(this.groups)) { for (let i = 0; i < g.mesh.instanceMatrix.count; i++) g.mesh.setColorAt(i, white); }
    this.makeGhosts();
    this.dsMats = new Map();
    this.makeEditOverlay();
  }

  tileGeom(type, i) {
    const k = type + i;
    if (!this.tileGeoms[k]) {
      if (type === 'cone') this.tileGeoms[k] = coneQuadGeom(i);
      else {
        const b = tileBox(type, i); const g = new THREE.BoxGeometry(b[3], b[4], b[5]); g.translate(b[0], b[1], b[2]);
        // remap UVs so the texture stays continuous across tiles
        const [c, r] = EDIT_GRID[type], col = i % c, row = Math.floor(i / c), uv = g.attributes.uv;
        for (let j = 0; j < uv.count; j++) uv.setXY(j, (col + uv.getX(j)) / c, (row + uv.getY(j)) / r);
        this.tileGeoms[k] = g;
      }
    }
    return this.tileGeoms[k];
  }

  // ---------- edit mode ----------
  editable(p) { return !!p && !p.dead && !p.world; }
  fullMask(type) { return FULL[type]; }
  tileAt(p, x, y, z) {
    if (!p.inv) p.inv = this.pieceTransform(p, 1).clone().invert();
    _p.set(x, y, z).applyMatrix4(p.inv);
    return tileFromLocal(p.type, _p.x, _p.y, _p.z);
  }
  removedAt(p, x, y, z) {
    if (!p.edit) return false;
    const i = this.tileAt(p, x, y, z);
    return i >= 0 && (p.edit >> i) & 1;
  }
  // which tile of piece p the ray (o,d) points at
  tileHit(p, o, d) {
    const M = this.pieceTransform(p, 1);
    const inv = M.clone().invert();
    const lo = _p.copy(o).applyMatrix4(inv);
    const ld = _s.copy(d).transformDirection(inv);
    let t;
    if (p.type === 'wall') { if (Math.abs(ld.z) < 1e-4) return -1; t = -lo.z / ld.z; }
    else { const py = p.type === 'cone' ? H * 0.3 : 0; if (Math.abs(ld.y) < 1e-4) return -1; t = (py - lo.y) / ld.y; }
    if (t < 0 || t > 40) return -1;
    return tileFromLocal(p.type, lo.x + ld.x * t, lo.y + ld.y * t, lo.z + ld.z * t);
  }
  // logical holes of prefab walls (collision + rays) without the per-tile edit meshes
  computeSub(p, mask) {
    p.edit = mask;
    p.subBoxes = [];
    const M = this.pieceTransform(p, 1).clone();
    const n = EDIT_GRID[p.type][0] * EDIT_GRID[p.type][1];
    for (let i = 0; i < n; i++) {
      if ((mask >> i) & 1) continue;
      const b = tileBox(p.type, i), bb = new THREE.Box3();
      for (let k = 0; k < 8; k++) {
        _p.set(b[0] + (k & 1 ? 0.5 : -0.5) * b[3], b[1] + (k & 2 ? 0.5 : -0.5) * b[4], b[2] + (k & 4 ? 0.5 : -0.5) * b[5]).applyMatrix4(M);
        bb.expandByPoint(_p);
      }
      p.subBoxes.push([bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z]);
    }
    p.inv = null;
  }

  // ---------- decoration attached to pieces (window frames, chimneys, awnings ...) ----------
  // registerDecor(kind, geometry, material, cap) then attachDecor(pieceKey, kind, matrix, color)
  registerDecor(kind, geo, mat, cap = 2000) {
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = !mat.transparent; mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.decorKinds[kind] = { mesh };
    return mesh;
  }
  attachDecor(key, kind, m, color = 0xffffff) {
    const K = this.decorKinds[kind];
    if (!K || K.mesh.count >= K.mesh.instanceMatrix.count) return;
    const j = K.mesh.count++;
    const p = this.pieces.get(key);
    K.mesh.setMatrixAt(j, p ? m : _m.makeScale(0, 0, 0));
    K.mesh.setColorAt(j, _c.set(color));
    K.mesh.instanceMatrix.needsUpdate = true; K.mesh.instanceColor.needsUpdate = true;
    let l = this.decorBy.get(key); if (!l) { l = []; this.decorBy.set(key, l); }
    l.push({ K, j, m: m.clone() });
  }

  setEdit(key, mask) {
    const p = this.pieces.get(key);
    if (!p) return null;
    mask = (mask | 0) & FULL[p.type];
    if (mask === FULL[p.type]) mask = 0;
    p.edit = mask;
    if (p.editMesh) { this.scene.remove(p.editMesh); p.editMesh = null; }
    p.subBoxes = null;
    if (mask) {
      const grp = new THREE.Group();
      const base = p.group.mesh.material;
      let mat = base;
      if (p.type === 'cone') { mat = this.dsMats.get(base); if (!mat) { mat = base.clone(); mat.side = THREE.DoubleSide; this.dsMats.set(base, mat); } }
      const n = EDIT_GRID[p.type][0] * EDIT_GRID[p.type][1];
      const M = this.pieceTransform(p, 1).clone();
      p.subBoxes = [];
      for (let i = 0; i < n; i++) {
        if ((mask >> i) & 1) continue;
        const m = new THREE.Mesh(this.tileGeom(p.type, i), mat);
        m.castShadow = m.receiveShadow = true;
        grp.add(m);
        // world AABB of the tile (used for wall/floor collision + rays)
        const b = tileBox(p.type, i), bb = new THREE.Box3();
        for (let k = 0; k < 8; k++) {
          _p.set(b[0] + (k & 1 ? 0.5 : -0.5) * b[3], b[1] + (k & 2 ? 0.5 : -0.5) * b[4], b[2] + (k & 4 ? 0.5 : -0.5) * b[5]).applyMatrix4(M);
          bb.expandByPoint(_p);
        }
        p.subBoxes.push([bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z]);
      }
      p.group.mesh.setMatrixAt(p.idx, _m.makeScale(0, 0, 0));
      p.group.mesh.instanceMatrix.needsUpdate = true;
      p.editMesh = grp;
      this.applyMatrix(p, this.pieceTransform(p, p.buildT >= 1 ? 1 : 0.2 + 0.8 * Math.min(1, p.buildT * 3)));
      this.scene.add(grp);
      if (p.hidden) grp.visible = false;
    } else {
      p.group.mesh.setMatrixAt(p.idx, this.pieceTransform(p, p.buildT >= 1 ? 1 : 0.2 + 0.8 * Math.min(1, p.buildT * 3)));
      p.group.mesh.instanceMatrix.needsUpdate = true;
    }
    return p;
  }
  applyMatrix(p, m) {
    if (p.editMesh) { m.decompose(p.editMesh.position, p.editMesh.quaternion, p.editMesh.scale); return; }
    p.group.mesh.setMatrixAt(p.idx, m);
    p.group.mesh.instanceMatrix.needsUpdate = true;
  }
  // hide the real piece while its blueprint is shown
  setHidden(p, hidden) {
    p.hidden = hidden;
    if (p.editMesh) p.editMesh.visible = !hidden;
    else { p.group.mesh.setMatrixAt(p.idx, hidden ? _m.makeScale(0, 0, 0) : this.pieceTransform(p, 1)); p.group.mesh.instanceMatrix.needsUpdate = true; }
  }

  makeEditOverlay() {
    this.editOv = new THREE.Group();
    this.editOv.visible = false;
    this.editOv.renderOrder = 11;
    this.scene.add(this.editOv);
    this.editTiles = [];
  }
  // sel = bitmask of tiles marked for removal, hover = tile index or -1
  showEdit(p, sel, hover) {
    const ov = this.editOv;
    if (!p) { ov.visible = false; return; }
    if (ov.userData.key !== p.key) {
      for (const c of [...ov.children]) { ov.remove(c); c.material.dispose(); c.children.forEach((l) => l.material.dispose()); }
      this.editTiles = [];
      const n = EDIT_GRID[p.type][0] * EDIT_GRID[p.type][1];
      for (let i = 0; i < n; i++) {
        const g = this.tileGeom(p.type, i);
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }));
        m.scale.setScalar(0.96);
        const l = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.95 }));
        m.add(l);
        m.renderOrder = 11;
        ov.add(m);
        this.editTiles.push(m);
      }
      ov.userData.key = p.key;
      // shrink each tile toward its own center so the grid gaps read clearly
      this.editTiles.forEach((m, i) => {
        const b = tileBox(p.type, i);
        m.position.set(b[0] * 0.04, b[1] * 0.04, b[2] * 0.04);
      });
    }
    const M = this.pieceTransform(p, 1);
    M.decompose(ov.position, ov.quaternion, ov.scale);
    this.editTiles.forEach((m, i) => {
      const off = (sel >> i) & 1, hov = i === hover;
      m.material.color.set(off ? (hov ? 0x6a7cff : 0x2a3a8a) : hov ? 0x9ad6ff : 0x4aa8ff);
      m.material.opacity = off ? (hov ? 0.3 : 0.12) : hov ? 0.6 : 0.4;
      m.children[0].material.opacity = off ? 0.35 : 0.95;
    });
    ov.visible = true;
  }

  makeGhosts() {
    this.ghosts = {};
    const mat = new THREE.MeshBasicMaterial({ color: 0x5ab8ff, transparent: true, opacity: 0.28, depthWrite: false });
    const lineMat = new THREE.LineBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.9 });
    for (const type of TYPES) {
      const geom = makeGeom(type);
      const m = new THREE.Mesh(geom, mat.clone());
      const grid = new THREE.LineSegments(new THREE.EdgesGeometry(geom), lineMat.clone());
      m.add(grid);
      // inner grid lines for that Fortnite blueprint look
      if (type !== 'cone') {
        const pts = [];
        const w = T, hh = type === 'wall' ? H : STAIR_LEN;
        for (let i = 1; i < 4; i++) {
          const a = -w / 2 + (w * i) / 4;
          if (type === 'wall') { pts.push(a, -H / 2, 0.12, a, H / 2, 0.12); pts.push(-w / 2, -H / 2 + (H * i) / 4, 0.12, w / 2, -H / 2 + (H * i) / 4, 0.12); }
          else { pts.push(a, 0.12, -hh / 2, a, 0.12, hh / 2); pts.push(-w / 2, 0.12, -hh / 2 + (hh * i) / 4, w / 2, 0.12, -hh / 2 + (hh * i) / 4); }
        }
        const lg = new THREE.BufferGeometry();
        lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const ll = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x9fd6ff, transparent: true, opacity: 0.5 }));
        m.add(ll);
      }
      m.visible = false;
      m.renderOrder = 10;
      this.scene.add(m);
      this.ghosts[type] = m;
    }
  }

  static key(type, ix, iy, iz, dir) { return `${type}:${ix}:${iy}:${iz}:${dir}`; }

  pieceTransform(p, scaleT = 1) {
    const { type, ix, iy, iz, dir } = p;
    if (type === 'wall') {
      if (dir === 0) _p.set((ix + 0.5) * T, iy * H + H / 2, iz * T);
      else _p.set(ix * T, iy * H + H / 2, (iz + 0.5) * T);
      _e.set(0, dir === 0 ? 0 : Math.PI / 2, 0);
    } else if (type === 'floor') {
      _p.set((ix + 0.5) * T, iy * H, (iz + 0.5) * T); _e.set(0, 0, 0);
    } else if (type === 'stair') {
      _p.set((ix + 0.5) * T, iy * H + H / 2, (iz + 0.5) * T);
      _e.set(-STAIR_ANG, dir * Math.PI / 2, 0, 'YXZ');
    } else {
      _p.set((ix + 0.5) * T, iy * H, (iz + 0.5) * T); _e.set(0, 0, 0);
    }
    _q.setFromEuler(_e);
    const s = scaleT;
    _s.set(s, s, s);
    _m.compose(_p, _q, _s);
    return _m;
  }

  // compute AABB for collision/ray
  computeBounds(p) {
    const { type, ix, iy, iz, dir } = p;
    const th = 0.12;
    if (type === 'wall') {
      if (dir === 0) p.box = [ix * T, iy * H, iz * T - th, (ix + 1) * T, (iy + 1) * H, iz * T + th];
      else p.box = [ix * T - th, iy * H, iz * T, ix * T + th, (iy + 1) * H, (iz + 1) * T];
      p.cells = dir === 0 ? [[ix, iz], [ix, iz - 1]] : [[ix, iz], [ix - 1, iz]];
    } else if (type === 'floor') {
      p.box = [ix * T, iy * H - 0.11, iz * T, (ix + 1) * T, iy * H + 0.11, (iz + 1) * T];
      p.cells = [[ix, iz]];
    } else if (type === 'stair') {
      p.box = [ix * T, iy * H, iz * T, (ix + 1) * T, (iy + 1) * H, (iz + 1) * T];
      p.cells = [[ix, iz]];
    } else {
      p.box = [ix * T, iy * H, iz * T, (ix + 1) * T, iy * H + H * 0.6, (iz + 1) * T];
      p.cells = [[ix, iz]];
    }
  }

  // surface height of the piece at (x,z) or -Infinity
  surfaceAt(p, x, z, pad = 0.0) {
    const b = p.box;
    if (x < b[0] - pad || x > b[3] + pad || z < b[2] - pad || z > b[5] + pad) return -Infinity;
    if (p.edit) {
      const h = this.surfaceAt({ ...p, edit: 0 }, x, z, pad);
      if (h === -Infinity) return h;
      // sample just inside the surface (clamped into the piece so padded edges still map to a tile)
      const cx = Math.min(b[3] - 0.01, Math.max(b[0] + 0.01, x)), cz = Math.min(b[5] - 0.01, Math.max(b[2] + 0.01, z));
      return this.removedAt(p, cx, h - (p.type === 'cone' ? 0.02 : 0.1), cz) ? -Infinity : h;
    }
    if (p.type === 'floor' || p.type === 'wall') return b[4];
    const lx = (x - p.ix * T) / T, lz = (z - p.iz * T) / T;
    if (p.type === 'stair') {
      let f = p.dir === 0 ? lz : p.dir === 1 ? lx : p.dir === 2 ? 1 - lz : 1 - lx;
      f = Math.min(1, Math.max(0, f));
      return p.iy * H + f * H + 0.12;
    }
    const m = Math.max(Math.abs(lx - 0.5), Math.abs(lz - 0.5)) * 2;
    return p.iy * H + H * 0.6 * (1 - Math.min(1, m));
  }

  has(key) { return this.pieces.has(key); }

  add(data, instant = false) {
    const key = data.key || BuildSystem.key(data.type, data.ix, data.iy, data.iz, data.dir || 0);
    if (this.pieces.has(key)) return null;
    // player pieces must not overlap existing ones (e.g. two stairs of different rotation in one tile)
    if (!data.world && !this.canPlace({ type: data.type, ix: data.ix, iy: data.iy, iz: data.iz, dir: data.dir || 0 })) return null;
    const p = { key, type: data.type, mat: data.mat, ix: data.ix, iy: data.iy, iz: data.iz, dir: data.dir || 0, world: !!data.world, owner: data.owner || null };
    p.maxHp = MAT_HP[p.mat] * (p.world ? 1.4 : 1);
    p.hp = instant ? p.maxHp : p.maxHp * 0.25;
    p.buildT = instant ? 1 : 0;
    this.computeBounds(p);
    if (data.v && VARIANTS[p.type] && VARIANTS[p.type].includes(data.v)) p.v = data.v;
    if (data.tint != null) p.tint = data.tint;
    const g = this.groups[p.type + p.mat + (p.v || '')];
    const idx = g.free.length ? g.free.pop() : g.mesh.count++;
    if (idx >= g.mesh.instanceMatrix.count) { g.mesh.count--; return null; }
    p.idx = idx; p.group = g;
    g.slots[idx] = p;
    g.mesh.setMatrixAt(idx, this.pieceTransform(p, instant ? 1 : 0.2));
    g.mesh.instanceMatrix.needsUpdate = true;
    g.mesh.setColorAt(idx, _c.set(p.tint ?? 0xffffff));
    g.mesh.instanceColor.needsUpdate = true;
    this.pieces.set(key, p);
    this.linkEdges(p);
    if (p.v && VARIANT_MASK[p.v]) this.computeSub(p, VARIANT_MASK[p.v]);
    const dec = this.decorBy.get(key);
    if (dec) for (const d of dec) { d.K.mesh.setMatrixAt(d.j, d.m); d.K.mesh.instanceMatrix.needsUpdate = true; }
    for (const [cx, cz] of p.cells) {
      const ck = cx * 100000 + cz;
      let s = this.grid.get(ck);
      if (!s) { s = new Set(); this.grid.set(ck, s); }
      s.add(p);
    }
    if (!instant) this.anim.push(p);
    return p;
  }

  remove(key) {
    const p = this.pieces.get(key);
    if (!p) return null;
    this.pieces.delete(key);
    this.unlinkEdges(p);
    _m.makeScale(0, 0, 0);
    p.group.mesh.setMatrixAt(p.idx, _m);
    p.group.mesh.instanceMatrix.needsUpdate = true;
    p.group.free.push(p.idx);
    p.group.slots[p.idx] = null;
    for (const [cx, cz] of p.cells) {
      const s = this.grid.get(cx * 100000 + cz);
      if (s) s.delete(p);
    }
    if (p.editMesh) { this.scene.remove(p.editMesh); p.editMesh = null; }
    const dec = this.decorBy.get(key);
    if (dec) for (const d of dec) { d.K.mesh.setMatrixAt(d.j, _m.makeScale(0, 0, 0)); d.K.mesh.instanceMatrix.needsUpdate = true; }
    p.dead = true;
    return p;
  }

  edgeKeys(p) {
    const { type, ix: x, iy: y, iz: z, dir } = p;
    const hx = (a, b, c) => 'x' + a + ',' + b + ',' + c, hz = (a, b, c) => 'z' + a + ',' + b + ',' + c, v = (a, b, c) => 'v' + a + ',' + b + ',' + c;
    if (type === 'wall') return dir === 0 ? [hx(x, y, z), hx(x, y + 1, z), v(x, y, z), v(x + 1, y, z)] : [hz(x, y, z), hz(x, y + 1, z), v(x, y, z), v(x, y, z + 1)];
    const ring = [hx(x, y, z), hx(x, y, z + 1), hz(x, y, z), hz(x + 1, y, z)];
    if (type !== 'stair') return ring;
    ring.push([hx(x, y + 1, z + 1), hz(x + 1, y + 1, z), hx(x, y + 1, z), hz(x, y + 1, z)][dir & 3]);
    return ring;
  }
  linkEdges(p) {
    p.edges = this.edgeKeys(p);
    for (const e of p.edges) { let s = this.edgeMap.get(e); if (!s) this.edgeMap.set(e, s = new Set()); s.add(p); }
  }
  unlinkEdges(p) {
    if (!p.edges) return;
    for (const e of p.edges) { const s = this.edgeMap.get(e); if (s) { s.delete(p); if (!s.size) this.edgeMap.delete(e); } }
  }
  neighborsOf(p) {
    const out = [];
    for (const e of p.edges) { const s = this.edgeMap.get(e); if (s) for (const q of s) if (q !== p && !out.includes(q)) out.push(q); }
    return out;
  }
  anchored(p) {
    if (p.world || !this.heightAt) return true;
    const bottom = p.iy * H, x0 = p.ix * T, z0 = p.iz * T;
    const pts = p.type === 'wall' ? (p.dir === 0 ? [[0, 0], [T / 2, 0], [T, 0]] : [[0, 0], [0, T / 2], [0, T]]) : [[T / 2, T / 2], [0, 0], [T, 0], [0, T], [T, T]];
    let top = -Infinity;
    for (const [dx, dz] of pts) top = Math.max(top, this.heightAt(x0 + dx, z0 + dz));
    return top >= bottom - 0.6;
  }
  // BFS from p; returns { ok, seen }
  reachesAnchor(p, seen = new Set(), limit = 900) {
    const stack = [p]; seen.add(p);
    let n = 0;
    while (stack.length) {
      const c = stack.pop();
      if (this.anchored(c)) return { ok: true, seen };
      if (++n > limit) return { ok: true, seen };
      for (const q of this.neighborsOf(c)) if (!seen.has(q)) { seen.add(q); stack.push(q); }
    }
    return { ok: false, seen };
  }
  // after `removed` is gone: queue every piece that lost its connection, nearest first
  queueSupportCheck(removed) {
    if (!removed || !removed.edges) return;
    const seeds = [];
    for (const e of removed.edges) { const s = this.edgeMap.get(e); if (s) for (const q of s) if (!seeds.includes(q)) seeds.push(q); }
    const bad = new Set(), good = new Set();
    for (const sd of seeds) {
      if (bad.has(sd) || good.has(sd) || sd.falling) continue;
      const r = this.reachesAnchor(sd);
      for (const q of r.seen) (r.ok ? good : bad).add(q);
    }
    if (!bad.size) return;
    const order = [], seen = new Set();
    let frontier = seeds.filter((q) => bad.has(q));
    frontier.forEach((q) => seen.add(q));
    while (frontier.length) {
      frontier.sort((a, b) => a.iy - b.iy);
      const next = [];
      for (const q of frontier) { order.push(q); for (const n of this.neighborsOf(q)) if (bad.has(n) && !seen.has(n)) { seen.add(n); next.push(n); } }
      frontier = next;
    }
    for (const q of bad) if (!seen.has(q)) order.push(q);
    const step = Math.max(0.06, Math.min(0.2, 6 / order.length));
    order.forEach((q, i) => { if (!q.collapsing) { q.collapsing = true; this.collapseQ.push({ key: q.key, t: 0.35 + i * step }); } });
  }
  drop(p) {
    if (!p || this.pieces.get(p.key) !== p) return;
    this.pieces.delete(p.key);
    this.unlinkEdges(p);
    for (const [cx, cz] of p.cells) { const s = this.grid.get(cx * 100000 + cz); if (s) s.delete(p); }
    if (p.editMesh) { this.scene.remove(p.editMesh); p.editMesh = null; }
    p.falling = { t: 0, ax: (Math.random() - 0.5) * 1.6, az: (Math.random() - 0.5) * 1.6 };
    this.falling.push(p);
  }
  clearInstance(p) {
    _m.makeScale(0, 0, 0);
    p.group.mesh.setMatrixAt(p.idx, _m);
    p.group.mesh.instanceMatrix.needsUpdate = true;
    p.group.free.push(p.idx);
    p.group.slots[p.idx] = null;
    const dec = this.decorBy.get(p.key);
    if (dec) for (const d of dec) { d.K.mesh.setMatrixAt(d.j, _m.makeScale(0, 0, 0)); d.K.mesh.instanceMatrix.needsUpdate = true; }
    p.dead = true;
  }
  updateCollapse(dt) {
    for (let i = this.collapseQ.length - 1; i >= 0; i--) {
      const c = this.collapseQ[i];
      c.t -= dt;
      if (c.t > 0) continue;
      this.collapseQ.splice(i, 1);
      const p = this.pieces.get(c.key);
      if (!p) continue;
      p.collapsing = false;
      if (this.reachesAnchor(p).ok) continue;
      this.drop(p);
      if (this.onCollapse) this.onCollapse(p);
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const p = this.falling[i], f = p.falling;
      f.t += dt;
      this.pieceTransform(p, 1);
      _p.y -= 0.5 * 16 * f.t * f.t;
      _e.set(f.ax * f.t, 0, f.az * f.t);
      _q.premultiply(new THREE.Quaternion().setFromEuler(_e));
      const sc = Math.max(0.001, 1 - Math.max(0, f.t - 0.4) * 2.2);
      _s.set(sc, sc, sc);
      _m.compose(_p, _q, _s);
      this.applyMatrix(p, _m);
      if (f.t >= 0.85) { this.falling.splice(i, 1); this.clearInstance(p); }
    }
  }

  update(dt) {
    this.updateCollapse(dt);
    for (let i = this.anim.length - 1; i >= 0; i--) {
      const p = this.anim[i];
      if (p.dead) { this.anim.splice(i, 1); continue; }
      const bt = MAT_BUILD_TIME[p.mat] * 3;
      p.buildT = Math.min(1, p.buildT + dt / bt);
      p.hp = Math.min(p.maxHp, p.hp + (p.maxHp * 0.75 * dt) / bt);
      const s = 0.2 + 0.8 * Math.min(1, p.buildT * 3);
      if (!p.hidden) this.applyMatrix(p, this.pieceTransform(p, s));
      if (p.buildT >= 1) this.anim.splice(i, 1);
    }
  }

  nearby(x, z, r = 1) {
    const cx = Math.floor(x / T), cz = Math.floor(z / T);
    const out = [];
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const s = this.grid.get((cx + i) * 100000 + (cz + j));
      if (s) for (const p of s) out.push(p);
    }
    return out;
  }

  // highest surface <= y+step at (x,z)
  groundAt(x, z, y, step, pad = 0.25) {
    let best = -Infinity;
    const cx = Math.floor(x / T), cz = Math.floor(z / T);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const s = this.grid.get((cx + i) * 100000 + (cz + j));
      if (!s) continue;
      for (const p of s) {
        const h = this.surfaceAt(p, x, z, p.type === 'wall' ? 0.05 : pad);
        if (h > best && h <= y + step) best = h;
      }
    }
    return best;
  }

  ceilingAt(x, z, y) {
    let best = Infinity;
    for (const p of this.nearby(x, z, 0)) {
      if (p.type === 'stair') {
        // underside of a ramp slab counts as ceiling as well (jumping / climbing from below must not go through it)
        const s = this.surfaceAt(p, x, z);
        if (s === -Infinity) continue;
        const u = s - 0.3;
        if (u >= y && u < best) best = u;
        continue;
      }
      if (p.type !== 'floor') continue;
      const b = p.box;
      if (x < b[0] || x > b[3] || z < b[2] || z > b[5]) continue;
      if (p.edit && this.removedAt(p, x, b[1] + 0.1, z)) continue;
      if (b[1] >= y && b[1] < best) best = b[1];
    }
    return best;
  }

  // ---------- placement validity ----------
  // true when the piece neither exists already nor intersects another piece that occupies the same tile volume.
  // Stairs and roofs (cone) fill a whole tile cell of one level, so only ONE of them may live in a cell+level,
  // no matter how it is rotated. (Walls sit on edges, floors are flat slabs; stair-on-floor stays allowed.)
  canPlace(plc) {
    const { type, ix, iy, iz } = plc, dir = plc.dir || 0;
    if (this.has(BuildSystem.key(type, ix, iy, iz, dir))) return false;
    if (type === 'stair') {
      for (let d = 0; d < 4; d++) if (this.has(BuildSystem.key('stair', ix, iy, iz, d))) return false;
      if (this.has(BuildSystem.key('cone', ix, iy, iz, 0))) return false;
    } else if (type === 'cone') {
      for (let d = 0; d < 4; d++) if (this.has(BuildSystem.key('stair', ix, iy, iz, d))) return false;
    }
    return true;
  }

  // push the cylinder out of one AABB (horizontal only). With `solidInside` false a cylinder whose centre is
  // already inside the box is left alone (piece was placed on top of the player - don't catapult them away).
  pushOut(pos, b, radius, solidInside) {
    const nx = Math.max(b[0], Math.min(pos.x, b[3]));
    const nz = Math.max(b[2], Math.min(pos.z, b[5]));
    const dx = pos.x - nx, dz = pos.z - nz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) return false;
    if (d2 > 1e-6) {
      const d = Math.sqrt(d2), push = radius - d;
      pos.x += (dx / d) * push; pos.z += (dz / d) * push;
      return true;
    }
    if (!solidInside) return false;
    // inside: push along thin axis
    if (b[3] - b[0] < b[5] - b[2]) pos.x += pos.x < (b[0] + b[3]) / 2 ? -(radius + (pos.x - b[0])) : radius + (b[3] - pos.x);
    else pos.z += pos.z < (b[2] + b[5]) / 2 ? -(radius + (pos.z - b[2])) : radius + (b[5] - pos.z);
    return true;
  }

  // Ramps are solid wedges from the sides / back. The solid zone is the strip of the ramp where the slab is higher
  // than a step above the feet but still hits the head: you can walk under the high end (head room) and ride the
  // low end up the ramp, but you can no longer slip into / through the ramp from the sides or the back.
  collideStair(p, pos, radius, height, climb) {
    const b = p.box;
    // already riding / about to step onto the ramp -> never block
    const cx = Math.max(b[0], Math.min(pos.x, b[3])), cz = Math.max(b[2], Math.min(pos.z, b[5]));
    if ((pos.x - cx) * (pos.x - cx) + (pos.z - cz) * (pos.z - cz) >= radius * radius) return false;
    const base = p.iy * H + 0.12;
    if (this.surfaceAt(p, cx, cz) - pos.y <= climb) return false;
    // strip of the ramp (0 = low end .. 1 = high end) that is too high to step on but not high enough to walk under
    const lo = Math.max(0, (pos.y + climb - base) / H), hi = Math.min(1, (pos.y + height + 0.3 - base) / H);
    if (lo >= hi) return false;
    const [x0, z0] = [p.ix * T, p.iz * T];
    const s = [x0, 0, z0, x0 + T, 0, z0 + T];
    if (p.dir === 0) { s[2] = z0 + lo * T; s[5] = z0 + hi * T; }
    else if (p.dir === 2) { s[2] = z0 + (1 - hi) * T; s[5] = z0 + (1 - lo) * T; }
    else if (p.dir === 1) { s[0] = x0 + lo * T; s[3] = x0 + hi * T; }
    else { s[0] = x0 + (1 - hi) * T; s[3] = x0 + (1 - lo) * T; }
    return this.pushOut(pos, s, radius, false);
  }

  // push a vertical cylinder out of walls, floor slabs and stairs.
  // `climb` = how high a ledge may be to still be stepped onto (must match the step height of groundAt):
  // anything higher than that which overlaps the body is solid from the side.
  collide(pos, radius, height, climb = 0.75) {
    let hit = false;
    // two passes so that being pushed out of one piece into a neighbour (corners) is resolved as well
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (const p of this.nearby(pos.x, pos.z, 1)) {
        if (p.type === 'wall') {
          for (const b of p.subBoxes || [p.box]) {
            if (pos.y + height < b[1] + 0.05 || pos.y > b[4] - 0.35) continue;
            if (this.pushOut(pos, b, radius, true)) moved = true;
          }
        } else if (p.type === 'floor') {
          // floor slab edges: walkable if low enough to step up, otherwise solid (no more running through slab sides)
          for (const b of p.subBoxes || [p.box]) {
            if (pos.y + height < b[1] + 0.02 || b[4] - pos.y <= climb) continue;
            if (this.pushOut(pos, b, radius, false)) moved = true;
          }
        } else if (p.type === 'stair') {
          if (this.collideStair(p, pos, radius, height, climb)) moved = true;
        }
      }
      if (!moved) break;
      hit = true;
    }
    return hit;
  }

  raycast(o, d, tmax) {
    let best = tmax, bp = null;
    const seen = new Set();
    const step = T * 0.5;
    for (let t = 0; t <= Math.min(tmax, best) + step; t += step) {
      const x = o.x + d.x * t, z = o.z + d.z * t;
      const cx = Math.floor(x / T), cz = Math.floor(z / T);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const s = this.grid.get((cx + i) * 100000 + (cz + j));
        if (!s) continue;
        for (const p of s) {
          if (seen.has(p)) continue;
          seen.add(p);
          const b = p.box;
          let th;
          if (p.subBoxes && (p.type === 'wall' || p.type === 'floor')) {
            th = -1;
            for (const sb of p.subBoxes) { const tt = rayAABB(o.x, o.y, o.z, d.x, d.y, d.z, sb[0], sb[1], sb[2], sb[3], sb[4], sb[5], best); if (tt >= 0 && (th < 0 || tt < th)) th = tt; }
          } else th = rayAABB(o.x, o.y, o.z, d.x, d.y, d.z, b[0], b[1], b[2], b[3], b[4], b[5], best);
          if (th < 0) continue;
          if (p.type === 'stair' || p.type === 'cone') {
            // march inside the box to find the slanted surface
            let found = -1;
            for (let k = 0; k < 24; k++) {
              const tt = th + k * 0.25;
              if (tt > best) break;
              const px = o.x + d.x * tt, py = o.y + d.y * tt, pz = o.z + d.z * tt;
              const sh = this.surfaceAt(p, px, pz);
              if (sh === -Infinity) continue;
              if (py <= sh + 0.05 && py >= sh - 0.4) { found = tt; break; }
            }
            th = found;
            if (th < 0) continue;
          }
          if (th < best) { best = th; bp = p; }
        }
      }
      if (bp && t > best) break;
    }
    return bp ? { t: best, piece: bp } : null;
  }

  // compute placement for a given type from player state (Fortnite-style, forgiving):
  // - pieces go into the tile in front of you at your feet level, no need to look up
  // - while standing on a ramp that rises the way you face, the next ramp/floor continues it one level higher
  // - never more than one tile ahead of the tile you stand on
  // - looking clearly up (> ~25°) raises the piece one level, looking down at your feet places floors / ramps below
  placement(type, pos, yaw, pitch, rot = 0) {
    const r = Math.round(((yaw % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 2)) % 4; // 0 = facing -z, 1 = -x, 2 = +z, 3 = +x
    const sx = [0, -1, 0, 1][r], sz = [-1, 0, 1, 0][r]; // snapped facing
    const feet = pos.y + 0.05;
    const cx = Math.floor(pos.x / T), cz = Math.floor(pos.z / T);
    const base = Math.floor(feet / H + 0.12);
    const sdir = [2, 3, 0, 1][r];
    const rdir = (sdir + (rot | 0)) & 3; // stair direction after the manual rotation (R)
    const onRamp = this.has(BuildSystem.key('stair', cx, Math.floor(feet / H), cz, sdir));
    const up = pitch > 0.42 ? 1 : 0;
    if (type === 'wall') {
      const iy = (onRamp ? Math.floor(feet / H) : base) + up;
      if (r === 0) return { type, ix: cx, iy, iz: cz, dir: 0 };
      if (r === 2) return { type, ix: cx, iy, iz: cz + 1, dir: 0 };
      if (r === 1) return { type, ix: cx, iy, iz: cz, dir: 1 };
      return { type, ix: cx + 1, iy, iz: cz, dir: 1 };
    }
    // floor/ramp under yourself when looking down
    if ((type === 'floor' || type === 'stair') && pitch < -0.75 && !onRamp) {
      return type === 'floor' ? { type, ix: cx, iy: base, iz: cz, dir: 0 } : { type, ix: cx, iy: base, iz: cz, dir: rdir };
    }
    const slope = H / T;
    const cand = (k) => {
      // k = how many tiles ahead (0 = the tile you stand on)
      const ix = cx + sx * k, iz = cz + sz * k;
      // distance from you to the near edge of that tile along the facing direction
      let dist = 0;
      if (k > 0) dist = r === 0 ? pos.z - (iz + 1) * T : r === 2 ? iz * T - pos.z : r === 1 ? pos.x - (ix + 1) * T : ix * T - pos.x;
      const proj = onRamp && !(type === 'stair' && rdir !== sdir) ? feet + Math.max(0, dist) * slope : feet;
      let iy = Math.floor(proj / H + 0.12) + up;
      if (type === 'cone') iy = Math.floor(feet / H + 0.12) + 1 - (pitch < -0.5 ? 1 : 0);
      return { type, ix, iy, iz, dir: type === 'stair' ? rdir : 0 };
    };
    // first choice: the tile your crosshair is heading to (about 2.6 m ahead)
    const local = r === 0 ? pos.z - cz * T : r === 2 ? (cz + 1) * T - pos.z : r === 1 ? pos.x - cx * T : (cx + 1) * T - pos.x; // distance to the front edge of your tile
    let k = local < 2.6 ? 1 : 0;
    if (type === 'cone') k = local < 1.2 ? 1 : 0;
    const first = cand(k);
    if (k === 0 && !this.canPlace(first)) return cand(1);
    return first;
  }

  showGhost(type, plc, valid) {
    for (const t of TYPES) this.ghosts[t].visible = false;
    if (!type || !plc) return;
    const g = this.ghosts[type];
    const m = this.pieceTransform({ ...plc, type }, 1);
    m.decompose(g.position, g.quaternion, g.scale);
    g.material.color.set(valid ? 0x5ab8ff : 0xff5050);
    g.children.forEach((c) => c.material.color.set(valid ? 0xbfe6ff : 0xffb0b0));
    g.visible = true;
  }

  serialize() {
    const out = [];
    for (const p of this.pieces.values()) if (!p.world) out.push([p.type, p.mat, p.ix, p.iy, p.iz, p.dir, Math.round(p.hp), p.edit || 0]);
    return out;
  }
}
