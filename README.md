# PharmaSafeKG

**Sistem Pendukung Keputusan Peresepan Klinis, Deteksi Interaksi Obat Bentrok, dan Rekomendasi Substitusi Obat Formularium Berbasis Graph Database (Neo4j)**

Final Project Mata Kuliah **Rekayasa Sistem Berbasis Pengetahuan (RSBP) 2026**  
Departemen Teknik Informatika, FTEIC - Institut Teknologi Sepuluh Nopember (ITS)

---

## Anggota Kelompok

| NRP | Nama | Peran | Kueri Vital |
| :--- | :--- | :--- | :--- |
| `5025241025` | **Tobias Orlando Purba** | Graph Data Engineer & ETL Lead | `Q1`, `Q2a`, `Q2b` |
| `5025241016` | **Farrel Hasudungan Immanuel Limbong** | Knowledge Graph Architect, Algorithm & FastAPI Lead | `Q3a`, `Q3b`, `Q4a`, `Q4b (GDS)` |
| `5025231015` | **Mathias Adya Diwangkara Suganda** | Backend API & Clinical Rule Developer | `Q5`, `Q6` |
| `5025231127` | **Faisal Azmi Sirajuddin** | Frontend Web & Interactive Graph Visualization Lead | `Q7`, `Q8` |

---

## Struktur Repositori

```text
.
├── .env.example                    # Template environment variables (jangan commit .env asli)
├── .gitignore                      # Daftar file yang diabaikan Git
├── README.md                       # Panduan proyek dan cara menjalankan aplikasi
├── THIRD_PARTY_NOTICES.md          # Atribusi & lisensi dataset pihak ketiga
├── backend/                        # Backend REST API (FastAPI + Neo4j Python Driver v6)
│   ├── requirements.txt
│   └── app/
│       ├── main.py                 # Entrypoint FastAPI + CORS + Neo4j driver lifespan
│       ├── config.py               # Loader konfigurasi .env
│       ├── db.py                   # Singleton Neo4j driver & helper eksekusi Cypher
│       └── routers/
│           ├── health.py           # /api/health, /api/stats
│           ├── explorer.py         # /api/visits, /api/visits/{id}/drugs, /api/graph/visit/{id}
│           └── queries.py          # /api/queries/q1 .. q4b-gds, q7, q8 (slot q5, q6)
├── cypher/                         # Kumpulan skrip Cypher untuk Neo4j Desktop
│   ├── 00_import_neo4j.cypher      # Constraint & LOAD CSV seluruh 18 file dataset
│   ├── q1_polypharmacy_risk.cypher
│   ├── q2a_room_major_rate.cypher
│   ├── q2b_room_top_clash_substitute.cypher
│   ├── q3a_weighted_shortest_path.cypher
│   ├── q3b_hospital_substitution_audit.cypher
│   ├── q4a_weighted_degree_cypher.cypher
│   ├── q4b_gds_centrality.cypher
│   ├── q7_disease_pair_safe_recommendation.cypher  # dibaca langsung oleh endpoint /api/queries/q7
│   ├── q8_single_supplier_critical_stock.cypher    # dibaca langsung oleh endpoint /api/queries/q8
│   └── pendukung_rekomendasi_obat_per_penyakit.cypher # query pendukung Cek interaksi
├── dataset/                        # 18 file CSV bersih hasil harmonisasi data riil
├── frontend/                       # Web app React 18 + Vite (memanggil API FastAPI di atas)
│   ├── package.json
│   ├── vite.config.js              # Proxy /api -> http://127.0.0.1:8000
│   └── src/
│       ├── api/client.js           # Pemanggil API (GET + query string)
│       ├── hooks/api.js            # useEndpoint(): status loading / error / data per endpoint
│       ├── queries.js              # Daftar Q1–Q8: endpoint, file Cypher, penjelasan
│       ├── components/             # Layout, kartu, tabel, graf (Cytoscape), panel Detail teknis
│       ├── hooks/store.js          # Keputusan apoteker disimpan di browser
│       └── pages/                  # Beranda, Verifikasi, Review pasien, Cek interaksi, Stok, Formularium, Analisis
```

---

## Ringkasan Skema Neo4j

* **10 Label Node** (dengan hierarki bertingkat `>= 2` level): `:Patient` (`:Elderly` / `:Adult`), `:Visit` (`:Emergency` / `:Inpatient`), `:RoomUnit`, `:Doctor`, `:Prescription`, `:Drug` (`:Covered` / `:Uncovered` & `:Generic` / `:Branded`), `:Supplier`, `:DrugCategory` (pohon 3 level via `:SUBCATEGORY_OF`), `:Ingredient`, dan `:Disease` (`:Chronic` / `:Acute`).
* **13 Jenis Relasi Semantik** lengkap dengan *relationship properties* yang dipakai langsung di penalaran bisnis:
  * `[:CLASHES_WITH {level, riskWeight}]` - bobot penalti risiko bentrok (`Major=3`, `Moderate=2`, `Minor=1`).
  * `[:SUPPLIED_BY {leadTimeDays, supplyPrice}]` - *tie-breaker* kecepatan & harga pemasok.
  * `[:MADE_OF {strengthMg}]` - perbandingan takaran dosis obat.
  * `[:DIAGNOSED_WITH {isPrimary}]` - pembeda penyakit utama vs penyakit penyerta.
  * `[:CONTAINS_DRUG {startTime, stopTime, durationDays}]` - durasi konsumsi obat.
