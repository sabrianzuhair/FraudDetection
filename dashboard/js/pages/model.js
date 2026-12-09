import { num, pct, tip, esc, lineChart, drawLineChart, thresholdRow, MODEL_COLORS } from '../lib.js';
import { fillRange } from '../motion.js';

export const title = 'Performa Model';

// Plain-language names for the model features shown in the SHAP chart.
const FEATURE_NAMES = {
  amt: 'Nominal transaksi',
  amt_sum_24h: 'Total belanja 24 jam',
  category: 'Kategori merchant',
  card_trx_count_prev: 'Jumlah transaksi kartu sebelumnya',
  is_night: 'Jam malam (22–03)',
  trx_count_7d: 'Jumlah transaksi 7 hari',
  hour: 'Jam transaksi',
  time_since_last_trx_h: 'Jeda dari transaksi sebelumnya',
  amt_ratio_card_avg: 'Nominal ÷ rata-rata kartu',
  trx_count_24h: 'Jumlah transaksi 24 jam',
  amt_sum_7d: 'Total belanja 7 hari',
  card_amt_mean_prev: 'Rata-rata nominal kartu',
  age: 'Umur nasabah',
  trx_count_1h: 'Jumlah transaksi 1 jam',
  amt_sum_1h: 'Total belanja 1 jam',
  day_of_week: 'Hari dalam minggu',
  month: 'Bulan',
  distance_km: 'Jarak nasabah–merchant',
  city_pop: 'Populasi kota',
  gender: 'Gender',
  is_weekend: 'Akhir pekan',
  log_amt: 'Log nominal',
};

const F1_INDEX = (rows) => rows.reduce((best, r, i) => {
  const { tp, fp, fn } = thresholdRow(r);
  const f1 = (2 * tp) / (2 * tp + fp + fn);
  return f1 > best.f1 ? { i, f1 } : best;
}, { i: 0, f1: -1 }).i;

