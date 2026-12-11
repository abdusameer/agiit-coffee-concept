/* AGIIT. review board — "On the rail".
   Reviews hang as pickup tickets on a steel rail, newest first, each showing what was ordered.
   Past months stack into piles below; tap one to spread it on the rail. Item chips filter the rail.

   Sources: the soft-opening Google excerpts already in the page (.said-grid, kept as the no-JS
   fallback), plus anything the owner approved through the checkout Worker (GET /reviews).
   Someone who paid online gets a "rate your order" ticket; their review goes to the owner first.
   In the Square demo (?pay=square) the owner's approval screen is shown under the rail. */
(() => {
  const SQ = window.AGIIT_SQ;
  const section = document.querySelector('#said');
  const grid = section?.querySelector('.said-grid');
  const block = section?.querySelector('[data-rail-block]');
  if (!section || !grid || !block) return;

  const $ = (s, r = document) => r.querySelector(s);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>';
  const stars = n => `<span class="tk-stars" role="img" aria-label="${n} out of 5 stars">${Array.from({ length: 5 }, (_, i) => `<i class="${i < n ? 'on' : ''}">${STAR}</i>`).join('')}</span>`;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const monthName = k => { const [y, m] = k.split('-'); return `${FULL[m - 1]} ${y}`; };
  const KEY = 'agiit-review';
  let googleUrl = 'https://search.google.com/local/writereview?placeid=ChIJiRs1KAC5woARAr3-5xZjdag';

  // ---- the soft-opening excerpts already on the page
  const seed = [...grid.querySelectorAll('.quote')].map((q, i) => {
    const when = q.querySelector('.quote-who span')?.textContent || '';
    const m = when.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w* (\d{4})/);
    const month = m ? `${m[2]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}` : '2026-12';
    const label = q.querySelector('.quote-item > span:last-child')?.textContent.trim() || '';
    return {
      id: 'seed' + i, source: 'google', seeded: true, stars: 5,
      name: q.querySelector('.quote-who strong')?.textContent.trim() || '',
      text: q.querySelector('blockquote')?.textContent.trim().replace(/^“|”$/g, '') || '',
      items: label ? [label] : [], art: q.querySelector('.rmini')?.outerHTML || '',
      order: q.querySelector('[data-order]')?.dataset.order || '',
      month, at: month + '-01',
    };
  });

  let live = [];
  let filter = { item: '', month: '' };
  let fresh = new Set();

  const all = () => {
    // A Google review approved through the Worker replaces the same person's excerpt.
    const liveGoogle = new Set(live.filter(r => r.source === 'google').map(r => r.name));
    const list = [...live.map(r => ({ ...r, month: monthKey(new Date(r.at)) })), ...seed.filter(s => !liveGoogle.has(s.name))];
    return list.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  };
  const baseItem = s => s.replace(/^\d+× /, '').replace(/ · .*$/, '').replace(/ half$/i, '').trim();

  // ---- build the frame once
  block.innerHTML = `
    <div class="rail-top">
      <div><h3 class="rail-title">On the rail</h3><p class="rail-sub">Every ticket is a real review, pinned to what was ordered.</p></div>
      <a class="btn line" data-google href="${googleUrl}" target="_blank" rel="noopener">Review AGIIT on Google</a>
    </div>
    <div class="rail-chips" role="group" aria-label="Show reviews about" data-chips></div>
    <div class="rail" data-lenis-prevent>
      <ol class="rail-tickets" data-tickets aria-live="polite"></ol>
    </div>
    <div class="piles-wrap">
      <h4 class="piles-title">Past tickets</h4>
      <div class="piles" data-piles></div>
    </div>
    <div class="owner-demo" data-owner hidden>
      <p class="owner-kicker">Demo · what the owner gets on their phone</p>
      <iframe title="Owner approval screen (demo)" data-owner-frame></iframe>
    </div>
    <p class="rail-rule">New reviews go to AGIIT before they’re pinned up. They only hold back spam, abuse, personal info or posts that aren’t about AGIIT, never a review for its rating.</p>`;
  grid.hidden = true;
  block.hidden = false;
  const tickets = $('[data-tickets]', block);
  const chips = $('[data-chips]', block);
  const piles = $('[data-piles]', block);

  // ---- tickets
  const ticketHtml = (r, n) => {
    const d = r.seeded ? null : new Date(r.at);
    const head = r.source === 'site'
      ? `<span>Order #${esc(r.ticket || '')}</span><span>${MONTHS[d.getMonth()]} ${d.getDate()}</span>`
      : `<span>Google review</span><span>${r.seeded ? esc(monthName(r.month).replace(/^(\w{3})\w*/, '$1')) : `${MONTHS[d.getMonth()]} ${d.getDate()}`}</span>`;
    const items = r.items.length
      ? `<ul class="tk-items">${r.items.map(i => `<li>${r.art && r.items.length === 1 ? r.art : ''}<span>${esc(i)}</span></li>`).join('')}</ul>`
      : '';
    const tilt = ((n * 37) % 7 - 3) * 0.45;
    return `<li class="tk${fresh.has(r.id) ? ' tk-new' : ''}${r.source === 'site' ? ' tk-site' : ''}" style="--tilt:${tilt}deg">
      <span class="tk-clip" aria-hidden="true"></span>
      <div class="tk-head">${head}</div>
      ${items}
      ${stars(r.stars)}
      <blockquote class="tk-text"><p>${esc(r.text)}</p></blockquote>
      <div class="tk-foot"><p class="tk-who">${esc(r.name)}</p>${r.order ? `<button class="quote-add" type="button" data-order="${esc(r.order)}" aria-label="Add ${esc(r.items[0] || 'this')} to order">Add</button>` : ''}${r.url ? `<a class="tk-src" href="${esc(r.url)}" target="_blank" rel="noopener">On Google</a>` : ''}</div>
    </li>`;
  };

  // ---- "rate your order" ticket for someone who paid online
  const mine = () => { try { const m = JSON.parse(localStorage.getItem(KEY) || 'null'); return m && Date.now() - m.at < 45 * 864e5 ? m : null; } catch { return null; } };
  const youHtml = m => {
    if (m.done) return `<li class="tk tk-you tk-sent">
      <span class="tk-clip" aria-hidden="true"></span>
      <div class="tk-head"><span>Order #${esc(m.ticket)}</span><span>Sent</span></div>
      <p class="tk-big">Thanks${m.name ? ', ' + esc(m.name.split(' ')[0]) : ''}. AGIIT will pin it up after a quick check.</p>
      <a class="btn ink full" href="${googleUrl}" target="_blank" rel="noopener">Post it on Google too</a>
      <button class="linkish" type="button" data-you-close>Hide this</button>
    </li>`;
    return `<li class="tk tk-you">
      <span class="tk-clip" aria-hidden="true"></span>
      <div class="tk-head"><span>Your order #${esc(m.ticket)}</span><span>How was it?</span></div>
      ${m.items?.length ? `<ul class="tk-items">${m.items.map(i => `<li><span>${esc(i)}</span></li>`).join('')}</ul>` : ''}
      <form data-you novalidate>
        <fieldset class="you-stars"><legend class="sr">Your rating</legend>
          ${[5, 4, 3, 2, 1].map(n => /* DOM high→low; row-reverse shows 1→5, so ~ selectors light the stars to the left */ `<label><input type="radio" name="stars" value="${n}" required><span aria-hidden="true">${STAR}</span><span class="sr">${n} star${n > 1 ? 's' : ''}</span></label>`).join('')}
        </fieldset>
        <label class="field">What did you think?<textarea name="text" rows="3" maxlength="600" required></textarea></label>
        <label class="field">Name on the ticket<input name="name" autocomplete="given-name" maxlength="40" value="${esc(m.name || '')}"></label>
        <p class="sq-err" data-you-err hidden></p>
        <button class="btn ink full" type="submit">Pin it up</button>
        <p class="fine">Shown as first name and last initial. AGIIT checks new reviews for spam before they go up.</p>
      </form>
    </li>`;
  };

  function render() {
    const list = all();
    const shown = list.filter(r => (!filter.month || r.month === filter.month) && (!filter.item || r.items.some(i => baseItem(i) === filter.item)));
    const m = SQ?.api ? mine() : null;
    tickets.innerHTML = (m && !m.hidden && !filter.item && !filter.month ? youHtml(m) : '') + (shown.length ? shown.map(ticketHtml).join('') : `<li class="tk tk-empty"><p>No tickets for that yet.</p></li>`);
    fresh = new Set();

    // chips: items that show up in more than one review, or anything on a site order
    const count = new Map();
    list.forEach(r => new Set(r.items.map(baseItem)).forEach(i => count.set(i, (count.get(i) || 0) + 1)));
    const names = [...count.keys()].sort((a, b) => count.get(b) - count.get(a)).slice(0, 8);
    chips.innerHTML = [['', 'Everything'], ...names.map(n => [n, n])].map(([v, l]) => `<button type="button" class="rchip" data-chip="${esc(v)}" aria-pressed="${filter.item === v}">${esc(l)}</button>`).join('');

    // piles: one per month, newest first
    const months = [...new Set(list.map(r => r.month))].sort().reverse();
    piles.innerHTML = months.map(k => {
      const n = list.filter(r => r.month === k).length;
      return `<button type="button" class="pile" data-pile="${k}" aria-pressed="${filter.month === k}"><span class="pile-stack" aria-hidden="true"><i></i><i></i><i></i></span><span class="pile-name">${monthName(k)}</span><span class="pile-n">${n} ticket${n === 1 ? '' : 's'}</span></button>`;
    }).join('') + (filter.month ? `<button type="button" class="linkish" data-pile="">Back to newest</button>` : '');
    if (!reduce) requestAnimationFrame(() => tickets.querySelectorAll('.tk-new').forEach(el => el.addEventListener('animationend', () => el.classList.remove('tk-new'), { once: true })));
  }

  block.addEventListener('click', e => {
    const c = e.target.closest('[data-chip]');
    if (c) { filter.item = c.dataset.chip; render(); tickets.parentElement.scrollTo({ left: 0, behavior: reduce ? 'auto' : 'smooth' }); return; }
    const p = e.target.closest('[data-pile]');
    if (p) { filter.month = filter.month === p.dataset.pile ? '' : p.dataset.pile; render(); tickets.parentElement.scrollTo({ left: 0, behavior: reduce ? 'auto' : 'smooth' }); return; }
    if (e.target.closest('[data-you-close]')) { const m = mine(); if (m) { m.hidden = true; localStorage.setItem(KEY, JSON.stringify(m)); } render(); }
  });

  block.addEventListener('submit', async e => {
    const f = e.target.closest('[data-you]');
    if (!f) return;
    e.preventDefault();
    const m = mine();
    const err = $('[data-you-err]', f);
    const show = t => { err.textContent = t; err.hidden = !t; };
    const fd = new FormData(f);
    if (!fd.get('stars')) return show('Tap a star rating.');
    if (String(fd.get('text')).trim().length < 2) return show('Write a few words about it.');
    const btn = $('button[type=submit]', f);
    btn.disabled = true; btn.textContent = 'Sending…'; show('');
    try {
      const r = await SQ.api('/reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ orderId: m.orderId, token: m.token, stars: Number(fd.get('stars')), text: fd.get('text'), name: fd.get('name') }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok && data.code !== 'DONE') throw new Error(data.error || 'That didn’t send. Try again in a moment.');
      m.done = true; localStorage.setItem(KEY, JSON.stringify(m));
      render();
      if (SQ.demo) showOwnerDemo();
    } catch (x) {
      show(x.message); btn.disabled = false; btn.textContent = 'Pin it up';
    }
  });

  // ---- demo only: the owner's approval page, driven by the same Worker code
  async function showOwnerDemo() {
    const { latestOwnerPath } = await SQ.demoModule();
    const path = await latestOwnerPath();
    if (!path) return;
    const box = $('[data-owner]', block);
    const frame = $('[data-owner-frame]', block);
    const load = html => {
      frame.srcdoc = html;
      frame.onload = () => {
        const doc = frame.contentDocument;
        const fit = () => { frame.style.height = (doc.querySelector('main')?.offsetHeight || 400) + 72 + 'px'; };
        fit();
        doc.addEventListener('toggle', fit, true);
        doc.querySelector('form')?.addEventListener('submit', async ev => {
          ev.preventDefault();
          const fd = new FormData(ev.target);
          if (ev.submitter?.name) fd.set(ev.submitter.name, ev.submitter.value);
          const res = await SQ.api('/reviews/check', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fd).toString() });
          load(await res.text());
          if (fd.get('action') === 'approve' && res.ok) await refresh(true);
        });
      };
    };
    load(await (await SQ.api(path)).text());
    box.hidden = false;
    box.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
  }

  // ---- approved reviews from the Worker
  async function refresh(markNew) {
    if (!SQ?.api) return;
    try {
      const r = await SQ.api('/reviews', { headers: { accept: 'application/json' } });
      if (!r.ok) return;
      const data = await r.json();
      if (data.google) { googleUrl = data.google; $('[data-google]', block).href = googleUrl; }
      const before = new Set(live.map(x => x.id));
      live = (data.reviews || []).filter(x => x && x.text);
      if (markNew) live.forEach(x => { if (!before.has(x.id)) fresh.add(x.id); });
      render();
      if (markNew && fresh.size) tickets.parentElement.scrollTo({ left: 0, behavior: reduce ? 'auto' : 'smooth' });
    } catch {}
  }

  // the "rate this order" link on the order-done panel
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-done-review]')) return;
    e.preventDefault();
    document.querySelector('[data-done-close]')?.click();
    render();
    setTimeout(() => block.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }), 50);
  });
  window.addEventListener('agiit-reviewable', render);

  render();
  if (SQ) SQ.onReady(() => refresh(false));
})();
