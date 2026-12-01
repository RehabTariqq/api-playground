"""FastAPI application entrypoint for API Playground."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, engine
from app.routers import collections, environments, history, proxy


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="API Playground",
    version="1.0.0",
    description="Postman-like API testing tool with SSRF-safe HTTP proxy and SQLite persistence.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(collections.router)
app.include_router(environments.router)
app.include_router(history.router)
app.include_router(proxy.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok"}
