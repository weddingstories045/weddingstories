const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// All paths are RELATIVE so the site works at https://user.github.io/repo-name/
async function loadSite() {
  const r = await fetch('data/site.json?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('Could not load data/site.json');
  return r.json();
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
