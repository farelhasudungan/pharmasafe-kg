MATCH (r:RoomUnit)<-[:TREATED_AT]-(v:Visit)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(i:Ingredient)
WITH r, v, collect(DISTINCT i) AS zat
UNWIND zat AS a
UNWIND zat AS b
WITH r, v, a, b WHERE elementId(a) < elementId(b)
MATCH (a)-[c:CLASHES_WITH]-(b)
WHERE c.level = 'Major'
WITH r.roomName AS ruang, a, b, count(DISTINCT v) AS frekuensi
ORDER BY ruang, frekuensi DESC
WITH ruang, collect({a: a, b: b, frek: frekuensi})[0] AS top
WITH ruang, top.a AS a, top.b AS b, top.frek AS frekuensi
MATCH (a)-[:IN_CATEGORY]->(ca:DrugCategory)-[:SUBCATEGORY_OF]->(l2:DrugCategory)
WHERE l2.catCode <> 'U00'
MATCH (alt:Drug:Covered)-[:MADE_OF]->(ia:Ingredient)-[:IN_CATEGORY]->(cb:DrugCategory)-[:SUBCATEGORY_OF]->(l2)
WHERE ia <> a AND ia <> b AND alt.stock > 0
  AND NOT EXISTS { MATCH (ia)-[c2:CLASHES_WITH]-(b) WHERE c2.level = 'Major' }
MATCH (alt)-[s:SUPPLIED_BY]->(sup:Supplier)
WITH ruang, a, b, frekuensi, alt, sup, s, CASE WHEN ca = cb THEN 0 ELSE 1 END AS jarakKategori
ORDER BY jarakKategori, s.leadTimeDays, s.supplyPrice
RETURN ruang, a.genericName + ' + ' + b.genericName AS pasanganTeratas, frekuensi,
       collect({pengganti: alt.name, kelasSama: jarakKategori = 0, pemasok: sup.company,
                leadTimeDays: s.leadTimeDays, supplyPrice: s.supplyPrice})[..3] AS opsiPengganti;