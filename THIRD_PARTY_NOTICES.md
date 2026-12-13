# Third-Party Dataset & Software Notices

Proyek **PharmaSafeKG** menggunakan beberapa dataset riset biomedis terbuka dan pustaka perangkat lunak sumber terbuka (*open-source*) untuk keperluan akademik/edukasi (non-komersial). Seluruh hak cipta dan ketentuan lisensi tetap berada pada pemegang lisensi masing-masing.

---

## 1. Third-Party Datasets

### 1.1 MIMIC-IV Clinical Database Demo (v2.2)
* **Penyedia:** MIT Laboratory for Computational Physiology & Beth Israel Deaconess Medical Center
* **Sumber Resmi:** https://physionet.org/content/mimic-iv-demo/2.2/
* **Lisensi:** Open Data Commons Attribution License v1.0 (ODC-By 1.0) — *Open Access, HIPAA de-identified demo subset (100 patients)*.
* **Penggunaan di Proyek:** Data dasar tabel `patients.csv`, `visits.csv`, `visit_room.csv`, `room_units.csv`, `diseases.csv`, `visit_disease.csv`, `prescriptions.csv`, dan `prescription_drug.csv`.
* **Sitasi:**
  > Johnson, A., Bulgarelli, L., Pollard, T., Horng, S., Celi, L. A., & Mark, R. (2023). *MIMIC-IV Clinical Database Demo (version 2.2)*. PhysioNet. https://doi.org/10.13026/dp1f-ex47

### 1.2 DDInter 2.0 (Drug-Drug Interactions Database)
* **Penyedia:** Computational Biology & Drug Design Group (SCBDD), Central South University
* **Sumber Resmi:** https://ddinter2.scbdd.com/
* **Lisensi:** Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (**CC BY-NC-SA 4.0**) — **khusus non-komersial**.
* **Penggunaan di Proyek:** Data interaksi antar-zat aktif (`ingredient_clashes.csv` beserta atribut tingkat keparahan `Major`, `Moderate`, `Minor`, `Unknown`) serta pemetaan hierarki klasifikasi ATC pada `drug_categories.csv` dan `ingredients.csv`.
* **Sitasi:**
  > Tian, Y., Yi, J., Wang, N., Wu, C., Peng, J., Liu, S., Yang, G., & Cao, D. (2025). *DDInter 2.0: an enhanced drug interaction resource with expanded data coverage, new interaction types, and improved user interface*. Nucleic Acids Research, 53(D1), D1356–D1362. https://doi.org/10.1093/nar/gkae726

### 1.3 PrimeKG (Precision Medicine Knowledge Graph)
* **Penyedia:** Harvard Medical School (Zitnik Lab) — Harvard Dataverse
* **Sumber Resmi:** https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/IXA7BM
* **Lisensi:** Creative Commons Zero v1.0 Universal (**CC0 1.0** — Public Domain Dedication).
* **Penggunaan di Proyek:** Relasi indikasi (`ingredient_treats.csv` → `:TREATS`) dan kontraindikasi (`ingredient_unsafe.csv` → `:UNSAFE_FOR`) antara zat aktif obat dan penyakit.
* **Sitasi:**
  > Chandak, P., Huang, K., & Zitnik, M. (2023). *Building a knowledge graph to enable precision medicine*. Scientific Data, 10, 67. https://doi.org/10.1038/s41597-023-01960-3

### 1.4 Data Operasional Pelengkap (Sintetis Beracuan)
Karena dataset publik rumah sakit tidak memuat informasi rahasia operasional atau identitas personal dokter, atribut berikut dibangkitkan secara sintetis untuk simulasi kebijakan rumah sakit dengan mengacu pada struktur katalog Formularium Nasional (**e-Fornas Kemenkes RI**, https://e-fornas.kemkes.go.id/):
* `doctors.csv` (nama dokter fiktif & departemen)
* `suppliers.csv` & `drug_supplier.csv` (distributor farmasi, `leadTimeDays`, `supplyPrice`)
* Atribut `stock`, `price`, `isCovered`, dan `isGeneric` pada `drugs.csv` serta `strengthMg` pada `drug_ingredient.csv`.

---

## 2. Catatan Penggunaan Non-Komersial
Karena **DDInter 2.0** dirilis di bawah lisensi **CC BY-NC-SA 4.0**, turunan dataset pada folder `dataset/` dalam repositori ini hanya boleh digunakan untuk tujuan **pendidikan, riset, dan non-komersial**, serta wajib mencantumkan atribusi sumber asli dan lisensi yang sama apabila didistribusikan ulang.

---

## 3. Third-Party Open-Source Software
* **Neo4j & Neo4j Graph Data Science (GDS)** — Neo4j, Inc. (https://neo4j.com/)
* **Neo4j Python Driver (`neo4j`)** — Apache License 2.0
* **FastAPI** — MIT License (https://fastapi.tiangolo.com/)
* **Uvicorn** — BSD 3-Clause License (https://www.uvicorn.org/)
* **Pydantic** — MIT License
