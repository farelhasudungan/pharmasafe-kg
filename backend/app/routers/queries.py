from pathlib import Path
from typing import Literal
from fastapi import APIRouter, Query
from ..db import run_read_query, run_write_query

router = APIRouter(prefix="/api/queries", tags=["Vital Queries (Q1–Q8)"])


# =============================================================================
# TOBIAS ORLANDO PURBA (5025241025) — Q1, Q2a, Q2b
# =============================================================================

@router.get("/q1", summary="Q1 (Tobias) — Skor Risiko Polifarmasi Pasien (>= 4 Zat Aktif)")
def query_q1(
    min_ingredients: int = Query(4, ge=2, le=20),
    limit: int = Query(20, ge=1, le=100),
):
    query = """
    MATCH (p:Patient)-[:HAD_VISIT]->(v:Visit)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[m:MADE_OF]->(i:Ingredient)
    WITH p, v, i, max(m.strengthMg) AS mg
    WITH p, v, collect({ing: i, mg: mg}) AS zat
    WHERE size(zat) >= $minIngredients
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
    ORDER BY skorRisiko DESC
    LIMIT $limit
    """
    return {
        "queryId": "Q1",
        "owner": "Tobias Orlando Purba (5025241025)",
        "data": run_read_query(query, {"minIngredients": min_ingredients, "limit": limit}),
    }


@router.get("/q2a", summary="Q2a (Tobias) — Persentase Kunjungan Bentrok Major per Ruang Rawat")
def query_q2a():
    query = """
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
    ORDER BY persenMajor DESC
    """
    return {
        "queryId": "Q2a",
        "owner": "Tobias Orlando Purba (5025241025)",
        "data": run_read_query(query),
    }


@router.get("/q2b", summary="Q2b (Tobias) — Pasangan Major Teratas per Ruang + Kesiapan Pemasok Pengganti")
def query_q2b():
    query = """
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
                    leadTimeDays: s.leadTimeDays, supplyPrice: s.supplyPrice})[..3] AS opsiPengganti
    """
    return {
        "queryId": "Q2b",
        "owner": "Tobias Orlando Purba (5025241025)",
        "data": run_read_query(query),
    }


# =============================================================================
# FARREL HASUDUNGAN IMMANUEL LIMBONG (5025241016) — Q3a, Q3b, Q4a, Q4b (GDS)
# =============================================================================

