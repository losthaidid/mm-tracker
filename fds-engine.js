/** Fill an original Word package without rebuilding any part of its layout. */
(function (root) {
  'use strict';

  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT = 'http://schemas.openxmlformats.org/package/2006/content-types';
  const XML = 'http://www.w3.org/XML/1998/namespace';
  const MAIN = 'word/document.xml';
  const TYPES = '[Content_Types].xml';
  const RELS = 'word/_rels/document.xml.rels';
  const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const MAX_FILE = 25 * 1024 * 1024;
  const MAX_IMAGE = 10 * 1024 * 1024;
  const MAX_TEXT = 40000;
  const MAX_ROWS = 200;
  const EMPTY_PICTURE =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==';
  const JOIN = new Set(['r', 'hyperlink', 'smartTag', 'customXml', 'ins', 'moveTo']);
  const own = (value, ns, name) =>
    Array.from(value.children).filter(node => node.namespaceURI === ns && node.localName === name);
  const first = (value, ns, name) => own(value, ns, name)[0];
  const all = (value, ns, name) => Array.from(value.getElementsByTagNameNS(ns, name));
  const word = (node, name) => node.namespaceURI === W && node.localName === name;
  const short = (value, max = 80) => value.replace(/\s+/g, ' ').trim().slice(0, max);
  const textOf = node =>
    all(node, W, 't')
      .map(text => text.textContent)
      .join('');
  const xmlString = node => new root.XMLSerializer().serializeToString(node);
  const rasterMime = extension => (extension === 'png' ? 'image/png' : 'image/jpeg');

  function checkedArchive(bytes) {
    if (!bytes.byteLength || bytes.byteLength > MAX_FILE)
      throw Error('Choose a Word .docx up to 25 MB.');
    const d = new DataView(bytes);
    for (let i = d.byteLength - 22; i >= Math.max(0, d.byteLength - 65557); i--) {
      if (
        d.getUint32(i, true) !== 0x06054b50 ||
        i + 22 + d.getUint16(i + 20, true) !== d.byteLength
      )
        continue;
      let at = d.getUint32(i + 16, true);
      const count = d.getUint16(i + 10, true);
      const end = at + d.getUint32(i + 12, true);
      if (
        !count ||
        count > 3000 ||
        end !== i ||
        d.getUint16(i + 4, true) ||
        d.getUint16(i + 6, true) ||
        d.getUint16(i + 8, true) !== count
      )
        break;
      let expanded = 0;
      for (let item = 0; item < count; item++) {
        if (at + 46 > end || d.getUint32(at, true) !== 0x02014b50)
          throw Error('The Word package directory is incomplete.');
        if (d.getUint16(at + 8, true) & 1) throw Error('Choose an unlocked Word document.');
        expanded += d.getUint32(at + 24, true);
        if (expanded > 100 * 1024 * 1024)
          throw Error('The Word package opens to more than 100 MB.');
        at +=
          46 + d.getUint16(at + 28, true) + d.getUint16(at + 30, true) + d.getUint16(at + 32, true);
      }
      if (at === end) return;
      break;
    }
    throw Error('Choose a readable, unlocked Word .docx document.');
  }

  function parse(source, ns, local) {
    if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(source))
      throw Error('The Word package contains an unsupported XML declaration.');
    const parsed = new root.DOMParser().parseFromString(source, 'application/xml');
    if (parsed.documentElement.namespaceURI !== ns || parsed.documentElement.localName !== local)
      throw Error(
        'This Word document contains a format the builder cannot safely edit. Save it as a standard Word .docx and try again.'
      );
    return parsed;
  }
  function mediaPath(target, source = MAIN) {
    try {
      if (!target || /[?#\\]/.test(target)) return '';
      const url = new URL(target, 'https://template.invalid/' + source);
      return url.hostname === 'template.invalid' ? decodeURIComponent(url.pathname.slice(1)) : '';
    } catch {
      return '';
    }
  }

  async function open(bytes) {
    checkedArchive(bytes);
    const zip = await root.JSZip.loadAsync(new Uint8Array(bytes));
    if (Object.keys(zip.files).some(name => /^_xmlsignatures\/|vbaProject\.bin$/i.test(name)))
      throw Error('Choose an unsigned, macro-free .docx copy of your template.');
    if (!zip.file(MAIN) || !zip.file(TYPES))
      throw Error('This package has no editable Word document.');
    const [source, typesSource, relationships] = await Promise.all([
      zip.file(MAIN).async('string'),
      zip.file(TYPES).async('string'),
      zip.file(RELS)?.async('string'),
    ]);
    if (source.length > 12000000)
      throw Error('The Word document text and layout are too large to edit in the browser.');
    const packageTypes = parse(typesSource, CT, 'Types');
    if (
      !own(packageTypes.documentElement, CT, 'Override').some(
        entry =>
          entry.getAttribute('PartName') === '/' + MAIN &&
          entry.getAttribute('ContentType') === DOCX + '.main+xml'
      )
    )
      throw Error('Choose a standard Word .docx document.');
    const xml = parse(source, W, 'document');
    const rels = relationships ? parse(relationships, REL, 'Relationships') : null;
    return { bytes, zip, source, relationships, typesSource, ...inspect(xml, rels, zip) };
  }

  function paragraphGroups(p, allowBlank) {
    // Keep field-generated, revised and linked structures in their own original locations.
    if (
      ['fldChar', 'instrText', 'fldSimple', 'ins', 'del', 'moveTo', 'moveFrom'].some(
        tag => all(p, W, tag).length
      )
    )
      return [];
    const result = [];
    let last;
    function walk(node, run = null) {
      for (const child of node.children) {
        if (word(child, 't') && run) {
          const style = first(run, W, 'rPr');
          const signature = style ? xmlString(style) : '';
          if (!last || last.signature !== signature || last.container !== run.parentNode) {
            last = { signature, container: run.parentNode, run, nodes: [] };
            result.push(last);
          }
          last.nodes.push(child);
        } else if (child.namespaceURI === W && JOIN.has(child.localName)) {
          if (!word(child, 'r')) last = null;
          walk(child, word(child, 'r') ? child : null);
          if (!word(child, 'r')) last = null;
        } else if (!word(child, 'rPr')) {
          last = null;
        }
      }
    }
    walk(p);
    if (
      !result.length &&
      allowBlank &&
      !Array.from(p.children).some(node => !word(node, 'pPr') && !word(node, 'r')) &&
      own(p, W, 'r').every(run => Array.from(run.children).every(node => word(node, 'rPr')))
    ) {
      result.push({ run: first(p, W, 'r'), nodes: [] });
    }
    return result;
  }

  function inspect(xml, rels, zip) {
    const body = first(xml.documentElement, W, 'body');
    if (!body) throw Error('This Word document has no body.');
    const fields = new Map(),
      rows = new Map(),
      tables = [],
      sections = [],
      pictures = [];
    const relEntries = new Map(
      (rels ? own(rels.documentElement, REL, 'Relationship') : []).map(node => [
        node.getAttribute('Id'),
        node,
      ])
    );
    let paragraphs = 0;
    function section(label) {
      const block = { id: 's' + sections.length, label, fields: [] };
      sections.push(block);
      return block;
    }
    function pictureList(p, context) {
      for (const drawing of all(p, W, 'drawing')) {
        const frame = Array.from(drawing.children).find(
          node => node.namespaceURI === WP && ['anchor', 'inline'].includes(node.localName)
        );
        if (!frame) continue;
        const blips = all(frame, A, 'blip');
        const rects = all(frame, A, 'srcRect');
        if (blips.length !== 1 || rects.length > 1 || blips[0].hasAttributeNS(R, 'link')) continue;
        const id = blips[0].getAttributeNS(R, 'embed');
        const entry = relEntries.get(id);
        if (
          entry?.getAttribute('Type') !== R + '/image' ||
          entry.getAttribute('TargetMode') === 'External'
        )
          continue;
        const path = mediaPath(entry.getAttribute('Target'));
        const extension = path.split('.').pop()?.toLowerCase();
        if (!['png', 'jpg', 'jpeg'].includes(extension) || !zip.file(path)) continue;
        const extent = first(frame, WP, 'extent');
        const width = Number(extent?.getAttribute('cx'));
        const height = Number(extent?.getAttribute('cy'));
        if (!(width > 0 && height > 0)) continue;
        const props = first(frame, WP, 'docPr');
        const crop = ['l', 't', 'r', 'b'].map(
          side => Number(rects[0]?.getAttribute(side) || 0) / 100000
        );
        if (
          crop.some(value => !Number.isFinite(value) || value < 0) ||
          crop[0] + crop[2] >= 1 ||
          crop[1] + crop[3] >= 1
        )
          continue;
        pictures.push({
          id: 'i' + pictures.length,
          context,
          path,
          extension,
          width,
          height,
          crop,
          label: short(props?.getAttribute('title') || props?.getAttribute('name') || 'Picture'),
          blip: blips[0],
          type: entry.getAttribute('Type'),
        });
      }
    }
    function paragraph(p, target, allowBlank, context) {
      const id = 'p' + paragraphs++;
      pictureList(p, context);
      const groups = paragraphGroups(p, allowBlank);
      groups.forEach((group, index) => {
        const field = {
          id: id + '.' + index,
          p,
          group,
          index,
          parts: groups.length,
          value: group.nodes.map(node => node.textContent).join(''),
        };
        target.push(field);
        fields.set(field.id, field);
      });
    }
    function titleFor(table, fallback) {
      const top = first(table, W, 'tr');
      if (!top) return fallback;
      const firstCell = first(top, W, 'tc');
      return short(firstCell ? own(firstCell, W, 'p').map(textOf).join(' ') : '') || fallback;
    }
    function table(node, parent) {
      const position = tables.length + 1;
      const label = titleFor(node, 'Table ' + position);
      const info = { id: 't' + position, label, position, parent, rows: [] };
      tables.push(info);
      own(node, W, 'tr').forEach((element, index) => {
        const cells = own(element, W, 'tc');
        const copyable =
          index > 0 &&
          cells.length > 0 &&
          ![
            'vMerge',
            'hMerge',
            'tbl',
            'tblHeader',
            'bookmarkStart',
            'bookmarkEnd',
            'permStart',
            'permEnd',
            'commentRangeStart',
            'commentRangeEnd',
            'commentReference',
            'drawing',
            'pict',
            'object',
            'fldChar',
            'instrText',
            'fldSimple',
            'sdt',
            'ins',
            'del',
            'moveTo',
            'moveFrom',
            'footnoteReference',
            'endnoteReference',
            'sectPr',
          ].some(tag => all(element, W, tag).length);
        const row = {
          id: info.id + 'r' + index,
          index,
          element,
          cells: [],
          copyable,
          header: index === 0 || all(element, W, 'tblHeader').length > 0,
        };
        cells.forEach(cell => {
          const target = {
            fields: [],
            text: short(own(cell, W, 'p').map(textOf).join(' · ')),
            nested: [],
          };
          for (const child of cell.children) {
            if (word(child, 'p'))
              paragraph(child, target.fields, true, 'Table ' + position + ' · ' + label);
            else if (word(child, 'tbl')) {
              target.nested.push('t' + (tables.length + 1));
              table(child, info.id);
            }
          }
          row.cells.push(target);
        });
        rows.set(row.id, row);
        info.rows.push(row);
      });
    }
    let block = section('Document text');
    for (const child of body.children) {
      if (word(child, 'tbl')) table(child, '');
      else if (word(child, 'p')) {
        const label = short(textOf(child));
        const style =
          first(first(child, W, 'pPr') || child, W, 'pStyle')?.getAttributeNS(W, 'val') || '';
        if (
          label &&
          (/^(heading|title)/i.test(style) ||
            first(first(child, W, 'pPr') || child, W, 'outlineLvl'))
        )
          block = section(label);
        paragraph(child, block.fields, false, block.label);
      }
    }
    return {
      xml,
      rels,
      relEntries,
      fields,
      rows,
      tables,
      sections: sections.filter(s => s.fields.length),
      pictures,
    };
  }

  const empty = () => ({ values: {}, added: [], omitted: [], images: {} });
  const addedField = (id, field) => id + ':' + field.id;
  const goodXmlText = value =>
    typeof value === 'string' &&
    value.length <= MAX_TEXT &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udfff]/u.test(value);

  function replaceGroup(p, group, value) {
    const document = p.ownerDocument;
    const newText = () => document.createElementNS(W, 'w:t');
    const newRun = () => document.createElementNS(W, 'w:r');
    const nodes = group.nodes;
    const initial = nodes.map(node => node.textContent).join('');
    if (value === initial) return;
    const output = value.replace(/\r\n?/g, '\n');
    // Preserve every original run property. For split runs with identical styling, keep the
    // first text node as the insertion point and clear just the replaced text in the others.
    let anchor = nodes[0];
    if (!anchor) {
      const run = group.run || p.appendChild(newRun());
      anchor = run.appendChild(newText());
    }
    const replace = (node, content) => {
      node.textContent = content;
      if (/^\s|\s$/.test(content)) node.setAttributeNS(XML, 'xml:space', 'preserve');
    };
    const fragments = output.split(/(\n|\t)/);
    replace(anchor, fragments[0]);
    let previous = anchor;
    for (const fragment of fragments.slice(1)) {
      if (fragment === '') continue;
      const next =
        fragment === '\n' || fragment === '\t'
          ? document.createElementNS(W, fragment === '\n' ? 'w:br' : 'w:tab')
          : newText();
      if (word(next, 't')) replace(next, fragment);
      previous = previous.parentNode.insertBefore(next, previous.nextSibling);
    }
    for (const node of nodes.slice(1)) replace(node, '');
  }

  function outputs(model, changes) {
    const fields = new Map(model.fields);
    const omit = new Set(changes.omitted);
    for (const id of omit) {
      if (!model.rows.get(id)?.copyable) throw Error('A protected table row cannot be omitted.');
    }
    if (changes.added.length > MAX_ROWS) throw Error('Add up to 200 rows per document.');
    const inserted = new Map();
    const additions = new Set();
    for (const { id, rowId } of changes.added) {
      const original = model.rows.get(rowId);
      if (!original?.copyable || !/^a[\w-]{1,80}$/.test(id) || additions.has(id))
        throw Error('A row no longer matches its template.');
      additions.add(id);
      const row = original.element.cloneNode(true);
      const sourceCells = own(row, W, 'tc');
      original.cells.forEach((cell, column) => {
        const copied = own(sourceCells[column], W, 'p').flatMap(p =>
          paragraphGroups(p, true).map(group => ({ p, group }))
        );
        if (copied.length !== cell.fields.length)
          throw Error('A cloned row could not keep its original formatting.');
        cell.fields.forEach((field, index) => {
          const key = addedField(id, field);
          fields.set(key, { ...copied[index], value: '' });
        });
      });
      // These optional editing IDs must be new or absent on duplicated paragraphs.
      for (const p of all(row, W, 'p')) {
        p.removeAttributeNS('http://schemas.microsoft.com/office/word/2010/wordml', 'paraId');
        p.removeAttributeNS('http://schemas.microsoft.com/office/word/2010/wordml', 'textId');
      }
      const previous = inserted.get(rowId) || original.element;
      previous.parentNode.insertBefore(row, previous.nextSibling);
      inserted.set(rowId, row);
    }
    for (const key of Object.keys(changes.values)) {
      if (!fields.has(key) || !goodXmlText(changes.values[key]))
        throw Error('Check the selected text field and use up to 40,000 valid characters.');
    }
    // Clear contents of cloned runs by default. Original fields change only when explicitly edited.
    for (const [key, field] of fields) {
      if (!model.fields.has(key) || Object.hasOwn(changes.values, key))
        replaceGroup(field.p, field.group, changes.values[key] ?? '');
    }
    for (const id of omit) model.rows.get(id).element.remove();
  }

  function checkedPixels(bytes, extension) {
    const b = new Uint8Array(bytes);
    if (b.length < 24) return false;
    return extension === 'png'
      ? [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => b[i] === byte)
      : b[0] === 255 && b[1] === 216 && b[2] === 255;
  }
  async function removeUnusedPictures(model, cleared) {
    if (!cleared.size) return;
    const inUse = new Set();
    for (const element of model.xml.getElementsByTagName('*'))
      for (const attr of element.attributes) if (cleared.has(attr.value)) inUse.add(attr.value);

    const unused = new Set();
    for (const [id, path] of cleared) {
      if (inUse.has(id)) continue;
      model.relEntries.get(id)?.remove();
      model.relEntries.delete(id);
      unused.add(path);
    }
    if (!unused.size) return;
    function keepLinked(relationships, source) {
      for (const relation of own(relationships.documentElement, REL, 'Relationship')) {
        if (relation.getAttribute('TargetMode') !== 'External')
          unused.delete(mediaPath(relation.getAttribute('Target'), source));
      }
    }
    keepLinked(model.rels, MAIN);
    for (const part of model.zip.file(/(^|\/)_rels\/[^/]*\.rels$/)) {
      if (part.name === RELS || !unused.size) continue;
      try {
        const other = parse(await part.async('string'), REL, 'Relationships');
        const source = part.name.replace(/(^|\/)_rels\/([^/]*)\.rels$/, '$1$2');
        keepLinked(other, source);
      } catch {
        // Retain media whenever a separate part's relationships cannot be checked.
        return;
      }
    }
    for (const path of unused) model.zip.remove(path);
    for (const override of own(model.types.documentElement, CT, 'Override')) {
      if (!unused.has(mediaPath(override.getAttribute('PartName'), ''))) continue;
      override.remove();
      model.typesChanged = true;
    }
  }

  async function setImages(model, changes) {
    let serial = 1;
    const types = model.types.documentElement;
    const defaults = new Set(
      own(types, CT, 'Default').map(
        node =>
          node.getAttribute('Extension').toLowerCase() + ':' + node.getAttribute('ContentType')
      )
    );
    const byId = new Map(model.pictures.map(p => [p.id, p]));
    const cleared = new Map();
    for (const [key, value] of Object.entries(changes.images)) {
      const picture = byId.get(key);
      const isBlank = value === null;
      if (
        !picture ||
        (!isBlank &&
          (!value || value.size > MAX_IMAGE || value.type !== rasterMime(picture.extension)))
      )
        throw Error('The replacement picture no longer matches its Word slot.');
      const extension = isBlank ? 'png' : picture.extension;
      const mime = rasterMime(extension);
      const bytes = isBlank
        ? Uint8Array.from(root.atob(EMPTY_PICTURE), char => char.charCodeAt(0)).buffer
        : await value.arrayBuffer();
      if (!checkedPixels(bytes, extension)) throw Error('The replacement picture is unreadable.');
      if (isBlank) cleared.set(picture.blip.getAttributeNS(R, 'embed'), picture.path);
      let id, name, path;
      do {
        id = 'rIdFds' + serial;
        name = 'fds-picture-' + serial++ + '.' + extension;
        path = 'word/media/' + name;
      } while (model.relEntries.has(id) || model.zip.file(path));
      const entry = model.rels.createElementNS(REL, 'Relationship');
      entry.setAttribute('Id', id);
      entry.setAttribute('Type', picture.type);
      entry.setAttribute('Target', 'media/' + name);
      model.rels.documentElement.appendChild(entry);
      model.relEntries.set(id, entry);
      const qualified = picture.blip.getAttributeNodeNS(R, 'embed').name;
      picture.blip.setAttributeNS(R, qualified, id);
      model.zip.file(path, new Uint8Array(bytes));
      if (!defaults.has(extension + ':' + mime)) {
        const override = model.types.createElementNS(CT, 'Override');
        override.setAttribute('PartName', '/' + path);
        override.setAttribute('ContentType', mime);
        types.appendChild(override);
        model.typesChanged = true;
      }
    }
    await removeUnusedPictures(model, cleared);
  }

  async function generate(template, changes) {
    const edited =
      Object.keys(changes.values).length || changes.added.length || changes.omitted.length;
    const replaced = Object.keys(changes.images).length;
    if (!edited && !replaced) return template.bytes;
    const xml = parse(template.source, W, 'document');
    const rels = template.relationships
      ? parse(template.relationships, REL, 'Relationships')
      : null;
    // Generate from a fresh ZIP per export so results are repeatable and undo stays possible.
    const zip = await root.JSZip.loadAsync(new Uint8Array(template.bytes));
    const model = { ...inspect(xml, rels, zip), zip };
    if (replaced) {
      model.types = parse(template.typesSource, CT, 'Types');
      await setImages(model, changes);
      if (model.typesChanged) zip.file(TYPES, xmlString(model.types));
    }
    outputs(model, changes);
    zip.file(MAIN, xmlString(xml));
    if (replaced) zip.file(RELS, xmlString(rels));
    return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
  }

  async function originalImage(template, picture) {
    return new root.Blob([await template.zip.file(picture.path).async('uint8array')], {
      type: rasterMime(picture.extension),
    });
  }
  async function loadImage(blob) {
    const url = root.URL.createObjectURL(blob);
    try {
      const image = new root.Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(Error('The picture could not be decoded.'));
        image.src = url;
      });
      if (!image.naturalWidth || !image.naturalHeight)
        throw Error('The picture has no visible dimensions.');
      return image;
    } finally {
      root.URL.revokeObjectURL(url);
    }
  }

  async function fitImage(template, picture, file) {
    const problem = 'Choose a readable PNG or JPG picture up to 10 MB.';
    if (!file.size || file.size > MAX_IMAGE) throw Error(problem);
    const bytes = await file.arrayBuffer();
    if (!checkedPixels(bytes, 'png') && !checkedPixels(bytes, 'jpg')) throw Error(problem);
    const [before, replacement] = await Promise.all([
      loadImage(await originalImage(template, picture)),
      loadImage(file),
    ]);
    const pixelRatio = before.naturalWidth / before.naturalHeight;
    const maxSide = Math.min(
      2400,
      Math.max(
        900,
        before.naturalWidth,
        before.naturalHeight,
        replacement.naturalWidth,
        replacement.naturalHeight
      )
    );
    const canvas = root.document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(pixelRatio >= 1 ? maxSide : maxSide * pixelRatio));
    canvas.height = Math.max(1, Math.round(pixelRatio >= 1 ? maxSide / pixelRatio : maxSide));
    const type = rasterMime(picture.extension);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('This browser could not prepare the picture.');
    if (type === 'image/jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    const [l, t, r, b] = picture.crop;
    const width = canvas.width * (1 - l - r);
    const height = canvas.height * (1 - t - b);
    const scale = Math.min(width / replacement.naturalWidth, height / replacement.naturalHeight);
    const w = replacement.naturalWidth * scale;
    const h = replacement.naturalHeight * scale;
    ctx.drawImage(
      replacement,
      canvas.width * l + (width - w) / 2,
      canvas.height * t + (height - h) / 2,
      w,
      h
    );
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        bytes =>
          bytes && bytes.size <= MAX_IMAGE
            ? resolve(bytes)
            : reject(Error('The fitted picture could not be saved.')),
        type,
        0.95
      )
    );
  }

  root.WorkHubFdsEngine = {
    DOCX,
    MAX_FILE,
    MAX_TEXT,
    MAX_ROWS,
    open,
    empty,
    addedField,
    generate,
    originalImage,
    fitImage,
  };
})(window);
