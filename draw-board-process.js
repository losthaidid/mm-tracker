/** Turn selected Draw Board objects into a staged, editable process. */
(function (root) {
  'use strict';
  function convert(items) {
    const D = root.WorkHubDrawEngine,
      E = root.WorkHubRehearsalEngine,
      A = root.WorkHubProcessCanvasArt;
    if (!items.length) throw Error('Select the drawings you want to turn into a process.');
    const id = () => root.crypto.randomUUID(),
      now = new Date().toISOString();
    const p = E.normalize(E.seed(id(), now, true));
    const base = { ...p.steps[0], next: '', owner: '' };
    p.name = 'Draw Board process';
    p.notes = '';
    p.steps = [];
    const rows = items.map(item => ({ item, box: D.objectBounds(item) }));
    const left = Math.min(...rows.map(({ box }) => box.x)),
      top = Math.min(...rows.map(({ box }) => box.y));
    const span = Math.max(
      ...rows.flatMap(({ box }) => [box.x + box.w - left, box.y + box.h - top])
    );
    const scale = Math.min(1, 3600 / Math.max(1, span));
    const x = value => 60 + (value - left) * scale,
      y = value => 70 + (value - top) * scale;
    const shapes = rows.filter(({ item }) => item.kind === 'ellipse' || item.kind === 'polygon');
    const labels = rows.filter(({ item }) => item.kind === 'text');
    const enclosed = new Map();
    for (const label of labels) {
      const cx = label.box.x + label.box.w / 2,
        cy = label.box.y + label.box.h / 2;
      const shape = shapes
        .filter(
          ({ box }) => cx >= box.x && cy >= box.y && cx <= box.x + box.w && cy <= box.y + box.h
        )
        .sort((a, b) => a.box.w * a.box.h - b.box.w * b.box.h)[0];
      if (shape) {
        if (!enclosed.has(shape)) enclosed.set(shape, []);
        enclosed.get(shape).push(label);
      }
    }
    const attached = new Set([...enclosed.values()].flat());
    const readable = value => value.replace(/\s+/g, ' ').trim().slice(0, 300);
    for (const row of [...shapes, ...labels.filter(row => !attached.has(row))]) {
      const { item, box } = row;
      const text =
        item.kind === 'text'
          ? item.text
          : (enclosed.get(row) || []).map(r => r.item.text).join('\n');
      const type = /^(start|end|finish)$/i.test(text.trim())
        ? 'result'
        : /\?\s*$/.test(text)
          ? 'decision'
          : 'task';
      const step = {
        ...base,
        id: id(),
        type,
        title: readable(text) || 'Drawn shape',
        instruction: text.trim(),
        x: x(box.x),
        y: y(box.y),
      };
      if (shapes.includes(row)) {
        const w = Math.max(36, box.w * scale),
          h = Math.max(36, box.h * scale);
        step.drawShape = {
          w,
          h,
          color: item.color,
          kind: item.kind,
          ...(item.kind === 'polygon'
            ? {
                points: item.points.map(([px, py]) => [
                  (w * (px - box.x)) / Math.max(1, box.w),
                  (h * (py - box.y)) / Math.max(1, box.h),
                ]),
              }
            : {}),
        };
      }
      p.steps.push(step);
    }
    if (!p.steps.length)
      p.steps.push({ ...base, id: id(), title: 'Draw Board sketch', x: 30, y: 3 });
    if (p.steps.length > 80) throw Error('Select up to 80 shapes and standalone text objects.');
    p.steps.sort((a, b) => a.y - b.y || a.x - b.x);
    const consumed = new Set([...shapes, ...labels]);
    for (const { item, box } of rows.filter(row => !consumed.has(row))) {
      for (const points of item.paths || [item.points]) {
        if (!points?.length) continue;
        const coords = points.map(([px, py]) => [x(px), y(py)]);
        if (coords.length === 1) coords.push([coords[0][0] + 1, coords[0][1]]);
        const [a, b] = [coords[0], coords.at(-1)].map(([x, y]) =>
          A.connectionDrop(p.steps, { x, y })
        );
        if (item.kind === 'line' && a && b && a.step.id !== b.step.id) {
          E.connect(p, a.step.id, b.step.id, { start: a.anchor, end: b.anchor });
          E.setConnector(p, {
            from: a.step.id,
            to: b.step.id,
            via: [],
            style: 'straight',
            start: a.anchor,
            end: b.anchor,
          });
        } else {
          const markX = x(box.x),
            markY = y(box.y);
          const stride = Math.ceil((coords.length - 1) / 299);
          p.annotations.push({
            id: id(),
            type: 'trace',
            color: item.color,
            width: A.clamp(item.size * scale, 1, 20),
            x: markX,
            y: markY,
            points: coords
              .filter((_, i) => i === coords.length - 1 || i % stride === 0)
              .map(([px, py]) => [px - markX, py - markY]),
          });
        }
      }
    }
    if (p.annotations.length > 100) throw Error('Select up to 100 individual strokes.');
    p.startId =
      p.steps.find(step => /^start$/i.test(step.title))?.id ||
      p.steps.find(step => !p.steps.some(other => E.connections(other).includes(step.id)))?.id ||
      p.steps[0].id;
    return p;
  }
  function shape(step) {
    const d = step.drawShape;
    if (!d) return '';
    return d.kind === 'ellipse'
      ? `<ellipse cx="${d.w / 2}" cy="${d.h / 2}" rx="${d.w / 2}" ry="${d.h / 2}" stroke="${d.color}"/>`
      : `<polygon points="${d.points.map(p => p.join(',')).join(' ')}" stroke="${d.color}"/>`;
  }
  root.WorkHubDrawProcess = { convert, shape };
})(window);
