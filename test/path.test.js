const test = require('node:test');
const assert = require('node:assert/strict');
const { normalise, splitAtJumps, orderStrokes, sampleLoop } = require('../path.js');

const P = (x, y) => ({ x, y });
const square = (x, y, s) => [P(x, y), P(x + s, y), P(x + s, y + s), P(x, y + s), P(x, y)];

test('normalise centres and scales the longer side to 1', () => {
  assert.deepEqual(normalise([[P(10, 10), P(30, 20)]]), [[P(-0.5, -0.25), P(0.5, 0.25)]]);
});

test('splitAtJumps cuts at long gaps only', () => {
  const strokes = splitAtJumps([P(0, 0), P(1, 0), P(9, 0), P(10, 0)], 5);
  assert.deepEqual(strokes, [[P(0, 0), P(1, 0)], [P(9, 0), P(10, 0)]]);
});

test('orderStrokes goes to the nearest stroke and turns it round if needed', () => {
  const long = [P(0, 0), P(1, 0), P(2, 0), P(3, 0)];
  const far = [P(20, 0), P(21, 0)];
  const nearReversed = [P(8, 0), P(4, 0)];
  assert.deepEqual(orderStrokes([far, nearReversed, long]), [long, [P(4, 0), P(8, 0)], far]);
});

test('orderStrokes keeps closed strokes closed', () => {
  const start = [P(-5, 4), P(-4, 4), P(-3, 4), P(-2, 4), P(-1, 4), P(0, 4)];
  const [, box] = orderStrokes([start, square(1, 1, 3)]);
  assert.deepEqual(box[0], P(1, 4));
  assert.deepEqual(box[box.length - 1], P(1, 4));
  assert.equal(box.length, 5);
});

test('sampleLoop spaces samples evenly and inks a closed shape fully', () => {
  const { x, y, ink } = sampleLoop([square(0, 0, 1)], 8);
  assert.deepEqual([...x], [0, 0.5, 1, 1, 1, 0.5, 0, 0]);
  assert.deepEqual([...y], [0, 0, 0, 0.5, 1, 1, 1, 0.5]);
  assert.ok(ink.every(v => v === 1));
});

test('sampleLoop lifts the pen between strokes', () => {
  const n = 256;
  const { x, ink } = sampleLoop([square(0, 0, 1), square(5, 0, 1)], n);
  for (let i = 0; i < n; i++) {
    const a = x[i];
    const b = x[(i + 1) % n];
    const between = v => v > 1 + 1e-9 && v < 5 - 1e-9;
    if (between(a) || between(b)) assert.equal(ink[i], 0, `sample ${i} crosses the gap`);
  }
  assert.ok(ink.filter(v => v).length > n * 0.7);
});

test('sampleLoop inks the closing line only when the gap is small', () => {
  const open = [P(0, 0), P(4, 0), P(4, 3)];
  assert.equal(sampleLoop([open], 64, 1).ink[63], 0);
  assert.equal(sampleLoop([open], 64, 6).ink[63], 1);
});

test('sampleLoop rejects a path without length', () => {
  assert.throws(() => sampleLoop([[P(1, 1), P(1, 1)]], 8));
});
