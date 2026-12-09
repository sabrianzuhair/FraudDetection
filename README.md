# Credit Card Fraud Detection: Data Analysis & Machine Learning

Analisis 1,85 juta transaksi kartu kredit untuk menjawab tiga pertanyaan:

1. **Pola apa yang membedakan transaksi fraud dari transaksi normal?**
2. **Seberapa akurat fraud bisa dideteksi secara otomatis?**
3. **Berapa kerugian yang bisa dicegah?**

| | |
|---|---|
| **Model terbaik** | XGBoost: PR-AUC **0,976**, precision **95,7%**, recall **91,7%** (data test) |
| **Fraud tertangkap** | 1.968 dari 2.145 transaksi fraud; **95,8%** dari nilai kerugian |
| **Alarm palsu** | 88 dari 553.574 transaksi normal (0,016%) |
| **Dashboard** | Website interaktif 5 halaman di folder [`dashboard/`](dashboard/) |
| **Tools** | Python, pandas, scikit-learn, XGBoost, SHAP, matplotlib, SciPy, HTML/CSS/JavaScript |

---

## Dataset

[Credit Card Transactions Fraud Detection Dataset](https://www.kaggle.com/datasets/kartik2112/fraud-detection) (Kaggle).
Data **simulasi** transaksi kartu kredit nasabah di Amerika Serikat.

| File | Transaksi | Fraud | Fraud rate | Periode |
|---|---|---|---|---|
| `fraudTrain.csv` | 1.296.675 | 7.506 | 0,58% | Jan 2019 – Jun 2020 |
| `fraudTest.csv` | 555.719 | 2.145 | 0,39% | Jun 2020 – Des 2020 |

Kolom utama: waktu transaksi, nomor kartu, merchant, kategori, nominal, data demografis nasabah,
lokasi nasabah & merchant, dan label `is_fraud`.

> Dataset tidak disertakan di repository ini karena ukurannya (±500 MB). Unduh dari link di atas dan
> letakkan di folder `Dataset/`.

---

## Alur Project

```
Dataset (CSV)
   │
   ▼
01 Data Cleaning ──► 02 Feature Engineering ──► 03 EDA ──► 04 Modeling ──► 05 Business Impact
                                                                                   │
                                                                                   ▼
                                                              06 Dashboard Data ──► Website dashboard
```

| Notebook | Isi |
|---|---|
| [`01_data_cleaning`](Code/01_data_cleaning.ipynb) | Cek kualitas data, konversi tipe, hapus PII, cek data leakage train/test |
| [`02_feature_engineering`](Code/02_feature_engineering.ipynb) | Fitur waktu, umur, jarak (haversine), dan **fitur velocity per kartu** |
| [`03_eda`](Code/03_eda.ipynb) | 12 visualisasi, analisis fraud rate per dimensi, uji statistik + effect size |
| [`04_modeling`](Code/04_modeling.ipynb) | Naive Bayes vs Logistic Regression vs Random Forest vs XGBoost, tuning, SHAP |
| [`05_business_impact`](Code/05_business_impact.ipynb) | Analisis biaya, threshold optimal, simulasi blokir kartu, sensitivitas |
| [`06_dashboard_data`](Code/06_dashboard_data.ipynb) | Ekspor angka ringkasan (19 KB JSON) untuk website dashboard |

---

## 1. Data Cleaning

- Tidak ada missing value maupun duplikat.
- Hapus kolom index, kolom redundan (`unix_time`), dan **data pribadi** yang tidak dibutuhkan (nama, alamat).
- Split train/test berbasis waktu tanpa tumpang tindih, jadi tidak ada leakage di level transaksi.
- **Outlier nominal sengaja dipertahankan**: transaksi > $193 (batas IQR) punya fraud rate 8,5%,
  dibanding 0,15% di bawahnya. Nominal ekstrem adalah sinyal fraud, bukan noise.

## 2. Feature Engineering

Satu transaksi tidak tahu riwayat kartunya sendiri. Transaksi $400 itu normal untuk nasabah yang biasa
belanja $500, tapi mencurigakan untuk nasabah yang biasa belanja $20. Karena itu dibuat fitur yang
membandingkan setiap transaksi dengan **riwayat kartunya**:

| Kelompok | Fitur |
|---|---|
| Waktu | jam, hari, bulan, akhir pekan, jam malam |
| Nasabah | umur, gender |
| Lokasi | jarak nasabah–merchant, populasi kota |
| **Perilaku kartu** | rasio nominal vs rata-rata historis kartu, jeda dari transaksi sebelumnya, jumlah & total transaksi dalam 1 jam / 24 jam / 7 hari terakhir |

**Anti-leakage:** fitur riwayat hanya memakai transaksi *sebelum* transaksi yang sedang dihitung.
Hasilnya divalidasi ulang secara manual pada 300 sampel acak (cocok 100%).

## 3. Exploratory Data Analysis

**Fraud kecil dari jumlah, besar dari nilai uang.** Fraud hanya 0,58% dari transaksi, tapi 4,37% dari nilai
uang ($3,99 juta). Rata-rata transaksi fraud $531, sedangkan transaksi normal $68.

**Fraud terjadi di malam hari.** 85% kasus fraud terjadi pukul 22:00–03:59, dengan fraud rate 18× lebih tinggi
dari jam lain.

![Fraud rate per jam](output/figures/03_fraud_rate_by_hour.png)

**Kombinasi faktor sangat tajam.** Transaksi malam hari bernominal $800–1.000 adalah **80,7% fraud**.

![Malam x nominal](output/figures/03_night_x_amount.png)

**Empat kategori menanggung 93% kerugian:** `shopping_net`, `shopping_pos`, `misc_net`, `grocery_pos`.

![Kategori](output/figures/03_category.png)

**Perilaku kartu membedakan fraud dengan jelas.** Nominal > 10× rata-rata kartu berarti 28% fraud; total belanja 24 jam
di atas $2.000 berarti 34% fraud. Pola serangan: per kartu sekitar 10 transaksi fraud senilai ~$5.200 dalam ~2 hari.

![Velocity](output/figures/03_velocity.png)

**Yang tidak berpengaruh:** jarak nasabah–merchant dan ukuran kota (tidak signifikan). Umur dan gender
signifikan secara statistik tapi effect size-nya sangat kecil.

**Uji statistik.** Dengan 1,3 juta baris hampir semua uji signifikan, jadi variabel diurutkan berdasarkan
**effect size** (Cramér's V dan rank-biserial r), bukan p-value:

| Variabel | Effect size |
|---|---|
| Total belanja 24 jam | r = 0,73 |
| Nominal | r = 0,67 |
| Rasio nominal vs rata-rata kartu | r = 0,62 |
| Jeda dari transaksi sebelumnya | r = −0,30 |
| Jam transaksi | V = 0,12 |
| Kategori | V = 0,07 |
| Jarak, ukuran kota | ≈ 0 (tidak signifikan) |

## 4. Modeling

**Skema data berbasis waktu.** Model dilatih di Jan 2019 – Mar 2020. Validation (Mar – Jun 2020) dipakai
untuk early stopping, tuning, dan memilih threshold. Data test (Jun – Des 2020) hanya dipakai **sekali** di
akhir.

**Metrik utama: PR-AUC**, bukan accuracy. Menebak "normal" untuk semua transaksi sudah memberi akurasi 99,4%.

| Model | PR-AUC | Precision | Recall | F1 | $ fraud tertangkap |
|---|---|---|---|---|---|
| **XGBoost** | **0,976** | **95,7%** | **91,7%** | **0,937** | **95,8%** |
| Random Forest | 0,945 | 94,6% | 83,5% | 0,887 | 91,5% |
| Logistic Regression | 0,320 | 38,0% | 70,3% | 0,494 | 85,8% |
| Naive Bayes | 0,244 | 29,3% | 61,3% | 0,397 | 82,7% |

![Perbandingan model](output/figures/04_model_comparison.png)

- **Model berbasis tree jauh unggul.** Pola fraud tidak linear (fraud banyak di $200–1.500 *dan* di < $20)
  dan bergantung pada interaksi antar fitur (malam × nominal). Model linear dan Naive Bayes tidak bisa
  menangkap pola seperti ini.
- **Generalisasi baik.** PR-AUC hanya turun dari 0,986 (validation) ke 0,976 (test).
- **Feature engineering lebih penting daripada tuning.** Semua kombinasi hyperparameter XGBoost
  menghasilkan PR-AUC 0,983–0,986.

**Interpretasi (SHAP).** Fitur paling berpengaruh adalah nominal, total belanja 24 jam, kategori, jumlah
transaksi kartu sebelumnya, dan jam malam.

![SHAP](output/figures/04_shap_importance.png)

![Confusion matrix](output/figures/04_confusion_matrix_xgb.png)

## 5. Business Impact

Model yang akurat belum tentu menguntungkan. Notebook ini menghitung **total biaya** setiap pendekatan:

> total biaya = fraud yang lolos + $5 per alert (verifikasi) + $20 per alarm palsu (gangguan ke nasabah sah)
>
> *Asumsi biaya bersifat ilustratif dan diuji sensitivitasnya.*

| Pendekatan (data test, 194 hari) | Alarm palsu | Recall | Total biaya | Penghematan |
|---|---|---|---|---|
| Tanpa sistem | – | 0% | $1.133.325 | – |
| Aturan: malam & nominal ≥ $200 | 5.672 | 63,5% | $334.793 | 70,5% |
| Logistic Regression | 2.461 | 70,3% | $229.703 | 79,7% |
| Random Forest | 103 | 83,5% | $108.231 | 90,5% |
| XGBoost (threshold F1 = 0,57) | 88 | 91,7% | $59.862 | 94,7% |
| **XGBoost (threshold biaya = 0,23)** | **187** | **94,5%** | **$46.081** | **95,9%** |

![Perbandingan biaya](output/figures/05_cost_comparison.png)

- **Penghematan $1,09 juta dalam ±6 bulan** (estimasi kasar ±$2 juta per tahun), dengan rata-rata hanya
  **11 alert per hari**.
- **ML jauh lebih efisien daripada aturan manual.** Aturan terbaik menghasilkan 30× lebih banyak alarm
  palsu.
- **Threshold dipilih untuk biaya, bukan F1.** Satu fraud yang lolos ($300–1.000) jauh lebih mahal
  daripada satu alarm palsu, jadi threshold yang lebih rendah lebih menguntungkan. Threshold dipilih di data
  validation, bukan test.
- **Blokir kartu saat alert pertama** memangkas kerugian sisa dari $31K ke **$14K**. 85% kartu yang
  diserang terdeteksi pada transaksi fraud *pertama*. Konsekuensinya, 119 nasabah sah sempat terblokir karena
  alarm palsu.
- **Hasil tahan terhadap asumsi.** Dengan biaya alarm palsu $0–250, penghematan tetap 93–97%.

**Rekomendasi:** terapkan XGBoost dengan threshold berbasis biaya, gunakan blokir sementara + verifikasi
instan (SMS/aplikasi) agar nasabah sah tidak terganggu lama, dan latih ulang model secara berkala karena
pola fraud berubah dari waktu ke waktu.

---

## Dashboard Interaktif

Website statis 5 halaman (HTML, CSS, dan JavaScript tanpa framework) yang membaca
`dashboard/data/dashboard.json` dari notebook 06.

| Halaman | Interaksi |
|---|---|
| Overview | Filter periode (semua / 2019 / 2020): KPI dan tren bulanan ikut berubah |
| Pola Fraud | Fraud rate per kategori / jam / umur / nominal, heatmap hari × jam, perilaku kartu, state |
| Performa Model | Perbandingan 4 model, kurva precision–recall, SHAP, slider threshold + confusion matrix |
| Business Impact | Slider biaya alert & alarm palsu; threshold optimal, penghematan, dan simulasi blokir kartu dihitung ulang |
| Simulator | Isi detail transaksi → fraud rate historis dan faktor risikonya |

Menjalankan di laptop:

```bash
cd dashboard
python -m http.server 8000
# buka http://localhost:8000
```

Website ini perlu dibuka lewat web server (bukan dobel-klik `index.html`), karena data dimuat dengan `fetch`.
Workflow `.github/workflows/pages.yml` mempublikasikan folder `dashboard/` ke GitHub Pages setiap kali ada push ke `main`.

---

## Keterbatasan

- **Data simulasi.** Pola fraud lebih "rapi" daripada data nyata, jadi performa model di data transaksi
  sungguhan hampir pasti lebih rendah.
- `card_trx_count_prev` termasuk fitur penting dan bisa jadi merupakan artefak simulasi. Perlu diuji ulang
  pada data lain.
- Asumsi biaya di notebook 05 adalah ilustrasi dan perlu disesuaikan dengan biaya riil perusahaan.
- Probabilitas XGBoost (dengan `scale_pos_weight`) tidak terkalibrasi. Keputusan sebaiknya memakai threshold.

---

## Cara Menjalankan

```bash
# 1. Clone repository
git clone https://github.com/sabrianzuhair/FraudDetection.git
cd FraudDetection

# 2. Install library
pip install pandas numpy pyarrow scipy scikit-learn xgboost shap matplotlib seaborn jupyter

# 3. Unduh dataset dari Kaggle → simpan fraudTrain.csv & fraudTest.csv di folder Dataset/

# 4. Jalankan notebook berurutan: 01 → 02 → 03 → 04 → 05 → 06 (di folder Code/)
```

## Struktur Folder

```
FraudDetection/
├── Dataset/                  # data mentah (tidak di-upload, unduh dari Kaggle)
├── Code/
│   ├── 01_data_cleaning.ipynb
│   ├── 02_feature_engineering.ipynb
│   ├── 03_eda.ipynb
│   ├── 04_modeling.ipynb
│   ├── 05_business_impact.ipynb
│   └── 06_dashboard_data.ipynb
├── dashboard/                # website dashboard (index.html, css/, js/, data/dashboard.json)
├── output/
│   ├── figures/              # semua grafik
│   ├── models/               # model XGBoost + konfigurasi (threshold, fitur)
│   └── *.parquet             # data hasil olahan (dibuat ulang oleh notebook)
└── README.md
```
