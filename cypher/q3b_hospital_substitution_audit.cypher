// ============================================================================
// Q3b — Audit Otomatis Substitusi Obat Bermasalah (Skala Rumah Sakit)
// Pembuat: Farrel Hasudungan Immanuel Limbong (5025241016)
// Tujuan: Menemukan resep bermasalah (bentrok Major atau stok=0) secara otomatis
//         lalu memilih 3 kandidat pengganti terbaik via Weighted Shortest Path
//         + tie-breaker leadTimeDays & supplyPrice.
// ============================================================================

MATCH (v:Visit)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(origDrug:Drug)-[:MADE_OF]->(origIng:Ingredient)-[:IN_CATEGORY]->(origCat:DrugCategory)
WHERE NOT origCat.catCode STARTS WITH 'U'
  AND (
    origDrug.stock = 0
    OR EXISTS {
      MATCH (v)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(otherIng:Ingredient)
      MATCH (origIng)-[c:CLASHES_WITH]-(otherIng)
      WHERE otherIng <> origIng AND c.level = 'Major'
    }
  )
WITH DISTINCT v, origDrug, origIng, origCat
LIMIT 15

// Kumpulkan konteks zat aktif lain & penyakit pada kunjungan
OPTIONAL MATCH (v)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(otherIng:Ingredient)
WHERE otherIng <> origIng
WITH v, origDrug, origIng, origCat, collect(DISTINCT otherIng) AS zatLainPasien

OPTIONAL MATCH (v)-[:DIAGNOSED_WITH]->(ds:Disease)
WITH v, origDrug, origIng, origCat, zatLainPasien, collect(DISTINCT ds) AS penyakitPasien

// Shortest Path pada hierarki kategori obat (maks 2 hop)
MATCH (candCat:DrugCategory)
WHERE NOT candCat.catCode STARTS WITH 'U'
  AND (candCat = origCat OR EXISTS { (origCat)-[:SUBCATEGORY_OF*1..2]-(candCat) })
OPTIONAL MATCH path = shortestPath((origCat)-[:SUBCATEGORY_OF*1..2]-(candCat))
WHERE candCat <> origCat
  AND ALL(n IN nodes(path) WHERE NOT n.catCode STARTS WITH 'U')
WITH v, origDrug, origIng, zatLainPasien, penyakitPasien, candCat,
     CASE WHEN candCat = origCat THEN 0 ELSE length(path) END AS jarakKategori
WHERE jarakKategori IS NOT NULL

MATCH (candDrug:Drug:Covered)-[:MADE_OF]->(candIng:Ingredient)-[:IN_CATEGORY]->(candCat)
WHERE candDrug <> origDrug
  AND candIng <> origIng
  AND candDrug.stock > 0
  AND NOT EXISTS {
    MATCH (candIng)-[:UNSAFE_FOR]->(dPasien:Disease)
    WHERE dPasien IN penyakitPasien
  }

// Hitung bobot penalti risiko dari c.level
OPTIONAL MATCH (candIng)-[c:CLASHES_WITH]-(o:Ingredient)
WHERE o IN zatLainPasien AND c.level IN ['Major', 'Moderate', 'Minor']
WITH v, origDrug, origIng, candDrug, candIng, jarakKategori,
     count(CASE WHEN c.level = 'Major' THEN 1 END) AS bentrokMajor,
     coalesce(sum(
       CASE c.level
         WHEN 'Major' THEN 10
         WHEN 'Moderate' THEN 3
         WHEN 'Minor' THEN 1
         ELSE 0
       END
     ), 0) AS penaltiBentrok
WHERE bentrokMajor = 0

// Tie-breaker pemasok tercepat & termurah
MATCH (candDrug)-[supRel:SUPPLIED_BY]->(sup:Supplier)
WITH v, origDrug, origIng, candDrug, candIng, jarakKategori, penaltiBentrok,
     (jarakKategori + penaltiBentrok) AS totalBobotJalur,
     sup.company AS pemasok,
     supRel.leadTimeDays AS leadTimeDays,
     supRel.supplyPrice AS supplyPrice
ORDER BY v.visitId, origDrug.drugId, totalBobotJalur ASC, leadTimeDays ASC, supplyPrice ASC

WITH v.visitId AS kunjungan,
     origDrug.name AS obatBermasalah,
     origIng.genericName AS zatBermasalah,
     CASE WHEN origDrug.stock = 0 THEN 'Stok Habis' ELSE 'Bentrok Major' END AS alasanGanti,
     collect({
       obatPengganti: candDrug.name,
       zatPengganti: candIng.genericName,
       totalBobot: totalBobotJalur,
       jarakKategori: jarakKategori,
       penaltiBentrok: penaltiBentrok,
       pemasok: pemasok,
       leadTimeDays: leadTimeDays,
       supplyPrice: supplyPrice
     })[..3] AS top3Rekomendasi
RETURN kunjungan, obatBermasalah, zatBermasalah, alasanGanti, top3Rekomendasi
ORDER BY kunjungan ASC
LIMIT 15;
