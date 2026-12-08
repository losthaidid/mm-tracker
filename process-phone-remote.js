/** Private, temporary phone controller. The phone receives only playback controls and labels. */
(function (root) {
  'use strict';
  const hash = '#process-remote=';
  const tokenPattern = /^[a-f0-9-]{36}$/i;
  const speeds = [0.5, 1, 1.5, 2];
  const actions = ['play', 'back', 'next', 'restart'];
  function install(a) {
    let connection;
    const tokenFromUrl = () =>
      root.location.hash.startsWith(hash) ? root.location.hash.slice(hash.length) : '';
    const permitted = () => a.enabled() && !!a.client()?.channel;
    function close(clear = false) {
      const old = connection;
      connection = null;
      if (old) {
        if (!old.phone) old.send('end');
        root.clearInterval(old.timer);
        void old.client.removeChannel(old.channel).catch(() => {});
        if (old.dialog.open) old.dialog.close();
        old.dialog.remove();
      }
      if (clear && tokenFromUrl())
        root.history.replaceState(
          root.history.state,
          '',
          root.location.pathname + root.location.search
        );
    }
    function connect(token, phone) {
      close();
      const client = a.client(),
        owner = a.owner();
      const channel = client.channel('workhub-process:' + owner + ':' + token, {
        config: { private: true, broadcast: { self: false } },
      });
      const dialog = document.createElement('dialog');
      dialog.className = 'ph-feature-dialog ph-phone-remote';
      dialog.innerHTML = phone
        ? `<h2>Process Hub remote</h2><p role="status">Connecting…</p>
        <fieldset disabled><legend data-remote-step>Playback</legend><div class="actions">
        <button data-command="back">Previous</button><button data-command="play">Play / Pause</button>
        <button data-command="next">Next</button><button data-command="restart">Restart</button></div>
        <label>Speed<select>${speeds.map(v => `<option value="${v}">${v}×</option>`).join('')}</select></label>
        <div data-remote-branches></div><div data-remote-pad aria-label="Laser pointer pad">Drag here to point at the laptop view</div></fieldset>
        <button data-close>Close remote</button>`
        : `<h2>Connect phone remote</h2><p>Open this link on your phone and sign in with the same WorkHub account.</p>
        <div data-remote-qr></div><label>Pairing link<input readonly></label><p role="status">Connecting…</p>
        <div class="actions"><button data-copy>Copy link</button><button data-dismiss>Return to process</button><button data-close>End pairing</button></div>`;
      const status = dialog.querySelector('[role=status]');
      const run = {
        token,
        phone,
        owner,
        dialog,
        channel,
        client,
        received: 0,
        live: false,
        key: '',
      };
      connection = run;
      function send(type, value) {
        if (!run.live) return;
        void channel
          .send({
            type: 'broadcast',
            event: phone ? 'remote-command' : 'remote-state',
            payload: { type, value },
          })
          .catch(() => {});
      }
      run.send = send;
      function publish(force = false) {
        const state = a.state();
        const key = JSON.stringify(state);
        if (force || key !== run.key) {
          run.key = key;
          send('state', state);
        }
      }
      function paint(state) {
        if (!state || typeof state.title !== 'string') return;
        run.received = Date.now();
        status.textContent = 'Connected';
        dialog.querySelector('fieldset').disabled = false;
        dialog.querySelector('[data-remote-step]').textContent = state.title;
        dialog.querySelector('[data-command=play]').textContent = state.playing ? 'Pause' : 'Play';
        dialog.querySelector('select').value = state.speed;
        const branches = dialog.querySelector('[data-remote-branches]');
        const fingerprint = JSON.stringify([state.step, state.branches]);
        if (branches.dataset.key === fingerprint) return;
        branches.dataset.key = fingerprint;
        branches.replaceChildren(
          ...state.branches.slice(0, 20).map((label, i) => {
            const button = document.createElement('button');
            button.textContent = label;
            button.dataset.branch = i;
            button.dataset.step = state.step;
            return button;
          })
        );
      }
      channel
        .on('broadcast', { event: phone ? 'remote-state' : 'remote-command' }, ({ payload }) => {
          if (connection !== run || !permitted() || owner !== a.owner() || !payload) return;
          const { type, value } = payload;
          if (phone) {
            if (type === 'state') paint(value);
            if (type === 'end') {
              run.received = 0;
              status.textContent = 'Pairing ended';
              dialog.querySelector('fieldset').disabled = true;
            }
          } else if (a.active()) {
            if (type === 'hello') {
              status.textContent = 'Phone connected';
              publish(true);
            }
            if (
              actions.includes(type) ||
              (type === 'speed' && speeds.includes(value)) ||
              (type === 'branch' && Number.isInteger(value?.index)) ||
              (type === 'laser' &&
                (value === null ||
                  (Array.isArray(value) &&
                    value.length === 2 &&
                    value.every(n => Number.isFinite(n) && n >= 0 && n <= 1))))
            ) {
              Promise.resolve(a.command(type, value))
                .then(() => {
                  if (connection === run) publish();
                })
                .catch(error => a.tell(error.message, true));
            }
          }
        })
        .subscribe(state => {
          if (connection !== run) return;
          run.live = state === 'SUBSCRIBED';
          status.textContent = run.live
            ? phone
              ? 'Waiting for laptop…'
              : 'Ready to pair'
            : 'Connecting…';
          if (run.live && phone) send('hello');
        });
      dialog.addEventListener('click', event => {
        const b = event.target.closest('button');
        if (!b) return;
        if (b.hasAttribute('data-close')) close(phone);
        else if (b.hasAttribute('data-dismiss')) dialog.close();
        else if (b.hasAttribute('data-copy'))
          root.navigator.clipboard
            .writeText(dialog.querySelector('input').value)
            .then(() => {
              status.textContent = 'Pairing link copied';
            })
            .catch(() => dialog.querySelector('input').select());
        else if (b.dataset.branch !== undefined)
          send('branch', { index: Number(b.dataset.branch), step: b.dataset.step });
        else if (b.dataset.command) send(b.dataset.command);
      });
      dialog.addEventListener('cancel', event => {
        event.preventDefault();
        if (phone) close(true);
        else dialog.close();
      });
      if (phone) {
        dialog
          .querySelector('select')
          .addEventListener('change', event => send('speed', Number(event.target.value)));
        const pad = dialog.querySelector('[data-remote-pad]');
        let last = 0;
        const laser = event => {
          if (Date.now() - last < 35) return;
          last = Date.now();
          const r = pad.getBoundingClientRect(),
            unit = n => Math.max(0, Math.min(1, n));
          send('laser', [
            unit((event.clientX - r.left) / r.width),
            unit((event.clientY - r.top) / r.height),
          ]);
        };
        pad.addEventListener('pointerdown', event => {
          pad.setPointerCapture(event.pointerId);
          last = 0;
          laser(event);
        });
        pad.addEventListener('pointermove', event => {
          if (pad.hasPointerCapture(event.pointerId)) laser(event);
        });
        pad.addEventListener('lostpointercapture', () => send('laser', null));
      } else {
        const link = new URL(root.location.href);
        link.search = '';
        link.hash = hash + token;
        dialog.querySelector('input').value = link.href;
        if (root.qrcode) {
          const qr = root.qrcode(0, 'M');
          qr.addData(link.href);
          qr.make();
          const img = document.createElement('img');
          img.src = qr.createDataURL(4, 12);
          img.alt = 'Scan to pair the phone remote';
          dialog.querySelector('[data-remote-qr]').append(img);
        }
      }
      run.timer = root.setInterval(() => {
        if (phone) {
          if (Date.now() - run.received > 5000) {
            dialog.querySelector('fieldset').disabled = true;
            if (run.live) send('hello');
          }
        } else if (a.active()) publish(true);
      }, 1500);
      document.body.append(dialog);
      dialog.showModal();
    }
    function sync() {
      const token = tokenFromUrl();
      if (
        connection &&
        (!permitted() ||
          a.owner() !== connection.owner ||
          (connection.phone ? token !== connection.token : !a.active()))
      )
        close();
      if (!connection && permitted() && tokenPattern.test(token)) connect(token, true);
    }
    root.addEventListener('hashchange', sync);
    root.addEventListener('pagehide', () => close());
    return {
      sync,
      pair() {
        if (!permitted()) throw Error('Sign in with Process Hub access to pair a phone.');
        if (connection && !connection.phone) {
          if (!connection.dialog.open) connection.dialog.showModal();
        } else connect(root.crypto.randomUUID(), false);
      },
    };
  }
  root.WorkHubProcessPhone = { install };
})(window);
