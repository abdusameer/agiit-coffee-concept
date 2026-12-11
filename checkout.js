/* AGIIT. online checkout — browser side.
   Turned on by <meta name="agiit-checkout" content="https://…workers.dev">. Left empty, or if the
   menu can't be loaded, the site falls back to sending people to AGIIT's Cash App page.

   Reads AGIIT's live Square menu through the checkout Worker (checkout/worker.js), so prices and
   "Sold out" follow whatever the café sets in Square. Payment runs through Square's Web Payments SDK:
   card details and Cash App Pay approvals go straight to Square; this page only sees a one-time token.

   Two versions of the site share this code: the plain URL is the Cash App version, and ?pay=square is
   the Square version. Until the Worker is set up, the Square version runs a test-mode demo in the
   browser (checkout/demo.mjs) against a copy of AGIIT's menu, with no real payments. ?pay=cashapp
   switches back. */
(() => {
  const META = (document.querySelector('meta[name="agiit-checkout"]')?.content || '').trim().replace(/\/$/, '');
  const pick = new URLSearchParams(location.search).get('pay');
  try {
    if (pick === 'square') sessionStorage.setItem('agiit-version', 'square');
    if (pick === 'cashapp') sessionStorage.removeItem('agiit-version');
  } catch {}
  const wantSquare = pick === 'square' || (pick !== 'cashapp' && (() => { try { return sessionStorage.getItem('agiit-version') === 'square'; } catch { return false; } })());
  // A real Worker address wins; otherwise the Square version uses the in-browser demo.
  const API = META || (wantSquare ? 'demo' : '');
  const demoModule = () => import('./checkout/demo.mjs?v=4'); // bump with demo/worker changes (browser cache)
  const fetchApi = (path, init) => API === 'demo'
    ? demoModule().then(m => m.call(path, init))
    : fetch(API + path, init);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const money = c => '$' + (c / 100).toFixed(2);
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

  let menu = null;
  let byKey = {};
  let mode = API ? 'loading' : 'off';

  const ready = !API ? Promise.resolve(false) : fetchApi('/menu', { headers: { accept: 'application/json' } })
    .then(r => (r.ok ? r.json() : Promise.reject(new Error('menu ' + r.status))))
    .then(m => { menu = m; mode = 'on'; return true; })
    .catch(e => { console.warn('Online checkout unavailable, using Cash App instead.', e); mode = 'off'; return false; });

  // Fetch the menu again (after the server says something sold out) and re-link the site's items.
  let lastMap = null;
  function reload() {
    if (!API) return Promise.resolve();
    return fetchApi('/menu', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(m => { if (m) menu = m; }).catch(() => {}).then(() => lastMap && link(lastMap));
  }

  // site keys → Square items. Tries the Square item ID first (from the Cash App links), then the name.
  function link(map) {
    lastMap = map;
    return ready.then(() => {
      if (!menu) return;
      const ids = new Map(menu.items.map(i => [i.id, i]));
      const names = new Map(menu.items.map(i => [norm(i.name), i]));
      byKey = {};
      for (const [k, { id, name }] of Object.entries(map)) {
        const it = (id && ids.get(id)) || names.get(norm(name));
        if (it) byKey[k] = it;
      }
    });
  }
  const item = k => byKey[k] || null;
  const state = k => (mode !== 'on' ? mode : !byKey[k] ? 'none' : byKey[k].sold ? 'sold' : 'ok');
  function priceLabel(k) {
    const it = byKey[k];
    if (!it) return null;
    const p = it.vars.filter(v => !v.sold).map(v => v.price);
    if (!p.length) return 'Sold out';
    const lo = Math.min(...p), hi = Math.max(...p);
    const extras = it.mods.some(m => menu.lists[m.list].mods.some(x => x.price > 0));
    return money(lo) + (hi > lo ? '–' + money(hi) : '') + (extras ? '+' : '');
  }

  /* ------------------------------------------------------------ options sheet */
  const sheet = document.createElement('div');
  sheet.className = 'opts';
  sheet.hidden = true;
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-labelledby', 'opts-title');
  sheet.innerHTML = `<form class="opts-card" novalidate>
      <div class="opts-head"><h2 id="opts-title"></h2><button class="icon-btn" type="button" data-opts-close aria-label="Close options"><svg class="ico" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/></svg></button></div>
      <p class="opts-desc"></p>
      <div class="opts-body" data-lenis-prevent></div>
      <div class="opts-foot"><p class="opts-need" aria-live="polite"></p><button class="btn ink full" type="submit">Add to order</button></div>
    </form>`;
  document.body.appendChild(sheet);
  const form = $('form', sheet);
  let resolveSheet = null;
  let current = null;
  let lastFocus = null;

  function choose(k) {
    const it = byKey[k];
    if (!it) return Promise.resolve(null);
    current = { k, it };
    $('#opts-title').textContent = it.name;
    $('.opts-desc', sheet).textContent = it.desc || '';
    const firstVar = it.vars.find(v => !v.sold);
    let html = '';
    if (it.vars.length > 1) {
      html += `<fieldset class="chips" data-group="var"><legend>Size <em>Required</em></legend>${it.vars.map(v => `
        <label><input type="radio" name="var" value="${v.id}" ${v === firstVar ? 'checked' : ''} ${v.sold ? 'disabled' : ''}><span>${esc(v.name)} · ${money(v.price)}${v.sold ? ' · Sold out' : ''}</span></label>`).join('')}</fieldset>`;
    }
    it.mods.forEach((m, n) => {
      const L = menu.lists[m.list];
      const type = m.max === 1 ? 'radio' : 'checkbox';
      const label = /^modifiers?$/i.test(L.name.trim()) ? 'Options' : L.name.replace(/\s*required$/i, '').replace(/^./, c => c.toUpperCase());
      html += `<fieldset class="chips" data-group="m${n}" data-min="${m.min}" data-max="${m.max}" data-name="${esc(label)}">
        <legend>${esc(label)} ${m.min ? '<em>Required</em>' : `<span>Optional${m.max > 1 ? `, up to ${m.max}` : ''}</span>`}</legend>
        ${L.mods.map(x => `<label><input type="${type}" name="m${n}" value="${x.id}" data-price="${x.price}" ${x.sold ? 'data-sold="1" disabled' : ''}><span>${esc(x.name)}${x.price ? ' +' + money(x.price) : ''}${x.sold ? ' · Sold out' : ''}</span></label>`).join('')}
      </fieldset>`;
    });
    $('.opts-body', sheet).innerHTML = html || '<p class="opts-none">No options for this one.</p>';
    // A one-choice-only radio list can be cleared by tapping the chosen option again (optional lists only).
    $$('fieldset[data-min="0"] input[type="radio"]', sheet).forEach(r => r.addEventListener('click', () => {
      if (r.dataset.was === '1') { r.checked = false; r.dataset.was = ''; } else { $$(`input[name="${r.name}"]`, sheet).forEach(o => { o.dataset.was = ''; }); r.dataset.was = '1'; }
      update();
    }));
    update();
    lastFocus = document.activeElement;
    sheet.hidden = false;
    window.__lenis?.stop();
    window.gsap && !matchMedia('(prefers-reduced-motion: reduce)').matches && gsap.fromTo('.opts-card', { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: .35, ease: 'power3.out' });
    $('[data-opts-close]', sheet).focus();
    return new Promise(res => { resolveSheet = res; });
  }
  function picked() {
    const { it } = current;
    const v = it.vars.length > 1 ? it.vars.find(x => x.id === $('input[name="var"]:checked', sheet)?.value) : it.vars[0];
    const groups = $$('fieldset[data-group^="m"]', sheet).map(f => ({ f, on: $$('input:checked', f), min: +f.dataset.min, max: +f.dataset.max, name: f.dataset.name }));
    return { v, groups };
  }
  function update() {
    const { v, groups } = picked();
    groups.forEach(g => $$('input[type="checkbox"]', g.f).forEach(i => { i.disabled = (!i.checked && g.on.length >= g.max) || i.dataset.sold === '1'; }));
    const need = groups.filter(g => g.on.length < g.min).map(g => g.name.toLowerCase());
    const unit = (v?.price || 0) + groups.flatMap(g => g.on).reduce((s, i) => s + +i.dataset.price, 0);
    const btn = $('button[type="submit"]', sheet);
    btn.textContent = `Add to order · ${money(unit)}`;
    btn.setAttribute('aria-disabled', String(!v || need.length > 0));
    $('.opts-need', sheet).textContent = !v ? 'Sold out' : need.length ? `Choose ${need.join(' and ')}` : '';
    groups.forEach(g => g.f.classList.remove('missing'));
  }
  form.addEventListener('change', update);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const { v, groups } = picked();
    const miss = groups.filter(g => g.on.length < g.min);
    if (!v || miss.length) {
      miss.forEach(g => g.f.classList.add('missing'));
      miss[0]?.f.scrollIntoView({ block: 'center', behavior: 'smooth' });
      $('input:not(:disabled)', miss[0]?.f || sheet)?.focus();
      return;
    }
    const mods = groups.flatMap(g => g.on);
    const modIds = mods.map(i => i.value).sort();
    const detail = [current.it.vars.length > 1 ? v.name : '', ...mods.map(i => i.closest('label').textContent.replace(/ \+\$.*$/, '').trim())].filter(Boolean).join(' · ');
    closeSheet({
      key: `sq:${v.id}:${modIds.join('.')}`, base: current.k, name: current.it.name, detail,
      variationId: v.id, modifierIds: modIds, unit: v.price + mods.reduce((s, i) => s + +i.dataset.price, 0),
    });
  });
  function closeSheet(result = null) {
    sheet.hidden = true;
    window.__lenis?.start();
    lastFocus?.focus?.();
    resolveSheet?.(result);
    resolveSheet = null;
  }
  $('[data-opts-close]', sheet).addEventListener('click', () => closeSheet());
  sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
  sheet.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); closeSheet(); }
    if (e.key !== 'Tab') return;
    const f = $$('button, input:not(:disabled)', sheet).filter(x => x.offsetParent);
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });

  // Is a saved cart line still orderable? (Sold out since it was added, or removed from the menu.)
  function lineState(l) {
    if (!menu) return 'ok';
    const it = menu.items.find(i => i.vars.some(v => v.id === l.variationId));
    if (!it) return 'gone';
    const v = it.vars.find(x => x.id === l.variationId);
    if (it.sold || v.sold) return 'sold';
    const all = new Map(it.mods.flatMap(m => menu.lists[m.list].mods.map(x => [x.id, x])));
    if (l.modifierIds.some(id => !all.has(id))) return 'gone';
    if (l.modifierIds.some(id => all.get(id).sold)) return 'sold';
    return 'ok';
  }

  /* ------------------------------------------------------------ payment */
  const post = (path, body) => fetchApi(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || 'Network problem. Nothing was charged.'), { code: d.code }); return d; })
    .catch(e => { if (e instanceof TypeError) throw new Error('Couldn’t reach the café’s checkout. Check your connection. Nothing was charged.'); throw e; });
  const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2) + '-web');
  let sdk = null;
  const loadSdk = env => sdk || (sdk = new Promise((res, rej) => {
    if (window.Square) return res(window.Square);
    const s = document.createElement('script');
    s.src = env === 'production' ? 'https://web.squarecdn.com/v1/square.js' : 'https://sandbox.web.squarecdn.com/v1/square.js';
    s.onload = () => res(window.Square);
    s.onerror = () => { sdk = null; rej(new Error('Square’s payment form didn’t load. Check your connection and try again.')); };
    document.head.appendChild(s);
  }));
  const PENDING = 'agiit-pay';

  // Renders the pickup details + payment into `box`. `lines` are the payable cart lines.
  function checkout(box, lines, { onPaid, onCartProblem }) {
    const saved = JSON.parse(sessionStorage.getItem(PENDING) || 'null');
    const sig = JSON.stringify(lines.map(l => [l.variationId, l.modifierIds, l.qty]));
    const resume = saved && saved.sig === sig && Date.now() - saved.at < 15 * 60e3 ? saved : null;
    box.innerHTML = `
      <div class="sq-sum"><span>Subtotal</span><b data-sub>${money(lines.reduce((s, l) => s + l.unit * l.qty, 0))}</b></div>
      <form class="sq-who" novalidate>
        <label class="field">Name for pickup<input name="name" autocomplete="given-name" maxlength="60" required></label>
        <label class="field">Phone<input name="phone" type="tel" autocomplete="tel" inputmode="tel" required></label>
        <label class="field">Email for receipt <span class="opt">(optional)</span><input name="email" type="email" autocomplete="email"></label>
        <p class="err" data-err role="alert" hidden></p>
        <button class="btn ink full" type="submit" data-continue>Continue to payment</button>
      </form>
      <div class="sq-pay" hidden>
        <div class="sq-sum"><span>Tax</span><b data-tax></b></div>
        <div class="sq-sum total"><span>Total</span><b data-total></b></div>
        <div data-cashapp></div>
        <p class="sq-or" data-or><span>or pay by card</span></p>
        <div data-card></div>
        <button class="btn ink full" type="button" data-paycard>Pay</button>
        <p class="err" data-err2 role="alert" hidden></p>
        <p class="fine">Pickup at 3956 W 6th St. Payments are processed by Square. <button type="button" class="linkish" data-edit>Edit details</button></p>
      </div>`;
    const who = $('.sq-who', box), payEl = $('.sq-pay', box);
    const err = $('[data-err]', box), err2 = $('[data-err2]', box);
    const show = (el, t) => { el.textContent = t || ''; el.hidden = !t; };
    let person = null, quote = null, key = resume?.key || newKey(), card = null, cashApp = null, paying = false;
    // Keep the name/phone typed earlier in this tab, even if the cart changed since.
    if (saved?.person) { ['name', 'phone', 'email'].forEach(f => { who.elements[f].value = saved.person[f] || ''; }); }

    who.addEventListener('submit', async e => {
      e.preventDefault();
      const f = who.elements;
      const name = f.name.value.trim(), phone = f.phone.value.replace(/[^\d+]/g, ''), email = f.email.value.trim();
      f.name.setAttribute('aria-invalid', String(!name));
      f.phone.setAttribute('aria-invalid', String(!/^\+?\d{10,15}$/.test(phone)));
      f.email.setAttribute('aria-invalid', String(!!email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)));
      const bad = $('[aria-invalid="true"]', who);
      if (bad) { show(err, bad === f.name ? 'Add a name for the pickup shelf.' : bad === f.phone ? 'Add a 10-digit phone number.' : 'Check the email address.'); bad.focus(); return; }
      show(err, '');
      person = { name, phone, email };
      const btn = $('[data-continue]', who);
      btn.disabled = true; btn.textContent = 'Getting your total…';
      try {
        quote = await post('/quote', { lines: payload() });
        $('[data-tax]', box).textContent = money(quote.tax);
        $('[data-total]', box).textContent = money(quote.total);
        $('[data-paycard]', box).textContent = `Pay ${money(quote.total)}`;
        who.hidden = true; payEl.hidden = false;
        sessionStorage.setItem(PENDING, JSON.stringify({ sig, key, person, at: Date.now() }));
        await mountPayments();
      } catch (x) {
        if (x.code === 'SOLD_OUT' || x.code === 'GONE') onCartProblem(x.message);
        show(err, x.message); who.hidden = false; payEl.hidden = true;
      } finally { btn.disabled = false; btn.textContent = 'Continue to payment'; }
    });
    $('[data-edit]', box).addEventListener('click', () => { teardown(); payEl.hidden = true; who.hidden = false; who.elements.name.focus(); });

    const payload = () => lines.map(l => ({ variationId: l.variationId, modifierIds: l.modifierIds, qty: l.qty }));

    async function mountPayments() {
      teardown();
      const app = menu.app || {};
      if (app.env === 'fake') {
        // Local dev server only (checkout/dev-server.mjs): no Square SDK, test buttons instead.
        $('[data-cashapp]', box).innerHTML = '<p class="sq-fake">Test mode: no real payment form.</p>';
        $('[data-card]', box).innerHTML = '<button type="button" class="linkish" data-decline>Simulate a declined card</button>';
        $('[data-decline]', box).addEventListener('click', () => submit('cnon:card-nonce-declined'));
        card = { tokenize: async () => ({ status: 'OK', token: 'cnon:card-nonce-ok' }), destroy() {} };
        return;
      }
      const Square = await loadSdk(app.env).catch(x => { show(err2, x.message); return null; });
      if (!Square) return;
      let payments;
      try { payments = Square.payments(app.appId, app.locationId); } catch (x) { show(err2, 'Online payment isn’t available right now. Order at the counter or on AGIIT’s Cash App.'); return; }
      const amount = (quote.total / 100).toFixed(2);
      try {
        const req = payments.paymentRequest({ countryCode: 'US', currencyCode: 'USD', total: { amount, label: 'AGIIT.' } });
        cashApp = await payments.cashAppPay(req, { redirectURL: location.href.split('#')[0], referenceId: key.slice(0, 40) });
        await cashApp.attach($('[data-cashapp]', box), { shape: 'semiround', width: 'full', size: 'medium' });
        cashApp.addEventListener('ontokenization', ev => {
          const { tokenResult, error } = ev.detail;
          if (error || tokenResult?.status !== 'OK') return show(err2, 'Cash App Pay was cancelled or didn’t go through. Nothing was charged.');
          submit(tokenResult.token);
        });
      } catch (x) { $('[data-cashapp]', box).hidden = true; $('[data-or]', box).hidden = true; }
      try {
        card = await payments.card();
        await card.attach($('[data-card]', box));
      } catch (x) { card = null; $('[data-paycard]', box).hidden = true; if (!cashApp) show(err2, 'The card form didn’t load. Refresh and try again.'); }
    }
    function teardown() { try { card?.destroy(); cashApp?.destroy(); } catch (x) {} card = cashApp = null; $('[data-card]', box).innerHTML = ''; $('[data-cashapp]', box).innerHTML = ''; }

    $('[data-paycard]', box).addEventListener('click', async () => {
      if (!card || paying) return;
      show(err2, '');
      const r = await card.tokenize({ amount: (quote.total / 100).toFixed(2), currencyCode: 'USD', intent: 'CHARGE', customerInitiated: true, sellerKeyedIn: false, billingContact: { givenName: person.name } }).catch(x => ({ status: 'ERR', errors: [x] }));
      if (r.status !== 'OK') return show(err2, r.errors?.[0]?.message ? 'Check the card details: ' + r.errors[0].message : 'Check the card details and try again.');
      submit(r.token);
    });

    async function submit(token) {
      if (paying) return;
      paying = true;
      const btn = $('[data-paycard]', box);
      btn.disabled = true; btn.textContent = 'Paying…';
      show(err2, '');
      try {
        const res = await post('/pay', { lines: payload(), ...person, sourceId: token, idempotencyKey: key, expectTotal: quote.total });
        sessionStorage.removeItem(PENDING);
        teardown();
        onPaid({ ...res, person });
      } catch (x) {
        if (x.code === 'SOLD_OUT' || x.code === 'GONE') { sessionStorage.removeItem(PENDING); onCartProblem(x.message); return; }
        if (x.code === 'PRICE_CHANGED') { key = newKey(); quote = await post('/quote', { lines: payload() }).catch(() => quote); $('[data-total]', box).textContent = money(quote.total); $('[data-tax]', box).textContent = money(quote.tax); }
        // A declined card used up this key's payment attempt on Square's side; the next try needs a new one.
        else key = newKey();
        sessionStorage.setItem(PENDING, JSON.stringify({ sig, key, person, at: Date.now() }));
        show(err2, x.message);
      } finally { paying = false; btn.disabled = false; btn.textContent = `Pay ${money(quote.total)}`; }
    }

    // Back from the Cash App app on a phone: go straight to the payment step so the approval completes.
    if (resume) who.requestSubmit();
    return { destroy: teardown };
  }

  const pendingPayment = () => { try { const s = JSON.parse(sessionStorage.getItem(PENDING) || 'null'); return !!s && Date.now() - s.at < 15 * 60e3; } catch (e) { return false; } };

  window.AGIIT_SQ = {
    get mode() { return mode; },
    get open() { return menu ? menu.open !== false : true; },
    get hoursNote() { return menu?.hoursNote || ''; },
    get test() { return menu?.app?.env && menu.app.env !== 'production'; },
    ready, reload, link, item, state, priceLabel, choose, lineState, checkout, pendingPayment,
    // for reviews.js: same server (or the in-browser demo) as checkout
    api: API ? fetchApi : null,
    demo: API === 'demo', demoModule,
    onReady(f) { ready.then(() => f()); },
  };
})();