@router.get("/q3a", summary="Q3a (Farrel) — Weighted Shortest Path Substitusi Obat Aman")
def query_q3a(
    visit_id: str = Query("20044587", description="ID kunjungan pasien (contoh: 20044587 atau 20199380)"),
    drug_id: str = Query("DRG0707", description="ID obat bermasalah (contoh: DRG0707 TraMADOL atau DRG0744 Warfarin)"),
    strict_zero_clash: bool = Query(False, description="Jika true, hanya tampilkan kandidat dengan 0 bentrok (termasuk Minor/Moderate)"),
    tie_breaker: Literal["lead_time", "price"] = Query("lead_time", description="Prioritas pemutus seri: lead_time atau price"),
    limit: int = Query(10, ge=1, le=50),
):
    order_clause = (
        "ORDER BY totalBobotJalur ASC, penaltiBentrok ASC, jarakKategori ASC, supplyPrice ASC, leadTimeDays ASC"
        if tie_breaker == "price"
        else "ORDER BY totalBobotJalur ASC, penaltiBentrok ASC, jarakKategori ASC, leadTimeDays ASC, supplyPrice ASC"
    )
    sup_order = "supplyPrice ASC, leadTimeDays ASC" if tie_breaker == "price" else "leadTimeDays ASC, supplyPrice ASC"

    query = f"""
    MATCH (v:Visit {{visitId: $visitId}})
    MATCH (origDrug:Drug {{drugId: $drugId}})-[origMade:MADE_OF]->(origIng:Ingredient)-[:IN_CATEGORY]->(origCat:DrugCategory)
    WHERE NOT origCat.catCode STARTS WITH 'U'
    OPTIONAL MATCH (v)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(otherIng:Ingredient)
    WHERE otherIng <> origIng
    WITH v, origDrug, origMade, origIng, origCat, collect(DISTINCT otherIng) AS zatLainPasien
    OPTIONAL MATCH (v)-[:DIAGNOSED_WITH]->(ds:Disease)
    WITH v, origDrug, origMade, origIng, origCat, zatLainPasien, collect(DISTINCT ds) AS penyakitPasien
    MATCH (candCat:DrugCategory)
    WHERE NOT candCat.catCode STARTS WITH 'U'
      AND (candCat = origCat OR EXISTS {{ (origCat)-[:SUBCATEGORY_OF*1..2]-(candCat) }})
    OPTIONAL MATCH path = shortestPath((origCat)-[:SUBCATEGORY_OF*1..2]-(candCat))
    WHERE candCat <> origCat
      AND ALL(n IN nodes(path) WHERE NOT n.catCode STARTS WITH 'U')
    WITH v, origDrug, origMade, origIng, zatLainPasien, penyakitPasien, candCat,
         CASE WHEN candCat = origCat THEN 0 ELSE length(path) END AS jarakKategori,
         CASE WHEN candCat = origCat THEN [origCat.catName] ELSE [n IN nodes(path) | n.catName] END AS jalurKategori
    WHERE jarakKategori IS NOT NULL
    MATCH (candDrug:Drug:Covered)-[candMade:MADE_OF]->(candIng:Ingredient)-[:IN_CATEGORY]->(candCat)
    WHERE candDrug <> origDrug
      AND candIng <> origIng
      AND candDrug.stock > 0
      AND NOT EXISTS {{
        MATCH (candIng)-[:UNSAFE_FOR]->(dPasien:Disease)
        WHERE dPasien IN penyakitPasien
      }}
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
    WHERE bentrokMajor = 0 AND (NOT $strictZeroClash OR penaltiBentrok = 0)
    MATCH (candDrug)-[supRel:SUPPLIED_BY]->(sup:Supplier)
    WITH origDrug, origMade, origIng, candDrug, candMade, candIng,
         jarakKategori, jalurKategori, penaltiBentrok, bentrokModerate, bentrokMinor,
         (jarakKategori + penaltiBentrok) AS totalBobotJalur,
         sup.company AS pemasok,
         supRel.leadTimeDays AS leadTimeDays,
         supRel.supplyPrice AS supplyPrice
    ORDER BY candDrug.drugId, {sup_order}
    WITH origDrug, origMade, origIng, candDrug, candMade, candIng,
         jarakKategori, jalurKategori, penaltiBentrok, bentrokModerate, bentrokMinor, totalBobotJalur,
         collect({{pemasok: pemasok, leadTimeDays: leadTimeDays, supplyPrice: supplyPrice}})[0] AS bestSup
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
    {order_clause}
    LIMIT $limit
    """
    return {
        "queryId": "Q3a",
        "owner": "Farrel Hasudungan Immanuel Limbong (5025241016)",
        "params": {
            "visitId": visit_id,
            "drugId": drug_id,
            "strictZeroClash": strict_zero_clash,
            "tieBreaker": tie_breaker,
        },
        "data": run_read_query(
            query,
            {
                "visitId": visit_id,
                "drugId": drug_id,
                "strictZeroClash": strict_zero_clash,
                "limit": limit,
            },
        ),
    }


@router.get("/q3b", summary="Q3b (Farrel) — Audit Otomatis Substitusi Obat Bermasalah Skala RS")
def query_q3b(limit: int = Query(10, ge=1, le=50)):
    query = """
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
    LIMIT $limit
    OPTIONAL MATCH (v)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(otherIng:Ingredient)
    WHERE otherIng <> origIng
    WITH v, origDrug, origIng, origCat, collect(DISTINCT otherIng) AS zatLainPasien
    OPTIONAL MATCH (v)-[:DIAGNOSED_WITH]->(ds:Disease)
    WITH v, origDrug, origIng, origCat, zatLainPasien, collect(DISTINCT ds) AS penyakitPasien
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
    LIMIT $limit
    """
    return {
        "queryId": "Q3b",
        "owner": "Farrel Hasudungan Immanuel Limbong (5025241016)",
        "data": run_read_query(query, {"limit": limit}),
    }


@router.get("/q4a", summary="Q4a (Farrel) — Weighted Degree Centrality (Pure Cypher)")
def query_q4a(
    order_by: Literal["weighted_degree", "hospital_priority"] = Query(
        "weighted_degree",
        description="Urutkan berdasarkan weighted_degree atau hospital_priority (skorPrioritasRS)",
    ),
    limit: int = Query(20, ge=1, le=100),
):
    order_clause = (
        "ORDER BY skorPrioritasRS DESC, weightedDegreeCentrality DESC"
        if order_by == "hospital_priority"
        else "ORDER BY weightedDegreeCentrality DESC, skorPrioritasRS DESC"
    )
    query = f"""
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
    {order_clause}
    LIMIT $limit
    """
    return {
        "queryId": "Q4a",
        "owner": "Farrel Hasudungan Immanuel Limbong (5025241016)",
        "orderBy": order_by,
        "data": run_read_query(query, {"limit": limit}),
    }


