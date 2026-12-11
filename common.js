const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// All paths are RELATIVE so the site works at https://user.github.io/repo-name/
const DEFAULT_SETTINGS = {
  "siteName": "Your Name",
  "tagline": "Wedding Photographer",
  "heroTitle": "You Feel. I Focus. We Frame.",
  "heroText": "A wedding is the validation of love and a chronological record of a couple's journey. I photograph the in-between moments, the quiet glances and the loud laughter, so you can relive them for a lifetime.",
  "heroQuote": "We are creating fiction out of reality.",
  "storiesHeading": "Real Love Stories",
  "aboutTitle": "About",
  "aboutText": "Hi, I'm a documentary-style wedding photographer. Tell me about your story, your people and your dream day, and let's make something timeless together.",
  "aboutImage": "",
  "email": "hello@example.com",
  "phone": "",
  "instagram": "https://instagram.com/",
  "formEndpoint": ""
};
// If data/site.json does not exist yet (before the first publish), fall back to defaults.
async function loadSite() {
  let d = { settings: {}, stories: [] };
  try {
    const r = await fetch('data/site.json?t=' + Date.now(), { cache: 'no-store' });
    if (r.ok) d = await r.json();
  } catch (_) {}
  d.settings = { ...DEFAULT_SETTINGS, ...(d.settings || {}) }; d.stories = d.stories || [];
  return d;
}
const coverOf = (s) => s.images.find((i) => i.id === s.cover) || s.images[0];
const shown = (d) => d.stories.filter((s) => s.published && s.images.length);
function applyChrome(s) {
  const logo = $('#logo');
  if (logo) logo.innerHTML = `${esc(s.siteName)}<small>${esc(s.tagline)}</small>`;
  const copy = $('#copy'); if (copy) copy.textContent = `${new Date().getFullYear()} ${s.siteName}`;
  const ig = $('#ig'); if (ig) { if (s.instagram) ig.href = s.instagram; else ig.remove(); }
  const mb = $('#menuBtn'), nav = $('#nav');
  mb && mb.addEventListener('click', () => nav.classList.toggle('open'));
  nav && nav.addEventListener('click', (e) => e.target.closest('a') && nav.classList.remove('open'));
}
