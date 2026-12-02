/** Choose editable FDS content to clear while retaining the template's Word structure. */
(function (root) {
  'use strict';

  const doc = root.document;
  const E = root.WorkHubFdsEngine;
  const compact = value => value.trim().replace(/\s+/g, ' ').slice(0, 100);

  function groups(template, changes) {
    const result = [];
    function textItem(field, caption, addedId) {
      const key = addedId ? E.addedField(addedId, field) : field.id;
      const value = changes.values[key] ?? (addedId ? '' : field.value);
      return value === ''
        ? null
        : {
            kind: 'values',
            key,
            caption,
            sample: compact(value) || 'Whitespace',
            blank: '',
          };
    }
    function group(label, entries) {
      const items = entries.filter(Boolean);
      if (items.length) result.push({ label, items });
    }
    for (const section of template.sections) {
      group(
        section.label,
        section.fields.map((field, i) => textItem(field, 'Text ' + (i + 1)))
      );
    }
    const additions = new Map();
    for (const item of changes.added) {
      if (!additions.has(item.rowId)) additions.set(item.rowId, []);
      additions.get(item.rowId).push(item.id);
    }
    for (const table of template.tables) {
      const entries = [];
      for (const row of table.rows) {
        const rowName = 'Row ' + (row.index + 1);
        const prefix = rowName + (changes.omitted.includes(row.id) ? ' (omitted)' : '');
        function appendFields(rowLabel, addedId) {
          row.cells.forEach((cell, column) => {
            cell.fields.forEach((field, i) =>
              entries.push(
                textItem(
                  field,
                  rowLabel +
                    ' · Cell ' +
                    (column + 1) +
                    (cell.fields.length > 1 ? ' · Text ' + (i + 1) : ''),
                  addedId
                )
              )
            );
          });
        }
        appendFields(prefix);
        (additions.get(row.id) || []).forEach((id, index) =>
          appendFields('Added row ' + (index + 1) + ' after ' + rowName, id)
        );
      }
      group(
        table.label === 'Table ' + table.position
          ? table.label
          : 'Table ' + table.position + ' · ' + table.label,
        entries
      );
    }
    group(
      'Pictures',
      template.pictures.map((picture, i) =>
        changes.images[picture.id] === null
          ? null
          : {
              kind: 'images',
              key: picture.id,
              caption: 'Picture ' + (i + 1) + ' · ' + picture.label,
              sample: picture.context,
              blank: null,
            }
      )
    );
    return result;
  }

  function clear(changes, items) {
    return items.map(({ kind, key, blank }) => {
      const values = changes[kind];
      const previous = values[key];
      values[key] = blank;
      return { kind, key, blank, previous };
    });
  }

  function undo(changes, items) {
    let restored = 0;
    for (const { kind, key, blank, previous } of items) {
      const values = changes[kind];
      if (values[key] !== blank) continue;
      if (previous === undefined) delete values[key];
      else values[key] = previous;
      restored++;
    }
    return restored;
  }

  function create(valid) {
    let dialog, trigger;
    function close(restore = true) {
      if (!dialog) return;
      const previous = dialog;
      dialog = null;
      previous.close();
      previous.remove();
      if (restore && trigger?.isConnected) trigger.focus({ preventScroll: true });
      trigger = null;
    }
    function checkbox(parent, caption, which) {
      const label = doc.createElement('label');
      const input = doc.createElement('input');
      input.type = 'checkbox';
      input.dataset[which] = '';
      label.append(input, caption);
      parent.append(label);
      return { label, input };
    }
    function open(content, apply, button) {
      if (!valid() || dialog) return;
      trigger = button;
      const view = doc.createElement('dialog');
      dialog = view;
      view.className = 'fp-dialog fds-clear-dialog hub-sensitive';
      view.dataset.accessFeature = 'studio';
      view.setAttribute('aria-labelledby', 'fdsClearTitle');
      view.innerHTML = `<div class="fp-header"><h2 id="fdsClearTitle">Clear content</h2>
        <button type="button" data-fdsc-close>Cancel</button></div>
        <div class="fds-clear-body">
          <p class="fds-help">Select individual items, whole sections or tables, or everything. Clearing content keeps the template’s formatting, heading styles, rows, picture slots, headers and footers.</p>
          <div data-fdsc-select-all></div><div data-fdsc-groups></div>
        </div>
        <div class="fp-footer"><span data-fdsc-count role="status"></span><button type="button" class="danger" data-fdsc-apply>Clear selected content</button></div>`;
      const list = view.querySelector('[data-fdsc-groups]');
      const applyButton = view.querySelector('[data-fdsc-apply]');
      const chosen = new Set();
      const items = content.flatMap(group => group.items);
      const choices = [];
      const { input: all } = checkbox(
        view.querySelector('[data-fdsc-select-all]'),
        'Select all editable content',
        'fdscAll'
      );

      function toggle(group, on) {
        for (const item of group)
          if (on) chosen.add(item);
          else chosen.delete(item);
      }
      function updateCheck(input, group) {
        const count = group.reduce((total, item) => total + Number(chosen.has(item)), 0);
        input.checked = count > 0 && count === group.length;
        input.indeterminate = count > 0 && count < group.length;
      }
      function update() {
        updateCheck(all, items);
        for (const { input, group, controls } of choices) {
          updateCheck(input, group);
          for (const [item, control] of controls) control.checked = chosen.has(item);
        }
        view.querySelector('[data-fdsc-count]').textContent = chosen.size + ' selected';
        applyButton.disabled = chosen.size === 0;
      }

      for (const { label, items: group } of content) {
        const section = doc.createElement('div');
        section.className = 'fds-clear-group';
        const { input } = checkbox(section, 'Select all in ' + label, 'fdscGroup');
        const details = doc.createElement('details');
        const summary = doc.createElement('summary');
        summary.textContent =
          label + ' · ' + group.length + (group.length === 1 ? ' item' : ' items');
        details.append(summary);
        section.append(details);
        list.append(section);
        const controls = new Map();
        choices.push({ input, group, controls });
        details.addEventListener('toggle', () => {
          if (!details.open || controls.size) return;
          for (const item of group) {
            const { label: option, input: control } = checkbox(details, item.caption, 'fdscItem');
            const sample = doc.createElement('small');
            sample.textContent = item.sample;
            option.append(sample);
            controls.set(item, control);
            control.checked = chosen.has(item);
            control.onchange = () => {
              toggle([item], control.checked);
              update();
            };
          }
        });
        input.onchange = () => {
          toggle(group, input.checked);
          update();
        };
      }
      if (!items.length) {
        all.disabled = true;
        list.textContent = 'There is no editable content left to clear.';
      }
      all.onchange = () => {
        toggle(items, all.checked);
        update();
      };
      applyButton.onclick = () => {
        if (!valid() || !chosen.size) return;
        const picked = [...chosen];
        close(false);
        apply(picked);
      };
      view.querySelector('[data-fdsc-close]').onclick = () => close();
      view.addEventListener('cancel', event => {
        event.preventDefault();
        close();
      });
      view.addEventListener('close', () => {
        if (dialog === view) close();
      });
      update();
      doc.body.append(view);
      view.showModal();
    }
    root.addEventListener('pagehide', () => close(false));
    return {
      open,
      close,
      sync: () => {
        if (!valid()) close(false);
      },
    };
  }

  root.WorkHubFdsClear = { groups, clear, undo, create };
})(window);
