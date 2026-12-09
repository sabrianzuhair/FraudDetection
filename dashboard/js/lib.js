// Shared helpers: number formatting, escaping, tooltip, SVG line chart, cost model.

// Monochrome UI: light grey carries the data, orange marks fraud / money lost.
export const COLORS = {
  data: 'var(--data)',
  orange: '#e76624',
  steel: '#7fa7c9',
  sand: '#c9a86a',
  muted: '#8a9098',
};

export const MODEL_COLORS = {
  'XGBoost': COLORS.data,
  'Random Forest': COLORS.orange,
  'Logistic Regression': COLORS.steel,
  'Naive Bayes': COLORS.sand,
};

// ---------- formatting (Indonesian locale: 1.234,5) ----------
export const num = (n, digits = 0) =>
  Number(n).toLocaleString('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const pct = (n, digits = 1) => `${num(n, digits)}%`;
export const usd = (n) => `$${num(Math.round(n))}`;
export const usdShort = (n) => {
  const abs = Math.abs(n);
  if (abs >= 1e6) return `$${num(n / 1e6, 2)} jt`;
  if (abs >= 1e3) return `$${num(Math.round(n / 1e3))}K`;
  return usd(n);
};

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESCAPES[c]);

// Tooltip text: lines separated by "|"; first line is the title.
export const tip = (...lines) => esc(lines.join('|'));

export function installTooltip(tipEl) {
  const show = (target, x, y) => {
    const [title, ...rest] = target.dataset.tip.split('|');
    tipEl.innerHTML = `<b>${esc(title)}</b>${rest.map((l) => `<br><span>${esc(l)}</span>`).join('')}`;
    tipEl.hidden = false;
    const { width, height } = tipEl.getBoundingClientRect();
    const left = Math.min(x + 14, window.innerWidth - width - 8);
    const top = y - height - 12 < 8 ? y + 16 : y - height - 12;
    tipEl.style.left = `${left}px`;
    tipEl.style.top = `${top}px`;
  };
  document.addEventListener('pointermove', (e) => {
    const target = e.target.closest?.('[data-tip]');
    if (target) show(target, e.clientX, e.clientY);
    else tipEl.hidden = true;
  });
  document.addEventListener('focusin', (e) => {
    const target = e.target.closest?.('[data-tip]');
    if (!target) return;
    const r = target.getBoundingClientRect();
    show(target, r.left + r.width / 2, r.top);
  });
  document.addEventListener('focusout', () => { tipEl.hidden = true; });
  window.addEventListener('scroll', () => { tipEl.hidden = true; }, { passive: true });
}

// ---------- SVG line chart (uniform viewBox, so circles and text keep their shape) ----------
export function lineChart({
  series, xDomain, yDomain, width = 640, height = 260,
  xTicks = [], yTicks = [], xFmt = String, yFmt = String,
  hits = [], marker = null, label = '',
}) {
  const pad = { l: 48, r: 12, t: 12, b: 28 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const sx = (x) => pad.l + ((x - xDomain[0]) / (xDomain[1] - xDomain[0])) * iw;
  const sy = (y) => pad.t + ih - ((Math.min(Math.max(y, yDomain[0]), yDomain[1]) - yDomain[0]) / (yDomain[1] - yDomain[0])) * ih;

  const grid = yTicks.map((t) =>
    `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${sy(t)}" y2="${sy(t)}"/>` +
    `<text x="${pad.l - 8}" y="${sy(t) + 4}" text-anchor="end">${esc(yFmt(t))}</text>`).join('');
  const xs = xTicks.map((t) =>
    `<text x="${sx(t)}" y="${height - 8}" text-anchor="middle">${esc(xFmt(t))}</text>`).join('');
  const lines = series.map((s) =>
    `<path class="line" pathLength="1" d="M${s.points.map(([x, y]) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join('L')}"
      fill="none" style="stroke: ${s.color}" stroke-width="${s.width ?? 2}" opacity="${s.opacity ?? 1}"
      stroke-linejoin="round" stroke-linecap="round"/>`).join('');
  const mark = marker == null ? '' :
    `<line x1="${sx(marker)}" x2="${sx(marker)}" y1="${pad.t}" y2="${pad.t + ih}" stroke="rgba(255,255,255,.6)" stroke-dasharray="4 4"/>`;
  // Hover targets: one invisible column per point, wider than the mark (crosshair-style).
  const step = hits.length > 1 ? iw / (hits.length - 1) : iw;
  const hitEls = hits.map((h) => `
    <rect class="hit" x="${sx(h.x) - step / 2}" y="${pad.t}" width="${step}" height="${ih}" data-tip="${h.tip}"/>
    <circle class="hover-dot" cx="${sx(h.x)}" cy="${sy(h.y)}" r="4.5" style="fill: ${h.color || COLORS.data}; stroke: var(--ground)" stroke-width="2" opacity="0" pointer-events="none"/>`).join('');

  return `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">
    ${grid}
    <line class="axis" x1="${pad.l}" x2="${width - pad.r}" y1="${pad.t + ih}" y2="${pad.t + ih}"/>
    ${xs}${lines}${mark}${hitEls}
  </svg>`;
}

// Draw a line chart at the container's real pixel width so text and strokes stay at their CSS size.
export function drawLineChart(el, options) {
  el.innerHTML = lineChart({ ...options, width: Math.max(320, Math.round(el.clientWidth || 640)) });
}

// ---------- cost model (same definition as notebook 05) ----------
// total cost = fraud missed ($) + alerts × cost per alert + false positives × cost per false alarm
export const totalCost = ({ alerts, fp, missed }, costAlert, costFp) => missed + alerts * costAlert + fp * costFp;

export function thresholdRow(row) {
  const [t, tp, fp, fn, missed] = row;
  return { t, tp, fp, fn, missed, alerts: tp + fp };
}

export function bestThreshold(valRows, costAlert, costFp) {
  let best = 0;
  let bestCost = Infinity;
  valRows.forEach((row, i) => {
    const c = totalCost(thresholdRow(row), costAlert, costFp);
    if (c < bestCost) { bestCost = c; best = i; }
  });
  return best; // index into the threshold grid (0 → 0.01)
}

// Sequential colour on the dark ground: brighter = higher.
// Sequential scale in the theme's data colour: stronger = higher. Works in both themes.
export const heatColor = (v, max) => `rgba(var(--data-rgb),${(0.05 + 0.95 * Math.pow(Math.max(v, 0) / max, 0.6)).toFixed(2)})`;
export const heatText = (v, max) => (0.05 + 0.95 * Math.pow(Math.max(v, 0) / max, 0.6) > 0.55 ? 'var(--on-solid)' : 'var(--text)');
