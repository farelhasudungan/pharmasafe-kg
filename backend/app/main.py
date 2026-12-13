from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .db import init_driver, close_driver
from .routers import health, explorer, queries


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_driver()
    yield
    close_driver()


app = FastAPI(
    title="PharmaSafeKG API",
    description=(
        "REST API berbasis FastAPI + Neo4j Graph Database untuk pengecekan keamanan resep obat, "
        "rekomendasi substitusi obat aman (Weighted Shortest Path), dan analisis risiko jaringan obat "
        "(Weighted Degree & Betweenness Centrality)."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(explorer.router)
app.include_router(queries.router)


@app.get("/", tags=["Root"])
def root():
    return {
        "app": "PharmaSafeKG API",
        "docs": "/docs",
        "health": "/api/health",
    }
