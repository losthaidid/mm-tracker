(function (root) {
  'use strict';
  const width = 1000;
  const height = 625;
  const home = Object.freeze({ x: 0, y: 0, zoom: 1 });
  const limit = 1200;
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const color = /^#[0-9a-f]{6}$/i;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const round = n => Math.round(n * 10) / 10;
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const number = n => Number.isFinite(n) && Math.abs(n) <= 1000000;
  const point = p => Array.isArray(p) && p.length === 2 && p.every(number);
  const path = p => Array.isArray(p) && p.length > 0 && p.length <= limit && p.every(point);
  function bounds(points) {
    let x = Infinity,
      y = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const [a, b] of points) {
      x = Math.min(x, a);
      y = Math.min(y, b);
      right = Math.max(right, a);
      bottom = Math.max(bottom, b);
    }
    return { x, y, w: right - x, h: bottom - y };
  }
  function camera(value) {
    if (!value || !number(value.x) || !number(value.y) || !number(value.zoom)) return null;
    return {
      x: clamp(value.x, -100000, 100000),
      y: clamp(value.y, -100000, 100000),
      zoom: clamp(value.zoom, 0.25, 8),
    };
  }
  function local(screenX, screenY, rect) {
    return [
      ((screenX - rect.left) * width) / rect.width,
      ((screenY - rect.top) * height) / rect.height,
    ];
  }
  function world(p, view) {
    return [round(view.x + p[0] / view.zoom), round(view.y + p[1] / view.zoom)];
  }
  function navigate(view, from, to, factor = 1) {
    const zoom = clamp(view.zoom * factor, 0.25, 8);
    return camera({
      x: view.x + from[0] / view.zoom - to[0] / zoom,
      y: view.y + from[1] / view.zoom - to[1] / zoom,
      zoom,
    });
  }
  function toSegment(p, a, b) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
  }
  function simplify(points, epsilon) {
    if (points.length < 3) return points.slice();
    const keep = new Set([0, points.length - 1]);
    const pending = [[0, points.length - 1]];
    while (pending.length) {
      const [first, last] = pending.pop();
      let best = epsilon,
        position = first;
      for (let i = first + 1; i < last; i++) {
        const delta = toSegment(points[i], points[first], points[last]);
        if (delta > best) {
          best = delta;
          position = i;
        }
      }
      if (position !== first) {
        keep.add(position);
        pending.push([first, position], [position, last]);
      }
    }
    return points.filter((_, i) => keep.has(i));
  }
  function cleanShape(points, style) {
    const fallback = { kind: 'stroke', points, ...style };
    const { x, y, w, h } = bounds(points);
    const diagonal = Math.hypot(w, h);
    if (points.length < 3 || diagonal < style.size * 5) return fallback;
    const end = points.at(-1);
    if (distance(points[0], end) >= diagonal * 0.24) {
      const turns = simplify(points, diagonal * 0.045);
      if (turns.length === 2) return { kind: 'line', points: [points[0], end], ...style };
      if (turns.length === 5) {
        const [start, tip, left, returned, right] = turns;
        const length = distance(start, tip);
        const ux = (tip[0] - start[0]) / length;
        const uy = (tip[1] - start[1]) / length;
        const side = p => (p[0] - tip[0]) * uy - (p[1] - tip[1]) * ux;
        const behind = p => (tip[0] - p[0]) * ux + (tip[1] - p[1]) * uy;
        if (
          length > diagonal * 0.65 &&
          distance(tip, returned) < length * 0.15 &&
          side(left) * side(right) < 0 &&
          [left, right].every(p => behind(p) > 0 && distance(tip, p) < length * 0.55)
        ) {
          const wing = Math.min(length * 0.25, (distance(tip, left) + distance(tip, right)) * 0.4);
          const endpoints = [-1, 1].map(sign => [
            round(tip[0] - wing * ux + sign * wing * 0.62 * uy),
            round(tip[1] - wing * uy - sign * wing * 0.62 * ux),
          ]);
          return {
            kind: 'ink',
            paths: [
              [start, tip],
              [endpoints[0], tip, endpoints[1]],
            ],
            ...style,
          };
        }
      }
      return fallback;
    }
    if (Math.min(w, h) < diagonal * 0.12) return fallback;
    const corners = simplify([...points.slice(0, -1), points[0]], diagonal * 0.055).slice(0, -1);
    if (corners.length > 3) {
      for (let i = corners.length - 1; corners.length > 3 && i >= 0; i--) {
        const a = corners[(i - 1 + corners.length) % corners.length];
        const b = corners[(i + 1) % corners.length];
        if (toSegment(corners[i], a, b) < diagonal * 0.045) corners.splice(i, 1);
      }
    }
    if (corners.length === 3) return { kind: 'polygon', points: corners, ...style };
    if (corners.length === 4) {
      // Snap axis-aligned boxes exactly. Regularize tilted four-corner sketches as parallelograms.
      const axis = corners.every(
        ([a, b]) =>
          Math.min(Math.abs(a - x), Math.abs(a - x - w)) < w * 0.22 &&
          Math.min(Math.abs(b - y), Math.abs(b - y - h)) < h * 0.22
      );
      if (axis)
        return {
          kind: 'polygon',
          points: [
            [x, y],
            [x + w, y],
            [x + w, y + h],
            [x, y + h],
          ],
          ...style,
        };
      const center = [
        (corners[0][0] + corners[1][0] + corners[2][0] + corners[3][0]) / 4,
        (corners[0][1] + corners[1][1] + corners[2][1] + corners[3][1]) / 4,
      ];
      const a = corners[0].map((n, i) => (n - corners[2][i]) / 2);
      const b = corners[1].map((n, i) => (n - corners[3][i]) / 2);
      return {
        kind: 'polygon',
        points: [a, b, a.map(n => -n), b.map(n => -n)].map(p =>
          p.map((n, i) => round(n + center[i]))
        ),
        ...style,
      };
    }
    const cx = x + w / 2,
      cy = y + h / 2;
    const deviation =
      points.reduce(
        (sum, [a, b]) => sum + Math.abs(Math.hypot((a - cx) / (w / 2), (b - cy) / (h / 2)) - 1),
        0
      ) / points.length;
    if (deviation > 0.18) return fallback;
    const circle = Math.min(w, h) / Math.max(w, h) >= 0.78;
    const radius = (w + h) / 4;
    return {
      kind: 'ellipse',
      cx,
      cy,
      rx: circle ? radius : w / 2,
      ry: circle ? radius : h / 2,
      ...style,
    };
  }
  function valid(item) {
    if (!item || !color.test(item.color) || !number(item.size) || item.size <= 0 || item.size > 80)
      return false;
    if (['stroke', 'line', 'polygon'].includes(item.kind)) return path(item.points);
    if (item.kind === 'ink')
      return (
        Array.isArray(item.paths) &&
        item.paths.length > 0 &&
        item.paths.length <= 90 &&
        item.paths.every(path) &&
        item.paths.reduce((total, p) => total + p.length, 0) <= 2800
      );
    if (item.kind === 'ellipse')
      return [item.cx, item.cy, item.rx, item.ry].every(number) && item.rx > 0 && item.ry > 0;
    if (item.kind === 'text')
      return (
        typeof item.text === 'string' &&
        item.text.length <= 600 &&
        item.text.trim() &&
        [item.x, item.y, item.w, item.h].every(number) &&
        item.w > 0 &&
        item.h > 0
      );
    return false;
  }
  function paint(ctx, item) {
    ctx.fillStyle = ctx.strokeStyle = item.color;
    ctx.lineWidth = item.size;
    ctx.lineCap = ctx.lineJoin = 'round';
    if (item.kind === 'text') {
      const lines = item.text.split('\n');
      const size = Math.max(5, item.h / lines.length);
      ctx.font = '600 ' + size + 'px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      for (const [i, line] of lines.entries())
        ctx.fillText(line, item.x, item.y + (i + 0.5) * size, item.w);
      return;
    }
    if (item.kind === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(item.cx, item.cy, item.rx, item.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }
    for (const points of item.paths || [item.points]) {
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      if (points.length === 1) ctx.lineTo(points[0][0] + 0.01, points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
      if (item.kind === 'polygon') ctx.closePath();
      ctx.stroke();
    }
  }
  root.WorkHubDrawEngine = {
    width,
    height,
    home,
    limit,
    uuid,
    point,
    valid,
    camera,
    local,
    world,
    navigate,
    bounds,
    simplify,
    cleanShape,
    paint,
    round,
  };
})(typeof window === 'undefined' ? globalThis : window);
