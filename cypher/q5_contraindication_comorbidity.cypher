// =====================================================================
// Q5 (Mathias) - Pantangan Penyakit Penyerta
// Pertanyaan: obat mana yang mengobati penyakit UTAMA pasien, tetapi
//   berbahaya (UNSAFE_FOR) untuk penyakit LAIN pasien di kunjungan yang sama?
// Property relasi: DIAGNOSED_WITH.isPrimary, CONTAINS_DRUG.durationDays
// Parameter: $visitId ('' = semua kunjungan), $bobotKronis (pengali penyakit kronis)
// =====================================================================

// 1) Penyakit utama kunjungan
MATCH (p:Patient)-[:HAD_VISIT]->(v:Visit)-[:DIAGNOSED_WITH {isPrimary: true}]->(utama:Disease)
WHERE $visitId = '' OR v.visitId = $visitId

// 2) Obat di resep yang zatnya MENGOBATI penyakit utama
MATCH (v)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[cd:CONTAINS_DRUG]->(d:Drug)-[:MADE_OF]->(i:Ingredient)-[:TREATS]->(utama)

// 3) ...tetapi zat yang sama PANTANGAN untuk penyakit lain di kunjungan yang sama
MATCH (i)-[:UNSAFE_FOR]->(lain:Disease)<-[:DIAGNOSED_WITH {isPrimary: false}]-(v)

// 4) Skor = total hari minum x pengali kalau penyakit yang terganggu kronis
WITH p, v, d, i, utama, lain, sum(cd.durationDays) AS durasiHari
WITH p, v, d, i, utama, lain, durasiHari,
     durasiHari * CASE WHEN lain:Chronic THEN $bobotKronis ELSE 1 END AS skorKonflik
RETURN v.visitId AS kunjungan,
       p.patientId AS pasien,
       d.drugId AS drugId,
       d.name AS obat,
       i.genericName AS zat,
       utama.diseaseName AS penyakitUtama,
       lain.diseaseName AS penyakitTerganggu,
       lain:Chronic AS kronis,
       round(durasiHari, 1) AS durasiHari,
       round(skorKonflik, 1) AS skorKonflik
ORDER BY skorKonflik DESC
