/* Canvas engine: textured wall, procedural growing tree, wind, falling petals, member fruits */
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
  const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const rgb = (a, al) => al == null ? `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})` : `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`;

  const PAL = {
    day: { top: [236, 224, 204], bot: [206, 182, 150], bark: [88, 57, 42], barkHi: [150, 103, 74], ink: [60, 42, 34], pill: [255, 250, 243] },
    night: { top: [30, 36, 60], bot: [14, 18, 33], bark: [38, 29, 46], barkHi: [92, 72, 108], ink: [244, 234, 242], pill: [22, 26, 44] }
  };
  const SEASONS = {
    spring: { decor: 'flower', cols: ['#ffd3df', '#ffb8cb', '#fff1f5', '#f98cb0'], fall: ['#ffd6e0', '#ffbcd0', '#ffffff', '#f9a8c2'] },
    summer: { decor: 'leaf', cols: ['#6fa85a', '#8cc06b', '#4f8f47', '#a8d27c'], fall: ['#ffd6e0', '#b6dc8a', '#8cc06b', '#ffffff'] },
    autumn: { decor: 'leaf', cols: ['#e0832e', '#c4492b', '#f0b43c', '#a8381f'], fall: ['#e0832e', '#c4492b', '#f0b43c', '#d9622b'] }
  };

  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1, mobile = false, floorY = 0;
  let wall = null, wallCtx = null, tileA = null, tileB = null;
  let themeT = 0, themeTarget = 0, wallDirty = true;
  let nodes = [], byId = new Map(), trunk = null;
  const images = new Map();
  let clock = 0, lastT = 0, time = 0;
  let selectedId = null, hoverId = null, chain = new Set();
  let gust = 0, nextGust = 4, windNow = 0.5, lastPopSound = 0;
  const view = { cs: 1, cox: 0, coy: 0, ts: 1, tox: 0, toy: 0, zoom: 1, tzoom: 1, panx: 0, pany: 0, tpanx: 0, tpany: 0, k: 1, ox: 0, oy: 0 };
  let bbox = { minx: -100, maxx: 100, miny: -300 };
  let sprites = { season: null, decor: [], fall: [] };
  const petals = []; let ambCount = 0;
  const flies = [];
  const api = { onSelect: null, onHover: null };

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
  function ensureSprites() {
    const s = S().season; if (sprites.season === s) return;
    const cfg = SEASONS[s];
    sprites = { season: s, decor: cfg.cols.map(cfg.decor === 'flower' ? flowerSprite : leafSprite), fall: cfg.fall.map(c => cfg.decor === 'leaf' && s === 'autumn' ? leafSprite(c) : petalSprite(c)) };
    if (s === 'summer') sprites.fall = cfg.fall.map((c, i) => i < 1 ? petalSprite(c) : leafSprite(c));
    nodes.forEach(genDecor);
  }
  const glowSprite = (() => { const c = mkCanvas(48, 48), g = c.getContext('2d'); const gr = g.createRadialGradient(24, 24, 0, 24, 24, 24); gr.addColorStop(0, 'rgba(255,246,170,1)'); gr.addColorStop(.25, 'rgba(255,230,120,.55)'); gr.addColorStop(1, 'rgba(255,230,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 48, 48); return c; })();

  /* ---------- wall ---------- */
  function makeTile(size, seed) {
    const c = mkCanvas(size, size), g = c.getContext('2d');
    let s = seed; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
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
    g.putImageData(id, 0, 0);
    return c;
  }
  function renderWall() {
    if (!W) return;
    if (!wall) { wall = mkCanvas(W, H); wallCtx = wall.getContext('2d'); }
    if (wall.width !== W || wall.height !== H) { wall.width = W; wall.height = H; }
    if (!tileA) { tileA = makeTile(256, 7); tileB = makeTile(256, 91); }
    const g = wallCtx, t = themeT;
    const top = mixc(PAL.day.top, PAL.night.top, t), bot = mixc(PAL.day.bot, PAL.night.bot, t);
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, rgb(top)); gr.addColorStop(1, rgb(bot));
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // light: warm sun patch by day, cool moon wash by night
    const lx = W * 0.82, ly = H * 0.12;
    let lg = g.createRadialGradient(lx, ly, 0, lx, ly, Math.max(W, H) * 0.7);
    lg.addColorStop(0, `rgba(255,244,214,${0.6 * (1 - t)})`); lg.addColorStop(1, 'rgba(255,244,214,0)'); g.fillStyle = lg; g.fillRect(0, 0, W, H);
    lg = g.createRadialGradient(lx, ly, 0, lx, ly, Math.max(W, H) * 0.7);
    lg.addColorStop(0, `rgba(170,190,255,${0.22 * t})`); lg.addColorStop(1, 'rgba(170,190,255,0)'); g.fillStyle = lg; g.fillRect(0, 0, W, H);
    // plaster texture
    const tex = S().texture / 100;
    if (tex > 0) {
      g.globalCompositeOperation = 'overlay';
      g.globalAlpha = Math.min(1, tex * 0.95); g.fillStyle = g.createPattern(tileA, 'repeat'); g.fillRect(0, 0, W, H);
      g.save(); g.scale(3, 3); g.globalAlpha = Math.min(1, tex * 0.7); g.fillStyle = g.createPattern(tileB, 'repeat'); g.fillRect(0, 0, W / 3, H / 3); g.restore();
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      // hairline cracks
      let s = 12345; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      g.strokeStyle = `rgba(0,0,0,${0.07 * tex})`; g.lineWidth = 1;
      for (let i = 0; i < 6; i++) { let x = rnd() * W, y = rnd() * H * 0.8; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 14; j++) { x += (rnd() - 0.4) * 22; y += rnd() * 20; g.lineTo(x, y); } g.stroke(); }
    }
    // moon
    if (t > 0.01) {
      const mx = W * 0.86, my = mobile ? 118 : 120, r = mobile ? 26 : 34;
      const mg = g.createRadialGradient(mx, my, r * .6, mx, my, r * 3.2); mg.addColorStop(0, `rgba(210,222,255,${0.35 * t})`); mg.addColorStop(1, 'rgba(210,222,255,0)');
      g.fillStyle = mg; g.fillRect(mx - r * 4, my - r * 4, r * 8, r * 8);
      g.fillStyle = `rgba(244,246,255,${0.92 * t})`; g.beginPath(); g.arc(mx, my, r, 0, TAU); g.fill();
      g.fillStyle = `rgba(190,200,230,${0.35 * t})`; [[-8, -6, 6], [9, 5, 8], [-4, 12, 4]].forEach(c => { g.beginPath(); g.arc(mx + c[0] * r / 34, my + c[1] * r / 34, c[2] * r / 34, 0, TAU); g.fill(); });
    }
    // floor / skirting
    const fy = floorY;
    const fg = g.createLinearGradient(0, fy, 0, H); fg.addColorStop(0, rgb(mixc([172, 140, 108], [24, 22, 36], t))); fg.addColorStop(1, rgb(mixc([140, 108, 80], [12, 12, 22], t)));
    g.fillStyle = fg; g.fillRect(0, fy, W, H - fy);
    g.fillStyle = `rgba(255,255,255,${0.35 * (1 - t) + 0.08 * t})`; g.fillRect(0, fy, W, 2);
    const sg = g.createLinearGradient(0, fy - 26, 0, fy); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, `rgba(0,0,0,${0.16 + 0.12 * t})`); g.fillStyle = sg; g.fillRect(0, fy - 26, W, 26);
    // vignette
    const vg = g.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.max(W, H) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(20,10,10,${0.22 + 0.3 * t})`); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    wallDirty = false;
  }

  /* ---------- data / layout ---------- */
  function loadImage(p) {
    if (!p.photo) { images.delete(p.id); return; }
    const cur = images.get(p.id);
    if (cur && cur.src === p.photo) return;
    const img = new Image(); img.src = p.photo; images.set(p.id, img);
  }
  function setPeople(people) {
    const old = byId; byId = new Map(); nodes = [];
    trunk = old.get('_t') || { id: '_t', p: null, depth: -1, x: 0, y: 0, dx: 0, dy: 0, birth: 0, bend: 0, seed: 0.5, popped: true };
    trunk.children = []; trunk.parent = null; trunk.depth = -1; byId.set('_t', trunk);
    const alive = new Set(people.map(p => p.id));
    people.forEach(p => {
      loadImage(p);
      let n = old.get(p.id);
      if (!n) n = { id: p.id, x: null, y: null, dx: 0, dy: 0, birth: undefined, popped: false, seed: h01(p.id, 1), bend: (h01(p.id, 2) - .5) * .5 };
      n.p = p; n.children = []; byId.set(p.id, n);
    });
    people.forEach(p => {
      const n = byId.get(p.id);
      const par = (p.parent && alive.has(p.parent) && p.parent !== p.id) ? byId.get(p.parent) : trunk;
      n.parent = par; par.children.push(n);
    });
    // break accidental cycles (a node not reachable from trunk)
    const seen = new Set(); (function walk(n, d) { seen.add(n.id); n.depth = d; nodes.push(n); n.children.forEach(c => walk(c, d + 1)); })(trunk, -1);
    nodes = nodes.filter(n => n !== trunk);
    people.forEach(p => { if (!seen.has(p.id)) { const n = byId.get(p.id); n.parent = trunk; trunk.children.push(n); walkAdd(n, 0); } });
    function walkAdd(n, d) { if (seen.has(n.id)) return; seen.add(n.id); n.depth = d; nodes.push(n); n.children.forEach(c => walkAdd(c, d + 1)); }
    if (chain.size && !byId.has(selectedId)) { selectedId = null; chain.clear(); }
    layout(); schedule(false); nodes.forEach(genDecor); computeFit();
    if (selectedId) buildChain();
  }
  function layout() {
    (function count(n) { if (!n.children.length) { n.lc = 1; } else { n.lc = 0; n.children.forEach(c => { count(c); n.lc += c.lc; }); } })(trunk);
    const base = 185; trunk.tx = 0; trunk.ty = 0; trunk.ang = 0;
    (function place(n) {
      const k = n.children.length; if (!k) return;
      const span = k === 1 ? 0 : clamp(0.5 + 0.26 * k + 0.045 * n.lc, 0.6, 2.5);
      let cum = 0;
      n.children.forEach(c => {
        let ang;
        if (k === 1) ang = n.ang + (h01(c.id, 3) - .5) * 0.55;
        else ang = n.ang - span / 2 + span * ((cum + c.lc / 2) / n.lc) + (h01(c.id, 4) - .5) * 0.16;
        ang = clamp(ang, -1.5, 1.5); cum += c.lc;
        const L = (c.depth === 0 ? base * 1.3 : base * Math.pow(0.85, c.depth)) * (0.86 + 0.28 * h01(c.id, 5)) * (1 + 0.07 * Math.sqrt(c.lc));
        c.ang = ang; c.len = L; c.tx = n.tx + Math.sin(ang) * L; c.ty = n.ty - Math.cos(ang) * L; place(c);
      });
    })(trunk);
    // gentle repulsion so fruits do not overlap
    const minD = 74;
    for (let it = 0; it < 16; it++) {
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j]; let dx = b.tx - a.tx, dy = b.ty - a.ty, d = Math.hypot(dx, dy);
        if (d < minD) { if (d < 0.01) { dx = 1; dy = 0; d = 1; } const push = (minD - d) / 2 * 0.6; a.tx -= dx / d * push; a.ty -= dy / d * push * .5; b.tx += dx / d * push; b.ty += dy / d * push * .5; }
      }
    }
    nodes.forEach(n => { n.w = 3.4 * Math.sqrt(n.lc) + 2.2; n.cdist = null; });
    trunk.w = 3.4 * Math.sqrt(trunk.lc) + 6;
    nodes.forEach(n => { if (n.x === null) { n.x = n.parent.x != null ? n.parent.x : 0; n.y = n.parent.y != null ? n.parent.y : 0; } });
    bbox = { minx: 0, maxx: 0, miny: 0 };
    nodes.forEach(n => { bbox.minx = Math.min(bbox.minx, n.tx); bbox.maxx = Math.max(bbox.maxx, n.tx); bbox.miny = Math.min(bbox.miny, n.ty); });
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
    const tc = Math.max(2, Math.round(n.len / 40));
    for (let i = 0; i < tc; i++) n.twigs.push({ t: 0.25 + 0.7 * h01(n.id, 600 + i), ang: (h01(n.id, 620 + i) < .5 ? -1 : 1) * (0.5 + 0.7 * h01(n.id, 640 + i)), len: 34 + 46 * h01(n.id, 660 + i), bend: (h01(n.id, 680 + i) - .5) * 0.9, ph: h01(n.id, 700 + i) * TAU, v: Math.floor(h01(n.id, 720 + i) * 4) });
    const dens = S().blossoms / 50, leaf = SEASONS[S().season].decor === 'leaf';
    const cnt = Math.round((n.len / 15) * dens * (leaf ? 1.3 : 1) * (n.children.length ? 0.8 : 1.1));
    for (let i = 0; i < cnt; i++) n.decor.push({ t: 0.22 + 0.78 * h01(n.id, 20 + i), off: (h01(n.id, 60 + i) < .5 ? -1 : 1) * (3 + 15 * h01(n.id, 100 + i)), rot: h01(n.id, 140 + i) * TAU, size: (leaf ? 10 : 8) + 8 * h01(n.id, 180 + i), v: Math.floor(h01(n.id, 220 + i) * 4), ph: h01(n.id, 260 + i) * TAU });
    if (!n.children.length) for (let i = 0; i < Math.round(8 * dens); i++) { const a = h01(n.id, 300 + i) * TAU, r = 8 + 22 * h01(n.id, 340 + i); n.decor.push({ t: 1, ox: Math.cos(a) * r, oy: Math.sin(a) * r, off: 0, rot: h01(n.id, 380 + i) * TAU, size: (leaf ? 10 : 9) + 7 * h01(n.id, 420 + i), v: Math.floor(h01(n.id, 460 + i) * 4), ph: h01(n.id, 500 + i) * TAU }); }
  }
  function isMobile() { return W < 720; }
  function computeFit() {
    if (!W) return;
    const top = mobile ? 70 : 92, bottom = mobile ? 78 : 44;
    floorY = H - bottom; wallDirty = true;
    const bw = (bbox.maxx - bbox.minx) + 150, bh = -bbox.miny + 110;
    const sc = clamp(Math.min(W * 0.96 / bw, (floorY - top) / bh, 1.9), 0.1, 1.9);
    view.ts = sc; view.tox = W / 2 - (bbox.minx + bbox.maxx) / 2 * sc; view.toy = floorY + 4;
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

  /* ---------- drawing helpers ---------- */
  function project() {
    const cx = W / 2, cy = H / 2, z = view.zoom;
    view.k = view.cs * z; view.ox = cx + (view.cox - cx) * z + view.panx; view.oy = cy + (view.coy - cy) * z + view.pany;
    const k = view.k; trunk.sx = view.ox + trunk.x * k; trunk.sy = view.oy + trunk.y * k;
    nodes.forEach(n => {
      n.sx = view.ox + (n.x + n.dx) * k; n.sy = view.oy + (n.y + n.dy) * k;
      const p = n.parent, mx = (p.sx + n.sx) / 2, my = (p.sy + n.sy) / 2, ddx = n.sx - p.sx, ddy = n.sy - p.sy, d = Math.hypot(ddx, ddy) || 1;
      n.cx = mx - ddy / d * n.bend * d; n.cy = my + ddx / d * n.bend * d;
      n.prog = clamp((clock - n.birth) / n.dur, 0, 1);
    });
  }
  const bez = (p0, c, p1, t) => { const u = 1 - t; return u * u * p0 + 2 * u * t * c + t * t * p1; };
  function wpx(wWorld) { return clamp(wWorld * view.k, 1.3, 46); }

  function drawBranch(n, color, hi, shadow) {
    const p = n.parent, pr = easeOut(n.prog); if (pr <= 0) return;
    const w0 = wpx(n.children.length ? n.w * 1.15 : n.w * 1.25), w1 = wpx(n.children.length ? n.w * 0.95 : n.w * 0.55);
    const N = w0 > 9 ? 12 : 7;
    let px = p.sx, py = p.sy;
    if (shadow) {
      ctx.beginPath(); ctx.moveTo(px, py);
      for (let i = 1; i <= N; i++) { const t = i / N * pr; ctx.lineTo(bez(p.sx, n.cx, n.sx, t), bez(p.sy, n.cy, n.sy, t)); }
      ctx.lineWidth = (w0 + w1) / 2 * 1.1; ctx.stroke(); return;
    }
    for (let i = 1; i <= N; i++) {
      const t = i / N * pr, x = bez(p.sx, n.cx, n.sx, t), y = bez(p.sy, n.cy, n.sy, t), w = lerp(w0, w1, i / N);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke();
      if (hi && w > 3.5) { ctx.beginPath(); ctx.moveTo(px - w * .2, py - w * .12); ctx.lineTo(x - w * .2, y - w * .12); ctx.lineWidth = w * 0.32; ctx.strokeStyle = hi; ctx.stroke(); }
      px = x; py = y;
    }
  }
  function drawRoots(bark) {
    const k = view.k, x = trunk.sx, y = trunk.sy, w = wpx(trunk.w) ;
    ctx.strokeStyle = bark; ctx.lineCap = 'round';
    [[-1, 1.0], [1, 1.1], [-0.55, 0.7], [0.6, 0.75]].forEach(([d, s]) => {
      ctx.beginPath(); ctx.moveTo(x + d * w * 0.15, y - w * 0.6); ctx.quadraticCurveTo(x + d * w * 0.9 * s, y - w * 0.1, x + d * w * 1.9 * s, y + w * 0.1); ctx.lineWidth = Math.max(2, w * 0.38); ctx.stroke();
    });
    void k;
  }
  function tf(x, y, rot, sx, sy) { const c = Math.cos(rot), s = Math.sin(rot); ctx.setTransform(DPR * c * sx, DPR * s * sx, -DPR * s * sy, DPR * c * sy, DPR * x, DPR * y); }
  function resetTf() { ctx.setTransform(DPR, 0, 0, DPR, 0, 0); }

  const sp0 = () => sprites.decor;
  function drawDecor(n) {
    const p = n.parent, pr = easeOut(n.prog), k = view.k, wind = windNow;
    if (pr < 0.2) return;
    // twigs
    if (n.twigs.length) {
      const bark = rgb(mixc(PAL.day.bark, PAL.night.bark, themeT)); const tips = [];
      ctx.strokeStyle = bark; ctx.lineCap = 'round';
      for (const w of n.twigs) {
        const g = clamp((pr - w.t) * 3, 0, 1); if (g <= 0) continue;
        const t = Math.min(w.t, pr), bx = bez(p.sx, n.cx, n.sx, t), by = bez(p.sy, n.cy, n.sy, t);
        const tx = 2 * (1 - t) * (n.cx - p.sx) + 2 * t * (n.sx - n.cx), ty = 2 * (1 - t) * (n.cy - p.sy) + 2 * t * (n.sy - n.cy), l = Math.hypot(tx, ty) || 1;
        const ca = Math.cos(w.ang), sa = Math.sin(w.ang), dx = (tx * ca - ty * sa) / l, dy = (tx * sa + ty * ca) / l, L = w.len * k * easeOut(g);
        const sw = Math.sin(time * 2 + w.ph) * wind * 3 * k;
        const ex = bx + dx * L + sw, ey = by + dy * L - L * 0.12, cxp = bx + dx * L * 0.5 - dy * w.bend * L * 0.5, cyp = by + dy * L * 0.5 + dx * w.bend * L * 0.5;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(cxp, cyp, ex, ey); ctx.lineWidth = clamp(2.6 * k, 1.1, 4); ctx.stroke();
        if (g > 0.6) tips.push([ex, ey, w]);
      }
      ctx.globalAlpha = themeT > 0.5 ? 0.94 : 1;
      for (const [x, y, w] of tips) {
        const sz = (SEASONS[S().season].decor === 'leaf' ? 15 : 13) * k * easeBack(clamp(pr, 0, 1));
        for (let j = 0; j < 3; j++) { const a = w.ph + j * 2.1, r = j ? 7 * k : 0; tf(x + Math.cos(a) * r, y + Math.sin(a) * r, a + Math.sin(time * 2 + w.ph) * 0.2, 1, 1); const s2 = sz * (j ? 0.8 : 1); ctx.drawImage(sp0()[(w.v + j) % 4], -s2 / 2, -s2 / 2, s2, s2); }
      }
      resetTf(); ctx.globalAlpha = 1;
    }
    const sp = sprites.decor; const alpha = themeT > 0.5 ? 0.94 : 1;
    ctx.globalAlpha = alpha;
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

  function initialColor(id) { const h = Math.floor(h01(id, 9) * 360); return `hsl(${h},55%,58%)`; }
  function leafPath(r) { ctx.beginPath(); ctx.moveTo(0, -r * 1.25); ctx.bezierCurveTo(r * 1.15, -r * 0.55, r * 1.05, r * 0.75, 0, r * 1.25); ctx.bezierCurveTo(-r * 1.05, r * 0.75, -r * 1.15, -r * 0.55, 0, -r * 1.25); ctx.closePath(); }
  function drawMarker(n, pal) {
    const m = clamp((clock - (n.birth + n.dur)) / 0.6, 0, 1); n.pop = m;
    if (m <= 0) { n.mr = 0; return; }
    if (!n.popped) { n.popped = true; if (clock - lastPopSound > 0.12 && n.prog >= 1 && clock > 0.2 && S().sfx) { lastPopSound = clock; FT.audio.pluck(n.depth * 2 + Math.floor(n.seed * 3), 0.1); } }
    const r0 = clamp(26 * view.k, 15, 38), sel = n.id === selectedId, hov = n.id === hoverId;
    const r = Math.max(0.5, r0 * easeBack(m) * (hov || sel ? 1.14 : 1));
    const sw = Math.sin(time * 1.3 + n.seed * 9) * (0.08 + windNow * 0.1) + windNow * 0.07, hang = r0 * 1.45;
    const cx = n.sx + Math.sin(sw) * hang, cy = n.sy + Math.cos(sw) * hang;
    n.mx = cx; n.my = cy; n.mr = r; if (r < 5) return;
    const leaf = n.p.kind === 'leaf', rim = leaf ? ['#9bd27a', '#4f8f47'] : ['#ff8fb0', '#c92f5d'];
    // stem
    ctx.beginPath(); ctx.moveTo(n.sx, n.sy); ctx.quadraticCurveTo(n.sx + Math.sin(sw) * hang * 0.2, n.sy + hang * 0.6, cx, cy - r * 0.9);
    ctx.strokeStyle = rgb(mixc([86, 120, 60], [70, 90, 80], themeT)); ctx.lineWidth = Math.max(1.5, r * 0.09); ctx.stroke();
    // glow
    if (sel || chain.has(n.id)) { const g = ctx.createRadialGradient(cx, cy, r * .6, cx, cy, r * 2.1); g.addColorStop(0, sel ? 'rgba(255,215,120,.75)' : 'rgba(255,215,120,.38)'); g.addColorStop(1, 'rgba(255,215,120,0)'); ctx.fillStyle = g; ctx.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4); }
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(sw * 0.8);
    // drop shadow
    ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    if (leaf) { leafPath(r); } else { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); }
    const rg = ctx.createLinearGradient(0, -r, 0, r); rg.addColorStop(0, rim[0]); rg.addColorStop(1, rim[1]); ctx.fillStyle = rg; ctx.fill();
    ctx.shadowColor = 'transparent';
    // photo
    ctx.save(); const ir = r - Math.max(2.5, r * 0.12);
    if (leaf) leafPath(ir * 0.97); else { ctx.beginPath(); ctx.arc(0, 0, ir, 0, TAU); }
    ctx.clip();
    const img = images.get(n.id);
    if (img && img.complete && img.naturalWidth) { const s = Math.max(2 * ir / img.naturalWidth, 2 * ir / img.naturalHeight); ctx.drawImage(img, -img.naturalWidth * s / 2, -img.naturalHeight * s / 2, img.naturalWidth * s, img.naturalHeight * s); }
    else { ctx.fillStyle = initialColor(n.id); ctx.fillRect(-r, -r * 1.3, r * 2, r * 2.6); ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(ir * 0.95)}px Nunito, 'Noto Sans Devanagari', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(([...(n.p.name || '?')][0] || '?').toUpperCase(), 0, 1); }
    // shine
    const sh = ctx.createLinearGradient(-ir, -ir, ir, ir); sh.addColorStop(0, 'rgba(255,255,255,.28)'); sh.addColorStop(.45, 'rgba(255,255,255,0)'); ctx.fillStyle = sh; ctx.fillRect(-r, -r * 1.3, r * 2, r * 2.6);
    ctx.restore();
    // leaf on top of a fruit
    if (!leaf) { ctx.beginPath(); ctx.ellipse(r * 0.35, -r * 1.02, r * 0.32, r * 0.14, -0.5, 0, TAU); ctx.fillStyle = '#6fa85a'; ctx.fill(); }
    ctx.restore();
    // label
    if (S().labels && m > 0.6) {
      const txt = n.p.name || ''; const fs = Math.round(clamp(r0 * 0.52, 10, 15));
      ctx.font = `700 ${fs}px Nunito, 'Noto Sans Devanagari', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(txt).width + 14, th = fs + 8, ly = cy + r * (leaf ? 1.25 : 1) + th / 2 + 3;
      ctx.globalAlpha = clamp((m - 0.6) * 2.5, 0, 1);
      ctx.fillStyle = rgb(pal.pill, 0.84); ctx.beginPath(); ctx.roundRect(cx - tw / 2, ly - th / 2, tw, th, th / 2); ctx.fill();
      ctx.fillStyle = rgb(pal.ink); ctx.fillText(txt, cx, ly + 0.5); ctx.globalAlpha = 1;
    }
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
      const gone = p.y > floorY + 40 || p.x > W + 80 || p.x < -120 || p.y < -200;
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
      const g = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2 + f.ph * 3))) * a, s = 26;
      ctx.globalAlpha = g; ctx.drawImage(glowSprite, f.x - s / 2, f.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- frame ---------- */
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!W || !trunk) return;
    const t = ts / 1000; let dt = Math.min(0.05, t - lastT || 0.016); lastT = t;
    if (document.hidden) return;
    time += dt; clock += dt * S().growth * (S().reduce ? 2 : 1);
    // theme
    const want = S().theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 1 : 0) : (S().theme === 'night' ? 1 : 0);
    themeTarget = want;
    if (Math.abs(themeT - themeTarget) > 0.001) { themeT += clamp(themeTarget - themeT, -dt / 1.4, dt / 1.4); wallDirty = true; document.documentElement.dataset.theme = themeTarget ? 'night' : 'day'; }
    if (wallDirty) renderWall();
    // camera easing
    const e = 1 - Math.exp(-dt * 5);
    view.cs += (view.ts - view.cs) * e; view.cox += (view.tox - view.cox) * e; view.coy += (view.toy - view.coy) * e;
    view.zoom += (view.tzoom - view.zoom) * e; view.panx += (view.tpanx - view.panx) * e; view.pany += (view.tpany - view.pany) * e;
    nodes.forEach(n => { const k = 1 - Math.exp(-dt * 3.2); n.x += (n.tx - n.x) * k; n.y += (n.ty - n.y) * k; });
    updateWind(dt); sway(); project();
    const pal = { ink: mixc(PAL.day.ink, PAL.night.ink, themeT), pill: mixc(PAL.day.pill, PAL.night.pill, themeT) };
    const bark = rgb(mixc(PAL.day.bark, PAL.night.bark, themeT)), hi = rgb(mixc(PAL.day.barkHi, PAL.night.barkHi, themeT), 0.7);

    resetTf(); ctx.clearRect(0, 0, W, H); ctx.drawImage(wall, 0, 0, W, H);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // soft shadow of the tree on the wall
    ctx.save(); ctx.translate(10 * view.k + 4, 12 * view.k + 4); ctx.strokeStyle = `rgba(30,15,10,${0.13 + 0.1 * themeT})`;
    nodes.forEach(n => drawBranch(n, null, null, true)); ctx.restore();
    // ground shadow + roots + trunk base
    const tw = wpx(trunk.w); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(trunk.sx, floorY + 8, tw * 2.4, tw * 0.35, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(trunk.sx - trunk.sx, 0); drawRoots(bark); ctx.restore();
    // trunk to first nodes already drawn as branches from trunk node
    nodes.forEach(n => drawBranch(n, bark, hi, false));
    // lineage glow
    if (chain.size) { ctx.save(); ctx.shadowColor = 'rgba(255,205,100,.9)'; ctx.shadowBlur = 14; const pulse = 0.55 + 0.25 * Math.sin(time * 3);
      chain.forEach(id => { const n = byId.get(id); if (!n || n.prog <= 0) return; const p = n.parent, pr = easeOut(n.prog); ctx.beginPath(); ctx.moveTo(p.sx, p.sy); for (let i = 1; i <= 10; i++) { const tt = i / 10 * pr; ctx.lineTo(bez(p.sx, n.cx, n.sx, tt), bez(p.sy, n.cy, n.sy, tt)); } ctx.strokeStyle = `rgba(255,214,120,${pulse})`; ctx.lineWidth = Math.max(2, wpx(n.w) * 0.42); ctx.stroke(); });
      ctx.restore(); }
    nodes.forEach(drawDecor);
    nodes.forEach(n => drawMarker(n, pal));
    updatePetals(dt); drawPetals(); drawFlies(dt);
    if (hoverId && api.onHover === null) { /* noop */ }
  }

  /* ---------- interaction ---------- */
  function hit(x, y) {
    for (let i = nodes.length - 1; i >= 0; i--) { const n = nodes[i]; if (n.mr > 0 && Math.hypot(x - n.mx, y - n.my) <= n.mr * 1.15) return n; }
    return null;
  }
  function hitTrunk(x, y) {
    const c = trunk.children[0]; if (!c) return false;
    const w = wpx(trunk.w) * 0.8 + 6, ax = trunk.sx, ay = trunk.sy, bx = c.sx, by = c.sy, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1); return Math.hypot(x - (ax + dx * t), y - (ay + dy * t)) < w;
  }
  function select(id, opts) {
    selectedId = id; id ? buildChain() : chain.clear();
    const n = id ? byId.get(id) : null;
    api.onSelect && api.onSelect(n ? n.p : null, opts || {});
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
  canvas.addEventListener('pointermove', e => {
    const now = performance.now();
    if (lastPt) { const sp = Math.hypot(e.clientX - lastPt.x, e.clientY - lastPt.y) / Math.max(8, now - lastPt.t); if (sp > 0.6 && !drag) gust = Math.min(1.3, gust + sp * 0.04); }
    lastPt = { x: e.clientX, y: e.clientY, t: now };
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); const f = pinch.z * d / pinch.d / view.tzoom; zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, f); return; }
    if (drag && pts.size === 1) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
      if (drag.moved) { view.tpanx = view.panx = drag.px + dx; view.tpany = view.pany = drag.py + dy; canvas.style.cursor = 'grabbing'; }
    } else if (e.pointerType === 'mouse') {
      const n = hit(e.clientX, e.clientY); const id = n ? n.id : null;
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
    const n = hit(x, y);
    if (n) { select(n.id); FT.audio.pluck(2 + Math.floor(n.seed * 5), 0.2); burst(n.mx, n.my, 8); }
    else if (hitTrunk(x, y)) { shake(); select(null); }
    else { select(null); burst(x, y, 20); FT.audio.chime(); }
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2); W = window.innerWidth; H = window.innerHeight; mobile = isMobile();
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR); canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    computeFit(); renderWall();
  }
  window.addEventListener('resize', resize);

  Object.assign(api, {
    start() { resize(); ensureSprites(); canvas.style.cursor = 'grab'; requestAnimationFrame(frame); },
    setPeople(p) { ensureSprites(); setPeople(p); },
    select, focus, resetView, burst, shake, gust: doGust,
    zoomBy(f) { zoomAt(W / 2, H / 2, f); },
    replay() { clock = -0.3; nodes.forEach(n => { n.popped = false; }); schedule(true); },
    refreshDecor() { sprites.season = null; ensureSprites(); nodes.forEach(genDecor); },
    refreshWall() { wallDirty = true; },
    ids() { return nodes.map(n => n.id); },
    randomId() { const v = nodes.filter(n => n.prog >= 1); const n = v[Math.floor(Math.random() * v.length)]; return n ? n.id : null; },
    selectedId() { return selectedId; }
  });
  return api;
})();