@router.get("/q4b-gds", summary="Q4b (Farrel) — Native Neo4j GDS Weighted Degree & Betweenness Centrality")
def query_q4b_gds(limit: int = Query(15, ge=1, le=100)):
    graph_name = "pharmasafekg_clash_api"
    try:
        # 1. Pastikan riskWeight numerik tersedia
        run_write_query(
            """
            MATCH ()-[c:CLASHES_WITH]->()
            WHERE c.riskWeight IS NULL
            SET c.riskWeight = CASE c.level
              WHEN 'Major' THEN 3.0
              WHEN 'Moderate' THEN 2.0
              WHEN 'Minor' THEN 1.0
              ELSE 0.0
            END
            """
        )
        # 2. Drop proyeksi lama jika ada, lalu proyeksikan graf UNDIRECTED
        run_write_query("CALL gds.graph.drop($g, false) YIELD graphName RETURN graphName", {"g": graph_name})
        run_write_query(
            """
            MATCH (source:Ingredient)-[c:CLASHES_WITH]->(target:Ingredient)
            WHERE c.level IN ['Major', 'Moderate', 'Minor']
            RETURN gds.graph.project(
              $g,
              source,
              target,
              {
                relationshipType: 'CLASHES_WITH',
                relationshipProperties: { riskWeight: c.riskWeight }
              },
              { undirectedRelationshipTypes: ['CLASHES_WITH'] }
            )
            """,
            {"g": graph_name},
        )
        # 3. Stream Weighted Degree Centrality
        weighted_degree = run_read_query(
            """
            CALL gds.degree.stream($g, { relationshipWeightProperty: 'riskWeight' })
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
            LIMIT $limit
            """,
            {"g": graph_name, "limit": limit},
        )
        # 4. Stream Betweenness Centrality
        betweenness = run_read_query(
            """
            CALL gds.betweenness.stream($g)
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
            LIMIT $limit
            """,
            {"g": graph_name, "limit": limit},
        )
        return {
            "queryId": "Q4b-GDS",
            "owner": "Farrel Hasudungan Immanuel Limbong (5025241016)",
            "weightedDegreeCentrality": weighted_degree,
            "betweennessCentrality": betweenness,
        }
    finally:
        try:
            run_write_query("CALL gds.graph.drop($g, false) YIELD graphName RETURN graphName", {"g": graph_name})
        except Exception:
            pass


# =============================================================================
# SLOT UNTUK ANGGOTA LAIN (Mathias: Q5 & Q6)
# Tambahkan endpoint /q5 dan /q6 di sini saat kueri sudah siap.
# Kontrak yang dipakai frontend (lihat README bagian "Frontend"):
#   GET /api/queries/q5?visit_id=<id kunjungan, boleh kosong>
#       data: kunjungan, pasien, drugId, obat, zat, penyakitUtama, penyakitTerganggu,
#             kronis, durasiHari, skorKonflik
#   GET /api/queries/q6?limit=<n>
#       data: obatLuarTanggungan, hargaAsli, penggantiGenerik, hargaGenerik, unitPerDosis,
#             totalHariPemakaian, potensiHemat, pemasok, leadTimeDays, supplyPrice
# =============================================================================


# =============================================================================
# FAISAL AZMI SIRAJUDDIN (5025231127) — Q7, Q8
# Teks kueri dibaca langsung dari folder cypher/ supaya hanya ada SATU sumber:
# ubah file .cypher-nya, endpoint otomatis ikut berubah (tanpa restart server).
# =============================================================================

_CYPHER_DIR = Path(__file__).resolve().parents[3] / "cypher"


def _load_cypher(filename: str) -> str:
    """Baca file .cypher, buang baris komentar dan titik koma di akhir."""
    text = (_CYPHER_DIR / filename).read_text(encoding="utf-8")
    lines = [line for line in text.splitlines() if not line.strip().startswith("//")]
    return "\n".join(lines).strip().rstrip(";")


