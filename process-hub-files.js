/** Local Process Hub exports. Canvas keeps user text literal and supports browser fonts.
 * PDF pages are rasterised individually to bound memory; no files are uploaded. */
(function (root) {
  'use strict';
  const E = root.WorkHubRehearsalEngine;
  const base = new URL('./', document.currentScript?.src || document.baseURI);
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
  function drawDiagram(process) {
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
    const map = new Map(p.steps.map(s => [s.id, s]));
    for (const s of p.steps)
      for (const [kind, id] of [
        ['normal', s.next],
        ...s.alternatives.map(id => ['normal', id]),
        ['exception', s.failNext],
      ]) {
        const b = map.get(id);
        if (!b) continue;
        const geometry = root.WorkHubProcessCanvasArt?.linkGeometry(s, b, E.connector(p, s.id, id));
        const k = Math.max(70, Math.abs(b.x - s.x - 210) * 0.45),
          x = geometry?.start.x ?? s.x + 210,
          y = geometry?.start.y ?? s.y + 50;
        c.strokeStyle = kind === 'exception' ? '#ba7770' : '#7a9e8e';
        c.lineWidth = 2.5;
        c.setLineDash(kind === 'exception' ? [6, 6] : []);
        c.beginPath();
        c.moveTo(x, y);
        const offset = b.x <= x ? 150 : 0;
        if (geometry)
          for (const segment of geometry.segments)
            c.bezierCurveTo(
              segment[1].x,
              segment[1].y,
              segment[2].x,
              segment[2].y,
              segment[3].x,
              segment[3].y
            );
        else c.bezierCurveTo(x + k, y + offset, b.x - k, b.y + 50 + offset, b.x, b.y + 50);
        c.stroke();
        const answer = s.decision?.answers.findIndex(a => a.next === id);
        if (answer !== undefined && answer >= 0) {
          c.save();
          c.font = font(12, true);
          const text = keys.get(s.id) + String.fromCharCode(65 + answer),
            tw = c.measureText(text).width;
          const middle = geometry?.point(0.5);
          const tx = (middle?.x ?? (x + b.x) / 2) - tw / 2,
            ty = (middle?.y ?? (y + b.y + 50) / 2 + offset * 0.75) - 7;
          c.fillStyle = '#f4f4ed';
          c.fillRect(tx - 4, ty - 13, tw + 8, 19);
          c.fillStyle = ink;
          c.fillText(text, tx, ty);
          c.restore();
        }
        c.setLineDash([]);
        c.fillStyle = c.strokeStyle;
        c.beginPath();
        const end = geometry?.end || { x: b.x, y: b.y + 50 },
          previous = geometry?.point(0.98) || { x: b.x - 10, y: b.y + 50 },
          angle = Math.atan2(end.y - previous.y, end.x - previous.x);
        c.moveTo(end.x, end.y);
        c.lineTo(end.x - 12 * Math.cos(angle - 0.5), end.y - 12 * Math.sin(angle - 0.5));
        c.lineTo(end.x - 12 * Math.cos(angle + 0.5), end.y - 12 * Math.sin(angle + 0.5));
        c.closePath();
        c.fill();
      }
    for (const [i, s] of ordered(p).entries()) {
      c.fillStyle = '#fffefa';
      c.strokeStyle = s.id === p.startId ? accent : '#bacfc0';
      c.lineWidth = s.id === p.startId ? 3 : 1.5;
      rounded(c, s.x, s.y, 210, 100, s.type === 'document' ? 5 : 15);
      c.fill();
      c.stroke();
      c.fillStyle = accent;
      c.font = font(11, true);
      c.fillText(
        `${String(i + 1).padStart(2, '0')} / ${s.type.toUpperCase()}${s.id === p.startId ? ' / START' : ''}`,
        s.x + 13,
        s.y + 23
      );
      c.fillStyle = ink;
      c.font = font(15, true);
      const lines = wrap(c, s.title, 184);
      lines
        .slice(0, 3)
        .forEach((line, n) =>
          c.fillText(
            n === 2 && lines.length > 3 ? line.slice(0, -1) + '…' : line,
            s.x + 13,
            s.y + 47 + n * 18
          )
        );
    }
    root.WorkHubProcessCanvasArt?.draw(c, p);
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
    return {
      canvas,
      scale,
      x: 56 - minX * scale,
      y: 20 - minY * scale,
      graphTop: header,
      graphHeight: graphHeight + 40,
    };
  }
  const diagram = process => drawDiagram(process).canvas;
  const videoFormats = ['video/webm;codecs=vp8', 'video/mp4', 'video/webm'];
  const supportsVideo = () =>
    typeof root.HTMLCanvasElement?.prototype.captureStream === 'function' &&
    typeof root.MediaRecorder === 'function' &&
    videoFormats.some(type => root.MediaRecorder.isTypeSupported(type));
  async function video(p, { route, speed, scenarioName, alive, progress }) {
    if (!supportsVideo())
      throw Error(
        'This browser cannot record the walkthrough. Open WorkHub in a browser with canvas video recording.'
      );
    const entries = route?.entries || E.plan(p, p.scenarios[0]).entries;
    if (!entries.length) throw Error('Choose a scenario with at least one playable step.');
    const rate = Number.isFinite(speed) && speed > 0 ? speed : 1;
    const total = entries.reduce((n, entry) => n + (entry.duration * 1000) / rate, 0);
    const screen = document.createElement('canvas');
    screen.width = 1280;
    screen.height = 720;
    const c = context(screen);
    const art = drawDiagram(p);
    const boardScale = Math.min(814 / art.canvas.width, 616 / art.graphHeight);
    const boardX = 28 + (814 - art.canvas.width * boardScale) / 2;
    const boardY = 76 + (616 - art.graphHeight * boardScale) / 2;
    const coordinate = (x, y) => ({
      x: boardX + (art.x + x * art.scale) * boardScale,
      y: boardY + (art.y + y * art.scale) * boardScale,
    });
    const steps = new Map(p.steps.map(step => [step.id, step]));
    let index = 0,
      stepStart = 0;
    function draw(within = 0) {
      const entry = entries[index],
        from = steps.get(entry.id),
        to = steps.get(entry.nextId);
      const phase = Math.min(1, within / ((entry.duration * 1000) / rate));
      c.fillStyle = '#f4f4ed';
      c.fillRect(0, 0, screen.width, screen.height);
      c.fillStyle = '#e1ece3';
      c.fillRect(0, 0, screen.width, 66);
      c.font = font(26, true);
      c.fillStyle = ink;
      c.fillText(p.name, 28, 42, 880);
      c.font = font(19, true);
      c.fillText(`${index + 1} / ${entries.length}`, 1076, 42, 175);
      c.drawImage(
        art.canvas,
        0,
        art.graphTop,
        art.canvas.width,
        art.graphHeight,
        boardX,
        boardY,
        art.canvas.width * boardScale,
        art.graphHeight * boardScale
      );
      const highlight = entry.outcome === 'failure' ? '#aa4039' : '#24725f';
      if (from) {
        const origin = coordinate(from.x, from.y),
          factor = art.scale * boardScale;
        c.strokeStyle = highlight;
        c.lineWidth = 4;
        c.strokeRect(origin.x, origin.y, 210 * factor, 100 * factor);
      }
      if (from && to && phase >= 0.5) {
        const position = E.point(from, to, (phase - 0.5) * 2, E.connector(p, from.id, to.id));
        const marker = coordinate(position.x, position.y);
        c.fillStyle = highlight;
        c.beginPath();
        c.arc(marker.x, marker.y, 7, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = '#fffefa';
      c.fillRect(854, 84, 398, 608);
      c.fillStyle = highlight;
      c.font = font(17, true);
      c.fillText(
        entry.outcome === 'failure' ? 'EXCEPTION ROUTE' : scenarioName || 'WALKTHROUGH',
        878,
        119,
        350
      );
      let y = 161;
      c.fillStyle = ink;
      c.font = font(27, true);
      for (const line of wrap(c, entry.title, 350).slice(0, 5)) {
        c.fillText(line, 878, y);
        y += 34;
      }
      y += 17;
      c.font = font(20);
      const copy = from?.audienceText || from?.instruction || from?.expected || '';
      const lines = wrap(c, copy, 350);
      const capacity = Math.floor((630 - y) / 27);
      for (const [i, line] of lines.slice(0, capacity).entries()) {
        c.fillText(
          i === capacity - 1 && lines.length > capacity ? line.slice(0, -1) + '…' : line,
          878,
          y
        );
        y += 27;
      }
      c.fillStyle = '#e1ece3';
      c.fillRect(878, 658, 350, 6);
      c.fillStyle = highlight;
      c.fillRect(878, 658, 350 * phase, 6);
    }
    const stream = screen.captureStream(24);
    const mimeType = videoFormats.find(type => root.MediaRecorder.isTypeSupported(type));
    try {
      const recorder = new root.MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2400000 });
      draw();
      return await new Promise((resolve, reject) => {
        let frame = 0,
          first,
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
          if (recorder.state !== 'inactive') recorder.stop();
          else reject(error || Error('The browser stopped recording.'));
        };
        const visibility = () => {
          if (document.hidden) stop(Error('Keep the WorkHub tab visible while recording.'));
        };
        recorder.ondataavailable = event => {
          if (!event.data.size) return;
          bytes += event.data.size;
          if (bytes > 96 * 1024 * 1024)
            stop(
              Error('This recording is too large. Choose a shorter route or faster playback speed.')
            );
          else chunks.push(event.data);
        };
        recorder.onerror = () => stop(Error('The browser could not record the walkthrough.'));
        recorder.onstop = () => {
          cancelAnimationFrame(frame);
          document.removeEventListener('visibilitychange', visibility);
          if (failed || !bytes) reject(failed || Error('No video frames were recorded.'));
          else resolve(new Blob(chunks, { type: recorder.mimeType || mimeType }));
        };
        function tick(now) {
          if (alive && !alive()) return stop(Error('Export cancelled.'));
          first ??= now;
          const elapsed = now - first;
          let remaining = (entries[index].duration * 1000) / rate;
          while (index + 1 < entries.length && elapsed - stepStart >= remaining) {
            stepStart += remaining;
            index++;
            remaining = (entries[index].duration * 1000) / rate;
          }
          draw(elapsed - stepStart);
          const seconds = Math.ceil(Math.max(0, total - elapsed) / 1000);
          if (seconds !== reported) {
            reported = seconds;
            progress?.(seconds);
          }
          if (elapsed >= total) stop();
          else frame = requestAnimationFrame(tick);
        }
        recorder.start(1000);
        document.addEventListener('visibilitychange', visibility);
        frame = requestAnimationFrame(tick);
      });
    } finally {
      stream.getTracks().forEach(track => track.stop());
      screen.width = art.canvas.width = 1;
      screen.height = art.canvas.height = 1;
    }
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
    const map = diagram(p),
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
    const canvas = diagram(p);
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
    wrap,
    stepSections,
    diagram,
    ordered,
  };
})(window);
