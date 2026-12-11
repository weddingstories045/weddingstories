const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DEFAULT_SETTINGS = {
  siteName: 'Wedding Stories',
  tagline: 'Wedding Photographer in Jaipur',
  logo: 'logo.png',
  heroTitle: 'You Feel. I Focus. We Frame.',
  heroText: "A wedding is the validation of love and a chronological record of a couple's journey. I photograph the in-between moments, the quiet glances and the loud laughter, so you can relive them for a lifetime.",
  heroQuote: 'We are creating fiction out of reality.',
  storiesHeading: 'Real Love Stories',
  storiesSubtitle: 'Moments we were lucky enough to witness',
  aboutTitle: 'About',
  aboutText: "Hi, I'm a documentary-style wedding photographer based in Jaipur. Tell me about your story, your people and your dream day, and let's make something timeless together.",
  aboutImage: '',
  email: 'hello@example.com',
  phone: '',
  instagram: 'https://www.instagram.com/wedding_stories_jaipur/',
  formEndpoint: '',
};
// Placeholder values from the first version: replaced automatically by the new defaults.
const OLD_PLACEHOLDERS = { siteName: ['Your Name'], tagline: ['Wedding Photographer'], instagram: ['https://instagram.com/', ''] };
function mergeSettings(saved) {
  const s = { ...DEFAULT_SETTINGS, ...(saved || {}) };
  for (const k in OLD_PLACEHOLDERS) if (OLD_PLACEHOLDERS[k].includes((saved || {})[k]) ) s[k] = DEFAULT_SETTINGS[k];
  if (!s.logo && !(saved && 'logo' in saved)) s.logo = DEFAULT_SETTINGS.logo;
  return s;
}

// All paths are RELATIVE so the site works at https://user.github.io/repo-name/
async function loadSite() {
  let d = { settings: {}, stories: [] };
  try {
    const r = await fetch('data/site.json?t=' + Date.now(), { cache: 'no-store' });
    if (r.ok) d = await r.json();
  } catch (_) {}
  d.settings = mergeSettings(d.settings); d.stories = d.stories || [];
  return d;
}
const coverOf = (s) => s.images.find((i) => i.id === s.cover) || s.images[0];
const shown = (d) => d.stories.filter((s) => s.published && s.images.length);

const IG_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none"/></svg>';
const igHandle = (url) => { const m = String(url || '').match(/instagram\.com\/([^/?#]+)/i); return m ? '@' + m[1] : 'Instagram'; };

// Builds the header (logo + name, menu underneath) and footer on every page.
function applyChrome(s, page) {
  page = page || document.body.dataset.page || '';
  const nav = [['home', 'Home', './'], ['stories', 'Stories', 'stories.html'], ['about', 'About', 'about.html'], ['enquire', 'Enquire', 'enquire.html']];
  const hdr = $('#hdr');
  const igLink = s.instagram ? `<a class="ig" href="${esc(s.instagram)}" target="_blank" rel="noopener" aria-label="Instagram ${esc(igHandle(s.instagram))}" title="${esc(igHandle(s.instagram))}">${IG_SVG}</a>` : '';
  if (hdr) hdr.innerHTML = `
    <div class="top-row">
      <a class="brand" href="./">
        ${s.logo ? `<img class="logo-img" src="${esc(s.logo)}" alt="${esc(s.siteName)} logo" onerror="this.remove()">` : ''}
        <span class="txt"><span class="name">${esc(s.siteName)}</span><span class="tag">${esc(s.tagline)}</span></span>
      </a>
      ${igLink}
    </div>
    <nav class="main">
      ${nav.map(([k, l, h]) => `<a href="${h}" class="${k === page ? 'on' : ''}">${l}</a>`).join('')}
    </nav>`;
  const ftr = $('#ftr');
  if (ftr) ftr.innerHTML = `
    ${s.instagram ? `<a class="ig-foot" href="${esc(s.instagram)}" target="_blank" rel="noopener">${IG_SVG}<span>${esc(igHandle(s.instagram))}</span></a>` : '<span></span>'}
    <div>&copy; ${new Date().getFullYear()} ${esc(s.siteName)}</div>`;
}

// ---------- like + share ----------
const HEART = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 4.8 6.3 4.8c2 0 3.5 1 4.4 2.5.4.6 1 .6 1.4 0 .9-1.5 2.4-2.5 4.4-2.5 3.6 0 5.4 3.6 3.9 7C19.5 16.4 12 21 12 21z"/></svg>';
const SHARE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.3M8.3 13.2l7.4 4.3"/></svg>';
function likedSet() { try { return new Set(JSON.parse(localStorage.getItem('ws_likes') || '[]')); } catch (_) { return new Set(); } }
function pubToast(msg) {
  let t = $('#pubToast'); if (!t) { t = document.createElement('div'); t.id = 'pubToast'; t.className = 'pub-toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(pubToast.t); pubToast.t = setTimeout(() => t.classList.remove('show'), 2200);
}
const actionsHTML = (st) => { const l = likedSet().has(st.id); return `<button class="act" data-share="${st.id}">${SHARE}<span>Share</span></button><button class="act like ${l ? 'liked' : ''}" data-like="${st.id}">${HEART}<span>${l ? 'Liked' : 'Like'}</span></button>`; };
// Likes are remembered in this visitor's browser; Share uses the phone's share sheet (or copies the link).
function bindActions(root, list) {
  root.addEventListener('click', async (e) => {
    const lk = e.target.closest('[data-like]'), sh = e.target.closest('[data-share]');
    if (lk) {
      const set = likedSet(), id = lk.dataset.like; set.has(id) ? set.delete(id) : set.add(id);
      try { localStorage.setItem('ws_likes', JSON.stringify([...set])); } catch (_) {}
      const on = set.has(id); lk.classList.toggle('liked', on); lk.querySelector('span').textContent = on ? 'Liked' : 'Like';
    }
    if (sh) {
      const st = list.find((x) => x.id === sh.dataset.share); if (!st) return;
      const url = new URL('story.html?s=' + encodeURIComponent(st.slug), location.href).href;
      if (navigator.share) { try { await navigator.share({ title: st.title, text: st.title, url }); } catch (_) {} return; }
      try { await navigator.clipboard.writeText(url); pubToast('Link copied'); } catch (_) { prompt('Copy this link', url); }
    }
  });
}
const excerpt = (t, n = 150) => { t = String(t || '').trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '...' : t; };
