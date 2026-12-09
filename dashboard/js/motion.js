// Motion helpers: count-up numbers, reveal-on-scroll, cursor light on glass, range fill.

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- count-up ----------
// Every element matching COUNTED animates its numbers: from 0 the first time it scrolls into view,
// from its previous value when a page re-renders it (sliders, tabs).
const COUNTED = '.kpi__value, .big, .finding__num, .cm__cell b, .cell-num, .t td.num, .cols__top, .heat-chip';
const NUMBER = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/g; // Indonesian format: 1.234.567,89
const lastValues = new Map();   // element key → numbers last shown
const counted = new WeakSet();  // one animation per element, even if several mutation records list it
const waitingForReveal = new Map(); // reveal element → [start functions]

const parseToken = (tok) => ({
  value: parseFloat(tok.replace(/\./g, '').replace(',', '.')),
  decimals: (tok.split(',')[1] || '').length,
  grouped: tok.includes('.'),
});
const formatToken = (value, tok) => value.toLocaleString('id-ID', {
  minimumFractionDigits: tok.decimals, maximumFractionDigits: tok.decimals, useGrouping: tok.grouped,
});
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));

function keyOf(el) {
  const host = el.parentElement?.closest('[id]');
  if (!host) return null;
  return `${host.id}:${[...host.querySelectorAll(COUNTED)].indexOf(el)}`;
}

function countUp(el) {
  if (counted.has(el) || el.childElementCount > 0) return;
  counted.add(el);
  const text = el.textContent;
  const tokens = text.match(NUMBER);
  if (!tokens) return;
  const targets = tokens.map(parseToken);
  const pieces = text.split(NUMBER);
  const key = keyOf(el);
  const previous = key ? lastValues.get(key) : undefined;
  if (key) lastValues.set(key, targets.map((t) => t.value));
  const from = previous && previous.length === targets.length ? previous : targets.map(() => 0);
  if (reduceMotion || from.every((v, i) => v === targets[i].value)) return;

  const show = (values) => {
    el.textContent = pieces.map((p, i) => p + (i < targets.length ? formatToken(values[i], targets[i]) : '')).join('');
  };
  const duration = previous ? 500 : 1400;
  const start = () => {
    const t0 = performance.now();
    const step = () => {
      if (!el.isConnected) return;
      // performance.now(), not the rAF timestamp: that one can be earlier than t0 and give negative progress
      const k = easeOutExpo(Math.min(1, Math.max(0, (performance.now() - t0) / duration)));
      show(targets.map((t, i) => from[i] + (t.value - from[i]) * k));
      if (k < 1) requestAnimationFrame(step);
      else el.textContent = text;
    };
    requestAnimationFrame(step);
    // if frames are throttled (background tab), still land on the real value
    setTimeout(() => { if (el.isConnected) el.textContent = text; }, duration + 150);
  };

  show(from);
  const hidden = el.closest('.reveal:not(.is-in)');
  if (hidden) {
    if (!waitingForReveal.has(hidden)) waitingForReveal.set(hidden, []);
    waitingForReveal.get(hidden).push(start);
  } else {
    start();
  }
}

export function resetCounts() { lastValues.clear(); waitingForReveal.clear(); }

export function watchCounts(root) {
  new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        if (node.matches(COUNTED)) countUp(node);
        node.querySelectorAll(COUNTED).forEach(countUp);
      });
    }
  }).observe(root, { childList: true, subtree: true });
}

// ---------- reveal on scroll ----------
let revealObserver;
export function prepareReveal(root) {
  revealObserver?.disconnect();
  const targets = root.querySelectorAll(':scope > .page-head, :scope > .glass, :scope > .row > *, :scope > .row > .col > *, :scope > .footnote');
  revealObserver = new IntersectionObserver((entries) => {
    let n = 0;
    entries.filter((e) => e.isIntersecting).forEach((e) => {
      const el = e.target;
      el.style.setProperty('--d', `${n++ * 90}ms`);
      el.classList.add('is-in');
      revealObserver.unobserve(el);
      (waitingForReveal.get(el) || []).forEach((start) => setTimeout(start, 120 + n * 90));
      waitingForReveal.delete(el);
      setTimeout(() => {
        // land every entrance animation, even if the browser throttled it
        el.getAnimations({ subtree: true }).forEach((a) => { if (a.playState === 'running') a.finish(); });
        el.classList.add('settled');
        el.style.removeProperty('--d');
      }, 1900);
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
  targets.forEach((el) => { el.classList.add('reveal'); revealObserver.observe(el); });
}

// ---------- cursor light on glass ----------
export function installGlassLight() {
  document.addEventListener('pointermove', (e) => {
    const panel = e.target.closest?.('.glass');
    if (!panel) return;
    const r = panel.getBoundingClientRect();
    panel.style.setProperty('--mx', `${e.clientX - r.left}px`);
    panel.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });
}

// ---------- segmented controls: a thumb that slides to the pressed button ----------
function placeThumb(seg, animate = true) {
  const on = seg.querySelector('button[aria-pressed="true"]');
  let thumb = seg.querySelector(':scope > .seg__thumb');
  if (!thumb) {
    thumb = document.createElement('span');
    thumb.className = 'seg__thumb no-anim';
    thumb.setAttribute('aria-hidden', 'true');
    seg.prepend(thumb);
    animate = false;
  }
  if (!on) { thumb.style.opacity = '0'; return; }
  thumb.classList.toggle('no-anim', !animate);
  thumb.style.opacity = '1';
  thumb.style.width = `${on.offsetWidth}px`;
  thumb.style.height = `${on.offsetHeight}px`;
  thumb.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
  if (!animate) requestAnimationFrame(() => thumb.classList.remove('no-anim'));
}

export function watchSegments(root) {
  new MutationObserver((mutations) => {
    const segs = new Set();
    for (const m of mutations) {
      if (m.type === 'attributes') { const seg = m.target.closest('.seg'); if (seg) segs.add(seg); }
      m.addedNodes?.forEach((n) => {
        if (n.nodeType !== 1) return;
        if (n.matches('.seg')) segs.add(n);
        n.querySelectorAll('.seg').forEach((s) => segs.add(s));
      });
    }
    segs.forEach((seg) => placeThumb(seg));
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  // fonts change button widths: re-measure without animating
  document.fonts?.ready.then(() => root.querySelectorAll('.seg').forEach((s) => placeThumb(s, false)));
  window.addEventListener('resize', () => root.querySelectorAll('.seg').forEach((s) => placeThumb(s, false)));
}

// ---------- replay entrance animation after a tab / filter switch ----------
export function replay(el) {
  el.classList.remove('replay');
  void el.offsetWidth;
  el.classList.add('replay');
}

// ---------- range inputs: filled track ----------
export function fillRange(input) {
  const min = +input.min || 0; const max = +input.max || 100;
  input.style.setProperty('--fill', `${((+input.value - min) / (max - min)) * 100}%`);
}
export function installRangeFill() {
  document.addEventListener('input', (e) => { if (e.target.type === 'range') fillRange(e.target); });
}
