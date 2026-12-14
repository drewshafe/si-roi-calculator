// sb.js — ShipInsure calculators shared Supabase client (Tier 2: saved links / folders)
// The publishable key is PUBLIC by design (client-side), fenced by row-level security.
// This is NOT a service/secret key. See supabase-schema.sql for the security model.
(function () {
  const SB_URL = 'https://oiljklutlmtztascnkpm.supabase.co';
  const SB_KEY = 'sb_publishable_DTbJR5CxMe6wFYKKhogEtQ_XJyp4nMs';
  const CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';

  let _client = null, _loading = null;
  async function client() {
    if (_client) return _client;
    if (!_loading) {
      _loading = new Promise((resolve, reject) => {
        if (window.supabase && window.supabase.createClient) return resolve();
        const s = document.createElement('script');
        s.src = CDN; s.onload = resolve;
        s.onerror = () => reject(new Error('supabase-js failed to load'));
        document.head.appendChild(s);
      }).then(() => {
        _client = window.supabase.createClient(SB_URL, SB_KEY, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
      });
    }
    await _loading;
    return _client;
  }

  // ── Auth (rep magic-link) ──────────────────────────────────────────────
  async function currentUser() { const c = await client(); const { data } = await c.auth.getUser(); return data ? data.user : null; }
  async function signInMagic(email) {
    const c = await client();
    // Public signups are disabled — only already-invited reps can sign in, so don't
    // attempt to create a user (that would be rejected). Existing users get a link.
    return c.auth.signInWithOtp({ email: email, options: { shouldCreateUser: false, emailRedirectTo: location.href.split('#')[0] } });
  }
  async function signOut() { const c = await client(); return c.auth.signOut(); }
  // The signed-in rep's id ('' signed out). Lists default to the rep's own folders and calcs;
  // hub admins can see everyone's (Supabase allows it), so they pass { all: true } for that.
  async function myId() {
    const c = await client();
    try { const { data } = await c.auth.getSession(); return (data && data.session && data.session.user && data.session.user.id) || ''; } catch (e) { return ''; }
  }
  // One row by its exact id through a SECURITY DEFINER function (per-rep-folders.sql), so merchant
  // links open signed out and reps can open a teammate's link. Until that SQL runs, the old table read.
  async function byId(fn, table, cols, id) {
    const c = await client();
    const r = await c.rpc(fn, { p_id: String(id) });
    if (!r.error) { if (!r.data) throw new Error('Not found'); return r.data; }
    const { data, error } = await c.from(table).select(cols).eq('id', id).single();
    if (error) throw error;
    return data;
  }

  // ── Storage (logo images) ──────────────────────────────────────────────
  // Upload a data: URL to the logos bucket; return its public URL.
  async function uploadLogo(dataUrl) {
    if (!dataUrl || dataUrl.indexOf('data:') !== 0) return dataUrl || null;
    const c = await client();
    const blob = await (await fetch(dataUrl)).blob();
    const ext = ((blob.type.split('/')[1]) || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    const path = 'l/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
    const { error } = await c.storage.from('logos').upload(path, blob, { contentType: blob.type, upsert: false });
    if (error) throw error;
    return c.storage.from('logos').getPublicUrl(path).data.publicUrl;
  }

  // ── Configs (saved calculator links) ───────────────────────────────────
  // save({id?, merchant, kind, title, data, logoUrl?}) → { id, edit_token }
  async function saveConfig(cfg) {
    const c = await client();
    const row = {
      merchant: cfg.merchant || '', kind: cfg.kind || 'proposal',
      title: cfg.title || '', data: cfg.data || {},
      updated_by: 'rep', updated_at: new Date().toISOString()
    };
    if (cfg.logoUrl != null) row.logo_path = cfg.logoUrl;
    if (cfg.merchant_ref != null) row.merchant_ref = cfg.merchant_ref;
    const q = c.from('configs');
    const res = cfg.id
      ? await q.update(row).eq('id', cfg.id).select('id, edit_token').single()
      : await q.insert(row).select('id, edit_token').single();
    if (res.error) throw res.error;
    return res.data;
  }
  async function loadConfig(id) {
    return byId('config_get', 'configs', 'id, merchant, merchant_ref, kind, title, data, logo_path, updated_by, updated_at', id);
  }
  // The rep's own calcs; { all: true } = every calc the rep may see (a hub admin: everyone's).
  async function listConfigs(opts) {
    const c = await client(), me = opts && opts.all ? '' : await myId();
    let q = c.from('configs')
      .select('id, merchant, merchant_ref, kind, title, logo_path, updated_by, updated_at, rep_id')
      .order('merchant', { ascending: true }).order('updated_at', { ascending: false });
    if (me) q = q.eq('rep_id', me);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  }

  // ── Merchants (folder-level branding; single source for all scenarios) ──
  // bld = cfg() output (for rendering), cb = cbSnapshot() (for editing), logo in storage.
  async function saveMerchant(m) {
    const c = await client();
    const row = { bld: m.bld || {}, cb: m.cb || {}, updated_at: new Date().toISOString() };
    let id = m.id;
    if (!id && m.name) { const ex = await getMerchantByName(m.name); if (ex) id = ex.id; }
    const q = c.from('merchants');
    // Saving branding never renames a folder (that's Brand Folders' Edit details): the name is
    // only written when the folder is created.
    // A calc's logo (often the Custom SI lock) only fills an empty folder logo: it never replaces the
    // folder's main logo, which is set in Merchant Folders → Brand kit.
    const res = id ? await q.update(row).eq('id', id).select('id').single()
                   : await q.insert(Object.assign({ name: m.name || '' }, row, m.logoUrl ? { logo_path: m.logoUrl } : {})).select('id').single();
    if (res.error) throw res.error;
    if (id && m.logoUrl) { try { await c.from('merchants').update({ logo_path: m.logoUrl }).eq('id', id).or('logo_path.is.null,logo_path.eq.'); } catch (e) {} }
    return res.data;
  }
  async function getMerchant(id) {
    return byId('merchant_get', 'merchants', 'id, name, bld, cb, logo_path, updated_at', id);
  }
  // The rep's own folder with that name (each rep keeps their own folders).
  async function getMerchantByName(name) {
    const c = await client(), me = await myId();
    let q = c.from('merchants').select('id, name, bld, cb, logo_path').ilike('name', name);
    if (me) q = q.eq('rep_id', me);
    const { data, error } = await q.limit(1);
    if (error) throw error;
    return (data && data[0]) || null;
  }
  async function listMerchants() {
    const c = await client(), me = await myId();
    let q = c.from('merchants').select('id, name, logo_path, updated_at').order('name', { ascending: true });
    if (me) q = q.eq('rep_id', me);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  }
  // Merchant save-back — token-gated, no login required.
  async function updateByToken(id, token, data) {
    const c = await client();
    const { error } = await c.rpc('update_config_by_token', { p_id: id, p_token: token, p_data: data });
    if (error) throw error;
    return true;
  }
  async function deleteConfig(id) { const c = await client(); const { error } = await c.from('configs').delete().eq('id', id); if (error) throw error; return true; }

  // ── Merchant folders (Rep Hub) — needs merchant-folders-schema.sql ─────
  // A folder = a merchants row. Every tool's saves live in merchant_assets
  // (kind: checkout | email | claim | proposal | msa | mnda | onepager), team-wide.
  // onepager needs onepager-kind.sql (si-rep-hub) run once.
  const ASSET_KINDS = ['checkout', 'email', 'claim', 'proposal', 'msa', 'mnda', 'onepager'];
  // source / file_path: set on uploaded or linked docs (data.source = 'upload' | 'link').
  const ASSET_COLS = 'id, merchant_ref, kind, title, doc_url, rep_email, updated_by_email, created_at, updated_at, source:data->>source, file_path:data->file->>path';

  // The rep's own folders; { all: true } = every folder the rep may see (a hub admin: everyone's,
  // with rep_email saying whose). rep_email needs per-rep-folders.sql; without it, the list still loads.
  async function listFolders(opts) {
    const c = await client(), me = opts && opts.all ? '' : await myId();
    const run = cols => {
      let q = c.from('merchants').select(cols).order('name', { ascending: true });
      if (!(opts && opts.includeArchived)) q = q.eq('archived', false);
      if (me) q = q.eq('rep_id', me);
      return q;
    };
    // kind / group_ref need si-rep-hub/merchant-groups.sql; without them every folder is a standalone brand.
    let { data, error } = await run('id, name, logo_path, domain, archived, updated_at, rep_id, rep_email, kind, group_ref');
    if (error && error.code === '42703') ({ data, error } = await run('id, name, logo_path, domain, archived, updated_at, rep_id, rep_email'));
    if (error && error.code === '42703') ({ data, error } = await run('id, name, logo_path, domain, archived, updated_at, rep_id'));
    if (error) throw error;
    return data || [];
  }
  // Create a folder, or return the existing one with that name (names are unique, case-insensitive).
  async function createFolder(f) {
    const name = String((f && f.name) || '').trim();
    if (!name) throw new Error('Folder needs a merchant name');
    const ex = await getMerchantByName(name);
    if (ex) {
      const back = await updateFolder(ex.id, { archived: false });   // re-creating an archived folder brings it back
      return Object.assign(back, { existed: true });
    }
    const c = await client();
    const row = { name: name, bld: {}, cb: {}, updated_at: new Date().toISOString() };
    if (f.logoUrl) row.logo_path = f.logoUrl;
    if (f.domain) row.domain = f.domain;
    const grouped = f.kind === 'group' || !!f.group_ref;
    if (f.kind === 'group') row.kind = 'group';
    if (f.group_ref) row.group_ref = f.group_ref;
    const { data, error } = await c.from('merchants').insert(row).select('id, name, logo_path, domain, archived, updated_at' + (grouped ? ', kind, group_ref' : '')).single();
    if (error) throw _groupErr(error);
    return data;
  }
  // Rename / re-logo / set domain / archive — never touches the folder's branding (bld/cb).
  async function updateFolder(id, patch) {
    const c = await client();
    const row = { updated_at: new Date().toISOString() };
    if (patch.name != null) row.name = String(patch.name).trim();
    if (patch.logoUrl !== undefined) row.logo_path = patch.logoUrl;
    if (patch.domain !== undefined) row.domain = patch.domain;
    if (patch.archived != null) row.archived = !!patch.archived;
    const grouped = patch.group_ref !== undefined;
    if (grouped) row.group_ref = patch.group_ref || null;
    const { data, error } = await c.from('merchants').update(row).eq('id', id).select('id, name, logo_path, domain, archived, updated_at' + (grouped ? ', kind, group_ref' : '')).single();
    if (error) throw _groupErr(error);
    return data;
  }
  // Groups (multi-brand merchants) need merchant-groups.sql: say so instead of a raw column error.
  function _groupErr(e) {
    if (e && (e.code === '42703' || e.code === 'PGRST204') && /kind|group_ref/.test(e.message || '')) return new Error('Groups need si-rep-hub/merchant-groups.sql run in Supabase first');
    return e;
  }
  // A folder's group and its brands: { group, brands } (brands sorted by name), or null when the folder
  // isn't in a group (or groups aren't set up yet).
  async function folderFamily(id) {
    if (!id) return null;
    try {
      const c = await client();
      const me = await c.from('merchants').select('id, kind, group_ref').eq('id', id).maybeSingle();
      if (me.error || !me.data) return null;
      const gid = me.data.kind === 'group' ? me.data.id : me.data.group_ref;
      if (!gid) return null;
      const r = await c.from('merchants').select('id, name, logo_path, kind, group_ref, archived').or('id.eq.' + gid + ',group_ref.eq.' + gid);
      if (r.error) return null;
      const group = (r.data || []).find(x => String(x.id) === String(gid));
      if (!group) return null;
      const brands = (r.data || []).filter(x => String(x.group_ref) === String(gid) && !x.archived).sort((a, b) => String(a.name).localeCompare(String(b.name)));
      return { group: group, brands: brands };
    } catch (e) { return null; }
  }

  // List saves (no payloads) — for one folder, optionally one kind; newest first.
  async function listAssets(merchantRef, kind) {
    const c = await client();
    let q = c.from('merchant_assets').select(ASSET_COLS).order('updated_at', { ascending: false });
    if (merchantRef) q = q.eq('merchant_ref', merchantRef);
    if (kind) q = q.eq('kind', kind);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  }
  async function recentAssets(limit) {
    const c = await client(), me = await myId();
    let q = c.from('merchant_assets').select(ASSET_COLS).order('updated_at', { ascending: false }).limit(limit || 20);
    if (me) q = q.eq('rep_id', me);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  }
  // One save with its payload. Works signed in or not (asset_get = exact id only).
  async function getAsset(id) {
    const c = await client();
    const { data, error } = await c.rpc('asset_get', { p_id: id });
    if (error) throw error;
    if (!data) throw new Error('Save not found');
    return data;
  }
  // save({id?, merchant_ref, kind, title, data, doc_url?}) → { id, updated_at }. No id = new version.
  async function saveAsset(a) {
    if (!a || !a.merchant_ref) throw new Error('Pick a merchant folder first');
    if (ASSET_KINDS.indexOf(a.kind) < 0) throw new Error('Unknown save type: ' + a.kind);
    const c = await client();
    const row = { merchant_ref: a.merchant_ref, kind: a.kind, title: a.title || '', data: a.data || {} };
    if (a.doc_url !== undefined) row.doc_url = a.doc_url;
    const q = c.from('merchant_assets');
    const res = a.id ? await q.update(row).eq('id', a.id).select('id, updated_at').single()
                     : await q.insert(row).select('id, updated_at').single();
    if (res.error) throw res.error;
    // Bump the folder so the most recently worked-on merchants sort first.
    c.from('merchants').update({ updated_at: new Date().toISOString() }).eq('id', a.merchant_ref).then(function () {}, function () {});
    return res.data;
  }
  async function deleteAsset(id) { const c = await client(); const { error } = await c.from('merchant_assets').delete().eq('id', id); if (error) throw error; return true; }
  // Everything in a folder: tool saves + the folder's ROI scenarios (configs).
  async function folderContents(merchantRef) {
    const c = await client();
    const [assets, cfg] = await Promise.all([
      listAssets(merchantRef),
      c.from('configs').select('id, merchant, merchant_ref, kind, title, logo_path, updated_by, updated_at')
        .eq('merchant_ref', merchantRef).order('updated_at', { ascending: false })
    ]);
    if (cfg.error) throw cfg.error;
    return { assets: assets, scenarios: cfg.data || [] };
  }

  // File an existing ROI scenario (config) into a merchant folder — touches only merchant_ref.
  async function linkScenario(configId, merchantRef) {
    const c = await client();
    const { data, error } = await c.from('configs').update({ merchant_ref: merchantRef }).eq('id', configId).select('id, merchant_ref');
    if (error) throw error;
    if (!data || !data.length) throw new Error('Not allowed to move that scenario (only the rep who saved it can)');
    return data[0];
  }

  // Rename a folder save — ROI scenario (configs) or tool save (merchant_assets). Title only.
  // A scenario's title is also its tab label on a multi-option merchant link.
  async function renameSave(kind, id, title) {
    const c = await client();
    const table = kind === 'roi' ? 'configs' : 'merchant_assets';
    const { data, error } = await c.from(table).update({ title: title }).eq('id', id).select('id, title');
    if (error) throw error;
    if (!data || !data.length) throw new Error('Not allowed to rename that save (only the rep who saved it can)');
    return data[0];
  }

  // ── Uploaded docs (private bucket "merchant-docs"; see merchant-docs-storage.sql) ──
  // A rep's existing Proposal / MSA / MNDA file, filed in a merchant folder. The file
  // lives in Storage; its merchant_assets row keeps data.file = {path, name, size, type}.
  const DOCS_BUCKET = 'merchant-docs';
  async function uploadDoc(file, merchantRef, kind) {
    const c = await client();
    const safe = String(file.name || 'file').replace(/[^\w.\-]+/g, '_').slice(-80);
    const path = merchantRef + '/' + kind + '/' + Date.now().toString(36) + '-' + safe;
    const { error } = await c.storage.from(DOCS_BUCKET).upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
    if (error) throw error;
    return { path: path, name: file.name, size: file.size, type: file.type || '' };
  }
  // Short-lived link to open a private file (default 1 hour).
  async function docLink(path, seconds) {
    const c = await client();
    const { data, error } = await c.storage.from(DOCS_BUCKET).createSignedUrl(path, seconds || 3600);
    if (error) throw error;
    return data.signedUrl;
  }
  async function removeDoc(path) { const c = await client(); const { error } = await c.storage.from(DOCS_BUCKET).remove([path]); if (error) throw error; return true; }

  // ── Active merchant (shared by the Rep Hub and every tool; same origin) ──
  // {id, name, logo} in localStorage; other tabs/iframes hear changes via 'storage'.
  //
  // Pinned folder: a page opened with ?folder=<merchant id> (optionally &fname=<name>) works on
  // that folder only. Other tabs switching folders don't move it, and its own folder changes stay
  // on this page instead of moving the rest of the rep's tabs. Pages without ?folder= behave as before.
  const ACTIVE_KEY = 'si_active_merchant';
  const _activeSubs = [];
  const _notify = v => _activeSubs.forEach(function (fn) { try { fn(v); } catch (e) {} });
  const _norm = f => f && f.id ? { id: String(f.id), name: f.name || '', logo: f.logo || f.logo_path || '' } : null;
  let _pin = null;
  try {
    const q = new URLSearchParams(location.search);
    const id = (q.get('folder') || '').trim();
    if (/^[\w-]{6,64}$/.test(id)) _pin = { id: id, name: (q.get('fname') || '').trim(), logo: '' };
  } catch (e) {}
  function getActiveFolder() {
    if (_pin) return Object.assign({}, _pin);
    try { return JSON.parse(localStorage.getItem(ACTIVE_KEY) || 'null'); } catch (e) { return null; }
  }
  function setActiveFolder(f) {
    const v = _norm(f);
    if (_pin) { _pin = v; _notify(v); return v; }   // pinned page: change this page only
    try { v ? localStorage.setItem(ACTIVE_KEY, JSON.stringify(v)) : localStorage.removeItem(ACTIVE_KEY); } catch (e) {}
    _notify(v);
    return v;
  }
  function onActiveFolder(fn) {
    _activeSubs.push(fn);
    window.addEventListener('storage', function (e) { if (e.key === ACTIVE_KEY && !_pin) fn(getActiveFolder()); });
  }
  const pinnedFolder = () => _pin ? Object.assign({}, _pin) : null;
  // Fill in a pinned folder's name + logo once a rep is signed in (the link may carry only the id).
  if (_pin) {
    client().then(c => c.from('merchants').select('id, name, logo_path').eq('id', _pin.id).maybeSingle()).then(function (r) {
      if (!_pin || !r || !r.data || r.data.id !== _pin.id) return;
      _pin = { id: _pin.id, name: r.data.name || _pin.name, logo: r.data.logo_path || '' };
      _notify(pinnedFolder());
    }, function () {});
  }

  // ── Login links: say what happened ──
  // A magic link lands here with the session (or an error) in the URL hash. supabase-js takes the
  // session quietly, so without this a rep just sees the page and thinks the link did nothing.
  (function loginNotice() {
    const h = location.hash || '';
    const ok = /[#&]access_token=/.test(h), bad = /[#&](error_code|error_description)=/.test(h);
    if (!ok && !bad) return;
    function show(msg, isErr) {
      const draw = () => {
        const el = document.createElement('div');
        el.setAttribute('role', isErr ? 'alert' : 'status');
        el.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483000;display:flex;gap:12px;align-items:center;' +
          'max-width:min(560px,92vw);padding:12px 14px 12px 16px;border-radius:12px;font:600 14px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;color:#fff;' +
          'box-shadow:0 10px 30px rgba(20,24,60,.25);background:' + (isErr ? '#b42318' : '#1d7a46');
        const t = document.createElement('span'); t.textContent = msg; el.appendChild(t);
        const x = document.createElement('button'); x.type = 'button'; x.textContent = '\u2715'; x.setAttribute('aria-label', 'Close');
        x.style.cssText = 'background:none;border:0;color:inherit;font:inherit;cursor:pointer;padding:2px 4px;opacity:.85';
        x.onclick = () => el.remove(); el.appendChild(x);
        document.body.appendChild(el);
        if (!isErr) setTimeout(() => el.remove(), 10000);
      };
      document.body ? draw() : document.addEventListener('DOMContentLoaded', draw);
    }
    if (bad) {
      // e.g. #error=access_denied&error_code=otp_expired: the link was already used or is over an hour old.
      history.replaceState(null, '', location.pathname + location.search);
      show('That login link has expired or was already used (each link works once, for about an hour). Ask for a new one.', true);
      return;
    }
    client().then(c => c.auth.getSession()).then(r => {
      const u = r && r.data && r.data.session && r.data.session.user;
      show(u ? '\u2713 Signed in as ' + u.email + '. The Rep Hub, ROI Calc and the other tools now know you in this browser.'
        : 'That login link didn\u2019t work. Ask for a new one.', !u);
    }, () => show('That login link didn\u2019t work. Ask for a new one.', true));
  })();

  window.SIsb = {
    URL: SB_URL, client, currentUser, signInMagic, signOut, myId,
    uploadLogo, saveConfig, loadConfig, listConfigs, updateByToken, deleteConfig,
    saveMerchant, getMerchant, getMerchantByName, listMerchants,
    ASSET_KINDS, listFolders, createFolder, updateFolder, folderFamily,
    listAssets, recentAssets, getAsset, saveAsset, deleteAsset, folderContents, linkScenario, renameSave, uploadDoc, docLink, removeDoc,
    getActiveFolder, setActiveFolder, onActiveFolder, pinnedFolder
  };
})();
