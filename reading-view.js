/** A shared reader for the Notes and Knowledge libraries. */
(function (root) {
  'use strict';
  const esc = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const bounds = (value, min, max) => Math.min(max, Math.max(min, value));
  const button = (action, label) =>
    '<button type="button" data-rv="' + action + '">' + label + '</button>';
  const blockKey = block =>
    Array.from(block.tagName + block.textContent.trim()).reduce(
      (hash, char) => (Math.imul(hash, 31) + char.codePointAt(0)) | 0,
      0
    );
  const kinds = ['personal-note', 'knowledge-note', 'knowledge-chapter', 'configuration-guide'];
  const keyFor = (kind, id) => kind + '|' + id;
  const validArticle = id =>
    typeof id === 'string' && id.length > 0 && id.length <= 100 && !/[\x00-\x1f]/.test(id);
  const validPlace = p =>
    p &&
    Number.isFinite(p.progress) &&
    p.progress >= 0 &&
    p.progress <= 1 &&
    Number.isFinite(p.offset) &&
    p.offset >= 0 &&
    p.offset <= 1000000 &&
    Number.isInteger(p.index) &&
    p.index >= -1 &&
    (p.key === null || Number.isInteger(p.key));
  function validate(entries) {
    if (entries === undefined) return;
    if (
      !Array.isArray(entries) ||
      entries.length > 8192 ||
      new Set(entries.map(row => row?.id)).size !== entries.length ||
      entries.some(
        row =>
          !row ||
          !kinds.includes(row.kind) ||
          !validArticle(row.articleId) ||
          row.id !== keyFor(row.kind, row.articleId) ||
          !Number.isSafeInteger(row.updated) ||
          row.updated < 0 ||
          !(row.position === null || validPlace(row.position))
      )
    )
      throw Error('Check the reading bookmarks.');
  }

  function install(a) {
    const narrow = root.matchMedia?.('(max-width: 860px)');
    const sources = new Map();
    const shelfMarkup = new WeakMap();
    let account = '',
      generation,
      current,
      origin,
      room,
      pane,
      viewport,
      body,
      actions,
      actionMarkup,
      headings = [],
      blocks = [],
      migrationQueued = false;

    const slot = group => document.querySelector('[data-rv-slot="' + group + '"]');
    const storageKey = () => 'workhub.reading.bookmarks.v1:' + account;
    const accessible = group => !!account && a.canRead(group);
    const same = (a, b) => a.kind === b.kind && a.id === b.id;
    function localBookmarks() {
      if (!account) return [];
      try {
        const value = JSON.parse(root.localStorage.getItem(storageKey()));
        return Array.isArray(value)
          ? value.filter(
              item =>
                item && sources.has(item.kind) && validArticle(item.id) && validPlace(item.position)
            )
          : [];
      } catch {
        return [];
      }
    }
    const synced = () => !!account && a.canSync?.();
    const sharedBookmarks = () => a.state().preferences.readingBookmarks || [];
    function bookmarks() {
      const local = localBookmarks();
      if (!synced()) return local;
      const shared = sharedBookmarks();
      const keys = new Set(shared.map(row => row.id));
      return [...shared]
        .filter(row => row.position && sources.has(row.kind))
        .sort((a, b) => b.updated - a.updated)
        .map(({ articleId, kind, position }) => ({ id: articleId, kind, position }))
        .concat(local.filter(row => !keys.has(keyFor(row.kind, row.id))));
    }
    const bookmarkRecord = (entry, position, updated) => ({
      id: keyFor(entry.kind, entry.id),
      kind: entry.kind,
      articleId: entry.id,
      position,
      updated,
    });
    function migrateBookmarks() {
      if (!synced() || migrationQueued || !localBookmarks().length) return;
      const who = account,
        version = generation;
      migrationQueued = true;
      Promise.resolve().then(() => {
        try {
          if (a.owner() !== who || a.generation() !== version || !synced()) return;
          const known = new Set(sharedBookmarks().map(row => row.id));
          const records = localBookmarks()
            .filter(row => !known.has(keyFor(row.kind, row.id)))
            .map(row => bookmarkRecord(row, row.position, 0));
          if (
            records.length &&
            !a.mutate(d => {
              d.preferences.readingBookmarks = [
                ...(d.preferences.readingBookmarks || []),
                ...records,
              ];
            })
          )
            return;
          root.localStorage.removeItem(storageKey());
        } catch {
          // Keep the browser copy available after a failed sync.
        } finally {
          migrationQueued = false;
        }
      });
    }
    function editBookmarks(entry, remove = false) {
      try {
        if (synced()) {
          const current = sharedBookmarks();
          const id = keyFor(entry.kind, entry.id);
          const previous = current.find(row => row.id === id);
          const other = current.filter(row => row.id !== id);
          const record = bookmarkRecord(
            entry,
            remove ? null : entry.position,
            Math.max(Date.now(), (previous?.updated || 0) + 1)
          );
          if (
            !a.mutate(d => {
              d.preferences.readingBookmarks = [...other, record];
            })
          )
            return false;
        } else {
          const other = localBookmarks().filter(item => !same(item, entry));
          const next = remove ? other : [entry, ...other];
          root.localStorage.setItem(storageKey(), JSON.stringify(next));
        }
      } catch (error) {
        a.tell(error.message || 'The bookmark could not be saved.', true);
        return false;
      }
      paintBookmarkControls();
      refreshShelves();
      return true;
    }
    function layout(group, library) {
      return (
        '<div class="rv-layout"><div class="rv-library">' +
        library +
        '</div><aside class="rv-slot" data-rv-slot="' +
        group +
        '" hidden></aside></div>'
      );
    }
    function shelf(group) {
      return (
        '<details class="rv-shelf" data-rv-shelf="' +
        group +
        '"><summary>Bookmarks</summary><div class="rv-shelf-items"></div></details>'
      );
    }
    function paintShelf(shelf) {
      const holder = shelf.querySelector('.rv-shelf-items');
      const group = shelf.dataset.rvShelf;
      const matched = accessible(group)
        ? bookmarks().filter(item => sources.get(item.kind).group === group)
        : [];
      const markup = matched.length
        ? '<ul aria-label="Reading bookmarks">' +
          matched
            .map(item => {
              const title = sources.get(item.kind).title(item.id);
              const data =
                ' data-rv-kind="' + esc(item.kind) + '" data-rv-id="' + esc(item.id) + '"';
              return (
                '<li>' +
                (title
                  ? '<button type="button" class="hub-sensitive" data-rv="resume"' +
                    data +
                    '>' +
                    esc(title) +
                    '</button>'
                  : '<span>Unavailable bookmark</span>') +
                '<button type="button" class="rv-remove" data-rv="remove-saved"' +
                data +
                ' aria-label="Remove bookmark' +
                (title ? ' for ' + esc(title) : '') +
                '">Remove</button></li>'
              );
            })
            .join('') +
          '</ul>'
        : '<p>No bookmarks yet.</p>';
      if (shelfMarkup.get(holder) === markup) return;
      shelfMarkup.set(holder, markup);
      holder.innerHTML = markup;
    }
    function refreshShelves() {
      for (const shelf of document.querySelectorAll('.rv-shelf[open]')) paintShelf(shelf);
    }
    function prepare() {
      if (pane) return;
      pane = document.createElement('section');
      pane.className = 'rv-pane';
      pane.setAttribute('aria-labelledby', 'rvTitle');
      pane.innerHTML =
        '<div class="rv-controls" role="group" aria-label="Reader controls">' +
        button('close', 'Close') +
        '<div class="rv-actions">' +
        '<span class="rv-record-actions"></span>' +
        button('mode', 'Reading mode') +
        button('save', 'Bookmark') +
        '<details class="rv-bookmark-menu" hidden><summary>Bookmarked</summary><div>' +
        button('jump', 'Go to bookmark') +
        button('save', 'Update bookmark') +
        button('remove', 'Remove bookmark') +
        '</div></details></div></div>' +
        '<div class="rv-viewport" tabindex="0" role="region" aria-labelledby="rvTitle">' +
        '<article class="rv-article"><div class="rv-article-head"><p class="rv-meta"></p>' +
        '<h2 id="rvTitle" class="hub-sensitive"></h2></div>' +
        '<details class="rv-contents" hidden><summary>On this page</summary>' +
        '<nav aria-label="Article contents"></nav></details><div class="rv-body"></div></article></div>';
      room = document.createElement('dialog');
      room.id = 'readingRoom';
      room.className = 'rv-room';
      room.setAttribute('aria-labelledby', 'rvTitle');
      document.body.append(room);
      viewport = pane.querySelector('.rv-viewport');
      body = pane.querySelector('.rv-body');
      actions = pane.querySelector('.rv-record-actions');
      viewport.addEventListener(
        'scroll',
        () => {
          if (viewport.clientHeight && current) current.top = viewport.scrollTop;
        },
        { passive: true }
      );
      room.addEventListener('cancel', event => {
        event.preventDefault();
        if (current?.immersive && !narrow?.matches && slot(current.group)) toggleMode();
        else close();
      });
    }
    function index() {
      if (!current) return;
      headings = [...body.querySelectorAll('h2, h3, h4')];
      blocks = [
        ...body.querySelectorAll('h2, h3, h4, p, li, figcaption, caption, dt, dd, .nt-check'),
      ];
      const contents = pane.querySelector('.rv-contents');
      contents.hidden = headings.length < 2;
      const nav = contents.querySelector('nav');
      nav.replaceChildren(
        ...headings.map((heading, i) => {
          const link = document.createElement('button');
          link.type = 'button';
          link.dataset.rv = 'section';
          link.dataset.index = String(i);
          link.textContent = heading.textContent;
          return link;
        })
      );
    }
    function limitScroll() {
      return Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    }
    function scrollToBlock(block, fraction = 0) {
      const rect = block.getBoundingClientRect();
      const delta = rect.top - viewport.getBoundingClientRect().top - 16;
      viewport.scrollTop = bounds(
        viewport.scrollTop + delta + rect.height * fraction,
        0,
        limitScroll()
      );
    }
    function position() {
      const top = bounds(viewport.scrollTop, 0, limitScroll());
      const edge = viewport.getBoundingClientRect().top + 16;
      const index = blocks.findLastIndex(block => block.getBoundingClientRect().top <= edge + 1);
      const block = blocks[index];
      const rect = block?.getBoundingClientRect();
      return {
        index,
        key: block ? blockKey(block) : null,
        offset: rect ? Math.max(0, edge - rect.top) / Math.max(1, rect.height) : top,
        progress: limitScroll() ? top / limitScroll() : 0,
      };
    }
    function restore(place) {
      if (!place) {
        viewport.scrollTop = 0;
        return;
      }
      if (place.index < 0) {
        viewport.scrollTop = bounds(place.offset, 0, limitScroll());
        return;
      }
      let block = blocks[place.index];
      if (!block || blockKey(block) !== place.key)
        block = blocks.find(candidate => blockKey(candidate) === place.key);
      if (block) scrollToBlock(block, place.offset);
      else viewport.scrollTop = limitScroll() * bounds(place.progress, 0, 1);
    }
    function paintBookmarkControls() {
      if (!current) return;
      const menu = pane.querySelector('.rv-bookmark-menu');
      const saved = bookmarks().some(item => same(item, current));
      menu.hidden = current.content.pending || !saved;
      if (menu.hidden) menu.open = false;
      pane.querySelector('.rv-actions > [data-rv="save"]').hidden =
        current.content.pending || saved;
    }
    function fill(content) {
      current.content = content;
      const title = pane.querySelector('#rvTitle');
      const meta = pane.querySelector('.rv-meta');
      title.textContent = content.title;
      meta.textContent = content.meta || '';
      meta.hidden = !meta.textContent;
      if (actionMarkup !== content.actions) {
        actionMarkup = content.actions;
        actions.innerHTML = actionMarkup || '';
      }
      body.innerHTML = content.html;
      pane.querySelector('.rv-contents').open = false;
      index();
      paintBookmarkControls();
    }
    function attach() {
      const target = slot(current.group);
      const dialog = current.immersive || !target || narrow?.matches;
      const destination = dialog ? room : target;
      if (pane.parentNode !== destination) {
        const previous = pane.parentElement;
        destination.append(pane);
        if (previous?.matches('[data-rv-slot]')) previous.hidden = true;
      }
      if (dialog && !room.open) room.showModal();
      if (!dialog && room.open) room.close();
      if (!dialog) target.hidden = false;
      pane.dataset.rvImmersive = String(current.immersive);
      const mode = pane.querySelector('[data-rv="mode"]');
      mode.textContent = current.immersive ? 'Exit reading mode' : 'Reading mode';
      mode.setAttribute('aria-pressed', String(current.immersive));
      pane.querySelector('[data-rv="close"]').textContent =
        narrow?.matches && target ? 'Back' : 'Close';
    }
    function revealControls() {
      const layout = pane.closest('.rv-layout');
      if (layout?.getBoundingClientRect().top < 80)
        layout.scrollIntoView?.({ block: 'start', inline: 'nearest', behavior: 'instant' });
    }
    function close(restoreFocus = true) {
      if (!current) return;
      const launcher = origin;
      const parent = pane.parentElement;
      const fallback = slot(current.group)?.previousElementSibling.querySelector(
        'input[type="search"], .rv-shelf > summary'
      );
      current = origin = null;
      if (room.open) room.close();
      if (parent?.matches('[data-rv-slot]')) parent.hidden = true;
      pane.remove();
      body.replaceChildren();
      pane.querySelector('#rvTitle').textContent = '';
      pane.querySelector('.rv-meta').textContent = '';
      actions.replaceChildren();
      actionMarkup = undefined;
      headings = [];
      blocks = [];
      if (restoreFocus)
        (launcher?.isConnected ? launcher : fallback)?.focus({ preventScroll: true });
    }
    function sync() {
      const next = a.owner();
      const version = a.generation();
      if (account !== next || generation !== version) {
        close(false);
        account = next;
        generation = version;
        refreshShelves();
      }
      migrateBookmarks();
      refreshShelves();
      if (!current) return;
      if (
        !accessible(current.group) ||
        current.screen !== a.screen() ||
        (current.inLibrary && !slot(current.group))
      ) {
        close(false);
        return;
      }
      const wasMounted = pane.isConnected;
      const top = current.top;
      attach();
      if (!wasMounted) viewport.scrollTop = top;
      if (current.refresh) {
        const data = current.refresh();
        if (!data) close(false);
        else if (
          ['title', 'meta', 'html', 'actions'].some(key => data[key] !== current.content[key])
        ) {
          const place = position();
          fill(data);
          restore(place);
          current.top = viewport.scrollTop;
        }
      }
      paintBookmarkControls();
    }
    function open(kind, id, content, refresh) {
      sync();
      const group = sources.get(kind)?.group;
      if (!group || !accessible(group)) return;
      prepare();
      const previous = current && same(current, { kind, id }) ? position() : null;
      const attached = pane.contains(document.activeElement);
      if (!attached) origin = document.activeElement;
      if (document.getElementById('modal')?.open) a.closeModal();
      current = {
        kind,
        id,
        group,
        content,
        refresh,
        screen: a.screen(),
        top: 0,
        inLibrary: !!slot(group),
        immersive: !!current?.immersive,
      };
      fill(content);
      attach();
      revealControls();
      restore(
        (!content.pending && bookmarks().find(item => same(item, current))?.position) || previous
      );
      current.top = viewport.scrollTop;
      viewport.focus({ preventScroll: true });
      return current;
    }
    function complete(entry, content, refresh) {
      sync();
      if (!entry || current !== entry) return;
      const focused = document.activeElement;
      current.refresh = refresh;
      fill(content);
      if (!content.pending) restore(bookmarks().find(item => same(item, entry))?.position);
      current.top = viewport.scrollTop;
      if (!focused.isConnected) viewport.focus({ preventScroll: true });
    }
    function toggleMode() {
      const place = position();
      current.immersive = !current.immersive;
      attach();
      revealControls();
      restore(place);
      current.top = viewport.scrollTop;
      pane.querySelector('[data-rv="mode"]').focus({ preventScroll: true });
    }
    narrow?.addEventListener('change', () => {
      if (!current) return;
      const place = position();
      attach();
      revealControls();
      restore(place);
      current.top = viewport.scrollTop;
    });
    document.addEventListener(
      'toggle',
      event => {
        if (event.target.matches?.('.rv-shelf[open]')) paintShelf(event.target);
      },
      true
    );
    root.addEventListener('storage', event => {
      if (event.key !== storageKey() && event.key !== null) return;
      paintBookmarkControls();
      refreshShelves();
    });
    document.addEventListener('click', event => {
      const control = event.target.closest?.('button[data-rv]');
      if (!control) return;
      sync();
      const action = control.dataset.rv;
      const shelf = control.closest('.rv-shelf');
      if (shelf) {
        if (!accessible(shelf.dataset.rvShelf)) return;
        const { rvKind: kind, rvId: id } = control.dataset;
        const source = sources.get(kind);
        if (source?.group !== shelf.dataset.rvShelf) return;
        if (action === 'remove-saved') {
          if (editBookmarks({ kind, id }, true)) shelf.querySelector('summary')?.focus();
        } else if (action === 'resume') {
          try {
            Promise.resolve(source.open(id)).catch(error => a.tell(error.message, true));
          } catch (error) {
            a.tell(error.message, true);
          }
        }
        return;
      }
      if (!current || !pane.contains(control)) return;
      if (action === 'close') close();
      else if (action === 'mode') toggleMode();
      else if (action === 'section') {
        const heading = headings[Number(control.dataset.index)];
        if (!heading) return;
        pane.querySelector('.rv-contents').open = false;
        scrollToBlock(heading);
        current.top = viewport.scrollTop;
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      } else {
        const { kind, id } = current;
        const menu = pane.querySelector('.rv-bookmark-menu');
        if (action === 'save' && editBookmarks({ kind, id, position: position() })) {
          menu.open = false;
          menu.querySelector('summary').focus();
          a.tell('Reading bookmark saved.');
        } else if (action === 'jump') {
          restore(bookmarks().find(item => same(item, current))?.position);
          current.top = viewport.scrollTop;
          menu.open = false;
          viewport.focus({ preventScroll: true });
        } else if (action === 'remove' && editBookmarks({ kind, id }, true)) {
          pane.querySelector('.rv-actions > [data-rv="save"]').focus();
          a.tell('Reading bookmark removed.');
        }
      }
    });
    return {
      layout,
      shelf,
      open,
      complete,
      index,
      sync,
      register(kind, source) {
        sources.set(kind, source);
      },
    };
  }

  root.WorkHubReadingView = Object.freeze({ install, validate });
})(window);
