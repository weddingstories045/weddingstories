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
  return { b64: await blobToB64(blob), url: URL.createObjectURL(blob) };
}
async function processImage(file, folder) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const name = Date.now().toString(36) + uid();
  const full = await resized(bmp, 2200, 0.86), thumb = await resized(bmp, 900, 0.82);
  const fp = `images/${folder}/${name}.jpg`, tp = `images/${folder}/t-${name}.jpg`;
  pending.set(fp, full); pending.set(tp, thumb);
  return { id: uid(), full: fp, thumb: tp, caption: '' };
}
const src = (p) => (pending.get(p) ? pending.get(p).url : kept.get(p) || p);

// ---------- dirty state / publish ----------
const isDirty = () => JSON.stringify(data) !== orig || pending.size > 0;
function paintState() {
  const d = isDirty(); $('#publish').disabled = !d;
  $('#state').innerHTML = d ? '<span class="dirty">Unpublished changes</span>' : '<span class="clean">&#10003; Everything is published</span>';
}
addEventListener('beforeunload', (e) => { if (cfg && isDirty()) { e.preventDefault(); e.returnValue = ''; } });
const pathsOf = (d) => {
  const set = new Set();
  d.stories.forEach((s) => { s.images.forEach((i) => { set.add(i.full); set.add(i.thumb); }); if (s.banner) set.add(s.banner); });
  if (d.settings.aboutImage) set.add(d.settings.aboutImage);
  if (d.settings.logo) set.add(d.settings.logo);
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
    const json = await gh(`${repoPath()}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: toB64(JSON.stringify(data, null, 2)), encoding: 'base64' }) });
    entries.push({ path: 'data/site.json', mode: '100644', type: 'blob', sha: json.sha });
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
function render() { paintState(); paintHeader(); ({ stories: renderStories, settings: renderSettings })[tab](); }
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
    ${data.stories.length ? '<div class="cards" id="cards"></div><div class="hint">Drag cards to change the order on the site. Remember to press "Publish changes".</div>' : '<div class="panel">No stories yet. Click "New story" to begin.</div>'}`;
  $('#newBtn').onclick = () => { $('#newPanel').hidden = false; $('#nTitle').focus(); };
  $('#cancelNew').onclick = () => ($('#newPanel').hidden = true);
  $('#createBtn').onclick = () => {
    const title = $('#nTitle').value.trim(); if (!title) return toast('Title is required', true);
    const s = { id: uid(), slug: uniqueSlug(title), title, location: $('#nLoc').value.trim(), date: $('#nDate').value.trim(), description: $('#nDesc').value.trim(), published: true, cover: null, images: [] };
    data.stories.unshift(s); current = s; changed(); render();
  };
  const box = $('#cards'); if (!box) return;
  box.innerHTML = data.stories.map((s) => { const c = coverOf(s); return `<div class="card" draggable="true" data-id="${s.id}">
      <span class="badge ${s.published ? '' : 'draft'}">${s.published ? 'Published' : 'Draft'}</span>
      <div class="th" style="${c ? `background-image:url('${src(c.thumb)}')` : ''}">${c ? '' : 'No photos yet'}</div>
      <div class="info"><b>${esc(s.title)}</b><small>${esc(s.location || '')}${s.location ? ' &middot; ' : ''}${s.images.length} photo${s.images.length === 1 ? '' : 's'}</small></div></div>`; }).join('');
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
      <div class="hint">Photos are resized automatically in your browser. Drag to reorder &middot; &#9733; sets the cover &middot; then press "Publish changes".</div>
    </div>`;
  const bind = (id, key) => ($(id).oninput = (e) => { s[key] = e.target.value; if (key === 'title') { s.slug = uniqueSlug(e.target.value || 'story', s.id); $('#crumb').textContent = s.title; } changed(); });
  bind('#fTitle', 'title'); bind('#fLoc', 'location'); bind('#fDate', 'date'); bind('#fDesc', 'description');
  $('#pubBtn').onclick = () => { s.published = !s.published; changed(); drawStory(); };
  $('#delStory').onclick = () => {
    if (!confirm(`Delete "${s.title}" and all its photos? (Takes effect when you publish.)`)) return;
    data.stories = data.stories.filter((x) => x !== s); s.images.forEach((i) => { pending.delete(i.full); pending.delete(i.thumb); }); if (s.banner) pending.delete(s.banner);
    current = null; changed(); render();
  };
  $('#bnFile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
      const r = await resized(bmp, 1800, 0.86), p = `images/${s.id}/banner-${Date.now().toString(36)}${uid()}.jpg`;
      if (s.banner) pending.delete(s.banner); pending.set(p, r); s.banner = p; changed(); drawStory();
    } catch (_) { toast('Could not read that image', true); }
  };
  const bnRm = $('#bnRm'); if (bnRm) bnRm.onclick = () => { pending.delete(s.banner); s.banner = ''; changed(); drawStory(); };
  drawGrid(); setupUpload();
}
function drawGrid() {
  const s = current, grid = $('#grid'), cov = (coverOf(s) || {}).id;
  grid.innerHTML = s.images.map((im) => `<div class="img" draggable="true" data-id="${im.id}">
      ${im.id === cov ? '<span class="star">&#9733; Cover</span>' : ''}${pending.has(im.full) ? '<span class="new">NEW</span>' : ''}
      <img src="${src(im.thumb)}" alt="" loading="lazy" draggable="false">
      <input placeholder="Caption (optional)" value="${esc(im.caption)}" data-cap="${im.id}">
      <div class="tools"><button data-cover="${im.id}" title="Set as cover">&#9733;</button><button data-del="${im.id}" title="Delete">&#128465;</button></div></div>`).join('');
  grid.onclick = (e) => {
    const c = e.target.closest('[data-cover]'), d = e.target.closest('[data-del]');
    if (c) { s.cover = c.dataset.cover; changed(); drawGrid(); }
    if (d) { const i = s.images.findIndex((x) => x.id === d.dataset.del); const [im] = s.images.splice(i, 1); pending.delete(im.full); pending.delete(im.thumb); if (s.cover === im.id) s.cover = null; changed(); drawStory(); }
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
  ['email', 'Contact email'], ['phone', 'Phone'], ['instagram', 'Instagram URL'], ['footerText', 'Footer text (after the year)'], ['whatsapp', 'WhatsApp number for enquiries, with country code, digits only (e.g. 919876543210)'], ['formEndpoint', 'Form service URL (optional, e.g. Formspree). Leave empty to use visitors\' email app'],
];
function renderSettings() {
  const s = data.settings;
  view.innerHTML = `<h2>Site settings</h2><div class="sub">Text shown on your public website.</div>
    <div class="panel">${FIELDS.map(([k, l, t]) => `<label>${l}</label>${t ? `<textarea data-k="${k}">${esc(s[k])}</textarea>` : `<input data-k="${k}" value="${esc(s[k])}">`}`).join('')}</div>
    <div class="panel"><h3>Logo (shown in the header)</h3>${s.logo ? `<img src="${src(s.logo)}" style="width:90px;height:90px;object-fit:cover;border-radius:50%;margin:12px 0;display:block">` : '<p class="hint">No logo set.</p>'}
    <input type="file" id="logoFile" accept="image/*" style="margin-top:10px"> ${s.logo ? '<button class="btn ghost sm" id="rmLogo">Remove</button>' : ''}</div>
    <div class="panel"><h3>About photo</h3>${s.aboutImage ? `<img src="${src(s.aboutImage)}" style="max-width:220px;border-radius:8px;margin:12px 0;display:block">` : '<p class="hint">No photo set.</p>'}
    <input type="file" id="aboutFile" accept="image/*" style="margin-top:10px"> ${s.aboutImage ? '<button class="btn ghost sm" id="rmAbout">Remove</button>' : ''}</div>`;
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
}

boot();
