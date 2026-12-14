// =====================================================================
// Q7 (Faisal Azmi Sirajuddin, 5025231127)
// REKOMENDASI OBAT AMAN UNTUK PASANGAN PENYAKIT (penyakit utama + penyerta)
//
// Pertanyaan: "Untuk pasien dengan kombinasi penyakit utama X dan penyakit
// penyerta Y yang sering muncul, zat aktif / obat apa yang paling aman
// diberikan untuk penyakit utamanya, dan zat apa yang harus dihindari?"
//
// Penalaran graf:
//   Visit -DIAGNOSED_WITH{isPrimary:true}-> Disease(utama)
//   Visit -DIAGNOSED_WITH{isPrimary:false}-> Disease(penyerta)
//   Ingredient -TREATS-> Disease(utama)            kandidat zat
//   Ingredient -UNSAFE_FOR-> Disease(penyerta)     dibuang (masuk "dihindari")
//   Ingredient -CLASHES_WITH{level}- Ingredient -TREATS-> Disease(penyerta)
//                                                  penalti bentrok dengan terapi penyerta
//   Drug -MADE_OF{strengthMg}-> Ingredient, Drug -SUPPLIED_BY{leadTimeDays, supplyPrice}-> Supplier
//
// Bobot (makin kecil makin baik):
//   totalBobot = penaltiBentrok (Major 10, Moderate 3, Minor 1)
//              + 0.3 x leadTimeDays pemasok tercepat
//              + 2 jika obat tidak ditanggung
//              - 3 x proporsi kunjungan pasangan ini yang sudah memakai zat tsb (bukti klinis)
//   Kandidat yang punya bentrok Major dengan terapi penyerta tidak direkomendasikan.
//
// Penyakit penyerta tanpa relasi TREATS/UNSAFE_FOR (mis. kode riwayat, DNR) dilewati karena
// tidak mengubah rekomendasi. Urutan: pasangan tersering, lalu yang paling banyak zat dihindari.
//
// Parameter: $icdCode ('' = semua; cocok dengan kode penyakit utama ATAU penyerta),
//            $minSupport (minimal kunjungan pasangan), $perPair (jumlah rekomendasi), $limit
// =====================================================================
MATCH (v:Visit)-[:DIAGNOSED_WITH {isPrimary: true}]->(dp:Disease)
MATCH (v)-[s:DIAGNOSED_WITH]->(dc:Disease)
WHERE coalesce(s.isPrimary, false) = false AND dc <> dp
  // penyerta harus punya kaitan obat (TREATS / UNSAFE_FOR); kode administratif (riwayat, DNR, dll.) dilewati
  AND EXISTS { (:Ingredient)-[:TREATS|UNSAFE_FOR]->(dc) }
  AND ($icdCode = '' OR dp.icdCode = $icdCode OR dc.icdCode = $icdCode)
WITH dp, dc, collect(DISTINCT v) AS kunjungan
WHERE size(kunjungan) >= $minSupport
MATCH (i:Ingredient)-[:TREATS]->(dp)
WITH dp, dc, kunjungan, collect(DISTINCT i) AS kandidat
WITH dp, dc, kunjungan,
     [x IN kandidat WHERE EXISTS { (x)-[:UNSAFE_FOR]->(dc) } | x.genericName] AS dihindari,
     [x IN kandidat WHERE NOT EXISTS { (x)-[:UNSAFE_FOR]->(dc) }
                      AND NOT EXISTS { (x)-[:UNSAFE_FOR]->(dp) }] AS aman
UNWIND aman AS i
OPTIONAL MATCH (i)-[c:CLASHES_WITH]-(t:Ingredient)-[:TREATS]->(dc)
WITH dp, dc, kunjungan, dihindari, i,
     sum(CASE c.level WHEN 'Major' THEN 10 WHEN 'Moderate' THEN 3 WHEN 'Minor' THEN 1 ELSE 0 END) AS penaltiBentrok,
     count(CASE WHEN c.level = 'Major' THEN 1 END) AS bentrokMajor,
     count(CASE WHEN c.level = 'Moderate' THEN 1 END) AS bentrokModerate,
     count(CASE WHEN c.level = 'Minor' THEN 1 END) AS bentrokMinor
WHERE bentrokMajor = 0
WITH dp, dc, kunjungan, dihindari, i, penaltiBentrok, bentrokModerate, bentrokMinor,
     size([vv IN kunjungan WHERE EXISTS {
       (vv)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(i)
     }]) AS dipakai
CALL {
  WITH i
  MATCH (d:Drug)-[m:MADE_OF]->(i)
  WHERE d.stock > 0
  OPTIONAL MATCH (d)-[sb:SUPPLIED_BY]->(sup:Supplier)
  RETURN d, m, sb, sup
  ORDER BY CASE WHEN d:Covered THEN 0 ELSE 1 END, sb.leadTimeDays ASC, sb.supplyPrice ASC
  LIMIT 1
}
WITH dp, dc, kunjungan, dihindari, i, penaltiBentrok, bentrokModerate, bentrokMinor, dipakai, d, m, sb, sup,
     round(penaltiBentrok
           + 0.3 * coalesce(sb.leadTimeDays, 7)
           + CASE WHEN d:Covered THEN 0 ELSE 2 END
           - 3.0 * dipakai / size(kunjungan), 2) AS totalBobot
ORDER BY totalBobot ASC
WITH dp, dc, kunjungan, dihindari,
     collect({
       zat: i.genericName, idObat: d.drugId, obat: d.name, dosisMg: m.strengthMg,
       stok: d.stock, ditanggung: d:Covered,
       penaltiBentrok: penaltiBentrok, bentrokModerate: bentrokModerate, bentrokMinor: bentrokMinor,
       dipakaiKunjungan: dipakai, pemasok: sup.company, leadTimeDays: sb.leadTimeDays,
       supplyPrice: sb.supplyPrice, totalBobot: totalBobot
     })[..$perPair] AS rekomendasi
RETURN dp.icdCode AS kodeUtama, dp.diseaseName AS penyakitUtama,
       dc.icdCode AS kodePenyerta, dc.diseaseName AS penyakitPenyerta,
       size(kunjungan) AS jumlahKunjungan,
       rekomendasi,
       size(dihindari) AS jumlahDihindari,
       dihindari[..5] AS zatDihindari
ORDER BY jumlahKunjungan DESC, jumlahDihindari DESC, rekomendasi[0].totalBobot DESC
LIMIT $limit;
