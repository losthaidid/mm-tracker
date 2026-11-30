/** Same-account phone controls for a running Presentation Break. */
(function (root) {
  'use strict';
  const doc = root.document;
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const stamp = time => (time == null ? null : new Date(time).toISOString());
  const format = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  function install(a, change) {
    let host = null;
    let phone = null;
    let dialog = null;
    let activeOwner = '';
    const allowed = () => a.ready() && a.breakClient?.() && a.canRemoteBreak?.();
    async function rpc(action, session, end, paused) {
      const client = a.breakClient?.();
      if (!client) throw Error('Phone controls need a cloud connection.');
      const args = { p_action: action, p_session: session };
      if (end !== undefined) {
        args.p_ends_at = stamp(end);
        args.p_paused_at = stamp(paused);
      }
      const { data, error } = await client.rpc('workhub_break_remote', args);
      if (error) throw error;
      return data;
    }
    function pairingLink(id) {
      const url = new URL(root.location.href);
      url.search = '';
      url.hash = 'break-remote=' + id;
      return url.href;
    }
    function closeHost() {
      const old = host;
      host = null;
      if (old) void rpc('close', old.id).catch(() => {});
    }
    async function pair(session, panel) {
      if (!session || !allowed() || !root.crypto.randomUUID) return;
      const status = panel.querySelector('[data-break-pair-status]');
      const controls = panel.querySelector('[data-break-pair-content]');
      const button = panel.querySelector('[data-pb="phone"]');
      if (host) {
        controls.hidden = !controls.hidden;
        return;
      }
      const current = { id: root.crypto.randomUUID(), applied: 0, next: 0 };
      host = current;
      button.disabled = true;
      status.textContent = 'Creating a phone link…';
      try {
        const row = await rpc('start', current.id, session.end, session.pausedAt);
        if (host !== current || !panel.isConnected) {
          await rpc('close', current.id);
          return;
        }
        if (!row) throw Error('Could not create a phone link.');
        const link = pairingLink(current.id);
        current.signature = JSON.stringify([session.end, session.pausedAt]);
        // Use the values actually returned by the relay if the local timer changed while pairing.
        if (
          Date.parse(row.end) !== session.end ||
          (row.paused ? Date.parse(row.paused) : undefined) !== session.pausedAt
        )
          current.signature = '';
        controls.querySelector('input').value = link;
        const qr = controls.querySelector('[data-break-pair-qr]');
        if (root.qrcode) {
          const code = root.qrcode(0, 'M');
          code.addData(link);
          code.make();
          const image = doc.createElement('img');
          image.src = code.createDataURL(4, 14);
          image.alt = 'QR code for the phone control link';
          qr.replaceChildren(image);
        }
        controls.hidden = false;
        status.textContent = 'Open the link on a phone signed in to this same WorkHub account.';
      } catch {
        if (host === current) {
          closeHost();
          status.textContent = 'Could not connect phone controls. Check your connection and retry.';
        }
      } finally {
        button.disabled = false;
      }
    }
    async function hostTick(session, panel) {
      const current = host;
      if (
        !current ||
        !session ||
        !allowed() ||
        current.signature === undefined ||
        current.busy ||
        Date.now() < current.next
      )
        return;
      current.busy = true;
      current.next = Date.now() + 2000;
      const signature = JSON.stringify([session.end, session.pausedAt]);
      const status = panel.querySelector('[data-break-pair-status]');
      try {
        const row =
          signature === current.signature
            ? await rpc('read', current.id)
            : await rpc('publish', current.id, session.end, session.pausedAt);
        if (host !== current) return;
        if (!row) {
          closeHost();
          panel.querySelector('[data-break-pair-content]').hidden = true;
          status.textContent = 'The phone link expired. Open Phone controls to pair again.';
          return;
        }
        current.signature = signature;
        if (current.offline) {
          current.offline = false;
          status.textContent = 'Phone controls reconnected.';
        }
        if (row.endRequested) {
          change('end');
          return;
        }
        const extensions = row.extensions - current.applied;
        if (extensions > 0) {
          current.applied = row.extensions;
          change('extend', extensions);
        }
      } catch {
        if (host === current) {
          current.offline = true;
          current.next = Date.now() + 5000;
          status.textContent = 'Phone controls disconnected. Reconnecting…';
        }
      } finally {
        current.busy = false;
      }
    }
    function closePhone(clearLink) {
      phone = null;
      dialog?.close();
      dialog?.remove();
      dialog = null;
      if (clearLink && root.location.hash.startsWith('#break-remote='))
        root.history.replaceState(
          root.history.state,
          '',
          root.location.pathname + root.location.search
        );
    }
    function paintPhone() {
      if (!dialog || !phone) return;
      const row = phone.row;
      const countdown = dialog.querySelector('[data-break-phone-clock]');
      const status = dialog.querySelector('[data-break-phone-status]');
      const seconds =
        row &&
        Math.max(
          0,
          Math.ceil(
            (Date.parse(row.end) - (row.paused ? Date.parse(row.paused) : Date.now())) / 1000
          )
        );
      countdown.textContent = row && !row.endRequested ? format(seconds) : '—';
      status.textContent =
        phone.message ||
        (row?.endRequested
          ? 'End sent to the presentation screen.'
          : row?.paused
            ? 'Countdown paused.'
            : row
              ? 'Connected to the presentation screen.'
              : 'Connecting…');
      for (const button of dialog.querySelectorAll('[data-break-command]'))
        button.disabled =
          phone.busy ||
          !row ||
          row.endRequested ||
          phone.offline ||
          (button.dataset.breakCommand === 'extend' && row.extensions >= 180);
    }
    async function phoneRequest(action) {
      const current = phone;
      if (!current || current.busy) return;
      current.busy = true;
      current.next = Date.now() + 2000;
      if (action !== 'read') paintPhone();
      try {
        const row = await rpc(action, current.id);
        if (phone !== current) return;
        current.row = row;
        current.offline = false;
        current.message = row ? '' : 'The break has ended or this link belongs to another account.';
        if (row && action === 'extend') current.message = 'One minute requested.';
        if (row?.endRequested) current.message = 'End sent to the presentation screen.';
        if (!row) current.next = Date.now() + 5000;
      } catch {
        if (phone === current) {
          current.offline = true;
          current.next = Date.now() + 5000;
          current.message = 'Could not reach the presentation screen. Reconnecting…';
        }
      } finally {
        current.busy = false;
        if (phone === current) paintPhone();
      }
    }
    function openPhone(id) {
      phone = { id, next: 0, busy: false, row: null, message: '' };
      dialog = doc.createElement('dialog');
      dialog.className = 'whx-dialog';
      dialog.setAttribute('aria-labelledby', 'whx-break-remote-title');
      dialog.innerHTML =
        '<header><h2 id="whx-break-remote-title">Presentation Break remote</h2>' +
        '<button type="button" data-break-phone-close>Close</button></header><section>' +
        '<output class="whx-break-clock" aria-label="Break countdown" data-break-phone-clock>—</output>' +
        '<p role="status" data-break-phone-status>Connecting…</p><div class="actions">' +
        '<button type="button" data-break-command="extend" disabled>Add 1 minute</button>' +
        '<button type="button" data-break-command="end" disabled>End break</button></div></section>';
      dialog.addEventListener('cancel', e => {
        e.preventDefault();
        closePhone(true);
      });
      dialog.addEventListener('click', e => {
        if (e.target.closest('[data-break-phone-close]')) closePhone(true);
        const command = e.target.closest('[data-break-command]');
        if (command && !command.disabled) void phoneRequest(command.dataset.breakCommand);
      });
      doc.body.append(dialog);
      dialog.showModal();
    }
    function sync(session, panel) {
      const owner = allowed() ? a.owner() : '';
      if (owner !== activeOwner) {
        activeOwner = owner;
        closePhone(false);
        if (!owner) closeHost();
      }
      if (!owner) return;
      if (panel) void hostTick(session, panel);
      const link = root.location.hash.match(/^#break-remote=(.+)$/)?.[1];
      if (!link || !uuid.test(link)) {
        if (phone) closePhone(false);
        return;
      }
      if (phone?.id !== link) {
        closePhone(false);
        openPhone(link);
      }
      if (!phone.busy && Date.now() >= phone.next) void phoneRequest('read');
      else if (!phone.busy) paintPhone();
    }
    return { sync, pair, closeHost };
  }
  root.WorkHubBreakRemote = { install };
})(window);
