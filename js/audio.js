/* Background music (mp3) + synthesised sound effects (WebAudio, pentatonic "sakura" scale) */
window.FT = window.FT || {};
FT.audio = (function () {
  const el = new Audio('music/cherry-blossoms.mp3');
  el.loop = true; el.preload = 'none';
  let ctx = null, sfxGain = null, noiseBuf = null, ambGain = null, ambStarted = false;
  let lastPluck = 0;
  const SCALE = [440, 493.88, 523.25, 659.25, 698.46, 880, 987.77, 1046.5, 1318.5];
  const api = { onchange: null };

  function S() { return FT.S; }
  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      sfxGain = ctx.createGain(); sfxGain.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    sfxGain.gain.value = S().sfx ? S().sfxVol / 100 : 0;
    return ctx;
  }
  function startAmbient() {
    if (ambStarted || !ensureCtx()) return;
    ambStarted = true;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    ambGain = ctx.createGain(); ambGain.gain.value = 0;
    src.connect(lp); lp.connect(ambGain); ambGain.connect(sfxGain); src.start();
  }

  api.playing = () => !el.paused;
  api.applyVolume = () => { el.volume = Math.min(1, Math.max(0, S().musicVol / 100)); if (sfxGain) sfxGain.gain.value = S().sfx ? S().sfxVol / 100 : 0; };
  api.play = () => {
    api.applyVolume();
    return el.play().then(() => { api.onchange && api.onchange(); }).catch(() => { api.onchange && api.onchange(); });
  };
  api.pause = () => { el.pause(); api.onchange && api.onchange(); };
  api.toggle = () => {
    S().music = el.paused; FT.save();
    el.paused ? api.play() : api.pause();
    return !el.paused;
  };
  /* Browsers block autoplay; start on the first gesture instead. */
  api.init = () => {
    api.applyVolume();
    el.addEventListener('play', () => api.onchange && api.onchange());
    el.addEventListener('pause', () => api.onchange && api.onchange());
    const kick = () => {
      if (S().music && el.paused) api.play();
      if (S().sfx) ensureCtx();
      ['pointerdown', 'keydown', 'touchstart'].forEach(e => window.removeEventListener(e, kick, true));
    };
    if (S().music) setTimeout(() => api.play(), 2500);
    ['pointerdown', 'keydown', 'touchstart'].forEach(e => window.addEventListener(e, kick, true));
  };

  function on() { return S().sfx && S().sfxVol > 0; }
  api.pluck = (i, vol = 0.22) => {
    if (!on() || !ensureCtx()) return;
    const now = ctx.currentTime;
    if (now - lastPluck < 0.05) return; lastPluck = now;
    const f = SCALE[((i % SCALE.length) + SCALE.length) % SCALE.length];
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2;
    lp.type = 'lowpass'; lp.frequency.value = 3200;
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(sfxGain);
    o.start(now); o2.start(now); o.stop(now + 1.4); o2.stop(now + 1.4);
  };
  api.chime = () => { [3, 5, 6, 8].forEach((n, i) => setTimeout(() => api.pluck(n, 0.14), i * 90)); };
  api.pop = () => api.pluck(1 + Math.floor(Math.random() * 4), 0.12);
  api.tick = () => {
    if (!on() || !ensureCtx()) return;
    const now = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(900, now); o.frequency.exponentialRampToValueAtTime(500, now + 0.06);
    g.gain.setValueAtTime(0.08, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    o.connect(g); g.connect(sfxGain); o.start(now); o.stop(now + 0.09);
  };
  api.whoosh = (amt = 1) => {
    if (!on() || !ensureCtx()) return;
    const now = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(300, now); bp.frequency.exponentialRampToValueAtTime(1100, now + 0.9); bp.frequency.exponentialRampToValueAtTime(300, now + 2);
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.28 * Math.min(1.5, amt), now + 0.8); g.gain.exponentialRampToValueAtTime(0.0001, now + 2);
    src.connect(bp); bp.connect(g); g.connect(sfxGain); src.start(now, Math.random()); src.stop(now + 2.1);
  };
  api.ambient = (level) => {
    if (!ctx || !S().sfx || !S().ambient) { if (ambGain) ambGain.gain.setTargetAtTime(0, ctx.currentTime, 0.3); return; }
    if (!ambStarted) startAmbient();
    if (ambGain) ambGain.gain.setTargetAtTime(Math.min(0.12, level * 0.07), ctx.currentTime, 0.4);
  };
  api.unlockChord = () => { [0, 3, 5].forEach((n, i) => setTimeout(() => api.pluck(n, 0.16), i * 110)); };
  return api;
})();
