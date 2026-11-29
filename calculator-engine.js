/** Evaluate a calculator worksheet without executing JavaScript. */
(function (root) {
  'use strict';
  const maxSize = 12000;
  const maxLines = 120;
  const maxTrace = 64;
  const maxOperations = 30;
  const conversionPattern = /^(.*?)\s+to\s+([A-Za-z][\w\s*/^²³-]*)$/s;
  const operationThemes = ['sweets', 'books', 'boxes', 'planets', 'tiles'];
  const mathName = /^[A-Za-z_][A-Za-z_0-9]{0,29}$/;

  const scalar = [0, 0, 0, 0];
  const units = Object.fromEntries(
    [
      [
        [1, 0, 0, 0],
        { m: 1, cm: 0.01, mm: 0.001, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 },
      ],
      [[0, 1, 0, 0], { s: 1, sec: 1, min: 60, h: 3600, hr: 3600, day: 86400, week: 604800 }],
      [[0, 0, 1, 0], { kg: 1, g: 0.001, lb: 0.45359237, oz: 0.028349523125 }],
      [[0, 0, 0, 1], { RM: 1 }],
      [[2, 0, 0, 0], { ha: 10000 }],
      [[3, 0, 0, 0], { L: 0.001, mL: 0.000001 }],
      [[1, -1, 0, 0], { kph: 1000 / 3600, mph: 1609.344 / 3600 }],
      [scalar, { deg: Math.PI / 180, rad: 1 }],
    ].flatMap(([dimensions, group]) =>
      Object.entries(group).map(([key, factor]) => [key, { factor, dimensions }])
    )
  );
  const constants = new Map([
    ['pi', Math.PI],
    ['e', Math.E],
  ]);
  const binding = {
    '=': 5,
    '==': 5,
    '!=': 5,
    '<': 6,
    '<=': 6,
    '>': 6,
    '>=': 6,
    '+': 10,
    '-': 10,
    '*': 20,
    '/': 20,
    '^': 30,
    '%': 40,
  };
  const isUnit = name => Object.hasOwn(units, name);
  const checkNumber = value => {
    if (!Number.isFinite(value))
      throw Error('This calculation is outside the supported number range.');
    return value;
  };
  function quantity(value, dimensions = scalar, unit = '') {
    return { value: checkNumber(value), dimensions, unit };
  }
  const same = (a, b) => a.dimensions.every((power, index) => power === b.dimensions[index]);
  function compatible(a, b) {
    if (!same(a, b)) throw Error('These values have different units.');
  }
  function number(q) {
    if (q.dimensions.some(Boolean)) throw Error('This operation needs a number without units.');
    return q.value;
  }
  function normalise(input) {
    return (
      input
        .replace(/[−–]/g, '-')
        .replace(/[×·]/g, '*')
        .replace(/÷/g, '/')
        .replace(/%\s*of\b/gi, '% *')
        .replace(/π/g, 'pi')
        .replace(/²/g, '^2')
        .replace(/³/g, '^3')
        .replace(/\bRM(?=[\d.])/g, 'RM ')
        // A lowercase m in an hours-and-minutes expression denotes minutes.
        .replace(
          /\b(\d+(?:\.\d+)?)\s*h\s*(\d+(?:\.\d+)?)\s*(?:min|m)\b(?:\s*(\d+(?:\.\d+)?)\s*s\b)?/g,
          (_, h, m, s) => '(' + h + ' h + ' + m + ' min' + (s ? ' + ' + s + ' s' : '') + ')'
        )
        .replace(/\b(\d+(?:\.\d+)?)\s*min\s*(\d+(?:\.\d+)?)\s*s\b/g, '($1 min + $2 s)')
    );
  }

  function parse(input) {
    const source = normalise(input);
    const token =
      /\s+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z_][A-Za-z_0-9]*|<=|>=|==|!=|[√+*/%^(),=<>-]/gy;
    const tokens = [];
    let position = 0;
    while (position < source.length) {
      const match = token.exec(source);
      if (!match) throw Error('Unexpected character “' + source[position] + '”.');
      position = token.lastIndex;
      if (!/^\s/.test(match[0])) tokens.push(match[0]);
      if (tokens.length > 240) throw Error('Split this formula across more lines.');
    }
    let cursor = 0;
    const peek = () => tokens[cursor];
    function requireToken(expected) {
      if (tokens[cursor++] !== expected) throw Error('Expected “' + expected + '”.');
    }
    function value() {
      const t = tokens[cursor++];
      if (t === '√') return { type: 'call', value: 'sqrt', args: [expression(31)] };
      if (t === '-' || t === '+') return { type: 'sign', t, right: expression(29) };
      if (t === '(') {
        const inner = expression();
        requireToken(')');
        return inner;
      }
      if (t && /^[\d.]/.test(t)) return { type: 'number', value: Number(t) };
      if (t && /^[A-Za-z_]/.test(t)) {
        if (peek() !== '(' || isUnit(t)) return { type: 'name', value: t };
        cursor++;
        const args = [];
        if (peek() !== ')') {
          do {
            args.push(expression());
            if (peek() !== ',') break;
            cursor++;
          } while (true);
        }
        requireToken(')');
        return { type: 'call', value: t, args };
      }
      throw Error('Enter a number, a variable, or a formula.');
    }
    function expression(minimum = 0) {
      let left = value();
      while (peek() !== undefined) {
        const next = peek();
        const implicit =
          next === '(' ||
          isUnit(next) ||
          (left.type === 'name' && left.value === 'RM' && /^[\d.]/.test(next));
        const power = implicit ? 25 : Object.hasOwn(binding, next) ? binding[next] : undefined;
        if (power === undefined || power < minimum) break;
        if (!implicit) cursor++;
        if (next === '%') left = { type: 'percent', right: left };
        else {
          const op = implicit ? '*' : next;
          const right = expression(power + (op === '^' ? 0 : 1));
          left = { type: 'binary', op, left, right };
        }
      }
      return left;
    }
    const parsed = expression();
    if (cursor !== tokens.length)
      throw Error('Unexpected “' + peek() + '”. Use * to multiply variables.');
    return parsed;
  }

  function power(q, exponent) {
    if (q.dimensions.some(Boolean) && q.dimensions.some(n => !Number.isInteger(n * exponent)))
      throw Error('This power would produce fractional units.');
    return quantity(
      q.value ** exponent,
      q.dimensions.map(n => n * exponent)
    );
  }
  function operate(op, left, right) {
    if (op === '^') return power(left, number(right));
    if (op === '*' || op === '/') {
      if (op === '/' && !right.value) throw Error('Cannot divide by zero.');
      const multiply = op === '*';
      return quantity(
        multiply ? left.value * right.value : left.value / right.value,
        left.dimensions.map((n, i) => n + (multiply ? right.dimensions[i] : -right.dimensions[i])),
        multiply && !left.dimensions.some(Boolean)
          ? right.unit
          : !right.dimensions.some(Boolean)
            ? left.unit
            : ''
      );
    }
    compatible(left, right);
    if (op === '+' || op === '-')
      return quantity(
        left.value + (op === '+' ? right.value : -right.value),
        left.dimensions,
        left.unit || right.unit
      );
    const comparisons = {
      '=': (a, b) => a === b,
      '==': (a, b) => a === b,
      '!=': (a, b) => a !== b,
      '<': (a, b) => a < b,
      '<=': (a, b) => a <= b,
      '>': (a, b) => a > b,
      '>=': (a, b) => a >= b,
    };
    return quantity(Number(comparisons[op](left.value, right.value)));
  }

  function degree(node, unknown) {
    if (node.type === 'name') return Number(node.value === unknown);
    if (node.type === 'number') return 0;
    if (node.type === 'sign' || node.type === 'percent') return degree(node.right, unknown);
    if (node.type === 'call') return node.args.some(arg => degree(arg, unknown)) ? Infinity : 0;
    const left = degree(node.left, unknown),
      right = degree(node.right, unknown);
    if (!left && !right) return 0;
    if (node.op === '+' || node.op === '-') return Math.max(left, right);
    if (node.op === '*') return left + right;
    if (node.op === '/' && !right) return left;
    return Infinity;
  }
  function solve(args, names, context) {
    let [left, right, unknown] = args;
    if (!unknown && left?.type === 'binary' && ['=', '=='].includes(left.op)) {
      unknown = right;
      right = left.right;
      left = left.left;
    }
    if (
      !left ||
      !right ||
      unknown?.type !== 'name' ||
      isUnit(unknown.value) ||
      constants.has(unknown.value) ||
      args.length > 3
    )
      throw Error('Use solve(expression = target, x) for a linear equation.');
    const key = unknown.value;
    const order = Math.max(degree(left, key), degree(right, key));
    if (order !== 1)
      throw Error('Enter a linear equation with one unknown, such as solve(2*x + 1 = 9, x).');
    const silent = { ...context, trace: null };
    const values = [0, 1].map(value => {
      const withUnknown = new Map(names).set(key, quantity(value));
      return operate('-', evaluate(left, withUnknown, silent), evaluate(right, withUnknown, silent))
        .value;
    });
    const slope = values[1] - values[0];
    if (slope === 0) throw Error('This equation has no single solution.');
    return record(
      context,
      'balance',
      [quantity(slope), quantity(-values[0])],
      quantity(-values[0] / slope),
      {
        unknown: key,
      }
    );
  }
  const simpleFunctions = new Map(
    Object.entries({
      sin: Math.sin,
      cos: Math.cos,
      tan: Math.tan,
      asin: Math.asin,
      acos: Math.acos,
      atan: Math.atan,
      ln: Math.log,
      log: Math.log10,
      exp: Math.exp,
    })
  );
  const builtIns = new Set([
    ...simpleFunctions.keys(),
    'solve',
    'if',
    'sqrt',
    'cbrt',
    'pow',
    'min',
    'max',
    'sum',
    'avg',
    'round',
    'floor',
    'ceil',
    'abs',
    'mod',
  ]);
  const functionArity = new Map([
    ['solve', [2, 3]],
    ['if', [3, 3]],
    ['pow', [2, 2]],
    ['mod', [2, 2]],
    ['round', [1, 2]],
    ...['min', 'max', 'sum', 'avg'].map(name => [name, [1, 80]]),
  ]);
  const reserved = name =>
    isUnit(name) || constants.has(name) || builtIns.has(name) || name === 'ans';
  function compileOperations(definitions) {
    if (!Array.isArray(definitions) || definitions.length > maxOperations)
      throw Error('Keep up to ' + maxOperations + ' saved operations.');
    const operations = new Map();
    for (const definition of definitions) {
      const { name, parameters, formula, theme } = definition || {};
      if (
        typeof name !== 'string' ||
        !mathName.test(name) ||
        reserved(name) ||
        operations.has(name)
      )
        throw Error('Use a unique operation name, such as partyBags.');
      if (
        !Array.isArray(parameters) ||
        !parameters.length ||
        parameters.length > 8 ||
        parameters.some(
          parameter =>
            typeof parameter?.name !== 'string' ||
            !mathName.test(parameter.name) ||
            reserved(parameter.name) ||
            typeof parameter.label !== 'string' ||
            parameter.label.length > 40
        ) ||
        new Set(parameters.map(parameter => parameter.name)).size !== parameters.length
      )
        throw Error('Use one to eight different input names, such as bags or sweetsPerBag.');
      if (
        typeof formula !== 'string' ||
        !formula.trim() ||
        formula.length > 1000 ||
        !operationThemes.includes(theme)
      )
        throw Error('Enter a formula and choose a set of objects.');
      const conversion = conversionPattern.exec(formula);
      const target = conversion?.[2];
      if (target) conversionUnit(target);
      operations.set(name, {
        ...definition,
        tree: parse(conversion?.[1] ?? formula),
        target,
        calls: new Set(),
      });
    }
    function inspect(node, definition, names) {
      if (node.type === 'number') return;
      if (node.type === 'name') {
        if (!names.has(node.value) && !constants.has(node.value) && !isUnit(node.value))
          throw Error('Add “' + node.value + '” as an input to ' + definition.name + '.');
        return;
      }
      if (node.type === 'call') {
        const called = operations.get(node.value);
        if (!called && !builtIns.has(node.value))
          throw Error('Unknown function “' + node.value + '”.');
        if (called) definition.calls.add(node.value);
        const [min, max] = called
          ? [called.parameters.length, called.parameters.length]
          : functionArity.get(node.value) || [1, 1];
        checkArguments(node.value, node.args.length, min, max);
        if (node.value === 'solve') {
          const unknown = node.args.at(-1);
          if (unknown.type !== 'name' || reserved(unknown.value))
            throw Error('Choose a variable for the linear equation in ' + definition.name + '.');
          names = new Set(names).add(unknown.value);
        }
        for (const arg of node.args) inspect(arg, definition, names);
      } else {
        if (node.left) inspect(node.left, definition, names);
        inspect(node.right, definition, names);
      }
    }
    for (const definition of operations.values())
      inspect(
        definition.tree,
        definition,
        new Set(definition.parameters.map(parameter => parameter.name))
      );
    const checked = new Set(),
      visiting = new Set();
    function check(name) {
      if (checked.has(name)) return;
      if (visiting.has(name))
        throw Error('Custom operations must finish without calling themselves.');
      visiting.add(name);
      for (const call of operations.get(name).calls) check(call);
      visiting.delete(name);
      checked.add(name);
    }
    for (const name of operations.keys()) check(name);
    return operations;
  }
  function checkArguments(name, length, min, max = min) {
    if (length < min || length > max)
      throw Error(name + ' needs ' + (min === max ? min : min + '–' + max) + ' arguments.');
  }
  function snapshot(q) {
    return { value: q.value, text: format(q), scalar: !q.unit && !q.dimensions.some(Boolean) };
  }
  function record(context, kind, values, q, details = {}) {
    if (!context?.trace) return q;
    if (context.trace.length < maxTrace)
      context.trace.push({
        kind,
        inputs: values.map(snapshot),
        output: snapshot(q),
        theme: context.operation?.theme,
        operation: context.operation?.name,
        ...details,
      });
    else context.budget.omitted = true;
    return q;
  }
  function evaluate(node, names, context) {
    if (context && --context.budget.remaining < 0)
      throw Error('Split this calculation into smaller operations.');
    if (node.type === 'number') return quantity(node.value);
    if (node.type === 'name') {
      if (names.has(node.value)) return names.get(node.value);
      if (constants.has(node.value)) return quantity(constants.get(node.value));
      if (isUnit(node.value)) {
        const unit = units[node.value];
        return quantity(unit.factor, unit.dimensions, node.value);
      }
      throw Error('Unknown value “' + node.value + '”. Define it on an earlier line.');
    }
    if (node.type === 'sign' || node.type === 'percent') {
      const q = evaluate(node.right, names, context);
      if (node.type === 'percent')
        return record(context, 'percent', [q], quantity(number(q) / 100));
      return node.t === '-'
        ? record(context, 'sign', [q], quantity(-q.value, q.dimensions, q.unit))
        : q;
    }
    if (node.type === 'binary') {
      const left = evaluate(node.left, names, context);
      const right = evaluate(node.right, names, context);
      return record(context, node.op, [left, right], operate(node.op, left, right));
    }
    const { value: name, args } = node;
    const count = (min, max = min) => checkArguments(name, args.length, min, max);
    if (name === 'solve') return solve(args, names, context);
    if (name === 'if') {
      count(3);
      const condition = evaluate(args[0], names, context);
      const passed = !!number(condition);
      const result = evaluate(passed ? args[1] : args[2], names, context);
      return record(context, 'if', [condition, result], result, { passed });
    }
    const operation = context?.operations.get(name);
    if (!operation && !builtIns.has(name)) throw Error('Unknown function “' + name + '”.');
    if (operation) count(operation.parameters.length);
    const values = args.map(arg => evaluate(arg, names, context));
    if (operation) {
      if (context.depth >= 20) throw Error('Split this calculation into smaller operations.');
      const local = new Map(
        operation.parameters.map((parameter, index) => [parameter.name, values[index]])
      );
      const inner = { ...context, depth: context.depth + 1, operation };
      const evaluated = evaluate(operation.tree, local, inner);
      const result = operation.target ? convert(evaluated, operation.target, inner) : evaluated;
      return record(inner, 'operation', values, result, {
        labels: operation.parameters.map(p => p.label || p.name),
      });
    }
    return record(context, name, values, call(name, values, count));
  }
  function call(name, values, count) {
    const [first, second] = values;
    if (name === 'sqrt' || name === 'cbrt') {
      count(1);
      if (name === 'cbrt' && first.value < 0)
        return operate('*', quantity(-1), power(quantity(-first.value, first.dimensions), 1 / 3));
      return power(first, name === 'sqrt' ? 1 / 2 : 1 / 3);
    }
    if (name === 'pow') {
      count(2);
      return power(first, number(second));
    }
    if (['min', 'max', 'avg', 'sum'].includes(name)) {
      count(1, 80);
      for (const value of values) compatible(first, value);
      const raw = values.map(q => q.value);
      const result =
        name === 'min'
          ? Math.min(...raw)
          : name === 'max'
            ? Math.max(...raw)
            : raw.reduce((sum, value) => sum + value, 0) / (name === 'avg' ? raw.length : 1);
      return quantity(result, first.dimensions, first.unit);
    }
    if (['round', 'floor', 'ceil', 'abs'].includes(name)) {
      count(1, name === 'round' ? 2 : 1);
      const places = second ? number(second) : 0;
      if (!Number.isInteger(places) || Math.abs(places) > 12)
        throw Error('Use a rounding precision between −12 and 12.');
      const factor = 10 ** places,
        unit = isUnit(first.unit) ? units[first.unit].factor : 1;
      const rounded = Math[name === 'abs' ? 'abs' : name]((first.value / unit) * factor) / factor;
      return quantity(rounded * unit, first.dimensions, first.unit);
    }
    if (name === 'mod') {
      count(2);
      return quantity(number(first) % number(second));
    }
    count(1);
    return quantity(simpleFunctions.get(name)(number(first)));
  }

  const numeric = (value, digits = 12) => {
    if (!value) return '0';
    const magnitude = Math.abs(value);
    return magnitude >= 1e13 || magnitude < 1e-7
      ? Number(value.toPrecision(digits)).toExponential()
      : String(Number(value.toPrecision(digits)));
  };
  function conversionUnit(target) {
    const unit = evaluate(parse(target), new Map());
    if (unit.value <= 0) throw Error('Choose a positive conversion unit.');
    return unit;
  }
  function convert(q, target, context) {
    const unit = conversionUnit(target);
    compatible(q, unit);
    return record(context, 'convert', [q], {
      ...q,
      display: numeric(q.value / unit.value) + ' ' + target,
    });
  }
  function format(q) {
    if (q.display) return q.display;
    const [, seconds, , money] = q.dimensions;
    if (money === 1 && same(q, quantity(0, units.RM.dimensions)))
      return (
        'RM ' +
        q.value.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 8 })
      );
    if (seconds === 1 && same(q, quantity(0, units.s.dimensions))) {
      const total = Number(Math.abs(q.value).toFixed(8));
      const hours = Math.floor(total / 3600),
        minutes = Math.floor((total % 3600) / 60);
      const remainder = Number((total % 60).toFixed(8));
      return (
        (q.value < 0 ? '−' : '') +
        [
          hours ? hours + 'h' : '',
          minutes ? minutes + 'm' : '',
          remainder || (!hours && !minutes) ? remainder + 's' : '',
        ]
          .filter(Boolean)
          .join(' ')
      );
    }
    if (isUnit(q.unit)) return numeric(q.value / units[q.unit].factor) + ' ' + q.unit;
    const label = q.dimensions
      .map((n, i) => (n ? ['m', 's', 'kg', 'RM'][i] + (n === 1 ? '' : '^' + n) : ''))
      .filter(Boolean)
      .join(' · ');
    return numeric(q.value) + (label ? ' ' + label : '');
  }

  function calculate(
    text,
    { definitions = [], operations = compileOperations(definitions), traceLine } = {}
  ) {
    if (typeof text !== 'string' || text.length > maxSize)
      throw Error('Keep the worksheet within 12,000 characters.');
    const lines = text.split(/\r?\n/);
    if (lines.length > maxLines) throw Error('Keep the worksheet within 120 lines.');
    const names = new Map();
    return lines.flatMap((raw, i) => {
      const source = raw.split('#', 1)[0].trim();
      if (!source) return [];
      const line = i + 1;
      try {
        const assignment = /^(?:let\s+)?([A-Za-z_][A-Za-z_0-9]*)\s*=(?!=)\s*(.*)$/.exec(source);
        const name = assignment?.[1] || '',
          expression = assignment ? assignment[2] : source;
        if (name && (isUnit(name) || constants.has(name) || name === 'ans'))
          throw Error('Choose another variable name. “' + name + '” has a built-in meaning.');
        const conversion = conversionPattern.exec(expression);
        const trace = line === traceLine ? [] : null;
        const context = {
          operations,
          trace,
          depth: 0,
          budget: { remaining: 4000, omitted: false },
        };
        const tree = parse(conversion ? conversion[1] : expression);
        const q = evaluate(tree, names, context);
        const result = format(conversion ? convert(q, conversion[2], context) : q);
        if (name) names.set(name, q);
        names.set('ans', q);
        if (!trace) return [{ line, name, expression, result }];
        if (!trace.length || context.budget.omitted)
          trace.push({
            kind: 'value',
            inputs: [],
            output: { ...snapshot(q), text: result },
            omitted: context.budget.omitted,
          });
        return [{ line, name, expression, result, trace }];
      } catch (error) {
        return [{ line, expression: source, error: error.message }];
      }
    });
  }
  function validate(saved) {
    if (
      !Array.isArray(saved) ||
      saved.length > 50 ||
      new Set(saved.map(c => c?.id)).size !== saved.length ||
      saved.some(
        c =>
          !c ||
          typeof c.id !== 'string' ||
          !c.id ||
          c.id.length > 100 ||
          typeof c.title !== 'string' ||
          !c.title.trim() ||
          c.title.length > 120 ||
          typeof c.text !== 'string' ||
          !c.text.trim() ||
          c.text.length > maxSize ||
          c.text.split(/\r?\n/).length > maxLines
      )
    )
      throw Error('Check the saved calculators.');
  }
  root.WorkHubCalculatorEngine = Object.freeze({
    calculate,
    compileOperations,
    validate,
    maxSize,
    operationThemes,
    maxOperations,
  });
})(globalThis);
