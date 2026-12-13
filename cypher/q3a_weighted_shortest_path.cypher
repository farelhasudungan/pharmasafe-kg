// ============================================================================
// Q3a — Weighted Shortest Path: Rekomendasi Obat Pengganti Aman & Optimal
// Pembuat: Farrel Hasudungan Immanuel Limbong (5025241016)
// Algoritma: Taxonomic Shortest Path + Edge Weight Penalti (c.level)
//            + Tie-Breaker Rantai Pasok (s.leadTimeDays, s.supplyPrice)
// ============================================================================
// Catatan Demo / Backend FastAPI:
// Ganti nilai hardcoded '20044587' dan 'DRG0707' menjadi parameter $visitId dan $drugId.
// Contoh kasus riil lain di dataset:
//   - visitId: '20044587', drugId: 'DRG0707' (TraMADOL — bentrok Major dengan Morphine & Metoclopramide)
//   - visitId: '20199380', drugId: 'DRG0744' (Warfarin — bentrok Major dengan Apixaban & Heparin)

WITH '20044587' AS targetVisitId, 'DRG0707' AS targetDrugId

// 1. Ambil obat bermasalah, kandungan, kategori, dan konteks kunjungan pasien
MATCH (v:Visit {visitId: targetVisitId})
MATCH (origDrug:Drug {drugId: targetDrugId})-[origMade:MADE_OF]->(origIng:Ingredient)-[:IN_CATEGORY]->(origCat:DrugCategory)
WHERE NOT origCat.catCode STARTS WITH 'U'

// Kumpulkan seluruh zat aktif lain & seluruh penyakit pada kunjungan yang sama
OPTIONAL MATCH (v)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(otherIng:Ingredient)
WHERE otherIng <> origIng
WITH v, origDrug, origMade, origIng, origCat, collect(DISTINCT otherIng) AS zatLainPasien

OPTIONAL MATCH (v)-[:DIAGNOSED_WITH]->(ds:Disease)
WITH v, origDrug, origMade, origIng, origCat, zatLainPasien, collect(DISTINCT ds) AS penyakitPasien

// 2. Shortest Path pada pohon kategori obat (maks 2 hop = tetap dalam 1 kelas terapi Level-2 yang sama)
MATCH (candCat:DrugCategory)
WHERE NOT candCat.catCode STARTS WITH 'U'
  AND (candCat = origCat OR EXISTS { (origCat)-[:SUBCATEGORY_OF*1..2]-(candCat) })
OPTIONAL MATCH path = shortestPath((origCat)-[:SUBCATEGORY_OF*1..2]-(candCat))
WHERE candCat <> origCat
  AND ALL(n IN nodes(path) WHERE NOT n.catCode STARTS WITH 'U')
WITH v, origDrug, origMade, origIng, zatLainPasien, penyakitPasien, candCat,
     CASE WHEN candCat = origCat THEN 0 ELSE length(path) END AS jarakKategori,
     CASE WHEN candCat = origCat THEN [origCat.catName] ELSE [n IN nodes(path) | n.catName] END AS jalurKategori
WHERE jarakKategori IS NOT NULL

// 3. Cari kandidat obat tanggungan RS (:Covered) yang stoknya tersedia & bebas pantangan penyakit pasien
MATCH (candDrug:Drug:Covered)-[candMade:MADE_OF]->(candIng:Ingredient)-[:IN_CATEGORY]->(candCat)
WHERE candDrug <> origDrug
  AND candIng <> origIng
  AND candDrug.stock > 0
  AND NOT EXISTS {
    MATCH (candIng)-[:UNSAFE_FOR]->(dPasien:Disease)
    WHERE dPasien IN penyakitPasien
  }

// 4. Hitung bobot penalti bentrok (edge weight dari c.level) terhadap seluruh zat aktif lain pasien
OPTIONAL MATCH (candIng)-[c:CLASHES_WITH]-(o:Ingredient)
WHERE o IN zatLainPasien AND c.level IN ['Major', 'Moderate', 'Minor']
WITH origDrug, origMade, origIng, candDrug, candMade, candIng, jarakKategori, jalurKategori,
     count(CASE WHEN c.level = 'Major' THEN 1 END) AS bentrokMajor,
     count(CASE WHEN c.level = 'Moderate' THEN 1 END) AS bentrokModerate,
     count(CASE WHEN c.level = 'Minor' THEN 1 END) AS bentrokMinor,
     coalesce(sum(
       CASE c.level
         WHEN 'Major' THEN 10
         WHEN 'Moderate' THEN 3
         WHEN 'Minor' THEN 1
         ELSE 0
       END
     ), 0) AS penaltiBentrok

// Eliminasi kandidat yang masih memicu bentrok Major
WHERE bentrokMajor = 0

// 5. Ambil pemasok terbaik untuk tie-breaker (leadTimeDays tercepat, supplyPrice termurah)
MATCH (candDrug)-[supRel:SUPPLIED_BY]->(sup:Supplier)
WITH origDrug, origMade, origIng, candDrug, candMade, candIng,
     jarakKategori, jalurKategori, penaltiBentrok, bentrokModerate, bentrokMinor,
     (jarakKategori + penaltiBentrok) AS totalBobotJalur,
     sup.company AS pemasok,
     supRel.leadTimeDays AS leadTimeDays,
     supRel.supplyPrice AS supplyPrice
ORDER BY candDrug.drugId, leadTimeDays ASC, supplyPrice ASC

// Pilih 1 pemasok terbaik per obat kandidat agar hasil tidak duplikat per supplier
WITH origDrug, origMade, origIng, candDrug, candMade, candIng,
     jarakKategori, jalurKategori, penaltiBentrok, bentrokModerate, bentrokMinor, totalBobotJalur,
     collect({pemasok: pemasok, leadTimeDays: leadTimeDays, supplyPrice: supplyPrice})[0] AS bestSup

RETURN origDrug.name AS obatAwal,
       origIng.genericName AS zatAwal,
       origMade.strengthMg AS dosisAwalMg,
       candDrug.drugId AS idPengganti,
       candDrug.name AS obatPengganti,
       candIng.genericName AS zatPengganti,
       candMade.strengthMg AS dosisPenggantiMg,
       candDrug.stock AS stokRS,
       jarakKategori,
       penaltiBentrok,
       totalBobotJalur,
       bentrokModerate,
       bentrokMinor,
       jalurKategori,
       bestSup.pemasok AS pemasokTerbaik,
       bestSup.leadTimeDays AS leadTimeDays,
       bestSup.supplyPrice AS supplyPrice
ORDER BY totalBobotJalur ASC,
         penaltiBentrok ASC,
         jarakKategori ASC,
         leadTimeDays ASC,
         supplyPrice ASC
LIMIT 10;
