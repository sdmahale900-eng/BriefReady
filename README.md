# BriefReady

BriefReady turns a pasted client request into a source-linked review workspace, editable draft brief, pre-kickoff checklist and prioritized client questions. It keeps the original text unchanged and labels user changes separately. No accounts, database, request history or messaging integrations are included.

## Quick start

Use Python 3.12 or 3.13 and Node.js 22.12 or newer. Run these commands from the repository root in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
# Set GEMINI_API_KEY in backend\.env before starting.
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000 --no-access-log
```

In a second terminal, from the repository root:

```powershell
Set-Location frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Open http://localhost:5173. The API health endpoint is http://localhost:8000/api/health. On macOS or Linux, use `python3 -m venv .venv` and `.venv/bin/python` in place of the Windows interpreter path. Run the API from `backend/` so it loads `backend/.env`. Without a provider key (with `ENABLE_RULE_FALLBACK=true`, the default), analysis uses the labelled rule-based extractor; set `ENABLE_RULE_FALLBACK=false` to return HTTP 502/504 errors instead.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DEFAULT_LLM_PROVIDER` | `gemini` | Default provider, one of gemini, openai, groq, openrouter |
| `DEFAULT_LLM_MODEL` | `gemini-2.5-flash` | Default model identifier |
| `LLM_PROVIDER`, `LLM_MODEL` | unset | Override the defaults together when switching providers |
| `GEMINI_API_KEY`, `OPENAI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` | empty | Server-side credentials for the selected provider |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated browser origins |
| `RATE_LIMIT_PER_MINUTE` | 20 | Per-IP sliding-window limit per process |
| `LLM_TIMEOUT_SECONDS` | 35 | Timeout per provider request |
| `ENABLE_RULE_FALLBACK` | `true` | Use the labelled rule-based extractor on provider errors; set `false` to return HTTP 502/504 |
| `VITE_API_URL` | empty | Frontend API origin. Empty uses the Vite development proxy. Set it to the deployed API origin for Vercel. |

For example, set `LLM_PROVIDER=openai`, `LLM_MODEL=gpt-4o-mini` and `OPENAI_API_KEY` to switch to OpenAI. Other supported model examples include `llama-3.3-70b-versatile` for Groq and `openai/gpt-4o-mini` for OpenRouter. Availability depends on the provider account. Keep keys out of frontend variables and source control.

## Architecture and privacy

### Automatic rule-based fallback

The API first attempts the configured AI provider. If it fails, times out, returns invalid output or has no key, the backend runs a deterministic text extractor. The review workspace displays a Rule-based analysis notice. The same quote verification and open-decision rules apply. Rule-based results are less comprehensive and should be reviewed carefully. No key is required to use the fallback.

For Gemini accounts without access to the default model, set `LLM_MODEL=gemini-3.5-flash-lite` in `backend/.env`. Keep your key in that local file or in your deployment environment variables.

The React workspace keeps its state in memory. Refreshing or resetting discards the draft. The FastAPI service accepts `POST /api/analyze` with `{"request_text":"..."}` and exposes `GET /api/health`. Text is validated at 10–8,000 characters and returned unchanged. The server sends escaped client text to the selected provider using a hardened prompt. Invalid structured output gets one retry. Provider failures trigger the labelled rule-based fallback.

The verifier matches quotes against the original text, calculates Unicode character offsets, rejects unmatched quotes and uses extractive statements so a model cannot attach an invented paraphrase to a valid quote. A deterministic vocabulary scan flags vague wording. Missing decisions have a fixed open value. Draft lines are built from verified findings and missing decisions. Quote matching establishes textual support, not semantic correctness. Review remains essential, especially for ambiguous requests and prompt injection.

User edits and relabels remove the associated quote and display an Added by user badge. Findings and draft sections are editable as separate review views. Copy actions use the browser clipboard, which requires HTTPS or localhost. The server does not persist requests or drafts. The selected AI provider receives the request and its retention practices depend on your provider agreement. Avoid submitting personal data or secrets. Do not enable request-body logging at the hosting layer.

The in-memory rate limiter is per process and resets on restart. Use a trusted reverse proxy and configure its forwarded-header trust for the actual deployment topology. Multiple instances require an edge rate limit for a shared quota. The public endpoint has no authentication by design. Configure platform-level request size limits and spending alerts before exposing it publicly.

## Tests and evaluation

From the repository root

```powershell
.\.venv\Scripts\python.exe -m pytest
Set-Location frontend
npm run typecheck
npm run build
npm test
Set-Location ..
```

The automated tests use a fake provider only in the test process and require no API key. For live evaluation, start the backend with a real key, then run

```powershell
.\.venv\Scripts\python.exe eval\run_eval.py --url http://localhost:8000
```

The ten synthetic requests contain hand-labelled expected findings. The script reports lexical confirmed precision and recall, unsupported source spans, missed ambiguous phrases and missing-decision recall. Lexical matching is a lightweight regression signal and needs human review for semantic quality. Each case makes a paid provider request and consumes rate-limit capacity.

## Deployment

### Render and Vercel

1. Push `briefready/` as the repository root. In Render, create a Blueprint from `render.yaml`, supply the provider key and set `ALLOWED_ORIGINS` to the exact Vercel origin. The Docker service uses the platform's `PORT` and health check.
2. Import the repository into Vercel with `frontend` as the root directory. The included configuration builds `dist` using Vite. Set `VITE_API_URL` to the Render service's HTTPS origin and redeploy.
3. Update Render's allowed origins with the final production domain. Verify the health endpoint and run a sample analysis from the deployed site.

### Railway

Create a service from the repository with `backend` as its root and use its Dockerfile. Set the provider variables, API key and allowed frontend origin in service variables. Generate a public HTTPS domain and use it as `VITE_API_URL` in Vercel. The container listens on `PORT` when supplied. Configure the health check to `/api/health`.

## Four-person handoff

Product/QA owns `eval/` and this README, including labelled cases and release checks. Frontend owns `frontend/`, accessibility and interaction tests. AI/Prompts owns `backend/app/prompts.py`, verification behavior with the backend owner, and evaluation quality. Backend/Deploy owns `backend/app/`, API tests, Docker and `render.yaml`. Review API contract changes together and run both test suites before merging.
