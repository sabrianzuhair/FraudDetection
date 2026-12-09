// Halftone background: the brightness map comes from assets/halftone.png (only 352×626 px),
// the dots are redrawn at screen resolution so they stay sharp. The light drifts slowly like
// moving fabric and shifts with scroll.

const SPACING = 7;          // CSS px between dot centres
const MAX_RADIUS = 3.4;     // CSS px
const LEVELS = 14;          // radius buckets → one canvas path per bucket
const FPS = 24;

// The source is portrait. On a landscape screen it is turned 90° so its folds span the width
// instead of showing only a thin (mostly dark) strip of it.
function luminanceMap(img, size, rotate) {
  const sw = size; const sh = Math.round(size * img.naturalHeight / img.naturalWidth);
  const width = rotate ? sh : sw; const height = rotate ? sw : sh;
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.filter = 'blur(2.5px)'; // melt the source's own dots into smooth light
  if (rotate) { ctx.translate(width, 0); ctx.rotate(Math.PI / 2); }
  ctx.drawImage(img, -4, -4, sw + 8, sh + 8);
  const px = ctx.getImageData(0, 0, width, height).data;
  const lum = new Float32Array(width * height);
  let lo = 1; let hi = 0;
  for (let i = 0; i < lum.length; i++) {
    const v = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
    lum[i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  // stretch contrast between the 3rd and 99th percentile
  const sorted = Float32Array.from(lum).sort();
  lo = sorted[Math.floor(sorted.length * 0.03)]; hi = sorted[Math.floor(sorted.length * 0.99)];
  for (let i = 0; i < lum.length; i++) lum[i] = Math.min(1, Math.max(0, (lum[i] - lo) / (hi - lo || 1)));
  return { lum, width, height };
}

function sample(map, u, v) {
  // bilinear sample, u/v in map pixels; mirror at the edges so drift never shows a seam
  const w = map.width; const h = map.height;
  u = Math.abs(u) % (2 * w); if (u >= w) u = 2 * w - u - 1;
  v = Math.abs(v) % (2 * h); if (v >= h) v = 2 * h - v - 1;
  const x0 = Math.floor(u); const y0 = Math.floor(v);
  const x1 = Math.min(x0 + 1, w - 1); const y1 = Math.min(y0 + 1, h - 1);
  const fx = u - x0; const fy = v - y0;
  const a = map.lum[y0 * w + x0] * (1 - fx) + map.lum[y0 * w + x1] * fx;
  const b = map.lum[y1 * w + x0] * (1 - fx) + map.lum[y1 * w + x1] * fx;
  return a * (1 - fy) + b * fy;
}

export function startHalftone(canvas, src) {
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let map = null;
  let img = null;
  let landscape = null;
  let dpr = 1; let W = 0; let H = 0;
  let last = 0;
  let scrollY = window.scrollY;
  let dirty = true;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (img?.complete && landscape !== W > H) { landscape = W > H; map = luminanceMap(img, 120, landscape); }
    dirty = true;
  }

  function draw(time) {
    const t = reduceMotion ? 0 : time / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // cover-fit the (portrait) map onto the viewport, leaving extra height for scroll parallax
    const scale = Math.max(W / map.width, (H * 1.25) / map.height);
    const offX = (map.width * scale - W) / 2;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - H);
    const offY = (map.height * scale - H) * Math.min(1, scrollY / maxScroll) * 0.6;
    const paths = Array.from({ length: LEVELS }, () => new Path2D());
    const cols = Math.ceil(W / SPACING) + 1;
    const rows = Math.ceil(H / SPACING) + 1;
    for (let j = 0; j < rows; j++) {
      const y = j * SPACING;
      for (let i = 0; i < cols; i++) {
        const x = i * SPACING + (j % 2 ? SPACING / 2 : 0);
        // slow, low-frequency warp: the folds breathe instead of the dots crawling
        const wx = x + Math.sin(y * 0.0035 + t * 0.35) * 26;
        const wy = y + Math.cos(x * 0.0028 + t * 0.28) * 22;
        const l = sample(map, (wx + offX) / scale, (wy + offY) / scale);
        // dark areas keep a faint fine dot, like the reference; light areas swell
        const level = Math.max(1, Math.floor((0.1 + 0.9 * Math.pow(l, 1.05)) * LEVELS));
        const r = (Math.min(level, LEVELS - 1) / (LEVELS - 1)) * MAX_RADIUS;
        const p = paths[Math.min(level, LEVELS - 1)];
        p.moveTo(x + r, y);
        p.arc(x, y, r, 0, Math.PI * 2);
      }
    }
    const light = document.documentElement.dataset.theme === 'light';
    paths.forEach((p, k) => {
      const a = k / (LEVELS - 1);
      ctx.fillStyle = light
        ? `rgba(28,29,33,${(0.07 + 0.3 * a).toFixed(3)})`      // printed look: dark ink on light paper
        : `rgba(236,238,240,${(0.16 + 0.56 * a).toFixed(3)})`;
      ctx.fill(p);
    });
  }

  function loop(time) {
    requestAnimationFrame(loop);
    if (!map || document.hidden) return;
    if (!reduceMotion && time - last < 1000 / FPS && !dirty) return;
    if (reduceMotion && !dirty) return;
    last = time; dirty = false;
    draw(time);
  }

  img = new Image();
  img.onload = () => { landscape = window.innerWidth > window.innerHeight; map = luminanceMap(img, 120, landscape); dirty = true; };
  img.src = src;
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('scroll', () => { scrollY = window.scrollY; dirty = true; }, { passive: true });
  requestAnimationFrame(loop);
  // draw immediately (used by the theme switch so the new snapshot already has the right dots)
  return { redraw: () => { if (map) { draw(performance.now()); last = performance.now(); } } };
}

// Small halftone orb for the sidebar "model aktif" card.
export function drawOrb(canvas) {
  const ctx = canvas.getContext('2d');
  const n = canvas.width;
  const step = 5;
  ctx.fillStyle = '#e8eaed';
  for (let y = step / 2; y < n; y += step) {
    for (let x = step / 2; x < n; x += step) {
      const dx = (x - n * 0.56) / (n * 0.42); const dy = (y - n * 0.42) / (n * 0.42);
      const d = Math.sqrt(dx * dx + dy * dy);
      const light = Math.max(0, 1 - d) * (0.65 + 0.35 * Math.max(0, -dx - dy));
      const r = light * step * 0.55;
      if (r < 0.3) continue;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
}
