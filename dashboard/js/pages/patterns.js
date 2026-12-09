import { num, pct, usdShort, tip, heatColor, heatText } from '../lib.js';
import { replay } from '../motion.js';

export const title = 'Pola Fraud';

const DIMS = [
  { id: 'category', label: 'Kategori', name: 'kategori' },
  { id: 'hour', label: 'Jam', name: 'jam' },
  { id: 'age', label: 'Umur', name: 'kelompok umur' },
  { id: 'amount', label: 'Nominal', name: 'nominal' },
];
const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const AMOUNT_LABELS = ['<$20', '$20–50', '$50–100', '$100–200', '$200–300', '$300–500', '$500–800', '$800–1K', '$1K–1,5K', '>$1,5K'];
const hourLabel = (h) => `${String(h).padStart(2, '0')}:00`;

function columns(rows, px) {
  const max = Math.max(...rows.map((r) => r[3]));
  return `
    <div class="cols" style="height: ${px + 30}px; gap: 6px">
      ${rows.map((r, i) => `
        <div class="cols__item" data-tip="${tip(r[0], `fraud rate ${pct(r[3], 2)}`, `${num(r[2])} fraud dari ${num(r[1])} transaksi`)}">
          <div class="cols__top num">${pct(r[3], r[3] >= 10 ? 0 : 1)}</div>
          <div class="cols__bar" style="--i: ${i}; height: ${Math.max(2, r[3] / max * px)}px"></div>
        </div>`).join('')}
    </div>
    <div class="cols__labels" style="gap: 6px">${rows.map((r) => `<div>${r[0]}</div>`).join('')}</div>`;
}

