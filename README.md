# WRouter

Local LLM gateway. An OpenAI-compatible client (for example Kilo Code) calls
`http://127.0.0.1:2678/v1`. WRouter forwards the request to a chatbot source
or a custom provider and returns the response.

```text
Client (Kilo Code / dashboard)
  │ Base URL: http://127.0.0.1:2678/v1
  │ API key: <WROUTER_TOKEN>
  ▼
WRouter :2678
  ├─ Openference adapter ──▶ chat.openference.com
  ├─ freecode.sh adapter ──▶ auth.freecode.sh
  ├─ Pascal adapter      ──▶ editor.pascal.app
  └─ custom provider     ──▶ OpenAI-compatible base URL
```

## Run

```cmd
cd dashboard
npm install
npm run build
cd ..
node src\index.js
```

Or from the root: `npm start` after the dashboard is built.

Dashboard: `http://127.0.0.1:2678/dashboard`  
Sign in with the WRouter API key from `.env.local`.

Frontend development: start the backend, then run `npm run dev` in `dashboard`.

## Kilo Code setup

In **VS Code → Kilo Code → Settings → Providers → Custom provider**:

| Field | Value |
| :--- | :--- |
| Provider ID | `openference-bridge` (any value) |
| Provider API | OpenAI Compatible |
| Base URL | `http://127.0.0.1:2678/v1` |
| API key | `WROUTER_TOKEN` from `.env.local` |
| Models | auto-fetch `/v1/models` |

Kilo Code remains a VS Code client. WRouter itself runs as a standalone Node.js process.

## Client endpoints

All `/api/*` and `/v1/*` routes require `Authorization: Bearer <token>`.

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/v1/models`, `/api/models` | Adapter catalog plus custom providers |
| `GET` | `/v1/me`, `/api/me` | Default adapter profile (Openference) |
| `POST` | `/v1/chat/completions`, `/api/chat/completions` | Chat completions as JSON or SSE |
| `GET` | `/api/health` | Gateway status |
| `GET` | `/api/admin/logs` | Structured debug logs (`level`, `q`, `limit`) |
| `POST` | `/api/admin/logs/clear` | Clear in-memory logs |

Completion routing:

1. If `model` matches a custom provider, the request goes to that provider.
2. If `model` is `free` or `muse-ember`, the freecode.sh adapter handles it.
3. If `model` is `kimi-k3-1-pro`, the Pascal adapter handles it with effort `low`.
4. Otherwise the request goes to an adapter. Unknown models still go to the default Openference adapter, and the upstream model is forced to `DeepSeek-V4.1-Flash-1214-Free`.

## Custom providers

In the dashboard, **Provider → Direct API** accepts a name, an OpenAI-compatible base URL, an optional API key, and one or more Model IDs. Data is stored in `data/custom-providers.json`.

Chatbot sources live under **Provider → ChatBot**. The catalog lists each source, and Openference, freecode.sh, and Pascal each have their own page.

## Add a chatbot source

1. Create an adapter folder, for example `src/adapters/example/index.js`.
2. Export a factory that returns an object with this contract:
   - required: `id`, `listModels()`, `chatCompletions(req, res, body, cors)`, `health()`
   - optional: `ownsModel(modelId)`, `me()`, `usage()`, `authStatus()`, `refreshAuth()`, `clearCf()`
3. The adapter owns its endpoints, authentication, headers, payload, parsing, streaming, and errors.
4. Convert responses to the gateway format: an OpenAI catalog and JSON/SSE chat completions.
5. Register the factory in `src/adapters/registry.js`.

The core gateway logic does not need to change.

## Structure

| Path | Contents |
| :--- | :--- |
| `src/` | Modular backend: server, gateway, adapters, providers, admin |
| `dashboard/` | Vite + React + shadcn dashboard |
| `data/custom-providers.json` | Local custom providers |
| `data/wrouter.log` | NDJSON debug log |
| `chatbot-source/.env.local` | Openference, freecode.sh, and Pascal session tokens |
| `.env.local` | WRouter token, host, and port |
| `test/` | Gateway, custom provider, and admin tests |

## Environment variables

| Name | Description |
| :--- | :--- |
| `WROUTER_TOKEN` | Gateway bearer token. Legacy alias: `KILO_WEB_BRIDGE_TOKEN` |
| `WROUTER_PORT` | Default `2678`. Legacy alias: `KILO_WEB_BRIDGE_PORT` |
| `WROUTER_HOST` | Default `127.0.0.1`. Legacy alias: `KILO_WEB_BRIDGE_HOST` |
| `WROUTER_CORS` | Default `*`. Legacy alias: `KILO_WEB_BRIDGE_CORS` |
| `OPENFERENCE_BEARER_TOKEN` | Openference session token |
| `OPENFERENCE_DEFAULT_MODEL` | Forced Openference model |
| `FREECODE_SESSION_TOKEN` | `__Secure-freecode.session_token` cookie |
| `FREECODE_DEFAULT_MODEL` | Default `muse-ember` when no freecode model is selected |
| `PASCAL_COOKIE` | Full Cookie header from editor.pascal.app |
| `PASCAL_PROJECT_ID` | Pascal editor project ID |
| `PASCAL_DEFAULT_MODEL` | Default `kimi-k3-1-pro` |
| `PASCAL_DEFAULT_EFFORT` | Default `low` |
| `CUSTOM_PROVIDERS_FILE` | Override path for the custom provider file |

Secrets stay in environment variables or gitignored `.env.local` files.

## Tests

```cmd
npm test
```

Tests use fake upstreams for streaming, `401`/`413`/`502` errors, custom provider routing, and admin endpoints.
