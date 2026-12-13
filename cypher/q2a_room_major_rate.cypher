MATCH (r:RoomUnit)<-[:TREATED_AT]-(v:Visit)
WITH r, count(DISTINCT v) AS totalKunjungan
MATCH (r)<-[:TREATED_AT]-(v2:Visit)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(d:Drug)
WITH r, totalKunjungan, v2, collect(DISTINCT d) AS drugs
UNWIND drugs AS a
UNWIND drugs AS b
WITH r, totalKunjungan, v2, a, b WHERE elementId(a) < elementId(b)
MATCH (a)-[:MADE_OF]->(:Ingredient)-[c:CLASHES_WITH]-(:Ingredient)<-[:MADE_OF]-(b)
RETURN r.roomName AS ruang, totalKunjungan,
       count(DISTINCT CASE WHEN c.level = 'Major' THEN v2 END) AS kunjunganMajor,
       round(100.0 * count(DISTINCT CASE WHEN c.level = 'Major' THEN v2 END) / totalKunjungan, 1) AS persenMajor
ORDER BY persenMajor DESC;