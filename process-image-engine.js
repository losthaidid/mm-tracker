(function (root) {
  'use strict';
  const maxSteps = 80;
  const center = box => [box.x + box.w / 2, box.y + box.h / 2];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const at = (x, y, width) => y * width + x;

  function shapeRegions(raster) {
    const { width, height, pixels } = raster;
    const labels = new Int32Array(width * height);
    const queue = new Int32Array(labels.length);
    const shapes = [];
    let label = 0;
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] || pixels[i] < 195) continue;
      labels[i] = ++label;
      queue[0] = i;
      let count = 1;
      let left = width,
        right = 0,
        top = height,
        bottom = 0;
      for (let read = 0; read < count; read++) {
        const j = queue[read],
          x = j % width,
          y = (j / width) | 0;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        for (const next of [x > 0 ? j - 1 : -1, x + 1 < width ? j + 1 : -1, j - width, j + width]) {
          if (next >= 0 && next < labels.length && !labels[next] && pixels[next] >= 195) {
            labels[next] = label;
            queue[count++] = next;
          }
        }
      }
      const w = right - left + 1,
        h = bottom - top + 1;
      if (
        left === 0 ||
        top === 0 ||
        right === width - 1 ||
        bottom === height - 1 ||
        w < 15 ||
        h < 12 ||
        w / h > 10 ||
        h / w > 4 ||
        w > width * 0.72 ||
        h > height * 0.65 ||
        count < Math.max(115, w * h * 0.32) ||
        count > width * height * 0.15
      )
        continue;
      const spans = Array.from({ length: h }, () => [right + 1, left - 1]);
      for (let read = 0; read < count; read++) {
        const j = queue[read],
          x = j % width,
          span = spans[((j / width) | 0) - top];
        span[0] = Math.min(span[0], x);
        span[1] = Math.max(span[1], x);
      }
      const notch = Math.max(12, w * 0.19);
      const abrupt = spans.some(([a, b], index) => {
        if (index < h * 0.18 || index >= h * 0.82) return false;
        const [beforeA, beforeB] = spans[index - 1];
        return Math.abs(a - beforeA) > notch || Math.abs(b - beforeB) > notch;
      });
      if (abrupt) continue;
      const rowWidth = ratio => {
        const [a, b] = spans[Math.floor((h - 1) * ratio)];
        return b - a + 1;
      };
      const middle = rowWidth(0.5);
      const quarter = (rowWidth(0.23) + rowWidth(0.77)) / (2 * Math.max(1, middle));
      const type = quarter < 0.7 && middle > 0.75 * w ? 'decision' : 'task';
      shapes.push({ x: left, y: top, w, h, spans, type });
    }
    return shapes.sort((a, b) => center(a)[1] - center(b)[1] || a.x - b.x);
  }

  function scanLines(raster, boxes = []) {
    const { width, height, pixels } = raster;
    const ink = pixels.map(value => (value < 145 ? 1 : 0));
    for (const box of boxes) {
      for (let row = 0; row < box.h; row++) {
        const [a, b] = box.spans[row];
        if (a <= b) ink.fill(0, at(a, box.y + row, width), at(b + 1, box.y + row, width));
      }
    }
    const minLength = Math.max(8, Math.round(Math.min(width, height) / 95));
    const maxGap = Math.max(2, Math.round(Math.min(width, height) / 320));
    function runs(isHorizontal) {
      const along = isHorizontal ? width : height,
        across = isHorizontal ? height : width;
      const result = [];
      for (let axis = 0; axis < across; axis++) {
        let start = -1,
          last = -1,
          black = 0;
        for (let position = 0; position <= along + maxGap; position++) {
          const dark =
            position < along &&
            ink[isHorizontal ? at(position, axis, width) : at(axis, position, width)];
          if (dark) {
            if (start < 0) start = position;
            last = position;
            black++;
          } else if (start >= 0 && position - last > maxGap) {
            const length = last - start + 1;
            if (length >= minLength && black >= length * 0.74)
              result.push({ axis, start, end: last, thickness: 1 });
            start = last = -1;
            black = 0;
          }
        }
      }
      const merged = [];
      let live = [],
        lastAxis = -1;
      for (const run of result) {
        if (lastAxis !== run.axis) {
          live = live.filter(line => run.axis - line.last <= 2);
          lastAxis = run.axis;
        }
        const prior = live.findLast(
          line =>
            Math.min(run.end, line.end) - Math.max(run.start, line.start) >=
            Math.min(run.end - run.start, line.end - line.start) * 0.68
        );
        if (prior) {
          prior.last = run.axis;
          prior.thickness = prior.last - prior.first + 1;
          prior.axis = Math.round((prior.first + prior.last) / 2);
          prior.start = Math.min(prior.start, run.start);
          prior.end = Math.max(prior.end, run.end);
        } else {
          const next = { ...run, first: run.axis, last: run.axis };
          merged.push(next);
          live.push(next);
        }
      }
      return merged.filter(line => line.thickness <= Math.max(5, minLength * 0.3));
    }
    return { horizontal: runs(true), vertical: runs(false), minLength };
  }

  function horizontalDividers(lines, width) {
    const groups = new Map();
    for (const line of lines) {
      if (line.end - line.start < width * 0.18) continue;
      const axis = [line.axis, line.axis - 1, line.axis + 1].find(y => groups.has(y)) ?? line.axis;
      const group = groups.get(axis) || { axis, start: line.start, end: line.end, length: 0 };
      group.start = Math.min(group.start, line.start);
      group.end = Math.max(group.end, line.end);
      group.length += line.end - line.start;
      groups.set(axis, group);
    }
    return [...groups.values()].filter(
      line => line.length > width * 0.72 && line.end - line.start > width * 0.72
    );
  }

  function frameRegions(raster, shapes, lines) {
    const { width, height } = raster;
    const dividers = horizontalDividers(lines.horizontal, width);
    const lanes = [];
    let title = null;
    const first = shapes[0],
      last = shapes.at(-1);
    if (!first) return { lanes, title };
    const headers = dividers.filter(line => line.axis < first.y);
    if (headers.length > 1) {
      const header = headers.find(
        (line, index) => index > 0 && line.axis - headers[index - 1].axis >= 18
      );
      if (header)
        title = {
          x: Math.max(0, header.start + 7),
          y: Math.max(0, headers[0].axis + 3),
          w: header.end - header.start - 14,
          h: header.axis - headers[0].axis - 5,
        };
    }
    const contentTop = headers.at(-1)?.axis;
    const contentEnd = dividers.find(line => line.axis > last.y + last.h)?.axis ?? height - 1;
    const gutter = lines.vertical.find(
      line =>
        line.axis > width * 0.025 &&
        line.axis < width * 0.25 &&
        shapes.some(box => box.x > line.axis && box.x - line.axis < width * 0.26) &&
        !shapes.some(box => box.x < line.axis - 2 && box.x + box.w > line.axis + 2) &&
        line.start <= (contentTop ?? first.y) + 5 &&
        line.end >= last.y + last.h - 5 &&
        line.end - line.start >= height * 0.42
    );
    if (gutter && contentTop !== undefined) {
      const left = Math.max(0, (headers.at(-1)?.start ?? 0) + 3);
      const boundaries = [
        contentTop,
        ...dividers
          .filter(line => line.axis > contentTop && line.axis < contentEnd)
          .map(line => line.axis),
        contentEnd,
      ];
      for (let i = 1; i < boundaries.length; i++) {
        const top = boundaries[i - 1],
          bottom = boundaries[i];
        if (bottom - top < 24) continue;
        lanes.push({
          x: left,
          y: top + 3,
          w: gutter.axis - left - 4,
          h: bottom - top - 6,
          top,
          bottom,
        });
      }
    }
    return { lanes, title, contentTop, gutter: gutter?.axis, dividers };
  }

  function edgeOf(box, horizontal, axis) {
    if (horizontal) return box.spans[axis - box.y];
    if (axis < box.x || axis >= box.x + box.w) return null;
    const includes = ([a, b]) => a <= axis && axis <= b;
    const first = box.spans.findIndex(includes),
      last = box.spans.findLastIndex(includes);
    return first === -1 ? null : [box.y + first, box.y + last];
  }

  function arrowStrength(raster, segment, position, side) {
    const { width, height, pixels } = raster;
    function dark(distance, offset) {
      const along = position + side * distance,
        across = segment.axis + offset;
      const [x, y] = segment.horizontal ? [along, across] : [across, along];
      return x >= 0 && y >= 0 && x < width && y < height && pixels[at(x, y, width)] < 155;
    }
    let strength = 0;
    for (let d = 2; d <= 7; d++) {
      if (dark(d, -2) && dark(d, 2)) strength += 2;
      else if (dark(d, -1) && dark(d, 1)) strength++;
    }
    return strength;
  }

  function attachment(box, horizontal, axis, anchor, side) {
    return {
      point: horizontal ? [anchor, axis] : [axis, anchor],
      side: horizontal ? (side < 0 ? 'left' : 'right') : side < 0 ? 'top' : 'bottom',
      offset: clamp(
        horizontal
          ? (axis - box.y) / Math.max(1, box.h - 1)
          : (axis - box.x) / Math.max(1, box.w - 1),
        0,
        1
      ),
    };
  }

  function segmentRoute(source, target, links, segments, boxes) {
    const start = source.line,
      end = target.line,
      previous = new Map([[start, null]]),
      queue = [start];
    for (let i = 0; i < queue.length && !previous.has(end); i++) {
      const id = queue[i];
      for (const next of links[id])
        if (!previous.has(next)) {
          previous.set(next, id);
          queue.push(next);
        }
    }
    const sequence = [];
    for (let id = end; id !== null; id = previous.get(id)) sequence.unshift(segments[id]);
    const via = [];
    for (let i = 1; i < sequence.length; i++) {
      const a = sequence[i - 1],
        b = sequence[i];
      if (a.horizontal !== b.horizontal)
        via.push(a.horizontal ? [b.axis, a.axis] : [a.axis, b.axis]);
    }
    const anchor = port =>
      attachment(
        boxes[port.index],
        port.segment.horizontal,
        port.segment.axis,
        port.anchor,
        port.side
      );
    return { start: anchor(source), end: anchor(target), via, orthogonal: true };
  }

  function trace(raster, boxes, lines, frame) {
    const { width, height } = raster;
    const tolerance = clamp(Math.round(Math.min(width, height) / 200), 3, 7);
    const dividers = horizontalDividers(lines.horizontal, width);
    const border = line =>
      boxes.some(box => {
        const lo = line.horizontal ? box.y : box.x;
        const hi = lo + (line.horizontal ? box.h : box.w) - 1;
        const a = line.horizontal ? box.x : box.y;
        const b = a + (line.horizontal ? box.w : box.h) - 1;
        const padding = clamp(Math.round(Math.min(box.w, box.h) * 0.22), 3, 10);
        return (
          Math.min(Math.abs(line.axis - lo), Math.abs(line.axis - hi)) <= padding &&
          line.start >= a - padding &&
          line.end <= b + padding &&
          line.end - line.start > (b - a) * 0.5
        );
      });
    const segments = [
      ...lines.horizontal
        .filter(
          line =>
            !dividers.some(divider => Math.abs(divider.axis - line.axis) <= 2) &&
            (frame.contentTop === undefined || line.axis > frame.contentTop)
        )
        .map(line => ({ ...line, horizontal: true })),
      ...lines.vertical
        .filter(
          line =>
            line.axis > 4 &&
            line.axis < width - 4 &&
            (frame.gutter === undefined || line.axis > frame.gutter)
        )
        .map(line => ({ ...line, horizontal: false })),
    ].filter(line => !border(line));
    if (segments.length > 2000)
      throw Error(
        'This image has too many line fragments. Crop it to the flowchart and try again.'
      );
    const ports = segments.map((segment, line) =>
      boxes.flatMap((box, index) => {
        const edge = edgeOf(box, segment.horizontal, segment.axis);
        if (!edge) return [];
        const [lo, hi] = edge;
        if (Math.abs(segment.end - lo) <= tolerance + 1 && segment.start < lo - tolerance)
          return [
            {
              index,
              strength: arrowStrength(raster, segment, lo - 1, -1),
              segment,
              line,
              anchor: lo,
              side: -1,
            },
          ];
        if (Math.abs(segment.start - hi) <= tolerance + 1 && segment.end > hi + tolerance)
          return [
            {
              index,
              strength: arrowStrength(raster, segment, hi + 1, 1),
              segment,
              line,
              anchor: hi,
              side: 1,
            },
          ];
        return [];
      })
    );
    const joins = (a, b) => {
      if (a.horizontal === b.horizontal)
        return (
          Math.abs(a.axis - b.axis) <= 2 &&
          Math.max(a.start, b.start) - Math.min(a.end, b.end) <= tolerance * 3 + 3 &&
          !boxes.some(box => {
            const edge = edgeOf(box, a.horizontal, a.axis);
            return (
              edge &&
              edge[0] >= Math.min(a.end, b.end) - 2 &&
              edge[1] <= Math.max(a.start, b.start) + 2
            );
          })
        );
      const [h, v] = a.horizontal ? [a, b] : [b, a];
      return (
        v.axis >= h.start - tolerance &&
        v.axis <= h.end + tolerance &&
        h.axis >= v.start - tolerance &&
        h.axis <= v.end + tolerance &&
        (Math.min(Math.abs(h.start - v.axis), Math.abs(h.end - v.axis)) <= tolerance ||
          Math.min(Math.abs(v.start - h.axis), Math.abs(v.end - h.axis)) <= tolerance)
      );
    };
    const links = segments.map(() => []);
    for (let a = 0; a < segments.length; a++)
      for (let b = a + 1; b < segments.length; b++)
        if (joins(segments[a], segments[b])) {
          links[a].push(b);
          links[b].push(a);
        }
    const remaining = new Set(segments.keys()),
      candidates = [];
    function candidate(source, target, uncertain) {
      const route = segmentRoute(source, target, links, segments, boxes);
      candidates.push({
        source: source.index,
        target: target.index,
        port: source,
        route,
        uncertain: uncertain || route.via.length > 8,
      });
    }
    while (remaining.size) {
      const seed = remaining.values().next().value;
      remaining.delete(seed);
      const walk = [seed],
        found = new Map();
      for (let cursor = 0; cursor < walk.length; cursor++) {
        const index = walk[cursor];
        for (const port of ports[index])
          if (!found.has(port.index) || port.strength > found.get(port.index).strength)
            found.set(port.index, port);
        for (const other of links[index]) if (remaining.delete(other)) walk.push(other);
      }
      if (found.size < 2 || found.size > 5) continue;
      const endpoints = [...found.values()].sort((a, b) => b.strength - a.strength);
      const strong = endpoints.filter(port => port.strength >= 3);
      if (strong.length && strong.length < endpoints.length) {
        for (const target of strong)
          for (const source of endpoints) {
            if (source.strength < 3)
              candidate(source, target, found.size > 2 || target.strength < 4);
          }
      } else if (found.size === 2) {
        const [a, b] = endpoints;
        const certain = a.strength >= b.strength + 2;
        const target = certain || a.index > b.index ? a : b;
        const source = target === a ? b : a;
        candidate(source, target, !certain);
      }
    }
    const edges = new Map();
    for (const edge of candidates) {
      const key = `${edge.source}:${edge.target}`;
      if (!edges.has(key) || !edge.uncertain) edges.set(key, edge);
    }
    return rasterConnections(
      raster,
      boxes,
      straightConnections(raster, boxes, [...edges.values()])
    );
  }

  function straightConnections(raster, boxes, edges) {
    const { width, height, pixels } = raster;
    const tolerance = clamp(Math.round(Math.min(width, height) / 200), 3, 7);
    const points = boxes.map(center);
    for (const [source, box] of boxes.entries()) {
      for (const horizontal of [false, true]) {
        const along = horizontal ? 0 : 1,
          across = 1 - along;
        const [target] =
          points
            .map((point, index) => [index, point, point[along] - points[source][along]])
            .filter(
              ([, point, distance]) =>
                distance > 0 && Math.abs(point[across] - points[source][across]) <= tolerance
            )
            .sort((a, b) => a[2] - b[2])[0] || [];
        if (
          target === undefined ||
          edges.some(
            edge =>
              (edge.source === source && edge.target === target) ||
              (edge.source === target && edge.target === source)
          )
        )
          continue;
        const axis = Math.round((points[source][across] + points[target][across]) / 2);
        const a = edgeOf(box, horizontal, axis)?.[1],
          b = edgeOf(boxes[target], horizontal, axis)?.[0];
        if (
          a === undefined ||
          b === undefined ||
          b - a < 7 ||
          b - a > Math.min(width, height) * 0.25
        )
          continue;
        const covered = boxes.some(
          (other, index) =>
            index !== source &&
            index !== target &&
            edgeOf(other, horizontal, axis)?.some(value => value > a && value < b)
        );
        if (covered) continue;
        let seen = 0;
        for (let pos = a + 2; pos < b - 1; pos++) {
          if (
            [-1, 0, 1].some(
              offset =>
                pixels[horizontal ? at(pos, axis + offset, width) : at(axis + offset, pos, width)] <
                155
            )
          )
            seen++;
        }
        const length = b - a - 3;
        const segment = { start: a, end: b, axis, horizontal };
        const fromHead = arrowStrength(raster, segment, a + 1, 1),
          toHead = arrowStrength(raster, segment, b - 1, -1);
        if (seen < length * 0.42 || (Math.max(fromHead, toHead) < 2 && seen < length * 0.73))
          continue;
        const backwards = fromHead > toHead + 1;
        const start = attachment(box, horizontal, axis, a, 1),
          end = attachment(boxes[target], horizontal, axis, b, -1);
        edges.push({
          source: backwards ? target : source,
          target: backwards ? source : target,
          port: { segment, anchor: backwards ? b : a, side: backwards ? -1 : 1 },
          route: {
            start: backwards ? end : start,
            end: backwards ? start : end,
            via: [],
            orthogonal: true,
          },
          uncertain: true,
        });
      }
    }
    return edges;
  }

  function simplify(points, tolerance) {
    const first = points[0],
      last = points.at(-1),
      dx = last[0] - first[0],
      dy = last[1] - first[1],
      length = dx * dx + dy * dy;
    let split = 0,
      furthest = tolerance;
    for (let i = 1; i < points.length - 1; i++) {
      const x = points[i][0] - first[0],
        y = points[i][1] - first[1],
        t = length ? clamp((x * dx + y * dy) / length, 0, 1) : 0,
        distance = Math.hypot(x - t * dx, y - t * dy);
      if (distance > furthest) {
        split = i;
        furthest = distance;
      }
    }
    return split
      ? [
          ...simplify(points.slice(0, split + 1), tolerance).slice(0, -1),
          ...simplify(points.slice(split), tolerance),
        ]
      : [first, last];
  }

  // A connected line with two outline contacts can also follow diagonals or curves.
  // Require a visible arrowhead to distinguish those lines from layout and other markings.
  function rasterConnections(raster, boxes, edges) {
    const { width, height, pixels } = raster;
    const margin = Math.max(2, Math.round(Math.min(width, height) / 550));
    const ink = pixels.map(value => (value < 145 ? 1 : 0));
    const queue = new Int32Array(ink.length);
    const parent = new Int32Array(ink.length);
    const point = id => [id % width, Math.floor(id / width)];
    for (const box of boxes) {
      for (let y = Math.max(0, box.y - margin); y < Math.min(height, box.y + box.h + margin); y++) {
        const spans = box.spans.slice(Math.max(0, y - box.y - margin), y - box.y + margin + 1);
        const a = Math.max(0, Math.min(...spans.map(span => span[0])) - margin),
          b = Math.min(width - 1, Math.max(...spans.map(span => span[1])) + margin);
        if (a <= b) ink.fill(0, at(a, y, width), at(b, y, width) + 1);
      }
    }
    function visit(seed, from, to, findPath = false) {
      queue[0] = seed;
      ink[seed] = to;
      let count = 1;
      for (let i = 0; i < count; i++) {
        const id = queue[i],
          [x, y] = point(id);
        for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++)
          for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
            const next = at(nx, ny, width);
            if (ink[next] !== from) continue;
            ink[next] = to;
            queue[count++] = next;
            if (findPath) parent[next] = id;
          }
      }
      return count;
    }
    const near = margin * 3 + 1;
    function contact(box, count) {
      let best = null;
      let distance = near + 1;
      for (let i = 0; i < count; i++) {
        const id = queue[i],
          [x, y] = point(id);
        if (
          x < box.x - near ||
          x > box.x + box.w + near ||
          y < box.y - near ||
          y > box.y + box.h + near
        )
          continue;
        for (const horizontal of [true, false]) {
          const axis = horizontal ? y : x,
            across = horizontal ? x : y,
            span = edgeOf(box, horizontal, axis);
          if (!span) continue;
          for (let end = 0; end < 2; end++) {
            const gap = Math.abs(span[end] - across);
            if (gap >= distance) continue;
            best = { id, anchor: attachment(box, horizontal, axis, span[end], end ? 1 : -1) };
            distance = gap;
          }
        }
      }
      return best;
    }
    function head(path, first) {
      const [x, y] = first ? path[0] : path.at(-1);
      const [a, b] = first
        ? path[Math.min(9, path.length - 1)]
        : path[Math.max(0, path.length - 10)];
      const length = Math.hypot(a - x, b - y);
      if (!length) return 0;
      const dx = (a - x) / length,
        dy = (b - y) / length;
      const dark = (d, offset) => {
        const nx = Math.round(x + dx * d - dy * offset),
          ny = Math.round(y + dy * d + dx * offset);
        return nx >= 0 && ny >= 0 && nx < width && ny < height && ink[at(nx, ny, width)] >= 2;
      };
      let strength = 0;
      for (let d = 0; d < 7; d++) if (dark(d, 2) && dark(d, -2)) strength++;
      return strength;
    }
    for (let seed = 0; seed < ink.length; seed++) {
      if (ink[seed] !== 1) continue;
      const count = visit(seed, 1, 2);
      if (count < 14 || count > Math.min(6500, ink.length * 0.05)) continue;
      const contacts = boxes.flatMap((box, index) => {
        const end = contact(box, count);
        return end ? [{ ...end, index }] : [];
      });
      if (contacts.length !== 2) continue;
      let [from, to] = contacts;
      if (
        from.id === to.id ||
        edges.some(
          edge =>
            (edge.source === from.index && edge.target === to.index) ||
            (edge.source === to.index && edge.target === from.index)
        )
      )
        continue;
      visit(from.id, 2, 3, true);
      const path = [];
      for (let id = to.id; id !== from.id; id = parent[id]) path.push(point(id));
      path.push(point(from.id));
      path.reverse();
      if (path.length < 12) continue;
      const a = head(path, true),
        b = head(path, false);
      if (Math.abs(a - b) < 2) continue;
      if (a > b) {
        [from, to] = [to, from];
        path.reverse();
      }
      const via = simplify([from.anchor.point, ...path, to.anchor.point], 2.5).slice(1, -1);
      edges.push({
        source: from.index,
        target: to.index,
        route: { start: from.anchor, end: to.anchor, via, orthogonal: false },
        uncertain: true,
      });
    }
    return edges;
  }

  function calloutRegions(raster, boxes, lines, frame) {
    const { width, pixels } = raster;
    const near = clamp(Math.round(width / 175), 2, 10);
    const dark = (x, y) => x >= 0 && pixels[at(x, y, width)] < 150;
    return lines.vertical.flatMap(line => {
      const h = line.end - line.start;
      if (line.axis <= (frame.gutter || 3) || h < near * 4 || h > near * 16) return [];
      // The short horizontal caps distinguish a side annotation bracket from a route.
      const cap = y => [-1, 0, 1].some(dy => dark(line.axis - near, y + dy));
      if (!cap(line.start) || !cap(line.end)) return [];
      const y = (line.start + line.end) / 2;
      const close = boxes
        .map((box, index) => ({ box, index }))
        .filter(
          ({ box }) =>
            box.type !== 'decision' &&
            box.x > line.axis + near &&
            box.x < line.axis + near * 14 &&
            y >= box.y - h * 1.6 &&
            y <= box.y + box.h + h * 1.6
        );
      close.sort(
        (a, b) =>
          Math.hypot(a.box.x - line.axis, center(a.box)[1] - y) -
          Math.hypot(b.box.x - line.axis, center(b.box)[1] - y)
      );
      if (!close.length) return [];
      const x = Math.max(frame.gutter || 0, line.axis - Math.max(90, close[0].box.w * 1.5));
      return [{ index: close[0].index, x, y: line.start + 1, w: line.axis - x - near, h: h - 1 }];
    });
  }

  function labelRegion(edge, target, width) {
    if (!edge.port) return null;
    const { segment, side, anchor } = edge.port;
    const unit = Math.max(1, width / 716);
    const nearby = Math.abs((side > 0 ? segment.end : segment.start) - anchor);
    const span = Math.min(380, nearby + 20 * unit);
    const opposite = anchor + side * span;
    const a = Math.min(anchor, opposite) + 4 * unit,
      b = Math.max(anchor, opposite) - 4 * unit;
    if (b - a < 9 * unit) return null;
    const margin = 12 * unit;
    const box = segment.horizontal
      ? { x: a, y: segment.axis - margin, w: b - a, h: 2 * margin }
      : { x: segment.axis - margin, y: a, w: 2 * margin, h: b - a };
    // End the scan before the next shape when it sits directly along the captured line.
    if (segment.horizontal && target.y <= segment.axis && segment.axis <= target.y + target.h) {
      if (side > 0) box.w = Math.min(box.w, target.x - box.x - 2);
      else if (box.x < target.x + target.w + 2) {
        const trim = target.x + target.w + 2 - box.x;
        box.x += trim;
        box.w -= trim;
      }
    }
    if (!segment.horizontal && target.x <= segment.axis && segment.axis <= target.x + target.w) {
      if (side > 0) box.h = Math.min(box.h, target.y - box.y - 2);
      else if (box.y < target.y + target.h + 2) {
        const trim = target.y + target.h + 2 - box.y;
        box.y += trim;
        box.h -= trim;
      }
    }
    return box.w >= 8 && box.h >= 8 ? { ...box, line: segment } : null;
  }

  function inspect(raster) {
    const regions = shapeRegions(raster);
    const lines = scanLines(raster, regions);
    const frame = frameRegions(raster, regions, lines);
    const inContent = regions.filter(
      box =>
        (frame.gutter === undefined || box.x >= frame.gutter) &&
        (frame.contentTop === undefined || box.y > frame.contentTop) &&
        !frame.dividers?.some(
          line =>
            box.w > raster.width * 0.05 &&
            Math.min(Math.abs(box.y - line.axis), Math.abs(box.y + box.h - line.axis)) <= 2
        )
    );
    const contains = (box, other) =>
      other !== box &&
      other.x >= box.x &&
      other.y >= box.y &&
      other.x + other.w <= box.x + box.w &&
      other.y + other.h <= box.y + box.h &&
      other.w * other.h < box.w * box.h * 0.42;
    const boxes = inContent.filter(box => !inContent.some(parent => contains(parent, box)));
    for (const box of boxes) {
      const nested = inContent.filter(child => contains(box, child));
      if (!nested.length) continue;
      box.type = 'group';
      box.nested = nested;
    }
    if (boxes.length > maxSteps)
      throw Error('This image has more than 80 shapes. Split it into smaller flows.');
    return {
      boxes,
      frame,
      edges: trace(raster, boxes, lines, frame),
      callouts: calloutRegions(raster, boxes, lines, frame),
    };
  }

  // Common SAP step wording provides a conservative spelling suggestion for degraded diagram text.
  const workflowLabels = [
    'Post Goods Receipt for Production',
    'Post Goods Receipt',
    'GR Correct?',
    'GI Correct?',
    'TP Correct?',
    'Post Cancellation of GR',
    'Post Cancellation of GI',
    'Post Cancellation of TP',
    'Post Cancellation of Stock Transfer',
    'Stock Transfer to Another Storage Location',
    'Stock Transfer Correct?',
    'Transfer Material to Material',
    'Create PO Return',
    'Approve PO',
    'Delete PO',
    'Print PO',
    'Receive PO Document',
    'Amend or Delete?',
    'Stock Cannot Be Used After Checking or Inspection',
    'Invoice Has Been Created?',
    'Invoice Created?',
    'Create Return Delivery',
    'Cancel Return Delivery',
    'Return Correct?',
    'Goods Issue Return to Vendor',
    'Arrange Goods to Be Sent Back to Supplier or Vendor',
    'Fill in Request Form to Issue Stock',
    'Check Stock Availability',
    'Stock Available?',
    'Project Stock?',
    'Type of Goods Issue?',
    'Write-Off / Cost Center?',
    'Fill in Request Form to Write Off',
    'Post Goods Issue to Reservation',
    'Cancel Goods Issue to Reservation',
    'Post Goods Issue to Cost Center',
    'Post Goods Issue Cancellation to Cost Center',
    'Post Goods Issue for Write-Off',
    'Post Goods Issue Cancellation for Write-Off',
    'Post Goods Issue to Asset',
    'Asset Master Data Maintenance',
    'Procurement Process',
    'Procurement for Non-Trade Stock Material',
    'Procurement for Local or Import Trade Stock Process',
    'Procurement for Local or Import Non-Trade Stock Process',
    'Procurement for Local Project Non-Trade Stock Process',
    'Procurement for Asset',
    'Procurement for Local or Import Trade Direct Charge Out',
  ];
  const simplified = value => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  function editDistance(a, b) {
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let row = 1; row <= a.length; row++) {
      const next = [row];
      for (let col = 1; col <= b.length; col++)
        next.push(
          Math.min(
            next[col - 1] + 1,
            previous[col] + 1,
            previous[col - 1] + Number(a[row - 1] !== b[col - 1])
          )
        );
      previous = next;
    }
    return previous[b.length];
  }
  function clarifyTitle(value, type) {
    const spaced = value
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]{2})([A-Z][a-z])/g, '$1 $2');
    let key = simplified(spaced).replace(/^3(?=[a-z]{2})/, 's');
    if (type === 'decision' && /[17]$/.test(key)) key = key.slice(0, -1);
    if (key.length < 7 || key.length > 80 || /\d/.test(key)) return spaced;
    const matches = workflowLabels
      .filter(label => (type === 'decision') === label.endsWith('?'))
      .map(label => ({ label, distance: editDistance(key, simplified(label)) }))
      .sort((a, b) => a.distance - b.distance);
    const [first, second] = matches;
    if (
      first.distance === 0 ||
      (first.distance < second.distance &&
        first.distance <=
          Math.floor(
            key.length >= 12
              ? Math.max(key.length, simplified(first.label).length) * 0.33
              : key.length * 0.25
          ))
    )
      return first.label;
    return spaced.replace(/\bCollec\s*teggs\b/gi, 'Collect eggs');
  }
  const laneLabels = [
    'Farm Operation',
    'Hatchery',
    'Procurement Department',
    'Vendor',
    'Warehouse / Requestor',
    'Approver',
    'Account',
    'Accounting',
    'Finance',
    'Production',
    'Quality Control',
    'Inventory',
    'Project Team',
  ];
  function clarifyLane(value = '') {
    const key = simplified(value);
    if (!key) return '';
    const [first, second] = laneLabels
      .map(label => ({ label, distance: editDistance(key, simplified(label)) }))
      .sort((a, b) => a.distance - b.distance);
    return first.distance < second.distance &&
      first.distance <= Math.max(1, Math.floor(key.length * 0.2))
      ? first.label
      : value;
  }
  function groupNote(text) {
    const line = text.replace(/\s+/g, ' ').trim();
    const reference = /\s*([([{]\s*F\s*[\d.]+\s*[)\]}])$/i.exec(line);
    const title = clarifyTitle(reference ? line.slice(0, reference.index) : line, 'group');
    return reference ? title + ' ' + reference[1] : title;
  }

  function readStep(box, result, id, owner, notes) {
    const cleaned = result.text
      .trim()
      .split(/\n+/)
      .map(line => line.trim())
      .filter(Boolean);
    let reference = '',
      codeContinues = false,
      corrected = false;
    const transactionCodes = [],
      titleParts = [],
      stepNotes = [...notes];
    for (let [index, line] of cleaned.entries()) {
      const ref =
        index === 0 &&
        /^[^\p{L}\p{N}]*([Ff£]?[. ]?\s*[0-9ILSO]{1,4}(?:\s*\.\s*[0-9ILSO]{1,5}){1,5})(?=$|\s|\p{L})\s*/u.exec(
          line
        );
      const code =
        /\b(?:[tfi]\s*[-–]?[\s.]*c[oa][df][eo]|c[oa]d[eo]|cafe|tiede|transaction\s+code)\s*[:;.\-–]*\s*(.*)$/i.exec(
          line
        );
      if (/^SAP$/i.test(line)) continue;
      if (ref && !reference) {
        reference = ref[1];
        if (line.slice(ref[0].length)) titleParts.push(line.slice(ref[0].length));
      } else if (code || (codeContinues && /^[A-Z0-9/ -]+$/.test(line))) {
        const raw = code ? code[1] : line;
        if (code?.index) titleParts.push(line.slice(0, code.index).trim());
        transactionCodes.push(...(raw.toUpperCase().match(/[A-Z][A-Z0-9]{2,14}/g) || []));
        codeContinues = !raw || /[/-]\s*$/.test(raw);
      } else if (
        /\b(?:mov(?:em|ern)ent\s*type|m[vw]t?\s*[:.]?\s*\d{3}|s\s*loc|storage location)\b/i.test(
          line
        )
      ) {
        stepNotes.push(
          line.replace(
            /^\(?(?:mov(?:em|ern)ent\s*type|m[vw]t?)\s*[:.]?\s*(\d{3})\)?\s*$/i,
            'Movement type $1'
          )
        );
        codeContinues = false;
      } else {
        titleParts.push(line);
        codeContinues = false;
      }
    }
    const recognizedCode = result.footer
      ?.toUpperCase()
      .match(/\b(?:M[I1L]{0,2}G[O0]|MB[0-9S][0-9]|ME\d{2}[A-Z]?)\b/g);
    if (recognizedCode?.length) transactionCodes.push(...recognizedCode);
    const tcode = [
      ...new Set(
        transactionCodes.map(token => {
          if (token === 'MBS2') {
            corrected = true;
            return 'MB52';
          }
          if (/^ME[0-9IL]{2}[A-Z]$/.test(token) && /[IL]/.test(token.slice(2, 4))) {
            corrected = true;
            return token.slice(0, 2) + token.slice(2, 4).replace(/[IL]/g, '1') + token.slice(4);
          }
          if (!/^M[I1L]{0,2}G[O0]$/.test(token) || token === 'MIGO') return token;
          corrected = true;
          return 'MIGO';
        })
      ),
    ]
      .join(' / ')
      .slice(0, 80);
    const rawTitle = titleParts.join(' ').replace(/\s+/g, ' ').slice(0, 200);
    let title = result.precise ? clarifyTitle(rawTitle, box.type) : rawTitle;
    if (box.w / box.h > 1.7 && box.h < 31 && /^(?:£nd|nd)$/i.test(title)) {
      title = 'End';
      corrected = true;
    }
    return {
      id,
      box,
      title: title || 'Step ' + id,
      owner: clarifyLane(owner),
      recognizedText: result.text.slice(0, 1400),
      tcode,
      type: /^(?:end|finish|stop|complete)[.!]?$/i.test(title)
        ? 'result'
        : box.type === 'task' && /\b(?:document|po form)\b/i.test(title)
          ? 'document'
          : box.type,
      notes: [reference && 'Reference ' + reference, ...stepNotes]
        .filter(Boolean)
        .join('\n')
        .slice(0, 1200),
      checks: [
        (!title || result.confidence < (result.precise ? 88 : 75)) &&
          'Check the text against the image.',
        result.precise &&
          simplified(rawTitle) !== simplified(title) &&
          'Verify the corrected step wording.',
        (corrected || (tcode && (result.confidence < 92 || result.footer))) &&
          'Verify the detected label or transaction code.',
        stepNotes.some(note => /mov(?:e|ement)|mvt|s\s*loc|storage location/i.test(note)) &&
          'Verify the movement type and storage-location notes.',
      ].filter(Boolean),
    };
  }

  function draftFromReadings(layout, readings) {
    const steps = layout.boxes.map((box, index) => {
      const lane = layout.frame.lanes.findIndex(
        row => center(box)[1] >= row.top && center(box)[1] < row.bottom
      );
      return readStep(
        box,
        readings.steps[index],
        String(index + 1),
        readings.lanes[lane],
        readings.notes[index] || []
      );
    });
    let edges = layout.edges.map((item, index) => ({
      id: String(index + 1),
      from: steps[item.source].id,
      to: steps[item.target].id,
      label: readings.labels[index] || '',
      route: item.route,
      routeUncertain: Boolean(item.uncertain),
      uncertain: item.uncertain,
    }));
    const connectors = new Map();
    const folded = new Set();
    for (const step of steps) {
      if (
        step.box.w > 35 ||
        step.box.h > 35 ||
        Math.abs(step.box.w / step.box.h - 1) > 0.35 ||
        !/^[A-Z]\d?$/.test(step.title)
      )
        continue;
      const pair = connectors.get(step.title) || [];
      pair.push(step.id);
      connectors.set(step.title, pair);
    }
    for (const pair of connectors.values()) {
      if (pair.length !== 2) continue;
      const enters = edges.filter(edge => pair.includes(edge.to));
      const exits = edges.filter(edge => pair.includes(edge.from));
      if (
        enters.length !== 1 ||
        exits.length !== 1 ||
        enters[0].to === exits[0].from ||
        enters[0].from === exits[0].to
      )
        continue;
      const [path] = enters;
      edges = edges.filter(edge => edge !== exits[0]);
      path.to = exits[0].to;
      path.uncertain ||= exits[0].uncertain;
      if (path.route && exits[0].route) {
        const end = exits[0].route;
        path.route = {
          start: path.route.start,
          end: end.end,
          via: [...path.route.via, path.route.end.point, end.start.point, ...end.via],
          orthogonal: false,
        };
        path.routeUncertain = true;
        path.uncertain = true;
      } else delete path.route;
      pair.forEach(id => folded.add(id));
    }
    const visible = steps.filter(step => !folded.has(step.id));
    function reverse(edge) {
      [edge.from, edge.to] = [edge.to, edge.from];
      if (edge.route) {
        const { start, end, via } = edge.route;
        edge.route = { ...edge.route, start: end, end: start, via: [...via].reverse() };
      }
    }
    for (const edge of edges) {
      const source = visible.find(row => row.id === edge.from);
      const target = visible.find(row => row.id === edge.to);
      if (edge.uncertain && target?.type === 'decision' && /cancel|revers/i.test(source?.title)) {
        reverse(edge);
        continue;
      }
      if (
        edge.uncertain &&
        source?.type !== 'decision' &&
        /cancel|revers/i.test(target?.title) &&
        !/cancel|revers/i.test(source?.title) &&
        edges.some(next => next.from === source?.id && next.to !== target?.id)
      )
        reverse(edge);
    }
    edges = edges.filter(
      (edge, index, all) =>
        !all.some(
          (other, otherIndex) =>
            other !== edge &&
            other.from === edge.from &&
            other.to === edge.to &&
            ((!other.uncertain && edge.uncertain) ||
              (other.uncertain === edge.uncertain && otherIndex < index))
        )
    );
    for (const step of visible) {
      if (step.type !== 'decision') continue;
      const outgoing = edges.filter(edge => edge.from === step.id);
      const alternatives = /(?:^|\s)([A-Za-z]+)\s+or\s+([A-Za-z]+)\s*\??$/i
        .exec(step.title)
        ?.slice(1);
      if (outgoing.length === 2 && alternatives) {
        const label = outgoing.find(edge =>
          alternatives.some(choice => choice.toLowerCase() === edge.label.toLowerCase())
        );
        const other = outgoing.find(edge => !edge.label);
        if (label && other) {
          other.label = alternatives.find(
            choice => choice.toLowerCase() !== label.label.toLowerCase()
          );
          other.uncertain = true;
        }
      }
      const preceding = edges.filter(edge => edge.to === step.id).map(edge => edge.from);
      const cancel =
        outgoing.find(edge =>
          /cancel|revers|reject|undo/i.test(steps.find(x => x.id === edge.to)?.title)
        ) ||
        outgoing.find(edge =>
          edges.some(returnPath => returnPath.from === edge.to && preceding.includes(returnPath.to))
        );
      if (
        outgoing.length === 2 &&
        (cancel || outgoing.some(edge => /^(yes|no)$/i.test(edge.label)))
      ) {
        const no =
          outgoing.find(edge => /^no$/i.test(edge.label)) ||
          cancel ||
          outgoing.find(edge => !edge.label);
        for (const edge of outgoing)
          if (!edge.label) {
            edge.label = edge === no ? 'No' : 'Yes';
            edge.uncertain = true;
          }
      }
      const labels = new Set();
      outgoing.forEach((edge, index) => {
        if (!edge.label || labels.has(edge.label.toLowerCase())) {
          let suffix = index + 1;
          while (labels.has('path ' + suffix)) suffix++;
          edge.label = 'Path ' + suffix;
          edge.uncertain = true;
        }
        labels.add(edge.label.toLowerCase());
      });
    }
    for (const step of visible) {
      if (
        step.box.w / step.box.h < 2.2 ||
        step.box.h >= 27 ||
        step.title.length > 7 ||
        /^(start|end|finish|stop)$/i.test(step.title)
      )
        continue;
      const incoming = edges.some(edge => edge.to === step.id);
      const outgoing = edges.some(edge => edge.from === step.id);
      if (incoming === outgoing) continue;
      step.title = outgoing ? 'Start' : 'End';
      if (!outgoing) step.type = 'result';
      step.checks.push('Verify the suggested start or end label.');
    }
    const start =
      visible.find(step => /^start\b/i.test(step.title)) ||
      visible.find(step => !edges.some(edge => edge.to === step.id)) ||
      visible[0];
    return {
      name: readings.name || 'Imported flowchart',
      steps: visible,
      edges,
      start: start?.id || '',
    };
  }

  function review(model) {
    const reach = new Set([model.start]);
    const queue = [model.start];
    for (let i = 0; i < queue.length; i++) {
      for (const edge of model.edges)
        if (edge.from === queue[i] && edge.to && !reach.has(edge.to)) {
          reach.add(edge.to);
          queue.push(edge.to);
        }
    }
    return model.steps.flatMap(step => {
      const items = [...step.checks];
      const outgoing = model.edges.filter(edge => edge.from === step.id && edge.to);
      if (!reach.has(step.id)) items.push('Unreachable from the selected start.');
      if (!outgoing.length && step.type !== 'result') items.push('No outgoing arrow detected.');
      if (step.type === 'decision' && outgoing.length < 2)
        items.push('Check for a missing decision branch.');
      if (outgoing.some(edge => edge.uncertain || edge.routeUncertain))
        items.push('Verify the highlighted arrows or branch labels.');
      return items.length ? [{ id: step.id, items }] : [];
    });
  }

  function imageLayout(model, steps) {
    const detected = model.steps.filter(row => row.box);
    if (!detected.length) return null;
    const centers = detected.map(row => center(row.box));
    const via = model.edges.flatMap(edge => edge.route?.via || []);
    const sizes = axis => detected.map(row => row.box[axis]).sort((a, b) => a - b);
    const widths = sizes('w'),
      heights = sizes('h');
    const scale = [
      250 / widths[Math.floor(widths.length / 2)],
      150 / heights[Math.floor(heights.length / 2)],
    ];
    for (let i = 0; i < centers.length; i++)
      for (let j = i + 1; j < centers.length; j++) {
        const dx = Math.abs(centers[i][0] - centers[j][0]),
          dy = Math.abs(centers[i][1] - centers[j][1]);
        if (dx * scale[0] >= 232 || dy * scale[1] >= 122 || (!dx && !dy)) continue;
        if (
          dx / (detected[i].box.w + detected[j].box.w) >=
          dy / (detected[i].box.h + detected[j].box.h)
        )
          scale[0] = Math.max(scale[0], 232 / dx);
        else scale[1] = Math.max(scale[1], 122 / dy);
      }
    const min = [0, 1].map(axis =>
      Math.min(...detected.map(row => row.box[axis ? 'y' : 'x']), ...via.map(point => point[axis]))
    );
    for (const axis of [0, 1]) {
      const span = Math.max(...centers.map(point => point[axis])) - min[axis];
      const outerSpan = Math.max(min[axis], ...via.map(point => point[axis])) - min[axis];
      if (span) scale[axis] = Math.min(scale[axis], 3930 / span);
      if (outerSpan) scale[axis] = Math.min(scale[axis], 7820 / outerSpan);
    }
    const project = ([x, y]) => ({
      x: 160 + (x - min[0]) * scale[0],
      y: 105 + (y - min[1]) * scale[1],
    });
    const placed = [];
    const extra = [];
    model.steps.forEach((row, i) => {
      const step = steps[i];
      if (!row.box) {
        extra.push(step);
        return;
      }
      const { x, y } = project(center(row.box));
      step.x = Math.round(x - 105);
      step.y = Math.round(y - 50);
      placed.push(step);
    });
    let slot = 0;
    for (const step of extra) {
      do {
        step.x = 50 + (slot % 16) * 250;
        step.y = 55 + Math.floor(slot / 16) * 145;
        slot++;
      } while (
        placed.some(other => Math.abs(other.x - step.x) < 232 && Math.abs(other.y - step.y) < 122)
      );
      placed.push(step);
    }
    return project;
  }

  function routedConnector(edge, from, to, project) {
    const { start, end, via, orthogonal } = edge.route;
    const anchors = [start, end].map(({ side, offset }) => ({ side, offset }));
    const points = via.map(project);
    const art = root.WorkHubProcessCanvasArt;
    if (art && orthogonal && points.length) {
      for (const [anchor, step, point] of [
        [anchors[0], from, points[0]],
        [anchors[1], to, points.at(-1)],
      ]) {
        const snapped = art.anchor(step, anchor);
        if (anchor.side === 'left' || anchor.side === 'right') point.y = snapped.y;
        else point.x = snapped.x;
      }
    }
    const bends =
      points.length <= 8
        ? points
        : Array.from({ length: 8 }, (_, i) => points[Math.round((i * (points.length - 1)) / 7)]);
    return {
      from: from.id,
      to: to.id,
      style: 'straight',
      start: anchors[0],
      end: anchors[1],
      via: bends.map(({ x, y }) => ({ x: clamp(x, 0, 8000), y: clamp(y, 0, 8000) })),
    };
  }

  function build(model, engine, { uid, at }) {
    if (
      !model.name.trim() ||
      !model.steps.length ||
      !model.steps.some(step => step.id === model.start)
    )
      throw Error('Enter a process name, keep at least one step and choose the starting step.');
    const p = engine.normalize(engine.seed(uid(), at, true));
    const ids = new Map(model.steps.map(step => [step.id, uid()]));
    const base = p.steps[0];
    p.name = model.name.trim();
    p.notes = '';
    p.startId = ids.get(model.start);
    p.scenarios = [
      { id: uid(), name: 'Imported flow', notes: '', initial: {}, choices: {}, routes: {} },
    ];
    p.steps = model.steps.map(row => {
      const title = row.title.trim();
      if (!title) throw Error('Enter a title for step ' + row.id + '.');
      const routes = model.edges.filter(edge => edge.from === row.id);
      if (
        routes.some(edge => !ids.has(edge.to) || edge.to === row.id) ||
        new Set(routes.map(edge => edge.to)).size !== routes.length
      )
        throw Error('Choose distinct destination steps for ' + title + '.');
      routes.sort((a, b) => Number(/^yes$/i.test(b.label)) - Number(/^yes$/i.test(a.label)));
      const outputs = routes.map(edge => ids.get(edge.to));
      if (outputs.length > 6) throw Error('Keep up to six outgoing links per step.');
      const step = {
        ...base,
        id: ids.get(row.id),
        title,
        type: row.type,
        owner: row.owner.trim(),
        tcode: row.tcode.trim(),
        instruction: row.notes.trim(),
        next: outputs[0] || '',
        alternatives: outputs.slice(1),
      };
      if (row.type === 'decision' && routes.length >= 2) {
        const labels = routes.map(edge => edge.label.trim());
        if (
          labels.some(label => !label) ||
          new Set(labels.map(label => label.toLowerCase())).size !== labels.length
        )
          throw Error('Give every branch of ' + title + ' a different label.');
        step.decision = {
          question: title,
          answers: labels.map((label, i) => ({ label, next: outputs[i] })),
          defaultNext: outputs[0],
        };
      }
      return step;
    });
    const project = imageLayout(model, p.steps);
    if (!project) return engine.layout(p);
    const steps = new Map(p.steps.map(step => [step.id, step]));
    p.connectors = model.edges
      .filter(edge => edge.route && ids.has(edge.from) && ids.has(edge.to))
      .map(edge =>
        routedConnector(edge, steps.get(ids.get(edge.from)), steps.get(ids.get(edge.to)), project)
      );
    return p;
  }

  root.WorkHubProcessImageEngine = {
    maxSteps,
    center,
    groupNote,
    inspect,
    labelRegion,
    draftFromReadings,
    review,
    build,
  };
})(typeof window === 'undefined' ? globalThis : window);
