from typing import Any
from neo4j import GraphDatabase, Driver, RoutingControl
from neo4j.exceptions import Neo4jError
from fastapi import HTTPException

from .config import settings

_driver: Driver | None = None


def init_driver() -> Driver:
    global _driver
    if _driver is None:
        _driver = GraphDatabase.driver(
            settings.NEO4J_URI,
            auth=(settings.NEO4J_USERNAME, settings.NEO4J_PASSWORD),
        )
        _driver.verify_connectivity()
    return _driver


def close_driver() -> None:
    global _driver
    if _driver is not None:
        _driver.close()
        _driver = None


def get_driver() -> Driver:
    if _driver is None:
        return init_driver()
    return _driver


def run_read_query(query: str, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    driver = get_driver()
    try:
        records, _, _ = driver.execute_query(
            query,
            parameters_=params or {},
            routing_=RoutingControl.READ,
            database_=settings.NEO4J_DATABASE,
        )
        return [record.data() for record in records]
    except Neo4jError as exc:
        raise HTTPException(status_code=500, detail=f"Neo4j read error: {exc.message}") from exc


def run_write_query(query: str, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    driver = get_driver()
    try:
        records, _, _ = driver.execute_query(
            query,
            parameters_=params or {},
            routing_=RoutingControl.WRITE,
            database_=settings.NEO4J_DATABASE,
        )
        return [record.data() for record in records]
    except Neo4jError as exc:
        raise HTTPException(status_code=500, detail=f"Neo4j write error: {exc.message}") from exc
