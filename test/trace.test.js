const test = require('node:test');
const assert = require('node:assert/strict');
const { traceImage } = require('../trace.js');

// Builds RGBA pixels from a function returning a grey level (or [grey, alpha]).
function image(width, height, shade) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [grey, alpha] = [shade(x, y)].flat();
      data.set([grey, grey, grey, alpha ?? 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}
const inDisc = (x, y, r) => Math.hypot(x - 50, y - 50) < r;

function assertDisc(contour, radius) {
  assert.deepEqual(contour[0], contour[contour.length - 1]);
  for (const p of contour) { // contours are offset by the 1px margin
    const r = Math.hypot(p.x - 51, p.y - 51);
    assert.ok(Math.abs(r - radius) < 1.5, `radius ${r}, expected ${radius}`);
  }
}

test('a filled shape gives its outline, not its filling', () => {
  const contours = traceImage(image(100, 100, (x, y) => (inDisc(x, y, 30) ? 0 : 255)));
  assert.equal(contours.length, 1);
  assertDisc(contours[0], 30);
});

test('light shapes on dark backgrounds work too', () => {
  const contours = traceImage(image(100, 100, (x, y) => (inDisc(x, y, 30) ? 230 : 20)));
  assert.equal(contours.length, 1);
  assertDisc(contours[0], 30);
});

test('transparent backgrounds count as white', () => {
  const contours = traceImage(image(100, 100, (x, y) => (inDisc(x, y, 30) ? 0 : [0, 0])));
  assert.equal(contours.length, 1);
  assertDisc(contours[0], 30);
});

test('holes are traced, and specks are dropped', () => {
  const contours = traceImage(image(100, 100, (x, y) =>
    (inDisc(x, y, 40) && !inDisc(x, y, 20)) || (x === 2 && y === 2) ? 0 : 255));
  assert.equal(contours.length, 2);
  assertDisc(contours[0], 40);
  assertDisc(contours[1], 20);
});

test('shapes that touch the edge are closed', () => {
  const contours = traceImage(image(60, 60, (x, y) => (x < 20 && y > 10 && y < 50 ? 0 : 255)));
  assert.equal(contours.length, 1);
  assert.deepEqual(contours[0][0], contours[0][contours[0].length - 1]);
});

test('every outline is closed on a noisy image', () => {
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const contours = traceImage(image(80, 80, () => random() * 255), Infinity);
  assert.ok(contours.length > 1);
  for (const c of contours) {
    for (let i = 1; i < c.length; i++) {
      assert.ok(Math.hypot(c[i].x - c[i - 1].x, c[i].y - c[i - 1].y) < 1.5);
    }
  }
});

test('a blank image has no outlines', () => {
  assert.deepEqual(traceImage(image(20, 20, () => 255)), []);
});
