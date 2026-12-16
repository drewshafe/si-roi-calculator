/* ShipInsure ROI engine — the merchant calc's math (proposal.html › calculateProposal) as a pure function,
 * for pages that total several calcs at once (portfolio.html). Same inputs, defaults and formulas as the
 * merchant calc; keep the two in step when the calc's math changes (portfolio.html › ?parity=1 checks).
 *
 *   SIROI.compute(q)  q = a calc's saved params (URLSearchParams or its string)
 *   → { view, mode: 'standard'|'hybrid'|'full'|'offset', orders, protectedOrders, avgPremium, premiumPool,
 *       claims, claimsFunded, revShare, returnsOffset, cashbackRedeemed, extraRevenue, currentCost,
 *       keptPct, value, attach, claimsRate, share }   (money per month or year, as the calc's view;
 *       attach / claimsRate / share are the rates it used, as fractions)
 *   SIROI.TEMPLATES   the calc's pricing templates (Merchant Portal ones added when portal-templates.js is loaded)
 */
(function () {
  'use strict';
  const TEMPLATES = {
    "p_1.0_0.98": "USE_PERCENTAGE_1.0_MIN_0.98",
    "p_1.25_0.98": "USE_PERCENTAGE_1.25_MIN_0.98",
    "p_1.5_0.98": "USE_PERCENTAGE_1.5_MIN_0.98",
    "p_1.75_0.98": "USE_PERCENTAGE_1.75_MIN_0.98",
    "p_2.0_0.98": "USE_PERCENTAGE_2.0_MIN_0.98",
    "p_2.0_1.95": "USE_PERCENTAGE_2.0_MIN_1.95",
    "p_2.0_1.98": "USE_PERCENTAGE_2.0_MIN_1.98",
    "p_2.2_0.98": "USE_PERCENTAGE_2.2_MIN_0.98",
    "p_2.5_0.98": "USE_PERCENTAGE_2.5_MIN_0.98",
    "p_2.5_1.55": "USE_PERCENTAGE_2.5_MIN_1.55",
    "p_2.5_1.95": "USE_PERCENTAGE_2.5_MIN_1.95",
    "p_2.5_1.98": "USE_PERCENTAGE_2.5_MIN_1.98",
    "p_2.7_0.98": "USE_PERCENTAGE_2.7_MIN_0.98",
    "p_2.75_0.98": "USE_PERCENTAGE_2.75_MIN_0.98",
    "p_2.75_1.95": "USE_PERCENTAGE_2.75_MIN_1.95",
    "p_3.0_0.98": "USE_PERCENTAGE_3.0_MIN_0.98",
    "p_3.0_1.55": "USE_PERCENTAGE_3.0_MIN_1.55",
    "p_3.0_1.95": "USE_PERCENTAGE_3.0_MIN_1.95",
    "p_3.0_1.98": "USE_PERCENTAGE_3.0_MIN_1.98",
    "p_3.0_2.98": "USE_PERCENTAGE_3.0_MIN_2.98",
    "p_3.25_1.55": "USE_PERCENTAGE_3.25_MIN_1.55",
    "p_3.5_0.98": "USE_PERCENTAGE_3.5_MIN_0.98",
    "p_3.5_1.55": "USE_PERCENTAGE_3.5_MIN_1.55",
    "p_3.5_1.95": "USE_PERCENTAGE_3.5_MIN_1.95",
    "p_3.5_1.98": "USE_PERCENTAGE_3.5_MIN_1.98",
    "p_3.5_3.50": "USE_PERCENTAGE_3.5_MIN_3.50",
    "p_3.5_3.99": "USE_PERCENTAGE_3.5_MIN_3.99",
    "p_3.75_0.98": "USE_PERCENTAGE_3.75_MIN_0.98",
    "p_3.75_1.95": "USE_PERCENTAGE_3.75_MIN_1.95",
    "p_3.9_0.98": "USE_PERCENTAGE_3.9_MIN_0.98",
    "p_4.0_0.98": "USE_PERCENTAGE_4.0_MIN_0.98",
    "p_4.0_1.55": "USE_PERCENTAGE_4.0_MIN_1.55",
    "p_4.0_1.95": "USE_PERCENTAGE_4.0_MIN_1.95",
    "p_4.0_1.98": "USE_PERCENTAGE_4.0_MIN_1.98",
    "p_4.0_2.35": "USE_PERCENTAGE_4.0_MIN_2.35",
    "p_4.25_1.98": "USE_PERCENTAGE_4.25_MIN_1.98",
    "p_4.3_0.64": "USE_PERCENTAGE_4.3_MIN_0.64",
    "p_4.3_0.89": "USE_PERCENTAGE_4.3_MIN_0.89",
    "p_4.5_0.98": "USE_PERCENTAGE_4.5_MIN_0.98",
    "p_4.5_1.55": "USE_PERCENTAGE_4.5_MIN_1.55",
    "p_4.5_1.95": "USE_PERCENTAGE_4.5_MIN_1.95",
    "p_4.6_0.98": "USE_PERCENTAGE_4.6_MIN_0.98",
    "p_5.0_0.98": "USE_PERCENTAGE_5.0_MIN_0.98",
    "p_5.0_1.95": "USE_PERCENTAGE_5.0_MIN_1.95",
    "p_6.0_1.95": "USE_PERCENTAGE_6.0_MIN_1.95",
    "p_7.0_1.95": "USE_PERCENTAGE_7.0_MIN_1.95",
    "p_10.0_1.95": "USE_PERCENTAGE_10.0_MIN_1.95",
    "c_1.5_0.98": "USE_PERCENTAGE_1.5_MIN_0.98",
    "c_1.75_0.59": "USE_PERCENTAGE_1.75_MIN_0.59",
    "c_1.8_0.98": "USE_PERCENTAGE_1.8_MIN_0.98",
    "c_2.0_0.72": "USE_PERCENTAGE_2.0_MIN_0.72",
    "c_2.0_0.98": "USE_PERCENTAGE_2.0_MIN_0.98",
    "c_2.0_1.00": "USE_PERCENTAGE_2.0_MIN_1.00",
    "c_2.3_0.98": "USE_PERCENTAGE_2.3_MIN_0.98",
    "c_2.5_0.98": "USE_PERCENTAGE_2.5_MIN_0.98",
    "c_2.8_0.98": "USE_PERCENTAGE_2.8_MIN_0.98",
    "c_3.0_0.98": "USE_PERCENTAGE_3.0_MIN_0.98",
    "c_3.0_1.55": "USE_PERCENTAGE_3.0_MIN_1.55",
    "c_3.0_1.89": "USE_PERCENTAGE_3.0_MIN_1.89",
    "c_3.5_0.98": "USE_PERCENTAGE_3.5_MIN_0.98",
    "c_4.0_1.34": "USE_PERCENTAGE_4.0_MIN_1.34",
    "c_7.0_1.49": "USE_PERCENTAGE_7.0_MIN_1.49",
    "c_4_100_3_cad": [{min:0,max:100,pct:0.04},{min:100,max:52000,pct:0.03}],
    "c_og": [{min:0,max:310,pct:0.065},{min:310,max:670,premium:19.99},{min:670,max:10000,pct:0.03}],
    "c_born_primitive": [{min:1,max:50,premium:2.25},{min:50,max:100,premium:2.75},{min:100,max:150,premium:3.25},{min:150,max:200,premium:3.75},{min:200,max:300,premium:4.95},{min:300,max:500,premium:5.95},{min:500,max:10000,premium:6.95}],
    "f_150": [{min:0,max:1000,premium:1.50}],
    "f_175": [{min:0,max:2000,premium:1.75}],
    "f_195": [{min:0,max:2000,premium:1.95}],
    "f_199": [{min:0,max:1000,premium:1.99}],
    "f_399": [{min:0,max:2000,premium:3.99}],
    "f_450": [{min:0,max:1000,premium:4.50}],
    "f_595": [{min:0,max:1000,premium:5.95}],
    "f_695": [{min:0,max:2000,premium:6.95}],
    "f_795": [{min:0,max:8200,premium:7.95}],
    "t_175_195_25": [{min:0,max:150,premium:1.75},{min:150,max:250,premium:1.95},{min:250,max:9900,pct:0.025}],
    "t_150_200": [{min:0,max:300,premium:1.5},{min:300,max:5000,premium:2.0}],
    "t_2pct_25pct": [{min:0,max:300,pct:0.02},{min:300,max:5000,pct:0.025}],
    "t_25_3pct": [{min:0,max:41,premium:0.98},{min:41,max:1000,pct:0.025},{min:1000,max:4600,pct:0.03}],
    "t_098_149": [{min:0,max:100,premium:0.98},{min:100,max:150,premium:1.49}],
    "t_143_284": [{min:0,max:100,premium:1.43},{min:100,max:1000,premium:2.84}],
    "t_150_298": [{min:0,max:100,premium:1.5},{min:100,max:2000,premium:2.98}],
    "t_ladder": [{min:0,max:65,premium:1.5},{min:65,max:100,premium:1.95},{min:100,max:200,premium:3.0},{min:200,max:300,premium:6.0},{min:300,max:1000,premium:9.0}],
    "t_175_195_3": [{min:0,max:150,premium:1.75},{min:150,max:250,premium:1.95},{min:250,max:10000,premium:3.0}],
    "t_198_298": [{min:0,max:100,premium:1.98},{min:100,max:2000,premium:2.98}],
    "t_200_400": [{min:0,max:300,premium:2.0},{min:300,max:1000,premium:4.0}],
    "t_398_498": [{min:0,max:200,premium:3.98},{min:200,max:1000,premium:4.98}],
    "t_3pct_2pct": [{min:0,max:65,premium:1.95},{min:65,max:1000,pct:0.03},{min:1000,max:4900,pct:0.02}]
  };;
  if (window.SI_PORTAL && typeof document !== 'undefined') { try { SI_PORTAL.install(document.createElement('select'), TEMPLATES); } catch (e) {} }

  const rc = v => String(v == null ? '' : v).replace(/,/g, '');
  const num = v => parseFloat(rc(v));
  function tiered(orderValue, template) {
    const tiers = TEMPLATES[template];
    if (!tiers) return 0;
    if (typeof tiers === 'string') {
      if (tiers.startsWith('USE_PERCENTAGE_')) {
        const parts = tiers.replace('USE_PERCENTAGE_', '').split('_MIN_');
        const c = orderValue * (parseFloat(parts[0]) / 100);
        return parts.length > 1 ? Math.max(c, parseFloat(parts[1])) : c;
      }
      return 0;
    }
    for (const t of tiers) if (orderValue >= t.min && orderValue < t.max) return t.pct ? orderValue * t.pct : t.premium;
    const last = tiers[tiers.length - 1];
    return last.pct ? orderValue * last.pct : last.premium;
  }

  function compute(input) {
    const p = input instanceof URLSearchParams ? input : new URLSearchParams(String(input || ''));
    const g = k => p.get(k);
    const view = g('view') || 'monthly';
    // Feature switches, as the merchant calc reads them on load.
    const rom = g('rom') === '1';
    const returnsOn = g('re') === '1' || !!g('rr') || !!g('rpc') || rom;
    const cashbackOn = g('cbe') === '1';
    const grs = g('grs') === '1';
    const cogsType = g('cogstype') || 'pct', claimsType = g('claimstype') || 'pct', returnsType = g('rtype') || 'pct';
    const claimRes = g('cr') || '2ndsale', premType = g('premt') || 'pct', rcov = returnsOn ? (g('rc') || 'default') : 'default';
    // Unknown / legacy template keys count as %-Based (as the calc does).
    let template = g('template') || 'percentage';
    if (!(template === 'percentage' || template === 'flat_dollar' || template === 'full_coverage' || template === 'hybrid_coverage' || TEMPLATES[template])) template = 'percentage';
    // Inputs with the calc's field defaults.
    const field = (k, def) => { const v = g(k); return v !== null ? v : def; };
    const orders = num(field('orders', '')) || 0;
    const aov = num(field('aov', '')) || 0;
    const aship = num(field('aship', '8')) || 0;
    const csPer = num(field('cs', '5')) || 0;
    const share = (num(g('share') || '25') || 25) / 100;
    const attach = (num(g('attach') || '68') || 68) / 100;
    const arc0 = num(field('arc', '')) || 0;
    // Returns Offset: SI Premium tracks ½ Avg Return Cost unless the calc saved its own.
    let premTxt = g('premium') || '3.00';
    if (rom && !(g('premium') !== null && g('premium') !== '')) { const half = arc0 > 0 ? +(arc0 / 2).toFixed(2) : 0; if (half > 0) premTxt = String(half); }
    const premiumRaw = num(premTxt) || 3;
    const cogsRaw = num(field('cogs', '38')) || 0;
    const claimsRaw = num(field('claims', '')) || 0;
    const pCov = template === 'full_coverage' ? 'full' : template === 'hybrid_coverage' ? 'hybrid' : 'standard';
    const ht = num(g('ht') || '') || 7, ar = num(g('ar') || '') || 25, df = (num(g('df') || '') || 62) / 100;
    const hyc = (g('hyc') !== null ? (num(g('hyc')) || 0) : 100) / 100;

    const cogsPct = cogsType === 'flat' ? (aov > 0 ? cogsRaw / aov : 0) : cogsRaw / 100;
    const claimsRate = claimsType === 'count' ? (orders > 0 ? claimsRaw / orders : 0) : claimsRaw / 100;
    const returnsRaw = returnsOn ? (num(field('rr', '')) || 0) : 0;
    const returnsRate = returnsType === 'count' ? (orders > 0 ? returnsRaw / orders : 0) : returnsRaw / 100;
    const platform = returnsOn ? (num(field('rpc', '')) || 0) : 0;
    const labelCost = (returnsOn ? num(field('arc', '')) : NaN) || aship;
    const cbRate = (num(field('cb', '5')) || 5) / 100, minCb = num(field('mincb', '5')) || 5, cbRedeem = (num(field('cbrr', '10')) || 10) / 100;

    const minp = parseFloat(g('minp') || '') || 0;
    let avgPremium;
    if (pCov === 'full' && premType === 'dollar') avgPremium = Math.max(premiumRaw, minp);
    else if (template === 'percentage' || pCov !== 'standard') avgPremium = Math.max(aov * (premiumRaw / 100), minp);
    else if (template === 'flat_dollar') avgPremium = premiumRaw;
    else avgPremium = tiered(aov, template);

    const csPerTicket = pCov === 'full' ? (ht / 60) * ar : csPer;
    const optIn = orders * attach;
    let protectedOrders, merchantCovered;
    if (pCov === 'full') { merchantCovered = orders; protectedOrders = orders; }
    else if (pCov === 'hybrid') { merchantCovered = orders * (1 - attach) * hyc; protectedOrders = optIn + merchantCovered; }
    else { merchantCovered = 0; protectedOrders = optIn; }
    const merchantPremiumCost = merchantCovered * avgPremium;
    const totalClaims = orders * claimsRate;
    const claimsOffset = protectedOrders * claimsRate;
    const costPerReship = aov * cogsPct + aship + csPerTicket;
    const lostRevenue = totalClaims * (csPerTicket + aship) + totalClaims * (aov * cogsPct);
    const premiumPool = protectedOrders * avgPremium;
    const claimValue = claimRes === 'cogs' ? costPerReship : aov;
    const siFunded = claimsOffset * claimValue;
    const coveredLoss = claimsOffset * costPerReship;
    const deflected = claimsOffset * df;
    const hoursFreed = deflected * (ht / 60);
    const laborSaved = hoursFreed * ar;

    let siLabels = 0, siPlatform = 0, returnsOffset = 0, returnsCost = 0;
    if (returnsOn) {
      const totalReturns = orders * returnsRate, protReturns = protectedOrders * returnsRate;
      if (rcov === 'platform_only') { siPlatform = platform; returnsCost = platform; }
      else if (rcov === 'labels_protected') { siLabels = protReturns * labelCost; returnsCost = totalReturns * labelCost; }
      else if (rcov === 'all_labels_platform') { siLabels = totalReturns * labelCost; siPlatform = platform; returnsCost = totalReturns * labelCost + platform; }
      else if (rcov === 'all_labels') { siLabels = totalReturns * labelCost; returnsCost = totalReturns * labelCost; }
      else { siLabels = protReturns * labelCost; siPlatform = platform; returnsCost = totalReturns * labelCost + platform; }
      returnsOffset = siLabels + siPlatform;
    }
    let cashbackRedeemed = 0;
    if (cashbackOn) { const per = Math.max(aov * cbRate, minCb); cashbackRedeemed = protectedOrders * per * cbRedeem; }

    const balance = premiumPool - siFunded - (returnsOn ? returnsOffset : 0) - (cashbackOn ? cashbackRedeemed : 0);
    let revShare = pCov !== 'standard' ? 0 : (grs ? premiumPool * share : Math.max(0, balance) * share);
    let currentCost = lostRevenue + (returnsOn ? returnsCost : 0);
    let extra = siFunded + revShare + (returnsOn ? returnsOffset : 0) + (cashbackOn ? cashbackRedeemed : 0);
    if (rom) {
      const roBal = premiumPool - siLabels - siPlatform;
      revShare = grs ? premiumPool * share : Math.max(0, roBal) * share;
      currentCost = returnsCost;
      extra = returnsOffset + revShare;
    }
    const keptPct = premiumPool > 0 ? extra / premiumPool * 100 : 0;

    // Full Coverage: net cost of ShipInsure (negative value); Hybrid: the two-bucket net.
    const gmv = orders * aov;
    const below = gmv > 0 && currentCost / gmv > 0 && merchantPremiumCost / gmv < currentCost / gmv;
    const planCost = num(g('plan') || '') || 0;
    const fcCovered = coveredLoss + (returnsOn ? returnsOffset : 0) + laborSaved;
    const netCost = below ? planCost : merchantPremiumCost - fcCovered;
    let hybridNet = 0;
    if (pCov === 'hybrid') {
      const optPrem = optIn * avgPremium, mGross = merchantCovered * avgPremium;
      hybridNet = (optIn * claimsRate) * claimValue + optPrem * share + ((merchantCovered * claimsRate) * costPerReship - (mGross - mGross * share))
        + (returnsOn ? returnsOffset : 0) + (cashbackOn ? cashbackRedeemed : 0);
    }
    const mode = rom ? 'offset' : pCov;
    const value = pCov === 'full' ? -netCost : pCov === 'hybrid' ? hybridNet : extra;
    return { view, mode, template, orders, aov, protectedOrders, avgPremium, premiumPool, claims: totalClaims, claimsFunded: siFunded,
      revShare, returnsOffset, cashbackRedeemed, extraRevenue: extra, currentCost, keptPct, value, merchantPremiumCost, netCost, hoursFreed, laborSaved,
      attach, claimsRate, share };
  }
  // ── A group's numbers, as the Portfolio calculator shows them (for the portfolio deck and the group
  // one-pager). Needs sb.js with a signed-in rep. The group's latest portfolio picks each brand's calc and
  // which brands are in the totals; without one, each brand's latest calc, all in. Each brand is computed
  // in its own view and shown in `view` (the portfolio's, else the first brand's, else monthly).
  // → { group:{id,name,logo}, view, pf:{id}|null, brands:[{id,name,logo,on,calc,calcTitle,has,r}], t:{…totals}, kept }
  async function group(gid) {
    const sb = window.SIsb; if (!sb || !gid) return null;
    const fam = sb.folderFamily ? await sb.folderFamily(gid) : null; if (!fam) return null;
    const all = await sb.listConfigs({ all: true }).catch(() => []);
    const byNew = (a, b) => String(b.updated_at).localeCompare(String(a.updated_at));
    const pfMeta = all.filter(c => String(c.merchant_ref) === String(fam.group.id) && c.kind === 'portfolio').sort(byNew)[0];
    const pfRow = pfMeta ? await sb.loadConfig(pfMeta.id).catch(() => null) : null;
    const d = (pfRow && pfRow.data) || {}, saved = {};
    (d.brands || []).forEach(b => { saved[b.ref] = b; });
    const brands = await Promise.all(fam.brands.map(async b => {
      const calcs = all.filter(c => String(c.merchant_ref) === String(b.id) && c.kind !== 'portfolio').sort(byNew);
      const s = saved[b.id], id = s && calcs.some(c => c.id === s.calc) ? s.calc : (calcs[0] && calcs[0].id) || '';
      const row = id ? await sb.loadConfig(id).catch(() => null) : null;
      const q = new URLSearchParams(((row && row.data) || {}).q || '');
      const has = !!(String(q.get('orders') || '').replace(/[^0-9.]/g, '') && String(q.get('aov') || '').replace(/[^0-9.]/g, ''));
      return { id: b.id, name: b.name, logo: b.logo_path || '', on: s ? s.on !== false : true, calc: id, calcTitle: (row && row.title) || '', has, q };
    }));
    const view = d.view === 'annual' || d.view === 'monthly' ? d.view : ((brands.find(b => b.has) || {}).q || new URLSearchParams()).get('view') === 'annual' ? 'annual' : 'monthly';
    const KEYS = ['orders', 'protectedOrders', 'premiumPool', 'claimsFunded', 'revShare', 'returnsOffset', 'cashbackRedeemed', 'extraRevenue', 'currentCost', 'value', 'claims'];
    const t = { n: 0, orders: 0, protectedOrders: 0, premiumPool: 0, claimsFunded: 0, revShare: 0, value: 0, extraRevenue: 0, currentCost: 0, gmv: 0 };
    brands.forEach(b => {
      if (!b.has) return;
      const x = compute(b.q), v = b.q.get('view') || 'monthly', k = v === view ? 1 : v === 'annual' ? 1 / 12 : 12, o = Object.assign({}, x);
      KEYS.forEach(key => { o[key] = (x[key] || 0) * k; });
      b.r = o;
      if (!b.on) return;
      t.n++; ['orders', 'protectedOrders', 'premiumPool', 'claimsFunded', 'revShare', 'value', 'extraRevenue', 'currentCost'].forEach(key => { t[key] += o[key]; }); t.gmv += o.orders * o.aov;
    });
    t.aov = t.orders ? t.gmv / t.orders : 0;
    t.kept = t.premiumPool ? t.extraRevenue / t.premiumPool * 100 : 0;
    brands.forEach(b => { b.q = b.q.toString(); });
    return { group: { id: fam.group.id, name: fam.group.name, logo: fam.group.logo_path || '' }, view, pf: pfRow ? { id: pfRow.id } : null, brands, t };
  }

  window.SIROI = { compute, TEMPLATES, tiered, group };
})();
