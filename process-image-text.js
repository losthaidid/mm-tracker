(function (root) {
  'use strict';
  const inputHeight = 48;

  function canvas(w, h) {
    const node = document.createElement('canvas');
    node.width = w;
    node.height = h;
    return node;
  }

  function crop(raster, box, { cleanLine, rotate, step } = {}) {
    const source = raster.image;
    const sx = source.naturalWidth / raster.width,
      sy = source.naturalHeight / raster.height;
    const x = Math.max(0, Math.floor(box.x * sx)),
      y = Math.max(0, Math.floor(box.y * sy));
    const w = Math.min(source.naturalWidth - x, Math.ceil(box.w * sx));
    const h = Math.min(source.naturalHeight - y, Math.ceil(box.h * sy));
    const scale = Math.min(1, 1600 / Math.max(w, h));
    const node = canvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    const ctx = node.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, node.width, node.height);
    ctx.drawImage(source, x, y, w, h, 0, 0, node.width, node.height);
    const bitmap = ctx.getImageData(0, 0, node.width, node.height),
      image = bitmap.data;
    const dx = w / node.width,
      dy = h / node.height;
    let blueRight = -1,
      blueBottom = -1,
      colored = 0;
    if (step) {
      const cornerWidth = Math.min(node.width, Math.max(15 * sx * scale, node.width / 3));
      const cornerHeight = Math.min(node.height, Math.max(8 * sy * scale, node.height / 4));
      for (let row = 0; row < cornerHeight; row++)
        for (let col = 0; col < cornerWidth; col++) {
          const i = (row * node.width + col) * 4;
          if (image[i + 2] > image[i] + 22 && image[i + 1] > image[i] + 10) {
            colored++;
            blueRight = Math.max(blueRight, col);
            blueBottom = Math.max(blueBottom, row);
          }
        }
    }
    for (let row = 0; row < node.height; row++) {
      const py = (y + row * dy) / sy;
      const span = box.spans?.[Math.floor(py - box.y)];
      for (let col = 0; col < node.width; col++) {
        const px = (x + col * dx) / sx;
        const i = (row * node.width + col) * 4;
        let value = (image[i] * 54 + image[i + 1] * 183 + image[i + 2] * 19) >>> 8;
        if (
          (span && (px <= span[0] || px >= span[1])) ||
          (colored >= 3 && row <= blueBottom + 1 && col <= blueRight + 1) ||
          (cleanLine &&
            box.line &&
            Math.abs((box.line.horizontal ? py : px) - box.line.axis) < 0.65)
        )
          value = 255;
        image[i] = image[i + 1] = image[i + 2] = value;
      }
    }
    ctx.putImageData(bitmap, 0, 0);
    if (!rotate) return node;
    const turned = canvas(node.height, node.width);
    const drawing = turned.getContext('2d', { willReadFrequently: true });
    drawing.translate(turned.width, 0);
    drawing.rotate(Math.PI / 2);
    drawing.drawImage(node, 0, 0);
    return turned;
  }

  function textLines(picture, maxWidth, threshold = 186) {
    const { width, height } = picture;
    const rgba = picture.getContext('2d').getImageData(0, 0, width, height).data;
    const bands = [];
    for (let y = 0; y < height; y++) {
      let ink = 0;
      for (let x = 0; x < width; x++) if (rgba[(y * width + x) * 4] < threshold) ink++;
      if (ink < 2) continue;
      const band = bands.at(-1);
      if (band && band.end === y - 1) band.end = y;
      else bands.push({ start: y, end: y });
    }
    const prepared = canvas(64, inputHeight);
    return bands
      .filter(band => band.end > band.start)
      .slice(0, 22)
      .flatMap(({ start, end }) => {
        const y = Math.max(0, start - 1),
          h = Math.min(height, end + 2) - y;
        let left = width,
          right = -1;
        for (let row = y; row < y + h; row++)
          for (let col = 0; col < width; col++)
            if (rgba[(row * width + col) * 4] < threshold) {
              left = Math.min(left, col);
              right = Math.max(right, col);
            }
        if (right - left < 2) return [];
        const x = Math.max(0, left - 2),
          w = Math.min(width, right + 3) - x;
        const lineWidth = Math.max(18, Math.min(maxWidth, Math.ceil((inputHeight * w) / h)));
        prepared.width = lineWidth;
        const ctx = prepared.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(picture, x, y, w, h, 0, 0, lineWidth, inputHeight);
        const frame = ctx.getImageData(0, 0, lineWidth, inputHeight).data;
        const data = new Uint8Array(lineWidth * inputHeight);
        for (let i = 0; i < data.length; i++) data[i] = frame[i * 4];
        return [{ width: lineWidth, data }];
      });
  }

  async function start(signal) {
    const worker = new Worker(new URL('./process-image-text-worker.js?v=1', document.baseURI));
    let pending,
      sequence = 0,
      closed = false;
    function finish(error) {
      if (closed) return;
      closed = true;
      signal.removeEventListener('abort', onAbort);
      worker.terminate();
      pending?.reject(error || new DOMException('Cancelled', 'AbortError'));
      pending = null;
    }
    const onAbort = () => finish();
    signal.addEventListener('abort', onAbort, { once: true });
    worker.onerror = () => finish(Error('Advanced text recognition is unavailable.'));
    worker.onmessage = ({ data }) => {
      if (!pending || data.id !== pending.id) return;
      const waiting = pending;
      pending = null;
      if (data.error) waiting.reject(Error(data.error));
      else waiting.resolve(data.results);
    };
    function request(lines) {
      if (closed || signal.aborted)
        return Promise.reject(new DOMException('Cancelled', 'AbortError'));
      return new Promise((resolve, reject) => {
        pending = { id: ++sequence, resolve, reject };
        worker.postMessage({ id: sequence, lines }, lines?.map(line => line.data.buffer) || []);
      });
    }
    const timer = root.setTimeout(
      () => finish(Error('Advanced text recognition took too long to start.')),
      55000
    );
    try {
      await request();
    } catch (error) {
      finish();
      throw error;
    } finally {
      root.clearTimeout(timer);
    }
    return {
      stop: finish,
      async recognize(raster, box, options = {}) {
        const lines = textLines(crop(raster, box, options), options.header ? 2400 : 768);
        if (!lines.length) return { text: '', confidence: 0 };
        const decoded = (await request(lines)).filter(
          line => line.confidence >= 30 && /[\p{L}\p{N}]/u.test(line.text)
        );
        const confidence = decoded.length
          ? Math.round(decoded.reduce((sum, row) => sum + row.confidence, 0) / decoded.length)
          : 0;
        return { text: decoded.map(row => row.text).join('\n'), confidence, precise: true };
      },
    };
  }

  root.WorkHubProcessImageText = { start };
})(window);
