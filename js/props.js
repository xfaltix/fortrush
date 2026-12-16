// Eigene Props als GLB (abgerundete Kanten, Farben und Umgebungsschatten in den Eckpunkten, Nah- und Fernstufe), loaded as glTF
// and rendered as InstancedMeshes. Collision/harvest data is created synchronously by world.js,
// the visuals are attached once the models are loaded (with a procedural fallback).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CulledInstances } from './cull.js';
import { ATMO } from './atmosphere.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Höhe der Automodelle (gestapelte Schrottautos liegen aufeinander)
export const CAR_H = [1.47, 1.83, 1.42, 1.89, 1.6, 1.64, 1.87, 1.94];
const BASE = new URL('../assets/models/', import.meta.url).href;

// w/h/d = collision box in metres (the model is fitted into it)
export const PROP_DEFS = {
  barrel: { file: 'survival/barrel.glb', w: 1.0, h: 1.25, d: 1.0, mat: 'metal', hp: 120 },
  crate: { file: 'survival/box-large.glb', w: 1.5, h: 1.4, d: 1.5, mat: 'wood', hp: 150 },
  tent: { file: 'survival/tent-canvas.glb', w: 3.0, h: 2.4, d: 3.0, mat: 'wood', hp: 200 },
  campfire: { file: 'survival/campfire-pit.glb', w: 1.6, h: 0.6, d: 1.6, mat: 'stone', hp: 120 },
  fence: { file: 'survival/fence.glb', w: 3.2, h: 1.3, d: 0.4, mat: 'wood', hp: 90 },
  log: { file: 'survival/tree-log.glb', w: 3.2, h: 0.9, d: 1.0, mat: 'wood', hp: 140 },
  bench: { file: 'survival/workbench.glb', w: 2.0, h: 1.1, d: 1.1, mat: 'wood', hp: 120 },
  sign: { file: 'survival/signpost.glb', w: 1.2, h: 2.2, d: 0.4, mat: 'wood', hp: 60 },
  cone: { file: 'car/cone.glb', w: 0.6, h: 0.8, d: 0.6, mat: 'metal', hp: 40 },
  // furniture (inside houses, harvestable like in the original)
  sofa: { file: 'furniture/loungeSofa.glb', w: 2.2, h: 0.95, d: 0.95, mat: 'wood', hp: 100, inside: true },
  bed: { file: 'furniture/bedDouble.glb', w: 1.8, h: 0.75, d: 2.2, mat: 'wood', hp: 100, inside: true },
  bedS: { file: 'furniture/bedSingle.glb', w: 1.1, h: 0.75, d: 2.1, mat: 'wood', hp: 80, inside: true },
  fridge: { file: 'furniture/kitchenFridge.glb', w: 0.9, h: 1.9, d: 0.8, mat: 'metal', hp: 110, inside: true },
  ctable: { file: 'furniture/tableCoffee.glb', w: 1.4, h: 0.45, d: 0.8, mat: 'wood', hp: 60, inside: true },
  shelf: { file: 'furniture/bookcaseClosedWide.glb', w: 1.8, h: 2.0, d: 0.5, mat: 'wood', hp: 90, inside: true },
  tv: { file: 'furniture/cabinetTelevision.glb', w: 1.6, h: 0.7, d: 0.6, mat: 'wood', hp: 60, inside: true },
  kitchen: { file: 'furniture/kitchenCabinet.glb', w: 1.0, h: 1.0, d: 0.8, mat: 'wood', hp: 80, inside: true },
  stove: { file: 'furniture/kitchenStove.glb', w: 1.0, h: 1.0, d: 0.8, mat: 'metal', hp: 80, inside: true },
  rtable: { file: 'furniture/tableRound.glb', w: 1.3, h: 0.8, d: 1.3, mat: 'wood', hp: 60, inside: true },
  washer: { file: 'furniture/washer.glb', w: 0.85, h: 1.0, d: 0.8, mat: 'metal', hp: 80, inside: true },
  plant: { file: 'furniture/pottedPlant.glb', w: 0.6, h: 1.2, d: 0.6, mat: 'wood', hp: 40, inside: true },
  boxes: { file: 'furniture/cardboardBoxClosed.glb', w: 0.9, h: 0.7, d: 0.9, mat: 'wood', hp: 40, inside: true },
  armchair: { file: 'furniture/loungeChair.glb', w: 1.0, h: 0.95, d: 1.0, mat: 'wood', hp: 60, inside: true },
};
export const CAR_MODELS = ['car/sedan.glb', 'car/suv.glb', 'car/hatchback-sports.glb', 'car/van.glb', 'car/police.glb', 'car/taxi.glb', 'car/delivery.glb', 'car/truck.glb'];

