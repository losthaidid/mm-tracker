(function (root) {
  'use strict';
  const doc = root.document;
  const E = root.WorkHubDrawEngine;
  const linkHash = '#draw-board-pad';
  const clientTools = [
    ['pen', 'Pen', 'P'],
    ['arrow', 'Arrow'],
    ['shape', 'Smart Shapes', 'S'],
    ['handwriting', 'Handwriting'],
    ['text', 'Text', 'T'],
    ['laser', 'Laser', 'L'],
    ['move', 'Move', 'M'],
    ['pan', 'Pan'],
  ];
  const toolKeys = new Map(
    clientTools.filter(([, , key]) => key).map(([mode, , key]) => [key.toLowerCase(), mode])
  );
  function sameObject(a, b) {
    if (!a || !b) return a === b;
    // The server can return object properties in a different order.
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every(key => JSON.stringify(a[key]) === JSON.stringify(b[key]))
    );
  }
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
    let session, displayedLogo, clipboard;
    const allowed = () =>
      adapter.owner() &&
      adapter.can() &&
      adapter.client()?.channel &&
      !doc.body.matches('.hub-private, .hub-present');
    function syncLauncher() {
      if (clipboard && clipboard.owner !== adapter.owner()) clipboard = null;
      const mark = allowed() && doc.querySelector('#hubHeader .hub-brand-mark');
      const visual = mark
        ? mark.querySelector('[data-ea-icon]') || mark.querySelector('svg')
        : null;
      if (visual !== displayedLogo) {
        logo.replaceChildren(...(visual ? [visual.cloneNode(true)] : []));
        displayedLogo = visual;
      }
      launcher.hidden = !visual;
      shortcuts?.sync();
    }
    launcher.addEventListener('click', () => open(false, shortcuts?.trigger || launcher));
    doc.body.append(launcher);
    const shortcuts = root.WorkHubDrawLaunchers?.install({
      owner: adapter.owner,
      draw: launcher,
      shortcuts: adapter.shortcuts || [],
    });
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
          <div class="db-modes">${clientTools.map(([tool, label, key]) => `<button type="button" data-db-mode="${tool}" aria-pressed="${tool === 'pen'}"${key ? ` title="${label} (Ctrl+${key} or ${key})" aria-keyshortcuts="Control+${key} Meta+${key} ${key}"` : ''}>${label}</button>`).join('')}</div>
          <div class="db-options">
            <label>Ink <select data-db-color>${palette.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>
            <label>Width <select data-db-size><option value="3">Fine</option><option value="5" selected>Medium</option><option value="9">Bold</option></select></label>
            <button type="button" data-db="undo" title="Undo (Ctrl+Z)" aria-keyshortcuts="Control+Z Meta+Z" disabled>Undo</button>
            <button type="button" data-db="redo" title="Redo (Ctrl+Y or Ctrl+Shift+Z)" aria-keyshortcuts="Control+Y Control+Shift+Z Meta+Shift+Z Meta+Y" disabled>Redo</button>
            <button type="button" data-db="convert" hidden disabled>Convert to text</button>
            <button type="button" data-db="clear" disabled>Clear screen</button>
            <div class="db-object-tools" data-db-object-tools hidden>
              <button type="button" data-db="copy-objects" aria-keyshortcuts="Control+C Meta+C">Copy</button>
              <button type="button" data-db="paste-objects" aria-keyshortcuts="Control+V Meta+V">Paste</button>
              <button type="button" data-db="multi" aria-pressed="false">Multi-select</button>
              <button type="button" data-db="group">Group</button>
              <button type="button" data-db="ungroup">Ungroup</button>
              <button type="button" data-db="lock">Lock</button>
              <button type="button" data-db="guides" aria-pressed="false">Guides</button>
              ${adapter.canProcess?.() ? '<button type="button" data-db="to-process">Create process draft</button>' : ''}
            </div>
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
        history = [],
        redoHistory = [];
      let sync,
        frame = 0,
        mode = 'pen',
        view = E.home,
        stroke = null,
        pinch = null,
        dragging = null,
        gesture = null;
      const selection = new Set();
      let multi = false,
        guides = false;
      function selectedItems(objects = sync.state().objects) {
        return new Map(
          [...selection].filter(id => objects.has(id)).map(id => [id, objects.get(id)])
        );
      }
      function extent(items, unit) {
        const boxes = [...items].map(item => E.selectionBounds(item, 26 * unit));
        if (!boxes.length) return null;
        const x = Math.min(...boxes.map(box => box.x)),
          y = Math.min(...boxes.map(box => box.y));
        return {
          x,
          y,
          w: Math.max(...boxes.map(box => box.x + box.w)) - x,
          h: Math.max(...boxes.map(box => box.y + box.h)) - y,
        };
      }
      function geometry(items, box, destination) {
        return new Map([...items].map(([id, item]) => [id, E.transform(item, box, destination)]));
      }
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
            if (gesture?.next) for (const [id, item] of gesture.next) overrides.set(id, item);
            for (const [id, item] of objects) E.paint(ctx, overrides.get(id) || item);
            for (const [id, item] of overrides) if (!objects.has(id)) E.paint(ctx, item);
            if (mode === 'move' && selection.size) {
              const unit = pixelRatio / fit.scale / view.zoom;
              const items = selectedItems(objects);
              const box = extent(
                [...items].map(([id, item]) => overrides.get(id) || item),
                unit
              );
              if (box)
                outline(
                  box,
                  unit,
                  [...items.values()].some(item => item.locked)
                );
              if (gesture?.guides?.length && box) drawGuides(gesture.guides, box, unit);
            }
            for (const transient of remote.values()) if (transient.laser) dot(transient.point);
          }
          if (stroke) {
            if (stroke.laser) {
              if (!pad || preview) dot(stroke.points.at(-1));
            } else {
              const object = strokeObject(stroke);
              if (object) E.paint(ctx, object);
            }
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
      function drawGuides(lines, box, unit) {
        ctx.save();
        ctx.strokeStyle = '#ac2ed2';
        ctx.fillStyle = '#783298';
        ctx.lineWidth = unit;
        ctx.setLineDash([5 * unit, 4 * unit]);
        for (const { axis, position, gap } of lines) {
          if (gap) {
            const [start, end, cross] = gap;
            ctx.beginPath();
            if (axis === 'x') {
              ctx.moveTo(start, cross);
              ctx.lineTo(end, cross);
            } else {
              ctx.moveTo(cross, start);
              ctx.lineTo(cross, end);
            }
            ctx.stroke();
            ctx.font = 12 * unit + 'px system-ui';
            ctx.fillText(
              String(Math.round(end - start)),
              axis === 'x' ? (start + end) / 2 : cross + 5 * unit,
              axis === 'x' ? cross - 5 * unit : (start + end) / 2
            );
            continue;
          }
          ctx.beginPath();
          if (axis === 'x') {
            ctx.moveTo(position, view.y);
            ctx.lineTo(position, view.y + E.height / view.zoom);
          } else {
            ctx.moveTo(view.x, position);
            ctx.lineTo(view.x + E.width / view.zoom, position);
          }
          ctx.stroke();
        }
        ctx.font = 13 * unit + 'px system-ui';
        ctx.fillText(Math.round(box.w) + ' × ' + Math.round(box.h), box.x, box.y - 8 * unit);
        ctx.restore();
      }
      function outline(box, unit, locked) {
        ctx.save();
        ctx.strokeStyle = locked ? '#a97514' : '#007f79';
        ctx.fillStyle = '#ffffff';
        ctx.lineWidth = 1.5 * unit;
        ctx.setLineDash([4 * unit, 3 * unit]);
        ctx.strokeRect(box.x, box.y, box.w, box.h);
        ctx.setLineDash([]);
        for (const [x, y] of locked ? [] : E.corners(box)) {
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
          $('[data-db="undo"]').disabled = !canApplyHistory(history.at(-1)?.after, state);
          $('[data-db="redo"]').disabled = !canApplyHistory(redoHistory.at(-1)?.before, state);
          for (const id of selection) if (!state.objects.has(id)) selection.delete(id);
          const entries = [...selectedItems(state.objects).values()];
          const locked = entries.some(item => item.locked);
          const selectedReady =
            state.ready && !state.pending && !state.clearing && !!entries.length;
          $('[data-db="delete"]').disabled = !selectedReady || locked;
          $('[data-db="copy-objects"]').disabled = !state.ready || !entries.length;
          $('[data-db="paste-objects"]').disabled =
            !state.ready || state.clearing || clipboard?.owner !== owner;
          $('[data-db-object-tools]').hidden = mode !== 'move';
          $('[data-db="lock"]').disabled = !selectedReady;
          $('[data-db="lock"]').textContent =
            entries.length && entries.every(item => item.locked) ? 'Unlock' : 'Lock';
          $('[data-db="group"]').disabled =
            !selectedReady ||
            locked ||
            entries.length < 2 ||
            Boolean(entries[0]?.group && entries.every(item => item.group === entries[0].group));
          $('[data-db="ungroup"]').disabled =
            !selectedReady || locked || !entries.some(item => item.group);
          const process = $('[data-db="to-process"]');
          if (process) process.disabled = !selectedReady || !adapter.canProcess();
          $('[data-db="convert"]').disabled = !state.ready || !draft?.paths.length;
          $('[data-db="clear"]').disabled =
            !state.ready || !!state.pending || state.clearing || !state.objects.size;
          if (draft && !state.objects.has(draft.id)) draft = null;
        }
        dialog.toggleAttribute('data-ready', !!state?.ready);
        repaint();
      }
      function flash(value) {
        message = value;
        update();
      }
      function strokeObject(stroke) {
        return stroke.arrow
          ? E.arrow(stroke.points[0], stroke.points.at(-1), stroke.style)
          : { kind: 'stroke', points: stroke.points, ...stroke.style };
      }
      function transmit(item, force = false) {
        const now = Date.now();
        if (!force && now - lastEvent < 40) return;
        lastEvent = now;
        if (item.laser) sync?.send('laser', item.points.at(-1));
        else {
          const object = strokeObject(item);
          if (object) sync?.send('stroke', { id: item.id, object });
          else sync?.send('end');
        }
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
        recordObjectEdit(id, before, data);
        return true;
      }
      function recordEdit(before, after) {
        history.push({ before, after });
        if (history.length > 100) history.shift();
        redoHistory.length = 0;
      }
      function recordObjectEdit(id, before, after) {
        recordEdit(new Map([[id, before]]), new Map([[id, after]]));
      }
      function canApplyHistory(expected, state) {
        if (!expected || !state.ready || state.clearing) return false;
        return !state.pending || (expected.size === 1 && !!expected.values().next().value);
      }
      async function applyHistory(redo) {
        if (!canUseSelectionTools()) return;
        const from = redo ? redoHistory : history;
        const to = redo ? history : redoHistory;
        const entry = from.at(-1);
        const expected = redo ? entry?.before : entry?.after;
        const state = sync.state();
        if (!canApplyHistory(expected, state)) return;
        for (const [id, object] of expected) {
          if (!sameObject(state.objects.get(id) || null, object)) {
            from.pop();
            flash('This edit is no longer available because the board changed.');
            return;
          }
        }
        const changes = redo ? entry.after : entry.before;
        const [id, object] = changes.entries().next().value;
        message = '';
        const applied =
          changes.size === 1
            ? sync.edit(id, object, !!expected.get(id))
            : expected.values().next().value === null
              ? sync.addObjects(changes, true)
              : await sync.batch(changes, state.revision);
        if (!applied || !active() || from.at(-1) !== entry) return;
        from.pop();
        to.push(entry);
        for (const [id, object] of changes) {
          if (object?.kind === 'ink' && mode === 'handwriting') {
            const { paths, color, size } = object;
            draft = { id, paths, style: { color, size } };
          } else if (draft?.id === id) draft = null;
        }
        update();
      }
      function deleteObject(id) {
        const before = sync.state().objects.get(id);
        if (!before || before.locked || !sync.edit(id, null, true)) return false;
        recordObjectEdit(id, before, null);
        if (draft?.id === id) draft = null;
        update();
        return true;
      }
      async function changeObjects(
        edits,
        before = selectedItems(),
        expected = sync.state().revision
      ) {
        const ok = await sync.batch(edits, expected);
        if (ok && active()) {
          recordEdit(before, edits);
          update();
        }
        return ok;
      }
      function canUseSelectionTools() {
        return active() && !fingers.size && confirmation.hidden && form.hidden;
      }
      function copyObjects() {
        if (!canUseSelectionTools() || mode !== 'move' || !selection.size) return false;
        const items = new Map([...sync.state().objects].filter(([id]) => selection.has(id)));
        if (!items.size) return false;
        clipboard = { owner, items: JSON.parse(JSON.stringify([...items])), pastes: 0 };
        flash(items.size === 1 ? 'Object copied.' : `${items.size} objects copied.`);
        return true;
      }
      function pasteObjects() {
        if (!canUseSelectionTools() || clipboard?.owner !== owner) return false;
        const items = new Map(clipboard.items);
        const box = extent(items.values(), worldUnit());
        const offset = (24 * (clipboard.pastes + 1)) / view.zoom;
        let x = box.x + offset,
          y = box.y + offset;
        const [right, bottom] = E.world([E.width, E.height], view);
        if (x + box.w / 2 < view.x || x + box.w / 2 > right) x = (view.x + right - box.w) / 2;
        if (y + box.h / 2 < view.y || y + box.h / 2 > bottom) y = (view.y + bottom - box.h) / 2;
        const groups = new Map();
        const copies = new Map();
        for (const item of geometry(items, box, { ...box, x, y }).values()) {
          if (item.group) {
            if (!groups.has(item.group)) groups.set(item.group, root.crypto.randomUUID());
            item.group = groups.get(item.group);
          }
          delete item.locked;
          copies.set(root.crypto.randomUUID(), item);
        }
        message = '';
        if (![...copies.values()].every(E.valid)) {
          flash('Pan closer to the center of the board and try again.');
          return true;
        }
        if (!sync.addObjects(copies)) return true;
        clipboard.pastes++;
        if (mode !== 'move') changeMode('move');
        selection.clear();
        for (const id of copies.keys()) selection.add(id);
        recordEdit(new Map([...copies.keys()].map(id => [id, null])), copies);
        canvas.focus({ preventScroll: true });
        update();
        return true;
      }
      function deleteSelection() {
        if (!canUseSelectionTools() || mode !== 'move' || !selection.size) return false;
        const items = selectedItems();
        if (!items.size || [...items.values()].some(item => item.locked)) return false;
        if (items.size === 1) return deleteObject(items.keys().next().value);
        // Remove through the batch RPC so a changed revision cannot partially delete a group.
        void changeObjects(new Map([...items.keys()].map(id => [id, null])), items);
        return true;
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
        if (current.arrow) {
          const item = strokeObject(current);
          if (!item || !commit(current.id, item)) sync?.send('end');
        } else if (mode === 'handwriting') {
          const prior = draft?.paths || [];
          const paths = [...prior, E.simplify(current.points, 0.9 / view.zoom)];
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
              : {
                  kind: 'stroke',
                  points: E.simplify(current.points, 0.9 / view.zoom),
                  ...current.style,
                };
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
      function startObject(point, touch, additive) {
        const state = sync.state(),
          objects = state.objects,
          unit = worldUnit();
        const prior = selectedItems(objects),
          oldBox = extent(prior.values(), unit);
        const tolerance = (touch ? 12 : 8) * unit;
        const handle =
          oldBox && !additive && ![...prior.values()].some(item => item.locked)
            ? E.corners(oldBox).findIndex(
                ([x, y]) =>
                  Math.abs(point[0] - x) <= tolerance && Math.abs(point[1] - y) <= tolerance
              )
            : -1;
        if (handle < 0) {
          const hit = E.hitObject(objects, point, tolerance);
          if (!additive && !selection.has(hit)) selection.clear();
          if (hit) {
            const group = objects.get(hit).group;
            const ids = group
              ? [...objects].filter(([, item]) => item.group === group).map(([id]) => id)
              : [hit];
            const remove = additive && ids.every(id => selection.has(id));
            for (const id of ids) {
              if (remove) selection.delete(id);
              else selection.add(id);
            }
          }
        }
        const items = selectedItems(objects);
        if (!additive && items.size && ![...items.values()].some(item => item.locked))
          gesture = {
            items,
            point,
            handle,
            box: extent(items.values(), unit),
            revision: state.revision,
          };
        update();
      }
      function align(destination, gesture) {
        const lines = [];
        if (!guides || gesture.handle >= 0) return lines;
        const other = [...sync.state().objects]
          .filter(([id]) => !gesture.items.has(id))
          .map(([, item]) => E.objectBounds(item));
        for (const [axis, dimension] of [
          ['x', 'w'],
          ['y', 'h'],
        ]) {
          let best = 8 * worldUnit(),
            delta = 0,
            position;
          for (const box of other)
            for (const offset of [0, 0.5, 1])
              for (const edge of [0, 0.5, 1]) {
                const at = box[axis] + box[dimension] * edge;
                const offsetTo = at - (destination[axis] + destination[dimension] * offset);
                if (Math.abs(offsetTo) < best) {
                  best = Math.abs(offsetTo);
                  delta = offsetTo;
                  position = at;
                }
              }
          if (position !== undefined) {
            destination[axis] += delta;
            lines.push({ axis, position });
          }
          const [cross, depth] = axis === 'x' ? ['y', 'h'] : ['x', 'w'];
          const gaps = other.flatMap(box => {
            const lo = Math.max(destination[cross], box[cross]),
              hi = Math.min(destination[cross] + destination[depth], box[cross] + box[depth]);
            if (hi < lo) return [];
            const start = Math.min(
              destination[axis] + destination[dimension],
              box[axis] + box[dimension]
            );
            const end = Math.max(destination[axis], box[axis]);
            return end > start ? [[start, end, (hi + lo) / 2]] : [];
          });
          gaps.sort((a, b) => a[1] - a[0] - (b[1] - b[0]));
          if (gaps.length) lines.push({ axis, gap: gaps[0] });
        }
        return lines;
      }
      function endObject(cancel = false) {
        const edit = gesture;
        gesture = null;
        if (edit?.next && !cancel) {
          if (edit.next.size === 1) {
            const [id, item] = edit.next.entries().next().value;
            if (sync.state().revision === edit.revision && !sync.state().objects.get(id)?.locked)
              commit(id, item, true);
          } else void changeObjects(edit.next, edit.items, edit.revision);
        }
        if (edit?.next) sync?.send('end');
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
          startObject(point, event.pointerType === 'touch', multi || event.shiftKey);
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
          arrow: mode === 'arrow',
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
          const destination = E.reshape(gesture.box, delta, gesture.handle);
          gesture.guides = align(destination, gesture);
          const next = geometry(gesture.items, gesture.box, destination);
          if ([...next.values()].every(E.valid)) {
            gesture.next = next;
            if (next.size === 1) shareObject(...next.entries().next().value);
            repaint();
          }
        } else if (stroke) {
          const point = E.world(local, view);
          if (stroke.laser) stroke.points = [point];
          else if (stroke.arrow) stroke.points[1] = point;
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
          if (existing?.locked) {
            flash('Unlock this text using Move first.');
            return;
          }
          openText(
            { id, point, existing, style: inkStyle() },
            existing?.source ?? existing?.text ?? ''
          );
        } else {
          if (stroke?.arrow && !cancelled) stroke.points[1] = E.world(coords(event), view);
          endStroke(cancelled);
        }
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
        if (next !== mode) {
          selection.clear();
          multi = false;
          $('[data-db="multi"]').setAttribute('aria-pressed', 'false');
        }
        mode = next;
        for (const control of dialog.querySelectorAll('[data-db-mode]'))
          control.setAttribute('aria-pressed', String(control.dataset.dbMode === mode));
        $('[data-db="convert"]').hidden = mode !== 'handwriting';
        $('[data-db="delete"]').hidden = mode !== 'move';
        canvas.dataset.tool = mode;
        canvasHint.textContent =
          mode === 'move'
            ? 'Drag to move or resize. Ctrl/Cmd+C copies, Ctrl/Cmd+V pastes, and Delete removes the selection.'
            : mode === 'text'
              ? 'Click the board to add text, or click existing text to edit it.'
              : mode === 'arrow'
                ? 'Drag from the tail to the arrowhead.'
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
        redoHistory.length = 0;
        draft = null;
        selection.clear();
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
          event.defaultPrevented ||
          event.isComposing ||
          event.altKey ||
          !canUseSelectionTools() ||
          event.target.closest(
            'input, select, textarea, [contenteditable]:not([contenteditable="false"])'
          )
        )
          return;
        const key = event.key.toLowerCase();
        const modifier = event.ctrlKey || event.metaKey;
        const tool = !event.shiftKey && toolKeys.get(key);
        if (tool) {
          event.preventDefault();
          if (!event.repeat) {
            changeMode(tool);
            canvas.focus({ preventScroll: true });
          }
          return;
        }
        if (modifier && (key === 'z' || (key === 'y' && !event.shiftKey))) {
          event.preventDefault();
          if (!event.repeat) void applyHistory(key === 'y' || event.shiftKey);
          return;
        }
        if (event.repeat || event.shiftKey) return;
        if (
          (modifier && key === 'c' && copyObjects()) ||
          (modifier && key === 'v' && pasteObjects()) ||
          (!modifier && key === 'delete' && deleteSelection())
        )
          event.preventDefault();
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
        if (existing && sync.state().objects.get(id)?.locked) {
          flash('This text is locked.');
          return;
        }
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
          ...(existing && { ...existing, color: existing.color, size: existing.size }),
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
        } else if (action === 'undo' || action === 'redo') {
          canvas.focus({ preventScroll: true });
          void applyHistory(action === 'redo');
        } else if (action === 'copy-objects') copyObjects();
        else if (action === 'paste-objects') pasteObjects();
        else if (action === 'multi' || action === 'guides') {
          if (action === 'multi') {
            multi = !multi;
            btn.setAttribute('aria-pressed', String(multi));
          } else {
            guides = !guides;
            btn.setAttribute('aria-pressed', String(guides));
          }
        } else if (['group', 'ungroup', 'lock'].includes(action)) {
          const items = selectedItems();
          const group = root.crypto.randomUUID();
          const locked = ![...items.values()].every(item => item.locked);
          const edits = new Map(
            [...items].map(([id, item]) => {
              const next = { ...item };
              if (action === 'group') next.group = group;
              if (action === 'ungroup') delete next.group;
              if (action === 'lock') next.locked = locked;
              return [id, next];
            })
          );
          canvas.focus({ preventScroll: true });
          if (await changeObjects(edits, items))
            flash(
              action === 'lock'
                ? locked
                  ? 'Objects locked.'
                  : 'Objects unlocked.'
                : action === 'group'
                  ? 'Objects grouped.'
                  : 'Objects ungrouped.'
            );
        } else if (action === 'to-process') {
          try {
            if (!adapter.canProcess()) throw Error('Process creation access is required.');
            const draft = root.WorkHubDrawProcess.convert([...selectedItems().values()]);
            adapter.openProcess(draft);
            close(false);
          } catch (error) {
            flash(error.message);
          }
        } else if (action === 'convert') void convert();
        else if (action === 'delete') {
          canvas.focus({ preventScroll: true });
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
      if (!session && allowed() && root.location.hash === linkHash)
        open(true, shortcuts?.trigger || launcher);
    }
    root.addEventListener('hashchange', sync);
    root.addEventListener('pagehide', () => close(false));
    return { sync, syncLauncher };
  }
  root.WorkHubDrawBoard = { install };
})(window);
