/** The sandboxed preview has an opaque origin and no network or storage access. */
(function () {
  'use strict';
  const origin = new URL(location.href).origin;
  const pages = document.getElementById('fdsPreviewPages');
  let token = '';
  let zoom = 'fit';
  let revision = 0;
  const notify = (type, extra) => parent.postMessage({ type, token, ...extra }, origin);

  function sizePages() {
    for (const page of pages.querySelectorAll('.fds-word-wrapper > section.fds-word')) {
      // Remove zoom first so measurements remain in the document's original units.
      page.style.zoom = '1';
      if (zoom === 'fit' && page.offsetWidth > 0)
        page.style.zoom = String(
          Math.min(1, Math.max(0.1, (document.documentElement.clientWidth - 24) / page.offsetWidth))
        );
    }
  }
  // Preview the layout without following any document links or allowing form submissions.
  document.addEventListener(
    'click',
    e => {
      if (e.target.closest?.('a,button,input,textarea,select')) e.preventDefault();
    },
    true
  );
  if (typeof ResizeObserver === 'function') new ResizeObserver(sizePages).observe(document.body);
  else window.addEventListener('resize', sizePages);
  window.addEventListener('message', async e => {
    if (e.source !== parent || e.origin !== origin || parent === window || !e.data) return;
    const data = e.data;
    if (data.type === 'fds-preview-zoom' && token && data.token === token) {
      zoom = data.zoom === 'actual' ? 'actual' : 'fit';
      sizePages();
      return;
    }
    if (
      data.type !== 'fds-preview-document' ||
      typeof data.token !== 'string' ||
      !(data.bytes instanceof ArrayBuffer) ||
      !data.bytes.byteLength ||
      data.bytes.byteLength > 50 * 1024 * 1024
    )
      return;
    token = data.token;
    const current = ++revision;
    try {
      const rendered = document.createElement('div');
      await window.docx.renderAsync(new Uint8Array(data.bytes), rendered, undefined, {
        className: 'fds-word',
        useBase64URL: true,
        ignoreLastRenderedPageBreak: false,
        renderAltChunks: false,
        renderChanges: false,
      });
      if (current !== revision) return;
      for (const link of rendered.querySelectorAll('a')) {
        link.removeAttribute('href');
        link.removeAttribute('target');
        link.removeAttribute('download');
      }
      pages.replaceChildren(...rendered.childNodes);
      sizePages();
      notify('fds-preview-rendered');
    } catch {
      if (current === revision) notify('fds-preview-failed');
    }
  });
  if (parent !== window) notify('fds-preview-ready');
})();
