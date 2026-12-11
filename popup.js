/* Grand opening welcome pop-up. Opens every time the site loads (so it's always there to show the client).
   ?nopop hides it; ?capture (screenshots) and ?build= links skip it. */
(() => {
  const p = new URLSearchParams(location.search);
  if (p.has('nopop') || p.has('capture') || p.has('build')) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const wrap = document.createElement('div');
  wrap.className = 'welcome';
  wrap.hidden = true;
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.setAttribute('aria-labelledby', 'welcome-title');
  wrap.innerHTML = `
    <div class="welcome-card">
      <button type="button" class="welcome-close" aria-label="Close">×</button>
      <div class="welcome-bagel" aria-hidden="true">
        <img src="img/cut/bagel.webp" alt=""><img src="img/cut/creamcheese.webp" alt=""><img src="img/cut/persimmon.webp" alt=""><img src="img/cut/walnut.webp" alt=""><img src="img/cut/honey.webp" alt="">
      </div>
      <span class="welcome-tag">Grand opening</span>
      <h2 id="welcome-title">Buy one bagel,<br><em>get one free.</em></h2>
      <p class="welcome-msg">Thank you for showing up for us. We can't wait to meet you at the counter.</p>
      <p class="welcome-sign">— AGIIT.</p>
      <p class="welcome-when">Sat 12.12 · 8am · first 50 guests</p>
      <button type="button" class="btn ink welcome-ok">See you Saturday</button>
      <p class="welcome-fine">Free bagel must be the same price or less. Unofficial concept by Lumera Creative.</p>
    </div>`;
  document.body.append(wrap);

  const card = wrap.querySelector('.welcome-card');
  let last;
  function close() {
    const done = () => { wrap.hidden = true; document.documentElement.style.overflow = ''; window.__lenis?.start(); last?.focus?.(); };
    if (window.gsap && !reduce) window.gsap.to(card, { y: 20, opacity: 0, duration: .25, ease: 'power2.in', onComplete: done });
    else done();
  }
  function open() {
    // Don't interrupt an order: skip if the order drawer is open or someone is mid-way through the Cash App steps.
    let mid = false; try { mid = (JSON.parse(localStorage.getItem('agiit-order')) || []).length > 0; } catch (e) {}
    if (mid || document.querySelector('[data-drawer]:not([hidden])')) return;
    last = document.activeElement;
    wrap.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    window.__lenis?.stop();
    const G = window.gsap;
    if (G && !reduce) {
      G.timeline()
        .from(wrap, { opacity: 0, duration: .3 })
        .from(card, { y: 40, scale: .94, opacity: 0, duration: .55, ease: 'back.out(1.5)' }, 0)
        .from(wrap.querySelector('.welcome-bagel'), { y: -30, rotation: -25, scale: .7, duration: .7, ease: 'back.out(2)' }, .15);
    }
    wrap.querySelector('.welcome-ok').focus({ focusVisible: false });
  }

  wrap.querySelector('.welcome-close').addEventListener('click', close);
  wrap.querySelector('.welcome-ok').addEventListener('click', close);
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  wrap.addEventListener('keydown', e => {
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') {   // keep focus inside: two buttons
      const [a, b] = wrap.querySelectorAll('button');
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
      else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
    }
  });

  addEventListener('DOMContentLoaded', () => setTimeout(open, reduce ? 0 : 1200));
})();
