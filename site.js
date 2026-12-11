(async function () {
  let data;
  try { data = await loadSite(); } catch (e) { document.body.innerHTML = '<p style="padding:40px">Could not load site data.</p>'; return; }
  const s = data.settings, stories = shown(data);
  document.title = `Weddings | ${s.siteName}`;
  applyChrome(s);
  $('#heroTitle').textContent = s.heroTitle;
  $('#heroText').textContent = s.heroText;
  $('#heroQuote').textContent = s.heroQuote;
  $('#storiesHeading').textContent = s.storiesHeading;

  const link = (st) => `story.html?s=${encodeURIComponent(st.slug)}`;
  const thumb = (st) => coverOf(st).thumb;
  $('#strip').innerHTML = stories.length
    ? stories.slice(0, 6).map((st) => `<a href="${link(st)}" title="${esc(st.title)}"><img src="${thumb(st)}" alt="${esc(st.title)}"></a>`).join('')
    : '<div class="empty">Add your first story in admin.html</div>';

  $('#storyList').innerHTML = stories.length
    ? stories.map((st) => `
      <article class="story">
        <a class="pic" href="${link(st)}"><img src="${thumb(st)}" alt="${esc(st.title)}" loading="lazy"></a>
        <div class="cap">
          <h2><a href="${link(st)}">${esc(st.title)}</a></h2>
          ${st.location ? `<div class="loc">// ${esc(st.location)} //</div>` : ''}
          <a class="more" href="${link(st)}">View story</a>
        </div>
      </article>`).join('')
    : '<p class="none">Stories coming soon.</p>';

  const about = $('#about-in');
  if (s.aboutImage) about.innerHTML = `<div class="ph"><img src="${esc(s.aboutImage)}" alt="${esc(s.siteName)}" loading="lazy"></div><div><h2>${esc(s.aboutTitle)}</h2><p>${esc(s.aboutText)}</p></div>`;
  else { about.classList.add('noimg'); about.innerHTML = `<div><h2>${esc(s.aboutTitle)}</h2><p>${esc(s.aboutText)}</p></div>`; }

  $('#contactLine').innerHTML = [s.email && `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>`, s.phone && esc(s.phone)].filter(Boolean).join(' &nbsp;&middot;&nbsp; ');

  // Enquiry: posts to a form service (e.g. Formspree) if configured, otherwise opens the visitor's email app.
  $('#enqForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)); if (f.website) return;
    const msg = $('#enqMsg'); msg.className = 'msg';
    const text = `Name: ${f.name}\nEmail: ${f.email}\nPhone: ${f.phone || '-'}\nWedding date: ${f.date || '-'}\nLocation: ${f.location || '-'}\n\n${f.message}`;
    if (s.formEndpoint) {
      msg.textContent = 'Sending...';
      try {
        const r = await fetch(s.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(f) });
        if (!r.ok) throw new Error();
        msg.className = 'msg ok'; msg.textContent = 'Thank you! Your enquiry has been sent.'; e.target.reset();
      } catch (_) { msg.className = 'msg err'; msg.textContent = 'Could not send. Please email me directly.'; }
    } else {
      location.href = `mailto:${s.email}?subject=${encodeURIComponent('Wedding enquiry from ' + f.name)}&body=${encodeURIComponent(text)}`;
      msg.className = 'msg ok'; msg.textContent = 'Your email app should open with the message ready to send.';
    }
  });

  const links = [...document.querySelectorAll('#nav a')];
  addEventListener('scroll', () => {
    let cur = links[0];
    for (const a of links) { const id = a.getAttribute('href'); if (id.startsWith('#')) { const el = $(id); if (el && el.getBoundingClientRect().top < 160) cur = a; } }
    links.forEach((a) => a.classList.toggle('on', a === cur));
  }, { passive: true });
})();