* **Algoritma Penalaran Graf:**
  1. **Weighted Shortest Path (`Q3a`, `Q3b`)** - mencari obat pengganti terdekat di hierarki `:DrugCategory` (`*1..2`) dengan bobot penalti `c.level`, bebas `:UNSAFE_FOR`, serta *tie-breaker* `leadTimeDays` & `supplyPrice`.
  2. **Weighted Degree & Betweenness Centrality (`Q4a`, `Q4b-GDS`)** - mengidentifikasi zat aktif pemicu konflik tertinggi menggunakan Cypher maupun plugin resmi **Neo4j Graph Data Science (GDS)**.

---

## Cara Menjalankan Aplikasi

### Prasyarat
* **Neo4j Desktop** (disarankan Neo4j `5.x` / `2025.x` / `2026.x`) dengan plugin **Graph Data Science Library (GDS)** aktif (diperlukan untuk endpoint `/api/queries/q4b-gds`).
* **Python `>= 3.10`**.

### 1. Impor Dataset ke Neo4j Desktop
1. Buka **Neo4j Desktop**, buat/nyalakan satu DBMS, lalu buka folder **Import** milik DBMS tersebut (`Open folder → Import`).
2. Salin seluruh 18 file `.csv` dari folder [`dataset/`](./dataset/) ke dalam folder `import/` DBMS Neo4j.
3. Buka **Neo4j Browser**, lalu jalankan isi skrip [`cypher/00_import_neo4j.cypher`](./cypher/00_import_neo4j.cypher) untuk membuat *uniqueness constraints*, seluruh node, dan relasi.

### 2. Konfigurasi Environment Backend
Salin `.env.example` menjadi `.env` di root repositori, lalu sesuaikan `NEO4J_PASSWORD` dengan password DBMS Neo4j Desktop kamu:

```bash
cp .env.example .env
```

