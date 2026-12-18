/* Static admin: edits data/site.json + images/ in your GitHub repo using the GitHub API (one commit per publish). */
const view = $('#view');
let tab = 'stories', cfg = null, data = null, orig = '', current = null;
const pending = new Map(); // repo path -> { b64, url }  (new images not yet published)
const kept = new Map();    // repo path -> local preview url (so photos still show before GitHub finishes deploying)
const API = (() => { try { return localStorage.getItem('gh_api') || 'https://api.github.com'; } catch (_) { return 'https://api.github.com'; } })();
const store = {
  get() { try { return JSON.parse(localStorage.getItem('ws_cfg') || 'null'); } catch (_) { return null; } },
  set(v) { try { v ? localStorage.setItem('ws_cfg', JSON.stringify(v)) : localStorage.removeItem('ws_cfg'); } catch (_) {} },
};
const uid = () => Math.random().toString(36).slice(2, 10);
const slugify = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'story';
const uniqueSlug = (base, exceptId) => { let s = slugify(base), n = 2; while (data.stories.some((x) => x.slug === s && x.id !== exceptId)) s = `${slugify(base)}-${n++}`; return s; };
function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = 'toast'), 3000); }

// ---------- GitHub API ----------
async function gh(path, opts = {}) {
  const r = await fetch(API + path, {
    ...opts, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
  });
  if (!r.ok) {
    let m = ''; try { m = (await r.json()).message; } catch (_) {}
    if (r.status === 401) throw new Error('Token is invalid or expired. Disconnect and connect again.');
    if (r.status === 403 || r.status === 404) throw new Error(`GitHub says "${m || r.status}". Check the repository name and that the token has Contents: Read and write.`);
    throw new Error(m || 'GitHub error ' + r.status);
  }
  return opts.raw ? r : r.json();
}
const repoPath = () => `/repos/${cfg.owner}/${cfg.repo}`;
const toB64 = (str) => { const b = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };

async function connect(c) {
  cfg = c;
  const repo = await gh(repoPath());
  if (repo.permissions && !repo.permissions.push) throw new Error('This token cannot write to the repository.');
  cfg.branch = repo.default_branch || 'main';
  let raw;
  try { raw = await (await gh(`${repoPath()}/contents/data/site.json?ref=${cfg.branch}&t=${Date.now()}`, { raw: true, headers: { Accept: 'application/vnd.github.raw+json' } })).text(); } catch (e) { raw = null; }
  data = raw ? JSON.parse(raw) : { settings: {}, stories: [] };
  data.stories = data.stories || []; data.settings = mergeSettings(data.settings);
  data.packages = data.packages || JSON.parse(JSON.stringify(DEFAULT_PACKAGES)); data.faqs = data.faqs || JSON.parse(JSON.stringify(DEFAULT_FAQS)); data.reviews = data.reviews || []; data.portraits = data.portraits || [];
  orig = JSON.stringify(data); pending.clear();
  store.set({ owner: cfg.owner, repo: cfg.repo, token: cfg.token });
}

// ---------- image processing (resize in the browser) ----------
const blobToB64 = (blob) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result.split(',')[1]); fr.readAsDataURL(blob); });
async function resized(bmp, max, q) {
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', q));
  return { b64: await blobToB64(blob), url: URL.createObjectURL(blob), w: c.width, h: c.height };
}
async function processImage(file, folder) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const name = Date.now().toString(36) + uid();
  const full = await resized(bmp, 2200, 0.86), thumb = await resized(bmp, 1200, 0.82), small = await resized(bmp, 600, 0.78);
  const fp = `images/${folder}/${name}.jpg`, tp = `images/${folder}/t-${name}.jpg`, sp = `images/${folder}/s-${name}.jpg`;
  pending.set(fp, full); pending.set(tp, thumb); pending.set(sp, small);
  return { id: uid(), full: fp, thumb: tp, small: sp, w: thumb.w, h: thumb.h, caption: '' };
}
const src = (p) => (pending.get(p) ? pending.get(p).url : kept.get(p) || p);

