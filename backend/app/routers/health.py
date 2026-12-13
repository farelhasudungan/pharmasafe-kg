from fastapi import APIRouter
from ..db import run_read_query

router = APIRouter(prefix="/api", tags=["Health & Stats"])


@router.get("/health", summary="Cek koneksi Neo4j Desktop & versi GDS")
def health_check():
    rows = run_read_query(
        """
        CALL dbms.components() YIELD name, versions, edition
        WHERE name = 'Neo4j Kernel'
        RETURN versions[0] AS neo4jVersion, edition
        """
    )
    gds_version = None
    try:
        gds_rows = run_read_query("RETURN gds.version() AS gdsVersion")
        if gds_rows:
            gds_version = gds_rows[0]["gdsVersion"]
    except Exception:
        gds_version = None

    return {
        "status": "ok",
        "neo4j": rows[0] if rows else None,
        "gdsVersion": gds_version,
    }


@router.get("/stats", summary="Ringkasan jumlah node & relasi di database")
def graph_stats():
    node_counts = run_read_query(
        """
        CALL db.labels() YIELD label
        CALL (label) {
          MATCH (n) WHERE label IN labels(n)
          RETURN count(n) AS total
        }
        RETURN label, total
        ORDER BY total DESC
        """
    )
    rel_counts = run_read_query(
        """
        CALL db.relationshipTypes() YIELD relationshipType
        CALL (relationshipType) {
          MATCH ()-[r]->() WHERE type(r) = relationshipType
          RETURN count(r) AS total
        }
        RETURN relationshipType, total
        ORDER BY total DESC
        """
    )
    return {
        "nodesByLabel": node_counts,
        "relationshipsByType": rel_counts,
    }
