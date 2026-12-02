/* Family-keeper access: password check (PBKDF2, nothing readable stored), encrypted GitHub token, saving to the repo */
window.FT = window.FT || {};
FT.auth = (function () {
  const cfg = () => FT.config;
  const enc = new TextEncoder();
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hex = u8 => [...u8].map(b => b.toString(16).padStart(2, '0')).join('');
  let key = null, token = null, unlocked = false, fails = 0;
  const api = {};

  async function derive(pw) {
    const km = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(cfg().salt), iterations: cfg().iter }, km, 512));
  }
  const aesKey = () => crypto.subtle.importKey('raw', key.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function loadToken() {
    token = null;
    try {
      const r = await fetch('data/token.enc.json?' + Date.now()); if (!r.ok) return;
      const j = await r.json();
      token = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.iv) }, await aesKey(), unb64(j.ct)));
    } catch (e) { token = null; }
  }
  api.unlock = async function (pw) {
    if (!(window.crypto && crypto.subtle)) throw new Error('Secure context required (use https).');
    if (fails >= 3) await new Promise(r => setTimeout(r, Math.min(8000, 1000 * fails)));
    const k = await derive(pw);
    if (hex(k.slice(0, 32)) !== cfg().verifier) { fails++; return false; }
    fails = 0; key = k; unlocked = true;
    try { sessionStorage.setItem('ft_k', b64(k)); } catch (e) { }
    await loadToken(); return true;
  };
  api.restore = async function () {
    let s = null; try { s = sessionStorage.getItem('ft_k'); } catch (e) { }
    if (!s) return false;
    try { const k = unb64(s); if (hex(k.slice(0, 32)) !== cfg().verifier) return false; key = k; unlocked = true; await loadToken(); return true; } catch (e) { return false; }
  };
  api.lock = function () { key = null; token = null; unlocked = false; try { sessionStorage.removeItem('ft_k'); } catch (e) { } };
  api.isUnlocked = () => unlocked;
  api.hasToken = () => !!token;
  api.connect = async function (t) {
    t = t.trim();
    const r = await fetch(`https://api.github.com/repos/${FT.gh.owner()}/${FT.gh.repo()}`, { headers: { Authorization: 'Bearer ' + t, Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error('bad');
    const j = await r.json(); if (j.permissions && !j.permissions.push) throw new Error('bad');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(), enc.encode(t)));
    token = t;
    await FT.gh.put('data/token.enc.json', JSON.stringify({ v: 1, iv: b64(iv), ct: b64(ct) }, null, 1), 'Connect family keeper token (encrypted)');
  };
  api.token = () => token;
  return api;
})();

FT.gh = (function () {
  const cfg = () => FT.config;
  const host = location.hostname, isPages = host.endsWith('.github.io');
  const owner = () => isPages ? host.split('.')[0] : cfg().owner;
  const repo = () => isPages ? (location.pathname.split('/')[1] || host) : cfg().repo;
  const branch = () => cfg().branch || 'main';
  const base = () => `https://api.github.com/repos/${owner()}/${repo()}/contents/`;
  const hdr = (t, raw) => { const h = { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' }; if (t) h.Authorization = 'Bearer ' + t; return h; };
  const toB64 = str => { const u = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  async function put(path, text, message, retry) {
    const t = FT.auth.token(); if (!t) throw new Error('no-token');
    const url = base() + path;
    let sha; const g = await fetch(url + '?ref=' + branch() + '&t=' + Date.now(), { headers: hdr(t) });
    if (g.ok) sha = (await g.json()).sha;
    const r = await fetch(url, { method: 'PUT', headers: { ...hdr(t), 'Content-Type': 'application/json' }, body: JSON.stringify({ message, content: toB64(text), branch: branch(), sha }) });
    if (!r.ok) { if ((r.status === 409 || r.status === 422) && !retry) return put(path, text, message, true); throw new Error('GitHub ' + r.status); }
    return r.json();
  }
  /* freshest copy straight from the API (Pages can lag a minute after a save) */
  async function latest(path) {
    try { const r = await fetch(base() + path + '?ref=' + branch() + '&t=' + Date.now(), { headers: hdr(FT.auth.token(), true) }); if (!r.ok) return null; return await r.text(); } catch (e) { return null; }
  }
  return { put, latest, owner, repo, branch };
})();

/* ---------- tree data ---------- */
FT.data = (function () {
  const api = { title: 'Our Family Tree', people: [], updated: '', dirty: false };
  const DRAFT = 'ft_draft_v1';
  function apply(j) { api.title = j.title || api.title; api.people = Array.isArray(j.people) ? j.people : []; api.updated = j.updated || ''; }
  api.toJSON = () => JSON.stringify({ title: api.title, updated: new Date().toISOString(), people: api.people }, null, 1);
  api.load = async function () {
    try { const r = await fetch('data/tree.json?' + Date.now()); if (r.ok) apply(await r.json()); } catch (e) { }
    let draft = null; try { draft = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) { }
    if (draft && draft.people) { apply(draft); api.dirty = true; api.restored = true; }
    return api;
  };
  api.refreshRemote = async function () {   // returns true if newer content was applied
    if (api.dirty) return false;
    const txt = await FT.gh.latest('data/tree.json'); if (!txt) return false;
    try { const j = JSON.parse(txt); if ((j.updated || '') > (api.updated || '')) { apply(j); return true; } } catch (e) { }
    return false;
  };
  api.touch = function () { api.dirty = true; try { localStorage.setItem(DRAFT, JSON.stringify({ title: api.title, people: api.people })); } catch (e) { } };
  api.save = async function () {
    const txt = api.toJSON();
    await FT.gh.put('data/tree.json', txt, 'Update family tree');
    api.updated = JSON.parse(txt).updated; api.dirty = false; try { localStorage.removeItem(DRAFT); } catch (e) { }
  };
  api.descendants = function (id) { const out = new Set([id]); let grew = true; while (grew) { grew = false; api.people.forEach(p => { if (((p.parent && out.has(p.parent)) || (p.spouseOf && out.has(p.spouseOf))) && !out.has(p.id)) { out.add(p.id); grew = true; } }); } return out; };
  return api;
})();
