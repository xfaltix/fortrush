import * as THREE from 'three';

// Alle Texturen werden beim Start prozedural erzeugt (keine Bilddateien nötig).
let seed = 7;
const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function finish(t, repeat, srgb = true) {
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}
function canvasTex(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  draw(g, w, h);
  return finish(new THREE.CanvasTexture(c), repeat);
}

// kachelbares Rauschen (fbm) als Float-Feld 0..1
function noiseField(N, cells, oct, gain = 0.5) {
  const out = new Float32Array(N * N); let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++) {
    const n = cells << o, g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = R();
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * n, y0 = Math.floor(fy), y1 = (y0 + 1) % n; let v = fy - y0; v = v * v * (3 - 2 * v);
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * n, x0 = Math.floor(fx), x1 = (x0 + 1) % n; let u = fx - x0; u = u * u * (3 - 2 * u);
        const a = g[y0 * n + x0], b = g[y0 * n + x1], c = g[y1 * n + x0], d = g[y1 * n + x1];
        out[y * N + x] += amp * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
      }
    }
    sum += amp; amp *= gain;
  }
  let lo = 1e9, hi = -1e9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}
function dataTex(N, fill, srgb = false, repeat = 1) {
  const d = new Uint8Array(N * N * 4), px = [0, 0, 0, 255];
  for (let i = 0; i < N * N; i++) { fill(i, i % N, (i / N) | 0, px); for (let k = 0; k < 4; k++) d[i * 4 + k] = Math.max(0, Math.min(255, px[k])); }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return finish(t, repeat, srgb);
}

// Normal-Map aus der Helligkeit einer Canvas-Textur (dunkle Fugen = tief)
function normalFrom(tex, strength = 2) {
  const c = tex.image, w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data;
  const H = new Float32Array(w * h); for (let i = 0; i < w * h; i++) H[i] = (s[i * 4] * 0.4 + s[i * 4 + 1] * 0.4 + s[i * 4 + 2] * 0.2) / 255;
  const d = new Uint8Array(w * h * 4), at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1);
    const k = ((h - 1 - y) * w + x) * 4; // Canvas-Texturen sind vertikal gespiegelt
    d[k] = (-dx / l * 0.5 + 0.5) * 255; d[k + 1] = (dy / l * 0.5 + 0.5) * 255; d[k + 2] = (1 / l * 0.5 + 0.5) * 255; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return finish(t, 1, false);
}

// feine Körnung + Flecken über eine fertige Zeichnung legen
function weather(g, w, h, grain, blotch) {
  const img = g.getImageData(0, 0, w, h), d = img.data, n = noiseField(w, 4, 5, 0.6);
  for (let i = 0; i < w * h; i++) {
    const k = 1 + (n[i] - 0.5) * blotch + (R() - 0.5) * grain;
    d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k;
  }
  g.putImageData(img, 0, 0);
}
const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

// Blatt-/Nadel-Textur: transparente Stellen bekommen die mittlere Blattfarbe (keine dunklen Ränder)
function leafTex(S, draw) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true }); draw(g, S);
  const s = g.getImageData(0, 0, S, S).data; let r = 0, gg = 0, b = 0, n = 0;
  for (let i = 0; i < S * S; i++) if (s[i * 4 + 3] > 200) { r += s[i * 4]; gg += s[i * 4 + 1]; b += s[i * 4 + 2]; n++; }
  r /= n; gg /= n; b /= n;
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, o = ((S - 1 - y) * S + x) * 4, a = s[i + 3];
    if (a < 100) { d[o] = r; d[o + 1] = gg; d[o + 2] = b; } else { d[o] = s[i]; d[o + 1] = s[i + 1]; d[o + 2] = s[i + 2]; }
    d[o + 3] = a;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export const TEX = {};

