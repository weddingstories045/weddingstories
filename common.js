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
  enquireImage: '',
  portraitsTitle: 'Portraits',
  portraitsIntro: 'Quiet, honest portraits of couples, brides, grooms and families, made with natural light and a little patience.',
  email: 'hello@example.com',
  phone: '',
  instagram: 'https://www.instagram.com/wedding_stories_jaipur/',
  footerText: 'Wedding Stories Jaipur',
  whatsapp: '',
  formEndpoint: '',
  goatcounter: '',
  siteUrl: '',
  likeCounts: '',
  likeNs: '',
  packagesIntro: 'Every wedding is different. These packages are a starting point. Tell me what you need and I will shape one around your story.',
  reviewsHeading: 'Love Notes',
  reviewsSubtitle: 'Kind words from the couples we have photographed',
  enquiryEvents: 'Wedding\nPre-wedding\nEngagement\nReception\nOther',
  enquiryBudgets: 'Under ₹50,000\n₹50,000 - ₹1,00,000\n₹1,00,000 - ₹2,00,000\n₹2,00,000 - ₹3,50,000\nAbove ₹3,50,000\nNot sure yet',
  enquiryHeard: 'Instagram\nGoogle search\nFriend or family\nOther',
  termsText: `Welcome to {siteName}. By booking our services or using this website, you agree to the terms below.

# Booking
Your date is confirmed only after the booking amount is received and the details are agreed in writing (message or email). We cannot hold a date without a booking amount.

# Payments
The payment schedule and amounts are shared at the time of booking. The booking amount is non-refundable unless we are unable to cover your event.

# Rescheduling and Cancellation
If you need to change your date, please tell us as early as possible. We will try to adjust based on availability, but a new date cannot be guaranteed.

# Delivery
Edited photos are delivered through an online gallery or drive link within the timeline shared at booking. The timeline may vary with the number of events and photos.

# Copyright and Usage
All photographs remain the copyright of {siteName}. You may use your photos for personal purposes such as printing and sharing with family and friends (please credit us on social media). We may use selected photos on our website, Instagram and portfolio unless you tell us in writing that you prefer otherwise.

# Liability
We take every care to capture your wedding beautifully. In rare cases of events beyond our control, such as illness, equipment failure or loss of data, our liability is limited to the amount paid for the photography service.

# Contact
Questions about these terms? Write to us at {email}.`,
  privacyText: `{siteName} respects your privacy. This page explains what information we collect and how we use it.

# What we collect
Only what you type in the Enquire form: your names, email, phone number, wedding date, wedding location and message.

# How we use it
We use your details only to reply to your enquiry and to plan your wedding photography. We do not sell your details or share them with anyone for marketing.

# How your enquiry reaches us
Depending on how this website is set up, your enquiry is sent to our email inbox, opened in WhatsApp, or opened in your email app. These services have their own privacy policies.

# Cookies and storage
This website has no ads and no tracking. Your browser may save a small note on your own device to remember which stories you liked. It never leaves your device.

# Third-party services
This website is hosted on GitHub Pages, uses Google Fonts for text styling, and links to our Instagram page.

# Your choices
You can ask us to correct or delete the details you shared with us at any time by writing to {email}.`,
};
// Starter content (fully editable in admin > Packages). Used only until the owner publishes their own.
const DEFAULT_PACKAGES = [
  { id: 'p1', name: 'Essential', tagline: 'Wedding day coverage', price: '', popular: false, features: 'One lead photographer\nCoverage of the main wedding ceremony\nCandid and traditional photography\nEdited high-resolution photos\nPrivate online gallery' },
  { id: 'p2', name: 'Signature', tagline: 'The complete wedding story', price: '', popular: true, features: 'Lead photographer and assistant\nTwo functions covered (for example Sangeet and Wedding)\nCandid and traditional photography\nEdited high-resolution photos\nPrivate online gallery' },
  { id: 'p3', name: 'Premium', tagline: 'Everything, start to finish', price: '', popular: false, features: 'Multi-day coverage of all functions\nPre-wedding or couple shoot\nLead photographer and team\nEdited high-resolution photos\nPrivate online gallery\nPrinted album (design and size discussed with you)' },
];
const DEFAULT_FAQS = [
  { id: 'f1', q: 'How do I book my date?', a: 'Send an enquiry with your date and location. Once we agree on the package, your date is confirmed with a booking amount.' },
  { id: 'f2', q: 'Do you travel for weddings outside Jaipur?', a: 'Yes. Travel and stay are planned together with you and shared in the quote.' },
  { id: 'f3', q: 'When will we get our photos?', a: 'A few sneak peeks come soon after the wedding. The full edited gallery is delivered within the timeline shared at booking.' },
  { id: 'f4', q: 'Do you only take candid photos?', a: 'Mostly candid, documentary-style moments, along with the important family and traditional portraits.' },
  { id: 'f5', q: 'Can we customise a package?', a: 'Absolutely. Tell me what you need and I will tailor it to your wedding and your budget.' },
  { id: 'f6', q: 'Do we get all the photos?', a: 'You receive a carefully selected and edited set of photos from every function covered.' },
];
const lines = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);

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
  d.packages = d.packages || DEFAULT_PACKAGES; d.faqs = d.faqs || DEFAULT_FAQS; d.reviews = d.reviews || []; d.portraits = d.portraits || [];
  window.__sharePages = !!d.sharePages; // admin has generated share/<slug>.html pages (photo preview when a link is pasted in WhatsApp)
  return d;
}
const coverOf = (s) => s.images.find((i) => i.id === s.cover) || s.images[0];
const sm = (im) => im.small || im.thumb; // small (600px) version if it exists, else the older thumb
const shown = (d) => d.stories.filter((s) => s.published && s.images.length);
// Home page shows only stories ticked "Featured" in admin (if none are ticked, it shows all)
const featuredList = (d) => { const all = shown(d), f = all.filter((s) => s.featured); return f.length ? f : all; };
// Free, cookie-less visitor counter (GoatCounter). Only loads when a site code is set in admin > Visitors.
function loadStats(s) {
  const code = String(s.goatcounter || '').trim().toLowerCase();
  if (!/^[a-z0-9-]{2,40}$/.test(code) || window.__gc) return; window.__gc = 1;
  window.goatcounter = { path: () => location.pathname + location.search };
  const sc = document.createElement('script'); sc.async = true; sc.src = 'https://gc.zgo.at/count.js'; sc.dataset.goatcounter = `https://${code}.goatcounter.com/count`; document.head.appendChild(sc);
}

