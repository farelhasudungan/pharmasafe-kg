// =====================================================================
// QUERY PENDUKUNG FITUR "Cek interaksi" (bukan bagian Q1–Q8)
// REKOMENDASI OBAT UNTUK SEKUMPULAN PENYAKIT PASIEN
//
// Pertanyaan: "Pasien punya penyakit X, Y, Z. Untuk tiap penyakit, zat/obat apa yang
// paling aman diberikan, dan zat apa yang harus dihindari karena penyakit lainnya?"
//
// Penalaran graf (penyakit yang dipilih saling memengaruhi rekomendasi):
//   Ingredient -TREATS-> Disease(d)                          kandidat untuk d
//   Ingredient -UNSAFE_FOR-> Disease(lain yang dipilih)      dibuang -> daftar "hindari"
//   Ingredient -CLASHES_WITH{level}- Ingredient -TREATS-> Disease(lain)
//                                                            penalti bentrok dengan terapi penyakit lain
//   Visit -DIAGNOSED_WITH-> d, Visit ... CONTAINS_DRUG -> Drug -MADE_OF-> Ingredient
//                                                            bukti pemakaian nyata di RS
//   Drug -MADE_OF{strengthMg}-> Ingredient, Drug -SUPPLIED_BY{leadTimeDays, supplyPrice}-> Supplier
//                                                            produk yang bisa diberikan sekarang
//
// totalBobot (makin kecil makin baik) =
//     penaltiBentrok (Major 10, Moderate 3, Minor 1)
//   + 0.3 x leadTimeDays pemasok tercepat
//   + 2 jika produk tidak ditanggung, + 5 jika tidak ada produk berstok
//   - 3 x proporsi kunjungan penyakit ini yang sudah memakai zat tsb
//
// Parameter: $codes (list kode ICD, urutan = prioritas), $perDisease (jumlah rekomendasi)
// =====================================================================
UNWIND range(0, size($codes) - 1) AS urutan
MATCH (d:Disease {icdCode: $codes[urutan]})
WITH collect({d: d, urutan: urutan}) AS dipilih
WITH dipilih, [x IN dipilih | x.d] AS dxs
UNWIND dipilih AS item
WITH dxs, item.d AS d, item.urutan AS urutan
OPTIONAL MATCH (i:Ingredient)-[:TREATS]->(d)
WITH dxs, d, urutan, collect(DISTINCT i) AS kandidat
WITH dxs, d, urutan,
     [x IN kandidat WHERE EXISTS { MATCH (x)-[:UNSAFE_FOR]->(o) WHERE o IN dxs } |
        {zat: x.genericName,
         karena: [(x)-[:UNSAFE_FOR]->(o) WHERE o IN dxs | o.diseaseName]}] AS hindari,
     [x IN kandidat WHERE NOT EXISTS { MATCH (x)-[:UNSAFE_FOR]->(o) WHERE o IN dxs }] AS aman,
     COUNT { (:Visit)-[:DIAGNOSED_WITH]->(d) } AS kunjunganPenyakit
UNWIND (CASE WHEN size(aman) = 0 THEN [null] ELSE aman END) AS i
OPTIONAL MATCH (i)-[c:CLASHES_WITH]-(t:Ingredient)-[:TREATS]->(o:Disease)
WHERE o IN dxs AND o <> d
WITH dxs, d, urutan, hindari, kunjunganPenyakit, i,
     sum(CASE c.level WHEN 'Major' THEN 10 WHEN 'Moderate' THEN 3 WHEN 'Minor' THEN 1 ELSE 0 END) AS penaltiBentrok,
     collect(DISTINCT CASE WHEN c.level IN ['Major', 'Moderate']
                           THEN {zat: t.genericName, level: c.level, untuk: o.diseaseName} END) AS bentrokDengan
WITH dxs, d, urutan, hindari, kunjunganPenyakit, i, penaltiBentrok, bentrokDengan,
     CASE WHEN i IS NULL THEN 0 ELSE size([(v:Visit)-[:DIAGNOSED_WITH]->(d)
          WHERE EXISTS { (v)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(i) } | v]) END AS dipakai
CALL {
  WITH i
  OPTIONAL MATCH (p:Drug)-[m:MADE_OF]->(i)
  WHERE p.stock > 0
  OPTIONAL MATCH (p)-[sb:SUPPLIED_BY]->(s:Supplier)
  RETURN p, m, sb, s
  ORDER BY CASE WHEN p:Covered THEN 0 ELSE 1 END, sb.leadTimeDays ASC, sb.supplyPrice ASC
  LIMIT 1
}
WITH dxs, d, urutan, hindari, kunjunganPenyakit, i, penaltiBentrok, bentrokDengan, dipakai, p, m, sb, s,
     round(penaltiBentrok
           + 0.3 * coalesce(sb.leadTimeDays, 7)
           + CASE WHEN p IS NULL THEN 5 WHEN p:Covered THEN 0 ELSE 2 END
           - 3.0 * dipakai / CASE WHEN kunjunganPenyakit = 0 THEN 1 ELSE kunjunganPenyakit END, 2) AS totalBobot
ORDER BY urutan, totalBobot ASC
WITH d, urutan, hindari, kunjunganPenyakit,
     collect(CASE WHEN i IS NULL THEN null ELSE {
       zat: i.genericName, idZat: i.ingrId,
       status: CASE WHEN penaltiBentrok = 0 THEN 'Aman' ELSE 'Perhatian' END,
       penaltiBentrok: penaltiBentrok, bentrokDengan: bentrokDengan[..4],
       dipakaiKunjungan: dipakai,
       idObat: p.drugId, obat: p.name, dosisMg: m.strengthMg, stok: p.stock,
       ditanggung: p:Covered, pemasok: s.company, leadTimeDays: sb.leadTimeDays,
       supplyPrice: sb.supplyPrice, totalBobot: totalBobot
     } END) AS semua
RETURN d.icdCode AS kode, d.diseaseName AS penyakit, d:Chronic AS kronis, urutan,
       kunjunganPenyakit, size(semua) AS jumlahKandidat,
       semua[..$perDisease] AS rekomendasi,
       size(hindari) AS jumlahDihindari, hindari[..8] AS hindari
ORDER BY urutan
