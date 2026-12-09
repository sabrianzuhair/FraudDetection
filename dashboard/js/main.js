// Entry point: background, sidebar, motion, and hash routing (#/page or #/page/section).
import { installTooltip } from './lib.js';
import { startHalftone, drawOrb } from './background.js';
import { watchCounts, resetCounts, prepareReveal, installGlassLight, installRangeFill, fillRange, watchSegments } from './motion.js';
import { createNav, watchSections } from './nav.js';
import * as overview from './pages/overview.js';
import * as patterns from './pages/patterns.js';
import * as model from './pages/model.js';
import * as impact from './pages/impact.js';
import * as simulator from './pages/simulator.js';

const PAGES = { overview, patterns, model, impact, simulator };
const app = document.getElementById('app');

const halftone = startHalftone(document.getElementById('halftone'), 'assets/halftone.png');
drawOrb(document.getElementById('notice-dots'));
installTooltip(document.getElementById('tip'));
installGlassLight();
installRangeFill();
watchCounts(app);
watchSegments(app);

// ---------- theme switch: the new theme grows as a circle from the button ----------
const themeButton = document.getElementById('theme');
function labelThemeButton() {
  const light = document.documentElement.dataset.theme === 'light';
  themeButton.setAttribute('aria-label', light ? 'Ganti ke mode gelap' : 'Ganti ke mode terang');
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('fd-theme', theme); } catch { /* private mode */ }
  labelThemeButton();
  halftone.redraw();
}
themeButton.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduce) { applyTheme(next); return; }
  const r = themeButton.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const transition = document.startViewTransition(() => applyTheme(next));
  transition.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 900, easing: 'cubic-bezier(0.7, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
    );
  });
});
labelThemeButton();

const nav = createNav({
  layout: document.getElementById('layout'),
  menu: document.getElementById('menu'),
  pill: document.getElementById('menu-hover'),
  collapseButton: document.getElementById('collapse'),
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let currentPage = null;

function parseHash() {
  const [page, section] = location.hash.replace(/^#\/?/, '').split('/');
  return { page: PAGES[page] ? page : 'overview', section };
}

function scrollToSection(section) {
  document.getElementById(`sec-${section}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function show(data, { first = false } = {}) {
  const { page, section } = parseHash();
  if (page === currentPage) {
    if (section) scrollToSection(section); else window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if (!first) {
    app.classList.add('is-leaving');
    await wait(180);
  }
  currentPage = page;
  resetCounts();
  app.innerHTML = '';
  PAGES[page].render(app, data);
  document.title = `${PAGES[page].title} · Fraud Detection Dashboard`;
  nav.setRoute(page);
  app.querySelectorAll('input[type="range"]').forEach(fillRange);
  window.scrollTo({ top: 0, behavior: 'instant' });
  prepareReveal(app);
  watchSections(app, (sec) => nav.setSection(sec));
  app.classList.remove('is-leaving');
  if (section) setTimeout(() => scrollToSection(section), 80);
  if (!first) app.focus({ preventScroll: true });
}

async function start() {
  try {
    const res = await fetch('data/dashboard.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    window.addEventListener('hashchange', () => show(data));
    show(data, { first: true });
  } catch (err) {
    app.innerHTML = `<p class="error">Data dashboard tidak bisa dimuat (${err.message}).
      Buka lewat web server, misalnya <code>python -m http.server</code> di folder <code>dashboard/</code>,
      bukan langsung sebagai file.</p>`;
  }
}

start();
