/** Floating shortcuts share drag behavior and keep independent positions per account/device. */
(function (root) {
  'use strict';
  function install({ owner, draw, shortcuts }) {
    const buttons = [
      [draw, 0],
      ...shortcuts.map((item, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'db-floating-shortcut';
        button.dataset.shortcut = item.id;
        button.title = item.label;
        button.setAttribute('aria-label', item.label);
        button.setAttribute('aria-haspopup', 'dialog');
        button.hidden = true;
        button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${item.icon}"/></svg>`;
        button.addEventListener('click', item.open);
        document.body.append(button);
        return [button, i + 1, item];
      }),
    ];
    let account = '';
    function key(button) {
      return 'workhub.launcher:' + account + ':' + (button.dataset.shortcut || 'draw');
    }
    function position(button, coords) {
      if (!coords) {
        for (const side of ['left', 'top', 'right', 'bottom']) button.style.removeProperty(side);
        return;
      }
      button.style.right = button.style.bottom = 'auto';
      button.style.left =
        Math.max(0, Math.min(root.innerWidth - button.offsetWidth, coords[0])) + 'px';
      button.style.top =
        Math.max(0, Math.min(root.innerHeight - button.offsetHeight, coords[1])) + 'px';
    }
    function saved(button) {
      try {
        const value = JSON.parse(root.localStorage.getItem(key(button)));
        return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)
          ? value
          : null;
      } catch {
        return null;
      }
    }
    for (const [button, index] of buttons) {
      button.style.setProperty('--launcher-index', index);
      let drag,
        suppress = false;
      button.addEventListener('pointerdown', event => {
        if (event.button !== 0 || !event.isPrimary) return;
        suppress = false;
        const rect = button.getBoundingClientRect();
        drag = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          left: rect.left,
          top: rect.top,
          moved: false,
        };
        button.setPointerCapture(event.pointerId);
      });
      button.addEventListener('pointermove', event => {
        if (event.pointerId !== drag?.id) return;
        const dx = event.clientX - drag.x,
          dy = event.clientY - drag.y;
        if (drag.moved || Math.hypot(dx, dy) > 7) {
          drag.moved = true;
          position(button, [drag.left + dx, drag.top + dy]);
        }
      });
      function finish(event) {
        if (event.pointerId !== drag?.id) return;
        const moved = drag.moved;
        drag = null;
        if (!moved) return;
        suppress = true;
        const rect = button.getBoundingClientRect();
        try {
          root.localStorage.setItem(key(button), JSON.stringify([rect.left, rect.top]));
        } catch {}
      }
      button.addEventListener('pointerup', finish);
      button.addEventListener('pointercancel', finish);
      button.addEventListener('lostpointercapture', finish);
      button.addEventListener(
        'click',
        event => {
          if (!suppress || event.detail === 0) return;
          suppress = false;
          event.preventDefault();
          event.stopImmediatePropagation();
        },
        true
      );
      button.addEventListener('keydown', event => {
        if (
          !event.altKey ||
          !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)
        )
          return;
        event.preventDefault();
        const r = button.getBoundingClientRect();
        position(button, [
          r.left + (event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0),
          r.top + (event.key === 'ArrowUp' ? -16 : event.key === 'ArrowDown' ? 16 : 0),
        ]);
        const next = button.getBoundingClientRect();
        try {
          root.localStorage.setItem(key(button), JSON.stringify([next.left, next.top]));
        } catch {}
      });
    }
    function fit() {
      for (const [button] of buttons) if (!button.hidden) position(button, saved(button));
    }
    root.addEventListener('resize', fit);
    return {
      sync() {
        const next = owner(),
          changed = next !== account;
        account = next;
        for (const [button, , item] of buttons) {
          const hidden = button.hidden;
          if (item)
            button.hidden =
              !account || !item.allowed() || document.body.matches('.hub-private,.hub-present');
          if (changed || (hidden && !button.hidden) || !button.hidden)
            position(button, saved(button));
        }
      },
    };
  }
  root.WorkHubDrawLaunchers = { install };
})(window);
