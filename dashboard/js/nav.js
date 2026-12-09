// Curved glass sidebar: sliding hover pill, expandable sub-menus (scroll to sections),
// collapse to an icon rail, scroll-spy for the active section.

const ICONS = {
  overview: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
  patterns: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  model: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/>',
  impact: '<path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  simulator: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',
};

export const ROUTES = [
  { id: 'overview', label: 'Overview', subs: [] },
  { id: 'patterns', label: 'Pola Fraud', subs: [['dims', 'Per dimensi'], ['heat', 'Hari × jam'], ['card', 'Perilaku kartu'], ['combo', 'Malam × nominal'], ['state', 'Per state']] },
  { id: 'model', label: 'Performa Model', subs: [['compare', 'Perbandingan model'], ['pr', 'Kurva PR & SHAP'], ['threshold', 'Simulasi threshold']] },
  { id: 'impact', label: 'Business Impact', subs: [['cost', 'Asumsi & hasil'], ['approaches', 'Perbandingan biaya'], ['blocking', 'Blokir kartu']] },
  { id: 'simulator', label: 'Simulator', subs: [] },
];

const chevron = '<svg class="menu__chev fade-label" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

export function createNav({ layout, menu, pill, collapseButton }) {
  menu.insertAdjacentHTML('beforeend', ROUTES.map((r) => `
    <div class="menu__group">
      <a class="menu__item" href="#/${r.id}" data-route="${r.id}" data-rail-tip="${r.label}"${r.subs.length ? ' aria-expanded="false"' : ''}>
        <span class="menu__icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[r.id]}</svg></span>
        <span class="menu__label fade-label">${r.label}</span>
        ${r.subs.length ? chevron : ''}
      </a>
      ${r.subs.length ? `<div class="submenu" data-for="${r.id}"><ul>
        ${r.subs.map(([sec, label]) => `<li><a href="#/${r.id}/${sec}" data-sec="${sec}">${label}</a></li>`).join('')}
      </ul></div>` : ''}
    </div>`).join(''));

  let route = null;

  // --- hover pill that slides between items ---
  function movePill(target) {
    const m = menu.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    pill.style.transform = `translate(${r.left - m.left - 6}px, ${r.top - m.top + menu.scrollTop}px)`;
    pill.style.width = `${r.width}px`;
    pill.style.height = `${r.height}px`;
    pill.style.right = 'auto';
    pill.classList.add('on');
  }
  menu.addEventListener('pointerover', (e) => {
    const item = e.target.closest('.menu__item, .submenu a');
    if (item && menu.contains(item)) movePill(item);
  });
  menu.addEventListener('pointerleave', () => pill.classList.remove('on'));
  menu.addEventListener('transitionend', (e) => {
    if (e.propertyName === 'height' && e.target.classList.contains('open')) e.target.style.height = 'auto';
  });

  // --- sub-menus ---
  function setOpen(id, open) {
    const parent = menu.querySelector(`.menu__item[data-route="${id}"]`);
    const sub = menu.querySelector(`.submenu[data-for="${id}"]`);
    if (!sub) return;
    if (sub.classList.contains('open') !== open) {
      // animate between pixel heights, then let an open menu size itself (fonts may still be loading)
      sub.style.height = `${sub.getBoundingClientRect().height}px`;
      void sub.offsetHeight;
      sub.style.height = open ? `${sub.firstElementChild.scrollHeight}px` : '0px';
      sub.classList.toggle('open', open);
      clearTimeout(sub.autoTimer);
      if (open) sub.autoTimer = setTimeout(() => { if (sub.classList.contains('open')) sub.style.height = 'auto'; }, 500);
    }
    parent.setAttribute('aria-expanded', String(open));
    sub.querySelectorAll('a').forEach((a) => { a.tabIndex = open ? 0 : -1; });
  }
  menu.addEventListener('click', (e) => {
    const item = e.target.closest('.menu__item[data-route]');
    if (!item || item.dataset.route !== route || layout.classList.contains('is-rail')) return;
    // already on this page: the parent toggles its sub-menu instead of reloading
    const sub = menu.querySelector(`.submenu[data-for="${route}"]`);
    if (!sub) return;
    e.preventDefault();
    setOpen(route, !sub.classList.contains('open'));
  });

  // --- collapse to rail ---
  function setRail(on) {
    layout.classList.toggle('is-rail', on);
    collapseButton.setAttribute('aria-expanded', String(!on));
    collapseButton.setAttribute('aria-label', on ? 'Lebarkan sidebar' : 'Ciutkan sidebar');
    document.querySelectorAll('[data-rail-tip]').forEach((el) => {
      if (on) el.dataset.tip = el.dataset.railTip; else delete el.dataset.tip;
    });
    pill.classList.remove('on');
    try { localStorage.setItem('fd-rail', on ? '1' : '0'); } catch { /* private mode */ }
  }
  collapseButton.addEventListener('click', () => setRail(!layout.classList.contains('is-rail')));
  try { if (localStorage.getItem('fd-rail') === '1') setRail(true); } catch { /* ignore */ }

  return {
    setRoute(id) {
      route = id;
      menu.querySelectorAll('.menu__item[data-route]').forEach((a) => {
        if (a.dataset.route === id) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      ROUTES.forEach((r) => setOpen(r.id, r.id === id));
      this.setSection(null);
    },
    setSection(sec) {
      menu.querySelectorAll('.submenu a').forEach((a) => {
        a.classList.toggle('is-active', a.closest('.submenu').dataset.for === route && a.dataset.sec === sec);
      });
    },
  };
}

// Scroll-spy: tell the nav which section is in the middle of the viewport.
let spy;
export function watchSections(root, onChange) {
  spy?.disconnect();
  spy = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) onChange(e.target.id.replace('sec-', '')); });
  }, { rootMargin: '-40% 0px -55% 0px' });
  root.querySelectorAll('[id^="sec-"]').forEach((el) => spy.observe(el));
}
