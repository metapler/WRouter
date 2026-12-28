---
target: the dashboard
p3_count: 3
url: "http://127.0.0.1:2678/dashboard/"
pr: 
title: "WRouter — Dashboard"
total_score: 21
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 20
p2_count: 33
heuristics: [{"n":1,"score":2},{"n":2,"score":2},{"n":3,"score":2},{"n":4,"score":2},{"n":5,"score":2},{"n":6,"score":2},{"n":7,"score":3},{"n":8,"score":2},{"n":9,"score":2},{"n":10,"score":2}]
target_identity: "file:D:\\Development\\Project\\WRouter\\dashboard\\src\\App.tsx"
target_fingerprint: "sha256:06219a179876b307d442628c82a45a15d5a549b7c92fd30d3d32c062e2c057fe"
target_path: "D:\\Development\\Project\\WRouter\\dashboard\\src\\App.tsx"
timestamp: 2026-12-27T08-06-49Z
slug: dashboard-src-app-tsx
closed: true
---
Method: dual-agent (A: 850f9a09-6921-4a18-9b1e-30a971996bd2 · B: 33a72579-817f-4632-bba9-e4b7d770167d)

# Critique: WRouter dashboard

Target: `dashboard/src/App.tsx` · viewed at `http://127.0.0.1:2678/dashboard/` · Operate

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2 | F1, F2, F3: load flashes Invalid, Logs badge stays stale, any startup fetch failure signs the operator out. Next point: F1, F2, F3 |
| 2 | Match System / Real World | 2 | F4, F5, F6: protocol jargon, ⌘K on Windows, KPI ignores freecode readiness. Next point: F4, F5, F6 |
| 3 | User Control and Freedom | 2 | F7, F8, F9: no view URL, instant Lock, instant key rotation. Next point: F7, F8, F9 |
| 4 | Consistency and Standards | 2 | F10, F11, F12: command menu sits left, labels drift, status words disagree. Next point: F10, F11, F12 |
| 5 | Error Prevention | 2 | F8, F13, F14: Lock, Clear logs, and Clear cf_clearance have no confirm. Next point: F8, F13, F14 |
| 6 | Recognition Rather Than Recall | 2 | F7, F15, F16: views are not linkable, phone hides provider pages, freecode has no retrieval steps. Next point: F7, F15, F16 |
| 7 | Flexibility and Efficiency | 3 | F7, F17: Ctrl+K works, but refresh loses the view and Test Model cannot cancel. Next point: F7, F17 |
| 8 | Aesthetic and Minimalist Design | 2 | F18, F19, F20: card/background contrast 1.15:1, phone tab bar covers actions, log lines clip. Next point: F18, F19, F20 |
| 9 | Error Recovery | 2 | F21, F3, F22: Test Model prints raw HTTP 402 JSON; startup failure locks the session; provider errors are toast-only. Next point: F21, F3, F22 |
| 10 | Help and Documentation | 2 | F16, F23, F24: session repair help is thin, and routing rules are not explained in the UI. Next point: F16, F23, F24 |
| **Total** | | **21/40** | **Acceptable** |

## Design Specificity Verdict

**Partially authored.** The information architecture is this product: ChatBot versus Direct API, one page per chatbot source, Overview connection values for Kilo Code, and redacted Logs. The visual shell is still a dark shadcn admin that another local LLM tool could reuse after a copy swap. There is no DESIGN.md.

**LLM assessment:** Hierarchy is competent and the Provider split matches the operator job. Specificity drops in the KPI strip, stacked cards, and barcode field, which read as costume over a generic dashboard.

**Deterministic scan:** CLI `detect --json` on `dashboard/src` and `dashboard/index.html` scanned 35 regex files and returned exit 0 with `[]`. That is an undercount: rendered-page rules did not run on TSX/CSS, and `index.html` is only the Vite shell. Browser injection succeeded after sign-in. Desktop views reported nested cards, and Direct API/Logs reported low contrast (`#e0492a` at 3.2:1 and 3.6:1). Phone 390×844 reported 10px tab labels. Logs `repeated-container-text` is a false positive: those strings are per-row model and request ids. `div.shop` nested-card hits are weak because the sidebar parent is transparent. Model rows and provider cards are the stronger nested-card hits.

