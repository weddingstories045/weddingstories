(async function () {
  const slug = new URLSearchParams(location.search).get('s');
  const main = $('#main');
  let data;
  try { data = await loadSite(); } catch (e) { main.innerHTML = '<div class="story-head"><h1>Error</h1></div>'; return; }
  const s = data.settings; applyChrome(s, 'stories');
  const list = shown(data);
  const st = list.find((x) => x.slug === slug);
  if (!st) { main.innerHTML = '<div class="story-head"><h1>Not found</h1><p><a href="stories.html">Back to stories</a></p></div>'; return; }
  const idx = list.indexOf(st), next = list.length > 1 ? list[(idx + 1) % list.length] : null;
  document.title = `${st.title} | ${s.siteName}`;
  const md = document.querySelector('meta[name=description]'); if (md) md.content = excerpt(st.description || `${st.title} wedding story by ${s.siteName}`, 155);
  const meta = [st.location, st.date].filter(Boolean).map(esc).join(' &nbsp;//&nbsp; ');
  main.innerHTML = `
    ${st.banner ? `<div class="story-banner"><img src="${esc(st.banner)}" alt="${esc(st.title)}"></div>` : ''}
    <div class="story-head"><h1>${esc(st.title)}</h1>${meta ? `<div class="meta">${meta}</div>` : ''}${st.description ? `<p>${esc(st.description)}</p>` : ''}<div class="acts center">${actionsHTML(st)}</div></div>
    <div class="wrap"><div class="gallery" id="gal">${st.images.map((im, i) => `<figure data-i="${i}"><img src="${im.thumb}"${im.w ? ` width="${im.w}" height="${im.h}"` : ''} alt="${esc(im.caption || st.title)}" loading="${i < 4 ? 'eager' : 'lazy'}" decoding="async"></figure>`).join('')}</div></div>
    ${next ? `<div class="next"><small>Next story</small><a href="story.html?s=${encodeURIComponent(next.slug)}">${esc(next.title)} &rarr;</a></div>` : ''}`;
  bindActions(main, list, s); loadLikeCounts(main, [st], s);
  document.querySelectorAll('.gallery img').forEach((im) => { im.complete ? im.classList.add('loaded') : im.addEventListener('load', () => im.classList.add('loaded')); });

  const lb = $('#lb'), lbImg = $('img', lb), cap = $('.c', lb); let i = 0;
  const show = (n) => { i = (n + st.images.length) % st.images.length; lbImg.src = st.images[i].full; [1, -1].forEach((k) => { const o = st.images[(i + k + st.images.length) % st.images.length]; if (o) new Image().src = o.full; });
    cap.textContent = `${i + 1} / ${st.images.length}${st.images[i].caption ? '  —  ' + st.images[i].caption : ''}`; };
  const open = (n) => { show(n); lb.classList.add('open'); document.body.style.overflow = 'hidden'; };
  const close = () => { lb.classList.remove('open'); document.body.style.overflow = ''; };
  $('#gal').addEventListener('click', (e) => { const f = e.target.closest('figure'); if (f) open(+f.dataset.i); });
  $('.x', lb).onclick = close; $('.p', lb).onclick = () => show(i - 1); $('.n', lb).onclick = () => show(i + 1);
  lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
  addEventListener('keydown', (e) => { if (!lb.classList.contains('open')) return; if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') show(i - 1); if (e.key === 'ArrowRight') show(i + 1); });
  let sx = 0; lb.addEventListener('touchstart', (e) => (sx = e.touches[0].clientX), { passive: true });
  lb.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1)); });
})();
