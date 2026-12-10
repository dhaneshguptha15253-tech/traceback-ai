# TRACEBACK AI

**Every lost item has a way back home.**

TRACEBACK AI is an AI-powered Lost & Found Investigation and Recovery Platform built for **PROMPT WARS**. Unlike conventional lost-and-found boards that match items by surface keywords and expose sensitive details publicly, TRACEBACK AI enforces a **Proof-of-Ownership Protocol** orchestrated by four specialized AI agents.

---

## Core Architecture & Four Specialized Agents

```
REPORT SUBMITTED (Lost or Found + Optional Photo)
        │
        ▼
┌───────────────────┐
│ 1. DETECTIVE      │  Multimodal attribute extraction (type, colour, material,
│    AGENT          │  brand, visible & distinctive marks; zero hallucination)
└────────┬──────────┘
         │
         ▼
┌───────────────────┐
│ 2. MATCHMAKER     │  Weighted similarity ranking across 6 signals (Category 20%,
│    AGENT          │  Colour 15%, Features 25%, Description 20%, Location 10%, Date 10%)
└────────┬──────────┘  + conflict detection (similarity ≠ proof of ownership)
         │
         ▼ (Gated: initiates only on candidate match)
┌───────────────────┐
│ 3. GUARDIAN       │  Protects undisclosed traits, generates non-leading questions,
│    AGENT          │  deterministically scores claimant answers, caps attempts
└────────┬──────────┘
         │
         ▼ (Gated: initiates only after Verification Passed)
┌───────────────────┐
│ 4. RECOVERY       │  Suggests supervised public campus desks, notifies parties,
│    AGENT          │  closes case only after dual confirmation (Owner + Finder)
└───────────────────┘
```

---

## Tech Stack

- **Frontend:** React 19, Vite 6, Lucide React, CSS design tokens (`Space Grotesk` + `DM Sans`, 60-30-10 tinted slate/ivory palette)
- **Backend:** Node.js 24, Express 5, Multer, Express Rate Limit
- **Database:** Node 24 built-in `node:sqlite` (`DatabaseSync`) with persistent schema across restarts
- **AI Providers:** OpenRouter (primary) + Google Gemini (fallback) + deterministic NLP/evidence fallback when keys are absent or providers fail

---

## Local Development Setup

### 1. Prerequisites
- Node.js **v24+** (tested on v24.19.0)
- npm 10+

### 2. Install Dependencies
```bash
npm install
npm --prefix client install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` and add your keys (never commit `.env`):
```bash
cp .env.example .env
```
Key variables:
- `OPENROUTER_API_KEY` & `OPENROUTER_MODEL` (primary multimodal/text AI provider)
- `GEMINI_API_KEY` & `GEMINI_MODEL` (fallback AI provider)
- `AI_PRIMARY_PROVIDER=openrouter`
- `DEMO_MODE=true` (seeds realistic synthetic campus items on first boot)

> If no API keys are provided, TRACEBACK AI automatically uses its deterministic NLP attribute extractor and deterministic Guardian verification engine, and honestly reports `deterministic-nlp` / `deterministic-guardian` in the AI Activity console.

### 4. Run in Development
```bash
npm run dev
```
- Frontend (Vite): `http://localhost:5173`
- Backend API: `http://localhost:5000`

### 5. Production Build & Single-Server Run
```bash
npm run build
npm run start
```
In production, Express serves `client/dist` alongside `/api/*` and `/uploads/*`.

---

## Automated Tests

Run the unit and end-to-end API test suite:
```bash
npm test
```
Tests verify:
- Detective Agent factual extraction & missing-field detection
- Matchmaker Agent weighted similarity ranking & date/colour conflict detection
- Guardian Agent private detail isolation, wrong-answer rejection, and passing evidence
- Report persistence across DB reopen
- Image upload MIME/size validation
- Dual-party Recovery confirmation gating
- AI Provider failure & malformed JSON handling

---

## Google Cloud Run Deployment

### Important Persistence Considerations
Cloud Run container filesystems are **ephemeral**. Do not rely on local container disk for durable production data:
1. **Media Uploads:** Configure `STORAGE_DRIVER=gcs` and `GCS_BUCKET=<your-bucket-name>` (with Cloud Run service account Storage Object Admin permissions) so `storageService.js` stores uploaded item photos in Google Cloud Storage instead of `./server/uploads`.
2. **Database:** Mount a Cloud Run persistent volume (e.g., Cloud Storage FUSE / Filestore NFS mount) at `/mnt/traceback` and set `DB_PATH=/mnt/traceback/traceback.db`, or migrate the SQLite repository module to Cloud SQL (PostgreSQL) for multi-instance horizontal scaling (`--max-instances=1` if using single-writer SQLite on a mounted disk).

### Deploy Command
```bash
gcloud builds submit --tag gcr.io/<PROJECT_ID>/traceback-ai
gcloud run deploy traceback-ai \
  --image gcr.io/<PROJECT_ID>/traceback-ai \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,AI_PRIMARY_PROVIDER=openrouter,STORAGE_DRIVER=gcs,GCS_BUCKET=<YOUR_BUCKET>,DEMO_MODE=true" \
  --set-secrets "OPENROUTER_API_KEY=openrouter-key:latest,GEMINI_API_KEY=gemini-key:latest"
```

---

## API Reference

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server, SQLite, storage, and AI provider health (`?probe=true` for live ping) |
| `GET` | `/api/reports` | Search & filter public lost/found reports (private details stripped) |
| `POST` | `/api/reports` | Create lost/found report (multipart image or JSON) + run Detective & Matchmaker |
| `GET` | `/api/reports/:id` | Single sanitized report, Detective attributes, matches, and logs |
| `GET` | `/api/matches` | Ranked candidate matches with score breakdowns |
| `GET` | `/api/matches/:id` | Side-by-side investigation dossier & timeline |
| `POST` | `/api/matches/:id/verify` | Initiate Guardian session or evaluate claimant answers |
| `GET` | `/api/investigations` | Audit trail of real agent execution logs |
| `GET` | `/api/agents/status` | Live telemetry for Detective, Matchmaker, Guardian, and Recovery agents |
| `GET` | `/api/recovery` | Scheduled and completed recovery cases |
| `POST` | `/api/recovery/:id/confirm` | Record `owner` or `finder` handover confirmation |
| `POST` | `/api/ai/analyze` | Standalone Detective Agent multimodal analysis |
| `POST` | `/api/demo/reset` | Reset seeded campus demo dataset |

Deployed / live link
https://traceback-ai-a4dc.onrender.com/
