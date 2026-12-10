/** Project-owned Go-Live issue register with reviewed imports and local exports. */
(function (root) {
  'use strict';
  const E = root.WorkHubGoLiveIssuesEngine,
    F = root.WorkHubGoLiveIssuesFiles,
    XF = root.WorkHubValidatorFiles;
  const esc = x =>
    String(x ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const copy = x => JSON.parse(JSON.stringify(x));
  const uid = () =>
    root.crypto?.randomUUID?.() ||
    'issue-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  const btn = (action, label, attrs = '', cls = '') =>
    `<button type="button" class="gli-button ${cls}" data-gli="${action}" ${attrs}>${label}</button>`;
  const option = (value, label, selected) =>
    `<option value="${esc(value)}"${String(value) === String(selected) ? ' selected' : ''}>${esc(label)}</option>`;
  const issueLabels = new Map([
    ...E.FIELDS,
    ['dueDate', 'Due date'],
    ['extras', 'Additional details'],
    ['subItems', 'Sub-items'],
  ]);
  const tableFields = [
    'reference',
    'title',
    'status',
    'priority',
    'owner',
    'reported',
    'dueDate',
    'description',
    'resolution',
    'extras',
    'subItems',
  ];
  const icons = {
    edit: 'M12 20h9M16 4a2.8 2.8 0 0 1 4 4L9 19l-5 1 1-5Z',
    delete: 'M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7',
    task: 'M9 5h6m-7-2h8v4H8zm-2 2H5v16h14V5h-1m-9 9 2 2 4-5',
    link: 'm10 13 4-4m-6 8-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 6a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1',
    filter: 'M3 5h18l-7 8v5l-4 2v-7Z',
  };
  const icon = name =>
    `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
  const iconLabel = (name, label) =>
    `${icon(name)}<span class="gli-action-label" aria-hidden="true">${esc(label)}</span>`;
  const displayKey = account => 'workhub.golive-issues.display:' + account;
  function install(a) {
    let owner = '',
      pid = '',
      editor = null,
      original = '',
      importing = false,
      paste = '',
      pasteMode = 'auto',
      book = null,
      sheetIndex = 0,
      headerRow = 1,
      mapping = null,
      sourceName = '',
      busy = false,
      controller = null,
      query = '',
      category = 'all',
      display = 'cards',
      page = 0,
      notice = '',
      problem = false,
      serial = 0;
    const columnFilters = new Map();
    const rememberFilters = root.WorkHubFilterMemory?.track(
      'go-live-issues',
      () => ({
        query,
        category,
        columns: [...columnFilters].map(([key, values]) => [key, [...values]]),
      }),
      saved => {
        query = saved.query;
        category = saved.category;
        columnFilters.clear();
        for (const pair of saved.columns) {
          if (Array.isArray(pair) && tableFields.includes(pair[0]) && Array.isArray(pair[1]))
            columnFilters.set(pair[0], new Set(pair[1].filter(value => typeof value === 'string')));
        }
      }
    );
    const $ = id => document.getElementById(id),
      state = () => a.state(),
      project = () => state().projects.find(p => p.id === pid),
      records = () => project()?.goLiveIssues || [],
      can = action => !root.WorkHubCurrentAccess || root.WorkHubCurrentAccess.can('specs', action);
    function guard(action = 'edit', expectedOwner = owner, expectedProject = pid) {
      if (
        !a.ready() ||
        !expectedOwner ||
        a.owner() !== expectedOwner ||
        state().activeProjectId !== expectedProject ||
        !state().projects.some(p => p.id === expectedProject)
      )
        throw Error('Reopen Go-Live issues after signing in or switching projects.');
      if (!can(action)) throw Error('Your account cannot ' + action + ' this project.');
      if (document.body.classList.contains('hub-private'))
        throw Error('Turn off screen privacy before editing or exporting issues.');
    }
    function reset() {
      serial++;
      controller?.abort();
      controller = null;
      busy = false;
      editor = null;
      original = '';
      importing = false;
      paste = '';
      pasteMode = 'auto';
      book = null;
      sheetIndex = 0;
      headerRow = 1;
      mapping = null;
      sourceName = '';
      query = '';
      category = 'all';
      page = 0;
      columnFilters.clear();
      notice = '';
      problem = false;
    }
    function sync() {
      const account = a.ready() ? a.owner() || '' : '',
        nextProject = state().activeProjectId || '';
      if (owner !== account) {
        display = 'cards';
        try {
          if (account && root.localStorage.getItem(displayKey(account)) === 'table')
            display = 'table';
        } catch {}
      }
      if (owner !== account || pid !== nextProject) {
        reset();
        owner = account;
        pid = nextProject;
      }
      rememberFilters?.(owner, pid);
    }
    function refresh() {
      const el = $('gliWorkspace');
      if (!el) return;
      const focus = document.activeElement,
        id = focus?.id,
        start = focus?.selectionStart,
        end = focus?.selectionEnd,
        horizontal = $('gliIssueTableScroll')?.scrollLeft || 0;
      el.outerHTML = render(pid);
      const tableScroll = $('gliIssueTableScroll');
      if (tableScroll) tableScroll.scrollLeft = horizontal;
      if (id && $(id)) {
        $(id).focus({ preventScroll: true });
        if (typeof start === 'number') $(id).setSelectionRange?.(start, end);
      }
    }
    function fail(error) {
      if (error?.name === 'AbortError') return;
      notice = error?.message || 'The issue operation could not be completed.';
      problem = true;
      refresh();
    }
    function say(message) {
      notice = message;
      problem = false;
    }
    function filterValue(issue, key) {
      if (key === 'extras') return issue.extras.length ? 'Has additional details' : '';
      if (key === 'subItems') return issueSubItems(issue).length ? 'Has sub-items' : '';
      return String(issue[key] ?? '');
    }
    function visible() {
      const term = query.trim().toLowerCase();
      const filters = [...columnFilters];
      return records().filter(
        issue =>
          (category === 'all' || E.category(issue.status) === category) &&
          (!term ||
            E.FIELDS.some(([key]) =>
              String(issue[key] || '')
                .toLowerCase()
                .includes(term)
            ) ||
            issue.extras.some(x => (x.header + ' ' + x.value).toLowerCase().includes(term))) &&
          filters.every(([key, allowed]) => allowed.has(filterValue(issue, key)))
      );
    }
    function card(projectId) {
      const p = state().projects.find(x => x.id === projectId),
        m = E.metrics(p?.goLiveIssues || []);
      return `<button type="button" class="gli-overview-card" data-action="project-view" data-view="go-live-issues"><span class="gli-overview-icon" aria-hidden="true">↗</span><span><small>PROJECT INTELLIGENCE</small><strong>Go-Live issue register</strong><span>${m.total} issues · ${m.open + m.progress} open / in progress</span></span><b aria-hidden="true">→</b></button>`;
    }
    function field(name, label, value, multiline = false) {
      const more =
        name === 'status'
          ? ' list="gliStatusOptions"'
          : name === 'priority'
            ? ' list="gliPriorityOptions"'
            : '';
      return `<label class="gli-field${multiline ? ' gli-wide' : ''}"><span>${esc(label)}${name === 'title' ? ' *' : ''}</span>${multiline ? `<textarea id="gliEdit-${name}" data-gli-field="${name}" rows="3" maxlength="${name === 'title' ? 500 : 32000}">${esc(value)}</textarea>` : `<input id="gliEdit-${name}" data-gli-field="${name}" value="${esc(value)}" maxlength="${name === 'title' ? 500 : 32000}"${more}${name === 'title' ? ' required' : ''}>`}</label>`;
    }
    function subItemEditor() {
      return `<section class="gli-wide gli-subitem-editor"><h4>Sub-items</h4>${editor.subItems
        .map(
          (sub, index) => `
        <div class="gli-subitem-row" data-gli-sub-index="${index}"><div class="gli-form-grid">
          <label class="gli-field gli-wide"><span>Title *</span><input data-gli-sub="title" maxlength="500" value="${esc(sub.title)}" required></label>
          <label class="gli-field"><span>Status</span><select data-gli-sub="status">${E.SUB_STATUSES.map(v => option(v, v, sub.status)).join('')}</select></label>
          <label class="gli-field"><span>Task type</span><select data-gli-sub="taskType">${option('', 'Use main task type', sub.taskType || '')}${E.SUB_TYPES.map(v => option(v, v, sub.taskType)).join('')}</select></label>
        </div><details><summary>Owner, due date and notes</summary><div class="gli-form-grid">
          <label class="gli-field"><span>Owner</span><input data-gli-sub="owner" maxlength="200" value="${esc(sub.owner)}"></label>
          <label class="gli-field"><span>Due date</span><input type="date" data-gli-sub="dueDate" value="${esc(sub.dueDate)}"></label>
          <label class="gli-field gli-wide"><span>Remarks</span><textarea data-gli-sub="remarks" maxlength="32767">${esc(sub.remarks)}</textarea></label>
          <label class="gli-field gli-wide"><span>Feedback</span><textarea data-gli-sub="feedback" maxlength="32767">${esc(sub.feedback)}</textarea></label>
        </div></details>${btn('remove-sub-item', 'Remove sub-item', `data-index="${index}"`, 'gli-quiet gli-danger')}</div>`
        )
        .join('')}
        ${btn('add-sub-item', '＋ Add sub-item', '', 'gli-secondary')}</section>`;
    }
    function issueSubItems(issue) {
      const task = root.WorkHubTaskProjectItems?.taskForIssue(state(), pid, issue.id);
      return (
        root.WorkHubTaskProjectItems?.sharedChildren(issue, task) || copy(issue.subItems || [])
      );
    }
    function subItemList(issue) {
      const rows = issueSubItems(issue);
      if (!rows.length) return '';
      const done = rows.filter(sub => sub.status === 'Completed').length;
      return `<details class="gli-extra gli-subitems"><summary>Sub-items · ${done}/${rows.length} complete</summary>${rows
        .map(
          sub =>
            `<div><strong>${esc(sub.title)}</strong><p>${esc(sub.status)}${sub.taskType ? ' · ' + esc(sub.taskType) : ''}</p>${sub.remarks ? `<p>${esc(sub.remarks)}</p>` : ''}</div>`
        )
        .join('')}</details>`;
    }
    function editorView() {
      if (!editor) return '';
      return `<section class="gli-panel gli-editor"><div class="gli-panel-head"><div><span class="gli-eyebrow">ISSUE DETAILS</span><h3>${original ? 'Edit issue' : 'Add an issue'}</h3><p>Capture the issue and update it as work progresses.</p></div>${btn('cancel-editor', 'Close', '', 'gli-quiet')}</div><form id="gliIssueForm"><div class="gli-form-grid">${E.FIELDS.map(([key, label]) => field(key, label, editor[key], ['title', 'description', 'resolution'].includes(key))).join('')}<label class="gli-field"><span>Due date</span><input id="gliEdit-dueDate" type="date" data-gli-field="dueDate" value="${esc(editor.dueDate)}"></label>${editor.extras.map((x, i) => `<label class="gli-field gli-wide"><span>${esc(x.header)} · imported column</span><textarea id="gliExtra-${i}" data-gli-extra="${i}" rows="2" maxlength="32000">${esc(x.value)}</textarea></label>`).join('')}</div>${subItemEditor()}<datalist id="gliStatusOptions"><option>Open</option><option>In progress</option><option>Resolved</option><option>Closed</option><option>On hold</option></datalist><datalist id="gliPriorityOptions"><option>Low</option><option>Medium</option><option>High</option><option>Critical</option></datalist><div class="gli-actions"><button type="submit" class="gli-button gli-primary">Save issue</button>${btn('cancel-editor', 'Cancel', '', 'gli-quiet')}</div></form></section>`;
    }
    function currentSheet() {
      return book?.sheets[sheetIndex];
    }
    function prepareSheet(index, row = 1) {
      const sheet = book?.sheets[index],
        cols = E.columns(sheet, row);
      sheetIndex = index;
      headerRow = row;
      mapping = E.suggest(cols);
    }
    function importView() {
      if (!importing) return '';
      let preview = '';
      if (book && currentSheet()) {
        const sheet = currentSheet(),
          cols = E.columns(sheet, headerRow),
          count = sheet.rows
            .slice(headerRow)
            .filter(r => r?.some(x => String(x ?? '').trim())).length;
        const columnOptions = selected =>
          option(-1, 'Not mapped', selected) +
          cols.map(c => option(c.index, c.letter + ' · ' + c.label, selected)).join('');
        preview = `<div class="gli-review"><div class="gli-panel-head"><div><span class="gli-eyebrow">REVIEW BEFORE IMPORT</span><h4>${esc(sourceName)}</h4><p>Map Issue ID / reference to update matching issues. New issues need an Issue / summary. For updates, blank and unmapped fields keep their existing values.</p></div><strong>${count.toLocaleString()} issue rows</strong></div><div class="gli-form-grid"><label class="gli-field"><span>Worksheet</span><select id="gliSheet">${book.sheets.map((s, i) => option(i, s.name + (s.state && s.state !== 'visible' ? ' · hidden' : ''), sheetIndex)).join('')}</select></label><label class="gli-field"><span>Header row</span><input id="gliHeaderRow" type="number" min="1" max="${sheet.rows.length}" value="${headerRow}"></label>${E.FIELDS.map(([key, label]) => `<label class="gli-field"><span>${esc(label)}</span><select data-gli-map="${key}">${columnOptions(mapping[key])}</select></label>`).join('')}</div><div class="gli-preview-table"><table><thead><tr>${cols
          .slice(0, 6)
          .map(c => `<th>${esc(c.label)}</th>`)
          .join('')}</tr></thead><tbody>${sheet.rows
          .slice(headerRow, headerRow + 3)
          .map(
            row =>
              `<tr>${cols
                .slice(0, 6)
                .map(c => `<td>${esc(row?.[c.index] ?? '')}</td>`)
                .join('')}</tr>`
          )
          .join(
            ''
          )}</tbody></table></div><p class="gli-hint">Preview shows the first ${Math.min(6, cols.length)} columns and 3 rows; all columns will be kept. Empty rows are skipped.</p><div class="gli-actions">${btn('commit-import', 'Save imported issues', busy || !can('edit') ? 'disabled' : '', 'gli-primary')}${btn('discard-source', 'Discard preview', '', 'gli-quiet')}</div></div>`;
      }
      return `<section class="gli-panel gli-import"><div class="gli-panel-head"><div><span class="gli-eyebrow">BRING YOUR ISSUES TOGETHER</span><h3>Import issues</h3><p>Upload an Excel or text file, or paste a list or table.</p></div>${btn('cancel-import', 'Close', '', 'gli-quiet')}</div><div class="gli-import-grid"><div class="gli-import-upload"><span class="gli-upload-symbol" aria-hidden="true">↥</span><strong>Upload a file</strong><p>Excel (.xlsx / .xls), text (.txt), CSV or TSV.</p>${btn('browse', busy ? 'Reading…' : 'Choose file', busy ? 'disabled' : '', 'gli-primary')}<input id="gliFile" type="file" accept=".xlsx,.xls,.txt,.csv,.tsv" hidden></div><div><label class="gli-field"><span>Paste a list or table</span><textarea id="gliPaste" rows="6" placeholder="One issue per line, or paste rows copied from Excel…">${esc(paste)}</textarea></label><label class="gli-field"><span>Paste format</span><select id="gliPasteMode">${option('auto', 'Automatic: tabular paste or one issue per line', pasteMode)}${option('list', 'One issue per line', pasteMode)}${option('table', 'Table with headers (tab or CSV)', pasteMode)}</select></label>${btn('preview-paste', 'Review pasted issues', busy ? 'disabled' : '', 'gli-secondary')}</div></div>${preview}</section>`;
    }
    function issueActions(issue, iconOnly = false) {
      let taskButton =
        a.projectSourceTaskButton?.(pid, 'issue', issue.id, 'gli-button gli-quiet') || '';
      if (iconOnly && taskButton) {
        const template = document.createElement('template');
        template.innerHTML = taskButton;
        for (const button of template.content.querySelectorAll('button')) {
          const label = button.textContent.trim().replace(/^＋\s*/, '');
          button.setAttribute('aria-label', label);
          button.classList.add('gli-action-icon');
          button.innerHTML = iconLabel(
            button.dataset.action === 'project-link-issue-item' ? 'link' : 'task',
            label
          );
        }
        taskButton = template.innerHTML;
      }
      const actions = can('edit')
        ? [
            ['edit', 'Edit', 'gli-quiet'],
            ['delete', 'Delete', 'gli-quiet gli-danger'],
          ]
            .map(([action, label, style]) =>
              btn(
                action,
                iconOnly ? iconLabel(action, label) : label,
                `data-id="${esc(issue.id)}"${iconOnly ? ` aria-label="${label}"` : ''}`,
                style + (iconOnly ? ' gli-action-icon' : '')
              )
            )
            .join('')
        : '';
      return taskButton || actions
        ? `<div class="gli-issue-actions">${taskButton}${actions}</div>`
        : '';
    }
    function issueExtraDetails(issue) {
      if (!issue.extras.length) return '';
      return `<details class="gli-extra"><summary>View additional details</summary>${issue.extras.map(x => `<div><strong>${esc(x.header)}</strong><p>${esc(x.value)}</p></div>`).join('')}</details>`;
    }
    function issueCard(issue, index) {
      const status = E.category(issue.status),
        extra = issue.extras.length;
      return `<article class="gli-issue" style="--gli-order:${Math.min(index, 8)}"><div class="gli-issue-top"><span class="gli-number">${esc(issue.reference || '#' + String(index + 1).padStart(2, '0'))}</span><div class="gli-tags"><span class="gli-status gli-status-${status}">${esc(issue.status || 'Status not set')}</span>${issue.priority ? `<span class="gli-priority">${esc(issue.priority)}</span>` : ''}</div></div><h3>${esc(issue.title)}</h3>${issue.description ? `<p class="gli-description">${esc(issue.description)}</p>` : ''}<div class="gli-meta"><span>◌ ${esc(issue.owner || 'Owner not set')}</span>${issue.reported ? `<span>◷ ${esc(issue.reported)}</span>` : ''}${issue.dueDate ? `<span>Due ${esc(issue.dueDate)}</span>` : ''}${extra ? `<span>＋ ${extra} additional detail${extra === 1 ? '' : 's'}</span>` : ''}</div>${issue.resolution ? `<div class="gli-resolution"><strong>Resolution / remarks</strong><p>${esc(issue.resolution)}</p></div>` : ''}${issueExtraDetails(issue)}${subItemList(issue)}${issueActions(issue)}</article>`;
    }
    function issueTable(issues, hasIssues) {
      const heading = key => {
        const label = esc(issueLabels.get(key));
        const filtered = columnFilters.has(key);
        return `<th scope="col"><div class="gli-column-heading"><span>${label}</span>${btn(
          'open-column-filter',
          icon('filter'),
          `id="gliFilter-${key}" data-column="${key}" aria-haspopup="dialog" aria-label="Filter ${label}${filtered ? ' (active)' : ''}" title="Filter ${label}"${hasIssues ? '' : ' disabled'}`,
          'gli-column-filter' + (filtered ? ' is-active' : '')
        )}</div></th>`;
      };
      return `<div id="gliIssueTableScroll" class="gli-issue-table-scroll" role="region" aria-label="Project issues table" tabindex="0">
        <table class="gli-issue-table" aria-label="Project issues">
          <thead><tr>${tableFields.map(heading).join('')}<th scope="col">Actions</th></tr></thead>
          <tbody>${issues
            .map(
              issue =>
                `<tr>${tableFields
                  .map(key => {
                    const value = esc(issue[key]);
                    if (key === 'title')
                      return `<th scope="row" class="gli-table-summary">${value}</th>`;
                    if (key === 'status' && value)
                      return `<td><span class="gli-status gli-status-${E.category(issue.status)}">${value}</span></td>`;
                    if (key === 'extras') return `<td>${issueExtraDetails(issue)}</td>`;
                    if (key === 'subItems') return `<td>${subItemList(issue)}</td>`;
                    return `<td${key === 'description' || key === 'resolution' ? ' class="gli-table-text"' : ''}>${value}</td>`;
                  })
                  .join('')}<td>${issueActions(issue, true)}</td></tr>`
            )
            .join('')}</tbody>
        </table>
      </div>${issues.length ? '' : emptyIssues(hasIssues)}`;
    }
    function emptyIssues(hasIssues) {
      return `<div class="gli-empty"><span aria-hidden="true">✳</span><h4>${hasIssues ? 'No issues match this view' : 'Your register is ready'}</h4><p>${hasIssues ? 'Try changing your search or filters.' : 'Add an issue, upload a file, or paste your list to get started.'}</p></div>`;
    }
    function openColumnFilter(button) {
      const key = button.dataset.column;
      if (!tableFields.includes(key) || $('gliColumnDialog')) return;
      const values = [...new Set(records().map(issue => filterValue(issue, key)))].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
      );
      const selected = new Set(values.filter(value => columnFilters.get(key)?.has(value) ?? true));
      const dialog = document.createElement('dialog');
      dialog.id = 'gliColumnDialog';
      dialog.className = 'gli-column-dialog';
      dialog.setAttribute('aria-labelledby', 'gliColumnDialogTitle');
      dialog.innerHTML = `<form>
        <h3 id="gliColumnDialogTitle">Filter ${esc(issueLabels.get(key))}</h3>
        <label class="gli-field"><span>Find values</span><input type="search" data-filter-search autofocus></label>
        <label class="gli-filter-option"><input type="checkbox" data-filter-all> Select all shown</label>
        <div class="gli-filter-values" role="group" aria-label="Column values">${values
          .map((value, i) => {
            const label = value.length > 180 ? value.slice(0, 180) + '…' : value || '(Blanks)';
            return `<label class="gli-filter-option"><input type="checkbox" value="${i}"${selected.has(value) ? ' checked' : ''}><span>${esc(label)}</span></label>`;
          })
          .join('')}</div>
        <p class="gli-filter-empty" role="status" hidden>No values match your search.</p>
        <div class="gli-actions">
          <button type="submit" class="gli-button gli-primary">Apply filter</button>
          <button type="button" data-filter-matching class="gli-button gli-secondary" hidden>Apply matching values</button>
          <button type="button" data-filter-clear class="gli-button gli-secondary"${columnFilters.has(key) ? '' : ' disabled'}>Clear filter</button>
          <button type="button" data-filter-cancel class="gli-button gli-quiet">Cancel</button>
        </div>
      </form>`;
      const search = dialog.querySelector('[data-filter-search]');
      const all = dialog.querySelector('[data-filter-all]');
      const matching = dialog.querySelector('[data-filter-matching]');
      const choices = [...dialog.querySelectorAll('.gli-filter-values input')];
      const searchable = values.map(value => (value || '(Blanks)').toLocaleLowerCase());
      let shown = choices;
      function updateChecks() {
        const count = shown.filter(choice => choice.checked).length;
        all.checked = shown.length > 0 && count === shown.length;
        all.indeterminate = count > 0 && count < shown.length;
        all.disabled = !shown.length;
      }
      search.addEventListener('input', () => {
        const term = search.value.trim().toLocaleLowerCase();
        shown = choices.filter((choice, i) => {
          const match = searchable[i].includes(term);
          choice.parentElement.hidden = !match;
          return match;
        });
        matching.hidden = !term || !shown.length;
        dialog.querySelector('.gli-filter-empty').hidden = !!shown.length;
        updateChecks();
      });
      all.addEventListener('change', () => {
        for (const choice of shown) choice.checked = all.checked;
        updateChecks();
      });
      dialog.querySelector('.gli-filter-values').addEventListener('change', updateChecks);
      function apply(allowed) {
        if (allowed && allowed.length !== values.length) columnFilters.set(key, new Set(allowed));
        else columnFilters.delete(key);
        page = 0;
        dialog.close();
        refresh();
        $(button.id)?.focus({ preventScroll: true });
      }
      dialog.querySelector('form').addEventListener('submit', event => {
        event.preventDefault();
        apply(choices.filter(choice => choice.checked).map(choice => values[Number(choice.value)]));
      });
      dialog.querySelector('[data-filter-clear]').addEventListener('click', () => apply());
      matching.addEventListener('click', () =>
        apply(shown.map(choice => values[Number(choice.value)]))
      );
      dialog.querySelector('[data-filter-cancel]').addEventListener('click', () => dialog.close());
      dialog.addEventListener('close', () => {
        dialog.remove();
        if (document.activeElement === document.body) $(button.id)?.focus({ preventScroll: true });
      });
      updateChecks();
      $('gliWorkspace').append(dialog);
      dialog.showModal();
    }
    function statusBreakdown(issues) {
      if (!issues.length) return '';
      return `<section class="gli-status-breakdown" aria-labelledby="gliStatusBreakdownTitle">
        <h3 id="gliStatusBreakdownTitle">Status breakdown</h3>
        <dl>${E.statusCounts(issues)
          .map(
            ({ status, count }) =>
              `<div><dt><span class="gli-status gli-status-${E.category(status)}">${esc(status || 'Blank status')}</span></dt><dd>${count.toLocaleString()}</dd></div>`
          )
          .join('')}</dl>
      </section>`;
    }
    function render(projectId) {
      sync();
      pid = projectId;
      const all = records(),
        shown = visible(),
        m = E.metrics(all),
        pages = Math.max(1, Math.ceil(shown.length / 20));
      page = Math.min(page, pages - 1);
      const pageIssues = shown.slice(page * 20, (page + 1) * 20);
      const issueList =
        display === 'table'
          ? issueTable(pageIssues, !!all.length)
          : pageIssues.length
            ? `<div class="gli-issues">${pageIssues.map((issue, i) => issueCard(issue, page * 20 + i)).join('')}</div>`
            : emptyIssues(!!all.length);
      return `<section id="gliWorkspace" class="gli-workspace" data-owner="${esc(owner)}" data-project="${esc(pid)}"><header class="gli-hero"><div><span class="gli-eyebrow">PROJECTS / GO-LIVE</span><h2>Every issue, in sight.</h2><p>A clear place to capture, follow and share the issues encountered during Go-Live.</p><div class="gli-actions">${can('edit') ? btn('new', '+ Add issue', '', 'gli-primary') + btn('open-import', '↥ Import issues', '', 'gli-light') : ''}</div></div><div class="gli-hero-mark" aria-hidden="true"><span>✓</span><i></i><b>01</b><b>02</b><b>03</b></div></header><div class="gli-stats"><div><span>ISSUES</span><strong>${m.total}</strong><small>in this project</small></div><div><span>OPEN / PENDING</span><strong>${m.open}</strong><small>needs attention</small></div><div><span>IN PROGRESS</span><strong>${m.progress}</strong><small>being worked on</small></div><div><span>RESOLVED / CLOSED</span><strong>${m.resolved}</strong><small>completed</small></div><div><span>OTHER / BLANK</span><strong>${m.other}</strong><small>other statuses</small></div></div>${statusBreakdown(all)}${notice ? `<div class="gli-notice${problem ? ' is-error' : ''}" role="status">${esc(notice)}</div>` : ''}${editorView()}${importView()}<section class="gli-panel gli-register"><div class="gli-panel-head"><div><span class="gli-eyebrow">THE ISSUE REGISTER</span><h3>Project issues</h3><p>Search or filter your list, then export the issues currently shown.</p></div><div class="gli-actions">${can('export') ? btn('export-pdf', 'PDF', busy ? 'disabled' : '', 'gli-secondary') + btn('export-jpg', 'JPG', busy ? 'disabled' : '', 'gli-secondary') + btn('export-excel', 'Excel', busy ? 'disabled' : '', 'gli-secondary') : ''}</div></div><p class="gli-hint">PDF and JPG are formatted as a report. If the JPG spans multiple pages, the download contains numbered JPG files in a ZIP.</p><div class="gli-toolbar"><label><span class="gli-sr">Search issues</span><input id="gliQuery" type="search" value="${esc(query)}" placeholder="Search issue, owner, status or details…"></label><label><span class="gli-sr">Filter by status</span><select id="gliCategory">${option('all', 'All statuses', category)}${option('open', 'Open / pending', category)}${option('progress', 'In progress', category)}${option('resolved', 'Resolved / closed', category)}${option('other', 'Other or blank', category)}</select></label><strong>${shown.length.toLocaleString()} shown</strong><label class="gli-display"><span>Change Display</span><select id="gliDisplay">${option('cards', 'Cards', display)}${option('table', 'Excel-style table', display)}</select></label>${columnFilters.size ? btn('clear-column-filters', 'Clear column filters', '', 'gli-secondary') : ''}</div>${issueList}${pages > 1 ? `<div class="gli-paging">${btn('previous', '← Previous', page ? '' : 'disabled', 'gli-quiet')}<span>Page ${page + 1} of ${pages}</span>${btn('next', 'Next →', page + 1 < pages ? '' : 'disabled', 'gli-quiet')}</div>` : ''}</section></section>`;
    }
    function newEditor(issue = null) {
      editor = issue
        ? copy(issue)
        : Object.fromEntries([
            ['id', uid()],
            ...E.FIELDS.map(([key]) => [key, '']),
            ['extras', []],
          ]);
      original = issue ? JSON.stringify(issue) : '';
      editor.subItems = issue ? issueSubItems(issue) : [];
    }
    function saveIssue() {
      guard('edit');
      if (!editor) throw Error('Open an issue first.');
      const current = records().find(x => x.id === editor.id);
      if (original && (!current || JSON.stringify(current) !== original))
        throw Error('This issue changed. Reopen it before saving.');
      const draft = copy(editor),
        id = pid;
      E.validateIssues([draft]);
      if (!original && records().length >= E.LIMITS.issues)
        throw Error('A project can hold up to 2,000 Go-Live issues.');
      const ok = a.mutate(d => {
        const p = d.projects.find(x => x.id === id);
        if (!p) throw Error('Project no longer exists.');
        const issues = p.goLiveIssues || (p.goLiveIssues = []),
          index = issues.findIndex(x => x.id === draft.id);
        if (original && index < 0) throw Error('Issue no longer exists.');
        if (index < 0) issues.push(draft);
        else issues[index] = draft;
      });
      if (ok) {
        editor = null;
        original = '';
        say('Issue saved to this project.');
        refresh();
      }
    }
    async function loadFile(file) {
      guard('edit');
      if (busy) throw Error('Wait for the current operation.');
      if (!file || !/\.(xlsx?|txt|csv|tsv)$/i.test(file.name))
        throw Error('Choose an Excel, text, CSV or TSV file.');
      if (file.size > 50000000) throw Error('Choose a file below 50 MB.');
      const expectedOwner = owner,
        expectedProject = pid,
        token = ++serial;
      controller = new root.AbortController();
      busy = true;
      say('Reading file…');
      refresh();
      try {
        let next;
        if (/\.xlsx?$/i.test(file.name))
          next = /\.xls$/i.test(file.name)
            ? await root.WorkHubValidatorXLS.read(file, { signal: controller.signal })
            : await XF.read(file, { displayValues: true, signal: controller.signal });
        else {
          const text =
            typeof file.text === 'function'
              ? await file.text()
              : new TextDecoder().decode(await file.arrayBuffer());
          next = {
            sheets: [
              E.textSheet(text, /\.(csv|tsv)$/i.test(file.name) ? 'table' : 'auto', file.name),
            ],
          };
        }
        guard('edit', expectedOwner, expectedProject);
        if (token !== serial) return;
        const i = next.sheets.findIndex(s => s.rows?.length && s.state !== 'hidden');
        const selected = i < 0 ? 0 : i;
        E.columns(next.sheets[selected], 1);
        book = next;
        sourceName = file.name;
        importing = true;
        prepareSheet(selected);
        say('Review the columns before saving imported issues.');
      } finally {
        if (token === serial) {
          busy = false;
          controller = null;
          refresh();
        }
      }
    }
    function pastePreview() {
      guard('edit');
      const sheet = E.textSheet(
        paste,
        pasteMode === 'list' ? 'list' : pasteMode === 'table' ? 'table' : 'auto'
      );
      book = { sheets: [sheet] };
      sourceName = 'Pasted issues';
      prepareSheet(0);
      say('Review the columns before saving imported issues.');
    }
    function commitImport() {
      guard('edit');
      if (!book || !mapping) throw Error('Review an import first.');
      const id = pid;
      const result = E.importRows(currentSheet(), headerRow, mapping, uid, records());
      const ok =
        (!result.added && !result.updated) ||
        a.mutate(d => {
          const p = d.projects.find(x => x.id === id);
          if (!p) throw Error('Project no longer exists.');
          p.goLiveIssues = copy(result.records);
        });
      if (ok) {
        book = null;
        mapping = null;
        paste = '';
        importing = false;
        page = 0;
        say(
          [
            result.added.toLocaleString() + ' added',
            result.updated.toLocaleString() + ' updated',
            result.unchanged.toLocaleString() + ' unchanged',
          ].join(' · ') +
            '.' +
            (result.emptyRows.length ? ' ' + result.emptyRows.length + ' empty rows skipped.' : '')
        );
        refresh();
      }
    }
    async function exportReport(kind) {
      guard('export');
      if (busy) throw Error('Wait for the current operation.');
      const expectedOwner = owner,
        expectedProject = pid,
        token = ++serial,
        p = project(),
        shown = visible();
      const pack = {
        project: p.name,
        workspace: state().workhub?.preferences?.workspace || 'WorkHub',
        createdAt: new Date().toISOString(),
        issues: copy(shown),
        scope:
          query || category !== 'all' || columnFilters.size
            ? [
                'Filtered view · ' + shown.length + ' of ' + records().length + ' issues',
                category !== 'all'
                  ? 'Status: ' +
                    {
                      open: 'Open / pending',
                      progress: 'In progress',
                      resolved: 'Resolved / closed',
                      other: 'Other or blank',
                    }[category]
                  : '',
                query ? 'Search: ' + query : '',
                columnFilters.size
                  ? 'Column filters: ' +
                    [...columnFilters.keys()].map(key => issueLabels.get(key)).join(', ')
                  : '',
              ]
                .filter(Boolean)
                .join(' · ')
            : 'All project issues',
      };
      busy = true;
      say('Preparing your ' + kind.toUpperCase() + ' report…');
      refresh();
      const alive = () =>
        token === serial &&
        a.ready() &&
        a.owner() === expectedOwner &&
        state().activeProjectId === expectedProject &&
        can('export') &&
        !document.body.classList.contains('hub-private');
      try {
        const result =
          kind === 'excel' ? await F.excel(pack, { alive }) : await F.visual(pack, kind, { alive });
        guard('export', expectedOwner, expectedProject);
        if (!alive()) return;
        a.download(
          result.blob,
          F.fileBase(p.name) +
            '-Go-Live-Issues-' +
            pack.createdAt.slice(0, 10) +
            '.' +
            result.extension,
          result.type,
          'specs'
        );
        say(
          kind === 'jpg' && result.extension === 'zip'
            ? 'JPG report downloaded as a ZIP of numbered pages.'
            : kind.toUpperCase() + ' report downloaded.'
        );
      } finally {
        if (token === serial) {
          busy = false;
          refresh();
        }
      }
    }
    async function handle(el) {
      const action = el.dataset.gli;
      if (action === 'open-column-filter') {
        openColumnFilter(el);
        return;
      }
      if (action === 'clear-column-filters') {
        columnFilters.clear();
        page = 0;
        refresh();
        $('gliQuery')?.focus({ preventScroll: true });
        return;
      } else if (action === 'new') {
        guard('edit');
        newEditor();
        importing = false;
      } else if (action === 'edit') {
        guard('edit');
        const item = records().find(x => x.id === el.dataset.id);
        if (!item) throw Error('Issue no longer exists.');
        newEditor(item);
        importing = false;
      } else if (action === 'cancel-editor') {
        editor = null;
        original = '';
      } else if (action === 'add-sub-item') {
        guard('edit');
        if (!editor || editor.subItems.length >= 500)
          throw Error('Each Go-Live issue supports up to 500 sub-items.');
        const at = new Date().toISOString();
        editor.subItems.push({
          id: uid(),
          title: '',
          status: 'Not started',
          taskType: '',
          owner: '',
          dueDate: '',
          remarks: '',
          feedback: '',
          createdAt: at,
          updatedAt: at,
        });
        refresh();
        $('gliWorkspace')
          ?.querySelector(`[data-gli-sub-index="${editor.subItems.length - 1}"] input`)
          ?.focus();
        return;
      } else if (action === 'remove-sub-item') {
        guard('edit');
        if (editor) editor.subItems.splice(Number(el.dataset.index), 1);
      } else if (action === 'open-import') {
        guard('edit');
        importing = true;
        editor = null;
      } else if (action === 'cancel-import') {
        importing = false;
        book = null;
        mapping = null;
      } else if (action === 'browse') {
        guard('edit');
        $('gliFile')?.click();
        return;
      } else if (action === 'preview-paste') pastePreview();
      else if (action === 'discard-source') {
        book = null;
        mapping = null;
      } else if (action === 'commit-import') {
        commitImport();
        return;
      } else if (action === 'previous') page = Math.max(0, page - 1);
      else if (action === 'next') page++;
      else if (action.startsWith('export-')) {
        await exportReport(action.slice(7));
        return;
      } else if (action === 'delete') {
        guard('edit');
        const account = owner,
          id = pid,
          item = records().find(x => x.id === el.dataset.id);
        if (!item) throw Error('Issue no longer exists.');
        if (await a.deleteLinkedWork?.('issue', item.id, id)) return;
        if (
          !(await root.WorkHubDialogs.confirm('Delete this Go-Live issue? This cannot be undone.'))
        )
          return;
        guard('edit', account, id);
        const ok = a.mutate(d => {
          const p = d.projects.find(x => x.id === id);
          p.goLiveIssues = (p.goLiveIssues || []).filter(x => x.id !== item.id);
        });
        if (ok) say('Issue deleted.');
      }
      refresh();
    }
    document.addEventListener('click', event => {
      const el = event.target.closest?.('#gliWorkspace [data-gli]');
      if (!el) return;
      event.preventDefault();
      void handle(el).catch(fail);
    });
    document.addEventListener('submit', event => {
      if (event.target.id !== 'gliIssueForm') return;
      event.preventDefault();
      try {
        saveIssue();
      } catch (error) {
        fail(error);
      }
    });
    document.addEventListener('input', event => {
      const el = event.target;
      if (!el.closest?.('#gliWorkspace')) return;
      if (el.dataset.gliField && editor) editor[el.dataset.gliField] = el.value;
      else if (el.dataset.gliSub && editor) {
        const row =
          editor.subItems[Number(el.closest('[data-gli-sub-index]')?.dataset.gliSubIndex)];
        if (row && row[el.dataset.gliSub] !== el.value) {
          row[el.dataset.gliSub] = el.value;
          row.updatedAt = new Date().toISOString();
        }
      } else if (el.dataset.gliExtra !== undefined && editor)
        editor.extras[Number(el.dataset.gliExtra)].value = el.value;
      else if (el.id === 'gliPaste') paste = el.value;
      else if (el.id === 'gliQuery') {
        query = el.value;
        page = 0;
        refresh();
      }
    });
    document.addEventListener('change', event => {
      const el = event.target;
      if (!el.closest?.('#gliWorkspace')) return;
      if (el.id === 'gliFile') {
        const file = el.files?.[0];
        el.value = '';
        if (file) void loadFile(file).catch(fail);
        return;
      }
      try {
        if (el.id === 'gliCategory') {
          category = el.value;
          page = 0;
        } else if (el.id === 'gliDisplay') {
          display = el.value === 'table' ? 'table' : 'cards';
          try {
            if (owner) root.localStorage.setItem(displayKey(owner), display);
          } catch {}
        } else if (el.id === 'gliPasteMode') pasteMode = el.value;
        else if (el.id === 'gliSheet') prepareSheet(Number(el.value), 1);
        else if (el.id === 'gliHeaderRow') prepareSheet(sheetIndex, Number(el.value));
        else if (el.dataset.gliMap) mapping[el.dataset.gliMap] = Number(el.value);
        else return;
        refresh();
      } catch (error) {
        fail(error);
      }
    });
    root.addEventListener('pagehide', () => controller?.abort());
    return {
      render,
      card,
      sync,
      loadFile,
      handle,
      hasDraft: () => !!editor || importing,
      snapshot: () => ({
        owner,
        pid,
        busy,
        sourceName,
        importing,
        count: records().length,
        notice,
        problem,
      }),
    };
  }
  root.WorkHubGoLiveIssues = Object.freeze({ install });
})(window);
