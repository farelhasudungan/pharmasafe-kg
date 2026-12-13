// ============================================================================
// Q4a — Weighted Degree Centrality (Pure Cypher — Tanpa Plugin GDS)
// Pembuat: Farrel Hasudungan Immanuel Limbong (5025241016)
// Algoritma: Weighted Degree Centrality pada jejaring [:CLASHES_WITH]
//            dengan bobot Major=3, Moderate=2, Minor=1 (Unknown diabaikan),
//            dikorelasikan dengan volume kunjungan pasien aktual di RS.
// ============================================================================

MATCH (i:Ingredient)-[c:CLASHES_WITH]-(other:Ingredient)
WHERE c.level IN ['Major', 'Moderate', 'Minor']
WITH i, other,
     max(CASE c.level
       WHEN 'Major' THEN 3
       WHEN 'Moderate' THEN 2
       WHEN 'Minor' THEN 1
       ELSE 0
     END) AS bobotTertinggi,
     collect(DISTINCT c.level) AS levels
WITH i,
     sum(bobotTertinggi) AS weightedDegreeCentrality,
     count(other) AS totalPasanganBentrok,
     count(CASE WHEN 'Major' IN levels THEN 1 END) AS jumlahMajor,
     count(CASE WHEN 'Moderate' IN levels THEN 1 END) AS jumlahModerate,
     count(CASE WHEN 'Minor' IN levels THEN 1 END) AS jumlahMinor

// Korelasikan dengan eksposur nyata (berapa banyak kunjungan RS yang memakai zat ini)
OPTIONAL MATCH (v:Visit)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(i)
WITH i, weightedDegreeCentrality, totalPasanganBentrok, jumlahMajor, jumlahModerate, jumlahMinor,
     count(DISTINCT v) AS jumlahKunjunganTerpapar

OPTIONAL MATCH (i)-[:IN_CATEGORY]->(cat:DrugCategory)

RETURN i.ingrId AS idZat,
       i.genericName AS kandunganObat,
       cat.catName AS kategoriObat,
       weightedDegreeCentrality,
       jumlahMajor,
       jumlahModerate,
       jumlahMinor,
       totalPasanganBentrok,
       jumlahKunjunganTerpapar,
       (weightedDegreeCentrality * jumlahKunjunganTerpapar) AS skorPrioritasRS,
       CASE
         WHEN weightedDegreeCentrality >= 200 AND jumlahKunjunganTerpapar >= 20 THEN 'HIGH-ALERT WAJIB'
         WHEN weightedDegreeCentrality >= 200 THEN 'RISIKO JARINGAN TINGGI'
         ELSE 'PENGAWASAN STANDAR'
       END AS statusKebijakanRS
ORDER BY weightedDegreeCentrality DESC, skorPrioritasRS DESC
LIMIT 20;