export function makeTextures() {
  seed = 7;
  // ---------- Rauschen für Himmel, Boden, Wasser, Sturm ----------
  {
    const a = noiseField(256, 4, 6, 0.55), b = noiseField(256, 5, 6, 0.55), c = noiseField(256, 16, 4, 0.6), d = noiseField(256, 4, 5, 0.5);
    TEX.noise = dataTex(256, (i, x, y, p) => { p[0] = a[i] * 255; p[1] = b[i] * 255; p[2] = c[i] * 255; p[3] = (1 - Math.abs(d[i] * 2 - 1)) * 255; });
  }
  // ---------- Boden-Details: R = Wiese, G = Erde, B = Fels, A = Sand/Schnee ----------
  {
    const N = 512;
    const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true });
    // Wiese: viele kurze Halme von dunkel nach hell
    g.fillStyle = '#4c4c4c'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
    for (let i = 0; i < 15000; i++) {
      const x = R() * N, y = R() * N, v = 70 + (i / 15000) * 125 + (R() - 0.5) * 40, a = R() * 6.28, l = 5 + R() * 11;
      g.strokeStyle = rgb(v, v, v, 0.8); g.lineWidth = 1 + R() * 1.6;
      for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) { if (x + ox < -20 || x + ox > N + 20 || y + oy < -20 || y + oy > N + 20) continue; g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); }
    }
    const grass = g.getImageData(0, 0, N, N).data;
    // Erde: Rauschen + Steinchen
    const e1 = noiseField(N, 8, 6, 0.62);
    g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 1500; i++) {
      const x = R() * N, y = R() * N, r = 1 + R() * R() * 7, v = 105 + R() * 90;
      for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) { if (x + ox < -10 || x + ox > N + 10 || y + oy < -10 || y + oy > N + 10) continue;
        g.fillStyle = 'rgba(30,30,30,0.45)'; g.beginPath(); g.ellipse(x + ox + 1, y + oy + 1.5, r, r * 0.8, 0, 0, 7); g.fill(); g.fillStyle = rgb(v, v, v); g.beginPath(); g.ellipse(x + ox, y + oy, r, r * 0.75, 0, 0, 7); g.fill(); }
    }
    const dirt = g.getImageData(0, 0, N, N).data;
    // Fels: waagerechte Schichten + senkrechte Risse (gemalte Klippen)
    const r1 = noiseField(N, 4, 6, 0.55), r2 = noiseField(N, 8, 5, 0.55), r3 = noiseField(N, 16, 4, 0.6);
    const sand = noiseField(N, 32, 4, 0.7);
    TEX.ground = dataTex(N, (i, x, y, p) => {
      p[0] = grass[i * 4];
      p[1] = dirt[i * 4] * (0.55 + e1[i] * 0.9);
      const warp = (r1[i] - 0.5) * 90, sx = (((x * 0.45 + warp) % N) + N) % N;
      const crack = Math.pow(Math.abs(Math.sin((x / N) * Math.PI * 10 + (r1[i] - 0.5) * 9)), 0.35);
      const strata = 0.5 + 0.5 * Math.sin((y / N) * Math.PI * 12 + (r2[i] - 0.5) * 7);
      p[2] = 255 * Math.min(1, (0.3 + 0.45 * r2[i] + 0.25 * r3[i]) * (0.45 + 0.6 * crack) * (0.86 + 0.28 * strata) * 1.25); void sx;
      p[3] = 90 + sand[i] * 130;
    });
  }

  // ---------- Bau- und Haustexturen ----------
  TEX.wood = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#4a2f1a'; g.fillRect(0, 0, w, h);
    const planks = 6, pw = w / planks;
    for (let i = 0; i < planks; i++) {
      const x = i * pw, t = 0.86 + R() * 0.26;
      const gr = g.createLinearGradient(x, 0, x + pw, 0);
      gr.addColorStop(0, rgb(128 * t, 86 * t, 50 * t)); gr.addColorStop(0.12, rgb(186 * t, 136 * t, 86 * t)); gr.addColorStop(0.85, rgb(172 * t, 122 * t, 74 * t)); gr.addColorStop(1, rgb(116 * t, 76 * t, 44 * t));
      g.fillStyle = gr; g.fillRect(x + 2.5, 0, pw - 5, h);
      for (let k = 0; k < 26; k++) {
        const xx = x + 6 + R() * (pw - 12), b = (R() - 0.5) * 10;
        g.strokeStyle = R() < 0.7 ? rgb(84, 50, 24, 0.1 + R() * 0.25) : rgb(230, 190, 140, 0.12 + R() * 0.15); g.lineWidth = 0.6 + R() * 1.6;
        g.beginPath(); g.moveTo(xx, 0); g.bezierCurveTo(xx + b, h * 0.3, xx - b, h * 0.65, xx, h); g.stroke();
      }
      if (R() < 0.8) { const kx = x + pw * (0.3 + R() * 0.4), ky = h * R(); for (let r = 9; r > 1; r -= 2) { g.strokeStyle = rgb(80, 46, 22, 0.55); g.lineWidth = 1.6; g.beginPath(); g.ellipse(kx, ky, r * 0.7, r * 1.5, 0, 0, 7); g.stroke(); } g.fillStyle = rgb(70, 40, 20, 0.8); g.beginPath(); g.ellipse(kx, ky, 2.5, 5, 0, 0, 7); g.fill(); }
    }
    for (const y of [26, h * 0.5 - 24, h - 74]) { // Querbalken mit Nägeln
      g.fillStyle = 'rgba(30,16,6,0.5)'; g.fillRect(0, y + 44, w, 9);
      const gr = g.createLinearGradient(0, y, 0, y + 46); gr.addColorStop(0, '#d3a36c'); gr.addColorStop(0.15, '#b98650'); gr.addColorStop(1, '#8c5f36'); g.fillStyle = gr; g.fillRect(0, y, w, 46);
      for (let k = 0; k < 9; k++) { g.strokeStyle = rgb(84, 50, 24, 0.12 + R() * 0.22); g.lineWidth = 1.2; const yy = y + 5 + R() * 36; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + 4, w * 0.6, yy - 4, w, yy); g.stroke(); }
      for (let i = 0; i < planks; i++) for (const o of [12, 34]) { g.fillStyle = '#38281c'; g.beginPath(); g.arc((i + 0.5) * pw, y + o, 3.4, 0, 7); g.fill(); g.fillStyle = 'rgba(220,220,220,0.5)'; g.beginPath(); g.arc((i + 0.5) * pw - 1, y + o - 1, 1.1, 0, 7); g.fill(); }
    }
    weather(g, w, h, 0.07, 0.25);
  });
  TEX.stone = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#6d5f54'; g.fillRect(0, 0, w, h);
    const rows = 12, bw = w / 6, rh = h / rows;
    for (let r = 0; r < rows; r++) { const off = r % 2 ? bw / 2 : 0; const rowT = []; for (let i = 0; i < 6; i++) rowT.push([0.78 + R() * 0.42, R() * 14]);
      for (let i = -1; i < 7; i++) {
        const [t, q] = rowT[(i + 6) % 6], x = i * bw + off + 3, y = r * rh + 3, W = bw - 6, Hh = rh - 6;
        g.fillStyle = rgb(60, 34, 24, 0.5); g.beginPath(); g.roundRect(x + 1, y + 2, W, Hh, 4); g.fill();
        const gr = g.createLinearGradient(0, y, 0, y + Hh); gr.addColorStop(0, rgb(206 * t + q, 138 * t, 108 * t)); gr.addColorStop(0.2, rgb(186 * t + q, 118 * t, 90 * t)); gr.addColorStop(1, rgb(156 * t + q, 94 * t, 70 * t));
        g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, W, Hh - 1, 4); g.fill();
      } }
    weather(g, w, h, 0.12, 0.35);
  });
  TEX.metal = canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#98a4ae'); gr.addColorStop(1, '#76828c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) { // Trapezblech
      const x = (i * w) / 16, s = g.createLinearGradient(x, 0, x + w / 16, 0);
      s.addColorStop(0, 'rgba(20,28,36,0.42)'); s.addColorStop(0.2, 'rgba(255,255,255,0.1)'); s.addColorStop(0.45, 'rgba(255,255,255,0.2)'); s.addColorStop(0.75, 'rgba(0,0,0,0.03)'); s.addColorStop(1, 'rgba(20,28,36,0.32)'); g.fillStyle = s; g.fillRect(x, 0, w / 16, h);
    }
    const bar = (x, y, W, Hh) => { g.fillStyle = 'rgba(16,22,28,0.5)'; g.fillRect(x, y + 3, W + 2, Hh + 2); const q = W > Hh ? g.createLinearGradient(0, y, 0, y + Hh) : g.createLinearGradient(x, 0, x + W, 0); q.addColorStop(0, '#b6c0c8'); q.addColorStop(0.3, '#8f9aa4'); q.addColorStop(1, '#66717b'); g.fillStyle = q; g.fillRect(x, y, W, Hh); };
    bar(0, 0, w, 30); bar(0, h - 30, w, 30); bar(0, h / 2 - 15, w, 30); bar(0, 0, 24, h); bar(w - 24, 0, 24, h);
    for (const y of [15, h / 2, h - 15]) for (let i = 0; i <= 8; i++) { const x = 12 + (i * (w - 24)) / 8; g.fillStyle = '#3c444c'; g.beginPath(); g.arc(x, y + 1, 5, 0, 7); g.fill(); g.fillStyle = '#c3ccd3'; g.beginPath(); g.arc(x - 1, y - 1, 3.2, 0, 7); g.fill(); }
    for (let i = 0; i < 26; i++) { const x = R() * w, y = [30, h / 2 + 15][i % 2], l = 20 + R() * 90, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(118,66,30,${0.12 + R() * 0.25})`); q.addColorStop(1, 'rgba(118,66,30,0)'); g.fillStyle = q; g.fillRect(x, y, 2 + R() * 7, l); }
    weather(g, w, h, 0.06, 0.2);
  });
  const shingles = (base, edge) => (g, w, h) => {
    g.fillStyle = edge; g.fillRect(0, 0, w, h);
    const rows = 12, cols = 10, cw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) { const ts = []; for (let i = 0; i < cols; i++) ts.push([0.78 + R() * 0.4, R() * 5]);
      for (let x = -1; x <= cols; x++) { const [t, dy] = ts[(x + cols) % cols], px = x * cw + (r % 2) * cw / 2, py = r * rh;
        const q = g.createLinearGradient(0, py, 0, py + rh); q.addColorStop(0, rgb(base[0] * t * 0.6, base[1] * t * 0.6, base[2] * t * 0.6)); q.addColorStop(0.35, rgb(base[0] * t, base[1] * t, base[2] * t)); q.addColorStop(1, rgb(base[0] * t * 1.08, base[1] * t * 1.08, base[2] * t * 1.08));
        g.fillStyle = q; g.fillRect(px + 1.5, py, cw - 3, rh - 3 - dy * 0.5); } }
    weather(g, w, h, 0.1, 0.25);
  };
  TEX.roof = canvasTex(512, 512, shingles([158, 72, 50], '#3a1a12'));
  TEX.shingle = canvasTex(512, 512, shingles([214, 209, 203], '#55504c'));
  // gestrichene Holzfassade (fast weiß, Farbe kommt pro Haus)
  TEX.siding = canvasTex(512, 512, (g, w, h) => {
    const rows = 12, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh, t = 0.95 + R() * 0.08, q = g.createLinearGradient(0, y, 0, y + rh);
      q.addColorStop(0, rgb(150, 144, 134)); q.addColorStop(0.1, rgb(236 * t, 232 * t, 224 * t)); q.addColorStop(0.85, rgb(246 * t, 243 * t, 236 * t)); q.addColorStop(0.94, rgb(255, 253, 248)); q.addColorStop(1, rgb(112, 104, 94));
      g.fillStyle = q; g.fillRect(0, y, w, rh);
      for (let k = 0; k < 9; k++) { g.strokeStyle = rgb(120, 108, 92, 0.05 + R() * 0.12); g.lineWidth = 1; const yy = y + 6 + R() * (rh - 12), x = R() * w; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + 60 + R() * 200, yy + (R() - 0.5) * 3); g.stroke(); }
      const jx = R() * w; g.fillStyle = 'rgba(70,62,52,0.6)'; g.fillRect(jx, y + 2, 2, rh - 4);
      for (let k = 0; k < 2; k++) if (R() < 0.35) { g.fillStyle = rgb(150, 122, 92, 0.55); g.beginPath(); g.ellipse(R() * w, y + rh * 0.8, 3 + R() * 12, 1.5 + R() * 3, 0, 0, 7); g.fill(); }
    }
    const dirt = g.createLinearGradient(0, h, 0, h * 0.72); dirt.addColorStop(0, 'rgba(84,72,50,0.34)'); dirt.addColorStop(1, 'rgba(84,72,50,0)'); g.fillStyle = dirt; g.fillRect(0, 0, w, h);
    const tr = (x) => { g.fillStyle = 'rgba(50,44,36,0.45)'; g.fillRect(x - 2, 0, 18, h); g.fillStyle = '#f6f3ec'; g.fillRect(x, 0, 14, h); }; tr(0); tr(w - 14);
    weather(g, w, h, 0.04, 0.13);
  });
  TEX.awning = canvasTex(256, 128, (g, w, h) => {
    for (let i = 0; i < 8; i++) { const x = (i * w) / 8, q = g.createLinearGradient(x, 0, x + w / 8, 0), a = i % 2 ? [255, 250, 240] : [170, 168, 164]; q.addColorStop(0, rgb(a[0] * 0.85, a[1] * 0.85, a[2] * 0.85)); q.addColorStop(0.5, rgb(...a)); q.addColorStop(1, rgb(a[0] * 0.85, a[1] * 0.85, a[2] * 0.85)); g.fillStyle = q; g.fillRect(x, 0, w / 8, h); }
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, h - 14, w, 14);
  });
  // ---------- Pflanzen ----------
  TEX.bark = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#54402e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const x = R() * w, y = R() * h, l = 24 + R() * 80, t = 0.7 + R() * 0.75, W = 3 + R() * 7; g.lineCap = 'round';
      for (const ox of [0, -w, w]) for (const oy of [0, -h, h]) { g.strokeStyle = rgb(38, 27, 18, 0.7); g.lineWidth = W + 3; g.beginPath(); g.moveTo(x + ox + 1, y + oy); g.lineTo(x + ox + 1, y + oy + l); g.stroke(); g.strokeStyle = rgb(128 * t, 98 * t, 70 * t); g.lineWidth = W; g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox, y + oy + l); g.stroke(); } }
    weather(g, w, h, 0.12, 0.2);
  });
  const leaf = (g, x, y, a, l, w, v) => { g.save(); g.translate(x, y); g.rotate(a); const q = g.createLinearGradient(0, -w, 0, w); q.addColorStop(0, rgb(v * 0.98, v, v * 0.62)); q.addColorStop(0.5, rgb(v * 0.84, v * 0.9, v * 0.52)); q.addColorStop(0.52, rgb(v * 0.66, v * 0.74, v * 0.42)); q.addColorStop(1, rgb(v * 0.78, v * 0.85, v * 0.5)); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill(); g.restore(); };
  TEX.leaves = leafTex(256, (g, S) => {
    for (let i = 0; i < 420; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * S * 0.42, k = i / 420; leaf(g, S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, a + (R() - 0.5) * 2.2, 13 + R() * 9, 5 + R() * 3, 120 + k * 110 + R() * 25); }
  });
  TEX.needles = leafTex(256, (g, S) => { // Ast nach rechts, Nadeln seitlich
    g.lineCap = 'round';
    const branch = (x0, y0, a, len, n, w) => {
      for (let i = 0; i < n; i++) { const k = i / n, x = x0 + Math.cos(a) * len * k, y = y0 + Math.sin(a) * len * k, l = w * (1.05 - k * 0.7) * (0.75 + R() * 0.4), v = 110 + R() * 120, s = i % 2 ? 1 : -1, an = a + s * (0.75 + R() * 0.35);
        g.strokeStyle = rgb(v * 0.78, v * 0.95, v * 0.72); g.lineWidth = 3.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke(); }
    };
    for (let i = 0; i < 9; i++) { const k = i / 9, s = i % 2 ? 1 : -1; branch(6 + k * S * 0.72, S / 2, s * (0.62 - k * 0.1), S * 0.48 * (1 - k * 0.62), 46, 21); }
    branch(2, S / 2, 0, S * 0.94, 110, 26);
  });

  for (const [n, s] of [['wood', 3.2], ['stone', 3.4], ['metal', 2.4], ['roof', 3], ['shingle', 2.6], ['siding', 2.6], ['bark', 2.6]]) TEX[n + 'N'] = normalFrom(TEX[n], s);
  return TEX;
}
