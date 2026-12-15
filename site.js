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
    const stories = featuredList(data); // Featured stories first-class on Home
    document.title = `${s.siteName} | ${s.tagline}`;
    $('#heroTitle').textContent = `"${s.heroTitle.replace(/[".]+$/, '')}"`;
    $('#heroText').textContent = s.heroText; $('#heroQuote').textContent = s.heroQuote;
    $('#storiesHeading').textContent = s.storiesHeading; $('#storiesSub').textContent = s.storiesSubtitle || '';
    if (!s.storiesSubtitle) $('#storiesSub').remove();

    // 1) big auto-sliding hero: story covers first, then more photos
    const slides = [];
    stories.forEach((st) => { const c = coverOf(st); slides.push({ src: st.banner || c.thumb, href: link(st), alt: st.title }); });
    stories.forEach((st) => st.images.slice(1, 3).forEach((im) => slides.push({ src: im.thumb, href: link(st), alt: st.title })));
    const hero = $('#hero'), list = slides.slice(0, 8);
    if (!list.length) { hero.classList.add('empty'); hero.textContent = 'Add your first story in admin.html'; }
    else {
      hero.innerHTML = list.map((x, i) => `<a class="slide ${i ? '' : 'on'}" href="${x.href}"><img src="${x.src}" alt="${esc(x.alt)}" ${i ? 'loading="lazy" decoding="async"' : 'fetchpriority="high"'}></a>`).join('') + (list.length > 1 ? arrows : '');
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
    const tiles = []; stories.forEach((st) => st.images.forEach((im) => tiles.push({ src: sm(im), href: link(st), alt: st.title })));
    const mo = $('#mosaic');
    if (tiles.length >= 8) {
      mo.hidden = false; let pg = 0;
      const draw = () => {
        const c = 7, per = c * 3, pages = Math.ceil(tiles.length / per);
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
      car.innerHTML = `<div class="track">${stories.map((st) => `<a class="item" href="${link(st)}"><div class="ph"><img src="${sm(coverOf(st))}" alt="${esc(st.title)}" loading="lazy"></div><div class="cap">${esc(st.title)}${st.location ? ` <i>// ${esc(st.location)} //</i>` : ''}</div></a>`).join('')}</div>${stories.length > 2 ? arrows : ''}`;
      const tr = $('.track', car);
      const step = () => { const it = tr.querySelector('.item'), g = parseFloat(getComputedStyle(tr).columnGap) || 16; return (it.getBoundingClientRect().width + g) * 3; };
      const next = (dir) => { const max = tr.scrollWidth - tr.clientWidth; if (dir > 0 && tr.scrollLeft >= max - 4) tr.scrollTo({ left: 0 }); else if (dir < 0 && tr.scrollLeft <= 4) tr.scrollTo({ left: max }); else tr.scrollBy({ left: dir * step() }); };
      if (stories.length > 2) {
        $('.arr.l', car).onclick = () => { next(-1); restart(); }; $('.arr.r', car).onclick = () => { next(1); restart(); };
        let timer; const restart = () => { clearInterval(timer); timer = setInterval(() => next(1), 5000); }; restart();
        car.addEventListener('touchstart', () => clearInterval(timer), { passive: true });
      }
    }
  }

  /* ---------------- HOME: LOVE NOTES (reviews) ---------------- */
  if (page === 'home') {
    const rv = (data.reviews || []).filter((r) => String(r.text || '').trim());
    if (rv.length) {
      $('#loveHeading').textContent = s.reviewsHeading || 'Love Notes'; $('#loveHeading').hidden = false; $('#notes').hidden = false;
      if (s.reviewsSubtitle) { $('#loveSub').textContent = s.reviewsSubtitle; $('#loveSub').hidden = false; }
      const box = $('#notes');
      box.innerHTML = `<div class="nstack">${rv.map((r, i) => `<blockquote class="note ${i ? '' : 'on'}"><p>${esc(r.text)}</p><footer>${r.photo ? `<img src="${esc(r.photo)}" alt="" loading="lazy">` : ''}<span><b>${esc(r.names)}</b>${r.place ? `<i>${esc(r.place)}</i>` : ''}</span></footer></blockquote>`).join('')}</div>${rv.length > 1 ? `<div class="dots">${rv.map((_, i) => `<button aria-label="Love note ${i + 1}" class="${i ? '' : 'on'}"></button>`).join('')}</div>` : ''}`;
      if (rv.length > 1) {
        const ns = [...box.querySelectorAll('.note')], ds = [...box.querySelectorAll('.dots button')]; let k = 0, t;
        const go = (n) => { ns[k].classList.remove('on'); ds[k].classList.remove('on'); k = (n + ns.length) % ns.length; ns[k].classList.add('on'); ds[k].classList.add('on'); };
        const auto = () => { clearInterval(t); t = setInterval(() => go(k + 1), 7000); };
        ds.forEach((d, i) => (d.onclick = () => { go(i); auto(); }));
        let sx = 0; box.addEventListener('touchstart', (e) => (sx = e.touches[0].clientX), { passive: true });
        box.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) { go(k + (dx < 0 ? 1 : -1)); auto(); } });
        auto();
      }
    }
  }

  /* ---------------- PACKAGES + FAQ ---------------- */
  if (page === 'enquire') {
    $('#pk-head').innerHTML = `<h2>Check Out Packages</h2>${s.packagesIntro ? `<p>${esc(s.packagesIntro)}</p>` : ''}`;
    const pks = (data.packages || []).filter((p) => String(p.name || '').trim());
    $('#pk').innerHTML = pks.length ? pks.map((p) => `
      <article class="pk ${p.popular ? 'pop' : ''}">${p.popular ? '<span class="ribbon">Most popular</span>' : ''}
        <h3>${esc(p.name)}</h3>${p.tagline ? `<div class="tg">${esc(p.tagline)}</div>` : ''}
        <div class="price">${String(p.price || '').trim() ? esc(p.price) : 'Contact for details'}</div>
        <ul>${lines(p.features).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <a class="btn" href="#enqForm" data-pick="${esc(p.name)}">Choose this</a>
      </article>`).join('') : '<p class="none" style="grid-column:1/-1;padding:30px 0">Packages are being updated. Please enquire for details.</p>';
    // phones: packages scroll sideways; the card in the middle is bigger, tapping a side card brings it to the middle
    const grid = $('#pk'), cards = [...grid.querySelectorAll('.pk')];
    if (cards.length > 1) {
      const scrolls = () => grid.scrollWidth > grid.clientWidth + 4;
      const center = (c, smooth) => grid.scrollTo({ left: c.offsetLeft - (grid.clientWidth - c.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
      const mark = () => { const mid = grid.scrollLeft + grid.clientWidth / 2; let best = null, d = 1e9; cards.forEach((c) => { const x = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (x < d) { d = x; best = c; } }); cards.forEach((c) => c.classList.toggle('mid', c === best)); };
      let raf; grid.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(mark); }, { passive: true });
      grid.addEventListener('click', (e) => { const c = e.target.closest('.pk'); if (c && scrolls() && !c.classList.contains('mid')) { e.preventDefault(); center(c, true); } }, true);
      const start = cards.find((c) => c.classList.contains('pop')) || cards[Math.floor(cards.length / 2)];
      requestAnimationFrame(() => { if (scrolls()) center(start, false); mark(); });
      addEventListener('resize', mark);
    }
    if (!pks.length) { $('#packages').hidden = true; $('#pkBtn').hidden = true; }
    $('#pk').addEventListener('click', (e) => {
      const a = e.target.closest('[data-pick]'); if (!a || e.defaultPrevented) return; e.preventDefault();
      const f = $('#enqForm'), m = f.elements.message;
      if (!m.value.trim() || m.value.startsWith('Hi! I am interested')) m.value = `Hi! I am interested in the "${a.dataset.pick}" package.\n\n`;
      f.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => f.elements.name.focus({ preventScroll: true }), 600);
    });
    const fq = (data.faqs || []).filter((f) => String(f.q || '').trim());
    $('#faq').innerHTML = (fq.length ? `<h2>Questions &amp; answers</h2>${fq.map((f) => `<details><summary>${esc(f.q)}</summary><div>${esc(f.a)}</div></details>`).join('')}` : '') + `<p class="pk-cta">Still have a question? <a class="more" href="#enqForm">Ask me</a></p>`;
  }

  /* ---------------- STORIES ---------------- */
  if (page === 'stories') {
    document.title = `Stories | ${s.siteName}`;
    const box = $('#entries');
    box.innerHTML = stories.length ? stories.map((st, n) => `
      <article class="entry">
        <a class="banner" href="${link(st)}"><img src="${st.banner || coverOf(st).thumb}" alt="${esc(st.title)}" ${n ? 'loading="lazy"' : ''}><span class="t">${esc(st.title)}</span></a>
        <h2><a href="${link(st)}">${esc(st.title)}</a></h2>
        <div class="meta">${[st.date, st.location].filter(Boolean).map(esc).join(' &middot; ')}</div>
        ${st.description ? `<p class="exc">${esc(excerpt(st.description))}</p>` : ''}
        <a class="rm" href="${link(st)}">Read More</a>
        <div class="acts">${actionsHTML(st)}</div>
      </article>`).join('') : '<p class="none">Stories coming soon.</p>';
    bindActions(box, stories, s); loadLikeCounts(box, stories, s);
  }

  /* ---------------- ABOUT ---------------- */
  if (page === 'about') {
    document.title = `About | ${s.siteName}`;
    const about = $('#about-in'), cta = `<p style="margin-top:26px"><a class="more" href="enquire.html">Enquire now</a></p>`;
    if (s.aboutImage) about.innerHTML = `<div class="ph"><img src="${esc(s.aboutImage)}" alt="${esc(s.siteName)}"></div><div><h2>${esc(s.aboutTitle)}</h2><p>${esc(s.aboutText)}</p>${cta}</div>`;
    else { about.classList.add('noimg'); about.innerHTML = `<div><h2>${esc(s.aboutTitle)}</h2><p>${esc(s.aboutText)}</p>${cta}</div>`; }
  }

  /* ---------------- PORTRAITS ---------------- */
  if (page === 'portraits') {
    const ttl = s.portraitsTitle || 'Portraits';
    document.title = `${ttl} | ${s.siteName}`;
    const cols = (data.portraits || []).filter((c) => c.images && c.images.length);
    $('#pt-head').innerHTML = `<h2>${esc(ttl)}</h2>${s.portraitsIntro ? `<p>${esc(s.portraitsIntro)}</p>` : ''}${cols.length > 1 ? `<nav class="pt-nav">${cols.map((c) => `<a href="#pt-${esc(c.id)}">${esc(c.title || ttl)}</a>`).join('')}</nav>` : ''}`;
    $('#pt').innerHTML = cols.length ? cols.map((c) => `
      <section class="pt-col" id="pt-${esc(c.id)}">
        <h3>${esc(c.title)}</h3>${c.description ? `<p>${esc(c.description)}</p>` : ''}
        <div class="pt-slider"><div class="pt-track">${c.images.map((im, i) => `<figure data-c="${esc(c.id)}" data-i="${i}"><img src="${esc(im.thumb)}"${im.w ? ` width="${im.w}" height="${im.h}"` : ''} alt="${esc(im.caption || c.title)}" loading="${i < 3 ? 'eager' : 'lazy'}" draggable="false"></figure>`).join('')}</div>${c.images.length > 1 ? arrows : ''}</div>
      </section>`).join('') : '<p class="none">Portraits coming soon.</p>';
    document.querySelectorAll('.pt-slider').forEach((sl) => {
      const tr = $('.pt-track', sl), l = $('.arr.l', sl), r = $('.arr.r', sl); if (!l) return;
      l.onclick = () => tr.scrollBy({ left: -tr.clientWidth * 0.8, behavior: 'smooth' });
      r.onclick = () => tr.scrollBy({ left: tr.clientWidth * 0.8, behavior: 'smooth' });
    });
    const lb = $('#lb'), lbImg = $('img', lb), cap = $('.c', lb); let cur = [], i = 0;
    const show = (n) => { i = (n + cur.length) % cur.length; lbImg.src = cur[i].full; cap.textContent = `${i + 1} / ${cur.length}${cur[i].caption ? '  \u2014  ' + cur[i].caption : ''}`; [1, -1].forEach((k) => { const o = cur[(i + k + cur.length) % cur.length]; if (o) new Image().src = o.full; }); };
    const open = (list, n) => { cur = list; show(n); lb.classList.add('open'); document.body.style.overflow = 'hidden'; };
    const close = () => { lb.classList.remove('open'); document.body.style.overflow = ''; };
    $('#pt').addEventListener('click', (e) => { const f = e.target.closest('figure'); if (!f) return; const c = cols.find((x) => x.id === f.dataset.c); if (c) open(c.images, +f.dataset.i); });
    $('.x', lb).onclick = close; $('.p', lb).onclick = () => show(i - 1); $('.n', lb).onclick = () => show(i + 1);
    lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
    addEventListener('keydown', (e) => { if (!lb.classList.contains('open')) return; if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') show(i - 1); if (e.key === 'ArrowRight') show(i + 1); });
    let sx = 0; lb.addEventListener('touchstart', (e) => (sx = e.touches[0].clientX), { passive: true });
    lb.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1)); });
  }

  /* ---------------- TERMS / PRIVACY ---------------- */
  if (page === 'legal') {
    const kind = new URLSearchParams(location.search).get('p') === 'privacy' ? 'privacy' : 'terms';
    const title = kind === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions';
    const raw = (kind === 'privacy' ? s.privacyText : s.termsText) || DEFAULT_SETTINGS[kind === 'privacy' ? 'privacyText' : 'termsText'];
    let text = String(raw).replace(/\{siteName\}/g, s.siteName).replace(/\{email\}/g, s.email || 'the email on the Contact page');
    if (kind === 'privacy' && s.goatcounter) text += '\n\n# Visitor statistics\nWe count visits to this website using GoatCounter, a privacy-friendly service. It does not use cookies and does not collect personal information; it only records anonymous page views.';
    if (kind === 'privacy' && !likesOff(s)) text += '\n\n# Likes\nThe like counts on stories are kept with a free public counting service. We do not send your name or any personal details to it.';
    document.title = `${title} | ${s.siteName}`;
    const out = []; let buf = [];
    const flush = () => { if (buf.length) { out.push(`<p>${buf.map(esc).join('<br>')}</p>`); buf = []; } };
    text.split('\n').forEach((l) => { l = l.trim(); if (!l) flush(); else if (l.startsWith('# ')) { flush(); out.push(`<h3>${esc(l.slice(2))}</h3>`); } else buf.push(l); });
    flush();
    $('#legal-in').innerHTML = `<h2>${esc(title)}</h2>` + out.join('');
  }

  /* ---------------- ENQUIRE ---------------- */
  if (page === 'enquire') {
    document.title = `Enquire | ${s.siteName}`;
    if (s.enquireImage) { const bn = $('#enqBanner'); bn.innerHTML = `<img src="${esc(s.enquireImage)}" alt="" fetchpriority="high">`; bn.hidden = false; }
    const wa0 = String(s.whatsapp || '').replace(/\D/g, '');
    $('#contactLine').innerHTML = [s.email && `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>`, s.phone && `<a href="tel:${esc(s.phone)}">${esc(s.phone)}</a>`, wa0 && `<a href="https://wa.me/${wa0}" target="_blank" rel="noopener">WhatsApp</a>`].filter(Boolean).join(' &nbsp;&middot;&nbsp; ');
    const opts = (id, text, first, must) => {
      const el = $(id), list = String(text || '').split('\n').map((x) => x.trim()).filter(Boolean);
      if (!list.length) { el.hidden = true; el.disabled = true; return; }
      el.required = !!must;
      el.innerHTML = `<option value="" ${must ? 'disabled' : ''} selected>${esc(first)}</option>` + list.map((x) => `<option>${esc(x)}</option>`).join('');
    };
    opts('#selEvent', s.enquiryEvents, 'Type of event *', true); opts('#selBudget', s.enquiryBudgets, 'Budget range (optional)'); opts('#selHeard', s.enquiryHeard, 'How did you find me? (optional)');
    const form = $('#enqForm'), msg = $('#enqMsg'), btn = $('button[type=submit]', form);
    form.querySelectorAll('select').forEach((sel) => { const t = () => sel.classList.toggle('ph', !sel.value); sel.addEventListener('change', t); form.addEventListener('reset', () => setTimeout(t)); t(); });
    const pre = new URLSearchParams(location.search).get('p'); if (pre) form.elements.message.value = `Hi! I am interested in the "${pre}" package.\n\n`;
    form.addEventListener('input', (e) => e.target.classList.remove('bad'));
    form.addEventListener('change', (e) => e.target.classList.remove('bad'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form)); if (f.website) return;
      msg.className = 'msg'; msg.textContent = '';
      form.querySelectorAll('.bad').forEach((x) => x.classList.remove('bad'));
      const bad = [];
      if (!(f.name || '').trim()) bad.push('name');
      if (!/^\S+@\S+\.\S+$/.test((f.email || '').trim())) bad.push('email');
      if (f.phone && f.phone.replace(/\D/g, '').length < 7) bad.push('phone');
      if (!$('#selEvent').disabled && !f.event) bad.push('event');
      if (!(f.message || '').trim()) bad.push('message');
      if (bad.length) { bad.forEach((n) => form.elements[n].classList.add('bad')); form.elements[bad[0]].focus(); msg.className = 'msg err'; msg.textContent = 'Please check the highlighted fields.'; return; }
      const text = `Name: ${f.name}\nEmail: ${f.email}\nPhone: ${f.phone || '-'}\nEvent: ${f.event || '-'}\nDate: ${f.date || '-'}\nLocation: ${f.location || '-'}\nBudget: ${f.budget || '-'}\nFound via: ${f.heard || '-'}\n\n${f.message}`;
      const wa = String(s.whatsapp || '').replace(/\D/g, '');
      const label = btn.textContent; btn.disabled = true; btn.textContent = 'Sending...';
      const done = () => { btn.disabled = false; btn.textContent = label; };
      let sent = false;
      if (s.formEndpoint) {   // goes straight to your email inbox (Formspree etc.)
        try {
          const r = await fetch(s.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ ...f, _subject: `${f.event || 'Wedding'} enquiry from ${f.name}` }) });
          if (!r.ok) throw new Error(); sent = true;
        } catch (_) { if (!wa) { done(); msg.className = 'msg err'; msg.textContent = 'Could not send. Please email me directly.'; return; } }
      }
      if (wa) {               // opens WhatsApp with the message ready to send
        msg.className = 'msg ok'; msg.textContent = sent ? 'Sent! Opening WhatsApp so you can message me too...' : 'Opening WhatsApp, just press send there...';
        form.reset(); setTimeout(() => { done(); location.href = `https://wa.me/${wa}?text=${encodeURIComponent('Hi! ' + text)}`; }, 700);
      } else if (sent) {
        done(); msg.className = 'msg ok'; msg.textContent = 'Thank you! Your enquiry has been sent. I will reply within a day or two.'; form.reset();
      } else {     // fallback: visitor's email app
        done(); location.href = `mailto:${s.email}?subject=${encodeURIComponent((f.event || 'Wedding') + ' enquiry from ' + f.name)}&body=${encodeURIComponent(text)}`;
        msg.className = 'msg ok'; msg.textContent = 'Your email app should open with the message ready to send.';
      }
    });
  }
})();
