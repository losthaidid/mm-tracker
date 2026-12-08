/** Local template library and Studio controls for the format-preserving Word editor. */
(function (root) {
  'use strict';

  const E = root.WorkHubFdsEngine;
  const doc = root.document;
  const esc = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const id = () => root.crypto.randomUUID();
  const button = (op, label, extra = '') =>
    '<button type="button" data-fds="' + op + '" ' + extra + '>' + esc(label) + '</button>';
  const label = (value, max = 64) => value.trim().replace(/\s+/g, ' ').slice(0, max);
  const metadata = item => ({
    id: item.id,
    kind: item.kind,
    name: item.name,
    savedAt: item.savedAt,
    owner: item.owner,
    blockType: item.blockType,
  });
  let connection;
  function database() {
    if (connection) return connection;
    connection = new Promise((resolve, reject) => {
      if (!root.indexedDB) {
        reject(Error('This browser cannot save templates or drafts on this device.'));
        return;
      }
      const request = root.indexedDB.open('workhub-fds-builder', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        db.createObjectStore('items');
        db.createObjectStore('catalog', { keyPath: ['owner', 'id'] }).createIndex('owner', 'owner');
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          connection = null;
        };
        resolve(db);
      };
      request.onerror = request.onblocked = () =>
        reject(Error('FDS storage could not be opened. Reload or close other WorkHub tabs.'));
    }).catch(error => {
      connection = null;
      throw error;
    });
    return connection;
  }
  async function stored(owner, kind, key, record) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const writing = kind === 'save' || kind === 'delete';
      const tx = db.transaction(['items', 'catalog'], writing ? 'readwrite' : 'readonly');
      const items = tx.objectStore('items');
      const catalog = tx.objectStore('catalog');
      const compound = [owner, key];
      let result, message;
      if (kind === 'list' || kind === 'save') {
        const request = catalog.index('owner').getAll(owner);
        request.onsuccess = () => {
          result = request.result;
          if (kind === 'list') return;
          const blocks = record.kind === 'block';
          const category = result.filter(item => (item.kind === 'block') === blocks);
          if (category.length >= (blocks ? 50 : 12) && !category.some(item => item.id === key)) {
            message = blocks
              ? 'Keep up to 50 reusable FDS blocks on this device.'
              : 'Keep up to 12 saved FDS templates and drafts on this device.';
            tx.abort();
            return;
          }
          items.put(record, compound);
          catalog.put(metadata(record));
        };
      } else if (kind === 'read') {
        const request = items.get(compound);
        request.onsuccess = () => {
          result = request.result;
        };
      } else {
        items.delete(compound);
        catalog.delete(compound);
      }
      tx.oncomplete = () => resolve(result);
      tx.onabort = tx.onerror = () =>
        reject(Error(message || 'FDS storage is full or unavailable on this device.'));
    });
  }
  const option = (key, name, selected) =>
    '<option value="' +
    esc(key) +
    '"' +
    (selected === key ? ' selected' : '') +
    '>' +
    esc(name) +
    '</option>';

  function install(a) {
    const canRun = () => !!a.owner() && a.can('studio', 'run');
    const canExport = () => canRun() && a.can('studio', 'export');
    const host = () => doc.getElementById('fdsBuilder');
    const canPreview = () => canRun() && !doc.body.classList.contains('hub-private');
    const preview = root.WorkHubFdsPreview?.create({
      context: () => a.owner(),
      valid: () => canPreview() && a.active(),
      canDrive: () => canExport() && a.can('files', 'create') && a.can('files', 'export'),
      driveReady: () => !!a.driveIdentity?.(),
      driveAccount: () => a.driveIdentity?.()?.id || '',
      driveEmail: () => a.driveIdentity?.()?.email || '',
      convert: a.previewWordPdf,
      tell: message => a.tell?.(message, true),
    });

    let owner = '',
      epoch = 0,
      saved = [],
      storageNote = '';
    let template = null,
      changes = E.empty(),
      sourceName = '',
      outputName = '',
      draftId = '',
      sourceTemplateId = '';
    let target = '',
      rowKey = '',
      savedKey = '',
      status = '',
      error = false,
      busy = false;
    let selectedPicture = null,
      previewUrl = '',
      previewToken = 0;
    let listStarted = false,
      dirty = false;
    let lastClear = [];
    let blockKey = '';
    const content = root.WorkHubFdsClear;
    const clearPicker = content?.create(
      () => canPreview() && a.active() && owner === a.owner() && !!template && !busy
    );

    function releasePicture() {
      previewToken++;
      if (previewUrl) root.URL.revokeObjectURL(previewUrl);
      previewUrl = '';
    }
    function check(account, serial) {
      if (!canRun() || account !== a.owner() || owner !== account || serial !== epoch)
        throw Error('The WorkHub account changed while the document was open.');
    }
    async function updateLibrary(account, serial) {
      try {
        const items = await stored(account, 'list');
        check(account, serial);
        saved = items.sort((a, b) => b.savedAt - a.savedAt);
        storageNote = '';
      } catch (e) {
        if (account !== owner || serial !== epoch) return;
        storageNote = e.message;
      }
      patchLibrary();
    }
    function sync() {
      preview?.sync();
      clearPicker?.sync();
      const disabled = busy || !canPreview();
      for (const control of host()?.querySelectorAll(
        '[data-fds="preview"], [data-fds="clear-content"], [data-fds="undo-clear"]'
      ) || [])
        control.disabled = disabled;
      const current = canRun() ? a.owner() : '';
      if (current !== owner) {
        releasePicture();
        owner = current;
        epoch++;
        listStarted = false;
        template = selectedPicture = null;
        saved = [];
        changes = E.empty();
        lastClear = [];
        sourceName =
          outputName =
          draftId =
          sourceTemplateId =
          target =
          rowKey =
          savedKey =
          status =
          storageNote =
            '';
        dirty = busy = error = false;
      }
      if (!a.active() && previewUrl) releasePicture();
      if (a.active() && owner && !listStarted) {
        listStarted = true;
        void updateLibrary(owner, epoch);
      }
    }
    function library() {
      const documents = saved.filter(item => item.kind !== 'block');
      if (!documents.length && !storageNote)
        return '<p class="fds-help">Save a template to reuse it here. Saved templates and drafts are stored in this browser.</p>';
      return (
        (storageNote ? '<p class="fds-help">' + esc(storageNote) + '</p>' : '') +
        (documents.length
          ? '<div class="fds-controls"><label>Saved on this device<select id="fdsSaved">' +
            option('', 'Choose a saved template or draft', savedKey) +
            documents
              .map(item =>
                option(
                  item.id,
                  (item.kind === 'draft' ? 'Draft · ' : 'Template · ') + item.name,
                  savedKey
                )
              )
              .join('') +
            '</select></label><div class="actions">' +
            button('open-saved', 'Open', savedKey && !busy ? '' : 'disabled') +
            button('delete-saved', 'Delete', savedKey && !busy ? '' : 'disabled') +
            '</div></div>'
          : '')
      );
    }
    function patchLibrary() {
      const region = host()?.querySelector('[data-fds-library]');
      if (region) region.innerHTML = library();
    }
    const targetOptions = () => {
      const menu = (label, items, describe) =>
        items.length
          ? '<optgroup label="' +
            label +
            '">' +
            items.map(item => option(item.id, describe(item), target)).join('') +
            '</optgroup>'
          : '';
      return (
        menu('Text sections', template.sections, item => item.label) +
        menu(
          'Tables in document order',
          template.tables,
          item =>
            'Table ' +
            item.position +
            ' · ' +
            item.label +
            (item.parent ? ' (nested in ' + 'table ' + item.parent.slice(1) + ')' : '')
        ) +
        menu(
          'Pictures in document order',
          template.pictures,
          item => 'Picture ' + (Number(item.id.slice(1)) + 1) + ' · ' + item.context
        )
      );
    };
    function fieldValue(field, addedId = '') {
      const key = addedId ? E.addedField(addedId, field) : field.id;
      return changes.values[key] ?? (addedId ? '' : field.value);
    }
    function textFields(fields, addedId = '') {
      if (!fields.length) return '<p class="fds-help">No editable text here.</p>';
      return fields
        .map((field, i) => {
          const key = addedId ? E.addedField(addedId, field) : field.id;
          const value = fieldValue(field, addedId);
          const part =
            field.parts > 1 ? ' · format ' + (field.index + 1) + ' of ' + field.parts : '';
          return (
            '<label class="fds-field">Text ' +
            (i + 1) +
            part +
            '<textarea class="hub-sensitive" maxlength="' +
            E.MAX_TEXT +
            '" data-fds-field="' +
            esc(key) +
            '" rows="' +
            (value.length > 120 || value.includes('\n') ? 4 : 2) +
            '" spellcheck="true">' +
            esc(value.startsWith('\n') ? '\n' + value : value) +
            '</textarea></label>'
          );
        })
        .join('');
    }
    function rowOptions(table) {
      return table.rows
        .flatMap(row => {
          const caption = label(
            row.cells
              .map(cell =>
                cell.fields.length
                  ? cell.fields.map(field => fieldValue(field)).join(' ')
                  : cell.text
              )
              .filter(Boolean)
              .join(' · ')
          );
          const name = 'Row ' + (row.index + 1) + (caption ? ' · ' + caption : '');
          const base = option(
            row.id,
            name + (changes.omitted.includes(row.id) ? ' (omitted)' : ''),
            rowKey
          );
          return [
            base,
            ...changes.added
              .filter(record => record.rowId === row.id)
              .map((record, i) =>
                option(record.id, 'Added after row ' + (row.index + 1) + ' · ' + (i + 1), rowKey)
              ),
          ];
        })
        .join('');
    }
    function tableEditor(table) {
      if (!table.rows.length) return '<p>This table has no editable rows.</p>';
      const added = changes.added.find(record => record.id === rowKey);
      let row = table.rows.find(element => element.id === (added?.rowId || rowKey));
      if (!row) {
        row = table.rows[0];
        rowKey = row.id;
      }
      const omitted = changes.omitted.includes(row.id) && !added;
      const pane = omitted
        ? '<p>This row is omitted from the export.</p>'
        : '<div class="fds-cells">' +
          row.cells
            .map(
              (cell, i) =>
                '<fieldset class="fds-cell"><legend>Cell ' +
                (i + 1) +
                '</legend>' +
                textFields(cell.fields, added?.id) +
                cell.nested
                  .map(next =>
                    button(
                      'jump',
                      'Open nested table ' + next.slice(1),
                      'data-target="' + next + '"'
                    )
                  )
                  .join('') +
                '</fieldset>'
            )
            .join('') +
          '</div>';
      const actions = added
        ? button('remove-added', 'Remove added row')
        : row.copyable
          ? button(
              'add-row',
              'Add a row with this format',
              changes.added.length < E.MAX_ROWS ? '' : 'disabled'
            ) + button('toggle-row', omitted ? 'Restore this row' : 'Omit this row from export')
          : '';
      return (
        '<div class="fds-controls"><label>Table row<select id="fdsRow">' +
        rowOptions(table) +
        '</select></label><div class="actions">' +
        actions +
        '</div></div>' +
        (row.index === 0
          ? '<p class="fds-help">Edit the heading text in each cell. The column widths and heading styles come from the template.</p>'
          : '') +
        pane
      );
    }
    function imageEditor(picture) {
      const w = (picture.width / 360000).toFixed(1);
      const h = (picture.height / 360000).toFixed(1);
      return (
        '<div class="fds-image"><div class="fds-picture-box"><img alt="Selected picture" hidden data-fds-preview></div>' +
        '<div><p class="fds-help">Template picture size ' +
        w +
        ' × ' +
        h +
        ' cm. ' +
        'The replacement is fitted inside this frame.</p>' +
        '<label>Replacement picture<input type="file" id="fdsPicture" accept="image/png,image/jpeg,.png,.jpg,.jpeg"' +
        (busy ? ' disabled' : '') +
        '></label>' +
        (Object.hasOwn(changes.images, picture.id)
          ? button('reset-picture', 'Use original picture')
          : '') +
        '<p data-fds-image-note class="fds-help" role="status">' +
        (changes.images[picture.id] === null
          ? 'Picture cleared. The frame stays in the document.'
          : '') +
        '</p></div></div>'
      );
    }
    function blockTarget() {
      const section = template.sections.find(item => item.id === target);
      if (section)
        return {
          type: 'text',
          rows: [section.fields.map(field => ({ field, id: '' }))],
          pattern: [section.fields.length],
        };
      const table = template.tables.find(item => item.id === target);
      if (!table) return null;
      const rows = table.rows
        .filter(row => !row.header && row.index !== 0)
        .flatMap(row => {
          const map = id => ({
            fields: row.cells.flatMap(cell => cell.fields.map(field => ({ field, id }))),
            pattern: row.cells.map(cell => cell.fields.length),
          });
          return [
            ...(!changes.omitted.includes(row.id) ? [map('')] : []),
            ...changes.added.filter(entry => entry.rowId === row.id).map(entry => map(entry.id)),
          ];
        });
      return {
        type: 'table',
        rows: rows.map(row => row.fields),
        pattern: rows.map(row => row.pattern),
      };
    }
    function blockControls() {
      const current = blockTarget();
      if (!current?.rows.some(row => row.length)) return '';
      const blocks = saved.filter(item => item.kind === 'block' && item.blockType === current.type);
      if (!blocks.some(item => item.id === blockKey)) blockKey = '';
      return (
        '<fieldset class="fds-content-blocks"><legend>Reusable content blocks</legend>' +
        '<label>New block name<input id="fdsBlockName" maxlength="64"></label>' +
        button('save-block', 'Save current content as block') +
        (blocks.length
          ? '<label>Saved block<select id="fdsBlock">' +
            option('', 'Choose a block', blockKey) +
            blocks.map(block => option(block.id, block.name, blockKey)).join('') +
            '</select></label>' +
            button('apply-block', 'Apply to this section', blockKey ? '' : 'disabled') +
            button('delete-block', 'Delete saved block', blockKey ? '' : 'disabled')
          : '') +
        (current.type === 'table'
          ? '<p class="fds-help">Blocks use data rows. Column headings and table formatting stay in the template.</p>'
          : '') +
        '</fieldset>'
      );
    }
    function editor() {
      if (!template) return '';
      const table = template.tables.find(item => item.id === target);
      const section = template.sections.find(item => item.id === target);
      const picture = template.pictures.find(item => item.id === target);
      selectedPicture = picture || null;
      const pane = table
        ? tableEditor(table)
        : section
          ? textFields(section.fields)
          : picture
            ? imageEditor(picture)
            : '<p>This document has no supported content slots.</p>';
      const aside = template.pictures.length
        ? 'Images can be replaced in the template’s existing picture frames.'
        : 'To give this template an image slot, add a picture in Word at the intended position and upload it again.';
      return (
        '<section class="hub-card fds-panel"><div class="fds-controls"><label>Edit section, table, or picture' +
        '<select id="fdsTarget" class="hub-sensitive">' +
        targetOptions() +
        '</select></label></div>' +
        '<p class="fds-help">Each text box uses the template’s original formatting. ' +
        aside +
        '</p>' +
        '<div class="fds-slots">' +
        pane +
        blockControls() +
        '</div></section>'
      );
    }
    function summary() {
      if (!template) return '';
      return (
        template.tables.length +
        ' tables · ' +
        template.pictures.length +
        ' picture slots' +
        (dirty ? ' · Unsaved draft' : '')
      );
    }
    function render() {
      const enabled = canRun();
      return (
        '<section id="fdsBuilder" class="fds-builder hub-sensitive" data-access-feature="studio"' +
        ' data-fds-owner="' +
        esc(owner) +
        '"><div class="fds-heading"><h2>FDS Builder</h2>' +
        '<p>Fill an existing Word template and download an editable .docx using its original layout.</p></div>' +
        (!enabled
          ? '<p>Studio Run access is required to use this tool.</p></section>'
          : '<section class="hub-card fds-panel"><div class="fds-controls"><label>Word template (.docx)' +
            '<input type="file" id="fdsInput" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"' +
            (busy ? ' disabled' : '') +
            '></label><div data-fds-library>' +
            library() +
            '</div></div>' +
            (template
              ? '<div class="fds-document"><div><strong>' +
                esc(sourceName) +
                '</strong><p class="fds-help" data-fds-summary>' +
                summary() +
                '</p></div><label>Export filename' +
                '<input id="fdsName" maxlength="130" value="' +
                esc(outputName) +
                '"></label><div class="actions">' +
                button('save-template', 'Save template', busy ? 'disabled' : '') +
                button('save-draft', 'Save draft', busy ? 'disabled' : '') +
                (clearPicker
                  ? button(
                      'clear-content',
                      'Clear content',
                      busy || !canPreview() ? 'disabled' : ''
                    )
                  : '') +
                (lastClear.length
                  ? button('undo-clear', 'Undo last clear', busy || !canPreview() ? 'disabled' : '')
                  : '') +
                (preview
                  ? button('preview', 'Preview Document', busy || !canPreview() ? 'disabled' : '')
                  : '') +
                button(
                  'download',
                  'Download Word',
                  busy || !canExport() ? 'disabled' : 'class="primary"'
                ) +
                '</div></div><p class="fds-help">Word may refresh fields such as the filename, date, and page numbers when you open the export.</p>'
              : '') +
            '<p data-fds-status role="status" class="' +
            (error ? 'fds-error' : 'fds-help') +
            '">' +
            esc(status) +
            '</p></section>' +
            editor() +
            '</section>')
      );
    }
    function show(message, failure = false) {
      status = message;
      error = failure;
      const node = host()?.querySelector('[data-fds-status]');
      if (!node) return;
      node.textContent = status;
      node.className = failure ? 'fds-error' : 'fds-help';
    }
    function paint() {
      const page = host();
      if (!page || !a.active()) return;
      const shell = doc.createElement('template');
      shell.innerHTML = render();
      page.replaceWith(shell.content.firstElementChild);
      mountPicture();
    }
    function markChanged() {
      dirty = true;
      const node = host()?.querySelector('[data-fds-summary]');
      if (node) node.textContent = summary();
    }
    function mountPicture() {
      releasePicture();
      const node = host()?.querySelector('[data-fds-preview]');
      const picture = selectedPicture;
      if (!node || !picture || !template || !a.active()) return;
      const current = previewToken;
      const source = changes.images[picture.id];
      if (source === null) return;
      Promise.resolve(source || E.originalImage(template, picture))
        .then(blob => {
          if (!node.isConnected || current !== previewToken || !canRun()) return;
          previewUrl = root.URL.createObjectURL(blob);
          node.src = previewUrl;
          node.hidden = false;
        })
        .catch(() => {
          if (node.isConnected)
            host().querySelector('[data-fds-image-note]').textContent =
              'Picture preview is unavailable.';
        });
    }
    function replaced(next, name, snapshot = null, key = '') {
      template = next;
      sourceName = name;
      outputName = snapshot?.outputName || name.replace(/\.docx$/i, '');
      changes = snapshot?.changes || E.empty();
      lastClear = [];
      draftId = snapshot ? key : '';
      blockKey = '';
      sourceTemplateId = snapshot ? snapshot.sourceTemplateId || '' : key;
      target = next.tables[0]?.id || next.sections[0]?.id || next.pictures[0]?.id || '';
      rowKey = '';
      dirty = false;
    }
    async function keepDraft() {
      return (
        !dirty ||
        root.WorkHubDialogs.confirm(
          'Open a different document? Save the current draft first if you want to keep these changes.'
        )
      );
    }
    function safeFilename(value) {
      return (
        value
          .trim()
          .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
          .replace(/\.docx$/i, '')
          .replace(/[. ]+$/, '') || 'FDS'
      );
    }
    async function perform(op, arg) {
      if (!canRun() || !a.active() || busy) return;
      if (['download', 'save-template', 'save-draft', 'image'].includes(op) && !template) return;
      const account = owner;
      const serial = epoch;
      busy = true;
      for (const control of host()?.querySelectorAll('button, input, select, textarea') || [])
        control.disabled = true;
      try {
        if (op === 'upload') {
          if (!(await keepDraft())) return;
          check(account, serial);
          if (!/\.docx$/i.test(arg.name) || !arg.size || arg.size > E.MAX_FILE)
            throw Error('Choose a Word .docx template up to 25 MB.');
          show('Opening the Word template…');
          const next = await E.open(await arg.arrayBuffer());
          check(account, serial);
          savedKey = '';
          replaced(next, arg.name);
          show('Template opened. Select a section, table, or picture to edit.');
        } else if (op === 'open-saved') {
          if (!savedKey || !(await keepDraft())) return;
          const key = savedKey;
          show('Opening the saved document…');
          const record = await stored(account, 'read', key);
          if (!record) throw Error('This saved item could not be found.');
          const next = await E.open(record.bytes);
          check(account, serial);
          replaced(next, record.sourceName, record.kind === 'draft' ? record : null, key);
          show(
            record.kind === 'draft'
              ? 'Draft opened.'
              : 'New document started from the saved template.'
          );
        } else if (op === 'save-template' || op === 'save-draft') {
          const isDraft = op === 'save-draft';
          if (
            !isDraft &&
            saved.some(item => item.kind === 'template' && item.id === sourceTemplateId)
          ) {
            show('This original template is already saved. Choose Save draft to keep the changes.');
            return;
          }
          const fileName = safeFilename(outputName);
          const key = isDraft ? draftId || id() : id();
          const record = {
            owner: account,
            id: key,
            kind: isDraft ? 'draft' : 'template',
            name: isDraft ? fileName : sourceName.replace(/\.docx$/i, ''),
            savedAt: Date.now(),
            sourceName,
            bytes: template.bytes,
          };
          if (isDraft) Object.assign(record, { outputName, changes, sourceTemplateId });
          await stored(account, 'save', key, record);
          check(account, serial);
          if (isDraft) {
            draftId = key;
            dirty = false;
          } else sourceTemplateId = key;
          savedKey = key;
          await updateLibrary(account, serial);
          show(isDraft ? 'Draft saved on this device.' : 'Original template saved on this device.');
        } else if (op === 'delete-saved') {
          const key = savedKey;
          const item = saved.find(value => value.id === key);
          if (
            !item ||
            !(await root.WorkHubDialogs.confirm(
              'Delete the saved ' + item.kind + ' from this browser?'
            ))
          )
            return;
          check(account, serial);
          await stored(account, 'delete', key);
          check(account, serial);
          savedKey = '';
          if (sourceTemplateId === key) sourceTemplateId = '';
          if (draftId === key) {
            draftId = '';
            markChanged();
          }
          await updateLibrary(account, serial);
          show('Saved item deleted.');
        } else if (op === 'save-block' || op === 'apply-block' || op === 'delete-block') {
          const current = blockTarget();
          if (!current) return;
          if (op === 'save-block') {
            const name = label(arg);
            if (!name) throw Error('Enter a name for this content block.');
            const values = current.rows.map(row =>
              row.map(({ field, id }) => fieldValue(field, id))
            );
            if (JSON.stringify(values).length > 250000)
              throw Error('This content block is too large.');
            const key = id();
            await stored(account, 'save', key, {
              owner: account,
              id: key,
              name,
              kind: 'block',
              blockType: current.type,
              values,
              pattern: current.pattern,
              savedAt: Date.now(),
            });
            check(account, serial);
            blockKey = key;
            await updateLibrary(account, serial);
            show('Reusable content block saved.');
          } else {
            const record = await stored(account, 'read', blockKey);
            check(account, serial);
            if (!record || record.kind !== 'block' || record.blockType !== current.type)
              throw Error('Choose a compatible saved content block.');
            if (op === 'delete-block') {
              if (!(await root.WorkHubDialogs.confirm('Delete this reusable content block?')))
                return;
              check(account, serial);
              await stored(account, 'delete', record.id);
              check(account, serial);
              blockKey = '';
              await updateLibrary(account, serial);
              show('Content block deleted.');
            } else {
              if (
                record.values.length > current.rows.length ||
                record.values.some(
                  (row, i) =>
                    row.length !== current.rows[i].length ||
                    JSON.stringify(record.pattern[i]) !== JSON.stringify(current.pattern[i])
                )
              )
                throw Error(
                  'Choose a section with matching editable fields and enough data rows. For tables, add formatted rows first if needed.'
                );
              if (
                !(await root.WorkHubDialogs.confirm(
                  'Replace the matching content in this section with the saved block?'
                ))
              )
                return;
              check(account, serial);
              record.values.forEach((row, i) =>
                row.forEach((value, j) => {
                  const { field, id } = current.rows[i][j];
                  const key = id ? E.addedField(id, field) : field.id;
                  if (value === (id ? '' : field.value)) delete changes.values[key];
                  else changes.values[key] = value;
                })
              );
              markChanged();
              show('Content block applied using the destination formatting.');
            }
          }
        } else if (op === 'image') {
          show('Fitting the picture into the original frame…');
          const slot = selectedPicture;
          const image = await E.fitImage(template, slot, arg);
          check(account, serial);
          changes.images[slot.id] = image;
          markChanged();
          show('Picture fitted to the original frame.');
        } else if (op === 'download') {
          if (!canExport())
            throw Error('Studio Export access is required to download the Word document.');
          show('Preparing the Word download…');
          const bytes = await E.generate(template, changes);
          check(account, serial);
          if (!a.active() || !canExport()) return;
          a.download(bytes, safeFilename(outputName) + '.docx', E.DOCX, 'studio');
          show('Word document downloaded.');
        }
      } catch (e) {
        if (account === owner && serial === epoch)
          show(e.message || 'The document action failed.', true);
      } finally {
        if (account === owner && serial === epoch) {
          busy = false;
          paint();
        }
      }
    }

    doc.addEventListener('input', event => {
      const el = event.target;
      if (!el.closest?.('#fdsBuilder') || !canRun() || !template || busy) return;
      if (el.id === 'fdsName') {
        outputName = el.value;
        markChanged();
      } else if (el.dataset.fdsField) {
        const key = el.dataset.fdsField;
        const original = template.fields.get(key)?.value ?? '';
        if (el.value === original) delete changes.values[key];
        else changes.values[key] = el.value;
        markChanged();
      }
    });
    doc.addEventListener('change', event => {
      const el = event.target;
      if (!el.closest?.('#fdsBuilder') || !canRun() || busy) return;
      if (el.id === 'fdsInput' || el.id === 'fdsPicture') {
        if (el.files?.[0]) void perform(el.id === 'fdsInput' ? 'upload' : 'image', el.files[0]);
      } else if (el.id === 'fdsSaved') {
        savedKey = el.value;
        for (const control of host().querySelectorAll(
          '[data-fds="open-saved"],[data-fds="delete-saved"]'
        ))
          control.disabled = !savedKey;
      } else if (el.id === 'fdsBlock') {
        blockKey = el.value;
        for (const control of host().querySelectorAll(
          '[data-fds=apply-block],[data-fds=delete-block]'
        ))
          control.disabled = !blockKey;
      } else if (el.id === 'fdsTarget' || el.id === 'fdsRow') {
        blockKey = '';
        if (el.id === 'fdsTarget') {
          target = el.value;
          rowKey = '';
        } else rowKey = el.value;
        paint();
        doc.getElementById(el.id)?.focus();
      }
    });
    doc.addEventListener('click', event => {
      const el = event.target.closest?.('#fdsBuilder [data-fds]');
      if (!el || el.disabled || !canRun() || !a.active() || busy) return;
      const op = el.dataset.fds;
      if (['open-saved', 'save-template', 'save-draft', 'delete-saved', 'download'].includes(op)) {
        void perform(op);
        return;
      }
      if (!template) return;
      if (['save-block', 'apply-block', 'delete-block'].includes(op)) {
        void perform(op, doc.getElementById('fdsBlockName')?.value || '');
        return;
      }
      if (op === 'clear-content') {
        if (!canPreview()) return;
        clearPicker?.open(
          content.groups(template, changes),
          items => {
            lastClear = content.clear(changes, items);
            markChanged();
            show('Cleared ' + items.length + (items.length === 1 ? ' item.' : ' items.'));
            paint();
            host()?.querySelector('[data-fds="undo-clear"]')?.focus();
          },
          el
        );
        return;
      }
      if (op === 'undo-clear') {
        if (!canPreview()) return;
        const restored = content.undo(changes, lastClear);
        lastClear = [];
        if (restored) markChanged();
        show(
          restored
            ? 'Restored ' + restored + (restored === 1 ? ' item.' : ' items.')
            : 'The cleared items have since been changed.'
        );
        paint();
        host()?.querySelector('[data-fds="clear-content"]')?.focus();
        return;
      }
      if (op === 'preview') {
        const source = template;
        const draft = {
          values: { ...changes.values },
          added: changes.added.slice(),
          omitted: changes.omitted.slice(),
          images: { ...changes.images },
        };
        preview?.open(
          {
            name: safeFilename(outputName) + '.docx',
            bytes: () => E.generate(source, draft),
          },
          el
        );
        return;
      }
      if (op === 'jump') {
        target = el.dataset.target;
        rowKey = '';
      } else if (op === 'add-row') {
        if (!template.rows.get(rowKey)?.copyable || changes.added.length >= E.MAX_ROWS) return;
        const key = 'a' + id();
        changes.added.push({ id: key, rowId: rowKey });
        rowKey = key;
        markChanged();
      } else if (op === 'remove-added') {
        const item = changes.added.find(record => record.id === rowKey);
        if (!item) return;
        changes.added = changes.added.filter(record => record !== item);
        for (const key of Object.keys(changes.values))
          if (key.startsWith(rowKey + ':')) delete changes.values[key];
        rowKey = item.rowId;
        markChanged();
      } else if (op === 'toggle-row') {
        if (!template.rows.get(rowKey)?.copyable) return;
        if (changes.omitted.includes(rowKey))
          changes.omitted = changes.omitted.filter(key => key !== rowKey);
        else changes.omitted.push(rowKey);
        markChanged();
      } else if (op === 'reset-picture') {
        delete changes.images[selectedPicture.id];
        markChanged();
      }
      paint();
      doc.getElementById(op === 'jump' || op === 'reset-picture' ? 'fdsTarget' : 'fdsRow')?.focus();
    });
    return {
      render() {
        sync();
        return render();
      },
      sync,
      mount() {
        if (a.active() && host()?.querySelector('[data-fds-preview][hidden]')) mountPicture();
      },
      hasDraft: () => dirty,
      patchRender: () => a.active() && !!host() && canRun() && owner === a.owner(),
    };
  }

  root.WorkHubFdsBuilder = { install };
})(window);
