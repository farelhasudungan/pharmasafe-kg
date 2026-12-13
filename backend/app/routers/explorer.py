from fastapi import APIRouter, Query
from ..db import run_read_query

router = APIRouter(prefix="/api", tags=["Graph Explorer"])


@router.get("/visits", summary="Daftar kunjungan pasien untuk dropdown UI")
def list_visits(limit: int = Query(50, ge=1, le=300)):
    query = """
    MATCH (p:Patient)-[:HAD_VISIT]->(v:Visit)
    OPTIONAL MATCH (v)-[:TREATED_AT]->(r:RoomUnit)
    OPTIONAL MATCH (v)-[:DIAGNOSED_WITH {isPrimary: true}]->(ds:Disease)
    OPTIONAL MATCH (v)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(d:Drug)
    RETURN v.visitId AS visitId,
           p.patientId AS patientId,
           p.gender AS gender,
           p.age AS age,
           'Elderly' IN labels(p) AS isElderly,
           v.insurance AS insurance,
           head(collect(DISTINCT r.roomName)) AS roomName,
           head(collect(DISTINCT ds.diseaseName)) AS primaryDisease,
           count(DISTINCT d) AS totalDrugs
    ORDER BY totalDrugs DESC
    LIMIT $limit
    """
    return {"data": run_read_query(query, {"limit": limit})}


@router.get("/visits/{visit_id}/drugs", summary="Daftar obat pada satu kunjungan beserta status bentroknya")
def list_visit_drugs(visit_id: str):
    query = """
    MATCH (v:Visit {visitId: $visitId})-[:GIVEN_PRESCRIPTION]->(:Prescription)-[cd:CONTAINS_DRUG]->(d:Drug)-[m:MADE_OF]->(i:Ingredient)
    OPTIONAL MATCH (i)-[:IN_CATEGORY]->(cat:DrugCategory)
    OPTIONAL MATCH (v)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(other:Ingredient)
    WHERE other <> i
    OPTIONAL MATCH (i)-[c:CLASHES_WITH]-(other)
    WHERE c.level IN ['Major', 'Moderate', 'Minor']
    RETURN d.drugId AS drugId,
           d.name AS drugName,
           'Covered' IN labels(d) AS isCovered,
           'Generic' IN labels(d) AS isGeneric,
           d.stock AS stock,
           d.price AS price,
           i.ingrId AS ingrId,
           i.genericName AS ingredientName,
           m.strengthMg AS strengthMg,
           cat.catCode AS catCode,
           cat.catName AS catName,
           max(cd.durationDays) AS durationDays,
           count(DISTINCT CASE WHEN c.level = 'Major' THEN other END) AS majorClashes,
           count(DISTINCT CASE WHEN c.level = 'Moderate' THEN other END) AS moderateClashes
    ORDER BY majorClashes DESC, d.stock ASC, d.name ASC
    """
    return {"visitId": visit_id, "data": run_read_query(query, {"visitId": visit_id})}


