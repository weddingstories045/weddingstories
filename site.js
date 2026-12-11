// One script for Home, Stories, About and Enquire pages (chosen by <body data-page="...">)
(async function () {
  let data;
  try { data = await loadSite(); } catch (e) { document.body.innerHTML = '<p style="padding:40px">Could not load site data.</p>'; return; }
  const s = data.settings, stories = shown(data), page = document.body.dataset.page;
  applyChrome(s, page);
  const link = (st) => `story.html?s=${encodeURIComponent(st.slug)}`;
  const thumb = (st) => coverOf(st).thumb;
  const storyHTML = (list) => list.map((st) => `
      <article class="story">
        <a class="pic" href="${link(st)}"><img src="${thumb(st)}" alt="${esc(st.title)}" loading="lazy"></a>
        <div class="cap">
          <h2><a href="${link(st)}">${esc(st.title)}</a></h2>
          ${st.location ? `<div class="loc">// ${esc(st.location)} //</div>` : ''}
          <a class="more" href="${link(st)}">View story</a>
        </div>
      </article>`).join('');
  const NONE = '<p class="none">Stories coming soon.</p>';

  if (page === 'home') {
    document.title = `${s.siteName} | ${s.tagline}`;
    $('#strip').innerHTML = stories.length
      ? stories.slice(0, 6).map((st) => `<a href="${link(st)}" title="${esc(st.title)}"><img src="${thumb(st)}" alt="${esc(st.title)}"></a>`).join('')
      : '<div class="empty">Add your first story in admin.html</div>';
    $('#heroTitle').textContent = s.heroTitle; $('#heroText').textContent = s.heroText; $('#heroQuote').textContent = s.heroQuote;
    $('#storiesHeading').textContent = s.storiesHeading;
    $('#storyList').innerHTML = stories.length ? storyHTML(stories.slice(0, 3)) : NONE;
    if (stories.length <= 3) $('#allLink').hidden = true;
  }
  if (page === 'stories') {
    document.title = `Stories | ${s.siteName}`;
    $('#storiesHeading').textContent = s.storiesHeading;
    $('#storyList').innerHTML = stories.length ? storyHTML(stories) : NONE;
  }
  if (page === 'about') {
    document.title = `About | ${s.siteName}`;
    const about = $('#about-in');
    if (s.aboutImage) about.innerHTML = `<div class="ph"><img src="${esc(s.aboutImage)}" alt="${esc(s.siteName)}"></div><div><h2>${esc(s.aboutTitle)}</h2><p>${esc(s.aboutText)}</p><p style="margin-top:26px"><a class="more" href="enquire.html">Enquire now</a></p></div>`;
    else { about.classList.add('noimg'); about.innerHTML = `<div><h2>${esc(s.aboutTitle)}</h2><p>${esc(s.aboutText)}</p><p style="margin-top:26px"><a class="more" href="enquire.html">Enquire now</a></p></div>`; }
  }
  if (page === 'enquire') {
    document.title = `Enquire | ${s.siteName}`;
    $('#contactLine').innerHTML = [s.email && `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>`, s.phone && `<a href="tel:${esc(s.phone)}">${esc(s.phone)}</a>`].filter(Boolean).join(' &nbsp;&middot;&nbsp; ');
    // Posts to a form service (e.g. Formspree) if set in admin, otherwise opens the visitor's email app.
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
  }
})();
