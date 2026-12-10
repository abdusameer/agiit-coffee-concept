/* AGIIT. concept — builder, order flow, crowd meter, motion.
   GSAP 3.12.5 + ScrollTrigger; Lenis 1.1.13 is the only smooth-scroll engine.
   Everything works without these libraries; they only add motion. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const capture = /capture/.test(location.search); // full-page screenshots: final states, no motion
  const G = window.gsap && !reduce && !capture ? window.gsap : null;
  if (capture) document.documentElement.classList.add('capture');

  // If an image request drops (flaky network, busy server), retry it once instead of showing a broken image.
  document.addEventListener('error', e => {
    const img = e.target;
    if (img.tagName !== 'IMG' || img.dataset.retried) return;
    img.dataset.retried = '1';
    setTimeout(() => { img.src = img.src.split('?')[0] + '?retry=1'; }, 400);
  }, true);

  /* ------------------------------------------------------------ data */
  const CATS = [
    { id: 'spread', name: 'Spread' },
    { id: 'main',   name: 'Main' },
    { id: 'green',  name: 'Green' },
    { id: 'finish', name: 'Finish' },
  ];
  // Every ingredient below appears in a published description of AGIIT's halves
  // (The Infatuation, Korea Daily, Corner, Yelp). Nothing invented for the rail.
  const ING = {
    creamcheese: { name: 'House cream cheese', short: 'Cream cheese', cat: 'spread' },
    pesto:       { name: 'Basil pesto',        short: 'Pesto',        cat: 'spread' },
    mozzarella:  { name: 'Mozzarella',         cat: 'main' },
    tomato:      { name: 'Tomato',             cat: 'main' },
    ham:         { name: 'Ham',                cat: 'main' },
    tuna:        { name: 'Spicy tuna',         cat: 'main' },
    persimmon:   { name: 'Persimmon',          cat: 'main' },
    carrot:      { name: 'Mustard carrot',     cat: 'main' },
    grape:       { name: 'Grapes',             cat: 'main' },
    arugula:     { name: 'Arugula',            cat: 'green' },
    goat:        { name: 'Goat cheese',        cat: 'finish' },
    walnut:      { name: 'Walnut crumble',     cat: 'finish' },
    pecan:       { name: 'Pecans',             cat: 'finish' },
    masago:      { name: 'Masago',             cat: 'finish' },
    honey:       { name: 'Honey drizzle',      short: 'Honey', cat: 'finish' },
  };
  const CAT_Z = { spread: 10, main: 20, green: 30, finish: 40 };
  const PRESETS = {
    btb:       { name: 'B.T.B',          layers: ['pesto', 'mozzarella', 'tomato', 'arugula'] },
    ham:       { name: 'Ham',            layers: ['creamcheese', 'ham', 'arugula', 'goat', 'walnut'] },
    persimmon: { name: 'Persimmon',      layers: ['creamcheese', 'persimmon', 'walnut', 'honey'] },
    pecan:     { name: 'Pecan Grape',    layers: ['creamcheese', 'grape', 'pecan'] },
    tuna:      { name: 'Spicy Tuna',     layers: ['tuna', 'masago'] },
    carrot:    { name: 'Mustard Carrot', layers: ['creamcheese', 'carrot'] },
  };
  const MENU = {
    btb: 'B.T.B half', ham: 'Ham half', persimmon: 'Persimmon half', pecan: 'Pecan Grape half',
    tuna: 'Spicy Tuna half', carrot: 'Mustard Carrot half',
    doyou: 'Do U latte', krice: 'K-Rice latte', mtl: 'Matcha tiramisu latte', hojicha: 'Hojicha tiramisu latte',
    biscoff: 'Biscoff latte', matcha: 'Matcha latte', tonic: 'Cold brew tonic', smoothie: 'Tomato basil smoothie',
  };
  const MAX = 6;

  // Drinks: color is the section background when the cup is on stage. Pairings are our suggestions.
  const DRINKS = {
    doyou:    { word: 'Do U',     tag: 'Signature', color: '#e9dccb', pair: 'btb',       desc: 'The house signature, and the one Corner says to order. Ask the counter what’s in it.' },
    krice:    { word: 'K-Rice',   color: '#efe4cc', pair: 'ham',       desc: 'Korean roasted rice latte. Creamy, nutty, a little toasty.' },
    mtl:      { word: 'Tiramisu', color: '#d3e3b8', pair: 'pecan',     desc: 'Matcha under a thick tiramisu cream top.' },
    hojicha:  { word: 'Hojicha',  color: '#d8b99a', pair: 'persimmon', desc: 'Roasted green tea under a tiramisu cream top. Deep and toasty.' },
    biscoff:  { word: 'Biscoff',  color: '#e2b47c', pair: 'carrot',    desc: 'Espresso and milk with Biscoff cookie butter. Dessert in a cup.' },
    matcha:   { word: 'Matcha',   color: '#b9d498', pair: 'tuna',      desc: 'Straight matcha over cold milk.' },
    tonic:    { word: 'Tonic',    color: '#f4bfae', pair: 'ham',       desc: 'Cold brew over sparkling tonic with red grapefruit. Bright and bitter.' },
    smoothie: { word: 'Tomato',   color: '#f2a593', pair: 'btb',       desc: 'Tomato and basil, blended. Yes, really. Ask for it with the B.T.B.' },
  };
  // What each topping pulls toward on the drinks side, for the pairing step after Order now.
  const AFFINITY = {
    persimmon: ['hojicha', 'krice', 'mtl'], honey: ['hojicha', 'krice', 'biscoff'], grape: ['mtl', 'hojicha', 'tonic'],
    pecan: ['biscoff', 'hojicha', 'krice'], walnut: ['hojicha', 'krice', 'doyou'],
    tomato: ['smoothie', 'matcha', 'tonic'], mozzarella: ['smoothie', 'doyou'], pesto: ['smoothie', 'matcha', 'doyou'], arugula: ['tonic', 'matcha'],
    ham: ['tonic', 'doyou', 'krice'], goat: ['tonic', 'doyou'], tuna: ['matcha', 'tonic', 'doyou'], masago: ['matcha', 'tonic'],
    carrot: ['biscoff', 'smoothie', 'tonic'], creamcheese: ['doyou', 'krice'],
  };

  /* ------------------------------------------------------------ builder */
  const plate = $('[data-plate]');
  const rail = $('[data-ingredients]');
  const hint = $('[data-hint]');
  const nameEl = $('[data-build-name]');
  const listEl = $('[data-build-list]');
  const btnAdd = $('[data-add-build]');
  const btnWalk = $('[data-walkin]');
  const btnClear = $('[data-clear]');
  const layers = [];            // ids in add order
  const nodes = new Map();      // id -> img in plate
  let busy = Promise.resolve();

  // ingredient rail
  CATS.forEach(c => {
    const g = document.createElement('div');
    g.className = 'group';
    g.innerHTML = `<p class="group-name">${c.name}</p><div class="group-items"></div>`;
    Object.entries(ING).filter(([, v]) => v.cat === c.id).forEach(([id, v]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.ing = id;
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = `<img src="img/cut/${id}-s.webp" width="200" height="200" alt="" decoding="async"><span>${v.short || v.name}</span>`;
      b.addEventListener('click', () => toggle(id));
      $('.group-items', g).appendChild(b);
    });
    rail.appendChild(g);
  });
  const chipOf = id => $(`[data-ing="${id}"]`);

  function zFor(id) { return CAT_Z[ING[id].cat] + layers.indexOf(id); }

  function fly(img, chip, dir) {
    // Moves a layer between its ingredient chip (bottom rail) and the plate.
    if (!G || !chip) return Promise.resolve();
    const p = plate.getBoundingClientRect();
    const c = chip.querySelector('img').getBoundingClientRect();
    const dx = c.left + c.width / 2 - (p.left + p.width / 2);
    const dy = c.top + c.height / 2 - (p.top + p.height / 2);
    const s = c.width / p.width;
    const rot = gsapRand(-40, 40);
    return new Promise(res => {
      if (dir === 'in') {
        G.timeline({ onComplete: res })
          .fromTo(img, { x: dx, y: dy, scale: s, rotation: rot - 60, opacity: 1 },
            { x: 0, y: -p.height * 0.06, scale: 1.06, rotation: rot, duration: .55, ease: 'power3.out' })
          .to(img, { y: 0, scale: 1, duration: .32, ease: 'back.out(2.2)' })
          .fromTo(plate, { scale: .975 }, { scale: 1, duration: .5, ease: 'elastic.out(1,.45)' }, '<');
      } else {
        G.to(img, { x: dx, y: dy, scale: s, rotation: '-=60', opacity: 0, duration: .45, ease: 'power2.in', onComplete: res });
      }
    });
  }
  const gsapRand = (a, b) => a + Math.random() * (b - a);

  function addLayer(id) {
    if (layers.includes(id)) return Promise.resolve();
    const out = [];
    if (ING[id].cat === 'spread') layers.filter(l => ING[l].cat === 'spread').forEach(l => out.push(removeLayer(l)));
    if (layers.length >= MAX) { toast(`Six toppings max. Remove one first.`); return Promise.resolve(); }
    layers.push(id);
    const img = new Image();
    img.src = `img/cut/${id}.webp`;
    img.alt = '';
    img.className = 'layer';
    img.style.transform = `rotate(${Math.round(Math.random() * 360)}deg)`;
    img.style.zIndex = zFor(id);
    if (G) img.style.opacity = 0;
    plate.appendChild(img);
    nodes.set(id, img);
    sync();
    const go = () => fly(img, chipOf(id), 'in');
    return Promise.all(out).then(() => img.decode ? img.decode().catch(() => {}).then(go) : go());
  }

  function removeLayer(id) {
    const i = layers.indexOf(id);
    if (i < 0) return Promise.resolve();
    layers.splice(i, 1);
    const img = nodes.get(id);
    nodes.delete(id);
    sync();
    return fly(img, chipOf(id), 'out').then(() => img.remove());
  }

  function toggle(id) {
    setPreset(null);
    busy = busy.then(() => layers.includes(id) ? removeLayer(id) : addLayer(id));
  }

  function clearAll() {
    const ids = [...layers];
    return Promise.all(ids.map((id, i) => new Promise(r => setTimeout(r, i * 40)).then(() => removeLayer(id))));
  }

  function loadPreset(key) {
    setPreset(key);
    busy = busy.then(clearAll).then(async () => {
      for (const id of PRESETS[key].layers) {
        addLayer(id);
        await new Promise(r => setTimeout(r, G ? 220 : 0));
      }
    });
  }

  function setPreset(key) {
    $$('[data-preset]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.preset === key)));
  }

  function buildName() {
    if (!layers.length) return 'An empty half';
    const key = Object.keys(PRESETS).find(k => {
      const p = PRESETS[k].layers;
      return p.length === layers.length && p.every(l => layers.includes(l));
    });
    if (key) return PRESETS[key].name;
    const mains = layers.filter(l => ING[l].cat === 'main').map(l => ING[l].short || ING[l].name);
    const pick = mains.length ? mains : layers.map(l => ING[l].short || ING[l].name);
    return pick.slice(0, 2).join(' & ') + (pick.length > 2 ? ' & more' : '') + ' half';
  }

  function sync() {
    if (typeof hidePairing === 'function' && !$('[data-pair]').hidden) hidePairing();
    $$('.chip').forEach(c => c.setAttribute('aria-pressed', String(layers.includes(c.dataset.ing))));
    nodes.forEach((img, id) => { img.style.zIndex = zFor(id); });
    nameEl.textContent = buildName();
    const sorted = [...layers].sort((a, b) => zFor(a) - zFor(b));
    listEl.innerHTML = sorted.length
      ? sorted.map(id => `<li><span>${ING[id].name}</span><button type="button" data-rm="${id}" aria-label="Remove ${ING[id].name}">Remove</button></li>`).join('')
      : '<li class="empty">Nothing on it yet.</li>';
    const empty = !layers.length;
    btnAdd.disabled = btnWalk.disabled = btnClear.disabled = empty;
    hint.classList.toggle('gone', !empty);
  }

  listEl.addEventListener('click', e => {
    const id = e.target.closest('[data-rm]')?.dataset.rm;
    if (id) toggle(id);
  });
  $$('[data-preset]').forEach(b => b.addEventListener('click', () => loadPreset(b.dataset.preset)));
  // Menu cards: "Open in the builder" jumps up to the counter and stacks that half.
  $$('[data-try]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const top = $('#counter').getBoundingClientRect().top + scrollY - $('.bar').offsetHeight;
    if (window.__lenis) window.__lenis.scrollTo(top, { duration: 1.2 }); else scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    setTimeout(() => loadPreset(a.dataset.try), reduce ? 0 : 900);
  }));
  btnClear.addEventListener('click', () => { setPreset(null); busy = busy.then(clearAll); });

  /* ------------------------------------------------------------ cart */
  const cart = new Map(); // key -> {name, detail, qty}
  const countEl = $('[data-count]');
  const cartEl = $('[data-cart]');

  function addToCart(key, name, detail = '') {
    const it = cart.get(key) || { name, detail, qty: 0 };
    it.qty++;
    cart.set(key, it);
    renderCart();
    toast(`${name} added`);
    if (G) G.fromTo('.cart-btn', { scale: .92 }, { scale: 1, duration: .5, ease: 'elastic.out(1,.4)' });
  }

  function renderCart() {
    const n = [...cart.values()].reduce((s, i) => s + i.qty, 0);
    countEl.hidden = !n;
    countEl.textContent = n;
    $('[data-cart-empty]').hidden = !!n;
    $('[data-checkout] [type="submit"]').disabled = !n;
    cartEl.innerHTML = [...cart.entries()].map(([k, i]) => `
      <li>
        <span class="nm">${i.name}</span>
        ${i.detail ? `<span class="dt">${i.detail}</span>` : ''}
        <span class="qty">
          <button type="button" data-dec="${k}" aria-label="One fewer ${i.name}">−</button>
          <output aria-label="Quantity">${i.qty}</output>
          <button type="button" data-inc="${k}" aria-label="One more ${i.name}">+</button>
        </span>
      </li>`).join('');
  }
  cartEl.addEventListener('click', e => {
    const inc = e.target.closest('[data-inc]')?.dataset.inc;
    const dec = e.target.closest('[data-dec]')?.dataset.dec;
    const k = inc || dec;
    if (!k) return;
    const it = cart.get(k);
    it.qty += inc ? 1 : -1;
    if (it.qty <= 0) cart.delete(k);
    renderCart();
  });

  $$('[data-order]').forEach(b => b.addEventListener('click', () => addToCart(b.dataset.order, MENU[b.dataset.order])));
  btnAdd.addEventListener('click', () => {
    const sorted = [...layers].sort((a, b) => zFor(a) - zFor(b));
    addToCart('build:' + sorted.join('+'), buildName(), sorted.map(id => ING[id].name).join(', '));
    showPairing(sorted);
  });

  /* ------------------------------------------------------------ pairing step */
  const ticket = $('.ticket');
  const pairEl = $('[data-pair]');
  const pairList = $('[data-pair-list]');
  function pairingsFor(ids) {
    const score = {};
    const why = {};
    ids.forEach((id, i) => (AFFINITY[id] || []).forEach((d, rank) => {
      // mains count most; first-listed drinks are the strongest match
      const w = (ING[id].cat === 'main' ? 3 : ING[id].cat === 'spread' ? 1 : 2) - rank * .5;
      score[d] = (score[d] || 0) + w;
      if (!why[d] || w > why[d].w) why[d] = { w, id };
    }));
    const top = Object.keys(score).sort((a, b) => score[b] - score[a]).slice(0, 3);
    while (top.length < 3) { const d = ['doyou', 'matcha', 'krice'].find(x => !top.includes(x)); top.push(d); }
    return top.map(d => ({ d, with: why[d] ? (ING[why[d].id].short || ING[why[d].id].name).toLowerCase() : null }));
  }
  function showPairing(ids) {
    pairList.innerHTML = pairingsFor(ids).map(({ d, with: w }) => `
      <li><button type="button" class="pair-drink" data-pair-add="${d}" aria-pressed="false" style="--pc:${DRINKS[d].color}">
        <img src="img/drink/${d}-s.webp" width="160" height="200" alt="">
        <span><b>${MENU[d]}</b><small>${w ? `Goes with the ${w}` : 'A house favorite'}</small></span>
        <span class="add">+ Add</span>
      </button></li>`).join('');
    ticket.classList.add('pairing');
    pairEl.hidden = false;
    if (G) G.from($$('.pair-head, .pair-drink, .pair-actions', pairEl), { y: 16, opacity: 0, duration: .45, stagger: .07, ease: 'power3.out' });
    if (innerWidth <= 760) pairEl.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    $('.pair-drink', pairEl).focus({ focusVisible: false });
  }
  function hidePairing() { ticket.classList.remove('pairing'); pairEl.hidden = true; }
  pairList.addEventListener('click', e => {
    const b = e.target.closest('[data-pair-add]');
    if (!b) return;
    const d = b.dataset.pairAdd;
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    $('.add', b).textContent = on ? 'Added ✓' : '+ Add';
    if (on) addToCart(d, MENU[d]);
    else { const it = cart.get(d); if (it && --it.qty <= 0) cart.delete(d); renderCart(); }
  });
  $('[data-pair-checkout]').addEventListener('click', () => { hidePairing(); openDrawer(); });
  $('[data-pair-back]').addEventListener('click', () => { hidePairing(); btnAdd.focus(); });


  /* ------------------------------------------------------------ the board (house halves) */
  // Works like the drinks: tap a half, it builds itself on the plate and the section takes its color.
  const BOARD = {
    btb:       { word: 'B.T.B',     color: '#dfe8cb' },
    persimmon: { word: 'Persimmon', color: '#f7d6b4' },
    ham:       { word: 'Ham',       color: '#f2d7d4' },
    pecan:     { word: 'Pecan',     color: '#e6dcee' },
    tuna:      { word: 'Tuna',      color: '#f6d5c6' },
    carrot:    { word: 'Carrot',    color: '#f9ddb5' },
  };
  const board = $('.board');
  const bPlate = $('[data-board-plate]');
  const dishes = $$('.dish');
  const navBtns = $$('[data-goto]');
  const sets = [];
  let bIndex = -1;
  board.classList.add('board-js');
  // Mini stacked bagels on the selector, from the same cutouts (200px thumbnails).
  navBtns.forEach((b, i) => {
    const key = dishes[i].dataset.dish;
    const mini = ['bagel', ...PRESETS[key].layers].map(id => `<img src="img/cut/${id}-s.webp" width="200" height="200" alt="" decoding="async">`).join('');
    b.innerHTML = `<span class="mini" aria-hidden="true">${mini}</span><span>${b.textContent}</span>`;
    b.setAttribute('aria-pressed', 'false');
  });
  // Each half's layers are built once and kept, so switching never waits on a download or decode.
  function setFor(i) {
    if (sets[i]) return sets[i];
    const key = dishes[i].dataset.dish;
    const el = document.createElement('div');
    el.className = 'set';
    PRESETS[key].layers.forEach((id, k) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = `img/cut/${id}.webp`; img.alt = ''; img.className = 'layer';
      img.style.zIndex = CAT_Z[ING[id].cat] + k;
      img.style.rotate = `${(k * 67 + i * 41) % 360}deg`;
      el.appendChild(img);
    });
    bPlate.appendChild(el);
    return (sets[i] = el);
  }
  function showDish(i, animate = true) {
    if (i === bIndex) return;
    const dir = i > bIndex ? 1 : -1;
    const prev = sets[bIndex];
    bIndex = i;
    const d = BOARD[dishes[i].dataset.dish];
    dishes.forEach((el, j) => el.classList.toggle('on', j === i));
    navBtns.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    board.style.setProperty('--bc', d.color);
    $('[data-board-word]').textContent = d.word;
    const set = setFor(i);
    const imgs = $$('img', set);
    const go = () => {
      prev?.classList.remove('on');
      set.classList.add('on');
      if (!G || !animate) return;
      G.fromTo(imgs, { y: -60, opacity: 0, scale: 1.08 }, { y: 0, opacity: 1, scale: 1, duration: .5, stagger: .08, ease: 'back.out(1.6)', clearProps: 'transform,opacity' });
      G.fromTo(bPlate, { rotation: -10 * dir }, { rotation: 0, duration: .9, ease: 'elastic.out(1,.5)' });
      G.fromTo('[data-board-word]', { xPercent: -50 + 6 * dir, opacity: 0 }, { xPercent: -50, opacity: 1, duration: .6, ease: 'power3.out' });
      G.from($$('.dish-photo, h3, p, .dish-actions', dishes[i]), { y: 16, opacity: 0, duration: .45, stagger: .05, ease: 'power3.out' });
    };
    // wait (briefly) for the layers to be decoded so they drop in whole
    Promise.race([Promise.all(imgs.map(m => m.decode ? m.decode().catch(() => {}) : 0)), new Promise(r => setTimeout(r, 400))]).then(go);
  }
  navBtns.forEach((b, i) => b.addEventListener('click', () => showDish(i)));
  $('.board-nav').addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = (bIndex + (e.key === 'ArrowRight' ? 1 : -1) + dishes.length) % dishes.length;
    showDish(i); navBtns[i].focus();
  });
  showDish(0, false);

  // Quietly fetch and decode the menu and drink images after the page has loaded, so nothing pops in mid-scroll.
  const idle = cb => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 2500 }) : setTimeout(cb, 1200));
  addEventListener('load', () => idle(() => {
    dishes.forEach((d, i) => { setFor(i); const ph = $('.dish-photo img', d); if (ph) { ph.loading = 'eager'; ph.decode?.().catch(() => {}); } });
    Object.keys(DRINKS).forEach(k => { const im = new Image(); im.src = `img/drink/${k}.webp`; im.decode?.().catch(() => {}); });
    $$('img[loading="lazy"]').forEach((im, n) => setTimeout(() => { im.loading = 'eager'; im.decode?.().catch(() => {}); }, n * 60));
  }), { once: true });

  /* ------------------------------------------------------------ drinks */
  const sip = $('.sip');
  const sipCup = $('[data-sip-cup]');
  let sipKey = 'doyou';
  function showDrink(k) {
    if (k === sipKey) return;
    const prev = $$('.cup').findIndex(c => c.dataset.sip === sipKey);
    const next = $$('.cup').findIndex(c => c.dataset.sip === k);
    const dir = next > prev ? 1 : -1;
    sipKey = k;
    const d = DRINKS[k];
    $$('.cup').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.sip === k)));
    sip.style.setProperty('--dc', d.color);
    const swap = () => {
      sipCup.src = `img/drink/${k}.webp`;
      sipCup.alt = 'Iced ' + MENU[k];
      $('[data-sip-word]').textContent = d.word;
      $('[data-sip-name]').innerHTML = MENU[k] + (d.tag ? ` <small>${d.tag}</small>` : '');
      $('[data-sip-desc]').textContent = d.desc;
      $('[data-sip-pair]').textContent = 'the ' + PRESETS[d.pair].name;
    };
    if (!G) return swap();
    G.timeline()
      .to(sipCup, { x: -60 * dir, rotation: -8 * dir, opacity: 0, duration: .22, ease: 'power2.in' })
      .to('.sip-info > *', { opacity: 0, y: -8, duration: .18, stagger: .02 }, 0)
      .add(swap)
      .fromTo(sipCup, { x: 60 * dir, y: 30, rotation: 8 * dir, opacity: 0 }, { x: 0, y: 0, rotation: 0, opacity: 1, duration: .6, ease: 'back.out(1.5)' })
      .fromTo('[data-sip-word]', { xPercent: -50 + 6 * dir, opacity: 0 }, { xPercent: -50, opacity: 1, duration: .6, ease: 'power3.out' }, '<')
      .to('.sip-info > *', { opacity: 1, y: 0, duration: .35, stagger: .04, ease: 'power3.out' }, '<.1');
  }
  $$('.cup').forEach(c => c.addEventListener('click', () => showDrink(c.dataset.sip)));
  $('[data-sip-add]').addEventListener('click', () => addToCart(sipKey, MENU[sipKey]));
  $('[data-sip-pair]').addEventListener('click', () => {
    const top = $('#counter').getBoundingClientRect().top + scrollY - $('.bar').offsetHeight;
    if (window.__lenis) window.__lenis.scrollTo(top, { duration: 1.2 }); else scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    setTimeout(() => loadPreset(DRINKS[sipKey].pair), reduce ? 0 : 900);
  });

  /* ------------------------------------------------------------ drawer */
  const drawer = $('[data-drawer]');
  const scrim = $('[data-scrim]');
  const form = $('[data-checkout]');
  const done = $('[data-done]');
  let lastFocus = null;

  function openDrawer() {
    lastFocus = document.activeElement;
    form.hidden = false; done.hidden = true;
    drawer.hidden = scrim.hidden = false;
    window.__lenis?.stop();
    if (G) {
      G.fromTo(drawer, { xPercent: 100 }, { xPercent: 0, duration: .45, ease: 'power3.out' });
      G.fromTo(scrim, { opacity: 0 }, { opacity: 1, duration: .3 });
    }
    $('[data-close]', drawer).focus();
  }
  function closeDrawer() {
    const end = () => { drawer.hidden = scrim.hidden = true; window.__lenis?.start(); lastFocus?.focus(); };
    if (G) {
      G.to(drawer, { xPercent: 100, duration: .35, ease: 'power2.in', onComplete: end });
      G.to(scrim, { opacity: 0, duration: .3 });
    } else end();
  }
  $$('[data-open-cart]').forEach(b => b.addEventListener('click', openDrawer));
  $$('[data-close]').forEach(b => b.addEventListener('click', closeDrawer));
  scrim.addEventListener('click', closeDrawer);

  form.addEventListener('change', e => {
    if (e.target.name === 'pickup') $('[data-car]').hidden = e.target.value !== 'curbside';
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const err = $('[data-err]');
    const name = form.elements.name;
    const curb = form.elements.pickup.value === 'curbside';
    const car = form.elements.car;
    name.removeAttribute('aria-invalid'); car.removeAttribute('aria-invalid');
    let msg = '';
    if (!name.value.trim()) { msg = 'Add a name so we can call your order.'; name.setAttribute('aria-invalid', 'true'); name.focus(); }
    else if (curb && !car.value.trim()) { msg = 'Tell us your car so we can find you.'; car.setAttribute('aria-invalid', 'true'); car.focus(); }
    err.textContent = msg; err.hidden = !msg;
    if (msg) return;
    const btn = $('[type="submit"]', form);
    btn.disabled = true; btn.textContent = 'Sending…';
    setTimeout(() => {
      btn.disabled = false; btn.textContent = 'Place order';
      form.hidden = true; done.hidden = false;
      $('[data-done-text]').textContent = curb
        ? `Thanks, ${name.value.trim()}. Pull up out front of AGIIT in your ${car.value.trim()} and we’ll bring it out.`
        : `Thanks, ${name.value.trim()}. We’ll call your name at the counter.`;
      cart.clear(); renderCart();
      $('[data-close]', done).focus();
    }, 700);
  });

  /* ------------------------------------------------------------ walk-in stub */
  const stubModal = $('[data-walkin-modal]');
  btnWalk.addEventListener('click', () => {
    lastFocus = document.activeElement;
    const sorted = [...layers].sort((a, b) => zFor(a) - zFor(b));
    let h = 0; sorted.join().split('').forEach(ch => { h = (h * 31 + ch.charCodeAt(0)) % 9000; });
    $('[data-stub-name]').textContent = buildName();
    $('[data-stub-list]').innerHTML = sorted.map(id => `<li>${ING[id].name}</li>`).join('');
    $('[data-stub-code]').textContent = '#' + (1000 + h);
    stubModal.hidden = false;
    window.__lenis?.stop();
    if (G) G.fromTo('.stub', { y: 40, rotation: -2, opacity: 0 }, { y: 0, rotation: 0, opacity: 1, duration: .5, ease: 'back.out(1.6)' });
    $('[data-close-stub]').focus();
  });
  const closeStub = () => { stubModal.hidden = true; window.__lenis?.start(); lastFocus?.focus(); };
  $('[data-close-stub]').addEventListener('click', closeStub);
  stubModal.addEventListener('click', e => { if (e.target === stubModal) closeStub(); });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!stubModal.hidden) closeStub();
    else if (!drawer.hidden) closeDrawer();
  });
  // keep Tab inside an open dialog
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const box = !stubModal.hidden ? stubModal : !drawer.hidden ? drawer : null;
    if (!box) return;
    const f = $$('button:not([disabled]), input:not([type="hidden"]), [href]', box).filter(el => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ------------------------------------------------------------ toast */
  const toastEl = $('[data-toast]');
  let tt;
  function toast(t) {
    toastEl.textContent = t;
    toastEl.classList.add('show');
    clearTimeout(tt);
    tt = setTimeout(() => toastEl.classList.remove('show'), 1800);
  }

  /* ------------------------------------------------------------ hours + crowd meter (demo estimate) */
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const OPEN = 8;
  const closeAt = d => (d >= 4 ? 23 : 17);
  const fmt = h => (h === 12 ? '12pm' : h > 12 ? `${h - 12}pm` : `${h}am`);
  const g = (x, m, s) => Math.exp(-((x - m) ** 2) / (2 * s * s));

  function laNow() {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
    const v = t => p.find(x => x.type === t).value;
    return { day: DAYS.indexOf(v('weekday')), h: (+v('hour') % 24) + +v('minute') / 60 };
  }
  // Typical-cafe curve: morning rush, lunch, afternoon tail, late bump Thu–Sat. Not real data.
  function crowd(day, h) {
    if (h < OPEN || h >= closeAt(day)) return null;
    const weekend = day === 0 || day === 6;
    let v = g(h, 9.3, 0.9) * (weekend ? 0.95 : 0.85) + g(h, 12.6, 1.0) * 0.7 + g(h, 15.5, 1.3) * 0.32;
    if (day >= 4) v += g(h, 20, 1.5) * 0.55;
    return Math.min(1, Math.max(0.06, v));
  }
  const levelOf = v => (v < 0.35 ? 1 : v < 0.65 ? 2 : 3);
  const LABEL = { 1: 'Quiet', 2: 'Steady', 3: 'Busy' };

  function paintCrowd() {
    const { day, h } = laNow();
    // ?crowd=quiet|steady|busy previews a state (for showing the owner)
    const force = { quiet: 0.2, steady: 0.5, busy: 0.85 }[new URLSearchParams(location.search).get('crowd')];
    const v = force ?? crowd(day, h);
    const el = $('[data-crowd]');
    const state = $('.crowd-state', el);
    const wait = $('.crowd-wait', el);
    let label;
    if (v == null) {
      el.dataset.level = 0;
      state.textContent = label = h < OPEN ? `Closed · opens ${fmt(OPEN)}` : `Closed · opens ${DAYS[(day + 1) % 7]} ${fmt(OPEN)}`;
      wait.innerHTML = '';
    } else {
      const lv = levelOf(v);
      const mins = Math.round(2 + v * 12);
      el.dataset.level = lv;
      state.textContent = `${LABEL[lv]} now`;
      wait.innerHTML = `~<b>${mins}</b> min`;
      label = `${LABEL[lv]} now, about ${mins} minute wait`;
      const segs = Math.max(1, Math.ceil(v * 5));
      const bars = $$('.crowd-gauge i', el);
      bars.forEach((x, i) => x.classList.toggle('on', i < segs));
      if (G && !paintCrowd.done) G.from(bars, { scaleY: 0, duration: .5, stagger: .07, ease: 'back.out(2)', delay: .6 });
      paintCrowd.done = true;
      $('[data-curve]').className = 'curve l' + lv;
    }
    el.setAttribute('aria-label', `${label}. Estimated crowd. See hours and map.`);

    const open = $('[data-open-line]');
    const line = $('[data-crowd-line]');
    open.textContent = v == null ? 'Closed now' : `Open until ${fmt(closeAt(day))}`;
    let best = null;
    for (let x = Math.ceil(h * 2) / 2; x < closeAt(day); x += 0.5) {
      const c = crowd(day, x);
      if (c != null && c < 0.35) { best = x; break; }
    }
    line.textContent = v == null ? `Opens ${fmt(OPEN)}` : levelOf(v) === 1 ? 'Good time to come by' : best != null ? `Quietest soon: around ${fmt(Math.floor(best))}${best % 1 ? ':30' : ''}` : 'Busy for the rest of the day';

    const curve = $('[data-curve]');
    curve.innerHTML = '';
    for (let x = OPEN; x < closeAt(day); x++) {
      const c = crowd(day, x + 0.5) || 0;
      const b = document.createElement('span');
      b.className = 'h' + (Math.floor(h) === x ? ' now' : '');
      b.style.height = Math.round(8 + c * 92) + '%';
      if ((x - OPEN) % 3 === 0) b.innerHTML = `<b>${fmt(x)}</b>`;
      curve.appendChild(b);
    }
  }
  paintCrowd();
  setInterval(paintCrowd, 60000);

  /* ------------------------------------------------------------ split headings (accessible) */
  $$('.split').forEach(el => {
    const text = el.textContent.trim();
    el.setAttribute('aria-label', text);
    el.innerHTML = text.split(/\s+/).map(w => `<span class="w" aria-hidden="true"><span>${w}</span></span>`).join(' ');
  });

  const laDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
  if (laDate > '2026-12-12') $('[data-opening-note]').hidden = true;

  sync();
  renderCart();

  // Shareable builds: ?build=ham (a house half) or ?build=creamcheese,persimmon,honey
  const shared = new URLSearchParams(location.search).get('build');
  if (shared) {
    if (PRESETS[shared]) setTimeout(() => loadPreset(shared), G ? 1400 : 0);
    else {
      const ids = shared.split(',').filter(id => ING[id]).slice(0, MAX);
      setTimeout(() => { busy = busy.then(async () => { for (const id of ids) { addLayer(id); await new Promise(r => setTimeout(r, G ? 220 : 0)); } }); }, G ? 1400 : 0);
    }
  }

  /* ------------------------------------------------------------ motion */
  if (!G) return;
  const ST = window.ScrollTrigger;
  if (ST) G.registerPlugin(ST);

  // Lenis: the only smooth-scroll engine
  if (window.Lenis && ST) {
    const lenis = new window.Lenis({ lerp: 0.16, smoothWheel: true, wheelMultiplier: 1, syncTouch: false });
    window.__lenis = lenis;
    lenis.on('scroll', ST.update);
    // While the page is moving, skip hover hit-testing under the pointer (it cost up to 8ms a frame)
    const root = document.documentElement; let stillT;
    lenis.on('scroll', () => { if (!root.classList.contains('is-scrolling')) root.classList.add('is-scrolling'); clearTimeout(stillT); stillT = setTimeout(() => root.classList.remove('is-scrolling'), 140); });
    G.ticker.add(t => lenis.raf(t * 1000));
    G.ticker.lagSmoothing(0);
    $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
      const t = $(a.getAttribute('href'));
      if (!t) return;
      e.preventDefault();
      const bar = $('.bar').offsetHeight;
      lenis.scrollTo(Math.max(0, t.getBoundingClientRect().top + scrollY - bar), { duration: 1.2 });
    }));
    addEventListener('pagehide', () => lenis.destroy(), { once: true });
  }

  // Hero intro: the five letters rise, then each one spells out its word. A Good Idea In Theory.
  const intro = G.timeline({ defaults: { ease: 'power4.out' } })
    .from('.acro .ch>span', { yPercent: 105, duration: 1, stagger: .07 })
    .from('.acro .wd', { y: 10, opacity: 0, duration: .5, stagger: .12, ease: 'power2.out' }, '-=.35')
    .from('.hero-lede, .hero-ctas, .hero-note', { y: 14, opacity: 0, duration: .6, stagger: .08, ease: 'power3.out' }, '-=.5')
    .fromTo('.hero-photo img', { clipPath: 'inset(18% 0 0 0)', scale: 1.08 }, { clipPath: 'inset(0% 0 0 0)', scale: 1, duration: 1.3, ease: 'power3.out' }, '-=.9');
  addEventListener('blur', () => intro.progress(1), { once: true });

  if (!ST) return;
  ST.config({ ignoreMobileResize: true, limitCallbacks: true });
  // Flicking straight past a section finishes its reveal at once instead of piling animations into one frame
  ST.defaults({ fastScrollEnd: true });
  // Builder: when it comes into view, the plate settles and the ingredients rise from the bottom.
  G.timeline({ defaults: { ease: 'power3.out' }, scrollTrigger: { trigger: '.counter', start: 'top 70%', once: true } })
    .from('.lede, .presets', { y: 14, opacity: 0, duration: .6, stagger: .08 }, .3)
    .from('.plate', { y: -30, scale: .94, opacity: 0, duration: .8 }, .2)
    .from('.chip', { y: 60, opacity: 0, duration: .6, stagger: .03 }, .4)
    .from('.ticket', { opacity: 0, duration: .5 }, .6);
  G.to('.hero-photo img', { yPercent: 6, ease: 'none', force3D: true, scrollTrigger: { trigger: '.hero-photo', start: 'top top', end: 'bottom top', scrub: true } });

  $$('.split').forEach(el => {
    G.from($$('.w>span', el), { yPercent: 110, duration: .8, stagger: .07, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%', once: true } });
  });
  G.from('.cup', { y: 50, opacity: 0, duration: .6, stagger: .05, ease: 'back.out(1.6)', scrollTrigger: { trigger: '.sip-shelf', start: 'top 95%', once: true } });
  G.from(sipCup, { y: 80, rotation: -6, opacity: 0, duration: .9, ease: 'back.out(1.4)', scrollTrigger: { trigger: '.sip-stage', start: 'top 75%', once: true } });
  G.from('.said-feature .rmini', { rotation: -40, scale: .7, opacity: 0, duration: 1, ease: 'back.out(1.5)', scrollTrigger: { trigger: '.said-feature', start: 'top 80%', once: true } });
  G.from('.quote', { y: 40, opacity: 0, duration: .7, stagger: .08, ease: 'power3.out', scrollTrigger: { trigger: '.said-grid', start: 'top 85%', once: true } });
  $$('.come-photo img').forEach(img => {
    G.fromTo(img, { scale: 1.12, yPercent: 4 }, { scale: 1, yPercent: 0, ease: 'none', force3D: true, scrollTrigger: { trigger: img, start: 'top 95%', end: 'top 45%', scrub: true } });
  });
  addEventListener('load', () => ST.refresh());
  document.fonts?.ready.then(() => ST.refresh());
})();