const IG_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none"/></svg>';
const WA_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><g transform="translate(7.5 7.3) scale(.4)"><path stroke-width="3.8" d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></g></svg>';
const igHandle = (url) => { const m = String(url || '').match(/instagram\.com\/([^/?#]+)/i); return m ? '@' + m[1] : 'Instagram'; };

// Builds the header (logo + name, menu underneath) and footer on every page.
function applyChrome(s, page) {
  loadStats(s);
  page = page || document.body.dataset.page || '';
  const nav = [['home', 'Home', './'], ['portraits', 'Portraits', 'portraits.html'], ['stories', 'Stories', 'stories.html'], ['about', 'About', 'about.html'], ['enquire', 'Enquire', 'enquire.html']];
  const hdr = $('#hdr');
  const igLink = s.instagram ? `<a class="ig" href="${esc(s.instagram)}" target="_blank" rel="noopener" aria-label="Instagram ${esc(igHandle(s.instagram))}" title="${esc(igHandle(s.instagram))}">${IG_SVG}</a>` : '';
  const waNum = String(s.whatsapp || '').replace(/\D/g, '');
  const waLink = waNum ? `<a class="wa" href="https://wa.me/${waNum}" target="_blank" rel="noopener" aria-label="WhatsApp" title="WhatsApp">${WA_SVG}</a>` : '';
  if (hdr) hdr.innerHTML = `
    <div class="top-row">
      <a class="brand" href="./">
        ${s.logo ? `<img class="logo-img" src="${esc(s.logo)}" alt="${esc(s.siteName)} logo" onerror="this.remove()">` : ''}
        <span class="txt"><span class="name">${esc(s.siteName)}</span><span class="tag">${esc(s.tagline)}</span></span>
      </a>
      <div class="soc">${waLink}${igLink}</div>
    </div>
    <nav class="main">
      ${nav.map(([k, l, h]) => `<a href="${h}" class="${k === page ? 'on' : ''}">${l}</a>`).join('')}
    </nav>`;
  const ftr = $('#ftr');
  if (ftr) ftr.innerHTML = `<div class="ft"><div class="ft-c">\u00A9 ${new Date().getFullYear()} ${esc(s.footerText || s.siteName)}</div><div class="ft-l"><a href="legal.html?p=terms">Terms &amp; Conditions</a><a href="legal.html?p=privacy">Privacy</a><a href="enquire.html">Contact</a></div></div>`;
}

// ---------- like + share ----------
const HEART = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 4.8 6.3 4.8c2 0 3.5 1 4.4 2.5.4.6 1 .6 1.4 0 .9-1.5 2.4-2.5 4.4-2.5 3.6 0 5.4 3.6 3.9 7C19.5 16.4 12 21 12 21z"/></svg>';
const SHARE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.3M8.3 13.2l7.4 4.3"/></svg>';
function likedSet() { try { return new Set(JSON.parse(localStorage.getItem('ws_likes') || '[]')); } catch (_) { return new Set(); } }
function pubToast(msg) {
  let t = $('#pubToast'); if (!t) { t = document.createElement('div'); t.id = 'pubToast'; t.className = 'pub-toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(pubToast.t); pubToast.t = setTimeout(() => t.classList.remove('show'), 2200);
}
const likesOff = (s) => String((s || {}).likeCounts || '').trim().toLowerCase() === 'off';
// Shared like counts use a free public counter (Abacus). No database of our own. If it is unreachable the count is simply hidden.
const LIKE_API = 'https://abacus.jasoncameron.dev';
const likeNs = (s) => {
  const raw = (s && s.likeNs) || ('ws-' + location.hostname.split('.')[0] + '-' + (location.pathname.split('/').filter(Boolean)[0] || 'home').replace(/\.html?$/, ''));
  return String(raw).toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 60);
};
const likeApi = async (path) => { const r = await fetch(`${LIKE_API}/${path}`); if (!r.ok) throw new Error('x'); const j = await r.json(); return +j.value || 0; };
const setLC = (root, id, v) => { root.querySelectorAll(`[data-lc="${id}"]`).forEach((el) => (el.textContent = v > 0 ? v : '')); };
function loadLikeCounts(root, list, s) {
  if (likesOff(s)) return;
  list.forEach((st) => likeApi(`get/${likeNs(s)}/${st.id}`).then((v) => setLC(root, st.id, v)).catch(() => {}));
}
const actionsHTML = (st) => { const l = likedSet().has(st.id); return `<button class="act" data-share="${st.id}">${SHARE}<span>Share</span></button><button class="act like ${l ? 'liked' : ''}" data-like="${st.id}">${HEART}<span>${l ? 'Liked' : 'Like'}</span><em class="lc" data-lc="${st.id}"></em></button>`; };
// Likes are remembered in this visitor's browser (and counted once in the shared counter); Share uses the phone's share sheet (or copies the link).
function bindActions(root, list, s) {
  root.addEventListener('click', async (e) => {
    const lk = e.target.closest('[data-like]'), sh = e.target.closest('[data-share]');
    if (lk) {
      const set = likedSet(), id = lk.dataset.like, shared = !likesOff(s);
      if (shared && set.has(id)) { pubToast('Thank you for the love!'); return; }  // a counted like is not taken back
      set.has(id) ? set.delete(id) : set.add(id);
      try { localStorage.setItem('ws_likes', JSON.stringify([...set])); } catch (_) {}
      const on = set.has(id); lk.classList.toggle('liked', on); lk.querySelector('span').textContent = on ? 'Liked' : 'Like';
      if (on && shared) {
        const em = lk.querySelector('.lc'), cur = parseInt(em.textContent, 10) || 0; setLC(root, id, cur + 1);
        likeApi(`hit/${likeNs(s)}/${id}`).then((v) => setLC(root, id, v)).catch(() => {});
      }
    }
    if (sh) {
      const st = list.find((x) => x.id === sh.dataset.share); if (!st) return;
      const url = new URL(window.__sharePages ? 'share/' + st.slug + '.html' : 'story.html?s=' + encodeURIComponent(st.slug), location.href).href;
      if (navigator.share) { try { await navigator.share({ title: st.title, text: st.title, url }); } catch (_) {} return; }
      try { await navigator.clipboard.writeText(url); pubToast('Link copied'); } catch (_) { prompt('Copy this link', url); }
    }
  });
}
const excerpt = (t, n = 150) => { t = String(t || '').trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '...' : t; };
