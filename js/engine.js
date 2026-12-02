/* Canvas engine v2: styled wall + floor, lamps, layered realistic bark, couples, memorial medallions,
   pots & flowers, wind, petals, parallax depth */
window.FT = window.FT || {};
FT.engine = (function () {
  const TAU = Math.PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  function h01(s, k) {
    let h = 2166136261 ^ (k | 0);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  const rng = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const rgb = (a, al) => al == null ? `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})` : `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`;
  const shade = (c, k) => [clamp(c[0] * k, 0, 255), clamp(c[1] * k, 0, 255), clamp(c[2] * k, 0, 255)];
  const nightOf = c => [c[0] * 0.13 + 10, c[1] * 0.14 + 14, c[2] * 0.2 + 30];

  const WALLCOL = {
    cream: [[238, 226, 206], [208, 186, 154]], sand: [[226, 208, 170], [196, 170, 128]], rose: [[240, 214, 214], [210, 168, 172]],
    sage: [[214, 226, 206], [164, 184, 156]], sky: [[210, 226, 240], [160, 184, 210]], terracotta: [[218, 152, 122], [172, 102, 80]], charcoal: [[118, 120, 130], [64, 66, 76]]
  };
  const LAMPC = { warm: [255, 196, 112], cool: [196, 224, 255], rose: [255, 160, 196] };
  const BARK = {
    day: { edge: [48, 33, 30], mid: [96, 68, 56], hi: [150, 108, 86], spec: [196, 160, 134], lent: [210, 182, 160], ink: [60, 42, 34], pill: [255, 250, 243] },
    night: { edge: [16, 12, 24], mid: [42, 34, 54], hi: [108, 94, 134], spec: [150, 136, 180], lent: [140, 126, 166], ink: [244, 234, 242], pill: [22, 26, 44] }
  };
  const SEASONS = {
    spring: { decor: 'flower', cols: ['#ffd3df', '#ffb8cb', '#fff1f5', '#f98cb0'], fall: ['#ffd6e0', '#ffbcd0', '#ffffff', '#f9a8c2'] },
    summer: { decor: 'leaf', cols: ['#6fa85a', '#8cc06b', '#4f8f47', '#a8d27c'], fall: ['#ffd6e0', '#b6dc8a', '#8cc06b', '#ffffff'] },
    autumn: { decor: 'leaf', cols: ['#e0832e', '#c4492b', '#f0b43c', '#a8381f'], fall: ['#e0832e', '#c4492b', '#f0b43c', '#d9622b'] }
  };

  const canvas = document.getElementById('stage');
  const mainCtx = canvas.getContext('2d');
  let ctx = mainCtx;
  const fgCanvas = document.createElement('canvas'), fgCtx = fgCanvas.getContext('2d');
  let W = 0, H = 0, DPR = 1, mobile = false, floorY = 0, floorH = 70, offX = 0, offY = 0;
  let wall = null, wallCtx = null, tileA = null, tileB = null, pat = { key: '', c: null };
  let themeT = 0, wallDirty = true, lampLevel = 0;
  let nodes = [], byId = new Map(), trunk = null;
  const images = new Map();
  let clock = 0, lastT = 0, time = 0;
  let selectedId = null, hoverId = null, chain = new Set();
  let gust = 0, nextGust = 4, windNow = 0.5, lastPopSound = 0;
  const par = { x: 0, y: 0, tx: 0, ty: 0 }; let treeOff = { x: 0, y: 0 };
  const view = { cs: 1, cox: 0, coy: 0, ts: 1, tox: 0, toy: 0, zoom: 1, tzoom: 1, panx: 0, pany: 0, tpanx: 0, tpany: 0, k: 1, ox: 0, oy: 0 };
  let bbox = { minx: -100, maxx: 100, miny: -300 };
  let sprites = { season: null, decor: [], fall: [] };
  const petals = []; let ambCount = 0;
  const flies = [];
  const api = { onSelect: null };
  const S = () => FT.S;
  const motion = () => S().reduce ? 0.3 : 1;

  /* ---------- sprites ---------- */
  function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function flowerSprite(col) {
    const c = mkCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 32);
    for (let i = 0; i < 5; i++) {
      g.save(); g.rotate(i * TAU / 5); g.beginPath();
      g.moveTo(0, -3); g.bezierCurveTo(14, -10, 13, -29, 3, -29); g.lineTo(0, -25); g.lineTo(-3, -29); g.bezierCurveTo(-13, -29, -14, -10, 0, -3);
      g.fillStyle = col; g.fill(); g.strokeStyle = 'rgba(190,70,110,.28)'; g.lineWidth = 1; g.stroke(); g.restore();
    }
    g.fillStyle = '#e45d8d'; g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill();
    g.strokeStyle = '#d9486f'; g.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) { const a = i * TAU / 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 9, Math.sin(a) * 9); g.stroke(); g.fillStyle = '#ffe48a'; g.beginPath(); g.arc(Math.cos(a) * 9, Math.sin(a) * 9, 1.4, 0, TAU); g.fill(); }
    return c;
  }
  function leafSprite(col) {
    const c = mkCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 32);
    g.beginPath(); g.moveTo(0, -28); g.bezierCurveTo(22, -14, 20, 14, 0, 28); g.bezierCurveTo(-20, 14, -22, -14, 0, -28);
    g.fillStyle = col; g.fill(); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1.2; g.stroke();
    g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 26); g.strokeStyle = 'rgba(0,0,0,.22)'; g.stroke();
    return c;
  }
  function petalSprite(col) {
    const c = mkCanvas(32, 32), g = c.getContext('2d'); g.translate(16, 16);
    g.beginPath(); g.moveTo(0, -13); g.bezierCurveTo(12, -9, 11, 9, 2, 13); g.lineTo(0, 10); g.lineTo(-2, 13); g.bezierCurveTo(-11, 9, -12, -9, 0, -13);
    g.fillStyle = col; g.fill(); g.strokeStyle = 'rgba(190,70,110,.25)'; g.lineWidth = 1; g.stroke();
    return c;
  }
  function marigoldSprite(cols) {
    const c = mkCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 32);
    [[27, 16, 0], [20, 13, 1], [13, 10, 2], [6, 7, 3]].forEach(([r, n, ci]) => {
      for (let i = 0; i < n; i++) { const a = i * TAU / n + ci * .3; g.save(); g.rotate(a); g.beginPath(); g.ellipse(0, -r * 0.62, r * 0.26 + 2, r * 0.42, 0, 0, TAU); g.fillStyle = cols[ci % cols.length]; g.fill(); g.strokeStyle = 'rgba(120,50,0,.25)'; g.lineWidth = .8; g.stroke(); g.restore(); }
    });
    return c;
  }
  function roseSprite(base, light) {
    const c = mkCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 32);
    for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * TAU / 6); g.beginPath(); g.ellipse(0, -17, 12, 14, 0, 0, TAU); g.fillStyle = light; g.fill(); g.strokeStyle = 'rgba(100,10,40,.3)'; g.stroke(); g.restore(); }
    g.fillStyle = base; g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(80,0,30,.45)'; g.lineWidth = 1.6;
    for (let r = 3; r <= 12; r += 3) { g.beginPath(); g.arc(0, 0, r, r * 0.4, r * 0.4 + TAU * 0.72); g.stroke(); }
    return c;
  }
  let FG = null;
  function ensureFg() {
    if (FG) return;
    FG = { leaf: ['#3f7d3f', '#5b9a4a', '#2f6a38'].map(leafSprite), mari: [marigoldSprite(['#f59a1b', '#ffb534', '#ffc94d', '#e57d0e']), marigoldSprite(['#ffc933', '#ffd966', '#ffb000', '#f59a1b'])],
      rose: [roseSprite('#b3123f', '#e8456f'), roseSprite('#d8346a', '#ff8fb3'), roseSprite('#e8e0d0', '#fffaf0')], tulsi: flowerSprite('#c9a6ee') };
  }
  function ensureSprites() {
    const s = S().season; if (sprites.season === s) return;
    const cfg = SEASONS[s];
    sprites = { season: s, decor: cfg.cols.map(cfg.decor === 'flower' ? flowerSprite : leafSprite), fall: cfg.fall.map(c => cfg.decor === 'leaf' && s === 'autumn' ? leafSprite(c) : petalSprite(c)) };
    if (s === 'summer') sprites.fall = cfg.fall.map((c, i) => i < 1 ? petalSprite(c) : leafSprite(c));
    nodes.forEach(genDecor);
  }
  const glowCache = {};
  function glowSprite(col) {
    const k = col.join(','); if (glowCache[k]) return glowCache[k];
    const c = mkCanvas(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, rgb(col, 1)); gr.addColorStop(.22, rgb(col, .5)); gr.addColorStop(.55, rgb(col, .14)); gr.addColorStop(1, rgb(col, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return (glowCache[k] = c);
  }
  const fireflyGlow = glowSprite([255, 240, 150]);

  /* ---------- wall patterns ---------- */
  function makeTile(size, seed) {
    const c = mkCanvas(size, size), g = c.getContext('2d'), rnd = rng(seed);
    g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
    for (let i = 0; i < 240; i++) {
      const x = rnd() * size, y = rnd() * size, r = 6 + rnd() * 38, v = rnd() > .5 ? 255 : 0, a = 0.04 + rnd() * 0.07;
      for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
        const px = x + ox, py = y + oy; if (px < -r || py < -r || px > size + r || py > size + r) continue;
        const gr = g.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, `rgba(${v},${v},${v},${a})`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
        g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
      }
    }
    const id = g.getImageData(0, 0, size, size), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 70 + (rnd() > .985 ? (rnd() - .5) * 120 : 0); d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(id, 0, 0); return c;
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  function buildPattern(style, sc, w, h) {
    const c = mkCanvas(w, h), g = c.getContext('2d'), r = rng(5 + style.length);
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    if (style === 'brick') {
      const bw = 84 * sc, bh = 34 * sc, m = Math.max(2, 3.2 * sc);
      g.fillStyle = '#c4c4c4'; g.fillRect(0, 0, w, h);
      for (let row = 0, y = 0; y < h; row++, y += bh) for (let x = (row % 2) * -bw / 2; x < w; x += bw) {
        const v = 104 + (r() - .5) * 44; g.fillStyle = `rgb(${v},${v},${v})`; rr(g, x + m / 2, y + m / 2, bw - m, bh - m, 2 * sc); g.fill();
        g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x + m / 2 + 1, y + m / 2, bw - m - 2, 2);
        g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + m / 2, y + bh - m / 2 - 3, bw - m, 3);
        for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(${r() > .5 ? 0 : 255},0,0,0)`; g.fillStyle = r() > .5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.1)'; g.fillRect(x + m + r() * (bw - 2 * m), y + m + r() * (bh - 2 * m), 2 + r() * 3, 1 + r() * 2); }
      }
    } else if (style === 'stone') {
      g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h;) { const rh = (48 + r() * 46) * sc; for (let x = -r() * 60 * sc; x < w;) { const bw = (90 + r() * 90) * sc, v = 112 + (r() - .5) * 46; g.fillStyle = `rgb(${v},${v},${v})`; rr(g, x + 3, y + 3, bw - 6, rh - 6, 9 * sc); g.fill(); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 2; g.stroke(); g.strokeStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.moveTo(x + 8, y + rh - 4); g.lineTo(x + bw - 8, y + rh - 4); g.stroke(); x += bw; } y += rh; }
    } else if (style === 'wood') {
      const pw = 64 * sc;
      for (let x = 0; x < w; x += pw) {
        const v = 112 + (r() - .5) * 40; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, pw, h);
        for (let i = 0; i < 16; i++) { const gx = x + r() * pw; g.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.1})`; g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(gx, 0); for (let y = 0; y < h; y += 60) g.lineTo(gx + Math.sin(y * 0.02 + i) * 3 + (r() - .5) * 2, y); g.stroke(); }
        for (let k = 0; k < 2; k++) { const ky = r() * h, kx = x + pw * (0.2 + r() * 0.6); g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(kx, ky, 5 * sc, 9 * sc, 0, 0, TAU); g.fill(); }
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 2, 0, 1.5, h);
      }
    } else if (style === 'wallpaper') {
      const sw = 72 * sc;
      for (let x = 0, i = 0; x < w; x += sw, i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)'; g.fillRect(x, 0, sw, h); }
      const dx = 72 * sc, dy = 96 * sc;
      for (let row = 0, y = 0; y < h + dy; row++, y += dy) for (let x = (row % 2) * dx / 2; x < w + dx; x += dx) {
        g.save(); g.translate(x, y); g.fillStyle = 'rgba(255,255,255,.3)'; g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(0, -30 * sc); g.quadraticCurveTo(18 * sc, -10 * sc, 0, 30 * sc); g.quadraticCurveTo(-18 * sc, -10 * sc, 0, -30 * sc); g.fill(); g.stroke();
        for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 14 * sc, 0, 8 * sc, 14 * sc, s * .6, 0, TAU); g.fill(); g.stroke(); }
        g.beginPath(); g.arc(0, 0, 4 * sc, 0, TAU); g.fillStyle = 'rgba(0,0,0,.2)'; g.fill(); g.restore();
      }
    } else if (style === 'concrete') {
      const pw = 260 * sc, ph = 170 * sc;
      for (let y = 0; y < h; y += ph) for (let x = 0; x < w; x += pw) {
        g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, y, pw, 3); g.fillRect(x, y, 3, ph); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x + 3, y + 3, pw, 2);
        for (const [hx, hy] of [[.12, .15], [.88, .15], [.12, .85], [.88, .85]]) { g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(x + pw * hx, y + ph * hy, 4 * sc, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.2)'; g.stroke(); }
      }
      for (let i = 0; i < w * h / 900; i++) { g.fillStyle = r() > .4 ? 'rgba(0,0,0,.22)' : 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(r() * w, r() * h, 0.8 + r() * 2.4, 0, TAU); g.fill(); }
    }
    return c;
  }

  /* ---------- lamps ---------- */
  function lampPos() { const y = floorY * (mobile ? 0.34 : 0.4), xs = mobile ? [W * 0.085, W * 0.915] : [W * 0.115, W * 0.885]; return xs.map(x => ({ x, y })); }
  function lampCol() { return LAMPC[S().lampColor] || LAMPC.warm; }
  function lampTarget() { const m = S().lampMode; return m === 'on' ? 1 : m === 'off' ? 0 : themeT; }
  function drawLampStatic(g, x, y, s, L, col) {
    const gk = S().lampGlow / 100;
    g.save(); g.translate(x, y); g.scale(s, s);
    if (L > 0.01) {
      g.globalCompositeOperation = 'screen';
      const R = 330 * (0.55 + 0.6 * gk), gr = g.createRadialGradient(0, 0, 8, 0, 0, R);
      gr.addColorStop(0, rgb(col, 0.55 * L * gk)); gr.addColorStop(.35, rgb(col, 0.2 * L * gk)); gr.addColorStop(1, rgb(col, 0)); g.fillStyle = gr; g.fillRect(-R, -R, R * 2, R * 2);
      for (const dir of [-1, 1]) {
        const cg = g.createLinearGradient(0, 0, 0, dir * 210); cg.addColorStop(0, rgb(col, 0.4 * L * gk)); cg.addColorStop(1, rgb(col, 0));
        g.fillStyle = cg; g.beginPath(); g.moveTo(-15, dir * 26); g.lineTo(-96 - 20 * gk, dir * 210); g.lineTo(96 + 20 * gk, dir * 210); g.lineTo(15, dir * 26); g.closePath(); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    const bronze = g.createLinearGradient(-10, 0, 10, 0); bronze.addColorStop(0, '#4a3524'); bronze.addColorStop(.45, '#a07a4c'); bronze.addColorStop(1, '#3a2a1c');
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(5, 6, 14, 52, 0, 0, TAU); g.fill();
    g.fillStyle = bronze; rr(g, -9, -48, 18, 96, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.4)'; [-40, 40].forEach(py => { g.beginPath(); g.arc(0, py, 2.4, 0, TAU); g.fill(); });
    g.strokeStyle = bronze; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(16, 0, 22, 8, 30, 8); g.stroke();
    // lantern at arm end
    g.translate(30, 8);
    g.fillStyle = bronze; g.beginPath(); g.moveTo(-17, -26); g.lineTo(17, -26); g.lineTo(10, -42); g.lineTo(-10, -42); g.closePath(); g.fill();
    g.beginPath(); g.arc(0, -46, 4, 0, TAU); g.fill();
    const glass = g.createLinearGradient(-15, 0, 15, 0);
    if (L > 0.01) { glass.addColorStop(0, rgb(mixc([190, 200, 210], col, L), 0.9)); glass.addColorStop(.5, rgb(mixc([220, 228, 235], [255, 250, 235], L), 1)); glass.addColorStop(1, rgb(mixc([190, 200, 210], col, L), 0.9)); }
    else { glass.addColorStop(0, 'rgba(150,165,180,.55)'); glass.addColorStop(.4, 'rgba(210,222,232,.6)'); glass.addColorStop(1, 'rgba(120,135,150,.55)'); }
    g.fillStyle = glass; g.fillRect(-15, -26, 30, 52);
    if (L > 0.01) { const bg = g.createRadialGradient(0, 0, 1, 0, 0, 20); bg.addColorStop(0, rgb([255, 255, 240], L)); bg.addColorStop(.4, rgb(col, 0.7 * L)); bg.addColorStop(1, rgb(col, 0)); g.fillStyle = bg; g.fillRect(-22, -22, 44, 44); }
    g.fillStyle = L > 0.5 ? 'rgba(255,255,235,1)' : 'rgba(240,235,215,.7)'; g.beginPath(); g.ellipse(0, 0, 4.5, 7, 0, 0, TAU); g.fill();
    g.strokeStyle = '#3a2a1c'; g.lineWidth = 2.4; [-15, -5, 5, 15].forEach(bx => { g.beginPath(); g.moveTo(bx, -26); g.lineTo(bx, 26); g.stroke(); });
    g.fillStyle = bronze; g.beginPath(); g.moveTo(-17, 26); g.lineTo(17, 26); g.lineTo(11, 34); g.lineTo(-11, 34); g.closePath(); g.fill();
    g.restore();
  }

  /* ---------- wall + floor ---------- */
  function drawFloor(g, t) {
    const fy = floorY, fh = H - fy, st = S().floorStyle, tone = c => mixc(c, [c[0] * .12 + 8, c[1] * .12 + 10, c[2] * .18 + 22], t * 0.9);
    const rnd = rng(77);
    const base = st === 'tile' ? [214, 196, 170] : st === 'stone' ? [150, 146, 140] : [160, 114, 78];
    const fg = g.createLinearGradient(0, fy, 0, H); fg.addColorStop(0, rgb(tone(shade(base, 0.82)))); fg.addColorStop(1, rgb(tone(shade(base, 1.08))));
    g.fillStyle = fg; g.fillRect(0, fy, W, fh);
    const ys = [0, .14, .3, .5, .74, 1].map(v => fy + fh * v);
    if (st === 'wood') {
      for (let i = 0; i < 5; i++) {
        const y0 = ys[i], y1 = ys[i + 1], pw = 90 + i * 34;
        for (let x = -rnd() * pw; x < W; x += pw) {
          g.fillStyle = `rgba(${rnd() > .5 ? '255,220,170' : '40,20,5'},${0.04 + rnd() * 0.09})`; g.fillRect(x, y0, pw, y1 - y0);
          g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y0, 1.5, y1 - y0);
          g.strokeStyle = 'rgba(60,30,10,.12)'; g.beginPath(); g.moveTo(x + rnd() * pw, y0 + 2); g.lineTo(x + rnd() * pw, y1 - 2); g.stroke();
        }
        g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(0, y0, W, 1.5); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, y0 + 1.5, W, 1);
      }
    } else if (st === 'tile') {
      const ts = Math.max(40, fh / 2.2);
      for (let row = 0, y = fy; y < H; row++, y += ts * (0.55 + row * 0.12)) { const th = ts * (0.55 + row * 0.12); for (let x = -(row % 2) * ts / 2, i = 0; x < W; x += ts, i++) { g.fillStyle = rgb(tone((i + row) % 2 ? [178, 98, 70] : [226, 208, 178]), 0.55); g.fillRect(x, y, ts, th); g.strokeStyle = 'rgba(70,50,40,.4)'; g.strokeRect(x, y, ts, th); } }
    } else {
      for (let i = 0; i < 5; i++) { const y0 = ys[i], y1 = ys[i + 1]; for (let x = -rnd() * 120; x < W;) { const sw = 90 + rnd() * 130; g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},${0.05 + rnd() * 0.08})`; g.fillRect(x, y0, sw, y1 - y0); g.strokeStyle = 'rgba(0,0,0,.3)'; g.strokeRect(x, y0, sw, y1 - y0); x += sw; } }
    }
    // gloss
    const gl = g.createLinearGradient(0, fy, 0, H); gl.addColorStop(0, `rgba(255,255,255,${0.12 * (1 - t)})`); gl.addColorStop(.4, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(0, fy, W, fh);
    // skirting board
    const sk = tone([236, 226, 210]), sh = 13;
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, fy, W, 4);
    const sg = g.createLinearGradient(0, fy - sh, 0, fy); sg.addColorStop(0, rgb(shade(sk, 1.08))); sg.addColorStop(1, rgb(shade(sk, .82))); g.fillStyle = sg; g.fillRect(0, fy - sh, W, sh);
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, fy - sh, W, 1.5);
    const wl = g.createLinearGradient(0, fy - sh - 30, 0, fy - sh); wl.addColorStop(0, 'rgba(0,0,0,0)'); wl.addColorStop(1, `rgba(0,0,0,${0.14 + 0.1 * t})`); g.fillStyle = wl; g.fillRect(0, fy - sh - 30, W, 30);
  }
  function renderWall() {
    if (!W) return;
    if (!wall) { wall = mkCanvas(W, H); wallCtx = wall.getContext('2d'); }
    if (wall.width !== W || wall.height !== H) { wall.width = W; wall.height = H; }
    if (!tileA) { tileA = makeTile(256, 7); tileB = makeTile(256, 91); }
    const g = wallCtx, t = themeT, s = S(), wc = WALLCOL[s.wallColor] || WALLCOL.cream;
    const top = mixc(wc[0], nightOf(wc[0]), t), bot = mixc(wc[1], nightOf(wc[1]), t);
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, rgb(top)); gr.addColorStop(1, rgb(bot));
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const lx = W * 0.82, ly = H * 0.12;
    let lg = g.createRadialGradient(lx, ly, 0, lx, ly, Math.max(W, H) * 0.7);
    lg.addColorStop(0, `rgba(255,244,214,${0.55 * (1 - t)})`); lg.addColorStop(1, 'rgba(255,244,214,0)'); g.fillStyle = lg; g.fillRect(0, 0, W, H);
    lg = g.createRadialGradient(lx, ly, 0, lx, ly, Math.max(W, H) * 0.7);
    lg.addColorStop(0, `rgba(170,190,255,${0.22 * t})`); lg.addColorStop(1, 'rgba(170,190,255,0)'); g.fillStyle = lg; g.fillRect(0, 0, W, H);
    // style pattern + plaster grain
    const tex = s.texture / 100, sc = s.texScale / 100, style = s.wallStyle;
    if (tex > 0) {
      const key = [style, sc, W, H].join('|');
      if (pat.key !== key) { pat = { key, c: style === 'plaster' ? null : buildPattern(style, sc, W, H) }; }
      g.globalCompositeOperation = 'overlay';
      if (pat.c) { g.globalAlpha = Math.min(1, tex * (style === 'wallpaper' ? 0.8 : 1.05)); g.drawImage(pat.c, 0, 0); }
      const grain = style === 'plaster' ? 0.95 : style === 'concrete' ? 0.9 : 0.4;
      g.globalAlpha = Math.min(1, tex * grain); g.fillStyle = g.createPattern(tileA, 'repeat'); g.fillRect(0, 0, W, H);
      g.save(); g.scale(3 * sc, 3 * sc); g.globalAlpha = Math.min(1, tex * grain * 0.7); g.fillStyle = g.createPattern(tileB, 'repeat'); g.fillRect(0, 0, W / (3 * sc), H / (3 * sc)); g.restore();
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    // wear: cracks and damp stains
    const wear = s.wear / 100;
    if (wear > 0) {
      const rnd = rng(12345);
      for (let i = 0; i < Math.round(wear * 9); i++) { const x = rnd() * W, y = rnd() * H * 0.5, rr0 = 40 + rnd() * 120, sg = g.createRadialGradient(x, y, 0, x, y, rr0); sg.addColorStop(0, `rgba(70,45,20,${0.07 * wear})`); sg.addColorStop(1, 'rgba(70,45,20,0)'); g.fillStyle = sg; g.save(); g.translate(x, y); g.scale(0.6, 1.9); g.translate(-x, -y); g.fillRect(x - rr0, y - rr0, rr0 * 2, rr0 * 2); g.restore(); }
      g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1;
      for (let i = 0; i < Math.round(wear * 12); i++) { let x = rnd() * W, y = rnd() * H * 0.8; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 14; j++) { x += (rnd() - 0.4) * 22; y += rnd() * 20; g.lineTo(x, y); } g.stroke(); }
    }
    // moon
    if (t > 0.01) {
      const mx = W * 0.86, my = mobile ? 118 : 120, r = mobile ? 26 : 34;
      const mg = g.createRadialGradient(mx, my, r * .6, mx, my, r * 3.2); mg.addColorStop(0, `rgba(210,222,255,${0.35 * t})`); mg.addColorStop(1, 'rgba(210,222,255,0)');
      g.fillStyle = mg; g.fillRect(mx - r * 4, my - r * 4, r * 8, r * 8);
      g.fillStyle = `rgba(244,246,255,${0.92 * t})`; g.beginPath(); g.arc(mx, my, r, 0, TAU); g.fill();
      g.fillStyle = `rgba(190,200,230,${0.35 * t})`; [[-8, -6, 6], [9, 5, 8], [-4, 12, 4]].forEach(c => { g.beginPath(); g.arc(mx + c[0] * r / 34, my + c[1] * r / 34, c[2] * r / 34, 0, TAU); g.fill(); });
    }
    // lamps (fixtures + light pools)
    if (s.lampMode !== 'off') { const col = lampCol(), sk = mobile ? 0.78 : 1.05; lampPos().forEach(p => drawLampStatic(g, p.x, p.y, sk, lampLevel, col)); }
    drawFloor(g, t);
    const vg = g.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.max(W, H) * 0.8), vv = s.vignette / 100;
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(20,10,10,${(0.22 + 0.3 * t) * vv * 1.6})`); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    wallDirty = false;
  }

  /* ---------- data / layout ---------- */
  function loadImage(p) {
    if (!p.photo) { images.delete(p.id); return; }
    const cur = images.get(p.id); if (cur && cur.src === p.photo) return;
    const img = new Image(); img.src = p.photo; images.set(p.id, img);
  }
  const shortName = nm => String(nm || '').replace(/^(shrimati|shri|smt|mrs|mr|ms|dr|late)\.?\s+/i, '');
  function newNode(p) { return { id: p.id, x: null, y: null, dx: 0, dy: 0, birth: undefined, popped: false, seed: h01(p.id, 1), bend: (h01(p.id, 2) - .5) * .55, hits: [], px: new Float32Array(14), py: new Float32Array(14), pw: new Float32Array(14), N: 0 }; }
  function setPeople(people) {
    const old = byId; byId = new Map(); nodes = [];
    trunk = old.get('_t') || { id: '_t', p: null, depth: -1, x: 0, y: 0, dx: 0, dy: 0, birth: 0, bend: 0, seed: 0.5, popped: true };
    trunk.children = []; trunk.parent = null; trunk.depth = -1; byId.set('_t', trunk);
    const pm = new Map(people.map(p => [p.id, p])); const taken = new Set();
    const isSp = p => p.spouseOf && pm.has(p.spouseOf) && !pm.get(p.spouseOf).spouseOf && !taken.has(p.spouseOf) && (taken.add(p.spouseOf), true);
    const spouses = people.filter(isSp), spSet = new Set(spouses.map(p => p.id));
    const hosts = people.filter(p => !spSet.has(p.id));
    people.forEach(loadImage);
    hosts.forEach(p => { let n = old.get(p.id); if (!n || n.id !== p.id) n = newNode(p); n.p = p; n.sp = null; n.children = []; byId.set(p.id, n); });
    spouses.forEach(sp => { const h = byId.get(sp.spouseOf); h.sp = sp; byId.set(sp.id, h); });
    hosts.forEach(p => { const n = byId.get(p.id); const par = (p.parent && byId.has(p.parent) && byId.get(p.parent) !== n) ? byId.get(p.parent) : trunk; n.parent = par; par.children.push(n); });
    const seen = new Set();
    (function walk(n, d) { if (seen.has(n)) return; seen.add(n); n.depth = d; nodes.push(n); n.children.forEach(c => walk(c, d + 1)); })(trunk, -1);
    nodes = nodes.filter(n => n !== trunk);
    hosts.forEach(p => { const n = byId.get(p.id); if (!seen.has(n)) { n.parent = trunk; trunk.children.push(n); (function w(x, d) { if (seen.has(x)) return; seen.add(x); x.depth = d; nodes.push(x); x.children.forEach(c => w(c, d + 1)); })(n, 0); } });
    if (selectedId && !byId.has(selectedId)) { selectedId = null; chain.clear(); }
    layout(); schedule(false); nodes.forEach(genDecor); computeFit();
    if (selectedId) buildChain();
  }
  function layout() {
    (function count(n) { if (!n.children.length) { n.lc = 1; } else { n.lc = 0; n.children.forEach(c => { count(c); n.lc += c.lc; }); } })(trunk);
    const base = 205; trunk.tx = 0; trunk.ty = 0; trunk.ang = 0;
    (function place(n) {
      const k = n.children.length; if (!k) return;
      const span = k === 1 ? 0 : clamp(1.0 + 0.42 * k + 0.06 * n.lc, 1.3, 2.9);
      let cum = 0;
      n.children.forEach(c => {
        let ang;
        if (k === 1) ang = n.ang + (h01(c.id, 3) - .5) * 0.55;
        else ang = n.ang - span / 2 + span * ((cum + c.lc / 2) / n.lc) + (h01(c.id, 4) - .5) * 0.16;
        ang = clamp(ang, -1.5, 1.5); cum += c.lc;
        const L = (c.depth === 0 ? base * 1.3 : base * Math.pow(0.8, c.depth)) * (0.86 + 0.28 * h01(c.id, 5)) * (1 + 0.07 * Math.sqrt(c.lc));
        c.ang = ang; c.len = L; c.tx = n.tx + Math.sin(ang) * L; c.ty = n.ty - Math.cos(ang) * L; place(c);
      });
    })(trunk);
    for (let it = 0; it < 18; it++) {
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j], minD = 100 + (a.sp ? 46 : 0) + (b.sp ? 46 : 0); let dx = b.tx - a.tx, dy = b.ty - a.ty, d = Math.hypot(dx, dy);
        if (d < minD) { if (d < 0.01) { dx = 1; dy = 0; d = 1; } const push = (minD - d) / 2 * 0.6; a.tx -= dx / d * push; a.ty -= dy / d * push * .5; b.tx += dx / d * push; b.ty += dy / d * push * .5; }
      }
    }
    nodes.forEach(n => { n.w = 5.2 * Math.sqrt(n.lc) + 3.6; });
    trunk.w = 5.2 * Math.sqrt(trunk.lc) + 11;
    nodes.forEach(n => { if (n.x === null) { n.x = n.parent.x != null ? n.parent.x : 0; n.y = n.parent.y != null ? n.parent.y : 0; } });
    bbox = { minx: 0, maxx: 0, miny: 0 };
    nodes.forEach(n => { const ex = n.sp ? 55 : 0; bbox.minx = Math.min(bbox.minx, n.tx - ex); bbox.maxx = Math.max(bbox.maxx, n.tx + ex); bbox.miny = Math.min(bbox.miny, n.ty); });
  }
  function schedule(reset) {
    (function go(n) {
      n.children.forEach((c, i) => {
        c.dur = 0.55 + (c.len || 100) / 260;
        const start = (n === trunk ? 0 : n.birth + n.dur * 0.72) + i * 0.12;
        if (reset || c.birth === undefined) c.birth = reset ? start : Math.max(clock + 0.05, start);
        go(c);
      });
    })(trunk);
    trunk.dur = 0;
  }
  function genDecor(n) {
    n.decor = []; n.twigs = []; if (!n.parent) return;
    const tc = Math.max(3, Math.round(n.len / 24));
    for (let i = 0; i < tc; i++) n.twigs.push({ t: 0.25 + 0.7 * h01(n.id, 600 + i), ang: (h01(n.id, 620 + i) < .5 ? -1 : 1) * (0.5 + 0.7 * h01(n.id, 640 + i)), len: 46 + 104 * h01(n.id, 660 + i), fork: 0.5 + 0.2 * h01(n.id, 740 + i), fa: (h01(n.id, 760 + i) < .5 ? -1 : 1) * (0.6 + 0.5 * h01(n.id, 780 + i)), bend: (h01(n.id, 680 + i) - .5) * 0.9, ph: h01(n.id, 700 + i) * TAU, v: Math.floor(h01(n.id, 720 + i) * 4) });
    const dens = S().blossoms / 50, leaf = SEASONS[S().season].decor === 'leaf';
    const cnt = Math.round((n.len / 15) * dens * (leaf ? 1.3 : 1) * (n.children.length ? 0.8 : 1.1));
    for (let i = 0; i < cnt; i++) n.decor.push({ t: 0.22 + 0.78 * h01(n.id, 20 + i), off: (h01(n.id, 60 + i) < .5 ? -1 : 1) * (3 + 15 * h01(n.id, 100 + i)), rot: h01(n.id, 140 + i) * TAU, size: (leaf ? 10 : 8) + 8 * h01(n.id, 180 + i), v: Math.floor(h01(n.id, 220 + i) * 4), ph: h01(n.id, 260 + i) * TAU });
    if (!n.children.length) for (let i = 0; i < Math.round(8 * dens); i++) { const a = h01(n.id, 300 + i) * TAU, r = 8 + 22 * h01(n.id, 340 + i); n.decor.push({ t: 1, ox: Math.cos(a) * r, oy: Math.sin(a) * r, off: 0, rot: h01(n.id, 380 + i) * TAU, size: (leaf ? 10 : 9) + 7 * h01(n.id, 420 + i), v: Math.floor(h01(n.id, 460 + i) * 4), ph: h01(n.id, 500 + i) * TAU }); }
  }
  function computeFit() {
    if (!W) return;
    const top = mobile ? 70 : 92; floorH = mobile ? 124 : 78; floorY = H - floorH; wallDirty = true;
    const bw = (bbox.maxx - bbox.minx) + 170, bh = -bbox.miny + 120;
    const sc = clamp(Math.min(W * 0.96 / bw, (floorY + floorH * 0.28 - top) / bh, 1.9), 0.1, 1.9);
    view.ts = sc; view.tox = W / 2 - (bbox.minx + bbox.maxx) / 2 * sc; view.toy = floorY + floorH * 0.28;
    if (!view.init && nodes.length) { view.cs = view.ts; view.cox = view.tox; view.coy = view.toy; view.init = true; }
  }
  function buildChain() { chain.clear(); let n = byId.get(selectedId); while (n && n !== trunk) { chain.add(n.id); n = n.parent; } }

  /* ---------- wind ---------- */
  function updateWind(dt) {
    gust *= Math.exp(-dt / 2.4);
    if (S().autoGust) { nextGust -= dt; if (nextGust <= 0) { gust = Math.max(gust, 0.6 + Math.random() * 0.9); nextGust = 5 + Math.random() * 8; if (gust > 1) FT.audio.whoosh(0.5); } }
    const base = S().wind / 50;
    windNow = base * (0.6 + 0.25 * Math.sin(time * 0.35) + 0.15 * Math.sin(time * 0.93 + 1.3)) * motion() + gust * Math.max(0.35, base) * motion();
    FT.audio.ambient(windNow * 0.5);
  }
  function sway() {
    trunk.dx = 0; trunk.dy = 0;
    nodes.forEach(c => {
      const n = c.parent, k = c.len * 0.045, ph = c.seed * TAU + time * (1.1 + 0.5 * c.seed) + c.ty * 0.004;
      c.dx = n.dx + (windNow * 0.8 + Math.sin(ph) * windNow * 0.55) * k * (0.6 + 0.12 * c.depth);
      c.dy = n.dy + Math.cos(ph * 0.8) * windNow * k * 0.18;
    });
  }

  /* ---------- helpers ---------- */
  const bez = (p0, c, p1, t) => { const u = 1 - t; return u * u * p0 + 2 * u * t * c + t * t * p1; };
  const wpx = w => clamp(w * view.k, 1.3, 46);
  function tf(x, y, rot, sx, sy) { const c = Math.cos(rot), s = Math.sin(rot); ctx.setTransform(DPR * c * sx, DPR * s * sx, -DPR * s * sy, DPR * c * sy, DPR * (x + offX), DPR * (y + offY)); }
  function resetTf() { ctx.setTransform(DPR, 0, 0, DPR, DPR * offX, DPR * offY); }

  function project() {
    const cx = W / 2, cy = H / 2, z = view.zoom;
    view.k = view.cs * z; view.ox = cx + (view.cox - cx) * z + view.panx; view.oy = cy + (view.coy - cy) * z + view.pany;
    const k = view.k; trunk.sx = view.ox + trunk.x * k; trunk.sy = view.oy + trunk.y * k;
    nodes.forEach(n => {
      n.sx = view.ox + (n.x + n.dx) * k; n.sy = view.oy + (n.y + n.dy) * k;
      const p = n.parent, mx = (p.sx + n.sx) / 2, my = (p.sy + n.sy) / 2, ddx = n.sx - p.sx, ddy = n.sy - p.sy, d = Math.hypot(ddx, ddy) || 1;
      n.cx = mx - ddy / d * n.bend * d; n.cy = my + ddx / d * n.bend * d;
      n.prog = clamp((clock - n.birth) / n.dur, 0, 1);
      prep(n, d);
    });
  }
  function prep(n, d) {
    const p = n.parent, pr = easeOut(n.prog);
    if (pr <= 0) { n.N = 0; return; }
    const hasK = n.children.length, w0 = wpx(hasK ? n.w * 1.15 : n.w * 1.25), w1 = wpx(hasK ? n.w * 0.95 : n.w * 0.55), N = w0 > 9 ? 12 : 7;
    n.N = N; n.w0 = w0; n.avgW = (w0 + w1) / 2;
    const nx = -(n.sy - p.sy) / d, ny = (n.sx - p.sx) / d, amp = d * 0.02;
    for (let i = 0; i <= N; i++) {
      const t = i / N * pr, wob = Math.sin(t * 8 + n.seed * 6.28) * amp * Math.sin(Math.PI * t);
      n.px[i] = bez(p.sx, n.cx, n.sx, t) + nx * wob; n.py[i] = bez(p.sy, n.cy, n.sy, t) + ny * wob; n.pw[i] = lerp(w0, w1, i / N);
    }
  }
  function path(n, ox, oy) { ctx.beginPath(); ctx.moveTo(n.px[0] + ox, n.py[0] + oy); for (let i = 1; i <= n.N; i++) ctx.lineTo(n.px[i] + ox, n.py[i] + oy); }
  function layer(n, ws, ox, oy, color) {
    ctx.strokeStyle = color;
    if (n.avgW < 5) { path(n, ox * n.avgW, oy * n.avgW); ctx.lineWidth = Math.max(1, n.avgW * ws); ctx.stroke(); return; }
    for (let i = 1; i <= n.N; i++) {
      const w = n.pw[i]; ctx.beginPath(); ctx.moveTo(n.px[i - 1] + ox * n.pw[i - 1], n.py[i - 1] + oy * n.pw[i - 1]); ctx.lineTo(n.px[i] + ox * w, n.py[i] + oy * w); ctx.lineWidth = w * ws; ctx.stroke();
    }
  }
  function drawShadow(n, sh) {
    if (n.N < 1) return;
    const a = n.avgW;
    ctx.strokeStyle = `rgba(28,14,10,${0.07 * sh})`; path(n, -18 * view.k * .6 - 6, 16 * view.k * .6 + 6); ctx.lineWidth = a * 1.7; ctx.stroke();
    ctx.strokeStyle = `rgba(28,14,10,${0.2 * sh})`; path(n, -6, 7); ctx.lineWidth = a * 1.15; ctx.stroke();
  }
  function drawBark(n, C, detail) {
    if (n.N < 1) return;
    const a = n.avgW;
    if (n.parent !== trunk && a > 3) { ctx.fillStyle = C.collar; ctx.beginPath(); ctx.ellipse(n.px[0], n.py[0], n.w0 * 0.62, n.w0 * 0.5, 0, 0, TAU); ctx.fill(); }
    layer(n, 1.0, 0, 0, C.edge);
    layer(n, 0.82, 0.04, -0.04, C.mid);
    if (a >= 3) layer(n, 0.5, 0.16, -0.14, C.hi);
    if (a >= 5) { layer(n, 0.17, 0.27, -0.24, C.spec); layer(n, 0.3, -0.27, 0.25, C.under); }
    if (detail > 0 && a >= 5.5) {
      const N = n.N;
      ctx.lineCap = 'butt'; ctx.strokeStyle = C.grain; ctx.lineWidth = Math.max(0.8, a * 0.045);
      for (const side of [-0.3, 0.14, 0.34]) {
        ctx.beginPath();
        for (let i = 0; i <= N; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(N, i + 1), tx = n.px[i1] - n.px[i0], ty = n.py[i1] - n.py[i0], l = Math.hypot(tx, ty) || 1; const x = n.px[i] - ty / l * side * n.pw[i], y = n.py[i] + tx / l * side * n.pw[i]; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
      }
      const len = Math.hypot(n.px[N] - n.px[0], n.py[N] - n.py[0]), cnt = Math.round(len / 10 * detail);
      ctx.strokeStyle = C.lent; ctx.lineWidth = Math.max(1, a * 0.05); ctx.beginPath();
      for (let j = 0; j < cnt; j++) {
        const tp = (j + h01(n.id, 800 + j)) / cnt * N, i = Math.min(N - 1, Math.floor(tp)), f = tp - i;
        const x = lerp(n.px[i], n.px[i + 1], f), y = lerp(n.py[i], n.py[i + 1], f), tx = n.px[i + 1] - n.px[i], ty = n.py[i + 1] - n.py[i], l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
        const w = lerp(n.pw[i], n.pw[i + 1], f), off = (h01(n.id, 900 + j) - 0.5) * w * 0.62, L = w * (0.1 + 0.16 * h01(n.id, 1000 + j));
        ctx.moveTo(x + nx * off - nx * L, y + ny * off - ny * L); ctx.lineTo(x + nx * off + nx * L, y + ny * off + ny * L);
      }
      ctx.stroke(); ctx.lineCap = 'round';
    }
  }
  function drawRoots(C, shP) {
    const x = trunk.sx, y = trunk.sy, w = wpx(trunk.w);
    ctx.lineCap = 'round';
    ctx.fillStyle = `rgba(0,0,0,${0.18 * shP})`; ctx.beginPath(); ctx.ellipse(x, y + 4, w * 2.6, w * 0.4, 0, 0, TAU); ctx.fill();
    [[-1, 1.0], [1, 1.1], [-0.55, 0.7], [0.6, 0.75], [-1.6, .5], [1.7, .55]].forEach(([d, s]) => {
      const draw = (lw, col, oy) => { ctx.beginPath(); ctx.moveTo(x + d * w * 0.1, y - w * 0.9); ctx.quadraticCurveTo(x + d * w * 0.7 * s, y - w * 0.15 + oy, x + d * w * 1.9 * s, y + w * 0.12); ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke(); };
      draw(Math.max(2.5, w * 0.5), C.edge, 0); draw(Math.max(1.8, w * 0.38), C.mid, -0.5); draw(Math.max(1, w * 0.14), C.hi, -w * 0.06);
    });
  }

  function drawDecor(n) {
    const p = n.parent, pr = easeOut(n.prog), k = view.k, wind = windNow;
    if (pr < 0.2) return;
    if (n.twigs.length) {
      const tips = []; ctx.lineCap = 'round';
      for (const w of n.twigs) {
        const g = clamp((pr - w.t) * 3, 0, 1); if (g <= 0) continue;
        const t = Math.min(w.t, pr), bx = bez(p.sx, n.cx, n.sx, t), by = bez(p.sy, n.cy, n.sy, t);
        const tx = 2 * (1 - t) * (n.cx - p.sx) + 2 * t * (n.sx - n.cx), ty = 2 * (1 - t) * (n.cy - p.sy) + 2 * t * (n.sy - n.cy), l = Math.hypot(tx, ty) || 1;
        const ca = Math.cos(w.ang), sa = Math.sin(w.ang), dx = (tx * ca - ty * sa) / l, dy = (tx * sa + ty * ca) / l, L = w.len * k * easeOut(g);
        const sw = Math.sin(time * 2 + w.ph) * wind * 3 * k;
        const ex = bx + dx * L + sw, ey = by + dy * L - L * 0.12, cxp = bx + dx * L * 0.5 - dy * w.bend * L * 0.5, cyp = by + dy * L * 0.5 + dx * w.bend * L * 0.5;
        const lw = clamp(n.avgW * 0.3, 1.2, 6);
        const stroke2 = (x0, y0, cx0, cy0, x1, y1, wd) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx0, cy0, x1, y1); ctx.strokeStyle = CUR.edge; ctx.lineWidth = wd + 1; ctx.stroke(); ctx.strokeStyle = CUR.mid; ctx.lineWidth = wd; ctx.stroke(); };
        stroke2(bx, by, cxp, cyp, ex, ey, lw);
        if (g > 0.5) { // fork
          const ft = w.fork, fx = bez(bx, cxp, ex, ft), fy = bez(by, cyp, ey, ft), fa = Math.cos(w.fa), fb = Math.sin(w.fa), fl = L * 0.6 * easeOut(clamp((g - 0.5) * 2, 0, 1));
          const fdx = dx * fa - dy * fb, fdy = dx * fb + dy * fa, fex = fx + fdx * fl + sw * 0.8, fey = fy + fdy * fl - fl * 0.15;
          stroke2(fx, fy, fx + fdx * fl * 0.5, fy + fdy * fl * 0.5 - 4, fex, fey, Math.max(1, lw * 0.7));
          if (g > 0.8) tips.push([fex, fey, w]);
        }
        if (g > 0.6) tips.push([ex, ey, w]);
      }
      ctx.globalAlpha = themeT > 0.5 ? 0.94 : 1;
      for (const [x, y, w] of tips) {
        const sz = (SEASONS[S().season].decor === 'leaf' ? 15 : 13) * k * easeBack(clamp(pr, 0, 1));
        for (let j = 0; j < 4; j++) { const a = w.ph + j * 1.7, r = j ? 8 * k : 0; tf(x + Math.cos(a) * r, y + Math.sin(a) * r, a + Math.sin(time * 2 + w.ph) * 0.2, 1, 1); const s2 = sz * (j ? 0.8 : 1); ctx.drawImage(sprites.decor[(w.v + j) % 4], -s2 / 2, -s2 / 2, s2, s2); }
      }
      resetTf(); ctx.globalAlpha = 1;
    }
    if (!n.decor.length) return;
    const sp = sprites.decor; ctx.globalAlpha = themeT > 0.5 ? 0.94 : 1;
    for (let i = 0; i < n.decor.length; i++) {
      const d = n.decor[i]; const appear = clamp((pr - d.t * 0.8 - 0.1) * 5, 0, 1); if (appear <= 0) continue;
      const t = Math.min(d.t, pr); let x = bez(p.sx, n.cx, n.sx, t), y = bez(p.sy, n.cy, n.sy, t);
      if (d.ox != null) { x += d.ox * k * 0.9; y += d.oy * k * 0.9; }
      else { const tx = 2 * (1 - t) * (n.cx - p.sx) + 2 * t * (n.sx - n.cx), ty = 2 * (1 - t) * (n.cy - p.sy) + 2 * t * (n.sy - n.cy), l = Math.hypot(tx, ty) || 1; x += -ty / l * d.off * k; y += tx / l * d.off * k; }
      const fl = Math.sin(time * 2.2 + d.ph) * (0.25 + wind * 0.4);
      const s = d.size * k * easeBack(appear) * (1 + 0.06 * Math.sin(time * 3 + d.ph)); if (s < 2) continue;
      tf(x + Math.sin(time * 1.6 + d.ph) * wind * 2 * k, y, d.rot + fl, 1, 1);
      ctx.drawImage(sp[d.v], -s / 2, -s / 2, s, s);
    }
    resetTf(); ctx.globalAlpha = 1;
  }

  /* ---------- medallions ---------- */
  function initialColor(id) { return `hsl(${Math.floor(h01(id, 9) * 360)},55%,58%)`; }
  function leafPath(r) { ctx.beginPath(); ctx.moveTo(0, -r * 1.25); ctx.bezierCurveTo(r * 1.15, -r * 0.55, r * 1.05, r * 0.75, 0, r * 1.25); ctx.bezierCurveTo(-r * 1.05, r * 0.75, -r * 1.15, -r * 0.55, 0, -r * 1.25); ctx.closePath(); }
  function wrapLabel(txt, maxW, maxLines) {
    const words = txt.split(/\s+/), lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] += '…'; }
    return lines;
  }
  function drawMedallion(n, p, cx, cy, r, r0, sel, hov, sw, m, pal, couple) {
    const dead = !!p.deceased, leaf = p.kind === 'leaf', rim = dead ? ['#efe9d6', '#7d6e48'] : leaf ? ['#9bd27a', '#4f8f47'] : ['#ff8fb0', '#c92f5d'];
    if (dead) { const hg = ctx.createRadialGradient(cx, cy, r * .7, cx, cy, r * 2.3); const a = 0.22 + 0.08 * Math.sin(time * 2 + n.seed * 8); hg.addColorStop(0, `rgba(255,236,180,${a})`); hg.addColorStop(1, 'rgba(255,236,180,0)'); ctx.fillStyle = hg; ctx.fillRect(cx - r * 2.4, cy - r * 2.4, r * 4.8, r * 4.8); }
    if (sel || chain.has(n.id)) { const g = ctx.createRadialGradient(cx, cy, r * .6, cx, cy, r * 2.1); g.addColorStop(0, sel ? 'rgba(255,215,120,.75)' : 'rgba(255,215,120,.38)'); g.addColorStop(1, 'rgba(255,215,120,0)'); ctx.fillStyle = g; ctx.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4); }
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(sw * 0.8);
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 9; ctx.shadowOffsetY = 3;
    if (leaf) leafPath(r); else { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); }
    const rg = ctx.createLinearGradient(0, -r, 0, r); rg.addColorStop(0, rim[0]); rg.addColorStop(1, rim[1]); ctx.fillStyle = rg; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.save(); const ir = r - Math.max(2.5, r * 0.12);
    if (leaf) leafPath(ir * 0.97); else { ctx.beginPath(); ctx.arc(0, 0, ir, 0, TAU); }
    ctx.clip();
    const img = images.get(p.id);
    if (img && img.complete && img.naturalWidth) { const s = Math.max(2 * ir / img.naturalWidth, 2 * ir / img.naturalHeight); if (dead) ctx.filter = 'grayscale(.9) sepia(.25)'; ctx.drawImage(img, -img.naturalWidth * s / 2, -img.naturalHeight * s / 2, img.naturalWidth * s, img.naturalHeight * s); ctx.filter = 'none'; }
    else { ctx.fillStyle = dead ? '#8c8a96' : initialColor(p.id); ctx.fillRect(-r, -r * 1.3, r * 2, r * 2.6); ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(ir * 0.95)}px Nunito, 'Noto Sans Devanagari', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(([...shortName(p.name || '?')][0] || '?').toUpperCase(), 0, 1); }
    const sh = ctx.createLinearGradient(-ir, -ir, ir, ir); sh.addColorStop(0, 'rgba(255,255,255,.28)'); sh.addColorStop(.45, 'rgba(255,255,255,0)'); ctx.fillStyle = sh; ctx.fillRect(-r, -r * 1.3, r * 2, r * 2.6);
    ctx.restore();
    if (!leaf && !dead) { ctx.beginPath(); ctx.ellipse(r * 0.35, -r * 1.02, r * 0.32, r * 0.14, -0.5, 0, TAU); ctx.fillStyle = '#6fa85a'; ctx.fill(); }
    if (dead) { // marigold garland draped over the portrait
      const cols = ['#ff9d1c', '#ffc933'];
      for (let i = 0; i <= 11; i++) { const a = Math.PI * (1.0 + 1.0 * i / 11), rr0 = r * 1.04, bx = Math.cos(a) * rr0, by = Math.sin(a) * rr0 * (leaf ? 1.2 : 1); ctx.fillStyle = cols[i % 2]; ctx.beginPath(); ctx.arc(bx, by, r * 0.13, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(150,60,0,.55)'; ctx.beginPath(); ctx.arc(bx, by, r * 0.05, 0, TAU); ctx.fill(); }
      for (const sx of [-1, 1]) for (let j = 1; j <= 2; j++) { ctx.fillStyle = cols[j % 2]; ctx.beginPath(); ctx.arc(sx * r * 1.04, j * r * 0.26, r * 0.12, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
    if (S().labels && m > 0.6) {
      const fs = Math.round(clamp(r0 * 0.5, 10, 14)); ctx.font = `700 ${fs}px Nunito, 'Noto Sans Devanagari', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lines = wrapLabel(shortName(p.name || ''), couple ? 82 : 120, 3); let tw = 0; lines.forEach(l => tw = Math.max(tw, ctx.measureText(l).width)); tw += 14;
      const lh = fs + 2, th = lines.length * lh + 6, ly = cy + r * (leaf ? 1.25 : 1) + th / 2 + 3;
      ctx.globalAlpha = clamp((m - 0.6) * 2.5, 0, 1);
      ctx.fillStyle = rgb(pal.pill, 0.86); ctx.beginPath(); ctx.roundRect(cx - tw / 2, ly - th / 2, tw, th, Math.min(th / 2, 14)); ctx.fill();
      if (dead) { ctx.strokeStyle = 'rgba(160,130,60,.7)'; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.fillStyle = rgb(pal.ink); lines.forEach((l, i) => ctx.fillText(l, cx, ly - th / 2 + 3 + lh * (i + 0.5) + 0.5)); ctx.globalAlpha = 1;
    }
  }
  function drawMarker(n, pal) {
    const m = clamp((clock - (n.birth + n.dur)) / 0.6, 0, 1); n.pop = m; n.hits.length = 0;
    if (m <= 0) { n.mr = 0; return; }
    if (!n.popped) { n.popped = true; if (clock - lastPopSound > 0.12 && n.prog >= 1 && clock > 0.2 && S().sfx) { lastPopSound = clock; FT.audio.pluck(n.depth * 2 + Math.floor(n.seed * 3), 0.1); } }
    const r0 = clamp(22 * view.k, 14, 34), list = [n.p]; if (n.sp) list.push(n.sp);
    const couple = list.length > 1, gap = couple ? r0 * 1.8 : 0, grow = easeBack(m);
    const sw = Math.sin(time * 1.3 + n.seed * 9) * (0.08 + windNow * 0.1) + windNow * 0.07, hang = r0 * 1.45;
    const cx0 = n.sx + Math.sin(sw) * hang, cy0 = n.sy + Math.cos(sw) * hang; n.mx = cx0; n.my = cy0; n.mr = r0 * grow;
    ctx.lineWidth = Math.max(1.5, r0 * 0.09); ctx.strokeStyle = rgb(mixc([86, 120, 60], [70, 90, 80], themeT));
    ctx.beginPath(); ctx.moveTo(n.sx, n.sy); ctx.quadraticCurveTo(n.sx + Math.sin(sw) * hang * 0.2, n.sy + hang * 0.6, cx0, cy0 - r0 * 0.9 * grow); ctx.stroke();
    if (couple) { ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = Math.max(1.5, r0 * .07); ctx.beginPath(); ctx.moveTo(cx0 - gap * Math.cos(sw), cy0 - gap * Math.sin(sw) - r0 * 0.9 * grow); ctx.quadraticCurveTo(cx0, cy0 - r0 * 1.55 * grow, cx0 + gap * Math.cos(sw), cy0 + gap * Math.sin(sw) - r0 * 0.9 * grow); ctx.stroke(); }
    list.forEach((p, i) => {
      const off = couple ? (i ? 1 : -1) * gap : 0, cx = cx0 + off * Math.cos(sw), cy = cy0 + off * Math.sin(sw), sel = p.id === selectedId, hov = p.id === hoverId;
      const r = Math.max(0.5, r0 * grow * (hov || sel ? 1.14 : 1)); if (r < 5) return;
      drawMedallion(n, p, cx, cy, r, r0, sel, hov, sw, m, pal, couple); n.hits.push({ id: p.id, x: cx, y: cy, r });
    });
    if (couple && m > 0.7) { ctx.fillStyle = '#e0457b'; const hx = cx0, hy = cy0 - r0 * 0.1, hs = r0 * 0.2 * grow; ctx.beginPath(); ctx.moveTo(hx, hy + hs); ctx.bezierCurveTo(hx - hs * 2, hy - hs * .4, hx - hs * .6, hy - hs * 1.6, hx, hy - hs * .5); ctx.bezierCurveTo(hx + hs * .6, hy - hs * 1.6, hx + hs * 2, hy - hs * .4, hx, hy + hs); ctx.fill(); }
  }

  /* ---------- foreground: pots & flowers ---------- */
  const POTS = [
    { fx: .075, kind: 'tulsi', size: 1.08, col: 0, mob: 1 }, { fx: .185, kind: 'marigold', size: .74, col: 1, mob: 0 },
    { fx: .815, kind: 'rose', size: .95, col: 2, mob: 0 }, { fx: .925, kind: 'fern', size: 1.12, col: 0, mob: 1 }
  ];
  const POTCOL = [[196, 102, 66], [236, 230, 216], [70, 104, 156]];
  function genPlant(P) {
    const r = rng(Math.floor(P.fx * 1000) + 3), cfg = { tulsi: [16, .75, 38, 72, 5], marigold: [9, .9, 36, 70, 3], rose: [7, .55, 70, 118, 4], fern: [13, 1.2, 60, 105, 8] }[P.kind];
    P.stems = []; for (let i = 0; i < cfg[0]; i++) { const ang = (r() * 2 - 1) * cfg[1]; P.stems.push({ ang, len: cfg[2] + r() * (cfg[3] - cfg[2]), ph: r() * TAU, ox: (r() - .5) * 0.5, lv: cfg[4], v: Math.floor(r() * 3), bend: Math.sign(ang || 1) * (P.kind === 'fern' ? .5 : .2) }); }
  }
  function drawFg() {
    if (!S().pots) return;
    ensureFg(); const u = clamp(Math.min(W / 1300, H / 850), 0.62, 1.25);
    POTS.forEach(P => {
      if (mobile && !P.mob) return; if (!P.stems) genPlant(P);
      const s = P.size * (mobile ? .78 : 1) * u, x = W * (mobile ? (P.fx < .5 ? 0.09 : 0.91) : P.fx), baseY = floorY + floorH * 0.66;
      const potH = 84 * s, topW = 92 * s, botW = 62 * s, rimH = 15 * s, y0 = baseY - potH, pc = POTCOL[P.col];
      resetTf();
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x + 8 * s, baseY + 2, topW * 0.66, 9 * s, 0, 0, TAU); ctx.fill();
      const gx = ctx.createLinearGradient(x - topW / 2, 0, x + topW / 2, 0); [[0, .6], [.28, 1.12], [.62, .92], [1, .5]].forEach(([o, k]) => gx.addColorStop(o, rgb(shade(pc, k))));
      ctx.fillStyle = gx; ctx.beginPath(); ctx.moveTo(x - topW * 0.48, y0 + rimH); ctx.lineTo(x + topW * 0.48, y0 + rimH); ctx.lineTo(x + botW / 2, baseY - 5); ctx.quadraticCurveTo(x + botW / 2, baseY, x + botW / 2 - 6, baseY); ctx.lineTo(x - botW / 2 + 6, baseY); ctx.quadraticCurveTo(x - botW / 2, baseY, x - botW / 2, baseY - 5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x - topW * 0.47, y0 + rimH, topW * 0.94, 5 * s);
      ctx.fillStyle = gx; ctx.beginPath(); ctx.roundRect(x - topW / 2, y0, topW, rimH, 5 * s); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x - topW / 2 + 3, y0 + 2, topW - 6, 2);
      ctx.fillStyle = P.col === 0 ? 'rgba(255,240,220,.7)' : 'rgba(200,60,70,.75)'; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(x - topW * 0.34 + i * topW * 0.097, y0 + rimH + potH * 0.28, 2.3 * s, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#3b2a1e'; ctx.beginPath(); ctx.ellipse(x, y0 + 4 * s, topW * 0.44, 5 * s, 0, 0, TAU); ctx.fill();
      // plant
      const by = y0 + 2 * s, wind = windNow, flowers = [];
      P.stems.forEach(st => {
        const L = st.len * s * 1.05, sx = x + st.ox * topW, sway = (Math.sin(time * 1.4 + st.ph) * 0.7 + 0.9) * wind * 12 * s * (st.len / 100);
        const tx = sx + Math.sin(st.ang) * L + sway, ty = by - Math.cos(st.ang) * L * 0.92, cx = sx + Math.sin(st.ang) * L * 0.2 + st.bend * L * 0.5 + sway * 0.3, cy = by - L * 0.6;
        ctx.strokeStyle = P.kind === 'fern' ? '#3f7d3f' : '#3b6b34'; ctx.lineWidth = Math.max(1.2, (P.kind === 'fern' ? 1.6 : 2.2) * s); ctx.beginPath(); ctx.moveTo(sx, by); ctx.quadraticCurveTo(cx, cy, tx, ty); ctx.stroke();
        for (let j = 1; j <= st.lv; j++) {
          const t = j / (st.lv + (P.kind === 'fern' ? 0.5 : 1)), lx = bez(sx, cx, tx, t), ly = bez(by, cy, ty, t), tgx = 2 * (1 - t) * (cx - sx) + 2 * t * (tx - cx), tgy = 2 * (1 - t) * (cy - by) + 2 * t * (ty - cy), a = Math.atan2(tgx, -tgy) + (j % 2 ? 1 : -1) * (P.kind === 'fern' ? 1.25 : 0.95);
          const ls = (P.kind === 'fern' ? 13 : P.kind === 'tulsi' ? 12 : 19) * s * (1 - t * 0.35); tf(lx, ly, a, 1, 1); ctx.drawImage(FG.leaf[(st.v + j) % 3], -ls / 2, -ls / 2 - ls * 0.2, ls, ls);
        }
        resetTf();
        if (P.kind !== 'fern') flowers.push([tx, ty, st]);
      });
      flowers.forEach(([fx, fy, st]) => {
        const sp = P.kind === 'marigold' ? FG.mari[st.v % 2] : P.kind === 'rose' ? FG.rose[st.v % 3] : FG.tulsi, fs = (P.kind === 'marigold' ? 32 : P.kind === 'rose' ? 36 : 15) * s;
        tf(fx, fy, Math.sin(time * 1.4 + st.ph) * wind * 0.15 + st.ang * 0.3, 1, 1); ctx.drawImage(sp, -fs / 2, -fs / 2, fs, fs);
      });
      resetTf();
    });
  }

  /* ---------- petals & fireflies ---------- */
  function spawnPetal(burst, bx, by) {
    const pal = sprites.fall; if (!pal.length) return;
    const p = { sp: pal[Math.floor(Math.random() * pal.length)], size: 9 + Math.random() * 10, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 3, ph: Math.random() * TAU, vx: 0, vy: 0, amb: !burst, spd: 0.7 + Math.random() * 0.6 };
    if (burst) { p.x = bx; p.y = by; const a = Math.random() * TAU, v = 60 + Math.random() * 190; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v - 60; }
    else {
      const cand = nodes.length ? nodes[Math.floor(Math.random() * nodes.length)] : null;
      if (cand && cand.prog > 0.9 && Math.random() < 0.75) { p.x = cand.sx + (Math.random() - .5) * 40; p.y = cand.sy + (Math.random() - .5) * 30; }
      else { p.x = Math.random() * (W + 200) - 100; p.y = -20; }
      ambCount++;
    }
    petals.push(p);
  }
  function updatePetals(dt) {
    const target = Math.round(S().petals * (S().reduce ? 0.3 : 1)), fall = S().fall / 50;
    let spawn = 0; while (ambCount < target && spawn < 2) { spawnPetal(false); spawn++; }
    const wf = windNow * 55;
    for (let i = petals.length - 1; i >= 0; i--) {
      const p = petals[i];
      p.vx += ((wf + Math.sin(time * 0.6 + p.ph) * 12) - p.vx) * dt * 0.9;
      p.vy += ((34 + 30 * p.spd) * fall - p.vy) * dt * 1.1;
      p.x += (p.vx + Math.sin(time * 1.8 + p.ph) * 20) * dt; p.y += p.vy * dt; p.rot += p.vr * dt * (1 + windNow);
      const gone = p.y > floorY + floorH * 0.7 || p.x > W + 80 || p.x < -120 || p.y < -200;
      if (gone || (p.amb && ambCount > target + 3)) { if (p.amb) ambCount--; petals.splice(i, 1); }
    }
  }
  function drawPetals() {
    for (const p of petals) { const s = p.size; tf(p.x, p.y, p.rot, 1, Math.cos(time * 2.4 + p.ph) * 0.8 + 0.2); ctx.drawImage(p.sp, -s / 2, -s / 2, s, s); }
    resetTf();
  }
  function drawFlies(dt) {
    const a = themeT * (S().fireflies ? 1 : 0); if (a < 0.02) return;
    while (flies.length < 26) flies.push({ x: Math.random() * W, y: H * (0.2 + Math.random() * 0.7), ph: Math.random() * TAU, sp: 0.3 + Math.random() * 0.6 });
    ctx.globalCompositeOperation = 'lighter';
    for (const f of flies) {
      f.x += Math.cos(time * f.sp + f.ph) * 14 * dt * motion() + windNow * 6 * dt; f.y += Math.sin(time * f.sp * 1.3 + f.ph) * 10 * dt * motion();
      if (f.x > W + 20) f.x = -20; if (f.x < -20) f.x = W + 20; f.y = clamp(f.y, 60, floorY);
      ctx.globalAlpha = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2 + f.ph * 3))) * a; ctx.drawImage(fireflyGlow, f.x - 13, f.y - 13, 26, 26);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  function drawLampGlow() {
    const s = S(); if (s.lampMode === 'off' || lampLevel < 0.02) return;
    const col = lampCol(), spr = glowSprite(col), gk = s.lampGlow / 100, R = Math.min(W, H) * (0.5 + 0.25 * gk);
    ctx.globalCompositeOperation = 'lighter';
    lampPos().forEach((p, i) => {
      const fl = 0.78 + 0.12 * Math.sin(time * 6.5 + i * 2) + 0.06 * Math.sin(time * 13.7 + i);
      ctx.globalAlpha = clamp(lampLevel * gk * 0.26 * fl, 0, 1); const sk = mobile ? 0.78 : 1.05;
      ctx.drawImage(spr, p.x + 30 * sk - R, p.y + 8 * sk - R, R * 2, R * 2);
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- frame ---------- */
  let CUR = null;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!W || !trunk) return;
    const t = ts / 1000; let dt = Math.min(0.05, t - lastT || 0.016); lastT = t;
    if (document.hidden) return;
    const s = S(); time += dt; clock += dt * s.growth * (s.reduce ? 2 : 1);
    const want = s.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 1 : 0) : (s.theme === 'night' ? 1 : 0);
    if (Math.abs(themeT - want) > 0.001) { themeT += clamp(want - themeT, -dt / 1.4, dt / 1.4); wallDirty = true; document.documentElement.dataset.theme = want ? 'night' : 'day'; }
    const lt = lampTarget(); if (Math.abs(lampLevel - lt) > 0.004) { lampLevel += clamp(lt - lampLevel, -dt * 2.2, dt * 2.2); wallDirty = true; }
    if (wallDirty) renderWall();
    const e = 1 - Math.exp(-dt * 5);
    view.cs += (view.ts - view.cs) * e; view.cox += (view.tox - view.cox) * e; view.coy += (view.toy - view.coy) * e;
    view.zoom += (view.tzoom - view.zoom) * e; view.panx += (view.tpanx - view.panx) * e; view.pany += (view.tpany - view.pany) * e;
    const pe = 1 - Math.exp(-dt * 3); par.x += (par.tx - par.x) * pe; par.y += (par.ty - par.y) * pe;
    nodes.forEach(n => { const k = 1 - Math.exp(-dt * 3.2); n.x += (n.tx - n.x) * k; n.y += (n.ty - n.y) * k; });
    updateWind(dt); sway(); project();
    const T = themeT, pal = { ink: mixc(BARK.day.ink, BARK.night.ink, T), pill: mixc(BARK.day.pill, BARK.night.pill, T) };
    const bc = k => mixc(BARK.day[k], BARK.night[k], T);
    CUR = { edge: rgb(bc('edge')), mid: rgb(bc('mid')), hi: rgb(bc('hi'), 0.65), spec: rgb(bc('spec'), 0.4), under: rgb(bc('edge'), 0.4), grain: rgb(bc('edge'), 0.3), lent: rgb(bc('lent'), 0.5), collar: rgb(bc('edge'), 0.38) };
    const dp = s.reduce ? 0 : s.parallax / 50, shP = s.shadow / 50, detail = s.bark / 50;

    ctx = mainCtx; offX = 0; offY = 0; resetTf(); ctx.clearRect(0, 0, W, H);
    ctx.drawImage(wall, -14 - par.x * 7 * dp, -10 - par.y * 5 * dp, W + 28, H + 20);
    offX = -par.x * 13 * dp; offY = -par.y * 8 * dp; treeOff = { x: offX, y: offY }; resetTf();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (shP > 0) nodes.forEach(n => drawShadow(n, shP));
    drawRoots(CUR, shP);
    nodes.forEach(n => drawBark(n, CUR, detail));
    if (chain.size) {
      ctx.save(); ctx.shadowColor = 'rgba(255,205,100,.9)'; ctx.shadowBlur = 14; const pulse = 0.55 + 0.25 * Math.sin(time * 3);
      chain.forEach(id => { const n = byId.get(id); if (!n || n.N < 1) return; path(n, 0, 0); ctx.strokeStyle = `rgba(255,214,120,${pulse})`; ctx.lineWidth = Math.max(2, n.avgW * 0.4); ctx.stroke(); });
      ctx.restore();
    }
    nodes.forEach(drawDecor);
    nodes.forEach(n => drawMarker(n, pal));
    // foreground layer (pots + flowers), dimmed at night in one pass
    if (s.pots) {
      offX = -par.x * 28 * dp; offY = -par.y * 15 * dp;
      if (fgCanvas.width !== canvas.width || fgCanvas.height !== canvas.height) { fgCanvas.width = canvas.width; fgCanvas.height = canvas.height; }
      ctx = fgCtx; resetTf(); ctx.clearRect(-60, -60, W + 120, H + 120); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, fgCanvas.width, fgCanvas.height); resetTf();
      drawFg(); ctx = mainCtx; offX = 0; offY = 0; resetTf();
      if (T > 0.01 && 'filter' in ctx) ctx.filter = `brightness(${1 - 0.55 * T}) saturate(${1 - 0.25 * T})`;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(fgCanvas, 0, 0); ctx.filter = 'none'; resetTf();
    }
    offX = 0; offY = 0; resetTf();
    drawLampGlow();
    offX = -par.x * 18 * dp; offY = -par.y * 10 * dp; resetTf();
    updatePetals(dt); drawPetals(); offX = 0; offY = 0; resetTf(); drawFlies(dt);
  }

  /* ---------- interaction ---------- */
  function hit(x, y) {
    x -= treeOff.x; y -= treeOff.y;
    for (let i = nodes.length - 1; i >= 0; i--) { const n = nodes[i]; for (const h of n.hits) if (Math.hypot(x - h.x, y - h.y) <= h.r * 1.15) return h; }
    return null;
  }
  function hitTrunk(x, y) {
    x -= treeOff.x; y -= treeOff.y; const c = trunk.children[0]; if (!c) return false;
    const w = wpx(trunk.w) * 0.8 + 6, ax = trunk.sx, ay = trunk.sy, bx = c.sx, by = c.sy, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1); return Math.hypot(x - (ax + dx * t), y - (ay + dy * t)) < w;
  }
  function select(id, opts) {
    selectedId = id; id ? buildChain() : chain.clear();
    const n = id ? byId.get(id) : null; let p = null;
    if (n) p = n.p.id === id ? n.p : (n.sp && n.sp.id === id ? n.sp : n.p);
    api.onSelect && api.onSelect(p, opts || {});
  }
  function burst(x, y, n = 22) { for (let i = 0; i < n && petals.length < 500; i++) spawnPetal(true, x, y); }
  function doGust(a = 1.5) { gust = Math.max(gust, a); FT.audio.whoosh(a); }
  function shake() { doGust(1.9); for (let i = 0; i < 30; i++) { const n = nodes[Math.floor(Math.random() * nodes.length)]; if (n) spawnPetal(true, n.sx + (Math.random() - .5) * 30, n.sy); } }
  function zoomAt(px, py, f) {
    const z0 = view.tzoom, z1 = clamp(z0 * f, 0.5, 4), cx = W / 2, cy = H / 2;
    const Sx = (px - view.tpanx - cx) / z0 + cx, Sy = (py - view.tpany - cy) / z0 + cy;
    view.tzoom = z1; view.tpanx = px - cx - (Sx - cx) * z1; view.tpany = py - cy - (Sy - cy) * z1;
  }
  function focus(id) {
    const n = byId.get(id); if (!n) return;
    const z = 1.7, cx = W / 2, cy = H / 2, Sx = view.tox + n.tx * view.ts, Sy = view.toy + n.ty * view.ts;
    view.tzoom = z; view.tpanx = -(Sx - cx) * z; view.tpany = H * 0.4 - cy - (Sy - cy) * z;
  }
  function resetView() { view.tzoom = 1; view.tpanx = 0; view.tpany = 0; }

  const pts = new Map(); let drag = null, pinch = null, lastPt = null;
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, px: view.tpanx, py: view.tpany, moved: false };
    else if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: view.tzoom }; if (drag) drag.moved = true; }
  });
  window.addEventListener('pointermove', e => { par.tx = (e.clientX / (W || 1) - 0.5) * 2; par.ty = (e.clientY / (H || 1) - 0.5) * 2; });
  canvas.addEventListener('pointermove', e => {
    const now = performance.now();
    if (lastPt) { const sp = Math.hypot(e.clientX - lastPt.x, e.clientY - lastPt.y) / Math.max(8, now - lastPt.t); if (sp > 0.6 && !drag) gust = Math.min(1.3, gust + sp * 0.04); }
    lastPt = { x: e.clientX, y: e.clientY, t: now };
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.z * d / pinch.d / view.tzoom); return; }
    if (drag && pts.size === 1) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
      if (drag.moved) { view.tpanx = view.panx = drag.px + dx; view.tpany = view.pany = drag.py + dy; canvas.style.cursor = 'grabbing'; }
    } else if (e.pointerType === 'mouse') {
      const h = hit(e.clientX, e.clientY), id = h ? h.id : null;
      if (id !== hoverId) { hoverId = id; canvas.style.cursor = id ? 'pointer' : 'grab'; }
    }
  });
  function endPtr(e) {
    const was = pts.size; pts.delete(e.pointerId);
    if (was === 1 && drag && !drag.moved && e.type === 'pointerup') click(e.clientX, e.clientY);
    if (pts.size < 2) pinch = null; if (!pts.size) { drag = null; canvas.style.cursor = hoverId ? 'pointer' : 'grab'; }
  }
  canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  function click(x, y) {
    const h = hit(x, y);
    if (h) { select(h.id); FT.audio.pluck(2 + Math.floor(h01(h.id, 7) * 5), 0.2); burst(h.x + treeOff.x, h.y + treeOff.y, 8); }
    else if (hitTrunk(x, y)) { shake(); select(null); }
    else { select(null); burst(x, y, 20); FT.audio.chime(); }
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2); W = window.innerWidth; H = window.innerHeight; mobile = W < 760;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR); canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    fgCanvas.width = canvas.width; fgCanvas.height = canvas.height; pat.key = '';
    computeFit(); lampLevel = lampTarget(); renderWall();
  }
  window.addEventListener('resize', resize);

  Object.assign(api, {
    start() { resize(); ensureSprites(); canvas.style.cursor = 'grab'; requestAnimationFrame(frame); },
    setPeople(p) { ensureSprites(); setPeople(p); },
    select, focus, resetView, burst, shake, gust: doGust,
    zoomBy(f) { zoomAt(W / 2, H / 2, f); },
    replay() { clock = -0.3; nodes.forEach(n => { n.popped = false; }); schedule(true); },
    refreshDecor() { sprites.season = null; ensureSprites(); nodes.forEach(genDecor); },
    refreshWall() { pat.key = ''; wallDirty = true; },
    randomId() { const v = nodes.filter(n => n.prog >= 1); const n = v[Math.floor(Math.random() * v.length)]; return n ? n.p.id : null; },
    selectedId() { return selectedId; }
  });
  return api;
})();
