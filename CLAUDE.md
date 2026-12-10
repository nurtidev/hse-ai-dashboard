# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Documentation Lookup

Always use Context7 (`use context7`) when referencing documentation for any library or framework used in this project (Next.js, FastAPI, Tailwind CSS, Recharts, Python, TypeScript, etc.). This ensures up-to-date API references instead of potentially outdated training data.

## Commands

### Backend
```bash
# Run dev server
cd backend && .venv/bin/uvicorn main:app --reload
# → http://localhost:8000/docs

# Setup (first time)
cd backend && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
```

### Frontend
```bash
cd frontend && npm run dev      # → http://localhost:3000
cd frontend && npm run build    # Production build
cd frontend && npm run lint     # ESLint
```

### Environment
- Backend: `backend/.env` with `ANTHROPIC_API_KEY=...` (copy from `backend/.env.example`)
- Frontend: `frontend/.env.local` with `NEXT_PUBLIC_API_URL=http://localhost:8000`

## Architecture

### Backend (`FastAPI + Python 3.9`)

Entry point: `backend/main.py` — registers CORS + all routers.

**Request flow:** HTTP → `routers/` → `data_loader.py` (reads CSV based on `config_store.get_dataset()`) → `ml/` modules → response.

Key modules:
- `data_loader.py` — centralized CSV loading; dataset `demo` (`data/demo/`) or `uploaded` (`data/uploaded/`, gitignored); merges live simulated incidents from `simulation_store.py`
- `config_store.py` — dataset (`demo`/`uploaded`) + company profile, persisted in `data/uploaded/settings.json`
- `routers/data_import.py` — customer upload of Excel/CSV (`/api/data/upload/{incidents|audits}`), flexible header matching, value normalization, `.xlsx` templates
- `anthropic_client.py` — `get_client()`: Anthropic API if `ANTHROPIC_API_KEY` is set, otherwise local Claude Code CLI (`claude -p`); force with `LLM_BACKEND=api|cli`
- `ml/predictor.py` — Holt-Winters ETS forecasting; auto-trims incomplete trailing months (threshold: < 40% of global monthly median); falls back to linear trend if data is insufficient
- `ml/alerts.py` — alert urgency CRITICAL/HIGH/MEDIUM/LOW (`level_code` lowercase); each alert also carries the org's risk level from the rating (`org_risk_level`, `org_risk_label`, `org_risk_index`) — UI shows both, never contradicts the rating
- `ml/risk_scorer.py` — risk index 0-100 over the last 12 months, each factor relative to the median org (median org = 50): severity 0.45, violations 0.25, overdue share 0.15, 3-month violation trend 0.15. Levels: ≥80 critical, ≥60 high, ≥40 medium, else low; `level` code + `risk_level` label + `factors[]` for explanation
- `routers/kpi.py` — scenario economics on the last 12 months of real data: `?reduction_pct=20`, `scenarios[]` (10/20/30%), `assumptions[]`. No ROI, USD or fixed hackathon constants
- `ai_text.py` — shared AI rules: `MODEL_SMART`/`MODEL_FAST` (env `LLM_MODEL`, `LLM_MODEL_FAST`), `lang_rule(lang)` for RU/KK, `STYLE_RULES` (no org ids / English field names / «Коргау»), human type labels

**Claude usage** (models from `ai_text.py`; every AI endpoint takes `lang=ru|kk`):
- `routers/recommendations.py` — 5 AI safety recommendations, `?lang=&refresh=`, 1-hour cache per (dataset, lang)
- `routers/chat.py` — AI analyst chatbot (`{message, history, lang}`), data context incl. risk factors, alerts, leading indicator; replies may use light Markdown
- `routers/briefing.py` — `POST /api/briefing/generate?lang=` weekly director briefing (Markdown list for actions)
- `routers/incidents.py` — `GET /api/incidents/investigate/{id}?lang=` investigator; empty `ai_analysis` means AI unavailable
- `routers/incidents.py` — NLP incident classification (`POST /api/incidents/classify`)

### Frontend (`Next.js app router + TypeScript`)

All pages are in `frontend/app/` and use `"use client"`. API base URL comes from `NEXT_PUBLIC_API_URL`.

Pages map directly to API domains:
- `page.tsx` → overview (KPIs + alerts, hits `/api/kpi` + `/api/korgau/alerts`)
- `incidents/page.tsx` → `/api/incidents/*` (stats, forecast, top-risks, classify)
- `korgau/page.tsx` → `/api/korgau/*` (stats, ratings, alerts, correlation)
- `kpi/page.tsx` → `/api/kpi/`
- `recommendations/page.tsx` → `/api/recommendations/`
- `chat/page.tsx` → `POST /api/chat/`

`components/Sidebar.tsx` shows company name and data source, links to `app/data/page.tsx` (upload, profile, demo/uploaded switch). Overview insight comes from `/api/korgau/leading-indicator` (computed, not hardcoded).

Charts use **Recharts**. Styling uses **Tailwind CSS 4**.

### Data

CSV files in `backend/data/`:
- `demo/incidents.csv`, `demo/audits.csv` — the demo dataset shown by default. Built by `python data/make_demo.py --end YYYY-MM-DD` from `*_synth.csv`: neutral org names, dates shifted to end yesterday, a 3-month leading signal (audit violations → incidents) added, incident descriptions varied from per-type templates. Never build demo data from `*_real.csv`.
- `*_real.csv`, `файлы хакатон/` — hackathon organizers' data; not used by the app.
- `uploaded/` — customer uploads (gitignored).
- UI never says «Коргау» (that's one customer's system name): use «Поведенческие аудиты». API paths `/api/korgau/*` stay for compatibility.

### Deployment

Both backend and frontend deploy to Railway separately. Frontend communicates with backend via `NEXT_PUBLIC_API_URL` env var.
