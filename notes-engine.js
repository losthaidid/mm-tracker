/** Personal notebooks. Plain text/Markdown only; saved through the existing private document. */
(function (root) {
  'use strict';
  const LIMITS = { notes: 1000, notebooks: 50, body: 32767, history: 3, bytes: 5000000 };
  const copy = x => JSON.parse(JSON.stringify(x));
  const uid = () =>
    root.crypto?.randomUUID?.() ||
    'note-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  const now = () => new Date().toISOString();
  const text = (v, max) =>
    typeof v === 'string' && v.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
  const stamp = v => text(v, 50) && Number.isFinite(Date.parse(v));
  const store = d => d.workhub.notebook;
  function upgrade(d) {
    if (!d.workhub) d.workhub = {};
    if (d.workhub.notebook === undefined)
      d.workhub.notebook = { version: 1, notebooks: [], notes: [] };
    return d;
  }
  function validate(d) {
    const h = d.workhub?.notebook;
    if (!h || h.version !== 1) throw Error('Check your personal notebooks.');
    for (const [key, max] of [
      ['notebooks', LIMITS.notebooks],
      ['notes', LIMITS.notes],
    ]) {
      const xs = h[key];
      if (
        !Array.isArray(xs) ||
        xs.length > max ||
        new Set(xs.map(x => x?.id)).size !== xs.length ||
        xs.some(x => !x || !text(x.id, 100) || !x.id)
      )
        throw Error('Check your ' + key + ' (up to ' + max + ').');
    }
    const names = new Set();
    for (const b of h.notebooks) {
      if (!text(b.name, 60) || !b.name.trim() || names.has(b.name.trim().toLowerCase()))
        throw Error('Use different notebook names of up to 60 characters.');
      names.add(b.name.trim().toLowerCase());
    }
    const books = new Set(h.notebooks.map(b => b.id));
    for (const n of h.notes) {
      if (
        !text(n.title, 180) ||
        !n.title.trim() ||
        !text(n.body, LIMITS.body) ||
        !text(n.tags, 300) ||
        !text(n.notebookId, 100) ||
        (n.notebookId && !books.has(n.notebookId)) ||
        !text(n.projectId, 100) ||
        !Array.isArray(n.companyIds) ||
        n.companyIds.length > 200 ||
        new Set(n.companyIds).size !== n.companyIds.length ||
        n.companyIds.some(id => !text(id, 100) || !id) ||
        !text(n.ticketId, 100) ||
        typeof n.pinned !== 'boolean' ||
        typeof n.trashed !== 'boolean' ||
        !stamp(n.createdAt) ||
        !stamp(n.updatedAt) ||
        !Array.isArray(n.history) ||
        n.history.length > LIMITS.history ||
        n.history.some(
          v =>
            !v ||
            !text(v.id, 100) ||
            !v.id ||
            !stamp(v.at) ||
            !text(v.title, 180) ||
            !text(v.body, LIMITS.body)
        )
      )
        throw Error('Check your note title, content and linked details.');
    }
    if (new Blob([JSON.stringify(h)]).size > LIMITS.bytes)
      throw Error(
        'Your notes have reached 5 MB. Export and shorten older notes before adding more.'
      );
  }
  function create(notebookId = '') {
    const at = now();
    return {
      id: uid(),
      title: '',
      body: '',
      tags: '',
      notebookId,
      projectId: '',
      companyIds: [],
      ticketId: '',
      pinned: false,
      trashed: false,
      createdAt: at,
      updatedAt: at,
      history: [],
    };
  }
  function put(d, draft, expected = null) {
    const h = store(d),
      i = h.notes.findIndex(n => n.id === draft.id),
      old = h.notes[i];
    if (
      (expected && (!old || JSON.stringify(old) !== JSON.stringify(expected))) ||
      (!expected && old)
    )
      throw Error('This note changed elsewhere. Save a copy of your draft to keep both versions.');
    if (!draft.title.trim() && !draft.body.trim())
      throw Error('Write a title or a little content first.');
    const n = {
      ...copy(draft),
      title: draft.title.trim() || 'Untitled note',
      updatedAt: now(),
      history: copy(old?.history || []),
    };
    if (
      old &&
      (old.title !== n.title || old.body !== n.body) &&
      (!n.history.length || Date.parse(n.updatedAt) - Date.parse(n.history[0].at) >= 60000)
    )
      n.history.unshift({ id: uid(), at: n.updatedAt, title: old.title, body: old.body });
    n.history = n.history.slice(0, LIMITS.history);
    if (old) h.notes[i] = n;
    else h.notes.push(n);
    validate(d);
    return n;
  }
  function notebook(d, id, name) {
    name = String(name || '').trim();
    const h = store(d),
      existing = h.notebooks.find(b => b.id === id);
    if (id && !existing) throw Error('This notebook no longer exists.');
    const b = existing || { id: uid(), name };
    if (!existing) h.notebooks.push(b);
    b.name = name;
    validate(d);
    return b;
  }
  function find(d, { query = '', notebookId = '', filter = 'all', sort = 'updated' } = {}) {
    const q = query.trim().toLocaleLowerCase();
    return store(d)
      .notes.filter(
        n =>
          n.trashed === (filter === 'trash') &&
          (filter !== 'pinned' || n.pinned) &&
          (!notebookId || n.notebookId === notebookId) &&
          (!q || [n.title, n.body, n.tags].join(' ').toLocaleLowerCase().includes(q))
      )
      .sort((a, b) =>
        sort === 'title'
          ? a.title.localeCompare(b.title)
          : Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)
      );
  }
  const esc = v =>
    String(v).replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  function inline(value, preview = false, depth = 0) {
    if (depth >= 6) return esc(value);
    const tokens =
      /\\([\\|*~=`\[\]])|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s<>]+)\)|\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|\*(.+?)\*|==(.+?)==|~~(.+?)~~/g;
    let html = '',
      offset = 0;
    for (const hit of value.matchAll(tokens)) {
      const [token, literal, code, label, url, both, bold, italic, marked, struck] = hit;
      html += esc(value.slice(offset, hit.index));
      if (literal) html += esc(literal);
      else if (code) html += '<code>' + esc(code) + '</code>';
      else if (url && preview) html += '<span class="nt-preview-link">' + esc(label) + '</span>';
      else if (url)
        html +=
          '<a href="' +
          esc(url) +
          '" target="_blank" rel="noopener noreferrer">' +
          esc(label) +
          '</a>';
      else if (both) html += '<strong><em>' + inline(both, preview, depth + 1) + '</em></strong>';
      else {
        const [tag, content] = bold
          ? ['strong', bold]
          : italic
            ? ['em', italic]
            : marked
              ? ['mark', marked]
              : ['del', struck];
        html += '<' + tag + '>' + inline(content, preview, depth + 1) + '</' + tag + '>';
      }
      offset = hit.index + token.length;
    }
    return html + esc(value.slice(offset));
  }
  function cells(line) {
    const value = line.trim();
    const parts = [''];
    for (const token of value.match(/\\.|[^\\|]+|[\\|]/g) || []) {
      if (token === '|') parts.push('');
      else parts[parts.length - 1] += token;
    }
    if (parts.length < 2) return null;
    if (value.startsWith('|')) parts.shift();
    if (parts.at(-1)?.trim() === '') parts.pop();
    return parts.map(cell => cell.trim());
  }
  function table(lines, start) {
    const headings = cells(lines[start] || '');
    const divider = cells(lines[start + 1] || '');
    if (
      !headings?.length ||
      headings.length !== divider?.length ||
      !divider.every(cell => /^:?-{3,}:?$/.test(cell))
    )
      return null;
    const rows = [headings];
    let end = start + 2;
    for (; end < lines.length; end++) {
      const row = cells(lines[end]);
      if (!row || row.length !== headings.length) break;
      rows.push(row);
    }
    return { start, end, rows, divider };
  }
  function tableAt(text, offset) {
    const lines = text.split('\n');
    let from = 0;
    for (let line = 0; line < lines.length; line++) {
      const parsed = table(lines, line);
      const count = (parsed?.end ?? line + 1) - line;
      const to = from + lines.slice(line, line + count).join('\n').length;
      if (offset <= to) return parsed ? { ...parsed, from, to } : null;
      line += count - 1;
      from = to + 1;
    }
    return null;
  }
  function tableMarkup({ rows, divider }, format, preview) {
    const cell = (value, i, tag) => {
      const align = divider[i].endsWith(':')
        ? divider[i].startsWith(':')
          ? 'center'
          : 'right'
        : 'left';
      return (
        '<' +
        tag +
        ' data-align="' +
        align +
        '"' +
        (tag === 'th' ? ' scope="col"' : '') +
        '>' +
        format(value) +
        '</' +
        tag +
        '>'
      );
    };
    return (
      '<div class="nt-table-scroll"' +
      (preview ? '' : ' role="region" aria-label="Note table" tabindex="0"') +
      '><table class="nt-table"><thead><tr>' +
      rows[0].map((value, i) => cell(value, i, 'th')).join('') +
      '</tr></thead><tbody>' +
      rows
        .slice(1)
        .map(row => '<tr>' + row.map((value, i) => cell(value, i, 'td')).join('') + '</tr>')
        .join('') +
      '</tbody></table></div>'
    );
  }
  function markdown(body, { readOnly = false, preview = false } = {}) {
    const source = String(body);
    const lines = preview ? source.trim().split(/\r?\n/, 7) : source.split(/\r?\n/);
    const format = value => inline(value, preview);
    const rendered = [];
    for (let index = 0; index < lines.length; index++) {
      const grid = table(lines, index);
      if (grid) {
        rendered.push(tableMarkup(grid, format, preview));
        index = grid.end - 1;
        continue;
      }
      const line = lines[index];
      const heading = line.match(/^(#{1,3})\s+(.+)$/);
      const check = line.match(/^\s*- \[([ xX])\]\s?(.*)$/);
      const bullet = line.match(/^\s*[-*]\s+(.*)$/);
      if (heading) {
        const level = heading[1].length + 1;
        rendered.push('<h' + level + '>' + format(heading[2]) + '</h' + level + '>');
      } else if (check) {
        rendered.push(
          '<label class="nt-check"><input type="checkbox"' +
            (readOnly || preview ? ' disabled' : ' data-nt-check="' + index + '"') +
            (check[1] !== ' ' ? ' checked' : '') +
            '><span>' +
            format(check[2]) +
            '</span></label>'
        );
      } else if (bullet) {
        rendered.push('<p class="nt-bullet">' + format(bullet[1]) + '</p>');
      } else {
        rendered.push(
          line.trim() ? '<p>' + format(line) + '</p>' : '<div class="nt-line-gap"></div>'
        );
      }
    }
    return rendered.join('');
  }
  root.WorkHubNotesEngine = {
    LIMITS,
    copy,
    uid,
    store,
    upgrade,
    validate,
    create,
    put,
    notebook,
    find,
    markdown,
    tableAt,
  };
})(window);
