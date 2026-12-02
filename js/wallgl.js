/* Photoreal wall + floor: WebGL2 shader using real CC0 albedo + normal maps (Poly Haven),
   lit by ambient sky light, a window sunbeam with moving leaf shadows, and the two wall lamps. */
window.FT = window.FT || {};
FT.wallgl = (function () {
  const api = { ok: false };
  const cv = document.getElementById('wallgl');
  let gl = null, prog = null, U = {}, vao = null, scale = 1;
  const texs = {};   // name -> {d, n, ready}
  const WALL = { plaster: ['plaster', 1000], brick: ['brick', 760], stone: ['stone', 800], wood: ['wood', 700], worn: ['worn', 950], concrete: ['concrete', 950] };
  const FLOOR = { wood: ['wood', 560], tile: ['tile', 520], stone: ['cobble', 560] };
  const WALLTINT = { cream: [0.9, 0.86, 0.79], sand: [0.86, 0.79, 0.64], rose: [0.93, 0.8, 0.8], sage: [0.8, 0.86, 0.76], sky: [0.76, 0.85, 0.93], terracotta: [0.85, 0.52, 0.4], charcoal: [0.42, 0.43, 0.48] };
  const TINTAMT = { plaster: 0.9, concrete: 0.8, worn: 0.65, brick: 0.3, stone: 0.3, wood: 0.35 };
  const LAMPC = { warm: [1.0, 0.72, 0.4], cool: [0.72, 0.85, 1.0], rose: [1.0, 0.64, 0.78] };

  const FS = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uFloorY, uHorizY, uTime, uNight, uTexK, uTintAmt, uVig, uWear, uSun, uScaleW, uScaleF, uLampScale;
uniform vec2 uPar; uniform vec3 uTint, uLampCol, uLamp0, uLamp1;
uniform sampler2D uWD, uWN, uFD, uFN;
out vec4 o;
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s; }
vec3 lampLight(vec3 lamp, vec3 N, vec2 fc, float floorMix){
  vec2 d2 = lamp.xy - fc; vec3 L = vec3(d2, 80.0); float dist = length(L); L /= dist;
  float R = 300.0*uLampScale, att = 1.0/(1.0+pow(dist/R,2.0)), dif = max(dot(N,L),0.0);
  float vert = abs(d2.y)/max(length(d2),1.0), lobe = 0.3+0.7*smoothstep(0.15,0.9,vert);
  float spec = pow(max(dot(N, normalize(L+vec3(0.,0.,1.))),0.),18.0)*0.16;
  return uLampCol*lamp.z*(dif*att*lobe*2.6*mix(1.0,0.55,floorMix) + spec*att);
}
void main(){
  vec2 fc = vec2(gl_FragCoord.x, uRes.y-gl_FragCoord.y);
  float isF = step(uFloorY, fc.y);
  vec3 alb, N;
  if (isF < 0.5) {
    vec2 uv = (fc+uPar)/uScaleW;
    vec3 d = texture(uWD, uv).rgb; vec3 n = texture(uWN, uv).xyz*2.0-1.0;
    float lum = dot(d, vec3(0.299,0.587,0.114));
    vec3 tinted = uTint * clamp(lum/0.55, 0.0, 1.6);
    alb = mix(d, tinted, uTintAmt);
    alb = mix(uTint*0.85, alb, uTexK);
    float rel = uTexK*1.5;
    N = normalize(vec3(n.x*rel, -n.y*rel, max(n.z,0.25)));
  } else {
    float z = (uFloorY-uHorizY)/max(fc.y-uHorizY, 1.0);
    vec2 uv = vec2((fc.x-uRes.x*0.5)*z + uPar.x*1.6, z*720.0)/uScaleF;
    alb = texture(uFD, uv).rgb; vec3 n = texture(uFN, uv).xyz*2.0-1.0;
    N = normalize(vec3(n.x*uTexK, -0.55 - n.y*0.4*uTexK, 0.78));
  }
  // base lighting: bright sky ambient by day, dim blue by night
  vec3 Lk = normalize(vec3(0.5,-0.55,0.65));
  vec3 keyC = mix(vec3(1.0,0.94,0.82)*1.05, vec3(0.45,0.56,0.95)*0.55, uNight);
  vec3 ambC = mix(vec3(0.99,0.97,0.94)*0.74, vec3(0.2,0.25,0.42)*0.6, uNight);
  float kd = max(dot(N,Lk),0.0);
  vec3 light = ambC + keyC*kd*0.5;
  // window sunbeam / moonbeam with swaying leaf shadows
  if (uSun > 0.01) {
    vec2 q = fc/uRes - vec2(0.2,0.36); float ca=cos(-0.38), sa=sin(-0.38); q = mat2(ca,-sa,sa,ca)*q;
    vec2 b = abs(q)-vec2(0.125,0.21);
    float box = 1.0 - smoothstep(0.0,0.035,max(b.x,b.y));
    if (box > 0.003) {
      float bars = max(1.0-smoothstep(0.0,0.012,abs(q.x)), 1.0-smoothstep(0.0,0.012,abs(q.y+0.03)));
      float lm = smoothstep(0.46,0.62,fbm(q*9.0 + vec2(uTime*0.05, uTime*0.035)));
      float beam = box*(1.0-0.9*bars)*(1.0-0.5*lm);
      light += mix(vec3(1.0,0.84,0.58), vec3(0.4,0.52,0.95), uNight)*beam*uSun*mix(0.34,0.14,uNight)*(0.7+0.5*kd);
    }
  }
  // lamps
  light += lampLight(uLamp0, N, fc, isF) + lampLight(uLamp1, N, fc, isF);
  vec3 col = alb*light;
  // wear: damp stains and grime
  if (isF < 0.5 && uWear > 0.01) {
    float st = fbm(fc/vec2(700.,500.)+3.0);
    float top = smoothstep(0.6,0.0,fc.y/uFloorY), low = smoothstep(0.75,1.0,fc.y/uFloorY);
    col *= 1.0 - uWear*(0.34*top*smoothstep(0.35,0.75,st) + 0.2*low*st);
  } else if (isF > 0.5) {
    float t = (fc.y-uFloorY)/(uRes.y-uFloorY);
    col *= 0.78 + 0.3*t;
    vec3 refl = uLampCol*(uLamp0.z*exp(-abs(fc.x-uLamp0.x)/70.0) + uLamp1.z*exp(-abs(fc.x-uLamp1.x)/70.0))*0.1*(1.0-t);
    col += refl;
  }
  // wall/floor contact shadow
  col *= 1.0 - 0.5*smoothstep(26.0,0.0,abs(fc.y-uFloorY))*step(fc.y,uFloorY);
  // vignette
  vec2 v = fc/uRes - 0.5; col *= 1.0 - uVig*smoothstep(0.25,0.85,length(v*vec2(1.0,1.1)));
  col += (hash(fc+uTime)-0.5)/180.0;   // film grain / dither
  o = vec4(pow(col, vec3(1.02)), 1.0);
}`;

  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function mkTex(img) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); else return t;
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  }
  function placeholder(rgba) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; }
  function load(name) {
    if (texs[name]) return texs[name];
    const rec = texs[name] = { d: placeholder([170, 160, 148, 255]), n: placeholder([128, 128, 255, 255]), ready: false };
    let left = 2;
    [['d', 'diff'], ['n', 'nor']].forEach(([k, suf]) => {
      const img = new Image(); img.onload = () => { rec[k] = mkTex(img); if (!--left) rec.ready = true; }; img.src = `assets/tex/${name}_${suf}.webp`;
    });
    return rec;
  }

  api.init = function () {
    try {
      gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'low-power' }); if (!gl) return false;
      const vs = sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); gl_Position = vec4(p*2.0-1.0,0.,1.); }');
      prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog); vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      'uRes uFloorY uHorizY uTime uNight uTexK uTintAmt uVig uWear uSun uScaleW uScaleF uLampScale uPar uTint uLampCol uLamp0 uLamp1 uWD uWN uFD uFN'.split(' ').forEach(n => U[n] = gl.getUniformLocation(prog, n));
      api.ok = true; cv.style.display = 'block'; return true;
    } catch (e) { console.warn('WebGL wall unavailable, using 2D fallback', e); api.ok = false; cv.style.display = 'none'; return false; }
  };
  api.resize = function (W, H, DPR, cap) {
    scale = Math.min(1, Math.max(0.45, (cap || 1100) / Math.max(W, 1)));
    cv.width = Math.round(W * Math.min(DPR, 1) * scale); cv.height = Math.round(H * Math.min(DPR, 1) * scale);
    if (gl) gl.viewport(0, 0, cv.width, cv.height);
  };
  /* p: {W,H,floorY,time,night,settings,lamps:[{x,y,i}],lampScale,par:[x,y]} */
  api.render = function (p) {
    if (!api.ok) return;
    const s = p.s, w = WALL[s.wallStyle] || WALL.plaster, f = FLOOR[s.floorStyle] || FLOOR.wood, W = load(w[0]), F = load(f[0]);
    gl.useProgram(prog); gl.bindVertexArray(vao);
    [[0, W.d, 'uWD'], [1, W.n, 'uWN'], [2, F.d, 'uFD'], [3, F.n, 'uFN']].forEach(([i, t, n]) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U[n], i); });
    const k = scale * Math.min(window.devicePixelRatio || 1, 1), sc = s.texScale / 100;
    gl.uniform2f(U.uRes, p.W * k, p.H * k); gl.uniform1f(U.uFloorY, p.floorY * k); gl.uniform1f(U.uHorizY, p.H * 0.3 * k);
    gl.uniform1f(U.uTime, p.time); gl.uniform1f(U.uNight, p.night); gl.uniform1f(U.uTexK, s.texture / 100);
    gl.uniform1f(U.uTintAmt, TINTAMT[s.wallStyle] != null ? TINTAMT[s.wallStyle] : 0.8); gl.uniform1f(U.uVig, s.vignette / 100 * 0.55);
    gl.uniform1f(U.uWear, s.wear / 100); gl.uniform1f(U.uSun, s.sunlight / 100);
    gl.uniform1f(U.uScaleW, w[1] * sc * k); gl.uniform1f(U.uScaleF, f[1] * sc * k); gl.uniform1f(U.uLampScale, p.lampScale * k);
    gl.uniform2f(U.uPar, p.par[0] * k, p.par[1] * k);
    const t = WALLTINT[s.wallColor] || WALLTINT.cream; gl.uniform3f(U.uTint, t[0], t[1], t[2]);
    const lc = LAMPC[s.lampColor] || LAMPC.warm; gl.uniform3f(U.uLampCol, lc[0], lc[1], lc[2]);
    const L = p.lamps; gl.uniform3f(U.uLamp0, L[0].x * k, L[0].y * k, L[0].i); gl.uniform3f(U.uLamp1, L[1].x * k, L[1].y * k, L[1].i);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return api;
})();
