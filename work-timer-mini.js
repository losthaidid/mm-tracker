/** The small window controls the existing stopwatch in its original tab. */
(function (root) {
  'use strict';
  function install(a) {
    let panel = null,
      opening = false;
    function close() {
      const old = panel;
      panel = null;
      if (old && !old.win.closed) {
        old.win.clearInterval(old.timer);
        old.win.close();
      }
    }
    function sync() {
      if (!panel) return;
      if (panel.win.closed) {
        panel = null;
        return;
      }
      const state = a.state();
      if (!state || state.owner !== panel.owner) {
        close();
        return;
      }
      const { title, time, status, pause, stop } = panel;
      if (title.textContent !== state.title) title.textContent = state.title;
      if (time.textContent !== state.time) time.textContent = state.time;
      status.textContent = state.running ? 'Running' : 'Paused';
      pause.textContent = state.running ? 'Pause' : 'Resume';
      stop.disabled = state.dialog;
      pause.disabled = state.dialog;
      if (!state.dialog) panel.message.textContent = '';
    }
    async function open() {
      const initial = a.state();
      if (!initial || opening) return;
      if (panel && !panel.win.closed) {
        panel.win.focus();
        return;
      }
      let win;
      opening = true;
      try {
        if (root.documentPictureInPicture) {
          try {
            win = await root.documentPictureInPicture.requestWindow({ width: 350, height: 232 });
          } catch {
            /* Use the window fallback when available. */
          }
        }
        if (!win) win = root.open('', 'workhubMiniTimer', 'popup,width=370,height=265');
        if (!win) throw Error('Allow pop-ups for WorkHub to open the mini timer.');
        if (a.state()?.owner !== initial.owner) {
          win.close();
          return;
        }
        const doc = win.document;
        doc.title = 'WorkHub timer';
        const style = doc.createElement('style');
        style.textContent = `
          :root { color-scheme: light dark; }
          body { margin: 0; padding: 14px 16px; font: 14px system-ui,sans-serif; }
          h1 { margin: 0 0 4px; font-size: 16px; overflow-wrap: anywhere; }
          p { margin: 5px 0; } #time { font-size: 32px; font-variant-numeric: tabular-nums; }
          nav { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 9px; }
          button { font: inherit; min-height: 36px; padding: 4px 10px; cursor: pointer; border-radius: 7px; }
          button[data-stop] { background: #185a53; color: #fff; border-color: #185a53; }
        `;
        doc.head.append(style);
        doc.body.innerHTML =
          '<main><h1></h1><p data-status></p><output id="time" aria-label="Elapsed time"></output><nav aria-label="Timer controls"><button type="button" data-pause>Pause</button><button type="button" data-stop>Stop &amp; save</button><button type="button" data-main>WorkHub</button></nav><p data-message role="status"></p></main>';
        const run = {
          win,
          owner: initial.owner,
          title: doc.querySelector('h1'),
          time: doc.querySelector('output'),
          status: doc.querySelector('[data-status]'),
          pause: doc.querySelector('[data-pause]'),
          stop: doc.querySelector('[data-stop]'),
          message: doc.querySelector('[data-message]'),
        };
        panel = run;
        run.timer = win.setInterval(sync, 1000);
        function send(action) {
          const state = a.state();
          if (panel !== run || state?.owner !== run.owner || state.dialog) return;
          Promise.resolve(
            a.action(
              action === 'toggle' ? (state.running ? 'timer-pause' : 'timer-resume') : 'timer-stop'
            )
          )
            .then(() => {
              sync();
              if (panel === run && a.state()?.dialog) {
                run.message.textContent = 'Continue in your WorkHub tab.';
                root.focus();
              }
            })
            .catch(error => {
              run.message.textContent = error.message;
              a.tell(error.message, true);
            });
        }
        run.pause.addEventListener('click', () => send('toggle'));
        run.stop.addEventListener('click', () => send('stop'));
        doc.querySelector('[data-main]').addEventListener('click', () => root.focus());
        win.addEventListener(
          'pagehide',
          () => {
            if (panel === run) panel = null;
          },
          { once: true }
        );
        sync();
      } catch (error) {
        if (win && !win.closed) win.close();
        a.tell(error.message, true);
      } finally {
        opening = false;
      }
    }
    root.addEventListener('pagehide', close);
    return { open, sync };
  }
  root.WorkHubTimerMini = { install };
})(window);
