// Matilda Draws — effetti e stili per il disegno (lavorano su un canvas e ne restituiscono uno nuovo)
(function () {
  'use strict';
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const cx = c => c.getContext('2d', { willReadFrequently: true });
  function filtered(src, filter) {
    const o = mk(src.width, src.height), x = cx(o);
    x.filter = filter; x.drawImage(src, 0, 0); x.filter = 'none';
    return o;
  }
  function pixels(src, fn) {
    const o = mk(src.width, src.height), x = cx(o); x.drawImage(src, 0, 0);
    const id = x.getImageData(0, 0, o.width, o.height); fn(id.data, o.width, o.height); x.putImageData(id, 0, 0);
    return o;
  }
  const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  // luminanza "su carta bianca": i pixel trasparenti contano come bianco
  function grayOnWhite(d, n) {
    const g = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = d[i * 4 + 3] / 255; g[i] = lum(d, i * 4) * a + 255 * (1 - a); }
    return g;
  }
  function sobel(g, w, h) {
    const o = new Float32Array(w * h); let mx = 1;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = -g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1] + g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1];
      const gy = -g[i - w - 1] - 2 * g[i - w] - g[i - w + 1] + g[i + w - 1] + 2 * g[i + w] + g[i + w + 1];
      const v = Math.hypot(gx, gy); o[i] = v; if (v > mx) mx = v;
    }
    return { e: o, mx };
  }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const FX = [
    { id: 'bn', name: '⚫ Bianco e nero', fn: s => filtered(s, 'grayscale(1) contrast(1.05)') },
    { id: 'sepia', name: '🟤 Seppia antica', fn: s => filtered(s, 'sepia(1) contrast(1.05)') },
    { id: 'vivid', name: '🌈 Colori vivaci', fn: s => filtered(s, 'saturate(1.9) contrast(1.15)') },
    { id: 'invert', name: '🔄 Negativo', fn: s => pixels(s, d => { for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; } }) },
    {
      id: 'water', name: '💧 Acquerello', fn: s => {
        const b = filtered(s, 'blur(2.5px) saturate(1.15)');
        const w = s.width, h = s.height;
        return pixels(b, (d) => {
          const n = w * h, g = new Float32Array(n);
          for (let i = 0; i < n; i++) g[i] = d[i * 4 + 3];
          seed = 11;
          for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
            const i = y * w + x, k = i * 4;
            // bordi della macchia più scuri (pigmento che si accumula)
            const edge = Math.abs(g[i - 1] - g[i + 1]) + Math.abs(g[i - w] - g[i + w]);
            const dark = 1 - Math.min(0.35, edge / 510 * 0.9);
            for (let c = 0; c < 3; c++) { const q = Math.round(d[k + c] / 36) * 36; d[k + c] = Math.min(255, q * dark + 12); }
            // grana della carta
            const grain = 0.82 + 0.18 * rnd();
            d[k + 3] = d[k + 3] * grain;
          }
        });
      }
    },
    {
      id: 'sketch', name: '✏️ Schizzo a matita', fn: s => pixels(s, (d, w, h) => {
        const g = grayOnWhite(d, w * h), { e, mx } = sobel(g, w, h); seed = 5;
        for (let i = 0; i < w * h; i++) {
          const v = Math.min(1, Math.pow(e[i] / mx, 0.6) * 1.6), shade = (255 - g[i]) / 255 * 0.35;
          const a = Math.min(1, v + shade) * (0.75 + 0.25 * rnd());
          d[i * 4] = d[i * 4 + 1] = 45; d[i * 4 + 2] = 55; d[i * 4 + 3] = a * 255;
        }
      })
    },
    {
      id: 'charcoal', name: '🖤 Carboncino', fn: s => pixels(filtered(s, 'blur(1px)'), (d, w, h) => {
        const g = grayOnWhite(d, w * h); seed = 3;
        for (let i = 0; i < w * h; i++) {
          let dark = Math.pow((255 - g[i]) / 255, 0.8) * 1.25;
          dark *= 0.65 + 0.35 * rnd();
          d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 22; d[i * 4 + 3] = Math.min(255, dark * 255);
        }
      })
    },
    {
      id: 'comic', name: '💥 Fumetto / Manga', fn: s => {
        const b = filtered(s, 'blur(1.2px) saturate(1.4)');
        return pixels(b, (d, w, h) => {
          const g = grayOnWhite(d, w * h), { e, mx } = sobel(g, w, h);
          const line = new Uint8Array(w * h);
          for (let i = 0; i < w * h; i++) if (e[i] / mx > 0.22) line[i] = 1;
          for (let i = 0; i < w * h; i++) {
            const k = i * 4;
            for (let c = 0; c < 3; c++) d[k + c] = Math.min(255, Math.round(d[k + c] / 64) * 64 + 24);
            if (d[k + 3] > 30) d[k + 3] = 255;
            const ln = line[i] || line[i - 1] || line[i + 1] || line[i - w] || line[i + w];
            if (ln) { d[k] = d[k + 1] = d[k + 2] = 15; d[k + 3] = 255; }
          }
        });
      }
    },
    {
      id: 'pop', name: '🎯 Pop art', fn: s => pixels(filtered(s, 'saturate(2.4) contrast(1.4)'), d => {
        const pal = [[255, 230, 0], [255, 40, 120], [0, 170, 255], [20, 20, 30], [255, 120, 0], [255, 255, 255]];
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 20) continue;
          let best = 0, bd = 1e9;
          for (let p = 0; p < pal.length; p++) { const q = pal[p], dd = (q[0] - d[i]) ** 2 + (q[1] - d[i + 1]) ** 2 + (q[2] - d[i + 2]) ** 2; if (dd < bd) { bd = dd; best = p; } }
          d[i] = pal[best][0]; d[i + 1] = pal[best][1]; d[i + 2] = pal[best][2]; d[i + 3] = 255;
        }
      })
    },
    {
      id: 'halftone', name: '🔵 Mezzitoni', fn: s => {
        const w = s.width, h = s.height, o = mk(w, h), x = cx(o);
        const src = cx(s).getImageData(0, 0, w, h).data, cell = Math.max(6, Math.round(Math.min(w, h) / 140));
        for (let y = 0; y < h; y += cell) for (let xx = 0; xx < w; xx += cell) {
          let r = 0, g = 0, b = 0, a = 0, n = 0;
          for (let yy = y; yy < Math.min(h, y + cell); yy += 2) for (let x2 = xx; x2 < Math.min(w, xx + cell); x2 += 2) { const k = (yy * w + x2) * 4; r += src[k]; g += src[k + 1]; b += src[k + 2]; a += src[k + 3]; n++; }
          if (!n || a / n < 8) continue;
          r /= n; g /= n; b /= n; a /= n;
          const dark = 1 - (0.299 * r + 0.587 * g + 0.114 * b) / 255 * (a / 255) - (1 - a / 255);
          const rad = cell * 0.62 * Math.sqrt(Math.max(0.04, dark + (a / 255) * 0.25));
          x.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
          x.beginPath(); x.arc(xx + cell / 2, y + cell / 2, rad, 0, Math.PI * 2); x.fill();
        }
        return o;
      }
    },
    {
      id: 'neon', name: '✨ Neon (fondo scuro)', fn: s => {
        const w = s.width, h = s.height;
        const lines = pixels(s, (d) => {
          const g = grayOnWhite(d, w * h), { e, mx } = sobel(g, w, h);
          for (let i = 0; i < w * h; i++) {
            const k = i * 4, v = Math.min(1, e[i] / mx * 2.4);
            const r = d[k], gg = d[k + 1], b = d[k + 2], m = Math.max(r, gg, b, 1);
            const sat = m < 90 ? [80, 230, 255] : [r / m * 255, gg / m * 255, b / m * 255];
            d[k] = sat[0]; d[k + 1] = sat[1]; d[k + 2] = sat[2]; d[k + 3] = v * 255;
          }
        });
        const o = mk(w, h), x = cx(o);
        x.fillStyle = '#0b0b18'; x.fillRect(0, 0, w, h);
        x.globalCompositeOperation = 'lighter';
        x.filter = 'blur(9px)'; x.drawImage(lines, 0, 0); x.drawImage(lines, 0, 0);
        x.filter = 'blur(2px)'; x.drawImage(lines, 0, 0);
        x.filter = 'none'; x.drawImage(lines, 0, 0);
        return o;
      }
    },
    {
      id: 'emboss', name: '🪨 Rilievo', fn: s => pixels(s, (d, w, h) => {
        const g = grayOnWhite(d, w * h), a0 = new Uint8ClampedArray(w * h);
        for (let i = 0; i < w * h; i++) a0[i] = d[i * 4 + 3];
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
          const i = y * w + x, v = 128 + (g[i - w - 1] - g[i + w + 1]) * 1.2;
          const k = i * 4; d[k] = d[k + 1] = d[k + 2] = v;
          d[k + 3] = Math.max(a0[i], a0[i - w - 1], a0[i + w + 1]);
        }
      })
    },
    {
      id: 'thick', name: '🖋 Ripassa contorni', fn: s => {
        const o = mk(s.width, s.height), x = cx(o), r = Math.max(1.5, Math.min(s.width, s.height) / 900);
        for (let a = 0; a < 8; a++) x.drawImage(s, Math.cos(a * Math.PI / 4) * r, Math.sin(a * Math.PI / 4) * r);
        x.drawImage(s, 0, 0);
        return o;
      }
    },
    { id: 'soft', name: '🌫 Sfumato morbido', fn: s => filtered(s, 'blur(3px)') },
    {
      id: 'pixel', name: '👾 Pixel art', fn: s => {
        const w = s.width, h = s.height, k = Math.max(6, Math.round(Math.min(w, h) / 110));
        const sm = mk(Math.ceil(w / k), Math.ceil(h / k)), x1 = cx(sm); x1.imageSmoothingEnabled = true; x1.drawImage(s, 0, 0, sm.width, sm.height);
        const o = mk(w, h), x = cx(o); x.imageSmoothingEnabled = false; x.drawImage(sm, 0, 0, sm.width * k, sm.height * k);
        return o;
      }
    },
    {
      id: 'oldpaper', name: '📜 Pergamena', fn: s => {
        const t = filtered(s, 'sepia(0.85) contrast(1.1)');
        return pixels(t, (d, w, h) => {
          seed = 9; const cxm = w / 2, cym = h / 2, R = Math.hypot(cxm, cym);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const k = (y * w + x) * 4, vig = 1 - 0.35 * Math.pow(Math.hypot(x - cxm, y - cym) / R, 2);
            const n = 0.9 + 0.1 * rnd();
            d[k] *= vig * n; d[k + 1] *= vig * n; d[k + 2] *= vig * n;
          }
        });
      }
    },
  ];
  window.MDEffects = FX;
})();
