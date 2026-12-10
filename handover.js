/* Selected work -> frozen preview -> local PDF or private Google Drive file. */
(function (root) {
  'use strict';
  const E = root.WorkHubHandoverEngine, Layout = root.WorkHubHandoverLayout;
  const esc = s =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const button = (op, label, extra = '') =>
    `<button type="button" data-ho="${op}" ${extra}>${label}</button>`;
  const option = (value, label, selected) =>
    `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`;
  function install(a) {
    let owner = '',
      generation = 0,
      selected = new Set(),
      edits = new Map(),
      original = null,
      pack = null,
      blob = null,
      editor = null,
      fileUrl = '',
      query = '',
      kind = '',
      project = '',
      company = '',
      completed = false,
      page = 0,
      previewPage = 0,
      busy = false,
      message = '',
      error = false;
    let options = defaults();
    function defaults() {
      return {
        title: 'Handover pack',
        from: '',
        to: '',
        summary: '',
        layout: 'detailed',
        preset: null,
        context: true,
        time: true,
        notes: true,
        feedback: true,
        nextSteps: true,
        references: true,
      };
    }
    const can = (feature, action = 'view') => a.can(feature, action);
    const canEdit = () => can('handover', 'export') && can('handover', 'edit');
    const currentEditor = draft => draft?.form.isConnected && draft.form.closest('dialog[open]');
    function closeEditor() {
      const draft = editor;
      editor = null;
      if (currentEditor(draft)) a.closeModal();
    }
    const rememberFilters = root.WorkHubFilterMemory?.track(
      'handover',
      () => ({ query, kind, project, company, completed }),
      saved => ({ query, kind, project, company, completed } = saved)
    );
    function sync() {
      Layout?.sync();
      const next = a.ready() ? a.owner() : '';
      const settings = document.getElementById('handoverLayoutSettings');
      if (settings) settings.hidden = !next || !can('handover', 'export');
      if (owner !== next || generation !== a.generation()) {
        owner = next;
        generation = a.generation();
        selected = new Set();
        edits.clear();
        invalidate();
        query = kind = project = company = message = '';
        options = defaults();
        completed = busy = error = false;
        page = previewPage = 0;
      }
      rememberFilters?.(owner, '', generation);
      const lostEditAccess =
        edits.size &&
        (!canEdit() ||
          [...edits.values()].some(edit => edit.requires.some(feature => !can(feature, 'export'))));
      if (lostEditAccess) edits.clear();
      if (lostEditAccess || (pack && !E.allowed(pack, can))) {
        invalidate();
        message = 'Source export access changed. Choose the available records and preview again.';
      }
      if (editor && (!currentEditor(editor) || editor.pack !== pack || !canEdit())) closeEditor();
    }
    function guard(action = 'view') {
      sync();
      if (!a.ready() || !owner || !can('handover', action))
        throw Error('This Handover action is not available for your account.');
    }
    const records = () => E.collect(a.state(), can);
    function companyChoices(projectId = '') {
      if (!can('specs', 'export')) return [];
      const projects = new Map((a.state().projects || []).map(row => [row.id, row]));
      return (a.state().projectCompanies || [])
        .filter(row => projects.has(row.projectId) && (!projectId || row.projectId === projectId))
        .map(row => ({
          id: row.id,
          name: E.companyLabel(row),
          code: projects.get(row.projectId).code || '',
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    }
    const filtered = rows =>
      rows.filter(
        r =>
          (completed || r.open) &&
          (!kind || r.kind === kind) &&
          (!project || r.project === project) &&
          (!company || r.companyId === company) &&
          [
            r.title,
            r.identifier,
            r.parent?.title,
            r.parent?.identifier,
            r.project,
            r.company,
            r.owner,
            r.status,
          ]
            .join(' ')
            .toLowerCase()
            .includes(query.toLowerCase())
      );
    function render() {
      sync();
      const all = records(),
        available = new Set(all.map(r => r.key));
      selected = new Set([...selected].filter(k => available.has(k)));
      const codes = [...new Set(all.map(row => row.project).filter(Boolean))].sort();
      if (!codes.includes(project)) project = '';
      const visibleCompanies = companyChoices().filter(row => !project || row.code === project);
      if (!visibleCompanies.some(row => row.id === company)) company = '';
      const rows = filtered(all),
        visible = rows.slice(page * 50, page * 50 + 50),
        count = selected.size;
      if (page > 0 && !visible.length) {
        page = 0;
        return render();
      }
      const history = can('files')
        ? (a.state().workhub.driveFiles?.files || [])
            .filter(f => f.sourceType === 'handover')
            .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
            .slice(0, 5)
        : [];
      return `<section class="df-room ho-room"><header class="df-hero ho-hero"><div><span class="hub-kicker">A CLEAR NEXT CHAPTER</span><h2>Leave the work in good hands.</h2><p>Choose the records that matter. Add context, review a dated snapshot, and take a Handover pack with you.</p></div><div class="df-hero-symbol" aria-hidden="true">▥<span>✓</span></div></header><div class="ho-workflow"><span class="${!pack ? 'current' : ''}"><b>1</b> Choose work</span><span class="${pack ? 'current' : ''}"><b>2</b> Preview &amp; edit</span><span><b>3</b> Download or share</span></div><div class="ho-layout"><section class="df-panel"><div class="df-bar"><div><h3>Build your pack</h3><p class="muted">Tasks, tickets, project items and follow-ups. Each child keeps its own notes, feedback and parent reference.</p></div><span class="df-badge">${count} selected / 500</span></div><div class="ho-details"><label>Pack title<input data-ho-field="title" value="${esc(options.title)}" maxlength="200"></label><label>From<input data-ho-field="from" value="${esc(options.from)}" maxlength="200" placeholder="Your name / team"></label><label>To<input data-ho-field="to" value="${esc(options.to)}" maxlength="200" placeholder="Next owner / team"></label><label>Pack layout<select data-ho-field="layout"><option value="detailed"${options.layout === 'detailed' ? ' selected' : ''}>Detailed · sections and full context</option><option value="compact"${options.layout === 'compact' ? ' selected' : ''}>Compact · same content, less spacing</option></select></label>${Layout ? `<label>PDF design<select data-ho-field="preset">${Layout.options(owner, options.preset)}</select></label>` : ''}<label class="ho-wide">Handover note<textarea data-ho-field="summary" maxlength="10000" rows="3" placeholder="What should the next person know first?">${esc(options.summary)}</textarea></label></div><div class="ho-include">${[
        ['notes', 'Record notes'],
        ['feedback', 'Full feedback & update history'],
        ['context', 'Record details, dates & progress'],
        ['time', 'Saved work sessions'],
        ['nextSteps', 'Next steps & blockers'],
        ['references', 'References'],
      ]
        .map(
          ([k, label]) =>
            `<label class="df-check"><input type="checkbox" data-ho-field="${k}" ${options[k] ? 'checked' : ''}>${label}</label>`
        )
        .join(
          ''
        )}</div><p class="muted">Saved sessions include their own wrap-up notes. Running timers are excluded. Both layouts retain all included values.</p><div class="df-filters"><label>Search work<input type="search" data-ho-filter="query" value="${esc(query)}" placeholder="Title, number or owner"></label><label>Source<select data-ho-filter="kind"><option value="">All sources</option>${E.kinds
        .filter(k => can(k, 'export'))
        .map(k => `<option value="${k}"${kind === k ? ' selected' : ''}>${E.labels[k]}</option>`)
        .join(
          ''
        )}</select></label>${codes.length ? `<label>Project charge code<select data-ho-filter="project" aria-label="Project charge code">${option('', 'All charge codes', project)}${codes.map(code => option(code, code, project)).join('')}</select></label>` : ''}${visibleCompanies.length ? `<label>Company<select data-ho-filter="company" aria-label="Company">${option('', 'All companies', company)}${visibleCompanies.map(row => option(row.id, row.name + (!project && row.code ? ' · ' + row.code : ''), company)).join('')}</select></label>` : ''}<label class="df-check"><input type="checkbox" data-ho-filter="completed"${completed ? ' checked' : ''}>Include completed</label></div><div class="actions ho-select">${button('select-filtered', 'Select all filtered', busy ? 'disabled' : '')}${button('clear', 'Clear selection', busy ? 'disabled' : '')}<small>${rows.length} available · only sources you may export are shown</small></div>${rows.length ? `<div class="ho-records">${visible.map(r => `<label class="ho-record${r.childId ? ' ho-child' : ''}"><input type="checkbox" data-ho-record="${esc(r.key)}" ${selected.has(r.key) ? 'checked' : ''} ${busy ? 'disabled' : ''}><span><small>${E.labels[r.kind]}${r.childId ? ' · Sub-item' : ''}${r.project ? ' / ' + esc(r.project) : ''}</small><strong>${esc([r.identifier, r.title].filter(Boolean).join(' · '))}</strong>${r.parent ? `<small>Under ${esc([r.parent.identifier, r.parent.title].filter(Boolean).join(' · '))}</small>` : ''}<small>${esc([r.status, r.owner, r.company, r.due ? 'Due ' + r.due : ''].filter(Boolean).join(' · '))}</small></span></label>`).join('')}</div><div class="df-pagination">${button('prev', 'Previous', page === 0 || busy ? 'disabled' : '')}<span>Page ${page + 1} of ${Math.ceil(rows.length / 50)}</span>${button('next', 'Next', (page + 1) * 50 >= rows.length || busy ? 'disabled' : '')}</div>` : '<div class="df-empty"><h3>No matching unfinished work</h3><p>Try another filter or include completed work.</p></div>'}<div class="modal-actions">${button('preview', 'Preview Handover pack', `class="primary" ${!count || busy || !can('handover', 'export') ? 'disabled' : ''}`)}</div></section><aside class="ho-aside"><section class="df-panel ho-ready"><span class="df-badge">YOUR SNAPSHOT</span><h3>${pack ? 'Ready to pass on.' : 'A useful handover starts with context.'}</h3><p>${pack ? `${pack.records.length} records captured ${esc(new Date(pack.createdAt).toLocaleString())}.` : 'Keep full updates, owners, progress, blockers and next actions together in one readable PDF.'}</p><p class="muted">Use Edit for pack in the preview to revise the information that will appear in your PDF.</p>${pack ? `<div class="actions">${fileUrl ? `<a class="ph-download-link" href="${esc(fileUrl)}" download="${esc(E.filename(pack))}" data-ho-file>Download PDF</a>` : button('download', 'Prepare PDF', `class="primary" ${busy ? 'disabled' : ''}`)}${can('files', 'create') && can('files', 'export') ? button('drive', 'Save to Drive & QR', busy ? 'disabled' : '') : ''}</div>` : ''}<p id="hoStatus" role="status" class="${error ? 'df-error' : ''}">${esc(message)}</p></section>${history.length ? `<section class="df-panel"><h3>Recent saved packs</h3><p class="muted">Each file is a separate dated snapshot.</p>${history.map(f => `<div class="ho-history"><strong>${esc(f.name)}</strong><small>${esc(new Date(f.createdAt).toLocaleString())}</small>${can('files', 'export') ? `<button type="button" data-df="file" data-id="${esc(f.id)}">Download / QR</button>` : ''}</div>`).join('')}</section>` : ''}</aside></div>${pack ? previewHTML() : ''}</section>`;
    }
    function recordName(r) {
      return [r.identifier, r.title].filter(Boolean).join(' · ');
    }
    function editButton(row, actionOnly = false) {
      return canEdit()
        ? button(
            'edit-record',
            actionOnly ? 'Edit next action' : 'Edit for pack',
            `class="small ho-edit-button" data-ho-key="${esc(row.key)}" data-ho-focus="${actionOnly ? 'nextStep' : ''}" aria-label="${actionOnly ? 'Edit next action for ' : 'Edit pack details for '}${esc(recordName(row))}" ${busy ? 'disabled' : ''}`
          )
        : '';
    }
    function revisedPreview(base, overrides) {
      return E.applyEdits(
        base,
        new Map([...overrides].map(([key, entry]) => [key, entry.values])),
        base.design ? Object.fromEntries(Object.entries(options).map(([key, value]) =>
          [key, typeof value === 'boolean' ? value && base.design.fields.includes(key) : value])) : options
      );
    }
    function editorGuard(draft) {
      guard('export');
      if (
        !draft ||
        editor !== draft ||
        draft.pack !== pack ||
        !currentEditor(draft) ||
        !canEdit() ||
        busy
      )
        throw Error('Reopen the editor from the current handover preview.');
    }
    function populateEditor(draft, record) {
      for (const { name } of draft.fields) {
        const control = draft.form.elements.namedItem(name);
        control.value = record[name];
        draft.shown[name] = control.value;
      }
    }
    function openEditor(el) {
      guard('export');
      const key = el.dataset.hoKey;
      const row = pack?.records.find(record => record.key === key),
        source = original?.records.find(record => record.key === key);
      if (!canEdit() || !row || !source)
        throw Error('Choose a record in an editable handover preview.');
      const fields = E.editableFields(row, options);
      const companies = row.projectId
        ? [
            ...new Set(
              [
                ...companyChoices(row.projectId).map(company => company.name),
                row.company,
                source.company,
              ].filter(Boolean)
            ),
          ]
        : [];
      const control = ({ name, label, kind, limit, required }) => {
        const attrs = `name="${name}"${required ? ' required' : ''}`;
        const max = Math.max(limit, row[name].length, source[name].length);
        const input =
          kind === 'textarea'
            ? `<textarea ${attrs} rows="3" maxlength="${max}"></textarea>`
            : kind === 'company'
              ? `<select ${attrs} aria-label="Company">${option('', 'No company', row.company)}${companies.map(name => option(name, name, row.company)).join('')}</select>`
              : kind === 'date'
                ? `<input type="date" ${attrs}>`
                : `<input ${attrs} maxlength="${max}">`;
        return `<label${kind === 'textarea' ? ' class="ho-wide"' : ''}>${esc(label)}${input}</label>`;
      };
      a.openModal(
        'Edit for pack',
        `<form id="hoRecordForm" data-access-feature="handover">
          <div class="ho-editor-intro"><strong>${esc(recordName(row))}</strong><p class="muted">These details apply to the handover draft and its export.</p></div>
          <div class="ho-edit-fields">${fields.map(control).join('')}</div>
          <p class="df-error" role="alert" data-ho-edit-error hidden></p>
          <div class="modal-actions">
            ${edits.has(key) ? button('reset-record', 'Reset to captured values') : ''}
            <button type="button" data-action="cancel">Cancel</button>
            <button type="submit" class="primary">Apply to pack</button>
          </div>
        </form>`
      );
      const form = document.getElementById('hoRecordForm');
      const draft = { form, fields, companies, key, source, pack, shown: {}, reset: false };
      editor = draft;
      populateEditor(draft, row);
      const first =
        form.elements.namedItem(el.dataset.hoFocus || 'nextStep') ||
        form.elements.namedItem('title');
      first.focus();
      form.addEventListener('submit', event => {
        event.preventDefault();
        try {
          saveEditor(draft);
        } catch (err) {
          const status = form.querySelector('[data-ho-edit-error]');
          status.textContent = err.message;
          status.hidden = false;
          if (!currentEditor(draft)) a.tell(err.message, true);
        }
      });
    }
    function saveEditor(draft) {
      editorGuard(draft);
      const prior = edits.get(draft.key)?.values || {};
      const values = draft.reset ? {} : { ...prior };
      for (const { name, kind } of draft.fields) {
        const value = draft.form.elements.namedItem(name).value;
        if (value === draft.shown[name]) continue;
        if (kind === 'company' && value && !draft.companies.includes(value))
          throw Error('Choose a company maintained for this project.');
        if (value === draft.source[name]) delete values[name];
        else values[name] = value;
      }
      if (JSON.stringify(values) !== JSON.stringify(prior)) {
        const nextEdits = new Map(edits);
        if (Object.keys(values).length) {
          const requires = [
            ...new Set([
              ...(edits.get(draft.key)?.requires || []),
              ...original.requiredFeatures,
              ...(original.includesFiles ? ['files'] : []),
            ]),
          ];
          nextEdits.set(draft.key, { values, requires });
        } else nextEdits.delete(draft.key);
        const candidate = revisedPreview(original, nextEdits);
        edits = nextEdits;
        pack = candidate;
        resetFile();
        message = 'Pack details updated.';
        error = false;
      }
      closeEditor();
      a.render();
      const controls = [...document.querySelectorAll('.ho-preview-record [data-ho="edit-record"]')];
      controls.find(button => button.dataset.hoKey === draft.key)?.focus({ preventScroll: true });
    }
    function attentionHTML(info) {
      if (!info.attention.length)
        return '<p class="ho-no-attention">No overdue, blocked or high-priority records in this selection.</p>';
      return '<div class="ho-attention-list">' + info.attention.map(item =>
        '<article><div><strong>' + esc(recordName(item.record)) +
        '</strong>' + (item.record.parent ? '<small>Under ' +
          esc([item.record.parent.identifier, item.record.parent.title].filter(Boolean).join(' · ')) +
          '</small>' : '') + '<small>' +
        esc([item.record.owner, item.record.project].filter(Boolean).join(' · ')) +
        '</small></div><p>' + esc(item.reasons.join(' · ')) + '</p></article>'
      ).join('') + '</div>';
    }
    function previewHTML() {
      const pages = E.previewPages(pack.records),
        info = E.overview(pack);
      previewPage = Math.min(previewPage, Math.max(0, pages.length - 1));
      const metrics = [
        [info.total, 'Selected records'],
        [info.open, 'Open'],
        [info.completed, 'Finished'],
        [info.overdue, 'Overdue'],
      ];
      return '<section class="df-panel ho-preview ho-pack-' + esc(pack.layout) +
        '" id="hoPreview" aria-label="Handover snapshot preview"><div class="ho-object-header">' +
        '<div><span class="hub-kicker">HANDOVER SNAPSHOT · ' + esc(pack.asOf) +
        '</span><h3>' + esc(pack.title) + '</h3><p>' +
        esc([pack.from && 'From ' + pack.from, pack.to && 'To ' + pack.to].filter(Boolean).join(' → ')) +
        '</p><small>' + esc(new Date(pack.createdAt).toLocaleString()) +
        ' · ' + (pack.layout === 'compact' ? 'Compact' : 'Detailed') +
        ' layout · preview and PDF contain the same fields</small></div><span class="df-badge">' +
        info.groups + ' work groups</span></div>' +
        '<nav class="ho-pack-nav" aria-label="Handover preview sections"><a href="#hoOverview">Overview</a>' +
        '<a href="#hoAttention">Needs attention</a><a href="#hoActions">Next actions</a>' +
        '<a href="#hoRecords">Work records</a></nav>' +
        '<section class="ho-pack-section" id="hoOverview"><h4>At a glance</h4><div class="ho-summary-grid">' +
        metrics.map(([n, label]) => '<div><strong>' + n + '</strong><span>' + label + '</span></div>').join('') +
        '</div><p class="muted">' + info.main + ' main records · ' + info.children +
        ' sub-items. Counts describe selected records; parent progress covers all of its source sub-items.</p>' +
        (pack.summary ? '<div class="ho-pack-note"><strong>Handover note</strong><p class="ho-preserve">' +
          esc(pack.summary) + '</p></div>' : '') +
        '<dl class="ho-status-counts">' + info.statuses.map(s => '<div><dt>' + esc(s.status) +
          '</dt><dd>' + s.count + '</dd></div>').join('') + '</dl></section>' +
        '<section class="ho-pack-section" id="hoAttention"><h4>Needs attention</h4><p class="muted">' +
        'Based on recorded priority, due dates, status and prerequisites as of ' + esc(pack.asOf) +
        '.</p>' + attentionHTML(info) + '</section>' +
        '<section class="ho-pack-section" id="hoActions"><h4>Next actions</h4>' +
        '<p class="muted">Next actions for open records. Session wrap-ups appear under Recorded work.</p>' +
        (info.actions.length ? '<div class="ho-action-list">' + info.actions.map(r =>
          '<article><strong>' + esc(recordName(r)) + '</strong>' +
          '<p class="ho-preserve">' + esc(r.nextStep) + '</p>' +
          '<small>' + esc([r.owner && 'Owner: ' + r.owner, r.due && 'Due: ' + r.due].filter(Boolean).join(' · ')) +
          '</small>' + editButton(r, true) + '</article>').join('') + '</div>' :
          '<p class="muted">No next actions are included for open records.</p>') +
        (info.unassigned ? '<p class="ho-information">' + info.unassigned +
          ' open record(s) have no owner / PIC recorded. The pack recipient is not assigned as their owner.</p>' : '') +
        '</section><section class="ho-pack-section" id="hoRecords"><h4>Work records</h4>' +
        '<p class="muted">Use Edit for pack to update individual work records and sub-items.</p>' +
        pages[previewPage].map(group =>
          '<section class="ho-work-group"><header><small>' + E.labels[group.kind] +
          ' · ' + group.records.length + ' of ' + group.total + ' selected record(s)' +
          (group.continued ? ' · Continued' : '') + '</small><h4>' + esc(group.title) +
          '</h4>' + (!group.parentSelected ? '<p class="muted">Parent shown for identification. Its details were not selected.</p>' : '') +
          '</header>' + group.records.map(r =>
            '<article class="ho-preview-record' + (r.childId ? ' ho-preview-child' : '') +
            '"><div class="ho-record-heading"><div><small>' + (r.childId ? 'SUB-ITEM' : 'MAIN RECORD') +
            '</small><h4>' + esc(recordName(r)) + '</h4></div><div class="ho-record-actions"><span class="ho-object-status" data-ho-tone="' +
            (E.closed(r.status) ? 'positive' : /blocked|on hold/i.test(r.status) ? 'warning' : 'neutral') +
            '">' + esc(r.status) + '</span>' + editButton(r) + '</div></div>' +
            (r.parent ? '<p class="muted">Parent: ' + esc([r.parent.identifier, r.parent.title].filter(Boolean).join(' · ')) + '</p>' : '') +
            E.sections(r).map(section => '<section class="ho-record-section"><h5>' +
              esc(section.title) + '</h5><dl class="ho-field-grid">' + section.fields.map(f =>
                '<div><dt>' + esc(f.label) + '</dt><dd class="ho-preserve">' + esc(f.value) + '</dd></div>'
              ).join('') + '</dl></section>').join('') +
            '<details class="ho-record-identity"><summary>Record identifiers</summary><p class="ho-preserve">' +
            esc(r.childId ? r.id + ' / ' + r.childId : r.id) + '</p></details></article>'
          ).join('') + '</section>'
        ).join('') + '<div class="df-pagination">' +
        button('preview-prev', 'Previous records', previewPage === 0 || busy ? 'disabled' : '') +
        '<span>Preview page ' + (previewPage + 1) + ' of ' + pages.length + ' · up to 25 records</span>' +
        button('preview-next', 'Next records', previewPage + 1 >= pages.length || busy ? 'disabled' : '') +
        '</div></section></section>';
    }
    function resetFile() {
      if (fileUrl) URL.revokeObjectURL(fileUrl);
      fileUrl = '';
      blob = null;
    }
    function invalidate() {
      resetFile();
      original = pack = null;
      message = '';
    }
    function capturePack(design = Layout?.get(owner, options.preset)) {
      const included = { ...options };
      if (design?.id)
        for (const key of ['context', 'notes', 'feedback', 'nextSteps', 'time', 'references'])
          included[key] = included[key] && design.fields.includes(key);
      const snapshot = E.snapshot(a.state(), selected, included, can);
      if (design?.id) snapshot.design = { ...design };
      return snapshot;
    }
    function openLayout() {
      sync();
      guard('export');
      const identity = owner, epoch = generation;
      Layout?.open({
        owner: a.owner,
        valid: () => a.ready() && a.owner() === identity && a.generation() === epoch && can('handover', 'export'),
        changed() { options.preset = null; invalidate(); a.render(); },
        preview(design) {
          if (!selected.size) throw Error('Select work records in Handover packs first.');
          return revisedPreview(capturePack(design), edits);
        },
      });
    }
    async function handle(el) {
      guard();
      if (busy) return;
      const op = el.dataset.ho;
      if (op === 'edit-record') return openEditor(el);
      if (op === 'reset-record') {
        editorGuard(editor);
        editor.reset = true;
        populateEditor(editor, editor.source);
        return;
      }
      if (op === 'prev' || op === 'next') {
        page += op === 'next' ? 1 : -1;
        a.render();
        return;
      }
      if (op === 'preview-prev' || op === 'preview-next') {
        previewPage += op === 'preview-next' ? 1 : -1;
        a.render();
        document.getElementById('hoPreview')?.scrollIntoView?.({ block: 'start' });
        return;
      }
      if (op === 'select-filtered') {
        const rows = filtered(records()),
          next = new Set([...selected, ...rows.map(r => r.key)]);
        if (next.size > E.MAX_RECORDS)
          throw Error(
            'There are more than 500 records in this selection. Narrow the filters before selecting all.'
          );
        selected = next;
        invalidate();
        a.render();
        return;
      }
      if (op === 'clear') {
        selected.clear();
        edits.clear();
        invalidate();
        a.render();
        return;
      }
      if (op === 'preview') {
        guard('export');
        const captured = capturePack();
        pack = revisedPreview(captured, edits);
        original = captured;
        resetFile();
        previewPage = 0;
        message = 'Preview ready. Review the records and edit handover details before exporting.';
        error = false;
        a.render();
        document.getElementById('hoPreview')?.scrollIntoView?.({ block: 'start' });
        return;
      }
      if (!['download', 'drive'].includes(op)) return;
      guard('export');
      if (!E.allowed(pack, can)) throw Error('Create a permitted preview before exporting.');
      const captured = pack,
        identity = owner,
        g = generation;
      const alive = () =>
        a.ready() &&
        a.owner() === identity &&
        a.generation() === g &&
        captured === pack &&
        E.allowed(captured, can);
      busy = true;
      error = false;
      message = blob ? 'Preparing your file…' : 'Preparing PDF pages…';
      a.render();
      try {
        if (!blob) {
          const prepared = await root.WorkHubHandoverFiles.pdf(captured, { alive });
          if (!alive())
            throw Error('The account, selection or export permissions changed. Preview again.');
          blob = prepared;
        }
        if (!alive())
          throw Error('The account, selection or export permissions changed. Preview again.');
        if (op === 'download') {
          if (!fileUrl) fileUrl = URL.createObjectURL(blob);
          message = 'Your PDF is ready. Select Download PDF to save this snapshot.';
        } else {
          await a.saveDriveFile({
            blob,
            name: E.filename(captured),
            sourceType: 'handover',
            allowed: alive,
          });
          if (alive())
            message = 'Saved in Google Drive. Download and QR controls are available in Files.';
        }
      } catch (e) {
        if (a.owner() === identity && a.generation() === g) {
          message = e.message;
          error = true;
          a.tell(e.message, true);
        }
      } finally {
        if (a.owner() === identity && a.generation() === g) {
          busy = false;
          a.render();
        }
      }
    }
    document.addEventListener('click', e => {
      if (e.target.closest('[data-ho-file]')) {
        try {
          guard('export');
          if (!E.allowed(pack, can) || !fileUrl) throw Error('Preview and prepare the PDF again.');
        } catch (err) {
          e.preventDefault();
          a.tell(err.message, true);
        }
        return;
      }
      if (e.target.closest('#handoverLayoutSettings')) {
        e.preventDefault();
        try { openLayout(); } catch (error) { a.tell(error.message, true); }
        return;
      }
      const el = e.target.closest('[data-ho]');
      if (!el || el.disabled) return;
      e.preventDefault();
      void handle(el).catch(e => a.tell(e.message, true));
    });
    document.addEventListener('input', e => {
      const k = e.target.dataset.hoField;
      if (!k || e.target.type === 'checkbox') return;
      options[k] = e.target.value;
      invalidate();
      // Leave the editing control in place; update the stale preview on blur/change.
      document
        .querySelectorAll('[data-ho="download"],[data-ho="drive"]')
        .forEach(b => (b.disabled = true));
      document.querySelector('[data-ho-file]')?.remove();
      const p = document.getElementById('hoPreview');
      if (p) p.remove();
    });
    document.addEventListener('change', e => {
      if (!e.target.matches('[data-ho-record],[data-ho-field],[data-ho-filter]')) return;
      try {
        guard();
        if (busy) return;
        if (e.target.hasAttribute('data-ho-record')) {
          const key = e.target.dataset.hoRecord;
          if (e.target.checked && selected.size >= E.MAX_RECORDS) {
            e.target.checked = false;
            throw Error('Choose up to 500 records per pack.');
          }
          e.target.checked ? selected.add(key) : selected.delete(key);
          invalidate();
          a.render();
        } else if (e.target.dataset.hoField) {
          const k = e.target.dataset.hoField;
          options[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
          invalidate();
          a.render();
        } else if (e.target.dataset.hoFilter) {
          const k = e.target.dataset.hoFilter;
          if (k === 'query') query = e.target.value;
          else if (k === 'kind') kind = e.target.value;
          else if (k === 'project') project = e.target.value;
          else if (k === 'company') company = e.target.value;
          else completed = e.target.checked;
          page = 0;
          a.render();
        }
      } catch (e) {
        a.tell(e.message, true);
      }
    });
    return { render, sync, handle, snapshot: () => pack };
  }
  root.WorkHubHandover = { install };
})(globalThis);
