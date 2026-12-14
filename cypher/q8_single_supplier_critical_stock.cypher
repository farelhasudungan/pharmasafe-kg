// =====================================================================
// Q8 (Faisal Azmi Sirajuddin, 5025231127)
// ANTISIPASI OBAT KRITIS PEMASOK TUNGGAL
//
// Pertanyaan: "Obat penting mana yang stoknya hampir habis dan sedang dipakai
// banyak pasien, tetapi hanya disuplai oleh satu pemasok dengan waktu
// pengiriman lama?"
// Luaran: obat berisiko putus stok beserta pemasok alternatif berkandungan sama.
//
// Penalaran graf:
//   Drug -SUPPLIED_BY{leadTimeDays, supplyPrice}-> Supplier   tepat 1 pemasok, lead time lama
//   Visit -GIVEN_PRESCRIPTION-> Prescription -CONTAINS_DRUG{durationDays}-> Drug
//                                                             tingkat pemakaian
//   Drug -MADE_OF{strengthMg}-> Ingredient <-MADE_OF- Drug(alternatif) -SUPPLIED_BY-> Supplier lain
//
// skorRisiko = jumlahKunjungan x leadTimeDays / (stok + 1)
//   makin banyak dipakai, makin lama dikirim, makin sedikit stok -> makin berisiko.
//
// Parameter: $maxStock (stok dianggap hampir habis), $minVisits (minimal kunjungan pemakai),
//            $minLeadTime (hari), $maxAlt (jumlah alternatif), $limit
// =====================================================================
MATCH (d:Drug)-[sb:SUPPLIED_BY]->(sup:Supplier)
WITH d, collect({s: sup, r: sb}) AS pasok
WHERE size(pasok) = 1
  AND d.stock <= $maxStock
  AND pasok[0].r.leadTimeDays >= $minLeadTime
WITH d, pasok[0].s AS pemasok, pasok[0].r AS rel
MATCH (v:Visit)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[cd:CONTAINS_DRUG]->(d)
WITH d, pemasok, rel,
     count(DISTINCT v) AS jumlahKunjungan,
     round(sum(coalesce(cd.durationDays, 0)), 1) AS totalHariPemakaian
WHERE jumlahKunjungan >= $minVisits
WITH d, pemasok, rel, jumlahKunjungan, totalHariPemakaian,
     round(1.0 * jumlahKunjungan * rel.leadTimeDays / (d.stock + 1), 2) AS skorRisiko
OPTIONAL MATCH (d)-[m:MADE_OF]->(i:Ingredient)
OPTIONAL MATCH (alt:Drug)-[am:MADE_OF]->(i)
WHERE alt <> d AND alt.stock > 0
OPTIONAL MATCH (alt)-[sa:SUPPLIED_BY]->(s2:Supplier)
WITH d, pemasok, rel, jumlahKunjungan, totalHariPemakaian, skorRisiko, i, m, alt, am, sa, s2
ORDER BY CASE WHEN s2 <> pemasok THEN 0 ELSE 1 END, sa.leadTimeDays ASC, sa.supplyPrice ASC
// satu baris per obat alternatif: ambil pemasok terbaiknya saja
WITH d, pemasok, rel, jumlahKunjungan, totalHariPemakaian, skorRisiko, i, m, alt, am,
     collect(sa)[0] AS sa, collect(s2)[0] AS s2
ORDER BY CASE WHEN s2 <> pemasok THEN 0 ELSE 1 END, sa.leadTimeDays ASC, sa.supplyPrice ASC
WITH d, pemasok, rel, jumlahKunjungan, totalHariPemakaian, skorRisiko,
     collect(DISTINCT i.genericName) AS zatAktif,
     collect(DISTINCT CASE WHEN s2 IS NOT NULL THEN {
       idObat: alt.drugId, obat: alt.name, stok: alt.stock, ditanggung: alt:Covered,
       dosisMg: am.strengthMg, dosisSama: am.strengthMg = m.strengthMg,
       pemasok: s2.company, kota: s2.city, pemasokBerbeda: s2 <> pemasok,
       leadTimeDays: sa.leadTimeDays, supplyPrice: sa.supplyPrice
     } END) AS semuaAlternatif
RETURN d.drugId AS idObat, d.name AS obat, d.stock AS stok, d:Covered AS ditanggung,
       zatAktif, jumlahKunjungan, totalHariPemakaian,
       pemasok.company AS pemasokTunggal, pemasok.city AS kotaPemasok,
       rel.leadTimeDays AS leadTimeDays, rel.supplyPrice AS supplyPrice,
       skorRisiko,
       CASE WHEN d.stock = 0 THEN 'Stok habis' ELSE 'Hampir habis' END AS statusStok,
       size(semuaAlternatif) AS jumlahAlternatif,
       semuaAlternatif[..$maxAlt] AS alternatif
ORDER BY skorRisiko DESC, jumlahKunjungan DESC
LIMIT $limit;
