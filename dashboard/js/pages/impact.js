import { num, pct, usd, usdShort, tip, esc, drawLineChart, totalCost, thresholdRow, bestThreshold } from '../lib.js';
import { fillRange } from '../motion.js';

export const title = 'Business Impact';

const DEFAULTS = { costAlert: 5, costFp: 20 };

export function render(root, data) {
  let costAlert = DEFAULTS.costAlert;
  let costFp = DEFAULTS.costFp;
  let manualIndex = null; // null = follow the cost-optimal threshold
  const rows = data.thr_test;
  const fraudAmt = data.test.fraud_amt;
  const perYear = 365 / data.test.days;

  root.innerHTML = `
    <header class="page-head">
      <div class="eyebrow">Business Impact</div>
      <h1 id="impact-title"></h1>
      <p class="lede">Total biaya = nilai fraud yang lolos + biaya memeriksa setiap alert + biaya tambahan tiap alarm palsu
        (nasabah terganggu, call center). Periode test ${data.test.days} hari, ${num(data.test.fraud)} transaksi fraud senilai ${usd(fraudAmt)}.</p>
    </header>

    <div class="row">
      <section class="glass panel" id="sec-cost" style="flex: 1 1 320px" aria-label="Asumsi biaya">
        <h2>Asumsi biaya</h2>
        <p class="panel__sub">Sesuaikan dengan kondisi perusahaan Anda.</p>
        <div class="col" style="gap: 18px; margin-top: 18px">
          <div class="field">
            <label for="cost-alert" class="range-label"><span>Biaya memeriksa 1 alert</span><span class="num big" style="font-size: 20px" id="cost-alert-value"></span></label>
            <input type="range" id="cost-alert" min="0" max="50" step="1" value="${costAlert}">
          </div>
          <div class="field">
            <label for="cost-fp" class="range-label"><span>Biaya tambahan 1 alarm palsu</span><span class="num big" style="font-size: 20px" id="cost-fp-value"></span></label>
            <input type="range" id="cost-fp" min="0" max="250" step="5" value="${costFp}">
          </div>
          <div class="field">
            <label for="thr" class="range-label"><span>Threshold XGBoost</span><span class="num big" style="font-size: 20px" id="thr-value"></span></label>
            <input type="range" id="thr" min="0" max="${rows.length - 1}" step="1">
            <div class="field__hint" id="thr-note"></div>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 8px">
            <button type="button" class="btn btn--light" id="use-optimal">Pakai threshold optimal</button>
            <button type="button" class="btn" id="reset">Reset asumsi</button>
          </div>
        </div>
      </section>

      <section class="glass glass--light panel" style="flex: 2 1 480px" aria-label="Hasil XGBoost" aria-live="polite">
        <div class="eyebrow">XGBoost pada threshold <span class="num" id="hero-thr"></span></div>
        <div id="hero" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 20px; margin-top: 16px"></div>
        <div style="margin-top: 22px">
          <h2 style="font-size: 14px">Total biaya per threshold</h2>
          <p class="panel__sub" style="margin-top: 2px">Garis putus-putus = threshold yang dipakai.</p>
          <div id="cost-curve" style="margin-top: 8px"></div>
        </div>
      </section>
    </div>

    <section class="glass panel" id="sec-approaches" aria-label="Perbandingan pendekatan">
      <div class="panel__head">
        <h2>Perbandingan total biaya</h2>
        <div class="legend">
          <span><i class="box" style="background: var(--orange)"></i>Fraud lolos</span>
          <span><i class="box" style="background: var(--data)"></i>Biaya operasional (alert + alarm palsu)</span>
        </div>
      </div>
      <p class="panel__sub">Aturan sederhana diambil dari temuan EDA; tidak butuh model sama sekali.</p>
      <div id="approaches" style="margin-top: 16px; display: flex; flex-direction: column; gap: 8px"></div>
    </section>

    <div class="row">
      <section class="glass panel" id="sec-blocking" style="flex: 1 1 420px" aria-label="Simulasi blokir kartu">
        <h2>Kalau kartu langsung diblokir saat alert pertama</h2>
        <p class="panel__sub">Fraud berikutnya di kartu yang sama ikut tercegah. Mengikuti threshold di atas.</p>
        <div id="blocking" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 18px; margin-top: 18px"></div>
      </section>
      <section class="glass panel" style="flex: 1 1 420px" aria-label="Sensitivitas">
        <h2>Apakah kesimpulannya berubah kalau asumsinya salah?</h2>
        <p class="panel__sub">Penghematan XGBoost (threshold optimal) untuk biaya alarm palsu $0–250, biaya alert tetap.</p>
        <div id="sensitivity" style="margin-top: 10px"></div>
      </section>
    </div>

    <p class="footnote">Threshold optimal dipilih di data validation (Mar–Jun 2020), lalu dilaporkan di data test, sama seperti notebook 05.
      Memilihnya langsung di data test akan memberi angka yang terlalu bagus.</p>`;

  const $ = (sel) => root.querySelector(sel);

  function currentIndex() {
    return manualIndex ?? bestThreshold(data.thr_val, costAlert, costFp);
  }

  function update() {
    const optimal = bestThreshold(data.thr_val, costAlert, costFp);
    const index = currentIndex();
    const r = thresholdRow(rows[index]);
    const cost = totalCost(r, costAlert, costFp);
    const saving = fraudAmt - cost;

    $('#cost-alert-value').textContent = usd(costAlert);
    $('#cost-fp-value').textContent = usd(costFp);
    $('#thr').value = index;
    root.querySelectorAll('input[type="range"]').forEach(fillRange);
    $('#thr-value').textContent = num(r.t, 2);
    $('#thr-note').textContent = manualIndex == null
      ? `Mengikuti threshold optimal biaya (${num(rows[optimal][0], 2)}).`
      : `Diatur manual. Optimal untuk asumsi ini: ${num(rows[optimal][0], 2)}.`;
    $('#use-optimal').disabled = manualIndex == null;
    $('#hero-thr').textContent = num(r.t, 2);
    $('#impact-title').textContent = `XGBoost menghemat ${pct(saving / fraudAmt * 100, 1)} kerugian fraud, ±${usdShort(saving * perYear)} per tahun`;

    $('#hero').innerHTML = [
      ['Dihemat', usdShort(saving), `dari ${usdShort(fraudAmt)} tanpa sistem`],
      ['Total biaya', usdShort(cost), `fraud lolos ${usdShort(r.missed)}`],
      ['Fraud tertangkap', pct(r.tp / (r.tp + r.fn) * 100), `${num(r.tp)} dari ${num(r.tp + r.fn)}`],
      ['Alert per hari', num(r.alerts / data.test.days, 1), `${num(r.fp)} alarm palsu total`],
    ].map(([label, value, note]) => `
      <div><div class="stat-label">${label}</div>
        <div class="big num" style="font-size: 30px; margin-top: 6px">${value}</div>
        <div class="field__hint" style="margin-top: 4px">${note}</div></div>`).join('');

    const costs = rows.map((row) => [row[0], totalCost(thresholdRow(row), costAlert, costFp)]);
    const maxCost = Math.max(...costs.map((c) => c[1]));
    drawLineChart($('#cost-curve'), {
      series: [{ points: costs, color: 'var(--data)' }],
      xDomain: [0.01, 0.99], yDomain: [0, maxCost * 1.05], height: 200, marker: r.t,
      xTicks: [0.01, 0.25, 0.5, 0.75, 0.99], xFmt: (v) => num(v, 2),
      yTicks: [0, maxCost / 2, maxCost].map((v) => Math.round(v / 1000) * 1000), yFmt: usdShort,
      hits: costs.filter((_, i) => i % 2 === 0).map(([t, c]) => ({ x: t, y: c, tip: tip(`Threshold ${num(t, 2)}`, `total biaya ${usd(c)}`) })),
      label: 'Total biaya per threshold',
    });

    const approaches = [
      ...data.approaches.map((a) => ({ ...a, cost: totalCost(a, costAlert, costFp) })),
      { name: `XGBoost (threshold ${num(r.t, 2)})`, kind: 'xgb', alerts: r.alerts, fp: r.fp, missed: r.missed, cost },
    ].sort((a, b) => a.cost - b.cost);
    const maxApproach = Math.max(...approaches.map((a) => a.cost));
    $('#approaches').innerHTML = approaches.map((a, i) => {
      const ops = a.cost - a.missed;
      return `
        <div class="stack-row${a.kind === 'xgb' ? ' is-best' : ''}" data-tip="${tip(a.name, `total ${usd(a.cost)}`, `fraud lolos ${usd(a.missed)}`, `operasional ${usd(ops)} (${num(a.alerts)} alert, ${num(a.fp)} alarm palsu)`)}">
          <div class="stack-row__label">${esc(a.name)}</div>
          <div class="stack" style="--i: ${i}">
            <div class="stack__a" style="width: ${a.missed / maxApproach * 100}%"></div>
            <div class="stack__b" style="width: ${ops / maxApproach * 100}%"></div>
          </div>
          <div class="cell-num num">${usdShort(a.cost)}</div>
        </div>`;
    }).join('');

    const [, blockedMissed, cardsCaught, legitBlocked, firstHit] = data.blocking[index];
    $('#blocking').innerHTML = [
      ['Fraud lolos', usdShort(blockedMissed), `turun dari ${usdShort(r.missed)} tanpa blokir`],
      ['Kartu diserang terdeteksi', `${num(cardsCaught)}/${num(data.test.fraud_cards)}`, `${pct(firstHit, 0)} di transaksi fraud pertama`],
      ['Nasabah sah terblokir', num(legitBlocked), `dari ${num(data.test.cards)} kartu aktif`],
    ].map(([label, value, note]) => `
      <div><div class="stat-label">${label}</div>
        <div class="big num" style="font-size: 26px; margin-top: 6px">${value}</div>
        <div class="field__hint" style="margin-top: 4px">${note}</div></div>`).join('');

    const sens = Array.from({ length: 51 }, (_, i) => i * 5).map((fp) => {
      const best = thresholdRow(rows[bestThreshold(data.thr_val, costAlert, fp)]);
      return [fp, (fraudAmt - totalCost(best, costAlert, fp)) / fraudAmt * 100];
    });
    const floor = Math.floor(Math.min(...sens.map((s) => s[1])) / 5) * 5;
    drawLineChart($('#sensitivity'), {
      series: [{ points: sens, color: 'var(--data)' }],
      xDomain: [0, 250], yDomain: [floor, 100], height: 200, marker: costFp,
      xTicks: [0, 50, 100, 150, 200, 250], xFmt: (v) => `$${v}`,
      yTicks: Array.from({ length: (100 - floor) / 5 + 1 }, (_, i) => floor + i * 5),
      yFmt: (v) => pct(v, 0),
      hits: sens.filter((_, i) => i % 2 === 0).map(([fp, s]) => ({ x: fp, y: s, tip: tip(`Alarm palsu $${fp}`, `penghematan ${pct(s, 1)}`) })),
      label: 'Penghematan terhadap biaya alarm palsu',
    });
  }

  $('#cost-alert').addEventListener('input', (e) => { costAlert = +e.target.value; update(); });
  $('#cost-fp').addEventListener('input', (e) => { costFp = +e.target.value; update(); });
  $('#thr').addEventListener('input', (e) => { manualIndex = +e.target.value; update(); });
  $('#use-optimal').addEventListener('click', () => { manualIndex = null; update(); });
  $('#reset').addEventListener('click', () => {
    costAlert = DEFAULTS.costAlert; costFp = DEFAULTS.costFp; manualIndex = null;
    $('#cost-alert').value = costAlert; $('#cost-fp').value = costFp;
    update();
  });
  update();
}
