const test = require('node:test');
const assert = require('node:assert/strict');
const { fft, decompose, rebuild, armAt, rmsGap } = require('../fourier.js');

const near = (a, b, tolerance = 1e-9) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`);

// A repeatable, irregular path.
const n = 64;
const x = Array.from({ length: n }, (_, i) => Math.sin(i * 1.7) * 3 + ((i * 37) % 11));
const y = Array.from({ length: n }, (_, i) => Math.cos(i * 0.9) * 2 - ((i * 23) % 7));

test('fft matches the DFT definition', () => {
  const re = Float64Array.from(x);
  const im = Float64Array.from(y);
  fft(re, im, -1);
  for (let k = 0; k < n; k++) {
    let a = 0;
    let b = 0;
    for (let i = 0; i < n; i++) {
      const angle = (-2 * Math.PI * k * i) / n;
      a += x[i] * Math.cos(angle) - y[i] * Math.sin(angle);
      b += x[i] * Math.sin(angle) + y[i] * Math.cos(angle);
    }
    near(re[k], a);
    near(im[k], b);
  }
});

test('fft rejects lengths that are not powers of two', () => {
  assert.throws(() => fft(new Float64Array(6), new Float64Array(6), -1), RangeError);
});

test('a circle needs exactly one circle', () => {
  const t = Array.from({ length: n }, (_, i) => (2 * Math.PI * i) / n);
  const d = decompose(t.map(a => 5 + 2 * Math.cos(a)), t.map(a => 1 + 2 * Math.sin(a)));
  near(d.centre.x, 5);
  near(d.centre.y, 1);
  assert.equal(d.circles[0].freq, 1);
  near(d.circles[0].radius, 2);
  near(d.circles[1].radius, 0);
});

test('all circles together reproduce the path', () => {
  const curve = rebuild(decompose(x, y), n - 1);
  for (let i = 0; i < n; i++) {
    near(curve.x[i], x[i]);
    near(curve.y[i], y[i]);
  }
});

test('the arm tip follows the rebuilt curve', () => {
  const d = decompose(x, y);
  const curve = rebuild(d, 10);
  for (let i = 0; i < n; i++) {
    const joints = armAt(d, 10, i / n);
    assert.equal(joints.length, 11);
    near(joints[10].x, curve.x[i]);
    near(joints[10].y, curve.y[i]);
  }
});

test('rmsGap equals the measured gap', () => {
  const d = decompose(x, y);
  const curve = rebuild(d, 12);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += (curve.x[i] - x[i]) ** 2 + (curve.y[i] - y[i]) ** 2;
  near(rmsGap(d, 12), Math.sqrt(sum / n));
});
