/** FDS document preview. Word bytes are passed only to the isolated local renderer by default. */
(function (root) {
  'use strict';

  const doc = root.document;
  const base = new URL('./', doc.currentScript?.src || doc.baseURI);
  const PDF = 'application/pdf';
  function create(a) {
    const pdf = root.WorkHubFilePreviews?.create({
      local: true,
      label: 'PDF PREVIEW · RENDERED BY GOOGLE DOCS',
      starting: 'Google Docs is rendering the PDF…',
      caption: 'Check the final page breaks and automatic fields in Word.',
      context: () => JSON.stringify([a.context(), a.driveAccount()]),
      valid: () => a.valid() && a.canDrive() && a.driveReady(),
      tell: error => a.tell(error.message || String(error)),
    });
    let dialog, iframe, token, timer, payload, readDocument, focus, currentContext;
    function alive() {
      return !!dialog && a.valid() && a.context() === currentContext;
    }
    function message(text, failed = false) {
      if (!alive()) return;
      const el = dialog.querySelector('[data-fdsp-status]');
      el.textContent = text;
      el.className = failed ? 'fds-error' : 'fds-help';
    }
    function close(restore = true) {
      root.clearTimeout(timer);
      timer = null;
      const old = dialog;
      dialog = iframe = payload = readDocument = token = null;
      if (!old) return;
      old.close();
      old.remove();
      if (restore && focus?.isConnected) focus.focus({ preventScroll: true });
      focus = null;
    }
    function sync() {
      if (!alive() && dialog) close(false);
      pdf?.sync();
    }
    function startFrame() {
      if (!alive()) return;
      root.clearTimeout(timer);
      token = root.crypto.randomUUID();
      payload = null;
      const next = doc.createElement('iframe');
      next.setAttribute('sandbox', 'allow-scripts');
      next.title = 'Formatted document preview';
      next.src = new URL('fds-preview-frame.html?v=20261202-preview-1', base).href;
      iframe = next;
      dialog.querySelector('[data-fdsp-frame]').replaceChildren(next);
      dialog.querySelector('[data-fdsp-retry]').hidden = true;
      message('Preparing the preview…');
      const started = token;
      timer = root.setTimeout(() => {
        if (!alive() || started !== token) return;
        fail('The preview took too long. Try again or open the generated document in Word.');
      }, 45000);
    }
    function fail(text) {
      root.clearTimeout(timer);
      timer = null;
      message(text, true);
      if (alive()) dialog.querySelector('[data-fdsp-retry]').hidden = false;
    }
    async function withDrive() {
      if (!alive() || !pdf) return;
      const active = dialog;
      if (!a.driveReady()) {
        message(
          'Connect Google Drive in Settings to use PDF preview, then reopen Preview Document.',
          true
        );
        return;
      }
      const identity = a.driveAccount();
      const email = a.driveEmail();
      if (
        !(await root.WorkHubDialogs.confirm(
          'Use Google Drive to render a PDF? WorkHub will send this document to your connected Google account' +
            (email ? ' (' + email + ')' : '') +
            ' as a private temporary Google Doc and remove that copy after conversion. Google Docs may paginate differently from Word.'
        )) ||
        !alive() ||
        dialog !== active ||
        !a.driveReady() ||
        a.driveAccount() !== identity
      )
        return;
      const snapshot = readDocument;
      const file = {
        id: root.crypto.randomUUID(),
        name: snapshot.name.replace(/\.docx$/i, '') + '.pdf',
        mimeType: PDF,
      };
      let conversion;
      close();
      void pdf
        .open(file, async signal => {
          if (signal.aborted || a.driveAccount() !== identity)
            throw Error('The connected Google account changed.');
          conversion ??= (async () => {
            const data = await snapshot.bytes();
            if (signal.aborted || !a.valid() || a.driveAccount() !== identity)
              throw Error('The preview was closed or your account changed.');
            return a.convert(data, {
              signal,
              onCleanupError: name =>
                a.tell(
                  'A temporary Google Doc may remain in Drive. Search for “' +
                    name +
                    '” to remove it.'
                ),
            });
          })().catch(error => {
            conversion = null;
            throw error;
          });
          return { file, blob: await conversion };
        })
        .catch(error => a.tell(error.message || String(error)));
    }
    function open(snapshot, trigger) {
      sync();
      if (!a.valid()) return;
      close(false);
      pdf?.close();
      currentContext = a.context();
      readDocument = snapshot;
      // Reuse the exact generated package across preview retries and PDF conversion.
      let generated;
      const read = snapshot.bytes;
      readDocument = {
        ...snapshot,
        bytes: () =>
          (generated ??= read().catch(error => {
            generated = null;
            throw error;
          })),
      };
      focus = trigger || doc.activeElement;
      dialog = doc.createElement('dialog');
      dialog.className = 'fp-dialog fds-preview-dialog';
      dialog.setAttribute('aria-labelledby', 'fdsPreviewTitle');
      dialog.innerHTML = `<div class="fp-header"><div><h2 id="fdsPreviewTitle">Document preview</h2></div><button type="button" data-fdsp-close>Back to editing</button></div>
        <div class="fp-toolbar"><label>Size<select data-fdsp-zoom aria-label="Document preview size"><option value="fit">Fit width</option><option value="actual">Actual size</option></select></label>
        ${pdf && a.canDrive() ? '<button type="button" data-fdsp-drive>PDF preview via Google Drive</button>' : ''}
        <button type="button" data-fdsp-retry hidden>Try again</button></div>
        <p class="fds-help fds-preview-note">This quick preview uses saved page breaks and can group pages differently. Check final pagination and automatic fields in Word.</p>
        <p class="fds-help" data-fdsp-status role="status"></p><div data-fdsp-frame></div>`;
      const view = dialog;
      doc.body.append(view);
      view.showModal();
      view.addEventListener('cancel', e => {
        e.preventDefault();
        close();
      });
      view.addEventListener('close', () => {
        if (dialog === view) close();
      });
      view.querySelector('[data-fdsp-close]').onclick = () => close();
      view.querySelector('[data-fdsp-retry]').onclick = startFrame;
      const drive = view.querySelector('[data-fdsp-drive]');
      if (drive) drive.onclick = () => void withDrive().catch(e => message(e.message, true));
      view.querySelector('[data-fdsp-zoom]').onchange = e =>
        iframe?.contentWindow?.postMessage(
          { type: 'fds-preview-zoom', token, zoom: e.target.value },
          '*'
        );
      startFrame();
    }
    async function handle(e) {
      if (!alive() || e.origin !== 'null' || e.source !== iframe?.contentWindow || !e.data) return;
      if (e.data.type === 'fds-preview-ready' && !payload) {
        const view = iframe;
        const pending = token;
        payload = readDocument.bytes();
        try {
          const bytes = await payload;
          if (!alive() || view !== iframe || pending !== token) return;
          // Transfer a copy so a no-edit export never detaches the saved template buffer.
          const copy = bytes.slice(0);
          view.contentWindow.postMessage(
            { type: 'fds-preview-document', token, bytes: copy },
            '*',
            [copy]
          );
          view.contentWindow.postMessage(
            {
              type: 'fds-preview-zoom',
              token,
              zoom: dialog.querySelector('[data-fdsp-zoom]').value,
            },
            '*'
          );
        } catch (error) {
          if (alive() && pending === token)
            fail(error.message || 'Could not prepare the document.');
        }
      } else if (e.data.token === token && e.data.type === 'fds-preview-rendered') {
        root.clearTimeout(timer);
        timer = null;
        message('');
      } else if (e.data.token === token && e.data.type === 'fds-preview-failed') {
        fail(
          'The browser could not render this document. Use Word or the Google Drive PDF option to check it.'
        );
      }
    }
    root.addEventListener('message', e => void handle(e));
    root.addEventListener('pagehide', () => close(false));
    return { open, sync };
  }
  root.WorkHubFdsPreview = { create };
})(window);
