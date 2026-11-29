/** Related Knowledge articles and printable selections from the reading library. */
(function (root) {
  'use strict';
  const esc = root.WorkHubLearning.escape;
  const validRef = value =>
    typeof value === 'string' && /^(note|chapter):[^\x00-\x1f]{1,100}$/.test(value);
  const isChapter = ref => ref.startsWith('chapter:');
  const idOf = ref => ref.slice(ref.indexOf(':') + 1);
  const button = (action, label, value = '', extra = '') =>
    '<button type="button" data-kt="' +
    action +
    '" data-value="' +
    esc(value) +
    '" ' +
    extra +
    '>' +
    esc(label) +
    '</button>';

  function validate(values) {
    if (values === undefined) return;
    if (
      !Array.isArray(values) ||
      values.length > 100 ||
      values.some(value => !validRef(value)) ||
      new Set(values).size !== values.length
    )
      throw Error('Check the related Knowledge articles.');
  }
  function related(h, ref) {
    if (isChapter(ref)) return h.knowledgeChapters?.[idOf(ref)]?.relatedArticles || [];
    return h.notes.find(note => note.id === idOf(ref))?.relatedArticles || [];
  }
  function neighbours(h, center) {
    const links = new Set(related(h, center));
    for (const note of h.notes)
      if (note.relatedArticles?.includes(center)) links.add('note:' + note.id);
    for (const [id, chapter] of Object.entries(h.knowledgeChapters || {}))
      if (chapter.relatedArticles?.includes(center) && !chapter.removed) links.add('chapter:' + id);
    links.delete(center);
    return [...links];
  }
  function writeLinks(h, ref, values) {
    const id = idOf(ref);
    if (isChapter(ref)) {
      const changes = (h.knowledgeChapters ||= {});
      const record = (changes[id] ||= {});
      if (record.removed) {
        if (!values.length) delete record.relatedArticles;
        return;
      }
      if (values.length) record.relatedArticles = values;
      else {
        delete record.relatedArticles;
        if (!Object.keys(record).length) delete changes[id];
      }
    } else {
      const record = h.notes.find(note => note.id === id);
      if (!record) return;
      if (values.length) record.relatedArticles = values;
      else delete record.relatedArticles;
    }
  }
  function sections(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const source = template.content.querySelector('.kg-reader') || template.content;
    const output = [];
    let current = { title: 'Introduction', pieces: [] };
    function finish() {
      if (current.pieces.length)
        output.push({ title: current.title, html: current.pieces.join('') });
    }
    for (const element of source.children) {
      if (element.matches('.hub-tags,.actions') || !element.textContent.trim()) continue;
      const clone = element.cloneNode(true);
      const head = clone.matches('h2,h3,h4')
        ? clone
        : clone.querySelector(':scope > :is(h2,h3,h4)');
      if (head) {
        finish();
        current = { title: head.textContent, pieces: [] };
        if (head === clone) continue;
        head.remove();
      }
      clone
        .querySelectorAll('button,input,select,textarea,[data-hub]')
        .forEach(item => item.remove());
      for (const link of clone.querySelectorAll('a')) {
        if (!/^https?:\/\//i.test(link.getAttribute('href') || '')) link.removeAttribute('href');
      }
      if (clone.textContent.trim()) current.pieces.push(clone.outerHTML);
    }
    finish();
    return output;
  }
  function sourceUrl(ref) {
    const url = new URL(root.location.pathname, root.location.href);
    url.hash = new URLSearchParams({ 'knowledge-article': ref }).toString();
    return url.href;
  }
  function selectionMarkup(entries) {
    return entries
      .map(
        entry =>
          '<section><h2>' +
          esc(entry.title) +
          '</h2>' +
          entry.html +
          '<p class="kt-source-credit">Source · <a href="' +
          esc(sourceUrl(entry.ref)) +
          '" target="_blank" rel="noopener noreferrer">' +
          esc(entry.article) +
          '</a></p></section>'
      )
      .join('');
  }
  function install(a) {
    const $ = id => document.getElementById(id);
    const account = () => (a.ready() ? JSON.stringify([a.owner(), a.generation()]) : '');
    const active = () => !!account() && a.active() && a.can('knowledge');
    const h = () => a.state().workhub;
    let session,
      followed = '',
      printCleanup;
    const pending = request =>
      session === request &&
      active() &&
      account() === request.account &&
      $('ktTools')?.isConnected &&
      $('modal')?.open;
    const status = message => {
      if ($('ktStatus')) $('ktStatus').textContent = message;
    };

    function results() {
      if (!session || !pending(session)) return;
      const found = a.find($('ktQuery').value);
      const markup = found.length
        ? '<ul>' +
          found
            .map(
              ({ ref, title, label }) =>
                '<li><div><strong class="hub-sensitive">' +
                esc(title) +
                '</strong><small>' +
                esc(label) +
                '</small></div><div class="kt-actions">' +
                button(
                  session.mode === 'map' ? 'center' : 'pick',
                  session.mode === 'map' ? 'Explore' : 'Sections',
                  ref,
                  'aria-label="' +
                    esc((session.mode === 'map' ? 'Explore ' : 'Choose sections from ') + title) +
                    '"'
                ) +
                (session.mode === 'map' &&
                session.center &&
                session.center !== ref &&
                a.can('knowledge', 'edit')
                  ? button(
                      'connect',
                      'Connect',
                      ref,
                      'aria-label="' + esc('Connect ' + title) + '"'
                    )
                  : '') +
                '</div></li>'
            )
            .join('') +
          '</ul>'
        : '<p>No matching articles.</p>';
      if (markup !== session.matches) {
        session.matches = markup;
        $('ktMatches').innerHTML = markup;
      }
    }
    function map() {
      const title = session.center && a.title(session.center);
      if (!title) {
        $('ktContent').innerHTML = '<p>Choose an article to see its connections.</p>';
        return;
      }
      const links = neighbours(h(), session.center);
      const rows = links.map(ref => ({ ref, title: a.title(ref) }));
      $('ktContent').innerHTML =
        '<div class="kt-map" aria-label="Related articles map"><div class="kt-map-center"><h3 class="hub-sensitive">' +
        esc(title) +
        '</h3>' +
        button('read', 'Read article', session.center) +
        '</div>' +
        (rows.length
          ? '<ul class="kt-map-links">' +
            rows
              .map(
                row =>
                  '<li><div class="kt-map-node"><h4 class="hub-sensitive">' +
                  esc(row.title || 'Unavailable article') +
                  '</h4><div class="kt-actions">' +
                  (row.title
                    ? button(
                        'center',
                        'Explore',
                        row.ref,
                        'aria-label="' + esc('Explore ' + row.title) + '"'
                      ) +
                      button(
                        'read',
                        'Read',
                        row.ref,
                        'aria-label="' + esc('Read ' + row.title) + '"'
                      )
                    : '') +
                  (a.can('knowledge', 'edit')
                    ? button(
                        'disconnect',
                        'Remove connection',
                        row.ref,
                        'aria-label="' +
                          esc('Remove connection to ' + (row.title || 'unavailable article')) +
                          '"'
                      )
                    : '') +
                  '</div></div></li>'
              )
              .join('') +
            '</ul>'
          : '<p>No connections yet.</p>') +
        '</div>';
    }
    function handout() {
      const { entries, article } = session;
      $('ktContent').innerHTML =
        '<div id="ktArticleSections">' +
        (article
          ? '<h3 class="hub-sensitive">' +
            esc(article.title) +
            '</h3><ul>' +
            article.sections
              .map(
                ({ title }, i) =>
                  '<li><span class="hub-sensitive">' +
                  esc(title) +
                  '</span>' +
                  button(
                    'add',
                    'Add section',
                    i,
                    entries.some(row => row.ref === article.ref && row.index === i)
                      ? 'disabled'
                      : ''
                  ) +
                  '</li>'
              )
              .join('') +
            '</ul>'
          : '<p>Choose an article to see its sections.</p>') +
        '</div><div class="kt-handout-queue"><h3>Selected sections</h3>' +
        (entries.length
          ? '<ol>' +
            entries
              .map(
                (row, i) =>
                  '<li><div><strong class="hub-sensitive">' +
                  esc(row.title) +
                  '</strong><small class="hub-sensitive">' +
                  esc(row.article) +
                  '</small></div><div class="kt-actions">' +
                  button('up', 'Move up', i, i === 0 ? 'disabled' : '') +
                  button('down', 'Move down', i, i === entries.length - 1 ? 'disabled' : '') +
                  button('remove', 'Remove', i) +
                  '</div></li>'
              )
              .join('') +
            '</ol>'
          : '<p>Add sections to build your handout.</p>') +
        '</div>' +
        (entries.length
          ? '<details class="kt-preview"><summary>Preview handout</summary><div>' +
            selectionMarkup(entries) +
            '</div></details>'
          : '');
      $('ktPrintButton').disabled = !entries.length || !a.can('knowledge', 'export');
    }
    function open(mode) {
      if (!active()) return;
      printCleanup?.();
      session = { mode, account: account(), center: '', entries: [], article: null, loading: 0 };
      a.openModal(
        mode === 'map' ? 'Related articles map' : 'Knowledge handout',
        '<section id="ktTools" data-access-feature="knowledge"><div class="kt-workspace">' +
          '<aside class="kt-library"><label for="ktQuery">Find an article</label><input id="ktQuery" type="search" placeholder="Search titles or topics" autocomplete="off"><div id="ktMatches"></div></aside>' +
          '<div class="kt-main">' +
          (mode === 'handout'
            ? '<div class="kt-handout-title"><label for="ktTitle">Handout title</label><input id="ktTitle" maxlength="180" value="Knowledge handout"></div>'
            : '') +
          '<p id="ktStatus" role="status"></p><div id="ktContent"></div>' +
          (mode === 'handout'
            ? '<button type="button" class="primary" id="ktPrintButton" data-kt="print">Print / Save PDF</button>'
            : '') +
          '</div></div></section>'
      );
      $('modal').classList.remove('hub-drawer');
      results();
      (mode === 'map' ? map : handout)();
      $('ktQuery').focus({ preventScroll: true });
    }
    function print() {
      if (!a.can('knowledge', 'export') || !session.entries.length) return;
      printCleanup?.();
      const page = document.createElement('main');
      page.id = 'ktPrint';
      page.innerHTML =
        '<h1>' +
        esc($('ktTitle').value.trim() || 'Knowledge handout') +
        '</h1>' +
        selectionMarkup(session.entries);
      document.body.append(page);
      document.body.classList.add('kt-printing');
      printCleanup = () => {
        document.body.classList.remove('kt-printing');
        page.remove();
        root.removeEventListener('afterprint', printCleanup);
        printCleanup = undefined;
      };
      root.addEventListener('afterprint', printCleanup);
      try {
        root.print();
      } catch (error) {
        printCleanup?.();
        throw error;
      }
    }
    async function act(control) {
      const { kt: action, value } = control.dataset;
      if (['map', 'handout'].includes(action)) return open(action);
      if (!session || !pending(session)) return;
      if (action === 'read' && validRef(value)) return a.openArticle(value);
      if (action === 'print' && session.mode === 'handout') return print();
      if (session.mode === 'map') {
        if (action === 'center' && validRef(value) && a.title(value)) session.center = value;
        if (['connect', 'disconnect'].includes(action) && a.can('knowledge', 'edit')) {
          const center = session.center;
          if (!validRef(center) || !validRef(value) || center === value || !a.title(center)) return;
          if (action === 'connect') {
            if (!a.title(value)) throw Error('Choose an available article.');
            if (neighbours(h(), center).includes(value)) {
              status('These articles are already connected.');
              return;
            }
          }
          const ok = a.mutate(d => {
            const library = d.workhub;
            const connections = related(library, center);
            writeLinks(
              library,
              center,
              action === 'connect'
                ? [...connections, value]
                : connections.filter(ref => ref !== value)
            );
            if (action === 'disconnect') {
              const incoming = related(library, value);
              if (incoming.includes(center))
                writeLinks(
                  library,
                  value,
                  incoming.filter(ref => ref !== center)
                );
            }
          });
          if (ok) status(action === 'connect' ? 'Connection saved.' : 'Connection removed.');
        } else status('');
        results();
        map();
        return;
      }
      const request = session;
      if (action === 'pick' && validRef(value)) {
        const sequence = ++request.loading;
        status('Loading article…');
        try {
          const article = await a.article(value);
          if (!pending(request) || sequence !== request.loading) return;
          request.article = { ref: value, title: article.title, sections: sections(article.html) };
          status('');
        } catch (error) {
          if (!pending(request) || sequence !== request.loading) return;
          throw error;
        }
      } else {
        const index = Number(value);
        if (!Number.isInteger(index) || index < 0) return;
        const { article, entries } = request;
        if (
          action === 'add' &&
          article?.sections[index] &&
          !entries.some(row => row.ref === article.ref && row.index === index)
        )
          entries.push({
            ...article.sections[index],
            ref: article.ref,
            article: article.title,
            index,
          });
        if (action === 'remove' && entries[index]) entries.splice(index, 1);
        const to = index + (action === 'up' ? -1 : 1);
        if (['up', 'down'].includes(action) && entries[index] && entries[to])
          [entries[index], entries[to]] = [entries[to], entries[index]];
      }
      handout();
    }
    function sync() {
      if (
        session &&
        (account() !== session.account || !active() || !$('modal')?.open || !$('ktTools'))
      ) {
        if ($('modal')?.open && $('ktTools')) a.closeModal();
        session = null;
        printCleanup?.();
      }
      results();
      const hash = root.location.hash;
      if (!hash) followed = '';
      if (!a.ready() || !a.canRead() || hash === followed) return;
      const ref = new URLSearchParams(hash.slice(1)).get('knowledge-article');
      if (!validRef(ref)) return;
      followed = hash;
      const identity = account();
      Promise.resolve()
        .then(() => {
          if (identity === account() && root.location.hash === hash) return a.openArticle(ref);
        })
        .catch(error => {
          if (identity === account()) a.tell(error.message, true);
        });
    }
    root.addEventListener('hashchange', () => {
      followed = '';
      sync();
    });
    document.addEventListener('input', event => {
      if (event.target.id === 'ktQuery') results();
    });
    document.addEventListener('click', event => {
      const control = event.target.closest?.('button[data-kt]');
      if (!control) return;
      const request = session;
      void act(control).catch(error => {
        if (request && pending(request)) status(error.message);
        else if (active()) a.tell(error.message, true);
      });
    });
    return { sync };
  }
  root.WorkHubKnowledgeTools = Object.freeze({ install, validate });
})(window);
