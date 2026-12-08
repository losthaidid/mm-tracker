/** Local Process Hub exports. Canvas keeps user text literal and supports browser fonts.
 * PDF pages are rasterised individually to bound memory; no files are uploaded. */
(function (root) {
  'use strict';
  const E = root.WorkHubRehearsalEngine;
  const base = new URL(
    './',
    root.document?.currentScript?.src || root.document?.baseURI || root.location.href
  );
  let pdfLibrary;
  const ink = '#24453e',
    muted = '#61776f',
    accent = '#367c6b';
  const font = (size, bold = false) => `${bold ? 600 : 400} ${size}px system-ui, sans-serif`;
  function wrap(ctx, value, width) {
    const lines = [];
    for (const paragraph of String(value ?? '').split('\n')) {
      let line = '';
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        if (line && ctx.measureText(line + ' ' + word).width <= width) {
          line += ' ' + word;
          continue;
        }
        if (line) {
          lines.push(line);
          line = '';
        }
        for (const char of word) {
          if (line && ctx.measureText(line + char).width > width) {
            lines.push(line);
            line = '';
          }
          line += char;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  function rounded(c, x, y, w, h, r = 14) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function context(canvas) {
    const c = canvas.getContext('2d');
    if (!c) throw Error('This browser could not open the exporter. Try a desktop browser.');
    return c;
  }
  function toBlob(canvas, type = 'image/png', quality) {
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        blob =>
          blob ? resolve(blob) : reject(Error('The image could not be prepared. Try again.')),
        type,
        quality
      )
    );
  }
  function stepSections(p, s, scope, state = {}) {
    const title = id => p.steps.find(x => x.id === id)?.title || 'End of route';
    const common = [
      ['Responsible person / role', s.owner],
      ['Transaction / reference codes', s.tcode],
      ['Before you start', s.prerequisites],
      ['Instructions', scope === 'audience' ? s.audienceText || s.instruction : s.instruction],
      ['Inputs', s.inputs],
      ['Expected result', s.expected],
      ['Outputs', s.outputs],
      ['System / tool', s.system],
      ['Typical working time', s.workingTime],
      ...E.ENTITY_FIELDS.map(([k, label]) => [label, s.entity?.[k]]),
      ['Decision question', s.decision?.question],
      [
        'Decision answers',
        s.decision?.answers
          .map(
            a => a.label + ' → ' + title(a.next) + (a.next === s.next ? ' (automatic default)' : '')
          )
          .join('\n'),
      ],
      ['Normal next step', s.next ? title(s.next) : 'End of route'],
      ['Alternative routes', (s.alternatives || []).map(title).join('\n')],
      ['Exception route', s.failNext ? title(s.failNext) : 'Stop at the exception'],
    ];
    if (scope === 'reference')
      common.push(
        ['If it fails / common errors and solutions', s.failure],
        ['Configuration / setup', s.configuration],
        ['Testing checklist', s.testing],
        ['Explanation for users', s.audienceText],
        ['Reference URL', s.link],
        [
          'Sample value changes',
          s.changes
            .map(c => c.field + (c.operator === 'add' ? ' += ' : ' = ') + c.value)
            .join('\n'),
        ],
        ...[
          ['projectId', 'Related project', state.projects, 'name'],
          ['ticketId', 'Related ticket', state.tickets, 'ticket'],
          ['itemId', 'Related project item', state.specs, 'description'],
          ['noteId', 'Knowledge note', state.workhub?.notes, 'title'],
        ].map(([key, label, rows, field]) => [
          label,
          s[key] ? rows?.find(r => r.id === s[key])?.[field] || 'Saved reference unavailable' : '',
        ])
      );
    return common.filter(([, value]) => value);
  }
  function ordered(p) {
    const seen = new Set(),
      list = [],
      map = new Map(p.steps.map(s => [s.id, s]));
    let id = p.startId;
    while (id && map.has(id) && !seen.has(id)) {
      const step = map.get(id);
      list.push(step);
      seen.add(id);
      id = step.next;
    }
    return [...list, ...p.steps.filter(s => !seen.has(s.id))];
  }
  // Measure static text and connector geometry once. The video paints the visible
  // portion directly at recording resolution as its camera moves.
  async function loadScreens(p) {
    const sources = [...new Set(p.steps.filter(step => step.screen).map(step => step.image))];
    const pictures = await Promise.all(
      sources.map(async source => {
        try {
          if (typeof root.Image === 'function') {
            const image = new root.Image();
            image.src = source;
            await image.decode();
            return [source, image];
          }
          const [, type, data] = source.match(/^data:(image\/(?:jpeg|png|webp));base64,(.*)$/);
          const bytes = Uint8Array.from(root.atob(data), char => char.charCodeAt(0));
          return [source, await root.createImageBitmap(new Blob([bytes], { type }))];
        } catch {
          return [source, null];
        }
      })
    );
    return new Map(pictures);
  }
  function diagramPainter(c, p, sequence, keys, images = new Map()) {
    const art = root.WorkHubProcessCanvasArt;
    const nodes = new Map(p.steps.map(step => [step.id, step]));
    c.save();
    c.font = font(15, true);
    const cards = sequence.map(step => ({
      step,
      lines: wrap(c, step.title, 184),
      box: { x: step.x, y: step.y, ...(art?.cardSize(step) || { w: 210, h: 100 }) },
    }));
    const edges = [];
    const routes = new Map();
    for (const from of p.steps) {
      for (const [kind, id] of [
        ['normal', from.next],
        ...from.alternatives.map(id => ['normal', id]),
        ['exception', from.failNext],
      ]) {
        const to = nodes.get(id);
        if (!to) continue;
        const connector = E.connector(p, from.id, to.id);
        const geometry = art?.linkGeometry(from, to, connector);
        const origin = { x: from.x + 210, y: from.y + 50 };
        const destination = { x: to.x, y: to.y + 50 };
        const bend = Math.max(70, Math.abs(destination.x - origin.x) * 0.45);
        const drop = destination.x <= origin.x ? 150 : 0;
        const segments = geometry?.segments || [
          [
            origin,
            { x: origin.x + bend, y: origin.y + drop },
            { x: destination.x - bend, y: destination.y + drop },
            destination,
          ],
        ];
        const points = segments.flat();
        const xs = points.map(point => point.x),
          ys = points.map(point => point.y);
        const x = Math.min(...xs),
          y = Math.min(...ys);
        const answer = from.decision?.answers.findIndex(choice => choice.next === id);
        const label = answer >= 0 ? keys.get(from.id) + String.fromCharCode(65 + answer) : '';
        c.font = font(12, true);
        const width = c.measureText(label).width;
        const mid = geometry?.point(0.5) || {
          x: (origin.x + destination.x) / 2,
          y: (origin.y + destination.y) / 2 + drop * 0.75,
        };
        const start = geometry?.start || origin,
          end = geometry?.end || destination;
        const previous = geometry?.point(0.98) || { x: end.x - 10, y: end.y };
        const angle = Math.atan2(end.y - previous.y, end.x - previous.x);
        edges.push({
          from: from.id,
          to: to.id,
          kind,
          start,
          end,
          angle,
          segments,
          label,
          labelWidth: width,
          labelX: mid.x - width / 2,
          labelY: mid.y - 7,
          box: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y },
        });
        if (!routes.has(from.id)) routes.set(from.id, new Map());
        routes.get(from.id).set(
          to.id,
          geometry || {
            start,
            end,
            point: t => E.point(from, to, t, connector),
          }
        );
      }
    }
    c.restore();
    const marks = p.annotations.map(mark => ({ mark, box: art?.box(mark, p.steps) }));
    const visible = (box, view) =>
      !box ||
      !view ||
      (box.x + box.w >= view.x - 32 &&
        box.x <= view.x + view.w + 32 &&
        box.y + box.h >= view.y - 32 &&
        box.y <= view.y + view.h + 32);

    function paintCard(card, color) {
      const { step, lines, box } = card;
      const image = step.screen && images.get(step.image);
      if (image) {
        c.drawImage(image, box.x, box.y, box.w, box.h);
        c.strokeStyle = color || accent;
        c.lineWidth = color ? 3 : 1.5;
        c.strokeRect(box.x, box.y, box.w, box.h);
        c.fillStyle = ink;
        c.font = font(13, true);
        c.fillText(step.screen.caption || step.title, box.x, box.y + box.h + 16, box.w);
        return;
      }
      if (step.drawShape) {
        const d = step.drawShape;
        c.beginPath();
        if (d.kind === 'ellipse')
          c.ellipse(box.x + box.w / 2, box.y + box.h / 2, box.w / 2, box.h / 2, 0, 0, 2 * Math.PI);
        else {
          d.points.forEach(([x, y], i) =>
            i ? c.lineTo(box.x + x, box.y + y) : c.moveTo(box.x + x, box.y + y)
          );
          c.closePath();
        }
        c.fillStyle = '#fffefa';
        c.fill();
        c.strokeStyle = color || d.color;
        c.lineWidth = color ? 3 : 1.5;
        c.stroke();
        c.fillStyle = ink;
        c.font = font(14, true);
        c.textAlign = 'center';
        c.fillText(step.title, box.x + box.w / 2, box.y + box.h / 2 + 5, Math.max(1, box.w - 16));
        c.textAlign = 'left';
        return;
      }
      c.fillStyle = '#fffefa';
      c.strokeStyle = color || (step.id === p.startId ? accent : '#bacfc0');
      c.lineWidth = color || step.id === p.startId ? 3 : 1.5;
      rounded(c, step.x, step.y, box.w, box.h, step.type === 'document' ? 5 : 15);
      c.fill();
      c.stroke();
      c.fillStyle = color || accent;
      c.font = font(11, true);
      c.fillText(
        keys.get(step.id) +
          ' / ' +
          step.type.toUpperCase() +
          (step.id === p.startId ? ' / START' : ''),
        step.x + 13,
        step.y + 23
      );
      c.fillStyle = ink;
      c.font = font(15, true);
      lines
        .slice(0, 3)
        .forEach((line, i) =>
          c.fillText(
            i === 2 && lines.length > 3 ? line.slice(0, -1) + '…' : line,
            step.x + 13,
            step.y + 47 + i * 18
          )
        );
    }
    function paintEdge(edge, color) {
      const { start, end, angle, segments, label, labelX, labelY, labelWidth } = edge;
      c.strokeStyle = color || (edge.kind === 'exception' ? '#ba7770' : '#7a9e8e');
      c.lineWidth = color ? 3.6 : 2.5;
      c.setLineDash(edge.kind === 'exception' ? [6, 6] : []);
      c.beginPath();
      c.moveTo(start.x, start.y);
      for (const [, a, b, destination] of segments)
        c.bezierCurveTo(a.x, a.y, b.x, b.y, destination.x, destination.y);
      c.stroke();
      c.setLineDash([]);
      if (label) {
        c.font = font(12, true);
        c.fillStyle = '#f4f4ed';
        c.fillRect(labelX - 4, labelY - 13, labelWidth + 8, 19);
        c.fillStyle = ink;
        c.fillText(label, labelX, labelY);
      }
      c.fillStyle = c.strokeStyle;
      c.beginPath();
      c.moveTo(end.x, end.y);
      c.lineTo(end.x - 12 * Math.cos(angle - 0.5), end.y - 12 * Math.sin(angle - 0.5));
      c.lineTo(end.x - 12 * Math.cos(angle + 0.5), end.y - 12 * Math.sin(angle + 0.5));
      c.closePath();
      c.fill();
    }
    return {
      nodes,
      route: (from, to) => routes.get(from)?.get(to),
      paint(view, active) {
        for (const edge of edges) {
          if (!visible(edge.box, view)) continue;
          const onRoute =
            active &&
            edge.from === active.id &&
            edge.to === active.nextId &&
            (edge.kind === 'exception') === (active.outcome === 'failure');
          paintEdge(edge, onRoute ? active.color : '');
        }
        let selected;
        for (const card of cards) {
          if (!visible(card.box, view)) continue;
          if (card.step.id === active?.id) selected = card;
          else paintCard(card);
        }
        if (selected) paintCard(selected, active.color);
        if (art)
          art.draw(c, {
            steps: p.steps,
            annotations: marks.filter(item => visible(item.box, view)).map(item => item.mark),
          });
      },
    };
  }
  function diagram(process, images) {
    const p = E.normalize(process),
      canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 600;
    const c = context(canvas);
    c.font = font(38, true);
    const titles = wrap(c, p.name, 1488),
      header = Math.max(170, 100 + titles.length * 46);
    const sequence = ordered(p),
      keys = new Map(sequence.map((s, i) => [s.id, String(i + 1).padStart(2, '0')]));
    const decisionRows = sequence.flatMap(s =>
      (s.decision?.answers || []).map((a, i) => ({
        key: keys.get(s.id) + String.fromCharCode(65 + i),
        label: a.label,
        target: p.steps.find(t => t.id === a.next)?.title || 'End route',
      }))
    );
    c.font = font(17);
    const legend = decisionRows
      .slice(0, 24)
      .flatMap(row =>
        wrap(
          c,
          row.key +
            ' · ' +
            row.label +
            ' → ' +
            (row.target.length > 100 ? row.target.slice(0, 97) + '…' : row.target),
          1488
        )
      );
    const legendHeight = legend.length
      ? 60 + legend.length * 25 + (decisionRows.length > 24 ? 30 : 0)
      : 0;
    const boxes = (p.annotations || [])
      .map(m => root.WorkHubProcessCanvasArt?.box(m, p.steps))
      .filter(Boolean);
    for (const edge of p.connectors || [])
      for (const pt of edge.via) boxes.push({ x: pt.x, y: pt.y, w: 40, h: 40 });
    const minX = Math.min(0, ...boxes.map(b => b.x - 20), ...p.steps.map(s => s.x - 90)),
      minY = Math.min(0, ...boxes.map(b => b.y - 20), ...p.steps.map(s => s.y - 40));
    const w =
        Math.max(640, ...boxes.map(b => b.x + b.w + 30), ...p.steps.map(s => s.x + 300)) - minX,
      h = Math.max(300, ...boxes.map(b => b.y + b.h + 30), ...p.steps.map(s => s.y + 160)) - minY;
    const scale = Math.min(2, 1488 / w, 1950 / h),
      graphHeight = Math.ceil(h * scale);
    canvas.height = header + graphHeight + 85 + legendHeight;
    c.fillStyle = '#f4f4ed';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#e1ece3';
    c.fillRect(0, 0, canvas.width, header);
    c.fillStyle = accent;
    c.font = font(15, true);
    c.fillText('PROCESS HUB / PROCESS MAP', 56, 37);
    c.fillStyle = ink;
    c.font = font(38, true);
    titles.forEach((line, i) => c.fillText(line, 56, 89 + i * 46));
    c.fillStyle = muted;
    c.font = font(17);
    c.fillText(
      `${p.steps.length} steps · ${p.scenarios.length} scenarios · Solid: normal route / Dashed: exception`,
      56,
      header - 24
    );
    c.save();
    c.translate(56 - minX * scale, header + 20 - minY * scale);
    c.scale(scale, scale);
    diagramPainter(c, p, sequence, keys, images).paint();
    c.restore();
    if (legend.length) {
      let y = header + graphHeight + 35;
      c.fillStyle = accent;
      c.font = font(15, true);
      c.fillText('DECISION ANSWERS', 56, y);
      c.fillStyle = ink;
      c.font = font(17);
      for (const line of legend) {
        y += 25;
        c.fillText(line, 56, y);
      }
      if (decisionRows.length > 24) {
        c.fillStyle = muted;
        c.fillText(
          `Showing 24 of ${decisionRows.length} answers. The PDF includes every decision and answer.`,
          56,
          y + 30
        );
      }
    }
    c.fillStyle = muted;
    c.font = font(16);
    c.fillText(
      'Defined process routes · Export the PDF for full step descriptions and reference details.',
      56,
      canvas.height - 25
    );
    return canvas;
  }
  const videoFormats = ['video/webm;codecs=vp8', 'video/mp4', 'video/webm'];
  const supportsRecording = () =>
    typeof root.HTMLCanvasElement?.prototype.captureStream === 'function' &&
    typeof root.MediaRecorder === 'function' &&
    videoFormats.some(type => root.MediaRecorder.isTypeSupported(type));
  const supportsWorkerVideo = () =>
    typeof root.Worker === 'function' &&
    typeof root.OffscreenCanvas === 'function' &&
    typeof root.VideoEncoder === 'function';
  const supportsVideo = () => supportsWorkerVideo() || supportsRecording();
  const videoSettings = { width: 1920, height: 1080, frameRate: 30, maxBytes: 96 * 1024 * 1024 };
  function videoScene(p, screen, { route, speed, scenarioName, images }) {
    const entries = route?.entries || E.plan(p, p.scenarios[0]).entries;
    if (!entries.length) throw Error('Choose a scenario with at least one playable step.');
    const rate = Number.isFinite(speed) && speed > 0 ? speed : 1;
    const total = entries.reduce((n, entry) => n + (entry.duration * 1000) / rate, 0);
    screen.width = videoSettings.width;
    screen.height = videoSettings.height;
    const c = context(screen);
    c.scale(screen.width / 1280, screen.height / 720);
    const sequence = ordered(p);
    const keys = new Map(sequence.map((step, i) => [step.id, String(i + 1).padStart(2, '0')]));
    const graph = diagramPainter(c, p, sequence, keys, images);
    const map = { x: 30, y: 98, w: 800, h: 590 };
    const panel = { x: 852, y: 98, w: 398, h: 590 };
    const textX = panel.x + 26;
    const textWidth = panel.w - 52;
    const captions = new Map();
    const center = step => {
      const size = step && root.WorkHubProcessCanvasArt?.cardSize(step);
      return { x: (step?.x || 0) + (size?.w || 210) / 2, y: (step?.y || 0) + (size?.h || 100) / 2 };
    };
    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
    let index = 0,
      stepStart = 0;

    function fitLines(text, width, count) {
      const lines = wrap(c, text, width);
      if (lines.length <= count) return lines;
      const shown = lines.slice(0, count);
      let last = shown.at(-1).trimEnd();
      while (last && c.measureText(last + '…').width > width) last = last.slice(0, -1);
      shown[count - 1] = last + '…';
      return shown;
    }
    c.font = font(32, true);
    const title = fitLines(p.name, 930, 1)[0];
    c.font = font(19, true);
    const scenarioLabel = fitLines(scenarioName || 'Walkthrough', textWidth, 1)[0];

    function caption(entry, step) {
      if (!captions.has(entry.id)) {
        c.font = font(34, true);
        const heading = fitLines(entry.title, textWidth, 4);
        const bodyY = 202 + heading.length * 42 + 13;
        c.font = font(23);
        const text = step?.audienceText || step?.instruction || step?.expected || '';
        captions.set(entry.id, {
          heading,
          bodyY,
          body: fitLines(text, textWidth, Math.floor((610 - bodyY) / 31) + 1),
        });
      }
      return captions.get(entry.id);
    }
    function drawMap(entry, from, to, phase, color) {
      const point = center(from);
      const path = to && graph.route(entry.id, entry.nextId);
      const fraction = path ? clamp((phase - 0.58) / 0.42, 0, 1) : 0;
      const t = fraction * fraction * (3 - 2 * fraction);
      let marker;
      if (path && fraction > 0) {
        marker = path.point(t);
        const target = center(to);
        // Complete the pan on the center of the next card, even if the link uses a corner anchor.
        point.x = marker.x + lerp(point.x - path.start.x, target.x - path.end.x, t);
        point.y = marker.y + lerp(point.y - path.start.y, target.y - path.end.y, t);
      }
      const zoom = 2.4 - 0.25 * Math.sin(Math.PI * t);
      const view = {
        x: point.x - map.w / zoom / 2,
        y: point.y - map.h / zoom / 2,
        w: map.w / zoom,
        h: map.h / zoom,
      };
      c.save();
      rounded(c, map.x, map.y, map.w, map.h, 18);
      c.clip();
      c.fillStyle = '#edf4ef';
      c.fillRect(map.x, map.y, map.w, map.h);
      c.translate(map.x - view.x * zoom, map.y - view.y * zoom);
      c.scale(zoom, zoom);
      c.strokeStyle = '#dce8e0';
      c.lineWidth = 0.5;
      c.beginPath();
      const spacing = 24;
      for (let x = Math.ceil(view.x / spacing) * spacing; x < view.x + view.w; x += spacing) {
        c.moveTo(x, view.y);
        c.lineTo(x, view.y + view.h);
      }
      for (let y = Math.ceil(view.y / spacing) * spacing; y < view.y + view.h; y += spacing) {
        c.moveTo(view.x, y);
        c.lineTo(view.x + view.w, y);
      }
      c.stroke();
      graph.paint(view, { ...entry, color });
      if (marker) {
        c.beginPath();
        c.arc(marker.x, marker.y, 5.5, 0, Math.PI * 2);
        c.fillStyle = color;
        c.fill();
        c.lineWidth = 1.5;
        c.strokeStyle = '#fffefa';
        c.stroke();
      }
      c.restore();
      rounded(c, map.x, map.y, map.w, map.h, 18);
      c.lineWidth = 1.5;
      c.strokeStyle = '#c8dad0';
      c.stroke();
    }
    function draw(within = 0) {
      const entry = entries[index];
      const from = graph.nodes.get(entry.id),
        to = graph.nodes.get(entry.nextId);
      const phase = Math.min(1, within / ((entry.duration * 1000) / rate));
      const highlight = entry.outcome === 'failure' ? '#9a3833' : '#19634e';
      c.fillStyle = '#f5f6f1';
      c.fillRect(0, 0, 1280, 720);
      c.fillStyle = '#e1ece3';
      c.fillRect(0, 0, 1280, 76);
      c.font = font(32, true);
      c.fillStyle = ink;
      c.fillText(title, 30, 49);
      c.font = font(21, true);
      c.textAlign = 'right';
      c.fillText(`Step ${index + 1} of ${entries.length}`, 1248, 49);
      c.textAlign = 'left';
      drawMap(entry, from, to, phase, highlight);

      rounded(c, panel.x, panel.y, panel.w, panel.h, 18);
      c.fillStyle = '#fffefa';
      c.fill();
      c.strokeStyle = '#c8dad0';
      c.lineWidth = 1.5;
      c.stroke();
      c.fillStyle = highlight;
      c.font = font(19, true);
      c.fillText(entry.outcome === 'failure' ? 'Exception route' : scenarioLabel, textX, 145);
      const { heading, body, bodyY } = caption(entry, from);
      c.fillStyle = ink;
      c.font = font(34, true);
      heading.forEach((line, i) => c.fillText(line, textX, 202 + i * 42));
      c.font = font(23);
      body.forEach((line, i) => c.fillText(line, textX, bodyY + i * 31));
      c.fillStyle = '#e1ece3';
      c.fillRect(textX, 656, textWidth, 7);
      c.fillStyle = highlight;
      c.fillRect(textX, 656, textWidth * phase, 7);
    }
    const targetRate = (videoSettings.maxBytes * 8 * 0.85) / (total / 1000);
    const bitrate = clamp(Math.round(targetRate), 2400000, 8000000);
    return {
      total,
      bitrate,
      draw(elapsed) {
        let duration = (entries[index].duration * 1000) / rate;
        while (index + 1 < entries.length && elapsed - stepStart >= duration) {
          stepStart += duration;
          index++;
          duration = (entries[index].duration * 1000) / rate;
        }
        draw(elapsed - stepStart);
      },
    };
  }
  function encodeVideo(p, { route, speed, scenarioName, alive, signal, progress }) {
    let worker;
    try {
      worker = new root.Worker(new URL('process-video-worker.js?v=20261208-drafts-1', base));
    } catch {
      return Promise.resolve(null);
    }
    return new Promise((resolve, reject) => {
      let timer,
        settled = false;
      const finish = (error, file) => {
        if (settled) return;
        settled = true;
        clearInterval(timer);
        signal?.removeEventListener('abort', cancel);
        worker.terminate();
        if (error) reject(error);
        else resolve(file);
      };
      const cancel = () => finish(Error('Export cancelled.'));
      timer = setInterval(() => {
        if (alive && !alive()) cancel();
      }, 250);
      signal?.addEventListener('abort', cancel, { once: true });
      if (signal?.aborted || (alive && !alive())) return cancel();
      worker.onerror = () => finish(null, null);
      worker.onmessage = ({ data }) => {
        if (alive && !alive()) return cancel();
        if (data.type === 'progress') progress?.(data.seconds);
        else if (data.type === 'done') finish(null, data.file);
        else if (data.type === 'unsupported') finish(null, null);
        else if (data.type === 'error') finish(Error(data.message));
      };
      try {
        worker.postMessage({ process: p, options: { route, speed, scenarioName } });
      } catch (error) {
        finish(error);
      }
    });
  }
  async function recordVideo(p, options) {
    if (!supportsRecording())
      throw Error(
        'This browser cannot record the walkthrough. Try exporting from desktop Chrome or Edge.'
      );
    const { alive, progress, signal } = options;
    const { frameRate, maxBytes } = videoSettings;
    const screen = document.createElement('canvas');
    const scene = videoScene(p, screen, { ...options, images: await loadScreens(p) });
    const stream = screen.captureStream(frameRate);
    const mimeType = videoFormats.find(type => root.MediaRecorder.isTypeSupported(type));
    try {
      const recorder = new root.MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: scene.bitrate,
      });
      scene.draw(0);
      return await new Promise((resolve, reject) => {
        let frame = 0,
          first,
          pausedAt,
          lastDraw = -Infinity,
          failed,
          bytes = 0,
          stopped = false,
          reported = -1;
        const chunks = [];
        const stop = error => {
          if (stopped) return;
          stopped = true;
          failed = error;
          cancelAnimationFrame(frame);
          document.removeEventListener('visibilitychange', visibility);
          signal?.removeEventListener('abort', cancel);
          if (recorder.state !== 'inactive') recorder.stop();
          else reject(error || Error('The browser stopped recording.'));
        };
        const cancel = () => stop(Error('Export cancelled.'));
        const visibility = () => {
          if (document.hidden && recorder.state === 'recording') {
            pausedAt = performance.now();
            recorder.pause();
            cancelAnimationFrame(frame);
            progress?.(null);
          } else if (!document.hidden && recorder.state === 'paused') {
            if (first !== undefined) first += performance.now() - pausedAt;
            pausedAt = undefined;
            reported = -1;
            recorder.resume();
            frame = requestAnimationFrame(tick);
          }
        };
        recorder.ondataavailable = event => {
          if (failed || !event.data.size) return;
          if (bytes + event.data.size > maxBytes) {
            failed = Error(
              'This recording is too large. Choose a shorter route or faster playback speed.'
            );
            stop(failed);
            return;
          }
          bytes += event.data.size;
          chunks.push(event.data);
        };
        recorder.onerror = () => stop(Error('The browser could not record the walkthrough.'));
        recorder.onstop = () => {
          cancelAnimationFrame(frame);
          document.removeEventListener('visibilitychange', visibility);
          signal?.removeEventListener('abort', cancel);
          if (failed || !bytes) reject(failed || Error('No video frames were recorded.'));
          else resolve(new Blob(chunks, { type: recorder.mimeType || mimeType }));
        };
        function tick(now) {
          if (alive && !alive()) return stop(Error('Export cancelled.'));
          first ??= now;
          const elapsed = now - first;
          if (now - lastDraw >= 1000 / frameRate - 1 || elapsed >= scene.total) {
            try {
              scene.draw(elapsed);
            } catch (error) {
              stop(error);
              return;
            }
            lastDraw = now;
          }
          const seconds = Math.ceil(Math.max(0, scene.total - elapsed) / 1000);
          if (seconds !== reported) {
            reported = seconds;
            progress?.(seconds);
          }
          if (elapsed >= scene.total) stop();
          else frame = requestAnimationFrame(tick);
        }
        recorder.start(1000);
        document.addEventListener('visibilitychange', visibility);
        signal?.addEventListener('abort', cancel, { once: true });
        if (signal?.aborted) cancel();
        else if (document.hidden) visibility();
        else frame = requestAnimationFrame(tick);
      });
    } finally {
      stream.getTracks().forEach(track => track.stop());
      screen.width = screen.height = 1;
    }
  }
  async function video(p, options) {
    if (supportsWorkerVideo()) {
      const file = await encodeVideo(p, options);
      if (file) return file;
    }
    return recordVideo(p, options);
  }
  async function pdf(p, options) {
    if (!pdfLibrary)
      pdfLibrary = import(new URL('vendor/pdf-lib/pdf-lib.esm.min.js', base).href).catch(() => {
        pdfLibrary = null;
        throw Error('The PDF exporter could not load. Refresh and try again.');
      });
    const { PDFDocument } = await pdfLibrary,
      doc = await PDFDocument.create();
    doc.setTitle(p.name);
    doc.setAuthor('Process Hub');
    let canvas,
      c,
      y,
      pageNumber = 0;
    const alive = options.alive || (() => true),
      check = () => {
        if (!alive()) throw Error('Export cancelled.');
      };
    async function finish() {
      if (!canvas) return;
      check();
      c.fillStyle = muted;
      c.font = font(17);
      c.fillText(
        `PROCESS HUB · ${options.scope === 'reference' ? 'Full reference' : 'User handout'} · Page ${pageNumber}`,
        64,
        1635
      );
      const blob = await toBlob(canvas, 'image/jpeg', 0.92),
        bytes = await blob.arrayBuffer();
      check();
      const picture = await doc.embedJpg(bytes),
        page = doc.addPage([595.28, 841.89]);
      page.drawImage(picture, { x: 0, y: 0, width: 595.28, height: 841.89 });
      canvas.width = 1;
      canvas.height = 1;
    }
    async function page() {
      await finish();
      check();
      if (++pageNumber > 240)
        throw Error(
          'This guide is very large. Choose User handout or shorten long reference notes before exporting.'
        );
      canvas = document.createElement('canvas');
      canvas.width = 1190;
      canvas.height = 1684;
      c = context(canvas);
      c.fillStyle = '#fffefa';
      c.fillRect(0, 0, 1190, 1684);
      c.fillStyle = accent;
      c.font = font(17, true);
      c.fillText(
        'PROCESS HUB / ' + (options.scope === 'reference' ? 'REFERENCE GUIDE' : 'USER HANDOUT'),
        64,
        55
      );
      c.strokeStyle = '#d4dfd2';
      c.beginPath();
      c.moveTo(64, 78);
      c.lineTo(1126, 78);
      c.stroke();
      y = 116;
    }
    async function paragraph(value, size = 22, bold = false, colour = ink) {
      if (!value) return;
      c.font = font(size, bold);
      const lines = wrap(c, value, 1062),
        lineHeight = size * 1.45;
      for (const line of lines) {
        if (y + lineHeight > 1580) await page();
        c.font = font(size, bold);
        c.fillStyle = colour;
        c.fillText(line, 64, y + size);
        y += lineHeight;
      }
      y += 14;
    }
    async function section(label, value) {
      if (!value) return;
      if (y + 100 > 1580) await page();
      await paragraph(label, 18, true, accent);
      await paragraph(value);
    }
    await page();
    await paragraph(p.name, 42, true);
    await paragraph(
      [
        p.processOwner && 'Owner: ' + p.processOwner,
        p.revision && 'Revision: ' + p.revision,
        p.steps.length + ' steps · ' + p.scenarios.length + ' scenarios',
      ]
        .filter(Boolean)
        .join(' · '),
      19,
      false,
      muted
    );
    const map = diagram(p, await loadScreens(p)),
      mapScale = Math.min(1062 / map.width, 780 / map.height),
      mapHeight = map.height * mapScale;
    if (y + mapHeight + 30 > 1580) await page();
    c.drawImage(map, 64, y, map.width * mapScale, mapHeight);
    y += mapHeight + 28;
    map.width = 1;
    map.height = 1;
    await section('Purpose / intended outcome', p.objective);
    await section('Description / context', p.notes);
    if (options.scope === 'reference') await section('Private presenter notes', p.presenterNotes);
    for (const [i, s] of ordered(p).entries()) {
      check();
      if (y + 230 > 1580) await page();
      await paragraph(`${String(i + 1).padStart(2, '0')} / ${s.title}`, 31, true);
      await paragraph(
        s.type.toUpperCase() + (s.id === p.startId ? ' · STARTING STEP' : ''),
        17,
        true,
        muted
      );
      for (const [label, value] of stepSections(p, s, options.scope, options.state))
        await section(label, value);
      if (s.image) {
        const image = await new Promise(resolve => {
          const i = new Image();
          i.onload = () => resolve(i);
          i.onerror = () => resolve(null);
          i.src = s.image;
        });
        if (image) {
          const scale = Math.min(1062 / image.width, 640 / image.height, 1),
            height = image.height * scale;
          if (y + height + 40 > 1580) await page();
          c.drawImage(image, 64, y, image.width * scale, height);
          y += height + 30;
        } else await paragraph('Reference screenshot could not be decoded.', 18, false, muted);
      }
      y += 25;
    }
    if (options.scope === 'reference')
      for (const scenario of p.scenarios) {
        if (y + 200 > 1580) await page();
        await paragraph('Scenario / ' + scenario.name, 30, true);
        await section('Notes', scenario.notes);
        await section(
          'Initial sample values',
          Object.entries(scenario.initial)
            .map(([key, value]) => key + ' = ' + value)
            .join('\n')
        );
        await section(
          'Defined outcomes and routes',
          p.steps
            .map(
              s =>
                s.title +
                ': ' +
                (scenario.choices[s.id] === 'failure' ? 'Exception' : 'Success') +
                (scenario.routes?.[s.id]
                  ? ' → ' + p.steps.find(x => x.id === scenario.routes[s.id])?.title
                  : '')
            )
            .join('\n')
        );
      }
    await finish();
    check();
    return new Blob([await doc.save()], { type: 'application/pdf' });
  }
  async function exportFile(process, options = {}) {
    const p = E.normalize(process);
    if (!p.steps.length) throw Error('Add at least one process step before exporting.');
    await document.fonts?.ready;
    if (options.alive && !options.alive()) throw Error('Export cancelled.');
    if (options.format === 'video') return video(p, options);
    if (options.format === 'pdf' || options.format === 'pdf-zip') {
      const file = await pdf(p, {
        ...options,
        scope: options.scope === 'reference' ? 'reference' : 'audience',
      });
      if (options.format === 'pdf') return file;
      if (options.alive && !options.alive()) throw Error('Export cancelled.');
      if (!root.JSZip) throw Error('The ZIP exporter could not load. Refresh and try again.');
      const zip = new root.JSZip();
      zip.file('process-guide.pdf', await file.arrayBuffer());
      return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    }
    const canvas = diagram(p, await loadScreens(p));
    try {
      return await toBlob(canvas);
    } finally {
      canvas.width = 1;
      canvas.height = 1;
    }
  }
  root.WorkHubProcessFiles = {
    export: exportFile,
    supportsVideo,
    videoSettings,
    loadScreens,
    videoScene,
    wrap,
    stepSections,
    diagram,
    ordered,
  };
})(globalThis);
