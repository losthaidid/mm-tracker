(function knowledgeGarden(root) {
  'use strict';
  const { escape: esc, option, matrix, references, button } = root.WorkHubLearning;
  const catalog = root.WorkHubLearning.asset('mm-101-index.json');
  const chapterFiles = new Map();
  const pageSize = 24;
  function chapterFile(c) {
    if (!c.revision) return Promise.resolve(c);
    if (chapterFiles.has(c.id)) {
      const pending = chapterFiles.get(c.id);
      chapterFiles.delete(c.id);
      chapterFiles.set(c.id, pending);
      return pending;
    }
    if (
      !/^[a-z0-9][a-z0-9-]{0,99}$/.test(c.id) ||
      !['Practitioner', 'Advanced', 'Expert'].includes(c.level)
    )
      return Promise.reject(Error('This chapter has an invalid index entry.'));
    const url =
      './learning/mm-101-chapters/' +
      c.level.toLowerCase() +
      '/' +
      c.id +
      '.json?v=' +
      encodeURIComponent(c.revision);
    const pending = Promise.resolve()
      .then(() => root.fetch(url, { credentials: 'same-origin' }))
      .then(async response => {
        if (!response.ok) throw Error('Chapter unavailable.');
        const full = await response.json();
        if (
          full.id !== c.id ||
          full.level !== c.level ||
          full.shelf !== c.shelf ||
          !Array.isArray(full.sections) ||
          !full.visual ||
          !Array.isArray(full.refs)
        )
          throw Error('Incomplete chapter.');
        return full;
      })
      .catch(error => {
        if (chapterFiles.get(c.id) === pending) chapterFiles.delete(c.id);
        throw error;
      });
    chapterFiles.set(c.id, pending);
    if (chapterFiles.size > 12) chapterFiles.delete(chapterFiles.keys().next().value);
    return pending;
  }
  const shelfIds = {
    Foundations: 'foundations',
    Purchasing: 'purchasing',
    'Inventory & special procurement': 'inventory',
    'Valuation & invoice verification': 'valuation',
    'Expert practice': 'expert',
  };
  const bookId = 'sap-mm-101';
  const defaults = [
    { id: bookId, name: 'SAP MM 101', parentId: '' },
    ...Object.entries(shelfIds).map(([name, key]) => ({
      id: bookId + '-' + key,
      name,
      parentId: bookId,
    })),
  ];
  const folders = h => (h.knowledgeFolders === undefined ? defaults : h.knowledgeFolders);
  function trail(list, id) {
    const path = [],
      seen = new Set();
    const byId = new Map(list.map(f => [f.id, f]));
    while (id && byId.has(id) && !seen.has(id)) {
      seen.add(id);
      const f = byId.get(id);
      path.unshift(f);
      id = f.parentId;
    }
    return path;
  }
  const validText = (s, max) =>
    typeof s === 'string' && s.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
  const validId = s => validText(s, 100) && !!s.trim();
  function validate(h) {
    const list = folders(h);
    if (!Array.isArray(list) || list.length > 256) throw Error('Use up to 256 knowledge folders.');
    const ids = new Set(),
      names = new Set();
    for (const f of list) {
      if (
        !f ||
        !validId(f.id) ||
        ids.has(f.id) ||
        !validText(f.name, 100) ||
        !f.name.trim() ||
        !validText(f.parentId, 100)
      )
        throw Error('Check the knowledge folder name or identifier.');
      const key = JSON.stringify([f.parentId, f.name.trim().toLowerCase()]);
      if (names.has(key)) throw Error('A folder with this name already exists here.');
      ids.add(f.id);
      names.add(key);
    }
    for (const f of list) {
      const path = trail(list, f.id);
      if (path[0].parentId) throw Error('Choose an existing parent folder outside this folder.');
    }
    const records = h.knowledgeChapters === undefined ? {} : h.knowledgeChapters;
    if (
      !records ||
      typeof records !== 'object' ||
      Array.isArray(records) ||
      Object.keys(records).length > 4096
    )
      throw Error('Check the knowledge chapters.');
    for (const [id, r] of Object.entries(records)) {
      if (
        !r ||
        typeof r !== 'object' ||
        Array.isArray(r) ||
        !/^[a-z0-9][a-z0-9-]{0,99}$/.test(id) ||
        ('title' in r && (!validText(r.title, 500) || !r.title.trim())) ||
        ('body' in r && !validText(r.body, 32767)) ||
        ('removed' in r && typeof r.removed !== 'boolean') ||
        ('folderId' in r && (!validText(r.folderId, 100) || (r.folderId && !ids.has(r.folderId))))
      )
        throw Error('Check the chapter title, text or folder.');
      root.WorkHubKnowledgeTools?.validate(r.relatedArticles);
    }
    for (const n of h.notes || [])
      if ('folderId' in n && (!validText(n.folderId, 100) || (n.folderId && !ids.has(n.folderId))))
        throw Error('Choose an existing folder for the knowledge note.');
  }
  const baseBody = c =>
    [c.lead, ...c.sections.map(([heading, prose]) => '## ' + heading + '\n' + prose)].join('\n\n');
  function chapterRow(h, c, ids) {
    const user = h.knowledgeChapters?.[c.id] || {};
    if (user.removed) return;
    const folderId = user.folderId ?? bookId + '-' + shelfIds[c.shelf];
    return {
      id: c.id,
      title: user.title ?? c.title,
      body: user.body ?? (c.revision ? c.lead : baseBody(c)),
      folderId: ids.has(folderId) ? folderId : '',
      level: c.level,
      source: c,
    };
  }
  function chapterRows(h) {
    const ids = new Set(folders(h).map(f => f.id));
    return catalog.rows.map(c => chapterRow(h, c, ids)).filter(Boolean);
  }
  function updateChapter(h, id, patch) {
    const rows = (h.knowledgeChapters ??= {});
    rows[id] = { ...rows[id], ...patch };
  }
  function removeFolder(h, id) {
    const old = folders(h),
      target = old.find(f => f.id === id);
    if (!target) throw Error('This folder no longer exists.');
    const parent = target.parentId;
    for (const c of chapterRows(h))
      if (c.folderId === id) updateChapter(h, c.id, { folderId: parent });
    for (const c of Object.values(h.knowledgeChapters || {}))
      if (c.folderId === id) c.folderId = parent;
    for (const n of h.notes) if (n.folderId === id) n.folderId = parent;
    const names = new Set(
      old.filter(f => f.id !== id && f.parentId === parent).map(f => f.name.trim().toLowerCase())
    );
    h.knowledgeFolders = old
      .filter(f => f.id !== id)
      .map(f => {
        if (f.parentId !== id) return f;
        let name = f.name,
          copy = 2;
        while (names.has(name.trim().toLowerCase())) {
          const suffix = ' (' + copy++ + ')';
          name = f.name.trim().slice(0, 100 - suffix.length) + suffix;
        }
        names.add(name.trim().toLowerCase());
        return { ...f, name, parentId: parent };
      });
  }
  function folderOptions(h, id) {
    return (
      option('', 'Unfiled', id) +
      folders(h)
        .map(f => [
          f.id,
          trail(folders(h), f.id)
            .map(x => x.name)
            .join(' / '),
        ])
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([v, label]) => option(v, label, id))
        .join('')
    );
  }
  const btn = (action, label, id = '', extra = '') => button('kg', action, label, id, extra);
  function exhibits(c) {
    const flow = c.flow?.length
      ? `<figure class="learn-flow"><figcaption>Follow the example</figcaption><ol>${c.flow.map(v => `<li>${esc(v)}</li>`).join('')}</ol></figure>`
      : '';
    let chart = '';
    if (c.chart) {
      const [title, unit, values] = c.chart,
        max = Math.max(1, ...values.map(v => v[1]));
      chart = `<figure class="learn-chart"><figcaption>${esc(title)}</figcaption>${values.map(([label, n]) => `<div><span>${esc(label)}</span><meter min="0" max="${max}" value="${n}" aria-label="${esc(label)}"></meter><strong>${esc(n.toLocaleString())} ${esc(unit)}</strong></div>`).join('')}</figure>`;
    }
    return flow + chart + matrix(c.visual.title, c.visual.headers, c.visual.rows);
  }
  function prose(body) {
    return body
      .split('\n\n')
      .map(part => {
        if (part.startsWith('## ')) {
          const [head, ...rest] = part.slice(3).split('\n');
          return `<h3>${esc(head)}</h3>${rest.length ? `<p>${esc(rest.join('\n'))}</p>` : ''}`;
        }
        return `<p>${esc(part)}</p>`;
      })
      .join('');
  }
  function install(a) {
    let current = '',
      identity = '',
      level = '',
      area = '',
      page = 0,
      lastFilter = '',
      editor = null;
    let scopeList, scopeRoot, descendants;
    function descendantOfCurrent(folder) {
      if (!current) return true;
      const list = folders(h());
      if (scopeList !== list || scopeRoot !== current) {
        scopeList = list;
        scopeRoot = current;
        descendants = new Set(
          list.filter(f => trail(list, f.id).some(p => p.id === current)).map(f => f.id)
        );
      }
      return descendants.has(folder);
    }
    const h = () => a.state().workhub,
      token = () => (a.ready() ? JSON.stringify([a.owner(), a.generation()]) : '');
    const can = (op = 'view') => !!token() && a.can('knowledge', op);
    const active = () => a.active() && can();
    const rememberFilters = root.WorkHubFilterMemory?.track(
      'knowledge',
      () => ({ level, area }),
      saved => ({ level, area } = saved)
    );
    function sync() {
      const next = token();
      if (next !== identity) {
        current = level = area = lastFilter = '';
        page = 0;
        identity = next;
        editor = null;
      }
      rememberFilters?.(next ? a.owner() : '', '', a.generation());
      if (current && !folders(h()).some(f => f.id === current)) current = '';
      const modal = document.querySelector('#modal[open] [data-kg-session]');
      if (
        modal &&
        (!active() ||
          modal.dataset.kgSession !== next ||
          (modal.id === 'kgEdit' && !can(editor?.action === 'add' ? 'create' : 'edit')))
      )
        a.closeModal();
      const note = document.querySelector('#modal[open] #hubNote[data-knowledge-session]');
      if (
        note &&
        (note.dataset.knowledgeSession !== next || !can(note.dataset.id ? 'edit' : 'create'))
      )
        a.closeModal();
    }
    function guard(op = 'view', expected = identity) {
      if (!active() || expected !== token() || !can(op))
        throw Error('Reopen Knowledge with permission for this action.');
    }
    function refresh() {
      if (active() && document.getElementById('kgNav')) a.render();
    }
    function inScope(folderId, query) {
      if (!query && !level && !area) return (folderId || '') === current;
      return descendantOfCurrent(folderId);
    }
    const matchesNote = (n, q) => !level && !area && inScope(n.folderId, q);
    function navigate(id) {
      current = id;
      level = area = '';
      page = 0;
      a.clearSearch();
      a.render();
      document.getElementById('kgNav')?.focus({ preventScroll: true });
    }
    function panel(query) {
      sync();
      if (!active()) return '';
      catalog.load(refresh);
      const fs = folders(h()),
        path = trail(fs, current),
        kids = fs.filter(f => f.parentId === current);
      const levels = ['Foundation', 'Practitioner', 'Advanced', 'Expert'];
      const availableAreas = [
        ...new Set(
          chapterRows(h())
            .filter(c => descendantOfCurrent(c.folderId) && (!level || c.level === level))
            .map(c => c.source.area)
            .filter(Boolean)
        ),
      ].sort();
      if (area && !availableAreas.includes(area)) area = '';
      return `<section id="kgNav" class="kg-nav" data-access-feature="knowledge" tabindex="-1" aria-label="Knowledge folders" data-kg-session="${esc(identity)}"><nav aria-label="Folder location">${btn('folder', 'Library')}${path.map(f => `<span aria-hidden="true"> / </span>${btn('folder', f.name, f.id)}`).join('')}</nav>
        <div class="kg-bar"><h3>${esc(path.at(-1)?.name || 'My library')}</h3><div class="actions">${can('create') ? btn('add', 'New folder') : ''}${current && can('edit') ? btn('rename', 'Rename folder', current) : ''}${current && can('delete') ? btn('remove-folder', 'Delete folder', current) : ''}</div></div>
        ${kids.length && !query && !level && !area ? `<div class="kg-shelves">${kids.map(f => btn('folder', f.name, f.id, 'class="kg-shelf"')).join('')}</div>` : ''}
        <div class="kg-filters"><label class="kg-level">Reading level <select id="kgLevel">${option('', 'All levels', level)}${levels.map(v => option(v, v, level)).join('')}</select></label>${availableAreas.length ? `<label class="kg-level">Subject <select id="kgArea">${option('', 'All subjects', area)}${availableAreas.map(v => option(v, v, area)).join('')}</select></label>` : ''}</div></section>`;
    }
    function cards(query) {
      const needle = query.trim().toLowerCase();
      if (!catalog.loaded)
        return {
          html: catalog.failed
            ? `<p role="status">The reading collection could not load. ${btn('retry', 'Retry chapters')}</p>`
            : '<p role="status">Loading the reading collection…</p>',
          count: 0,
        };
      const filter = JSON.stringify([current, level, area, needle]);
      if (filter !== lastFilter) {
        lastFilter = filter;
        page = 0;
      }
      const terms = needle.split(/\s+/u).filter(Boolean);
      const rows = chapterRows(h()).filter(c => {
        if (
          !inScope(c.folderId, needle) ||
          (level && c.level !== level) ||
          (area && area !== c.source.area)
        )
          return false;
        if (!terms.length) return true;
        const corpus = [
          c.title,
          c.body,
          c.level,
          c.source.shelf,
          c.source.area,
          c.source.topic,
          c.source.terms,
        ]
          .join(' ')
          .toLowerCase();
        return terms.every(term => corpus.includes(term));
      });
      const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
      page = Math.max(0, Math.min(page, lastPage));
      const start = page * pageSize,
        shown = rows.slice(start, start + pageSize);
      const pager = lastPage
        ? `<nav class="kg-pager" aria-label="Chapter results">${btn('back', 'Previous page', '', page === 0 ? 'disabled' : '')}<span role="status">Chapters ${start + 1}–${start + shown.length} of ${rows.length}</span>${btn('next', 'Next page', '', page === lastPage ? 'disabled' : '')}</nav>`
        : '';
      return {
        count: rows.length,
        html:
          shown
            .map(
              c =>
                `<article class="hub-card kg-chapter"><span class="kg-depth">${esc(c.level)}${c.source.area ? ' · ' + esc(c.source.area) : ''}</span><h3>${esc(c.title)}</h3><p>${esc(c.body.split('\n')[0].slice(0, 205))}</p>${btn('read', 'Read chapter', c.id)}</article>`
            )
            .join('') + pager,
      };
    }
    function findChapter(id) {
      const source = catalog.rows.find(r => r.id === id);
      if (source) return chapterRow(h(), source, new Set(folders(h()).map(f => f.id)));
    }
    async function openChapter(id, action, key) {
      const row = findChapter(id);
      if (!row) throw Error('This chapter no longer exists.');
      const show = c => (action === 'edit' ? edit('edit', id, c) : readChapter(c));
      if (!row.source.revision) {
        show(row);
        return;
      }
      if (action === 'read' && a.reading) {
        const header = {
          title: row.title,
          meta: row.level + ' · ' + row.source.shelf,
          pending: true,
        };
        const request = a.reading.open('knowledge-chapter', id, {
          ...header,
          html: '<section id="kgLoading"><p role="status">Loading chapter…</p></section>',
        });
        if (!request) return;
        let full;
        try {
          full = await chapterFile(row.source);
        } catch {
          a.reading.complete(request, {
            ...header,
            html: `<section id="kgLoading"><p role="status">This chapter could not load.</p>${btn('read', 'Retry chapter', id)}</section>`,
          });
          return;
        }
        const content = () => chapterContent(id, full);
        const loaded = content();
        if (loaded && token() === key && active()) a.reading.complete(request, loaded, content);
        return;
      }
      a.openModal(
        row.title,
        `<section id="kgLoading" data-access-feature="knowledge" data-kg-session="${esc(key)}"><p role="status">Loading chapter…</p>${btn('cancel', 'Close')}</section>`
      );
      const loading = document.getElementById('kgLoading');
      const stillOpen = () =>
        loading?.isConnected &&
        document.getElementById('modal')?.open &&
        token() === key &&
        active();
      let full;
      try {
        full = await chapterFile(row.source);
      } catch {
        if (stillOpen())
          loading.innerHTML = `<p role="status">This chapter could not load.</p>${btn(action, 'Retry chapter', id)} ${btn('cancel', 'Close')}`;
        return;
      }
      if (!stillOpen()) return;
      guard(action === 'edit' ? 'edit' : 'view', key);
      const updated = findChapter(id);
      if (!updated) {
        a.closeModal();
        return;
      }
      show({ ...updated, source: full, body: h().knowledgeChapters?.[id]?.body ?? baseBody(full) });
    }
    function chapterContent(id, source) {
      const chapter = findChapter(id);
      if (!chapter) return;
      const body = (h().knowledgeChapters?.[id]?.body ?? baseBody(source)).split(/\n\n(?=## )/);
      const excerpt = body.shift() || '';
      return {
        title: chapter.title,
        meta: chapter.level + ' · ' + source.shelf,
        html: `<div class="kg-reader" data-access-feature="knowledge" data-kg-session="${esc(identity)}">${prose(excerpt)}${exhibits(source)}${prose(body.join('\n\n'))}<h3>SAP references and release context</h3>${references(source.refs)}</div>`,
        actions: can('edit') ? btn('edit', 'Edit or move chapter', id) : '',
      };
    }
    function readChapter(c) {
      const content = () => chapterContent(c.id, c.source);
      const entry = content();
      if (a.reading) {
        a.reading.open('knowledge-chapter', c.id, entry, content);
        return;
      }
      a.openModal(
        entry.title,
        `<p class="kg-depth">${esc(entry.meta)}</p>${entry.html}<div class="actions">${entry.actions}</div>`
      );
      document.getElementById('modalBody').scrollTop = 0;
    }
    function edit(action, id, loadedChapter) {
      const chapter = action === 'edit',
        list = folders(h()),
        value = chapter ? loadedChapter : list.find(f => f.id === id);
      if (action !== 'add' && !value) throw Error('This entry no longer exists.');
      editor = {
        key: token(),
        action,
        id,
        expected: chapter
          ? JSON.stringify(h().knowledgeChapters?.[id] || null)
          : JSON.stringify(value || null),
        parent: current,
        originalBody: chapter ? value.body : undefined,
      };
      const title = chapter ? 'Edit chapter' : action === 'add' ? 'New folder' : 'Rename folder';
      a.openModal(
        title,
        `<form id="kgEdit" data-id="${esc(id)}" data-access-feature="knowledge" data-kg-session="${esc(identity)}" class="kg-form"><label>${chapter ? 'Chapter title' : 'Folder name'}<input name="name" maxlength="${chapter ? 500 : 100}" required value="${esc(chapter ? value.title : action === 'rename' ? value.name : '')}"></label>${chapter ? `<label>Folder<select name="folderId">${folderOptions(h(), value.folderId)}</select></label><label>Chapter text<textarea name="body" rows="16" maxlength="32767" required>${esc(value.body)}</textarea></label>` : ''}<div class="modal-actions">${btn('cancel', 'Cancel')}<button type="submit" class="primary">Save</button></div></form>`
      );
    }
    document.addEventListener('click', async ev => {
      const el = ev.target.closest?.('[data-kg]');
      if (!el) return;
      try {
        const action = el.dataset.kg,
          id = el.dataset.id,
          key = el.closest('[data-kg-session]')?.dataset.kgSession ?? identity;
        guard('view', key);
        if (action === 'folder') {
          if (!id || folders(h()).some(f => f.id === id)) navigate(id);
          return;
        }
        if (action === 'retry') {
          catalog.retry(refresh);
          a.render();
          return;
        }
        if (action === 'cancel') {
          editor = null;
          a.closeModal();
          return;
        }
        if (action === 'next' || action === 'back') {
          page += action === 'next' ? 1 : -1;
          a.render();
          document.querySelector('.kg-chapter button')?.focus();
          return;
        }
        if (action === 'read' || action === 'edit') {
          guard(action === 'edit' ? 'edit' : 'view', key);
          await openChapter(id, action, key);
          return;
        }
        if (action === 'remove-folder') {
          guard('delete', key);
          if (!catalog.loaded) throw Error('Load the reading collection before deleting a folder.');
          const folder = folders(h()).find(f => f.id === id);
          if (!folder) return;
          if (
            !(await root.WorkHubDialogs.confirm(
              'Delete “' + folder.name + '”? Its notes and subfolders will move up one level.'
            ))
          )
            return;
          guard('delete', key);
          if (JSON.stringify(folders(h()).find(f => f.id === id)) !== JSON.stringify(folder))
            throw Error('This folder changed. Reopen it to delete it.');
          if (a.mutate(d => removeFolder(d.workhub, id))) navigate(folder.parentId);
          return;
        }
        if (['add', 'rename'].includes(action)) {
          guard(action === 'add' ? 'create' : 'edit', key);
          edit(action, id);
        }
      } catch (e) {
        a.tell(e.message, true);
      }
    });
    document.addEventListener('change', ev => {
      if (['kgLevel', 'kgArea'].includes(ev.target.id) && active()) {
        if (ev.target.id === 'kgLevel') level = ev.target.value;
        else area = ev.target.value;
        a.render();
        document.getElementById(ev.target.id)?.focus();
      }
    });
    document.addEventListener('submit', ev => {
      const form = ev.target;
      if (form.id !== 'kgEdit') return;
      ev.preventDefault();
      try {
        if (!editor || !form.isConnected || form !== document.getElementById('kgEdit'))
          throw Error('Reopen this editor.');
        const { action, id, key, expected, parent } = editor;
        guard(action === 'add' ? 'create' : 'edit', key);
        const title = form.elements.name.value.trim();
        if (!title) throw Error('Enter a name.');
        const ok = a.mutate(d => {
          const data = d.workhub,
            fs = folders(data);
          if (action === 'edit') {
            if (expected !== JSON.stringify(data.knowledgeChapters?.[id] || null))
              throw Error('This chapter changed. Reopen it before saving.');
            const body = form.elements.body.value.trim(),
              folderId = form.elements.folderId.value;
            if (!body) throw Error('Enter chapter text.');
            const c = chapterRows(data).find(c => c.id === id);
            if (!c) throw Error('This chapter no longer exists.');
            const patch = { folderId };
            if (body !== editor.originalBody) patch.body = body;
            if (title !== c.title) patch.title = title;
            updateChapter(data, id, patch);
          } else if (action === 'add') {
            if (parent && !fs.some(f => f.id === parent))
              throw Error('The parent folder was removed.');
            data.knowledgeFolders = [
              ...fs,
              { id: root.crypto.randomUUID(), parentId: parent, name: title },
            ];
          } else {
            const f = fs.find(r => r.id === id);
            if (!f || JSON.stringify(f) !== expected)
              throw Error('This folder changed. Reopen it before saving.');
            data.knowledgeFolders = fs.map(r => (r.id === id ? { ...r, name: title } : r));
          }
          validate(data);
        });
        if (ok) {
          editor = null;
          a.closeModal();
          a.tell('Saved.');
        }
      } catch (e) {
        a.tell(e.message, true);
      }
    });
    a.reading?.register('knowledge-chapter', {
      group: 'knowledge',
      title: id => findChapter(id)?.title,
      open(id) {
        const key = token();
        guard('view', key);
        return openChapter(id, 'read', key);
      },
    });
    return {
      panel,
      cards,
      matchesNote,
      sync,
      session: token,
      articleTitles(query, limit) {
        const terms = query.trim().toLowerCase().split(/\s+/);
        return chapterRows(h())
          .filter(row =>
            terms.every(term =>
              [row.title, row.source.area, row.source.topic, row.source.terms]
                .join(' ')
                .toLowerCase()
                .includes(term)
            )
          )
          .slice(0, limit)
          .map(({ id, title }) => ({ ref: 'chapter:' + id, title, label: 'Chapter' }));
      },
      articleTitle: id => findChapter(id)?.title,
      async article(id) {
        const key = token();
        guard('view', key);
        await catalog.load(refresh);
        guard('view', key);
        const row = findChapter(id);
        if (!row) throw Error('This chapter is unavailable.');
        const source = await chapterFile(row.source);
        guard('view', key);
        return chapterContent(id, source);
      },
      async openArticle(id) {
        const key = token();
        guard('view', key);
        await catalog.load(refresh);
        guard('view', key);
        return openChapter(id, 'read', key);
      },
      folderSelect(note) {
        sync();
        return `<div><label for="kgNoteFolder">Folder</label><select id="kgNoteFolder" name="folderId">${folderOptions(h(), note.id ? note.folderId || '' : current)}</select></div>`;
      },
      hasChildren: () => !level && !area && folders(h()).some(f => f.parentId === current),
    };
  }
  root.WorkHubKnowledgeGarden = Object.freeze({ install, validate, folders, trail, removeFolder });
})(globalThis);
