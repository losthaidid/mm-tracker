/* Local recognition for separated printed Latin letters, digits and common punctuation. */
(function (root) {
  'use strict';
  const E = root.WorkHubDrawEngine;
  // Each pair is a point on a ten-by-ten grid. A slash starts a new pen stroke.
  const glyphs = {
    A: '09 47 50 57 99/26 76',
    B: '09 00 60 92 65 05/65 97 79 09',
    C: '91 70 30 03 06 39 79 98',
    D: '09 00 60 93 96 69 09',
    E: '90 00 09 99/04 74',
    F: '90 00 09/04 74',
    G: '91 60 30 03 06 39 79 96 95 55',
    H: '00 09/90 99/04 94',
    I: '00 90/50 59/09 99',
    J: '90 96 79 39 06',
    K: '00 09/90 04 99',
    L: '00 09 99',
    M: '09 00 55 90 99',
    N: '09 00 99 90',
    O: '50 80 93 96 79 29 06 03 20 50',
    P: '09 00 70 92 74 04',
    Q: '50 80 93 96 79 29 06 03 20 50/56 99',
    R: '09 00 70 92 74 04/54 99',
    S: '91 60 30 02 24 74 97 79 29 08',
    T: '00 90/50 59',
    U: '00 06 29 79 96 90',
    V: '00 59 90',
    W: '00 29 54 79 90',
    X: '00 99/90 09',
    Y: '00 54 90/54 59',
    Z: '00 90 09 99',
    a: '95 72 32 05 07 29 69 97 93 99',
    b: '00 09/05 32 72 95 97 79 39 07',
    c: '94 72 32 05 07 29 69 97',
    d: '95 72 32 05 07 29 69 97/90 99',
    e: '06 96 94 72 32 05 07 29 69 98',
    f: '91 70 40 23 29/04 94',
    g: '95 72 32 05 07 28 68 96/93 98 69 39 18',
    h: '00 09/04 32 72 94 99',
    i: '50 51/54 59',
    j: '80 81/84 97 69 39 17',
    k: '00 09/82 05 89',
    l: '50 58 69',
    m: '09 02/04 22 42 54 59/54 72 82 94 99',
    n: '09 02/04 32 72 94 99',
    o: '52 72 95 97 79 29 07 05 32 52',
    p: '09 02/04 32 72 93 95 77 37 05',
    q: '94 72 32 05 06 28 68 96/92 99',
    r: '09 02/05 42 72 93',
    s: '93 62 32 03 25 75 97 79 29 08',
    t: '40 47 69 89/04 94',
    u: '02 07 29 69 97 92 99',
    v: '02 59 92',
    w: '02 29 54 79 92',
    x: '02 99/92 09',
    y: '02 07 29 69 97 92 98 79 39',
    z: '02 92 09 99',
    0: '50 80 93 96 79 29 06 03 20 50',
    1: '14 50 59/19 89',
    2: '01 20 70 92 74 09 99',
    3: '01 30 70 92 74 44 74 97 79 29 08',
    4: '70 06 96/70 79',
    5: '90 00 04 64 96 97 79 29 08',
    6: '91 60 30 04 07 29 79 97 94 64 24 05',
    7: '00 90 39',
    8: '50 80 92 74 27 08 29 79 98 77 24 02 20 50',
    9: '95 72 32 03 06 29 69 96 92 70 30 03',
    '!': '50 56/59',
    '?': '01 20 70 92 74 55 56/59',
    '.': '59',
    ',': '57 48 39',
    '-': '15 85',
    '+': '15 85/52 58',
  };
  const median = values => {
    const sorted = values.slice().sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] || 1;
  };
  function footprint(paths) {
    const b = E.bounds(paths.flat());
    const step = Math.max(b.w, b.h, 1) / 15;
    const points = new Map();
    function add(p) {
      const x = Math.round(((p[0] - b.x) / Math.max(b.w, step)) * 15);
      const y = Math.round(((p[1] - b.y) / Math.max(b.h, step)) * 15);
      points.set(x * 16 + y, [x / 15, y / 15]);
    }
    for (const path of paths) {
      add(path[0]);
      for (let index = 1; index < path.length; index++) {
        const a = path[index - 1],
          b = path[index];
        const steps = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / step));
        for (let i = 1; i <= steps; i++)
          add([a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps]);
      }
    }
    return {
      points: [...points.values()],
      ratio: Math.min(8, Math.max(0.08, b.w / Math.max(b.h, 1e-3))),
    };
  }
  const templates = Object.entries({ ...glyphs }).map(([char, sequence]) => [
    char,
    footprint(
      sequence.split('/').map(stroke => stroke.split(' ').map(pair => [+pair[0], +pair[1]]))
    ),
  ]);
  function difference(points, target) {
    let sum = 0;
    for (const [x, y] of points) {
      let least = 2;
      for (const [u, v] of target) least = Math.min(least, (x - u) ** 2 + (y - v) ** 2);
      sum += least;
    }
    return sum / points.length;
  }
  function character(paths, scale, one) {
    const b = E.bounds(paths.flat());
    if (b.h < scale * 0.13 && b.w < scale * 0.16 && !one) return '.';
    const actual = footprint(paths);
    let best = Infinity,
      guess = '';
    for (const [char, template] of templates) {
      const lower = /^[a-z]$/.test(char);
      const bias = lower && one ? 0.003 : lower && b.h < scale * 0.78 ? -0.003 : 0;
      const score =
        difference(actual.points, template.points) +
        difference(template.points, actual.points) +
        Math.min(3, Math.abs(Math.log(actual.ratio / template.ratio))) * 0.025 +
        bias;
      if (score < best) {
        best = score;
        guess = char;
      }
    }
    return best < 0.21 ? guess : '?';
  }
  function recognize(paths) {
    if (!paths.length) return '';
    const segments = paths.map(points => ({ points, ...E.bounds(points) }));
    const scale = median(segments.filter(s => s.h > 2).map(s => s.h));
    const lines = [];
    // Establish lines from tall strokes before assigning short marks and crossbars.
    segments.sort((a, b) => b.h - a.h || a.y - b.y);
    for (const stroke of segments) {
      let line = lines.find(
        row => stroke.y <= row.bottom + scale * 0.2 && stroke.y + stroke.h >= row.top - scale * 0.2
      );
      if (!line) {
        line = { strokes: [], top: stroke.y, bottom: stroke.y + stroke.h };
        lines.push(line);
      }
      line.top = Math.min(line.top, stroke.y);
      line.bottom = Math.max(line.bottom, stroke.y + stroke.h);
      line.strokes.push(stroke);
    }
    return lines
      .sort((a, b) => a.top - b.top)
      .map(line => {
        const groups = [];
        for (const stroke of line.strokes.sort((a, b) => a.x - b.x)) {
          const group = groups.at(-1);
          if (group && stroke.x <= group.end + scale * 0.025) {
            group.paths.push(stroke.points);
            group.end = Math.max(group.end, stroke.x + stroke.w);
          } else groups.push({ start: stroke.x, end: stroke.x + stroke.w, paths: [stroke.points] });
        }
        return groups
          .map((group, i) => {
            const space = i && group.start - groups[i - 1].end >= scale * 0.44 ? ' ' : '';
            return space + character(group.paths, scale, groups.length === 1);
          })
          .join('');
      })
      .join('\n');
  }
  root.WorkHubDrawHandwriting = { recognize };
})(typeof window === 'undefined' ? globalThis : window);
