MATCH (p:Patient)-[:HAD_VISIT]->(v:Visit)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[m:MADE_OF]->(i:Ingredient)
WITH p, v, i, max(m.strengthMg) AS mg
WITH p, v, collect({ing: i, mg: mg}) AS zat
WHERE size(zat) >= 4
UNWIND zat AS x
UNWIND zat AS y
WITH p, v, size(zat) AS jumlahZatAktif, x, y
WHERE elementId(x.ing) < elementId(y.ing)
WITH p, v, jumlahZatAktif, x.ing AS i1, y.ing AS i2, x.mg AS mg1, y.mg AS mg2
MATCH (i1)-[c:CLASHES_WITH]-(i2)
WITH p, v, jumlahZatAktif, i1, i2, c,
     CASE c.level WHEN 'Major' THEN 3 WHEN 'Moderate' THEN 2 WHEN 'Minor' THEN 1 ELSE 0 END AS bobot,
     CASE WHEN coalesce(mg1, 0) + coalesce(mg2, 0) >= 1000 THEN 1.5 ELSE 1.0 END AS faktorDosis
ORDER BY bobot DESC
WITH p, v, jumlahZatAktif,
     sum(bobot * faktorDosis) AS skorRisiko,
     count(CASE WHEN c.level = 'Major' THEN 1 END) AS pasanganMajor,
     collect(i1.genericName + ' + ' + i2.genericName + ' (' + c.level + ')')[..3] AS contohPasangan
OPTIONAL MATCH (v)-[:DIAGNOSED_WITH {isPrimary: true}]->(ds:Disease)
RETURN p.patientId AS pasien, v.visitId AS kunjungan, jumlahZatAktif, skorRisiko, pasanganMajor,
       ds.diseaseName AS penyakitUtama, contohPasangan
ORDER BY skorRisiko DESC LIMIT 20;