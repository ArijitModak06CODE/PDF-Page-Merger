(() => {
const $ = id => document.getElementById(id);
const L = window.LIMITS || {files: 10, mb: 50};
let items = [], uid = 0, blobUrl = null, busy = false;

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = b => b < 1048576 ? (b/1024).toFixed(0)+' KB' : (b/1048576).toFixed(1)+' MB';
const pdfIcon = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>';

// Mirror of the server-side parser (the server re-validates everything).
function parse(spec, n) {
  spec = spec.trim();
  if (!spec) return {err: 'Enter the pages to keep, for example 1,3,5-8.'};
  const pages = [];
  for (const raw of spec.split(',')) {
    const part = raw.trim(), m = part.match(/^(\d{1,6})(?:\s*-\s*(\d{1,6}))?$/);
    if (!m) return {err: `"${part}" is not valid. Use numbers and ranges like 1,3,5-8.`};
    const a = +m[1], b = m[2] ? +m[2] : a;
    if (a > b && a <= n && b >= 1) return {err: `Range "${part}" is reversed. Write it as ${b}-${a}.`};
    if (a < 1 || b < 1 || a > n || b > n) return {err: `"${part}" is outside this PDF, which has pages 1-${n}.`};
    for (let p = a; p <= b; p++) pages.push(p);
  }
  return {pages};
}
const show = (el, msg) => { el.textContent = msg || ''; el.hidden = !msg; };

async function addFiles(fileList) {
  show($('uploadMsg'), '');
  const files = [...fileList].filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  if (fileList.length && !files.length) return show($('uploadMsg'), 'Only PDF files can be uploaded.');
  if (items.length + files.length > L.files) return show($('uploadMsg'), `You can add up to ${L.files} PDFs.`);
  const big = files.find(f => f.size > L.mb * 1048576);
  if (big) return show($('uploadMsg'), `"${big.name}" is larger than ${L.mb} MB.`);
  if (!files.length) return;
  $('progress').hidden = false;
  const fd = new FormData(); files.forEach(f => fd.append('files', f));
  try {
    const r = await fetch('/api/inspect', {method: 'POST', body: fd});
    const data = await r.json();
    if (!r.ok) throw new Error(data.error);
    const errs = [];
    data.files.forEach((info, i) => {
      if (info.error) return errs.push(`${info.name}: ${info.error}`);
      items.push({id: ++uid, file: files[i], name: info.name, size: info.size, pages: info.pages, spec: `1-${info.pages}`});
    });
    if (errs.length) show($('uploadMsg'), errs.join(' '));
  } catch (e) { show($('uploadMsg'), e.message || 'Upload failed. Check your connection and try again.'); }
  $('progress').hidden = true; $('fileInput').value = '';
  render();
}

function render() {
  $('listSec').hidden = !items.length;
  $('list').innerHTML = items.map((it, i) => `
    <article class="card item" data-id="${it.id}">
      <div class="info">${pdfIcon}<div><div class="name">${esc(it.name)}</div>
        <div class="meta">${it.pages} page${it.pages > 1 ? 's' : ''} &middot; ${fmt(it.size)} &middot; File ${i + 1}</div>
        <div class="btns">
          <button class="btn ghost sm" data-act="up" aria-label="Move ${esc(it.name)} up" ${i === 0 ? 'disabled' : ''}>Move up</button>
          <button class="btn ghost sm" data-act="down" aria-label="Move ${esc(it.name)} down" ${i === items.length - 1 ? 'disabled' : ''}>Move down</button>
          <button class="btn ghost sm" data-act="remove" aria-label="Remove ${esc(it.name)}">Remove</button>
        </div></div></div>
      <div><label for="p${it.id}">Pages to keep</label>
        <input type="text" id="p${it.id}" value="${esc(it.spec)}" placeholder="e.g. 1,3,5-8" autocomplete="off" aria-describedby="e${it.id}">
        <p class="field-err" id="e${it.id}"></p>
        <div class="btns"><button class="btn ghost sm" data-act="clear">Clear selection</button></div></div>
    </article>`).join('');
  items.forEach(validateItem);
  summary();
}

function validateItem(it) {
  const res = parse(it.spec, it.pages), inp = $('p' + it.id);
  if (!inp) return res;
  inp.setAttribute('aria-invalid', !!res.err);
  $('e' + it.id).textContent = res.err || '';
  return res;
}

function summary() {
  let total = 0, ok = true; const lines = [];
  items.forEach(it => {
    const r = parse(it.spec, it.pages);
    if (r.err) ok = false; else { total += r.pages.length; lines.push(`${esc(it.name)}: pages ${esc(it.spec.replace(/\s+/g, ''))} (${r.pages.length})`); }
  });
  $('sumText').textContent = `${items.length} PDF${items.length === 1 ? '' : 's'} selected \u00b7 ${total} page${total === 1 ? '' : 's'} in final PDF`;
  $('sumOrder').innerHTML = lines.map(l => `<li>${l}</li>`).join('');
  $('mergeBtn').disabled = busy || !items.length || !ok;
}

$('list').addEventListener('input', e => {
  const card = e.target.closest('.item'); if (!card) return;
  const it = items.find(x => x.id == card.dataset.id); it.spec = e.target.value;
  validateItem(it); summary();
});
$('list').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const id = +b.closest('.item').dataset.id, i = items.findIndex(x => x.id === id), act = b.dataset.act;
  if (act === 'remove') items.splice(i, 1);
  if (act === 'clear') { items[i].spec = ''; render(); return $('p' + id).focus(); }
  if (act === 'up' && i > 0) [items[i-1], items[i]] = [items[i], items[i-1]];
  if (act === 'down' && i < items.length - 1) [items[i+1], items[i]] = [items[i], items[i+1]];
  render();
  if (act === 'up' || act === 'down') document.querySelector(`[data-id="${id}"] [data-act="${act}"]`)?.focus();
});

