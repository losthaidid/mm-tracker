/** Build real PDF outlines and internal page links using the browser's local PDF library. */
(function (root) {
  'use strict';
  const base = new URL(
    './',
    root.document?.currentScript?.src || root.document?.baseURI || 'http://localhost/'
  );
  const maxBytes = 25 * 1024 * 1024;
  const maxEntries = 120;
  const maxPages = 1000;
  const esc = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  let library;
  function getLibrary() {
    library ??= import(new URL('vendor/pdf-lib/pdf-lib.esm.min.js', base).href).catch(error => {
      library = null;
      throw error;
    });
    return library;
  }
  async function openDocument(bytes, lib) {
    try {
      const pdf = await lib.PDFDocument.load(bytes, { updateMetadata: false });
      if (!pdf.getPageCount()) throw Error('The PDF is empty.');
      if (pdf.getPageCount() > maxPages) throw Error('Choose a PDF with up to 1,000 pages.');
      return pdf;
    } catch (error) {
      if (/encrypted/i.test(error.message)) throw Error('Choose an unlocked copy of this PDF.');
      if (/up to 1,000 pages|is empty/.test(error.message)) throw error;
      throw Error('Could not read this PDF. Choose a readable PDF file.');
    }
  }
  function checkedEntries(rows, pageCount) {
    if (!rows.length || rows.length > maxEntries) throw Error('Add 1–120 section entries.');
    return rows
      .map((row, i) => {
        const title = String(row.title || '')
          .trim()
          .replace(/\s+/g, ' ');
        const page = Number(row.page);
        if (!title || title.length > 160 || /[\u0000-\u001f]/.test(title))
          throw Error('Enter a title of up to 160 characters for section ' + (i + 1) + '.');
        if (!Number.isInteger(page) || page < 1 || page > pageCount)
          throw Error(
            'Choose an original page from 1 to ' + pageCount + ' for section ' + (i + 1) + '.'
          );
        return { title, page };
      })
      .sort((a, b) => a.page - b.page);
  }

  function addOutlines(pdf, entries, lib) {
    const { PDFName, PDFDict, PDFRef, PDFNumber, PDFHexString } = lib,
      n = PDFName.of;
    const ctx = pdf.context,
      existing = pdf.catalog.get(n('Outlines'));
    const outline = existing ? ctx.lookup(existing, PDFDict) : ctx.obj({ Type: 'Outlines' });
    const parent = existing instanceof PDFRef ? existing : ctx.register(outline);
    pdf.catalog.set(n('Outlines'), parent);
    // Count the visible existing top-level and expanded descendants. Retain the original tree.
    let last,
      previousCount = 0;
    const visited = new Set();
    for (let ref = outline.get(n('First')); ref; ) {
      if (!(ref instanceof PDFRef) || visited.has(ref.toString()) || visited.size >= 20000)
        throw Error('The PDF has a damaged bookmark tree.');
      visited.add(ref.toString());
      const entry = ctx.lookup(ref, PDFDict);
      previousCount += 1 + Math.max(0, entry.lookupMaybe(n('Count'), PDFNumber)?.asNumber() || 0);
      last = ref;
      ref = entry.get(n('Next'));
    }
    for (const entry of entries) {
      const item = ctx.obj({
        Parent: parent,
        Title: PDFHexString.fromText(entry.title),
        Dest: [entry.target, 'Fit'],
      });
      const ref = ctx.register(item);
      if (last) {
        ctx.lookup(last, PDFDict).set(n('Next'), ref);
        item.set(n('Prev'), last);
      } else outline.set(n('First'), ref);
      last = ref;
    }
    outline.set(n('Last'), last);
    outline.set(n('Count'), PDFNumber.of(previousCount + entries.length));
    if (!pdf.catalog.has(n('PageMode'))) pdf.catalog.set(n('PageMode'), n('UseOutlines'));
  }

  async function drawContents(pdf, entries, lib, alive) {
    const { StandardFonts, PDFName, rgb } = lib;
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const width = 595.28,
      height = 841.89,
      margin = 56,
      fontSize = 12,
      lineHeight = 16;
    const ink = rgb(0.09, 0.18, 0.3),
      soft = rgb(0.81, 0.87, 0.92);
    let canvas, brush;
    function setup(size) {
      canvas ??= document.createElement('canvas');
      brush ??= canvas.getContext('2d');
      if (!brush) throw Error('Could not draw this contents page.');
      brush.font = size + 'px system-ui, sans-serif';
      return brush;
    }
    function measure(text) {
      try {
        return font.widthOfTextAtSize(text, fontSize);
      } catch {
        return setup(fontSize).measureText(text).width;
      }
    }
    function wrap(title) {
      const rows = [];
      let current = '';
      for (const word of title.split(' ')) {
        const joined = (current ? current + ' ' : '') + word;
        if (measure(joined) <= width - margin * 2 - 66) {
          current = joined;
          continue;
        }
        if (current) rows.push(current);
        current = '';
        for (const char of word) {
          if (current && measure(current + char) > width - margin * 2 - 66) {
            rows.push(current);
            current = '';
          }
          current += char;
        }
      }
      if (current) rows.push(current);
      return rows;
    }
    async function line(page, title, x, y) {
      try {
        font.encodeText(title);
      } catch {
        const dpr = 3,
          w = Math.ceil(measure(title) + 4),
          h = 20;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        const ctx = setup(fontSize * dpr);
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#172e4c';
        ctx.fillText(title, dpr, 14 * dpr);
        const blob = await new Promise((resolve, reject) =>
          canvas.toBlob(
            result =>
              result ? resolve(result) : reject(Error('Could not draw a contents title.')),
            'image/png'
          )
        );
        const image = await pdf.embedPng(await blob.arrayBuffer());
        page.drawImage(image, { x, y: y - 6, width: w, height: h });
        return;
      }
      page.drawText(title, { x, y, size: fontSize, font, color: ink });
    }
    const pages = [[]];
    let remaining = height - 195;
    for (const entry of entries) {
      const lines = wrap(entry.title),
        size = lineHeight * lines.length + 14;
      if (size > remaining) {
        pages.push([]);
        remaining = height - 195;
      }
      pages.at(-1).push({ ...entry, lines, size });
      remaining -= size;
    }
    for (const [index, rows] of pages.entries()) {
      if (!alive()) throw Error('PDF preparation was cancelled.');
      const page = pdf.insertPage(index, [width, height]);
      page.drawText('Contents', { x: margin, y: height - 83, size: 32, font: bold, color: ink });
      const pageLabel = 'Page';
      page.drawText(pageLabel, {
        x: width - margin - font.widthOfTextAtSize(pageLabel, 10),
        y: height - 122,
        size: 10,
        font,
        color: ink,
      });
      let y = height - 156;
      for (const row of rows) {
        if (!alive()) throw Error('PDF preparation was cancelled.');
        for (const [i, text] of row.lines.entries())
          await line(page, text, margin, y - i * lineHeight);
        const number = String(row.page + pages.length);
        page.drawText(number, {
          x: width - margin - font.widthOfTextAtSize(number, fontSize),
          y,
          size: fontSize,
          font,
          color: ink,
        });
        page.drawLine({
          start: { x: margin, y: y - row.size + 12 },
          end: { x: width - margin, y: y - row.size + 12 },
          thickness: 0.6,
          color: soft,
        });
        const link = pdf.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          P: page.ref,
          Rect: [margin, y - row.size + 12, width - margin, y + 14],
          Border: [0, 0, 0],
          Dest: [row.target, PDFName.of('Fit')],
        });
        page.node.addAnnot(pdf.context.register(link));
        y -= row.size;
      }
      if (pages.length > 1)
        page.drawText(String(index + 1) + ' / ' + pages.length, {
          x: margin,
          y: 36,
          size: 10,
          font,
          color: ink,
        });
    }
  }
  async function build(bytes, rows, addPages, { lib, alive = () => true } = {}) {
    lib ||= await getLibrary();
    const pdf = await openDocument(bytes, lib);
    const entries = checkedEntries(rows, pdf.getPageCount()).map(row => ({
      ...row,
      target: pdf.getPage(row.page - 1).ref,
    }));
    if (!alive()) throw Error('PDF preparation was cancelled.');
    addOutlines(pdf, entries, lib);
    if (addPages) await drawContents(pdf, entries, lib, alive);
    if (!alive()) throw Error('PDF preparation was cancelled.');
    return pdf.save();
  }

  function install(a) {
    let owner = '',
      file = null,
      bytes = null,
      pages = 0,
      rows = [],
      addPages = true;
    let generation = 0,
      loading = false,
      preparing = false,
      output = null,
      message = '';
    const panel = () => document.getElementById('workhubPdfContents');
    const allowed = action =>
      !!(owner && a.owner() === owner && a.active() && a.can('studio', action));
    const preview = root.WorkHubFilePreviews?.create({
      local: true,
      context: () => owner + ':' + (file?.name || ''),
      valid: () => allowed('run') && !!file,
      tell: a.tell,
    });
    function sync() {
      const current = a.owner();
      if (current !== owner) {
        owner = current;
        generation++;
        file = bytes = output = null;
        rows = [];
        pages = 0;
        addPages = true;
        message = '';
        preparing = loading = false;
      }
      preview?.sync();
    }
    function controls() {
      if (!file || !pages) return '';
      return `<p class="hub-meta hub-sensitive">${esc(file.name)} · ${pages} pages</p>
        <div class="pdf-contents-list">${rows
          .map(
            (row, i) => `<div class="pdf-contents-row" data-pdf-row="${i}">
          <label>Section title<input data-pdf-field="title" value="${esc(row.title)}" maxlength="160" placeholder="Section ${i + 1}"></label>
          <label>Original page<input data-pdf-field="page" value="${esc(row.page)}" type="number" min="1" max="${pages}" step="1" inputmode="numeric"></label>
          <button type="button" data-pdf-contents="preview">Preview page</button><button type="button" data-pdf-contents="discard"${rows.length === 1 ? ' disabled' : ''} aria-label="Remove section ${i + 1}">Remove</button>
        </div>`
          )
          .join('')}</div>
        <div class="extra-tool-toolbar"><button type="button" data-pdf-contents="append"${rows.length >= maxEntries ? ' disabled' : ''}>Add section</button>
        <label class="extra-tool-check"><input id="pdfIncludePages" type="checkbox"${addPages ? ' checked' : ''}>Add clickable contents pages at the front</label></div>
        <div class="extra-tool-toolbar"><button type="button" class="primary" data-pdf-contents="prepare"${preparing || !a.can('studio', 'export') ? ' disabled' : ''}>Prepare PDF</button>
        <button type="button" data-pdf-contents="download"${output && a.can('studio', 'export') ? '' : ' hidden'}>Download bookmarked PDF</button></div>`;
    }
    function render() {
      sync();
      return `<section id="workhubPdfContents" class="hub-card extra-studio-tool" data-access-feature="studio">
        <h3>PDF table of contents</h3><p>Choose the sections and the pages they open. The exported copy includes bookmarks in the PDF reader.</p>
        <label for="pdfContentsFile">Choose a local PDF</label><input id="pdfContentsFile" type="file" accept="application/pdf,.pdf">
        <p class="hub-meta">Up to 25 MB. The PDF is processed on this device.</p>
        <div id="pdfContentsControls">${controls()}</div><p id="pdfContentsStatus" class="extra-tool-status" role="status">${esc(message)}</p>
      </section>`;
    }
    function refresh() {
      const host = panel()?.querySelector('#pdfContentsControls');
      if (host) host.innerHTML = controls();
    }
    function status(value) {
      message = value;
      const node = panel()?.querySelector('#pdfContentsStatus');
      if (node) node.textContent = value;
    }
    function invalidate() {
      generation++;
      output = null;
      preparing = false;
      const host = panel();
      if (host) {
        const button = host.querySelector('[data-pdf-contents="download"]');
        if (button) button.hidden = true;
        const prepare = host.querySelector('[data-pdf-contents="prepare"]');
        if (prepare) prepare.disabled = !a.can('studio', 'export');
      }
      status('');
    }
    async function choose(next) {
      if (!allowed('run') || !next) return;
      preview?.close();
      invalidate();
      const token = generation;
      file = bytes = null;
      pages = 0;
      rows = [];
      refresh();
      if (!next.size || next.size > maxBytes) throw Error('Choose a non-empty PDF up to 25 MB.');
      loading = true;
      status('Reading the PDF…');
      try {
        const [data, lib] = await Promise.all([next.arrayBuffer(), getLibrary()]);
        const pdf = await openDocument(data, lib);
        if (!allowed('run') || token !== generation) return;
        file = next;
        bytes = data;
        pages = pdf.getPageCount();
        rows = [{ title: '', page: '1' }];
        status('');
        refresh();
        panel()?.querySelector('[data-pdf-field="title"]')?.focus();
      } catch (error) {
        if (allowed('run') && token === generation) status(error.message);
      } finally {
        if (token === generation) loading = false;
      }
    }
    async function action(kind, button) {
      if (!allowed('run') || loading || !file) return;
      const i = Number(button.closest('[data-pdf-row]')?.dataset.pdfRow);
      if (kind === 'preview') {
        const page = Number(rows[i]?.page);
        if (!Number.isInteger(page) || page < 1 || page > pages)
          throw Error('Enter a valid original page number first.');
        const source = file,
          descriptor = { id: 'local-pdf', name: source.name, mimeType: 'application/pdf' };
        await preview.open(descriptor, async () => ({ blob: source, file: descriptor }), {
          initialPage: page,
        });
        return;
      }
      if (kind === 'append' || kind === 'discard') {
        invalidate();
        if (kind === 'append' && rows.length < maxEntries)
          rows.push({
            title: '',
            page: String(Math.min(pages, (Number(rows.at(-1).page) || 0) + 1)),
          });
        else if (kind === 'discard' && rows.length > 1 && rows[i]) rows.splice(i, 1);
        refresh();
        panel()
          ?.querySelectorAll('[data-pdf-field="title"]')
          [kind === 'append' ? rows.length - 1 : Math.min(i, rows.length - 1)]?.focus();
        return;
      }
      if (!allowed('export')) return;
      if (kind === 'download' && output) {
        a.download(
          output,
          file.name.replace(/\.pdf$/i, '') + '-contents.pdf',
          'application/pdf',
          'studio'
        );
        return;
      }
      if (kind !== 'prepare' || preparing) return;
      const snapshot = checkedEntries(rows, pages);
      const token = ++generation,
        alive = () => token === generation && allowed('export');
      preparing = true;
      output = null;
      status('Preparing the bookmarked PDF…');
      refresh();
      try {
        const ready = await build(bytes, snapshot, addPages, { alive });
        if (!alive()) return;
        output = ready;
        status('Ready to download.');
      } catch (error) {
        if (alive()) status(error.message);
      } finally {
        if (token === generation) {
          preparing = false;
          refresh();
        }
      }
    }
    document.addEventListener('click', event => {
      const button = event.target.closest?.('#workhubPdfContents [data-pdf-contents]');
      if (button)
        void action(button.dataset.pdfContents, button).catch(error => status(error.message));
    });
    document.addEventListener('change', event => {
      if (event.target.id === 'pdfContentsFile') {
        const picked = event.target.files[0];
        event.target.value = '';
        void choose(picked).catch(error => status(error.message));
      }
      if (event.target.id === 'pdfIncludePages' && allowed('run')) {
        addPages = event.target.checked;
        invalidate();
      }
    });
    document.addEventListener('input', event => {
      const el = event.target,
        row = el.closest?.('#workhubPdfContents [data-pdf-row]');
      if (!row || !el.dataset.pdfField || !allowed('run')) return;
      rows[Number(row.dataset.pdfRow)][el.dataset.pdfField] = el.value;
      invalidate();
    });
    return { render, sync };
  }
  root.WorkHubPdfContents = { build, install };
})(globalThis);
