/** Image steps use the same private process records and connectors as other steps. */
(function (root) {
  'use strict';
  const E = root.WorkHubRehearsalEngine;
  let current;
  function sync() {
    if (current && !current.valid()) current.dialog.close();
  }
  const esc = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const safeImage = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  async function read(file) {
    if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 20 * 1024 * 1024)
      throw Error('Choose a PNG, JPEG or WebP image up to 20 MB.');
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.86, 0.72, 0.56, 0.4]) {
        const image = canvas.toDataURL('image/jpeg', quality);
        if (image.length <= 180000) return { image, ratio: img.width / img.height };
      }
      throw Error('This image is too detailed to save. Crop it or choose a smaller image.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function sizes(width, ratio) {
    const scale = Math.min(1, (900 * ratio) / width);
    return {
      w: Math.max(1, Math.round(width * scale)),
      h: Math.max(1, Math.round((width * scale) / ratio)),
    };
  }
  function picture(step, buttons = false) {
    if (!step.screen || !safeImage.test(step.image)) return '';
    return `<div class="ph-screen-image"><img src="${step.image}" alt="${esc(step.screen.caption || step.title)}" draggable="false">${
      buttons
        ? (step.screen.hotspots || [])
            .map(
              (spot, i) =>
                `<button type="button" data-rehearsal="screen-hotspot" data-id="${esc(step.id)}" data-index="${i}" style="--sx:${spot.x * 100}%;--sy:${spot.y * 100}%" title="${esc(spot.label)}" aria-label="${esc(spot.label)}">${i + 1}</button>`
            )
            .join('')
        : ''
    }</div>`;
  }
  function usages(rows, key) {
    return rows.flatMap(p =>
      p.steps.filter(step => step.screen?.key === key).map(step => ({ p, step }))
    );
  }
  function open(a, stepId, dropped, position) {
    if (current?.dialog.open) current.dialog.close();
    const p = a.model(),
      step = p.steps.find(s => s.id === stepId);
    const owner = a.owner(),
      before = JSON.stringify(p);
    const rows = a.library();
    const shared = [
      ...new Map(
        rows.flatMap(proc =>
          proc.steps.filter(s => s.screen && s.image).map(s => [s.screen.key, { step: s, proc }])
        )
      ).values(),
    ];
    const used = step?.screen
      ? usages(rows, step.screen.key).filter(row => row.p.id !== p.id || row.step.id !== step.id)
      : [];
    const dialog = document.createElement('dialog');
    dialog.className = 'ph-feature-dialog';
    dialog.innerHTML = `<form><h2>${step ? 'Screenshot step' : 'Add screenshot step'}</h2>
      <label>Step title<input name="title" required maxlength="300" value="${esc(step?.title || 'Screenshot')}"></label>
      <label>Caption<input name="caption" maxlength="300" value="${esc(step?.screen?.caption || '')}"></label>
      <label>Canvas width<input name="width" type="number" min="1" max="960" required value="${step?.screen?.w || 380}"></label>
      <label>Upload image<input name="image" type="file" accept="image/png,image/jpeg,image/webp"></label>
      ${
        shared.length
          ? `<label>Reuse screenshot<select name="reuse"><option value="">Choose a saved screenshot</option>${shared
              .map(
                ({ step: s, proc }) =>
                  `<option value="${esc(s.screen.key)}">${esc(s.title)} · ${esc(proc.name)}</option>`
              )
              .join('')}</select></label>`
          : ''
      }
      <p>Click a spot on the preview to add a hotspot, then choose where it leads.</p>
      <div class="ph-screen-editor" data-screen-preview></div><div data-screen-spots></div>
      ${
        used.length && !a.drafting()
          ? `<fieldset data-screen-usage hidden><legend>Also replace this image in</legend>${used
              .map(
                ({ p, step }, i) =>
                  `<label><input type="checkbox" name="usage" value="${i}"> ${esc(p.name)} · ${esc(step.title)}</label>`
              )
              .join('')}</fieldset>`
          : ''
      }
      <p role="status" data-screen-status></p>
      <div class="actions"><button type="button" data-dismiss>Cancel</button><button class="primary" type="submit">Save screenshot</button></div></form>`;
    const form = dialog.querySelector('form'),
      preview = form.querySelector('[data-screen-preview]'),
      spotList = form.querySelector('[data-screen-spots]'),
      info = form.querySelector('[data-screen-status]');
    let image = step?.image || '',
      ratio = step?.screen?.ratio || 1.6,
      key = step?.screen?.key || '',
      replacement = false,
      loading = false,
      serial = 0;
    const spots = E.copy(step?.screen?.hotspots || []);
    const destinations = p.steps.filter(s => s.id !== stepId);
    function syncSpots() {
      spots.forEach((spot, i) => {
        spot.label = form.elements.namedItem('label-' + i).value;
        spot.to = form.elements.namedItem('target-' + i).value;
      });
    }
    function render() {
      preview.innerHTML = image
        ? `<img src="${image}" alt="Screenshot hotspot preview">${spots
            .map(
              (spot, i) =>
                `<span style="--sx:${spot.x * 100}%;--sy:${spot.y * 100}%">${i + 1}</span>`
            )
            .join('')}`
        : '';
      spotList.innerHTML = spots
        .map(
          (spot, i) => `<fieldset><legend>Hotspot ${i + 1}</legend>
        <label>Label<input required maxlength="150" name="label-${i}" value="${esc(spot.label)}"></label>
        <label>Go to<select required name="target-${i}"><option value="">Choose a step</option>${destinations
          .map(
            s =>
              `<option value="${esc(s.id)}"${s.id === spot.to ? ' selected' : ''}>${esc(s.title)}</option>`
          )
          .join('')}</select></label>
        <button type="button" data-remove-spot="${i}">Remove hotspot</button></fieldset>`
        )
        .join('');
      const usage = form.querySelector('[data-screen-usage]');
      if (usage) usage.hidden = !replacement;
      form.querySelector('[type=submit]').disabled = loading || !image;
    }
    async function upload(file) {
      const request = ++serial;
      loading = true;
      syncSpots();
      render();
      try {
        const next = await read(file);
        if (request !== serial || !dialog.isConnected) return;
        ({ image, ratio } = next);
        key = '';
        replacement = Boolean(step?.screen);
        if (form.elements.reuse) form.elements.reuse.value = '';
        info.textContent = replacement
          ? 'Review hotspot positions against the replacement image.'
          : '';
      } catch (error) {
        if (request === serial) info.textContent = error.message;
      } finally {
        if (request === serial) {
          loading = false;
          render();
        }
      }
    }
    form.addEventListener('change', event => {
      if (event.target.name === 'image' && event.target.files[0])
        void upload(event.target.files[0]);
      if (event.target.name !== 'reuse' || !event.target.value) return;
      const saved = shared.find(({ step }) => step.screen.key === event.target.value)?.step;
      if (!saved) return;
      syncSpots();
      ++serial;
      loading = replacement = false;
      image = saved.image;
      ratio = saved.screen.ratio;
      key = saved.screen.key;
      form.elements.image.value = '';
      info.textContent = 'Reusing the selected screenshot.';
      render();
    });
    dialog.addEventListener('paste', event => {
      const file = Array.from(event.clipboardData?.files || []).find(f =>
        f.type.startsWith('image/')
      );
      if (file) {
        event.preventDefault();
        void upload(file);
      }
    });
    form.addEventListener('click', event => {
      if (event.target.closest('[data-dismiss]')) return dialog.close();
      const remove = event.target.closest('[data-remove-spot]');
      if (remove) {
        syncSpots();
        spots.splice(Number(remove.dataset.removeSpot), 1);
        render();
        return;
      }
      if (!preview.contains(event.target) || !image) return;
      if (!destinations.length) {
        info.textContent = 'Add another process step before creating a hotspot.';
        return;
      }
      if (spots.length >= 12) {
        info.textContent = 'This image can have up to 12 hotspots.';
        return;
      }
      syncSpots();
      const rect = preview.querySelector('img').getBoundingClientRect();
      const unit = n => Math.max(0, Math.min(1, n));
      spots.push({
        x: unit((event.clientX - rect.left) / rect.width),
        y: unit((event.clientY - rect.top) / rect.height),
        label: '',
        to: '',
      });
      render();
      form.elements.namedItem('label-' + (spots.length - 1)).focus();
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (loading || !image) return;
      try {
        syncSpots();
        const targets = [...form.querySelectorAll('[name=usage]:checked')].map(
          input => used[Number(input.value)]
        );
        const width = Number(form.elements.width.value);
        const screen = {
          ...sizes(width, ratio),
          ratio,
          key: key || root.crypto.randomUUID(),
          caption: form.elements.caption.value.trim(),
          hotspots: E.copy(spots),
        };
        if (a.owner() !== owner || JSON.stringify(a.model()) !== before)
          throw Error('The process changed. Reopen the screenshot editor.');
        a.save({
          stepId,
          title: form.elements.title.value.trim(),
          image,
          screen,
          targets: replacement ? targets : [],
          position,
        });
        dialog.close();
      } catch (error) {
        info.textContent = error.message;
      }
    });
    const run = { dialog, valid: () => a.valid() && a.owner() === owner };
    current = run;
    dialog.addEventListener(
      'close',
      () => {
        if (current === run) current = null;
        dialog.remove();
      },
      { once: true }
    );
    document.body.append(dialog);
    dialog.showModal();
    render();
    if (dropped) void upload(dropped);
  }
  root.WorkHubProcessScreenshots = { open, picture, sizes, sync };
})(window);
