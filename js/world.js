import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// shared wind clock for foliage shaders
export const WIND = { uTime: { value: 0 } };
import { MAP_SIZE, HALF, POIS, SNOW, uvToWorld, TILE as T, WALL_H as H } from './config.js';
import { makeNoise2D, mulberry32, clamp, smooth, rayCylinder, rayAABB } from './util.js';
import { BuildSystem } from './building.js';
import { TEX } from './textures.js';
import { PROP_DEFS, CAR_MODELS, CAR_H, instanceAll } from './props.js';
import { CulledInstances, updateCulling } from './cull.js';
import { Grass, terrainMaterial, crownGeo, pineGeo, trunkGeo, leafMaterial, rockGeo, rockMaterial, waterMaterial, glassMaterial } from './nature.js';

const N = 320; // terrain segments
const CELL = MAP_SIZE / N;
const WORLD_SEED = 1337;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const LAKE_ISLAND_R = 16, LAKE_ISLAND_SLOPE = 10; // flat island radius + shore slope (m)

const ROADS = [
  ['Scrap Station', 'Cursed Cliffs'], ['Cursed Cliffs', 'Sunny Estates'], ['Sunny Estates', 'Crystal Lake'], ['Sunny Estates', 'Fancy Shores'],
  ['Crystal Lake', 'Outlaw Acres'], ['Outlaw Acres', 'Tomato Village'], ['Tomato Village', 'Whispering Woods'], ['Tomato Village', 'Dusty Warehouse'],
  ['Whispering Woods', 'Solitary Lodge'], ['Solitary Lodge', 'Market Row'], ['Market Row', 'Dusty Warehouse'], ['Dusty Warehouse', 'Uptown Towers'],
  ['Uptown Towers', 'Crystal Lake'], ['Uptown Towers', 'Greasy Gardens'], ['Greasy Gardens', 'Fancy Shores'], ['Greasy Gardens', 'Rocky Shafts'],
  ['Frosty Peak', 'Whispering Woods'], ['Frosty Peak', 'Outlaw Acres'],
  ['Rocky Shafts', 'Salty Springside'], ['Salty Springside', 'Dusty Warehouse'], ['Salty Springside', 'Fallen Fields'], ['Fallen Fields', 'Misty Marsh'],
  ['Fallen Fields', 'Flushworks Factory'], ['Flushworks Factory', 'Rocky Shafts'], ['Market Row', 'Misty Marsh'], ['Scrap Station', 'Outlaw Acres'],
];

export class World {
  constructor(scene) {
    this.scene = scene;
    this.noise = makeNoise2D(WORLD_SEED);
    this.noise2 = makeNoise2D(WORLD_SEED + 7);
    this.pois = POIS.map((p) => { const [x, z] = uvToWorld(p.u, p.v); return { ...p, x, z }; });
    for (const p of this.pois) {
      const raw = this.rawHeight(p.x, p.z);
      p.level = Math.max(H, Math.round(raw / H) * H);
      if (p.kind === 'lake') p.level = Math.max(H, Math.round(raw / H) * H);
    }
    this.roads = ROADS.map(([a, b]) => {
      const A = this.pois.find((p) => p.name === a), B = this.pois.find((p) => p.name === b);
      return [A.x, A.z, B.x, B.z];
    });
    this.resources = [];
    this.resGrid = new Map();
    this.lootPoints = [];
    this.chestPoints = [];
    this.builds = new BuildSystem(scene);
    this.builds.heightAt = (x, z) => this.heightAt(x, z);
    this.buildHeights();
    this.makeGroundTextures();
    this.buildTerrainMesh();
    this.buildWater();
    this.initDecor();
    this.furnReq = [];
    this.buildPOIs();
    this.pieceDefs = [...this.builds.pieces.values()].map((p) => ({ type: p.type, mat: p.mat, ix: p.ix, iy: p.iy, iz: p.iz, dir: p.dir, world: true, v: p.v, tint: p.tint }));
    this.scatter();
    this.fillGroundTextures();
    this.scatterLoot();
    this.buildSnowfall();
    this.buildMapImage();
  }

  fbm(x, z, oct = 4) {
    let a = 0, amp = 1, f = 1, s = 0;
    for (let i = 0; i < oct; i++) { a += this.noise(x * f, z * f) * amp; s += amp; amp *= 0.5; f *= 2.03; }
    return a / s;
  }

  islandMask(x, z) {
    const nx = x / HALF, nz = z / HALF;
    const e = this.noise2(x * 0.004, z * 0.004) * 0.09 + this.noise2(x * 0.015, z * 0.015) * 0.03;
    const d = Math.pow(Math.pow(Math.abs(nx), 4) + Math.pow(Math.abs(nz), 4), 0.25) + e;
    return smooth(clamp((0.97 - d) / 0.12, 0, 1));
  }