const loader = new GLTFLoader();

// degenerate triangles give zero-length normals -> normalize() = NaN in the shader -> black flicker through bloom.
// keep the authored normals, drop degenerate triangles and repair any remaining zero/NaN normal.
export function fixNormals(geo) {
  const pos = geo.attributes.position;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const keep = [];
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    n.subVectors(c, b).cross(a.sub(b));
    const len = n.length();
    if (!(len > 1e-9)) continue; // degenerate
    n.divideScalar(len);
    for (let k = 0; k < 3; k++) {
      const x = nrm.getX(i + k), y = nrm.getY(i + k), z = nrm.getZ(i + k), l2 = x * x + y * y + z * z;
      if (!(l2 > 1e-8)) nrm.setXYZ(i + k, n.x, n.y, n.z); else { const l = Math.sqrt(l2); nrm.setXYZ(i + k, x / l, y / l, z / l); }
    }
    keep.push(i);
  }
  if (keep.length * 3 < pos.count) {
    for (const name of Object.keys(geo.attributes)) {
      const at = geo.attributes[name], sz = at.itemSize, out = new Float32Array(keep.length * 3 * sz);
      keep.forEach((i, j) => { for (let k = 0; k < 3 * sz; k++) out[j * 3 * sz + k] = at.array[i * sz + k]; });
      geo.setAttribute(name, new THREE.BufferAttribute(out, sz));
    }
  }
  return geo;
}
const cache = new Map();

// load a glb and bake it into one geometry + one material, fitted into a w*h*d box
// (bottom at y=0, centred in x/z; long side along z when `alongZ`)
export function loadFitted(file, w, h, d, alongZ = false) {
  const key = file + w + h + d + alongZ;
  if (cache.has(key)) return cache.get(key);
  const pr = loader.loadAsync(BASE + file).then((gltf) => {
    if (gltf.scene.getObjectByName('fern')) return bakeOwn(gltf, w, h, d, alongZ);
    gltf.scene.updateMatrixWorld(true);
    const geos = []; let map = null;
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      g = g.index ? g.toNonIndexed() : g;
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      // bake material colours into vertex colours (Kenney furniture uses plain coloured materials)
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const cnt = g.attributes.position.count, cols = new Float32Array(cnt * 3);
      const ranges = g.groups.length ? g.groups : [{ start: 0, count: cnt, materialIndex: 0 }];
      for (const gr of ranges) {
        const m = mats[gr.materialIndex || 0] || mats[0];
        const c = m && m.color ? m.color : new THREE.Color(1, 1, 1);
        const tex = m && m.map;
        for (let i = gr.start; i < Math.min(cnt, gr.start + gr.count); i++) { cols[i * 3] = tex ? 1 : c.r; cols[i * 3 + 1] = tex ? 1 : c.g; cols[i * 3 + 2] = tex ? 1 : c.b; }
      }
      g.clearGroups();
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      geos.push(g);
      if (!map) for (const m of mats) if (m && m.map) { map = m.map; break; }
    });
    const geo = mergeGeometries(geos);
    geo.computeBoundingBox();
    let bb = geo.boundingBox, sz = bb.getSize(new THREE.Vector3());
    if (alongZ && sz.x > sz.z) { geo.rotateY(Math.PI / 2); geo.computeBoundingBox(); bb = geo.boundingBox; sz = bb.getSize(new THREE.Vector3()); }
    const s = Math.min(w / sz.x, h / sz.y, d / sz.z);
    const c = bb.getCenter(new THREE.Vector3());
    geo.translate(-c.x, -bb.min.y, -c.z); geo.scale(s, s, s);
    fixNormals(geo);
    if (map) { map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter; map.minFilter = THREE.LinearMipmapLinearFilter; }
    const mat = new THREE.MeshLambertMaterial({ map, color: 0xffffff, vertexColors: true });
    return { geo, mat };
  });
  cache.set(key, pr);
  return pr;
}

