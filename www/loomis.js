// Matilda Draws — geometria del metodo Loomis
// Modello 3D della testa: unità = distanza sopracciglia-naso. Sfera del cranio raggio 1.5 centrata nell'origine.
// x verso destra dell'immagine, y verso il basso, z verso chi guarda.
(function (global) {
  'use strict';
  const R = 1.5;          // raggio sfera
  const SIDE = 1.0;       // taglio dei piani laterali
  const SIDE_R = Math.sqrt(R * R - SIDE * SIDE);
  const D2R = Math.PI / 180;

  // Punti del modello collegati ai 68 punti rilevati (indice: [x,y,z,peso])
  const MODEL = {
    8: [0, 2.0, 1.15, 1.5],
    17: [-1.05, -0.05, 1.0, 0.6], 26: [1.05, -0.05, 1.0, 0.6],
    21: [-0.25, -0.1, 1.45, 0.8], 22: [0.25, -0.1, 1.45, 0.8],
    27: [0, 0.15, 1.42, 1.0],
    30: [0, 0.8, 1.85, 1.0],
    33: [0, 1.0, 1.6, 1.5],
    36: [-0.85, 0.3, 1.1, 1.0], 39: [-0.3, 0.3, 1.3, 1.0],
    42: [0.3, 0.3, 1.3, 1.0], 45: [0.85, 0.3, 1.1, 1.0],
    48: [-0.5, 1.45, 1.3, 0.8], 54: [0.5, 1.45, 1.3, 0.8],
    51: [0, 1.3, 1.6, 0.8],
    4: [-1.15, 1.35, 0.6, 0.25], 12: [1.15, 1.35, 0.6, 0.25],
  };

  function rot(p, yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    let x = p[0] * cy + p[2] * sy, z = -p[0] * sy + p[2] * cy, y = p[1];
    const y2 = y * cp - z * sp, z2 = y * sp + z * cp;
    return [x, y2, z2];
  }

  // Posa: {yaw, pitch (gradi), s, a (rad), tx, ty}
  function makeProjector(pose) {
    const yaw = pose.yaw * D2R, pitch = pose.pitch * D2R;
    const ca = Math.cos(pose.a) * pose.s, sa = Math.sin(pose.a) * pose.s;
    return function (p) {
      const q = rot(p, yaw, pitch);
      return { x: ca * q[0] - sa * q[1] + pose.tx, y: sa * q[0] + ca * q[1] + pose.ty, z: q[2] };
    };
  }

  // Adatta il modello ai punti del volto (Procrustes pesato + ricerca su yaw/pitch)
  function fitPose(pts) {
    let best = null;
    const ids = Object.keys(MODEL).map(Number);
    for (let yaw = -70; yaw <= 70; yaw += 2.5) {
      for (let pitch = -35; pitch <= 35; pitch += 2.5) {
        const m = [], d = [], w = [];
        for (const i of ids) {
          const q = rot(MODEL[i], yaw * D2R, pitch * D2R);
          m.push(q); d.push(pts[i]); w.push(MODEL[i][3]);
        }
        let W = 0, mx = 0, my = 0, dx = 0, dy = 0;
        for (let k = 0; k < m.length; k++) { W += w[k]; mx += w[k] * m[k][0]; my += w[k] * m[k][1]; dx += w[k] * d[k].x; dy += w[k] * d[k].y; }
        mx /= W; my /= W; dx /= W; dy /= W;
        let A = 0, B = 0, N = 0;
        for (let k = 0; k < m.length; k++) {
          const ax = m[k][0] - mx, ay = m[k][1] - my, bx = d[k].x - dx, by = d[k].y - dy;
          A += w[k] * (ax * bx + ay * by); B += w[k] * (ax * by - ay * bx); N += w[k] * (ax * ax + ay * ay);
        }
        const s = Math.hypot(A, B) / N, a = Math.atan2(B, A);
        const ca = Math.cos(a) * s, sa = Math.sin(a) * s;
        const tx = dx - (ca * mx - sa * my), ty = dy - (sa * mx + ca * my);
        let err = 0;
        for (let k = 0; k < m.length; k++) {
          const px = ca * m[k][0] - sa * m[k][1] + tx, py = sa * m[k][0] + ca * m[k][1] + ty;
          err += w[k] * ((px - d[k].x) ** 2 + (py - d[k].y) ** 2);
        }
        err /= (s * s);
        // leggera preferenza per pose moderate
        err += 0.0004 * (yaw * yaw + pitch * pitch) * 0.01;
        if (!best || err < best.err) best = { yaw, pitch, s, a, tx, ty, err };
      }
    }
    return best;
  }

  // ---------- curve 3D ----------
  function arc(fn, a0, a1, n) { const r = []; for (let i = 0; i <= n; i++) r.push(fn(a0 + (a1 - a0) * i / n)); return r; }
  const sphereMid = arc(a => [0, -R * Math.cos(a), R * Math.sin(a)], -Math.PI / 2, Math.PI / 2, 60).reverse();
  const equator = arc(a => [R * Math.sin(a), 0, R * Math.cos(a)], -Math.PI, Math.PI, 120);
  const hairY = -1, hairR = Math.sqrt(R * R - 1);
  const hairline = arc(a => [hairR * Math.sin(a), hairY, hairR * Math.cos(a)], -Math.asin(SIDE / hairR), Math.asin(SIDE / hairR), 40);
  const sideOval = s => arc(a => [s * SIDE, SIDE_R * Math.cos(a), SIDE_R * Math.sin(a)], 0, 2 * Math.PI, 72);
  const sideCross = s => [[[s * SIDE, -SIDE_R, 0], [s * SIDE, SIDE_R, 0]]];
  const faceZ = x => 1.55 - 0.55 * x * x;
  const faceMid = [[0, 0, R], [0, 0.5, 1.62], [0, 1.0, 1.62], [0, 1.5, 1.45], [0, 2.0, 1.15]];
  const noseLine = s => [[s * SIDE, 1, Math.sqrt(Math.max(0, SIDE_R * SIDE_R - 1))], ...arc(x => [x, 1, faceZ(x)], s * 1.0, 0, 12)];
  const chinLine = arc(x => [x, 2.0, 1.15 - 0.6 * x * x], -0.45, 0.45, 12);
  const jaw = s => [[s * SIDE, 0.95, -0.35], [s * 0.98, 1.4, -0.12], [s * 0.92, 1.62, 0.12], [s * 0.7, 1.88, 0.62], [s * 0.38, 2.03, 1.0], [0, 2.07, 1.15]];
  const contour = s => [[s * 1.3, 0.05, 0.75], [s * 1.22, 0.6, 0.8], [s * 1.05, 1.3, 0.75], [s * 0.7, 1.88, 0.62], [s * 0.38, 2.03, 1.0], [0, 2.07, 1.15]];
  const cheek = s => [[s * SIDE, 0.25, SIDE_R * 0.92], [s * 0.95, 0.9, 1.0], [s * 0.7, 1.88, 0.62]];
  const ear = s => [[s * SIDE, 0.05, -0.05], [s * 1.03, -0.02, -0.35], [s * 1.04, 0.25, -0.55], [s * 1.03, 0.65, -0.45], [s * 1.0, 0.95, -0.25]];
  const eyeLine = arc(x => [x, 0.3, faceZ(x) - 0.25], -1.0, 1.0, 20);
  const mouthLine = arc(x => [x, 1.45, faceZ(x) - 0.15], -0.55, 0.55, 10);
  // lineamenti generici (per i modelli senza foto)
  const eyeShape = s => {
    const cx = s * 0.57, cy = 0.3, top = [], bot = [];
    for (let i = 0; i <= 10; i++) { const t = -1 + 2 * i / 10, x = cx + t * 0.28; top.push([x, cy - 0.11 * (1 - t * t), faceZ(x) - 0.25]); }
    for (let i = 10; i >= 0; i--) { const t = -1 + 2 * i / 10, x = cx + t * 0.28; bot.push([x, cy + 0.07 * (1 - t * t), faceZ(x) - 0.25]); }
    return top.concat(bot);
  };
  const browShape = s => arc(t => { const x = s * (0.25 + 0.8 * t); return [x, -0.08 - 0.12 * Math.sin(Math.PI * t * 0.9), faceZ(x) - 0.1]; }, 0, 1, 10);
  const noseShape = [[-0.12, 0.2, 1.42], [-0.1, 0.75, 1.75], [-0.28, 0.93, 1.45], [-0.12, 1.0, 1.58], [0, 0.97, 1.7], [0.12, 1.0, 1.58], [0.28, 0.93, 1.45], [0.1, 0.75, 1.75], [0.12, 0.2, 1.42]];
  const lips = [[-0.5, 1.45, 1.3], [-0.2, 1.33, 1.55], [0, 1.37, 1.6], [0.2, 1.33, 1.55], [0.5, 1.45, 1.3], [0.2, 1.6, 1.5], [0, 1.62, 1.55], [-0.2, 1.6, 1.5], [-0.5, 1.45, 1.3]];
  const skullTop = arc(a => [R * Math.sin(a), -R * Math.cos(a) * 1.0, 0], -Math.PI * 0.5, Math.PI * 0.5, 40);

  const STEPS = [
    { t: 'La sfera del cranio', d: 'Disegna un cerchio leggero: è la parte rotonda della testa. Non premere la matita, sono linee di costruzione che poi cancellerai.' },
    { t: 'I piani laterali', d: 'Taglia i lati della sfera con un ovale: è la tempia, il lato piatto della testa. Più la testa è girata, più l\'ovale si vede largo.' },
    { t: 'La linea centrale', d: 'Traccia la linea che divide il viso a metà: passa sopra la sfera e scende fino al mento. Segue la direzione in cui guarda la testa.' },
    { t: 'La linea delle sopracciglia', d: 'Traccia la linea orizzontale a metà della sfera: lì ci saranno le sopracciglia. Gira intorno alla testa come un equatore.' },
    { t: 'Le tre fasce del viso', d: 'Il viso si divide in tre parti uguali: attaccatura dei capelli → sopracciglia → base del naso → mento. Segna le tre linee.' },
    { t: 'Mascella e mento', d: 'Dalla base dell\'ovale laterale scendi verso l\'angolo della mascella e poi verso il mento. Aggiungi la linea dello zigomo.' },
    { t: 'I lineamenti', d: 'Posiziona occhi, naso, bocca e orecchie usando le linee: gli occhi stanno poco sotto le sopracciglia, l\'orecchio tra sopracciglia e naso.' },
    { t: 'Rifinitura', d: 'Ripassa i contorni definitivi con un tratto più deciso e cancella piano piano le linee di costruzione.' },
  ];

  // ---------- disegno ----------
  function smoothPath(ctx, pts, closed) {
    if (pts.length < 2) return;
    ctx.beginPath();
    if (pts.length === 2) { ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y); return; }
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const l = pts[pts.length - 1];
    ctx.lineTo(l.x, l.y);
    if (closed) ctx.closePath();
  }
  // disegna una curva 3D: solo le parti visibili (z >= soglia)
  function curve3(ctx, P, pts, opt) {
    opt = opt || {};
    const pr = pts.map(P);
    if (opt.all) { smoothPath(ctx, pr, opt.closed); ctx.stroke(); return; }
    let seg = [];
    const flush = () => { if (seg.length > 1) { smoothPath(ctx, seg); ctx.stroke(); } seg = []; };
    for (const p of pr) { if (p.z >= -0.02) seg.push(p); else flush(); }
    flush();
  }
  function curve2(ctx, pts, closed) { smoothPath(ctx, pts, closed); ctx.stroke(); }

  // stile per livello: 'old' (passi precedenti), 'new' (passo corrente), 'final'
  function style(ctx, kind, u) {
    const w = Math.max(1.2, u * 0.018);
    ctx.setLineDash([]);
    if (kind === 'old') { ctx.strokeStyle = 'rgba(70,110,170,0.55)'; ctx.lineWidth = w; }
    else if (kind === 'new') { ctx.strokeStyle = '#e0453a'; ctx.lineWidth = w * 1.6; }
    else if (kind === 'faint') { ctx.strokeStyle = 'rgba(70,110,170,0.22)'; ctx.lineWidth = w; }
    else { ctx.strokeStyle = '#1f1f24'; ctx.lineWidth = w * 1.5; }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  }

  // Disegna i passi 1..step. pts = 68 punti del volto (o null per i modelli)
  function drawSteps(ctx, pose, step, pts) {
    const P = makeProjector(pose);
    const u = pose.s; // pixel per unità
    const sideVis = s => rot([s, 0, 0], pose.yaw * D2R, pose.pitch * D2R)[2] > -0.12;
    const final = step >= 8;
    const k = n => (final ? 'faint' : n === step ? 'new' : 'old');

    const layers = [
      () => { const c = P([0, 0, 0]); ctx.beginPath(); ctx.arc(c.x, c.y, R * u, 0, Math.PI * 2); ctx.stroke(); },
      () => { for (const s of [-1, 1]) if (sideVis(s)) { curve3(ctx, P, sideOval(s), { all: true }); for (const l of sideCross(s)) curve3(ctx, P, l, { all: true }); } },
      () => { curve3(ctx, P, sphereMid); curve3(ctx, P, faceMid, { all: true }); },
      () => { curve3(ctx, P, equator); },
      () => { curve3(ctx, P, hairline); for (const s of [-1, 1]) curve3(ctx, P, noseLine(s), { all: !!sideVis(s) || Math.abs(pose.yaw) < 20 }); curve3(ctx, P, chinLine, { all: true }); },
      () => { for (const s of [-1, 1]) { const vis = sideVis(s) || Math.abs(pose.yaw) < 12; if (vis) { curve3(ctx, P, jaw(s), { all: true }); curve3(ctx, P, cheek(s), { all: true }); } else { curve3(ctx, P, contour(s), { all: true }); } } },
      () => drawFeatures(ctx, P, pose, pts, sideVis),
    ];
    for (let i = 0; i < Math.min(step, 7); i++) { style(ctx, k(i + 1), u); layers[i](); }
    if (final) { style(ctx, 'final', u); drawFinal(ctx, P, pose, pts, sideVis); }
  }

  function drawFeatures(ctx, P, pose, pts, sideVis) {
    for (const s of [-1, 1]) if (sideVis(s)) curve3(ctx, P, ear(s), { all: true });
    if (pts) {
      const c = i => pts[i];
      const e1 = avg(pts.slice(36, 42)), e2 = avg(pts.slice(42, 48));
      const dx = e2.x - e1.x, dy = e2.y - e1.y;
      curve2(ctx, [{ x: e1.x - dx * 0.75, y: e1.y - dy * 0.75 }, { x: e2.x + dx * 0.75, y: e2.y + dy * 0.75 }]);
      curve2(ctx, pts.slice(36, 42).concat([pts[36]]), true);
      curve2(ctx, pts.slice(42, 48).concat([pts[42]]), true);
      curve2(ctx, [c(31), c(32), c(33), c(34), c(35)]);
      curve2(ctx, [c(27), c(28), c(29), c(30)]);
      curve2(ctx, [c(48), c(60), c(61), c(62), c(63), c(64), c(54)]);
    } else {
      curve3(ctx, P, eyeLine);
      for (const s of [-1, 1]) curve3(ctx, P, eyeShape(s), { all: true, closed: true });
      curve3(ctx, P, noseShape.slice(2, 7), { all: true });
      curve3(ctx, P, [noseShape[0], noseShape[1]], { all: true });
      curve3(ctx, P, mouthLine);
    }
  }

  function drawFinal(ctx, P, pose, pts, sideVis) {
    for (const s of [-1, 1]) if (sideVis(s)) curve3(ctx, P, ear(s), { all: true });
    if (pts) {
      curve2(ctx, pts.slice(0, 17));
      curve2(ctx, pts.slice(17, 22)); curve2(ctx, pts.slice(22, 27));
      curve2(ctx, pts.slice(36, 42).concat([pts[36]]), true);
      curve2(ctx, pts.slice(42, 48).concat([pts[42]]), true);
      curve2(ctx, pts.slice(27, 31));
      curve2(ctx, pts.slice(31, 36));
      curve2(ctx, pts.slice(48, 60).concat([pts[48]]), true);
      curve2(ctx, pts.slice(60, 68).concat([pts[60]]), true);
      // iride
      for (const r of [[36, 42], [42, 48]]) {
        const e = avg(pts.slice(r[0], r[1]));
        const h = Math.hypot(pts[r[0] + 1].x - pts[r[0] + 5].x, pts[r[0] + 1].y - pts[r[0] + 5].y) * 0.55;
        ctx.beginPath(); ctx.arc(e.x, e.y, Math.max(1.5, h), 0, Math.PI * 2); ctx.stroke();
      }
    } else {
      for (const s of [-1, 1]) curve3(ctx, P, (sideVis(s) || Math.abs(pose.yaw) < 12) ? jaw(s).slice(1) : contour(s), { all: true });
      for (const s of [-1, 1]) { curve3(ctx, P, eyeShape(s), { all: true, closed: true }); curve3(ctx, P, browShape(s), { all: true }); }
      curve3(ctx, P, noseShape, { all: true });
      curve3(ctx, P, lips, { all: true });
    }
    // contorno del cranio (parte alta)
    const c = P([0, 0, 0]); const ang = pose.a;
    ctx.beginPath(); ctx.arc(c.x, c.y, R * pose.s, ang + Math.PI * 0.92, ang + Math.PI * 2.08); ctx.stroke();
  }

  function avg(a) { let x = 0, y = 0; for (const p of a) { x += p.x; y += p.y; } return { x: x / a.length, y: y / a.length }; }

  // Posa per i modelli (senza foto) dentro un riquadro w×h
  function templatePose(yaw, pitch, w, h) {
    const s = Math.min(w, h) / 4.6;
    return { yaw, pitch, s, a: 0, tx: w / 2, ty: h / 2 - 0.35 * s };
  }

  global.Loomis = { fitPose, drawSteps, templatePose, STEPS, makeProjector };
})(window);
