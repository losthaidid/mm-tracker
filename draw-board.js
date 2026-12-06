(function (root) {
  'use strict';
  const doc = root.document;
  const E = root.WorkHubDrawEngine;
  const linkHash = '#draw-board-pad';
  const clientTools = ['Pen', 'Smart Shapes', 'Handwriting', 'Laser', 'Move'];
  const palette = [
    ['#172d38', 'Ink'],
    ['#007f79', 'Teal'],
    ['#2352b3', 'Blue'],
    ['#9254b9', 'Purple'],
    ['#ba3c48', 'Red'],
    ['#b46913', 'Amber'],
  ];

  function install(adapter) {
    let session;
    const allowed = () =>
      adapter.owner() && adapter.can() && !doc.body.classList.contains('hub-private');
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
    function open(pad = false) {
      if (!allowed() || !adapter.client()?.channel) return;
      if (session) close(false);
      const owner = adapter.owner();
      const anchor = doc.activeElement;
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
          </div>
        </section>
        <div class="db-tools" role="toolbar" aria-label="Drawing tools">
          <div class="db-modes">${clientTools.map((label, i) => `<button type="button" data-db-mode="${i}" aria-pressed="${i === 0}">${label}</button>`).join('')}</div>
          <div class="db-options">
            <label>Ink <select data-db-color>${palette.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>
            <label>Width <select data-db-size><option value="3">Fine</option><option value="5" selected>Medium</option><option value="9">Bold</option></select></label>
            <button type="button" data-db="undo" disabled>Undo</button>
            <button type="button" data-db="convert" hidden disabled>Convert to text</button>
          </div>
        </div>
        <div class="db-stage">
          <canvas aria-label="${pad ? 'Blank drawing pad mapped to your Draw Board' : 'Shared drawing canvas'}"></canvas>
          <form class="db-text" hidden>
            <label for="drawBoardText">Recognized text</label>
            <textarea id="drawBoardText" rows="3" required maxlength="600"></textarea>
            <div class="db-actions"><button class="primary" type="submit">Place text</button><button type="button" data-db="text-cancel">Keep writing</button></div>
          </form>
        </div>
        <footer class="db-footer">
          <span>${pad ? 'Draw with one finger. Use two fingers to pan or pinch.' : 'Scroll to zoom or use Move to pan.'}</span>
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
        form = $('form'),
        text = $('textarea');
      const active = () => session?.dialog === dialog && allowed() && adapter.owner() === owner;
      const fingers = new Map(),
        remote = new Map(),
        history = [];
      let sync,
        frame = 0,
        mode = 0,
        view = E.home,
        stroke = null,
        pinch = null,
        dragging = null;
      let draft = null,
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
          ctx.setTransform(w / E.width, 0, 0, h / E.height, 0, 0);
          ctx.clearRect(0, 0, E.width, E.height);
          ctx.scale(view.zoom, view.zoom);
          ctx.translate(-view.x, -view.y);
          const painted = !pad || preview;
          if (painted) {
            const transientIds = new Set([...remote.values()].map(item => item.id).filter(Boolean));
            for (const [id, item] of sync?.state().objects || []) {
              if (!transientIds.has(id)) E.paint(ctx, item);
            }
            for (const transient of remote.values()) {
              if (transient.laser) dot(transient.point);
              else E.paint(ctx, transient.object);
            }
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
      function update() {
        const state = sync?.state();
        if (state) {
          status.textContent = message || state.message;
          status.classList.toggle(
            'is-live',
            state.live && !state.pending && !message && state.message === 'Live sync on'
          );
          $('[data-db="undo"]').disabled = !state.ready || !history.length;
          $('[data-db="convert"]').disabled = !state.ready || !draft?.paths.length;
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
          if (!fingers.size && !dragging) setView(E.camera(value));
        } else if (type === 'stroke' && E.uuid.test(value?.id) && E.valid(value.object)) {
          if (!remote.has(sender) && remote.size >= 20) return;
          remote.set(sender, { id: value.id, object: value.object, expiry: Date.now() + 2500 });
        } else if (type === 'laser' && E.point(value)) {
          if (!remote.has(sender) && remote.size >= 20) return;
          remote.set(sender, { laser: true, point: value, expiry: Date.now() + 440 });
        } else if (type === 'end' || (type === 'change' && remote.get(sender)?.id === value)) {
          remote.delete(sender);
        }
        repaint();
      }
      function commit(id, data) {
        const before = sync?.state().objects.get(id) || null;
        if (!sync?.edit(id, data)) return false;
        sync.send('stroke', { id, object: data });
        history.push({ id, before });
        if (history.length > 100) history.shift();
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
        const points = E.simplify(current.points, 0.9 / view.zoom);
        if (mode === 2) {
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
            mode === 1
              ? E.cleanShape(current.points, current.style)
              : { kind: 'stroke', points, ...current.style };
          commit(current.id, item);
        }
        update();
      }
      const coords = e => E.local(e.clientX, e.clientY, canvas.getBoundingClientRect());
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
          dragging = null;
          pinch = { ...pair(), view };
          return;
        }
        message = '';
        if (mode === 4) {
          dragging = { local, view };
          return;
        }
        const style = {
          color: $('[data-db-color]').value,
          size: +$('[data-db-size]').value / view.zoom,
        };
        stroke = {
          id: root.crypto.randomUUID(),
          points: [E.world(local, view)],
          style,
          laser: mode === 3,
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
        if (pinch) {
          if (!fingers.size) {
            sync.send('view', view);
            pinch = null;
          }
        } else if (dragging) {
          sync.send('view', view);
          dragging = null;
        } else endStroke(event.type === 'pointercancel' || event.type === 'lostpointercapture');
      }
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
        canvas.addEventListener(type, finish);
      canvas.addEventListener(
        'wheel',
        event => {
          if (!sync.state().ready || fingers.size) return;
          event.preventDefault();
          const local = coords(event);
          setView(E.navigate(view, local, local, Math.exp(-event.deltaY * 0.002)), true, true);
        },
        { passive: false }
      );
      function changeMode(next) {
        endStroke(true);
        mode = next;
        for (const control of dialog.querySelectorAll('[data-db-mode]'))
          control.setAttribute('aria-pressed', String(+control.dataset.dbMode === mode));
        $('[data-db="convert"]').hidden = mode !== 2;
        canvas.dataset.tool = mode;
      }
      async function convert() {
        if (!draft?.paths.length) return;
        const current = draft;
        const recognized = root.WorkHubDrawHandwriting.recognize(current.paths);
        text.value = recognized;
        form.hidden = false;
        text.focus();
        text.select();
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
            !form.hidden &&
            text.value === recognized &&
            suggestion
          )
            text.value = suggestion.slice(0, 600);
        } catch {
        } finally {
          recognizer?.finish();
        }
      }
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (!draft || !text.value.trim()) return;
        const b = E.bounds(draft.paths.flat());
        const data = {
          kind: 'text',
          text: text.value.trim(),
          x: b.x,
          y: b.y - 2,
          w: Math.max(9, b.w),
          h: Math.max(10, b.h + 4),
          ...draft.style,
        };
        if (commit(draft.id, data)) {
          draft = null;
          form.hidden = true;
          $('[data-db="convert"]').focus();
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
        if (tool) changeMode(+tool.dataset.dbMode);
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
        } else if (action === 'peek') {
          preview = !preview;
          btn.setAttribute('aria-pressed', String(preview));
          repaint();
        } else if (action === 'home') setView(E.home, true, true);
        else if (action === 'zoom-in' || action === 'zoom-out') {
          const center = [E.width / 2, E.height / 2];
          setView(E.navigate(view, center, center, action === 'zoom-in' ? 1.25 : 0.8), true, true);
        } else if (action === 'undo') {
          const edit = history.at(-1);
          if (edit && sync.edit(edit.id, edit.before)) {
            history.pop();
            if (edit.before?.kind === 'ink' && mode === 2) {
              const { paths, color, size } = edit.before;
              draft = { id: edit.id, paths, style: { color, size } };
            } else if (draft?.id === edit.id) draft = null;
            update();
          }
        } else if (action === 'convert') void convert();
        else if (action === 'text-cancel') {
          form.hidden = true;
          $('[data-db="convert"]').focus();
        }
      });
      dialog.addEventListener('cancel', event => {
        event.preventDefault();
        close(true);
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
    doc.addEventListener('click', event => {
      const button = event.target.closest('[data-draw-open]');
      if (button && adapter.active()) open(button.dataset.drawOpen === 'pad');
    });
    function sync() {
      if (session && (!allowed() || adapter.owner() !== session.owner)) close(false);
      if (!session && allowed() && root.location.hash === linkHash && adapter.client()?.channel)
        open(true);
    }
    root.addEventListener('hashchange', sync);
    root.addEventListener('pagehide', () => close(false));
    return {
      sync,
      render:
        () => `<section class="hub-card draw-board-entry"><h3>Draw Board</h3><p>Sketch with your mouse or use your phone as a live drawing pad.</p>
        <div class="actions"><button type="button" class="primary" data-draw-open="board">Open board</button><button type="button" data-draw-open="pad">Open phone pad</button></div></section>`,
    };
  }
  root.WorkHubDrawBoard = { install };
})(window);
