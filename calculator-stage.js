/** Render one scene from the values already evaluated by the calculator. */
(function (root) {
  'use strict';

  const themes = {
    sweets: { label: 'Sweets', item: 'sweets', group: 'trays' },
    books: { label: 'Books', item: 'books', group: 'shelves' },
    boxes: { label: 'Boxes', item: 'boxes', group: 'pallets' },
    planets: { label: 'Planets', item: 'planets', group: 'orbits' },
    tiles: { label: 'Tiles', item: 'tiles', group: 'boards' },
  };
  const names = {
    '+': 'Put them together',
    '-': 'Take some away',
    '*': 'Make equal groups',
    '/': 'Share it out',
    '^': 'Raise to a power',
    pow: 'Raise to a power',
    sqrt: 'Find the square root',
    cbrt: 'Find the cube root',
    percent: 'Turn a percent into a fraction',
    sign: 'Change the sign',
    balance: 'Solve the equation',
    convert: 'Switch units',
    value: 'Read the result',
    if: 'Choose a branch',
    mod: 'Find the remainder',
    '=': 'Compare values',
    '==': 'Compare values',
    '!=': 'Compare values',
    '>': 'Compare values',
    '<': 'Compare values',
    '>=': 'Compare values',
    '<=': 'Compare values',
  };
  const escape = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const repeat = (size, draw) => Array.from({ length: size }, (_, index) => draw(index)).join('');
  const whole = value => Number.isInteger(value) && value >= 0;
  const toy = (i, tone = i % 4, removed = false) =>
    '<i class="calc-toy' +
    (removed ? ' calc-toy-removed' : '') +
    '" data-tone="' +
    tone +
    '" style="--i:' +
    i +
    '"></i>';

  function groups(kind, a, b, groupCount, moveCount) {
    if (kind === '+') {
      const split = a + moveCount;
      return (
        '<div class="calc-group calc-mix calc-adding">' +
        repeat(a + b, i => toy(i, i < split ? 0 : 1)) +
        '</div>'
      );
    }
    if (kind === '-') {
      return (
        '<div class="calc-group calc-mix">' +
        repeat(a, i => toy(i, i < a - b ? 0 : 2, i >= a - b)) +
        '</div>'
      );
    }
    const count = kind === '*' ? b : Math.floor(a / b);
    const remainder = kind === '/' ? a % b : 0;
    return (
      '<div class="calc-groups">' +
      repeat(
        groupCount,
        i =>
          '<div class="calc-group" style="--g:' +
          i +
          '"><div class="calc-pieces">' +
          repeat(count, j => toy(j, i % 4)) +
          (remainder ? '<i class="calc-share" style="--part:' + remainder / b + '"></i>' : '') +
          '</div><small>' +
          escape(kind === '*' ? (i + 1) * b : Number((a / b).toPrecision(10))) +
          '</small></div>'
      ) +
      '</div>'
    );
  }

  function bar(ratio, out, total, segments = 10) {
    return (
      '<div class="calc-bar-scene"><div class="calc-fill-bar" style="--part:' +
      ratio +
      ';--segments:' +
      segments +
      '"><i></i></div><div class="calc-bar-labels"><span>' +
      escape(out) +
      '</span><span>' +
      escape(total) +
      '</span></div></div>'
    );
  }

  function numberLine(kind, a, b, out) {
    const end = ['+', '-', 'sign'].includes(kind) ? out : b;
    const lo = Math.min(0, a, end),
      hi = Math.max(0, a, end);
    if (!Number.isFinite(hi - lo) || lo === hi) return '';
    const place = n => 8 + ((n - lo) / (hi - lo)) * 84;
    return (
      '<div class="calc-numberline" style="--from:' +
      place(a) +
      '%;--to:' +
      place(end) +
      '%;--start:' +
      Math.min(place(a), place(end)) +
      '%;--length:' +
      Math.abs(place(end) - place(a)) +
      '%"><i></i><b></b><b></b><span>' +
      escape(String(a)) +
      '</span><span>' +
      escape(String(end)) +
      '</span></div>'
    );
  }

  function cards(step, limit = 8) {
    const { inputs, output, labels, kind, passed } = step;
    const values =
      kind === 'if' ? [passed ? 'True branch' : 'False branch'] : inputs.slice(0, limit);
    const incoming = values
      .map(
        (input, i) =>
          '<span class="calc-value-chip" style="--i:' +
          i +
          '">' +
          (labels?.[i] ? '<small>' + escape(labels[i]) + '</small>' : '') +
          escape(input.text ?? input) +
          '</span>'
      )
      .join('');
    return (
      '<div class="calc-value-scene">' +
      incoming +
      (inputs.length > limit
        ? '<span class="calc-value-chip">+' + (inputs.length - limit) + ' more</span>'
        : '') +
      (incoming ? '<b class="calc-value-arrow">→</b>' : '') +
      '<span class="calc-value-chip calc-value-out">' +
      escape(output.text) +
      '</span></div>'
    );
  }

  function render(step, fallbackTheme, motion, mix) {
    const { kind, inputs, output, operation } = step;
    const theme = themes[step.theme] ? step.theme : fallbackTheme;
    const { item, group } = themes[theme];
    const [a, b] = inputs.map(input => input.value);
    const v = output.value;
    const scalar = output.scalar && inputs.every(input => input.scalar);
    const countable = scalar && whole(a) && whole(b);
    const drawMix = countable && kind === '+' && v <= 48;
    let caption = '',
      artwork = '';
    if (drawMix || (countable && kind === '-' && a >= b && a <= 48)) {
      artwork = groups(kind, a, b, 1, mix);
      caption =
        kind === '+'
          ? mix
            ? a + mix + ' + ' + (b - mix) + ' still makes ' + output.text + '.'
            : 'Two sets of ' + item + ' join to make ' + output.text + '.'
          : 'Take away ' + inputs[1].text + ' and ' + output.text + ' remain.';
    } else if (countable && kind === '*' && a > 0 && a <= 8 && b <= 12 && v <= 48) {
      artwork = groups(kind, a, b, a, 0);
      caption = a + ' ' + group + ' with ' + b + ' in each make ' + output.text + '.';
    } else if (countable && kind === '/' && a >= b && a <= 48 && b > 0 && b <= 8 && a / b <= 12) {
      artwork = groups(kind, a, b, b, 0);
      caption =
        a +
        ' shared among ' +
        b +
        ' ' +
        group +
        ' gives ' +
        output.text +
        ' each.' +
        (a % b ? ' Each partly filled piece shows ' + (a % b) + '/' + b + ' of one.' : '');
    } else if (scalar && kind === 'percent' && v >= 0 && v <= 1) {
      artwork = bar(v, inputs[0].text + '%', '100%', 10);
      caption = inputs[0].text + ' out of every 100 is ' + output.text + '.';
    } else if (countable && kind === '/' && b > 0 && a < b) {
      artwork = bar(v, a + ' parts', b + ' parts', b <= 20 ? b : 1);
      caption = 'Fill ' + a + ' of ' + b + ' equal parts to get ' + output.text + '.';
    } else if (scalar && kind === '*' && a > 0 && b > 0 && (a < 1 || b < 1)) {
      const part = Math.min(a, b);
      artwork = bar(part, output.text, Math.max(a, b));
      caption =
        (a < b ? inputs[0].text : inputs[1].text) +
        ' of ' +
        (a < b ? inputs[1].text : inputs[0].text) +
        ' is ' +
        output.text +
        '.';
    } else if (
      scalar &&
      (kind === 'sqrt' || (['^', 'pow'].includes(kind) && b === 2)) &&
      whole(kind === 'sqrt' ? v : a) &&
      (kind === 'sqrt' ? v : a) > 0 &&
      (kind === 'sqrt' ? v : a) <= 8
    ) {
      const side = kind === 'sqrt' ? v : a;
      artwork =
        '<div class="calc-square" style="--side:' +
        side +
        '">' +
        repeat(side * side, i => toy(i, Math.floor(i / side) % 4)) +
        '</div>';
      caption = side + ' rows of ' + side + ' form a square with ' + side * side + ' ' + item + '.';
    } else if (
      scalar &&
      (kind === 'cbrt' || (['^', 'pow'].includes(kind) && b === 3)) &&
      whole(kind === 'cbrt' ? v : a) &&
      (kind === 'cbrt' ? v : a) > 0 &&
      (kind === 'cbrt' ? v : a) <= 4
    ) {
      const side = kind === 'cbrt' ? v : a;
      artwork =
        '<div class="calc-groups">' +
        repeat(
          side,
          layer =>
            '<div class="calc-group" style="--g:' +
            layer +
            '"><div class="calc-square" style="--side:' +
            side +
            '">' +
            repeat(side * side, i => toy(i, layer)) +
            '</div></div>'
        ) +
        '</div>';
      caption =
        side +
        ' square layers with ' +
        side * side +
        ' in each make ' +
        side ** 3 +
        ' ' +
        item +
        '.';
    } else if (kind === 'convert') {
      artwork =
        '<div class="calc-ruler">' +
        repeat(13, i => '<i style="--i:' + i + '"></i>') +
        '</div>' +
        cards(step);
      caption = 'The same quantity is measured in a different unit.';
    } else if (kind === 'balance') {
      artwork =
        '<div class="calc-scale"><span>' +
        escape(inputs[0].text) +
        ' × ' +
        escape(step.unknown) +
        '</span><b>=</b><span>' +
        escape(inputs[1].text) +
        '</span></div>';
      caption =
        'Divide both sides by ' +
        inputs[0].text +
        ' to get ' +
        step.unknown +
        ' = ' +
        output.text +
        '.';
    } else if (scalar && ['+', '-', 'sign', '=', '==', '!=', '>', '<', '>=', '<='].includes(kind)) {
      artwork = numberLine(kind, a, b, v);
      caption = ['+', '-', 'sign'].includes(kind)
        ? 'Move from ' + inputs[0].text + ' to ' + output.text + ' on the number line.'
        : 'Compare ' + inputs[0].text + ' and ' + inputs[1].text + ' by their position.';
    }
    if (!artwork) {
      artwork = cards(step);
      caption = step.omitted
        ? 'More steps were evaluated. This is the final result.'
        : kind === 'operation'
          ? 'These inputs went into ' + operation + '.'
          : kind === 'if'
            ? 'The condition was ' + (step.passed ? 'true' : 'false') + ', so that branch was used.'
            : '';
    }
    const symbols = { '*': '×', '/': '÷', '-': '−', '^': '^' };
    const expression =
      symbols[kind] || ['+', '=', '==', '!=', '>', '<', '>=', '<='].includes(kind)
        ? inputs.map(input => input.text).join(' ' + (symbols[kind] || kind) + ' ')
        : kind === 'percent'
          ? inputs[0].text + '%'
          : kind === 'sqrt'
            ? '√(' + inputs[0].text + ')'
            : kind === 'cbrt'
              ? '∛(' + inputs[0].text + ')'
              : kind === 'pow'
                ? inputs[0].text + ' ^ ' + inputs[1].text
                : '';
    return (
      '<div class="calc-scene" data-theme="' +
      theme +
      '" data-play="' +
      (motion ? 'yes' : 'no') +
      '"><div class="calc-scene-title"><span>' +
      escape(names[kind] || (kind === 'operation' ? operation : kind)) +
      '</span>' +
      (expression ? '<code>' + escape(expression) + '</code>' : '') +
      '</div><div class="calc-artwork">' +
      artwork +
      '</div><div class="calc-scene-answer"><strong>' +
      escape(output.text) +
      '</strong>' +
      (caption ? '<p>' + escape(caption) + '</p>' : '') +
      '</div></div>'
    );
  }

  root.WorkHubCalculatorStage = Object.freeze({ render, themes, escape });
})(window);
