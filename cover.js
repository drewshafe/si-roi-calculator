/* Cover screen for merchant links: ?cover=1 (also on a short link: /allbirds-7k2q?cover=1).
   Opens the One-Pager "ROI (hybrid) · landscape" page over the calculator, filled from this link's own calc, so it
   always shows the calc as last saved. "Open calculator" on the page (or Esc) clears it; the calculator is already
   loaded underneath. Links without cover=1 never run any of this.
   No cover, straight to the calculator: phones, links with several options, calcs without orders / AOV / claims,
   returns-only calcs, other currencies (the page is in $), a net value of zero or less, or anything failing to load.
   Loaded right after <body> in proposal.html, which calls SICover.start() once the link's calc is in the address.
   The page side is in si-widget-designer/onepager.html ("Cover screen"). */
(function () {
  const q = new URLSearchParams(location.search);
  if (q.get('cover') !== '1') return;
  // Only the link carries it: a reload, or a link copied from the page, opens the calculator.
  q.delete('cover');
  history.replaceState('', '', location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash);
  const many = (q.get('ids') || '').split(',').filter(Boolean).length > 1;
  if (many || window.innerWidth < 760) return;

  const m = /^(.*\/)si-roi-calculator\//.exec(location.pathname);
  if (!m) return;
  const st = document.createElement('style');
  st.textContent = '#siCover{position:fixed;inset:0;z-index:2147483000;background:#E9EBFA;opacity:1;transition:opacity .35s ease}' +
    '#siCover.off{opacity:0;pointer-events:none}' +
    '#siCover iframe{position:absolute;inset:0;width:100%;height:100%;border:0;opacity:0;transition:opacity .3s ease}' +
    '#siCover.on iframe{opacity:1}' +
    '#siCover .w{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:600 15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#3b3f63}' +
    '#siCover.on .w{visibility:hidden}' +
    '#siCover .w button{border:0;background:none;padding:6px 10px;font:inherit;font-size:13px;color:#4652E6;text-decoration:underline;cursor:pointer}' +
    'html.si-covered,html.si-covered body{overflow:hidden!important}' +
    '@media print{#siCover{display:none!important}}' +
    '@media (prefers-reduced-motion:reduce){#siCover,#siCover iframe{transition:none}}';
  document.head.appendChild(st);
  const box = document.createElement('div');
  box.id = 'siCover'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Your ROI summary');
  box.innerHTML = '<div class="w" role="status"><span>Loading your numbers…</span><button type="button">Skip to the calculator</button></div>';
  const fr = document.createElement('iframe');
  fr.title = 'Your ROI summary';
  fr.src = m[1] + 'si-widget-designer/onepager.html?view=1&cover=1&template=Tpl-ROI-Hybrid-Landscape';
  box.appendChild(fr);
  document.body.appendChild(box);
  document.documentElement.classList.add('si-covered');

  let done = false, ready = false, data = null, inerted = [];
  const to = setTimeout(() => close(), 15000);
  function close() {
    if (done) return; done = true;
    clearTimeout(to);
    document.removeEventListener('keydown', onKey); window.removeEventListener('message', onMsg);
    inerted.forEach(el => { el.inert = false; });
    document.documentElement.classList.remove('si-covered');
    box.classList.add('off');
    setTimeout(() => box.remove(), 400);
  }
  const onKey = e => { if (e.key === 'Escape') close(); };
  const send = () => { if (ready && data && !done) fr.contentWindow.postMessage({ siCover: 'data', data: data }, location.origin); };
  function onMsg(e) {
    if (e.source !== fr.contentWindow || e.origin !== location.origin) return;
    const k = (e.data || {}).siCover;
    if (k === 'ready') { ready = true; send(); }
    if (k === 'shown' && !done) { clearTimeout(to); box.classList.add('on'); fr.focus(); }
    if (k === 'open' || k === 'skip') close();
  }
  document.addEventListener('keydown', onKey);
  window.addEventListener('message', onMsg);
  // The page says it is ready before its load event: if it hasn't, it didn't open (missing or blocked).
  fr.addEventListener('load', () => setTimeout(() => { if (!ready) close(); }, 1000));
  box.querySelector('button').addEventListener('click', close);

  // The link's calc is expanded into the address: hand its settings and the merchant's look to the page.
  function start() {
    if (done) return;
    // Nothing under the cover takes focus while it is up.
    inerted = [...document.body.children].filter(el => el !== box && !/^(SCRIPT|STYLE)$/.test(el.tagName) && !el.inert);
    inerted.forEach(el => { el.inert = true; });
    const p = new URLSearchParams(location.search), n = k => parseFloat(String(p.get(k) || '').replace(/,/g, ''));
    if ((window._SI_OPTION_TABS || []).length > 1 || p.get('rom') === '1' || (p.get('cur') && p.get('cur') !== 'USD') ||
      !(n('orders') > 0) || !(n('aov') > 0) || !(n('claims') > 0)) return close();
    let br = {}; try { br = JSON.parse(p.get('bld')).branding || {}; } catch (e) {}
    let img = ''; try { img = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(/[#&]cbimg=([^&]+)/.exec(location.hash)[1]))))).logo || ''; } catch (e) {}
    const f = window._SI_FOLDER || {};
    ['bld', 'id', 'ids', 'opt', 't', 'ts', 'm', 'disp', 'den', 'theme'].forEach(k => p.delete(k));
    data = {
      q: p.toString(), merchant: p.get('mname') || f.name || '',
      logo: f.logo || window._SI_LOGO_URL || img || br.logoUrl || '',
      accent: br.accent || br.accent2 || '', updated: f.updated || ''
    };
    send();
  }
  window.SICover = { start: start, close: close };
})();
