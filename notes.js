/** A spacious personal notebook. Editor DOM stays mounted while autosave uses app.mutate. */
(function (root) {
  'use strict';
  const E = root.WorkHubNotesEngine;
  const esc = v =>
    String(v ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const paths = {
    book: 'M4 3h13a3 3 0 0 1 3 3v15H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm2 0v18M9 8h7M9 12h5',
    pen: 'm16 3 5 5-12 12-6 1 1-6L16 3ZM13 6l5 5',
    pin: 'm8 3 8 0-1 5 4 4H5l4-4-1-5Zm4 9v9',
    spark: 'm12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z',
    trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  };
  const icon = (name, cls = '') =>
    '<svg class="nt-icon ' +
    cls +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    (paths[name] || paths.book) +
    '"/></svg>';
  const btn = (action, label, extra = '', cls = '') =>
    '<button type="button" class="nt-button ' +
    cls +
    '" data-nt="' +
    action +
    '" ' +
    extra +
    '>' +
    label +
    '</button>';
  const options = (rows, selected, blank) =>
    '<option value="">' +
    esc(blank) +
    '</option>' +
    rows
      .map(
        r =>
          '<option value="' +
          esc(r.id) +
          '"' +
          (selected === r.id ? ' selected' : '') +
          '>' +
          esc(r.name || r.title || r.ticket) +
          '</option>'
      )
      .join('');
  const formats = [
    ['bold', '<strong>B</strong>', 'Bold', 'B'],
    ['italic', '<em>I</em>', 'Italic', 'I'],
    ['highlight', '<mark>Highlight</mark>', 'Highlight', 'Shift+H'],
    ['strike', '<del>S</del>', 'Strikethrough', 'Shift+X'],
    ['code', '<code>&lt;/&gt;</code>', 'Inline code', 'Shift+J'],
    ['heading', 'H', 'Heading', 'Alt+1'],
    ['bullet', '• List', 'Bullet list', 'Alt+7'],
    ['check', '☑ Checklist', 'Checklist', 'Alt+9'],
    ['link', 'Link', 'Link', 'Shift+K'],
    ['table', 'Table', 'Insert or edit table', 'Shift+Enter'],
  ];
  const toolbar = formats
    .map(([kind, icon, label, key]) =>
      btn(
        'format',
        icon,
        `data-format="${kind}" aria-label="${label}" title="${label} (Ctrl or ⌘ + ${key})" aria-keyshortcuts="Control+${key} Meta+${key}"`
      )
    )
    .join('');
  const shortcutList = formats
    .map(
      ([, , label, key]) =>
        `<div><dt>${label}</dt><dd><kbd>${key.replaceAll('+', ' + ')}</kbd></dd></div>`
    )
    .join('');
  function install(a) {
    const $ = id => document.getElementById(id);
    let owner = '',
      query = '',
      notebookId = '',
      filter = 'all',
      sort = 'updated',
      selecting = false,
      selectedNotes = new Set(),
      editor = null,
      tableDraft = null,
      timer = 0,
      signature = '',
      returnFocus = null;
    const store = () => E.store(a.state());
    const allowed = () => a.ready() && !!a.owner();
    const canDelete = () => a.can('notes', 'delete');
    const canSelect = () => (filter === 'trash' ? canDelete() : a.can('notes', 'edit'));
    const matchingNotes = () => E.find(a.state(), { query, notebookId, filter, sort });
    const rememberFilters = root.WorkHubFilterMemory?.track(
      'notes',
      () => ({ query, notebookId, filter, sort }),
      saved => ({ query, notebookId, filter, sort } = saved)
    );
    function sync() {
      const next = allowed() ? a.owner() : '';
      if (next !== owner) {
        clearTimeout(timer);
        $('notesRoom')?.remove();
        if ($('ntBookForm')) a.closeModal();
        editor = null;
        tableDraft = null;
        owner = next;
        query = notebookId = signature = '';
        filter = 'all';
        sort = 'updated';
        selecting = false;
        selectedNotes.clear();
      }
      rememberFilters?.(owner);
      return !!owner;
    }
    function guard() {
      if (!sync()) throw Error('Sign in to open your notes.');
    }
    function date(value) {
      return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    }
    const findNote = id => store().notes.find(n => n.id === id);
    const notebookName = note => store().notebooks.find(b => b.id === note.notebookId)?.name;
    function readNote(id) {
      guard();
      if (!a.reading) return open(id);
      const content = () => {
        const note = findNote(id);
        if (!note) return;
        return {
          title: note.title,
          meta: [notebookName(note), note.trashed && 'In Trash'].filter(Boolean).join(' · '),
          html:
            '<div class="rv-note-content hub-sensitive">' +
            (note.body.trim()
              ? E.markdown(note.body, { readOnly: true })
              : '<p>This note is empty.</p>') +
            '</div>',
          actions:
            !note.trashed && a.can('notes', 'edit')
              ? btn('edit', 'Edit', 'data-id="' + esc(id) + '"')
              : '',
        };
      };
      const data = content();
      if (!data) throw Error('This note no longer exists.');
      a.reading.open('personal-note', id, data, content);
    }
    function cards(rows = matchingNotes()) {
      const showDelete = filter === 'trash' && canDelete();
      if (!rows.length)
        return (
          '<div class="nt-empty">' +
          icon(filter === 'trash' ? 'trash' : 'book') +
          '<h3>' +
          (query
            ? 'No notes match that search.'
            : filter === 'trash'
              ? 'Your Trash is empty.'
              : filter === 'pinned'
                ? 'Keep something close.'
                : 'A little space for your next idea.') +
          '</h3><p>' +
          (query
            ? 'Try a different word or notebook.'
            : filter === 'trash'
              ? 'Notes moved here can be restored whenever you need them.'
              : filter === 'pinned'
                ? 'Pin a note to find it here.'
                : 'Capture a thought, a meeting or something worth remembering.') +
          '</p>' +
          (filter === 'all' && !query
            ? btn('new', 'Write your first note', '', 'nt-primary')
            : '') +
          '</div>'
        );
      return rows
        .map(n => {
          const book = notebookName(n),
            project = a.state().projects.find(p => p.id === n.projectId);
          return (
            '<article class="nt-card" data-note-card="' +
            esc(n.id) +
            '"><div class="nt-card-top"><div class="nt-card-label">' +
            (selecting
              ? '<label class="nt-card-choice"><input type="checkbox" data-nt-select-note="' +
                esc(n.id) +
                '" aria-label="Select note: ' +
                esc(n.title) +
                '"' +
                (selectedNotes.has(n.id) ? ' checked' : '') +
                '></label>'
              : '') +
            (book ? '<span class="nt-eyebrow">' + esc(book) + '</span>' : '') +
            '</div>' +
            (!n.trashed
              ? btn(
                  'pin',
                  icon('pin'),
                  'data-id="' +
                    esc(n.id) +
                    '" aria-label="' +
                    (n.pinned ? 'Unpin' : 'Pin') +
                    ': ' +
                    esc(n.title) +
                    '" aria-pressed="' +
                    n.pinned +
                    '"',
                  'nt-icon-button'
                )
              : icon('trash')) +
            '</div><div class="nt-card-content"><h3 class="nt-card-title hub-sensitive"><button type="button" class="nt-card-open" data-nt="open" data-id="' +
            esc(n.id) +
            '" aria-label="Read note: ' +
            esc(n.title) +
            '">' +
            esc(n.title) +
            '</button></h3>' +
            (n.body.trim()
              ? '<div class="nt-card-preview hub-sensitive">' +
                E.markdown(n.body, { preview: true }) +
                '</div>'
              : '') +
            '</div><div class="nt-card-tags hub-sensitive">' +
            n.tags
              .split(',')
              .map(t => t.trim())
              .filter(Boolean)
              .slice(0, 3)
              .map(t => '<span>' + esc(t) + '</span>')
              .join('') +
            (project ? '<span>' + esc(project.name) + '</span>' : '') +
            '</div><div class="nt-card-foot"><small>Edited ' +
            esc(date(n.updatedAt)) +
            '</small>' +
            (n.trashed
              ? '<div class="nt-trash-actions">' +
                btn('restore', '↶ Restore', 'data-id="' + esc(n.id) + '"') +
                (showDelete
                  ? btn(
                      'delete-permanently',
                      'Delete permanently',
                      'data-id="' +
                        esc(n.id) +
                        '" aria-label="Delete permanently: ' +
                        esc(n.title) +
                        '"',
                      'nt-trash-delete'
                    )
                  : '') +
                '</div>'
              : a.can('notes', 'edit')
                ? btn('edit', 'Edit', 'data-id="' + esc(n.id) + '"', 'nt-quiet')
                : '') +
            '</div></article>'
          );
        })
        .join('');
    }
    function render() {
      sync();
      const library =
        '<div class="rv-library-head"><h2>Notes</h2><div class="nt-actions">' +
        btn('new', icon('pen') + ' New note', '', 'nt-primary') +
        btn('meeting', 'Meeting note') +
        btn('book-new', '+ Notebook') +
        '</div></div><div class="nt-library-bar"><div class="nt-tabs" role="group" aria-label="Show notes">' +
        [
          ['all', 'All notes'],
          ['pinned', 'Pinned'],
          ['trash', 'Trash'],
        ]
          .map(([id, label]) =>
            btn(
              'filter',
              label + ' <span data-nt-count="' + id + '"></span>',
              'data-filter="' + id + '" aria-pressed="' + (filter === id) + '"'
            )
          )
          .join('') +
        '</div></div><div class="nt-filters"><label class="nt-search"><span class="nt-sr-only">Search notes</span><input id="ntSearch" type="search" placeholder="Search your notes…" value="' +
        esc(query) +
        '"></label><label><span class="nt-sr-only">Notebook</span><select id="ntNotebook" aria-label="Filter by notebook">' +
        options(store().notebooks, notebookId, 'All notebooks') +
        '</select></label>' +
        btn(
          'book-edit',
          'Rename notebook',
          'id="ntRename"' + (!notebookId ? ' hidden' : ''),
          'nt-quiet'
        ) +
        '<label><span class="nt-sr-only">Sort notes</span><select id="ntSort" aria-label="Sort notes"><option value="updated">Recently edited</option><option value="title"' +
        (sort === 'title' ? ' selected' : '') +
        '>Title A–Z</option></select></label></div>' +
        '<div class="nt-selection-bar" hidden>' +
        btn('select-mode', 'Select notes', 'aria-pressed="false"') +
        '<div data-nt-select-tools hidden>' +
        btn('select-all', 'Select all shown') +
        '<span data-nt-selected-count role="status"></span>' +
        btn('delete-selected', 'Move to Trash', 'disabled', 'nt-trash-delete') +
        '</div></div>' +
        (a.reading?.shelf('notes') || '') +
        '<div class="nt-results" aria-live="polite">' +
        cards() +
        '</div>';
      return (
        '<section class="nt-workspace" data-nt-owner="' +
        esc(owner) +
        '">' +
        (a.reading?.layout('notes', library) ?? library) +
        '</section>'
      );
    }
    function paintList(force = false) {
      rememberFilters?.(owner);
      const page = document.querySelector('.nt-workspace');
      if (!page || page.dataset.ntOwner !== owner || !allowed()) return;
      if (notebookId && !store().notebooks.some(b => b.id === notebookId)) notebookId = '';
      if (!canSelect()) {
        selecting = false;
        selectedNotes.clear();
      }
      const rows = matchingNotes();
      const available = new Set(rows.map(note => note.id));
      for (const id of selectedNotes) if (!available.has(id)) selectedNotes.delete(id);
      const sig = JSON.stringify([
        store(),
        query,
        notebookId,
        filter,
        filter === 'trash' && canDelete(),
        a.can('notes', 'edit'),
        selecting,
        sort,
        a.state().projects.map(p => [p.id, p.name]),
      ]);
      if (!force && sig === signature) {
        paintSelection(page, rows.length);
        return;
      }
      signature = sig;
      page.querySelector('.nt-results').innerHTML = cards(rows);
      paintSelection(page, rows.length);
      for (const el of page.querySelectorAll('[data-nt-count]'))
        el.textContent = store().notes.filter(n =>
          el.dataset.ntCount === 'trash'
            ? n.trashed
            : !n.trashed && (el.dataset.ntCount !== 'pinned' || n.pinned)
        ).length;
      for (const el of page.querySelectorAll('[data-filter]'))
        el.setAttribute('aria-pressed', String(el.dataset.filter === filter));
      const select = $('ntNotebook'),
        markup = options(store().notebooks, notebookId, 'All notebooks');
      if (select.innerHTML !== markup) select.innerHTML = markup;
      $('ntRename').hidden = !notebookId;
    }
    function paintSelection(page, visible) {
      if (!page) return;
      page.querySelector('.nt-selection-bar').hidden = !canSelect() || (!visible && !selecting);
      const toggle = page.querySelector('[data-nt="select-mode"]');
      toggle.setAttribute('aria-pressed', String(selecting));
      toggle.textContent = selecting ? 'Done selecting' : 'Select notes';
      page.querySelector('[data-nt-select-tools]').hidden = !selecting;
      if (!selecting) return;
      const all = page.querySelector('[data-nt="select-all"]');
      all.disabled = !visible;
      all.textContent =
        visible && visible === selectedNotes.size ? 'Deselect all' : 'Select all shown';
      page.querySelector('[data-nt-selected-count]').textContent = selectedNotes.size + ' selected';
      const remove = page.querySelector('[data-nt="delete-selected"]');
      remove.textContent = filter === 'trash' ? 'Delete permanently' : 'Move to Trash';
      remove.disabled = !selectedNotes.size;
      for (const check of page.querySelectorAll('[data-nt-select-note]')) {
        check.checked = selectedNotes.has(check.dataset.ntSelectNote);
        check.closest('.nt-card').toggleAttribute('data-nt-selected', check.checked);
      }
    }
    function patchRender() {
      if (!sync()) return false;
      const page = document.querySelector('.nt-workspace');
      if (!page || page.dataset.ntOwner !== owner) return false;
      paintList();
      return true;
    }
    function status(message, error = false) {
      const node = $('ntSaveStatus');
      if (node) {
        if (node.textContent !== message) node.textContent = message;
        node.dataset.error = String(error);
      }
    }
    function saveStatus() {
      if (!editor || editor.dirty || editor.error) return;
      if (!editor.base) {
        status('Your note saves as you write');
        return;
      }
      const c = a.cloud?.();
      status(
        c?.conflict
          ? 'Sync needs review · see Settings'
          : c?.error
            ? 'Saved on device · upload needs attention'
            : c?.pending || c?.inFlight
              ? 'Saved on device · syncing…'
              : 'All changes saved'
      );
    }
    function read() {
      const f = $('ntEditorForm');
      if (!editor || !f) return;
      for (const k of ['title', 'body', 'tags', 'notebookId', 'projectId', 'ticketId'])
        editor.draft[k] = f.elements.namedItem(k).value;
      editor.draft.companyIds = [...f.querySelectorAll('[name="companyIds"]:checked')].map(
        x => x.value
      );
    }
    function history() {
      const list = $('ntHistory');
      if (list && editor)
        list.innerHTML =
          editor.draft.history
            .map(
              v =>
                '<li><span>' +
                esc(new Date(v.at).toLocaleString()) +
                '</span>' +
                btn('history', 'Restore text', 'data-id="' + esc(v.id) + '"') +
                '</li>'
            )
            .join('') || '<li>Earlier text versions appear here as you continue editing.</li>';
    }
    function flush() {
      clearTimeout(timer);
      if (!sync() || !editor) return false;
      read();
      if (!editor.dirty) {
        saveStatus();
        return true;
      }
      if (!editor.base && !editor.draft.title.trim() && !editor.draft.body.trim()) return true;
      try {
        const expected = editor.base && E.copy(editor.base),
          draft = E.copy(editor.draft);
        let saved;
        const ok = a.mutate(d => {
          saved = E.copy(E.put(d, draft, expected));
        });
        if (!ok)
          throw Error('Your note could not be saved. Keep this page open or export your draft.');
        editor.base = saved;
        editor.draft = E.copy(saved);
        editor.dirty = false;
        editor.error = '';
        $('ntSaveCopy').hidden = true;
        history();
        saveStatus();
        return true;
      } catch (err) {
        editor.error = err.message;
        status(err.message, true);
        $('ntSaveCopy').hidden = !/changed elsewhere/.test(err.message);
        return false;
      }
    }
    function dirty() {
      if (!sync() || !editor) return;
      editor.dirty = true;
      editor.error = '';
      status('Saving your thought…');
      clearTimeout(timer);
      timer = setTimeout(flush, 1100);
      const words = $('ntWords');
      if (words)
        words.textContent = ($('ntBody').value.trim().match(/\S+/g) || []).length + ' words';
    }
    function companyFields() {
      const projectId = $('ntProject').value,
        selected = new Set(editor.draft.companyIds),
        companies = (a.state().projectCompanies || []).filter(
          c => c.projectId === projectId && (c.active !== false || selected.has(c.id))
        );
      $('ntCompanies').innerHTML = projectId
        ? '<span class="nt-field-label">Companies</span><div class="nt-company-list">' +
          (companies
            .map(
              c =>
                '<label><input type="checkbox" name="companyIds" value="' +
                esc(c.id) +
                '"' +
                (selected.has(c.id) ? ' checked' : '') +
                '><span>' +
                esc(c.name) +
                (c.active === false ? ' (inactive)' : '') +
                '</span></label>'
            )
            .join('') || '<small>No companies maintained for this project.</small>') +
          '</div>'
        : '';
    }
    function open(id = '', template = '', fromMyDay = false) {
      guard();
      if (editor && !close()) return;
      const existing = id ? store().notes.find(n => n.id === id) : null;
      if (id && !existing) throw Error('This note no longer exists.');
      if (existing?.trashed) {
        a.tell('Restore this note from Trash before editing.');
        return;
      }
      const draft = existing ? E.copy(existing) : E.create(notebookId);
      if (template === 'meeting') {
        draft.title = 'Meeting · ' + date(new Date().toISOString());
        draft.body =
          '# Meeting notes\n\n## Discussion\n\n\n## Decisions\n\n\n## Action items\n- [ ] ';
      }
      returnFocus = document.activeElement;
      editor = {
        draft,
        base: existing ? E.copy(existing) : null,
        dirty: template === 'meeting',
        error: '',
        owner,
      };
      const room = document.createElement('dialog');
      room.id = 'notesRoom';
      room.className = 'nt-room';
      if (fromMyDay) room.setAttribute('data-day-controls', '');
      room.setAttribute('aria-labelledby', 'ntRoomTitle');
      room.innerHTML =
        '<form id="ntEditorForm" autocomplete="off"><div class="nt-room-bar"><div class="nt-room-identity">' +
        icon('book') +
        '<span id="ntRoomTitle">Note editor</span></div><div class="nt-actions">' +
        btn('focus', '⤢ Expand editor', 'aria-pressed="false"') +
        btn('close', '✕', 'aria-label="Save and close note"') +
        '</div></div><div class="nt-editor-scroll"><div class="nt-writing-page"><div class="nt-page-meta"><span id="ntSaveStatus" role="status" aria-live="polite">' +
        (existing ? 'All changes saved' : 'Your note saves as you write') +
        '</span></div><label class="nt-sr-only" for="ntTitle">Note title</label><input id="ntTitle" name="title" class="nt-title hub-sensitive" maxlength="180" placeholder="Note title" value="' +
        esc(draft.title) +
        '"><div class="nt-format-bar" role="group" aria-label="Note formatting">' +
        toolbar +
        '<span class="nt-format-spacer"></span>' +
        btn('preview', 'Preview', 'aria-pressed="false" id="ntPreviewButton"') +
        '</div><fieldset id="ntTableEditor" class="nt-table-editor" hidden></fieldset><label class="nt-sr-only" for="ntBody">Note content</label><textarea id="ntBody" class="nt-body hub-sensitive" name="body" maxlength="32767" placeholder="Write your note…">' +
        esc(draft.body) +
        '</textarea><div id="ntPreview" class="nt-preview hub-sensitive" hidden></div><div class="nt-writing-footer"><span id="ntWords">' +
        (draft.body.trim().match(/\S+/g) || []).length +
        ' words</span><details class="nt-shortcuts"><summary>Keyboard shortcuts</summary><p>Hold Ctrl on Windows or ⌘ on Mac together with these keys.</p><dl>' +
        shortcutList +
        '<div><dt>Save note</dt><dd><kbd>S</kbd></dd></div></dl></details></div><details class="nt-details"><summary>Notebook, tags & linked work</summary><div class="nt-detail-grid"><label>Notebook<select name="notebookId">' +
        options(store().notebooks, draft.notebookId, 'Loose pages') +
        '</select></label><label>Tags, separated by commas<input name="tags" maxlength="300" value="' +
        esc(draft.tags) +
        '" placeholder="Ideas, meetings, personal…"></label><label>Project<select id="ntProject" name="projectId">' +
        options(a.state().projects, draft.projectId, 'No project link') +
        '</select></label><label>Ticket<select name="ticketId">' +
        options(
          a
            .state()
            .tickets.map(t => ({ id: t.id, name: t.ticket + ' · ' + t.description.slice(0, 75) })),
          draft.ticketId,
          'No ticket link'
        ) +
        '</select></label><div id="ntCompanies" class="nt-wide"></div></div></details><details class="nt-details"><summary>Earlier text versions</summary><p class="nt-history-hint">Keep up to three earlier versions, spaced at least a minute apart. Restoring replaces the title and text.</p><ul id="ntHistory"></ul></details></div></div><div class="nt-room-footer"><div class="nt-actions">' +
        btn('trash', icon('trash') + ' Move to Trash', '', 'nt-quiet') +
        btn('export', 'Export .md') +
        '</div><div class="nt-actions">' +
        btn('save-copy', 'Save draft as a copy', 'id="ntSaveCopy" hidden') +
        '<button type="submit" class="nt-button nt-primary">Save note</button></div></div></form>';
      document.body.append(room);
      room.showModal();
      companyFields();
      history();
      room.addEventListener('cancel', event => {
        event.preventDefault();
        if (tableDraft) closeTable();
        else close();
      });
      root.WorkHubPopups?.track(room, {
        dirty: () => !!(editor?.dirty || tableDraft),
        pause: () => clearTimeout(timer),
        resume: () => {
          if (room.isConnected && editor?.dirty) timer = setTimeout(flush, 1100);
        },
        dismiss: close,
      });
      $('ntTitle').focus({ preventScroll: true });
      if (editor.dirty) dirty();
    }
    function close(discard = false) {
      if (!editor) return true;
      if (!discard && tableDraft && !applyTable()) return false;
      if (!discard && !flush()) return false;
      $('notesRoom')?.close();
      $('notesRoom')?.remove();
      editor = null;
      tableDraft = null;
      clearTimeout(timer);
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
      return true;
    }
    function notebookEditor(id = '') {
      guard();
      const b = store().notebooks.find(x => x.id === id);
      a.openModal(
        id ? 'Rename notebook' : 'A home for your notes',
        '<form id="ntBookForm" data-id="' +
          esc(id) +
          '" data-owner="' +
          esc(owner) +
          '"><label>Notebook name<input name="name" maxlength="60" value="' +
          esc(b?.name || '') +
          '" placeholder="Meetings, personal, ideas…" required></label><div class="modal-actions"><button type="button" data-action="cancel">Cancel</button><button type="submit" class="primary">Save notebook</button></div></form>'
      );
      $('ntBookForm').elements.name.focus();
    }
    function flag(id, key) {
      guard();
      a.mutate(d => {
        const n = E.store(d).notes.find(x => x.id === id);
        if (!n) throw Error('This note no longer exists.');
        n[key] = !n[key];
        n.updatedAt = new Date().toISOString();
      });
    }
    async function deleteNotes(ids, permanently) {
      const permitted = () => (permanently ? canDelete() : a.can('notes', 'edit'));
      if (!permitted()) throw Error('Your account cannot delete notes.');
      const wanted = new Set(ids);
      const chosen = store().notes.filter(
        note => wanted.has(note.id) && note.trashed === permanently
      );
      if (!chosen.length || chosen.length !== wanted.size || permanently !== (filter === 'trash'))
        throw Error('Review your note selection and try again.');
      const account = owner;
      const expected = new Map(chosen.map(note => [note.id, JSON.stringify(note)]));
      const label =
        chosen.length === 1 ? `“${chosen[0].title}”` : chosen.length + ' selected notes';
      const verb = permanently ? 'Delete permanently' : 'Move to Trash';
      const confirmed = await root.WorkHubDialogs.confirm(
        permanently
          ? `${label} and all saved versions will be permanently deleted.`
          : `${label} will move to Trash. You can restore the selection from Trash.`,
        {
          title: permanently
            ? chosen.length === 1
              ? 'Delete this note?'
              : 'Delete selected notes?'
            : 'Move notes to Trash?',
          confirmLabel: verb,
          danger: true,
          accessFeature: 'notes',
          accessAction: permanently ? 'delete' : 'edit',
        }
      );
      if (!confirmed) return;
      guard();
      if (owner !== account || !permitted() || permanently !== (filter === 'trash'))
        throw Error('Your account, permissions or note view changed. Select the notes again.');
      const ok = a.mutate(d => {
        const notebook = E.store(d);
        const targets = notebook.notes.filter(note => wanted.has(note.id));
        if (
          targets.length !== wanted.size ||
          targets.some(note => JSON.stringify(note) !== expected.get(note.id))
        )
          throw Error('A selected note changed. Review the selection and try again.');
        if (permanently) notebook.notes = notebook.notes.filter(note => !wanted.has(note.id));
        else {
          const updatedAt = new Date().toISOString();
          for (const note of targets) {
            note.trashed = true;
            note.updatedAt = updatedAt;
          }
        }
      });
      if (ok) {
        for (const id of wanted) selectedNotes.delete(id);
        paintList();
        document
          .querySelector('.nt-workspace [data-filter="' + filter + '"]')
          ?.focus({ preventScroll: true });
        const count = wanted.size === 1 ? 'Note' : wanted.size + ' notes';
        a.tell(count + (permanently ? ' permanently deleted.' : ' moved to Trash.'));
      }
    }
    function preview() {
      const on = $('ntPreview').hidden;
      $('ntPreview').hidden = !on;
      $('ntBody').hidden = on;
      $('ntPreviewButton').textContent = on ? 'Write' : 'Preview';
      $('ntPreviewButton').setAttribute('aria-pressed', String(on));
      for (const b of document.querySelectorAll('[data-nt="format"]')) b.disabled = on;
      if (on)
        $('ntPreview').innerHTML =
          E.markdown($('ntBody').value) ||
          '<p class="nt-placeholder">Your words will appear here.</p>';
      else $('ntBody').focus({ preventScroll: true });
    }
    function replaceText(value, from, to, selectionStart = 0, selectionEnd = value.length) {
      const body = $('ntBody');
      if (body.value.length - (to - from) + value.length > E.LIMITS.body) {
        status('This change would exceed the note’s length limit.', true);
        return false;
      }
      body.setRangeText(value, from, to, 'end');
      body.setSelectionRange(from + selectionStart, from + selectionEnd);
      body.focus({ preventScroll: true });
      dirty();
      return true;
    }
    const marks = {
      bold: ['**', 'bold text'],
      italic: ['*', 'italic text'],
      highlight: ['==', 'highlighted text'],
      strike: ['~~', 'text to strike through'],
      code: ['`', 'code'],
    };
    const prefixes = { heading: '# ', bullet: '- ', check: '- [ ] ' };
    function format(kind) {
      const body = $('ntBody');
      if (!body || body.hidden || tableDraft) return;
      const { selectionStart: start, selectionEnd: end, value } = body;
      const selection = value.slice(start, end);
      if (kind === 'table') {
        openTable();
      } else if (Object.hasOwn(prefixes, kind)) {
        const from = start ? value.lastIndexOf('\n', start - 1) + 1 : 0;
        const nextLine = value.indexOf('\n', selection.endsWith('\n') ? end - 1 : end);
        const to = nextLine === -1 ? value.length : nextLine;
        const lines = value.slice(from, to).split('\n');
        const prefix = prefixes[kind];
        const remove = lines.every(line => !line.trim() || line.startsWith(prefix));
        const formatted = lines
          .map(line => {
            if (!line && lines.length > 1) return line;
            if (remove && line) return line.slice(prefix.length);
            return prefix + line.replace(/^(?:#{1,3}\s+|[-*]\s+\[[ xX]\]\s*|[-*]\s+)/, '');
          })
          .join('\n');
        replaceText(formatted, from, to, start === end ? formatted.length : 0);
      } else if (kind === 'link') {
        const label = selection.replace(/\s+/g, ' ').replace(/[\[\]]/g, '') || 'link text';
        const placeholder = 'https://example.com';
        const text = '[' + label + '](' + placeholder + ')';
        replaceText(
          text,
          start,
          end,
          selection ? label.length + 3 : 1,
          selection ? text.length - 1 : label.length + 1
        );
      } else if (Object.hasOwn(marks, kind)) {
        const [mark, placeholder] = marks[kind];
        const delimited = (left, right) => {
          if (!left.endsWith(mark) || !right.startsWith(mark)) return false;
          if (kind !== 'italic') return true;
          return left.match(/\*+$/)[0].length % 2 === 1 && right.match(/^\*+/)[0].length % 2 === 1;
        };
        if (delimited(value.slice(0, start), value.slice(end))) {
          replaceText(selection, start - mark.length, end + mark.length);
          return;
        }
        if (selection.length > 2 * mark.length && delimited(selection, selection)) {
          replaceText(selection.slice(mark.length, -mark.length), start, end);
          return;
        }
        const valueToFormat = selection || placeholder;
        const formatted = valueToFormat
          .split('\n')
          .map(line => (line.trim() ? mark + line + mark : line))
          .join('\n');
        const multiLine = formatted.includes('\n');
        replaceText(
          formatted,
          start,
          end,
          multiLine ? 0 : mark.length,
          multiLine ? formatted.length : formatted.length - mark.length
        );
      }
    }
    function tableGrid(focusRow = 0, focusColumn = 0) {
      const panel = $('ntTableEditor');
      const { rows, divider } = tableDraft;
      panel.innerHTML =
        '<legend>' +
        (tableDraft.existing ? 'Edit table' : 'Insert table') +
        '</legend>' +
        '<div class="nt-table-scroll"><table aria-label="Table cells"><tbody>' +
        rows
          .map(
            (row, r) =>
              '<tr>' +
              row
                .map((value, c) => {
                  const tag = r === 0 ? 'th' : 'td';
                  return (
                    '<' +
                    tag +
                    '><input data-nt-row="' +
                    r +
                    '" data-nt-column="' +
                    c +
                    '" aria-label="' +
                    (r === 0 ? 'Header' : 'Row ' + r) +
                    ', column ' +
                    (c + 1) +
                    '" placeholder="' +
                    (r === 0 ? 'Column ' + (c + 1) : '') +
                    '" value="' +
                    esc(value) +
                    '"></' +
                    tag +
                    '>'
                  );
                })
                .join('') +
              '</tr>'
          )
          .join('') +
        '</tbody></table></div>' +
        '<div class="nt-actions">' +
        btn('table-row', 'Add row', rows.length >= 100 ? 'disabled' : '') +
        btn('table-column', 'Add column', divider.length >= 20 ? 'disabled' : '') +
        btn('table-remove-row', 'Remove last row', rows.length === 1 ? 'disabled' : '') +
        btn('table-remove-column', 'Remove last column', divider.length === 1 ? 'disabled' : '') +
        btn('table-cancel', 'Cancel') +
        btn(
          'table-apply',
          tableDraft.existing ? 'Apply changes' : 'Insert table',
          '',
          'nt-primary'
        ) +
        '</div>';
      panel
        .querySelector(`[data-nt-row="${focusRow}"][data-nt-column="${focusColumn}"]`)
        ?.focus({ preventScroll: true });
    }
    function openTable() {
      const body = $('ntBody');
      const grid = E.tableAt(body.value, body.selectionStart);
      if (grid && (grid.rows.length > 100 || grid.divider.length > 20)) {
        status('This table can be edited in the note text.', true);
        return;
      }
      tableDraft = {
        from: grid?.from ?? body.selectionStart,
        to: grid?.to ?? body.selectionEnd,
        rows: grid?.rows || [
          ['Column 1', 'Column 2'],
          ['', ''],
          ['', ''],
        ],
        divider: grid?.divider || ['---', '---'],
        existing: !!grid,
      };
      $('ntTableEditor').hidden = false;
      body.disabled = true;
      for (const control of $('ntEditorForm').querySelectorAll(
        '[data-nt="format"], #ntPreviewButton'
      ))
        control.disabled = true;
      tableGrid();
    }
    function closeTable() {
      tableDraft = null;
      $('ntTableEditor').replaceChildren();
      $('ntTableEditor').hidden = true;
      $('ntBody').disabled = false;
      for (const control of $('ntEditorForm').querySelectorAll(
        '[data-nt="format"], #ntPreviewButton'
      ))
        control.disabled = false;
      $('ntBody').focus({ preventScroll: true });
    }
    function applyTable() {
      const { rows, divider, from, to, existing } = tableDraft;
      const body = $('ntBody');
      const rowText = row =>
        '| ' +
        row
          .map(cell => cell.replace(/\\.|\|/g, token => (token === '|' ? '\\|' : token)))
          .join(' | ') +
        ' |';
      const text = [rows[0], divider, ...rows.slice(1)].map(rowText).join('\n');
      const before = !existing && from && !body.value.slice(0, from).endsWith('\n') ? '\n\n' : '';
      const after = !existing && to < body.value.length && body.value[to] !== '\n' ? '\n\n' : '';
      if (!replaceText(before + text + after, from, to)) return false;
      closeTable();
      return true;
    }
    function resizeTable(action) {
      const { rows, divider } = tableDraft;
      if (action === 'table-row' && rows.length < 100) {
        rows.push(Array(divider.length).fill(''));
        tableGrid(rows.length - 1, 0);
      } else if (action === 'table-column' && divider.length < 20) {
        divider.push('---');
        rows.forEach(row => row.push(''));
        tableGrid(0, divider.length - 1);
      } else if (action === 'table-remove-row' && rows.length > 1) {
        rows.pop();
        tableGrid(rows.length - 1, 0);
      } else if (action === 'table-remove-column' && divider.length > 1) {
        divider.pop();
        rows.forEach(row => row.pop());
        tableGrid(0, divider.length - 1);
      }
    }
    function exportDraft() {
      read();
      const n = editor.draft,
        file =
          (n.title || 'Untitled-note')
            .replace(/[^\p{L}\p{N} _-]/gu, '')
            .trim()
            .slice(0, 80) || 'Note';
      a.download(
        '# ' + (n.title || 'Untitled note') + '\n\n' + n.body,
        file + '.md',
        'text/markdown;charset=utf-8'
      );
    }
    async function handle(el) {
      guard();
      const action = el.dataset.nt,
        id = el.dataset.id;
      if (action === 'new') open('', '', el.classList?.contains('nt-day-quick'));
      if (action === 'meeting') open('', 'meeting');
      if (action === 'open') readNote(id);
      if (action === 'edit' && a.can('notes', 'edit')) open(id);
      if (action === 'library') a.navigate('notes');
      if (action === 'filter') {
        if (filter !== el.dataset.filter) selectedNotes.clear();
        filter = el.dataset.filter;
        paintList(true);
      }
      if (action === 'select-mode' && canSelect()) {
        selecting = !selecting;
        selectedNotes.clear();
        paintList(true);
      }
      if (action === 'select-all' && selecting && canSelect()) {
        const rows = matchingNotes();
        if (rows.length === selectedNotes.size) selectedNotes.clear();
        else selectedNotes = new Set(rows.map(note => note.id));
        paintSelection(document.querySelector('.nt-workspace'), rows.length);
      }
      if (action === 'delete-selected' && selecting && selectedNotes.size)
        return deleteNotes([...selectedNotes], filter === 'trash');
      if (action === 'pin') flag(id, 'pinned');
      if (action === 'restore') flag(id, 'trashed');
      if (action === 'delete-permanently') return deleteNotes([id], true);
      if (action === 'book-new') notebookEditor();
      if (action === 'book-edit') notebookEditor(notebookId);
      if (!editor) return;
      if (action === 'close') close();
      if (action === 'save') flush();
      if (action === 'format') format(el.dataset.format);
      if (tableDraft && action.startsWith('table-')) {
        if (action === 'table-apply') applyTable();
        else if (action === 'table-cancel') closeTable();
        else resizeTable(action);
      }
      if (action === 'preview') preview();
      if (action === 'focus') {
        const on = $('notesRoom').classList.toggle('nt-focus');
        el.setAttribute('aria-pressed', String(on));
        el.textContent = on ? '↙ Shrink editor' : '⤢ Expand editor';
      }
      if (action === 'export') exportDraft();
      if (action === 'save-copy') {
        read();
        editor.draft.id = E.uid();
        editor.draft.createdAt = new Date().toISOString();
        editor.draft.history = [];
        editor.base = null;
        editor.dirty = true;
        flush();
      }
      if (action === 'history') {
        if (tableDraft) closeTable();
        const version = editor.draft.history.find(v => v.id === id);
        if (version) {
          $('ntTitle').value = version.title;
          $('ntBody').value = version.body;
          if (!$('ntPreview').hidden) $('ntPreview').innerHTML = E.markdown(version.body);
          dirty();
        }
      }
      if (action === 'trash') {
        const noteId = editor.draft.id;
        if (!close()) return;
        if (store().notes.some(n => n.id === noteId)) {
          flag(noteId, 'trashed');
          a.tell('Note moved to Trash. You can restore it in Notes.');
        }
      }
    }
    function mount() {
      sync();
      if (!allowed()) return;
      paintList();
      const actions = document.querySelector('.my-day-page .md-hero-actions');
      if (actions && !actions.querySelector('[data-nt]'))
        actions.insertAdjacentHTML(
          'beforeend',
          btn('new', icon('pen') + ' Quick note', '', 'nt-day-quick')
        );
      saveStatus();
    }
    document.addEventListener('click', event => {
      const el = event.target.closest('[data-nt]');
      if (!el) return;
      event.preventDefault();
      void handle(el).catch(err => {
        if (editor) status(err.message, true);
        else a.tell(err.message, true);
      });
    });
    document.addEventListener('input', event => {
      const cell = event.target.closest('#ntTableEditor [data-nt-row]');
      if (cell && tableDraft) {
        tableDraft.rows[cell.dataset.ntRow][cell.dataset.ntColumn] = cell.value;
        return;
      }
      if (event.target.id === 'ntSearch') {
        query = event.target.value;
        paintList();
      }
      if (
        event.target.closest('#ntEditorForm') &&
        event.target.matches('input:not([type="checkbox"]), textarea')
      )
        dirty();
    });
    document.addEventListener('change', event => {
      const el = event.target;
      if (el.hasAttribute('data-nt-select-note')) {
        if (!sync() || !selecting || !canSelect()) return;
        const rows = matchingNotes(),
          id = el.dataset.ntSelectNote;
        if (!rows.some(note => note.id === id)) return;
        if (el.checked) selectedNotes.add(id);
        else selectedNotes.delete(id);
        paintSelection(el.closest('.nt-workspace'), rows.length);
        return;
      }
      if (el.id === 'ntNotebook') {
        notebookId = el.value;
        paintList(true);
      }
      if (el.id === 'ntSort') {
        sort = el.value;
        paintList(true);
      }
      if (!sync() || !editor) return;
      if (el.id === 'ntProject') {
        editor.draft.projectId = el.value;
        editor.draft.companyIds = [];
        companyFields();
      }
      if (el.closest('#ntEditorForm') && el.matches('select, input[type="checkbox"]')) dirty();
      if (el.hasAttribute('data-nt-check')) {
        const lines = $('ntBody').value.split('\n'),
          i = +el.dataset.ntCheck;
        lines[i] = lines[i].replace(/^(\s*- \[)[ xX](\])/, '$1' + (el.checked ? 'x' : ' ') + '$2');
        $('ntBody').value = lines.join('\n');
        dirty();
      }
    });
    document.addEventListener('submit', event => {
      if (event.target.id === 'ntEditorForm') {
        event.preventDefault();
        if (!tableDraft || applyTable()) flush();
      }
      if (event.target.id === 'ntBookForm') {
        event.preventDefault();
        try {
          guard();
          if (event.target.dataset.owner !== owner) throw Error('The account changed.');
          const form = event.target;
          let book;
          const ok = a.mutate(d => {
            book = E.notebook(d, form.dataset.id, form.elements.name.value);
          });
          if (ok) {
            notebookId = book.id;
            a.closeModal();
            paintList(true);
            a.tell('Notebook saved.');
          }
        } catch (err) {
          a.tell(err.message, true);
        }
      }
    });
    document.addEventListener('keydown', event => {
      if (
        !editor ||
        event.defaultPrevented ||
        event.isComposing ||
        !event.target.closest?.('#notesRoom')
      )
        return;
      if (
        tableDraft &&
        event.key === 'Enter' &&
        event.target.matches('[data-nt-row]') &&
        !event.ctrlKey &&
        !event.metaKey
      ) {
        event.preventDefault();
        const { ntRow, ntColumn } = event.target.dataset;
        $('ntTableEditor')
          .querySelector(`[data-nt-row="${Number(ntRow) + 1}"][data-nt-column="${ntColumn}"]`)
          ?.focus();
        return;
      }
      if (!(event.ctrlKey || event.metaKey) || event.getModifierState('AltGraph')) return;
      const key = (event.code?.match(/^(?:Key|Digit)([A-Z0-9])$/)?.[1] || event.key).toLowerCase();
      if (key === 's' && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        if (!tableDraft || applyTable()) flush();
      } else if (event.target.id === 'ntBody') {
        const chord = (event.altKey ? 'alt+' : '') + (event.shiftKey ? 'shift+' : '') + key;
        const action = formats.find(([, , , shortcut]) => shortcut.toLowerCase() === chord);
        if (!action) return;
        event.preventDefault();
        if (!event.repeat) format(action[0]);
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && editor) flush();
    });
    root.addEventListener('beforeunload', event => {
      if (editor?.dirty && !flush()) {
        event.preventDefault();
        event.returnValue = '';
      }
    });
    root.setInterval(() => {
      sync();
      saveStatus();
    }, 1500);
    a.reading?.register('personal-note', {
      group: 'notes',
      title: id => findNote(id)?.title,
      open: readNote,
    });
    return {
      render,
      patchRender,
      sync,
      mount,
      open,
      close,
      flush,
      handle,
      hasDraft: () => !!editor?.dirty,
    };
  }
  root.WorkHubNotes = { install };
})(window);
