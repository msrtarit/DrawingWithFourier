const test = require('node:test');
const assert = require('node:assert/strict');
const { contrast, paletteFor } = require('../colour.js');

test('contrast matches the WCAG extremes', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(contrast('#336699', '#336699'), 1);
});

test('dark backgrounds get light ink, light ones get dark ink', () => {
  assert.equal(paletteFor('#064a38').ink, '#f4f6ea');
  assert.equal(paletteFor('#ffffff').ink, '#04231b');
});

test('the drawing and the arm stay visible on every background', () => {
  const levels = ['00', '33', '66', '99', 'cc', 'ff'];
  for (const r of levels) for (const g of levels) for (const b of levels) {
    const field = `#${r}${g}${b}`;
    const { ink, arm } = paletteFor(field);
    assert.ok(contrast(field, ink) >= 3.5, `ink on ${field}`);
    assert.ok(contrast(field, arm) >= 2.5, `arm on ${field}`);
  }
});
