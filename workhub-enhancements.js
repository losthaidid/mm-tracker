/** Private capture, study questions and passage comments for the WorkHub document. */
(function (root) {
  'use strict';

  const esc = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c]
    );
  const uid = () =>
    root.crypto.randomUUID?.() || 'wh-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  const sections = [
    ['body', 'Situation, cause and solution'],
    ['configuration', 'Configuration'],
    ['errors', 'Common errors'],
    ['testing', 'Testing checklist'],
  ];
  const paths = { capture: 'captureInbox', cards: 'reviewCards', comments: 'passageComments' };
  const get = d =>
    Object.fromEntries(
      Object.entries(paths).map(([key, path]) => [
        key,
        d.workhub[path] === undefined ? [] : d.workhub[path],
      ])
    );
  function upgrade(d, key) {
    d.workhub[paths[key]] ??= [];
  }
  function remove(rows, id) {
    const index = rows.findIndex(x => x.id === id);
    if (index >= 0) rows.splice(index, 1);
  }
  const string = (value, limit) =>
    typeof value === 'string' && value.length <= limit && value.trim();
  function validate(d) {
    const data = get(d);
    const validDate = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
    const rules = {
      capture: [500, x => string(x.text, 1000) && validDate(x.created)],
      cards: [
        2000,
        x =>
          string(x.noteId, 100) &&
          string(x.question, 500) &&
          string(x.answer, 1500) &&
          validDate(x.due) &&
          Number.isInteger(x.interval) &&
          x.interval >= 0 &&
          x.interval <= 180,
      ],
      comments: [
        2000,
        x =>
          string(x.noteId, 100) &&
          string(x.text, 1500) &&
          string(x.quote, 1000) &&
          sections.some(([key]) => key === x.section) &&
          ['before', 'after'].every(k => typeof x[k] === 'string' && x[k].length <= 32) &&
          Number.isInteger(x.start) &&
          x.start >= 0 &&
          x.start <= 32767,
      ],
    };
    for (const [key, [limit, valid]] of Object.entries(rules)) {
      const rows = data[key];
      if (
        !Array.isArray(rows) ||
        rows.length > limit ||
        rows.some(x => !x || !string(x.id, 100) || !valid(x)) ||
        new Set(rows.map(x => x.id)).size !== rows.length
      )
        throw Error('Check the saved ' + key + ' entries.');
    }
    if (new Blob([JSON.stringify(data)]).size > 2500000)
      throw Error('The Inbox and Knowledge study data have reached their storage limit.');
  }
  function parseTasks(value) {
    return String(value)
      .split(/\r\n?|\n/)
      .map(line =>
        line
          .trim()
          .replace(/^(?:[-*+•–]\s+|\d+[.)]\s+)/, '')
          .replace(/^\[[ xX]\]\s+/, '')
          .trim()
      )
      .filter(Boolean);
  }
  function anchor(value, entry) {
    const exact = value.slice(entry.start, entry.start + entry.quote.length) === entry.quote;
    const context = at =>
      Number(
        Boolean(entry.before) &&
          value.slice(Math.max(0, at - entry.before.length), at) === entry.before
      ) +
      Number(
        Boolean(entry.after) &&
          value.slice(at + entry.quote.length, at + entry.quote.length + entry.after.length) ===
            entry.after
      );
    const candidates = [];
    for (let at = value.indexOf(entry.quote); at >= 0; at = value.indexOf(entry.quote, at + 1))
      candidates.push([at, context(at)]);
    if (candidates.length === 1) return candidates[0][0];
    if (
      exact &&
      context(entry.start) === Number(Boolean(entry.before)) + Number(Boolean(entry.after)) &&
      context(entry.start) > 0
    )
      return entry.start;
    candidates.sort((a, b) => b[1] - a[1]);
    return candidates[0]?.[1] > (candidates[1]?.[1] || 0) ? candidates[0][0] : -1;
  }
  function highlight(value, items) {
    const ranges = items
      .map(item => [anchor(value, item), item.quote.length])
      .filter(([start]) => start >= 0)
      .sort((a, b) => a[0] - b[0]);
    const combined = [];
    for (const [start, length] of ranges) {
      const last = combined.at(-1);
      if (last && start <= last[1]) last[1] = Math.max(last[1], start + length);
      else combined.push([start, start + length]);
    }
    let previous = 0;
    let html = '';
    for (const [start, end] of combined) {
      html +=
        esc(value.slice(previous, start)) + '<mark>' + esc(value.slice(start, end)) + '</mark>';
      previous = end;
    }
    return html + esc(value.slice(previous));
  }

  function install(a) {
    const doc = root.document;
    const data = () => get(a.state());
    const notes = () => a.state().workhub.notes;
    const allowed = (feature, action = 'view') => a.cloud().ready && a.can(feature, action);
    const identity = () => a.cloud().user?.id + ':' + a.cloud().generation;
    const button = (action, label, attributes = '') =>
      '<button type="button" data-whx="' +
      action +
      '" ' +
      attributes +
      '>' +
      esc(label) +
      '</button>';
    const ref = id => 'data-whx-id="' + esc(id) + '"';
    const field = (label, name, value, max, lines = 3) =>
      '<label>' +
      label +
      '<textarea name="' +
      name +
      '" rows="' +
      lines +
      '" maxlength="' +
      max +
      '" required>' +
      esc(value) +
      '</textarea></label>';
    let dialog, dialogIdentity, submission, invokedBy;
    function close(restore = true) {
      if (!dialog) return;
      dialog.close();
      dialog.remove();
      dialog = submission = null;
      if (restore && invokedBy?.isConnected) invokedBy.focus();
    }
    function open(title, html, submit) {
      if (!dialog) {
        invokedBy = doc.activeElement;
        dialog = doc.createElement('dialog');
        dialog.className = 'whx-dialog';
        dialog.setAttribute('aria-labelledby', 'whx-title');
        dialog.addEventListener('cancel', e => {
          e.preventDefault();
          close();
        });
        dialogIdentity = identity();
        doc.body.append(dialog);
        dialog.showModal();
      }
      submission = submit;
      dialog.innerHTML =
        '<header><h2 id="whx-title">' +
        esc(title) +
        '</h2>' +
        button('close', 'Close') +
        '</header><section>' +
        html +
        '<p data-whx-error role="alert"></p></section>';
      (
        dialog.querySelector('textarea, select, input:not([type="checkbox"])') ||
        dialog.querySelector('[data-whx="close"]')
      )?.focus();
    }
    function form(html, label) {
      return (
        '<form data-whx-form>' +
        html +
        '<button class="primary" type="submit">' +
        label +
        '</button></form>'
      );
    }
    function change(feature, action, fn) {
      if (!allowed(feature, action) || (dialog && dialogIdentity !== identity()))
        throw Error('This action is unavailable for the current account.');
      a.mutate(d => fn(get(d), d));
    }
    function inbox() {
      if (!allowed('home')) throw Error('Quick Capture requires My Day access.');
      const rows = data()
        .capture.slice()
        .reverse()
        .map(
          x =>
            '<li class="whx-item"><p class="prewrap hub-sensitive">' +
            esc(x.text) +
            '</p><div class="actions">' +
            (allowed('tasks', 'create') && allowed('home', 'delete')
              ? button('convert', 'Create task', ref(x.id))
              : '') +
            (allowed('home', 'delete') ? button('discard', 'Discard', ref(x.id)) : '') +
            '</div></li>'
        )
        .join('');
      open(
        'Quick Capture Inbox',
        (allowed('home', 'create')
          ? form(
              field('Task or thought', 'text', '', 1000) +
                '<small>Saved to your Inbox. Open it again to turn a capture into a task.</small>',
              'Save to Inbox'
            )
          : '') +
          '<h3>Inbox · ' +
          data().capture.length +
          '</h3>' +
          (rows ? '<ul class="whx-items">' + rows + '</ul>' : '<p>Your Inbox is empty.</p>'),
        input => {
          const value = input.get('text').trim();
          if (!value) throw Error('Enter a task or thought.');
          change('home', 'create', (_, draft) => {
            upgrade(draft, 'capture');
            draft.workhub.captureInbox.push({ id: uid(), text: value, created: Date.now() });
          });
          inbox();
        }
      );
    }
    function discard(id) {
      open(
        'Discard capture',
        form(
          '<p>Remove this item from your Quick Capture Inbox?</p>' + button('capture', 'Keep item'),
          'Discard capture'
        ),
        () => {
          change('home', 'delete', d => remove(d.capture, id));
          inbox();
        }
      );
    }
    function paste(value = '') {
      if (!allowed('tasks', 'create')) throw Error('Task creation is unavailable.');
      open(
        'Paste a list of tasks',
        form(field('One task per line', 'list', value, 40000, 8), 'Preview tasks'),
        input => {
          const raw = input.get('list');
          const tasks = parseTasks(raw);
          if (!tasks.length || tasks.length > 100 || tasks.some(t => t.length > 500))
            throw Error('Enter 1–100 tasks with no more than 500 characters per line.');
          open(
            'Review ' + tasks.length + ' tasks',
            form(
              '<ol class="whx-scroll">' +
                tasks.map(t => '<li>' + esc(t) + '</li>').join('') +
                '</ol>' +
                '<p>These will be created as open Custom tasks.</p>' +
                button('paste', 'Edit list'),
              'Create tasks'
            ),
            () => {
              createTasks(tasks.map(text => ({ text })));
              close();
              a.tell(tasks.length + ' tasks created.');
            }
          );
          dialog.querySelector('[data-whx="paste"]').addEventListener('click', e => {
            e.stopPropagation();
            paste(raw);
          });
        }
      );
    }
    function createTasks(items) {
      change('tasks', 'create', (d, draft) => {
        let number = draft.tasks.reduce((max, task) => Math.max(max, Number(task.number) || 0), 0);
        for (const item of items) {
          let capture;
          if (item.captureId) {
            capture = d.capture.find(x => x.id === item.captureId);
            if (!capture) throw Error('That capture has already been processed.');
            if (!allowed('home', 'delete')) throw Error('This account cannot move captures.');
            remove(d.capture, capture.id);
          }
          draft.tasks.push({
            id: capture?.id || uid(),
            number: String(++number),
            task: item.text,
            priority: '',
            dueDate: '',
            done: false,
            doneDate: '',
            remarks: capture && capture.text !== item.text ? capture.text : '',
            feedback: '',
            boardStatus: 'todo',
            archived: false,
            archivedAt: '',
            taskType: 'Custom',
            linkId: '',
            customLink: '',
            subTasks: [],
          });
        }
      });
    }
    function convert(id) {
      if (!allowed('tasks', 'create') || !allowed('home', 'delete'))
        throw Error('Task creation is unavailable.');
      const item = data().capture.find(x => x.id === id);
      if (!item) return inbox();
      open(
        'Create task from capture',
        form(
          field('Task title', 'text', item.text.replace(/\s+/g, ' ').slice(0, 500), 500),
          'Create task'
        ),
        input => {
          const value = input.get('text').trim();
          if (!value) throw Error('Enter a title.');
          createTasks([{ text: value, captureId: id }]);
          inbox();
          a.tell('Task created.');
        }
      );
    }
    const forNote = (key, id) => data()[key].filter(x => x.noteId === id);
    function editCard(noteId, cardId = '') {
      const note = notes().find(n => n.id === noteId);
      if (!note || !allowed('knowledge', cardId ? 'edit' : 'create'))
        throw Error('This note is unavailable for editing.');
      const previous = forNote('cards', noteId).find(x => x.id === cardId);
      const quote =
        (selectedPassage(noteId) || pendingSelection)?.quote.trim().slice(0, 1000) || '';
      open(
        previous ? 'Edit review card' : 'New review card',
        form(
          '<p>' +
            esc(note.title) +
            '</p>' +
            field('Question', 'question', previous?.question, 500) +
            field('Answer', 'answer', previous?.answer ?? quote, 1500) +
            (previous && allowed('knowledge', 'delete')
              ? button('delete-card', 'Remove card', ref(previous.id))
              : ''),
          'Save card'
        ),
        input => {
          const question = input.get('question').trim();
          const answer = input.get('answer').trim();
          change('knowledge', cardId ? 'edit' : 'create', (d, draft) => {
            const old = d.cards.find(x => x.id === cardId);
            if (cardId && !old) throw Error('This card was removed.');
            const card = { id: cardId || uid(), noteId, question, answer, due: 0, interval: 0 };
            if (old) Object.assign(old, card);
            else {
              upgrade(draft, 'cards');
              draft.workhub.reviewCards.push(card);
            }
          });
          close();
          a.render();
          a.tell('Review card saved.');
        }
      );
    }
    function addComment(paragraph, noteId, start, end) {
      if (!allowed('knowledge', 'create'))
        throw Error('Comments are unavailable for this account.');
      const value = paragraph.textContent;
      const quote = value.slice(start, end);
      if (!quote.trim() || quote.length > 1000)
        throw Error('Select up to 1,000 characters in one passage.');
      const section = paragraph.dataset.whxPassage;
      open(
        'Comment on passage',
        form(
          '<blockquote>' + esc(quote) + '</blockquote>' + field('Comment', 'text', '', 1500),
          'Save comment'
        ),
        input => {
          const text = input.get('text').trim();
          const entry = {
            id: uid(),
            noteId,
            section,
            start,
            quote,
            text,
            before: value.slice(Math.max(0, start - 32), start),
            after: value.slice(end, end + 32),
          };
          change('knowledge', 'create', (_, draft) => {
            const note = draft.workhub.notes.find(n => n.id === noteId);
            if (!note || anchor(note[section] || '', entry) < 0)
              throw Error('This passage changed. Select the current text and try again.');
            upgrade(draft, 'comments');
            draft.workhub.passageComments.push(entry);
          });
          close();
          a.render();
        }
      );
    }
    function passage(note, key, label, value) {
      const rows = forNote('comments', note.id).filter(c => c.section === key);
      if (!value && !rows.length) return '';
      return (
        '<section class="rv-note-section"><h3>' +
        label +
        '</h3><p class="prewrap hub-sensitive" data-whx-passage="' +
        key +
        '" data-whx-note="' +
        esc(note.id) +
        '">' +
        highlight(value || '', rows) +
        '</p>' +
        (rows.length
          ? '<details class="whx-comments"><summary>Passage comments (' +
            rows.length +
            ')</summary><ul class="whx-items">' +
            rows
              .map(
                c =>
                  '<li class="whx-item hub-sensitive"><blockquote>' +
                  esc(c.quote) +
                  '</blockquote>' +
                  (anchor(value || '', c) < 0
                    ? '<small>The original passage has changed or been removed.</small>'
                    : '') +
                  '<p class="prewrap">' +
                  esc(c.text) +
                  '</p>' +
                  (allowed('knowledge', 'delete')
                    ? button('delete-comment', 'Remove comment', ref(c.id))
                    : '') +
                  '</li>'
              )
              .join('') +
            '</ul></details>'
          : '') +
        '</section>'
      );
    }
    function deleteItem(key, id, label) {
      open(
        'Remove ' + label,
        form('<p>Permanently remove this ' + label + '?</p>', 'Remove ' + label),
        () => {
          change('knowledge', 'delete', d => remove(d[key], id));
          close();
          a.render();
        }
      );
    }
    function study() {
      if (!allowed('knowledge')) throw Error('Knowledge is unavailable.');
      const active = new Set(notes().map(n => n.id));
      const due = data()
        .cards.filter(c => active.has(c.noteId) && c.due <= Date.now())
        .sort((a, b) => a.due - b.due);
      open(
        'Knowledge study',
        '<p>' +
          due.length +
          ' review cards due.</p><div class="actions">' +
          (allowed('knowledge', 'edit') && due.length ? button('review', 'Review due cards') : '') +
          button('quiz-setup', 'Quiz by folder') +
          (allowed('knowledge', 'export') ? button('pack', 'Make printable study pack') : '') +
          '</div><p>Open a Knowledge note and choose New review card to add questions for study.</p>'
      );
    }
    const day = 86400000;
    function review() {
      const noteMap = new Map(notes().map(n => [n.id, n]));
      const card = data()
        .cards.filter(c => noteMap.has(c.noteId) && c.due <= Date.now())
        .sort((a, b) => a.due - b.due)[0];
      if (!card) return study();
      open(
        'Review card',
        '<p>' +
          esc(noteMap.get(card.noteId).title) +
          '</p><h3>' +
          esc(card.question) +
          '</h3><details><summary>Show answer</summary><p class="prewrap">' +
          esc(card.answer) +
          '</p><div class="actions">' +
          button('rate-again', 'Again', ref(card.id)) +
          button('rate-hard', 'Hard', ref(card.id)) +
          button('rate-good', 'Got it', ref(card.id)) +
          '</div></details>'
      );
    }
    function rate(id, rating) {
      change('knowledge', 'edit', d => {
        const card = d.cards.find(c => c.id === id);
        if (!card || card.due > Date.now()) throw Error('This card has already been reviewed.');
        card.interval =
          rating === 'again'
            ? 0
            : rating === 'hard'
              ? 1
              : Math.min(180, card.interval ? card.interval * 2 : 3);
        card.due = Date.now() + (card.interval ? card.interval * day : 600000);
      });
      review();
    }
    function folderSelection() {
      const folders = a.state().workhub.knowledgeFolders || [];
      const byId = new Map(folders.map(f => [f.id, f]));
      function path(folder) {
        const names = [];
        for (let f = folder; f; f = byId.get(f.parentId)) names.unshift(f.name);
        return names.join(' / ');
      }
      const option = (id, label) =>
        '<label class="check-label"><input type="checkbox" name="folder" value="' +
        esc(id) +
        '"> ' +
        esc(label) +
        '</label>';
      return (
        '<fieldset><legend>Knowledge folders</legend><p>Leave blank to include all notes.</p><div class="whx-scroll">' +
        option('', 'Unfiled notes') +
        folders.map(f => option(f.id, path(f))).join('') +
        '</div></fieldset>'
      );
    }

    function quizSetup() {
      open(
        'Mock quiz by folder',
        form(
          folderSelection() +
            '<label>Questions<input name="count" type="number" min="1" max="50" value="10" required></label>',
          'Start quiz'
        ),
        input => {
          if (!allowed('knowledge')) throw Error('Knowledge is unavailable.');
          const chosen = input.getAll('folder');
          const folders = a.state().workhub.knowledgeFolders || [];
          const belongs = new Set(chosen.filter(Boolean));
          for (let size = 0; size !== belongs.size; ) {
            size = belongs.size;
            for (const item of folders) if (belongs.has(item.parentId)) belongs.add(item.id);
          }
          if (chosen.includes('')) belongs.add('');
          const titles = new Map(
            notes()
              .filter(n => !chosen.length || belongs.has(n.folderId || ''))
              .map(n => [n.id, n.title])
          );
          const available = data().cards.filter(c => titles.has(c.noteId));
          if (!available.length)
            throw Error('Add review cards to notes in the selected folders first.');
          for (let i = available.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [available[i], available[j]] = [available[j], available[i]];
          }
          quiz(available.slice(0, Math.min(50, Math.max(1, Number(input.get('count'))))), titles);
        }
      );
    }
    function quiz(cards, titles) {
      open(
        'Mock quiz',
        form(
          cards
            .map((card, i) => field(esc(i + 1 + '. ' + card.question), 'q' + i, '', 1500, 2))
            .join(''),
          'Check answers'
        ),
        input => {
          if (!allowed('knowledge')) throw Error('Knowledge is unavailable.');
          const normalize = v => v.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
          const results = cards.map((c, i) => ({
            answer: input.get('q' + i),
            correct: normalize(input.get('q' + i)) === normalize(c.answer),
            card: c,
          }));
          const score = results.filter(r => r.correct).length;
          const topics = [
            ...new Set(results.filter(r => !r.correct).map(r => titles.get(r.card.noteId))),
          ];
          open(
            'Quiz results',
            '<p><strong>' +
              score +
              ' / ' +
              cards.length +
              '</strong> answers matched the saved wording.</p>' +
              (topics.length ? '<p>Review ' + esc(topics.join(', ')) + '.</p>' : '') +
              '<ol class="whx-items">' +
              results
                .map(
                  r =>
                    '<li class="whx-item"><strong>' +
                    esc(r.card.question) +
                    '</strong><p>' +
                    (r.correct ? 'Correct' : 'Review your answer') +
                    '</p><p class="prewrap">Your answer · ' +
                    esc(r.answer) +
                    '</p><p class="prewrap">Saved answer · ' +
                    esc(r.card.answer) +
                    '</p></li>'
                )
                .join('') +
              '</ol>' +
              button('quiz-setup', 'Start another quiz')
          );
        }
      );
    }
    function pack() {
      if (!allowed('knowledge', 'export')) throw Error('Knowledge export is unavailable.');
      const allNotes = notes();
      const cards = allNotes.flatMap(n =>
        forNote('cards', n.id).map(c => ({ ...c, topic: n.title }))
      );
      const choices = (items, key, label) =>
        items.length
          ? '<fieldset><legend>' +
            label +
            '</legend><div class="whx-scroll">' +
            items
              .map(
                x =>
                  '<label class="check-label"><input type="checkbox" name="' +
                  key +
                  '" value="' +
                  esc(x.id) +
                  '"> ' +
                  esc(key === 'note' ? x.title : x.question + ' · ' + x.topic) +
                  '</label>'
              )
              .join('') +
            '</div></fieldset>'
          : '<p>No ' + label.toLowerCase() + ' available.</p>';
      open(
        'Printable study pack',
        form(
          '<label>Pack title<input name="title" value="Knowledge study pack" maxlength="120" required></label>' +
            choices(allNotes, 'note', 'Knowledge notes') +
            choices(cards, 'card', 'Review questions'),
          'Print / Save as PDF'
        ),
        input => {
          if (!allowed('knowledge', 'export')) throw Error('Knowledge export is unavailable.');
          const ids = new Set(input.getAll('note'));
          const cardIds = new Set(input.getAll('card'));
          const chosen = notes().filter(n => ids.has(n.id));
          const selected = data().cards.filter(
            c => cardIds.has(c.id) && notes().some(n => n.id === c.noteId)
          );
          if (!chosen.length && !selected.length)
            throw Error('Select at least one note or question.');
          const title = input.get('title').trim();
          if (!title) throw Error('Enter a pack title.');
          print(title, chosen, selected);
        }
      );
    }
    function print(title, chosen, cards) {
      const popup = root.open('', '_blank');
      if (!popup) throw Error('Allow popups for WorkHub to open the printable pack.');
      popup.opener = null;
      const html =
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' +
        esc(title) +
        '</title><style>body{max-width:52rem;margin:2rem auto;padding:1rem;color:#141414;font:12pt/1.55 system-ui,sans-serif}' +
        'p{white-space:pre-wrap;overflow-wrap:anywhere}h1,h2,h3{break-after:avoid}li{break-inside:avoid}.key{break-before:page}' +
        '@media print{button{display:none}body{max-width:none;margin:0;padding:0}}</style></head><body><button type="button">Print / Save as PDF</button><h1>' +
        esc(title) +
        '</h1>' +
        chosen
          .map(
            n =>
              '<section><h2>' +
              esc(n.title) +
              '</h2>' +
              sections
                .map(([key, label]) =>
                  n[key] ? '<h3>' + label + '</h3><p>' + esc(n[key]) + '</p>' : ''
                )
                .join('') +
              '</section>'
          )
          .join('') +
        (cards.length
          ? '<section><h2>Questions</h2><ol>' +
            cards.map(c => '<li><p>' + esc(c.question) + '</p></li>').join('') +
            '</ol></section><section class="key"><h2>Answer key</h2><ol>' +
            cards.map(c => '<li><p>' + esc(c.answer) + '</p></li>').join('') +
            '</ol></section>'
          : '') +
        '</body></html>';
      popup.document.open();
      popup.document.write(html);
      popup.document.close();
      popup.document.querySelector('button').addEventListener('click', () => popup.print());
      popup.focus();
    }
    const error = e => {
      const output = dialog?.querySelector('[data-whx-error]');
      if (output) output.textContent = e.message;
      else a.tell(e.message, true);
    };
    doc.addEventListener('submit', e => {
      if (!dialog?.contains(e.target) || !e.target.hasAttribute('data-whx-form')) return;
      e.preventDefault();
      try {
        if (dialogIdentity !== identity()) throw Error('Reopen this tool in the current account.');
        submission?.(new root.FormData(e.target));
      } catch (e) {
        error(e);
      }
    });
    let pendingSelection;
    const selectedPassage = noteId => {
      const selection = doc.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) return null;
      const range = selection.getRangeAt(0);
      const passage = node =>
        (node.nodeType === 1 ? node : node.parentElement)?.closest('[data-whx-passage]');
      const p = passage(range.startContainer);
      if (!p || p !== passage(range.endContainer) || p.dataset.whxNote !== noteId) return null;
      const offset = (node, index) => {
        const before = doc.createRange();
        before.selectNodeContents(p);
        before.setEnd(node, index);
        return before.toString().length;
      };
      const start = offset(range.startContainer, range.startOffset);
      const end = offset(range.endContainer, range.endOffset);
      return { p, start, end, quote: p.textContent.slice(start, end) };
    };
    doc.addEventListener(
      'pointerdown',
      e => {
        const b = e.target.closest?.('[data-whx="comment"], [data-whx="card"]');
        pendingSelection = b ? selectedPassage(b.dataset.whxId) : null;
      },
      true
    );
    doc.addEventListener('click', e => {
      const b = e.target.closest?.('[data-whx]');
      if (!b) return;
      const action = b.dataset.whx;
      const id = b.dataset.whxId;
      try {
        if (dialog && dialogIdentity !== identity()) {
          close(false);
          return;
        }
        if (action === 'close') close();
        else if (action === 'capture') inbox();
        else if (action === 'convert') convert(id);
        else if (action === 'discard') discard(id);
        else if (action === 'paste') paste();
        else if (action === 'study') study();
        else if (action === 'review') review();
        else if (action === 'quiz-setup') quizSetup();
        else if (action === 'pack') pack();
        else if (action === 'card') {
          editCard(id, b.dataset.whxCard);
          pendingSelection = null;
        } else if (action === 'delete-card') deleteItem('cards', id, 'card');
        else if (action === 'delete-comment') deleteItem('comments', id, 'comment');
        else if (action.startsWith('rate-')) rate(id, action.slice(5));
        else if (action === 'comment') {
          const selected = selectedPassage(id) || pendingSelection;
          pendingSelection = null;
          if (!selected?.p.isConnected)
            throw Error('Select text inside one note section, then choose Comment on selection.');
          addComment(selected.p, id, selected.start, selected.end);
        }
      } catch (e) {
        error(e);
      }
    });
    return {
      passage,
      studyButton: () => button('study', 'Study tools'),
      noteActions(id) {
        if (!allowed('knowledge', 'create')) return '';
        return (
          button('card', 'New review card', ref(id)) +
          button('comment', 'Comment on selection', ref(id))
        );
      },
      cards(id) {
        const cards = forNote('cards', id);
        return cards.length
          ? '<details><summary>Review cards (' +
              cards.length +
              ')</summary><ul class="whx-items">' +
              cards
                .map(
                  c =>
                    '<li class="whx-item"><p>' +
                    esc(c.question) +
                    '</p>' +
                    (allowed('knowledge', 'edit')
                      ? button('card', 'Edit card', ref(id) + ' data-whx-card="' + esc(c.id) + '"')
                      : '') +
                    '</li>'
                )
                .join('') +
              '</ul></details>'
          : '';
      },
      sync() {
        const trigger = doc.getElementById('whx-capture');
        if (trigger) trigger.hidden = !allowed('home');
        if (dialog && dialogIdentity !== identity()) close(false);
      },
    };
  }
  root.WorkHubEnhancements = { validate, install, parseTasks, anchor, highlight };
})(typeof window === 'object' ? window : globalThis);
