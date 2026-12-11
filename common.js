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
    ${s.instagram ? `<a class="ig-foot" href="${esc(s.instagram)}" target="_blank" rel="noopener">${IG_SVG}<span>${esc(igHandle(s.instagram))}</span></a>` : ''}
    <div>&copy; ${new Date().getFullYear()} ${esc(s.siteName)}</div>`;
}
