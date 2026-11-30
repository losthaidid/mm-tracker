/** Keep the shared notification visible above dialogs without taking focus. */
(function (root) {
  'use strict';

  const toast = document.getElementById('toast');
  const home = toast.parentElement;
  const dialogs = new Set(document.querySelectorAll('dialog[open]'));
  const nativePopover = typeof toast.showPopover === 'function';
  const modalSelector = root.CSS?.supports?.('selector(:modal)') ? 'dialog:modal' : 'dialog[open]';
  let timer;

  if (nativePopover) toast.setAttribute('popover', 'manual');

  function collect(records) {
    for (const { type, target } of records) {
      if (type !== 'attributes' || target.localName !== 'dialog') continue;
      dialogs.delete(target);
      if (target.open) dialogs.add(target);
    }
    for (const dialog of dialogs) {
      if (!dialog.isConnected || !dialog.open) dialogs.delete(dialog);
    }
  }

  function place() {
    const dialog = Array.from(dialogs)
      .reverse()
      .find(node => node.matches(modalSelector));
    const host = dialog || document.fullscreenElement || home;
    if (toast.parentElement !== host) {
      if (nativePopover && toast.matches(':popover-open')) toast.hidePopover();
      if (dialog && !nativePopover) host.prepend(toast);
      else host.append(toast);
    }
    toast.classList.toggle('toast-in-dialog', !!dialog && !nativePopover);
    if (nativePopover && !toast.hidden && !toast.matches(':popover-open')) toast.showPopover();
  }

  const observer = new MutationObserver(records => {
    collect(records);
    if (!toast.hidden) place();
  });
  observer.observe(home, {
    subtree: true,
    attributes: true,
    attributeFilter: ['open'],
    childList: true,
  });

  document.addEventListener('fullscreenchange', () => {
    if (!toast.hidden) place();
  });

  function show(text, error = false) {
    collect(observer.takeRecords());
    toast.classList.toggle('error', error);
    toast.setAttribute('aria-live', error ? 'assertive' : 'polite');
    toast.hidden = false;
    place();
    toast.textContent = text;
    root.clearTimeout(timer);
    timer = root.setTimeout(
      () => {
        if (nativePopover && toast.matches(':popover-open')) toast.hidePopover();
        toast.hidden = true;
        if (toast.parentElement !== home) home.append(toast);
      },
      error ? 9000 : 4000
    );
  }

  root.WorkHubNotifications = Object.freeze({ show });
})(window);
