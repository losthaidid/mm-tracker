/**
 * workbench.js
 * Record previews, quick status actions and troubleshooting cases.
 * Investigation records save under state.workhub.lab. Installs the visual lab workshop.
 * Use a.mutate() for case edits; opening a preview should only change the interface.
 * File map: docs/FILE-MAP.md
 */
/* Compact record actions, previews and the account-owned troubleshooting lab. */
(function (root) {
  'use strict';
  const esc = v =>
    String(v ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const uid = () =>
    root.crypto?.randomUUID?.() ||
    'lab-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  const CASE_STATUSES = ['Investigating', 'Testing', 'Solved'],
    OUTCOMES = ['Trying', 'Failed', 'Passed', 'Inconclusive'];
  function upgrade(d) {
    if (d.workhub && d.workhub.lab === undefined) d.workhub.lab = [];
    root.WorkHubLabWorkshop?.upgrade(d);
    return d;
  }
  function validate(d) {
    const rows = d.workhub?.lab;
    if (!Array.isArray(rows) || rows.length > 1000)
      throw Error('The troubleshooting lab supports up to 1,000 cases.');
    const text = (v, n = 32767) =>
        typeof v === 'string' &&
        v.length <= n &&
        !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v),
      ids = new Set();
    let total = 0;
    for (const r of rows) {
      if (
        !r ||
        !text(r.id, 100) ||
        !r.id ||
        ids.has(r.id) ||
        !text(r.title, 500) ||
        !r.title.trim() ||
        !CASE_STATUSES.includes(r.status) ||
        typeof r.archived !== 'boolean' ||
        ![
          'error',
          'cause',
          'solution',
          'notes',
          'system',
          'tcodes',
          'projectId',
          'ticketId',
          'knowledgeId',
          'createdAt',
          'updatedAt',
        ].every(k => text(r[k])) ||
        (r.status === 'Solved' && !r.solution.trim()) ||
        !Array.isArray(r.attempts) ||
        r.attempts.length > 200
      )
        throw Error('Check the troubleshooting case and its solution.');
      ids.add(r.id);
      const attempts = new Set();
      total += r.attempts.length;
      for (const p of r.attempts) {
        if (
          !p ||
          !text(p.id, 100) ||
          !p.id ||
          attempts.has(p.id) ||
          !text(p.title, 500) ||
          !p.title.trim() ||
          !['action', 'result', 'createdAt', 'updatedAt'].every(k => text(p[k])) ||
          !OUTCOMES.includes(p.outcome)
        )
          throw Error('Check the troubleshooting attempt.');
        attempts.add(p.id);
      }
    }
    if (total > 5000) throw Error('The lab supports up to 5,000 investigation attempts.');
    root.WorkHubLabWorkshop?.validate(d);
  }
  function install(a) {
    const $ = id => document.getElementById(id),
      state = () => a.state(),
      cases = () => state().workhub.lab,
      btn = (action, label, attrs = '', cls = '') =>
        `<button type="button" class="${cls}" data-bench="${action}" ${attrs}>${label}</button>`;
    const attrs = (kind, id, parent = '') =>
      `data-kind="${esc(kind)}" data-id="${esc(id)}" data-parent="${esc(parent)}"`;
    let selected = '',
      query = '',
      view = 'active',
      peekTarget = null,
      hoverTimer = 0,
      hideTimer = 0,
      press = null,
      longPressTarget = null,
      suppressUntil = 0,
      focusPauseUntil = 0,
      statusReturn = null,
      owner = '';
    const workshop = root.WorkHubLabWorkshop?.install({ ...a, caseForm, attemptForm, openRecord });
    const rememberFilters = root.WorkHubFilterMemory?.track(
      'troubleshooting-lab',
      () => ({ query, view }),
      saved => ({ query, view } = saved)
    );
    function resetOwner() {
      const next = a.owner?.() || '';
      if (next !== owner) {
        owner = next;
        selected = '';
        query = '';
        view = 'active';
        statusReturn = null;
        closePeek();
      }
    }
    function resolve(kind, id, parent = '') {
      const d = state();
      let r,
        title,
        status,
        notes,
        feedback,
        next = '';
      if (kind === 'taskSub' || kind === 'specSub') {
        const p = d[kind === 'taskSub' ? 'tasks' : 'specs'].find(x => x.id === parent);
        r = p?.[kind === 'taskSub' ? 'subTasks' : 'subItems']?.find(x => x.id === id);
        title = r?.title;
        status = r?.status;
        notes = r?.remarks;
        feedback = r?.feedback || '';
        next = p ? 'Main item: ' + (p.task || p.description) : '';
      } else if (kind === 'schedule') {
        const split = id.split('|'),
          slot = d.schedule.find(x => x.date === split[0] && x.time === split[1]);
        if (slot) {
          const plan = d.projectPlans.find(x => x.id === slot.planId);
          r = slot;
          title = a.entryTitle({ slot });
          status = plan?.status || 'Scheduled';
          notes = slot.text;
          next = slot.date + ' · ' + slot.time + '–' + (plan?.endTime || slot.endTime || '');
        }
      } else {
        r = (kind === 'notes' ? d.workhub.notes : kind === 'lab' ? cases() : d[kind])?.find(
          x => x.id === id
        );
        if (r) {
          title = r.task || r.description || r.title || r.name || r.ticket;
          status =
            kind === 'tasks' ? root.WorkHubTaskCompletion.status(r) : r.status || r.phase || '';
          notes = r.remarks || r.body || r.notes || r.error || r.history || '';
          feedback = r.feedback || '';
          if (kind === 'tasks')
            next =
              r.subTasks.find(x => x.status !== 'Completed')?.title || 'All subtasks are complete.';
          if (kind === 'tickets') next = [r.object, r.action].filter(Boolean).join(' · ');
        }
      }
      if (kind === 'tickets' && r) notes = a.latestHistory(r);
      return r
        ? {
            record: r,
            kind,
            id,
            parent,
            title: String(title || 'Record'),
            status,
            notes: typeof notes === 'string' ? notes : '',
            feedback,
            next,
          }
        : null;
    }
    function statuses(kind) {
      return kind === 'tasks'
        ? Object.entries(root.WorkHubTaskCompletion.BOARD)
        : (
            (kind === 'tickets'
              ? a.statusOptions.tickets
              : kind === 'specs'
                ? a.statusOptions.specs
                : ['taskSub', 'specSub'].includes(kind)
                  ? a.statusOptions.subtasks
                  : []) || []
          ).map(x => [x, x]);
    }
    function openRecord(kind, id, parent = '') {
      closePeek();
      a.closeModal();
      if (kind === 'tickets') a.ticket(id);
      else if (kind === 'tasks' || kind === 'taskSub')
        void a.hubAction({ dataset: { hub: 'task-detail', id: parent || id } });
      else if (kind === 'specSub') a.openSubItems(parent);
      else if (kind === 'specs') a.editRecord('specs', id);
      else if (kind === 'projects') a.project(id);
      else if (kind === 'notes') void a.hubAction({ dataset: { hub: 'note-view', id } });
      else if (kind === 'lab') {
        selected = id;
        a.navigate('lab');
      } else if (kind === 'schedule') {
        const [date, time] = id.split('|');
        a.viewBooking(date, time);
      }
    }
    function changeStatus(kind, id, parent, value, date) {
      const found = resolve(kind, id, parent);
      if (!found) throw Error('This record no longer exists.');
      if (!statuses(kind).some(([v]) => v === value)) throw Error('Choose a valid status.');
      if (date && ['specs', 'specSub'].includes(kind) && !root.WorkHubReminders.validDate(date))
        throw Error('Choose a valid status date.');
      const finishChildren =
        kind === 'specs' &&
        value === 'Completed' &&
        found.record.subItems?.some(sub => sub.status !== 'Completed');
      if (
        (!date && found.record.status === value && !finishChildren) ||
        (kind === 'tasks' && root.WorkHubTaskCompletion.status(found.record) === value)
      )
        return true;
      return a.mutate(d => {
        if (kind === 'tasks') {
          const t = d.tasks.find(x => x.id === id);
          if (t.archived) throw Error('Restore the task before changing its status.');
          root.WorkHubTaskCompletion.setStatus(t, value, a.today());
        } else if (kind === 'taskSub' || kind === 'specSub') {
          const p = d[kind === 'taskSub' ? 'tasks' : 'specs'].find(x => x.id === parent);
          if (p.archived) throw Error('Restore the main item before changing its status.');
          const r = p[kind === 'taskSub' ? 'subTasks' : 'subItems'].find(x => x.id === id);
          r.status = value;
          if (kind === 'specSub' && date) {
            r.statusDate = date;
            r._statusDateExplicit = true;
          }
          r.updatedAt = new Date().toISOString();
        } else {
          const r = d[kind].find(x => x.id === id);
          r.status = value;
          if (kind === 'specs' && value === 'Completed') r._completeSubItems = true;
          if (kind === 'specs' && date) {
            r.statusDate = date;
            r._statusDateExplicit = true;
          }
        }
      });
    }
    function statusMenu(kind, id, parent = '', fromModal = false) {
      const found = resolve(kind, id, parent),
        choices = statuses(kind);
      if (!found || !choices.length) return;
      closePeek();
      statusReturn = fromModal ? { kind, id, parent } : null;
      a.openModal(
        'Update status',
        `<div class="bench-status"><p class="hub-kicker">${esc(kind === 'tasks' ? 'MAIN TASK' : kind === 'taskSub' ? 'SUB-ITEM' : 'RECORD STATUS')}</p><h3>${esc(found.title)}</h3>${kind === 'tasks' && found.record.subTasks?.length ? '<p class="hub-meta">Changing this status also updates all ' + found.record.subTasks.length + ' linked sub-item(s).</p>' : ''}${['specs', 'specSub'].includes(kind) ? '<label for="benchStatusDate">Status date</label><input id="benchStatusDate" type="date" min="1900-01-01" max="9999-12-31" value="' + esc(a.today()) + '"><p class="hub-meta">Today is captured automatically. Choose another date if needed.</p>' : ''}<div class="bench-status-options">${choices.map(([value, label]) => btn('status-pick', esc(label), attrs(kind, id, parent) + ` data-value="${esc(value)}" aria-pressed="${value === found.status}"`, value === found.status ? 'selected' : '')).join('')}</div><div class="modal-actions">${btn('status-cancel', 'Cancel')}</div></div>`
      );
    }
    function objectMenu(id) {
      const t = state().tickets.find(t => t.id === id);
      if (!t || t.status !== 'Pending') return;
      const choices = state().lists?.ticketObjects || [];
      a.openModal(
        'Update ticket object',
        '<div class="bench-status"><p class="hub-kicker">PENDING TICKET · OBJECT</p><h3>' +
          esc(t.ticket) +
          '</h3><div class="bench-status-options">' +
          choices
            .map(value =>
              btn(
                'object-pick',
                esc(value),
                'data-id="' +
                  esc(id) +
                  '" data-value="' +
                  esc(value) +
                  '" data-owner="' +
                  esc(owner) +
                  '" aria-pressed="' +
                  (value === t.object) +
                  '"',
                value === t.object ? 'selected' : ''
              )
            )
            .join('') +
          '</div><div class="modal-actions">' +
          btn('cancel', 'Cancel') +
          '</div></div>'
      );
    }
    function setPreview(el, kind, id, parent = '') {
      if (!el || el.dataset.peekKind) return;
      el.dataset.peekKind = kind;
      el.dataset.peekId = id;
      el.dataset.peekParent = parent;
      if (!el.matches('button,a,input,select,textarea')) {
        el.tabIndex = 0;
        el.setAttribute('role', 'button');
      }
      el.classList.add('bench-peek-target');
      el.title = 'Hover or hold to preview · use Enter for a preview';
    }
    function statusButton(host, kind, id, parent = '') {
      if (!host || host.querySelector('[data-bench="status"]')) return;
      const found = resolve(kind, id, parent);
      if (!found || !statuses(kind).length) return;
      const tag =
          host.querySelector('[data-task-state-indicator]') ||
          [...host.querySelectorAll('.tag,.hub-badge')].find(
            x => x.textContent.trim() === found.status
          ),
        b = document.createElement('button');
      b.type = 'button';
      b.className = 'bench-status-badge';
      b.dataset.bench = 'status';
      b.dataset.kind = kind;
      b.dataset.id = id;
      b.dataset.parent = parent;
      if (kind === 'tasks') b.dataset.taskTone = found.status;
      if (kind === 'taskSub')
        b.dataset.taskTone = Object.keys(root.WorkHubTaskCompletion.SUB_STATUS).find(
          key => root.WorkHubTaskCompletion.SUB_STATUS[key] === found.status
        );
      b.disabled =
        !!found.record.archived ||
        !!(
          parent &&
          state()[kind === 'taskSub' ? 'tasks' : 'specs']?.find(p => p.id === parent)?.archived
        );
      b.textContent = statuses(kind).find(([v]) => v === found.status)?.[1] || found.status;
      b.setAttribute('aria-label', 'Change status: ' + b.textContent);
      if (tag) tag.replaceWith(b);
      else host.append(b);
      const card = host.closest('.ticket-queue-card,.subitem-manager-row') || host;
      for (const select of card.querySelectorAll(
        'select[data-ticket-status],select[data-subitem-status]'
      ))
        select.hidden = true;
    }
    function decorateRecords(scope) {
      for (const b of scope.querySelectorAll('[data-action="edit"][data-group]')) {
        const kind = b.dataset.group;
        if (!['tickets', 'tasks', 'specs'].includes(kind)) continue;
        const card =
          b.closest('.ticket-queue-card,.task-main-card,.item-card,tr,article') ||
          b.closest('.hub-detail');
        if (!card) continue;
        const id = b.dataset.id;
        setPreview(card.querySelector('h3,h4,.ticket-button,.desc'), kind, id);
        if (!card.matches('[data-pi-row]'))
          statusButton(
            card.querySelector(
              '.task-card-meta,.task-card-heading,.item-card-head,.ticket-card-head,.row-actions'
            ) || card,
            kind,
            id
          );
      }
      for (const card of scope.querySelectorAll('[data-task-card]')) {
        setPreview(card.querySelector('h4'), 'tasks', card.dataset.taskCard);
        statusButton(card.querySelector('.flex-title'), 'tasks', card.dataset.taskCard);
      }
      for (const b of scope.querySelectorAll(
        '[data-action="edit-task-sub"],[data-hub="subtask-edit"][data-id]'
      )) {
        const card = b.closest('.task-child,.hub-card');
        if (card) {
          setPreview(card.querySelector('strong'), 'taskSub', b.dataset.id, b.dataset.parent);
          statusButton(
            card.querySelector('.task-child-head') || card,
            'taskSub',
            b.dataset.id,
            b.dataset.parent
          );
        }
      }
      for (const b of scope.querySelectorAll(
        '[data-action="edit-subitem"],[data-action="edit-sub-item"]'
      )) {
        const card =
          b.closest('article,tr,.sub-item,.subitem-card,.subitem-manager-row') || b.parentElement;
        setPreview(card.querySelector('strong,h4'), 'specSub', b.dataset.id, b.dataset.parent);
        if (!card.matches('.pi-inline-child'))
          statusButton(card, 'specSub', b.dataset.id, b.dataset.parent);
      }
      for (const b of scope.querySelectorAll('[data-action="open-booking"]'))
        setPreview(b, 'schedule', b.dataset.date + '|' + b.dataset.time);
      for (const b of scope.querySelectorAll('[data-hub="note-view"]')) {
        const card = b.closest('.hub-card');
        if (card) setPreview(card.querySelector('h3'), 'notes', b.dataset.id);
      }
    }
    function closePeek(restore = false) {
      clearTimeout(hoverTimer);
      clearTimeout(hideTimer);
      const target = peekTarget;
      $('benchPeek')?.remove();
      if (target) {
        target.removeAttribute('aria-expanded');
        target.removeAttribute('aria-controls');
      }
      peekTarget = null;
      if (restore === true && target?.isConnected) {
        focusPauseUntil = Date.now() + 500;
        target.focus({ preventScroll: true });
      }
    }
    function peek(target, keyboard = false) {
      if (
        !a.ready() ||
        document.hidden ||
        document.body.matches('.hub-private,.hub-present') ||
        document.querySelector('dialog[open]')
      )
        return;
      const info = resolve(
        target.dataset.peekKind,
        target.dataset.peekId,
        target.dataset.peekParent
      );
      if (!info) return;
      closePeek();
      peekTarget = target;
      const el = document.createElement('aside');
      el.id = 'benchPeek';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Record preview');
      el.innerHTML = `<div class="flex-title"><span class="hub-kicker">QUICK PEEK</span>${btn('peek-close', '×', 'aria-label="Close preview"')}</div><h3>${esc(info.title)}</h3><span class="hub-badge">${esc(statuses(info.kind).find(([v]) => v === info.status)?.[1] || info.status || 'Reference')}</span><h4>Latest notes</h4><p>${esc(info.notes.slice(0, 500)) || 'No notes yet.'}</p>${info.feedback ? '<h4>Feedback</h4><p>' + esc(info.feedback.slice(0, 250)) + '</p>' : ''}${info.next ? '<h4>Next / context</h4><p>' + esc(info.next) + '</p>' : ''}<div class="actions">${btn('open', 'Open record', attrs(info.kind, info.id, info.parent), 'primary')}${statuses(info.kind).length ? btn('status', 'Change status', attrs(info.kind, info.id, info.parent)) : ''}${info.kind === 'tickets' ? btn('case-new', 'Investigate in lab', `data-ticket="${esc(info.id)}"`) : ''}</div>`;
      document.body.append(el);
      const v = root.visualViewport,
        w = Math.min(360, (v?.width || root.innerWidth) - 24),
        h = Math.min(440, (v?.height || root.innerHeight) - 24),
        x = v?.offsetLeft || 0,
        y = v?.offsetTop || 0,
        r = target.getBoundingClientRect();
      Object.assign(el.style, {
        width: w + 'px',
        maxHeight: h + 'px',
        left: Math.max(x + 12, Math.min(x + (v?.width || root.innerWidth) - w - 12, r.left)) + 'px',
        top:
          Math.max(y + 12, Math.min(y + (v?.height || root.innerHeight) - h - 12, r.bottom + 8)) +
          'px',
      });
      target.setAttribute('aria-expanded', 'true');
      target.setAttribute('aria-controls', 'benchPeek');
      if (keyboard) el.querySelector('button')?.focus({ preventScroll: true });
    }
    function scheduleKind(slot, d = state()) {
      const task = slot.kind === 'task' ? d.tasks.find(x => x.id === slot.linkId) : null,
        session = d.workhub.sessions.find(x => x.id === slot.sessionId);
      if (root.WorkHubLeave.isLeave(slot.kind)) return slot.kind;
      return slot.kind === 'project' || slot.planId
        ? 'projects'
        : slot.kind === 'ticket' ||
            slot.ticketId ||
            session?.kind === 'ticket' ||
            task?.taskType === 'Ticket'
          ? 'tickets'
          : slot.kind === 'task'
            ? 'tasks'
            : 'custom';
    }
    const projectLocation = slot =>
      slot.location ||
      state().projectPlans.find(p => p.id === slot.planId)?.location ||
      'Not specified';
    const projectLocations = () => [
      ...new Set([
        ...state().lists.workLocations,
        ...state()
          .schedule.filter(s => scheduleKind(s) === 'projects')
          .map(projectLocation),
      ]),
    ];
    function locationHue(location) {
      const all = [...new Set([...projectLocations(), location])],
        index = all.indexOf(location),
        palette = [156, 205, 258, 95, 181, 232, 279, 132];
      return palette[index] ?? 145 + ((index * 47) % 135);
    }
    function decorateSchedule() {
      for (const b of document.querySelectorAll('#view [data-action="open-booking"]')) {
        const slot = state().schedule.find(
          s => s.date === b.dataset.date && s.time === b.dataset.time
        );
        if (!slot) continue;
        const kind = scheduleKind(slot),
          location = projectLocation(slot);
        b.dataset.entryKind = kind;
        b.dataset.entryLocation = kind === 'projects' ? location : '';
        b.style.setProperty(
          '--entry-hue',
          String(
            kind === 'projects'
              ? locationHue(location)
              : kind === 'tasks'
                ? 32
                : kind === 'tickets'
                  ? 310
                  : kind === 'annual-leave'
                    ? 264
                    : kind === 'medical-leave'
                      ? 182
                      : 210
          )
        );
      }
      if (
        document.querySelector('#view .schedule-workspace,#view .schedule-v10') &&
        !$('benchScheduleLegend')
      ) {
        const el = document.createElement('div');
        el.id = 'benchScheduleLegend';
        el.className = 'bench-schedule-legend';
        el.setAttribute('aria-label', 'Schedule colour legend');
        el.innerHTML = [
          ...projectLocations().map(l => [locationHue(l), 'Project · ' + l]),
          [32, 'Task'],
          [310, 'Ticket / ticket-linked task'],
          ...root.WorkHubLeaveBalancesEngine.types(state())
            .filter(t => !t.archived || state().schedule.some(s => s.kind === t.id))
            .map(t => [
              t.id === 'annual-leave' ? 264 : t.id === 'medical-leave' ? 182 : 210,
              t.name,
            ]),
          [210, 'Other activity'],
        ]
          .map(
            ([h, label]) =>
              `<span style="--entry-hue:${h}"><i aria-hidden="true"></i>${esc(label)}</span>`
          )
          .join('');
        const host = document.querySelector('#view .schedule-workspace,#view .schedule-v10');
        (host.querySelector('.workspace-heading') || host.firstElementChild).after(el);
      }
    }
    function decorate() {
      resetOwner();
      closePeek();
      decorateRecords($('view'));
      decorateSchedule();
      workshop?.mount();
      const tab = $('tabs');
      if (tab && !tab.querySelector('[data-tab="lab"]')) {
        const b = document.createElement('button');
        b.dataset.tab = 'lab';
        b.textContent = 'Troubleshooting lab';
        tab.append(b);
      }
    }
    const input = (name, label, value = '', area = false) =>
      `<div${area ? ' class="wide"' : ''}><label for="lab-${name}">${esc(label)}</label>${area ? `<textarea id="lab-${name}" name="${name}" maxlength="32767">${esc(value)}</textarea>` : `<input id="lab-${name}" name="${name}" maxlength="${name === 'title' ? 500 : 1000}" value="${esc(value)}"${name === 'title' ? ' required' : ''}>`}</div>`;
    const select = (name, label, rows, value) =>
      `<div><label for="lab-${name}">${esc(label)}</label><select id="lab-${name}" name="${name}">${rows.map(([id, title]) => `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(title)}</option>`).join('')}</select></div>`;
    function caseForm(id = '', ticketId = '') {
      closePeek();
      const old = cases().find(x => x.id === id),
        ticket = state().tickets.find(x => x.id === ticketId),
        r = old || {
          title: ticket?.description || '',
          error: '',
          cause: '',
          solution: '',
          notes: '',
          system: '',
          tcodes: '',
          status: 'Investigating',
          projectId: '',
          ticketId: ticketId || '',
        };
      a.openModal(
        old ? 'Edit troubleshooting case' : 'New troubleshooting case',
        `<form id="benchCaseForm" data-id="${esc(id)}"><div class="bench-form-intro"><span class="hub-kicker">SAP TROUBLESHOOTING LAB</span><p>Keep the process, problem, experiments and verified solution together.</p></div><div class="form-grid">${input('title', 'Case title *', r.title)}${select(
          'status',
          'Status',
          CASE_STATUSES.map(s => [s, s]),
          r.status
        )}${input('process', 'Business process', r.process || '')}${input('system', 'System / environment', r.system)}${input('tcodes', 'T-codes / message IDs', r.tcodes)}${select('projectId', 'Related project', [['', 'None'], ...state().projects.map(p => [p.id, p.name])], r.projectId)}${select('ticketId', 'Related ticket', [['', 'None'], ...state().tickets.map(t => [t.id, t.ticket + ' · ' + t.description])], r.ticketId)}${input('error', 'What failed / error symptoms', r.error, true)}${input('expected', 'Expected result', r.expected || '', true)}${input('actual', 'Actual result', r.actual || '', true)}${input('cause', 'Possible or confirmed cause', r.cause, true)}${input('solution', 'Verified solution (required when solved)', r.solution, true)}${input('verification', 'How was the fix verified?', r.verification || '', true)}${input('notes', 'Investigation notes', r.notes, true)}</div><p class="hub-meta">A solved case also saves or updates its linked Knowledge note.</p><div class="modal-actions">${btn('cancel', 'Cancel')}<button type="submit" class="primary">Save case</button></div></form>`
      );
    }
    function attemptForm(caseId, id = '', seed = null) {
      const c = cases().find(x => x.id === caseId);
      if (!c) throw Error('Case no longer exists.');
      workshop?.ensureEditable(c);
      const r = c.attempts.find(x => x.id === id) || {
        title: seed?.title || '',
        action: seed?.action || '',
        expected: seed?.expected || '',
        result: '',
        outcome: 'Trying',
      };
      a.openModal(
        id ? 'Edit investigation attempt' : 'Add an experiment',
        `<form id="benchAttemptForm" data-case="${esc(caseId)}" data-id="${esc(id)}"><p class="hub-meta">${esc(c.title)}</p><div class="form-grid">${input('title', 'Attempt title *', r.title)}${select(
          'outcome',
          'Outcome',
          OUTCOMES.map(s => [s, s]),
          r.outcome
        )}${input('action', 'What will you try?', r.action, true)}${input('expected', 'Expected result', r.expected || '', true)}${input('result', 'Actual result / observations', r.result, true)}</div><div class="modal-actions">${btn('cancel', 'Cancel')}<button type="submit" class="primary">Save experiment</button></div></form>`
      );
    }
    function saveCase(form) {
      const id = form.dataset.id || uid(),
        old = cases().find(x => x.id === id),
        v = Object.fromEntries(new FormData(form)),
        stamp = new Date().toISOString();
      if (!v.title.trim()) throw Error('Enter a case title.');
      if (v.status === 'Solved' && !v.solution.trim())
        throw Error('Add the verified solution before marking this case Solved.');
      const r = {
        ...old,
        id,
        ...Object.fromEntries(
          [
            'title',
            'process',
            'expected',
            'actual',
            'verification',
            'error',
            'cause',
            'solution',
            'notes',
            'system',
            'tcodes',
            'projectId',
            'ticketId',
          ].map(k => [k, (v[k] || '').trim()])
        ),
        status: v.status,
        archived: old?.archived || false,
        attempts: old?.attempts || [],
        position: old?.position || { x: 54, y: 158 },
        resolvedAt: v.status === 'Solved' ? old?.resolvedAt || stamp : old?.resolvedAt || '',
        knowledgeId: old?.knowledgeId || '',
        createdAt: old?.createdAt || stamp,
        updatedAt: stamp,
      };
      if (
        a.mutate(d => {
          const i = d.workhub.lab.findIndex(x => x.id === id);
          if (i < 0) d.workhub.lab.push(r);
          else d.workhub.lab[i] = r;
          if (r.status === 'Solved') workshop?.publish(d, r);
        })
      ) {
        selected = id;
        query = '';
        view = r.archived ? 'archived' : 'active';
        a.closeModal();
        a.navigate('lab');
        if (r.status === 'Solved') workshop?.feedback(id, 'solved');
        a.tell(
          r.status === 'Solved'
            ? 'Case solved and saved to Knowledge.'
            : 'Troubleshooting case saved.'
        );
      }
    }
    function saveAttempt(form) {
      const c = cases().find(x => x.id === form.dataset.case);
      if (!c) throw Error('Case no longer exists.');
      workshop?.ensureEditable(c);
      const id = form.dataset.id || uid(),
        old = c.attempts.find(x => x.id === id),
        v = Object.fromEntries(new FormData(form)),
        stamp = new Date().toISOString(),
        r = {
          ...old,
          id,
          title: v.title.trim(),
          action: v.action.trim(),
          expected: (v.expected || '').trim(),
          result: v.result.trim(),
          outcome: v.outcome,
          parentId: ['Passed', 'Inconclusive'].includes(v.outcome)
            ? (old?.parentId ?? '@issue')
            : '',
          position: old?.position || root.WorkHubLabWorkshop?.initialPosition(c.attempts.length),
          createdAt: old?.createdAt || stamp,
          updatedAt: stamp,
        };
      if (!r.title) throw Error('Enter an attempt title.');
      if (v.outcome !== 'Trying' && !r.result)
        throw Error('Record the actual result before choosing this outcome.');
      if (
        a.mutate(d => {
          const target = d.workhub.lab.find(x => x.id === c.id),
            i = target.attempts.findIndex(x => x.id === id);
          if (i < 0) target.attempts.push(r);
          else target.attempts[i] = r;
          if (r.outcome !== 'Passed')
            for (const p of target.attempts) if (p.parentId === id) p.parentId = '';
          target.updatedAt = stamp;
        })
      ) {
        selected = c.id;
        a.closeModal();
        a.render();
        workshop?.reveal(c.id, id);
        if (v.outcome !== 'Trying' && v.outcome !== old?.outcome)
          workshop?.feedback(
            c.id,
            v.outcome === 'Passed' ? 'success' : v.outcome === 'Failed' ? 'failed' : 'uncertain',
            id
          );
        a.tell('Investigation attempt saved.');
      }
    }
    function toKnowledge(id) {
      if (workshop) return workshop.toKnowledge(id);
      const c = cases().find(x => x.id === id);
      if (!c || c.status !== 'Solved' || !c.solution.trim())
        throw Error('Solve this case with a verified solution first.');
      const knowledgeId =
        c.knowledgeId && state().workhub.notes.some(n => n.id === c.knowledgeId)
          ? c.knowledgeId
          : uid();
      if (
        a.mutate(d => {
          const target = d.workhub.lab.find(x => x.id === id),
            index = d.workhub.notes.findIndex(n => n.id === knowledgeId),
            old = d.workhub.notes[index],
            n = {
              id: knowledgeId,
              title: c.title,
              body: [
                'Symptoms\n' + c.error,
                'Cause\n' + c.cause,
                'Verified solution\n' + c.solution,
              ].join('\n\n'),
              tags: old?.tags || 'Troubleshooting',
              tcodes: c.tcodes,
              configuration: old?.configuration || '',
              errors: c.error,
              testing: c.attempts
                .map(p => p.title + ' · ' + p.outcome + '\n' + p.action + '\n' + p.result)
                .join('\n\n'),
              projectId: c.projectId,
              ticketId: c.ticketId,
              itemId: old?.itemId || '',
              updatedAt: new Date().toISOString(),
            };
          if (index < 0) d.workhub.notes.push(n);
          else d.workhub.notes[index] = n;
          target.knowledgeId = knowledgeId;
          target.updatedAt = n.updatedAt;
        })
      )
        a.tell(c.knowledgeId ? 'Linked Knowledge note updated.' : 'Solution saved to Knowledge.');
    }
    function render() {
      resetOwner();
      rememberFilters?.(owner);
      const rows = cases().filter(
          c =>
            (view === 'archived' ? c.archived : !c.archived) &&
            (view === 'active' || view === 'archived' || c.status === view) &&
            [c.title, c.process, c.expected, c.actual, c.error, c.cause, c.tcodes, c.system]
              .join(' ')
              .toLowerCase()
              .includes(query.toLowerCase())
        ),
        c = rows.find(x => x.id === selected) || rows[0];
      if (workshop) return workshop.render(c, { rows, query, view });
      return `<section class="hub bench-lab"><div class="hub-head"><div><span class="hub-kicker">YOUR SAP INVESTIGATION DESK</span><h2>Troubleshooting lab</h2><p>Try a fix. Record the result. Keep the answer that worked.</p></div>${btn('case-new', '＋ New case', '', 'primary')}</div><div class="bench-lab-stats">${CASE_STATUSES.map(s => `<div><span>${s}</span><strong>${cases().filter(c => !c.archived && c.status === s).length}</strong></div>`).join('')}</div><div class="hub-toolbar"><input id="benchLabSearch" type="search" value="${esc(query)}" aria-label="Search troubleshooting cases" placeholder="Search symptoms, T-code or message ID"><select id="benchLabView" aria-label="Case view">${['active', ...CASE_STATUSES, 'archived'].map(s => `<option value="${s}"${view === s ? ' selected' : ''}>${s === 'active' ? 'All active cases' : s === 'archived' ? 'Archived cases' : s}</option>`).join('')}</select></div><div class="bench-lab-layout"><div class="bench-case-list">${rows.map(r => btn('case-open', `<span class="hub-badge">${esc(r.status)}</span><strong>${esc(r.title)}</strong><small>${esc(r.tcodes || r.system || 'Investigation')} · ${r.attempts.length} attempts</small>`, `data-id="${esc(r.id)}" aria-pressed="${c?.id === r.id}"`)).join('') || '<div class="hub-card"><h3>Your next solved problem starts here.</h3><p>Add an error or symptom, then keep each experiment and result.</p></div>'}</div>${
        c
          ? `<article class="hub-card bench-case-detail"><div class="flex-title"><span class="hub-badge">${esc(c.status)}${c.archived ? ' · Archived' : ''}</span><div class="actions">${btn('case-edit', 'Edit', `data-id="${esc(c.id)}"`)}${btn('case-archive', c.archived ? 'Restore' : 'Archive', `data-id="${esc(c.id)}"`)}</div></div><h3>${esc(c.title)}</h3><p class="hub-meta">${esc([c.system, c.tcodes].filter(Boolean).join(' · '))}</p><div class="actions">${c.projectId && state().projects.some(p => p.id === c.projectId) ? btn('open', 'Open project', attrs('projects', c.projectId)) : ''}${c.ticketId && state().tickets.some(t => t.id === c.ticketId) ? btn('open', 'Open ticket', attrs('tickets', c.ticketId)) : ''}</div>${[
              ['Error / symptoms', c.error],
              ['Cause', c.cause],
              ['Investigation notes', c.notes],
            ]
              .map(
                ([label, value]) =>
                  `<section><h4>${label}</h4><p class="prewrap hub-sensitive">${esc(value) || 'No details yet.'}</p></section>`
              )
              .join(
                ''
              )}<div class="flex-title"><h4>Experiments & results</h4>${btn('attempt-new', '＋ Record attempt', `data-case="${esc(c.id)}"`)}</div><ol class="bench-attempts">${c.attempts.map(p => `<li><span class="hub-badge">${esc(p.outcome)}</span><strong>${esc(p.title)}</strong><small>${esc(new Date(p.createdAt).toLocaleString())}</small><p class="prewrap hub-sensitive">${esc(p.action)}</p><p class="prewrap hub-sensitive">${esc(p.result)}</p>${btn('attempt-edit', 'Edit attempt', `data-case="${esc(c.id)}" data-id="${esc(p.id)}"`, 'small')}</li>`).join('') || '<li class="hub-meta">Record what you try, including unsuccessful attempts.</li>'}</ol><section class="bench-solution"><h4>Verified solution</h4><p class="prewrap hub-sensitive">${esc(c.solution) || 'No verified solution yet.'}</p>${c.status === 'Solved' ? btn('case-knowledge', c.knowledgeId ? 'Update linked Knowledge note' : 'Save solution to Knowledge', `data-id="${esc(c.id)}"`, 'primary') : ''}</section></article>`
          : ''
      }</div></section>`;
    }
    document.addEventListener(
      'click',
      event => {
        if (Date.now() < suppressUntil && event.target.closest?.('[data-peek-kind]')) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      true
    );
    document.addEventListener('click', event => {
      const b = event.target.closest?.('[data-bench]');
      if (!b) return;
      try {
        const x = b.dataset,
          action = x.bench;
        if (action === 'peek-close') closePeek(true);
        else if (action === 'open') openRecord(x.kind, x.id, x.parent);
        else if (action === 'object') objectMenu(x.id);
        else if (action === 'object-pick') {
          if (!a.ready() || x.owner !== owner || owner !== a.owner())
            throw Error('Reopen this ticket for your current account.');
          const choices = state().lists?.ticketObjects || [];
          if (!choices.includes(x.value)) throw Error('Choose a maintained ticket object.');
          const ok = a.mutate(d => {
            const t = d.tickets.find(t => t.id === x.id);
            if (!t || t.status !== 'Pending')
              throw Error('This ticket is no longer Pending. Reopen it.');
            t.object = x.value;
          });
          if (ok) {
            a.closeModal();
            a.tell('Ticket object updated.');
          }
        } else if (action === 'status') statusMenu(x.kind, x.id, x.parent, !!b.closest('#modal'));
        else if (action === 'status-pick') {
          if (changeStatus(x.kind, x.id, x.parent, x.value, $('benchStatusDate')?.value)) {
            const back = statusReturn;
            statusReturn = null;
            a.closeModal();
            if (back) openRecord(back.kind, back.id, back.parent);
            a.tell('Status updated.');
          }
        } else if (action === 'status-cancel') {
          const back = statusReturn;
          statusReturn = null;
          a.closeModal();
          if (back) openRecord(back.kind, back.id, back.parent);
        } else if (action === 'cancel') a.closeModal();
        else if (action === 'case-new') caseForm('', x.ticket);
        else if (action === 'case-edit') caseForm(x.id);
        else if (action === 'case-open') {
          selected = x.id;
          a.render();
        } else if (action === 'attempt-new' || action === 'attempt-edit') attemptForm(x.case, x.id);
        else if (action === 'case-knowledge') toKnowledge(x.id);
        else if (action === 'case-archive') {
          a.mutate(d => {
            const c = d.workhub.lab.find(c => c.id === x.id);
            c.archived = !c.archived;
            c.updatedAt = new Date().toISOString();
          });
        }
      } catch (error) {
        a.tell(error.message, true);
      }
    });
    document.addEventListener('submit', event => {
      if (!['benchCaseForm', 'benchAttemptForm'].includes(event.target.id)) return;
      event.preventDefault();
      try {
        event.target.id === 'benchCaseForm' ? saveCase(event.target) : saveAttempt(event.target);
      } catch (error) {
        a.tell(error.message, true);
      }
    });
    document.addEventListener('input', event => {
      if (event.target.id === 'benchLabSearch') {
        query = event.target.value;
        const start = event.target.selectionStart;
        a.render();
        $('benchLabSearch').focus();
        $('benchLabSearch').setSelectionRange(start, start);
      }
    });
    document.addEventListener('change', event => {
      if (event.target.id === 'benchLabView') {
        view = event.target.value;
        selected = '';
        a.render();
      }
    });
    document.addEventListener('pointerover', event => {
      if (event.pointerType === 'touch') return;
      const target = event.target.closest?.('[data-peek-kind]');
      if (target && !target.contains(event.relatedTarget)) {
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => peek(target), 350);
      }
      if (event.target.closest?.('#benchPeek')) clearTimeout(hideTimer);
    });
    document.addEventListener('pointerout', event => {
      if (
        event.target.closest?.('[data-peek-kind],#benchPeek') &&
        !event.relatedTarget?.closest?.('[data-peek-kind],#benchPeek')
      ) {
        clearTimeout(hoverTimer);
        hideTimer = setTimeout(closePeek, 200);
      }
    });
    document.addEventListener('focusin', event => {
      if (event.target.closest?.('#benchPeek')) clearTimeout(hideTimer);
      const target = event.target.closest?.('[data-peek-kind]');
      if (target && Date.now() >= focusPauseUntil) {
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => peek(target), 350);
      }
    });
    document.addEventListener('focusout', event => {
      if (
        event.target.closest?.('[data-peek-kind],#benchPeek') &&
        !event.relatedTarget?.closest?.('[data-peek-kind],#benchPeek')
      ) {
        clearTimeout(hoverTimer);
        hideTimer = setTimeout(closePeek, 200);
      }
    });
    document.addEventListener(
      'pointerdown',
      event => {
        if (!event.target.closest?.('#benchPeek,[data-peek-kind]')) closePeek();
        longPressTarget = null;
        const target = event.target.closest?.('[data-peek-kind]');
        if (target && (event.pointerType === 'touch' || event.pointerType === 'pen')) {
          clearTimeout(hoverTimer);
          press = { x: event.clientX, y: event.clientY, target };
          hoverTimer = setTimeout(() => {
            if (press) {
              peek(target);
              if (peekTarget === target) {
                longPressTarget = target;
                suppressUntil = Date.now() + 1000;
              }
              press = null;
            }
          }, 500);
        }
      },
      { passive: true }
    );
    document.addEventListener(
      'pointermove',
      event => {
        if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) {
          press = null;
          clearTimeout(hoverTimer);
        }
      },
      { passive: true }
    );
    const release = () => {
      if (press) {
        clearTimeout(hoverTimer);
        press = null;
      }
      if (longPressTarget) {
        suppressUntil = Date.now() + 1000;
        longPressTarget = null;
      }
    };
    document.addEventListener('pointerup', release);
    document.addEventListener('pointercancel', release);
    document.addEventListener('contextmenu', event => {
      if (
        event.target.closest?.('[data-peek-kind]') &&
        (longPressTarget || Date.now() < suppressUntil)
      )
        event.preventDefault();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closePeek(true);
      if (
        (event.key === 'Enter' || event.key === ' ') &&
        event.target.matches?.('[data-peek-kind]:not(button):not(a)')
      ) {
        event.preventDefault();
        peek(event.target, true);
      }
    });
    root.addEventListener('scroll', closePeek, { passive: true });
    root.addEventListener('resize', closePeek);
    root.visualViewport?.addEventListener('resize', closePeek);
    root.visualViewport?.addEventListener('scroll', closePeek);
    document.addEventListener('visibilitychange', closePeek);
    new root.MutationObserver(() => {
      closePeek();
      decorateRecords($('modalBody'));
    }).observe($('modalBody'), { childList: true });
    new root.MutationObserver(() => {
      if (document.body.matches('.hub-private,.hub-present') || !a.ready()) closePeek();
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return {
      decorate,
      decorateRecords,
      render,
      resolve,
      peek,
      closePeek,
      statusMenu,
      changeStatus,
      scheduleKind,
      locationHue,
      caseForm,
      attemptForm,
      saveCase,
      saveAttempt,
      toKnowledge,
      openRecord,
      workshop,
      tick: () => workshop?.tick(),
    };
  }
  root.WorkHubWorkbench = { install, upgrade, validate };
})(window);
