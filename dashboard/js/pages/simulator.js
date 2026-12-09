import { num, pct, esc } from '../lib.js';

export const title = 'Simulator';

const PRESETS = [
  { label: 'Pola fraud tipikal', values: { amt: 920, hour: 23, cat: 'shopping_net', ratio: '>10×', gap: '<15 mnt' } },
  { label: 'Makan malam biasa', values: { amt: 64, hour: 22, cat: 'food_dining', ratio: '0,5–1×', gap: '3–6 jam' } },
  { label: 'Belanja siang besar', values: { amt: 650, hour: 14, cat: 'travel', ratio: '3–5×', gap: '>24 jam' } },
];
// Decision tiers are illustrative for the dashboard, not a tuned policy.
const TIERS = [
  { min: 10, cls: 'high', label: 'Risiko tinggi', action: 'Tahan transaksi, hubungi nasabah',
    icon: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>', stroke: '#ff8a8b' },
  { min: 1, cls: 'mid', label: 'Risiko sedang', action: 'Minta verifikasi (OTP/SMS)',
    icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16v.5"/>', stroke: '#fbb315' },
  { min: -1, cls: 'low', label: 'Risiko rendah', action: 'Loloskan transaksi',
    icon: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>', stroke: '#3ccf55' },
];

export function render(root, data) {
  const avg = data.overall_rate;
  const dims = data.dims;
  let form = { ...PRESETS[0].values };
  const maxRate = Math.max(...data.night_amount.flat());

  const options = (list, selected, labelOf = (v) => v) =>
    list.map((v) => `<option value="${esc(v)}"${String(v) === String(selected) ? ' selected' : ''}>${esc(labelOf(v))}</option>`).join('');

  root.innerHTML = `
    <header class="page-head">
      <div class="eyebrow">Simulator Transaksi</div>
      <h1>Seberapa berisiko transaksi ini?</h1>
      <p class="lede">Isi detail transaksi atau pilih contoh. Setiap faktor dibandingkan dengan fraud rate historisnya
        di ${num(dims.hour.reduce((a, r) => a + r[1], 0))} transaksi data train.</p>
    </header>

    <div class="row" style="align-items: flex-start">
      <section class="glass panel" style="flex: 1 1 320px" aria-label="Detail transaksi">
        <h2>Detail transaksi</h2>
        <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px" id="presets">
          ${PRESETS.map((p, i) => `<button type="button" class="btn preset" data-preset="${i}" aria-pressed="${i === 0}">${esc(p.label)}</button>`).join('')}
        </div>
        <form id="sim-form" class="col" style="gap: 16px; margin-top: 20px" onsubmit="return false">
          <div class="field"><label for="amt">Nominal (USD)</label>
            <input id="amt" name="amt" class="input num" type="number" min="1" max="30000" step="1" inputmode="decimal"></div>
          <div class="field"><label for="hour">Jam transaksi</label>
            <select id="hour" name="hour" class="input">${options([...Array(24).keys()], form.hour, (h) => `${String(h).padStart(2, '0')}:00`)}</select></div>
          <div class="field"><label for="cat">Kategori merchant</label>
            <select id="cat" name="cat" class="input">${options(dims.category.map((r) => r[0]).sort(), form.cat)}</select></div>
          <div class="field"><label for="ratio">Nominal dibanding rata-rata kartu</label>
            <select id="ratio" name="ratio" class="input">${options(dims.ratio.map((r) => r[0]), form.ratio)}</select></div>
          <div class="field"><label for="gap">Jeda dari transaksi sebelumnya</label>
            <select id="gap" name="gap" class="input">${options(dims.gap.map((r) => r[0]), form.gap)}</select></div>
        </form>
      </section>

      <div class="col" style="flex: 2 1 460px">
        <section class="glass glass--raised panel" aria-label="Hasil penilaian" aria-live="polite" id="result"></section>
        <section class="glass panel" aria-label="Faktor yang dinilai">
          <h2>Faktor yang dinilai</h2>
          <p class="panel__sub">Fraud rate historis tiap faktor sendiri-sendiri. Garis putus-putus = rata-rata ${pct(avg, 2)}.</p>
          <div id="factors" class="col" style="gap: 14px; margin-top: 16px"></div>
        </section>
      </div>
    </div>

    <p class="footnote">Skor di halaman ini adalah fraud rate historis kombinasi jam malam × nominal (tabel di halaman Pola Fraud),
      bukan output model XGBoost. Batas keputusan (≥ 10% tahan, 1–10% verifikasi, &lt; 1% loloskan) adalah ilustrasi.</p>`;

  const $ = (sel) => root.querySelector(sel);
  const formEl = $('#sim-form');

  function fillForm() {
    formEl.amt.value = form.amt;
    formEl.hour.value = form.hour;
    formEl.cat.value = form.cat;
    formEl.ratio.value = form.ratio;
    formEl.gap.value = form.gap;
  }

  function update() {
    const amt = Math.max(0, Number(form.amt) || 0);
    let bucket = data.amount_edges.findIndex((edge) => amt < edge);
    if (bucket < 0) bucket = data.amount_edges.length;
    const hour = Number(form.hour);
    const night = hour >= 22 || hour < 4;
    const rate = data.night_amount[night ? 1 : 0][bucket];
    const tier = TIERS.find((t) => rate >= t.min);
    const meter = rate <= 0 ? 0 : Math.min(100, Math.log10(rate * 10 + 1) / Math.log10(maxRate * 10 + 1) * 100);
    const find = (list, key) => list.find((r) => r[0] === key) || list[0];

    $('#result').innerHTML = `
      <div style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px; align-items: flex-start">
        <div>
          <div class="stat-label" style="font-size: 13px">Fraud rate historis untuk ${night ? 'malam hari' : 'siang hari'} × ${esc(dims.amount[bucket][0])}</div>
          <div class="big num" style="font-size: 60px; margin-top: 8px">${pct(rate, 1)}</div>
          <div class="stat-label" style="margin-top: 8px; font-size: 13px">
            ${rate > 0 ? `<span class="num" style="color: #fff">${num(rate / avg, 1)}×</span> rata-rata keseluruhan` : 'tidak ada fraud di kelompok ini'}</div>
        </div>
        <div class="chip chip--${tier.cls}">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${tier.stroke}" stroke-width="2" aria-hidden="true">${tier.icon}</svg>
          <div><strong>${tier.label}</strong><small>${tier.action}</small></div>
        </div>
      </div>
      <div class="meter" style="margin-top: 24px" role="img" aria-label="Posisi risiko pada skala logaritmik">
        <div class="meter__fill" style="width: ${meter}%"></div>
      </div>
      <div style="display: flex; justify-content: space-between; margin-top: 6px" class="field__hint num">
        <span>0%</span><span>1%</span><span>10%</span><span>${pct(maxRate, 0)}</span></div>`;

    const factors = [
      ['Nominal', `$${num(amt)} (${dims.amount[bucket][0]})`, dims.amount[bucket][3]],
      ['Jam', `${String(hour).padStart(2, '0')}:00${night ? ' · malam' : ''}`, dims.hour[hour][3]],
      ['Kategori', form.cat, find(dims.category, form.cat)[3]],
      ['Nominal vs rata-rata kartu', form.ratio, find(dims.ratio, form.ratio)[3]],
      ['Jeda dari transaksi sebelumnya', form.gap, find(dims.gap, form.gap)[3]],
    ];
    const fmax = Math.max(...factors.map((f) => f[2]), avg * 2);
    $('#factors').innerHTML = factors.map(([name, value, r]) => {
      const level = r >= avg * 2 ? 'high' : r <= avg / 2 ? 'low' : 'normal';
      const word = { high: 'tinggi', low: 'rendah', normal: 'normal' }[level];
      return `
        <div class="factor">
          <div><div class="factor__name">${name}</div><div class="factor__value">${esc(value)}</div></div>
          <div class="factor__track"><div class="factor__fill" style="width: ${r / fmax * 100}%"></div>
            <div class="avg-line" style="left: ${avg / fmax * 100}%"></div></div>
          <div class="cell-num num">${pct(r, 2)}</div>
          <div class="tag tag--${level}">${word}</div>
        </div>`;
    }).join('');
  }

  formEl.addEventListener('input', (e) => {
    const { name, value } = e.target;
    if (!name) return;
    form = { ...form, [name]: name === 'amt' || name === 'hour' ? Number(value) : value };
    root.querySelectorAll('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    update();
  });
  $('#presets').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (!btn) return;
    form = { ...PRESETS[+btn.dataset.preset].values };
    root.querySelectorAll('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    fillForm();
    update();
  });

  fillForm();
  update();
}
