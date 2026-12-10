/** The WorkHub shortcuts share one draggable launcher. */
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

  function install({ owner, draw, shortcuts }) {
    const dock = document.createElement('div');
    dock.className = 'db-floating-dock';
    dock.hidden = true;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'db-dock-trigger';
    trigger.title = 'WorkHub shortcuts. Drag to move.';
    trigger.setAttribute('aria-label', 'WorkHub shortcuts');
    trigger.setAttribute('aria-controls', 'workHubShortcutPanel');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>';
    const panel = document.createElement('div');
    panel.id = 'workHubShortcutPanel';
    panel.className = 'db-shortcut-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Quick actions');
    panel.append(draw);
    const buttons = shortcuts.map(item => {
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
      panel.append(button);
      return [button, item];
    });
    dock.append(trigger, panel);
    document.body.append(dock);
    let account = '',
      frame = null,
      refresh = false,
      previousBlockers = '',
      drag = null,
      suppressClick = false,
      pinned = false,
      hoverTimer;
    const observed = new WeakSet();
    const storageKey = name => 'workhub.launcher:' + account + ':' + name;

    function saved() {
      try {
        // Start at the former Draw Board button position if the dock has never been moved.
        for (const name of ['dock', 'draw']) {
          const value = JSON.parse(root.localStorage.getItem(storageKey(name)));
          if (Array.isArray(value) && value.length === 2 && value.every(Number.isFinite))
            return value;
        }
      } catch {}
      return null;
    }
    function position(coords) {
      if (!coords) {
        for (const side of ['left', 'top', 'right', 'bottom']) dock.style.removeProperty(side);
        return;
      }
      dock.style.right = dock.style.bottom = 'auto';
      dock.style.left = coords[0] + 'px';
      dock.style.top = coords[1] + 'px';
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
    function placeDock(bounds, rect, desired, fixed) {
      const point = withinViewport(bounds, rect, desired);
      const next =
        nearestSpace(bounds, rect, point, fixed, 8) ||
        nearestSpace(bounds, rect, point, fixed, 0) ||
        point;
      position(next);
      return next;
    }
    function placeMenu(bounds = viewport(), fixed = blockers()) {
      if (panel.hidden) return;
      panel.style.maxWidth = bounds.right - bounds.left + 'px';
      panel.style.maxHeight = bounds.bottom - bounds.top + 'px';
      const dockRect = dock.getBoundingClientRect();
      const size = { width: panel.offsetWidth, height: panel.offsetHeight };
      const point = withinViewport(bounds, size, [
        dockRect.right - size.width,
        dockRect.top - size.height,
      ]);
      const next =
        nearestSpace(bounds, size, point, [dockRect, ...fixed], 0) ||
        nearestSpace(bounds, size, point, [dockRect], 0) ||
        point;
      panel.style.left = next[0] - dockRect.left + 'px';
      panel.style.top = next[1] - dockRect.top + 'px';
    }
    function showMenu() {
      if (dock.hidden || !panel.hidden) return;
      panel.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      placeMenu();
    }
    function closeMenu(restoreFocus = false) {
      root.clearTimeout(hoverTimer);
      pinned = false;
      if (panel.hidden) return;
      if (restoreFocus) trigger.focus({ preventScroll: true });
      panel.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
    }
    dock.addEventListener('pointerenter', event => {
      root.clearTimeout(hoverTimer);
      if (event.pointerType === 'mouse' && !drag) showMenu();
    });
    dock.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse' && !pinned)
        hoverTimer = root.setTimeout(() => {
          if (!pinned && !panel.contains(document.activeElement)) closeMenu();
        }, 220);
    });
    dock.addEventListener('focusout', event => {
      if (!dock.contains(event.relatedTarget) && !dock.matches(':hover')) closeMenu();
    });
    document.addEventListener('pointerdown', event => {
      if (!panel.hidden && !dock.contains(event.target)) closeMenu();
    });
    dock.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || panel.hidden) return;
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
    });
    trigger.addEventListener('click', event => {
      if (suppressClick && event.detail !== 0) {
        suppressClick = false;
        return;
      }
      if (panel.hidden) {
        pinned = true;
        showMenu();
      } else closeMenu();
    });
    panel.addEventListener(
      'click',
      event => {
        if (event.target.closest('button')) closeMenu(true);
      },
      true
    );

    function savePosition(desired) {
      const point = placeDock(viewport(), dock.getBoundingClientRect(), desired, blockers());
      try {
        root.localStorage.setItem(storageKey('dock'), JSON.stringify(point));
      } catch {}
      placeMenu();
    }
    trigger.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary) return;
      suppressClick = false;
      drag = {
        owner: account,
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        rect: dock.getBoundingClientRect(),
        moved: false,
      };
      trigger.setPointerCapture(event.pointerId);
    });
    trigger.addEventListener('pointermove', event => {
      if (event.pointerId !== drag?.id) return;
      const dx = event.clientX - drag.x,
        dy = event.clientY - drag.y;
      if (drag.moved || Math.hypot(dx, dy) > 7) {
        if (!drag.moved) closeMenu();
        drag.moved = true;
        position(withinViewport(viewport(), drag.rect, [drag.rect.left + dx, drag.rect.top + dy]));
      }
    });
    function finish(event) {
      if (event.pointerId !== drag?.id) return;
      const { moved, owner } = drag;
      drag = null;
      if (moved) {
        suppressClick = true;
        if (!dock.hidden && owner === account) {
          const rect = dock.getBoundingClientRect();
          savePosition([rect.left, rect.top]);
        }
      }
      scheduleFit();
    }
    trigger.addEventListener('pointerup', finish);
    trigger.addEventListener('pointercancel', finish);
    trigger.addEventListener('lostpointercapture', finish);
    trigger.addEventListener('keydown', event => {
      if (!event.altKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key))
        return;
      event.preventDefault();
      const rect = dock.getBoundingClientRect();
      savePosition([
        rect.left + (event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0),
        rect.top + (event.key === 'ArrowUp' ? -16 : event.key === 'ArrowDown' ? 16 : 0),
      ]);
    });
    function fit() {
      frame = null;
      const needsLayout = refresh;
      refresh = false;
      if (drag || dock.hidden || document.documentElement.hasAttribute('data-workhub-startup'))
        return;
      const fixed = blockers();
      const geometry = fixed.map(r => [r.left, r.top, r.right, r.bottom].join(',')).join(';');
      if (!needsLayout && geometry === previousBlockers) return;
      previousBlockers = geometry;
      const coords = saved();
      if (!coords && dock.style.left) position(null);
      const rect = dock.getBoundingClientRect();
      const bounds = viewport();
      placeDock(bounds, rect, coords || [rect.left, rect.top], fixed);
      placeMenu(bounds, fixed);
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
      attributeFilter: ['class', 'data-hub-design', 'data-wd-nav-collapsed'],
    });
    root.addEventListener('resize', scheduleFit);
    root.addEventListener('scroll', scheduleScrollFit, { passive: true });
    root.visualViewport?.addEventListener('resize', scheduleFit);
    root.visualViewport?.addEventListener('scroll', scheduleFit);
    return {
      trigger,
      sync() {
        const next = owner();
        const hidden = !next || document.body.matches('.hub-private,.hub-present');
        if (hidden || next !== account) closeMenu();
        account = next;
        for (const [button, item] of buttons) button.hidden = hidden || !item.allowed();
        dock.hidden = hidden || (draw.hidden && buttons.every(([button]) => button.hidden));
        if (dock.hidden) closeMenu();
        scheduleFit();
      },
    };
  }
  root.WorkHubDrawLaunchers = { install };
})(window);
