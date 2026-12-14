// =====================================================================
// Q6 (Mathias) - Penghematan lewat Obat Generik
// Pertanyaan: obat LUAR TANGGUNGAN mana yang bisa diganti obat GENERIK
//   TERTANGGUNG dengan zat sama dan takaran setara, dan berapa potensi hematnya?
// Property relasi: MADE_OF.strengthMg (takaran), CONTAINS_DRUG.durationDays (lama pakai),
//                  SUPPLIED_BY.leadTimeDays & supplyPrice (pilih pemasok tercepat lalu termurah)
// Parameter: $visitId ('' = total seluruh RS, isi = satu kunjungan pasien),
//            $maxUnit (maks. jumlah tablet generik per dosis), $limit
// Asumsi: harga obat = harga per unit, 1 dosis per hari.
// =====================================================================

// 1) Obat luar tanggungan yang benar-benar diresepkan + total hari pemakaiannya
//    (semua kunjungan = level RS, atau satu kunjungan = level pasien)
MATCH (v:Visit)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[cd:CONTAINS_DRUG]->(asli:Drug:Uncovered)
WHERE $visitId = '' OR v.visitId = $visitId
WITH asli, sum(cd.durationDays) AS totalHari
WHERE totalHari > 0

// 2) Generik tertanggung dengan ZAT yang sama
MATCH (asli)-[ma:MADE_OF]->(i:Ingredient)<-[mg:MADE_OF]-(gen:Drug:Covered:Generic)
WHERE mg.strengthMg > 0

// 3) Takaran setara: takaran asli = kelipatan bulat takaran generik (mis. 500 mg = 2 x 250 mg)
WITH asli, totalHari, gen, ma.strengthMg / mg.strengthMg AS unitPerDosis
WHERE unitPerDosis >= 1 AND unitPerDosis = round(unitPerDosis) AND unitPerDosis <= $maxUnit

// 4) Potensi hemat = (harga asli - harga generik x unit) x total hari
WITH asli, totalHari, gen, unitPerDosis,
     (asli.price - gen.price * unitPerDosis) * totalHari AS potensiHemat
WHERE potensiHemat > 0

// 5) Pemasok generik: lead time tercepat, lalu harga pasok termurah
OPTIONAL MATCH (gen)-[s:SUPPLIED_BY]->(sup:Supplier)
WITH asli, totalHari, gen, unitPerDosis, potensiHemat, s, sup
ORDER BY s.leadTimeDays ASC, s.supplyPrice ASC
WITH asli, totalHari, gen, unitPerDosis, potensiHemat, collect({sup: sup, s: s})[0] AS terbaik

// 6) Satu generik terbaik per obat asli (hemat terbesar, lalu pemasok tercepat)
ORDER BY potensiHemat DESC, terbaik.s.leadTimeDays ASC
WITH asli, collect({gen: gen, unit: unitPerDosis, hemat: potensiHemat, hari: totalHari, t: terbaik})[0] AS x
RETURN asli.name AS obatLuarTanggungan,
       asli.price AS hargaAsli,
       x.gen.name AS penggantiGenerik,
       x.gen.price AS hargaGenerik,
       toInteger(x.unit) AS unitPerDosis,
       round(x.hari, 1) AS totalHariPemakaian,
       toInteger(round(x.hemat)) AS potensiHemat,
       x.t.sup.company AS pemasok,
       x.t.s.leadTimeDays AS leadTimeDays,
       x.t.s.supplyPrice AS supplyPrice
ORDER BY potensiHemat DESC
LIMIT $limit