@router.get("/q7", summary="Q7 (Faisal) — Rekomendasi Obat Aman untuk Pasangan Penyakit (utama + penyerta)")
def query_q7(
    icd_code: str = Query("", description="Kode ICD penyakit utama ATAU penyerta (kosong = semua)"),
    min_support: int = Query(2, ge=1, le=50, description="Minimal jumlah kunjungan dengan pasangan penyakit itu"),
    per_pair: int = Query(3, ge=1, le=10, description="Jumlah rekomendasi zat/obat per pasangan penyakit"),
    limit: int = Query(30, ge=1, le=200),
):
    params = {"icdCode": icd_code, "minSupport": min_support, "perPair": per_pair, "limit": limit}
    return {
        "queryId": "Q7",
        "owner": "Faisal Azmi Sirajuddin (5025231127)",
        "params": params,
        "data": run_read_query(_load_cypher("q7_disease_pair_safe_recommendation.cypher"), params),
    }


@router.get("/q8", summary="Q8 (Faisal) — Antisipasi Obat Kritis Pemasok Tunggal")
def query_q8(
    max_stock: int = Query(50, ge=0, le=1000, description="Stok dianggap hampir habis jika <= nilai ini"),
    min_visits: int = Query(3, ge=1, le=500, description="Minimal jumlah kunjungan yang memakai obat"),
    min_lead_time: int = Query(4, ge=0, le=30, description="Minimal lead time pemasok (hari)"),
    max_alt: int = Query(3, ge=1, le=10, description="Jumlah pemasok/obat alternatif yang ditampilkan"),
    limit: int = Query(20, ge=1, le=200),
):
    params = {"maxStock": max_stock, "minVisits": min_visits, "minLeadTime": min_lead_time, "maxAlt": max_alt, "limit": limit}
    return {
        "queryId": "Q8",
        "owner": "Faisal Azmi Sirajuddin (5025231127)",
        "params": params,
        "data": run_read_query(_load_cypher("q8_single_supplier_critical_stock.cypher"), params),
    }


# =============================================================================
# MATHIAS ADYA DIWANGKARA SUGANDA (5025231015) — Q5, Q6
# Teks kueri dibaca dari folder cypher/ (pola sama dengan Q7/Q8).
# =============================================================================

@router.get("/q5", summary="Q5 (Mathias) — Obat Pantangan Penyakit Penyerta")
def query_q5(
    visit_id: str = Query("", description="ID kunjungan (kosong = semua kunjungan)"),
    bobot_kronis: float = Query(2, ge=1, le=10, description="Pengali skor bila penyakit yang terganggu kronis"),
):
    params = {"visitId": visit_id, "bobotKronis": bobot_kronis}
    return {
        "queryId": "Q5",
        "owner": "Mathias Adya Diwangkara Suganda (5025231015)",
        "params": params,
        "data": run_read_query(_load_cypher("q5_contraindication_comorbidity.cypher"), params),
    }


@router.get("/q6", summary="Q6 (Mathias) — Penghematan lewat Obat Generik Tertanggung")
def query_q6(
    visit_id: str = Query("", description="ID kunjungan (kosong = total seluruh rumah sakit)"),
    max_unit: int = Query(3, ge=1, le=10, description="Maks. jumlah unit generik untuk menyamai takaran obat asli"),
    limit: int = Query(50, ge=1, le=200),
):
    params = {"visitId": visit_id, "maxUnit": max_unit, "limit": limit}
    return {
        "queryId": "Q6",
        "owner": "Mathias Adya Diwangkara Suganda (5025231015)",
        "params": params,
        "data": run_read_query(_load_cypher("q6_generic_substitution_savings.cypher"), params),
    }


# =============================================================================
# QUERY PENDUKUNG FITUR (bukan bagian Q1–Q8) — dibuat oleh Faisal untuk frontend.
# Hanya MEMBACA graf. Dipakai halaman Cek interaksi (/cek-interaksi)
# dan Review pasien (/verifikasi/:visitId).
# =============================================================================

@router.get("/penyakit", summary="Pendukung — daftar penyakit yang punya relasi TREATS (Cek interaksi)")
def list_penyakit():
    query = """
    MATCH (ds:Disease)
    WHERE EXISTS { (:Ingredient)-[:TREATS]->(ds) }
    RETURN ds.icdCode AS kode, ds.diseaseName AS penyakit, ds:Chronic AS kronis,
           COUNT { (:Ingredient)-[:TREATS]->(ds) } AS jumlahZat,
           COUNT { (:Visit)-[:DIAGNOSED_WITH]->(ds) } AS jumlahKunjungan
    ORDER BY jumlahKunjungan DESC, penyakit ASC
    """
    return {"data": run_read_query(query, {})}