export function render(root, data) {
  const rows = data.thr_test;
  const defaultIndex = F1_INDEX(data.thr_val); // threshold chosen on validation, as in notebook 04
  let index = defaultIndex;
  let focus = 'XGBoost';
  const headline = thresholdRow(rows[defaultIndex]);

  root.innerHTML = `
    <header class="page-head">
      <div class="eyebrow">Performa Model</div>
      <h1>XGBoost menangkap ${pct(headline.tp / (headline.tp + headline.fn) * 100, 0)} fraud dengan hanya ${num(headline.fp)} alarm palsu</h1>
      <p class="lede">Evaluasi di data test (${num(data.test.n)} transaksi, Jun–Des 2020) yang tidak pernah
        dilihat model saat training. Accuracy tidak dipakai: menebak “normal” untuk semua transaksi sudah 99,6% akurat.</p>
    </header>

    <section class="glass panel" id="sec-compare" aria-label="Perbandingan model">
      <h2>Perbandingan empat model</h2>
      <p class="panel__sub">Klik baris untuk menyorot kurvanya. Threshold tiap model dipilih di data validation (F1 maksimum).</p>
      <div class="scroll-x" style="margin-top: 10px">
        <table class="t" id="model-table">
          <thead><tr>
            <th scope="col" style="width: 26%">Model</th>
            <th scope="col">PR-AUC</th><th scope="col">Precision</th><th scope="col">Recall</th>
            <th scope="col">F1</th><th scope="col">$ fraud tertangkap</th>
          </tr></thead>
          <tbody>
            ${data.models.map((m) => `
              <tr data-model="${esc(m.name)}" tabindex="0" style="cursor: pointer">
                <th scope="row" style="font-weight: 500"><span class="swatch" style="background: ${MODEL_COLORS[m.name]}"></span>${esc(m.name)}</th>
                <td class="num">${num(m.pr_auc, 3)}</td><td class="num">${pct(m.precision * 100)}</td>
                <td class="num">${pct(m.recall * 100)}</td><td class="num">${num(m.f1, 3)}</td>
                <td class="num">${pct(m.amount_caught_pct)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <div class="row">
      <section class="glass panel" id="sec-pr" style="flex: 3 1 520px" aria-label="Kurva precision-recall">
        <div class="panel__head">
          <h2>Kurva precision–recall</h2>
          <div class="legend">${data.models.map((m) => `<span><i style="background: ${MODEL_COLORS[m.name]}"></i>${esc(m.name)}</span>`).join('')}</div>
        </div>
        <p class="panel__sub">Sumbu datar = recall, sumbu tegak = precision. Semakin dekat ke pojok kanan atas, semakin baik. Tebakan acak = garis datar di ${pct(data.test.fraud / data.test.n * 100, 2)}.</p>
        <div id="pr-chart" style="margin-top: 12px"></div>
      </section>

      <section class="glass panel" style="flex: 2 1 340px" aria-label="Faktor terpenting">
        <h2>Faktor paling berpengaruh</h2>
        <p class="panel__sub">Rata-rata |SHAP| dari 30.000 transaksi test: seberapa besar tiap fitur menggeser skor model.</p>
        <div id="shap" style="margin-top: 14px; display: flex; flex-direction: column; gap: 8px"></div>
      </section>
    </div>

    <section class="glass glass--raised panel" id="sec-threshold" aria-label="Simulasi threshold XGBoost">
      <div class="panel__head">
        <div>
          <h2>Geser threshold XGBoost</h2>
          <p class="panel__sub">Transaksi dengan skor ≥ threshold ditandai fraud. Threshold rendah: lebih banyak fraud tertangkap, lebih banyak alarm palsu.</p>
        </div>
        <button type="button" class="btn" id="reset-threshold">Kembali ke ${num(rows[defaultIndex][0], 2)} (F1 terbaik)</button>
      </div>
      <div class="row" style="margin-top: 18px; align-items: flex-start">
        <div class="col" style="flex: 1 1 300px; gap: 16px">
          <div class="field">
            <label for="thr" class="range-label"><span>Threshold</span><span class="num big" id="thr-value" style="font-size: 26px"></span></label>
            <input type="range" id="thr" min="0" max="${rows.length - 1}" step="1" value="${index}" aria-describedby="thr-hint">
            <div class="field__hint" id="thr-hint" style="display: flex; justify-content: space-between"><span>0,01</span><span>0,99</span></div>
          </div>
          <div id="thr-metrics" style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px"></div>
        </div>
        <div style="flex: 1 1 340px" id="cm"></div>
      </div>
      <div id="thr-chart" style="margin-top: 22px"></div>
    </section>`;

  // SHAP bars (static)
  const shapMax = data.shap[0][1];
  root.querySelector('#shap').innerHTML = data.shap.slice(0, 10).map(([f, v], i) => `
    <div class="bar-row bar-row--compact" style="grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 44px" data-tip="${tip(FEATURE_NAMES[f] || f, `mean |SHAP| ${num(v, 2)}`, `kolom: ${f}`)}">
      <div class="bar-row__label">${esc(FEATURE_NAMES[f] || f)}</div>
      <div class="bar-track"><div class="bar" style="--i: ${i}; width: ${v / shapMax * 100}%"></div></div>
      <div class="cell-num num">${num(v, 2)}</div>
    </div>`).join('');

  // Precision/recall/F1 against threshold — computed once
  const curve = rows.map((r) => {
    const { t, tp, fp, fn } = thresholdRow(r);
    return { t, p: tp / Math.max(tp + fp, 1), r: tp / (tp + fn), f1: (2 * tp) / (2 * tp + fp + fn) };
  });

  function drawPR() {
    drawLineChart(root.querySelector('#pr-chart'), {
      series: data.models.map((m) => ({
        points: data.pr_curves[m.name].filter(([r]) => r > 0), color: MODEL_COLORS[m.name],
        width: m.name === focus ? 3 : 1.6, opacity: m.name === focus ? 1 : 0.45,
      })).sort((a, b) => a.width - b.width),
      xDomain: [0, 1], yDomain: [0, 1], height: 300,
      xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [0, 0.25, 0.5, 0.75, 1],
      xFmt: (v) => pct(v * 100, 0), yFmt: (v) => pct(v * 100, 0),
      hits: data.pr_curves[focus].filter((_, i, a) => i % Math.ceil(a.length / 40) === 0).map(([r, p]) => ({
        x: r, y: p, color: MODEL_COLORS[focus], tip: tip(focus, `recall ${pct(r * 100)}`, `precision ${pct(p * 100)}`),
      })),
      label: `Kurva precision-recall. ${focus} disorot.`,
    });
    root.querySelectorAll('#model-table tr[data-model]').forEach((tr) => {
      tr.classList.toggle('is-best', tr.dataset.model === focus);
      tr.setAttribute('aria-selected', String(tr.dataset.model === focus));
    });
  }

  function drawThreshold() {
    const r = thresholdRow(rows[index]);
    const c = curve[index];
    root.querySelector('#thr-value').textContent = num(r.t, 2);
    root.querySelector('#thr-metrics').innerHTML = [
      ['Precision', c.p, 'alert yang benar fraud'],
      ['Recall', c.r, 'fraud yang tertangkap'],
      ['F1', c.f1, 'keseimbangan keduanya'],
    ].map(([label, v, note]) => `
      <div><div class="stat-label">${label}</div>
        <div class="big num" style="font-size: 24px; margin-top: 4px">${label === 'F1' ? num(v, 3) : pct(v * 100)}</div>
        <div class="field__hint">${note}</div></div>`).join('');
    const tn = data.test.normal - r.fp;
    root.querySelector('#cm').innerHTML = `
      <div class="cm" role="table" aria-label="Confusion matrix">
        <div></div><div class="cm__head" role="columnheader">Prediksi normal</div><div class="cm__head" role="columnheader">Prediksi fraud</div>
        <div class="cm__row" role="rowheader">Aktual normal</div>
        <div class="cm__cell cm__cell--tn" role="cell"><b class="num">${num(tn)}</b><span>lolos dengan benar</span></div>
        <div class="cm__cell cm__cell--bad" role="cell"><b class="num">${num(r.fp)}</b><span>alarm palsu</span></div>
        <div class="cm__row" role="rowheader">Aktual fraud</div>
        <div class="cm__cell cm__cell--bad" role="cell"><b class="num">${num(r.fn)}</b><span>fraud lolos</span></div>
        <div class="cm__cell cm__cell--tp" role="cell"><b class="num">${num(r.tp)}</b><span>fraud tertangkap</span></div>
      </div>`;
    const thrChart = root.querySelector('#thr-chart');
    thrChart.innerHTML = `
      <div class="legend" style="margin-bottom: 6px">
        <span><i style="background: ${MODEL_COLORS.XGBoost}"></i>Precision</span>
        <span><i style="background: var(--orange)"></i>Recall</span>
        <span><i style="background: var(--steel)"></i>F1</span>
      </div>
      ${lineChart({
        width: Math.max(320, Math.round(thrChart.clientWidth || 640)),
        series: [
          { points: curve.map((d) => [d.t, d.p]), color: MODEL_COLORS.XGBoost },
          { points: curve.map((d) => [d.t, d.r]), color: 'var(--orange)' },
          { points: curve.map((d) => [d.t, d.f1]), color: 'var(--steel)' },
        ],
        xDomain: [0.01, 0.99], yDomain: [0.7, 1], height: 220, marker: r.t,
        xTicks: [0.01, 0.25, 0.5, 0.75, 0.99], yTicks: [0.7, 0.8, 0.9, 1],
        xFmt: (v) => num(v, 2), yFmt: (v) => pct(v * 100, 0),
        hits: curve.filter((_, i) => i % 2 === 0).map((d) => ({
          x: d.t, y: d.f1, color: 'var(--steel)',
          tip: tip(`Threshold ${num(d.t, 2)}`, `precision ${pct(d.p * 100)}`, `recall ${pct(d.r * 100)}`, `F1 ${num(d.f1, 3)}`),
        })),
        label: 'Precision, recall, dan F1 per threshold',
      })}`;
  }

  root.querySelector('#thr').addEventListener('input', (e) => { index = +e.target.value; drawThreshold(); });
  root.querySelector('#reset-threshold').addEventListener('click', () => {
    index = defaultIndex;
    root.querySelector('#thr').value = index;
    fillRange(root.querySelector('#thr'));
    drawThreshold();
  });
  const table = root.querySelector('#model-table');
  const pick = (tr) => { if (tr) { focus = tr.dataset.model; drawPR(); } };
  table.addEventListener('click', (e) => pick(e.target.closest('tr[data-model]')));
  table.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e.target.closest('tr[data-model]')); }
  });

  drawPR();
  drawThreshold();
}
