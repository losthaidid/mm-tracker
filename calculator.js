/** Private worksheets and named operations, with an interactive view of each evaluation. */
(function (root) {
  'use strict';

  const engine = root.WorkHubCalculatorEngine;
  const stage = root.WorkHubCalculatorStage;
  const esc = stage.escape;
  const sample = `4 × 3
(4 + 2) × 3
25% of 80
14 ÷ 4
√25
240 km to mi
solve(3 * x + 5 = 20, x)`;
  const defaultOperation = {
    name: 'partyBags',
    parameters: [
      { name: 'bags', label: 'Bags', example: '4' },
      { name: 'sweetsPerBag', label: 'Sweets per bag', example: '3' },
      { name: 'extras', label: 'Extra sweets', example: '2' },
    ],
    formula: 'bags × sweetsPerBag + extras',
    theme: 'sweets',
  };
  const emptyOperations = engine.compileOperations([]);
  const demo = engine.calculate('4 × 3', { traceLine: 1 })[0];
  const reduceMotion = root.matchMedia?.('(prefers-reduced-motion: reduce)');
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  const options = selected =>
    Object.entries(stage.themes)
      .map(
        ([id, { label }]) =>
          '<option value="' +
          id +
          '"' +
          (selected === id ? ' selected' : '') +
          '>' +
          label +
          '</option>'
      )
      .join('');

  function install(a) {
    let owner = '',
      selected = '',
      draft = '',
      title = '',
      message = '';
    let definitions = [],
      operations = emptyOperations,
      operationName = '';
    let preferences = { theme: 'sweets', autoplay: true, sound: false };
    let rows = [],
      row = demo,
      line = 0,
      frame = 0,
      mix = 0,
      timer,
      playback = 'idle',
      stepFinished = false;
    let audio, editor, editorName, mounted, dragGroup;
    const panel = () => document.getElementById('workhubCalculator');
    const key = (kind = '') => 'workhub.calculator' + kind + '.v1:' + encodeURIComponent(owner);
    const read = (kind, fallback) =>
      JSON.parse(root.localStorage.getItem(key(kind)) || JSON.stringify(fallback));
    const write = (kind, value) => root.localStorage.setItem(key(kind), JSON.stringify(value));
    const motion = () => !reduceMotion?.matches && document.body?.dataset.motion !== 'off';

    function sync() {
      const account = a.owner();
      if (owner === account) {
        if (!a.active()) {
          closeEditor();
          stop();
        } else if (mounted && panel() !== mounted) stop();
        return;
      }
      closeEditor();
      stop();
      owner = account;
      selected = draft = title = message = operationName = '';
      line = frame = mix = 0;
      rows = [];
      row = demo;
      definitions = [];
      operations = emptyOperations;
      preferences = { theme: 'sweets', autoplay: true, sound: false };
      if (!owner) return;
      try {
        const stored = read('.operations', []);
        operations = engine.compileOperations(stored);
        definitions = stored;
        operationName = stored[0]?.name || '';
        const prefs = read('.scene', {});
        if (Object.hasOwn(stage.themes, prefs.theme)) preferences.theme = prefs.theme;
        preferences.autoplay = prefs.autoplay !== false;
        preferences.sound = prefs.sound === true;
      } catch {
        message = 'Saved operations or scene settings could not be read on this device.';
      }
    }

    function saved() {
      const list = read('', []);
      engine.validate(list);
      return list;
    }

    function selection(list) {
      return (
        '<option value="">Open a saved worksheet</option>' +
        list
          .map(
            sheet =>
              '<option value="' +
              esc(sheet.id) +
              '"' +
              (sheet.id === selected ? ' selected' : '') +
              '>' +
              esc(sheet.title) +
              '</option>'
          )
          .join('')
      );
    }

    function operationTools() {
      return (
        '<select id="calcOperation" aria-label="Saved operation"' +
        (definitions.length ? '' : ' disabled') +
        '>' +
        (definitions.length
          ? definitions
              .map(
                item =>
                  '<option value="' +
                  esc(item.name) +
                  '"' +
                  (item.name === operationName ? ' selected' : '') +
                  '>' +
                  esc(item.name) +
                  '</option>'
              )
              .join('')
          : '<option value="">No custom operations yet</option>') +
        '</select>' +
        '<button type="button" data-calc="insert"' +
        (operationName ? '' : ' disabled') +
        '>Insert</button>' +
        '<button type="button" data-calc="edit-op"' +
        (operationName ? '' : ' disabled') +
        '>Edit</button>' +
        '<button type="button" data-calc="new-op">+ Create operation</button>'
      );
    }

    function results() {
      if (!rows.length) return '<p class="calc-muted">Add a calculation or try the example.</p>';
      return (
        '<ol class="calc-results">' +
        rows
          .map(
            item =>
              '<li><button type="button" data-calc="result" data-line="' +
              item.line +
              '" class="' +
              (item.error ? 'calc-error' : '') +
              '" aria-pressed="' +
              (item.line === line ? 'true' : 'false') +
              '"><span class="calc-line">' +
              item.line +
              '</span><span class="calc-expression">' +
              esc(item.name ? item.name + ' = ' + item.expression : item.expression) +
              '</span><strong>' +
              esc(item.error || item.result) +
              '</strong></button></li>'
          )
          .join('') +
        '</ol>'
      );
    }

    function selectionInputs() {
      if (!row || row === demo || row.error) return null;
      const match =
        /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*([+×*÷/−-])\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/.exec(
          row.expression
        );
      if (match) {
        const [, first, op, second] = match;
        const labels = {
          '+': ['First set', 'Second set'],
          '*': ['Groups', 'In each group'],
          '×': ['Groups', 'In each group'],
          '/': ['Items', 'Groups'],
          '÷': ['Items', 'Groups'],
        };
        return {
          values: [first, second],
          labels: labels[op] || ['Start with', 'Take away'],
          build: values => values.join(' ' + op + ' '),
        };
      }
      const call = /^([A-Za-z_][\w]*)\(([^()]*)\)$/.exec(row.expression);
      const operation = call && operations.get(call[1]);
      if (!operation) return null;
      const values = call[2].split(',').map(value => value.trim());
      if (
        values.length !== operation.parameters.length ||
        !values.every(value => numeric.test(value))
      )
        return null;
      return {
        values,
        labels: operation.parameters.map(param => param.label || param.name),
        build: args => operation.name + '(' + args.join(', ') + ')',
      };
    }

    function inputTools() {
      const inputs = selectionInputs();
      if (!inputs) return '';
      return (
        '<form id="calcDirectInputs" class="calc-direct"><div class="calc-input-grid">' +
        inputs.values
          .map(
            (value, i) =>
              '<label>' +
              esc(inputs.labels[i]) +
              '<input type="number" step="any" required value="' +
              Number(value) +
              '" autocomplete="off"></label>'
          )
          .join('') +
        '</div><button type="submit">Apply inputs</button></form>'
      );
    }

    function sceneButtons() {
      const frames = row?.trace || [];
      const control = {
        idle: ['replay', '↻ Replay'],
        playing: ['pause', 'Ⅱ Pause'],
        paused: ['resume', '▶ Resume'],
      }[playback];
      return (
        '<button type="button" data-calc="back"' +
        (frame > 0 ? '' : ' disabled') +
        ' aria-label="Previous step">←</button>' +
        '<span class="calc-step-count">' +
        (frames.length ? 'Step ' + (frame + 1) + ' of ' + frames.length : 'No steps') +
        '</span>' +
        '<button type="button" data-calc="next"' +
        (frame < frames.length - 1 ? '' : ' disabled') +
        ' aria-label="Next step">→</button>' +
        '<button type="button" class="calc-replay"' +
        (frames.length ? '' : ' disabled') +
        ' data-calc="' +
        control[0] +
        '">' +
        control[1] +
        '</button>'
      );
    }

    function mixButtons(step) {
      const [a, b] = step.inputs;
      if (
        row === demo ||
        step.kind !== '+' ||
        !a?.scalar ||
        !b?.scalar ||
        a.value < 0 ||
        b.value < 0 ||
        !Number.isInteger(a.value) ||
        !Number.isInteger(b.value) ||
        step.output.value > 48
      )
        return '';
      return (
        '<div class="calc-mixer"><span>Move one between the sets</span>' +
        '<button type="button" draggable="true" data-calc="move-right"' +
        (a.value + mix > 0 ? '' : ' disabled') +
        '>Left ' +
        (a.value + mix) +
        '</button>⇄' +
        '<button type="button" draggable="true" data-calc="move-left"' +
        (b.value - mix > 0 ? '' : ' disabled') +
        '>Right ' +
        (b.value - mix) +
        '</button></div>'
      );
    }

    function sceneTheme() {
      const customTheme = row.trace?.[frame]?.theme;
      return (
        '<label>' +
        (customTheme ? 'Operation objects' : 'Objects') +
        ' <select id="calcTheme"' +
        (customTheme ? ' disabled' : '') +
        '>' +
        options(customTheme || preferences.theme) +
        '</select></label>'
      );
    }

    function sceneContent(phase = 'static') {
      if (row?.error)
        return (
          '<div class="calc-scene calc-scene-error"><strong>Check this expression</strong><p>' +
          esc(row.error) +
          '</p></div>'
        );
      const step = row.trace[frame];
      return (
        stage.render(step, preferences.theme, motion() ? phase : 'static', mix) + mixButtons(step)
      );
    }

    function paintStage(phase = 'static', showInputs = false) {
      const host = panel();
      if (!host) return;
      stepFinished = false;
      const theme = host.querySelector('#calcTheme');
      const customTheme = row.trace?.[frame]?.theme;
      const themeValue = customTheme || preferences.theme;
      if (theme.disabled !== !!customTheme || theme.value !== themeValue)
        host.querySelector('#calcSceneTheme').innerHTML = sceneTheme();
      host.querySelector('#calcScene').innerHTML = sceneContent(phase);
      paintTransport(host);
      if (showInputs) host.querySelector('#calcInputTools').innerHTML = inputTools();
    }

    function paintTransport(host = panel()) {
      const focused = document.activeElement;
      const transport = host.querySelector('#calcTransport');
      const focusedControl = transport.contains(focused) ? focused.dataset.calc : '';
      transport.innerHTML = sceneButtons();
      if (focusedControl) {
        const target = ['pause', 'resume', 'replay'].includes(focusedControl)
          ? transport.querySelector('.calc-replay')
          : transport.querySelector('[data-calc="' + focusedControl + '"]:not(:disabled)');
        (target || transport.querySelector('.calc-replay'))?.focus({ preventScroll: true });
      }
    }

    function stop() {
      root.clearTimeout(timer);
      playback = 'idle';
    }

    function enableSound() {
      const Audio = root.AudioContext || root.webkitAudioContext;
      if (!preferences.sound || !Audio) return;
      try {
        audio ||= new Audio();
        if (audio.state !== 'running')
          void audio
            .resume()
            .then(chime)
            .catch(() => {});
      } catch {
        // Browsers can deny audio without affecting the calculation.
      }
    }

    function chime() {
      if (!preferences.sound || !audio || audio.state !== 'running' || document.hidden) return;
      const tone = audio.createOscillator(),
        volume = audio.createGain();
      const now = audio.currentTime;
      tone.frequency.value = [392, 494, 587, 659][frame % 4];
      tone.type = 'sine';
      volume.gain.setValueAtTime(0.035, now);
      volume.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      tone.connect(volume).connect(audio.destination);
      tone.start(now);
      tone.stop(now + 0.15);
    }

    function play() {
      stop();
      if (!row.trace || !motion() || document.hidden) {
        paintStage();
        return;
      }
      mounted = panel();
      playback = 'playing';
      paintStage('playing');
      chime();
    }

    function afterStep() {
      if (frame === row.trace.length - 1) {
        stop();
        paintTransport();
        return;
      }
      timer = root.setTimeout(() => {
        if (panel() !== mounted || !a.active()) return stop();
        frame += 1;
        mix = 0;
        play();
      }, 500);
    }

    function evaluate(wanted, autoplay = false) {
      stop();
      frame = mix = 0;
      try {
        rows = engine.calculate(draft, { operations, traceLine: wanted });
        const next =
          rows.find(item => item.line === wanted) ||
          rows.filter(item => item.line < wanted).at(-1) ||
          rows[0];
        line = next?.line || 0;
        row = !next
          ? demo
          : next.trace || next.error
            ? next
            : engine
                .calculate(draft, { operations, traceLine: line })
                .find(item => item.line === line);
      } catch (error) {
        rows = [];
        row = { error: error.message };
        line = 0;
      }
      const host = panel();
      if (!host) return;
      host.querySelector('#calcResults').innerHTML = results();
      const shouldPlay = autoplay && preferences.autoplay && motion() && row !== demo && !row.error;
      paintStage(shouldPlay ? 'ready' : 'static', true);
      if (shouldPlay) {
        mounted = host;
        timer = root.setTimeout(play, 190);
      }
    }

    function render() {
      sync();
      stop();
      let sheets = [];
      try {
        if (owner) sheets = saved();
      } catch {
        message = 'Saved calculators could not be read on this device.';
      }
      return `<section id="workhubCalculator" class="hub-card extra-studio-tool" data-access-feature="studio">
        <div class="calc-head">
          <div><h3>Calculator</h3><p>Write a calculation and watch each step play out.</p></div>
          <div class="calc-head-actions"><button type="button" data-calc="new">New worksheet</button>
          <button type="button" data-calc="example">Try an example</button></div>
        </div>
        <div class="calc-workspace">
          <div class="calc-workpad">
            <div class="calc-open"><select id="calcSaved" aria-label="Saved worksheets">${selection(sheets)}</select>
            <button type="button" data-calc="forget"${selected ? '' : ' hidden'}>Delete saved worksheet</button></div>
            <label class="calc-label" for="calcSource">Worksheet</label>
            <textarea id="calcSource" class="hub-sensitive" spellcheck="false" autocapitalize="off" autocomplete="off"
              rows="6" maxlength="${engine.maxSize}" placeholder="4 × 3" aria-describedby="calcSyntaxHint">${esc(draft)}</textarea>
            <p class="calc-muted" id="calcSyntaxHint">One calculation per line. Use <code>name = value</code> or <code>ans</code> to reuse an answer.</p>
            <div class="calc-save"><input id="calcName" aria-label="Calculator name" placeholder="Worksheet name" maxlength="120" value="${esc(title)}">
            <button type="button" data-calc="keep">Save worksheet</button></div>
            <div class="calc-label">Results <small>Select a line to see it play out</small></div>
            <div id="calcResults" class="hub-sensitive">${results()}</div>
          </div>
          <section class="calc-theater" aria-label="Animation stage">
            <div class="calc-stage-head"><h4 id="calcStageHeading" tabindex="-1">Animation stage</h4><div id="calcSceneTheme">${sceneTheme()}</div></div>
            <div id="calcScene" class="hub-sensitive" aria-live="polite" aria-atomic="true">${sceneContent()}</div>
            <div class="calc-stage-footer">
              <div id="calcTransport" class="calc-transport">${sceneButtons()}</div>
              <div class="calc-preferences"><label><input type="checkbox" id="calcAutoplay"${preferences.autoplay ? ' checked' : ''}> Autoplay</label>
              <label><input type="checkbox" id="calcSound"${preferences.sound ? ' checked' : ''}> Sound</label></div>
            </div>
            <div id="calcInputTools">${inputTools()}</div>
          </section>
        </div>
        <div class="calc-library"><div><h4>Custom operations</h4><p>Save a formula with your own inputs and objects.</p></div>
          <div class="calc-library-actions" id="calcOperationTools">${operationTools()}</div></div>
        <details class="calc-help"><summary>Formula examples and functions</summary><ul>
          <li><code>(4 + 2) × 3</code>, <code>3/4</code>, <code>25% of 80</code>, <code>√25</code>, <code>2^3</code></li>
          <li><code>7h 45m - 1h 30m</code>, <code>120 km / 2 h to km/h</code>, <code>distance = 240 km</code></li>
          <li><code>solve(3 * x + 5 = 20, x)</code>, <code>if(hours &gt; 8 h, 1.5, 1)</code>, <code>sin(30 deg)</code></li>
          <li>Worksheets and operations are saved for this account in this browser.</li>
          <li>Functions include <code>min</code>, <code>max</code>, <code>sum</code>, <code>avg</code>, <code>round</code>, <code>floor</code>, <code>ceil</code>, <code>abs</code>, <code>sqrt</code>, <code>cbrt</code>, <code>pow</code>, <code>mod</code>, <code>sin</code>, <code>cos</code>, <code>tan</code>, <code>asin</code>, <code>acos</code>, <code>atan</code>, <code>ln</code>, <code>log</code> and <code>exp</code>.</li>
        </ul></details>
        <p id="calcStatus" class="calc-status" role="status">${esc(message)}</p>
      </section>`;
    }

    function status(text) {
      message = text;
      const node = panel()?.querySelector('#calcStatus');
      if (node) node.textContent = text;
    }

    function showStage() {
      if (!root.matchMedia?.('(max-width: 760px)').matches) return false;
      const heading = panel().querySelector('#calcStageHeading');
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start', behavior: 'instant' });
      return true;
    }

    function updateSheets(list) {
      const host = panel();
      if (!host) return;
      host.querySelector('#calcSource').value = draft;
      host.querySelector('#calcName').value = title;
      host.querySelector('#calcSaved').innerHTML = selection(list);
      host.querySelector('[data-calc="forget"]').hidden = !selected;
    }

    function permitted() {
      sync();
      return owner && a.active() && a.can('studio', 'run');
    }

    function confirmSwitch(list) {
      const previous = list.find(sheet => sheet.id === selected);
      if (!draft.trim() || (previous?.text === draft && previous.title === title)) return true;
      return root.WorkHubDialogs.confirm('The open worksheet has changes you haven’t saved.', {
        title: 'Discard unsaved calculations?',
        confirmLabel: 'Discard changes',
        accessAction: 'run',
      });
    }

    async function worksheet(kind, id) {
      const account = owner,
        list = saved();
      if (kind === 'keep') {
        const name = title.trim();
        if (!name || !draft.trim() || !rows.length)
          throw Error('Enter a worksheet name and at least one calculation.');
        const present = list.findIndex(sheet => sheet.id === selected);
        if (present < 0 && list.length >= 50)
          throw Error('You can keep up to 50 saved calculators.');
        const sheetId = list[present]?.id || root.crypto.randomUUID();
        const sheet = { id: sheetId, title: name, text: draft };
        if (present < 0) list.push(sheet);
        else list[present] = sheet;
        engine.validate(list);
        write('', list);
        selected = sheetId;
        title = name;
        updateSheets(list);
        status('Worksheet saved.');
        return;
      }
      if (kind === 'forget') {
        const target = selected;
        const accepted = await root.WorkHubDialogs.confirm(
          'The open worksheet will stay here. Its saved copy will be removed.',
          {
            title: 'Delete this saved worksheet?',
            confirmLabel: 'Delete saved worksheet',
            danger: true,
            accessAction: 'run',
          }
        );
        if (!accepted || !permitted() || owner !== account || selected !== target) return;
        const remaining = saved().filter(sheet => sheet.id !== target);
        write('', remaining);
        selected = '';
        updateSheets(remaining);
        status('Saved worksheet deleted.');
        return;
      }
      if (kind === 'open' && id === selected) return;
      const host = panel();
      if (kind === 'open') host.querySelector('#calcSaved').value = selected;
      if (!(await confirmSwitch(list)) || !permitted() || owner !== account || panel() !== host)
        return;
      const latest = saved();
      const wanted = kind === 'open' ? latest.find(sheet => sheet.id === id) : null;
      if (kind === 'open' && id && !wanted)
        throw Error('This saved worksheet is no longer available.');
      selected = wanted?.id || '';
      title = wanted?.title || (kind === 'example' ? 'Example worksheet' : '');
      draft = wanted?.text || (kind === 'example' ? sample : '');
      updateSheets(latest);
      evaluate(1, kind === 'example');
      status('');
      if (kind !== 'example' || !showStage()) host.querySelector('#calcSource').focus();
    }

    function editorValues() {
      return [...editor.querySelectorAll('.calc-parameter')].map(input => ({
        name: input.querySelector('[name="paramName"]').value.trim(),
        label: input.querySelector('[name="paramLabel"]').value.trim(),
        example: input.querySelector('[name="paramExample"]').value.trim(),
      }));
    }

    function parameterRows(parameters) {
      editor.querySelector('#calcParameters').innerHTML = parameters
        .map(
          (param, i) =>
            '<div class="calc-parameter"><label>Input name<input name="paramName" maxlength="30" required value="' +
            esc(param.name) +
            '"></label><label>Display label<input name="paramLabel" maxlength="40" value="' +
            esc(param.label) +
            '"></label><label>Example<input name="paramExample" maxlength="80" value="' +
            esc(param.example ?? '1') +
            '"></label><button type="button" data-calc-editor="remove" data-index="' +
            i +
            '" aria-label="Remove input ' +
            (i + 1) +
            '"' +
            (parameters.length > 1 ? '' : ' disabled') +
            '>×</button></div>'
        )
        .join('');
      editor.querySelector('[data-calc-editor="add"]').disabled = parameters.length >= 8;
    }

    function closeEditor() {
      if (!editor) return;
      const dialog = editor;
      editor = null;
      editorName = '';
      dialog.close();
      dialog.remove();
    }

    function openEditor(definition) {
      if (editor) return;
      const preset =
        definition ||
        (operations.has(defaultOperation.name)
          ? {
              name: '',
              parameters: [{ name: 'amount', label: 'Amount', example: '4' }],
              formula: 'amount * 2',
              theme: preferences.theme,
            }
          : defaultOperation);
      editorName = definition?.name || '';
      const dialog = document.createElement('dialog');
      dialog.id = 'calcOperationDialog';
      dialog.setAttribute('aria-labelledby', 'calcOperationTitle');
      dialog.innerHTML = `<form id="calcEditorForm" class="hub-sensitive">
        <div class="calc-editor-head"><h3 id="calcOperationTitle">${definition ? 'Edit operation' : 'Create an operation'}</h3>
        <button type="button" data-calc-editor="close" aria-label="Close">×</button></div>
        <div class="calc-editor-main"><label>Operation name<input id="calcOpName" value="${esc(preset.name)}" maxlength="30" required ${definition ? 'readonly' : ''}></label>
        <label>Objects<select id="calcOpTheme">${options(preset.theme)}</select></label></div>
        <fieldset><legend>Inputs</legend><div id="calcParameters"></div>
        <button type="button" data-calc-editor="add">+ Add input</button></fieldset>
        <label>Formula<textarea id="calcOpFormula" rows="2" maxlength="1000" spellcheck="false" required>${esc(preset.formula)}</textarea></label>
        <p id="calcEditorStatus" class="calc-status" role="status"></p>
        <div id="calcPreview"></div>
        <div class="calc-editor-actions">
          ${definition ? '<button type="button" data-calc-editor="delete">Delete operation</button>' : ''}
          <button type="button" data-calc-editor="preview">Preview</button><button type="submit">Save operation</button>
        </div></form>`;
      editor = dialog;
      document.body.append(dialog);
      parameterRows(preset.parameters);
      dialog.addEventListener('close', () => {
        if (editor === dialog) closeEditor();
      });
      dialog.showModal();
    }

    function callExample(definition) {
      const args = definition.parameters.map(input => {
        const value = input.example || '1';
        if (!/^[^()\n\r,#]+$/.test(value))
          throw Error('Enter a value, such as 3, 25%, or 5 km, in each example.');
        const checked = engine.calculate(value, { operations })[0];
        if (!checked || checked.error || checked.name)
          throw Error('Check the example for ' + (input.label || input.name) + '.');
        return value;
      });
      return definition.name + '(' + args.join(', ') + ')';
    }

    function commitOperations(next, name, compiled = engine.compileOperations(next)) {
      write('.operations', next);
      definitions = next;
      operations = compiled;
      operationName = name;
      panel().querySelector('#calcOperationTools').innerHTML = operationTools();
      evaluate(line);
    }

    function editorAction(kind, index) {
      const feedback = editor.querySelector('#calcEditorStatus');
      const preview = editor.querySelector('#calcPreview');
      feedback.textContent = '';
      if (kind === 'close') return closeEditor();
      if (kind === 'add' || kind === 'remove') {
        const entries = editorValues();
        if (kind === 'add' && entries.length < 8)
          entries.push({ name: '', label: '', example: '1' });
        if (kind === 'remove' && entries.length > 1) entries.splice(index, 1);
        return parameterRows(entries);
      }
      if (kind === 'delete') {
        if (feedback.dataset.confirm !== 'delete') {
          feedback.dataset.confirm = 'delete';
          feedback.textContent =
            'Click Delete operation again to remove it. Existing worksheets may use this operation.';
          return;
        }
        const remaining = definitions.filter(definition => definition.name !== editorName);
        commitOperations(remaining, remaining[0]?.name || '');
        closeEditor();
        status('Operation deleted.');
        return;
      }
      delete feedback.dataset.confirm;
      const definition = {
        name: editor.querySelector('#calcOpName').value.trim(),
        parameters: editorValues(),
        formula: editor.querySelector('#calcOpFormula').value.trim(),
        theme: editor.querySelector('#calcOpTheme').value,
      };
      const next = definitions.slice();
      const editIndex = next.findIndex(item => item.name === editorName);
      if (editIndex < 0) next.push(definition);
      else next[editIndex] = definition;
      const compiled = engine.compileOperations(next);
      const example = callExample(definition);
      if (kind === 'preview') {
        const result = engine.calculate(example, { operations: compiled, traceLine: 1 })[0];
        if (result.error) throw Error(result.error);
        const steps = result.trace
          .map(
            (step, i) =>
              '<li>' +
              (i + 1) +
              '. ' +
              esc(step.kind === 'operation' ? definition.name : step.kind) +
              ' → <strong>' +
              esc(step.output.text) +
              '</strong></li>'
          )
          .join('');
        preview.innerHTML =
          '<p><code>' +
          esc(example) +
          '</code> = <strong>' +
          esc(result.result) +
          '</strong></p><ol>' +
          steps +
          '</ol>';
        return;
      }
      commitOperations(next, definition.name, compiled);
      closeEditor();
      status('Operation saved. Select Insert to use it in a worksheet.');
      panel().querySelector('[data-calc="insert"]').focus();
    }

    async function action(kind, button) {
      if (!permitted()) return;
      if (['keep', 'new', 'forget', 'example'].includes(kind)) return worksheet(kind);
      if (kind === 'new-op' || kind === 'edit-op')
        return openEditor(kind === 'edit-op' ? operations.get(operationName) : null);
      if (kind === 'insert') {
        const operation = operations.get(operationName);
        if (!operation) return;
        const next = (draft.trim() ? draft.trimEnd() + '\n' : '') + callExample(operation);
        engine.calculate(next, { operations });
        draft = next;
        const source = panel().querySelector('#calcSource');
        source.value = draft;
        evaluate(draft.split('\n').length, true);
        if (!showStage()) source.focus();
        source.setSelectionRange(draft.length, draft.length);
        return;
      }
      if (kind === 'result') {
        evaluate(Number(button.dataset.line), true);
        if (!showStage())
          panel()
            .querySelector('[aria-pressed="true"][data-calc="result"]')
            ?.focus({ preventScroll: true });
        return;
      }
      if (kind === 'pause' || kind === 'resume') {
        const scene = panel().querySelector('.calc-scene');
        const pause = kind === 'pause';
        root.clearTimeout(timer);
        playback = pause ? 'paused' : 'playing';
        scene.toggleAttribute('data-paused', pause);
        paintTransport();
        if (!pause && stepFinished) afterStep();
        return;
      }
      stop();
      if (kind === 'replay') {
        enableSound();
        frame = mix = 0;
        return play();
      }
      if (kind === 'next' || kind === 'back') {
        const change = kind === 'next' ? 1 : -1;
        frame = Math.max(0, Math.min(frame + change, row.trace.length - 1));
        mix = 0;
        chime();
      }
      if (kind === 'move-right' || kind === 'move-left') {
        const [left, right] = row.trace[frame].inputs;
        mix = Math.min(right.value, Math.max(-left.value, mix + (kind === 'move-right' ? -1 : 1)));
      }
      paintStage('playing');
      const next = panel().querySelector('[data-calc="' + kind + '"]:not(:disabled)');
      if (next?.matches('button')) next.focus();
      else panel().querySelector('#calcTransport button:not(:disabled)')?.focus();
    }

    document.addEventListener('click', event => {
      const button = event.target.closest?.('#workhubCalculator [data-calc]');
      if (button) void action(button.dataset.calc, button).catch(error => status(error.message));
      const command = event.target.closest?.('#calcOperationDialog [data-calc-editor]');
      if (command && permitted() && editor) {
        try {
          editorAction(command.dataset.calcEditor, Number(command.dataset.index));
        } catch (error) {
          editor.querySelector('#calcEditorStatus').textContent = error.message;
        }
      }
    });
    document.addEventListener('submit', event => {
      if (!['calcEditorForm', 'calcDirectInputs'].includes(event.target.id)) return;
      event.preventDefault();
      if (!permitted()) return;
      if (event.target.id === 'calcEditorForm' && editor) {
        try {
          editorAction('save');
        } catch (error) {
          editor.querySelector('#calcEditorStatus').textContent = error.message;
        }
      } else {
        const inputs = selectionInputs();
        if (!inputs) return;
        const source = panel().querySelector('#calcSource');
        const lines = draft.split('\n');
        const value = inputs.build(
          [...event.target.querySelectorAll('input')].map(input => input.value)
        );
        const commentIndex = lines[line - 1].indexOf('#');
        const comment = commentIndex >= 0 ? ' ' + lines[line - 1].slice(commentIndex) : '';
        lines[line - 1] = (row.name ? row.name + ' = ' : '') + value + comment;
        const next = lines.join('\n');
        if (next.length > engine.maxSize)
          return status('Keep the worksheet within 12,000 characters.');
        draft = source.value = next;
        evaluate(line, true);
        panel().querySelector('#calcDirectInputs button')?.focus();
      }
    });
    document.addEventListener('change', event => {
      const input = event.target;
      if (!input.closest?.('#workhubCalculator') || !permitted()) return;
      if (input.id === 'calcSaved')
        void worksheet('open', input.value).catch(error => status(error.message));
      if (input.id === 'calcOperation') operationName = input.value;
      if (['calcTheme', 'calcSound', 'calcAutoplay'].includes(input.id)) {
        if (input.id === 'calcTheme') preferences.theme = input.value;
        if (input.id === 'calcAutoplay') preferences.autoplay = input.checked;
        if (input.id === 'calcSound') {
          preferences.sound = input.checked;
          if (input.checked) {
            enableSound();
            chime();
          }
        }
        if (input.id === 'calcTheme' || (input.id === 'calcAutoplay' && !preferences.autoplay)) {
          stop();
          paintStage(input.id === 'calcTheme' ? 'playing' : 'static');
        }
        try {
          write('.scene', preferences);
        } catch {
          status('Scene settings could not be saved on this device.');
        }
      }
    });
    document.addEventListener('input', event => {
      if (!['calcSource', 'calcName'].includes(event.target.id) || !permitted()) return;
      if (event.target.id === 'calcName') title = event.target.value;
      else {
        draft = event.target.value;
        evaluate(draft.slice(0, event.target.selectionStart).split('\n').length, true);
      }
      if (message) status('');
    });
    document.addEventListener('dragstart', event => {
      const group = event.target.closest?.('#workhubCalculator .calc-mixer button:not(:disabled)');
      if (!group || !permitted()) return;
      dragGroup = group.dataset.calc;
      event.dataTransfer.setData('text/plain', dragGroup);
      event.dataTransfer.effectAllowed = 'move';
    });
    document.addEventListener('dragover', event => {
      if (dragGroup && event.target.closest?.('#workhubCalculator .calc-mixer button'))
        event.preventDefault();
    });
    document.addEventListener('drop', event => {
      const target = event.target.closest?.('#workhubCalculator .calc-mixer button');
      if (!target || !dragGroup || !permitted()) return;
      event.preventDefault();
      if (target.dataset.calc !== dragGroup)
        void action(dragGroup).catch(error => status(error.message));
      dragGroup = '';
    });
    document.addEventListener('dragend', () => {
      dragGroup = '';
    });
    document.addEventListener('animationend', event => {
      if (
        playback === 'idle' ||
        event.animationName !== 'calc-pop' ||
        !event.target.matches('#calcScene > .calc-scene > .calc-scene-answer')
      )
        return;
      stepFinished = true;
      if (playback === 'playing') afterStep();
    });
    reduceMotion?.addEventListener?.('change', () => {
      if (panel() && reduceMotion.matches) {
        stop();
        paintStage();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && panel() && a.active()) {
        stop();
        paintStage();
      }
    });
    return { render, sync };
  }

  root.WorkHubCalculator = { install };
})(window);
