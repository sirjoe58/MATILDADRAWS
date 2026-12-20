// Matilda Draws — scheda "Disegna": tela con livelli, strumenti, riferimento sotto, effetti, salva e stampa
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const M = window.__matilda;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const ctxOf = c => c.getContext('2d', { willReadFrequently: true });
  const dc = $('drawCanvas'), dx = dc.getContext('2d'), stage = $('drawStage');

  const D = {
    W: 1240, H: 1754, layers: [], active: 0, paper: '#ffffff',
    view: { s: 0.4, x: 0, y: 0 }, ref: null,
    tool: 'pen', color: '#25232b', size: 6, op: 1, stab: 0.3,
    undo: [], redo: [], stroking: null, hover: null, dirty: false, workId: null, name: 'Disegno',
  };
  let temp, tctx, backup, bctx;
  const dpr = () => window.devicePixelRatio || 1;

  // finestra per scrivere un testo (window.prompt non funziona nell'app Windows)
  function ask(title, def, multi) {
    return new Promise(ok => {
      const bg = document.createElement('div'); bg.className = 'modal';
      bg.innerHTML = `<div class="mbox"><h3></h3>${multi ? '<textarea rows="3"></textarea>' : '<input type="text">'}<div class="row" style="justify-content:flex-end"><button class="btn ghost" data-a="0">Annulla</button><button class="btn big" data-a="1">OK</button></div></div>`;
      bg.querySelector('h3').textContent = title;
      const inp = bg.querySelector('input,textarea'); inp.value = def || '';
      const done = v => { bg.remove(); ok(v); };
      bg.onclick = e => { if (e.target.dataset.a === '1') done(inp.value); else if (e.target.dataset.a === '0' || e.target === bg) done(null); };
      inp.onkeydown = e => { if (e.key === 'Enter' && !multi) done(inp.value); if (e.key === 'Escape') done(null); };
      document.body.appendChild(bg); setTimeout(() => { inp.focus(); inp.select(); }, 30);
    });
  }

  // ---------------- documento e livelli ----------------
  function newLayer(name) { const c = mk(D.W, D.H); return { c, x: ctxOf(c), name, vis: true, op: 1 }; }
  function newDoc(W, H) {
    D.W = W; D.H = H; D.layers = [newLayer('Livello 1')]; D.active = 0;
    D.undo = []; D.redo = []; D.dirty = false; D.workId = null; D.name = 'Disegno';
    temp = mk(W, H); tctx = ctxOf(temp); backup = mk(W, H); bctx = ctxOf(backup);
    if (D.ref) fitRef();
    fit(); renderLayers(); render();
  }
  const L = () => D.layers[D.active];
  function isEmpty() { return !D.dirty && D.undo.length === 0; }

  // ---------------- vista ----------------
  function resize() {
    const r = stage.getBoundingClientRect(); if (!r.width) return;
    dc.width = Math.round(r.width * dpr()); dc.height = Math.round(r.height * dpr());
    render();
  }
  function fit() {
    if (!dc.width) resize();
    const s = Math.min(dc.width / D.W, dc.height / D.H) * 0.94;
    D.view = { s, x: (dc.width - D.W * s) / 2, y: (dc.height - D.H * s) / 2 };
    zoomTxt(); render();
  }
  function zoomAt(f, sx, sy) {
    const v = D.view, ns = Math.min(8, Math.max(0.05, v.s * f));
    if (sx == null) { sx = dc.width / 2; sy = dc.height / 2; }
    v.x = sx - (sx - v.x) * ns / v.s; v.y = sy - (sy - v.y) * ns / v.s; v.s = ns;
    zoomTxt(); render();
  }
  const zoomTxt = () => { $('dZoomTxt').textContent = Math.round(D.view.s * 100 / dpr()) + '%'; };
  const toDoc = e => { const r = dc.getBoundingClientRect(); const sx = (e.clientX - r.left) * dpr(), sy = (e.clientY - r.top) * dpr(); return { x: (sx - D.view.x) / D.view.s, y: (sy - D.view.y) / D.view.s, sx, sy }; };

  let raf = 0;
  function render() { if (!raf) raf = requestAnimationFrame(draw); }
  function draw() {
    raf = 0;
    const x = dx, v = D.view;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    x.fillStyle = '#cfc9bd'; x.fillRect(0, 0, dc.width, dc.height);
    x.setTransform(v.s, 0, 0, v.s, v.x, v.y);
    x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 18; x.fillStyle = D.paper; x.fillRect(0, 0, D.W, D.H); x.shadowBlur = 0;
    x.save(); x.beginPath(); x.rect(0, 0, D.W, D.H); x.clip();
    if (D.ref && $('refShow').checked) { x.globalAlpha = $('refOp').value / 100; x.drawImage(D.ref.img, D.ref.x, D.ref.y, D.ref.img.width * D.ref.s, D.ref.img.height * D.ref.s); x.globalAlpha = 1; }
    D.layers.forEach((l, i) => {
      if (!l.vis) return;
      x.globalAlpha = l.op; x.drawImage(l.c, 0, 0);
      if (i === D.active && D.stroking && D.stroking.useTemp) { x.globalAlpha = l.op * D.stroking.alpha; x.globalCompositeOperation = D.stroking.comp; x.drawImage(temp, 0, 0); x.globalCompositeOperation = 'source-over'; }
    });
    x.globalAlpha = 1;
    if ($('dGrid').checked) {
      x.strokeStyle = 'rgba(63,109,176,.35)'; x.lineWidth = 1 / v.s;
      const n = 8;
      for (let i = 1; i < n; i++) { x.beginPath(); x.moveTo(D.W * i / n, 0); x.lineTo(D.W * i / n, D.H); x.moveTo(0, D.H * i / n); x.lineTo(D.W, D.H * i / n); x.stroke(); }
    }
    if ($('dSym').checked) { x.setLineDash([10 / v.s, 8 / v.s]); x.strokeStyle = 'rgba(224,69,58,.7)'; x.lineWidth = 1.5 / v.s; x.beginPath(); x.moveTo(D.W / 2, 0); x.lineTo(D.W / 2, D.H); x.stroke(); x.setLineDash([]); }
    x.restore();
    // cursore pennello
    if (D.hover && !['hand', 'moveref', 'fill', 'picker', 'text'].includes(D.tool)) {
      x.setTransform(1, 0, 0, 1, 0, 0);
      const r = Math.max(2, toolWidth(1) / 2 * v.s);
      x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 1; x.beginPath(); x.arc(D.hover.sx, D.hover.sy, r, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.arc(D.hover.sx, D.hover.sy, r + 1, 0, Math.PI * 2); x.stroke();
    }
  }

  // ---------------- riferimento ----------------
  function setRef(canvas) {
    if (!canvas) { D.ref = null; render(); return; }
    if (isEmpty()) {
      // il foglio prende le proporzioni del riferimento
      const k = 1754 / Math.max(canvas.width, canvas.height);
      D.ref = { img: canvas, x: 0, y: 0, s: 1, base: 1 };
      newDoc(Math.round(canvas.width * k), Math.round(canvas.height * k));
    } else { D.ref = { img: canvas, x: 0, y: 0, s: 1, base: 1 }; fitRef(); }
    $('refShow').checked = true; $('refScale').value = 100; render();
  }
  function fitRef() {
    const r = D.ref; r.base = Math.min(D.W / r.img.width, D.H / r.img.height);
    r.s = r.base * ($('refScale').value / 100);
    r.x = (D.W - r.img.width * r.s) / 2; r.y = (D.H - r.img.height * r.s) / 2;
  }
  function lessonCanvas(mode) {
    const LL = M.L; if (!LL.base) { M.toast('Prima apri una lezione nella scheda Loomis (foto o modello).'); return null; }
    const lc = $('loomisCanvas'), c = mk(lc.width || 900, lc.height || 900), x = c.getContext('2d');
    if (mode === 'photo') { if (!LL.img) { M.toast('Questa lezione non ha una foto: uso la guida.'); mode = 'guide'; } else { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); M.paintLesson(x, c.width, c.height, 0); return c; } }
    if (mode === 'onlyguide') { M.paintLesson(x, c.width, c.height, LL.step, { photo: false, bg: false }); return c; }
    M.paintLesson(x, c.width, c.height, LL.step);
    return c;
  }
  function useLessonRef(mode) { const c = lessonCanvas(mode); if (c) { setRef(c); M.toast('Riferimento pronto: disegna sopra! Non verrà salvato né stampato.'); } }
  $('refLesson').onclick = () => useLessonRef('photo');
  $('refGuide').onclick = () => useLessonRef('guide');
  $('refOnlyGuide').onclick = () => useLessonRef('onlyguide');
  $('refNone').onclick = () => setRef(null);
  $('refFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; setRef(M.downscale(await M.loadImage(await M.fileToDataURL(f)), 2000)); };
  $('refShow').onchange = render; $('refOp').oninput = render;
  $('refScale').oninput = () => { if (!D.ref) return; const r = D.ref, cxr = r.x + r.img.width * r.s / 2, cyr = r.y + r.img.height * r.s / 2; r.s = r.base * $('refScale').value / 100; r.x = cxr - r.img.width * r.s / 2; r.y = cyr - r.img.height * r.s / 2; render(); };

  // ---------------- strumenti ----------------
  const SPRITES = {};
  function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function sprite(kind, color, size) {
    const key = kind + color + Math.round(size); if (SPRITES[key]) return SPRITES[key];
    const s = Math.max(2, Math.ceil(size)), c = mk(s * 2, s * 2), x = c.getContext('2d'), [r, g, b] = hexRgb(color);
    if (kind === 'soft') {
      const gr = x.createRadialGradient(s, s, 0, s, s, s);
      gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(0.5, `rgba(${r},${g},${b},.5)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
      x.fillStyle = gr; x.fillRect(0, 0, s * 2, s * 2);
    } else { // carboncino: puntini irregolari
      const n = Math.max(30, s * s * 0.9);
      x.fillStyle = `rgb(${r},${g},${b})`;
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * s * 0.95; x.globalAlpha = 0.25 + Math.random() * 0.6; x.fillRect(s + Math.cos(a) * d, s + Math.sin(a) * d, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6); }
    }
    const keys = Object.keys(SPRITES); if (keys.length > 40) delete SPRITES[keys[0]];
    return (SPRITES[key] = c);
  }
  let grain;
  function grainPattern(x) {
    if (!grain) { grain = mk(96, 96); const g = grain.getContext('2d'), id = g.createImageData(96, 96); for (let i = 0; i < id.data.length; i += 4) { id.data[i + 3] = Math.random() < 0.5 ? Math.random() * 200 : 0; } g.putImageData(id, 0, 0); }
    return x.createPattern(grain, 'repeat');
  }
  function toolWidth(p) {
    const s = D.size, pr = $('dPressure').checked ? p : 1;
    switch (D.tool) {
      case 'pencil': return Math.max(0.8, s * 0.5 * (0.35 + 0.65 * pr));
      case 'pen': return Math.max(0.8, s * (0.25 + 0.75 * pr));
      case 'marker': return s * 1.6;
      case 'brush': case 'softeraser': return s * 2 * (0.5 + 0.5 * pr);
      case 'charcoal': return s * 1.4 * (0.6 + 0.4 * pr);
      case 'air': return s * 3;
      case 'eraser': return s * 1.5;
      default: return s;
    }
  }
  function sym(fn) { fn(x => x); if ($('dSym').checked) fn(x => D.W - x); }

  function startStroke(p, e) {
    const t = D.tool, lay = L();
    if (!lay.vis) { M.toast('Il livello attivo è nascosto: rendilo visibile con 👁'); return; }
    bctx.clearRect(0, 0, D.W, D.H); bctx.drawImage(lay.c, 0, 0);
    tctx.clearRect(0, 0, D.W, D.H);
    const erase = t === 'eraser' || t === 'softeraser';
    const S = D.stroking = {
      tool: t, p0: p, last: p, sm: { x: p.x, y: p.y }, pres: e.pressure || 0.5, erase,
      useTemp: !erase, ctx: erase ? lay.x : tctx, minx: p.x, miny: p.y, maxx: p.x, maxy: p.y,
      alpha: t === 'marker' ? D.op * 0.55 : t === 'pencil' ? D.op * 0.92 : D.op,
      comp: t === 'marker' ? 'multiply' : 'source-over', dist: 0,
    };
    if (erase) { lay.x.save(); lay.x.globalCompositeOperation = 'destination-out'; lay.x.globalAlpha = D.op; }
    if (['line', 'rect', 'ellipse'].includes(t)) return;
    paint(S, p, p, pressureOf(e));
    render();
  }
  const pressureOf = e => e.pointerType === 'mouse' ? 1 : (e.pointerType === 'pen' || (e.pressure > 0 && e.pressure !== 0.5)) ? Math.max(0.05, e.pressure) : 0.6;
  function grow(S, x, y, r) {
    for (const xx of [x, D.W - x]) { S.minx = Math.min(S.minx, xx - r); S.maxx = Math.max(S.maxx, xx + r); }
    S.miny = Math.min(S.miny, y - r); S.maxy = Math.max(S.maxy, y + r);
  }
  function paint(S, a, b, pr) {
    const t = S.tool, x = S.ctx, w = toolWidth(pr), col = D.color;
    grow(S, b.x, b.y, w * 2 + 4);
    if (t === 'pen' || t === 'pencil' || t === 'marker' || t === 'eraser') {
      x.lineCap = t === 'marker' ? 'square' : 'round'; x.lineJoin = 'round'; x.lineWidth = w; x.strokeStyle = S.erase ? '#000' : col;
      sym(m => { x.beginPath(); x.moveTo(m(a.x), a.y); x.lineTo(m(b.x), b.y); x.stroke(); });
      return;
    }
    // pennelli a "timbri"
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (t === 'air') {
      const n = Math.max(4, Math.round(w * 0.6 * (0.4 + pr)));
      x.fillStyle = col;
      sym(m => { for (let i = 0; i < n; i++) { const an = Math.random() * 6.283, d = Math.sqrt(Math.random()) * w / 2; x.globalAlpha = 0.35; x.fillRect(m(b.x + Math.cos(an) * d), b.y + Math.sin(an) * d, 1.3, 1.3); } x.globalAlpha = 1; });
      return;
    }
    const spr = sprite(t === 'charcoal' ? 'grain' : 'soft', S.erase ? '#000000' : col, w / 2);
    const step = Math.max(1, w * (t === 'charcoal' ? 0.25 : 0.12));
    const n = Math.max(1, Math.floor((S.dist + len) / step) - Math.floor(S.dist / step));
    const baseA = t === 'brush' ? 0.18 + 0.25 * pr : t === 'softeraser' ? 0.2 : 0.55;
    sym(m => {
      for (let i = 1; i <= n; i++) {
        const f = len ? i / n : 1, px = a.x + (b.x - a.x) * f, py = a.y + (b.y - a.y) * f;
        x.globalAlpha = (S.erase ? D.op : 1) * baseA;
        if (t === 'charcoal') { x.save(); x.translate(m(px), py); x.rotate(Math.random() * 6.283); x.drawImage(spr, -spr.width / 2, -spr.height / 2); x.restore(); }
        else x.drawImage(spr, m(px) - spr.width / 2, py - spr.height / 2);
      }
    });
    x.globalAlpha = S.erase ? D.op : 1;
    S.dist += len;
  }
  function moveStroke(p, e) {
    const S = D.stroking; if (!S) return;
    if (['line', 'rect', 'ellipse'].includes(S.tool)) { previewShape(S, p, e.shiftKey); render(); return; }
    S.raw = p; S.rawPr = pressureOf(e);
    const k = 1 - D.stab;
    const sm = { x: S.sm.x + (p.x - S.sm.x) * k, y: S.sm.y + (p.y - S.sm.y) * k };
    if (Math.hypot(sm.x - S.last.x, sm.y - S.last.y) < 0.4) return;
    paint(S, S.last, sm, pressureOf(e));
    S.last = sm; S.sm = sm; render();
  }
  function previewShape(S, p, shift) {
    const x = tctx, a = S.p0; let b = { x: p.x, y: p.y };
    if (shift && S.tool !== 'line') { const d = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)); b = { x: a.x + Math.sign(b.x - a.x) * d, y: a.y + Math.sign(b.y - a.y) * d }; }
    S.end = b;
    x.clearRect(0, 0, D.W, D.H);
    x.lineWidth = D.size; x.strokeStyle = x.fillStyle = D.color; x.lineCap = 'round'; x.lineJoin = 'round';
    const fill = $('dShapeFill').checked && S.tool !== 'line';
    sym(m => {
      x.beginPath();
      if (S.tool === 'line') { x.moveTo(m(a.x), a.y); x.lineTo(m(b.x), b.y); }
      else if (S.tool === 'rect') { const x0 = Math.min(m(a.x), m(b.x)); x.rect(x0, Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y)); }
      else x.ellipse((m(a.x) + m(b.x)) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
      fill ? x.fill() : x.stroke();
    });
    S.minx = Math.min(a.x, b.x, D.W - a.x, D.W - b.x) - D.size; S.maxx = Math.max(a.x, b.x, D.W - a.x, D.W - b.x) + D.size;
    S.miny = Math.min(a.y, b.y) - D.size; S.maxy = Math.max(a.y, b.y) + D.size;
  }
  function endStroke(cancel) {
    const S = D.stroking; if (!S) return;
    const lay = L();
    // lo stabilizzatore resta un po' indietro: completa il tratto fino all'ultimo punto
    if (!cancel && S.raw && !['line', 'rect', 'ellipse'].includes(S.tool) && Math.hypot(S.raw.x - S.last.x, S.raw.y - S.last.y) > 0.4) paint(S, S.last, S.raw, S.rawPr);
    if (S.erase) lay.x.restore();
    if (cancel) { lay.x.save(); lay.x.globalCompositeOperation = 'copy'; lay.x.drawImage(backup, 0, 0); lay.x.restore(); D.stroking = null; render(); return; }
    if (S.useTemp) {
      if (S.tool === 'pencil' || S.tool === 'charcoal') { tctx.save(); tctx.globalCompositeOperation = 'destination-out'; tctx.fillStyle = grainPattern(tctx); tctx.globalAlpha = S.tool === 'pencil' ? 0.45 : 0.6; tctx.fillRect(0, 0, D.W, D.H); tctx.restore(); }
      lay.x.save(); lay.x.globalAlpha = S.alpha; lay.x.globalCompositeOperation = S.comp; lay.x.drawImage(temp, 0, 0); lay.x.restore();
    }
    pushRect(lay, S.minx, S.miny, S.maxx, S.maxy);
    D.stroking = null; render(); thumbs();
  }

  // ---------------- annulla / ripeti ----------------
  function pushRect(lay, x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(D.W, Math.ceil(x1)); y1 = Math.min(D.H, Math.ceil(y1));
    if (x1 <= x0 || y1 <= y0) return;
    D.undo.push({ t: 'rect', lay, x: x0, y: y0, img: bctx.getImageData(x0, y0, x1 - x0, y1 - y0) });
    afterPush();
  }
  function snapshotAll() { return { t: 'all', layers: D.layers.map(l => { const c = mk(D.W, D.H); c.getContext('2d').drawImage(l.c, 0, 0); return { c, name: l.name, vis: l.vis, op: l.op }; }), active: D.active }; }
  function pushAll() { D.undo.push(snapshotAll()); afterPush(); }
  function afterPush() {
    D.redo = []; D.dirty = true;
    if (D.undo.length > 40) D.undo.shift();
    let full = D.undo.filter(u => u.t === 'all').length;
    while (full > 8) { const i = D.undo.findIndex(u => u.t === 'all'); D.undo.splice(i, 1); full--; }
    undoBtns();
  }
  function restoreAll(s) {
    D.layers = s.layers.map(l => { const c = mk(D.W, D.H), x = ctxOf(c); x.drawImage(l.c, 0, 0); return { c, x, name: l.name, vis: l.vis, op: l.op }; });
    D.active = Math.min(s.active, D.layers.length - 1);
  }
  function swap(from, to) {
    const u = from.pop(); if (!u) return;
    if (u.t === 'rect') {
      if (!D.layers.includes(u.lay)) { swap(from, to); return; }
      const now = u.lay.x.getImageData(u.x, u.y, u.img.width, u.img.height);
      u.lay.x.putImageData(u.img, u.x, u.y);
      to.push({ t: 'rect', lay: u.lay, x: u.x, y: u.y, img: now });
    } else { to.push(snapshotAll()); restoreAll(u); }
    renderLayers(); render(); undoBtns(); D.dirty = true;
  }
  const undoBtns = () => { $('dUndo').disabled = !D.undo.length; $('dRedo').disabled = !D.redo.length; };
  $('dUndo').onclick = () => swap(D.undo, D.redo);
  $('dRedo').onclick = () => swap(D.redo, D.undo);

  // ---------------- secchiello, contagocce, testo ----------------
  function flatten(withPaper, withRef) {
    const c = mk(D.W, D.H), x = c.getContext('2d');
    if (withPaper) { x.fillStyle = D.paper; x.fillRect(0, 0, D.W, D.H); }
    if (withRef && D.ref) { x.globalAlpha = $('refOp').value / 100; x.drawImage(D.ref.img, D.ref.x, D.ref.y, D.ref.img.width * D.ref.s, D.ref.img.height * D.ref.s); }
    D.layers.forEach(l => { if (l.vis) { x.globalAlpha = l.op; x.drawImage(l.c, 0, 0); } });
    x.globalAlpha = 1; return c;
  }
  function floodFill(p) {
    const W = D.W, H = D.H, px = Math.floor(p.x), py = Math.floor(p.y);
    if (px < 0 || py < 0 || px >= W || py >= H) return;
    const src = new Uint32Array(ctxOf(flatten(false, false)).getImageData(0, 0, W, H).data.buffer);
    const target = src[py * W + px], tol = 48;
    const tr = target & 255, tg = target >> 8 & 255, tb = target >> 16 & 255, ta = target >>> 24;
    const same = v => { const a = v >>> 24; if (ta < 20 && a < 20) return true; return Math.abs((v & 255) - tr) + Math.abs((v >> 8 & 255) - tg) + Math.abs((v >> 16 & 255) - tb) + Math.abs(a - ta) * 1.5 <= tol; };
    const mask = new Uint8Array(W * H), stack = [px, py];
    let minx = px, maxx = px, miny = py, maxy = py, count = 0;
    while (stack.length) {
      const y = stack.pop(); let x = stack.pop();
      while (x >= 0 && !mask[y * W + x] && same(src[y * W + x])) x--;
      x++; let up = false, dn = false;
      while (x < W && !mask[y * W + x] && same(src[y * W + x])) {
        mask[y * W + x] = 1; count++;
        if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
        if (y > 0) { const m = !mask[(y - 1) * W + x] && same(src[(y - 1) * W + x]); if (m && !up) { stack.push(x, y - 1); up = true; } else if (!m) up = false; }
        if (y < H - 1) { const m = !mask[(y + 1) * W + x] && same(src[(y + 1) * W + x]); if (m && !dn) { stack.push(x, y + 1); dn = true; } else if (!m) dn = false; }
        x++;
      }
    }
    if (!count) return;
    if (count > W * H * 0.97 && !confirm('Riempio tutto il foglio?')) return;
    const lay = L(); bctx.clearRect(0, 0, W, H); bctx.drawImage(lay.c, 0, 0);
    minx = Math.max(0, minx - 2); miny = Math.max(0, miny - 2); maxx = Math.min(W - 1, maxx + 2); maxy = Math.min(H - 1, maxy + 2);
    const bw = maxx - minx + 1, bh = maxy - miny + 1, id = lay.x.getImageData(minx, miny, bw, bh), d = id.data, [r, g, b] = hexRgb(D.color), A = D.op * 255;
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
      // allarga di 1 pixel per coprire i bordi sfumati delle linee
      const i = y * W + x;
      if (!(mask[i] || mask[i - 1] || mask[i + 1] || mask[i - W] || mask[i + W])) continue;
      const k = ((y - miny) * bw + (x - minx)) * 4, a0 = d[k + 3] / 255, a1 = A / 255, ao = a1 + a0 * (1 - a1);
      d[k] = (r * a1 + d[k] * a0 * (1 - a1)) / ao; d[k + 1] = (g * a1 + d[k + 1] * a0 * (1 - a1)) / ao; d[k + 2] = (b * a1 + d[k + 2] * a0 * (1 - a1)) / ao; d[k + 3] = ao * 255;
    }
    lay.x.putImageData(id, minx, miny);
    pushRect(lay, minx, miny, maxx + 1, maxy + 1); render(); thumbs();
  }
  function pick(p) {
    const x = Math.floor(p.x), y = Math.floor(p.y); if (x < 0 || y < 0 || x >= D.W || y >= D.H) return;
    let d = ctxOf(flatten(false, false)).getImageData(x, y, 1, 1).data;
    if (d[3] < 10 && D.ref) d = ctxOf(flatten(false, true)).getImageData(x, y, 1, 1).data;
    if (d[3] < 10) { setColor(D.paper); return; }
    setColor('#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join(''));
    M.toast('Colore preso');
  }
  async function addText(p) {
    const t = await ask('Scrivi il testo (la grandezza dipende da "Dimensione")', '', true); if (!t) return;
    const lay = L(); bctx.clearRect(0, 0, D.W, D.H); bctx.drawImage(lay.c, 0, 0);
    const fs = Math.max(12, D.size * 4);
    lay.x.save(); lay.x.globalAlpha = D.op; lay.x.fillStyle = D.color; lay.x.font = `600 ${fs}px "Segoe UI", system-ui, sans-serif`; lay.x.textBaseline = 'top';
    const lines = t.split('\n'); lines.forEach((ln, i) => lay.x.fillText(ln, p.x, p.y + i * fs * 1.2));
    const wmax = Math.max(...lines.map(l => lay.x.measureText(l).width)); lay.x.restore();
    pushRect(lay, p.x - 2, p.y - 2, p.x + wmax + 4, p.y + fs * 1.2 * lines.length + 4); render(); thumbs();
  }

  // ---------------- input ----------------
  const ptrs = new Map(); let gesture = null, spaceDown = false, refDrag = null;
  function gsnap() {
    const a = [...ptrs.values()];
    const cx = (a[0].sx + a[1].sx) / 2, cy = (a[0].sy + a[1].sy) / 2, d = Math.hypot(a[1].sx - a[0].sx, a[1].sy - a[0].sy);
    return { cx, cy, d, v: { ...D.view } };
  }
  dc.addEventListener('pointerdown', e => {
    dc.setPointerCapture(e.pointerId);
    const p = toDoc(e); ptrs.set(e.pointerId, { sx: p.sx, sy: p.sy, type: e.pointerType });
    if (ptrs.size === 2) { if (D.stroking) endStroke(true); refDrag = null; gesture = { kind: 'pinch', ...gsnap() }; return; }
    if (ptrs.size > 2) return;
    const touchNoDraw = e.pointerType === 'touch' && !$('dFinger').checked;
    if (e.button === 1 || e.button === 2 || spaceDown || D.tool === 'hand' || touchNoDraw) { gesture = { kind: 'pan', sx: p.sx, sy: p.sy, v: { ...D.view } }; return; }
    if (D.tool === 'moveref') { if (D.ref) refDrag = { x: p.x, y: p.y, rx: D.ref.x, ry: D.ref.y }; return; }
    if (D.tool === 'fill') { floodFill(p); return; }
    if (D.tool === 'picker') { pick(p); return; }
    if (D.tool === 'text') { addText(p); return; }
    startStroke(p, e);
  });
  dc.addEventListener('pointermove', e => {
    const p = toDoc(e);
    D.hover = (e.pointerType === 'mouse' || e.pointerType === 'pen') ? p : null;
    if (!ptrs.has(e.pointerId)) { if (D.hover) render(); return; }
    ptrs.set(e.pointerId, { sx: p.sx, sy: p.sy, type: e.pointerType });
    if (gesture && gesture.kind === 'pinch' && ptrs.size === 2) {
      const s = gsnap(), k = s.d / gesture.d, ns = Math.min(8, Math.max(0.05, gesture.v.s * k));
      D.view.s = ns; D.view.x = s.cx - (gesture.cx - gesture.v.x) * ns / gesture.v.s; D.view.y = s.cy - (gesture.cy - gesture.v.y) * ns / gesture.v.s;
      zoomTxt(); render(); return;
    }
    if (gesture && gesture.kind === 'pan') { D.view.x = gesture.v.x + p.sx - gesture.sx; D.view.y = gesture.v.y + p.sy - gesture.sy; render(); return; }
    if (refDrag) { D.ref.x = refDrag.rx + p.x - refDrag.x; D.ref.y = refDrag.ry + p.y - refDrag.y; render(); return; }
    if (D.stroking) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of (evs.length ? evs : [e])) moveStroke(toDoc(ev), ev);
    }
  });
  const up = e => {
    ptrs.delete(e.pointerId);
    if (gesture) { if (ptrs.size === 0) gesture = null; else if (gesture.kind === 'pinch') gesture = null; return; }
    refDrag = null;
    if (D.stroking && ptrs.size === 0) endStroke(false);
  };
  dc.addEventListener('pointerup', up); dc.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); if (D.stroking) endStroke(true); gesture = null; });
  dc.addEventListener('pointerleave', () => { D.hover = null; render(); });
  dc.addEventListener('contextmenu', e => e.preventDefault());
  dc.addEventListener('wheel', e => {
    e.preventDefault(); const r = dc.getBoundingClientRect();
    if (e.ctrlKey || !e.shiftKey) zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, (e.clientX - r.left) * dpr(), (e.clientY - r.top) * dpr());
    else { D.view.x -= e.deltaY; render(); }
  }, { passive: false });
  window.addEventListener('resize', () => { if ($('tab-draw').classList.contains('on')) resize(); });
  $('dZoomIn').onclick = () => zoomAt(1.25); $('dZoomOut').onclick = () => zoomAt(0.8); $('dFit').onclick = fit;

  const KEYS = { p: 'pencil', n: 'pen', m: 'marker', b: 'brush', c: 'charcoal', a: 'air', e: 'eraser', g: 'fill', l: 'line', r: 'rect', o: 'ellipse', t: 'text', i: 'picker', h: 'hand' };
  document.addEventListener('keydown', e => {
    if (!$('tab-draw').classList.contains('on') || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? swap(D.redo, D.undo) : swap(D.undo, D.redo); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); swap(D.redo, D.undo); return; }
    if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); saveWork(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space') { spaceDown = true; e.preventDefault(); return; }
    if (k === '[') setSize(D.size - Math.max(1, Math.round(D.size * 0.15)));
    else if (k === ']') setSize(D.size + Math.max(1, Math.round(D.size * 0.15)));
    else if (KEYS[k]) setTool(KEYS[k]);
  });
  document.addEventListener('keyup', e => { if (e.code === 'Space') spaceDown = false; });

  // ---------------- pannello ----------------
  const PALETTE = ['#25232b', '#5b5866', '#9a96a3', '#ffffff', '#e0453a', '#f08a24', '#f6c445', '#4caf6a', '#2e8b8b', '#3f6db0',
    '#6b4fbb', '#d46aa8', '#8b5a3c', '#f2c9a0', '#e8a27c', '#c97b5a', '#7a4b33', '#b8d8f0', '#c8e6c0', '#fde2e4'];
  $('swatches').innerHTML = PALETTE.map(c => `<span style="background:${c}" data-c="${c}" title="${c}"></span>`).join('');
  $('swatches').onclick = e => { if (e.target.dataset.c) setColor(e.target.dataset.c); };
  $('recent').onclick = e => { if (e.target.dataset.c) setColor(e.target.dataset.c); };
  const recent = [];
  function setColor(c) {
    D.color = c; $('dColor').value = c; $('dColorTxt').textContent = c;
    const i = recent.indexOf(c); if (i >= 0) recent.splice(i, 1); recent.unshift(c); recent.length = Math.min(recent.length, 6);
    $('recent').innerHTML = recent.map(c => `<span style="background:${c}" data-c="${c}"></span>`).join('');
  }
  $('dColor').oninput = e => setColor(e.target.value);
  function setSize(v) { D.size = Math.max(1, Math.min(200, v)); $('dSize').value = D.size; $('dSizeTxt').textContent = D.size; render(); }
  $('dSize').oninput = e => setSize(+e.target.value);
  $('dOp').oninput = e => { D.op = e.target.value / 100; $('dOpTxt').textContent = e.target.value + '%'; };
  $('dStab').oninput = e => { D.stab = e.target.value / 100; $('dStabTxt').textContent = e.target.value + '%'; };
  ['dSym', 'dGrid'].forEach(id => $(id).onchange = render);
  const TOOL_SIZE = { pencil: 4, pen: 6, marker: 14, brush: 30, charcoal: 16, air: 30, eraser: 24, softeraser: 40, line: 5, rect: 5, ellipse: 5, text: 10 };
  const lastSize = {};
  function setTool(t) {
    lastSize[D.tool] = D.size; D.tool = t;
    document.querySelectorAll('#toolbar [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
    if (TOOL_SIZE[t]) setSize(lastSize[t] || TOOL_SIZE[t]);
    dc.style.cursor = t === 'hand' || t === 'moveref' ? 'grab' : t === 'text' ? 'text' : 'crosshair';
  }
  document.querySelectorAll('#toolbar [data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('dPaper').onchange = e => { D.paper = e.target.value; render(); };

  // livelli
  function renderLayers() {
    const box = $('layers'); box.innerHTML = '';
    for (let i = D.layers.length - 1; i >= 0; i--) {
      const l = D.layers[i], row = document.createElement('div');
      row.className = 'layer' + (i === D.active ? ' on' : '');
      row.innerHTML = `<canvas width="80" height="80"></canvas><span class="nm">${M.esc(l.name)}</span><button class="eye" title="Mostra/nascondi">${l.vis ? '👁' : '🚫'}</button>`;
      row.onclick = () => { D.active = i; renderLayers(); };
      row.ondblclick = async () => { const n = await ask('Nome del livello', l.name); if (n) { l.name = n; renderLayers(); } };
      row.querySelector('.eye').onclick = ev => { ev.stopPropagation(); l.vis = !l.vis; renderLayers(); render(); };
      box.appendChild(row);
    }
    $('lOp').value = Math.round(L().op * 100);
    thumbs();
  }
  let thumbT;
  function thumbs() {
    clearTimeout(thumbT);
    thumbT = setTimeout(() => {
      const cs = $('layers').querySelectorAll('canvas');
      cs.forEach((c, j) => { const l = D.layers[D.layers.length - 1 - j]; if (!l) return; const x = c.getContext('2d'); x.clearRect(0, 0, 80, 80); const k = Math.min(80 / D.W, 80 / D.H); x.drawImage(l.c, (80 - D.W * k) / 2, (80 - D.H * k) / 2, D.W * k, D.H * k); });
    }, 120);
  }
  $('lAdd').onclick = () => { if (D.layers.length >= 10) { M.toast('Massimo 10 livelli'); return; } pushAll(); D.layers.splice(D.active + 1, 0, newLayer('Livello ' + (D.layers.length + 1))); D.active++; renderLayers(); render(); };
  $('lDel').onclick = () => { if (D.layers.length < 2) { M.toast('Serve almeno un livello'); return; } pushAll(); D.layers.splice(D.active, 1); D.active = Math.max(0, D.active - 1); renderLayers(); render(); };
  $('lUp').onclick = () => { const i = D.active; if (i >= D.layers.length - 1) return; pushAll(); [D.layers[i], D.layers[i + 1]] = [D.layers[i + 1], D.layers[i]]; D.active++; renderLayers(); render(); };
  $('lDown').onclick = () => { const i = D.active; if (i <= 0) return; pushAll(); [D.layers[i], D.layers[i - 1]] = [D.layers[i - 1], D.layers[i]]; D.active--; renderLayers(); render(); };
  $('lMerge').onclick = () => { const i = D.active; if (i <= 0) { M.toast('Non c\'è un livello sotto'); return; } pushAll(); const a = D.layers[i], b = D.layers[i - 1]; b.x.globalAlpha = a.op; b.x.drawImage(a.c, 0, 0); b.x.globalAlpha = 1; D.layers.splice(i, 1); D.active--; renderLayers(); render(); };
  $('lClear').onclick = () => { pushAll(); L().x.clearRect(0, 0, D.W, D.H); renderLayers(); render(); };
  $('lOp').oninput = e => { L().op = e.target.value / 100; render(); };
  $('lOp').onchange = () => { D.dirty = true; };

  // effetti
  $('fxGrid').innerHTML = MDEffects.map(f => `<button class="btn" data-fx="${f.id}">${f.name}</button>`).join('');
  $('fxGrid').onclick = e => {
    const b = e.target.closest('[data-fx]'); if (!b) return;
    const fx = MDEffects.find(f => f.id === b.dataset.fx);
    const busyB = b.textContent; b.textContent = '⏳ …'; b.disabled = true;
    setTimeout(() => {
      try {
        pushAll();
        if ($('fxAll').checked && D.layers.length > 1) {
          const all = flatten(false, false); D.layers = [newLayer('Disegno')]; D.layers[0].x.drawImage(all, 0, 0); D.active = 0;
        }
        const lay = L(), out = fx.fn(lay.c);
        lay.x.clearRect(0, 0, D.W, D.H); lay.x.drawImage(out, 0, 0);
        renderLayers(); render(); M.toast(fx.name.replace(/^\S+\s/, '') + ' applicato. ↶ Annulla per tornare indietro.');
      } catch (err) { console.error(err); M.toast('Effetto non riuscito: ' + err.message); }
      b.textContent = busyB; b.disabled = false;
    }, 30);
  };

  // foglio, salva, stampa
  $('dNew').onclick = () => {
    if (D.dirty && !confirm('Iniziare un foglio nuovo? Il disegno attuale non salvato andrà perso.')) return;
    const r = D.ref; D.ref = null; D.dirty = false; D.undo = [];
    if (r) setRef(r.img); else newDoc(1240, 1754);
  };
  function thumbOf() { const f = flatten(true, false), k = 320 / Math.max(D.W, D.H), t = mk(Math.round(D.W * k), Math.round(D.H * k)); t.getContext('2d').drawImage(f, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.85); }
  async function saveWork() {
    let name = D.name;
    if (!D.workId) { name = await ask('Nome del disegno', D.name === 'Disegno' ? 'Disegno ' + new Date().toLocaleDateString('it-IT') : D.name); if (name === null) return; name = name || 'Disegno'; }
    D.name = name; D.workId = D.workId || Date.now();
    const rec = {
      id: D.workId, kind: 'draw', name, date: new Date().toLocaleString('it-IT'), thumb: thumbOf(), W: D.W, H: D.H, paper: D.paper,
      layers: D.layers.map(l => ({ name: l.name, vis: l.vis, op: l.op, png: l.c.toDataURL('image/png') })),
      ref: D.ref ? D.ref.img.toDataURL('image/jpeg', 0.88) : null, refT: D.ref ? { x: D.ref.x, y: D.ref.y, s: D.ref.s, base: D.ref.base } : null,
    };
    try { await M.dbDo('readwrite', st => st.put(rec)); D.dirty = false; M.toast('Disegno salvato in "I miei lavori"'); } catch (e) { M.toast('Non riesco a salvare: ' + e.message); }
  }
  async function openWork(w) {
    M.showTab('draw');
    D.W = w.W; D.H = w.H; D.paper = w.paper || '#ffffff'; $('dPaper').value = D.paper;
    temp = mk(D.W, D.H); tctx = ctxOf(temp); backup = mk(D.W, D.H); bctx = ctxOf(backup);
    D.layers = [];
    for (const l of w.layers) { const ly = newLayer(l.name); ly.vis = l.vis; ly.op = l.op; ly.x.drawImage(await M.loadImage(l.png), 0, 0); D.layers.push(ly); }
    D.active = D.layers.length - 1; D.undo = []; D.redo = []; D.dirty = false; D.workId = w.id; D.name = w.name;
    D.ref = w.ref ? Object.assign({ img: await M.loadImage(w.ref) }, w.refT) : null;
    if (D.ref) { const c = mk(D.ref.img.width, D.ref.img.height); c.getContext('2d').drawImage(D.ref.img, 0, 0); D.ref.img = c; $('refScale').value = Math.round(D.ref.s / D.ref.base * 100); }
    resize(); fit(); renderLayers(); undoBtns();
  }
  $('dSave').onclick = saveWork;
  const fname = () => `MatildaDraws-${(D.name || 'Disegno').replace(/[^\w\- àèéìòù]/gi, '')}-${M.stamp()}.png`;
  $('dPng').onclick = () => flatten(true, false).toBlob(b => M.saveBlob(b, fname()), 'image/png');
  $('dPngT').onclick = () => flatten(false, false).toBlob(b => M.saveBlob(b, fname()), 'image/png');
  $('dPrint').onclick = () => {
    const f = flatten(true, false);
    const C = window.Capacitor;
    if (C && C.isNativePlatform && C.isNativePlatform()) {
      M.toast('Scegli la stampante o un\'app di stampa dalla condivisione');
      f.toBlob(b => M.saveBlob(b, fname()), 'image/png'); return;
    }
    const img = $('printImg'); img.onload = () => setTimeout(() => window.print(), 80); img.src = f.toDataURL('image/png');
  };
  window.addEventListener('beforeunload', e => { if (D.dirty) { e.preventDefault(); e.returnValue = ''; } });

  // ---------------- avvio ----------------
  window.MDraw = {
    onShow() { resize(); if (!D.layers.length) newDoc(1240, 1754); else render(); },
    useLessonRef, openWork, setRef, D,
  };
  setColor('#25232b'); setTool('pen'); undoBtns();
})();
