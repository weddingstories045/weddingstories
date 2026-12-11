// One script for Home, Stories, About and Enquire pages (chosen by <body data-page="...">)
(async function () {
  let data;
  try { data = await loadSite(); } catch (e) { document.body.innerHTML = '<p style="padding:40px">Could not load site data.</p>'; return; }
  const s = data.settings, stories = shown(data), page = document.body.dataset.page;
  applyChrome(s, page);
  const link = (st) => `story.html?s=${encodeURIComponent(st.slug)}`;
  const CH_L = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4l-8 8 8 8"/></svg>';
  const CH_R = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4l8 8-8 8"/></svg>';
  const arrows = `<button class="arr l" aria-label="Previous">${CH_L}</button><button class="arr r" aria-label="Next">${CH_R}</button>`;

  /* ---------------- HOME ---------------- */
  if (page === 'home') {
    document.title = `${s.siteName} | ${s.tagline}`;
    $('#heroTitle').textContent = `"${s.heroTitle.replace(/[".]+$/, '')}"`;
    $('#heroText').textContent = s.heroText; $('#heroQuote').textContent = s.heroQuote;
    $('#storiesHeading').textContent = s.storiesHeading; $('#storiesSub').textContent = s.storiesSubtitle || '';
    if (!s.storiesSubtitle) $('#storiesSub').remove();

    // 1) big auto-sliding hero: story covers first, then more photos
    const slides = [];
    stories.forEach((st) => { const c = coverOf(st); slides.push({ src: st.banner || c.full, href: link(st), alt: st.title }); });
    stories.forEach((st) => st.images.slice(1, 3).forEach((im) => slides.push({ src: im.full, href: link(st), alt: st.title })));
    const hero = $('#hero'), list = slides.slice(0, 8);
    if (!list.length) { hero.classList.add('empty'); hero.textContent = 'Add your first story in admin.html'; }
    else {
      hero.innerHTML = list.map((x, i) => `<a class="slide ${i ? '' : 'on'}" href="${x.href}"><img src="${x.src}" alt="${esc(x.alt)}" ${i ? 'loading="lazy"' : ''}></a>`).join('') + (list.length > 1 ? arrows : '');
      if (list.length > 1) {
        const els = [...hero.querySelectorAll('.slide')]; let i = 0, timer;
        const go = (n) => { els[i].classList.remove('on'); i = (n + els.length) % els.length; els[i].classList.add('on'); };
        const auto = () => { clearInterval(timer); timer = setInterval(() => go(i + 1), 4500); };
        $('.arr.l', hero).onclick = () => { go(i - 1); auto(); }; $('.arr.r', hero).onclick = () => { go(i + 1); auto(); };
        let sx = 0; hero.addEventListener('touchstart', (e) => (sx = e.touches[0].clientX), { passive: true });
        hero.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) { go(i + (dx < 0 ? 1 : -1)); auto(); } });
        auto();
      }
    }

    // 2) photo mosaic with arrows (pages of tiles)
    const tiles = []; stories.forEach((st) => st.images.forEach((im) => tiles.push({ src: im.thumb, href: link(st), alt: st.title })));
    const mo = $('#mosaic');
    if (tiles.length >= 8) {
      mo.hidden = false; let pg = 0;
      const draw = () => {
        const c = innerWidth < 700 ? 4 : 7, per = c * 3, pages = Math.ceil(tiles.length / per);
        pg = ((pg % pages) + pages) % pages;
        let part = tiles.slice(pg * per, pg * per + per); if (part.length < per) part = part.concat(tiles.slice(0, per - part.length));
        mo.innerHTML = `<div class="grid" style="--c:${c}">${part.map((t) => `<a href="${t.href}"><img src="${t.src}" alt="${esc(t.alt)}" loading="lazy"></a>`).join('')}</div>${pages > 1 ? arrows : ''}`;
        const l = $('.arr.l', mo), r = $('.arr.r', mo); if (l) { l.onclick = () => { pg--; draw(); }; r.onclick = () => { pg++; draw(); }; }
      };
      draw(); let lastC = innerWidth < 700; addEventListener('resize', () => { const n = innerWidth < 700; if (n !== lastC) { lastC = n; draw(); } });
    }

    // 3) Real Love Stories carousel with arrows + auto-slide
    const car = $('#car');
    if (!stories.length) { car.innerHTML = '<p class="none">Stories coming soon.</p>'; $('#allLink').remove(); }
    else {
      car.innerHTML = `<div class="track">${stories.map((st) => `<a class="item" href="${link(st)}"><div class="ph"><img src="${coverOf(st).thumb}" alt="${esc(st.title)}" loading="lazy"></div><div class="cap">${esc(st.title)}${st.location ? ` <i>// ${esc(st.location)} //</i>` : ''}</div></a>`).join('')}</div>${stories.length > 2 ? arrows : ''}`;
      const tr = $('.track', car);
      const step = () => (tr.querySelector('.item').getBoundingClientRect().width + 16) * (innerWidth < 700 ? 2 : 3);
      const next = (dir) => { const max = tr.scrollWidth - tr.clientWidth; if (dir > 0 && tr.scrollLeft >= max - 4) tr.scrollTo({ left: 0 }); else if (dir < 0 && tr.scrollLeft <= 4) tr.scrollTo({ left: max }); else tr.scrollBy({ left: dir * step() }); };
      if (stories.length > 2) {
        $('.arr.l', car).onclick = () => { next(-1); restart(); }; $('.arr.r', car).onclick = () => { next(1); restart(); };
        let timer; const restart = () => { clearInterval(timer); timer = setInterval(() => next(1), 5000); }; restart();
        car.addEventListener('touchstart', () => clearInterval(timer), { passive: true });
      }
    }
  }

  /* ---------------- STORIES ---------------- */
  if (page === 'stories') {
    document.title = `Stories | ${s.siteName}`;
    const box = $('#entries');
    box.innerHTML = stories.length ? stories.map((st, n) => `
      <article class="entry">
        <a class="banner" href="${link(st)}"><img src="${st.banner || coverOf(st).full}" alt="${esc(st.title)}" ${n ? 'loading="lazy"' : ''}><span class="t">${esc(st.title)}</span></a>
        <h2><a href="${link(st)}">${esc(st.title)}</a></h2>
        <div class="meta">${[st.date, st.location].filter(Boolean).map(esc).join(' &middot; ')}</div>
        ${st.description ? `<p class="exc">${esc(excerpt(st.description))}</p>` : ''}
        <a class="rm" href="${link(st)}">Read More</a>
        <div class="acts">${actionsHTML(st)}</div>
      </article>`).join('') : '<p class="none">Stories coming soon.</p>';
    bindActions(box, stories);
  }

  /* ---------------- ABOUT ---------------- */
  if (page === 'about') {
    document.title = `About | ${s.siteName}`;
    const about = $('#about-in'), cta = `<p style="margin-top:26px"><a class="more" href="enquire.html">Enquire now</a></p>`;
    if (s.aboutImage) about.innerHTML = `<div class="ph"><img src="${esc(s.aboutImage)}" alt="${esc(s.siteName)}"></div><div><h2>${esc(s.aboutTitle)}</h2><p>${esc(s.aboutText)}</p>${cta}</div>`;
    else { about.classList.add('noimg'); about.innerHTML = `<div><h2>${esc(s.aboutTitle)}</h2><p>${esc(s.aboutText)}</p>${cta}</div>`; }
  }

  /* ---------------- ENQUIRE ---------------- */
  if (page === 'enquire') {
    document.title = `Enquire | ${s.siteName}`;
    $('#contactLine').innerHTML = [s.email && `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>`, s.phone && `<a href="tel:${esc(s.phone)}">${esc(s.phone)}</a>`].filter(Boolean).join(' &nbsp;&middot;&nbsp; ');
    $('#enqForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target)); if (f.website) return;
      const msg = $('#enqMsg'); msg.className = 'msg';
      const text = `Name: ${f.name}\nEmail: ${f.email}\nPhone: ${f.phone || '-'}\nWedding date: ${f.date || '-'}\nLocation: ${f.location || '-'}\n\n${f.message}`;
      const wa = String(s.whatsapp || '').replace(/\D/g, '');
      let sent = false;
      if (s.formEndpoint) {   // goes straight to your email inbox (Formspree etc.)
        msg.textContent = 'Sending...';
        try {
          const r = await fetch(s.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(f) });
          if (!r.ok) throw new Error(); sent = true;
        } catch (_) { if (!wa) { msg.className = 'msg err'; msg.textContent = 'Could not send. Please email me directly.'; return; } }
      }
      if (wa) {               // opens WhatsApp with the message ready to send
        msg.className = 'msg ok'; msg.textContent = sent ? 'Sent! Opening WhatsApp so you can message me too...' : 'Opening WhatsApp...';
        e.target.reset(); setTimeout(() => (location.href = `https://wa.me/${wa}?text=${encodeURIComponent('Hi! ' + text)}`), 700);
      } else if (sent) {
        msg.className = 'msg ok'; msg.textContent = 'Thank you! Your enquiry has been sent.'; e.target.reset();
      } else {     // fallback: visitor's email app
        location.href = `mailto:${s.email}?subject=${encodeURIComponent('Wedding enquiry from ' + f.name)}&body=${encodeURIComponent(text)}`;
        msg.className = 'msg ok'; msg.textContent = 'Your email app should open with the message ready to send.';
      }
    });
  }
})();
