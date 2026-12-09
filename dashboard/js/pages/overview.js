import { replay } from '../motion.js';
import { num, pct, usdShort, tip, drawLineChart, bestThreshold, thresholdRow, totalCost } from '../lib.js';

export const title = 'Overview';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const PERIODS = [
  { id: 'all', label: 'Semua', range: 'Jan 2019 – Des 2020' },
  { id: '2019', label: '2019', range: 'Jan – Des 2019' },
  { id: '2020', label: '2020', range: 'Jan – Des 2020' },
];
const monthName = (ym) => { const [y, m] = ym.split('-'); return `${MONTHS[+m - 1]} ${y}`; };

function findings(data) {
  const hours = data.dims.hour;
  const totalFraud = hours.reduce((a, r) => a + r[2], 0);
  const nightFraud = hours.filter((r) => +r[0] >= 22 || +r[0] < 4).reduce((a, r) => a + r[2], 0);
  const cats = [...data.dims.category].sort((a, b) => b[4] - a[4]);
  const totalLoss = cats.reduce((a, r) => a + r[4], 0);
  const top4 = cats.slice(0, 4);
  const nightBig = data.night_amount[1][7]; // malam × $800–1K
  return [
    { value: pct(nightFraud / totalFraud * 100, 0), text: 'kasus fraud terjadi pukul 22:00–03:59', sec: 'heat' },
    { value: pct(top4.reduce((a, r) => a + r[4], 0) / totalLoss * 100, 0), text: `kerugian berasal dari 4 kategori: ${top4.map((r) => r[0]).join(', ')}`, sec: 'dims' },
    { value: pct(nightBig, 1), text: 'transaksi malam hari bernominal $800–1.000 adalah fraud', sec: 'combo' },
  ];
}

