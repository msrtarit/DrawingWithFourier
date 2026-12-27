// Fourier Artisan: the page, its controls and the drawing on the stage.
{
  const $ = id => document.getElementById(id);

  const SAMPLES = 4096;       // points along each shape; a power of two for the FFT
  const MAX_CIRCLES = 1000;
  const SECONDS = 30;         // time for one full drawing at 1x speed
  const FOLLOW_ZOOM = 6;
  const IMAGE_SIZE = 480;     // uploads are scaled to fit this before tracing

  const stage = $('stage');
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let shape = null;     // { name, loop: {x, y, ink}, series, box }
  let curve = null;     // what the chosen number of circles draws: {x, y}
  let count = 300;
  let time = 0;         // 0 to 1
  let playing = false;
  let zoom = 1;
  let sketch = null;    // points of the stroke being drawn, or null
  let frame = 0;
  let latestUpload = 0;
  let palette = paletteFor('#064a38');

  // ── Shapes ──────────────────────────────────────────────────────────────

  function setShape(name, strokes, closeGap) {
    const ready = normalise(strokes);
    const loop = sampleLoop(ready, SAMPLES, closeGap);
    shape = { name, loop, series: decompose(loop.x, loop.y), box: bounds(ready.flat()) };
    endSketch();
    say('');
    time = calm ? 1 : 0;
    playing = !calm;
    zoom = 1;
    setCount(count);
  }

  function markSource(name) {
    for (const [id, value] of [['use-map', 'bangladesh'], ['use-pen', 'sketch'], ['use-image', 'image']]) {
      $(id).setAttribute('aria-pressed', value === name);
    }
    $('redraw').hidden = name !== 'sketch';
  }

  // bd.js is one flat list: the mainland, then the islands. The mainland has a few
  // long straight stretches, so it needs a larger limit than the islands do, and
  // its last point stops short of its first.
  function useMap() {
    latestUpload++; // drop any image still loading
    const [mainland, ...islands] = splitAtJumps(drawing, 26);
    mainland.push(mainland[0]);
    setShape('bangladesh', orderStrokes([mainland, ...islands.flatMap(s => splitAtJumps(s, 18))]), 0);
  }

  async function useImage(file) {
    if (!file) return;
    const upload = ++latestUpload;
    endSketch();
    say('Finding the outline…');
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, IMAGE_SIZE / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const buffer = new OffscreenCanvas(width, height).getContext('2d');
      buffer.drawImage(bitmap, 0, 0, width, height);
      bitmap.close();
      if (upload !== latestUpload) return; // something newer was chosen meanwhile

      const contours = traceImage(buffer.getImageData(0, 0, width, height));
      if (contours.length) setShape('image', orderStrokes(contours), 0);
      else say('No outline found. Try an image with a clear light and dark area.');
    } catch {
      if (upload === latestUpload) say('That file could not be opened as an image. Try a PNG or JPEG.');
    }
  }

  // ── Drawing by hand ─────────────────────────────────────────────────────

  function startSketch() {
    latestUpload++;
    sketch = [];
    playing = false;
    stage.classList.add('sketching');
    $('transport').hidden = true;
    markSource('sketch');
    say('Draw a shape here in one stroke');
    redraw();
  }

  function endSketch() {
    sketch = null;
    stage.classList.remove('sketching');
    $('transport').hidden = false;
    markSource(shape.name);
    redraw();
  }

  const pointer = e => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  let activePointer = null;

  canvas.addEventListener('pointerdown', e => {
    if (!sketch || activePointer !== null || e.button !== 0) return;
    activePointer = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    sketch = [pointer(e)];
    say('');
  });
  canvas.addEventListener('pointermove', e => {
    if (!sketch || e.pointerId !== activePointer) return;
    const p = pointer(e);
    const last = sketch[sketch.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < 2) return;
    sketch.push(p);
    redraw();
  });
  canvas.addEventListener('pointerup', e => {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    if (!sketch) return;
    const { width, height } = bounds(sketch);
    if (Math.max(width, height) < 30) {
      sketch = [];
      say('That was too short. Draw a longer stroke');
      redraw();
    } else {
      setShape('sketch', [smooth(sketch)], 0.15);
    }
  });
  canvas.addEventListener('pointercancel', e => {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    if (sketch) startSketch();
  });

  // Averages each point with its neighbours to take out hand and mouse jitter.
  const smooth = points => points.map((p, i) => {
    const a = points[i - 1];
    const b = points[i + 1];
    return a && b ? { x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4 } : p;
  });

  // ── Controls ────────────────────────────────────────────────────────────

  // Few circles change the shape most, so the slider is logarithmic.
  const toCount = v => Math.round(MAX_CIRCLES ** v);
  const toSlider = c => Math.log(c) / Math.log(MAX_CIRCLES);

  function setCount(value) {
    count = value;
    curve = rebuild(shape.series, count);
    $('circles-value').textContent = count.toLocaleString('en');
    $('circles').setAttribute('aria-valuetext', `${count} circles`);
    const gap = rmsGap(shape.series, count) * 100;
    $('gap').textContent = `Typically ${gap < 0.1 ? 'under 0.1' : gap.toFixed(1)}% of the shape's size away from the original.`;
    drawSpectrum();
    redraw();
  }

  function setSpeed() {
    const speed = 2 ** $('speed').valueAsNumber;
    $('speed-value').textContent = `${Number(speed.toFixed(speed < 1 ? 2 : 1))}×`;
    $('speed').setAttribute('aria-valuetext', `${$('speed-value').textContent} speed`);
    return speed;
  }

  function togglePlay() {
    if (sketch) return;
    if (time >= 1) time = 0;
    playing = !playing;
    redraw();
  }

  // Colours the stage, and saved SVG and PNG files, but not the panel.
  function setBackground(field) {
    palette = paletteFor(field);
    for (const [name, value] of [['field', field], ['ink', palette.ink], ['soft', palette.soft], ['red', palette.arm]]) {
      stage.style.setProperty(`--${name}`, value);
    }
    let preset = false;
    for (const swatch of document.querySelectorAll('.swatch')) {
      const chosen = swatch.dataset.colour === field;
      swatch.setAttribute('aria-pressed', chosen);
      preset ||= chosen;
    }
    $('background').value = field;
    $('custom').classList.toggle('chosen', !preset);
    $('custom').style.background = preset ? '' : field;
    $('custom').style.color = preset ? '' : palette.ink;
    redraw();
  }

  // Browsers can block storage; the colour then just isn't remembered.
  function chooseBackground(field) {
    setBackground(field);
    try { localStorage.setItem('background', field); } catch {}
  }

  function savedBackground() {
    try {
      const field = localStorage.getItem('background');
      return /^#[0-9a-f]{6}$/.test(field) ? field : null;
    } catch {
      return null;
    }
  }

  function say(text) {
    $('message').textContent = text;
  }

  $('use-map').addEventListener('click', useMap);
  $('use-pen').addEventListener('click', () => {
    if (sketch) endSketch(), say('');
    else startSketch();
  });
  $('redraw').addEventListener('click', startSketch);
  $('use-image').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', e => {
    useImage(e.target.files[0]);
    e.target.value = ''; // so the same file can be chosen again
  });

  $('circles').addEventListener('input', e => setCount(toCount(e.target.valueAsNumber)));
  $('speed').addEventListener('input', setSpeed);
  for (const swatch of document.querySelectorAll('.swatch')) {
    swatch.style.background = swatch.dataset.colour;
    swatch.addEventListener('click', () => chooseBackground(swatch.dataset.colour));
  }
  $('background').addEventListener('input', e => chooseBackground(e.target.value));
  for (const id of ['show-circles', 'show-original', 'follow']) $(id).addEventListener('change', redraw);
  $('play').addEventListener('click', togglePlay);
  $('time').addEventListener('input', e => {
    time = e.target.valueAsNumber;
    playing = false;
    redraw();
  });

  addEventListener('keydown', e => {
    if (e.key === 'Escape' && sketch) {
      endSketch();
      say('');
    } else if (e.key === ' ' && (e.target === document.body || e.target.type === 'range')) {
      e.preventDefault();
      togglePlay();
    }
  });

  addEventListener('dragover', e => {
    e.preventDefault();
    stage.classList.add('dropping');
  });
  addEventListener('dragleave', e => {
    if (!e.relatedTarget) stage.classList.remove('dropping');
  });
  addEventListener('drop', e => {
    e.preventDefault();
    stage.classList.remove('dropping');
    useImage(e.dataTransfer.files[0]);
  });
  addEventListener('paste', e => useImage(e.clipboardData.files[0]));

  // ── Stage ───────────────────────────────────────────────────────────────

  // Matches a canvas's pixels to its size on screen. Returns that size.
  function fit(element, context) {
    const { clientWidth: width, clientHeight: height } = element;
    const ratio = devicePixelRatio || 1;
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    if (element.width !== w || element.height !== h) {
      element.width = w;
      element.height = h;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    return { width, height };
  }

  // Adds samples 0 to `end` of a curve to the current path, skipping pen-up moves.
  function tracePath(context, { x, y }, ink, end, sx, sy) {
    let down = false;
    for (let i = 0; i < end; i++) {
      if (!ink[i]) {
        down = false;
        continue;
      }
      if (!down) context.moveTo(sx(x[i]), sy(y[i]));
      const j = (i + 1) % x.length;
      context.lineTo(sx(x[j]), sy(y[j]));
      down = true;
    }
  }

  function redraw() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  let before = 0;
  function render(now) {
    frame = 0;
    const elapsed = Math.max(0, Math.min(0.1, (now - before) / 1000));
    before = now;

    if (playing) {
      time = Math.min(1, time + (elapsed * 2 ** $('speed').valueAsNumber) / SECONDS);
      if (time >= 1) playing = false;
    }
    const target = $('follow').checked && time < 1 ? FOLLOW_ZOOM : 1;
    zoom = calm || Math.abs(target - zoom) < 0.005 ? target : zoom + (target - zoom) * Math.min(1, elapsed * 5);

    const { width, height } = fit(canvas, ctx);
    ctx.lineJoin = ctx.lineCap = 'round';
    if (sketch) drawSketch();
    else drawShape(width, height);

    $('time').value = time;
    $('time').setAttribute('aria-valuetext', `${Math.round(time * 100)}% drawn`);
    $('play').textContent = playing ? 'Pause' : time >= 1 ? 'Replay' : 'Play';
    if (playing || zoom !== target) redraw();
    else before = Infinity; // the next frame starts a fresh clock
  }

  function drawSketch() {
    ctx.beginPath();
    for (const { x, y } of sketch) ctx.lineTo(x, y);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function drawShape(width, height) {
    const { loop, series, box } = shape;
    const joints = armAt(series, count, time);
    const pen = joints[joints.length - 1];

    // Leave room for the transport below, then zoom towards the pen.
    const room = { width: width * 0.84, height: height - 130 };
    const scale = Math.min(room.width / box.width, room.height / box.height) * zoom;
    const pull = (zoom - 1) / (FOLLOW_ZOOM - 1);
    const sx = x => width / 2 + (x - pen.x * pull) * scale;
    const sy = y => height / 2 - 24 + (y - pen.y * pull) * scale;

    if ($('show-original').checked) {
      ctx.beginPath();
      tracePath(ctx, loop, loop.ink, SAMPLES, sx, sy);
      ctx.strokeStyle = palette.soft;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const whole = Math.floor(time * SAMPLES);
    ctx.beginPath();
    tracePath(ctx, curve, loop.ink, whole, sx, sy);
    if (whole < SAMPLES && loop.ink[whole]) {
      ctx.moveTo(sx(curve.x[whole]), sy(curve.y[whole]));
      ctx.lineTo(sx(pen.x), sy(pen.y));
    }
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2.25;
    ctx.stroke();

    if (time >= 1 || !$('show-circles').checked) return;

    ctx.beginPath();
    for (let i = 0; i < joints.length - 1; i++) {
      const radius = series.circles[i].radius * scale;
      if (radius < 1.5) continue;
      const x = sx(joints[i].x);
      const y = sy(joints[i].y);
      ctx.moveTo(x + radius, y);
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
    }
    ctx.strokeStyle = palette.soft;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    for (const { x, y } of joints) ctx.lineTo(sx(x), sy(y));
    ctx.strokeStyle = palette.arm;
    ctx.lineWidth = 1.75;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(sx(pen.x), sy(pen.y), 5, 0, 2 * Math.PI);
    ctx.fillStyle = palette.arm;
    ctx.fill();
  }

  // Circle sizes, largest first, lined up with the slider beneath. Both axes are
  // logarithmic. Bars in use are bright.
  function drawSpectrum() {
    if (!shape) return;
    const context = $('spectrum').getContext('2d');
    const { width, height } = fit($('spectrum'), context);
    const inset = 10; // half the slider's thumb
    const { circles } = shape.series;
    const top = Math.log(circles[0].radius);
    const range = Math.log(1e4);
    const bars = Math.floor((width - 2 * inset) / 4);
    for (let i = 0; i <= bars; i++) {
      const rank = toCount(i / bars);
      const level = 1 - (top - Math.log(circles[rank - 1].radius)) / range;
      const tall = Math.max(1.5, level * height);
      context.fillStyle = getComputedStyle($('spectrum')).color;
      context.globalAlpha = rank <= count ? 1 : 0.28;
      context.fillRect(inset + (i / bars) * (width - 2 * inset) - 1, height - tall, 2, tall);
    }
  }

  // ── Saving ──────────────────────────────────────────────────────────────

  function save(blob, extension) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `fourier-${shape.name}-${count}.${extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  // The finished drawing's frame, with room for overshoot, at 1000 units a side.
  function page() {
    const points = Array.from(curve.x, (x, i) => ({ x, y: curve.y[i] }));
    const box = bounds(points);
    const scale = 1000;
    const margin = 40;
    return {
      width: Math.ceil(box.width * scale + 2 * margin),
      height: Math.ceil(box.height * scale + 2 * margin),
      sx: x => (x - box.minX) * scale + margin,
      sy: y => (y - box.minY) * scale + margin
    };
  }

  $('save-svg').addEventListener('click', () => {
    const { width, height, sx, sy } = page();
    const commands = [];
    const pen = {
      moveTo: (x, y) => commands.push(`M${x.toFixed(1)} ${y.toFixed(1)}`),
      lineTo: (x, y) => commands.push(`L${x.toFixed(1)} ${y.toFixed(1)}`)
    };
    tracePath(pen, curve, shape.loop.ink, SAMPLES, sx, sy);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="${palette.field}"/>
  <path d="${commands.join('')}" fill="none" stroke="${palette.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;
    save(new Blob([svg], { type: 'image/svg+xml' }), 'svg');
  });

  $('save-png').addEventListener('click', () => {
    const { width, height, sx, sy } = page();
    const sheet = document.createElement('canvas');
    sheet.width = width * 2;
    sheet.height = height * 2;
    const context = sheet.getContext('2d');
    context.scale(2, 2);
    context.fillStyle = palette.field;
    context.fillRect(0, 0, width, height);
    context.beginPath();
    tracePath(context, curve, shape.loop.ink, SAMPLES, sx, sy);
    context.strokeStyle = palette.ink;
    context.lineWidth = 3;
    context.lineJoin = context.lineCap = 'round';
    context.stroke();
    sheet.toBlob(blob => save(blob, 'png'));
  });

  $('save-json').addEventListener('click', () => {
    const { loop, series } = shape;
    const data = {
      meta: { generator: 'Fourier Artisan', shape: shape.name, exportedAt: new Date().toISOString() },
      centre: series.centre,
      circles: series.circles.slice(0, count),
      path: Array.from(loop.x, (x, i) => ({ x, y: loop.y[i], ink: loop.ink[i] === 1 }))
    };
    save(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'json');
  });

  // ── Start ───────────────────────────────────────────────────────────────

  $('circles').value = toSlider(count);
  setSpeed();
  useMap();
  setBackground(savedBackground() ?? palette.field);
  new ResizeObserver(() => {
    drawSpectrum();
    redraw();
  }).observe(canvas);
}
