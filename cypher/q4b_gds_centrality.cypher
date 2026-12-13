// ============================================================================
// Q4b — Weighted Degree & Betweenness Centrality (Native Neo4j GDS Plugin)
// Pembuat: Farrel Hasudungan Immanuel Limbong (5025241016)
// Prasyarat: Plugin "Graph Data Science Library" aktif di Neo4j Desktop.
// Jalankan langkah 1 s.d. 5 secara berurutan di Neo4j Browser.
// ============================================================================

// --- LANGKAH 1: Tambahkan properti numerik riskWeight pada [:CLASHES_WITH] ---
MATCH ()-[c:CLASHES_WITH]->()
SET c.riskWeight = CASE c.level
  WHEN 'Major' THEN 3.0
  WHEN 'Moderate' THEN 2.0
  WHEN 'Minor' THEN 1.0
  ELSE 0.0
END;

// --- LANGKAH 2: Buat proyeksi graf in-memory (hanya Major/Moderate/Minor, UNDIRECTED) ---
CALL gds.graph.drop('clashGraph', false) YIELD graphName;

MATCH (source:Ingredient)-[c:CLASHES_WITH]->(target:Ingredient)
WHERE c.level IN ['Major', 'Moderate', 'Minor']
RETURN gds.graph.project(
  'clashGraph',
  source,
  target,
  {
    relationshipType: 'CLASHES_WITH',
    relationshipProperties: { riskWeight: c.riskWeight }
  },
  { undirectedRelationshipTypes: ['CLASHES_WITH'] }
);

// --- LANGKAH 3: Jalankan Weighted Degree Centrality (GDS Native) ---
CALL gds.degree.stream('clashGraph', {
  relationshipWeightProperty: 'riskWeight'
})
YIELD nodeId, score AS weightedDegree
WITH gds.util.asNode(nodeId) AS i, weightedDegree
WHERE weightedDegree > 0
OPTIONAL MATCH (v:Visit)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(i)
WITH i, weightedDegree, count(DISTINCT v) AS jumlahKunjunganTerpapar
OPTIONAL MATCH (i)-[:IN_CATEGORY]->(cat:DrugCategory)
RETURN i.ingrId AS idZat,
       i.genericName AS kandunganObat,
       cat.catName AS kategoriObat,
       toInteger(weightedDegree) AS gdsWeightedDegree,
       jumlahKunjunganTerpapar,
       toInteger(weightedDegree * jumlahKunjunganTerpapar) AS skorPrioritasRS
ORDER BY gdsWeightedDegree DESC, skorPrioritasRS DESC
LIMIT 15;

// --- LANGKAH 4: Jalankan Betweenness Centrality (GDS Native) ---
CALL gds.betweenness.stream('clashGraph')
YIELD nodeId, score AS betweennessScore
WITH gds.util.asNode(nodeId) AS i, round(betweennessScore, 2) AS betweenness
WHERE betweenness > 0
OPTIONAL MATCH (v:Visit)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(i)
WITH i, betweenness, count(DISTINCT v) AS jumlahKunjunganTerpapar
RETURN i.ingrId AS idZat,
       i.genericName AS kandunganObat,
       betweenness AS gdsBetweennessCentrality,
       jumlahKunjunganTerpapar
ORDER BY gdsBetweennessCentrality DESC
LIMIT 15;

// --- LANGKAH 5 (Opsional — setelah selesai): Bersihkan memori proyeksi GDS ---
// CALL gds.graph.drop('clashGraph', false) YIELD graphName;
