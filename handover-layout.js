/** Per-account PDF presets stored on the current device. */
(function (root) {
  'use strict';
  let current;
  function sync() {
    if (current && !current.valid()) current.dialog.close();
  }
  const sections = ['Overview', 'Needs attention', 'Next actions', 'Work records'];
  const fields = [
    ['notes', 'Record notes'],
    ['feedback', 'Feedback'],
    ['context', 'Record details'],
    ['time', 'Recorded work'],
    ['nextSteps', 'Next actions'],
    ['references', 'References'],
  ];
  const defaults = {
    id: '',
    name: 'Standard PDF',
    color: '#0064d9',
    margin: 0,
    cover: false,
    header: 'WORKHUB / HANDOVER PACK',
    footer: '',
    numbers: true,
    logo: '',
    order: [0, 1, 2, 3],
    fields: fields.map(([key]) => key),
  };
  const key = owner => 'workhub.handover-layouts:' + owner;
  const esc = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  function read(owner) {
    try {
      const saved = JSON.parse(root.localStorage.getItem(key(owner)));
      return {
        rows: saved.rows.filter(v => v.id && v.name).slice(0, 12),
        active: saved.active || '',
      };
    } catch {
      return { rows: [], active: '' };
    }
  }
  function options(owner, selected) {
    const data = read(owner);
    return [defaults, ...data.rows]
      .map(
        row =>
          `<option value="${esc(row.id)}"${(selected ?? data.active) === row.id ? ' selected' : ''}>${esc(row.name)}</option>`
      )
      .join('');
  }
  function get(owner, id) {
    const data = read(owner);
    return data.rows.find(row => row.id === (id ?? data.active)) || defaults;
  }
  function open(a) {
    if (current?.dialog.open) current.dialog.close();
    const owner = a.owner();
    if (!a.valid()) return;
    let library = read(owner),
      preset = get(owner),
      logo = preset.logo,
      previewUrl = '',
      busy = false;
    const dialog = document.createElement('dialog');
    dialog.className = 'ph-feature-dialog ho-layout-designer';
    dialog.innerHTML = `<form><h2>Handover PDF layout</h2><p>Save layouts on this device. Choose a layout when you build a pack.</p>
      <label>Saved layouts<select name="saved">${options(owner, preset.id)}</select></label>
      <label>Layout name<input name="name" maxlength="80" required></label>
      <div class="ho-layout-fields"><label>Accent colour<input name="color" type="color"></label>
      <label>Margin (mm)<input name="margin" type="number" min="12" max="30" required></label>
      <label>Header<input name="header" maxlength="70"></label>
      <label>Footer<input name="footer" maxlength="70"></label></div>
      <label>Logo <input name="logo" type="file" accept="image/png,image/jpeg,image/webp"></label>
      <div class="actions"><img data-ho-logo alt="Saved logo" hidden><button type="button" data-op="clear-logo">Remove logo</button></div>
      <label><input name="cover" type="checkbox"> Separate cover page</label>
      <label><input name="numbers" type="checkbox"> Show page numbers</label>
      <label><input name="active" type="checkbox"> Use as my default layout</label>
      <fieldset><legend>Section order</legend>${sections.map((_, i) => `<label>Position ${i + 1}<select name="section-${i}">${sections.map((name, n) => `<option value="${n}">${name}</option>`).join('')}</select></label>`).join('')}</fieldset>
      <fieldset><legend>Included fields</legend>${fields.map(([k, name]) => `<label><input type="checkbox" name="fields" value="${k}"> ${name}</label>`).join('')}</fieldset>
      <label>Preview page<input name="pageNumber" type="number" min="1" max="240" value="1" required></label><p role="status"></p><figure hidden><img data-ho-pdf-preview alt="Preview of the selected pack PDF page"><figcaption></figcaption></figure>
      <div class="actions"><button type="button" data-op="close">Close</button><button type="button" data-op="delete">Delete layout</button>
      <button type="button" data-op="preview">Preview PDF page</button><button class="primary" type="submit">Save layout</button></div></form>`;
    const form = dialog.querySelector('form'),
      f = name => form.elements.namedItem(name);
    const say = message => {
      dialog.querySelector('[role=status]').textContent = message;
    };
    const logoPreview = () => {
      const img = dialog.querySelector('[data-ho-logo]');
      img.hidden = !logo;
      if (logo) img.src = logo;
      else img.removeAttribute('src');
    };
    function load() {
      for (const k of ['name', 'color', 'header', 'footer']) f(k).value = preset[k];
      f('margin').value = preset.margin || 14;
      for (const k of ['cover', 'numbers']) f(k).checked = preset[k];
      f('active').checked = !!preset.id && library.active === preset.id;
      preset.order.forEach((n, i) => {
        f('section-' + i).value = n;
      });
      for (const input of form.querySelectorAll('[name=fields]'))
        input.checked = preset.fields.includes(input.value);
      logo = preset.logo;
      f('logo').value = '';
      logoPreview();
      dialog.querySelector('[data-op=delete]').disabled = !preset.id;
    }
    function capture() {
      if (!form.reportValidity()) throw Error('Check the layout fields.');
      const order = sections.map((_, i) => Number(f('section-' + i).value));
      if (new Set(order).size !== sections.length)
        throw Error('Choose each section once in the section order.');
      return {
        id: preset.id || root.crypto.randomUUID(),
        name: f('name').value.trim(),
        color: f('color').value,
        margin: Number(f('margin').value),
        header: f('header').value.trim(),
        footer: f('footer').value.trim(),
        cover: f('cover').checked,
        numbers: f('numbers').checked,
        logo,
        order,
        fields: Array.from(form.querySelectorAll('[name=fields]:checked'), input => input.value),
      };
    }
    function save(next) {
      if (!a.valid() || a.owner() !== owner)
        throw Error('Open layout settings for your current account.');
      root.localStorage.setItem(key(owner), JSON.stringify(next));
      library = next;
      f('saved').innerHTML = options(owner, preset.id);
      load();
      a.changed();
    }
    form.addEventListener('change', async event => {
      if (event.target === f('saved')) {
        preset = get(owner, f('saved').value);
        load();
      }
      const file = event.target === f('logo') && f('logo').files[0];
      if (!file) return;
      if (file.size > 160000 || !/^image\/(png|jpeg|webp)$/.test(file.type))
        return say('Choose a PNG, JPEG or WebP logo up to 160 KB.');
      busy = true;
      const reader = new FileReader();
      reader.onloadend = () => {
        busy = false;
        if (!dialog.open || a.owner() !== owner) return;
        if (!reader.result) return say('The logo could not be read.');
        logo = reader.result;
        logoPreview();
      };
      reader.readAsDataURL(file);
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (busy) return;
      try {
        const row = capture();
        if (!row.name) throw Error('Enter a layout name.');
        const entries = library.rows.filter(v => v.id !== row.id);
        if (entries.length >= 12) throw Error('Keep up to 12 saved PDF layouts.');
        const active = f('active').checked
          ? row.id
          : library.active === row.id
            ? ''
            : library.active;
        preset = row;
        save({ rows: [...entries, row], active });
        say('PDF layout saved.');
      } catch (error) {
        say(error.message);
      }
    });
    form.addEventListener('click', async event => {
      const op = event.target.closest('[data-op]')?.dataset.op;
      if (!op) return;
      if (op === 'close') return dialog.close();
      if (busy) return;
      if (op === 'clear-logo') {
        logo = '';
        f('logo').value = '';
        logoPreview();
        return;
      }
      if (op === 'delete') {
        if (!(await root.WorkHubDialogs.confirm('Delete this saved PDF layout?'))) return;
        try {
          const id = preset.id;
          preset = defaults;
          save({
            rows: library.rows.filter(v => v.id !== id),
            active: library.active === id ? '' : library.active,
          });
          say('Layout deleted.');
        } catch (error) {
          say(error.message);
        }
        return;
      }
      const alive = () => dialog.open && a.valid() && a.owner() === owner;
      try {
        const row = capture(),
          pack = a.preview(row);
        say('Rendering PDF preview…');
        busy = true;
        const pageNumber = Number(f('pageNumber').value);
        let painted = false;
        dialog.querySelector('figure').hidden = true;
        await root.WorkHubHandoverFiles.pdf(pack, {
          alive,
          pageNumber,
          previewPage: page => {
            if (!alive()) return;
            if (previewUrl) URL.revokeObjectURL(previewUrl);
            previewUrl = URL.createObjectURL(page);
            dialog.querySelector('[data-ho-pdf-preview]').src = previewUrl;
            dialog.querySelector('figure').hidden = false;
            painted = true;
          },
        });
        if (alive())
          say(
            painted
              ? 'PDF page ' + pageNumber + ' previewed using your current pack.'
              : 'This pack has fewer than ' + pageNumber + ' pages.'
          );
      } catch (error) {
        if (alive()) say(error.message);
      } finally {
        busy = false;
      }
    });
    const run = { dialog, valid: a.valid };
    current = run;
    dialog.addEventListener(
      'close',
      () => {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        if (current === run) current = null;
        dialog.remove();
      },
      { once: true }
    );
    document.body.append(dialog);
    dialog.showModal();
    load();
  }
  root.WorkHubHandoverLayout = { defaults, options, get, open, sync };
})(window);
