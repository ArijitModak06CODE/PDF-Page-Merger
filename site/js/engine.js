/* Browser engine: answers the app's /api/inspect and /api/merge calls locally with pdf-lib,
   so PDFs are merged on the visitor's device and never uploaded. */
(() => {
  const LIB_SRC = '/vendor/pdf-lib-1.17.1.min.js';
  let libPromise;
  // pdf-lib (about 500 KB) is only fetched when needed, so the page itself loads fast.
  const lib = () => window.PDFLib ? Promise.resolve(window.PDFLib) : (libPromise = libPromise || new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = LIB_SRC; s.onload = () => resolve(window.PDFLib);
    s.onerror = () => { libPromise = null; reject(new Error('Could not load the PDF engine. Check your connection and try again.')); };
    document.head.appendChild(s);
  }));
  if (typeof document !== 'undefined' && window.addEventListener) {
    ['pointerdown', 'keydown', 'dragenter'].forEach(ev => window.addEventListener(ev, () => { lib().catch(() => {}); }, { once: true, passive: true }));
  }
  const MAX_PAGES = 1000;
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

  function parsePages(spec, n) {
    spec = (spec || '').trim();
    if (!spec) throw new Error('Enter the pages to keep, for example 1,3,5-8.');
    const out = [];
    for (const raw of spec.split(',')) {
      const p = raw.trim(), m = p.match(/^(\d{1,6})(?:\s*-\s*(\d{1,6}))?$/);
      if (!m) throw new Error(`"${p}" is not valid. Use numbers and ranges like 1,3,5-8.`);
      const a = +m[1], b = m[2] ? +m[2] : a;
      if (a > b && b >= 1 && a <= n) throw new Error(`Range "${p}" is reversed. Write it as ${b}-${a}.`);
      if (a < 1 || b < 1 || a > n || b > n) throw new Error(`"${p}" is outside this PDF, which has pages 1-${n}.`);
      for (let i = a; i <= b; i++) out.push(i - 1);
    }
    return out;
  }

  async function loadPdf(file) {
    const { PDFDocument } = await lib();
    const buf = await file.arrayBuffer();
    if (new TextDecoder().decode(buf.slice(0, 1024)).indexOf('%PDF-') < 0) throw new Error('This is not a valid PDF file.');
    try { return await PDFDocument.load(buf); }
    catch (e) { throw new Error('This PDF is damaged, password-protected, or cannot be read.'); }
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts) => {
    if (url === '/api/inspect') {
      const files = [];
      for (const f of opts.body.getAll('files')) {
        try { const d = await loadPdf(f); files.push({ name: f.name, pages: d.getPageCount(), size: f.size }); }
        catch (e) { files.push({ name: f.name, error: e.message }); }
      }
      return json({ files });
    }
    if (url === '/api/merge') {
      try {
        const files = opts.body.getAll('files'), sel = JSON.parse(opts.body.get('selections'));
        const { PDFDocument } = await lib();
        const out = await PDFDocument.create(); let total = 0;
        for (let i = 0; i < files.length; i++) {
          const d = await loadPdf(files[i]);
          const idx = parsePages(sel[i], d.getPageCount());
          total += idx.length;
          if (total > MAX_PAGES) throw new Error(`The merged PDF can have at most ${MAX_PAGES} pages.`);
          (await out.copyPages(d, idx)).forEach(p => out.addPage(p));
        }
        const bytes = await out.save();
        return new Response(bytes, { status: 200, headers: { 'Content-Type': 'application/pdf', 'X-Page-Count': String(out.getPageCount()) } });
      } catch (e) { return json({ error: e.message || 'Merge failed.' }, 400); }
    }
    return realFetch(url, opts);
  };
})();