export function render(root, data) {
  let period = 'all';
  const rows = data.monthly;
  const splitIndex = rows.findIndex((r) => r[0] === data.split_month);

  // Model summary at the default cost assumptions ($5 per alert, $20 per false alarm).
  const best = thresholdRow(data.thr_test[bestThreshold(data.thr_val, 5, 20)]);
  const saving = data.test.fraud_amt - totalCost(best, 5, 20);

  root.innerHTML = `
    <header class="page-head head-row">
      <div>
        <div class="eyebrow">Overview</div>
        <h1>Fraud kecil dari jumlah, besar dari nilai uang</h1>
      </div>
      <div class="seg glass" role="group" aria-label="Pilih periode" id="periods">
        ${PERIODS.map((p) => `<button type="button" data-period="${p.id}">${p.label}</button>`).join('')}
      </div>
    </header>

    <section class="glass glass--raised kpis" aria-label="Indikator utama" id="kpis"></section>

    <div class="row">
      <section class="glass panel" style="flex: 3 1 560px" aria-label="Tren bulanan">
        <div class="panel__head">
          <h2>Transaksi fraud per bulan</h2>
          <span class="panel__sub" style="margin: 0">Arahkan kursor ke bar untuk detail</span>
        </div>
        <div id="month-bars" style="position: relative; margin-top: 20px"></div>
        <h2 style="margin-top: 28px">Fraud rate per bulan</h2>
        <div id="rate-line" style="margin-top: 8px"></div>
      </section>

      <div class="col" style="flex: 2 1 320px">
        <section class="glass panel" aria-label="Temuan utama">
          <h2>Temuan utama</h2>
          <div style="margin-top: 4px">
            ${findings(data).map((f) => `
              <a class="finding" href="#/patterns/${f.sec}">
                <span class="finding__num num">${f.value}</span>
                <span class="finding__text">${f.text}</span>
                <svg class="finding__arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
              </a>`).join('')}
          </div>
        </section>

        <section class="glass glass--light panel" aria-label="Ringkasan model">
          <div class="eyebrow">Model terpilih · XGBoost</div>
          <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-top: 14px">
            <div><div class="big num" style="font-size: 26px">${pct(best.tp / (best.tp + best.fn) * 100)}</div><div class="stat-label">fraud tertangkap</div></div>
            <div><div class="big num" style="font-size: 26px">${usdShort(saving)}</div><div class="stat-label">dihemat dalam ${data.test.days} hari</div></div>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 8px 18px; margin-top: 16px; font-size: 14px">
            <a href="#/model">Lihat performa model →</a>
            <a href="#/impact">Lihat business impact →</a>
          </div>
        </section>
      </div>
    </div>

    <p class="footnote">Sumber: Credit Card Transactions Fraud Detection Dataset (Kaggle), data simulasi.
      Periode train Jan 2019 – Jun 2020, test Jun – Des 2020.</p>`;

  const inPeriod = (ym) => period === 'all' || ym.startsWith(period);

  function update() {
    root.querySelectorAll('[data-period]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.period === period)));

    const sel = rows.filter((r) => inPeriod(r[0]));
    const sum = (i) => sel.reduce((a, r) => a + r[i], 0);
    const trx = sum(1); const fraud = sum(2); const loss = sum(3); const amt = sum(4);
    const range = PERIODS.find((p) => p.id === period).range;
    root.querySelector('#kpis').innerHTML = `
      <div class="kpi"><div class="kpi__label">Total transaksi</div>
        <div class="kpi__value num">${num(trx)}</div><div class="kpi__note">${range}</div></div>
      <div class="kpi"><div class="kpi__label">Transaksi fraud</div>
        <div class="kpi__value num">${num(fraud)}</div>
        <div class="kpi__note">fraud rate <span class="num is-fraud" style="font-weight: 600">${pct(fraud / trx * 100, 2)}</span></div></div>
      <div class="kpi"><div class="kpi__label">Kerugian fraud</div>
        <div class="kpi__value num is-fraud">${usdShort(loss)}</div>
        <div class="kpi__note"><span class="num">${pct(loss / amt * 100, 2)}</span> dari total nilai transaksi</div></div>
      <div class="kpi"><div class="kpi__label">Nominal rata-rata</div>
        <div class="kpi__pair" style="margin-top: 8px">
          <div><div class="kpi__value num is-fraud" style="margin: 0">$${num(loss / fraud)}</div><div class="kpi__note">fraud</div></div>
          <div><div class="kpi__value num" style="margin: 0">$${num((amt - loss) / (trx - fraud))}</div><div class="kpi__note">normal</div></div>
        </div></div>`;

    const maxF = Math.max(...rows.map((r) => r[2]));
    const splitLeft = (splitIndex + 0.5) / rows.length * 100;
    root.querySelector('#month-bars').innerHTML = `
      <div class="cols" style="height: 190px">
        ${rows.map((r, i) => `
          <div class="cols__item" style="--i: ${i}" data-tip="${tip(monthName(r[0]), `${num(r[2])} fraud dari ${num(r[1])} transaksi`, `fraud rate ${pct(r[2] / r[1] * 100, 2)}`, `kerugian ${usdShort(r[3])}`)}">
            <div class="cols__bar${inPeriod(r[0]) ? '' : ' cols__bar--off'}" style="--i: ${i}; height: ${r[2] / maxF * 180}px"></div>
          </div>`).join('')}
      </div>
      <div aria-hidden="true" style="position: absolute; left: ${splitLeft}%; top: -8px; height: 198px; border-left: 1px dashed rgba(255,255,255,.3)"></div>
      <div style="position: absolute; left: calc(${splitLeft}% + 6px); top: -12px; font-size: 11px; color: #9aa5b1">data test →</div>
      <div class="cols__labels">${rows.map((r, i) => `<div>${i % 3 === 0 ? monthName(r[0]).replace(/ 20(\d\d)$/, ' $1') : ''}</div>`).join('')}</div>`;

    const rates = rows.map((r, i) => [i, r[2] / r[1] * 100]);
    drawLineChart(root.querySelector('#rate-line'), {
      series: [{ points: rates, color: 'var(--data)' }],
      xDomain: [0, rows.length - 1], yDomain: [0, 1.2], height: 200,
      yTicks: [0, 0.4, 0.8, 1.2], yFmt: (v) => pct(v, 1),
      xTicks: rows.map((_, i) => i).filter((i) => i % 3 === 0), xFmt: (i) => monthName(rows[i][0]).replace(/ 20(\d\d)$/, ' $1'),
      hits: rates.map(([i, v]) => ({ x: i, y: v, tip: tip(monthName(rows[i][0]), `fraud rate ${pct(v, 2)}`) })),
      label: 'Fraud rate bulanan antara 0,18% dan 1,04%',
    });
  }

  root.querySelector('#periods').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-period]');
    if (!btn) return;
    if (btn.dataset.period === period) return;
    period = btn.dataset.period;
    update();
    replay(root.querySelector('#month-bars'));
  });
  update();
}