@router.get(
    "/graph/visit/{visit_id}",
    summary="Sub-graf interaktif (nodes & edges + relationship properties) untuk visualisasi UI",
)
def get_visit_subgraph(visit_id: str):
    """Mengembalikan struktur {nodes, edges} lengkap dengan property relasi (level, strengthMg, isPrimary, durationDays)."""
    nodes_map: dict[str, dict] = {}
    edges: list[dict] = []
    seen_edges: set[tuple[str, str, str]] = set()

    def add_node(node_id: str, label: str, title: str, props: dict):
        if node_id not in nodes_map:
            nodes_map[node_id] = {
                "id": node_id,
                "label": label,
                "title": title,
                "properties": props,
            }

    def add_edge(src: str, dst: str, rel_type: str, props: dict):
        key = (src, dst, rel_type)
        if key not in seen_edges:
            seen_edges.add(key)
            edges.append({
                "source": src,
                "target": dst,
                "type": rel_type,
                "properties": props,
            })

    # 1. Patient, Visit, Room, Diseases
    ctx_rows = run_read_query(
        """
        MATCH (p:Patient)-[:HAD_VISIT]->(v:Visit {visitId: $visitId})
        OPTIONAL MATCH (v)-[:TREATED_AT]->(r:RoomUnit)
        OPTIONAL MATCH (v)-[diag:DIAGNOSED_WITH]->(ds:Disease)
        RETURN p.patientId AS patientId, p.age AS age, p.gender AS gender,
               v.visitId AS visitId, v.insurance AS insurance,
               collect(DISTINCT {id: r.unitId, name: r.roomName}) AS rooms,
               collect(DISTINCT {id: ds.icdCode, name: ds.diseaseName, isPrimary: diag.isPrimary})[..8] AS diseases
        """,
        {"visitId": visit_id},
    )
    for row in ctx_rows:
        pid = f"Patient:{row['patientId']}"
        vid = f"Visit:{row['visitId']}"
        add_node(pid, "Patient", f"Patient {row['patientId']}", {"age": row["age"], "gender": row["gender"]})
        add_node(vid, "Visit", f"Visit {row['visitId']}", {"insurance": row["insurance"]})
        add_edge(pid, vid, "HAD_VISIT", {})
        for rm in row["rooms"]:
            if rm["id"]:
                rid = f"RoomUnit:{rm['id']}"
                add_node(rid, "RoomUnit", rm["name"], {"unitId": rm["id"]})
                add_edge(vid, rid, "TREATED_AT", {})
        for ds in row["diseases"]:
            if ds["id"]:
                did = f"Disease:{ds['id']}"
                add_node(did, "Disease", ds["name"], {"icdCode": ds["id"]})
                add_edge(vid, did, "DIAGNOSED_WITH", {"isPrimary": ds["isPrimary"]})

    # 2. Drugs, Ingredients, Clashes
    drug_rows = run_read_query(
        """
        MATCH (v:Visit {visitId: $visitId})-[:GIVEN_PRESCRIPTION]->(:Prescription)-[cd:CONTAINS_DRUG]->(d:Drug)-[m:MADE_OF]->(i:Ingredient)
        WITH DISTINCT v, d, m, i, max(cd.durationDays) AS durationDays
        LIMIT 25
        OPTIONAL MATCH (i)-[c:CLASHES_WITH]-(other:Ingredient)
        WHERE c.level IN ['Major', 'Moderate', 'Minor']
          AND EXISTS {
            MATCH (v)-[:GIVEN_PRESCRIPTION]->(:Prescription)-[:CONTAINS_DRUG]->(:Drug)-[:MADE_OF]->(other)
          }
        RETURN d.drugId AS drugId, d.name AS drugName, d.stock AS stock, d.price AS price,
               durationDays, m.strengthMg AS strengthMg,
               i.ingrId AS ingrId, i.genericName AS ingrName,
               collect(DISTINCT {otherId: other.ingrId, otherName: other.genericName, level: c.level}) AS clashes
        """,
        {"visitId": visit_id},
    )
    vid = f"Visit:{visit_id}"
    for row in drug_rows:
        dr_id = f"Drug:{row['drugId']}"
        in_id = f"Ingredient:{row['ingrId']}"
        add_node(dr_id, "Drug", row["drugName"], {"stock": row["stock"], "price": row["price"]})
        add_node(in_id, "Ingredient", row["ingrName"], {"ingrId": row["ingrId"]})
        add_edge(vid, dr_id, "CONTAINS_DRUG", {"durationDays": row["durationDays"]})
        add_edge(dr_id, in_id, "MADE_OF", {"strengthMg": row["strengthMg"]})
        for cl in row["clashes"]:
            if cl["otherId"]:
                oid = f"Ingredient:{cl['otherId']}"
                add_node(oid, "Ingredient", cl["otherName"], {"ingrId": cl["otherId"]})
                pair_a, pair_b = sorted([in_id, oid])
                add_edge(pair_a, pair_b, "CLASHES_WITH", {"level": cl["level"]})

    return {
        "visitId": visit_id,
        "nodeCount": len(nodes_map),
        "edgeCount": len(edges),
        "nodes": list(nodes_map.values()),
        "edges": edges,
    }