// Material der eigenen GLBs: uv.x = Rauheit, uv.y = Spiegelung (Lack, Glas, Chrom spiegeln den Himmel der aktuellen Tageszeit)
let propMat = null;
function propMaterial() {
  if (propMat) return propMat;
  propMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  propMat.onBeforeCompile = (sh) => {
    sh.uniforms.uSkyCol = ATMO.uSkyCol; sh.uniforms.uLight = ATMO.uLight;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv2p; varying vec2 vRG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRG = uv2p;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRG; uniform vec3 uSkyCol; uniform float uLight;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vRG.x, 0.24, 1.0);')
      .replace('#include <opaque_fragment>', `vec3 nW = inverseTransformDirection(normal, viewMatrix), vW = inverseTransformDirection(normalize(vViewPosition), viewMatrix), rW = reflect(-vW, nW);
        float fr = 0.07 + 0.93 * pow(1.0 - clamp(dot(nW, vW), 0.0, 1.0), 4.0), up = smoothstep(-0.12, 0.5, rW.y);
        vec3 env = mix(vec3(0.10, 0.09, 0.07) * uLight, uSkyCol * (0.75 + 0.5 * smoothstep(0.35, 0.95, rW.y)), up);
        outgoingLight += env * vRG.y * fr * 0.9;
        #include <opaque_fragment>`);
  };
  return propMat;
}
// GLB mit Nah- und Fernstufe ({ geo, far, mat }), in den Kasten w*h*d eingepasst
function bakeOwn(gltf, w, h, d, stretch) {
  const out = {}; let s = null, c = null;
  for (const name of ['nah', 'fern']) {
    const src = gltf.scene.getObjectByName(name).geometry, n = src.attributes.position.count, g = new THREE.BufferGeometry();
    const get = (a, k) => { const o = new Float32Array(n * k); for (let i = 0; i < n; i++) { o[i * k] = a.getX(i); o[i * k + 1] = a.getY(i); if (k > 2) o[i * k + 2] = a.getZ(i); } return new THREE.BufferAttribute(o, k); };
    if (!out.nah) for (const [to, from, k] of [['position', 'position', 3], ['normal', 'normal', 3], ['color', 'color', 3], ['uv2p', 'uv', 2]]) g.setAttribute(to, get(src.attributes[from], k));
    else for (const a in out.nah.attributes) g.setAttribute(a, out.nah.attributes[a]);
    g.setIndex(src.index); 
    if (!out.nah) { g.computeBoundingBox(); const bb = g.boundingBox, z = bb.getSize(new THREE.Vector3()); c = bb.getCenter(new THREE.Vector3()); s = Math.min(w / z.x, h / z.y, d / z.z); if (stretch) s = Math.min(1, s); g.translate(-c.x, -bb.min.y, -c.z); g.scale(s, s, s); }
    out[name] = g;
  }
  return { geo: out.nah, far: out.fern, mat: propMaterial() };
}

// build one InstancedMesh per model for a list of placements [{m: Matrix4, view: {}}]
export async function instanceAll(scene, file, w, h, d, items, alongZ = false, tint = null, maxDist = 400) {
  const { geo, far, mat } = await loadFitted(file, w, h, d, alongZ);
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  im.count = items.length; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
  const col = new THREE.Color();
  items.forEach((it, j) => {
    im.setMatrixAt(j, it.m);
    if (tint) im.setColorAt(j, col.setScalar(tint(it)));
    it.view.mesh = im; it.view.j = j;
  });
  scene.add(im);
  const ci = new CulledInstances(im, far ? [[geo, Math.min(maxDist * 0.45, alongZ ? 42 : 34)], [far, maxDist]] : [[geo, maxDist]], Math.hypot(w, h, d) * 0.6);
  for (const L of ci.lods) L.m.castShadow = true; // auch die Fernstufe wirft Schatten
  return im;
}
