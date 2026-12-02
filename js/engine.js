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
  let q = 0; const QDPR = [1.5, 1, 1, 1], QGL = [1100, 900, 700, 520], QPET = [1, .6, .35, .2];
  function initialQ() { const pf = S().perf; if (pf === 'high') return 0; if (pf === 'low') return 2; return (window.innerWidth < 760 || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4) ? 1 : 0; }
  const motion = () => S().reduce ? 0.3 : 1;

  /* ---------- sprites ---------- */
  function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  const hexRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  function flowerSprite(col) {   // cherry blossom, shaded petals with veins, filaments and anthers
    const c = mkCanvas(128, 128), g = c.getContext('2d'), base = hexRgb(col); g.translate(64, 64);
    for (let i = 0; i < 5; i++) {
      g.save(); g.rotate(i * TAU / 5 + 0.12);
      const pg = g.createRadialGradient(0, -6, 2, 0, -30, 36);
      pg.addColorStop(0, '#d9456f'); pg.addColorStop(.22, rgb(mixc(base, [236, 96, 140], .55))); pg.addColorStop(.65, col); pg.addColorStop(1, 'rgba(255,255,255,.97)');
      g.beginPath(); g.moveTo(0, -5); g.bezierCurveTo(24, -14, 27, -50, 7, -57); g.lineTo(0, -49); g.lineTo(-7, -57); g.bezierCurveTo(-27, -50, -24, -14, 0, -5);
      g.shadowColor = 'rgba(110,20,50,.4)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.fillStyle = pg; g.fill(); g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(190,60,100,.38)'; g.lineWidth = .9; for (const a of [-.4, 0, .4]) { g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(a * 22, -28, a * 15, -46); g.stroke(); }
      const hl = g.createLinearGradient(-14, -40, 14, -20); hl.addColorStop(0, 'rgba(255,255,255,.5)'); hl.addColorStop(.5, 'rgba(255,255,255,0)'); g.fillStyle = hl; g.fill();
      g.restore();
    }
    const cg = g.createRadialGradient(0, 0, 0, 0, 0, 10); cg.addColorStop(0, '#b0c24a'); cg.addColorStop(.5, '#e9a0b8'); cg.addColorStop(1, 'rgba(210,60,100,0)'); g.fillStyle = cg; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill();
    for (let i = 0; i < 16; i++) {
      const a = i * TAU / 16 + .2, L = 15 + (i % 3) * 3, x = Math.cos(a) * L, y = Math.sin(a) * L;
      g.strokeStyle = 'rgba(230,120,150,.9)'; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.cos(a) * 4, Math.sin(a) * 4); g.lineTo(x, y); g.stroke();
      const ag = g.createRadialGradient(x - .6, y - .6, 0, x, y, 2.8); ag.addColorStop(0, '#fff6c0'); ag.addColorStop(1, '#d8a020'); g.fillStyle = ag; g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill();
    }
    return c;
  }
  function leafSprite(col) {   // serrated leaf, lit gradient, midrib + side veins, translucent edge
    const c = mkCanvas(128, 128), g = c.getContext('2d'), b = hexRgb(col); g.translate(64, 64);
    const pts = [], N = 40;
    for (let side = 1; side >= -1; side -= 2) for (let i = 0; i <= N; i++) { const t = side > 0 ? i / N : 1 - i / N, y = -58 + t * 112, hw = 27 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9) + ((i % 2) ? 1.6 : 0) * Math.sin(Math.PI * t); pts.push([side * hw, y]); }
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
    const lg = g.createLinearGradient(0, 56, 0, -58); lg.addColorStop(0, rgb(shade(b, .55))); lg.addColorStop(.5, rgb(b)); lg.addColorStop(1, rgb(shade(b, 1.22)));
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.fillStyle = lg; g.fill(); g.shadowColor = 'transparent';
    g.save(); g.clip();
    const sg = g.createLinearGradient(-26, 0, 26, 0); sg.addColorStop(0, 'rgba(0,0,0,.25)'); sg.addColorStop(.45, 'rgba(255,255,255,.14)'); sg.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = sg; g.fillRect(-30, -60, 60, 120);
    g.strokeStyle = rgb(shade(b, 1.5), .55); g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, 56); g.lineTo(0, -54); g.stroke();
    g.strokeStyle = rgb(shade(b, 1.4), .32); g.lineWidth = 1;
    for (let i = 0; i < 8; i++) { const y = 46 - i * 12; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(sd * 12, y - 6, sd * 24, y - 18); g.stroke(); } }
    g.restore(); return c;
  }
  function petalSprite(col) {
    const c = mkCanvas(48, 48), g = c.getContext('2d'), b = hexRgb(col); g.translate(24, 24);
    g.beginPath(); g.moveTo(0, -20); g.bezierCurveTo(17, -13, 16, 14, 3, 19); g.lineTo(0, 15); g.lineTo(-3, 19); g.bezierCurveTo(-16, 14, -17, -13, 0, -20);
    const pg = g.createLinearGradient(0, 18, 0, -20); pg.addColorStop(0, rgb(mixc(b, [200, 70, 110], .5))); pg.addColorStop(.5, col); pg.addColorStop(1, 'rgba(255,255,255,.95)');
    g.shadowColor = 'rgba(0,0,0,.22)'; g.shadowBlur = 3; g.fillStyle = pg; g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(190,70,110,.3)'; g.lineWidth = .7; g.beginPath(); g.moveTo(0, 14); g.quadraticCurveTo(2, 0, 0, -12); g.stroke(); return c;
  }
  function marigoldSprite(cols) {   // layered ruffled petals, dark base to bright tip
    const c = mkCanvas(128, 128), g = c.getContext('2d'); g.translate(64, 64);
    [[54, 20, 0], [44, 17, 1], [34, 14, 2], [24, 11, 1], [14, 8, 3]].forEach(([r, n, ci], ring) => {
      for (let i = 0; i < n; i++) {
        g.save(); g.rotate(i * TAU / n + ring * .35); g.translate(0, -r * .55);
        const cc = hexRgb(cols[ci % cols.length]), pg = g.createLinearGradient(0, r * .3, 0, -r * .42);
        pg.addColorStop(0, rgb(shade(cc, .55))); pg.addColorStop(.6, rgb(cc)); pg.addColorStop(1, rgb(shade(cc, 1.18)));
        g.beginPath(); g.ellipse(0, 0, r * .2 + 3, r * .36 + 3, 0, 0, TAU); g.shadowColor = 'rgba(90,30,0,.45)'; g.shadowBlur = 4; g.fillStyle = pg; g.fill(); g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(120,50,0,.28)'; g.lineWidth = .8; g.beginPath(); g.moveTo(0, r * .3); g.lineTo(0, -r * .3); g.stroke(); g.restore();
      }
    });
    return c;
  }
  function roseSprite(base, light) {
    const c = mkCanvas(128, 128), g = c.getContext('2d'), b = hexRgb(base), l = hexRgb(light); g.translate(64, 64);
    for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * TAU / 6 + .2); const pg = g.createRadialGradient(0, -34, 4, 0, -34, 30); pg.addColorStop(0, rgb(shade(b, .8))); pg.addColorStop(.7, light); pg.addColorStop(1, rgb(shade(l, 1.1))); g.beginPath(); g.ellipse(0, -34, 22, 26, 0, 0, TAU); g.shadowColor = 'rgba(60,0,20,.45)'; g.shadowBlur = 5; g.fillStyle = pg; g.fill(); g.shadowColor = 'transparent'; g.restore(); }
    for (let k = 0; k < 3; k++) { g.save(); g.rotate(k * 2.1); const pg = g.createRadialGradient(0, -14, 2, 0, -14, 22); pg.addColorStop(0, rgb(shade(b, .6))); pg.addColorStop(1, base); g.beginPath(); g.ellipse(0, -14, 16, 18, 0, 0, TAU); g.fillStyle = pg; g.shadowColor = 'rgba(60,0,20,.5)'; g.shadowBlur = 4; g.fill(); g.shadowColor = 'transparent'; g.restore(); }
    g.strokeStyle = 'rgba(50,0,20,.5)'; g.lineWidth = 1.5; for (let r = 3; r <= 12; r += 3) { g.beginPath(); g.arc(0, 0, r, r * .5, r * .5 + TAU * .7); g.stroke(); }
    g.globalCompositeOperation = 'source-atop'; const hg = g.createRadialGradient(-10, -12, 1, -10, -12, 40); hg.addColorStop(0, 'rgba(255,255,255,.35)'); hg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = hg; g.fillRect(-64, -64, 128, 128);
    return c;
  }
  function tulsiSprite() {   // purple whorled flower spike
    const c = mkCanvas(64, 96), g = c.getContext('2d'); g.translate(32, 90);
    for (let w = 0; w < 7; w++) for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + w * .9, y = -w * 11, x = Math.cos(a) * (7 - w * .6); const pg = g.createRadialGradient(x - 1, y - 1, .5, x, y, 5); pg.addColorStop(0, '#e6d4fa'); pg.addColorStop(1, '#8e62c8'); g.fillStyle = pg; g.beginPath(); g.ellipse(x, y, 5.5 - w * .3, 3.6, a, 0, TAU); g.fill(); }
    return c;
  }
  function blurred(c) { const t = mkCanvas(c.width >> 2, c.height >> 2); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); const o = mkCanvas(c.width, c.height), g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, o.width, o.height); return o; }
  let FG = null;
  function ensureFg() {
    if (FG) return;
    FG = { leaf: ['#244f2c', '#2f6a38', '#3d7a3c', '#4f8f47', '#5f9e4c', '#78b058'].map(leafSprite), mari: [marigoldSprite(['#f59a1b', '#ffb534', '#ffc94d', '#e57d0e']), marigoldSprite(['#ffc933', '#ffd966', '#ffb000', '#f59a1b'])],
      rose: [roseSprite('#b3123f', '#e8456f'), roseSprite('#d8346a', '#ff8fb3'), roseSprite('#e8e0d0', '#fffaf0')], tulsi: tulsiSprite() };
  }
  function ensureSprites() {
    const s = S().season; if (sprites.season === s) return;
    const cfg = SEASONS[s];
    const dec = cfg.cols.map(cfg.decor === 'flower' ? flowerSprite : leafSprite);
    sprites = { season: s, decor: dec.concat(dec.map(blurred)), fall: cfg.fall.map(c => cfg.decor === 'leaf' && s === 'autumn' ? leafSprite(c) : petalSprite(c)) };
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
  function lampPos() { const y = floorY * (mobile ? 0.26 : 0.4), xs = mobile ? [W * 0.085, W * 0.915] : [W * 0.115, W * 0.885]; return xs.map(x => ({ x, y })); }
  function lampCol() { return LAMPC[S().lampColor] || LAMPC.warm; }
  function lampTarget() { const m = S().lampMode; return m === 'on' ? 1 : m === 'off' ? 0 : themeT; }
  const lampCache = {};
  function lampSprite(L, name) {   // brass wall lantern: brushed metal, frosted glass, filament
    const q = Math.round(L * 12), key = name + q; if (lampCache[key]) return lampCache[key];
    const col = LAMPC[name] || LAMPC.warm, SC = 2, w = 160, h = 240, c = mkCanvas(w * SC, h * SC), g = c.getContext('2d'), lv = q / 12;
    g.scale(SC, SC); g.translate(44, 120);
    const metal = (x0, x1, dark, mid, light) => { const m = g.createLinearGradient(x0, 0, x1, 0); m.addColorStop(0, dark); m.addColorStop(.18, mid); m.addColorStop(.38, light); m.addColorStop(.6, mid); m.addColorStop(1, dark); return m; };
    g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 12; g.shadowOffsetX = -5; g.shadowOffsetY = 7;
    g.fillStyle = metal(-12, 12, '#3a2810', '#a07a3a', '#f0d890'); g.beginPath(); g.roundRect(-12, -46, 24, 92, 9); g.fill(); g.restore();
    g.strokeStyle = 'rgba(255,240,190,.5)'; g.lineWidth = 1; g.beginPath(); g.roundRect(-10.5, -44.5, 21, 89, 8); g.stroke();
    [-37, 37].forEach(y => { const sg = g.createRadialGradient(-1, y - 1, .5, 0, y, 4); sg.addColorStop(0, '#fff2c0'); sg.addColorStop(1, '#6a4a18'); g.fillStyle = sg; g.beginPath(); g.arc(0, y, 3.6, 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-2.4, y + 1); g.lineTo(2.4, y - 1); g.stroke(); });
    const arm = (wd, sty) => { g.strokeStyle = sty; g.lineWidth = wd; g.lineCap = 'round'; g.beginPath(); g.moveTo(8, 0); g.bezierCurveTo(26, 0, 30, 10, 52, 10); g.stroke(); };
    g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 8; g.shadowOffsetX = -4; g.shadowOffsetY = 6; arm(9, '#4a3414'); g.restore(); arm(7, '#9a7432'); arm(3, '#f4dc98');
    g.translate(62, 0);
    const gw = 40, gt = -48, gb = 26, glass = g.createLinearGradient(-gw / 2, 0, gw / 2, 0);
    const off = [170, 180, 188], on = mixc(col, [255, 252, 238], 0.45), edge = mixc(off, col.map(v => v * .85), lv), cen = mixc([214, 222, 228], on, lv);
    glass.addColorStop(0, rgb(shade(edge, .75))); glass.addColorStop(.25, rgb(edge)); glass.addColorStop(.5, rgb(cen)); glass.addColorStop(.78, rgb(edge)); glass.addColorStop(1, rgb(shade(edge, .62)));
    g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 8; g.shadowOffsetX = -3; g.shadowOffsetY = 5; g.fillStyle = glass; g.beginPath(); g.roundRect(-gw / 2, gt, gw, gb - gt, [5, 5, 11, 11]); g.fill(); g.restore();
    if (lv > .02) { const bg = g.createRadialGradient(0, -8, 1, 0, -8, 38); bg.addColorStop(0, `rgba(255,255,245,${.95 * lv})`); bg.addColorStop(.3, rgb(col, .75 * lv)); bg.addColorStop(1, rgb(col, 0)); g.globalCompositeOperation = 'screen'; g.fillStyle = bg; g.beginPath(); g.roundRect(-gw / 2, gt, gw, gb - gt, [5, 5, 11, 11]); g.fill(); g.globalCompositeOperation = 'source-over'; }
    g.fillStyle = lv > .1 ? `rgba(255,255,235,${.5 + .5 * lv})` : 'rgba(235,235,225,.55)'; g.beginPath(); g.ellipse(0, -8, 8, 13, 0, 0, TAU); g.fill();
    g.strokeStyle = `rgba(255,170,60,${.3 + .7 * lv})`; g.lineWidth = 1; g.beginPath(); g.moveTo(-3, 2); g.lineTo(-2, -12); g.moveTo(3, 2); g.lineTo(2, -12); g.stroke();
    const rf = g.createLinearGradient(-gw / 2 + 4, 0, -gw / 2 + 11, 0); rf.addColorStop(0, 'rgba(255,255,255,0)'); rf.addColorStop(.5, 'rgba(255,255,255,.6)'); rf.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rf; g.fillRect(-gw / 2 + 4, gt + 6, 7, gb - gt - 18);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(gw / 2 - 9, gt + 8, 2.4, gb - gt - 22);
    g.fillStyle = metal(0, 5, '#4a3414', '#b08a3c', '#f6e0a0'); [-gw / 2 - 1.5, gw / 2 - 2.5].forEach(x => g.fillRect(x, gt + 2, 4, gb - gt - 2));
    g.fillStyle = metal(-3, 3, '#4a3414', '#b08a3c', '#f6e0a0'); g.fillRect(-1.5, gt + 3, 3, gb - gt - 4);
    g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6; g.shadowOffsetY = 3; g.fillStyle = metal(-26, 26, '#3a2810', '#b08a3c', '#f6e0a0'); g.beginPath(); g.moveTo(-26, gt + 2); g.lineTo(26, gt + 2); g.lineTo(11, gt - 18); g.lineTo(-11, gt - 18); g.closePath(); g.fill(); g.restore();
    const fg = g.createRadialGradient(-1.5, gt - 25, 1, 0, gt - 23, 6); fg.addColorStop(0, '#fff0b8'); fg.addColorStop(1, '#6a4a18'); g.fillStyle = fg; g.beginPath(); g.arc(0, gt - 23, 5, 0, TAU); g.fill();
    g.fillStyle = metal(-22, 22, '#3a2810', '#a07a3a', '#f0d890'); g.beginPath(); g.moveTo(-23, gb - 2); g.lineTo(23, gb - 2); g.quadraticCurveTo(20, gb + 16, 0, gb + 18); g.quadraticCurveTo(-20, gb + 16, -23, gb - 2); g.fill();
    g.strokeStyle = 'rgba(255,240,190,.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-22, gb - 1); g.lineTo(22, gb - 1); g.stroke();
    return (lampCache[key] = c);
  }
  function drawLamps() {
    const sk = mobile ? 0.78 : 1.05, spr = lampSprite(lampLevel, S().lampColor);
    lampPos().forEach((p, i) => { ctx.save(); ctx.translate(p.x, p.y); ctx.scale(i ? -sk : sk, sk); ctx.drawImage(spr, -44, -120, 160, 240); ctx.restore(); });
  }
  function drawSkirting() {
    const fy = floorY, h = 16, dim = 1 - 0.5 * themeT;
    const g = ctx.createLinearGradient(0, fy - h, 0, fy); g.addColorStop(0, rgb(shade([246, 242, 234], dim))); g.addColorStop(.12, rgb(shade([252, 250, 244], dim))); g.addColorStop(.5, rgb(shade([232, 226, 214], dim))); g.addColorStop(1, rgb(shade([196, 188, 174], dim)));
    ctx.fillStyle = g; ctx.fillRect(0, fy - h, W, h); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(0, fy - h, W, 1.5); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, fy - 3, W, 1);
    const sg = ctx.createLinearGradient(0, fy, 0, fy + 16); sg.addColorStop(0, 'rgba(0,0,0,.4)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sg; ctx.fillRect(0, fy, W, 16);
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
    nodes.forEach(n => { n.w = 7 * Math.sqrt(n.lc) + 4.5; });
    trunk.w = 7 * Math.sqrt(trunk.lc) + 13;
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
    const hasK = n.children.length, w0 = wpx(hasK ? n.w * 1.15 : n.w * 1.25), w1 = wpx(hasK ? n.w * 0.9 : n.w * 0.34), N = w0 > 9 ? 12 : 7;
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
    if (q < 1) { ctx.strokeStyle = `rgba(28,14,10,${0.07 * sh})`; path(n, -18 * view.k * .6 - 6, 16 * view.k * .6 + 6); ctx.lineWidth = a * 1.7; ctx.stroke(); }
    ctx.strokeStyle = `rgba(28,14,10,${0.2 * sh})`; path(n, -6, 7); ctx.lineWidth = a * 1.15; ctx.stroke();
  }
  let barkImg = null, barkPat = null, clayImg = null, clayPat = null;
  function loadAssets() { const b = new Image(); b.onload = () => { barkImg = b; }; b.src = 'assets/tex/bark_diff.webp'; const c = new Image(); c.onload = () => { clayImg = c; potCache.clear(); }; c.src = 'assets/tex/clay_diff.webp'; }
  function useBark(n, sc0) {
    if (!barkImg) return null; if (!barkPat) barkPat = mainCtx.createPattern(barkImg, 'repeat'); if (!barkPat) return null;
    const ang = Math.atan2(n.py[n.N] - n.py[0], n.px[n.N] - n.px[0]) - Math.PI / 2, sc = sc0 || clamp(n.avgW / 85, 0.07, 0.8);
    const m = new DOMMatrix(); m.translateSelf(n.px[0], n.py[0]); m.rotateSelf(ang * 180 / Math.PI); m.scaleSelf(sc, sc); barkPat.setTransform(m); return barkPat;
  }
  function drawBark(n, C, detail) {
    if (n.N < 1) return;
    const a = n.avgW;
    if (n.parent !== trunk && a > 3) { ctx.fillStyle = C.collar; ctx.beginPath(); ctx.ellipse(n.px[0], n.py[0], n.w0 * 0.62, n.w0 * 0.5, 0, 0, TAU); ctx.fill(); }
    layer(n, 1.0, 0, 0, C.edge);
    layer(n, 0.86, 0.03, -0.03, C.mid);
    const pat = detail > 0.02 && a >= 2.5 && q < 3 ? useBark(n) : null;
    if (pat) { ctx.globalAlpha = clamp(0.35 + detail * 0.65, 0, 1); layer(n, 0.86, 0.03, -0.03, pat); ctx.globalAlpha = 1; }
    if (themeT > 0.02) layer(n, 0.86, 0.03, -0.03, C.ov);
    if (q >= 2) return;
    if (a >= 3) layer(n, 0.38, 0.22, -0.2, C.hi);
    if (a >= 4.5) { layer(n, 0.34, -0.3, 0.28, C.under); layer(n, 0.12, 0.3, -0.28, C.spec); }
  }
  function drawRoots(C, shP) {
    const x = trunk.sx, y = trunk.sy, w = wpx(trunk.w);
    ctx.lineCap = 'round';
    ctx.fillStyle = `rgba(0,0,0,${0.22 * shP})`; ctx.beginPath(); ctx.ellipse(x, y + 4, w * 2.6, w * 0.4, 0, 0, TAU); ctx.fill();
    const pat = barkImg ? (barkPat || (barkPat = mainCtx.createPattern(barkImg, 'repeat'))) : null;
    if (pat) pat.setTransform(new DOMMatrix().translateSelf(x, y).scaleSelf(0.16, 0.16));
    [[-1, 1.0], [1, 1.1], [-0.55, 0.7], [0.6, 0.75], [-1.6, .5], [1.7, .55]].forEach(([d, s]) => {
      const draw = (lw, col, oy) => { ctx.beginPath(); ctx.moveTo(x + d * w * 0.1, y - w * 0.9); ctx.quadraticCurveTo(x + d * w * 0.7 * s, y - w * 0.15 + oy, x + d * w * 1.9 * s, y + w * 0.12); ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke(); };
      draw(Math.max(2.5, w * 0.5), C.edge, 0); draw(Math.max(1.8, w * 0.38), C.mid, -0.5);
      if (pat) { ctx.globalAlpha = 0.9; draw(Math.max(1.8, w * 0.38), pat, -0.5); ctx.globalAlpha = 1; draw(Math.max(1.8, w * 0.38), C.ov, -0.5); }
      draw(Math.max(1, w * 0.14), C.hi, -w * 0.06);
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
        const lw = clamp(n.avgW * 0.34, 1.4, 7);
        const stroke2 = (x0, y0, cx0, cy0, x1, y1, wd) => { let qx = x0, qy = y0; for (let i = 1; i <= 6; i++) { const tt = i / 6, xx = bez(x0, cx0, x1, tt), yy = bez(y0, cy0, y1, tt), ww = Math.max(0.8, wd * (1 - 0.66 * tt)); ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(xx, yy); ctx.strokeStyle = CUR.edge; ctx.lineWidth = ww + 1; ctx.stroke(); ctx.strokeStyle = CUR.mid; ctx.lineWidth = ww; ctx.stroke(); qx = xx; qy = yy; } };
        stroke2(bx, by, cxp, cyp, ex, ey, lw);
        if (g > 0.5 && q < 2) { // fork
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
        for (let j = 0, nj = q >= 1 ? 2 : 3; j < nj; j++) { const a = w.ph + j * 1.7, r = j ? 8 * k : 0; tf(x + Math.cos(a) * r, y + Math.sin(a) * r, a + Math.sin(time * 2 + w.ph) * 0.2, 1, 1); const s2 = sz * (j ? 0.8 : 1); ctx.drawImage(sprites.decor[(w.v + j) % 4], -s2 / 2, -s2 / 2, s2, s2); }
      }
      resetTf(); ctx.globalAlpha = 1;
    }
    if (!n.decor.length) return;
    const sp = sprites.decor; ctx.globalAlpha = themeT > 0.5 ? 0.94 : 1;
    for (let i = 0; i < n.decor.length; i++) {
      if (q >= 1 && (i & 1)) continue;
      const d = n.decor[i]; const appear = clamp((pr - d.t * 0.8 - 0.1) * 5, 0, 1); if (appear <= 0) continue;
      const t = Math.min(d.t, pr); let x = bez(p.sx, n.cx, n.sx, t), y = bez(p.sy, n.cy, n.sy, t);
      if (d.ox != null) { x += d.ox * k * 0.9; y += d.oy * k * 0.9; }
      else { const tx = 2 * (1 - t) * (n.cx - p.sx) + 2 * t * (n.sx - n.cx), ty = 2 * (1 - t) * (n.cy - p.sy) + 2 * t * (n.sy - n.cy), l = Math.hypot(tx, ty) || 1; x += -ty / l * d.off * k; y += tx / l * d.off * k; }
      const fl = Math.sin(time * 2.2 + d.ph) * (0.25 + wind * 0.4);
      const s = d.size * k * easeBack(appear) * (1 + 0.06 * Math.sin(time * 3 + d.ph)); if (s < 2) continue;
      tf(x + Math.sin(time * 1.6 + d.ph) * wind * 2 * k, y, d.rot + fl, 1, 1);
      ctx.drawImage(sp[d.v + (q < 1 && ((d.ph * 977) | 0) % 4 === 0 ? 4 : 0)], -s / 2, -s / 2, s, s);
    }
    resetTf(); ctx.globalAlpha = 1;
  }

  /* ---------- medallions ---------- */
  const initialHue = id => Math.floor(h01(id, 9) * 360);
  function wrapLabel(txt, maxW, maxLines) {
    const words = txt.split(/\s+/), lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] += '…'; }
    return lines;
  }
  const GD = (hx, k) => rgb(shade(hexRgb(hx), k));
  function cherry(x, y, rr, dim) {
    const g = ctx.createRadialGradient(x - rr * .35, y - rr * .4, rr * .1, x, y, rr * 1.05);
    g.addColorStop(0, rgb(shade([255, 120, 120], dim))); g.addColorStop(.35, rgb(shade([200, 20, 50], dim))); g.addColorStop(1, rgb(shade([80, 4, 20], dim)));
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill(); ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.ellipse(x - rr * .38, y - rr * .42, rr * .28, rr * .16, -.6, 0, TAU); ctx.fill();
  }
  function portrait(p, ix, iy, dead) {   // photo, or a soft studio silhouette when there is no photo
    const img = images.get(p.id);
    if (img && img.complete && img.naturalWidth) {
      const s = Math.max(2 * ix / img.naturalWidth, 2 * iy / img.naturalHeight); if (dead) ctx.filter = 'grayscale(.9) sepia(.3) contrast(1.05)';
      ctx.drawImage(img, -img.naturalWidth * s / 2, -img.naturalHeight * s / 2, img.naturalWidth * s, img.naturalHeight * s); ctx.filter = 'none'; return;
    }
    const h = initialHue(p.id), sat = dead ? 3 : 18, bg = ctx.createRadialGradient(0, -iy * .3, iy * .1, 0, 0, iy * 1.2);
    bg.addColorStop(0, `hsl(${h},${sat}%,74%)`); bg.addColorStop(1, `hsl(${h},${sat + 4}%,46%)`); ctx.fillStyle = bg; ctx.fillRect(-ix, -iy, ix * 2, iy * 2);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = iy * .12; ctx.fillStyle = `hsl(${h},${sat}%,${dead ? 20 : 24}%)`;
    ctx.beginPath(); ctx.ellipse(0, -iy * .14, ix * .27, iy * .31, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-ix * .78, iy); ctx.bezierCurveTo(-ix * .74, iy * .38, -ix * .36, iy * .3, 0, iy * .3); ctx.bezierCurveTo(ix * .36, iy * .3, ix * .74, iy * .38, ix * .78, iy); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  const frameCache = new Map(), plaqueCache = new Map(), labelCache = new Map();
  function clearSpriteCaches() { frameCache.clear(); plaqueCache.clear(); }
  function drawFrameBody(p, r, rx, ry, dim, dead, wood) {
    const stops = dead ? ['#4a423a', '#1c1814', '#6a5e50', '#0e0c0a'] : wood ? ['#b07a48', '#6b3f1e', '#c28a52', '#3d2210'] : ['#f6e3a0', '#b58b32', '#f2d684', '#6c4f14'];
    const f1 = ctx.createLinearGradient(-rx, -ry, rx, ry), f2 = ctx.createLinearGradient(rx, ry, -rx, -ry);
    [0, .33, .62, 1].forEach((o, i) => { f1.addColorStop(o, GD(stops[i], dim)); f2.addColorStop(o, GD(stops[i], dim)); });
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = r * .5; ctx.shadowOffsetX = -r * .18; ctx.shadowOffsetY = r * .3;
    ctx.fillStyle = f1; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.fillStyle = f2; ctx.beginPath(); ctx.ellipse(0, 0, rx * .86, ry * .86, 0, 0, TAU); ctx.fill();
    if (dead) { ctx.strokeStyle = GD('#d9b45a', dim); ctx.lineWidth = Math.max(1, r * .035); ctx.beginPath(); ctx.ellipse(0, 0, rx * .78, ry * .78, 0, 0, TAU); ctx.stroke(); }
    const ix = rx * .72, iy = ry * .72;
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, ix, iy, 0, 0, TAU); ctx.clip();
    portrait(p, ix, iy, dead);
    const is = ctx.createRadialGradient(0, 0, iy * .5, 0, 0, iy * 1.06); is.addColorStop(0, 'rgba(0,0,0,0)'); is.addColorStop(1, 'rgba(0,0,0,.5)'); ctx.fillStyle = is; ctx.fillRect(-ix, -iy, ix * 2, iy * 2);
    const gl = ctx.createLinearGradient(-ix, -iy, ix * .5, iy * .4); gl.addColorStop(0, 'rgba(255,255,255,.34)'); gl.addColorStop(.5, 'rgba(255,255,255,.08)'); gl.addColorStop(.52, 'rgba(255,255,255,0)'); ctx.fillStyle = gl; ctx.fillRect(-ix, -iy, ix * 2, iy * 2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 0, ix, iy, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,220,.62)'; ctx.lineWidth = Math.max(1, r * .05); ctx.beginPath(); ctx.ellipse(0, 0, rx * .97, ry * .97, 0, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 0, rx * .97, ry * .97, 0, Math.PI * .05, Math.PI * .5); ctx.stroke();
    [-1, 1].forEach(sd => { const g = ctx.createRadialGradient(sd * rx * .5 - 1, -ry * .88 - 1, .3, sd * rx * .5, -ry * .88, r * .08); g.addColorStop(0, '#fff2c0'); g.addColorStop(1, '#6a4a18'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sd * rx * .5, -ry * .88, Math.max(1.5, r * .07), 0, TAU); ctx.fill(); });
    if (dead) {   // marigold garland draped on the lower rim + black mourning ribbon
      const sp = [FG.mari[0], FG.mari[1]];
      for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.08 + 0.84 * i / 10), s2 = r * (0.34 + 0.05 * (i % 2)); ctx.drawImage(sp[i % 2], Math.cos(a) * rx * 1.02 - s2 / 2, Math.sin(a) * ry * 1.02 - s2 / 2, s2, s2); }
      for (const sd of [-1, 1]) for (let j = 1; j <= 2; j++) { const s2 = r * .3; ctx.drawImage(sp[j % 2], sd * rx * 1.1 - s2 / 2, -ry * 0.1 + j * r * .22 - s2 / 2, s2, s2); }
      ctx.fillStyle = '#121212'; ctx.beginPath(); ctx.moveTo(rx * .8, -ry * .82); ctx.lineTo(rx * 1.25, -ry * .98); ctx.lineTo(rx * 1.12, -ry * .62); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(rx * .8, -ry * .82); ctx.lineTo(rx * 1.3, -ry * .6); ctx.lineTo(rx * 1.05, -ry * .45); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; ctx.stroke();
    } else if (p.kind === 'leaf') {
      [[.74, -.9, .5, 3], [.98, -.62, -.7, 4]].forEach(([fx, fy, a, v]) => { const sz = r * .6; ctx.save(); ctx.translate(rx * fx, ry * fy); ctx.rotate(a); ctx.drawImage(FG.leaf[v], -sz / 2, -sz * .85, sz, sz * 1.6); ctx.restore(); });
    } else {
      ctx.strokeStyle = rgb(shade([96, 110, 50], dim)); ctx.lineWidth = Math.max(1, r * .045);
      ctx.beginPath(); ctx.moveTo(rx * .7, -ry * .9); ctx.quadraticCurveTo(rx * .95, -ry * .75, rx * 1.02, -ry * .42); ctx.moveTo(rx * .7, -ry * .9); ctx.quadraticCurveTo(rx * 1.2, -ry * .7, rx * 1.28, -ry * .12); ctx.stroke();
      cherry(rx * 1.02, -ry * .36, r * .2, dim); cherry(rx * 1.28, -ry * .06, r * .19, dim);
      const sz = r * .5; ctx.save(); ctx.translate(rx * .72, -ry * .9); ctx.rotate(-.9); ctx.drawImage(FG.leaf[3], -sz / 2, -sz * .85, sz, sz * 1.6); ctx.restore();
    }
  }
  function frameSprite(p, r, dead, wood, dim) {
    const img = images.get(p.id), ready = img && img.complete && img.naturalWidth ? 1 : 0, rr = Math.max(5, Math.round(r));
    const key = [p.id, rr, dead ? 1 : 0, wood ? 1 : 0, Math.round(dim * 16), ready, p.kind].join('|'); let e = frameCache.get(key); if (e) return e;
    if (frameCache.size > 140) frameCache.clear();
    const S0 = Math.ceil(rr * 4.6), c = mkCanvas(Math.ceil(S0 * DPR), Math.ceil(S0 * DPR)), g = c.getContext('2d'), prev = ctx;
    g.scale(DPR, DPR); g.translate(S0 / 2, S0 / 2); ctx = g; ensureFg();
    drawFrameBody(p, rr, rr * 0.84, rr * 1.06, dim, dead, wood); ctx = prev;
    e = { c, S: S0 }; frameCache.set(key, e); return e;
  }
  function labelInfo(name, fs, couple) {
    const key = name + '|' + fs + '|' + couple; let L = labelCache.get(key); if (L) return L;
    mainCtx.font = `700 ${fs}px "Cormorant Garamond", Georgia, 'Noto Sans Devanagari', serif`;
    const lines = (function () { const prev = ctx; ctx = mainCtx; const r = wrapLabel(shortName(name || ''), couple ? 82 : 120, 3); ctx = prev; return r; })();
    let tw = 0; lines.forEach(l => tw = Math.max(tw, mainCtx.measureText(l).width)); tw += 16;
    const lh = fs + 1; L = { lines, tw, lh, th: lines.length * lh + 7, fs }; if (labelCache.size > 300) labelCache.clear(); labelCache.set(key, L); return L;
  }
  function plaqueSprite(L, dead, dim) {
    const key = L.lines.join('~') + '|' + L.fs + '|' + (dead ? 1 : 0) + '|' + Math.round(dim * 16); let e = plaqueCache.get(key); if (e) return e;
    if (plaqueCache.size > 200) plaqueCache.clear();
    const W0 = Math.ceil(L.tw + 24), H0 = Math.ceil(L.th + 24), c = mkCanvas(Math.ceil(W0 * DPR), Math.ceil(H0 * DPR)), g = c.getContext('2d'), prev = ctx;
    g.scale(DPR, DPR); ctx = g; const th = L.th, tw = L.tw, cx = W0 / 2, ly = H0 / 2;
    ctx.font = `700 ${L.fs}px "Cormorant Garamond", Georgia, 'Noto Sans Devanagari', serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const bg = ctx.createLinearGradient(0, ly - th / 2, 0, ly + th / 2); (dead ? ['#4a423a', '#1c1814', '#2a2420'] : ['#f6e3a0', '#c9a24a', '#8a6a24']).forEach((cc, i) => bg.addColorStop(i / 2, GD(cc, dim)));
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 3; ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(cx - tw / 2, ly - th / 2, tw, th, 3); ctx.fill(); ctx.restore();
    ctx.strokeStyle = 'rgba(255,245,200,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(cx - tw / 2 + .5, ly - th / 2 + .5, tw - 1, th - 1, 3); ctx.stroke();
    [-1, 1].forEach(sd => { ctx.fillStyle = 'rgba(60,40,10,.7)'; ctx.beginPath(); ctx.arc(cx + sd * (tw / 2 - 4), ly, 1.2, 0, TAU); ctx.fill(); });
    L.lines.forEach((l, i) => { const yy = ly - th / 2 + 3.5 + L.lh * (i + 0.5) + 0.5; ctx.fillStyle = dead ? 'rgba(0,0,0,.6)' : 'rgba(255,248,210,.6)'; ctx.fillText(l, cx, yy + 1); ctx.fillStyle = dead ? '#e6c872' : 'rgba(52,34,6,.96)'; ctx.fillText(l, cx, yy); });
    ctx = prev; e = { c, W: W0, H: H0 }; plaqueCache.set(key, e); return e;
  }
  function drawMedallion(n, p, cx, cy, r, r0, sel, hov, sw, m, pal, couple) {
    ensureFg();
    const dead = !!p.deceased, wood = p.kind === 'leaf' && !dead, rx = r * 0.84, ry = r * 1.06, dim = 1 - 0.34 * themeT, rot = sw * 0.8;
    if (sel || chain.has(n.id)) { const g = ctx.createRadialGradient(cx, cy, r * .6, cx, cy, r * 2.2); g.addColorStop(0, sel ? 'rgba(255,215,120,.75)' : 'rgba(255,215,120,.4)'); g.addColorStop(1, 'rgba(255,215,120,0)'); ctx.fillStyle = g; ctx.fillRect(cx - r * 2.4, cy - r * 2.4, r * 4.8, r * 4.8); }
    if (dead) { const hg = ctx.createRadialGradient(cx, cy, r * .7, cx, cy, r * 2.3), a = 0.16 + 0.06 * Math.sin(time * 2 + n.seed * 8); hg.addColorStop(0, `rgba(255,236,180,${a})`); hg.addColorStop(1, 'rgba(255,236,180,0)'); ctx.fillStyle = hg; ctx.fillRect(cx - r * 2.4, cy - r * 2.4, r * 4.8, r * 4.8); }
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
    const ax = n.sx - cx, ay = n.sy - cy, cr = Math.cos(-rot), sr = Math.sin(-rot), lx = ax * cr - ay * sr, ly0 = ax * sr + ay * cr;
    ctx.strokeStyle = rgb(shade([130, 100, 66], dim)); ctx.lineWidth = Math.max(1, r * .05); ctx.lineCap = 'round';
    [-1, 1].forEach(sd => { ctx.beginPath(); ctx.moveTo(lx, ly0); ctx.lineTo(sd * rx * .5, -ry * .88); ctx.stroke(); });
    const fsp = frameSprite(p, r, dead, wood, dim); ctx.drawImage(fsp.c, -fsp.S / 2, -fsp.S / 2, fsp.S, fsp.S);
    ctx.restore();
    if (S().labels && m > 0.6) {
      const fs = Math.round(clamp(r0 * 0.54, 11, 15)), L = labelInfo(p.name, fs, couple), spr = plaqueSprite(L, dead, dim), ly = cy + ry + 6 + L.th / 2;
      ctx.globalAlpha = clamp((m - 0.6) * 2.5, 0, 1); ctx.drawImage(spr.c, cx - spr.W / 2, ly - spr.H / 2, spr.W, spr.H); ctx.globalAlpha = 1;
    }
  }
  function drawMarker(n, pal) {
    const m = clamp((clock - (n.birth + n.dur)) / 0.6, 0, 1); n.pop = m; n.hits.length = 0;
    if (m <= 0) { n.mr = 0; return; }
    if (!n.popped) { n.popped = true; if (clock - lastPopSound > 0.12 && n.prog >= 1 && clock > 0.2 && S().sfx) { lastPopSound = clock; FT.audio.pluck(n.depth * 2 + Math.floor(n.seed * 3), 0.1); } }
    const r0 = clamp(22 * view.k, 14, 34), list = [n.p]; if (n.sp) list.push(n.sp);
    const couple = list.length > 1, gap = couple ? r0 * 1.9 : 0, grow = easeBack(m);
    const sw = Math.sin(time * 1.3 + n.seed * 9) * (0.08 + windNow * 0.1) + windNow * 0.07, hang = r0 * 1.9;
    const cx0 = n.sx + Math.sin(sw) * hang, cy0 = n.sy + Math.cos(sw) * hang; n.mx = cx0; n.my = cy0; n.mr = r0 * grow;
    list.forEach((p, i) => {
      const off = couple ? (i ? 1 : -1) * gap : 0, cx = cx0 + off * Math.cos(sw), cy = cy0 + off * Math.sin(sw), sel = p.id === selectedId, hov = p.id === hoverId;
      const r = Math.max(0.5, r0 * grow * (hov || sel ? 1.12 : 1)); if (r < 5) return;
      drawMedallion(n, p, cx, cy, r, r0, sel, hov, sw, m, pal, couple); n.hits.push({ id: p.id, x: cx, y: cy, r });
    });
    const hg = ctx.createRadialGradient(n.sx - 1, n.sy - 1, .5, n.sx, n.sy, r0 * .1); hg.addColorStop(0, '#fff2c0'); hg.addColorStop(1, '#7a5a1c'); ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(n.sx, n.sy, Math.max(2, r0 * .09), 0, TAU); ctx.fill();
  }

  /* ---------- foreground: pots & flowers (baked sprites, wind = shear) ---------- */
  const POTS = [
    { fx: .075, kind: 'tulsi', size: 1.08, col: 0, mob: 1 }, { fx: .185, kind: 'marigold', size: .74, col: 1, mob: 0 },
    { fx: .815, kind: 'rose', size: .95, col: 2, mob: 0 }, { fx: .925, kind: 'fern', size: 1.12, col: 0, mob: 1 }
  ];
  const GLAZE = [null, [[240, 236, 226], [196, 190, 176]], [[84, 124, 178], [34, 62, 112]]];
  const potCache = new Map();
  function genPlant(P) {
    const r = rng(Math.floor(P.fx * 1000) + 3), cfg = { tulsi: [20, .8, 40, 78, 7], marigold: [11, .95, 38, 74, 4], rose: [8, .55, 72, 124, 5], fern: [15, 1.25, 62, 112, 11] }[P.kind];
    P.stems = []; for (let i = 0; i < cfg[0]; i++) { const ang = (r() * 2 - 1) * cfg[1]; P.stems.push({ ang, len: cfg[2] + r() * (cfg[3] - cfg[2]), ph: r() * TAU, ox: (r() - .5) * 0.5, lv: cfg[4], v: Math.floor(r() * 3), depth: r(), bend: Math.sign(ang || 1) * (P.kind === 'fern' ? .5 : .2) }); }
    P.stems.sort((a, b) => a.depth - b.depth);
    P.soil = []; for (let i = 0; i < 46; i++) P.soil.push([r() - .5, r() - .5, r()]);
  }
  function paintPot(P, s) {   // origin = centre of the pot base
    const potH = 88 * s, topW = 96 * s, botW = 64 * s, rimH = 17 * s, y0 = -potH, glaze = GLAZE[P.col], x = 0, baseY = 0;
    ctx.save(); ctx.translate(10 * s, 2); ctx.scale(1, 0.17); const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, topW * .85); sg.addColorStop(0, 'rgba(0,0,0,.6)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, topW * .85, 0, TAU); ctx.fill(); ctx.restore();
    const pat = clayImg ? (clayPat || (clayPat = mainCtx.createPattern(clayImg, 'repeat'))) : null;
    const body = () => { ctx.beginPath(); ctx.moveTo(x - topW * 0.48, y0 + rimH); ctx.lineTo(x + topW * 0.48, y0 + rimH); ctx.lineTo(x + botW / 2, baseY - 5); ctx.quadraticCurveTo(x + botW / 2, baseY, x + botW / 2 - 6, baseY); ctx.lineTo(x - botW / 2 + 6, baseY); ctx.quadraticCurveTo(x - botW / 2, baseY, x - botW / 2, baseY - 5); ctx.closePath(); };
    const surface = (shapeFn, x0, x1) => {
      shapeFn(); ctx.save(); ctx.clip();
      if (glaze) { const gg = ctx.createLinearGradient(x0, 0, x1, 0); gg.addColorStop(0, rgb(shade(glaze[1], .6))); gg.addColorStop(.3, rgb(glaze[0])); gg.addColorStop(.7, rgb(glaze[1])); gg.addColorStop(1, rgb(shade(glaze[1], .5))); ctx.fillStyle = gg; ctx.fillRect(x0, y0 - 4, x1 - x0, potH + 8); }
      else if (pat) { pat.setTransform(new DOMMatrix().translateSelf(x0, y0).scaleSelf(.2 * s, .2 * s)); ctx.fillStyle = pat; ctx.fillRect(x0, y0 - 4, x1 - x0, potH + 8); }
      else { ctx.fillStyle = '#b8643c'; ctx.fillRect(x0, y0 - 4, x1 - x0, potH + 8); }
      const sh = ctx.createLinearGradient(x0, 0, x1, 0); sh.addColorStop(0, 'rgba(20,6,0,.6)'); sh.addColorStop(.22, 'rgba(255,225,190,.08)'); sh.addColorStop(.36, 'rgba(255,240,210,.24)'); sh.addColorStop(.62, 'rgba(0,0,0,.18)'); sh.addColorStop(1, 'rgba(15,4,0,.7)'); ctx.fillStyle = sh; ctx.fillRect(x0, y0 - 4, x1 - x0, potH + 8);
      if (glaze) { const sp = ctx.createLinearGradient(x0 + (x1 - x0) * .2, 0, x0 + (x1 - x0) * .32, 0); sp.addColorStop(0, 'rgba(255,255,255,0)'); sp.addColorStop(.5, 'rgba(255,255,255,.55)'); sp.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sp; ctx.fillRect(x0 + (x1 - x0) * .2, y0 + rimH, (x1 - x0) * .12, potH * .7); }
      ctx.restore();
    };
    surface(body, x - topW / 2, x + topW / 2);
    ctx.save(); body(); ctx.clip();
    const vg = ctx.createLinearGradient(0, y0 + rimH, 0, baseY); vg.addColorStop(0, 'rgba(0,0,0,.4)'); vg.addColorStop(.12, 'rgba(0,0,0,0)'); vg.addColorStop(.7, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.4)'); ctx.fillStyle = vg; ctx.fillRect(x - topW / 2, y0, topW, potH);
    ctx.fillStyle = 'rgba(255,255,255,.07)'; [[-.3, .3], [.05, .4], [.28, .25], [-.12, .2]].forEach(([fx, fh]) => ctx.fillRect(x + fx * topW, y0 + rimH, 2.5 * s, potH * fh));
    ctx.restore();
    surface(() => { ctx.beginPath(); ctx.roundRect(x - topW / 2, y0, topW, rimH, 5 * s); }, x - topW / 2, x + topW / 2);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x - topW / 2 + 4 * s, y0 + 1.5 * s, topW - 8 * s, 1.6 * s);
    const sd = ctx.createRadialGradient(x, y0 + 3 * s, 2, x, y0 + 3 * s, topW * .46); sd.addColorStop(0, '#2a1c12'); sd.addColorStop(1, '#4a3322'); ctx.fillStyle = sd; ctx.beginPath(); ctx.ellipse(x, y0 + 4 * s, topW * 0.44, 5.5 * s, 0, 0, TAU); ctx.fill();
    P.soil.forEach(([a, b, c]) => { ctx.fillStyle = c > .85 ? 'rgba(220,215,200,.55)' : c > .4 ? 'rgba(20,10,4,.6)' : 'rgba(110,80,56,.7)'; ctx.fillRect(x + a * topW * .8, y0 + 4 * s + b * 7 * s, 1.6 * s + c * 1.6, 1.3 * s); });
  }
  function paintPlant(P, s, layer) {   // static pose (no wind); wind is applied as a shear when drawn
    const potH = 88 * s, topW = 96 * s, by = -potH + 3 * s, flowers = [], x = 0;
    P.stems.forEach(st => {
      if ((st.depth >= .5 ? 1 : 0) !== layer) return;
      const L = st.len * s * 1.05, sx = x + st.ox * topW, tx = sx + Math.sin(st.ang) * L, ty = by - Math.cos(st.ang) * L * 0.92, cx = sx + Math.sin(st.ang) * L * 0.2 + st.bend * L * 0.5, cy = by - L * 0.6;
      const vb = Math.min(5, Math.floor(st.depth * 3) * 2 + (st.v % 2));
      ctx.lineCap = 'round'; ctx.strokeStyle = '#1f3a1c'; ctx.lineWidth = Math.max(1.6, (P.kind === 'fern' ? 2 : 3) * s); ctx.beginPath(); ctx.moveTo(sx, by); ctx.quadraticCurveTo(cx, cy, tx, ty); ctx.stroke();
      ctx.strokeStyle = st.depth > .5 ? '#4f7f3c' : '#3a6232'; ctx.lineWidth = Math.max(1, (P.kind === 'fern' ? 1.1 : 1.8) * s); ctx.stroke();
      for (let j = 1; j <= st.lv; j++) {
        const t = j / (st.lv + (P.kind === 'fern' ? 0.5 : 1)), lx = bez(sx, cx, tx, t), ly = bez(by, cy, ty, t), tgx = 2 * (1 - t) * (cx - sx) + 2 * t * (tx - cx), tgy = 2 * (1 - t) * (cy - by) + 2 * t * (ty - cy);
        const a = Math.atan2(tgx, -tgy) + (j % 2 ? 1 : -1) * (P.kind === 'fern' ? 1.2 + .25 * t : 0.95), ls = (P.kind === 'fern' ? 20 : P.kind === 'tulsi' ? 15 : 26) * s * (1 - t * 0.35);
        tf(lx, ly, a, P.kind === 'fern' ? .42 : 1, 1); ctx.drawImage(FG.leaf[(vb + j) % 6], -ls / 2, -ls * .62, ls, ls * 1.25);
      }
      resetTf();
      if (P.kind !== 'fern') flowers.push([tx, ty, st]);
    });
    flowers.forEach(([fx, fy, st]) => {
      const k = P.kind, sp = k === 'marigold' ? FG.mari[st.v % 2] : k === 'rose' ? FG.rose[st.v % 3] : FG.tulsi, fs = (k === 'marigold' ? 38 : k === 'rose' ? 40 : 19) * s;
      tf(fx, fy, st.ang * 0.3, 1, 1);
      if (k === 'tulsi') ctx.drawImage(sp, -fs / 2, -fs * 1.4, fs, fs * 1.5); else ctx.drawImage(sp, -fs / 2, -fs / 2, fs, fs);
    });
    resetTf();
  }
  function potSprites(P, s) {
    const key = P.fx + '|' + Math.round(s * 100) + '|' + DPR + '|' + (clayImg ? 1 : 0); let e = potCache.get(key); if (e) return e;
    ensureFg(); if (!P.stems) genPlant(P);
    const halfW = Math.ceil(150 * s), up = Math.ceil(330 * s), down = Math.ceil(26 * s), w = halfW * 2, h = up + down, prev = ctx, ox = offX, oy = offY;
    const mk = paint => { const c = mkCanvas(Math.ceil(w * DPR), Math.ceil(h * DPR)); ctx = c.getContext('2d'); offX = halfW; offY = up; resetTf(); paint(); return c; };
    e = { halfW, up, w, h, potH: 88 * s };
    e.pot = mk(() => paintPot(P, s)); e.back = mk(() => paintPlant(P, s, 0)); e.front = mk(() => paintPlant(P, s, 1));
    ctx = prev; offX = ox; offY = oy; resetTf(); potCache.set(key, e); return e;
  }
  function drawFg() {
    if (!S().pots) return; const u = clamp(Math.min(W / 1300, H / 850), 0.62, 1.25), T = themeT, dimF = T > 0.01 && 'filter' in ctx ? `brightness(${1 - 0.5 * T}) saturate(${1 - 0.2 * T})` : 'none';
    POTS.forEach(P => {
      if (mobile && !P.mob) return;
      const s = P.size * (mobile ? .78 : 1) * u, x = W * (mobile ? (P.fx < .5 ? 0.09 : 0.91) : P.fx), baseY = floorY + floorH * 0.66, e = potSprites(P, s), ox = x - e.halfW, oy = baseY - e.up, pivotY = baseY - e.potH + 3 * s;
      ctx.filter = dimF; ctx.drawImage(e.pot, ox, oy, e.w, e.h);
      [[e.back, 0], [e.front, 1.3]].forEach(([cv, ph]) => {
        const sway = windNow * 0.07 + Math.sin(time * 1.4 + P.fx * 9 + ph) * (0.02 + 0.035 * windNow);
        ctx.save(); ctx.translate(x, pivotY); ctx.transform(1, 0, -sway, 1, 0, 0); ctx.translate(-x, -pivotY); ctx.drawImage(cv, ox, oy, e.w, e.h); ctx.restore();
      });
      ctx.filter = 'none';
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
    const target = Math.round(S().petals * (S().reduce ? 0.3 : 1) * QPET[q]), fall = S().fall / 50;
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
      ctx.globalAlpha = clamp(lampLevel * gk * (FT.wallgl.ok ? 0.14 : 0.26) * fl, 0, 1); const sk = mobile ? 0.78 : 1.05;
      ctx.drawImage(spr, p.x + (i ? -62 : 62) * sk - R, p.y - 8 * sk - R, R * 2, R * 2);
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- adaptive quality ---------- */
  let slowT = 0, fcount = 0, ema = 16;
  function setQ(n) { n = clamp(n, 0, 3); if (n === q) return; q = n; slowT = 0; fcount = 0; ema = 16; resize(); api.onQuality && api.onQuality(q); }
  function governor(raw, dt) {
    if (S().perf !== 'auto' || q >= 3) return;
    if (++fcount < 90) return;
    ema += (raw * 1000 - ema) * 0.06;
    if (ema > 30) { slowT += dt; if (slowT > 2) setQ(q + 1); } else slowT = Math.max(0, slowT - dt * 2);
  }
  /* ---------- frame ---------- */
  let CUR = null, frameN = 0, fgN = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!W || !trunk) return;
    const t = ts / 1000, raw = Math.min(0.1, t - lastT || 0.016); let dt = Math.min(0.05, raw); lastT = t;
    if (document.hidden) return;
    governor(raw, dt);
    const s = S(), GL = FT.wallgl.ok; time += dt; clock += dt * s.growth * (s.reduce ? 2 : 1);
    const want = s.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 1 : 0) : (s.theme === 'night' ? 1 : 0);
    if (Math.abs(themeT - want) > 0.001) { themeT += clamp(want - themeT, -dt / 1.4, dt / 1.4); wallDirty = true; document.documentElement.dataset.theme = want ? 'night' : 'day'; }
    const lt = lampTarget(); if (Math.abs(lampLevel - lt) > 0.004) { lampLevel += clamp(lt - lampLevel, -dt * 2.2, dt * 2.2); wallDirty = true; }
    if (!GL && wallDirty) renderWall();
    const e = 1 - Math.exp(-dt * 5);
    view.cs += (view.ts - view.cs) * e; view.cox += (view.tox - view.cox) * e; view.coy += (view.toy - view.coy) * e;
    view.zoom += (view.tzoom - view.zoom) * e; view.panx += (view.tpanx - view.panx) * e; view.pany += (view.tpany - view.pany) * e;
    const pe = 1 - Math.exp(-dt * 3); par.x += (par.tx - par.x) * pe; par.y += (par.ty - par.y) * pe;
    nodes.forEach(n => { const k = 1 - Math.exp(-dt * 3.2); n.x += (n.tx - n.x) * k; n.y += (n.ty - n.y) * k; });
    updateWind(dt); sway(); project();
    const T = themeT, pal = { ink: mixc(BARK.day.ink, BARK.night.ink, T), pill: mixc(BARK.day.pill, BARK.night.pill, T) };
    const bc = k => mixc(BARK.day[k], BARK.night[k], T);
    CUR = { edge: rgb(bc('edge')), mid: rgb(bc('mid')), hi: rgb(bc('hi'), 0.3), spec: rgb(bc('spec'), 0.35), under: rgb(bc('edge'), 0.45), grain: rgb(bc('edge'), 0.3), lent: rgb(bc('lent'), 0.5), collar: rgb(bc('edge'), 0.38), ov: `rgba(6,8,30,${(0.5 * T).toFixed(3)})` };
    const dp = (s.reduce || q >= 2) ? 0 : s.parallax / 50, shP = s.shadow / 50, detail = s.bark / 50;

    ctx = mainCtx; offX = 0; offY = 0; resetTf(); ctx.clearRect(0, 0, W, H);
    if (GL && (frameN++ % (q >= 2 ? 3 : 2)) === 0) {
      const sk = mobile ? 0.78 : 1.05, gk = s.lampGlow / 100, lp = lampPos(), fl = i => lampLevel * gk * (0.92 + 0.05 * Math.sin(time * 6.1 + i * 2) + 0.03 * Math.sin(time * 14.3 + i));
      FT.wallgl.render({ W, H, floorY, time, night: T, s, par: [par.x * 7 * dp, par.y * 5 * dp], lampScale: (0.5 + gk) * sk,
        lamps: [{ x: lp[0].x + 62 * sk, y: lp[0].y - 8 * sk, i: fl(0) }, { x: lp[1].x - 62 * sk, y: lp[1].y - 8 * sk, i: fl(1) }] });
    } else if (!GL) ctx.drawImage(wall, -14 - par.x * 7 * dp, -10 - par.y * 5 * dp, W + 28, H + 20);
    offX = -par.x * 7 * dp; offY = -par.y * 5 * dp; resetTf(); if (GL) drawSkirting(); drawLamps();
    offX = -par.x * 13 * dp; offY = -par.y * 8 * dp; treeOff = { x: offX, y: offY }; resetTf();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (shP > 0 && q < 3) nodes.forEach(n => drawShadow(n, shP));
    drawRoots(CUR, shP);
    nodes.forEach(n => drawBark(n, CUR, detail));
    if (chain.size) {
      ctx.save(); ctx.shadowColor = 'rgba(255,205,110,.8)'; ctx.shadowBlur = q >= 1 ? 0 : 12; const pulse = 0.32 + 0.14 * Math.sin(time * 3);
      chain.forEach(id => { const n = byId.get(id); if (!n || n.N < 1) return; path(n, 0, 0); ctx.strokeStyle = `rgba(255,222,140,${pulse})`; ctx.lineWidth = Math.max(1.5, n.avgW * 0.12); ctx.stroke(); });
      ctx.restore();
    }
    nodes.forEach(drawDecor);
    nodes.forEach(n => drawMarker(n, pal));
    if (s.pots && q < 3) { offX = -par.x * 28 * dp; offY = -par.y * 15 * dp; resetTf(); drawFg(); }
    offX = 0; offY = 0; resetTf();
    drawLampGlow();
    offX = -par.x * 18 * dp; offY = -par.y * 10 * dp; resetTf();
    updatePetals(dt); drawPetals(); offX = 0; offY = 0; resetTf(); if (q < 2) drawFlies(dt);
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
    DPR = Math.min(window.devicePixelRatio || 1, QDPR[q]); clearSpriteCaches(); W = window.innerWidth; H = window.innerHeight; mobile = W < 760;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR); canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    pat.key = ''; potCache.clear();
    FT.wallgl.resize(W, H, DPR, QGL[q]); computeFit(); lampLevel = lampTarget(); if (!FT.wallgl.ok) renderWall();
  }
  window.addEventListener('resize', resize);

  Object.assign(api, {
    start() { q = initialQ(); FT.wallgl.init(); loadAssets(); resize(); ensureSprites(); setTimeout(() => { ensureFg(); lampSprite(lampLevel, S().lampColor); }, 300); canvas.style.cursor = 'grab'; requestAnimationFrame(frame); },
    setPeople(p) { ensureSprites(); setPeople(p); },
    select, focus, resetView, burst, shake, gust: doGust,
    zoomBy(f) { zoomAt(W / 2, H / 2, f); },
    replay() { clock = -0.3; nodes.forEach(n => { n.popped = false; }); schedule(true); },
    refreshDecor() { sprites.season = null; ensureSprites(); nodes.forEach(genDecor); },
    refreshWall() { pat.key = ''; wallDirty = true; },
    randomId() { const v = nodes.filter(n => n.prog >= 1); const n = v[Math.floor(Math.random() * v.length)]; return n ? n.p.id : null; },
    selectedId() { return selectedId; },
    setPerf() { q = initialQ(); slowT = 0; fcount = 0; ema = 16; resize(); },
    quality() { return q; }
  });
  return api;
})();
