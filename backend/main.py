import os
from contextlib import asynccontextmanager
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers import incidents, korgau, recommendations, kpi, chat, simulate, config, briefing, telegram, data_import
from routers import measures, summary, orgs, ai
import scheduler

@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler.start()
    yield
    scheduler.shutdown()


app = FastAPI(
    title="HSE AI Dashboard API",
    description="AI-аналитика охраны труда и промышленной безопасности: прогноз происшествий, поведенческие аудиты, рекомендации",
    version="1.0.0",
    lifespan=lifespan,
)

ALLOWED_ORIGINS = os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.railway\.app",
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(incidents.router)
app.include_router(korgau.router)
app.include_router(recommendations.router)
app.include_router(kpi.router)
app.include_router(chat.router)
app.include_router(simulate.router)
app.include_router(config.router)
app.include_router(briefing.router)
app.include_router(telegram.router)
app.include_router(data_import.router)
app.include_router(measures.router)
app.include_router(summary.router)
app.include_router(orgs.router)
app.include_router(ai.router)


@app.get("/")
def root():
    return {"status": "ok", "docs": "/docs"}
