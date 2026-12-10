/** Floating shortcuts share drag behavior and keep independent positions per account/device. */
(function (root) {
  'use strict';
  const blockerSelector =
    '#hubHeader,#hubSidebar,#hubTimerBar,#focusPanel,#hubMomoHome,#hubMomoBall,#soundscapeDock';
  const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

  function viewport() {
    const visual = root.visualViewport;
    const left = visual?.offsetLeft || 0;
    const top = visual?.offsetTop || 0;
    const width = visual?.width || document.documentElement.clientWidth || root.innerWidth;
    const height = visual?.height || document.documentElement.clientHeight || root.innerHeight;
    return { left, top, right: left + width, bottom: top + height };
  }

  function withinViewport(bounds, size, [x, y]) {
    return [
      clamp(x, bounds.left, bounds.right - size.width),
      clamp(y, bounds.top, bounds.bottom - size.height),
    ];
  }

  function at(size, [left, top]) {
    return { left, top, right: left + size.width, bottom: top + size.height };
  }

  function nearestSpace(bounds, size, [left, top], obstacles, gap) {
    const fits = ({ left, top, right, bottom }) =>
      obstacles.every(
        other =>
          right + gap <= other.left ||
          other.right + gap <= left ||
          bottom + gap <= other.top ||
          other.bottom + gap <= top
      );
    if (fits(at(size, [left, top]))) return [left, top];

    // A nearest free spot is aligned with the requested point or an obstacle edge.
    const xs = [left],
      ys = [top];
    for (const item of obstacles) {
      xs.push(item.left - size.width - gap, item.right + gap);
      ys.push(item.top - size.height - gap, item.bottom + gap);
    }
    let nearest = null,
      best = Infinity;
    for (const x of xs) {
      for (const y of ys) {
        const point = withinViewport(bounds, size, [x, y]);
        const distance = (point[0] - left) ** 2 + (point[1] - top) ** 2;
        if (distance < best && fits(at(size, point))) {
          nearest = point;
          best = distance;
        }
      }
    }
    return nearest;
  }

  function resolvePosition(bounds, rect, point, neighbors, blockers) {
    const obstacles = [...neighbors, ...blockers];
    return (
      nearestSpace(bounds, rect, point, obstacles, 8) ||
      nearestSpace(bounds, rect, point, obstacles, 0) ||
      nearestSpace(bounds, rect, point, neighbors, 8) ||
      nearestSpace(bounds, rect, point, neighbors, 0) ||
      point
    );
  }

  function launcherRect(button) {
    // A pressed button scales slightly, so measure its fixed layout box.
    const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = button;
    if (!button.hidden && width && height)
      return { left, top, width, height, right: left + width, bottom: top + height };
    return null;
  }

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
    let account = '',
      frame = null,
      refresh = false,
      previousBlockers = '';
    const moving = new Set();
    const observed = new WeakSet();
    function key(button) {
      return 'workhub.launcher:' + account + ':' + (button.dataset.shortcut || 'draw');
    }
    function position(button, coords) {
      if (!coords) {
        if (button.style.left)
          for (const side of ['left', 'top', 'right', 'bottom']) button.style.removeProperty(side);
        return;
      }
      button.style.right = button.style.bottom = 'auto';
      button.style.left = coords[0] + 'px';
      button.style.top = coords[1] + 'px';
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
    function blockers() {
      const rects = [];
      for (const element of document.querySelectorAll(blockerSelector)) {
        if (!observed.has(element)) {
          observed.add(element);
          observer.observe(element, { attributeFilter: ['style', 'hidden'] });
          resizeObserver?.observe(element);
        }
        if (element.hidden) continue;
        const rect = element.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const style = root.getComputedStyle(element);
        if (
          (style.position === 'fixed' || style.position === 'sticky') &&
          style.visibility === 'visible' &&
          style.pointerEvents !== 'none'
        )
          rects.push(rect);
      }
      return rects;
    }
    function placeAndSave(button, rect, desired) {
      const neighbors = buttons
        .filter(([other]) => other !== button)
        .map(([other]) => launcherRect(other))
        .filter(Boolean);
      const bounds = viewport();
      const point = resolvePosition(
        bounds,
        rect,
        withinViewport(bounds, rect, desired),
        neighbors,
        blockers()
      );
      position(button, point);
      try {
        root.localStorage.setItem(key(button), JSON.stringify(point));
      } catch {}
    }
    for (const [button, index] of buttons) {
      button.style.setProperty('--launcher-index', index);
      let drag,
        suppress = false;
      button.addEventListener('pointerdown', event => {
        if (event.button !== 0 || !event.isPrimary) return;
        const rect = launcherRect(button);
        if (!rect) return;
        suppress = false;
        drag = {
          owner: account,
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          rect,
          moved: false,
        };
        moving.add(button);
        button.setPointerCapture(event.pointerId);
      });
      button.addEventListener('pointermove', event => {
        if (event.pointerId !== drag?.id) return;
        const dx = event.clientX - drag.x,
          dy = event.clientY - drag.y;
        if (drag.moved || Math.hypot(dx, dy) > 7) {
          drag.moved = true;
          position(
            button,
            withinViewport(viewport(), drag.rect, [drag.rect.left + dx, drag.rect.top + dy])
          );
        }
      });
      function finish(event) {
        if (event.pointerId !== drag?.id) return;
        const { moved, owner } = drag;
        drag = null;
        moving.delete(button);
        if (!moved) return;
        suppress = true;
        const rect = launcherRect(button);
        if (rect && owner === account) placeAndSave(button, rect, [rect.left, rect.top]);
        else scheduleFit();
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
        const r = launcherRect(button);
        if (!r) return;
        placeAndSave(button, r, [
          r.left + (event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0),
          r.top + (event.key === 'ArrowUp' ? -16 : event.key === 'ArrowDown' ? 16 : 0),
        ]);
      });
    }
    function fit() {
      frame = null;
      const needsLayout = refresh;
      refresh = false;
      if (document.documentElement.hasAttribute('data-workhub-startup')) return;
      const fixed = blockers();
      const geometry = fixed.map(r => [r.left, r.top, r.right, r.bottom].join(',')).join(';');
      if (!needsLayout && geometry === previousBlockers) return;
      previousBlockers = geometry;
      const preferences = buttons
        .filter(([button]) => !button.hidden)
        .map(([button]) => [button, saved(button)]);
      if (!preferences.length) return;
      const bounds = viewport();
      const neighbors = [];
      const pending = [];
      // Restore CSS defaults before measuring, so they follow the active site design.
      for (const [button, coords] of preferences)
        if (!coords && !moving.has(button)) position(button, null);
      for (const [button, coords] of preferences) {
        const rect = launcherRect(button);
        if (!rect) continue;
        if (moving.has(button)) {
          neighbors.push(rect);
          continue;
        }
        const desired = coords || [rect.left, rect.top];
        const point = withinViewport(bounds, rect, desired);
        pending.push({
          button,
          rect,
          coords,
          point,
          fitsViewport: point[0] === desired[0] && point[1] === desired[1],
        });
      }
      // Preserve placements that still fit before filling space for displaced shortcuts.
      pending.sort((a, b) => b.fitsViewport - a.fitsViewport);
      for (const { button, rect, coords, point } of pending) {
        const next = resolvePosition(bounds, rect, point, neighbors, fixed);
        if (coords || next[0] !== rect.left || next[1] !== rect.top) position(button, next);
        neighbors.push(at(rect, next));
      }
    }
    function scheduleScrollFit() {
      if (frame === null) frame = root.requestAnimationFrame(fit);
    }
    function scheduleFit() {
      refresh = true;
      scheduleScrollFit();
    }
    const resizeObserver = root.ResizeObserver ? new root.ResizeObserver(scheduleFit) : null;
    const observer = new root.MutationObserver(records => {
      let changed = false;
      for (const record of records) {
        if (
          record.type === 'attributes' ||
          Array.from(record.addedNodes).some(node => node.matches?.(blockerSelector))
        )
          changed = true;
        for (const node of record.removedNodes) {
          if (!observed.has(node)) continue;
          resizeObserver?.unobserve(node);
          observed.delete(node);
          changed = true;
        }
      }
      if (changed) scheduleFit();
    });
    observer.observe(document.documentElement, { attributeFilter: ['data-workhub-startup'] });
    observer.observe(document.body, {
      childList: true,
      attributeFilter: ['data-hub-design', 'data-wd-nav-collapsed'],
    });
    root.addEventListener('resize', scheduleFit);
    root.addEventListener('scroll', scheduleScrollFit, { passive: true });
    root.visualViewport?.addEventListener('resize', scheduleFit);
    root.visualViewport?.addEventListener('scroll', scheduleFit);
    return {
      sync() {
        account = owner();
        for (const [button, , item] of buttons) {
          if (item)
            button.hidden =
              !account || !item.allowed() || document.body.matches('.hub-private,.hub-present');
        }
        scheduleFit();
      },
    };
  }
  root.WorkHubDrawLaunchers = { install };
})(window);