@router.get("/rekomendasi", summary="Pendukung — rekomendasi & zat yang dihindari untuk kombinasi penyakit (Cek interaksi)")
def rekomendasi_obat(
    icd: list[str] = Query(..., description="Kode ICD penyakit, boleh lebih dari satu (?icd=J189&icd=4280). Urutan = prioritas"),
    per_disease: int = Query(5, ge=1, le=20, description="Jumlah rekomendasi per penyakit"),
):
    codes = [c for c in dict.fromkeys(icd) if c][:6]
    params = {"codes": codes, "perDisease": per_disease}
    return {
        "queryId": "Pendukung: rekomendasi",
        "params": params,
        "data": run_read_query(_load_cypher("pendukung_rekomendasi_obat_per_penyakit.cypher"), params) if codes else [],
    }


@router.get("/cek-kombinasi", summary="Pendukung — bentrok antar obat terpilih + pantangan terhadap penyakit (Cek interaksi)")
def cek_kombinasi(
    drug: list[str] = Query(..., description="ID obat yang dipilih (?drug=DRG0283&drug=DRG0771)"),
    icd: list[str] = Query([], description="Kode ICD penyakit pasien"),
):
    drug_ids = [d for d in dict.fromkeys(drug) if d][:20]
    bentrok = run_read_query(
        """
        MATCH (d1:Drug)-[:MADE_OF]->(i1:Ingredient)-[c:CLASHES_WITH]-(i2:Ingredient)<-[:MADE_OF]-(d2:Drug)
        WHERE d1.drugId IN $drugIds AND d2.drugId IN $drugIds AND d1.drugId < d2.drugId
        RETURN d1.name AS obatA, i1.genericName AS zatA, d2.name AS obatB, i2.genericName AS zatB, c.level AS level
        ORDER BY CASE c.level WHEN 'Major' THEN 0 WHEN 'Moderate' THEN 1 WHEN 'Minor' THEN 2 ELSE 3 END
        """,
        {"drugIds": drug_ids},
    )
    pantangan = run_read_query(
        """
        MATCH (d:Drug)-[:MADE_OF]->(i:Ingredient)-[:UNSAFE_FOR]->(ds:Disease)
        WHERE d.drugId IN $drugIds AND ds.icdCode IN $codes
        RETURN d.name AS obat, i.genericName AS zat, ds.diseaseName AS penyakit
        """,
        {"drugIds": drug_ids, "codes": icd},
    )
    return {"bentrok": bentrok, "pantangan": pantangan}


@router.get("/kunjungan/{visit_id}/masalah", summary="Pendukung — pasangan bentrok per kunjungan + diagnosis (Review pasien)")
def masalah_kunjungan(visit_id: str):
    bentrok = run_read_query(
        """
        MATCH (v:Visit {visitId: $visitId})-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(d1:Drug)-[:MADE_OF]->(i1:Ingredient)
        MATCH (v)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(d2:Drug)-[:MADE_OF]->(i2:Ingredient)
        WHERE i1.ingrId < i2.ingrId
        MATCH (i1)-[c:CLASHES_WITH]-(i2)
        WHERE c.level IN ['Major', 'Moderate']
        WITH i1, i2, c.level AS level,
             collect(DISTINCT {idObat: d1.drugId, obat: d1.name, stok: d1.stock}) AS obatA,
             collect(DISTINCT {idObat: d2.drugId, obat: d2.name, stok: d2.stock}) AS obatB
        RETURN i1.ingrId AS idZatA, i1.genericName AS zatA, i2.ingrId AS idZatB, i2.genericName AS zatB,
               level, obatA, obatB
        ORDER BY CASE level WHEN 'Major' THEN 0 ELSE 1 END, zatA, zatB
        """,
        {"visitId": visit_id},
    )
    diagnosis = run_read_query(
        """
        MATCH (v:Visit {visitId: $visitId})-[r:DIAGNOSED_WITH]->(ds:Disease)
        RETURN ds.icdCode AS kode, ds.diseaseName AS penyakit, coalesce(r.isPrimary, false) AS utama,
               ds:Chronic AS kronis, EXISTS { (:Ingredient)-[:TREATS]->(ds) } AS adaDataObat
        ORDER BY utama DESC, adaDataObat DESC, penyakit ASC
        """,
        {"visitId": visit_id},
    )
    return {"visitId": visit_id, "bentrok": bentrok, "diagnosis": diagnosis}
