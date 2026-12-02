/* UI glue: settings, navbar, explore, member card, family-keeper editor */
window.FT = window.FT || {};
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const SKEY = 'ft_settings_v1';
  const DEFAULTS = { lang: 'en', theme: 'auto', season: 'spring', wind: 50, autoGust: true, petals: 45, fall: 50, blossoms: 55, growth: 1, texture: 60, labels: true, fireflies: true, music: true, musicVol: 50, sfx: true, sfxVol: 60, ambient: true, reduce: false,
    wallStyle: 'plaster', wallColor: 'cream', texScale: 100, wear: 35, vignette: 60, floorStyle: 'wood', lampMode: 'auto', lampGlow: 70, lampColor: 'warm', pots: true, bark: 80, parallax: 50, shadow: 60, sunlight: 70, perf: 'auto' };
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch (e) { }
  FT.S = Object.assign({}, DEFAULTS, window.innerWidth < 720 ? { petals: 25, blossoms: 40 } : {}, saved);
  if (!saved.reduce && window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) FT.S.reduce = true;
  FT.save = () => { try { localStorage.setItem(SKEY, JSON.stringify(FT.S)); } catch (e) { } };

  const E = FT.engine, A = FT.audio, D = FT.data, S = FT.S;
  let sel = null, mode = 'new', pendingPhoto;
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200); }

  /* ---------- panels & navbar ---------- */
  let openName = 'tree';
  function moveInk() {
    const b = $('#links button.active'), ink = $('#ink'), l = $('#links'); if (!b) return;
    ink.style.width = b.offsetWidth + 'px'; ink.style.transform = `translateX(${b.offsetLeft}px)`;
    void l;
  }
  function openPanel(name) {
    if (name === openName) name = 'tree';
    openName = name;
    $$('#links button').forEach(b => b.classList.toggle('active', b.dataset.panel === name));
    ['explore', 'settings', 'admin'].forEach(n => { const p = $('#panel-' + n), on = n === name; p.classList.toggle('open', on); p.setAttribute('aria-hidden', String(!on)); p.inert = !on; });
    moveInk(); A.tick();
    if (name === 'explore') buildExplore();
    if (name === 'admin') { fillForm(); setTimeout(() => { const f = A_unlocked() ? $('#fName') : $('#pw'); f && f.focus({ preventScroll: true }); }, 350); }
  }
  $$('#links button').forEach(b => b.addEventListener('click', () => openPanel(b.dataset.panel)));
  $$('[data-close]').forEach(b => b.addEventListener('click', () => openPanel('tree')));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && openName !== 'tree') openPanel('tree'); });
  window.addEventListener('resize', moveInk);

  /* ---------- settings ---------- */
  const A_unlocked = () => FT.auth.isUnlocked();
  function fmt(k, v) { return k === 'growth' ? '×' + (+v).toFixed(2).replace(/0$/, '') : (k === 'wind' || k === 'petals' || k === 'fall' || k === 'blossoms' || k === 'texture' || k === 'musicVol' || k === 'sfxVol') ? v : v; }
  function syncSettingsUI() {
    $$('[data-set]').forEach(el => { const k = el.dataset.set; if (el.type === 'checkbox') el.checked = !!S[k]; else el.value = S[k]; });
    $$('[data-out]').forEach(o => { o.textContent = fmt(o.dataset.out, S[o.dataset.out]); });
    $$('[data-seg]').forEach(g => $$('button', g).forEach(b => b.classList.toggle('on', S[g.dataset.seg] === b.dataset.v)));
    $('#quickVol').value = S.musicVol;
    $('#langIc').textContent = FT.langLabel[S.lang];
    $('#themeIc').textContent = effTheme() === 'night' ? '☀️' : '🌙';
  }
  function effTheme() { return S.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day') : S.theme; }
  function changed(k) {
    FT.save();
    if (k === 'lang') { FT.applyLang(); buildExplore(); buildChips(); fillForm(); updateStatus(); updateMusicUI(); updateTitle(); if (sel) showCard(sel); }
    if (k === 'perf') E.setPerf();
    if (k === 'season' || k === 'blossoms') E.refreshDecor();
    if (['texture', 'texScale', 'sunlight', 'wallStyle', 'wallColor', 'wear', 'vignette', 'floorStyle', 'lampMode', 'lampGlow', 'lampColor'].includes(k)) E.refreshWall();
    if (k === 'music') { S.music ? A.play() : A.pause(); }
    if (k === 'musicVol' || k === 'sfxVol' || k === 'sfx') A.applyVolume();
    if (k === 'theme') document.documentElement.dataset.theme = effTheme();
    syncSettingsUI();
  }
  FT.set = (k, v) => { S[k] = v; changed(k); };
  $$('[data-set]').forEach(el => {
    const k = el.dataset.set;
    el.addEventListener('input', () => { S[k] = el.type === 'checkbox' ? el.checked : parseFloat(el.value); changed(k); });
  });
  $$('[data-seg]').forEach(g => $$('button', g).forEach(b => b.addEventListener('click', () => { A.tick(); FT.set(g.dataset.seg, b.dataset.v); })));
  $('#quickVol').addEventListener('input', e => { S.musicVol = +e.target.value; changed('musicVol'); });
  $('#btnReplay').addEventListener('click', () => { E.replay(); openPanel('tree'); A.chime(); });
  $('#btnView').addEventListener('click', () => { E.resetView(); A.tick(); });
  $('#btnReset').addEventListener('click', () => { Object.assign(S, DEFAULTS); FT.save(); ['lang', 'season', 'blossoms', 'texture', 'theme', 'musicVol', 'wallStyle'].forEach(k => changed(k)); S.music ? A.play() : A.pause(); });

  /* ---------- top controls ---------- */
  function toggleTheme() { FT.set('theme', effTheme() === 'night' ? 'day' : 'night'); A.tick(); }
  function cycleLang() { const o = FT.langOrder; FT.set('lang', o[(o.indexOf(S.lang) + 1) % o.length]); A.tick(); }
  function cycleSeason() { const o = ['spring', 'summer', 'autumn']; FT.set('season', o[(o.indexOf(S.season) + 1) % 3]); A.chime(); }
  $('#themeBtn').addEventListener('click', toggleTheme);
  $('#langBtn').addEventListener('click', cycleLang);
  $('#musicBtn').addEventListener('click', () => { A.toggle(); updateMusicUI(); syncSettingsUI(); });
  function updateMusicUI() {
    const on = A.playing(), b = $('#musicBtn');
    b.classList.toggle('playing', on); $('#eq').classList.toggle('on', on);
    $('#musicIc').textContent = on ? '❚❚' : '♪';
    const l = FT.t(on ? 'pause' : 'play'); b.setAttribute('aria-label', l); b.title = l;
  }
  A.onchange = updateMusicUI;
  $('#zin').addEventListener('click', () => E.zoomBy(1.25));
  $('#zout').addEventListener('click', () => E.zoomBy(0.8));
  $('#zfit').addEventListener('click', () => E.resetView());

  /* ---------- explore ---------- */
  function buildExplore() {
    const box = $('#exploreCards'); box.innerHTML = '';
    const items = [
      ['🌱', 'grow', () => { E.replay(); A.chime(); }],
      ['🍃', 'wind', () => E.gust(1.9)],
      ['🌸', 'petals', () => { for (let i = 0; i < 6; i++) setTimeout(() => E.burst(innerWidth * (0.15 + Math.random() * 0.7), innerHeight * (0.15 + Math.random() * 0.4), 24), i * 120); A.chime(); }],
      ['🌗', 'theme', toggleTheme],
      ['🎶', 'music', () => { A.toggle(); updateMusicUI(); syncSettingsUI(); }],
      ['🍂', 'season', cycleSeason],
      ['✨', 'lineage', () => { const id = E.randomId(); if (id) E.select(id, { quiet: true }); A.pluck(4); }],
      ['🌳', 'shake', () => E.shake()],
      ['🌐', 'lang', cycleLang]
    ];
    items.forEach(([ic, k, fn], i) => {
      const b = document.createElement('button'); b.className = 'xcard'; b.style.setProperty('--i', i);
      b.innerHTML = `<span class="xi">${ic}</span><strong>${FT.t('ex_' + k + '_t')}</strong><small>${FT.t('ex_' + k + '_d')}</small>`;
      b.addEventListener('click', () => { openPanel('tree'); setTimeout(fn, 250); });
      box.appendChild(b);
    });
    buildChips();
  }
  function buildChips() {
    const box = $('#memberChips'); box.innerHTML = '';
    D.people.forEach(p => {
      const b = document.createElement('button'); b.className = 'chip' + (p.deceased ? ' dead' : ''); b.textContent = p.name;
      b.addEventListener('click', () => { openPanel('tree'); setTimeout(() => { E.select(p.id); E.focus(p.id); A.pluck(3); }, 250); });
      box.appendChild(b);
    });
  }

  /* ---------- member card ---------- */
  function photoStyle(el, p) {
    if (p && p.photo) { el.style.backgroundImage = `url("${p.photo}")`; el.textContent = ''; }
    else { el.style.backgroundImage = 'none'; el.textContent = p && p.name ? [...p.name][0].toUpperCase() : ''; }
  }
  function showCard(p) {
    const c = $('#memberCard'); c.hidden = false; requestAnimationFrame(() => c.classList.add('show'));
    photoStyle($('#cardPhoto'), p); $('#cardName').textContent = p.name;
    const hostOf = p.spouseOf ? D.people.find(x => x.id === p.spouseOf) : p, par = hostOf && D.people.find(x => x.id === hostOf.parent);
    $('#cardSub').textContent = par ? FT.t('card_child_of', { name: par.name }) : '';
    $('#cardBio').textContent = p.bio || '';
    c.classList.toggle('memorial', !!p.deceased);
    $('#cardMemorial').hidden = !p.deceased;
    const kids = D.people.filter(x => x.parent === (hostOf || p).id).length, meta = $('#cardMeta'); meta.innerHTML = '';
    if (p.born) meta.insertAdjacentHTML('beforeend', `<li>🎂 ${esc(FT.t('card_born', { born: p.born }))}</li>`);
    if (p.deceased && p.died) meta.insertAdjacentHTML('beforeend', `<li>🕊️ ${esc(FT.t('card_died', { d: p.died }))}</li>`);
    const sp = p.spouseOf && D.people.find(x => x.id === p.spouseOf) || D.people.find(x => x.spouseOf === p.id);
    if (sp) meta.insertAdjacentHTML('beforeend', `<li>💞 ${esc(FT.t('card_spouse', { name: sp.name }))}</li>`);
    if (p.partner) meta.insertAdjacentHTML('beforeend', `<li>💞 ${esc(FT.t('card_partner', { name: p.partner }))}</li>`);
    if (kids) meta.insertAdjacentHTML('beforeend', `<li>🌿 ${esc(FT.t('card_kids', { n: kids }))}</li>`);
    $('#cardEdit').textContent = (A_unlocked() ? '✏️ ' : '🔒 ') + FT.t('edit_this');
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function hideCard() { const c = $('#memberCard'); c.classList.remove('show'); setTimeout(() => { if (!c.classList.contains('show')) c.hidden = true; }, 250); }
  $('#cardClose').addEventListener('click', () => E.select(null));
  $('#cardEdit').addEventListener('click', () => openPanel('admin'));
  E.onSelect = (p, opts) => {
    sel = p; mode = p ? 'edit' : mode;
    if (p) showCard(p); else hideCard();
    fillForm();
  };

  /* ---------- editor ---------- */
  function updateTitle() { const t = (!D.title || D.title === 'Kushwaha Family Tree') ? FT.t('title') : D.title; $('#treeTitle').textContent = t; $('#brandTitle').textContent = FT.t('title'); }
  function updateStatus() {
    const un = A_unlocked();
    $('#lockedView').hidden = un; $('#openView').hidden = !un;
    $('#lockMsg').textContent = sel ? FT.t('edit_prompt', { name: sel.name }) : FT.t('admin_locked');
    $('#lockIc').textContent = un ? '🔓' : '🔒';
    const g = $('#ghStatus'); g.textContent = FT.auth.hasToken() ? FT.t('gh_ok') : FT.t('gh_none'); g.classList.toggle('ok', FT.auth.hasToken());
    const d = $('#dirtyStatus'); d.textContent = D.dirty ? FT.t('unsaved') : FT.t('all_saved'); d.classList.toggle('warn', D.dirty);
    if (un && !FT.auth.hasToken()) $('#ghBox').open = true;
  }
  function parentOptions(excludeId) {
    const ex = excludeId ? D.descendants(excludeId) : new Set(), s = $('#fParent'), cur = s.value;
    s.innerHTML = `<option value="">${esc(FT.t('parent_none'))}</option>` + D.people.filter(p => !ex.has(p.id)).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    s.value = cur;
  }
  function spouseOptions(selfId) {
    const s = $('#fSpouse'), cur = s.value, hasSp = new Set(D.people.filter(p => p.spouseOf).map(p => p.spouseOf));
    s.innerHTML = `<option value="">${esc(FT.t('spouse_none'))}</option>` + D.people.filter(p => !p.spouseOf && p.id !== selfId && (!hasSp.has(p.id) || (selfId && D.people.find(x => x.id === selfId && x.spouseOf === p.id)))).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    s.value = cur;
  }
  function toggleDied() { $('#diedRow').hidden = !$('#fDeceased').checked; }
  $('#fDeceased').addEventListener('change', toggleDied);
  function setKind(v) { $$('#fKind button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); }
  const getKind = () => ($('#fKind .on') || {}).dataset ? $('#fKind .on').dataset.v : 'fruit';
  function fillForm() {
    if (!A_unlocked()) { updateStatus(); return; }
    $('#fTitle').value = D.title || '';
    parentOptions(mode === 'edit' && sel ? sel.id : null); spouseOptions(mode === 'edit' && sel ? sel.id : null);
    pendingPhoto = undefined; $('#fPhoto').value = '';
    if (mode === 'edit' && sel) {
      $('#fName').value = sel.name || ''; $('#fParent').value = sel.parent || ''; $('#fBorn').value = sel.born || ''; $('#fPartner').value = sel.partner || '';
      $('#fBio').value = sel.bio || ''; setKind(sel.kind || 'fruit'); photoStyle($('#fPhotoPrev'), sel);
      $('#fSpouse').value = sel.spouseOf || ''; $('#fDeceased').checked = !!sel.deceased; $('#fDied').value = sel.died || ''; toggleDied();
      $('#btnPartner').hidden = !!sel.spouseOf || D.people.some(x => x.spouseOf === sel.id);
      $('#selInfo').textContent = FT.t('selected') + ': ' + sel.name;
      $('#btnAdd').textContent = FT.t('add'); $('#btnUpdate').hidden = false; $('#btnTrim').hidden = false;
    } else {
      if (!$('#fName').value && !$('#fBio').value) { /* keep typed text on re-render */ }
      photoStyle($('#fPhotoPrev'), null); $('#fSpouse').value = ''; $('#fDeceased').checked = false; toggleDied(); $('#btnPartner').hidden = true;
      $('#selInfo').textContent = FT.t('none_selected');
      $('#btnAdd').textContent = FT.t('add'); $('#btnUpdate').hidden = true; $('#btnTrim').hidden = true;
    }
    updateStatus();
  }
  function newMode(parentId, spouseId) {
    mode = 'new';
    ['#fName', '#fBorn', '#fPartner', '#fBio'].forEach(s => $(s).value = ''); setKind(parentId ? 'leaf' : 'fruit');
    pendingPhoto = undefined; $('#fPhoto').value = ''; photoStyle($('#fPhotoPrev'), null);
    parentOptions(null); spouseOptions(null); $('#fParent').value = parentId || ''; $('#fSpouse').value = spouseId || ''; $('#fDeceased').checked = false; $('#fDied').value = ''; toggleDied(); $('#btnPartner').hidden = true;
    const hostId = parentId || spouseId; $('#selInfo').textContent = hostId ? (spouseId ? '💞 ' : '🌿 ') + (D.people.find(p => p.id === hostId) || {}).name + ' →' : FT.t('none_selected');
    $('#btnUpdate').hidden = true; $('#btnTrim').hidden = true; $('#fName').focus();
  }
  function afterChange(msg) {
    D.touch(); E.setPeople(D.people); updateStatus(); buildChips(); updateTitle();
    if (msg) toast(msg);
  }
  function readForm() { return { name: $('#fName').value.trim(), parent: $('#fParent').value || null, born: $('#fBorn').value.trim(), partner: $('#fPartner').value.trim(), bio: $('#fBio').value.trim(), kind: getKind(), spouseOf: $('#fSpouse').value || undefined, deceased: $('#fDeceased').checked || undefined, died: $('#fDeceased').checked ? $('#fDied').value.trim() : undefined }; }
  $$('#fKind button').forEach(b => b.addEventListener('click', () => { setKind(b.dataset.v); A.tick(); }));
  $('#fTitle').addEventListener('change', e => { D.title = e.target.value.trim() || 'Our Family Tree'; afterChange(FT.t('updated')); });
  $('#fPhoto').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image(), url = URL.createObjectURL(f);
    img.onload = () => {
      const s = 192, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
      const r = Math.max(s / img.width, s / img.height); g.drawImage(img, (s - img.width * r) / 2, (s - img.height * r) / 2, img.width * r, img.height * r);
      pendingPhoto = c.toDataURL('image/jpeg', 0.82); URL.revokeObjectURL(url); photoStyle($('#fPhotoPrev'), { photo: pendingPhoto });
    };
    img.src = url;
  });
  $('#btnAdd').addEventListener('click', () => {
    if (mode === 'edit' && sel) { newMode(sel.id); A.tick(); return; }   // "grow further" from the selected branch
    const f = readForm(); if (!f.name) { toast(FT.t('need_name')); $('#fName').focus(); return; }
    if (f.spouseOf) f.parent = null;
    const p = Object.assign({ id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e3).toString(36) }, f);
    if (pendingPhoto) p.photo = pendingPhoto;
    D.people.push(p); afterChange(FT.t('added')); A.chime(); E.select(p.id); E.burst(innerWidth / 2, innerHeight * 0.3, 18);
  });
  $('#btnPartner').addEventListener('click', () => { if (sel) { newMode(null, sel.id); A.tick(); } });
  $('#btnUpdate').addEventListener('click', () => {
    if (!sel) return; const f = readForm(); if (!f.name) { toast(FT.t('need_name')); return; }
    if (f.spouseOf) f.parent = null;
    ['spouseOf', 'deceased', 'died'].forEach(k => { if (f[k] === undefined) delete sel[k]; });
    Object.assign(sel, f); if (pendingPhoto) sel.photo = pendingPhoto;
    afterChange(FT.t('updated')); A.pluck(3); showCard(sel);
  });
  $('#btnTrim').addEventListener('click', () => {
    if (!sel || !confirm(FT.t('confirm_trim', { name: sel.name }))) return;
    const gone = D.descendants(sel.id); D.people = D.people.filter(p => !gone.has(p.id));
    sel = null; mode = 'new'; afterChange(FT.t('trimmed')); E.select(null); newMode(null); A.whoosh(0.6);
  });
  $('#btnClear').addEventListener('click', () => { E.select(null); sel = null; newMode(null); });
  $('#btnSave').addEventListener('click', async () => {
    const m = $('#saveMsg'); m.className = 'msg';
    if (!FT.auth.hasToken()) { m.textContent = FT.t('save_local'); $('#ghBox').open = true; return; }
    m.textContent = FT.t('saving'); $('#btnSave').disabled = true;
    try { await D.save(); m.textContent = FT.t('saved_ok'); m.classList.add('ok'); A.chime(); updateStatus(); }
    catch (e) { m.textContent = 'Error: ' + e.message; m.classList.add('bad'); }
    $('#btnSave').disabled = false;
  });
  $('#btnConnect').addEventListener('click', async () => {
    const t = $('#fToken').value.trim(); if (!t) return; const m = $('#saveMsg'); m.className = 'msg'; m.textContent = FT.t('saving');
    try { await FT.auth.connect(t); $('#fToken').value = ''; m.textContent = FT.t('gh_ok'); m.classList.add('ok'); $('#ghBox').open = false; updateStatus(); A.chime(); }
    catch (e) { m.textContent = FT.t('gh_bad'); m.classList.add('bad'); }
  });
  $('#lockedView').addEventListener('submit', async e => {
    e.preventDefault(); const pw = $('#pw'), m = $('#pwMsg'), btn = $('#btnUnlock'); m.className = 'msg'; if (!pw.value) return;
    btn.disabled = true;
    try {
      const ok = await FT.auth.unlock(pw.value); pw.value = '';
      if (ok) { m.textContent = ''; toast(FT.t('unlocked')); A.unlockChord(); mode = sel ? 'edit' : 'new'; fillForm(); updateStatus(); }
      else { m.textContent = FT.t('wrong'); m.classList.add('bad'); }
    } catch (err) { m.textContent = err.message; m.classList.add('bad'); }
    btn.disabled = false;
  });
  $('#btnLock').addEventListener('click', () => { FT.auth.lock(); updateStatus(); if (sel) showCard(sel); A.tick(); });
  window.addEventListener('beforeunload', e => { if (D.dirty && A_unlocked() && FT.auth.hasToken()) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- boot ---------- */
  (async function boot() {
    FT.applyLang(); syncSettingsUI(); document.documentElement.dataset.theme = effTheme();
    await D.load(); updateTitle();
    E.start(); E.setPeople(D.people);
    A.init(); updateMusicUI(); moveInk();
    E.onQuality = lv => { toast(FT.t('perf_down')); };
    document.fonts && document.fonts.ready.then(moveInk);
    if (await FT.auth.restore()) { mode = 'new'; }
    updateStatus(); fillForm(); buildChips();
    if (D.restored) toast(FT.t('draft'));
    D.refreshRemote().then(ch => { if (ch) { E.setPeople(D.people); updateTitle(); buildChips(); fillForm(); } });
    setTimeout(() => $('#hint').classList.add('fade'), 9000);
  })();
})();
