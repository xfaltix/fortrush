import * as THREE from 'three';

function canvasTex(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

function noiseFill(g, w, h, base, amt) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h * 0.08; i++) {
    const v = Math.random() * amt;
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${v})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}

export const TEX = {};

export function makeTextures() {
  TEX.wood = canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#a87a4a', 0.08);
    const planks = 5;
    for (let i = 0; i < planks; i++) {
      const x = (i * w) / planks;
      const tone = 150 + Math.random() * 40;
      g.fillStyle = `rgb(${tone + 20},${tone - 25},${tone - 75})`;
      g.fillRect(x + 2, 0, w / planks - 4, h);
      g.strokeStyle = 'rgba(70,40,20,0.35)';
      for (let k = 0; k < 6; k++) {
        g.beginPath();
        const xx = x + 6 + Math.random() * (w / planks - 12);
        g.moveTo(xx, 0); g.bezierCurveTo(xx + 4, h * 0.3, xx - 4, h * 0.6, xx + 2, h); g.stroke();
      }
      g.fillStyle = 'rgba(50,28,12,0.9)';
      g.fillRect(x, 0, 3, h);
      g.fillStyle = '#4a3020';
      g.beginPath(); g.arc(x + w / planks / 2, 18, 3, 0, 7); g.arc(x + w / planks / 2, h - 18, 3, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(60,35,15,0.9)';
    g.fillRect(0, h * 0.48, w, 10);
  });
  TEX.stone = canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#7a5a4a', 0.1);
    const rows = 8, bw = 64;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? bw / 2 : 0;
      for (let x = -bw; x < w + bw; x += bw) {
        const t = 140 + Math.random() * 40;
        g.fillStyle = `rgb(${t + 30},${t - 40},${t - 60})`;
        g.fillRect(x + off + 3, r * (h / rows) + 3, bw - 6, h / rows - 6);
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.fillRect(x + off + 3, r * (h / rows) + 3, bw - 6, 4);
      }
    }
  });
  TEX.metal = canvasTex(256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#9aa4ae'); grad.addColorStop(1, '#6c7680');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(30,35,40,0.7)'; g.lineWidth = 4;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.beginPath(); g.moveTo(w / 2, 6); g.lineTo(w / 2, h - 6); g.moveTo(6, h / 2); g.lineTo(w - 6, h / 2); g.stroke();
    g.fillStyle = '#3a4048';
    for (const [x, y] of [[16, 16], [w - 16, 16], [16, h - 16], [w - 16, h - 16], [w / 2, 16], [w / 2, h - 16], [16, h / 2], [w - 16, h / 2]]) {
      g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    }
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = `rgba(255,255,255,${Math.random() * 0.1})`;
      g.beginPath(); const y = Math.random() * h; g.moveTo(0, y); g.lineTo(w, y + Math.random() * 6); g.stroke();
    }
  });
  TEX.roof = canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#8a3a2a', 0.1);
    for (let r = 0; r < 10; r++) for (let x = 0; x < 10; x++) {
      g.fillStyle = `rgba(0,0,0,${0.1 + Math.random() * 0.15})`;
      g.fillRect(x * 26 + (r % 2) * 13, r * 26 + 20, 24, 5);
    }
  });
  // painted lap siding (near white, tinted per house via instance colour)
  TEX.siding = canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#f4f1ea', 0.05);
    const rows = 10;
    for (let r = 0; r < rows; r++) {
      const y = (r * h) / rows;
      const grd = g.createLinearGradient(0, y, 0, y + h / rows);
      grd.addColorStop(0, 'rgba(255,255,255,0.35)'); grd.addColorStop(0.8, 'rgba(0,0,0,0.0)'); grd.addColorStop(1, 'rgba(0,0,0,0.28)');
      g.fillStyle = grd; g.fillRect(0, y, w, h / rows);
      g.fillStyle = 'rgba(60,50,40,0.35)'; g.fillRect(0, y + h / rows - 2, w, 2);
    }
    // corner trim
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(0, 0, 7, h); g.fillRect(w - 7, 0, 7, h);
  });
  // light shingles, tinted per roof
  TEX.shingle = canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#d8d2cc', 0.08);
    for (let r = 0; r < 8; r++) for (let x = -1; x < 9; x++) {
      const t = 200 + Math.random() * 40;
      g.fillStyle = `rgb(${t},${t - 4},${t - 8})`;
      g.fillRect(x * 32 + (r % 2) * 16 + 1, r * 32 + 1, 30, 30);
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x * 32 + (r % 2) * 16, r * 32 + 27, 32, 5);
    }
  });
  // awning stripes
  TEX.awning = canvasTex(128, 64, (g, w, h) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#b8b8b8'; g.fillRect((i * w) / 8, 0, w / 8, h); }
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, h - 8, w, 8);
  });
  TEX.ground = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 200 + Math.random() * 55;
      g.fillStyle = `rgba(${v},${v},${v},0.5)`;
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
  }, 120);
  return TEX;
}
