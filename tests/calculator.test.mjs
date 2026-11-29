import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../calculator-engine.js';

const { calculate, compileOperations } = globalThis.WorkHubCalculatorEngine;
const operation = (name, formula, parameters = ['amount'], theme = 'books') => ({
  name,
  formula,
  theme,
  parameters: parameters.map(name => ({ name, label: 'Input ' + name })),
});

test('Calculator records the actual evaluation order for the selected worksheet line', () => {
  const rows = calculate('base = 4\n(base + 2) × 3\n25% of 80\nans / 4', { traceLine: 2 });
  assert.deepEqual(rows.map(row => row.result), ['4', '18', '20', '5']);
  assert.deepEqual(rows[1].trace.map(step => [step.kind, step.inputs.map(input => input.value), step.output.value]), [
    ['+', [4, 2], 6],
    ['*', [6, 3], 18],
  ]);
  assert.ok(rows.filter(row => row.trace).length === 1);
  assert.equal(calculate('√25', { traceLine: 1 })[0].trace[0].kind, 'sqrt');
  assert.equal(calculate('14 ÷ 4', { traceLine: 1 })[0].result, '3.5');
});

test('Calculator traces quantities, the linear balance, and the selected conditional branch', () => {
  const conversion = calculate('1 km to m', { traceLine: 1 })[0];
  const converted = conversion.trace.at(-1);
  assert.equal(converted.kind, 'convert');
  assert.equal(converted.inputs[0].value, converted.output.value);
  assert.equal(converted.output.text, '1000 m');
  const balance = calculate('solve(3 * x + 5 = 20, x)', { traceLine: 1 })[0].trace[0];
  assert.deepEqual(balance.inputs.map(input => input.value), [3, 15]);
  assert.equal(balance.unknown, 'x');
  assert.equal(balance.output.value, 5);
  const conditional = calculate('if(-2 < 3, 25% of 80, 1/0)', { traceLine: 1 })[0];
  assert.equal(conditional.result, '20');
  assert.equal(conditional.trace.at(-1).passed, true);
  assert.ok(!conditional.trace.some(step => step.kind === '/'));
});

test('Calculator custom operations compose local inputs and keep themes for their own steps', () => {
  const definitions = [
    operation('plusExtras', 'partyBags(bags, pieces) + extra', ['bags', 'pieces', 'extra'], 'sweets'),
    operation('partyBags', 'bags * pieces', ['bags', 'pieces']),
  ];
  const operations = compileOperations(definitions);
  const [row] = calculate('plusExtras(4, 3, 2)', { operations, traceLine: 1 });
  assert.equal(row.result, '14');
  assert.deepEqual(row.trace.map(step => [step.kind, step.theme, step.output.value]), [
    ['*', 'books', 12],
    ['operation', 'books', 12],
    ['+', 'sweets', 14],
    ['operation', 'sweets', 14],
  ]);
  assert.deepEqual(row.trace.at(-1).labels, ['Input bags', 'Input pieces', 'Input extra']);
  assert.match(calculate('partyBags(4)', { operations })[0].error, /2 arguments/);
  assert.match(calculate('partyBags(4, 3)')[0].error, /Unknown function/);
  const converted = calculate('asMeters(2 km)\nans + 1 km', {
    definitions: [operation('asMeters', 'amount to m')], traceLine: 1,
  });
  assert.deepEqual(converted.map(row => row.result), ['2000 m', '3 km']);
  assert.equal(converted[0].trace.at(-2).kind, 'convert');
});

test('Calculator rejects recursive, unbound, and unsupported custom definitions', () => {
  assert.throws(() => compileOperations([operation('first', 'second(amount)'), operation('second', 'first(amount)')]), /themselves/);
  assert.throws(() => compileOperations([operation('getTotal', 'amount + missing')]), /Add “missing” as an input/);
  assert.throws(() => compileOperations([operation('getTotal', 'amount; 1')]), /Unexpected character/);
  assert.throws(() => compileOperations([operation('sqrt', 'amount')]), /unique operation name/);
  assert.throws(() => compileOperations([operation('getTotal', 'if(amount, 2)')]), /3 arguments/);
});

test('Calculator bounds traces and repeated custom calls while preserving valid answers', () => {
  const row = calculate(Array(70).fill('1').join('+'), { traceLine: 1 })[0];
  assert.equal(row.result, '70');
  assert.equal(row.trace.length, 65);
  assert.equal(row.trace.at(-1).output.value, 70);
  assert.equal(row.trace.at(-1).omitted, true);
  const definitions = Array.from({ length: 12 }, (_, i) => operation('step' + i,
    i ? 'step' + (i - 1) + '(amount) + step' + (i - 1) + '(amount)' : 'amount'));
  assert.match(calculate('step11(1)', { definitions })[0].error, /smaller operations/);
});