  /** 0..1 snow coverage (organic edge via noise). */
  snowAt(x, z) {
    if (!this.snowC) { const [sx, sz] = uvToWorld(SNOW.u, SNOW.v); this.snowC = [sx, sz]; }
    const dx = x - this.snowC[0], dz = z - this.snowC[1];
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > SNOW.r * 1.5) return 0;
    const r = SNOW.r * (1 + this.noise2(x * 0.012, z * 0.012) * 0.28);
    return smooth(clamp((r - d) / (SNOW.r * 0.3), 0, 1));
  }

  rawHeight(x, z) {
    const land = this.islandMask(x, z);
    let hills = 7 + this.fbm(x * 0.0045, z * 0.0045) * 9 + Math.max(0, this.fbm(x * 0.002 + 9, z * 0.002 - 3, 3)) * 26;
    hills += Math.abs(this.noise(x * 0.02, z * 0.02)) * 1.5;
    const sn = this.snowAt(x, z);
    if (sn > 0) hills += sn * (9 + Math.abs(this.noise(x * 0.013, z * 0.013)) * 22 + this.noise2(x * 0.05, z * 0.05) * 2);
    return -12 + (hills + 12) * land;
  }

  computeHeight(x, z) {
    let h = this.rawHeight(x, z);
    // roads soften
    for (const p of this.pois) {
      const dx = x - p.x, dz = z - p.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      const blend = 34;
      if (d > p.r + blend) continue;
      if (p.kind === 'lake') {
        const lvl = p.level;
        if (d < p.r) {
          h = lvl - 0.6 - 5 * smooth(1 - d / p.r);
          // island in the middle of the lake: flat at house level, sloping into the water
          const isl = d <= LAKE_ISLAND_R ? 1 : smooth(clamp(1 - (d - LAKE_ISLAND_R) / LAKE_ISLAND_SLOPE, 0, 1));
          h += (lvl - h) * isl;
        } else h = h + (lvl + 0.4 - h) * smooth(1 - (d - p.r) / blend);
        continue;
      }
      const w = d < p.r ? 1 : smooth(1 - (d - p.r) / blend);
      h = h + (p.level - h) * w;
    }
    return h;
  }

  buildHeights() {
    this.h = new Float32Array((N + 1) * (N + 1));
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      this.h[j * (N + 1) + i] = this.computeHeight(-HALF + i * CELL, -HALF + j * CELL);
    }
  }

  heightAt(x, z) {
    const fx = (x + HALF) / CELL, fz = (z + HALF) / CELL;
    if (fx < 0 || fz < 0 || fx >= N || fz >= N) return -12;
    const i = Math.floor(fx), j = Math.floor(fz);
    const u = fx - i, v = fz - j;
    const W = N + 1;
    const a = this.h[j * W + i], b = this.h[j * W + i + 1], c = this.h[(j + 1) * W + i], d = this.h[(j + 1) * W + i + 1];
    // triangles: (a,c,b) when u+v<1 else (b,c,d)
    if (u + v < 1) return a + (b - a) * u + (c - a) * v;
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }

  roadDist(x, z) {
    let best = 1e9;
    for (const [ax, az, bx, bz] of this.roads) {
      const dx = bx - ax, dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      // gentle curve offset
      const cx = ax + dx * t + Math.sin(t * Math.PI) * dz * 0.08, cz = az + dz * t - Math.sin(t * Math.PI) * dx * 0.08;
      const ex = x - cx, ez = z - cz;
      const d = ex * ex + ez * ez;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  poiAt(x, z, pad = 0) {
    for (const p of this.pois) {
      const dx = x - p.x, dz = z - p.z;
      if (dx * dx + dz * dz < (p.r + pad) * (p.r + pad)) return p;
    }
    return null;
  }

  colorAt(x, z, h, slope, out) {
    const n = this.noise(x * 0.03, z * 0.03) * 0.5 + 0.5;
    const n2 = this.noise2(x * 0.1, z * 0.1) * 0.5 + 0.5;
    let r = 0.36 + n * 0.08, g = 0.66 + n * 0.1, b = 0.22 + n * 0.05; // grass
    const near = this.poiAt(x, z, 30);
    if (near) {
      const dx = x - near.x, dz = z - near.z, d = Math.sqrt(dx * dx + dz * dz);
      const w = smooth(clamp(1 - (d - near.r) / 30, 0, 1));
      let tr = r, tg = g, tb = b;
      if (near.kind === 'woods' || near.kind === 'haunted') { tr = 0.24; tg = 0.48; tb = 0.18; }
      else if (near.kind === 'swamp') { tr = 0.36; tg = 0.42; tb = 0.22; }
      else if (near.kind === 'farm') { tr = 0.64; tg = 0.66; tb = 0.28; }
      else if (near.kind === 'junk' || near.kind === 'depot' || near.kind === 'factory' || near.kind === 'mine') { tr = 0.55; tg = 0.5; tb = 0.38; }
      else if (near.kind === 'city' || near.kind === 'retail') { tr = 0.5; tg = 0.5; tb = 0.48; }
      else if (near.kind === 'lake') { tr = 0.72; tg = 0.66; tb = 0.48; }
      r += (tr - r) * w * (near.kind === 'lake' ? 0.5 : 0.8); g += (tg - g) * w * 0.8; b += (tb - b) * w * 0.8;
    }
    // patches
    if (n2 > 0.78) { r *= 0.9; g *= 0.95; }
    if (slope > 0.55) { const s = clamp((slope - 0.55) * 3, 0, 1); r += (0.55 - r) * s; g += (0.48 - g) * s; b += (0.36 - b) * s; }
    const sn = this.snowAt(x, z);
    if (sn > 0 && h > 1.6) {
      const k = sn * (1 - clamp((slope - 0.9) * 2.0, 0, 0.3)) * (0.93 + n2 * 0.07);
      r += (0.95 - r) * k; g += (0.97 - g) * k; b += (1.0 - b) * k;
    }
    if (h < 2.2) { const s = clamp((2.2 - h) / 1.5, 0, 1); r += (0.86 - r) * s; g += (0.78 - g) * s; b += (0.52 - b) * s; }
    const rd = this.roadDist(x, z);
    if (rd < 3.2 && h > 1.5) { const s = smooth(clamp((3.2 - rd) / 1.4, 0, 1)); r += (0.62 - r) * s; g += (0.55 - g) * s; b += (0.4 - b) * s; }
    out[0] = r; out[1] = g; out[2] = b;
    return out;
  }

  // ---------- Boden-Texturen (1 px ~ 1 m): Farbe + Grasdichte, Maske Erde/Sand/Schnee/Verschattung, Höhenfeld ----------
  makeGroundTextures() {
    const S = this.gS = 1024, tex = (srgb) => {
      const t = new THREE.DataTexture(new Uint8Array(S * S * 4), S, S, THREE.RGBAFormat);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
      return t;
    };
    this.gColor = tex(true); this.gMask = tex(false);
    const hf = new Uint16Array(this.h.length);
    for (let i = 0; i < hf.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(this.h[i]);
    this.hTex = new THREE.DataTexture(hf, N + 1, N + 1, THREE.RedFormat, THREE.HalfFloatType);
    this.hTex.magFilter = this.hTex.minFilter = THREE.LinearFilter; this.hTex.needsUpdate = true;
  }

  fillGroundTextures() {
    const S = this.gS, col = this.gColor.image.data, mask = this.gMask.image.data, px = MAP_SIZE / S;
    const tint = { woods: [0.27, 0.36, 0.13], haunted: [0.3, 0.34, 0.2], swamp: [0.31, 0.35, 0.16], farm: [0.56, 0.5, 0.22], lodge: [0.33, 0.43, 0.17] };
    const soil = { junk: 0.75, depot: 0.7, factory: 0.7, mine: 0.8, city: 1, retail: 0.95, town: 0.45, suburb: 0.12, villa: 0.1, farm: 0.3, lake: 0.35 };
    for (let j = 0; j < S; j++) {
      const z = -HALF + (j + 0.5) * px;
      for (let i = 0; i < S; i++) {
        const x = -HALF + (i + 0.5) * px, k = (j * S + i) * 4, h = this.heightAt(x, z);
        let r = 0.345, g = 0.455, b = 0.165, grass = 1, dirt = 0, sand = 0, snow = 0;
        if (h < -3) { r = 0.5; g = 0.47; b = 0.34; grass = 0; sand = 1; } else {
          const n = this.noise(x * 0.03, z * 0.03) * 0.5 + 0.5, n2 = this.noise2(x * 0.1, z * 0.1) * 0.5 + 0.5, n3 = this.noise2(x * 0.009 + 40, z * 0.009) * 0.5 + 0.5;
          // große Farbflächen: saftig bis trocken-gelblich
          const dry = clamp((n3 - 0.45) * 1.6 + (n - 0.5) * 0.5, 0, 1);
          r += dry * 0.11; g += dry * 0.035; b += dry * 0.04;
          const near = this.poiAt(x, z, 30);
          if (near) {
            const d = Math.hypot(x - near.x, z - near.z), w = smooth(clamp(1 - (d - near.r) / 30, 0, 1)), c = tint[near.kind];
            if (c) { r += (c[0] - r) * w * 0.8; g += (c[1] - g) * w * 0.8; b += (c[2] - b) * w * 0.8; }
            const so = soil[near.kind];
            if (so) {
              const m = clamp((so * w * 1.5 + (n2 - 0.5) * 0.9 + (n - 0.5) * 0.5 - 0.32) * 2.2, 0, 1) * Math.min(1, so * 1.3), paved = near.kind === 'city' || near.kind === 'retail';
              const dr = paved ? 0.5 : 0.56, dg = paved ? 0.485 : 0.45, db = paved ? 0.45 : 0.31;
              r += (dr - r) * m; g += (dg - g) * m; b += (db - b) * m; dirt = m; grass *= 1 - m;
            }
          }
          const lw = this.waterLevelAt(x, z), shore = clamp((lw + 1.9 - h) / 1.3, 0, 1);
          if (shore > 0) { sand = shore; r += (0.83 - r) * shore; g += (0.73 - g) * shore; b += (0.52 - b) * shore; grass *= 1 - shore; dirt *= 1 - shore; if (h < lw + 0.2) { const wet = clamp((lw + 0.2 - h) / 0.5, 0, 1) * 0.35; r *= 1 - wet; g *= 1 - wet; b *= 1 - wet; } }
          const rd = this.roadDist(x, z);
          if (rd < 4 && h > 1.5) {
            // Fahrspuren: Mittelstreifen leicht bewachsen
            let m = smooth(clamp((3.5 - rd + (n2 - 0.5) * 1.1) / 1.3, 0, 1)); const mid = smooth(clamp(1 - rd / 0.75, 0, 1)) * clamp((n - 0.3) * 2, 0, 1) * 0.55, rut = 1 - 0.16 * smooth(clamp(1 - Math.abs(rd - 1.35) / 0.6, 0, 1));
            m *= 1 - mid;
            r += (0.64 * rut - r) * m; g += (0.515 * rut - g) * m; b += (0.35 * rut - b) * m; dirt = Math.max(dirt, m); grass *= 1 - Math.min(1, m * 1.3); sand *= 1 - m;
          }
          const sn = h > 1.6 ? this.snowAt(x, z) : 0;
          if (sn > 0) { const q = smooth(clamp(sn * 1.3 + (n2 - 0.5) * 0.4, 0, 1)) * (1 - dirt * 0.45); r += (0.9 - r) * q; g += (0.94 - g) * q; b += (1 - b) * q; snow = q; grass *= clamp(1 - q * 1.4, 0, 1); dirt *= 1 - q; }
        }
        col[k] = r * 255; col[k + 1] = g * 255; col[k + 2] = b * 255; col[k + 3] = grass * 255;
        mask[k] = dirt * 255; mask[k + 1] = sand * 255; mask[k + 2] = snow * 255; mask[k + 3] = 255;
      }
    }
    // weiche Verschattung unter Bäumen, Felsen und an Hauswänden (gebackenes Ambient Occlusion)
    const blob = (x, z, rad, amt, bare) => {
      const ci = (x + HALF) / px, cj = (z + HALF) / px, rr = rad / px;
      for (let j = Math.max(0, Math.floor(cj - rr)); j <= Math.min(S - 1, cj + rr); j++) for (let i = Math.max(0, Math.floor(ci - rr)); i <= Math.min(S - 1, ci + rr); i++) {
        const d = Math.hypot(i + 0.5 - ci, j + 0.5 - cj) / rr; if (d >= 1) continue;
        const k = (j * S + i) * 4, f = smooth(1 - d); mask[k + 3] *= 1 - amt * f; col[k + 3] *= 1 - bare * f; mask[k] = Math.max(mask[k], bare * f * 160 * (1 - mask[k + 2] / 255));
      }
    };
    for (const r of this.resources) {
      if (r.kind === 'tree') blob(r.x, r.z, 2.9 * r.s, 0.42, 0.55);
      else if (r.kind === 'rock') blob(r.x, r.z, r.r * 1.7, 0.45, 0.5);
      else if (r.kind === 'car') blob(r.x, r.z, 3, 0.4, 0.4);
    }
    for (const f of this.footprints) {
      const pad = 2.4;
      for (let j = Math.max(0, Math.floor((f[1] - pad + HALF) / px)); j <= Math.min(S - 1, (f[3] + pad + HALF) / px); j++) for (let i = Math.max(0, Math.floor((f[0] - pad + HALF) / px)); i <= Math.min(S - 1, (f[2] + pad + HALF) / px); i++) {
        const x = -HALF + (i + 0.5) * px, z = -HALF + (j + 0.5) * px, d = Math.hypot(Math.max(f[0] - x, 0, x - f[2]), Math.max(f[1] - z, 0, z - f[3])), k = (j * S + i) * 4, q = smooth(clamp(1 - d / pad, 0, 1));
        mask[k + 3] = Math.min(mask[k + 3], 255 * (1 - 0.45 * q)); if (d < 0.9) col[k + 3] = 0;
      }
    }
    this.gColor.needsUpdate = this.gMask.needsUpdate = true;
  }

  buildTerrainMesh() {
    const W = N + 1;
    const pos = new Float32Array(W * W * 3);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const k = j * W + i; pos[k * 3] = -HALF + i * CELL; pos[k * 3 + 1] = this.h[k]; pos[k * 3 + 2] = -HALF + j * CELL; }
    const idx = new Uint32Array(N * N * 6);
    let o = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * W + i, b = a + 1, cc = a + W, d = cc + 1;
      idx[o++] = a; idx[o++] = cc; idx[o++] = b;
      idx[o++] = b; idx[o++] = cc; idx[o++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    this.terrain = new THREE.Mesh(g, terrainMaterial(this.gColor, this.gMask));
    this.terrain.receiveShadow = true;
    this.scene.add(this.terrain);
  }

  buildWater() {
    const geo = new THREE.PlaneGeometry(6000, 6000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    // procedural tileable wave normals (no image assets)
    const WN = 128, data = new Uint8Array(WN * WN * 4);
    const hgt = (x, y) => { const u = (x / WN) * Math.PI * 2, v = (y / WN) * Math.PI * 2; return Math.sin(u * 3 + Math.sin(v * 2) * 1.2) * 0.5 + Math.sin(v * 4 + u) * 0.35 + Math.sin((u + v) * 6) * 0.15; };
    for (let y = 0; y < WN; y++) for (let x = 0; x < WN; x++) {
      const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1);
      const nx = -dx * 2.2, ny = -dy * 2.2, nz = 1, l = Math.hypot(nx, ny, nz), k = (y * WN + x) * 4;
      data[k] = ((nx / l) * 0.5 + 0.5) * 255; data[k + 1] = ((ny / l) * 0.5 + 0.5) * 255; data[k + 2] = ((nz / l) * 0.5 + 0.5) * 255; data[k + 3] = 255;
    }
    const nt = new THREE.DataTexture(data, WN, WN, THREE.RGBAFormat);
    nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(420, 420); nt.magFilter = THREE.LinearFilter; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.generateMipmaps = true; nt.needsUpdate = true;
    this.waterNormal = nt;
    this.waterMat = waterMaterial(this.hTex, nt, 0.2, N);
    const water = new THREE.Mesh(geo, this.waterMat);
    water.position.y = 0.2;
    this.scene.add(water);
    const lake = this.pois.find((p) => p.kind === 'lake');
    const lg = new THREE.CircleGeometry(lake.r + 6, 48);
    lg.rotateX(-Math.PI / 2);
    // Weltkoordinaten als UV, damit die Wellen im See gleich groß sind wie im Meer
    for (let i = 0; i < lg.attributes.position.count; i++) lg.attributes.uv.setXY(i, lg.attributes.position.getX(i) / 6000, lg.attributes.position.getZ(i) / 6000);
    const lnt = nt.clone(); lnt.repeat.set(520, 520); lnt.needsUpdate = true; this.lakeNormal = lnt;
    this.lakeMat = waterMaterial(this.hTex, lnt, lake.level - 0.4, N);
    const lw = new THREE.Mesh(lg, this.lakeMat);
    lw.position.set(lake.x, lake.level - 0.4, lake.z);
    this.scene.add(lw);
    this.lake = lake;
  }

  waterLevelAt(x, z) {
    const l = this.lake;
    const dx = x - l.x, dz = z - l.z;
    if (dx * dx + dz * dz < (l.r + 6) * (l.r + 6)) return l.level - 0.4;
    return 0.2;
  }

  // ---------- POIs ----------
  // ---------- house decoration (instanced, attached to the pieces so it disappears with them) ----------
  initDecor() {
    const B = this.builds;
    const box = new THREE.BoxGeometry(1, 1, 1);
    B.registerDecor('trim', box, new THREE.MeshLambertMaterial({ color: 0xffffff }), 26000).castShadow = false;
    B.registerDecor('glass', new THREE.PlaneGeometry(1, 1), glassMaterial(), 8000);
    const brick = TEX.stone.clone(); brick.repeat.set(0.5, 1.5); brick.needsUpdate = true;
    B.registerDecor('brick', box, new THREE.MeshLambertMaterial({ map: brick, color: 0xffffff }), 400);
    const aw = new THREE.BoxGeometry(1, 1, 1); // awning: textured stripes
    B.registerDecor('awning', aw, new THREE.MeshLambertMaterial({ map: TEX.awning, color: 0xffffff }), 1500);
    // shop signs (one kind per name so every sign can carry its own text)
    this.signNames = ['PIZZA', 'BURGER', 'MARKET', 'TOOLS', 'CAFE', 'SPORTS', 'MOTEL', 'GAS'];
    this.signNames.forEach((n, i) => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
      const cols = ['#e8453c', '#f2b632', '#2d9cdb', '#27ae60', '#8e5a3c', '#7b4bd6', '#e05a9c', '#f07b1a'];
      g.fillStyle = cols[i]; g.fillRect(0, 0, 256, 64); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 54, 256, 10);
      g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(5, 5, 246, 54);
      g.font = '900 40px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffffff'; g.fillText(n, 128, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      B.registerDecor('sign' + i, box, [0, 1, 2, 3, 4, 5].map((k) => (k === 4 || k === 5 ? new THREE.MeshLambertMaterial({ map: t, emissive: 0x222222 }) : new THREE.MeshLambertMaterial({ color: cols[i] }))), 120);
    });
    this.gableKinds = new Set();
  }

  gableKind(span, k, flat) {
    const kind = `gable_${span}_${k}_${flat}`;
    if (this.gableKinds.has(kind)) return kind;
    const sh = new THREE.Shape();
    const hs = span / 2;
    sh.moveTo(-hs, 0); sh.lineTo(-hs + k * T, k * H);
    if (flat > 0) sh.lineTo(hs - k * T, k * H);
    sh.lineTo(hs, 0); sh.lineTo(-hs, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: false });
    g.translate(0, 0, -0.11);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / T, uv.getY(i) / H);
    this.builds.registerDecor(kind, g, this.builds.houseMats.wood, 300);
    this.gableKinds.add(kind);
    return kind;
  }

  building(rand, ix0, iz0, w, d, floors, mat, roof, base, opts = {}) {
    const B = this.builds;
    const kind = opts.kind || 'suburb';
    const style = kind === 'town' || kind === 'retail' ? 'shop' : kind === 'city' ? 'tower' : ['depot', 'factory', 'junk', 'mine'].includes(kind) ? 'industrial' : kind === 'villa' ? 'villa' : 'house';
    const pick = (a) => a[Math.floor(rand() * a.length)];
    const wallTint = mat === 'wood'
      ? (kind === 'farm' ? pick([0xc0463a, 0xb8443a, 0xf0e6d2]) : kind === 'haunted' || kind === 'swamp' ? pick([0x8f8798, 0x9aa08a, 0x7f8a96]) : kind === 'lodge' || kind === 'woods' ? pick([0xc89a6a, 0xb98a5a, 0xd8b088]) : pick([0xa8d4f0, 0xf6e3a1, 0xf4f4ee, 0xb8e2c8, 0xf3b9a5, 0xd9c4ec, 0xfad6a5]))
      : mat === 'stone' ? (kind === 'haunted' ? 0x9a90a8 : pick([0xffffff, 0xf2dcc0, 0xe6e0d8, 0xd8e2ea])) : pick([0xffffff, 0xd8e6f0, 0xeedcbc, 0xc8dcc8]);
    const roofTint = kind === 'haunted' ? 0x4a3f5a : kind === 'farm' ? 0x6a6e78 : pick([0xb0402e, 0x4f5b6e, 0x58739a, 0x6b4a36, 0x3f7a58, 0x8a5a9a]);
    const trimCol = style === 'industrial' ? 0x9aa2aa : mat === 'stone' && style === 'tower' ? 0x5a6270 : 0xffffff;
    const shopCol = pick([0xe8453c, 0x2d9cdb, 0x27ae60, 0xf2b632, 0x7b4bd6]);
    const add = (type, ix, iy, iz, dir = 0, v, tint) => B.add({ type, mat, ix, iy, iz, dir, world: true, v, tint }, true);
    const M4 = new THREE.Matrix4(), tmp = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler();
    // decor in the wall's local frame (x along wall, y up from wall centre, z = outward when s = 1)
    const deco = (p, kindName, lx, ly, lz, sx, sy, sz, color, rx = 0) => {
      if (!p) return;
      M4.copy(B.pieceTransform(p, 1));
      tmp.compose(new THREE.Vector3(lx, ly, lz), q4.setFromEuler(e4.set(rx, 0, 0)), new THREE.Vector3(sx, sy, sz));
      M4.multiply(tmp);
      B.attachDecor(p.key, kindName, M4, color);
    };
    const winDecor = (p, s, cx, cy, shutters) => {
      deco(p, 'trim', cx, cy + 0.54, 0, 1.5, 0.13, 0.34, trimCol);
      deco(p, 'trim', cx, cy - 0.56, s * 0.04, 1.62, 0.13, 0.44, trimCol);
      deco(p, 'trim', cx - 0.67, cy, 0, 0.13, 1.1, 0.34, trimCol);
      deco(p, 'trim', cx + 0.67, cy, 0, 0.13, 1.1, 0.34, trimCol);
      deco(p, 'trim', cx, cy, 0, 0.06, 1.05, 0.08, trimCol);
      deco(p, 'trim', cx, cy + 0.05, 0, 1.3, 0.06, 0.08, trimCol);
      deco(p, 'glass', cx, cy, 0, 1.3, 1.04, 1, 0xffffff);
      if (shutters) for (const sd of [-1, 1]) deco(p, 'trim', cx + sd * 0.98, cy, s * 0.14, 0.5, 1.12, 0.06, roofTint);
    };
    const doorPlan = [];
    const decorate = (p, v, s, f, fl) => {
      if (!p) return;
      const shutters = style === 'house' && fl % 2 === 0;
      if (v === 'win') winDecor(p, s, 0, 0, shutters);
      else if (v === 'win2') { winDecor(p, s, -1.333, 0, false); winDecor(p, s, 1.333, 0, false); }
      else if (v === 'door') {
        deco(p, 'trim', -0.67, -0.53, 0, 0.14, 2.14, 0.36, trimCol);
        deco(p, 'trim', 0.67, -0.53, 0, 0.14, 2.14, 0.36, trimCol);
        deco(p, 'trim', 0, 0.54, 0, 1.48, 0.16, 0.36, trimCol);
        if (style === 'house' || style === 'villa') deco(p, 'awning', 0, 0.86, s * 0.55, 1.9, 0.08, 1.0, roofTint, s * 0.32);
        if (style === 'house') deco(p, 'trim', 0.95, 0.35, s * 0.15, 0.16, 0.22, 0.12, 0xffe9a8);
      } else if (v === 'shop') {
        deco(p, 'trim', 0, 0.55, 0, 4.0, 0.14, 0.36, trimCol);
        deco(p, 'trim', 0, -0.56, s * 0.05, 4.0, 0.16, 0.46, trimCol);
        for (const x of [-0.667, 0.667]) deco(p, 'trim', x, 0, 0, 0.1, 1.07, 0.2, trimCol);
        deco(p, 'glass', 0, 0, 0, 4.0, 1.06, 1, 0xffffff);
        deco(p, 'awning', 0, 0.9, s * 0.62, 4.05, 0.08, 1.25, shopCol, s * 0.3);
      }
    };
    const doorSide = Math.floor(rand() * 4);
    const doorPos = Math.floor(rand() * (doorSide < 2 ? w : d));
    const stairCells = [];
    let signDone = false;
    for (let f = 0; f < floors; f++) {
      const iy = base + f;
      const hole = f > 0 ? stairCells[f - 1] : null;
      for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) {
        if (hole && hole[0] === x && hole[1] === z) continue;
        if (opts.noGroundFloor && f === 0) continue;
        add('floor', ix0 + x, iy, iz0 + z);
      }
      // walls with windows / doors / shop fronts
      const sides = [
        [0, w, (i) => [ix0 + i, iz0, 0], -1], [1, w, (i) => [ix0 + i, iz0 + d, 0], 1],
        [2, d, (i) => [ix0, iz0 + i, 1], -1], [3, d, (i) => [ix0 + w, iz0 + i, 1], 1],
      ];
      for (const [side, n, at, s] of sides) {
        for (let i = 0; i < n; i++) {
          const [ix, iz, dir] = at(i);
          let v;
          const r = rand();
          if (f === 0 && side === doorSide && i === doorPos) v = 'door';
          else if (style === 'shop' && f === 0 && side === doorSide) v = 'shop';
          else if (style === 'industrial') v = r < 0.3 ? 'win2' : 'plain';
          else if (style === 'tower') v = r < 0.75 ? 'win2' : 'win';
          else v = r < 0.6 ? 'win' : r < 0.75 ? 'win2' : 'plain';
          const p = add('wall', ix, iy, iz, dir, v, wallTint);
          decorate(p, v, s, f, i);
          if (v === 'shop' && !signDone && p) {
            signDone = true;
            deco(p, 'sign' + Math.floor(rand() * this.signNames.length), 0, 1.32, s * 0.16, 3.2, 0.55, 0.08, 0xffffff);
          }
          if (v === 'door') doorPlan.push([ix, iz, side]);
        }
      }
      if (f < floors - 1 && d >= 2) {
        const sx = f % 2 === 0 ? 0 : w - 1;
        add('stair', ix0 + sx, iy, iz0, 0);
        stairCells.push([sx, 0]);
      }
      // furniture requests (placed later by scatterProps so they become harvestable props)
      const blocked = new Set();
      if (stairCells[f]) { blocked.add(stairCells[f].join()); blocked.add([stairCells[f][0], 1].join()); }
      if (hole) { blocked.add(hole.join()); blocked.add([hole[0], 1].join()); }
      if (f === 0) blocked.add(doorSide === 0 ? [doorPos, 0].join() : doorSide === 1 ? [doorPos, d - 1].join() : doorSide === 2 ? [0, doorPos].join() : [w - 1, doorPos].join());
      const nf = style === 'industrial' ? 2 : 1 + Math.floor(rand() * 3);
      for (let k = 0; k < nf; k++) {
        const cx = Math.floor(rand() * w), cz = Math.floor(rand() * d);
        if (blocked.has([cx, cz].join())) continue;
        const walls = [];
        if (cx === 0) walls.push(2); if (cx === w - 1) walls.push(3); if (cz === 0) walls.push(0); if (cz === d - 1) walls.push(1);
        if (!walls.length) continue;
        const list = style === 'industrial' ? ['boxes', 'shelf', 'boxes', 'washer'] : style === 'shop' ? ['shelf', 'fridge', 'kitchen', 'boxes', 'plant', 'rtable'] :
          f === 0 ? ['sofa', 'tv', 'kitchen', 'stove', 'fridge', 'rtable', 'armchair', 'plant', 'shelf'] : ['bed', 'bedS', 'shelf', 'washer', 'boxes', 'plant', 'armchair'];
        this.furnReq.push({ type: pick(list), ix0, iz0, w, d, cx, cz, wall: pick(walls), y: iy * H + 0.11 });
        blocked.add([cx, cz].join());
      }
      // loot
      const lx = ix0 + Math.floor(rand() * w), lz = iz0 + Math.floor(rand() * d);
      if (rand() < 0.85) this.lootPoints.push([(lx + 0.5) * T + (rand() - 0.5), iy * H + 0.15, (lz + 0.5) * T + (rand() - 0.5)]);
    }
    const top = base + floors;
    for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) add('floor', ix0 + x, top, iz0 + z);
    if (roof === 'cone') {
      // gable roof made of real (destructible, walkable) ramps + gable end walls
      const alongX = w >= d, span = alongX ? d : w, len = alongX ? w : d;
      const k = Math.min(2, Math.floor(span / 2)), flat = span - 2 * k;
      const ends = [];
      for (let a = 0; a < len; a++) for (let j = 0; j < span; j++) {
        const ix = alongX ? ix0 + a : ix0 + j, iz = alongX ? iz0 + j : iz0 + a;
        let p;
        if (j < k) p = add('stair', ix, top + j, iz, alongX ? 0 : 1, 'roof', roofTint);
        else if (j >= span - k) p = add('stair', ix, top + (span - 1 - j), iz, alongX ? 2 : 3, 'roof', roofTint);
        else p = add('floor', ix, top + k, iz, 0, undefined, roofTint);
        if (p && (a === 0 || a === len - 1) && j === 0) ends.push([p, a === 0 ? -1 : 1]);
        if (p && a === Math.floor(len / 2) && j === 0 && rand() < 0.7) {
          // chimney on the first roof slope
          const cxw = (ix + 0.5) * T, czw = (iz + 0.5) * T;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(cxw + (alongX ? 0.8 : 0), top * H + H * 0.5 + 1.0, czw + (alongX ? 0 : 0.8)), new THREE.Quaternion(), new THREE.Vector3(0.9, 2.6, 0.9));
          B.attachDecor(p.key, 'brick', m, 0xd0a090);
          const m2 = new THREE.Matrix4().compose(new THREE.Vector3(cxw + (alongX ? 0.8 : 0), top * H + H * 0.5 + 2.35, czw + (alongX ? 0 : 0.8)), new THREE.Quaternion(), new THREE.Vector3(1.05, 0.15, 1.05));
          B.attachDecor(p.key, 'trim', m2, 0x6a5a50);
        }
      }
      if (k > 0) {
        const gk = this.gableKind(span * T, k, flat);
        for (const [p, sgn] of ends) {
          const ex = alongX ? (sgn < 0 ? ix0 : ix0 + w) * T : (ix0 + w / 2) * T;
          const ez = alongX ? (iz0 + d / 2) * T : (sgn < 0 ? iz0 : iz0 + d) * T;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(ex, top * H, ez), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), alongX ? Math.PI / 2 : 0), new THREE.Vector3(1, 1, 1));
          B.attachDecor(p.key, gk, m, wallTint);
        }
      }
    } else {
      // flat roof: parapet trims + rooftop AC units
      for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) {
        const p = B.pieces.get(BuildSystem.key('floor', ix0 + x, top, iz0 + z, 0));
        if (!p) continue;
        const cxw = (ix0 + x + 0.5) * T, czw = (iz0 + z + 0.5) * T, y = top * H;
        const edge = (ex, ez, sx, sz) => B.attachDecor(p.key, 'trim', new THREE.Matrix4().compose(new THREE.Vector3(ex, y + 0.3, ez), new THREE.Quaternion(), new THREE.Vector3(sx, 0.6, sz)), trimCol);
        if (z === 0) edge(cxw, czw - T / 2 + 0.12, T, 0.25);
        if (z === d - 1) edge(cxw, czw + T / 2 - 0.12, T, 0.25);
        if (x === 0) edge(cxw - T / 2 + 0.12, czw, 0.25, T);
        if (x === w - 1) edge(cxw + T / 2 - 0.12, czw, 0.25, T);
        if (rand() < 0.18) {
          B.attachDecor(p.key, 'trim', new THREE.Matrix4().compose(new THREE.Vector3(cxw, y + 0.55, czw), new THREE.Quaternion(), new THREE.Vector3(1.3, 0.9, 1.0)), 0xb8bec4);
          B.attachDecor(p.key, 'trim', new THREE.Matrix4().compose(new THREE.Vector3(cxw, y + 1.02, czw), new THREE.Quaternion(), new THREE.Vector3(0.8, 0.06, 0.8)), 0x4a5058);
        }
      }
    }
    // chest on top floor
    if (rand() < (opts.chest ?? 0.65)) {
      const cx = ix0 + Math.floor(rand() * w), cz = iz0 + (d > 1 ? 1 + Math.floor(rand() * (d - 1)) : 0);
      this.chestPoints.push([(cx + 0.5) * T, (base + floors - 1) * H + 0.12, (cz + 0.5) * T, Math.floor(rand() * 4)]);
    }
  }

  buildPOIs() {
    const rand = mulberry32(WORLD_SEED + 5);
    this.footprints = [];
    for (const p of this.pois) {
      const base = Math.round(p.level / H);
      const plans = [];
      const k = p.kind;
      const pick = (arr) => arr[Math.floor(rand() * arr.length)];
      let count = 9, sizes = [[3, 3], [3, 2], [2, 3], [4, 3]], floorsR = [1, 2], mats = ['wood', 'stone'], roof = 'cone';
      if (k === 'city') { count = 16; sizes = [[3, 3], [4, 3], [3, 4]]; floorsR = [3, 4, 5]; mats = ['stone', 'metal', 'stone']; roof = 'flat'; }
      else if (k === 'suburb') { count = 14; floorsR = [2, 2, 1]; }
      else if (k === 'town' || k === 'retail') { count = 12; floorsR = [1, 2, 2]; mats = ['stone', 'wood', 'metal']; roof = 'flat'; }
      else if (k === 'depot' || k === 'factory') { count = k === 'depot' ? 6 : 5; sizes = [[5, 4], [6, 4]]; floorsR = [2]; mats = ['metal']; roof = 'flat'; }
      else if (k === 'farm') { count = 8; sizes = [[4, 5], [3, 3]]; floorsR = [1, 2]; mats = ['wood']; }
      else if (k === 'villa') { count = 9; sizes = [[4, 3], [3, 4]]; floorsR = [2]; mats = ['metal', 'stone']; roof = 'flat'; }
      else if (k === 'woods') { count = 6; floorsR = [1]; mats = ['wood']; }
      else if (k === 'lodge') { count = 6; sizes = [[2, 2], [3, 3]]; floorsR = [1, 2, 4]; mats = ['wood']; }
      else if (k === 'swamp') { count = 9; sizes = [[2, 3], [3, 2]]; floorsR = [1]; mats = ['wood']; }
      else if (k === 'haunted') { count = 8; sizes = [[2, 4], [3, 3]]; floorsR = [1, 2]; mats = ['stone']; }
      else if (k === 'mine') { count = 8; sizes = [[2, 2], [3, 2]]; floorsR = [1]; mats = ['stone', 'wood']; roof = 'flat'; }
      else if (k === 'junk') { count = 6; sizes = [[2, 3]]; floorsR = [1]; mats = ['metal']; roof = 'flat'; }
      else if (k === 'lake') { count = 1; sizes = [[3, 3]]; floorsR = [1, 2]; mats = ['wood']; }
      else if (k === 'snow') { count = 10; sizes = [[3, 3], [3, 2], [2, 3], [4, 3]]; floorsR = [1, 2]; mats = ['wood', 'wood', 'stone']; roof = 'cone'; }
      const rects = [];
      let tries = 0;
      while (plans.length < count && tries++ < 400) {
        const [w, d] = pick(sizes);
        let cx, cz;
        if (k === 'lake') {
          cx = p.x; cz = p.z; // one single house in the middle of the lake island
        } else {
          const a = rand() * Math.PI * 2, rr = Math.max(0, Math.sqrt(rand()) * (p.r - Math.max(w, d) * T * 0.5));
          cx = p.x + Math.cos(a) * rr; cz = p.z + Math.sin(a) * rr;
        }
        const ix0 = Math.floor(cx / T - w / 2), iz0 = Math.floor(cz / T - d / 2);
        const r = [ix0 - 1, iz0 - 1, ix0 + w + 1, iz0 + d + 1]; // 1 tile margin each side = 8 m between houses
        if (rects.some((o) => !(r[2] <= o[0] || r[0] >= o[2] || r[3] <= o[1] || r[1] >= o[3]))) continue;
        rects.push(r);
        plans.push([ix0, iz0, w, d, pick(floorsR), pick(mats)]);
      }
      if (k === 'lake') {
        // island house sits on raised floor over water
        for (const pl of plans) {
          this.building(rand, pl[0], pl[1], pl[2], pl[3], pl[4], pl[5], roof, base, { chest: 1, kind: k });
          this.footprints.push([pl[0] * T, pl[1] * T, (pl[0] + pl[2]) * T, (pl[1] + pl[3]) * T]);
        }
      } else {
        for (const pl of plans) {
          this.building(rand, pl[0], pl[1], pl[2], pl[3], pl[4], pl[5], roof, base, { chest: k === 'city' ? 1 : 0.85, kind: k });
          this.footprints.push([pl[0] * T, pl[1] * T, (pl[0] + pl[2]) * T, (pl[1] + pl[3]) * T]);
        }
      }
      // outdoor loot
      const n = 9 + Math.floor(rand() * 6);
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2, rr = rand() * p.r;
        const x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
        if (this.insideFootprint(x, z)) continue;
        const y = this.heightAt(x, z);
        if (y < 0.6 || y < this.waterLevelAt(x, z) + 0.3) continue; // never on the lake / sea bed
        this.lootPoints.push([x, y + 0.15, z]);
      }
    }
  }

  insideFootprint(x, z, pad = 1) {
    for (const f of this.footprints) if (x > f[0] - pad && x < f[2] + pad && z > f[1] - pad && z < f[3] + pad) return true;
    return false;
  }

  // ---------- resources ----------
  addRes(r) {
    r.maxHp = r.hp;
    if (r.kind === 'prop') r.m0 = r.m;
    else {
      const mesh = r.kind === 'tree' ? this.trunks : r.kind === 'rock' ? this.rocks : this.cars;
      r.m0 = new THREE.Matrix4();
      mesh.getMatrixAt(r.inst, r.m0);
    }
    r.id = this.resources.length;
    this.resources.push(r);
    const ck = Math.floor(r.x / 8) * 100000 + Math.floor(r.z / 8);
    let s = this.resGrid.get(ck);
    if (!s) { s = []; this.resGrid.set(ck, s); }
    s.push(r);
  }

  scatter() {
    const rand = mulberry32(WORLD_SEED + 11);
    // --- trees ---
    // (rand() wird weiterhin genauso oft aufgerufen wie früher, damit Bäume, Felsen und Loot am selben Platz bleiben)
    for (let i = 0; i < 7; i++) rand();
    const trunkG = trunkGeo();
    const CROWN = [[0, 4.75, 0, 1.75], [1.45, 4.15, 0.45, 1.3], [-1.35, 4.2, -0.35, 1.35], [0.35, 4.0, 1.4, 1.25], [-0.25, 4.1, -1.45, 1.25], [0.45, 5.75, -0.25, 1.25], [-0.65, 5.45, 0.7, 1.15]], leafG = crownGeo(CROWN, 9, 0.82, 2.7, 6.7);
    const pineG = pineGeo();
    const trunkM = new THREE.MeshLambertMaterial({ map: TEX.bark, normalMap: TEX.barkN, color: 0xffffff });
    const leafM = leafMaterial(TEX.leaves, 0.035, 2.5, 1.1, WIND.uTime);
    const pineM = leafMaterial(TEX.needles, 0.02, 1.5, 1.0, WIND.uTime); // Farbe pro Instanz (Schnee-Kiefern)
    const MAXT = 2600;
    this.trunks = new THREE.InstancedMesh(trunkG, trunkM, MAXT);
    this.leaves = new THREE.InstancedMesh(leafG, leafM, MAXT);
    this.pines = new THREE.InstancedMesh(pineG, pineM, MAXT);
    for (const m of [this.trunks, this.leaves, this.pines]) { m.castShadow = true; m.receiveShadow = true; m.count = 0; m.frustumCulled = false; this.scene.add(m); }
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const col = new THREE.Color();
    let tries = 0;
    while (this.trunks.count < MAXT && tries++ < 30000) {
      const x = (rand() - 0.5) * MAP_SIZE * 0.95, z = (rand() - 0.5) * MAP_SIZE * 0.95;
      const h = this.heightAt(x, z);
      if (h < 2.4) continue;
      const poi = this.poiAt(x, z, 6);
      const woods = poi && (poi.kind === 'woods' || poi.kind === 'haunted' || poi.kind === 'lodge' || poi.kind === 'swamp');
      if (poi && !woods) continue;
      if (this.insideFootprint(x, z, 3)) continue;
      if (this.roadDist(x, z) < 5) continue;
      const dens = this.noise2(x * 0.008, z * 0.008);
      if (!woods && dens < 0.05 && rand() < 0.75) continue;
      const snow = this.snowAt(x, z);
      const pine = snow > 0.3 ? rand() < 0.92 : woods ? rand() < 0.7 : rand() < 0.15;
      const s = 0.9 + rand() * 0.9;
      const i = this.trunks.count++;
      mtx.compose(new THREE.Vector3(x, h - 0.2, z), q.setFromEuler(e.set(0, rand() * 6.28, 0)), new THREE.Vector3(s, s, s));
      this.trunks.setMatrixAt(i, mtx);
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      if (pine) { this.pines.setMatrixAt(i, mtx); this.leaves.setMatrixAt(i, zero); }
      else { this.leaves.setMatrixAt(i, mtx); this.pines.setMatrixAt(i, zero); }
      { const a = rand(), b = rand(); this.leaves.setColorAt(i, col.setRGB(0.21 + (1 - a) * (1 - a) * 0.2 + b * 0.03, 0.41 + b * 0.09, 0.13 + a * 0.05)); }
      { const gcol = new THREE.Color().setRGB(0.2, 0.36, 0.17); this.pines.setColorAt(i, snow > 0.2 ? gcol.lerp(new THREE.Color().setRGB(1.5, 1.45, 1.7), Math.min(0.85, snow * (0.55 + rand() * 0.35))) : gcol); }
      this.addRes({ kind: 'tree', mat: 'wood', x, y: h, z, r: 0.5 * s, h: 4.5 * s, hp: 200 + s * 100, inst: i, s, pine });
    }
    this.pines.count = this.leaves.count = this.trunks.count;
    if (this.leaves.instanceColor) this.leaves.instanceColor.needsUpdate = true;
    if (this.pines.instanceColor) this.pines.instanceColor.needsUpdate = true;

    new CulledInstances(this.trunks, [[trunkG, 110], [trunkGeo(true), 700]], 4.5);
    new CulledInstances(this.leaves, [[leafG, 110], [crownGeo(CROWN, 2.6, 1.45, 2.7, 6.7, 4, 0), 1600]], 7.5);
    new CulledInstances(this.pines, [[pineG, 110], [pineGeo(6, 0.75), 1600]], 8.5);

    // --- rocks ---
    for (let i = 0; i < 240; i++) rand();
    this.rocks = new THREE.InstancedMesh(rockGeo(), rockMaterial(), 500);
    this.rocks.count = 0; this.rocks.castShadow = true; this.rocks.receiveShadow = true; this.rocks.frustumCulled = false;
    this.scene.add(this.rocks);
    tries = 0;
    while (this.rocks.count < 500 && tries++ < 8000) {
      const x = (rand() - 0.5) * MAP_SIZE * 0.92, z = (rand() - 0.5) * MAP_SIZE * 0.92;
      const h = this.heightAt(x, z);
      if (h < 2) continue;
      const poi = this.poiAt(x, z, 4);
      if (poi && poi.kind !== 'mine' && poi.kind !== 'haunted') continue;
      if (this.insideFootprint(x, z, 3)) continue;
      const s = 1 + rand() * 1.8;
      const i = this.rocks.count++;
      mtx.compose(new THREE.Vector3(x, h + s * 0.2, z), q.setFromEuler(e.set(0, rand() * 6, 0)), new THREE.Vector3(s * (1 + rand() * 0.4), s, s));
      this.rocks.setMatrixAt(i, mtx);
      this.rocks.setColorAt(i, col.setScalar(0.82 + rand() * 0.36));
      this.addRes({ kind: 'rock', mat: 'stone', x, y: h, z, r: s * 0.95, h: s * 1.0, hp: 300 + s * 80, inst: i, s });
    }

    new CulledInstances(this.rocks, [[this.rocks.geometry, 900]], 1.5);

    // --- cars (metal) ---
    const body = new THREE.BoxGeometry(2, 0.9, 4.2); body.translate(0, 0.75, 0);
    const cab = new THREE.BoxGeometry(1.8, 0.75, 2.2); cab.translate(0, 1.55, -0.2);
    const carG = mergeGeometries([body, cab]);
    this.cars = new THREE.InstancedMesh(carG, new THREE.MeshLambertMaterial({ color: 0xffffff }), 160);
    this.cars.count = 0; this.cars.castShadow = true; this.cars.frustumCulled = false;
    this.scene.add(this.cars);
    const carCols = [0xc0392b, 0x2e86c1, 0xd4ac0d, 0x7f8c8d, 0x27ae60, 0xecf0f1, 0x8e44ad, 0xe67e22];
    const prng = mulberry32(WORLD_SEED + 91);
    const carItems = []; this.carViews = [];
    tries = 0;
    while (this.cars.count < 160 && tries++ < 4000) {
      const poi = this.pois[Math.floor(rand() * this.pois.length)];
      if (poi.kind === 'lake' || poi.kind === 'woods') continue;
      const junk = poi.kind === 'junk';
      if (!junk && rand() < 0.6) continue;
      const a = rand() * 6.28, rr = (0.3 + rand() * 0.9) * poi.r;
      const x = poi.x + Math.cos(a) * rr, z = poi.z + Math.sin(a) * rr;
      if (this.insideFootprint(x, z, 2.5)) continue;
      const h = this.heightAt(x, z);
      if (h < 1) continue;
      const rot = rand() < 0.5 ? 0 : 1;
      const stack = junk && rand() < 0.5 ? 1 + Math.floor(rand() * 2) : 0;
      let top = 0;
      for (let sidx = 0; sidx <= stack && this.cars.count < 160; sidx++) {
        const i = this.cars.count++;
        const y = h + top, model = Math.floor(prng() * CAR_MODELS.length), ch = CAR_H[model]; top += ch - 0.03;
        mtx.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, rot * Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1));
        this.cars.setMatrixAt(i, mtx);
        this.cars.setColorAt(i, col.set(carCols[Math.floor(rand() * carCols.length)]).multiplyScalar(junk ? 0.7 : 1));
        const view = {}; this.carViews[i] = view;
        carItems.push({ m: mtx.clone(), model, junk, view });
        const hw = rot ? 2.1 : 1, hd = rot ? 1 : 2.1;
        this.addRes({ kind: 'car', mat: 'metal', x, y, z, box: [x - hw, y, z - hd, x + hw, y + ch, z + hd], r: 2, h: ch, hp: 350, inst: i });
      }
    }

    this.scatterProps(prng);
    // swap the box cars for the Kenney car models once loaded (box cars stay as fallback)
    const byModel = CAR_MODELS.map(() => []);
    for (const it of carItems) byModel[it.model].push(it);
    Promise.all(byModel.map((items, k) => items.length ? instanceAll(this.scene, CAR_MODELS[k], 2.1, 1.95, 4.3, items, true, (it) => (it.junk ? 0.62 : 1), 700) : null))
      .then(() => {
        for (let i = 0; i < this.cars.count; i++) { const r = this.resources.find((x) => x.kind === 'car' && x.inst === i); if (r && r.dead) this.setView(this.carViews[i], ZERO); }
        this.cars.visible = false;
      })
      .catch((err) => console.warn('car models failed, using fallback', err));

    // --- bushes (cover) ---
    const bushG = crownGeo([[0, 0, 0, 0.95], [0.65, -0.15, 0.3, 0.7], [-0.6, -0.15, -0.25, 0.72], [0.1, 0.25, -0.5, 0.6]], 13, 0.46, -0.9, 0.95, 9);
    const bushM = leafMaterial(TEX.leaves, 0.02, 0.0, 1.4, WIND.uTime);
    this.bushes = new THREE.InstancedMesh(bushG, bushM, 900);
    this.bushes.count = 0; this.bushes.frustumCulled = false; this.bushes.castShadow = this.bushes.receiveShadow = true;
    this.scene.add(this.bushes);
    tries = 0;
    while (this.bushes.count < 900 && tries++ < 6000) {
      const x = (rand() - 0.5) * MAP_SIZE * 0.92, z = (rand() - 0.5) * MAP_SIZE * 0.92;
      const h = this.heightAt(x, z);
      if (h < 2.2 || this.insideFootprint(x, z, 1.5) || this.roadDist(x, z) < 3 || this.snowAt(x, z) > 0.4) continue;
      const s = 0.8 + rand() * 0.6;
      const i = this.bushes.count++;
      mtx.compose(new THREE.Vector3(x, h + s * 0.4, z), q.identity(), new THREE.Vector3(s * 1.2, s * 0.9, s * 1.2));
      this.bushes.setMatrixAt(i, mtx);
      { const b = rand(); this.bushes.setColorAt(i, col.setRGB(0.22 + b * 0.1, 0.4 + b * 0.07, 0.13)); }
    }

    new CulledInstances(this.bushes, [[bushG, 450]], 1.8);

    // --- Gras: folgt der Kamera, siehe nature.js ---
    this.grass = new Grass(this.scene, this.hTex, this.gColor, this.gMask, N);
  }

  resNearby(x, z, r = 1) {
    const cx = Math.floor(x / 8), cz = Math.floor(z / 8);
    const out = [];
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const s = this.resGrid.get((cx + i) * 100000 + (cz + j));
      if (s) for (const o of s) if (!o.dead) out.push(o);
    }
    return out;
  }

  destroyRes(id) {
    const r = this.resources[id];
    if (!r || r.dead) return;
    r.dead = true;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    if (r.kind === 'tree') {
      this.trunks.setMatrixAt(r.inst, zero); this.leaves.setMatrixAt(r.inst, zero); this.pines.setMatrixAt(r.inst, zero);
      this.trunks.instanceMatrix.needsUpdate = this.leaves.instanceMatrix.needsUpdate = this.pines.instanceMatrix.needsUpdate = true;
    } else if (r.kind === 'rock') { this.rocks.setMatrixAt(r.inst, zero); this.rocks.instanceMatrix.needsUpdate = true; }
    else if (r.kind === 'prop') this.setView(r.view, zero);
    else { this.cars.setMatrixAt(r.inst, zero); this.cars.instanceMatrix.needsUpdate = true; this.setView(this.carViews[r.inst], zero); }
  }

  setView(v, m) {
    if (!v || !v.mesh) return;
    v.mesh.setMatrixAt(v.j, m); v.mesh.instanceMatrix.needsUpdate = true;
  }

  // ---------- CC0 props (barrels, crates, tents, fences, ...) around the POIs ----------
  scatterProps(rand) {
    const groups = {};
    const placed = [];
    const P = (type, x, z, rot, onRoad = false, iy = null) => {
      const D = PROP_DEFS[type];
      const inside = iy != null;
      const y = inside ? iy : this.heightAt(x, z);
      const rad = Math.max(D.w, D.d) / 2;
      if (!inside) {
      if (y < 1 || y < this.waterLevelAt(x, z) + 0.2) return false;
      if (this.insideFootprint(x, z, 1.5 + Math.max(D.w, D.d) / 2)) return false;
      if (!onRoad && this.roadDist(x, z) < 3.2) return false;
      for (const q2 of placed) if (Math.hypot(q2[0] - x, q2[1] - z) < q2[2] + rad + 0.6) return false;
      for (const o of this.resNearby(x, z, 1)) if (Math.hypot(o.x - x, o.z - z) < (o.box ? 2.4 : o.r) + rad + 0.5) return false;
      // slope check: skip steep ground
      const sl = Math.abs(this.heightAt(x + rad, z) - this.heightAt(x - rad, z)) + Math.abs(this.heightAt(x, z + rad) - this.heightAt(x, z - rad));
      if (sl > 1.6) return false;
      placed.push([x, z, rad]);
      }
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.05, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot * Math.PI / 2), new THREE.Vector3(1, 1, 1));
      const hw = (rot % 2 ? D.d : D.w) / 2, hd = (rot % 2 ? D.w : D.d) / 2;
      const view = {};
      (groups[type] = groups[type] || []).push({ m, view });
      this.addRes({ kind: 'prop', prop: type, mat: D.mat, x, y, z, box: [x - hw, y, z - hd, x + hw, y + D.h, z + hd], r: Math.max(hw, hd), h: D.h, hp: D.hp, m, view });
      return true;
    };
    const mix = {
      town: ['barrel', 'crate', 'cone', 'sign', 'bench'], retail: ['barrel', 'crate', 'cone', 'sign'], city: ['barrel', 'crate', 'cone', 'cone'],
      suburb: ['fence', 'barrel', 'crate', 'sign'], villa: ['fence', 'crate', 'barrel'], farm: ['fence', 'fence', 'crate', 'barrel', 'bench', 'log'],
      woods: ['tent', 'campfire', 'log', 'log', 'crate'], lodge: ['tent', 'campfire', 'log', 'sign'], swamp: ['log', 'barrel', 'crate'],
      haunted: ['crate', 'barrel', 'sign', 'log'], mine: ['barrel', 'crate', 'bench', 'log'], depot: ['barrel', 'barrel', 'crate', 'crate', 'cone'],
      snow: ['tent', 'campfire', 'log', 'log', 'crate', 'barrel'],
      factory: ['barrel', 'barrel', 'crate', 'cone'], junk: ['barrel', 'crate', 'cone'], lake: ['crate', 'barrel', 'log'],
    };
    for (const poi of this.pois) {
      const list = mix[poi.kind] || ['barrel', 'crate'];
      const n = poi.kind === 'lake' ? 4 : 14 + Math.floor(rand() * 8);
      let ok = 0, tries = 0;
      while (ok < n && tries++ < n * 8) {
        const type = list[Math.floor(rand() * list.length)];
        const a = rand() * Math.PI * 2, rr = (0.15 + Math.sqrt(rand()) * 0.95) * poi.r;
        const x = poi.x + Math.cos(a) * rr, z = poi.z + Math.sin(a) * rr;
        const rot = Math.floor(rand() * 4);
        if (type === 'cone') {
          // short row of traffic cones next to the road
          let c = 0; for (let k = 0; k < 3; k++) if (P('cone', x + (rot % 2 ? k * 1.2 : 0), z + (rot % 2 ? 0 : k * 1.2), 0, true)) c++;
          if (c) ok++;
        } else if (type === 'fence') {
          // fence line of 2-4 segments
          const len = 2 + Math.floor(rand() * 3), along = rot % 2;
          let c = 0; for (let k = 0; k < len; k++) if (P('fence', x + (along ? 0 : k * 3.2), z + (along ? k * 3.2 : 0), along)) c++;
          if (c) ok++;
        } else if (type === 'barrel' || type === 'crate') {
          // little clusters
          const cnt = 1 + Math.floor(rand() * 3);
          let c = 0; for (let k = 0; k < cnt; k++) if (P(type, x + (k % 2) * 1.6, z + Math.floor(k / 2) * 1.6, Math.floor(rand() * 4))) c++;
          if (c) ok++;
        } else if (type === 'campfire') {
          if (P('campfire', x, z, rot)) { ok++; P('log', x + 2.6, z, 1); P('log', x - 2.6, z, 1); }
        } else if (P(type, x, z, rot)) ok++;
      }
    }
    // furniture inside the houses (back against an outer wall)
    for (const f of this.furnReq) {
      const D = PROP_DEFS[f.type];
      const gap = 0.2;
      let x = (f.ix0 + f.cx + 0.5) * T, z = (f.iz0 + f.cz + 0.5) * T, rot = 0;
      if (f.wall === 0) { z = f.iz0 * T + gap + D.d / 2; rot = 0; }
      else if (f.wall === 1) { z = (f.iz0 + f.d) * T - gap - D.d / 2; rot = 2; }
      else if (f.wall === 2) { x = f.ix0 * T + gap + D.d / 2; rot = 1; }
      else { x = (f.ix0 + f.w) * T - gap - D.d / 2; rot = 3; }
      P(f.type, x, z, rot, true, f.y);
    }
    for (const [type, items] of Object.entries(groups)) {
      const D = PROP_DEFS[type];
      instanceAll(this.scene, D.file, D.w, D.h, D.d, items, false, null, D.inside ? 110 : 380)
        .then(() => { for (const it of items) { const r = this.resources.find((x) => x.view === it.view); if (r && r.dead) this.setView(it.view, ZERO); } })
        .catch((err) => console.warn('prop model failed', type, err));
    }
  }

  reset() {
    const B = this.builds;
    for (const p of [...B.pieces.values()]) { if (!p.world) B.remove(p.key); else p.hp = p.maxHp; }
    for (const d of this.pieceDefs) if (!B.has(BuildSystem.key(d.type, d.ix, d.iy, d.iz, d.dir))) B.add(d, true);
    B.anim = [];
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const r of this.resources) {
      if (!r.dead && r.hp >= r.maxHp) continue;
      r.dead = false; r.hp = r.maxHp; r.shake = 0;
      if (r.kind === 'tree') {
        this.trunks.setMatrixAt(r.inst, r.m0);
        (r.pine ? this.pines : this.leaves).setMatrixAt(r.inst, r.m0);
        (r.pine ? this.leaves : this.pines).setMatrixAt(r.inst, zero);
      } else if (r.kind === 'prop') this.setView(r.view, r.m0);
      else { (r.kind === 'rock' ? this.rocks : this.cars).setMatrixAt(r.inst, r.m0); if (r.kind === 'car') this.setView(this.carViews[r.inst], r.m0); }
    }
    for (const m of [this.trunks, this.leaves, this.pines, this.rocks, this.cars]) m.instanceMatrix.needsUpdate = true;
  }

  // wobble when hit
  shakeRes(r) { r.shake = 0.25; }

  // ---------- physics queries ----------
  groundAt(x, z, y, step = 0.6) {
    let g = this.heightAt(x, z);
    const b = this.builds.groundAt(x, z, y, step);
    if (b > g) g = b;
    for (const r of this.resNearby(x, z, 0)) {
      if (r.box) {
        const bx = r.box;
        if (x > bx[0] && x < bx[3] && z > bx[2] && z < bx[5] && bx[4] <= y + step && bx[4] > g) g = bx[4];
      } else if (r.kind === 'rock') {
        const dx = x - r.x, dz = z - r.z;
        if (dx * dx + dz * dz < r.r * r.r * 0.6) { const top = r.y + r.h * 0.9; if (top <= y + step && top > g) g = top; }
      }
    }
    return g;
  }

  collide(pos, radius, height, climb) {
    this.builds.collide(pos, radius, height, climb);
    for (const r of this.resNearby(pos.x, pos.z, 1)) {
      if (r.box) {
        const b = r.box;
        if (pos.y > b[4] - 0.3 || pos.y + height < b[1]) continue;
        const nx = clamp(pos.x, b[0], b[3]), nz = clamp(pos.z, b[2], b[5]);
        const dx = pos.x - nx, dz = pos.z - nz, d2 = dx * dx + dz * dz;
        if (d2 < radius * radius && d2 > 1e-6) { const d = Math.sqrt(d2); pos.x += (dx / d) * (radius - d); pos.z += (dz / d) * (radius - d); }
        continue;
      }
      const top = r.y + (r.kind === 'tree' ? r.h : r.h * 0.9);
      if (pos.y > top - 0.3) continue;
      const rr = (r.kind === 'tree' ? r.r : r.r * 0.8) + radius;
      const dx = pos.x - r.x, dz = pos.z - r.z, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2); pos.x += (dx / d) * (rr - d); pos.z += (dz / d) * (rr - d); }
    }
  }

  // returns {t, kind:'terrain'|'piece'|'res', piece?, res?}
  raycast(o, d, tmax) {
    let best = tmax, hit = null;
    // terrain march
    let prevT = 0;
    const step = 1.5;
    for (let t = step; t < tmax; t += step) {
      const y = o.y + d.y * t;
      const x = o.x + d.x * t, z = o.z + d.z * t;
      if (y < this.heightAt(x, z)) {
        let a = prevT, b = t;
        for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (o.y + d.y * m < this.heightAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
        best = b; hit = { t: b, kind: 'terrain' };
        break;
      }
      if (y > 150 && d.y > 0) break;
      prevT = t;
    }
    const bp = this.builds.raycast(o, d, best);
    if (bp && bp.t < best) { best = bp.t; hit = { t: bp.t, kind: 'piece', piece: bp.piece }; }
    // resources along the ray
    const seen = new Set();
    for (let t = 0; t < best + 8; t += 6) {
      const x = o.x + d.x * t, z = o.z + d.z * t;
      for (const r of this.resNearby(x, z, 1)) {
        if (seen.has(r)) continue;
        seen.add(r);
        let th;
        if (r.box) { const b = r.box; th = rayAABB(o.x, o.y, o.z, d.x, d.y, d.z, b[0], b[1], b[2], b[3], b[4], b[5], best); }
        else th = rayCylinder(o.x, o.y, o.z, d.x, d.y, d.z, r.x, r.z, r.y - 1, r.y + (r.kind === 'tree' ? r.h * 0.75 : r.h), r.kind === 'tree' ? r.r + 0.1 : r.r * 0.85, best);
        if (th >= 0 && th < best) { best = th; hit = { t: th, kind: 'res', res: r }; }
      }
    }
    return hit;
  }

  update(dt, t, cam) {
    this.builds.update(dt);
    if (cam) updateCulling(cam);
    if (cam) this.grass.update(t, cam, this.heightAt(cam.position.x, cam.position.z));
    WIND.uTime.value = this.waterMat.userData.uTime.value = this.lakeMat.userData.uTime.value = t;
    if (this.waterNormal) { this.waterNormal.offset.x = t * 0.012; this.waterNormal.offset.y = t * 0.007; this.lakeNormal.offset.set(t * 0.01, t * 0.006); }
    if (cam) this.updateSnowfall(t, cam);
  }

  // ---------- extra Loot: gleichmäßig verteilte Bodenitems & Truhen im Gelände ----------
  scatterLoot() {
    const rand = mulberry32(WORLD_SEED + 77);
    const ok = (x, z, pad) => {
      const y = this.heightAt(x, z);
      return y > 2.6 && y > this.waterLevelAt(x, z) + 0.5 && !this.insideFootprint(x, z, pad) ? y : null;
    };
    const L = 34; // ein Bodenloot-Punkt pro 34×34 m Zelle (mit Wahrscheinlichkeit)
    for (let gx = -HALF + L / 2; gx < HALF; gx += L) for (let gz = -HALF + L / 2; gz < HALF; gz += L) {
      if (rand() > 0.72) continue;
      const x = gx + (rand() - 0.5) * L * 0.8, z = gz + (rand() - 0.5) * L * 0.8;
      const y = ok(x, z, 2);
      if (y != null) this.lootPoints.push([x, y + 0.15, z]);
    }
    const C = 85; // Truhen im Freien: grob eine pro 85×85 m Zelle
    for (let gx = -HALF + C / 2; gx < HALF; gx += C) for (let gz = -HALF + C / 2; gz < HALF; gz += C) {
      if (rand() > 0.7) continue;
      const x = gx + (rand() - 0.5) * C * 0.7, z = gz + (rand() - 0.5) * C * 0.7;
      const y = ok(x, z, 3);
      if (y != null && !this.poiAt(x, z, -4)) this.chestPoints.push([x, y + 0.12, z, Math.floor(rand() * 4)]);
    }
  }

  // ---------- Schneefall (folgt der Kamera, nur im Schneegebiet) ----------
  buildSnowfall() {
    const n = 1100, W = 70, Hh = 32;
    this.snowN = n; this.snowBox = [W, Hh];
    const g = new THREE.BufferGeometry();
    this.snowSeed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { this.snowSeed[i * 4] = Math.random(); this.snowSeed[i * 4 + 1] = Math.random(); this.snowSeed[i * 4 + 2] = Math.random(); this.snowSeed[i * 4 + 3] = 0.6 + Math.random() * 0.8; }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const m = new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true });
    this.snowfall = new THREE.Points(g, m);
    this.snowfall.frustumCulled = false; this.snowfall.visible = false;
    this.scene.add(this.snowfall);
  }
  updateSnowfall(t, cam) {
    const p = cam.position, sn = this.snowAt(p.x, p.z) * (p.y < 140 ? 1 : 0);
    const s = this.snowfall;
    if (sn < 0.12) { s.visible = false; return; }
    s.visible = true; s.material.opacity = Math.min(0.95, sn * 1.2);
    const [W, Hh] = this.snowBox, a = s.geometry.attributes.position.array, sd = this.snowSeed;
    const md = (v, m) => ((v % m) + m) % m;
    for (let i = 0; i < this.snowN; i++) {
      const k = i * 4, sp = sd[k + 3];
      // Flocken sind weltfest und werden um die Kamera herum gewrappt
      a[i * 3] = p.x - W / 2 + md(sd[k] * W + Math.sin(t * 0.7 + i) * 0.8 - p.x, W);
      a[i * 3 + 1] = p.y + 4 - Hh / 2 + md(sd[k + 1] * Hh - t * 2.1 * sp - p.y, Hh);
      a[i * 3 + 2] = p.z - W / 2 + md(sd[k + 2] * W - p.z, W);
    }
    s.geometry.attributes.position.needsUpdate = true;
  }

  // ---------- 2D map image ----------
  buildMapImage() {
    const S = 512;
    const c = document.createElement('canvas'); c.width = S; c.height = S;
    const g = c.getContext('2d');
    const img = g.createImageData(S, S);
    const col = [0, 0, 0];
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
      const x = -HALF + (px + 0.5) * (MAP_SIZE / S), z = -HALF + (py + 0.5) * (MAP_SIZE / S);
      const h = this.heightAt(x, z);
      const k = (py * S + px) * 4;
      const lw = this.waterLevelAt(x, z);
      if (h < lw) {
        const deep = clamp((lw - h) / 10, 0, 1);
        img.data[k] = 70 - deep * 40; img.data[k + 1] = 160 - deep * 50; img.data[k + 2] = 220 - deep * 30; img.data[k + 3] = 255;
        continue;
      }
      const hx = this.heightAt(x + 2, z) - this.heightAt(x - 2, z), hz = this.heightAt(x, z + 2) - this.heightAt(x, z - 2);
      const slope = Math.sqrt(hx * hx + hz * hz) / 4;
      this.colorAt(x, z, h, slope, col);
      const shade = clamp(1 + (-hx - hz) * 0.08, 0.7, 1.25);
      img.data[k] = clamp(col[0] * 255 * shade, 0, 255); img.data[k + 1] = clamp(col[1] * 255 * shade, 0, 255); img.data[k + 2] = clamp(col[2] * 255 * shade, 0, 255); img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // trees as dots
    g.fillStyle = 'rgba(30,70,20,0.45)';
    for (const r of this.resources) if (r.kind === 'tree') { const px = (r.x + HALF) / MAP_SIZE * S, py = (r.z + HALF) / MAP_SIZE * S; g.fillRect(px - 1, py - 1, 2, 2); }
    // buildings
    for (const f of this.footprints) {
      const x0 = (f[0] + HALF) / MAP_SIZE * S, y0 = (f[1] + HALF) / MAP_SIZE * S, x1 = (f[2] + HALF) / MAP_SIZE * S, y1 = (f[3] + HALF) / MAP_SIZE * S;
      g.fillStyle = 'rgba(80,70,60,0.95)'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.strokeStyle = 'rgba(240,230,210,0.85)'; g.lineWidth = 1; g.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
    }
    // high-res version with labels
    const L = document.createElement('canvas'); L.width = 1024; L.height = 1024;
    const lg = L.getContext('2d');
    lg.imageSmoothingEnabled = true;
    lg.drawImage(c, 0, 0, 1024, 1024);
    this.mapBase = L;
    const labeled = document.createElement('canvas'); labeled.width = 1024; labeled.height = 1024;
    const l2 = labeled.getContext('2d');
    l2.drawImage(L, 0, 0);
    l2.textAlign = 'center';
    l2.font = 'italic 700 22px "Oswald", sans-serif';
    for (const p of this.pois) {
      const px = (p.x + HALF) / MAP_SIZE * 1024, py = (p.z + HALF) / MAP_SIZE * 1024;
      l2.lineWidth = 4; l2.strokeStyle = 'rgba(0,0,0,0.55)';
      l2.strokeText(p.name.toUpperCase(), px, py - p.r / MAP_SIZE * 1024 - 4);
      l2.fillStyle = '#ffffff';
      l2.fillText(p.name.toUpperCase(), px, py - p.r / MAP_SIZE * 1024 - 4);
    }
    this.mapLabeled = labeled;
  }
}
