// Matilda Draws — interfaccia
(function () {
  'use strict';
  const VERSION = '1.1.1';
  const $ = id => document.getElementById(id);
  $('ver').textContent = 'v' + VERSION;

  // ---------------- utilità ----------------
  let toastT;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2600); }
  function busy(on, txt) { $('busy').hidden = !on; if (txt) $('busyTxt').textContent = txt; }
  function loadImage(src) { return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; }); }
  function fileToDataURL(f) { return new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(f); }); }
  function downscale(img, max) {
    const k = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const c = document.createElement('canvas');
    c.width = Math.round((img.naturalWidth || img.width) * k); c.height = Math.round((img.naturalHeight || img.height) * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };

  // Salvataggio file: Android (Capacitor) usa condividi/salva, Windows/browser scarica
  async function saveBlob(blob, name) {
    const C = window.Capacitor;
    if (C && C.isNativePlatform && C.isNativePlatform()) {
      const plug = n => (C.Plugins && C.Plugins[n]) || (C.registerPlugin ? C.registerPlugin(n) : null);
      const FS = plug('Filesystem'), SH = plug('Share');
      const b64 = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
      try {
        await FS.writeFile({ path: 'MatildaDraws/' + name, data: b64, directory: 'DOCUMENTS', recursive: true });
        toast('Salvato in Documenti/MatildaDraws');
      } catch (e) {
        const res = await FS.writeFile({ path: name, data: b64, directory: 'CACHE' });
        await SH.share({ title: name, url: res.uri, dialogTitle: 'Salva o condividi' });
      }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Immagine salvata: ' + name);
  }

  // ---------------- schede ----------------
  function showTab(name) {
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.id === 'tab-' + name));
    if (name === 'trace') resizeTrace(); else stopCam();
    if (name === 'works') renderWorks();
    if (name === 'loomis') renderLoomis();
    if (name === 'draw' && window.MDraw) MDraw.onShow();
  }
  document.querySelectorAll('nav button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
  $('goModels').onclick = () => showTab('models');

  // ---------------- riconoscimento volto ----------------
  let modelsReady = null;
  function loadModels() {
    if (!modelsReady) {
      modelsReady = (async () => {
        try { await faceapi.tf.setBackend('webgl'); } catch (e) { await faceapi.tf.setBackend('cpu'); }
        await faceapi.tf.ready();
        await faceapi.nets.ssdMobilenetv1.loadFromUri('models');
        await faceapi.nets.tinyFaceDetector.loadFromUri('models');
        await faceapi.nets.faceLandmark68Net.loadFromUri('models');
      })();
    }
    return modelsReady;
  }
  async function detectFace(canvas) {
    await loadModels();
    let res = await faceapi.detectAllFaces(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.35 })).withFaceLandmarks();
    if (!res.length) res = await faceapi.detectAllFaces(canvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.3 })).withFaceLandmarks();
    if (!res.length) return null;
    res.sort((a, b) => b.detection.box.area - a.detection.box.area);
    return res[0].landmarks.positions.map(p => ({ x: p.x, y: p.y }));
  }

  // ---------------- LOOMIS ----------------
  const L = { img: null, pts: null, pose: null, base: null, step: 1, template: null, name: '' };
  const lc = $('loomisCanvas');

  async function openPhoto(file) {
    if (!file) return;
    busy(true, 'Carico la foto…');
    try {
      const img = await loadImage(await fileToDataURL(file));
      const cv = downscale(img, 1400);
      busy(true, 'Cerco il volto… (la prima volta ci vuole qualche secondo)');
      const pts = await detectFace(cv);
      if (!pts) { busy(false); toast('Non trovo nessun volto. Prova una foto più nitida, col viso ben visibile.'); return; }
      const cr = cropToHead(cv, pts);
      setLesson({ img: cr.img, pts: cr.pts, name: file.name.replace(/\.[^.]+$/, '') });
    } catch (e) { console.error(e); toast('Errore: ' + e.message); }
    busy(false);
  }
  // ritaglia la foto attorno alla testa (con margine) così la lezione è grande
  function cropToHead(cv, pts) {
    const pose = Loomis.fitPose(pts), P = Loomis.makeProjector(pose);
    const c = P([0, 0, 0]), ch = P([0, 2.1, 1.15]), r = 1.5 * pose.s;
    let x0 = Math.min(c.x - r, ch.x - r * 0.6), x1 = Math.max(c.x + r, ch.x + r * 0.6);
    let y0 = Math.min(c.y - r, ch.y - r * 0.6), y1 = Math.max(c.y + r, ch.y + r * 0.3);
    const mw = (x1 - x0) * 0.18, mh = (y1 - y0) * 0.12;
    x0 = Math.max(0, x0 - mw); x1 = Math.min(cv.width, x1 + mw); y0 = Math.max(0, y0 - mh); y1 = Math.min(cv.height, y1 + mh);
    const w = x1 - x0, h = y1 - y0;
    if (w > cv.width * 0.8 && h > cv.height * 0.8) return { img: cv, pts };
    const k = Math.max(1, Math.min(3, 1000 / Math.max(w, h)));
    const o = document.createElement('canvas'); o.width = Math.round(w * k); o.height = Math.round(h * k);
    const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, x0, y0, w, h, 0, 0, o.width, o.height);
    return { img: o, pts: pts.map(p => ({ x: (p.x - x0) * k, y: (p.y - y0) * k })) };
  }
  function setLesson(o) {
    L.img = o.img || null; L.pts = o.pts || null; L.template = o.template || null; L.name = o.name || 'Lezione';
    if (L.pts) L.base = Loomis.fitPose(L.pts);
    else { const t = L.template; L.base = Loomis.templatePose(t.yaw, t.pitch, 900, 900); }
    L.adj = { yaw: L.base.yaw, pitch: L.base.pitch, scale: 1 };
    if (o.adj) Object.assign(L.adj, o.adj);
    L.step = o.step || 1;
    L.view = Object.assign({ x: 0, y: 0, z: 1 }, o.view || {});
    $('viewZoom').value = Math.round(L.view.z * 100);
    $('adjYaw').value = L.adj.yaw; $('adjPitch').value = L.adj.pitch; $('adjScale').value = Math.round(L.adj.scale * 100);
    $('showPhoto').disabled = $('photoOp').disabled = !L.img;
    $('loomisEmpty').hidden = true; $('loomisPanel').hidden = false;
    showTab('loomis');
  }
  function currentPose(W, H) {
    const b = L.base;
    let p = { yaw: L.adj.yaw, pitch: L.adj.pitch, s: b.s * L.adj.scale, a: b.a, tx: b.tx, ty: b.ty };
    if (W && L.template) { const t = Loomis.templatePose(L.adj.yaw, L.adj.pitch, W, H); p = Object.assign(t, { s: t.s * L.adj.scale }); }
    return p;
  }
  // disegna la lezione su un contesto di dimensioni w×h
  function paintLesson(ctx, w, h, step, opts) {
    opts = opts || {};
    if (opts.bg !== false) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
    const v = L.view || { x: 0, y: 0, z: 1 };
    const onlyPhoto = $('moveOnlyPhoto').checked && !!L.img;
    const ox = w / 2 + v.x * w, oy = h / 2 + v.y * h;
    const applyView = () => { ctx.translate(ox, oy); ctx.scale(v.z, v.z); ctx.translate(-w / 2, -h / 2); };
    ctx.save();
    if (!onlyPhoto) applyView();
    let pose, pts = L.pts;
    if (L.img) {
      const k = w / L.img.width;
      if (opts.photo !== false && $('showPhoto').checked) {
        ctx.save(); if (onlyPhoto) applyView();
        ctx.globalAlpha = $('photoOp').value / 100; ctx.drawImage(L.img, 0, 0, w, h); ctx.globalAlpha = 1;
        ctx.restore();
      }
      const b = currentPose();
      pose = Object.assign({}, b, { s: b.s * k, tx: b.tx * k, ty: b.ty * k });
      // i lineamenti presi dalla foto seguono la foto; la guida Loomis resta ferma
      pts = pts.map(p => {
        let x = p.x * k, y = p.y * k;
        if (onlyPhoto) { x = ox + (x - w / 2) * v.z; y = oy + (y - h / 2) * v.z; }
        return { x, y };
      });
    } else pose = currentPose(w, h);
    Loomis.drawSteps(ctx, pose, step, pts);
    ctx.restore();
  }
  function renderLoomis() {
    if (!L.base) return;
    const w = L.img ? L.img.width : 900, h = L.img ? L.img.height : 900;
    lc.width = w; lc.height = h;
    paintLesson(lc.getContext('2d'), w, h, L.step);
    const s = Loomis.STEPS[L.step - 1];
    $('stepNum').textContent = `Passo ${L.step} di 8`;
    $('stepTitle').textContent = s.t; $('stepText').textContent = s.d;
    $('dots').innerHTML = Loomis.STEPS.map((_, i) => `<span class="${i + 1 === L.step ? 'on' : ''}" data-i="${i + 1}"></span>`).join('');
    $('prevStep').disabled = L.step === 1; $('nextStep').disabled = L.step === 8;
  }
  $('dots').onclick = e => { const i = e.target.dataset.i; if (i) { L.step = +i; renderLoomis(); } };
  $('prevStep').onclick = () => { if (L.step > 1) { L.step--; renderLoomis(); } };
  $('nextStep').onclick = () => { if (L.step < 8) { L.step++; renderLoomis(); } };
  document.addEventListener('keydown', e => {
    if (!$('tab-loomis').classList.contains('on') || !L.base) return;
    if (e.key === 'ArrowRight') $('nextStep').click();
    if (e.key === 'ArrowLeft') $('prevStep').click();
  });
  $('photoIn').onchange = e => { openPhoto(e.target.files[0]); e.target.value = ''; };
  $('photoIn2').onchange = e => { openPhoto(e.target.files[0]); e.target.value = ''; };
  $('showPhoto').onchange = renderLoomis; $('photoOp').oninput = renderLoomis;
  $('adjYaw').oninput = e => { L.adj.yaw = +e.target.value; renderLoomis(); };
  $('adjPitch').oninput = e => { L.adj.pitch = +e.target.value; renderLoomis(); };
  $('adjScale').oninput = e => { L.adj.scale = e.target.value / 100; renderLoomis(); };
  $('adjReset').onclick = () => { L.adj = { yaw: L.base.yaw, pitch: L.base.pitch, scale: 1 }; $('adjYaw').value = L.adj.yaw; $('adjPitch').value = L.adj.pitch; $('adjScale').value = 100; renderLoomis(); };

  // sposta, ingrandisci e rimpicciolisci la foto (le linee la seguono)
  const lptr = new Map(); let lg0 = null;
  function lsnap() {
    const a = [...lptr.values()]; if (!a.length) return null;
    const cx = a.reduce((t, p) => t + p.x, 0) / a.length, cy = a.reduce((t, p) => t + p.y, 0) / a.length;
    const d = a.length > 1 ? Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y) : 1;
    return { n: a.length, cx, cy, d, x: L.view.x, y: L.view.y, z: L.view.z };
  }
  const cssW = () => lc.getBoundingClientRect().width || 1, cssH = () => lc.getBoundingClientRect().height || 1;
  function setZoom(z) { L.view.z = Math.min(6, Math.max(0.3, z)); $('viewZoom').value = Math.round(L.view.z * 100); }
  lc.addEventListener('pointerdown', e => { if (!L.base) return; lc.setPointerCapture(e.pointerId); lptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); lg0 = lsnap(); });
  lc.addEventListener('pointermove', e => {
    if (!lptr.has(e.pointerId)) return;
    lptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = lsnap(); if (!s || !lg0 || s.n !== lg0.n) { lg0 = s; return; }
    if (s.n === 2) setZoom(lg0.z * s.d / lg0.d);
    L.view.x = lg0.x + (s.cx - lg0.cx) / cssW(); L.view.y = lg0.y + (s.cy - lg0.cy) / cssH();
    renderLoomis();
  });
  const lup = e => { lptr.delete(e.pointerId); lg0 = lsnap(); };
  lc.addEventListener('pointerup', lup); lc.addEventListener('pointercancel', lup);
  lc.addEventListener('wheel', e => { if (!L.base) return; e.preventDefault(); setZoom(L.view.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); renderLoomis(); }, { passive: false });
  $('moveOnlyPhoto').onchange = renderLoomis;
  $('viewZoom').oninput = e => { L.view.z = e.target.value / 100; renderLoomis(); };
  $('viewReset').onclick = () => { L.view = { x: 0, y: 0, z: 1 }; $('viewZoom').value = 100; renderLoomis(); };

  $('exportStep').onclick = () => lc.toBlob(b => saveBlob(b, `MatildaDraws-${L.name}-passo${L.step}-${stamp()}.png`), 'image/png');
  function makeSheet() {
    const cw = 560, ch = L.img ? Math.round(560 * L.img.height / L.img.width) : 560, head = 46, pad = 16;
    const c = document.createElement('canvas');
    c.width = pad + 4 * (cw + pad); c.height = 70 + 2 * (ch + head + pad);
    const x = c.getContext('2d');
    x.fillStyle = '#f6f1e7'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#25232b'; x.font = 'bold 30px Segoe UI, sans-serif'; x.fillText('Matilda Draws — metodo Loomis: ' + L.name, pad, 44);
    for (let i = 0; i < 8; i++) {
      const gx = pad + (i % 4) * (cw + pad), gy = 70 + Math.floor(i / 4) * (ch + head + pad);
      x.fillStyle = '#e0453a'; x.font = 'bold 20px Segoe UI, sans-serif'; x.fillText(`${i + 1}. ${Loomis.STEPS[i].t}`, gx, gy + 28);
      const t = document.createElement('canvas'); t.width = cw; t.height = ch;
      paintLesson(t.getContext('2d'), cw, ch, i + 1);
      x.drawImage(t, gx, gy + head);
    }
    return c;
  }
  $('exportSheet').onclick = () => makeSheet().toBlob(b => saveBlob(b, `MatildaDraws-${L.name}-scheda-${stamp()}.png`), 'image/png');
  $('toTrace').onclick = () => { const c = document.createElement('canvas'); c.width = lc.width; c.height = lc.height; paintLesson(c.getContext('2d'), c.width, c.height, L.step, { photo: false }); setTraceImage(c); showTab('trace'); };

  // ---------------- MODELLI ----------------
  const TEMPLATES = [
    { name: 'Frontale', yaw: 0, pitch: 0 }, { name: 'Tre quarti a destra', yaw: 35, pitch: 0 },
    { name: 'Tre quarti a sinistra', yaw: -35, pitch: 0 }, { name: 'Profilo destro', yaw: 70, pitch: 0 },
    { name: 'Profilo sinistro', yaw: -70, pitch: 0 }, { name: 'Guarda in alto', yaw: 0, pitch: 25 },
    { name: 'Guarda in basso', yaw: 0, pitch: -25 }, { name: 'Tre quarti dall\'alto', yaw: 30, pitch: -20 },
    { name: 'Tre quarti dal basso', yaw: -30, pitch: 20 }, { name: 'Leggermente girato', yaw: 15, pitch: 5 },
  ];
  function renderModels() {
    const g = $('modelGrid'); g.innerHTML = '';
    TEMPLATES.forEach(t => {
      const d = document.createElement('div'); d.className = 'card';
      const c = document.createElement('canvas'); c.width = c.height = 360;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 360, 360);
      Loomis.drawSteps(x, Loomis.templatePose(t.yaw, t.pitch, 360, 360), 8, null);
      d.appendChild(c);
      const cap = document.createElement('div'); cap.className = 'cap'; cap.textContent = t.name; d.appendChild(cap);
      d.onclick = () => setLesson({ template: t, name: t.name });
      g.appendChild(d);
    });
  }

  // ---------------- LAVORI (IndexedDB) ----------------
  let dbp;
  function db() {
    if (!dbp) dbp = new Promise((ok, ko) => { const r = indexedDB.open('matilda-draws', 1); r.onupgradeneeded = () => r.result.createObjectStore('works', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    return dbp;
  }
  async function dbDo(mode, fn) { const d = await db(); return new Promise((ok, ko) => { const tx = d.transaction('works', mode); const st = tx.objectStore('works'); const r = fn(st); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => ko(tx.error); }); }
  $('saveWork').onclick = async () => {
    const th = document.createElement('canvas'); const k = 320 / Math.max(lc.width, lc.height);
    th.width = Math.round(lc.width * k); th.height = Math.round(lc.height * k);
    const tc = document.createElement('canvas'); tc.width = lc.width; tc.height = lc.height; paintLesson(tc.getContext('2d'), tc.width, tc.height, 8);
    th.getContext('2d').drawImage(tc, 0, 0, th.width, th.height);
    const rec = { id: Date.now(), name: L.name, date: new Date().toLocaleString('it-IT'), thumb: th.toDataURL('image/jpeg', 0.8), img: L.img ? L.img.toDataURL('image/jpeg', 0.9) : null, pts: L.pts, template: L.template, adj: L.adj, step: L.step, view: L.view };
    try { await dbDo('readwrite', st => st.put(rec)); toast('Lezione salvata in "I miei lavori"'); } catch (e) { toast('Non riesco a salvare: ' + e.message); }
  };
  async function renderWorks() {
    const list = (await dbDo('readonly', st => st.getAll())) || [];
    list.sort((a, b) => b.id - a.id);
    $('worksEmpty').textContent = list.length ? 'Tocca una lezione per riaprirla.' : 'Non hai ancora salvato nessuna lezione. Usa il tasto 💾 Salva nella scheda Loomis.';
    const g = $('worksGrid'); g.innerHTML = '';
    for (const w of list) {
      const d = document.createElement('div'); d.className = 'card';
      d.innerHTML = `<img alt=""><div class="cap"><span>${esc(w.name)}<br><small>${esc(w.date)}</small></span><button class="del" title="Elimina">🗑</button></div>`;
      d.querySelector('img').src = w.thumb;
      d.onclick = async () => { if (w.kind === 'draw') { MDraw.openWork(w); return; } const img = w.img ? downscale(await loadImage(w.img), 1400) : null; setLesson({ img, pts: w.pts, template: w.template, name: w.name, adj: w.adj, step: w.step, view: w.view }); };
      d.querySelector('.del').onclick = async e => { e.stopPropagation(); if (confirm('Eliminare "' + w.name + '"?')) { await dbDo('readwrite', st => st.delete(w.id)); renderWorks(); } };
      g.appendChild(d);
    }
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------- RICALCO ----------------
  const T = { src: null, cache: {}, x: 0, y: 0, z: 1, r: 0, cam: null, wake: null };
  const tc = $('traceCanvas'), stage = $('traceStage');
  function setTraceImage(c) {
    T.src = c; T.cache = {}; T.x = 0; T.y = 0; T.r = 0;
    $('trRot').value = 0; $('traceEmpty').hidden = true;
    requestAnimationFrame(() => { resizeTrace(); fitTrace(); drawTrace(); });
  }
  function fitTrace() { if (!T.src) return; T.z = Math.min(tc.width / T.src.width, tc.height / T.src.height) * 0.92; $('trZoom').value = Math.round(T.z * 100); }
  function resizeTrace() {
    const r = stage.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (!r.width) return;
    tc.width = Math.round(r.width * dpr); tc.height = Math.round(r.height * dpr);
    drawTrace();
  }
  window.addEventListener('resize', () => { if ($('tab-trace').classList.contains('on')) resizeTrace(); });
  function processed(mode) {
    if (mode === 'orig') return T.src;
    if (T.cache[mode]) return T.cache[mode];
    const w = T.src.width, h = T.src.height, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(T.src, 0, 0);
    const id = x.getImageData(0, 0, w, h), d = id.data, g = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const a = d[i * 4 + 3] / 255;
      g[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) * a + 255 * (1 - a);
    }
    if (mode === 'bw') { for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g[i]; d[i * 4 + 3] = 255; } }
    else {
      // contorni: Sobel + soglia, linee scure su sfondo trasparente
      const o = new Float32Array(w * h); let mx = 1;
      for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) {
        const i = y * w + xx;
        const gx = -g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1] + g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1];
        const gy = -g[i - w - 1] - 2 * g[i - w] - g[i - w + 1] + g[i + w - 1] + 2 * g[i + w] + g[i + w + 1];
        o[i] = Math.hypot(gx, gy); if (o[i] > mx) mx = o[i];
      }
      for (let i = 0; i < w * h; i++) { const v = Math.min(1, Math.max(0, (o[i] / mx - 0.12) * 3.2)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 20; d[i * 4 + 3] = v * 255; }
    }
    x.putImageData(id, 0, 0);
    return (T.cache[mode] = c);
  }
  function drawTrace() {
    const x = tc.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, tc.width, tc.height);
    if (!T.cam) { x.fillStyle = '#fff'; x.fillRect(0, 0, tc.width, tc.height); }
    if (T.src) {
      const im = processed($('trMode').value);
      x.save();
      x.translate(tc.width / 2 + T.x, tc.height / 2 + T.y); x.rotate(T.r * Math.PI / 180);
      x.scale(T.z * ($('trMirror').checked ? -1 : 1), T.z);
      x.globalAlpha = $('trOp').value / 100;
      x.drawImage(im, -im.width / 2, -im.height / 2);
      x.restore();
    }
    if ($('trGrid').checked) {
      const step = Math.round(Math.min(tc.width, tc.height) / 8);
      x.strokeStyle = 'rgba(224,69,58,.45)'; x.lineWidth = 1;
      for (let gx = tc.width / 2 % step; gx < tc.width; gx += step) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, tc.height); x.stroke(); }
      for (let gy = tc.height / 2 % step; gy < tc.height; gy += step) { x.beginPath(); x.moveTo(0, gy); x.lineTo(tc.width, gy); x.stroke(); }
    }
  }
  ['trOp', 'trMode', 'trGrid', 'trMirror'].forEach(id => $(id).addEventListener('input', drawTrace));
  $('trMode').onchange = drawTrace;
  $('trZoom').oninput = e => { T.z = e.target.value / 100; drawTrace(); };
  $('trRot').oninput = e => { T.r = +e.target.value; drawTrace(); };
  const openTraceFile = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; setTraceImage(downscale(await loadImage(await fileToDataURL(f)), 2000)); };
  $('traceIn').onchange = openTraceFile; $('traceIn2').onchange = openTraceFile;

  // gesti: trascina, pizzica, ruota, rotellina
  const ptr = new Map(); let g0 = null;
  const dpr = () => window.devicePixelRatio || 1;
  tc.addEventListener('pointerdown', e => { if ($('trLock').checked) return; tc.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); g0 = snap(); });
  tc.addEventListener('pointermove', e => {
    if (!ptr.has(e.pointerId) || $('trLock').checked) return;
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = snap();
    if (ptr.size === 1 && g0 && g0.n === 1) { T.x = g0.tx + (s.cx - g0.cx) * dpr(); T.y = g0.ty + (s.cy - g0.cy) * dpr(); }
    else if (ptr.size === 2 && g0 && g0.n === 2) {
      T.z = Math.max(0.05, g0.z * s.d / g0.d); T.r = g0.r + (s.a - g0.a) * 180 / Math.PI;
      T.x = g0.tx + (s.cx - g0.cx) * dpr(); T.y = g0.ty + (s.cy - g0.cy) * dpr();
      $('trZoom').value = Math.round(T.z * 100); $('trRot').value = ((T.r + 540) % 360) - 180;
    }
    drawTrace();
  });
  const up = e => { ptr.delete(e.pointerId); g0 = ptr.size ? snap() : null; };
  tc.addEventListener('pointerup', up); tc.addEventListener('pointercancel', up);
  function snap() {
    const a = [...ptr.values()]; if (!a.length) return null;
    const cx = a.reduce((s, p) => s + p.x, 0) / a.length, cy = a.reduce((s, p) => s + p.y, 0) / a.length;
    const d = a.length > 1 ? Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y) : 1, an = a.length > 1 ? Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x) : 0;
    return { n: a.length, cx, cy, d, a: an, tx: T.x, ty: T.y, z: T.z, r: T.r };
  }
  tc.addEventListener('wheel', e => { if ($('trLock').checked) return; e.preventDefault(); T.z = Math.max(0.05, T.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); $('trZoom').value = Math.round(T.z * 100); drawTrace(); }, { passive: false });

  // porta l'immagine del ricalco nella scheda Disegna come riferimento (con vista, rotazione e specchio)
  $('traceToDraw').onclick = () => {
    if (!T.src) { toast('Prima scegli un\'immagine da ricalcare'); return; }
    const im = processed($('trMode').value), a = T.r * Math.PI / 180;
    const w = Math.ceil(Math.abs(im.width * Math.cos(a)) + Math.abs(im.height * Math.sin(a)));
    const h = Math.ceil(Math.abs(im.width * Math.sin(a)) + Math.abs(im.height * Math.cos(a)));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.translate(w / 2, h / 2); x.rotate(a); x.scale($('trMirror').checked ? -1 : 1, 1);
    x.drawImage(im, -im.width / 2, -im.height / 2);
    stopCam(); showTab('draw'); MDraw.setRef(c);
    toast('Immagine pronta sotto il foglio: disegna sopra! Non verrà salvata né stampata.');
  };

  // fotocamera
  async function startCam() {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      T.cam = st; const v = $('cam'); v.srcObject = st; v.hidden = false; await v.play();
      $('camBtn').classList.add('on'); $('camBtn').textContent = '📹 Spegni fotocamera';
      stage.style.background = '#000'; keepAwake(true); drawTrace();
    } catch (e) { toast('Fotocamera non disponibile: ' + e.message); }
  }
  function stopCam() {
    if (!T.cam) return;
    T.cam.getTracks().forEach(t => t.stop()); T.cam = null; $('cam').hidden = true; stage.style.background = '';
    $('camBtn').classList.remove('on'); $('camBtn').textContent = '📹 Fotocamera'; keepAwake(false); drawTrace();
  }
  $('camBtn').onclick = () => T.cam ? stopCam() : startCam();
  async function keepAwake(on) {
    try { if (on && 'wakeLock' in navigator) T.wake = await navigator.wakeLock.request('screen'); else if (T.wake) { T.wake.release(); T.wake = null; } } catch (e) { }
  }
  // schermo intero
  const exitBtn = document.createElement('button'); exitBtn.className = 'btn'; exitBtn.textContent = '✕ Esci';
  Object.assign(exitBtn.style, { position: 'absolute', top: '12px', right: '12px', zIndex: 3, opacity: .85 }); exitBtn.hidden = true; stage.appendChild(exitBtn);
  function setFull(on) {
    document.body.classList.toggle('full', on); exitBtn.hidden = !on;
    if (on) { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => { }); keepAwake(true); }
    else { if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); if (!T.cam) keepAwake(false); }
    setTimeout(resizeTrace, 120);
  }
  $('fullBtn').onclick = () => setFull(true); exitBtn.onclick = () => setFull(false);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('full')) setFull(false); });

  // avvio
  renderModels();
  setTimeout(() => loadModels().catch(e => console.warn('modelli', e)), 800);
  window.__matilda = { L, setLesson, detectFace, downscale, loadImage, makeSheet, renderLoomis, paintLesson, saveBlob, dbDo, toast, showTab, fileToDataURL, stamp, renderWorks, esc };
  $('toDraw').onclick = () => { showTab('draw'); MDraw.useLessonRef('guide'); };
})();