**Visual overlays:** Injection succeeded and overlays rendered in the assessment tab. Alignment and optical measures returned 0 hits, but those CLI shots landed on the sign-in wall, so the authenticated dashboard was unmeasured.

## Overall Impression

The dashboard can do the operator job, and the ChatBot / Direct API split is the right structure. It does not yet feel reliable at the moments that matter: first paint can say Invalid, a failed fetch signs you out, a failed model test dumps raw JSON, and on a phone the tab bar covers the save action. The biggest opportunity is to make “is the gateway ready, and which route failed?” obvious without opening Logs.

## What's Working

- ChatBot sources and Direct API providers stay on separate pages, which matches the product.
- Delete asks for confirmation, secrets are masked in several places, and copy actions toast.
- Ctrl+K and the nested Provider nav give a second path through the same sections.

## Priority Issues

- **[F3 · P1] Startup failure signs the operator out.** `loadAll().catch(() => lock())` treats any failed admin fetch as a bad key. A transient Openference or network error drops the session with no explanation. Fix: keep the session, name the failed request, and offer Retry. Suggested command: `/impeccable harden`
- **[F1 · P1] Overview flashes Openference Invalid before auth loads.** `auth` starts `null`, and the KPI treats that as Invalid. Fix: show an unknown/loading state until the first auth response. Suggested command: `/impeccable harden`
- **[F25 · P1] Error text fails contrast on cards.** Destructive `#e0492a` measures about 3.9:1 on the card and 3.2:1 on the Delete button. The detector confirmed the Delete and Logs error colors. Fix: lighten error text on those surfaces to at least 4.5:1. Suggested command: `/impeccable audit`
- **[F19 · P1] Phone tab bar covers primary actions.** At 390×844, Openference “Test and save token” sits under the tab bar. Fix: reserve bottom space for the bar and keep the primary action reachable. Suggested command: `/impeccable adapt`
- **[F9 · P1] API key rotation is one unconfirmed click.** An empty field generates a new key and shows it in plain text. Kilo Code breaks until the operator updates it. Fix: confirm rotation, warn that clients must be updated, and mask the issued key until Copy. Suggested command: `/impeccable harden`

## Persona Red Flags

**Alex, impatient power user.** Refresh always returns to Overview. Key rotation is one click. Test Model cannot cancel a slow send. The command menu works, but it opens on the left and lists nine flat actions.

**Sam, keyboard and screen reader.** The command menu is not a modal and does not trap focus. Card titles are `div`s. The Test Model label is not bound to the select. Two ChatBot buttons are both named Open. Error color fails AA on cards.

**Morgan, local gateway operator.** Session repair is the core job, but freecode has no retrieval steps and Openference help is one DevTools sentence. After a failed test, the route is only visible in Logs. Credit balance $0 is on the Openference page, not on Test Model.

**Jules, Kilo Code connector.** Overview can copy the base URL, but the sidebar URL cannot. The API key is repeated in three places. Sign-in never says the key lives in `.env.local` as `WROUTER_TOKEN`.

## Minor Observations

- Status vocabulary drifts: Valid, VALID, ready, check, Invalid, INVALID.
- Logs and Test Model repeat the page `h1` as the card title.
- freecode description shows literal markdown backticks.
- Catalog copy explains the implementation instead of the operator task.
- “1 direct API provider · 4 model” is ungrammatical.
- Stable labels leave both idle and busy strings in the accessible name.
- Save provider can be double-submitted.
- Barcode stripes sit behind every form.

## Questions to Consider

- If the job is “make Kilo Code work, then prove which route answered,” why is Overview a key-rotation form plus a full model dump?
- Should session repair stay a paste-from-DevTools form, or become a guided reconnect with the current account still visible?
- Why can’t Logs or Test Model be linked, when those are the screens used after a client failure?
- When the free Openference model fails for credit, should Test Model say so before send?

