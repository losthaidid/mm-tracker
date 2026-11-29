/** General-purpose worksheet, with private calculator definitions on this device. */
(function (root) {
  'use strict';
  const engine = root.WorkHubCalculatorEngine;
  const esc = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const sample =
    '# One formula per line. Names can be reused below.\n(125 + 48) * 15%\n7h 45m - 1h 30m\ndistance = 240 km\nrate = RM 0.60/km to RM/km\ndistance * rate\nsolve(x * (1 + 20%) = 180, x)';

  function install(a) {
    let owner = '',
      selected = '',
      draft = '',
      title = '',
      message = '';
    const key = () => 'workhub.calculator.v1:' + encodeURIComponent(owner);
    const panel = () => document.getElementById('workhubCalculator');

    function sync() {
      const account = a.owner();
      if (owner === account) return;
      owner = account;
      selected = draft = title = message = '';
    }
    function saved() {
      const rows = JSON.parse(root.localStorage.getItem(key()) || '[]');
      engine.validate(rows);
      return rows;
    }
    function selection(rows) {
      return (
        '<option value="">Open a saved calculator</option>' +
        rows
          .map(
            row =>
              '<option value="' +
              esc(row.id) +
              '"' +
              (row.id === selected ? ' selected' : '') +
              '>' +
              esc(row.title) +
              '</option>'
          )
          .join('')
      );
    }
    function results() {
      try {
        const rows = engine.calculate(draft);
        if (!rows.length) return '<p class="hub-meta">Results appear as you type.</p>';
        return (
          '<ol class="calc-results">' +
          rows
            .map(
              row =>
                '<li class="' +
                (row.error ? 'calc-error' : '') +
                '"><span class="calc-line">Line ' +
                row.line +
                '</span><div><span class="calc-expression">' +
                esc(row.name ? row.name + ' = ' + row.expression : row.expression) +
                '</span><strong>' +
                esc(row.error || row.result) +
                '</strong></div></li>'
            )
            .join('') +
          '</ol>'
        );
      } catch (error) {
        return '<p class="calc-error">' + esc(error.message) + '</p>';
      }
    }
    function render() {
      sync();
      let choices = [];
      try {
        if (owner) choices = saved();
      } catch {
        message = 'Saved calculators could not be read on this device.';
      }
      return `<section id="workhubCalculator" class="hub-card extra-studio-tool" data-access-feature="studio">
        <header class="extra-tool-head"><h3>Calculator</h3><div class="actions"><button type="button" data-calc="new">New worksheet</button><button type="button" data-calc="example">Try an example</button></div></header>
        <div class="extra-tool-toolbar"><label for="calcSaved">Saved calculators</label><select id="calcSaved">${selection(choices)}</select>
        <button type="button" data-calc="forget"${selected ? '' : ' hidden'}>Delete saved calculator</button></div>
        <div class="calc-workspace"><div><label for="calcSource">Calculations</label><textarea id="calcSource" class="hub-sensitive" spellcheck="false" autocapitalize="off" autocomplete="off" rows="11" maxlength="${engine.maxSize}" placeholder="2 + 2" aria-describedby="calcSyntaxHint">${esc(draft)}</textarea>
        <p class="hub-meta" id="calcSyntaxHint">Use one expression per line. Write <code>name = value</code> to reuse a result, or use <code>ans</code> for the previous answer.</p></div>
        <section class="calc-output hub-sensitive" aria-labelledby="calcResultsHeading"><h4 id="calcResultsHeading">Results</h4><div id="calcResults" aria-live="polite">${results()}</div></section></div>
        <div class="extra-tool-toolbar"><label for="calcName">Calculator name</label><input id="calcName" maxlength="120" value="${esc(title)}"><button type="button" class="primary" data-calc="keep">Save calculator</button></div>
        <p class="hub-meta">Saved calculators are private to this account on this device.</p>
        <p id="calcStatus" class="extra-tool-status" role="status">${esc(message)}</p>
        <details><summary>Formula examples and functions</summary><ul class="calc-help">
          <li>Maths and percentages <code>(125 + 48) * 15%</code></li>
          <li>Durations and unit conversion <code>7h 45m - 1h 30m</code>, <code>2 h - 45 min</code>, or <code>120 km / 2 h to km/h</code></li>
          <li>Named values <code>distance = 240 km</code>, then <code>distance * (RM 0.60/km)</code></li>
          <li>Linear equations <code>solve(x * (1 + 20%) = 180, x)</code></li>
          <li>Use <code>min</code>, <code>max</code>, <code>sum</code>, <code>avg</code>, <code>round</code>, <code>floor</code>, <code>ceil</code>, <code>abs</code>, <code>sqrt</code>, <code>cbrt</code>, <code>pow</code>, <code>mod</code>, <code>sin</code>, <code>cos</code>, <code>tan</code>, <code>asin</code>, <code>acos</code>, <code>atan</code>, <code>ln</code>, <code>log</code>, <code>exp</code> and <code>if</code>.</li>
          <li><code>if(hours &gt; 8 h, 1.5, 1)</code> uses a 1.5 multiplier above eight hours. Angles use radians unless you enter a unit, such as <code>sin(30 deg)</code>.</li>
        </ul></details>
      </section>`;
    }
    function status(text) {
      message = text;
      const node = panel()?.querySelector('#calcStatus');
      if (node) node.textContent = text;
    }
    function update(rows) {
      const host = panel();
      if (!host) return;
      host.querySelector('#calcSource').value = draft;
      host.querySelector('#calcName').value = title;
      host.querySelector('#calcSaved').innerHTML = selection(rows);
      host.querySelector('[data-calc="forget"]').hidden = !selected;
      host.querySelector('#calcResults').innerHTML = results();
    }
    function permitted() {
      sync();
      return owner && a.active() && a.can('studio', 'run');
    }
    function confirmSwitch(rows) {
      const previous = rows.find(r => r.id === selected);
      if (!draft.trim() || (previous?.text === draft && previous.title === title)) return true;
      return root.WorkHubDialogs.confirm('The open worksheet has changes you haven’t saved.', {
        title: 'Discard unsaved calculations?',
        confirmLabel: 'Discard changes',
        accessAction: 'run',
      });
    }
    async function action(kind, id) {
      if (!permitted()) return;
      const account = owner;
      const rows = saved();
      if (kind === 'keep') {
        const name = title.trim();
        if (!name || !draft.trim())
          throw Error('Enter a calculator name and at least one calculation.');
        if (!engine.calculate(draft).length) throw Error('Enter at least one calculation.');
        const present = rows.findIndex(row => row.id === selected);
        if (present < 0 && rows.length >= 50)
          throw Error('You can keep up to 50 saved calculators.');
        const id = rows[present]?.id || root.crypto.randomUUID();
        const row = { id, title: name, text: draft };
        if (present < 0) rows.push(row);
        else rows[present] = row;
        engine.validate(rows);
        root.localStorage.setItem(key(), JSON.stringify(rows));
        selected = id;
        title = name;
        update(rows);
        status('Calculator saved.');
        return;
      }
      if (kind === 'forget') {
        const target = selected;
        const accepted = await root.WorkHubDialogs.confirm(
          'The open worksheet will stay here. Its saved copy will be removed.',
          {
            title: 'Delete this saved calculator?',
            confirmLabel: 'Delete saved calculator',
            danger: true,
            accessAction: 'run',
          }
        );
        if (!accepted || !permitted() || owner !== account || selected !== target) return;
        const remaining = saved().filter(row => row.id !== target);
        root.localStorage.setItem(key(), JSON.stringify(remaining));
        selected = '';
        update(remaining);
        status('Saved calculator deleted.');
        return;
      }
      if (kind === 'open' && id === selected) return;
      const source = panel();
      if (kind === 'open') source.querySelector('#calcSaved').value = selected;
      if (!(await confirmSwitch(rows)) || !permitted() || owner !== account || panel() !== source)
        return;
      const latest = saved();
      const wanted = kind === 'open' ? latest.find(row => row.id === id) : null;
      if (kind === 'open' && id && !wanted)
        throw Error('This saved calculator is no longer available.');
      selected = wanted?.id || '';
      title = wanted?.title || (kind === 'example' ? 'Example worksheet' : '');
      draft = wanted?.text || (kind === 'example' ? sample : '');
      update(latest);
      status('');
      source.querySelector('#calcSource').focus();
    }
    document.addEventListener('click', event => {
      const button = event.target.closest?.('#workhubCalculator [data-calc]');
      if (button) void action(button.dataset.calc).catch(error => status(error.message));
    });
    document.addEventListener('change', event => {
      if (event.target.id === 'calcSaved')
        void action('open', event.target.value).catch(error => status(error.message));
    });
    document.addEventListener('input', event => {
      if (!['calcSource', 'calcName'].includes(event.target.id) || !permitted()) return;
      if (event.target.id === 'calcName') title = event.target.value;
      else {
        draft = event.target.value;
        panel().querySelector('#calcResults').innerHTML = results();
      }
      if (message) status('');
    });
    return { render, sync };
  }
  root.WorkHubCalculator = { install };
})(window);
