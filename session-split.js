/** Divide the original active intervals and record both parts through the shared save path. */
(function (root) {
  'use strict';
  const E = root.WorkHubScheduleEngine;
  const feature = 'studio.sessions';
  const linkedFeatures = { task: 'tasks', ticket: 'tickets', project: 'specs' };
  const esc = text =>
    String(text ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  function intervalsOf(session) {
    const intervals = session.intervals?.length
      ? session.intervals
      : [{ start: session.start, end: session.end }];
    const checked = { ...session, intervals };
    E.validateSession(checked);
    return checked.intervals;
  }
  function splitIntervals(session, secondSeconds) {
    const segments = intervalsOf(session);
    if (
      !Number.isSafeInteger(secondSeconds) ||
      secondSeconds <= 0 ||
      secondSeconds >= session.seconds
    )
      throw Error('Enter a positive amount of active time smaller than the session.');
    const totalMs = segments.reduce(
      (sum, part) => sum + Date.parse(part.end) - Date.parse(part.start),
      0
    );
    let remaining = totalMs - secondSeconds * 1000;
    if (remaining < 500) throw Error('Keep at least one second of active time in the first part.');
    const first = [],
      second = [];
    for (const part of segments) {
      const start = Date.parse(part.start),
        end = Date.parse(part.end),
        length = end - start;
      if (remaining <= 0) second.push({ ...part });
      else if (remaining >= length) first.push({ ...part });
      else {
        const cut = new Date(start + remaining).toISOString();
        first.push({ start: part.start, end: cut });
        second.push({ start: cut, end: part.end });
      }
      remaining -= length;
    }
    return { first, second };
  }
  function duration(seconds) {
    const h = Math.floor(seconds / 3600),
      m = Math.floor((seconds % 3600) / 60);
    const s = Number((seconds % 60).toFixed(3));
    return [h ? h + 'h' : '', m ? m + 'm' : '', s || (!h && !m) ? s + 's' : '']
      .filter(Boolean)
      .join(' ');
  }
  const options = (rows, placeholder) =>
    '<option value="">' +
    esc(placeholder) +
    '</option>' +
    rows.map(([id, text]) => '<option value="' + esc(id) + '">' + esc(text) + '</option>').join('');

  function install(a) {
    const owner = () => a.cloud().ready && (a.cloud().user?.id || '');
    const can = (id, action = 'view') => a.can(id, action);
    const permitted = () => !!owner() && can(feature, 'create') && can(feature, 'edit');
    const legacyRows = (d, id) =>
      d.schedule.some(r => r.sessionId === id) || d.projectPlans.some(r => r.sessionId === id);
    function canSave(d, id) {
      return (
        permitted() &&
        (!legacyRows(d, id) || can('schedule', 'delete')) &&
        (!d.workhub.daySchedule?.retained.some(s => s.id === id) || can('schedule', 'edit'))
      );
    }
    function available(id) {
      const d = a.state(),
        session = d.workhub.sessions.find(s => s.id === id);
      return !!session && session.seconds > 1 && canSave(d, id);
    }
    function rowsFor(kind, d) {
      if (kind === 'task')
        return d.tasks.map(t => [t.id, (t.number ? t.number + ' · ' : '') + t.task]);
      if (kind === 'ticket') return d.tickets.map(t => [t.id, t.ticket + ' · ' + t.description]);
      if (kind === 'project') return d.projects.map(p => [p.id, p.name]);
      return [];
    }
    function destination(d, values) {
      const { kind, linkId, subTaskId = '', itemId = '', subItemId = '' } = values;
      if (kind === 'custom') {
        const title = values.title.trim();
        if (!title || title.length > 500) throw Error('Enter a title for the other work.');
        return { kind, title, linkId: '', projectId: '' };
      }
      if (!Object.hasOwn(linkedFeatures, kind) || !can(linkedFeatures[kind]))
        throw Error('Choose a type of work you can access.');
      const record = rowsFor(kind, d).find(([id]) => id === linkId);
      if (!record) throw Error('Choose the record for the second part.');
      if (kind === 'ticket') return { kind, title: record[1].slice(0, 500), linkId, projectId: '' };
      if (kind === 'task') {
        const task = d.tasks.find(t => t.id === linkId),
          sub = task.subTasks?.find(t => t.id === subTaskId);
        if (subTaskId && !sub) throw Error('Choose a subtask from this task.');
        return {
          kind,
          title: (sub?.title || task.task).slice(0, 500),
          linkId,
          subTaskId,
          projectId: task.taskType === 'Project' ? task.linkId : '',
          companyId: task.companyId || '',
        };
      }
      const project = d.projects.find(t => t.id === linkId);
      const item = d.specs.find(t => t.id === itemId && t.projectId === linkId);
      const sub = item?.subItems?.find(t => t.id === subItemId);
      if ((itemId && !item) || (subItemId && !sub))
        throw Error('Choose an item and sub-item from this project.');
      return {
        kind,
        title: (sub?.title || item?.description || project.name).slice(0, 500),
        linkId,
        projectId: linkId,
        chargeCode: project.code || '',
        companyId: item?.companyId || '',
        itemId,
        itemTitle: item?.description || '',
        subItemId,
        subItemTitle: sub?.title || '',
      };
    }
    function movedTime(form) {
      const fields = ['hours', 'minutes', 'seconds'].map(name =>
        Number(form.elements.namedItem(name).value)
      );
      if (fields.some(n => !Number.isSafeInteger(n) || n < 0) || fields[1] > 59 || fields[2] > 59)
        throw Error('Use whole hours, and minutes and seconds from 0 to 59.');
      return fields[0] * 3600 + fields[1] * 60 + fields[2];
    }
    function save(form, expected, account, generation) {
      const values = Object.fromEntries(new FormData(form)),
        seconds = movedTime(form);
      const ok = a.mutate(d => {
        if (
          !form.isConnected ||
          owner() !== account ||
          a.cloud().generation !== generation ||
          !canSave(d, expected.id)
        )
          throw Error('Reopen the session in the correct account before splitting it.');
        const state = d.workhub,
          index = state.sessions.findIndex(s => s.id === expected.id);
        const source = state.sessions[index];
        if (!source || JSON.stringify(source) !== JSON.stringify(expected))
          throw Error('This session changed. Reopen it before splitting.');
        if (state.sessions.length >= 2000) throw Error('The work session list is full.');
        const parts = splitIntervals(source, seconds);
        const first = {
          ...source,
          end: parts.first.at(-1).end,
          intervals: parts.first,
          seconds: source.seconds - seconds,
          scheduleVersion: 1,
        };
        const second = {
          id: root.crypto.randomUUID(),
          ...destination(d, values),
          start: parts.second[0].start,
          end: parts.second.at(-1).end,
          intervals: parts.second,
          seconds,
          notes: values.notes.trim(),
          scheduleVersion: 1,
          scheduled: true,
          endReason: source.endReason || 'stop',
          archived: !!source.archived,
        };
        if (!first.captureIdentity) first.captureIdentity = E.identity(first, d);
        second.captureIdentity = E.identity(second, d);
        E.validateSession(first);
        E.validateSession(second);
        if (legacyRows(d, source.id)) {
          // Replace generated legacy actual blocks with tracked intervals. Planned bookings stay separate.
          d.schedule = d.schedule.filter(r => r.sessionId !== source.id);
          d.projectPlans = d.projectPlans.filter(r => r.sessionId !== source.id);
          first.scheduled = true;
        }
        state.sessions.splice(index, 1, first, second);
        state.daySchedule.retained = state.daySchedule.retained.map(row =>
          row.id === source.id ? first : row
        );
      });
      if (ok) {
        a.closeModal();
        a.refreshSchedule?.();
        a.tell('Session split. Total active time is unchanged.');
      }
    }
    function open(id) {
      if (!available(id))
        throw Error('This session is unavailable or your account cannot split it.');
      const d = a.state(),
        session = d.workhub.sessions.find(s => s.id === id);
      try {
        intervalsOf(session);
      } catch {
        throw Error(
          'This older session doesn’t contain enough detail about its pauses to divide its active time.'
        );
      }
      const initial = Math.min(1800, Math.floor(session.seconds / 2));
      const account = owner(),
        generation = a.cloud().generation,
        expected = JSON.parse(JSON.stringify(session));
      const types = [
        ...[
          ['task', 'Task'],
          ['ticket', 'Ticket'],
          ['project', 'Project'],
        ].filter(([kind]) => can(linkedFeatures[kind])),
        ['custom', 'Other work'],
      ];
      a.openModal(
        'Split recorded session',
        `<form id="workSessionSplit" data-id="${esc(id)}" data-access-feature="${feature}">
        <p><strong>${esc(session.title)}</strong> · ${duration(session.seconds)} active</p>
        <fieldset class="session-split-duration"><legend>Active time to assign to the second part</legend>
          <label>Hours<input name="hours" type="number" min="0" max="8784" step="1" inputmode="numeric" required value="${Math.floor(initial / 3600)}"></label>
          <label>Minutes<input name="minutes" type="number" min="0" max="59" step="1" inputmode="numeric" required value="${Math.floor((initial % 3600) / 60)}"></label>
          <label>Seconds<input name="seconds" type="number" min="0" max="59" step="1" inputmode="numeric" required value="${initial % 60}"></label>
        </fieldset>
        <p class="hub-meta">The last portion of active work becomes the second entry. Pauses remain outside the recorded time.</p>
        <p id="sessionSplitPreview" role="status"></p>
        <label>Assign the second part to<select name="kind">${types.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>
        <div data-split-record></div>
        <label>Notes for the second entry <small>(optional)</small><textarea name="notes" maxlength="2000" rows="2"></textarea></label>
        ${legacyRows(d, id) ? '<p class="hub-meta">Existing stopwatch blocks will appear in Schedule as the two tracked entries.</p>' : ''}
        <div class="modal-actions"><button type="button" data-hub="close">Cancel</button><button type="submit" class="primary">Split session</button></div>
        <p class="extra-tool-status" data-split-error role="alert"></p>
      </form>`
      );
      const form = document.getElementById('workSessionSplit');
      const records = form.querySelector('[data-split-record]');
      const updateFields = event => {
        const kind = form.elements.namedItem('kind').value;
        if (!event || event.target.name === 'kind') {
          records.innerHTML =
            kind === 'custom'
              ? '<label>Title<input name="title" maxlength="500" required></label>'
              : `<label>Linked record<select name="linkId" required>${options(rowsFor(kind, a.state()), 'Choose a record')}</select></label><div data-split-successors></div>`;
          return;
        }
        const linkId = form.elements.namedItem('linkId')?.value;
        if (event.target.name === 'linkId' && ['task', 'project'].includes(kind)) {
          const state = a.state();
          records.querySelector('[data-split-successors]').innerHTML =
            kind === 'task'
              ? `<label>Subtask<select name="subTaskId">${options(
                  (state.tasks.find(t => t.id === linkId)?.subTasks || []).map(r => [
                    r.id,
                    r.title,
                  ]),
                  'Whole task'
                )}</select></label>`
              : `<label>Project item<select name="itemId">${options(
                  state.specs.filter(t => t.projectId === linkId).map(r => [r.id, r.description]),
                  'Whole project'
                )}</select></label><div data-split-subitems></div>`;
        } else if (kind === 'project' && event.target.name === 'itemId') {
          const item = a
            .state()
            .specs.find(t => t.id === event.target.value && t.projectId === linkId);
          records.querySelector('[data-split-subitems]').innerHTML = item
            ? `<label>Sub-item<select name="subItemId">${options(
                (item.subItems || []).map(r => [r.id, r.title]),
                'Whole item'
              )}</select></label>`
            : '';
        }
      };
      function paintTime() {
        const target = form.querySelector('#sessionSplitPreview');
        try {
          const second = movedTime(form);
          splitIntervals(expected, second);
          target.textContent =
            'First entry ' +
            duration(expected.seconds - second) +
            ' · Second entry ' +
            duration(second);
        } catch (error) {
          target.textContent = error.message;
        }
      }
      updateFields();
      paintTime();
      form.addEventListener('change', updateFields);
      form.querySelector('fieldset').addEventListener('input', paintTime);
      form.addEventListener('submit', event => {
        event.preventDefault();
        try {
          save(form, expected, account, generation);
        } catch (error) {
          form.querySelector('[data-split-error]').textContent = error.message;
        }
      });
    }
    function button(id) {
      return available(id)
        ? `<button type="button" class="small" data-hub="session-split" data-id="${esc(id)}" data-access-feature="${feature}">Split session</button>`
        : '';
    }
    return { open, button };
  }
  root.WorkHubSessionSplit = { install, splitIntervals };
})(window);