## All Findings

56 findings.

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| F1 | P1 | 1 | `dashboard/src/App.tsx:93`, `overview-panel.tsx:33` | First paint shows Openference Invalid before auth loads | Show loading/unknown until the first auth response |
| F2 | P1 | 1 | `App.tsx:88`, `sidebar.tsx:91` | Logs error badge is not refreshed after a failed test | Refresh error count when Logs load or after Test Model |
| F3 | P1 | 1 | `App.tsx:97` | Any startup fetch failure signs the operator out | Keep the session, name the failure, offer Retry |
| F4 | P1 | 2 | `auth-panel.tsx`, `providers-panel.tsx:142`, `nav.ts:86` | Operator copy leads with protocol jargon | Lead with the task; define protocol terms inline |
| F5 | P2 | 2 | `sidebar.tsx:45` | Search shows ⌘K on Windows | Show Ctrl+K off Apple platforms |
| F6 | P2 | 2 | `overview-panel.tsx:32` | KPI health ignores freecode readiness | Show both chatbot sources or a sources-ready count |
| F7 | P1 | 3 | `App.tsx:34` | Views are state only; refresh and Back lose the section | Put the view in the path or hash |
| F8 | P1 | 3 | `sidebar.tsx:101`, `api-key-panel.tsx:72` | Lock signs out immediately | Confirm Lock or make it a quieter action |
| F9 | P1 | 3 | `api-key-panel.tsx:22` | Key rotation has no confirm and reveals the new secret | Confirm, warn clients will break, mask until Copy |
| F10 | P1 | 4 | `command-menu.tsx:69` | Command palette opens on the left, not centered | Center the panel |
| F11 | P2 | 4 | `nav.ts:91`, `logs-panel.tsx:122`, `tabbar.tsx:23` | Titles and descriptions drift across chrome | One label and description per view |
| F12 | P2 | 4 | `sidebar.tsx:59` | Same status uses Valid, VALID, ready, and check | One status vocabulary |
| F13 | P1 | 5 | `logs-panel.tsx:101` | Clear logs has no confirm | Confirm before clearing |
| F14 | P2 | 5 | `auth-panel.tsx:47` | Clear cf_clearance has no confirm | Confirm and say challenges may return |
| F15 | P1 | 6 | `tabbar.tsx`, `nav.ts:33` | Phone tabs hide Openference and freecode.sh | Keep a path to each provider on phone |
| F16 | P1 | 6 | `freecode-panel.tsx:50` | freecode session form has no retrieval steps | Add where to find the cookie and what to paste |
| F17 | P2 | 7 | `quick-test-panel.tsx:27` | Send test cannot be cancelled | Add Cancel with AbortController |
| F18 | P1 | 8 | `index.css:69` | Card on background contrast is 1.15:1 | Separate card surfaces from the page |
| F19 | P1 | 8 | `index.css` phone tab bar | Tab bar covers Openference save actions | Add bottom padding and keep actions reachable |
| F20 | P1 | 8 | Logs phone layout | Log lines and search placeholder clip | Wrap lines and stack filters |
| F21 | P1 | 9 | `quick-test-panel.tsx:39` | Failed test prints raw HTTP 402 JSON | Show the upstream message and point to usage or Logs |
| F22 | P2 | 9 | `providers-panel.tsx:67` | Empty save errors only as a corner toast | Inline field errors |
| F23 | P1 | 10 | `auth-panel.tsx:103` | Openference recovery help is one dense sentence | Numbered steps; disclose optional fields when needed |
| F24 | P2 | 10 | dashboard | UI never explains Model ID routing | Short help on Overview and Test Model |
| F25 | P1 | 8 | `--destructive` on cards | Error text is below 4.5:1 | Lighten destructive text on cards and Delete |
| F26 | P1 | 4 | `command-menu.tsx:59` | Command menu is not a modal and does not trap focus | Dialog semantics, labelled input, focus trap |
| F27 | P1 | 4 | `card.tsx:31` | Card titles are divs, not headings | Use h2 for card titles |
| F28 | P1 | 8 | `button.tsx:21` | Buttons are 28–32px tall | 44px minimum for primary and phone controls |
| F29 | P2 | 4 | `quick-test-panel.tsx:87` | Model label is not associated with the select | Bind the label or aria-label the trigger |
| F30 | P2 | 6 | `chatbot-catalog.tsx` | Both provider buttons are named Open | Name them Open Openference and Open freecode.sh |
| F31 | P2 | 5 | auth, freecode, api-key panels | Session and custom keys are unmasked fields | Mask secret fields, with optional reveal |
| F32 | P2 | 6 | `sidebar.tsx:97` | Sidebar base URL has no copy control | Add Copy beside the sidebar URL |
| F33 | P2 | 8 | Overview | Masked API key is repeated three times | Show it once, next to copy and rotate |
| F34 | P2 | 8 | ChatBot and Test Model | Pages are a small card in an empty shell | Tighten the canvas or name the next action |
| F35 | P2 | 8 | login | Sign-in card is a small island on a large field | Strengthen the login lockup without changing the task |
| F36 | P2 | 4 | `chatbot-catalog.tsx:24` | Catalog copy explains implementation | Say to pick a source and confirm the session |
| F37 | P2 | 2 | `overview-panel.tsx:117` | Footer says “4 model” | Pluralize to “4 models” |
| F38 | P2 | 2 | `freecode-panel.tsx:54` | Description shows literal backticks | Render code or drop the ticks |
| F39 | P2 | 1 | `usage-panel.tsx:25` | Weekly reset shows unexplained `-` | Hide it or say Openference did not report it |
| F40 | P2 | 5 | `quick-test-panel.tsx:18` | Default test model can fail for $0 credit with no warning | Warn before send when credit or session is not ready |
| F41 | P2 | 9 | `logs-panel.tsx:186` | Error rows repeat raw JSON twice | One human message; raw JSON behind disclosure |
| F42 | P2 | 1 | usage, auth, providers panels | Refresh and Check status have no pending state | Disable and show Refreshing or Checking |
| F43 | P2 | 10 | `overview-panel.tsx:55` | No compact Kilo Code field checklist | List Provider API, Base URL, API key, Models |
| F44 | P2 | 3 | `quick-test-panel.tsx:105` | Prompt is a single-line input | Use a textarea |
| F45 | P2 | 6 | `logs-panel.tsx:154` | Search placeholder says tokens while secrets are redacted | Search path, model, route, request id |
| F46 | P2 | 4 | `command-menu.tsx:107` | Accessible names glue label and hint together | Separate the hint as a description |
| F47 | P3 | 8 | `sidebar.tsx:36` | Brand mark is an unlabeled color square | Use a WRouter mark or remove the tile |
| F48 | P2 | 8 | Direct API phone | Provider URL and key preview truncate | Wrap or disclose the full values |
| F49 | P2 | 4 | `login-form.tsx:39` | Sign-in key has no reveal toggle | Add show/hide |
| F50 | P2 | 1 | `stable-label.tsx:10` | Idle and busy labels can both be announced | Render only the current label and set aria-busy |
| F51 | P2 | 5 | `providers-panel.tsx:47` | Save provider can be double-submitted | Disable Save while the request is in flight |
| F52 | P3 | 8 | `index.css:136` | Barcode stripes sit behind every form | Confine or further quiet the pattern |
| F53 | P2 | 6 | phone layout | Phone drops brand, ready counts, base URL, and Lock | Keep Lock and compact status reachable on phone |
| F54 | P2 | 4 | Logs, Test Model | Page h1 is repeated as the card title | Keep the page head; give cards task titles |
| F55 | P2 | 9 | `login-form.tsx:48` | Login error is not tied to the field and fails contrast | Mark the input invalid and use AA error color |
| F56 | P3 | 10 | `login-form.tsx:31` | Sign-in does not say the key is WROUTER_TOKEN in .env.local | One sentence naming where the local key lives |