// ---------- sitemap.xml + robots.txt (rebuilt on every publish, so new stories are listed for Google) ----------
const siteBase = () => {
  let u = String(data.settings.siteUrl || '').trim();
  if (!u) u = cfg.repo.toLowerCase() === `${cfg.owner.toLowerCase()}.github.io` ? `https://${cfg.owner}.github.io/` : `https://${cfg.owner}.github.io/${cfg.repo}/`;
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  return u.replace(/\/*$/, '/');
};
const xmlEsc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function sitemapXml() {
  const b = siteBase(), d = new Date().toISOString().slice(0, 10);
  const pages = ['', 'portraits.html', 'stories.html', 'packages.html', 'about.html', 'enquire.html', ...data.stories.filter((s) => s.published && s.images.length).map((s) => 'story.html?s=' + encodeURIComponent(s.slug))];
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + pages.map((p) => `  <url><loc>${xmlEsc(b + p)}</loc><lastmod>${d}</lastmod></url>`).join('\n') + '\n</urlset>\n';
}
const robotsTxt = () => `User-agent: *\nAllow: /\n\nSitemap: ${siteBase()}sitemap.xml\n`;

// ---------- share pages: share/<slug>.html carries the photo + title preview for WhatsApp, then sends the visitor to the story ----------
function shareHtml(st) {
  const b = siteBase(), e = xmlEsc, name = data.settings.siteName || 'Wedding Stories', c = coverOf(st);
  const title = `${st.title} | ${name}`;
  const desc = String(st.description || '').replace(/\s+/g, ' ').trim().slice(0, 160) || [st.location, st.date].filter(Boolean).join(', ') || name;
  const target = `story.html?s=${encodeURIComponent(st.slug)}`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)}</title>
<meta name="description" content="${e(desc)}">
<meta name="robots" content="noindex,follow">
<link rel="canonical" href="${e(b + target)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="${e(name)}">
<meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(desc)}">
<meta property="og:url" content="${e(b + 'share/' + st.slug + '.html')}"><meta property="og:image" content="${e(b + sm(c))}">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=../${e(target)}">
<script>location.replace(${JSON.stringify('../' + target)})</script>
</head><body><p><a href="../${e(target)}">Open ${e(st.title)}</a></p></body></html>
`;
}

// ---------- dirty state / publish ----------
const isDirty = () => JSON.stringify(data) !== orig || pending.size > 0;
function paintState() {
  const d = isDirty(); $('#publish').disabled = !d;
  $('#state').innerHTML = d ? '<span class="dirty">Unpublished changes</span>' : '<span class="clean">&#10003; Everything is published</span>';
}
addEventListener('beforeunload', (e) => { if (cfg && isDirty()) { e.preventDefault(); e.returnValue = ''; } });
const pathsOf = (d) => {
  const set = new Set();
  d.stories.forEach((s) => { s.images.forEach((i) => { set.add(i.full); set.add(i.thumb); if (i.small) set.add(i.small); }); if (s.banner) set.add(s.banner); });
  if (d.settings.aboutImage) set.add(d.settings.aboutImage);
  if (d.settings.enquireImage) set.add(d.settings.enquireImage);
  if (d.settings.logo) set.add(d.settings.logo);
  (d.reviews || []).forEach((r) => { if (r.photo) set.add(r.photo); });
  (d.portraits || []).forEach((c) => (c.images || []).forEach((i) => { set.add(i.full); set.add(i.thumb); if (i.small) set.add(i.small); }));
  return set;
};
function busy(show, title, pct, msg) {
  $('#busy').hidden = !show; if (!show) return;
  $('#busyTitle').textContent = title || 'Working...'; $('#busyBar').style.width = (pct || 0) + '%'; $('#busyMsg').textContent = msg || '';
}
async function publish() {
  try {
    busy(true, 'Publishing...', 2, 'Reading repository');
    const ref = await gh(`${repoPath()}/git/ref/heads/${cfg.branch}`);
    const parent = ref.object.sha;
    const commit = await gh(`${repoPath()}/git/commits/${parent}`);
    const entries = []; const files = [...pending.entries()]; let done = 0;
    const total = files.length + 1;
    // upload new images (4 at a time)
    let idx = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (idx < files.length) {
        const [path, f] = files[idx++];
        const b = await gh(`${repoPath()}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: f.b64, encoding: 'base64' }) });
        entries.push({ path, mode: '100644', type: 'blob', sha: b.sha });
        busy(true, 'Publishing...', 5 + (++done / total) * 80, `Uploaded ${done} of ${files.length} image files`);
      }
    }));
    data.sharePages = true;
    const json = await gh(`${repoPath()}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: toB64(JSON.stringify(data, null, 2)), encoding: 'base64' }) });
    entries.push({ path: 'data/site.json', mode: '100644', type: 'blob', sha: json.sha });
    for (const [path, text] of [['sitemap.xml', sitemapXml()], ['robots.txt', robotsTxt()]]) {
      const sb = await gh(`${repoPath()}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: toB64(text), encoding: 'base64' }) });
      entries.push({ path, mode: '100644', type: 'blob', sha: sb.sha });
    }
    const want = new Set();
    data.stories.filter((s) => s.published && s.images.length).forEach((st) => { want.add(st.slug + '.html'); entries.push({ path: 'share/' + st.slug + '.html', mode: '100644', type: 'blob', content: shareHtml(st) }); });
    let have = []; try { have = (await gh(`${repoPath()}/contents/share?ref=${cfg.branch}`)).filter((x) => x.type === 'file').map((x) => x.name); } catch (_) {}
    have.forEach((n) => { if (!want.has(n)) entries.push({ path: 'share/' + n, mode: '100644', type: 'blob', sha: null }); });
    // delete files that are no longer used
    const before = pathsOf(JSON.parse(orig)), after = pathsOf(data);
    before.forEach((p) => { if (!after.has(p) && p.startsWith('images/')) entries.push({ path: p, mode: '100644', type: 'blob', sha: null }); });
    busy(true, 'Publishing...', 90, 'Saving commit');
    const tree = await gh(`${repoPath()}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: commit.tree.sha, tree: entries }) });
    const nc = await gh(`${repoPath()}/git/commits`, { method: 'POST', body: JSON.stringify({ message: 'Update stories via admin', tree: tree.sha, parents: [parent] }) });
    await gh(`${repoPath()}/git/refs/heads/${cfg.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: nc.sha }) });
    pending.forEach((f, p) => kept.set(p, f.url));
    pending.clear(); orig = JSON.stringify(data);
    busy(false); paintState(); render();
    toast('Published! Your site updates in about a minute.');
  } catch (e) { busy(false); toast(e.message, true); }
}
$('#publish').onclick = publish;

// ---------- connect screen ----------
function guessRepo() {
  const m = location.hostname.match(/^([^.]+)\.github\.io$/);
  return m ? { owner: m[1], repo: location.pathname.split('/').filter(Boolean)[0] || m[1] + '.github.io' } : {};
}
async function boot() {
  const saved = store.get();
  if (saved) { try { await connect(saved); return showApp(); } catch (e) { toast(e.message, true); } }
  const g = guessRepo();
  $('#cOwner').value = (saved && saved.owner) || g.owner || ''; $('#cRepo').value = (saved && saved.repo) || g.repo || '';
  $('#setup').hidden = false; $('#app').hidden = true;
}
$('#cGo').onclick = async () => {
  $('#cErr').textContent = ''; $('#cGo').disabled = true;
  try { await connect({ owner: $('#cOwner').value.trim(), repo: $('#cRepo').value.trim(), token: $('#cToken').value.trim() }); showApp(); }
  catch (e) { $('#cErr').textContent = e.message; }
  $('#cGo').disabled = false;
};
function showApp() { $('#setup').hidden = true; $('#app').hidden = false; paintState(); render(); }
$('#logout').onclick = () => { if (isDirty() && !confirm('You have unpublished changes. Disconnect anyway?')) return; store.set(null); location.reload(); };
document.querySelectorAll('#tabs [data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; current = null; render(); }));
$('#backTop').onclick = () => { current = null; render(); };
function paintHeader() {
  $('#tabs').hidden = !!current; $('#backTop').hidden = !current;
  $('#crumb').textContent = current ? current.title : 'Admin';
  document.querySelectorAll('#tabs [data-tab]').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab));
  window.scrollTo(0, 0);
}
function render() { paintState(); paintHeader(); ({ stories: renderStories, portraits: renderPortraits, packages: renderPackages, reviews: renderReviews, visitors: renderVisitors, settings: renderSettings })[tab](); }
function changed() { paintState(); }

// ---------- sortable helper ----------
function makeSortable(box, sel, onSave, getId, onClick) {
  let dragged = null;
  box.addEventListener('dragstart', (e) => { dragged = e.target.closest(sel); if (!dragged) return; dragged.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'x'); });
  box.addEventListener('dragend', () => { if (dragged) dragged.classList.remove('drag'); dragged = null; });
  box.addEventListener('dragover', (e) => {
    if (!dragged) return; e.preventDefault();
    const over = e.target.closest(sel); if (!over || over === dragged) return;
    const r = over.getBoundingClientRect();
    box.insertBefore(dragged, ((e.clientX - r.left) / r.width > 0.5 || (e.clientY - r.top) / r.height > 0.85) ? over.nextSibling : over);
  });
  box.addEventListener('drop', (e) => { if (!dragged) return; e.preventDefault(); onSave([...box.querySelectorAll(sel)].map(getId)); });
  if (onClick) box.addEventListener('click', (e) => { const el = e.target.closest(sel); if (el && !e.target.closest('button,input')) onClick(el); });
}
const reorder = (arr, ids) => { const m = new Map(arr.map((x) => [x.id, x])); const out = ids.map((i) => m.get(i)).filter(Boolean); arr.forEach((x) => { if (!out.includes(x)) out.push(x); }); arr.splice(0, arr.length, ...out); };

// ---------- stories list ----------
function renderStories() {
  if (current) return drawStory();
  view.innerHTML = `
    <div class="bar"><div><h2>Stories</h2><div class="sub">Each story is a folder of photos shown on your site.</div></div><button class="btn" id="newBtn">+ New story</button></div>
    <div class="panel" id="newPanel" hidden>
      <div class="row2"><div><label>Title (e.g. Trisha x Nihaal) *</label><input id="nTitle"></div><div><label>Location</label><input id="nLoc" placeholder="Hyderabad"></div></div>
      <div class="row2"><div><label>Date</label><input id="nDate" placeholder="May 2021"></div><div></div></div>
      <label>Short description</label><textarea id="nDesc"></textarea>
      <div style="margin-top:14px"><button class="btn" id="createBtn">Create &amp; add photos</button> <button class="btn ghost" id="cancelNew">Cancel</button></div>
    </div>
    ${data.stories.length ? '<div class="cards" id="cards"></div><div class="hint">Use the &#8249; &#8250; buttons on a card (or drag on a computer) to change the order on the site. Remember to press "Publish changes".</div>' : '<div class="panel">No stories yet. Click "New story" to begin.</div>'}`;
  $('#newBtn').onclick = () => { $('#newPanel').hidden = false; $('#nTitle').focus(); };
  $('#cancelNew').onclick = () => ($('#newPanel').hidden = true);
  $('#createBtn').onclick = () => {
    const title = $('#nTitle').value.trim(); if (!title) return toast('Title is required', true);
    const s = { id: uid(), slug: uniqueSlug(title), title, location: $('#nLoc').value.trim(), date: $('#nDate').value.trim(), description: $('#nDesc').value.trim(), published: true, cover: null, images: [] };
    data.stories.unshift(s); current = s; changed(); render();
  };
  const box = $('#cards'); if (!box) return;
  box.innerHTML = data.stories.map((s) => { const c = coverOf(s); return `<div class="card" draggable="true" data-id="${s.id}">
      <span class="mvrow"><button data-mvs="${s.id}" data-dir="-1" title="Move earlier">&#8249;</button><button data-mvs="${s.id}" data-dir="1" title="Move later">&#8250;</button></span>
      <span class="badge ${s.published ? '' : 'draft'}">${s.published ? (s.featured ? '&#9733; Featured' : 'Published') : 'Draft'}</span>
      <div class="th" style="${c ? `background-image:url('${src(c.small || c.thumb)}')` : ''}">${c ? '' : 'No photos yet'}</div>
      <div class="info"><b>${esc(s.title)}</b><small>${esc(s.location || '')}${s.location ? ' &middot; ' : ''}${s.images.length} photo${s.images.length === 1 ? '' : 's'}</small></div></div>`; }).join('');
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-mvs]'); if (!b) return; const i = data.stories.findIndex((x) => x.id === b.dataset.mvs), j = i + +b.dataset.dir; if (j < 0 || j >= data.stories.length) return; [data.stories[i], data.stories[j]] = [data.stories[j], data.stories[i]]; changed(); renderStories(); });
  makeSortable(box, '.card', (ids) => { reorder(data.stories, ids); changed(); }, (el) => el.dataset.id, (el) => { current = data.stories.find((s) => s.id === el.dataset.id); render(); });
}

// ---------- single story ----------
function drawStory() {
  const s = current;
  view.innerHTML = `
    <div class="bar"><div><h2>${esc(s.title)}</h2><div class="sub">story.html?s=${esc(s.slug)}</div></div>
      <div><button class="btn ghost" id="pubBtn">${s.published ? 'Unpublish (hide)' : 'Show on site'}</button> <button class="btn danger" id="delStory">Delete story</button></div></div>
    <div class="panel">
      <div class="row2"><div><label>Title</label><input id="fTitle" value="${esc(s.title)}"></div><div><label>Location</label><input id="fLoc" value="${esc(s.location)}"></div></div>
      <div class="row2"><div><label>Date</label><input id="fDate" value="${esc(s.date)}"></div><div></div></div>
      <label>Description</label><textarea id="fDesc">${esc(s.description)}</textarea>
      <label class="chk"><input type="checkbox" id="fFeat" ${s.featured ? 'checked' : ''}><span>&#9733; Featured: show this story on the Home page</span></label>
      <div class="hint" style="margin-top:2px">If you tick one or more stories, Home shows only the featured ones. If none are ticked, Home shows all stories. The Stories page always shows all.</div>
    </div>
    <div class="panel">
      <h3 style="margin-bottom:4px">Cover image</h3><div class="sub" style="margin-bottom:12px">Wide banner shown on the Stories page and top of the story. If empty, the starred photo is used.</div>
      <div class="bn">${s.banner ? `<img src="${src(s.banner)}" alt="">` : ''}<div><input type="file" id="bnFile" accept="image/*"> ${s.banner ? '<button class="btn ghost sm" id="bnRm" style="margin-top:8px">Remove cover image</button>' : ''}</div></div>
    </div>
    <div class="panel">
      <h3 style="margin-bottom:12px">Photos (${s.images.length})</h3>
      <div class="drop" id="drop">Drag &amp; drop photos here, or click to choose<input type="file" id="file" accept="image/*" multiple hidden></div>
      <div class="progress" id="prog" hidden><i></i></div>
      <div class="grid" id="grid"></div>
      <div class="hint">Photos are resized automatically in your browser. Use &#8249; &#8250; to change order (or drag on a computer) &middot; &#9733; sets the cover &middot; then press "Publish changes".</div>
    </div>`;
  const bind = (id, key) => ($(id).oninput = (e) => { s[key] = e.target.value; if (key === 'title') { s.slug = uniqueSlug(e.target.value || 'story', s.id); $('#crumb').textContent = s.title; } changed(); });
  bind('#fTitle', 'title'); bind('#fLoc', 'location'); bind('#fDate', 'date'); bind('#fDesc', 'description');
  $('#fFeat').onchange = (e) => { s.featured = e.target.checked; changed(); };
  $('#pubBtn').onclick = () => { s.published = !s.published; changed(); drawStory(); };
  $('#delStory').onclick = () => {
    if (!confirm(`Delete "${s.title}" and all its photos? (Takes effect when you publish.)`)) return;
    data.stories = data.stories.filter((x) => x !== s); s.images.forEach((i) => { pending.delete(i.full); pending.delete(i.thumb); if (i.small) pending.delete(i.small); }); if (s.banner) pending.delete(s.banner);
    current = null; changed(); render();
  };
  $('#bnFile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
      const r = await resized(bmp, 1600, 0.84), p = `images/${s.id}/banner-${Date.now().toString(36)}${uid()}.jpg`;
      if (s.banner) pending.delete(s.banner); pending.set(p, r); s.banner = p; changed(); drawStory();
    } catch (_) { toast('Could not read that image', true); }
  };
  const bnRm = $('#bnRm'); if (bnRm) bnRm.onclick = () => { pending.delete(s.banner); s.banner = ''; changed(); drawStory(); };
  drawGrid(); setupUpload();
}
function drawGrid() {
  const s = current, old = $('#grid'), grid = old.cloneNode(false); old.replaceWith(grid); const cov = (coverOf(s) || {}).id;
  grid.innerHTML = s.images.map((im) => `<div class="img" draggable="true" data-id="${im.id}">
      ${im.id === cov ? '<span class="star">&#9733; Cover</span>' : ''}${pending.has(im.full) ? '<span class="new">NEW</span>' : ''}
      <img src="${src(im.small || im.thumb)}" alt="" loading="lazy" draggable="false">
      <input placeholder="Caption (optional)" value="${esc(im.caption)}" data-cap="${im.id}">
      <div class="tools"><button data-mv="${im.id}" data-dir="-1" title="Move earlier">&#8249;</button><button data-cover="${im.id}" title="Set as cover">&#9733;</button><button data-del="${im.id}" title="Delete">&#128465;</button><button data-mv="${im.id}" data-dir="1" title="Move later">&#8250;</button></div></div>`).join('');
  grid.onclick = (e) => {
    const c = e.target.closest('[data-cover]'), d = e.target.closest('[data-del]'), mv = e.target.closest('[data-mv]');
    if (mv) { const i = s.images.findIndex((x) => x.id === mv.dataset.mv), j = i + +mv.dataset.dir; if (j >= 0 && j < s.images.length) { [s.images[i], s.images[j]] = [s.images[j], s.images[i]]; changed(); drawGrid(); } return; }
    if (c) { s.cover = c.dataset.cover; changed(); drawGrid(); }
    if (d) { const i = s.images.findIndex((x) => x.id === d.dataset.del); const [im] = s.images.splice(i, 1); pending.delete(im.full); pending.delete(im.thumb); if (im.small) pending.delete(im.small); if (s.cover === im.id) s.cover = null; changed(); drawStory(); }
  };
  grid.oninput = (e) => { const i = e.target.closest('[data-cap]'); if (i) { s.images.find((x) => x.id === i.dataset.cap).caption = i.value; changed(); } };
  makeSortable(grid, '.img', (ids) => { reorder(s.images, ids); changed(); }, (el) => el.dataset.id);
}
function setupUpload() {
  const drop = $('#drop'), file = $('#file');
  drop.onclick = () => file.click();
  file.onchange = () => upload([...file.files]);
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => upload([...e.dataTransfer.files]));
}
async function upload(files) {
  const s = current; files = files.filter((f) => f.type.startsWith('image/'));
  if (!files.length) return toast('No image files selected', true);
  const prog = $('#prog'), bar = $('i', prog); prog.hidden = false; bar.style.width = '0'; let ok = 0;
  for (let i = 0; i < files.length; i++) {
    try { s.images.push(await processImage(files[i], s.id)); ok++; } catch (e) { toast(`Could not read ${files[i].name}`, true); }
    bar.style.width = ((i + 1) / files.length) * 100 + '%';
  }
  changed(); drawStory(); toast(`Added ${ok} photo(s). Press "Publish changes" to put them online.`);
}

// ---------- settings ----------
const FIELDS = [
  ['siteName', 'Site / photographer name'], ['tagline', 'Tagline (under logo)'], ['heroTitle', 'Home headline'], ['heroText', 'Home intro paragraph', 'ta'],
  ['heroQuote', 'Highlighted quote'], ['storiesHeading', 'Stories section heading'], ['storiesSubtitle', 'Stories section sub-heading'], ['aboutTitle', 'About title'], ['aboutText', 'About text', 'ta'],
  ['email', 'Contact email'], ['phone', 'Phone'], ['instagram', 'Instagram URL'], ['footerText', 'Footer text (after the year)'], ['enquiryEvents', 'Enquiry form: event types (one per line)', 'ta'], ['enquiryBudgets', 'Enquiry form: budget ranges (one per line, leave empty to hide the budget question)', 'ta'], ['enquiryHeard', 'Enquiry form: "How did you find me?" options (one per line)', 'ta'], ['packagesIntro', 'Packages page: intro text under the heading', 'ta'], ['reviewsHeading', 'Love Notes heading (Home page)'], ['reviewsSubtitle', 'Love Notes sub-heading'], ['siteUrl', 'Website address for Google (optional, e.g. https://weddingstoriesjaipur.com/ ). Leave empty to use the GitHub address'], ['likeCounts', 'Shared like counts: type off to turn them off (leave empty to keep them on)'], ['likeNs', 'Advanced: like counter name. Leave empty. Fill only if you move to your own domain and want to keep old like counts'], ['termsText', 'Terms & Conditions page text (blank line = new paragraph; a line starting with # is a heading; {siteName} and {email} fill in automatically)', 'tall'], ['privacyText', 'Privacy page text (same rules as above)', 'tall'], ['whatsapp', 'WhatsApp number for enquiries, with country code, digits only (e.g. 919876543210)'], ['formEndpoint', 'Form service URL (optional, e.g. Formspree). Leave empty to use visitors\' email app'],
];
function renderSettings() {
  const s = data.settings;
  view.innerHTML = `<h2>Site settings</h2><div class="sub">Text shown on your public website.</div>
    <div class="panel">${FIELDS.map(([k, l, t]) => `<label>${l}</label>${t ? `<textarea data-k="${k}"${t === 'tall' ? ' style="min-height:300px"' : ''}>${esc(s[k])}</textarea>` : `<input data-k="${k}" value="${esc(s[k])}">`}`).join('')}</div>
    <div class="panel"><h3>Logo (shown in the header)</h3>${s.logo ? `<img src="${src(s.logo)}" style="width:90px;height:90px;object-fit:cover;border-radius:50%;margin:12px 0;display:block">` : '<p class="hint">No logo set.</p>'}
    <input type="file" id="logoFile" accept="image/*" style="margin-top:10px"> ${s.logo ? '<button class="btn ghost sm" id="rmLogo">Remove</button>' : ''}</div>
    <div class="panel"><h3>About photo</h3>${s.aboutImage ? `<img src="${src(s.aboutImage)}" style="max-width:220px;border-radius:8px;margin:12px 0;display:block">` : '<p class="hint">No photo set.</p>'}
    <input type="file" id="aboutFile" accept="image/*" style="margin-top:10px"> ${s.aboutImage ? '<button class="btn ghost sm" id="rmAbout">Remove</button>' : ''}</div>
    <div class="panel"><h3>Enquire page photo (optional)</h3><div class="sub" style="margin-bottom:0">Shown at the top of the Enquire page. Leave empty for no photo.</div>${s.enquireImage ? `<img src="${src(s.enquireImage)}" style="max-width:260px;border-radius:8px;margin:12px 0;display:block">` : ''}
    <input type="file" id="enqFile" accept="image/*" style="margin-top:10px"> ${s.enquireImage ? '<button class="btn ghost sm" id="rmEnq">Remove</button>' : ''}</div>`;
  view.oninput = (e) => { const k = e.target.dataset.k; if (k) { s[k] = e.target.value; changed(); } };
  $('#aboutFile').onchange = async (e) => {
    if (!e.target.files[0]) return;
    const bmp = await createImageBitmap(e.target.files[0], { imageOrientation: 'from-image' });
    const r = await resized(bmp, 1600, 0.85), p = `images/_site/about-${Date.now().toString(36)}.jpg`;
    pending.set(p, r); s.aboutImage = p; changed(); renderSettings();
  };
  $('#logoFile').onchange = async (e) => {
    if (!e.target.files[0]) return;
    const bmp = await createImageBitmap(e.target.files[0], { imageOrientation: 'from-image' });
    const r = await resized(bmp, 600, 0.9), p = `images/_site/logo-${Date.now().toString(36)}.jpg`;
    pending.set(p, r); s.logo = p; changed(); renderSettings();
  };
  const rl = $('#rmLogo'); if (rl) rl.onclick = () => { pending.delete(s.logo); s.logo = ''; changed(); renderSettings(); };
  const rm = $('#rmAbout'); if (rm) rm.onclick = () => { pending.delete(s.aboutImage); s.aboutImage = ''; changed(); renderSettings(); };
  $('#enqFile').onchange = async (e) => {
    if (!e.target.files[0]) return;
    const bmp = await createImageBitmap(e.target.files[0], { imageOrientation: 'from-image' });
    const r = await resized(bmp, 1800, 0.84), p = `images/_site/enquire-${Date.now().toString(36)}.jpg`;
    if (s.enquireImage) pending.delete(s.enquireImage); pending.set(p, r); s.enquireImage = p; changed(); renderSettings();
  };
  const re = $('#rmEnq'); if (re) re.onclick = () => { pending.delete(s.enquireImage); s.enquireImage = ''; changed(); renderSettings(); };
}

// ---------- packages, FAQ, love notes (simple editable lists) ----------
const LISTS = {
  packages: { fields: [['name', 'Package name', 'i'], ['price', 'Price (optional, e.g. From \u20b91,50,000). Leave empty to show "Contact for details"', 'i'], ['tagline', 'Short line under the name (optional)', 'i'], ['features', 'What is included (one per line)', 't'], ['popular', 'Show the "Most popular" tag', 'c']], mk: () => ({ id: uid(), name: 'New package', price: '', tagline: '', features: '', popular: false }) },
  faqs: { fields: [['q', 'Question', 'i'], ['a', 'Answer', 't']], mk: () => ({ id: uid(), q: '', a: '' }) },
  reviews: { fields: [['names', 'Couple names (e.g. Trisha & Nihaal)', 'i'], ['place', 'Place (optional, e.g. Jaipur)', 'i'], ['text', 'Their words', 't'], ['photo', 'Photo (optional)', 'p']], mk: () => ({ id: uid(), names: '', place: '', text: '', photo: '' }) },
};
function drawList(key, mount) {
  const L = LISTS[key], arr = data[key], first = L.fields[0][0];
  const fld = (it, [k, lab, t]) => t === 'c' ? `<label class="chk"><input type="checkbox" data-f="${k}" ${it[k] ? 'checked' : ''}><span>${lab}</span></label>`
    : t === 'p' ? `<label>${lab}</label>${it.photo ? `<img class="rvp" src="${src(it.photo)}" alt="">` : ''}<div class="rvrow"><input type="file" accept="image/*" data-photo>${it.photo ? '<button class="btn ghost sm" data-act="rmphoto">Remove photo</button>' : ''}</div>`
    : `<label>${lab}</label>${t === 't' ? `<textarea data-f="${k}">${esc(it[k])}</textarea>` : `<input data-f="${k}" value="${esc(it[k])}">`}`;
  mount.innerHTML = arr.length ? arr.map((it, i) => `<div class="panel item" data-i="${i}"><div class="ihead"><b>${esc(it[first] || 'Untitled')}</b><span class="mvs"><button class="btn ghost sm" data-act="up" title="Move up">&#8593;</button><button class="btn ghost sm" data-act="down" title="Move down">&#8595;</button><button class="btn danger sm" data-act="del">Delete</button></span></div>${L.fields.map((f) => fld(it, f)).join('')}</div>`).join('') : '<div class="panel hint">Nothing here yet. Press the add button above.</div>';
  mount.oninput = (e) => { const f = e.target.dataset.f; if (!f) return; const box = e.target.closest('.item'), it = arr[+box.dataset.i]; it[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; if (f === first) $('b', box).textContent = it[f] || 'Untitled'; changed(); };
  mount.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const box = b.closest('.item'), i = +box.dataset.i, it = arr[i], a = b.dataset.act;
    if (a === 'del') { if (!confirm('Delete this item? (Takes effect when you publish.)')) return; if (it.photo) pending.delete(it.photo); arr.splice(i, 1); }
    else if (a === 'rmphoto') { pending.delete(it.photo); it.photo = ''; }
    else { const j = i + (a === 'up' ? -1 : 1); if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; }
    changed(); drawList(key, mount);
  };
  mount.onchange = async (e) => {
    if (e.target.dataset.photo === undefined || !e.target.files[0]) return;
    const it = arr[+e.target.closest('.item').dataset.i];
    try { const bmp = await createImageBitmap(e.target.files[0], { imageOrientation: 'from-image' }); const r = await resized(bmp, 600, 0.85), p = `images/_site/note-${Date.now().toString(36)}${uid()}.jpg`; if (it.photo) pending.delete(it.photo); pending.set(p, r); it.photo = p; changed(); drawList(key, mount); }
    catch (_) { toast('Could not read that image', true); }
  };
}
function renderPackages() {
  view.innerHTML = `<div class="bar"><div><h2>Packages</h2><div class="sub">Shown on the Packages page. Leave the price empty to show "Contact for details".</div></div><button class="btn" id="addPk">+ Add package</button></div><div id="pkList"></div>
    <div class="bar" style="margin-top:30px"><div><h2>FAQ</h2><div class="sub">Questions and answers shown below the packages.</div></div><button class="btn" id="addFq">+ Add question</button></div><div id="fqList"></div>
    <div class="hint">These starter packages and answers are only examples. Change them to match your real work, then press "Publish changes".</div>`;
  $('#addPk').onclick = () => { data.packages.push(LISTS.packages.mk()); changed(); drawList('packages', $('#pkList')); };
  $('#addFq').onclick = () => { data.faqs.push(LISTS.faqs.mk()); changed(); drawList('faqs', $('#fqList')); };
  drawList('packages', $('#pkList')); drawList('faqs', $('#fqList'));
}
function renderReviews() {
  view.innerHTML = `<div class="bar"><div><h2>Love Notes</h2><div class="sub">Reviews from your couples, shown on the Home page under Real Love Stories. With no notes, that section stays hidden. Please add only real reviews.</div></div><button class="btn" id="addRv">+ Add love note</button></div><div id="rvList"></div>`;
  $('#addRv').onclick = () => { data.reviews.push(LISTS.reviews.mk()); changed(); drawList('reviews', $('#rvList')); };
  drawList('reviews', $('#rvList'));
}

// ---------- portraits (page heading + sets of photos shown as slide strips) ----------
function drawPortraits(mount) {
  const arr = data.portraits;
  mount.innerHTML = arr.length ? arr.map((c, i) => `<div class="panel item" data-i="${i}">
    <div class="ihead"><b>${esc(c.title || 'Untitled set')}</b><span class="mvs"><button class="btn ghost sm" data-act="up" title="Move up">&#8593;</button><button class="btn ghost sm" data-act="down" title="Move down">&#8595;</button><button class="btn danger sm" data-act="del">Delete</button></span></div>
    <label>Heading</label><input data-f="title" value="${esc(c.title)}">
    <label>Description</label><textarea data-f="description">${esc(c.description)}</textarea>
    <label>Photos (${c.images.length})</label>
    <div class="drop" data-drop>Tap to add photos<input type="file" accept="image/*" multiple hidden data-up></div>
    <div class="grid">${c.images.map((im) => `<div class="img" data-id="${im.id}">${pending.has(im.full) ? '<span class="new">NEW</span>' : ''}<img src="${src(im.small || im.thumb)}" alt="" loading="lazy" draggable="false"><input placeholder="Caption (optional)" value="${esc(im.caption)}" data-cap="${im.id}"><div class="tools"><button data-imv="${im.id}" data-dir="-1" title="Move earlier">&#8249;</button><button data-idel="${im.id}" title="Delete">&#128465;</button><button data-imv="${im.id}" data-dir="1" title="Move later">&#8250;</button></div></div>`).join('')}</div>
  </div>`).join('') : '<div class="panel hint">No portrait sets yet. Press "+ Add portrait set".</div>';
  mount.oninput = (e) => {
    const t = e.target, box = t.closest('.item'); if (!box) return; const c = arr[+box.dataset.i];
    if (t.dataset.f) { c[t.dataset.f] = t.value; if (t.dataset.f === 'title') $('b', box).textContent = c.title || 'Untitled set'; changed(); }
    else if (t.dataset.cap) { c.images.find((x) => x.id === t.dataset.cap).caption = t.value; changed(); }
  };
  mount.onclick = (e) => {
    const box = e.target.closest('.item'); if (!box) return; const i = +box.dataset.i, c = arr[i];
    if (e.target.closest('[data-drop]') && !e.target.closest('input')) { $('[data-up]', box).click(); return; }
    const b = e.target.closest('[data-act]'), mv = e.target.closest('[data-imv]'), dl = e.target.closest('[data-idel]');
    if (b) {
      const a = b.dataset.act;
      if (a === 'del') { if (!confirm('Delete this portrait set and its photos? (Takes effect when you publish.)')) return; c.images.forEach((im) => { pending.delete(im.full); pending.delete(im.thumb); if (im.small) pending.delete(im.small); }); arr.splice(i, 1); }
      else { const j = i + (a === 'up' ? -1 : 1); if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; }
      changed(); drawPortraits(mount);
    } else if (mv) {
      const k = c.images.findIndex((x) => x.id === mv.dataset.imv), j = k + +mv.dataset.dir; if (j < 0 || j >= c.images.length) return;
      [c.images[k], c.images[j]] = [c.images[j], c.images[k]]; changed(); drawPortraits(mount);
    } else if (dl) {
      const k = c.images.findIndex((x) => x.id === dl.dataset.idel), [im] = c.images.splice(k, 1);
      pending.delete(im.full); pending.delete(im.thumb); if (im.small) pending.delete(im.small); changed(); drawPortraits(mount);
    }
  };
  mount.onchange = async (e) => {
    const t = e.target; if (t.dataset.up === undefined) return;
    const c = arr[+t.closest('.item').dataset.i], files = [...t.files].filter((f) => f.type.startsWith('image/')); if (!files.length) return;
    let ok = 0;
    for (let n = 0; n < files.length; n++) { toast(`Adding photo ${n + 1} of ${files.length}...`); try { c.images.push(await processImage(files[n], c.id)); ok++; } catch (_) { toast(`Could not read ${files[n].name}`, true); } }
    changed(); drawPortraits(mount); toast(`Added ${ok} photo(s). Press "Publish changes" to put them online.`);
  };
}
function renderPortraits() {
  const s = data.settings;
  view.innerHTML = `<div class="bar"><div><h2>Portraits</h2><div class="sub">The Portraits page. Each set has a heading, a description and photos that show as a slide strip people can swipe and tap to open.</div></div><button class="btn" id="addPt">+ Add portrait set</button></div>
    <div class="panel"><label>Page heading</label><input data-k="portraitsTitle" value="${esc(s.portraitsTitle)}"><label>Page intro text</label><textarea data-k="portraitsIntro">${esc(s.portraitsIntro)}</textarea></div>
    <div id="ptList"></div>`;
  view.oninput = (e) => { const k = e.target.dataset.k; if (k) { s[k] = e.target.value; changed(); } };
  $('#addPt').onclick = () => { data.portraits.push({ id: uid(), title: 'New portrait set', description: '', images: [] }); changed(); drawPortraits($('#ptList')); };
  drawPortraits($('#ptList'));
}

// ---------- visitors (free GoatCounter counter) ----------
function renderVisitors() {
  const s = data.settings;
  view.innerHTML = `<h2>Visitors</h2><div class="sub">See how many people visit your website. Free, no cookies, no personal data.</div>
    <div class="panel">
      <h3 style="margin-bottom:10px">One-time setup (3 minutes)</h3>
      <ol class="steps">
        <li>Open <a href="https://www.goatcounter.com/signup" target="_blank" rel="noopener">goatcounter.com/signup</a> and create a free account. Pick a short <b>site code</b>, for example <i>weddingstoriesjaipur</i>.</li>
        <li>Paste the site code below, then press <b>Publish changes</b>.</li>
        <li>After about a minute your site starts counting. Press the dashboard button to see visits, pages, countries, devices.</li>
      </ol>
      <label>GoatCounter site code</label><input id="gcCode" placeholder="weddingstoriesjaipur" value="${esc(s.goatcounter)}" autocapitalize="off" autocomplete="off">
      <div style="margin-top:16px"><a class="btn" id="gcOpen" target="_blank" rel="noopener">Open my visitor dashboard &nearr;</a></div>
      <div id="gcStat" class="hint" style="margin-top:14px"></div>
      <div class="hint">Visits from this browser (your own admin phone/computer) are not counted.</div>
    </div>`;
  const paint = () => {
    const c = String(s.goatcounter || '').trim().toLowerCase(), ok = /^[a-z0-9-]{2,40}$/.test(c), a = $('#gcOpen');
    a.classList.toggle('off', !ok); if (ok) a.href = `https://${c}.goatcounter.com`; else a.removeAttribute('href');
    const st = $('#gcStat'); st.textContent = '';
    if (!ok) return;
    clearTimeout(paint.t); paint.t = setTimeout(() => {
      fetch(`https://${c}.goatcounter.com/counter/TOTAL.json`).then((r) => r.json()).then((j) => { if (j && j.count != null) st.textContent = `Total visits so far: ${j.count}`; }).catch(() => { st.textContent = 'Open the dashboard to see your numbers.'; });
    }, 500);
  };
  $('#gcCode').oninput = (e) => { const v = e.target.value.trim().toLowerCase(), m = v.match(/([a-z0-9-]+)\.goatcounter\.com/); s.goatcounter = m ? m[1] : v.replace(/[^a-z0-9-]/g, ''); changed(); paint(); };
  paint();
}

try { localStorage.setItem('skipgc', 't'); } catch (_) {} // do not count the owner's own visits
boot();
