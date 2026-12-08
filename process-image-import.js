(function (root) {
  'use strict';
  const E = root.WorkHubProcessImageEngine;
  const R = root.WorkHubRehearsalEngine;
  const O = root.WorkHubProcessImageOCR;
  const doc = root.document;
  const escape = text =>
    String(text ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const types = {
    task: 'Task',
    document: 'Document',
    decision: 'Decision',
    result: 'End / result',
    group: 'Subprocess group',
  };
  const needsReview = edge => edge.uncertain || edge.routeUncertain;

  function install(a) {
    let current;
    const permission = () =>
      !!a.ready() && !!a.owner() && (!a.can || a.can('processhub', 'create'));
    const valid = run =>
      current === run &&
      run.dialog.isConnected &&
      permission() &&
      run.owner === a.owner() &&
      (!a.active || a.active());
    const header = () =>
      permission() && !a.busy()
        ? '<button type="button" class="small" data-process-image-open>Import from image</button>'
        : '';

    function close(restoreFocus = true) {
      const run = current;
      if (!run) return;
      current = null;
      run.controller?.abort();
      if (run.url) root.URL.revokeObjectURL(run.url);
      run.dialog.close();
      run.dialog.remove();
      if (restoreFocus && run.anchor?.isConnected) run.anchor.focus();
    }

    function sync() {
      if (current && !valid(current)) close(false);
    }

    function status(run, message) {
      run.dialog.querySelector('[data-pi-status]').textContent = message;
    }

    function updateWarnings(run) {
      const model = run.model;
      const warnings = model ? E.review(run.model) : [];
      const arrows = model ? model.edges.filter(needsReview).length : 0;
      for (const marker of run.dialog.querySelectorAll('[data-pi-mark]')) {
        const id = marker.dataset.piMark;
        marker.classList.toggle(
          'needs-review',
          warnings.some(item => item.id === id)
        );
      }
      run.dialog.querySelector('[data-pi-warnings]').textContent = !model
        ? ''
        : [
            `${model.steps.length} steps`,
            `${model.edges.length} arrows`,
            warnings.length && `${warnings.length} steps to review`,
            arrows && `${arrows} arrows to review`,
          ]
            .filter(Boolean)
            .join(' · ');
      const paths = run.dialog.querySelector('[data-pi-routes]');
      if (model && run.raster)
        paths.setAttribute('viewBox', `0 0 ${run.raster.width} ${run.raster.height}`);
      paths.querySelector('g').innerHTML = (model?.edges || [])
        .filter(edge => edge.route)
        .map(edge => {
          const { start, via, end } = edge.route;
          const points = [start.point, ...via, end.point].map(pair => pair.join(',')).join(' ');
          const focused = edge.from === run.selected || edge.to === run.selected;
          return `<polyline class="${focused ? 'active' : ''} ${needsReview(edge) ? 'needs-review' : ''}" points="${points}" marker-end="url(#piRouteEnd)"/>`;
        })
        .join('');
      const panel = run.dialog.querySelector('[data-pi-step-review]');
      if (panel)
        panel.textContent = warnings.find(item => item.id === run.selected)?.items.join(' ') || '';
    }

    function choices(run, selected, except = '') {
      return run.model.steps
        .filter(row => row.id !== except)
        .map(
          row =>
            `<option value="${escape(row.id)}" ${row.id === selected ? 'selected' : ''}>${escape(row.id + ' · ' + row.title)}</option>`
        )
        .join('');
    }

    function renderStep(run) {
      const board = run.dialog.querySelector('[data-pi-step]');
      const row = run.model.steps.find(step => step.id === run.selected);
      if (!row) {
        board.textContent = '';
        return;
      }
      const outgoing = run.model.edges.filter(edge => edge.from === row.id);
      const input = (field, label, limit) =>
        `<label>${label}<input data-pi-step-field="${field}" maxlength="${limit}" value="${escape(row[field])}"></label>`;
      board.innerHTML = `<div class="pi-step-heading"><h3>Step ${escape(row.id)}</h3><button type="button" class="small danger" data-pi-act="remove-step">Remove step</button></div>
        <p data-pi-step-review class="pi-review-note" role="status"></p>
        <div class="pi-fields">${input('title', 'Step title', 200)}
          <label>Type<select data-pi-step-field="type">${Object.entries(types)
            .map(
              ([type, label]) =>
                `<option value="${type}" ${row.type === type ? 'selected' : ''}>${label}</option>`
            )
            .join('')}</select></label>
          ${input('owner', 'Swimlane / responsible team', 120)}${input('tcode', 'Transaction codes', 80)}
        </div>
        <label>Step notes and references<textarea data-pi-step-field="notes" maxlength="1200" rows="3">${escape(row.notes)}</textarea></label>
        ${row.recognizedText ? `<details class="pi-ocr-text"><summary>Recognized source text</summary><pre>${escape(row.recognizedText)}</pre></details>` : ''}
        <div class="pi-step-heading"><h4>Outgoing arrows</h4><button type="button" class="small" data-pi-act="add-edge" ${run.model.steps.length < 2 || outgoing.length >= 6 ? 'disabled' : ''}>Add arrow</button></div>
        ${outgoing
          .map(
            edge => `<div class="pi-route ${needsReview(edge) ? 'needs-review' : ''}" data-pi-edge="${escape(edge.id)}">
          ${row.type === 'decision' ? `<label>Branch label<input data-pi-edge-field="label" maxlength="120" value="${escape(edge.label)}"></label>` : ''}
          <label>Destination<select data-pi-edge-field="to"><option value="">Choose step</option>${choices(run, edge.to, row.id)}</select></label>
          <button type="button" class="small danger" data-pi-act="remove-edge">Remove arrow</button></div>`
          )
          .join('')}`;
    }

    function render(run) {
      const { dialog, model, raster } = run;
      const result = dialog.querySelector('[data-pi-result]');
      result.hidden = !model;
      const picture = dialog.querySelector('[data-pi-picture]');
      picture.hidden = !run.url;
      dialog.querySelector('[data-pi-markers]').innerHTML =
        model && raster
          ? model.steps
              .map(row => {
                if (!row.box) return '';
                const x = Math.max(7, row.box.x - 1),
                  y = Math.max(7, row.box.y - 1);
                return `<button type="button" class="pi-mark" data-pi-mark="${escape(row.id)}" style="left:${(100 * x) / raster.width}%;top:${(100 * y) / raster.height}%" aria-label="Review step ${escape(row.id)}" aria-pressed="${row.id === run.selected}">${escape(row.id)}</button>`;
              })
              .join('')
          : '';
      if (!model) {
        updateWarnings(run);
        return;
      }
      result.querySelector('[data-pi-name]').value = model.name;
      result.querySelector('[data-pi-start]').innerHTML = choices(run, model.start);
      result.querySelector('[data-pi-selected]').innerHTML = choices(run, run.selected);
      result.querySelector('[data-pi-act="adopt"]').disabled = !model.steps.length;
      result.querySelector('[data-pi-act="add-step"]').disabled = model.steps.length >= E.maxSteps;
      renderStep(run);
      updateWarnings(run);
    }

    async function scan(run, file) {
      if (!valid(run)) return;
      if (
        !file ||
        !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
        file.size > 12 * 1024 * 1024
      ) {
        status(run, 'Choose a PNG, JPEG, or WebP image up to 12 MB.');
        return;
      }
      run.controller?.abort();
      const controller = new AbortController();
      run.controller = controller;
      const active = () =>
        valid(run) && run.controller === controller && !controller.signal.aborted;
      if (run.url) root.URL.revokeObjectURL(run.url);
      run.url = root.URL.createObjectURL(file);
      run.dialog.querySelector('img').src = run.url;
      run.model = run.raster = null;
      render(run);
      status(run, 'Finding steps and tracing arrows…');
      try {
        const raster = await O.loadImage(run.url);
        if (!active()) return;
        run.raster = raster;
        const layout = E.inspect(raster);
        const model = await O.read(raster, layout, {
          signal: controller.signal,
          progress: message => {
            if (active()) status(run, message);
          },
        });
        if (!active()) return;
        run.model = model;
        run.selected = model.start;
        run.stepCount = Math.max(0, ...model.steps.map(step => Number(step.id)));
        run.edgeCount = Math.max(0, ...model.edges.map(edge => Number(edge.id)));
        render(run);
        status(
          run,
          model.steps.length
            ? 'Review the highlighted steps and arrows before opening the draft.'
            : 'No outlined steps were found. Try a clearer crop or add steps beside the image.'
        );
      } catch (error) {
        if (!active()) return;
        status(
          run,
          error instanceof Error
            ? error.message
            : 'Could not read the flowchart. Try a clearer image.'
        );
      }
    }

    function change(run, event) {
      const field = event.target;
      const model = run.model;
      if (!valid(run)) return;
      if (field.matches('[data-pi-file]')) {
        const file = field.files[0];
        field.value = '';
        if (file) void scan(run, file);
      } else if (model && field.matches('[data-pi-name]')) model.name = field.value;
      else if (model && field.matches('[data-pi-start]')) {
        model.start = field.value;
        updateWarnings(run);
      } else if (model && field.matches('[data-pi-selected]')) {
        run.selected = field.value;
        render(run);
        run.dialog.querySelector('[data-pi-selected]').focus();
      } else if (model && field.dataset.piStepField) {
        const row = model.steps.find(step => step.id === run.selected);
        row[field.dataset.piStepField] = field.value;
        if (field.dataset.piStepField === 'type') render(run);
      } else if (model && field.dataset.piEdgeField) {
        const edge = model.edges.find(
          row => row.id === field.closest('[data-pi-edge]')?.dataset.piEdge
        );
        if (edge) {
          const fieldName = field.dataset.piEdgeField;
          if (fieldName === 'to' && edge.to !== field.value) {
            delete edge.route;
            edge.routeUncertain = false;
          }
          edge[fieldName] = field.value;
          edge.uncertain = false;
          field.closest('[data-pi-edge]').classList.toggle('needs-review', needsReview(edge));
          updateWarnings(run);
        }
      }
    }

    function act(run, event) {
      if (!valid(run)) return;
      const marker = event.target.closest('[data-pi-mark]');
      const button = event.target.closest('[data-pi-act]');
      if (marker) {
        run.selected = marker.dataset.piMark;
        render(run);
        run.dialog.querySelector('[data-pi-step-field="title"]')?.focus();
        return;
      }
      const action = button?.dataset.piAct;
      if (action === 'close') return close();
      if (action === 'zoom') {
        const figure = run.dialog.querySelector('figure');
        const zoomed = figure.toggleAttribute('data-zoom');
        button.setAttribute('aria-pressed', String(zoomed));
        button.textContent = zoomed ? 'Fit image' : 'Enlarge image';
        return;
      }
      const model = run.model;
      if (!model) return;
      if (action === 'adopt') {
        try {
          if (a.busy()) throw Error('Finish the open process draft first.');
          const candidate = E.build(model, R, {
            uid: () => root.crypto.randomUUID(),
            at: new Date().toISOString(),
          });
          a.adopt(candidate);
          close(false);
        } catch (error) {
          status(run, error.message);
        }
        return;
      }
      if (action === 'add-step' && model.steps.length < E.maxSteps) {
        const id = String(++run.stepCount);
        model.steps.push({
          id,
          type: 'task',
          title: 'New step',
          owner: '',
          tcode: '',
          notes: '',
          checks: [],
        });
        model.start ||= id;
        run.selected = id;
      } else if (action === 'remove-step') {
        model.steps = model.steps.filter(row => row.id !== run.selected);
        model.edges = model.edges.filter(
          row => row.from !== run.selected && row.to !== run.selected
        );
        if (model.start === run.selected) model.start = model.steps[0]?.id || '';
        run.selected = model.start;
      } else if (action === 'add-edge') {
        model.edges.push({
          id: String(++run.edgeCount),
          from: run.selected,
          to: '',
          label: '',
          uncertain: false,
        });
      } else if (action === 'remove-edge') {
        model.edges = model.edges.filter(
          row => row.id !== button.closest('[data-pi-edge]')?.dataset.piEdge
        );
      } else return;
      render(run);
      if (action === 'add-step') run.dialog.querySelector('[data-pi-step-field="title"]')?.focus();
    }

    function open(anchor) {
      if (!permission() || a.busy() || (a.active && !a.active())) return;
      if (current) close(false);
      const dialog = doc.createElement('dialog');
      dialog.className = 'pi-image-dialog';
      dialog.setAttribute('aria-labelledby', 'processImageTitle');
      dialog.innerHTML = `<div class="pi-import-head"><h2 id="processImageTitle">Import from image</h2><button type="button" data-pi-act="close">Close</button></div>
        <div class="pi-import-source"><label>Choose a flowchart<input type="file" data-pi-file accept="image/png,image/jpeg,image/webp"></label><p>Paste a flowchart here, or choose a PNG, JPEG, or WebP. The image stays on this device.</p></div>
        <p data-pi-status role="status"></p>
        <div class="pi-import-body">
          <figure data-pi-picture hidden><figcaption>Choose a step marker. Dashed arrows need review. <button type="button" class="small" data-pi-act="zoom" aria-pressed="false">Enlarge image</button></figcaption><div class="pi-picture"><img alt="Original flowchart"><svg data-pi-routes aria-hidden="true" preserveAspectRatio="none"><defs><marker id="piRouteEnd" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#1771a7"/></marker></defs><g></g></svg><div data-pi-markers></div></div></figure>
          <section data-pi-result hidden><div class="pi-step-heading"><strong data-pi-warnings></strong><button type="button" class="small" data-pi-act="add-step">Add step</button></div>
            <label>Process name<input data-pi-name maxlength="200"></label>
            <div class="pi-fields"><label>Start at<select data-pi-start></select></label><label>Review step<select data-pi-selected></select></label></div>
            <div data-pi-step></div>
            <div class="pi-import-finish"><button type="button" class="primary" data-pi-act="adopt">Open process draft</button></div>
          </section>
        </div>`;
      const run = { dialog, owner: a.owner(), anchor };
      current = run;
      dialog.addEventListener('click', event => act(run, event));
      dialog.addEventListener('input', event => {
        if (!event.target.matches('select, input[type=file]')) change(run, event);
      });
      dialog.addEventListener('change', event => {
        if (event.target.matches('select, input[type=file]')) change(run, event);
      });
      dialog.addEventListener('cancel', event => {
        event.preventDefault();
        close();
      });
      doc.body.append(dialog);
      dialog.showModal();
      dialog.querySelector('[data-pi-file]').focus();
    }

    doc.addEventListener('click', event => {
      const anchor = event.target.closest?.('[data-process-image-open]');
      if (anchor) open(anchor);
    });
    doc.addEventListener('paste', event => {
      const run = current;
      if (!run || !valid(run)) return;
      const file = [...(event.clipboardData?.files || [])].find(item =>
        item.type.startsWith('image/')
      );
      if (!file) return;
      event.preventDefault();
      void scan(run, file);
    });
    return { header, sync };
  }
  root.WorkHubProcessImageImport = { install };
})(window);
