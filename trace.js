// Finds the outlines in an image.

// Otsu's method: the grey level that best separates an image into two groups.
function otsuThreshold(grey) {
  const histogram = new Array(256).fill(0);
  let sum = 0;
  for (const v of grey) {
    histogram[Math.round(v)]++;
    sum += Math.round(v);
  }

  let best = -1;
  let first = 127;
  let last = 127;
  let count = 0;
  let below = 0;
  for (let level = 0; level < 255; level++) {
    count += histogram[level];
    below += level * histogram[level];
    const rest = grey.length - count;
    if (count === 0 || rest === 0) continue;
    const score = count * rest * (below / count - (sum - below) / rest) ** 2;
    if (score > best * (1 + 1e-12)) {
      best = score;
      first = last = level;
    } else if (score >= best * (1 - 1e-12)) {
      last = level;
    }
  }
  return best > 0 ? (first + last) / 2 + 0.5 : null; // null: a blank image
}

// Marching squares. Returns closed outlines around the areas where value > 0,
// each as points with the first repeated at the end.
function findContours(values, width, height) {
  const at = (x, y) => values[y * width + x];
  // Every grid edge the outline crosses has an id: even for edges running
  // right from (x, y), odd for edges running down from it.
  const edgeId = (x, y, down) => 2 * (y * width + x) + down;
  const next = new Map();

  // Steps between a cell's edges (Top, Right, Bottom, Left), keeping the inside
  // on the left. The index has one bit per corner: 8 top left, 4 top right,
  // 2 bottom right, 1 bottom left.
  const STEPS = ['', 'BL', 'RB', 'RL', 'TR', 'TRBL', 'TB', 'TL',
    'LT', 'BT', 'LTRB', 'RT', 'LR', 'BR', 'LB', ''];

  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const index = (at(x, y) > 0) * 8 + (at(x + 1, y) > 0) * 4 +
        (at(x + 1, y + 1) > 0) * 2 + (at(x, y + 1) > 0) * 1;
      const steps = STEPS[index];
      if (!steps) continue;
      const ids = {
        T: edgeId(x, y, 0), B: edgeId(x, y + 1, 0),
        L: edgeId(x, y, 1), R: edgeId(x + 1, y, 1)
      };
      for (let i = 0; i < steps.length; i += 2) next.set(ids[steps[i]], ids[steps[i + 1]]);
    }
  }

  const pointOn = id => {
    const down = id % 2;
    const cell = (id - down) / 2;
    const x = cell % width;
    const y = (cell - x) / width;
    const a = at(x, y);
    const b = down ? at(x, y + 1) : at(x + 1, y);
    const f = a / (a - b);
    return down ? { x, y: y + f } : { x: x + f, y };
  };

  const contours = [];
  while (next.size) {
    const start = next.keys().next().value;
    const contour = [];
    let id = start;
    while (next.has(id)) {
      contour.push(pointOn(id));
      const following = next.get(id);
      next.delete(id);
      id = following;
    }
    contour.push({ ...contour[0] });
    contours.push(contour);
  }
  return contours;
}

// 3x3 box blur, to calm noise and smooth jagged edges.
function blur(grey, width, height) {
  const out = new Float32Array(grey.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      for (let j = Math.max(0, y - 1); j <= Math.min(height - 1, y + 1); j++) {
        for (let i = Math.max(0, x - 1); i <= Math.min(width - 1, x + 1); i++) {
          sum += grey[j * width + i];
          count++;
        }
      }
      out[y * width + x] = sum / count;
    }
  }
  return out;
}

const area = c => {
  let sum = 0;
  for (let i = 1; i < c.length; i++) sum += c[i - 1].x * c[i].y - c[i].x * c[i - 1].y;
  return Math.abs(sum) / 2;
};

// Outlines of the subject in RGBA pixels, largest first. The subject is
// whichever of dark or light does not dominate the image's border. Specks far
// smaller than the largest outline are dropped.
function traceImage({ data, width, height }, maxContours = 60) {
  let grey = new Float32Array(width * height);
  for (let i = 0; i < grey.length; i++) {
    const [r, g, b, a] = data.subarray(i * 4, i * 4 + 4);
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    grey[i] = 255 + (luma - 255) * (a / 255); // transparent areas count as white
  }
  grey = blur(grey, width, height);

  const threshold = otsuThreshold(grey);
  if (threshold === null) return [];

  let dark = 0;
  let border = 0;
  const visit = (x, y) => {
    border++;
    if (grey[y * width + x] < threshold) dark++;
  };
  for (let x = 0; x < width; x++) { visit(x, 0); visit(x, height - 1); }
  for (let y = 0; y < height; y++) { visit(0, y); visit(width - 1, y); }
  const sign = dark > border / 2 ? 1 : -1;

  // A margin of "outside" closes shapes that touch the image's edge.
  const w = width + 2;
  const h = height + 2;
  const values = new Float32Array(w * h).fill(-1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      values[(y + 1) * w + x + 1] = sign * (grey[y * width + x] - threshold);
    }
  }

  const contours = findContours(values, w, h)
    .map(points => ({ points, area: area(points) }))
    .sort((a, b) => b.area - a.area);
  if (!contours.length) return [];
  const smallest = Math.max(4, contours[0].area * 0.0005);
  return contours.filter(c => c.area >= smallest).slice(0, maxContours).map(c => c.points);
}

if (typeof module !== 'undefined') module.exports = { otsuThreshold, findContours, traceImage };
