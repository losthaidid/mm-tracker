(function (root) {
  'use strict';
  const doc = root.document;
  const E = root.WorkHubDrawEngine;
  const linkHash = '#draw-board-pad';
  const clientTools = Object.entries({
    pen: 'Pen',
    shape: 'Smart Shapes',
    handwriting: 'Handwriting',
    text: 'Text',
    laser: 'Laser',
    move: 'Move',
    pan: 'Pan',
  });
  const palette = [
    ['#172d38', 'Ink'],
    ['#007f79', 'Teal'],
    ['#2352b3', 'Blue'],
    ['#9254b9', 'Purple'],
    ['#ba3c48', 'Red'],
    ['#b46913', 'Amber'],
  ];

  function install(adapter) {
    const launcher = doc.createElement('button');
    launcher.id = 'drawBoardLauncher';
    launcher.type = 'button';
    launcher.title = 'Draw Board';
    launcher.setAttribute('aria-label', 'Draw Board');
    launcher.setAttribute('aria-haspopup', 'dialog');
    launcher.hidden = true;
    launcher.innerHTML = `
      <span class="db-launcher-logo" aria-hidden="true"></span>
      <span class="db-launcher-pencil" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round">
          <path d="M15 5l4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15v5Z"/>
        </svg>
      </span>`;
    const logo = launcher.firstElementChild;
    let session, displayedLogo;
    const allowed = () =>
      adapter.owner() &&
      adapter.can() &&
      adapter.client()?.channel &&
      !doc.body.matches('.hub-private, .hub-present');
    function syncLauncher() {
      const mark = allowed() && doc.querySelector('#hubHeader .hub-brand-mark');
      const visual = mark
        ? mark.querySelector('[data-ea-icon]') || mark.querySelector('svg')
        : null;
      if (visual !== displayedLogo) {
        logo.replaceChildren(...(visual ? [visual.cloneNode(true)] : []));
        displayedLogo = visual;
      }
      launcher.hidden = !visual;
    }
    launcher.addEventListener('click', () => open(false, launcher));
    doc.body.append(launcher);
    function close(clearLink) {
      const old = session;
      session = null;
      if (old) old.close();
      if (clearLink && root.location.hash === linkHash)
        root.history.replaceState(
          root.history.state,
          '',
          root.location.pathname + root.location.search
        );
    }
    function open(pad, anchor) {
      if (!allowed()) return;
      if (session) close(false);
      const owner = adapter.owner();
      const dialog = doc.createElement('dialog');
      dialog.className = 'draw-board-dialog';
      dialog.toggleAttribute('data-pad', pad);
      dialog.setAttribute('aria-labelledby', 'drawBoardTitle');
      dialog.innerHTML = `
        <header class="db-head">
          <h2 id="drawBoardTitle">${pad ? 'Phone pad' : 'Draw Board'}</h2>
          <p data-db-status role="status">Opening your board…</p>
          <div class="db-actions">
            ${pad ? '<button type="button" data-db="peek" aria-pressed="false">Preview</button>' : '<button type="button" data-db="pair" aria-expanded="false">Connect phone</button>'}
            <button type="button" data-db="exit">Close</button>
          </div>
        </header>
        <section class="db-pair" data-db-pair hidden>
          <div data-db-qr></div><div>
            <h3>Open the phone pad</h3>
            <p>Scan with your phone and use the same WorkHub account.</p>
            <label>Phone pad link <input data-db-link readonly></label>
            <button type="button" data-db="copy">Copy link</button>
            <button type="button" data-db="pad">Open phone pad on this device</button>
          </div>
        </section>
        <div class="db-tools" role="toolbar" aria-label="Drawing tools">
          <div class="db-modes">${clientTools.map(([tool, label]) => `<button type="button" data-db-mode="${tool}" aria-pressed="${tool === 'pen'}">${label}</button>`).join('')}</div>
          <div class="db-options">
            <label>Ink <select data-db-color>${palette.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>
            <label>Width <select data-db-size><option value="3">Fine</option><option value="5" selected>Medium</option><option value="9">Bold</option></select></label>
            <button type="button" data-db="undo" disabled>Undo</button>
            <button type="button" data-db="convert" hidden disabled>Convert to text</button>
            <button type="button" data-db="clear" disabled>Clear screen</button>
          </div>
        </div>
        <div class="db-stage">
          <canvas tabindex="0" aria-label="${pad ? 'Blank drawing pad mapped to your Draw Board' : 'Shared drawing canvas'}"></canvas>
          <button type="button" data-db="delete" aria-keyshortcuts="Delete" hidden disabled>Delete</button>
          <form class="db-text" hidden>
            <label for="drawBoardText">Board text</label>
            <textarea id="drawBoardText" rows="3" required maxlength="${E.textLimit}" aria-describedby="drawBoardTextHint"></textarea>
            <small id="drawBoardTextHint">Put each variable on its own line, such as Purchase Order = 10. Use its name in a formula below.</small>
            <div class="db-formula-preview" data-db-formula-preview hidden><strong>On the board</strong><pre data-db-formula-result></pre></div>
            <small data-db-math role="status" hidden></small>
            <div class="db-actions"><button class="primary" type="submit">Place text</button><button type="button" data-db="text-cancel">Cancel</button><button type="button" data-db="delete-text" hidden>Delete text</button></div>
          </form>
          <section class="db-confirm" data-db-confirm aria-labelledby="drawBoardClearTitle" hidden>
            <h3 id="drawBoardClearTitle">Clear the whole board?</h3>
            <p>This removes all drawings and text from the shared board on both devices.</p>
            <div class="db-actions"><button type="button" data-db="clear-cancel">Cancel</button><button type="button" data-db="clear-confirm">Clear all</button></div>
          </section>
        </div>
        <footer class="db-footer">
          <span data-db-help>${pad ? 'Two fingers pan or zoom.' : 'Scroll to zoom. Use Pan to move the view.'}</span>
          <div class="db-actions">
            <button type="button" data-db="zoom-out" aria-label="Zoom out">−</button>
            <output data-db-zoom>100%</output>
            <button type="button" data-db="zoom-in" aria-label="Zoom in">+</button>
            <button type="button" data-db="home">Reset view</button>
          </div>
        </footer>`;
      const $ = selector => dialog.querySelector(selector);
      const canvas = $('canvas');
      const ctx = canvas.getContext('2d');
      const status = $('[data-db-status]'),
        form = $('.db-text'),
        text = $('textarea'),
        formulaPreview = $('[data-db-formula-preview]'),
        formulaResult = $('[data-db-formula-result]'),
        mathFeedback = $('[data-db-math]'),
        confirmation = $('[data-db-confirm]'),
        canvasHint = $('[data-db-help]');
      const active = () => session?.dialog === dialog && allowed() && adapter.owner() === owner;
      const fingers = new Map(),
        remote = new Map(),
        history = [];
      let sync,
        frame = 0,
        mode = 'pen',
        view = E.home,
        stroke = null,
        pinch = null,
        dragging = null,
        selected = null,
        gesture = null;
      let draft = null,
        editor = null,
        textPoint = null,
        confirmRevision = null,
        lastEvent = 0,
        preview = false,
        message = '';
      const timer = root.setInterval(() => {
        const now = Date.now();
        for (const [id, item] of remote) {
          if (now >= item.expiry) {
            remote.delete(id);
            repaint();
          }
        }
        if (stroke?.laser) transmit(stroke, true);
      }, 150);
      function repaint() {
        if (!active() || frame) return;
        frame = root.requestAnimationFrame(() => {
          frame = 0;
          if (!active() || !ctx) return;
          const bounds = canvas.getBoundingClientRect();
          if (!bounds.width || !bounds.height) return;
          const pixelRatio = Math.min(root.devicePixelRatio || 1, 2.5);
          const w = Math.round(bounds.width * pixelRatio),
            h = Math.round(bounds.height * pixelRatio);
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          const fit = E.viewport({ width: w, height: h });
          ctx.resetTransform();
          ctx.clearRect(0, 0, w, h);
          ctx.setTransform(fit.scale, 0, 0, fit.scale, fit.left, fit.top);
          ctx.scale(view.zoom, view.zoom);
          ctx.translate(-view.x, -view.y);
          const painted = !pad || preview || mode === 'move';
          if (painted) {
            const objects = sync?.state().objects || new Map();
            const overrides = new Map();
            for (const transient of remote.values()) {
              if (transient.id) overrides.set(transient.id, transient.object);
            }
            if (gesture?.next) overrides.set(gesture.id, gesture.next);
            for (const [id, item] of objects) E.paint(ctx, overrides.get(id) || item);
            for (const [id, item] of overrides) if (!objects.has(id)) E.paint(ctx, item);
            if (mode === 'move' && objects.has(selected))
              outline(
                overrides.get(selected) || objects.get(selected),
                pixelRatio / fit.scale / view.zoom
              );
            for (const transient of remote.values()) if (transient.laser) dot(transient.point);
          }
          if (stroke) {
            if (stroke.laser) {
              if (!pad || preview) dot(stroke.points.at(-1));
            } else E.paint(ctx, { kind: 'stroke', points: stroke.points, ...stroke.style });
          }
        });
      }
      function dot(point) {
        const radius = 8 / view.zoom;
        ctx.beginPath();
        ctx.fillStyle = '#f13239';
        ctx.arc(...point, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.7 / view.zoom;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      }
      function outline(item, unit) {
        const box = E.selectionBounds(item, 26 * unit);
        ctx.save();
        ctx.strokeStyle = '#007f79';
        ctx.fillStyle = '#ffffff';
        ctx.lineWidth = 1.5 * unit;
        ctx.setLineDash([4 * unit, 3 * unit]);
        ctx.strokeRect(box.x, box.y, box.w, box.h);
        ctx.setLineDash([]);
        for (const [x, y] of E.corners(box)) {
          ctx.fillRect(x - 4 * unit, y - 4 * unit, 8 * unit, 8 * unit);
          ctx.strokeRect(x - 4 * unit, y - 4 * unit, 8 * unit, 8 * unit);
        }
        ctx.restore();
      }
      function update() {
        const state = sync?.state();
        if (state) {
          status.textContent = message || state.message;
          status.classList.toggle(
            'is-live',
            state.live && !state.pending && !message && state.message === 'Live sync on'
          );
          const undo = history.at(-1);
          $('[data-db="undo"]').disabled =
            !state.ready || !undo || (undo.deleted && !!state.pending);
          $('[data-db="delete"]').disabled = !state.ready || !state.objects.has(selected);
          $('[data-db="convert"]').disabled = !state.ready || !draft?.paths.length;
          $('[data-db="clear"]').disabled =
            !state.ready || !!state.pending || state.clearing || !state.objects.size;
          if (selected && !state.objects.has(selected)) selected = null;
          if (draft && !state.objects.has(draft.id)) draft = null;
        }
        dialog.toggleAttribute('data-ready', !!state?.ready);
        repaint();
      }
      function flash(value) {
        message = value;
        update();
      }
      function transmit(item, force = false) {
        const now = Date.now();
        if (!force && now - lastEvent < 40) return;
        lastEvent = now;
        if (item.laser) sync?.send('laser', item.points.at(-1));
        else
          sync?.send('stroke', {
            id: item.id,
            object: { kind: 'stroke', points: item.points, ...item.style },
          });
      }
      function shareObject(id, object, force = false) {
        const now = Date.now();
        if (!force && now - lastEvent < 40) return;
        lastEvent = now;
        sync?.send('stroke', { id, object });
      }
      function setView(next, send = false, force = false) {
        if (!next) return;
        view = next;
        $('[data-db-zoom]').value = Math.round(view.zoom * 100) + '%';
        if (send && (force || Date.now() - lastEvent >= 40)) {
          lastEvent = Date.now();
          sync?.send('view', view);
        }
        repaint();
      }
      function receive({ sender, type, value }) {
        if (type === 'hello') {
          if (!pad) sync?.send('view', view);
        } else if (type === 'view') {
          if (!fingers.size && !dragging && !gesture) setView(E.camera(value));
        } else if (type === 'stroke' && E.uuid.test(value?.id) && E.valid(value.object)) {
          if (!remote.has(sender) && remote.size >= 20) return;
          remote.set(sender, { id: value.id, object: value.object, expiry: Date.now() + 2500 });
        } else if (type === 'laser' && E.point(value)) {
          if (!remote.has(sender) && remote.size >= 20) return;
          remote.set(sender, { laser: true, point: value, expiry: Date.now() + 440 });
        } else if (type === 'clear') {
          resetEdits();
        } else if (type === 'end' || (type === 'change' && remote.get(sender)?.id === value)) {
          remote.delete(sender);
        }
        repaint();
      }
      function commit(id, data, existing = false) {
        const before = sync?.state().objects.get(id) || null;
        if ((existing && !before) || !sync?.edit(id, data, !!before)) return false;
        shareObject(id, data, true);
        recordEdit({ id, before });
        return true;
      }
      function recordEdit(edit) {
        history.push(edit);
        if (history.length > 100) history.shift();
      }
      function deleteObject(id) {
        const before = sync.state().objects.get(id);
        if (!before || !sync.edit(id, null, true)) return false;
        recordEdit({ id, before, deleted: true });
        if (draft?.id === id) draft = null;
        update();
        return true;
      }
      function deleteSelection() {
        return (
          active() &&
          mode === 'move' &&
          selected &&
          !fingers.size &&
          confirmation.hidden &&
          form.hidden &&
          deleteObject(selected)
        );
      }
      function endStroke(cancel = false) {
        const current = stroke;
        if (!current) return;
        stroke = null;
        if (cancel || current.laser) {
          sync?.send('end');
          repaint();
          return;
        }
        const points = E.simplify(current.points, 0.9 / view.zoom);
        if (mode === 'handwriting') {
          const prior = draft?.paths || [];
          const paths = [...prior, points];
          const id = draft?.id || current.id;
          const style = draft?.style || current.style;
          const ink = { kind: 'ink', paths, ...style };
          if (!E.valid(ink)) {
            sync?.send('end');
            flash('Convert this handwriting before adding more strokes.');
          } else if (commit(id, ink)) draft = { id, paths, style };
        } else {
          const item =
            mode === 'shape'
              ? E.cleanShape(current.points, current.style)
              : { kind: 'stroke', points, ...current.style };
          commit(current.id, item);
        }
        update();
      }
      const coords = e => E.local(e.clientX, e.clientY, canvas.getBoundingClientRect());
      const worldUnit = () => 1 / (E.viewport(canvas.getBoundingClientRect()).scale * view.zoom);
      const inkStyle = () => ({
        color: $('[data-db-color]').value,
        size: +$('[data-db-size]').value / view.zoom,
      });
      function startObject(point, touch) {
        const objects = sync.state().objects;
        const unit = worldUnit();
        const prior = objects.get(selected);
        const box = prior && E.selectionBounds(prior, 26 * unit);
        const tolerance = (touch ? 12 : 8) * unit;
        const handle = box
          ? E.corners(box).findIndex(
              ([x, y]) => Math.abs(point[0] - x) <= tolerance && Math.abs(point[1] - y) <= tolerance
            )
          : -1;
        selected = handle >= 0 ? selected : E.hitObject(objects, point, tolerance);
        const original = objects.get(selected);
        if (original)
          gesture = {
            id: selected,
            original,
            point,
            handle,
            box: E.selectionBounds(original, 26 * unit),
          };
        update();
      }
      function endObject(cancel = false) {
        const edit = gesture;
        gesture = null;
        if (edit?.next && (cancel || !commit(edit.id, edit.next, true))) sync?.send('end');
        update();
      }
      const pair = () => {
        const [a, b] = fingers.values();
        return {
          center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
          distance: Math.hypot(a[0] - b[0], a[1] - b[1]),
        };
      };
      canvas.addEventListener('pointerdown', event => {
        if (
          !sync.state().ready ||
          sync.state().clearing ||
          !confirmation.hidden ||
          !form.hidden ||
          !active() ||
          (event.button !== 0 && event.pointerType !== 'touch') ||
          fingers.size >= 2
        )
          return;
        event.preventDefault();
        canvas.setPointerCapture(event.pointerId);
        const local = coords(event);
        fingers.set(event.pointerId, local);
        if (fingers.size === 2) {
          endStroke(true);
          endObject(true);
          textPoint = null;
          dragging = null;
          pinch = { ...pair(), view };
          return;
        }
        message = '';
        if (mode === 'pan') {
          dragging = { local, view };
          return;
        }
        const point = E.world(local, view);
        if (mode === 'move') {
          canvas.focus({ preventScroll: true });
          startObject(point, event.pointerType === 'touch');
          return;
        }
        if (mode === 'text') {
          textPoint = point;
          return;
        }
        stroke = {
          id: root.crypto.randomUUID(),
          points: [point],
          style: inkStyle(),
          laser: mode === 'laser',
        };
        if (stroke.laser) transmit(stroke, true);
        repaint();
      });
      canvas.addEventListener('pointermove', event => {
        if (!fingers.has(event.pointerId)) return;
        const local = coords(event);
        fingers.set(event.pointerId, local);
        if (pinch && fingers.size === 2) {
          const next = pair();
          setView(
            E.navigate(
              pinch.view,
              pinch.center,
              next.center,
              next.distance / Math.max(pinch.distance, 1)
            ),
            true
          );
        } else if (dragging) {
          setView(E.navigate(dragging.view, dragging.local, local), true);
        } else if (gesture) {
          const point = E.world(local, view);
          const delta = point.map((value, index) => value - gesture.point[index]);
          if (!gesture.next && Math.hypot(...delta) < 2 * worldUnit()) return;
          const next = E.transform(
            gesture.original,
            gesture.box,
            E.reshape(gesture.box, delta, gesture.handle)
          );
          if (E.valid(next)) {
            gesture.next = next;
            shareObject(gesture.id, next);
            repaint();
          }
        } else if (stroke) {
          const point = E.world(local, view);
          if (stroke.laser) stroke.points = [point];
          else if (
            Math.hypot(point[0] - stroke.points.at(-1)[0], point[1] - stroke.points.at(-1)[1]) *
              view.zoom >=
            0.7
          ) {
            if (stroke.points.length >= E.limit)
              stroke.points = stroke.points.filter((_, i) => i % 2 === 0);
            stroke.points.push(point);
          }
          transmit(stroke);
          repaint();
        }
      });
      function finish(event) {
        if (!fingers.delete(event.pointerId)) return;
        const cancelled = event.type === 'pointercancel' || event.type === 'lostpointercapture';
        if (pinch) {
          if (!fingers.size) {
            sync.send('view', view);
            pinch = null;
          }
        } else if (dragging) {
          sync.send('view', view);
          dragging = null;
        } else if (gesture) endObject(cancelled);
        else if (textPoint) {
          const point = textPoint;
          textPoint = null;
          if (cancelled) return;
          const objects = new Map(
            [...sync.state().objects].filter(([, item]) => item.kind === 'text')
          );
          const id = E.hitObject(objects, point, 2 * worldUnit());
          const existing = objects.get(id);
          openText(
            { id, point, existing, style: inkStyle() },
            existing?.source ?? existing?.text ?? ''
          );
        } else endStroke(cancelled);
      }
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
        canvas.addEventListener(type, finish);
      canvas.addEventListener(
        'wheel',
        event => {
          if (!sync.state().ready || fingers.size || !confirmation.hidden) return;
          event.preventDefault();
          const local = coords(event);
          setView(E.navigate(view, local, local, Math.exp(-event.deltaY * 0.002)), true, true);
        },
        { passive: false }
      );
      function changeMode(next) {
        endStroke(true);
        endObject(true);
        textPoint = null;
        dismissText();
        if (next !== mode) selected = null;
        mode = next;
        for (const control of dialog.querySelectorAll('[data-db-mode]'))
          control.setAttribute('aria-pressed', String(control.dataset.dbMode === mode));
        $('[data-db="convert"]').hidden = mode !== 'handwriting';
        $('[data-db="delete"]').hidden = mode !== 'move';
        canvas.dataset.tool = mode;
        canvasHint.textContent =
          mode === 'move'
            ? 'Drag an object to move it. Use a corner handle to resize or press Delete to remove it.'
            : mode === 'text'
              ? 'Click the board to add text, or click existing text to edit it.'
              : pad
                ? 'Two fingers pan or zoom.'
                : 'Scroll to zoom. Use Pan to move the view.';
        update();
      }
      function openText(next, value) {
        editor = next;
        text.value = value;
        $('[data-db="delete-text"]').hidden = !next.existing;
        refreshTextPreview();
        form.hidden = false;
        form.querySelector('label').textContent = next.ink ? 'Recognized text' : 'Board text';
        text.focus();
        text.select();
      }
      function dismissText(focus = false) {
        editor = null;
        form.hidden = true;
        if (focus) (mode === 'handwriting' ? $('[data-db="convert"]') : canvas).focus();
      }
      function refreshTextPreview(error) {
        const preview = E.textFormulas(text.value);
        formulaPreview.hidden = !preview.calculated;
        formulaResult.textContent = preview.text;
        mathFeedback.textContent = error || preview.error || '';
        mathFeedback.hidden = !mathFeedback.textContent;
      }
      function resetEdits() {
        endStroke(true);
        endObject(true);
        dragging = pinch = null;
        fingers.clear();
        remote.clear();
        history.length = 0;
        selected = draft = null;
        textPoint = null;
        confirmRevision = null;
        confirmation.hidden = true;
        dismissText();
        update();
      }
      async function convert() {
        if (!draft?.paths.length) return;
        const current = draft;
        const recognized = root.WorkHubDrawHandwriting.recognize(current.paths);
        const handwriting = { id: current.id, ink: current, style: current.style };
        openText(handwriting, recognized);
        const navigator = root.navigator;
        if (!navigator.createHandwritingRecognizer || !root.HandwritingStroke) return;
        let recognizer;
        try {
          recognizer = await navigator.createHandwritingRecognizer({ languages: ['en'] });
          const drawing = recognizer.startDrawing({ recognitionType: 'text', alternatives: 1 });
          for (const points of current.paths) {
            const stroke = new root.HandwritingStroke();
            for (const [x, y] of points) stroke.addPoint({ x, y });
            drawing.addStroke(stroke);
          }
          const suggestion = (await drawing.getPrediction())[0]?.text;
          if (
            active() &&
            draft === current &&
            editor === handwriting &&
            text.value === recognized &&
            suggestion
          ) {
            text.value = suggestion.slice(0, E.textLimit);
            refreshTextPreview();
          }
        } catch {
        } finally {
          recognizer?.finish();
        }
      }
      text.addEventListener('input', event => {
        if (event.isComposing) return;
        const caret = text.selectionStart;
        let error;
        if (event.inputType?.startsWith('insert') && text.value[caret - 1] === '=') {
          const line = text.value.slice(text.value.lastIndexOf('\n', caret - 1) + 1, caret - 1);
          const calculation = E.arithmetic(line.slice(line.lastIndexOf(':') + 1));
          if (calculation?.result !== undefined) {
            const result = ' ' + calculation.result;
            if (text.value.length + result.length <= text.maxLength)
              text.setRangeText(result, caret, caret, 'end');
          }
          error = calculation?.error;
        }
        refreshTextPreview(error);
      });
      text.addEventListener('compositionend', () => refreshTextPreview());
      dialog.addEventListener('keydown', event => {
        if (
          event.key !== 'Delete' ||
          event.repeat ||
          event.isComposing ||
          event.ctrlKey ||
          event.metaKey ||
          event.altKey ||
          event.shiftKey ||
          event.target.closest(
            'input, select, textarea, [contenteditable]:not([contenteditable="false"])'
          )
        )
          return;
        if (deleteSelection()) event.preventDefault();
      });
      canvas.addEventListener('keydown', event => {
        if (
          event.key !== 'Enter' ||
          mode !== 'text' ||
          !form.hidden ||
          !confirmation.hidden ||
          !sync.state().ready ||
          sync.state().clearing
        )
          return;
        event.preventDefault();
        openText({ point: E.world([E.width / 2, E.height / 2], view), style: inkStyle() }, '');
      });
      text.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
        event.preventDefault();
        form.requestSubmit();
      });
      form.addEventListener('submit', event => {
        event.preventDefault();
        const value = text.value.trim();
        if (!editor || !value) return;
        const { id, ink, existing, point, style } = editor;
        if (existing && (existing.source ?? existing.text) === value) {
          dismissText(true);
          return;
        }
        const rendered = E.textFormulas(value).text;
        const lines = rendered.split('\n');
        let frame;
        if (ink) {
          const box = E.bounds(ink.paths.flat());
          frame = { x: box.x, y: box.y - 2, w: Math.max(9, box.w), h: Math.max(10, box.h + 4) };
        } else {
          const size = existing ? existing.h / existing.text.split('\n').length : 28 * worldUnit();
          ctx.save();
          ctx.font = E.textFont(size);
          const width = Math.max(...lines.map(line => ctx.measureText(line).width));
          const naturalWidth =
            existing &&
            Math.max(...existing.text.split('\n').map(line => ctx.measureText(line).width));
          ctx.restore();
          frame = {
            x: existing?.x ?? point[0],
            y: existing?.y ?? point[1],
            w: Math.max(9, naturalWidth ? (width * existing.w) / naturalWidth : width),
            h: size * lines.length,
          };
        }
        const data = {
          ...style,
          ...(existing && { color: existing.color, size: existing.size }),
          ...frame,
          kind: 'text',
          text: rendered,
          ...(rendered !== value && { source: value }),
        };
        if (commit(id || root.crypto.randomUUID(), data, !!id)) {
          if (ink) draft = null;
          dismissText(true);
          update();
        }
      });
      const link = new URL(root.location.href);
      link.search = '';
      link.hash = linkHash;
      if (!pad) {
        $('[data-db-link]').value = link.href;
        if (root.qrcode) {
          const qr = root.qrcode(0, 'M');
          qr.addData(link.href);
          qr.make();
          const img = doc.createElement('img');
          img.src = qr.createDataURL(4, 12);
          img.alt = 'Scan to open the phone drawing pad';
          $('[data-db-qr]').append(img);
        }
      }
      dialog.addEventListener('click', async event => {
        const tool = event.target.closest('[data-db-mode]');
        if (tool && confirmation.hidden) changeMode(tool.dataset.dbMode);
        const btn = event.target.closest('[data-db]');
        if (!btn) return;
        const action = btn.dataset.db;
        if (action === 'exit') close(true);
        else if (action === 'pair') {
          const panel = $('[data-db-pair]');
          panel.hidden = !panel.hidden;
          btn.setAttribute('aria-expanded', String(!panel.hidden));
        } else if (action === 'copy') {
          try {
            await root.navigator.clipboard.writeText(link.href);
            if (active()) flash('Phone pad link copied.');
          } catch {
            if (active()) $('[data-db-link]').select();
          }
        } else if (action === 'pad') open(true, anchor);
        else if (action === 'peek') {
          preview = !preview;
          btn.setAttribute('aria-pressed', String(preview));
          repaint();
        } else if (action === 'home') setView(E.home, true, true);
        else if (action === 'zoom-in' || action === 'zoom-out') {
          const center = [E.width / 2, E.height / 2];
          setView(E.navigate(view, center, center, action === 'zoom-in' ? 1.25 : 0.8), true, true);
        } else if (action === 'undo') {
          const edit = history.at(-1);
          if (edit && sync.edit(edit.id, edit.before, !edit.deleted)) {
            history.pop();
            if (edit.before?.kind === 'ink' && mode === 'handwriting') {
              const { paths, color, size } = edit.before;
              draft = { id: edit.id, paths, style: { color, size } };
            } else if (draft?.id === edit.id) draft = null;
            update();
          }
        } else if (action === 'convert') void convert();
        else if (action === 'delete') {
          deleteSelection();
        } else if (action === 'delete-text') {
          if (editor?.existing && deleteObject(editor.id)) dismissText(true);
        } else if (action === 'text-cancel') dismissText(true);
        else if (action === 'clear') {
          confirmRevision = sync.state().revision;
          confirmation.hidden = false;
          $('[data-db="clear-cancel"]').focus();
        } else if (action === 'clear-cancel' || action === 'clear-confirm') {
          confirmation.hidden = true;
          const expected = confirmRevision;
          confirmRevision = null;
          if (action === 'clear-cancel') {
            $('[data-db="clear"]').focus();
          } else {
            message = '';
            if ((await sync.clear(expected)) && active()) {
              resetEdits();
              flash('Board cleared.');
            }
            if (active()) canvas.focus();
          }
        }
      });
      dialog.addEventListener('cancel', event => {
        event.preventDefault();
        if (!confirmation.hidden) $('[data-db="clear-cancel"]').click();
        else if (!form.hidden) dismissText(true);
        else close(true);
      });
      const resize = root.ResizeObserver ? new root.ResizeObserver(repaint) : null;
      session = {
        dialog,
        owner,
        close() {
          sync?.stop();
          root.clearInterval(timer);
          root.cancelAnimationFrame(frame);
          resize?.disconnect();
          root.removeEventListener('resize', repaint);
          dialog.close();
          dialog.remove();
          if (anchor?.isConnected) anchor.focus({ preventScroll: true });
        },
      };
      doc.body.append(dialog);
      dialog.showModal();
      resize?.observe(canvas);
      root.addEventListener('resize', repaint);
      sync = root.WorkHubDrawSync.connect({
        client: adapter.client(),
        owner,
        valid: active,
        changed: update,
        incoming: receive,
        joined() {
          queueMicrotask(() => {
            if (active()) sync?.send('hello');
          });
        },
      });
      update();
    }
    function sync() {
      syncLauncher();
      if (session && (!allowed() || adapter.owner() !== session.owner)) close(false);
      if (!session && allowed() && root.location.hash === linkHash) open(true, launcher);
    }
    root.addEventListener('hashchange', sync);
    root.addEventListener('pagehide', () => close(false));
    return { sync, syncLauncher };
  }
  root.WorkHubDrawBoard = { install };
})(window);
