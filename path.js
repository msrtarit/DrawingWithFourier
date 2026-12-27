// Turns one or more strokes into evenly spaced samples of a single closed loop.
// A stroke is an array of {x, y}. Moves between strokes are "pen up": the arm
// travels them, but they are not inked.

// Pen-up moves take this fraction of the time an inked line of equal length would.
const TRAVEL_COST = 0.3;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function bounds(points) {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const { x, y } of points) {
    box.minX = Math.min(box.minX, x);
    box.minY = Math.min(box.minY, y);
    box.maxX = Math.max(box.maxX, x);
    box.maxY = Math.max(box.maxY, y);
  }
  box.width = box.maxX - box.minX;
  box.height = box.maxY - box.minY;
  return box;
}

// Centres the strokes on (0, 0) and scales their longer side to 1.
function normalise(strokes) {
  const box = bounds(strokes.flat());
  const size = Math.max(box.width, box.height) || 1;
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;
  return strokes.map(s => s.map(p => ({ x: (p.x - cx) / size, y: (p.y - cy) / size })));
}

// Cuts a flat list of points wherever two neighbours are further apart than `jump`.
function splitAtJumps(points, jump) {
  const strokes = [];
  let current = [];
  for (const p of points) {
    if (current.length && distance(current[current.length - 1], p) > jump) {
      strokes.push(current);
      current = [];
    }
    current.push(p);
  }
  if (current.length) strokes.push(current);
  return strokes.filter(s => s.length > 1);
}

// Orders strokes to keep pen-up moves short: the longest first, then always the
// nearest. Closed strokes may start anywhere; open ones may be reversed.
function orderStrokes(strokes) {
  const left = [...strokes].sort((a, b) => b.length - a.length);
  if (!left.length) return [];
  const ordered = [left.shift()];

  while (left.length) {
    const lastStroke = ordered[ordered.length - 1];
    const pen = lastStroke[lastStroke.length - 1];
    let best = { d: Infinity };

    left.forEach((stroke, index) => {
      const end = stroke.length - 1;
      const closed = distance(stroke[0], stroke[end]) < 1e-9;
      for (let at = 0; at <= end; at += closed ? 1 : end) {
        const d = distance(pen, stroke[at]);
        if (d < best.d) best = { d, index, at, closed };
      }
    });

    const [stroke] = left.splice(best.index, 1);
    if (best.closed) {
      ordered.push([...stroke.slice(best.at), ...stroke.slice(1, best.at + 1)]);
    } else {
      ordered.push(best.at === 0 ? stroke : [...stroke].reverse());
    }
  }
  return ordered;
}

// Samples the loop at n evenly spaced times. ink[i] is 1 when the piece from
// sample i to sample i + 1 should be drawn. If the loop's two ends are within
// `closeGap`, the line joining them is inked too.
function sampleLoop(strokes, n, closeGap = 0) {
  const segments = [];
  let total = 0;
  const add = (a, b, inked) => {
    const length = distance(a, b);
    if (length === 0) return;
    const cost = inked ? length : length * TRAVEL_COST;
    segments.push({ a, b, inked, start: total, cost });
    total += cost;
  };

  strokes.forEach((stroke, s) => {
    for (let i = 1; i < stroke.length; i++) add(stroke[i - 1], stroke[i], true);
    const next = strokes[(s + 1) % strokes.length][0];
    const last = stroke[stroke.length - 1];
    const closing = s === strokes.length - 1;
    add(last, next, closing && strokes.length === 1 && distance(last, next) <= closeGap);
  });
  if (total === 0) throw new Error('The path has no length');

  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const ink = new Uint8Array(n).fill(1);
  let s = 0;
  for (let i = 0; i < n; i++) {
    const at = (i / n) * total;
    while (s < segments.length - 1 && segments[s].start + segments[s].cost <= at) {
      if (!segments[s].inked && i > 0) ink[i - 1] = 0;
      s++;
    }
    const { a, b, start, cost, inked } = segments[s];
    const f = (at - start) / cost;
    x[i] = a.x + (b.x - a.x) * f;
    y[i] = a.y + (b.y - a.y) * f;
    if (!inked) {
      ink[i] = 0;
      if (i > 0) ink[i - 1] = 0;
    }
  }
  if (!segments[segments.length - 1].inked) ink[n - 1] = 0;
  return { x, y, ink };
}

if (typeof module !== 'undefined') {
  module.exports = { bounds, normalise, splitAtJumps, orderStrokes, sampleLoop };
}
