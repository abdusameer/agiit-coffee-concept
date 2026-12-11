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
    tuna:        { name: 'Egg tuna',           cat: 'main' },
    persimmon:   { name: 'Persimmon',          cat: 'main' },
    carrot:      { name: 'Carrot râpée',       cat: 'main' },
    grape:       { name: 'Grapes',             cat: 'main' },
    arugula:     { name: 'Arugula',            cat: 'green' },
    goat:        { name: 'Goat cheese',        cat: 'finish' },
    walnut:      { name: 'Walnut crumble',     cat: 'finish' },
    pistachio:   { name: 'Pistachio crumble',  cat: 'finish' },
    pecan:       { name: 'Sweet & spice pecan', cat: 'finish' },
    masago:      { name: 'Masago',             cat: 'finish' },
    jalapeno:    { name: 'Jalapeño & relish', short: 'Jalapeño', cat: 'finish' },
    honey:       { name: 'Honey drizzle',      short: 'Honey', cat: 'finish' },
  };
  const CAT_Z = { spread: 10, main: 20, green: 30, finish: 40 };
  const PRESETS = {
    btb:       { name: 'B.T.B',          layers: ['pesto', 'tomato', 'pistachio'] },
    ham:       { name: 'Ham',            layers: ['creamcheese', 'ham', 'arugula', 'goat', 'walnut'] },
    persimmon: { name: 'Sweet Persimmon', layers: ['creamcheese', 'persimmon', 'walnut', 'honey'] },
    pecan:     { name: 'Arugula Salad',  layers: ['arugula', 'goat', 'grape', 'pecan'] },
    tuna:      { name: 'Spicy Egg Tuna', layers: ['tuna', 'masago', 'jalapeno'] },
    eggtuna:   { name: 'Egg Tuna',       layers: ['tuna', 'masago'] },
    caprese:   { name: 'Caprese',        layers: ['pesto', 'arugula', 'tomato', 'mozzarella'], stack: true },
    carrot:    { name: 'Carrot Râpée',   layers: ['creamcheese', 'carrot', 'arugula'] },
  };
  const MENU = {
    btb: 'B.T.B half', ham: 'Ham half', persimmon: 'Sweet Persimmon half', pecan: 'Arugula Salad half',
    tuna: 'Spicy Egg Tuna half', carrot: 'Carrot Râpée half', eggtuna: 'Egg Tuna half', caprese: 'Caprese half',
    doyou: "Do U Latte", krice: "K-Rice Latte", biscoff: "Biscoff Latte", dabang: "Da-bang Latte", honeybun: "Honey Bun Latte", sesame: "Black Sesame Latte", einspanner: "Einspanner", tonic: "Red Cold Brew", peach: "Peach Cold Brew", cblatte: "Cold Brew Latte", coldbrew: "Cold Brew", latte: "Latte", cappuccino: "Cappuccino", americano: "Americano", housecoffee: "House Coffee", mtl: "Matcha Tiramisu Latte", hojicha: "Hojicha Tiramisu Latte", doumatcha: "Do U Matcha", douhojicha: "Do U Hojicha", matcha: "Matcha Latte", hojichalatte: "Hojicha Latte", smoothie: "Basil Tomato Smoothie", sesamesmoothie: "Black Sesame Oatmeal Smoothie", avonana: "Avo-Nana Smoothie", jaspist: "Jasmine Pistachio Tea", limeblack: "Lime Black Tea", passion: "Passionfruit Green Tea", earlgrey: "Earl Grey Hot Tea", blacktea: "Black Hot Tea", jasmine: "Jasmine Hot Tea",
  };
  // AGIIT's Cash App order page. Cash App can't take a cart from another site, so checkout
  // walks through each item's own Cash App page in one reused tab, then pays there.
  const CA = 'https://cash.app/$agiitla';
  const CA_TAB = 'agiit-cashapp';
  const CA_ITEM = {
    btb: 'CALI_CAESGE1HR1FNQkJSTk1aREZLMkFPWEhSMzIzMxgB',
    ham: 'CALI_CAESGDI2TVdVUkFUS0tSQjdHNkFIWkFLTEtDVxgB',
    persimmon: 'CALI_CAESGEtBNVVUNUhBUENXVEFVVUM1UFJHMjVKWhgB',
    tuna: 'CALI_CAESGEhSRkZVRTVJQTNIQUNLWFFORFo1U001ShgB',
    eggtuna: 'CALI_CAESGDVMSEtIWDZLTElQVUdDRFNFR1pGU0hPUxgB',
    caprese: 'CALI_CAESGFlOUkJIN0xHN01NWldBWUg1SDQyRUhRTBgB',
    doyou: 'CALI_CAESGFlPRFdDVDdOVUUySFBQN1FJSDJDREM1QxgB',
    krice: 'CALI_CAESGEFMNEEzVU42M0dIVzY0SUo1S1FUV01WSRgB',
    biscoff: 'CALI_CAESGEMzTlE2TU1VVkw2UEtCNEozVk5EUVJMWhgB',
    dabang: 'CALI_CAESGFJZNFcyTFNRQkxFNUJSVVFDSDNORTRaNhgB',
    honeybun: 'CALI_CAESGDc2R0tETzdENFFJR05SVVZTTDI2TFVSSRgB',
    sesame: 'CALI_CAESGFdXU1hMMzM1UzM2MkdXTE1JWlBNRU5TVhgB',
    einspanner: 'CALI_CAESGDU1M0FWSkZSTkkyUUdCQlhKNVFKSjVSSRgB',
    tonic: 'CALI_CAESGEJYUllaTlhEUUxXR1Y2UUZZNUdRUEdKVxgB',
    peach: 'CALI_CAESGEZKSVBWRjVMVzdLU0dBUlBCUkROSVhZRBgB',
    cblatte: 'CALI_CAESGDZXWENHT1BBSTVHQlVKWElNNE81Uk5FRxgB',
    coldbrew: 'CALI_CAESGDNNUU5NUFBLRlhCWUNQWEwzWFFaV0RCUhgB',
    latte: 'CALI_CAESGEdJTElXS1RTVFJFWENRWlpNTkJBNFRSURgB',
    cappuccino: 'CALI_CAESGENFRUE1SUU2SVpFUjNDSlk1SEhSNk9USRgB',
    americano: 'CALI_CAESGFdENlJJUkRUUlFXT1hFU1NXN1NYNDNGTxgB',
    housecoffee: 'CALI_CAESGDNZTFJaUFpMTUJCNE9QQVVSNkJHUFpIVRgB',
    mtl: 'CALI_CAESGFZENlNKTFJPR01GRzZSN1EyVEhZTDJRWRgB',
    hojicha: 'CALI_CAESGEpZVEdMVUlVRFk2NzVENVdPVlVPSFo0SBgB',
    doumatcha: 'CALI_CAESGDRIVEVDV09ENTRSUlc3QlJYSFpWQzdOUhgB',
    douhojicha: 'CALI_CAESGFQ0VkRWV0ZDWE41NVNLV1dWR0NZUUpTWhgB',
    matcha: 'CALI_CAESGEZMT1JSN0JGV0IyUE5JN1UyVUlaTldESBgB',
    hojichalatte: 'CALI_CAESGDNUM1NJMjZDQk9NR0JUVTdLUExSRE4zSBgB',
    smoothie: 'CALI_CAESGFRYQUJIM0ZSRkVKVFVXMlZHTk5UQU5SQxgB',
    sesamesmoothie: 'CALI_CAESGFZQSlJVWjJQUUNMTERaSDdINU5NQ1VNVhgB',
    avonana: 'CALI_CAESGFVFUUlNTUFRSVVKM1g2UFhTVFYzR0s0MxgB',
    jaspist: 'CALI_CAESGFVFNU9SWDY0SUVOVURHVVM2WlA2TkxLThgB',
    limeblack: 'CALI_CAESGExKQVBBTEtOVFI3RjZCSE03RVFOMkNZQxgB',
    passion: 'CALI_CAESGEFIUVdOQ1lEVDM2WjI2SjNVUDVQQkVVSBgB',
    earlgrey: 'CALI_CAESGDI0R1ZEUE9LTlhTMjNDRkRXUDU3TlRaMxgB',
    blacktea: 'CALI_CAESGFBHTTdGRFdESU81MzdOSkFXM0lKVFNGMxgB',
    jasmine: 'CALI_CAESGFhQNlFLSE1PSkg1QTJWUEJQRENBVFdUWhgB',
  };
  const MAX = 6;

  // Drinks: color is the section background when the cup is on stage. Pairings are our suggestions.
  const DRINKS = {
    doyou: { word: "Do U", tag: "Signature", color: '#e9dccb', pair: 'btb', price: '$7.00+', desc: "Korean-style soy milk and espresso, topped with soy cream." },
    krice: { word: "K-Rice", color: '#efe4cc', pair: 'ham', price: '$7.00', desc: "Sweet milk and espresso, topped with rice cream and a Korean-style rice cookie." },
    biscoff: { word: "Biscoff", color: '#e2b47c', pair: 'carrot', price: '$7.25+', desc: "Espresso and milk with Biscoff spread, topped with Biscoff cream and a cookie." },
    dabang: { word: "Da-bang", color: '#e6c9a6', pair: 'eggtuna', price: '$7.00', desc: "Brown sugar, espresso and milk, topped with coffee cream." },
    honeybun: { word: "Honey Bun", color: '#efd3a8', pair: 'persimmon', price: '$6.00', desc: "Espresso and milk with brown sugar, white chocolate and a touch of cinnamon." },
    sesame: { word: "Sesame", color: '#d9d4cc', pair: 'tuna', price: '$6.00–$7.00+', desc: "Black sesame and milk with espresso." },
    einspanner: { word: "Einspanner", color: '#e8d8c0', pair: 'ham', price: '$6.50–$7.50+', desc: "Espresso under a thick cap of sweet cream." },
    tonic: { word: "Red", color: '#f4bfae', pair: 'ham', price: '$7.25+', desc: "Red grapefruit with sparkling tonic and the house cold brew." },
    peach: { word: "Peach", color: '#f7cfae', pair: 'pecan', price: '$6.50–$7.50+', desc: "The house cold brew with peach." },
    cblatte: { word: "Cold Brew", color: '#e3d2bd', pair: 'eggtuna', price: '$7.00–$8.00+', desc: "Milk with the house cold brew." },
    coldbrew: { word: "Cold Brew", color: '#d9c2a8', pair: 'tuna', price: '$6.00–$7.00', desc: "The house cold brew, over ice." },
    latte: { word: "Latte", color: '#eadfce', pair: 'carrot', price: '$5.00–$6.00+', desc: "Espresso and milk." },
    cappuccino: { word: "Cappuccino", color: '#ecdcc6', pair: 'persimmon', price: '$5.25+', hot: true, desc: "12 oz, hot." },
    americano: { word: "Americano", color: '#dcc6ae', pair: 'eggtuna', price: '$4.00–$5.00+', desc: "Espresso and water, hot or iced." },
    housecoffee: { word: "Drip", color: '#e4d6c4', pair: 'carrot', price: '$2.00+', hot: true, desc: "12 oz, hot." },
    mtl: { word: "Tiramisu", color: '#d3e3b8', pair: 'pecan', price: '$8.00+', desc: "Ceremonial matcha and milk, topped with tiramisu cream and covered in matcha powder." },
    hojicha: { word: "Hojicha", color: '#d8b99a', pair: 'persimmon', price: '$8.00+', desc: "Premium hojicha and milk, topped with tiramisu cream and covered in hojicha powder." },
    doumatcha: { word: "Do U", color: '#d6e5bf', pair: 'btb', price: '$7.75+', desc: "Korean-style soybean milk with ceremonial matcha syrup and soybean cream on top." },
    douhojicha: { word: "Do U", color: '#e0c8ad', pair: 'persimmon', price: '$7.75+', desc: "Korean-style soybean milk with premium hojicha syrup and soybean cream on top." },
    matcha: { word: "Matcha", color: '#b9d498', pair: 'tuna', price: '$7.00–$8.00+', desc: "Ceremonial matcha and milk, with optional agave syrup." },
    hojichalatte: { word: "Hojicha", color: '#dcbfa0', pair: 'ham', price: '$7.00–$8.00+', desc: "Premium hojicha and milk, with optional agave syrup." },
    smoothie: { word: "Tomato", color: '#f2a593', pair: 'btb', price: '$7.50+', desc: "Fresh basil and tomato blended with water and ice. Order it with the B.T.B." },
    sesamesmoothie: { word: "Sesame", color: '#d6d2cb', pair: 'persimmon', price: '$7.75+', desc: "Black sesame and soaked oats blended with milk and ice, sweetened with condensed milk." },
    avonana: { word: "Avo-Nana", color: '#d4e3a8', pair: 'caprese', price: '$8.25', desc: "Fresh avocado and banana blended with milk, ice and honey." },
    jaspist: { word: "Jasmine", color: '#dfe8bd', pair: 'btb', price: '$7.00', desc: "Jasmine tea with pistachio." },
    limeblack: { word: "Lime", color: '#f0cfa0', pair: 'tuna', price: '$6.75', desc: "Black tea with fresh lime, over ice." },
    passion: { word: "Passion", color: '#cfe4a3', pair: 'caprese', price: '$7.00', desc: "Green tea with passionfruit, over ice." },
    earlgrey: { word: "Earl Grey", color: '#e8c6ae', pair: 'carrot', price: '$4.25+', hot: true, desc: "12 oz, hot." },
    blacktea: { word: "Black Tea", color: '#e6c1a8', pair: 'ham', price: '$4.25', hot: true, desc: "12 oz, hot." },
    jasmine: { word: "Jasmine", color: '#e3ebc9', pair: 'pecan', price: '$4.25', hot: true, desc: "12 oz, hot." },
  };
  // What each topping pulls toward on the drinks side, for the pairing step after Order now.
  const AFFINITY = {
    persimmon: ['hojicha', 'krice', 'mtl'], honey: ['hojicha', 'krice', 'biscoff'], grape: ['mtl', 'hojicha', 'tonic'],
    pecan: ['biscoff', 'hojicha', 'krice'], walnut: ['hojicha', 'krice', 'doyou'],
    tomato: ['smoothie', 'matcha', 'tonic'], pistachio: ['mtl', 'doyou', 'smoothie'], mozzarella: ['smoothie', 'doyou'], pesto: ['smoothie', 'matcha', 'doyou'], arugula: ['tonic', 'matcha'],
    ham: ['tonic', 'doyou', 'krice'], goat: ['tonic', 'doyou'], tuna: ['matcha', 'tonic', 'doyou'], masago: ['matcha', 'tonic'], jalapeno: ['limeblack', 'passion', 'tonic'],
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
    // Kept simple as in v2: a topping fades onto the bagel and fades off when removed.
    // (The bounce is saved for picking a drink or a house half.)
    if (!G) return Promise.resolve();
    return new Promise(res => {
      if (dir === 'in') G.fromTo(img, { opacity: 0 }, { opacity: 1, duration: .22, ease: 'power1.out', onComplete: res });
      else G.to(img, { opacity: 0, duration: .16, ease: 'power1.in', onComplete: res });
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
    return Promise.all(ids.map(id => removeLayer(id)));
  }

  function loadPreset(key) {
    setPreset(key);
    busy = busy.then(clearAll).then(async () => {
      for (const id of PRESETS[key].layers) {
        addLayer(id);
        await new Promise(r => setTimeout(r, G ? 60 : 0));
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
  // Two ways to pay, one cart:
  //  - Square checkout (checkout.js): AGIIT's live Square menu, pay on this page, order lands on the café's Square.
  //  - Cash App hand-off (fallback when checkout isn't set up or can't be reached): each item opens on Cash App.
  // key -> {name, detail, qty, sent} (+ base, variationId, modifierIds, unit for Square lines). Kept in localStorage.
  const SQ = window.AGIIT_SQ || { mode: 'off', onReady() {}, state: () => 'off' };
  const sqOn = () => SQ.mode === 'on';
  const cart = new Map();
  try { (JSON.parse(localStorage.getItem('agiit-order')) || []).forEach(([k, i]) => cart.set(k, i)); } catch (e) {}
  const save = () => { try { localStorage.setItem('agiit-order', JSON.stringify([...cart])); } catch (e) {} };
  const countEl = $('[data-count]');
  const cartEl = $('[data-cart]');
  const handoff = $('[data-handoff]');
  const sqBox = $('[data-sq]');
  const sqDone = $('[data-sq-done]');
  const progressEl = $('[data-progress]');
  const payBtn = $('[data-pay]');
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const money = c => '$' + (c / 100).toFixed(2);
  const caKey = k => (cart.get(k)?.base || k);
  let payView = null;
  let paySig = '';

  function addToCart(key, name, detail = '') {
    if (sqOn() || SQ.mode === 'loading') {
      if (SQ.mode === 'loading') { toast('One moment, loading the menu…'); return; }
      const st = SQ.state(key);
      if (st === 'sold') { toast(`${name} is sold out right now`); return; }
      if (st === 'ok') {
        SQ.choose(key).then(line => {
          if (!line) return;
          const it = cart.get(line.key) || { ...line, qty: 0 };
          it.qty++;
          cart.set(line.key, it);
          renderCart();
          toast(`${line.name} added`);
          if (G) G.fromTo('.cart-btn', { scale: .92 }, { scale: 1, duration: .5, ease: 'elastic.out(1,.4)' });
        });
        return;
      }
    }
    const it = cart.get(key) || { name, detail, qty: 0 };
    it.qty++; it.sent = false;
    cart.set(key, it);
    renderCart();
    toast(`${name} added`);
    if (G) G.fromTo('.cart-btn', { scale: .92 }, { scale: 1, duration: .5, ease: 'elastic.out(1,.4)' });
  }

  function renderCart() {
    if (sqOn()) return renderSquareCart();
    const items = [...cart.entries()];
    const n = items.reduce((s, [, i]) => s + i.qty, 0);
    const linked = items.filter(([k]) => CA_ITEM[caKey(k)]);
    const sent = linked.filter(([, i]) => i.sent).length;
    countEl.hidden = !n;
    countEl.textContent = n;
    $('[data-cart-empty]').hidden = !!n;
    handoff.hidden = !n;
    sqBox.hidden = sqDone.hidden = true;
    progressEl.textContent = !linked.length ? 'Nothing here is on Cash App yet. Order at the counter.'
      : sent === linked.length ? 'All set. Open your Cash App cart to pay.'
      : `${sent} of ${linked.length} added on Cash App`;
    payBtn.hidden = !linked.length;
    payBtn.classList.toggle('ready', !!linked.length && sent === linked.length);
    cartEl.innerHTML = items.map(([k, i], n) => `
      <li class="${i.sent ? 'sent' : ''}">
        <span class="step" aria-hidden="true">${i.sent ? '✓' : n + 1}</span>
        <span class="nm">${esc(i.name)}</span>
        ${qtyHtml(k, i)}
        ${i.detail ? `<span class="dt">${esc(i.detail)}${i.variationId ? ' (pick these on Cash App)' : ''}</span>` : ''}
        ${CA_ITEM[caKey(k)]
          ? `<a class="ca-add" href="${CA}/item/${CA_ITEM[caKey(k)]}" target="${CA_TAB}" data-send="${esc(k)}">
               <span>${i.sent ? 'Added on Cash App' : 'Add on Cash App'}</span>${i.qty > 1 ? `<small>Set quantity to ${i.qty}</small>` : ''}
             </a>`
          : `<span class="ca-counter">${counterNote(k)}</span>`}
      </li>`).join('');
    save();
  }
  const qtyHtml = (k, i) => `<span class="qty">
          <button type="button" data-dec="${esc(k)}" aria-label="One fewer ${esc(i.name)}">−</button>
          <output aria-label="Quantity">${i.qty}</output>
          <button type="button" data-inc="${esc(k)}" aria-label="One more ${esc(i.name)}">+</button>
        </span>`;
  const counterNote = k => k.startsWith('build:') ? 'Custom halves are made at the counter. Show this list when you order.' : 'Not on AGIIT’s online menu. Order this one at the counter.';

  // Square mode: prices on every line, sold-out lines flagged, then pickup details and payment.
  function renderSquareCart() {
    const items = [...cart.entries()];
    const n = items.reduce((s, [, i]) => s + i.qty, 0);
    countEl.hidden = !n;
    countEl.textContent = n;
    $('[data-cart-empty]').hidden = !!n;
    handoff.hidden = true;
    if (n) sqDone.hidden = true;
    const payable = [], problems = [];
    cartEl.innerHTML = items.map(([k, i]) => {
      let note = '';
      if (!i.variationId) {
        // Saved before online checkout, or not on the Square menu: re-pick options or order at the counter.
        const st = SQ.state(caKey(k));
        note = st === 'ok' ? `<button type="button" class="sq-repick" data-repick="${esc(k)}">Choose options to pay online</button>`
          : st === 'sold' ? '<span class="ca-counter sold">Sold out right now. Remove it to pay.</span>'
          : `<span class="ca-counter">${counterNote(k)}</span>`;
        if (st === 'ok' || st === 'sold') problems.push(k);
      } else {
        const st = SQ.lineState(i);
        if (st === 'ok') payable.push(i);
        else { problems.push(k); note = `<span class="ca-counter sold">${st === 'sold' ? 'Sold out right now. Remove it to pay.' : 'No longer on the menu. Remove it to pay.'}</span>`; }
      }
      return `<li class="sq-line${note.includes('sold') ? ' is-sold' : ''}">
        <span class="nm">${esc(i.name)}</span>
        ${qtyHtml(k, i)}
        ${i.detail ? `<span class="dt">${esc(i.detail)}</span>` : ''}
        ${i.unit ? `<span class="pr">${money(i.unit * i.qty)}</span>` : ''}
        ${note}
      </li>`;
    }).join('');
    save();
    const sig = JSON.stringify(payable.map(l => [l.variationId, l.modifierIds, l.qty])) + problems.join();
    if (sig === paySig && payView) return;
    paySig = sig;
    payView?.destroy();
    payView = null;
    sqBox.hidden = !n;
    if (!n) return;
    if (!SQ.open) { sqBox.innerHTML = `<p class="sq-note">AGIIT is closed right now, so online orders are paused. ${esc(SQ.hoursNote)}</p>`; return; }
    if (problems.length) { sqBox.innerHTML = '<p class="sq-note">Fix the items marked above to pay online.</p>'; return; }
    if (!payable.length) { sqBox.innerHTML = '<p class="sq-note">Nothing here can be paid online. Order at the counter.</p>'; return; }
    sqBox.innerHTML = '';
    if (SQ.test) sqBox.insertAdjacentHTML('beforeend', '<p class="sq-test">Test mode · no real charges</p>');
    const holder = document.createElement('div');
    sqBox.appendChild(holder);
    payView = SQ.checkout(holder, payable, {
      onPaid: showPaid,
      onCartProblem: msg => { toast(msg); SQ.reload().then(() => { markMenu(); paySig = ''; renderCart(); }); },
    });
  }

  function showPaid(r) {
    // Keep counter-only items (custom halves) so they can still be shown at the counter.
    const paidItems = [...cart.values()].filter(l => l.variationId).map(l => `${l.qty > 1 ? l.qty + '× ' : ''}${l.name}${l.detail ? ` · ${l.detail.replace(/ · /g, ', ')}` : ''}`);
    [...cart.keys()].forEach(k => { if (cart.get(k).variationId) cart.delete(k); });
    paySig = ''; payView = null;
    renderCart();
    sqBox.hidden = true;
    sqDone.hidden = false;
    $('[data-done-ticket]', sqDone).textContent = '#' + r.ticket;
    $('[data-done-name]', sqDone).textContent = r.person.name;
    $('[data-done-total]', sqDone).textContent = money(r.total);
    // Lets this buyer review this exact order on the board later (reviews.js).
    if (r.reviewToken) {
      try { localStorage.setItem('agiit-review', JSON.stringify({ orderId: r.orderId, token: r.reviewToken, ticket: r.ticket, name: r.person.name, items: paidItems, at: Date.now() })); } catch {}
      window.dispatchEvent(new Event('agiit-reviewable'));
    }
    $('[data-done-review]', sqDone).hidden = !r.reviewToken;
    const rc = $('[data-done-receipt]', sqDone);
    rc.hidden = !r.receiptUrl;
    if (r.receiptUrl) rc.href = r.receiptUrl;
    $('[data-cart-empty]').hidden = true;
    $('h3', sqDone).focus();
  }

  cartEl.addEventListener('click', e => {
    const send = e.target.closest('[data-send]')?.dataset.send;
    if (send) { cart.get(send).sent = true; setTimeout(renderCart, 0); return; } // let the link open first
    const re = e.target.closest('[data-repick]')?.dataset.repick;
    if (re) {
      const old = cart.get(re);
      SQ.choose(caKey(re)).then(line => {
        if (!line) return;
        cart.delete(re);
        const it = cart.get(line.key) || { ...line, qty: 0 };
        it.qty += old.qty;
        cart.set(line.key, it);
        renderCart();
      });
      return;
    }
    const inc = e.target.closest('[data-inc]')?.dataset.inc;
    const dec = e.target.closest('[data-dec]')?.dataset.dec;
    const k = inc || dec;
    if (!k) return;
    const it = cart.get(k);
    it.qty += inc ? 1 : -1;
    it.sent = false; // quantity changed, so it needs another visit
    if (it.qty <= 0) cart.delete(k);
    renderCart();
  });
  $('[data-clear-order]').addEventListener('click', () => { cart.clear(); renderCart(); $('[data-close]', drawer).focus(); });
  $('[data-done-close]').addEventListener('click', () => closeDrawer());
  renderCart();

  // Once the live menu is in: link site items to Square, show live prices and what's sold out.
  const SQ_NAME = { ...MENU, btb: 'B.T.B. (Basil Tomato Bagel)', ham: 'Ham Bagel', persimmon: 'Sweet Persimmon Bagel', tuna: 'Jalapino Egg Tuna Bagel', eggtuna: 'Egg Tuna Bagel', caprese: 'Caprese Bagel', passion: 'Pashionfruit Green Tea' };
  const caId = t => { try { return (atob(t.slice(5).replace(/-/g, '+').replace(/_/g, '/')).match(/[A-Z0-9]{24}/) || [])[0]; } catch (e) { return null; } };
  SQ.onReady(async () => {
    if (!sqOn()) { renderCart(); return; }
    await SQ.link(Object.fromEntries(Object.keys(MENU).map(k => [k, { id: CA_ITEM[k] && caId(CA_ITEM[k]), name: SQ_NAME[k] }])));
    $('.concept-bar').textContent = SQ.test
      ? 'Unofficial concept by Lumera Creative · Not AGIIT’s website · Square checkout preview · Test mode, no real charges'
      : 'Unofficial concept by Lumera Creative · Not AGIIT’s website · Orders are paid here and go to AGIIT’s Square';
    const curb = $$('.curb').find(p => p.textContent.startsWith('Order ahead'));
    if (curb) curb.innerHTML = '<strong>Order ahead:</strong> pay here and your order goes straight to AGIIT’s counter. Pick it up at 3956 W 6th St.';
    markMenu();
    renderCart();
    if (SQ.pendingPayment() && cart.size) openDrawer(); // back from approving in the Cash App app
  });
  function markMenu() {
    $$('[data-order]').forEach(b => {
      const sold = SQ.state(b.dataset.order) === 'sold';
      b.dataset.label ??= b.textContent;
      b.disabled = sold;
      b.textContent = sold ? 'Sold out' : b.dataset.label;
    });
    shelfCups.forEach(c => {
      const k = c.dataset.sip;
      const st = SQ.state(k);
      c.classList.toggle('sold', st === 'sold');
      const p = SQ.priceLabel(k);
      if (p) $('b', c).textContent = p;
    });
    syncSipAdd();
    $('.sip-fine').firstChild.textContent = 'Prices and sold-out items are live from AGIIT’s Square menu; a + means extras cost more. ';
  }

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
    const can = d => SQ.state(d) !== 'sold';
    const top = Object.keys(score).filter(can).sort((a, b) => score[b] - score[a]).slice(0, 3);
    while (top.length < 3) { const d = ['doyou', 'matcha', 'krice', 'latte', 'americano', 'housecoffee'].find(x => !top.includes(x) && can(x)); if (!d) break; top.push(d); }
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
    pecan:     { word: 'Arugula',   color: '#e3ecd2' },
    tuna:      { word: 'Tuna',      color: '#f6d5c6' },
    carrot:    { word: 'Râpée',     color: '#f9ddb5' },
    caprese:   { word: 'Caprese',   color: '#f3d6cc' },
    eggtuna:   { word: 'Egg Tuna',  color: '#f7e3c6' },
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
      img.style.zIndex = PRESETS[key].stack ? 10 + k : CAT_Z[ING[id].cat] + k; // stack: keep the listed order (greens under the slices)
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
      // same entrance as the drink cup: slide in from the side it came from and settle with a small bounce
      G.fromTo(set, { x: 60 * dir, y: 24, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: .6, ease: 'back.out(1.5)', clearProps: 'transform' });
      G.fromTo('[data-board-word]', { opacity: 0 }, { opacity: 1, duration: .4, ease: 'power3.out' });
      G.fromTo($$('.dish-photo, h3, p, .dish-actions', dishes[i]), { opacity: 0 }, { opacity: 1, duration: .3, ease: 'power1.out' });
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
    $$('img[loading="lazy"]').forEach((im, n) => setTimeout(() => { im.loading = 'eager'; }, n * 80));
  }), { once: true });

  /* ------------------------------------------------------------ drinks */
  const sip = $('.sip');
  const sipCup = $('[data-sip-cup]');
  let sipKey = 'doyou';
  const shelfCups = $$('.sip-shelf .cup');
  function showDrink(k) {
    if (k === sipKey) return;
    const prev = shelfCups.findIndex(c => c.dataset.sip === sipKey);
    const next = shelfCups.findIndex(c => c.dataset.sip === k);
    const dir = next > prev ? 1 : -1;
    sipKey = k;
    const d = DRINKS[k];
    shelfCups.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.sip === k)));
    sip.style.setProperty('--dc', d.color);
    const swap = () => {
      sipCup.src = `img/drink/${k}.webp`;
      sipCup.alt = (d.hot ? 'Hot ' : 'Iced ') + MENU[k];
      $('[data-sip-word]').textContent = d.word;
      $('[data-sip-name]').innerHTML = MENU[k] + (d.tag ? ` <small>${d.tag}</small>` : '');
      $('[data-sip-price]').textContent = d.price;
      $('[data-sip-desc]').textContent = d.desc;
      $('[data-sip-pair]').textContent = 'the ' + PRESETS[d.pair].name;
      syncSipAdd();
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
  function syncSipAdd() {
    const b = $('[data-sip-add]');
    const sold = SQ.state(sipKey) === 'sold';
    b.disabled = sold;
    b.textContent = sold ? 'Sold out right now' : 'Add to order';
    const p = SQ.priceLabel?.(sipKey);
    $('[data-sip-price]').textContent = p || DRINKS[sipKey].price;
  }
  const warmed = new Set();
  const warm = k => { if (warmed.has(k)) return; warmed.add(k); const im = new Image(); im.src = `img/drink/${k}.webp`; };
  shelfCups.forEach(c => {
    c.addEventListener('click', () => showDrink(c.dataset.sip));
    c.addEventListener('pointerenter', () => warm(c.dataset.sip));
    c.addEventListener('focus', () => warm(c.dataset.sip));
  });
  // Type chips slide the shelf to that group instead of jumping the page.
  const shelf = $('[data-sip-shelf]');
  const jumps = $$('[data-sip-jump]');
  const groupX = g => $('#sip-' + g).offsetLeft - shelf.firstElementChild.offsetLeft;
  jumps.forEach(j => j.addEventListener('click', e => {
    e.preventDefault();
    shelf.scrollTo({ left: groupX(j.dataset.sipJump), behavior: reduce ? 'auto' : 'smooth' });
  }));
  const markJump = () => {
    const x = shelf.scrollLeft + 40;
    let on = jumps[0];
    jumps.forEach(j => { if (groupX(j.dataset.sipJump) <= x) on = j; });
    if (shelf.scrollLeft + shelf.clientWidth >= shelf.scrollWidth - 4) on = jumps[jumps.length - 1];
    jumps.forEach(j => j.toggleAttribute('aria-current', j === on));
  };
  shelf.addEventListener('scroll', markJump, { passive: true });
  markJump();
  $('[data-sip-add]').addEventListener('click', () => addToCart(sipKey, MENU[sipKey]));
  $('[data-sip-pair]').addEventListener('click', () => {
    const top = $('#counter').getBoundingClientRect().top + scrollY - $('.bar').offsetHeight;
    if (window.__lenis) window.__lenis.scrollTo(top, { duration: 1.2 }); else scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    setTimeout(() => loadPreset(DRINKS[sipKey].pair), reduce ? 0 : 900);
  });

  /* ------------------------------------------------------------ drawer */
  const drawer = $('[data-drawer]');
  const scrim = $('[data-scrim]');
  let lastFocus = null;

  function openDrawer() {
    lastFocus = document.activeElement;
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

  // Lenis is kept only for animated jumps (nav links, Make it your own) and locking scroll under the drawer.
  // Wheel, trackpad and touch use the browser's native scrolling, which stays smooth even when the main thread is busy.
  if (window.Lenis && ST) {
    const lenis = new window.Lenis({ smoothWheel: false, syncTouch: false });
    window.__lenis = lenis;
    lenis.on('scroll', ST.update);
    // While the page is moving, skip hover hit-testing under the pointer (it cost up to 8ms a frame)
    const root = document.documentElement; let stillT;
    addEventListener('scroll', () => { if (!root.classList.contains('is-scrolling')) root.classList.add('is-scrolling'); clearTimeout(stillT); stillT = setTimeout(() => root.classList.remove('is-scrolling'), 140); }, { passive: true });
    G.ticker.add(t => lenis.raf(t * 1000));
    G.ticker.lagSmoothing(0);
    $$('a[href^="#"]:not([data-sip-jump])').forEach(a => a.addEventListener('click', e => {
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

  $$('.split').forEach(el => {
    G.from($$('.w>span', el), { yPercent: 110, duration: .8, stagger: .07, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%', once: true } });
  });
  G.from('.sip-shelf .cup', { y: 50, opacity: 0, duration: .6, stagger: { amount: .7 }, ease: 'back.out(1.6)', scrollTrigger: { trigger: '.sip-shelf', start: 'top 95%', once: true } });
  G.from(sipCup, { y: 80, rotation: -6, opacity: 0, duration: .9, ease: 'back.out(1.4)', scrollTrigger: { trigger: '.sip-stage', start: 'top 75%', once: true } });
  G.from('.quote', { y: 40, opacity: 0, duration: .7, stagger: .08, ease: 'power3.out', scrollTrigger: { trigger: '.said-grid', start: 'top 85%', once: true } });
  addEventListener('load', () => ST.refresh());
  document.fonts?.ready.then(() => ST.refresh());
})();
