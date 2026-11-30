/* The topmost modal owns its backdrop. Native cancel handlers still handle cleanup. */
(function (root) {
  'use strict';
  const doc = root.document;
  const selector = root.CSS?.supports?.('selector(:modal)') ? 'dialog:modal' : 'dialog[open]';
  const openDialogs = new Set();
  const drafts = new WeakMap();
  const editors = new WeakMap();
  const confirming = new WeakSet();
  let gesture = null;
  let companionTap = null;

  function fields(dialog) {
    return JSON.stringify(
      Array.from(dialog.querySelectorAll('input, select, textarea, [contenteditable]'))
        .filter(
          field =>
            !field.readOnly &&
            !/^(button|submit|reset|image|hidden|search)$/.test(field.type) &&
            (!field.hasAttribute('contenteditable') ||
              field.getAttribute('contenteditable') !== 'false')
        )
        .map(field => {
          const { type } = field;
          let value = field.value;
          if (type === 'checkbox' || type === 'radio') value = field.checked;
          if (type === 'password') value = value !== '';
          if (type === 'file') value = field.files?.length || 0;
          if (field.multiple && field.tagName === 'SELECT')
            value = Array.from(field.selectedOptions, option => option.value);
          if (field.hasAttribute('contenteditable')) value = field.innerHTML;
          return [field.name || field.id || '', value];
        })
    );
  }

  function formKey(dialog) {
    const form = dialog.querySelector('form[id]');
    if (!form) return '';
    const { id, group, parent, project, date, time } = form.dataset;
    return JSON.stringify([form.id, id, group, parent, project, date, time]);
  }

  function capture(dialog) {
    const draft = drafts.get(dialog);
    return (
      draft && {
        key: draft.key,
        dirty: editors.get(dialog)?.dirty?.() ?? (draft.carried || draft.fields !== fields(dialog)),
      }
    );
  }

  function refresh(dialog, previous) {
    const key = formKey(dialog);
    const draft = {
      key,
      carried: !!(key && previous?.key === key && previous.dirty),
      fields: fields(dialog),
    };
    drafts.set(dialog, draft);
    // Editors may finish populating controls immediately after their dialog opens.
    root.queueMicrotask(() => {
      if (dialog.open && drafts.get(dialog) === draft) draft.fields = fields(dialog);
    });
  }

  function register(dialog) {
    openDialogs.delete(dialog);
    openDialogs.add(dialog);
    if (!drafts.has(dialog)) drafts.set(dialog, { key: formKey(dialog), fields: fields(dialog) });
  }

  function topDialog() {
    for (const dialog of openDialogs) {
      if (!dialog.isConnected || !dialog.matches(selector)) {
        openDialogs.delete(dialog);
        drafts.delete(dialog);
      }
    }
    return [...openDialogs].at(-1);
  }

  for (const dialog of doc.querySelectorAll(selector)) register(dialog);
  new root.MutationObserver(records => {
    for (const { target, oldValue } of records) {
      if (target.tagName !== 'DIALOG') continue;
      if (target.matches(selector)) {
        if (oldValue === null) register(target);
      } else {
        openDialogs.delete(target);
        drafts.delete(target);
      }
    }
  }).observe(doc.documentElement, {
    subtree: true,
    attributes: true,
    attributeFilter: ['open'],
    attributeOldValue: true,
  });

  function backdrop(event, dialog) {
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return (
      event.clientX < left ||
      event.clientX >= right ||
      event.clientY < top ||
      event.clientY >= bottom
    );
  }

  async function dismiss(dialog) {
    if (confirming.has(dialog)) return;
    const draft = drafts.get(dialog);
    const editor = editors.get(dialog);
    let discard = false;
    if (capture(dialog)?.dirty) {
      confirming.add(dialog);
      editor?.pause?.();
      try {
        const accepted = await root.WorkHubDialogs.confirm(
          'Close this window and discard your unsaved changes?',
          {
            title: 'Discard unsaved changes?',
            confirmLabel: 'Discard changes',
            cancelLabel: 'Keep editing',
            danger: true,
            accessAction: 'view',
          }
        );
        discard = accepted && topDialog() === dialog && drafts.get(dialog) === draft;
      } finally {
        confirming.delete(dialog);
        if (!discard) editor?.resume?.();
      }
      if (!discard) return;
    }
    if (editor?.dismiss) editor.dismiss(discard);
    else if (dialog.dispatchEvent(new root.Event('cancel', { cancelable: true })) && dialog.open)
      dialog.close();
  }

  function companionOutside(target) {
    return target.closest?.('#hubMomoMenu, #hubPet') ? null : doc.getElementById('hubMomoMenu');
  }

  doc.addEventListener(
    'pointerdown',
    event => {
      const dialog = topDialog();
      gesture =
        dialog && event.button === 0 && backdrop(event, dialog)
          ? { dialog, id: event.pointerId, released: false }
          : null;
      const companion =
        !dialog &&
        event.pointerType === 'touch' &&
        event.isPrimary &&
        companionOutside(event.target);
      companionTap = companion
        ? { menu: companion, id: event.pointerId, x: event.clientX, y: event.clientY }
        : null;
    },
    true
  );
  doc.addEventListener(
    'pointerup',
    event => {
      // Mobile Safari can omit click events on non-interactive page content.
      if (
        companionTap &&
        companionTap.id === event.pointerId &&
        Math.hypot(event.clientX - companionTap.x, event.clientY - companionTap.y) <= 8 &&
        companionOutside(event.target) === companionTap.menu &&
        !topDialog()
      )
        companionTap.menu.remove();
      companionTap = null;
      if (gesture && gesture.id === event.pointerId && backdrop(event, gesture.dialog))
        gesture.released = true;
      else gesture = null;
    },
    true
  );
  doc.addEventListener(
    'pointercancel',
    () => {
      gesture = null;
      companionTap = null;
    },
    true
  );
  doc.addEventListener(
    'click',
    event => {
      const dialog = topDialog();
      const outside = gesture?.released && gesture.dialog === dialog && backdrop(event, dialog);
      gesture = null;
      if (dialog) {
        if (outside) {
          event.preventDefault();
          event.stopPropagation();
          void dismiss(dialog);
        }
        return;
      }
      companionOutside(event.target)?.remove();
    },
    true
  );

  root.WorkHubPopups = {
    capture,
    refresh,
    track: (dialog, editor) => editors.set(dialog, editor),
  };
})(globalThis);
