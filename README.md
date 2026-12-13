# PharmaSafeKG

**Sistem Pendukung Keputusan Peresepan Klinis, Deteksi Interaksi Obat Bentrok, dan Rekomendasi Substitusi Obat Formularium Berbasis Graph Database (Neo4j)**

Final Project Mata Kuliah **Rekayasa Sistem Berbasis Pengetahuan (RSBP) 2026**  
Departemen Teknik Informatika, FTEIC — Institut Teknologi Sepuluh Nopember (ITS)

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
│           └── queries.py          # /api/queries/q1 .. q4b-gds (siap tambah q5..q8)
├── cypher/                         # Kumpulan skrip Cypher untuk Neo4j Desktop
│   ├── 00_import_neo4j.cypher      # Constraint & LOAD CSV seluruh 18 file dataset
│   ├── q1_polypharmacy_risk.cypher
│   ├── q2a_room_major_rate.cypher
│   ├── q2b_room_top_clash_substitute.cypher
│   ├── q3a_weighted_shortest_path.cypher
│   ├── q3b_hospital_substitution_audit.cypher
│   ├── q4a_weighted_degree_cypher.cypher
│   └── q4b_gds_centrality.cypher
├── dataset/                        # 18 file CSV bersih hasil harmonisasi data riil
└── docs/                           # Dokumen tugas, slide Pra-FP, catatan revisi, panduan demo
```

---

## Ringkasan Skema Neo4j

* **10 Label Node** (dengan hierarki bertingkat `>= 2` level): `:Patient` (`:Elderly` / `:Adult`), `:Visit` (`:Emergency` / `:Inpatient`), `:RoomUnit`, `:Doctor`, `:Prescription`, `:Drug` (`:Covered` / `:Uncovered` & `:Generic` / `:Branded`), `:Supplier`, `:DrugCategory` (pohon 3 level via `:SUBCATEGORY_OF`), `:Ingredient`, dan `:Disease` (`:Chronic` / `:Acute`).
* **13 Jenis Relasi Semantik** lengkap dengan *relationship properties* yang dipakai langsung di penalaran bisnis:
  * `[:CLASHES_WITH {level, riskWeight}]` — bobot penalti risiko bentrok (`Major=3`, `Moderate=2`, `Minor=1`).
  * `[:SUPPLIED_BY {leadTimeDays, supplyPrice}]` — *tie-breaker* kecepatan & harga pemasok.
  * `[:MADE_OF {strengthMg}]` — perbandingan takaran dosis obat.
  * `[:DIAGNOSED_WITH {isPrimary}]` — pembeda penyakit utama vs penyakit penyerta.
  * `[:CONTAINS_DRUG {startTime, stopTime, durationDays}]` — durasi konsumsi obat.
* **Algoritma Penalaran Graf:**
  1. **Weighted Shortest Path (`Q3a`, `Q3b`)** — mencari obat pengganti terdekat di hierarki `:DrugCategory` (`*1..2`) dengan bobot penalti `c.level`, bebas `:UNSAFE_FOR`, serta *tie-breaker* `leadTimeDays` & `supplyPrice`.
  2. **Weighted Degree & Betweenness Centrality (`Q4a`, `Q4b-GDS`)** — mengidentifikasi zat aktif pemicu konflik tertinggi menggunakan Cypher maupun plugin resmi **Neo4j Graph Data Science (GDS)**.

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

### 4. Uji API via Swagger UI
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

---

## Lisensi & Sumber Data Pihak Ketiga

Proyek ini dibuat untuk keperluan akademik dan non-komersial. Seluruh atribusi, sitasi ilmiah, dan ketentuan lisensi dataset pihak ketiga (**MIMIC-IV Clinical Database Demo**, **DDInter 2.0**, dan **Harvard PrimeKG**) tercantum lengkap pada [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