async function merge() {
  if (busy) return;
  show($('mergeMsg'), '');
  if (items.some(it => parse(it.spec, it.pages).err)) return show($('mergeMsg'), 'Fix the page selections marked above first.');
  busy = true; const btn = $('mergeBtn'); btn.disabled = true; btn.textContent = 'Merging\u2026';
  const fd = new FormData();
  items.forEach(it => fd.append('files', it.file, it.name));
  fd.append('selections', JSON.stringify(items.map(it => it.spec)));
  try {
    const r = await fetch('/api/merge', {method: 'POST', body: fd});
    if (!r.ok) { let m = 'Merge failed.'; try { m = (await r.json()).error; } catch {} throw new Error(m); }
    const blob = await r.blob(), pages = r.headers.get('X-Page-Count');
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = URL.createObjectURL(blob); $('dlBtn').href = blobUrl;
    $('resText').textContent = `${pages} page${pages == 1 ? '' : 's'} \u00b7 ${fmt(blob.size)}`;
    $('resultSec').hidden = false; $('uploadSec').hidden = $('listSec').hidden = true;
    $('resultSec').scrollIntoView({behavior: 'smooth'}); $('dlBtn').focus();
  } catch (e) { show($('mergeMsg'), e.message || 'Network error. Please try again.'); }
  busy = false; btn.textContent = 'Merge Selected Pages'; summary();
}

function reset() {
  items = []; if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = null;
  $('resultSec').hidden = true; $('uploadSec').hidden = false; show($('mergeMsg'), ''); show($('uploadMsg'), '');
  render(); window.scrollTo({top: 0, behavior: 'smooth'});
}

$('chooseBtn').onclick = () => $('fileInput').click();
$('fileInput').onchange = e => addFiles(e.target.files);
$('mergeBtn').onclick = merge; $('againBtn').onclick = reset; $('clearAll').onclick = reset;
const drop = $('drop');
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));
$('menuBtn').onclick = () => { const o = $('nav').classList.toggle('open'); $('menuBtn').setAttribute('aria-expanded', o); };
})();