export function render(root, data) {
  let dim = 'category';
  const avg = data.overall_rate;
  const heatMax = Math.max(...data.heat.flat());
  const nightMax = Math.max(...data.night_amount.flat());

  root.innerHTML = `
    <header class="page-head">
      <div class="eyebrow">Pola Fraud</div>
      <h1>Fraud datang malam hari, bernominal besar, dan beruntun</h1>
      <p class="lede">Fraud rate = persentase transaksi yang fraud dalam satu kelompok. Garis putus-putus
        menandai rata-rata keseluruhan, ${pct(avg, 2)}.</p>
    </header>

    <section class="glass panel" id="sec-dims" aria-label="Fraud rate per dimensi">
      <div class="panel__head">
        <h2 id="dim-title"></h2>
        <div class="seg" role="group" aria-label="Pilih dimensi" id="dims">
          ${DIMS.map((d) => `<button type="button" data-dim="${d.id}">${d.label}</button>`).join('')}
        </div>
      </div>
      <div class="bars" id="dim-bars"></div>
    </section>

    <div class="row">
      <section class="glass panel" id="sec-heat" style="flex: 3 1 560px" aria-label="Heatmap hari dan jam">
        <h2>Fraud rate per hari × jam</h2>
        <p class="panel__sub">Pola malam hari muncul setiap hari; hari dalam minggu hampir tidak berpengaruh.</p>
        <div class="scroll-x" style="margin-top: 16px">
          <div class="heat">
            ${data.heat.map((row, d) => `
              <div class="heat__day">${DAYS[d]}</div>
              ${row.map((v, h) => `<div class="heat__cell" style="--i: ${h}; background: ${heatColor(v, heatMax)}"
                data-tip="${tip(`${DAYS[d]} ${hourLabel(h)}`, `fraud rate ${pct(v, 2)}`)}"></div>`).join('')}`).join('')}
            <div></div>
            ${Array.from({ length: 24 }, (_, h) => `<div class="heat__axis">${h % 3 === 0 ? h : ''}</div>`).join('')}
          </div>
        </div>
        <div class="scale"><span class="num">0%</span><div class="scale__bar" aria-hidden="true"></div><span class="num">${pct(heatMax, 1)}</span></div>
      </section>

      <section class="glass panel" id="sec-card" style="flex: 2 1 340px" aria-label="Perilaku kartu">
        <h2>Perilaku kartu</h2>
        <p class="panel__sub">Nominal dibanding rata-rata historis kartu yang sama</p>
        <div style="margin-top: 14px">${columns(data.dims.ratio, 120)}</div>
        <p class="panel__sub" style="margin-top: 24px">Jeda dari transaksi sebelumnya</p>
        <div style="margin-top: 14px">${columns(data.dims.gap, 80)}</div>
      </section>
    </div>

    <section class="glass panel" id="sec-combo" aria-label="Jam malam dan nominal">
      <h2>Kombinasi faktor: jam malam × nominal</h2>
      <p class="panel__sub">Satu faktor saja belum tajam. Malam hari dan nominal $800–1.000 bersama-sama:
        ${pct(data.night_amount[1][7], 1)} fraud.</p>
      <div class="scroll-x" style="margin-top: 16px">
        <table class="t t--heat" style="min-width: 760px">
          <thead><tr><th scope="col" style="width: 14%">Jam \\ nominal</th>
            ${AMOUNT_LABELS.map((l) => `<th scope="col" style="width: 8.6%; text-align: center">${l}</th>`).join('')}</tr></thead>
          <tbody>
            ${['Siang (04–21)', 'Malam (22–03)'].map((name, i) => `
              <tr><th scope="row" style="font-weight: 500; white-space: nowrap">${name}</th>
                ${data.night_amount[i].map((v, j) => `<td><div class="heat-chip num" style="--i: ${j + i * 10}; background: ${heatColor(v, nightMax)}; color: ${heatText(v, nightMax)}"
                  data-tip="${tip(`${name}, ${AMOUNT_LABELS[j]}`, `fraud rate ${pct(v, 1)}`)}">${pct(v, 1)}</div></td>`).join('')}
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="glass panel" id="sec-state" aria-label="State dengan fraud rate tertinggi">
      <h2>State dengan fraud rate tertinggi</h2>
      <p class="panel__sub">Hanya state dengan minimal 5.000 transaksi; state kecil (mis. DE, 9 transaksi) memberi rate yang menyesatkan.</p>
      <div class="scroll-x" style="margin-top: 10px">
        <table class="t">
          <thead><tr><th scope="col" style="width: 16%">State</th><th scope="col" style="width: 22%">Transaksi</th>
            <th scope="col" style="width: 18%">Fraud</th><th scope="col" style="width: 20%">Fraud rate</th><th scope="col" style="width: 24%">Kerugian</th></tr></thead>
          <tbody>
            ${data.states.map(([s, n, f, r, loss]) => `<tr><th scope="row">${s}</th><td class="num">${num(n)}</td>
              <td class="num">${num(f)}</td><td class="num">${pct(r, 2)}</td><td class="num">${usdShort(loss)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>`;

  function update() {
    const d = DIMS.find((x) => x.id === dim);
    root.querySelectorAll('[data-dim]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.dim === dim)));
    root.querySelector('#dim-title').textContent = `Fraud rate per ${d.name}`;
    const rows = data.dims[dim];
    const max = Math.max(...rows.map((r) => r[3]));
    const label = (r) => (dim === 'hour' ? hourLabel(r[0]) : r[0]);
    const compact = dim === 'hour' ? ' bar-row--compact' : '';
    root.querySelector('#dim-bars').innerHTML = `
      <div class="bars__head"><div>${d.name}</div><div></div><div style="text-align: right">rate</div><div style="text-align: right">kerugian</div></div>
      ${rows.map((r, i) => `
        <div class="bar-row${compact}" style="--i: ${i}" data-tip="${tip(label(r), `fraud rate ${pct(r[3], 2)}`, `${num(r[2])} fraud dari ${num(r[1])} transaksi`, `kerugian ${usdShort(r[4])}`)}">
          <div class="bar-row__label">${label(r)}</div>
          <div class="bar-track"><div class="bar" style="--i: ${i}; width: ${r[3] / max * 100}%"></div>
            <div class="avg-line" style="left: ${avg / max * 100}%"></div></div>
          <div class="cell-num num">${pct(r[3], 2)}</div>
          <div class="cell-muted num">${usdShort(r[4])}</div>
        </div>`).join('')}`;
  }

  root.querySelector('#dims').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dim]');
    if (!btn) return;
    if (btn.dataset.dim === dim) return;
    dim = btn.dataset.dim;
    update();
    replay(root.querySelector('#dim-bars'));
  });
  update();
}
