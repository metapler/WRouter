# WRouter

WRouter is a local LLM gateway. It exposes one OpenAI-compatible API so a client such as Kilo Code can reach chatbot sessions and custom providers through a single base URL.

Clients call `http://127.0.0.1:2678/v1` with `Authorization: Bearer <WROUTER_TOKEN>`. WRouter authenticates the request, routes it by Model ID, and returns an OpenAI-style JSON or SSE response.

## Features

- OpenAI-compatible `GET /v1/models`, `GET /v1/me`, and `POST /v1/chat/completions`, including streaming
- ChatBot sources: Openference and freecode.sh
- Direct API custom providers, routed by Model ID
- Operator dashboard for sessions, providers, model tests, and request logs
- Local bind on `127.0.0.1:2678` by default
- Optional VPS hosting behind Nginx, including aaPanel

## Requirements

- Node.js 22 or newer
- npm

## Install

```cmd
git clone https://github.com/metapler/WRouter.git
cd WRouter
copy .env.example .env.local
copy chatbot-source\.env.example chatbot-source\.env.local
cd dashboard
npm install
npm run build
cd ..
```

On macOS or Linux, use `cp` instead of `copy`.

Edit the two env files before starting the gateway:

1. `.env.local` — set `WROUTER_TOKEN` to a private gateway key.
2. `chatbot-source/.env.local` — set `OPENFERENCE_BEARER_TOKEN` and/or `FREECODE_SESSION_TOKEN` for the chatbot sources you want to use.

Custom OpenAI-compatible providers can be added later from the dashboard. They are stored in `data/custom-providers.json`.

## Run

```cmd
npm start
```

| Surface | URL |
| :--- | :--- |
| API | `http://127.0.0.1:2678/v1` |
| Dashboard | `http://127.0.0.1:2678/dashboard` |
| Health | `http://127.0.0.1:2678/api/health` |

Sign in to the dashboard with `WROUTER_TOKEN` from `.env.local`.

For dashboard development, start the backend, then run `npm run dev` in `dashboard`.

## Connect Kilo Code

In **VS Code → Kilo Code → Settings → Providers → Custom provider**:

| Field | Value |
| :--- | :--- |
| Provider API | OpenAI Compatible |
| Base URL | `http://127.0.0.1:2678/v1` |
| API key | `WROUTER_TOKEN` from `.env.local` |
| Models | Auto-fetch `/v1/models` |

Any OpenAI-compatible client can use the same base URL and key.

For a hosted install, use the public HTTPS URL instead of localhost. See [HOSTING.md](HOSTING.md) for aaPanel setup on `wrouter.rains.my.id`.

## Routing

WRouter chooses an upstream from the request Model ID:

| Model ID | Upstream |
| :--- | :--- |
| A custom provider Model ID | That provider's OpenAI-compatible API |
| `free`, `muse-ember` | freecode.sh |
| Any other ID, including an unknown ID | Openference, using `DeepSeek-V4.1-Flash-1214-Free` |

Custom provider Model IDs must be unique. They cannot reuse a chatbot adapter Model ID.

Openference uses a session bearer token against `chat.openference.com` and supports tool calls.

freecode.sh uses the `__Secure-freecode.session_token` cookie. It is a workspace chat source: it does not return OpenAI `tool_calls`, and prompts longer than 16,000 characters are truncated.

## Dashboard

The dashboard covers Overview, ChatBot sessions, Direct API providers, Test Model, and Logs. Use it to refresh chatbot sessions, rotate the gateway key, manage custom providers, and inspect redacted request traces.

## Environment

| Name | File | Description |
| :--- | :--- | :--- |
| `WROUTER_TOKEN` | `.env.local` | Gateway bearer token |
| `WROUTER_PORT` | `.env.local` | Default `2678` |
| `WROUTER_HOST` | `.env.local` | Default `127.0.0.1` |
| `WROUTER_CORS` | `.env.local` | Default `*` |
| `OPENFERENCE_BEARER_TOKEN` | `chatbot-source/.env.local` | Openference session token |
| `OPENFERENCE_DEFAULT_MODEL` | `chatbot-source/.env.local` | Forced Openference model |
| `FREECODE_SESSION_TOKEN` | `chatbot-source/.env.local` | freecode.sh session cookie |
| `FREECODE_DEFAULT_MODEL` | `chatbot-source/.env.local` | Default `muse-ember` |
| `CUSTOM_PROVIDERS_FILE` | process env | Optional override for the custom provider file |

Keep `.env.local`, `chatbot-source/.env.local`, and `data/custom-providers.json` private. Logs redact tokens, cookies, and API keys.

## Tests

```cmd
npm test
```

The suite runs gateway, custom-provider, admin, and freecode tests against fake upstreams.

## Project layout

| Path | Role |
| :--- | :--- |
| `src/index.js` | Process entry |
| `src/app.js` | HTTP routes and request dispatch |
| `src/gateway/router.js` | Model routing |
| `src/adapters/` | ChatBot adapters |
| `src/providers/` | Custom provider store and proxy |
| `src/admin/routes.js` | Dashboard admin API |
| `dashboard/` | Operator UI |
| `deploy/` | PM2 and Nginx samples for VPS hosting |
| `HOSTING.md` | aaPanel hosting guide |
| `test/` | Fake-upstream tests |