### 3. Install Dependensi & Jalankan FastAPI
```bash
pip install -r backend/requirements.txt
uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

### 4. Jalankan Frontend
Di terminal kedua (backend tetap jalan):
```bash
cd frontend
npm install
npm run dev
```
Buka http://localhost:5173. Semua pemanggilan `/api/...` diteruskan ke FastAPI di port 8000.

Aplikasi dibuat untuk satu peran: **apoteker rumah sakit**. Alurnya: Beranda → Verifikasi resep → Review pasien (putuskan tiap masalah) → Cek interaksi / Stok / Formularium. Halaman **Analisis query** menampilkan Q1–Q8 satu per satu untuk penjelasan ke dosen.

| Halaman | Dipakai untuk | Endpoint |
| :--- | :--- | :--- |
| Beranda | Tugas hari ini: resep yang belum diverifikasi, obat yang perlu dipesan | Q1, Q8 |
| Verifikasi resep | Antrean pasien urut skor risiko, filter ruang & status | Q1, Q2a, `/api/visits` |
| Review pasien (`/verifikasi/:id`) | Daftar masalah (bentrok Major, stok habis, pantangan), cari pengganti, putuskan Ganti/Tetap, tandai selesai | `/api/queries/kunjungan/{id}/masalah`, `/api/visits/{id}/drugs`, Q3a, Q5, `/api/graph/visit/{id}` |
| Cek interaksi | Pilih penyakit pasien → obat yang aman & yang dihindari per penyakit; cek kombinasi obat yang dipilih | `/api/queries/penyakit`, `/api/queries/rekomendasi`, `/api/queries/cek-kombinasi` |
| Stok & pengadaan | Obat kritis pemasok tunggal + alternatif, tandai sudah dipesan; penghematan generik | Q8, Q6 |
| Formularium | Paket terapi per kombinasi penyakit, zat yang diawasi (Cypher & GDS), audit penggantian | Q7, Q4a, Q4b-GDS, Q3b |
| Analisis query | Satu halaman per query: pertanyaan, properti relasi, parameter, hasil, Cypher | Q1–Q8 |

Keputusan apoteker (Ganti/Tetap, selesai, sudah dipesan) disimpan di **browser** (localStorage), tidak ditulis ke Neo4j.

Tombol `<>` di pojok setiap kartu membuka panel **Detail teknis** (endpoint, parameter yang bisa diubah, hasil mentah, dan isi file Cypher), untuk menjelaskan kueri saat demo.
Bagian yang endpoint-nya belum ada (respons 404) otomatis tampil sebagai "Data belum tersedia".
Q4b-GDS **menulis** property `riskWeight` ke database, jadi di frontend hanya dijalankan lewat tombol "Jalankan GDS".

### 5. Uji API via Swagger UI
Buka browser dan akses dokumentasi interaktif Swagger UI di:
* **Swagger Docs:** http://127.0.0.1:8000/docs
* **Health Check:** http://127.0.0.1:8000/api/health

---

## Daftar Endpoint Utama FastAPI

| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Cek status koneksi Neo4j & versi GDS |
| `GET` | `/api/stats` | Jumlah node per label & jumlah relasi per tipe |
| `GET` | `/api/visits` | Daftar kunjungan pasien (untuk *dropdown* frontend) |
| `GET` | `/api/visits/{visit_id}/drugs` | Daftar obat pada suatu kunjungan + status bentroknya |
| `GET` | `/api/graph/visit/{visit_id}` | Sub-graf `{nodes, edges}` + *relationship properties* untuk visualisasi UI |
| `GET` | `/api/queries/q1` | **Q1 (Tobias):** Skor risiko polifarmasi pasien (`c.level` & `strengthMg`) |
| `GET` | `/api/queries/q2a` | **Q2a (Tobias):** Persentase kunjungan bentrok `Major` per ruang rawat |
| `GET` | `/api/queries/q2b` | **Q2b (Tobias):** Pasangan bentrok `Major` teratas per ruang + opsi pengganti |
| `GET` | `/api/queries/q3a` | **Q3a (Farrel):** *Weighted Shortest Path* substitusi obat aman (`visit_id`, `drug_id`, `strict_zero_clash`, `tie_breaker`) |
| `GET` | `/api/queries/q3b` | **Q3b (Farrel):** Audit otomatis substitusi obat bermasalah skala rumah sakit |
| `GET` | `/api/queries/q4a` | **Q4a (Farrel):** *Weighted Degree Centrality* (Pure Cypher, `order_by`) |
| `GET` | `/api/queries/q4b-gds` | **Q4b (Farrel):** Native Neo4j GDS `gds.degree.stream` (weighted) & `gds.betweenness.stream` |
| `GET` | `/api/queries/q5` | **Q5 (Mathias):** *belum dibuat*, kontrak kolom ada di komentar `queries.py` |
| `GET` | `/api/queries/q6` | **Q6 (Mathias):** *belum dibuat*, kontrak kolom ada di komentar `queries.py` |
| `GET` | `/api/queries/q7` | **Q7 (Faisal):** Rekomendasi obat aman untuk pasangan penyakit utama + penyerta: zat yang `TREATS` penyakit utama, bukan `UNSAFE_FOR` penyerta, tanpa bentrok Major dengan terapi penyerta; diurutkan dengan bobot `CLASHES_WITH.level`, `SUPPLIED_BY.leadTimeDays`, status tanggungan, dan bukti pemakaian (`icd_code`, `min_support`, `per_pair`, `limit`) |
| `GET` | `/api/queries/penyakit` | **Pendukung:** Daftar penyakit yang punya relasi `TREATS` (untuk Cek interaksi) |
| `GET` | `/api/queries/rekomendasi` | **Pendukung:** Rekomendasi & zat yang dihindari per penyakit untuk kombinasi penyakit (`icd` boleh berulang, `per_disease`) |
| `GET` | `/api/queries/cek-kombinasi` | **Pendukung:** Bentrok antar obat terpilih + pantangan terhadap penyakit (`drug`, `icd` boleh berulang) |
| `GET` | `/api/queries/kunjungan/{visit_id}/masalah` | **Pendukung:** Pasangan bentrok Major/Moderate per kunjungan + diagnosis pasien |
| `GET` | `/api/queries/q8` | **Q8 (Faisal):** Antisipasi obat kritis pemasok tunggal: stok menipis, dipakai banyak kunjungan, satu `SUPPLIED_BY` dengan `leadTimeDays` lama, plus alternatif berkandungan sama (`MADE_OF.strengthMg`) dari pemasok lain (`max_stock`, `min_visits`, `min_lead_time`, `max_alt`, `limit`) |

---

## Deklarasi Pengunaan AI

Kelompok menggunakan asisten AI Claude (Anthropic) melalui Claude Code selama pengerjaan proyek. Penggunaannya meliputi: peninjauan kesesuaian slide dan kueri dengan instruksi final project, penyusunan draf dan pengujian kueri Cypher, penelusuran galat saat menjalankan backend dan frontend, perapian antarmuka web, serta penyusunan draf laporan ini. <br>
Seluruh keluaran AI diperiksa, dijalankan, dan diuji kembali oleh anggota kelompok pada Neo4j dengan data proyek. Keputusan rancangan graf, pemilihan sumber data, dan isi akhir laporan menjadi tanggung jawab kelompok.


---

## Lisensi & Sumber Data Pihak Ketiga

Proyek ini dibuat untuk keperluan akademik dan non-komersial. Seluruh atribusi, sitasi ilmiah, dan ketentuan lisensi dataset pihak ketiga (**MIMIC-IV Clinical Database Demo**, **DDInter 2.0**, dan **Harvard PrimeKG**) tercantum lengkap pada [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
