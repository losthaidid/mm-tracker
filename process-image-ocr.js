(function (root) {
  'use strict';
  const E = root.WorkHubProcessImageEngine;
  const urls = path => new URL(path, document.baseURI).href;
  const maxDimension = 1440;
  let runtime;

  function loadRuntime() {
    runtime ||= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = urls('./vendor/tesseract/tesseract.min.js?v=6.0.1');
      script.onload = () =>
        root.Tesseract
          ? resolve(root.Tesseract)
          : reject(Error('Text recognition is unavailable.'));
      script.onerror = () => reject(Error('Could not load text recognition. Try again.'));
      document.head.append(script);
    }).catch(error => {
      runtime = null;
      throw error;
    });
    return runtime;
  }

  const canvas = (w, h) => {
    const node = document.createElement('canvas');
    node.width = w;
    node.height = h;
    return node;
  };

  async function loadImage(url) {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw Error('Could not open this image. Choose a PNG, JPEG, or WebP flowchart.');
    }
    const w = image.naturalWidth,
      h = image.naturalHeight;
    if (!w || !h || w * h > 45e6) throw Error('Crop or resize this large image and try again.');
    const scale = Math.min(1, maxDimension / Math.max(w, h));
    const source = canvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    const ctx = source.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, source.width, source.height);
    ctx.drawImage(image, 0, 0, source.width, source.height);
    const data = ctx.getImageData(0, 0, source.width, source.height).data;
    const pixels = new Uint8Array(source.width * source.height);
    for (let i = 0, j = 0; i < pixels.length; i++, j += 4)
      pixels[i] = (data[j] * 54 + data[j + 1] * 183 + data[j + 2] * 19) >>> 8;
    return { source, image, pixels, width: source.width, height: source.height };
  }

  function crop(raster, box, { rotate = false, cleanLine = false, zoom = 3 } = {}) {
    const x = Math.max(0, Math.floor(box.x)),
      y = Math.max(0, Math.floor(box.y));
    const w = Math.min(raster.width - x, Math.ceil(box.w)),
      h = Math.min(raster.height - y, Math.ceil(box.h));
    const local = canvas(w, h);
    const context = local.getContext('2d');
    const frame = context.createImageData(w, h);
    const bytes = frame.data;
    for (let row = 0; row < h; row++) {
      const span = box.spans?.[row];
      for (let col = 0; col < w; col++) {
        const atX = x + col,
          atY = y + row;
        let value = raster.pixels[atY * raster.width + atX];
        if (span && (atX <= span[0] || atX >= span[1])) value = 255;
        if (cleanLine && Math.abs((box.line.horizontal ? atY : atX) - box.line.axis) <= 0)
          value = 255;
        const k = (row * w + col) * 4;
        bytes[k] = bytes[k + 1] = bytes[k + 2] = value;
        bytes[k + 3] = 255;
      }
    }
    context.putImageData(frame, 0, 0);
    const width = (rotate ? h : w) * zoom + 32,
      height = (rotate ? w : h) * zoom + 32;
    const larger = canvas(width, height);
    const draw = larger.getContext('2d');
    draw.fillStyle = 'white';
    draw.fillRect(0, 0, width, height);
    if (rotate) {
      draw.translate(width - 16, 16);
      draw.rotate(Math.PI / 2);
    } else draw.translate(16, 16);
    draw.drawImage(local, 0, 0, w * zoom, h * zoom);
    return larger;
  }

  function tidy(value) {
    return value
      .trim()
      .replace(/[ \t]+/g, ' ')
      .replace(/ *\n */g, '\n');
  }

  async function startWorker(T, signal) {
    let timeout;
    let onAbort, failure;
    const waiting = new Promise((_, reject) => {
      timeout = root.setTimeout(
        () => reject(Error('Text recognition is taking too long to load. Try again.')),
        65000
      );
      onAbort = () => reject(new DOMException('Cancelled', 'AbortError'));
      signal.addEventListener('abort', onAbort, { once: true });
      failure = () =>
        reject(Error('Could not start text recognition. Try reopening the importer.'));
    });
    let abandoned = false;
    const worker = T.createWorker('eng', 1, {
      workerPath: urls('./vendor/tesseract/worker.min.js?v=6.0.1'),
      workerBlobURL: false,
      corePath: urls('./vendor/tesseract/tesseract-core-lstm.js'),
      langPath: urls('./vendor/tesseract'),
      cachePath: 'workhub-tesseract-english-1',
      errorHandler: failure,
    }).then(value => {
      if (abandoned) void value.terminate();
      return value;
    });
    try {
      return await Promise.race([worker, waiting]);
    } catch (error) {
      abandoned = true;
      throw error;
    } finally {
      root.clearTimeout(timeout);
      signal.removeEventListener('abort', onAbort);
    }
  }

  async function read(raster, layout, { signal, progress }) {
    if (!layout.boxes.length)
      return { name: 'Imported flowchart', start: '', steps: [], edges: [] };
    progress('Loading text recognition…');
    let advanced, worker;
    try {
      advanced = await root.WorkHubProcessImageText?.start(signal);
    } catch {
      signal.throwIfAborted();
      progress('Loading standard text recognition…');
    }
    const stop = () => {
      advanced?.stop();
      void worker?.terminate().catch(() => {});
    };
    let abort;
    const cancelled = new Promise((_, reject) => {
      abort = () => {
        stop();
        reject(new DOMException('Cancelled', 'AbortError'));
      };
      signal.addEventListener('abort', abort, { once: true });
    });
    void cancelled.catch(() => {});
    async function recognize(box, options = {}) {
      if (!box) return { text: '', confidence: 0 };
      signal.throwIfAborted();
      if (advanced) {
        try {
          const result = await advanced.recognize(raster, box, options);
          if (!options.header || /[\p{L}]{3}/u.test(result.text)) return result;
        } catch {
          signal.throwIfAborted();
          advanced.stop();
          advanced = null;
          progress('Loading standard text recognition…');
        }
      }
      if (!worker) {
        const runtime = await loadRuntime();
        signal.throwIfAborted();
        worker = await startWorker(runtime, signal);
      }
      const { data } = await Promise.race([
        worker.recognize(crop(raster, box, options), {
          tessedit_pageseg_mode: String(options.mode || 6),
          tessedit_char_whitelist: options.characters || '',
          user_defined_dpi: '150',
        }),
        cancelled,
      ]);
      return { text: tidy(data.text || ''), confidence: data.confidence || 0 };
    }
    try {
      const readings = { name: '', lanes: [], steps: [], notes: {}, labels: [] };
      if (layout.frame.title)
        readings.name = (await recognize(layout.frame.title, { mode: 7, header: true })).text
          .replace(/^[•*·+]+\s*/, '')
          .split('\n')
          .filter(line => /[\p{L}]{3}/u.test(line))
          .join(' ')
          .slice(0, 200);
      for (const lane of layout.frame.lanes) {
        let title = await recognize(lane, { rotate: true, mode: 7 });
        if (!title.text || title.confidence < 35) {
          const alternate = await recognize(lane, { rotate: true, mode: 11, zoom: 4 });
          if (alternate.confidence > title.confidence) title = alternate;
        }
        readings.lanes.push(
          title.text.length > 2 && title.confidence > 24 ? title.text.slice(0, 120) : ''
        );
      }
      for (const [index, box] of layout.boxes.entries()) {
        progress(`Reading step ${index + 1} of ${layout.boxes.length}…`);
        const small = box.w <= 35 && box.h <= 35;
        const region = box.nested
          ? {
              x: box.x,
              y: box.y + 1,
              w: box.w,
              h: Math.max(6, Math.min(...box.nested.map(child => child.y)) - box.y - 1),
            }
          : box;
        let result = await recognize(region, {
          zoom: small ? 5 : 4,
          mode: small ? 10 : 6,
          step: true,
        });
        if (small && !/^[A-Z]\d?$/.test(result.text) && Math.abs(box.w / box.h - 1) <= 0.35) {
          const inner = {
            x: box.x + box.w * 0.2,
            y: box.y + box.h * 0.16,
            w: box.w * 0.6,
            h: box.h * 0.68,
          };
          const letter = await recognize(inner, {
            zoom: 7,
            mode: 10,
            characters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
          });
          if (/^[A-Z]\d?$/.test(letter.text)) result = letter;
        }
        if (
          !box.nested &&
          box.type === 'task' &&
          box.h >= 32 &&
          !/\b(?:MIGO|MB[0-9S]+|ME\d{2}[A-Z]?|T\s*[-–.]?\s*c[oa][df]e)\b/i.test(result.text)
        ) {
          const bottom = Math.min(18, Math.floor(box.h * 0.36));
          const footer = await recognize(
            { x: box.x + box.w * 0.13, y: box.y + box.h - bottom - 1, w: box.w * 0.74, h: bottom },
            { mode: 11, zoom: 5 }
          );
          result.footer = footer.text;
        }
        readings.steps.push(result);
        if (box.nested) {
          const notes = [];
          for (const child of box.nested) {
            const sample = await recognize(child, { zoom: 4, step: true });
            if (sample.text)
              notes.push(
                sample.precise ? E.groupNote(sample.text) : sample.text.replace(/\n/g, ' ')
              );
          }
          readings.notes[index] = notes;
        }
      }
      progress('Reading SAP notes and branch labels…');
      for (const note of layout.callouts.slice(0, 32)) {
        const result = await recognize(note);
        if (/\b(?:mov(?:e|ement)|mvt|s\s*loc|storage location)\b/i.test(result.text))
          (readings.notes[note.index] ||= []).push(result.text);
      }
      for (const [index, edge] of layout.edges.entries()) {
        if (layout.boxes[edge.source].type !== 'decision') continue;
        const region = E.labelRegion(edge, layout.boxes[edge.target], raster.width);
        if (!region) continue;
        const guess = await recognize(region, { mode: 11, cleanLine: true, zoom: 4 });
        const label =
          /\b(yes|no|amend|delete|asset|cost\s*cent[er]{2}|write\s*[-–]?\s*off|approved|rejected|pass|fail)\b/i.exec(
            guess.text
          )?.[0];
        if (label) readings.labels[index] = label[0].toUpperCase() + label.slice(1).toLowerCase();
      }
      return E.draftFromReadings(layout, readings);
    } finally {
      signal.removeEventListener('abort', abort);
      if (!signal.aborted) stop();
    }
  }

  root.WorkHubProcessImageOCR = { loadImage, read };
})(window);
