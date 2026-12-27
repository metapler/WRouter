# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary user is the person running WRouter on their own machine. They connect Kilo Code, or another OpenAI-compatible client, to the local gateway, then use the dashboard to manage chatbot sessions, custom providers, model tests, and request logs.

## Product Purpose

WRouter gives a local OpenAI-compatible client one `/v1` API for sources the client cannot call directly. It routes chat completions to chatbot sessions and custom providers, and returns the upstream response. Success means a client can list models, send a completion, and the operator can see which route handled it.

## Positioning

WRouter is a local gateway that keeps chatbot adapters and custom OpenAI-compatible providers on separate tracks, then routes each completion by Model ID. A neighboring client plugin could not truthfully claim to own those session cookies, provider keys, and routing rules in one local process.

## Operating Context

The operator runs a Node.js process on `127.0.0.1:2678`. Clients use base URL `http://127.0.0.1:2678/v1` and the WRouter API key. The dashboard at `/dashboard` is the operator surface for sign-in, Overview, ChatBot provider pages, Direct API, Test Model, and Logs. Secrets live in gitignored `.env.local` files.

## Capabilities and Constraints

Confirmed capabilities:

- OpenAI-compatible `GET /v1/models`, `GET /v1/me`, and `POST /v1/chat/completions`, including SSE.
- ChatBot sources: Openference, freecode.sh, and Pascal, each with its own dashboard page.
- Direct API custom providers stored in `data/custom-providers.json` and routed by Model ID.
- Admin endpoints for auth, usage, key rotation, provider CRUD, and structured logs.
- Unknown models fall through to the default Openference adapter, which forces `DeepSeek-V4.1-Flash-1214-Free`.
- freecode.sh models are `free` and `muse-ember`.
- Pascal currently exposes `kimi-k3-1-pro` with reasoning effort `low`.

Confirmed constraints, from the repository and the init answer that future work should keep what the repo already does:

- Bind locally on `127.0.0.1` unless configured otherwise.
- Dashboard copy and API messages are English.
- `/v1` and `/api/admin` contracts stay stable.
- ChatBot adapters and Direct API providers remain separate.
- Logs redact tokens, cookies, and API keys.
- The operator chose no extra constraints beyond the current repository behavior.

Undecided: no accessibility standard has been established.

## Brand Commitments

The product name is WRouter. Operator-facing copy is English. No separate logo system beyond the dashboard favicon is established.

## Evidence on Hand

- Product behavior and setup: `README.md`
- Dashboard routes and labels: `dashboard/src/components/shell/nav.ts`
- Gateway entry: `src/index.js`
- No testimonials, case studies, pricing, or press. Do not fabricate them.

## Product Principles

- One local API for every configured model source.
- Route by Model ID, and keep chatbot sessions separate from Direct API providers.
- Give each chatbot provider its own operator page.
- Keep secrets out of logs, previews, and client-visible errors.
- Prefer a working local gateway over a hosted product story.
