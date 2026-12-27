// Fourier decomposition of a closed 2D path.
//
// Each point (x, y) is treated as one complex number x + iy, so a single chain
// of circles draws the whole shape. (Transforming x and y separately, as the
// original Coding Train sketch does, needs two chains.)

// In-place radix-2 FFT. The arrays' length must be a power of two.
// `sign` is -1 for the forward transform and +1 for the (unscaled) inverse.
function fft(re, im, sign) {
  const n = re.length;
  if (n === 0 || n & (n - 1)) throw new RangeError('FFT length must be a power of two');

  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }

  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    for (let k = 0; k < half; k++) {
      const angle = (sign * 2 * Math.PI * k) / size;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      for (let a = k; a < n; a += size) {
        const b = a + half;
        const tr = re[b] * c - im[b] * s;
        const ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

// Returns the path's centre plus one circle per frequency, largest first.
// Frequencies are signed: negative ones spin the other way.
function decompose(x, y) {
  const n = x.length;
  const re = Float64Array.from(x);
  const im = Float64Array.from(y);
  fft(re, im, -1);

  const circles = [];
  for (let k = 1; k < n; k++) {
    const a = re[k] / n;
    const b = im[k] / n;
    circles.push({
      freq: k <= n / 2 ? k : k - n,
      radius: Math.hypot(a, b),
      phase: Math.atan2(b, a)
    });
  }
  circles.sort((p, q) => q.radius - p.radius);
  return { n, centre: { x: re[0] / n, y: im[0] / n }, circles };
}

// The full curve drawn by the `count` largest circles, as n points.
function rebuild({ n, centre, circles }, count) {
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  x[0] = centre.x;
  y[0] = centre.y;
  for (const { freq, radius, phase } of circles.slice(0, count)) {
    const k = (freq + n) % n;
    x[k] = radius * Math.cos(phase);
    y[k] = radius * Math.sin(phase);
  }
  fft(x, y, 1);
  return { x, y };
}

// Joints of the arm at time t (0 to 1): the centre first, the pen last.
function armAt({ centre, circles }, count, t) {
  let { x, y } = centre;
  const joints = [{ x, y }];
  for (let i = 0; i < Math.min(count, circles.length); i++) {
    const { freq, radius, phase } = circles[i];
    const angle = 2 * Math.PI * freq * t + phase;
    x += radius * Math.cos(angle);
    y += radius * Math.sin(angle);
    joints.push({ x, y });
  }
  return joints;
}

// Root-mean-square distance between the original path and the curve drawn by
// `count` circles. By Parseval's theorem this is just the energy left out.
function rmsGap({ circles }, count) {
  let sum = 0;
  for (let i = count; i < circles.length; i++) sum += circles[i].radius ** 2;
  return Math.sqrt(sum);
}

if (typeof module !== 'undefined') module.exports = { fft, decompose, rebuild, armAt, rmsGap };
