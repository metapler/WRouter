---
target: the dashboard
p3_count: 4
url: "http://127.0.0.1:2678/dashboard/"
pr: 
title: "WRouter — Dashboard"
total_score: 23
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 10
p2_count: 61
heuristics: [{"n":1,"score":2},{"n":2,"score":2},{"n":3,"score":3},{"n":4,"score":2},{"n":5,"score":2},{"n":6,"score":2},{"n":7,"score":3},{"n":8,"score":2},{"n":9,"score":3},{"n":10,"score":2}]
target_identity: "file:D:\\Development\\Project\\WRouter\\dashboard\\src\\App.tsx"
target_fingerprint: "sha256:4c017006fdf3e4401986f09e76a4d62657a4093f3b7346a963973280629e76b2"
target_path: "D:\\Development\\Project\\WRouter\\dashboard\\src\\App.tsx"
timestamp: 2026-12-27T09-00-17Z
slug: dashboard-src-app-tsx
---
Method: dual-agent (A: 482b5d80-0444-411f-bffa-7cd7bc19d2e1 · B: 7e41558c-5e93-4257-8a47-ac7676d44b46)

# Critique: WRouter dashboard

Target: `dashboard/src/App.tsx` · viewed at `http://127.0.0.1:2678/dashboard/` · Operate

Score moved from **21/40** to **23/40**. Both runs sit in **Acceptable**. The two points came from user control and error recovery. Gateway status, operator language, error prevention, and aesthetics remain at 2.

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2 | F1, F2, F3: Overview says Valid at $0 credit, Logs badge lags, Logs open on the oldest line. Next point: F1, F2, F3 |
| 2 | Match System / Real World | 2 | F8, F9, F10: freecode cookie vs token, machine log lines, undocumented model fallthrough. Next point: F8, F9, F10 |
| 3 | User Control and Freedom | 3 | F12, F13, F14: no Back, test cannot cancel, phone Lock is buried. Next point: F12, F13, F14 |
| 4 | Consistency and Standards | 2 | F15, F16, F8: phone hides status, Test vs Test Model, session labels drift. Next point: F15, F16, F8 |
| 5 | Error Prevention | 2 | F18, F19, F20: Direct API error sticks, default test model fails credit, empty session save still submits. Next point: F18, F19, F20 |
| 6 | Recognition Rather Than Recall | 2 | F21, F22, F23: current key cannot be copied, phone has no session badges, crumbs are inert. Next point: F21, F22, F23 |
| 7 | Flexibility and Efficiency | 3 | F25, F26, F27: almost only Ctrl+K, Logs cannot jump to latest, Search ignores models. Next point: F25, F26, F27 |
| 8 | Aesthetic and Minimalist Design | 2 | F28, F29, F30: barcode on every page, Overview stacks connection+rotate+catalog, ChatBot is sparse. Next point: F28, F29, F30 |
| 9 | Error Recovery | 3 | F18, F31, F32: Direct API save error sticks and is unbound; session errors are toast-only. Next point: F31, F32, F18 |
| 10 | Help and Documentation | 2 | F34, F10, F35: sign-in omits where the key lives, routing unexplained, kilo.jsonc note is not followable. Next point: F34, F10, F35 |
| **Total** | | **23/40** | **Acceptable** |

Change from the previous run: User Control 2→3, Error Recovery 2→3. The other eight heuristics stayed at 2 or 3.

## Design Specificity Verdict

**Partially authored.** The IA is this product: ChatBot apart from Direct API, one page per chatbot source, Overview for the Kilo Code base URL, redacted Logs. The shell is still a dark admin another local tool could reuse after a rename. There is no DESIGN.md.

**LLM assessment:** Openference and freecode.sh session pages are the peak. Overview still reassures with Valid, then the default Test Model fails on credit.

**Deterministic scan:** `detect --json` on `dashboard/src` scanned 38 regex files and exited 0 with `[]`. `dashboard/index.html` also returned `[]`. That is an undercount: rendered-page rules did not run on TSX/CSS. Browser injection succeeded. `nested-cards` overlays appeared on Overview, ChatBot, Direct API, Test Model, and Logs, including phone. Most of those hits are intentional nested dashboard surfaces: sidebar cards, model rows, Logs pane. The detector did not report low contrast this run.

**Visual overlays:** Overlays were visible in the assessment tab. `measure align` and `measure optical` at 1280×800 and 390×844 returned 0 hits, but they measured the sign-in wall, so the signed-in dashboard was unmeasured.

## Overall Impression

The dashboard can now do the operator job, and the earlier fixes show: Lock/rotate/Clear logs confirms, actionable test errors, a modal command menu, labels, and a phone tab bar that no longer covers actions. What still fails is the readiness promise. Overview says the gateway is Valid, Jules cannot copy the key currently in use, and Logs open on startup traces instead of the error that just happened.

The biggest opportunity: Overview should answer “can Kilo Code complete a request right now?”, not only “is the Openference session Valid?”.

## What's Working

- ChatBot / Direct API split and numbered session pages match the operator job.
- A failed test names the problem, the next step, and Open Openference / Open Logs.
- Lock, key rotation, provider delete, Clear logs, and Clear Cloudflare cookie ask first. Ctrl+K, the skip link, and primary control labels are in place.

## Priority Issues

- **[F21 · P1] The current API key cannot be copied.** Overview only shows `openference-…9c21`. Copy new key stays disabled until rotation. Jules cannot paste the key Kilo Code needs without rotating and breaking clients. Fix: allow copying the current key after sign-in, or reveal-and-copy. Suggested command: `/impeccable harden`
- **[F1 · P1] Overview says Valid while completions fail.** KPIs show Openference Valid, 4 models, 1 Direct API. Credit is $0. The default test model then 402s. Fix: show credit and freecode status, and mark the gateway not ready when a client request would fail. Suggested command: `/impeccable clarify`
- **[F3 · P1] Logs open on the oldest line.** The first row is startup INFO. The 402 errors sit far below. Fix: newest first, or jump to the latest error. Suggested command: `/impeccable layout`
- **[F18 · P1] Direct API save error does not clear.** Empty Save shows the error. Edit or Cancel edit leaves it. Fields are not `aria-invalid`. Fix: clear the error on edit, reset, or field change; bind the message to the form. Suggested command: `/impeccable harden`
- **[F15 · P1] Phone nav drops operator status.** Tabs carry no Valid, 2/2, or Logs error count. Lock is absent from phone chrome. Fix: badges on ChatBot and Logs tabs, and a visible Lock. Suggested command: `/impeccable adapt`

## Persona Red Flags

**Alex, power user.** Ctrl+K works. Logs do not open on the request just tested. Test cannot be cancelled. Views are not bookmarkable. The brightest Overview action is key rotation.

**Sam, keyboard and screen reader.** Skip link, labels, and focus rings exist. The page header is announced as one generic. Logs buttons are 28px. Test stream and Logs auto-refresh are not announced. Direct API errors are not bound to fields.

**Morgan, gateway operator.** Session pages are strong. Overview can say Valid during a 402. The error badge lags the Logs page. Model fallthrough is not written in the UI.

**Jules, Kilo Code connector.** Base URL copies easily. The current key does not. Model IDs truncate on phone and have no Copy.

## Minor Observations

- freecode still labels the field “session token” while the page says cookie.
- Closed Logs filter shows `all`; options say “All levels”.
- Phone tab “Test” vs “Test Model”.
- Sidebar invalid session says Check; catalog says Invalid.
- Sign-in does not say the key lives in local setup.
- Barcode and `shop-icon` square do not help the task.
- Log timestamps are UTC ISO.
- Test reply has no Copy or lasting latency.

## Questions to Consider

- Should Overview answer “can Kilo Code complete a request right now?”
- Should the signed-in dashboard let Jules copy the current key once?
- Should Logs open on errors, newest first?
- Does the barcode still earn its pixels on an Operate surface?

## All Findings

75 findings. P0 0 · P1 10 · P2 61 · P3 4.

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| F1 | P1 | 1 | Overview KPIs | Valid/4/1 hides $0 credit and freecode status | Request-readiness KPIs, credit warning |
| F2 | P1 | 1 | Sidebar Logs badge | Badge 2 while Logs shows 3 errors | Refresh errorCount with Logs |
| F3 | P1 | 1 | Logs list | Opens oldest-first | Newest-first or jump to latest |
| F4 | P2 | 1 | URL / title | Every view stays `/dashboard/` | Hash/path + document.title |
| F5 | P2 | 1 | Test Model reply | Sending still shows empty-state | Waiting + aria-live |
| F6 | P2 | 1 | Openference save | Token error is toast-only | Inline field error |
| F7 | P2 | 1 | Overview load | KPIs can sit empty/stale while Checking | Skeleton until load finishes |
| F8 | P2 | 2 | freecode-panel | Token label vs cookie copy | Use session cookie throughout |
| F9 | P2 | 2 | Logs rows | `route=` `ttfb=` machine language | Operator language; raw in detail |
| F10 | P2 | 2 | Overview / Test | Model fallthrough unexplained | One sentence on default routing |
| F11 | P2 | 2 | Test Model select | Closed control shows raw id | Friendly name + owner |
| F12 | P2 | 3 | Crumbs | No Back | Make crumbs navigate |
| F13 | P2 | 3 | Send test | Cannot Cancel | AbortController |
| F14 | P2 | 3 | Phone chrome | Lock is buried | Visible Lock on phone |
| F15 | P1 | 4 | Phone tabs | Session and error status vanish | Badges on ChatBot and Logs |
| F16 | P2 | 4 | Tab vs title | Test vs Test Model | One label |
| F17 | P2 | 4 | Overview / sidebar | Lock and base URL duplicated | One chrome Lock, one URL+Copy |
| F18 | P1 | 5 | providers-panel | Save error sticks after Edit/Cancel | Clear saveError |
| F19 | P1 | 5 | Test Model default | First model 402s on credit | Default a ready model, or warn |
| F20 | P2 | 5 | Session save | Empty token still submits | Disable until filled |
| F21 | P1 | 6 | API key panel | Current key cannot be copied | Copy current key |
| F22 | P2 | 6 | Phone ChatBot tab | No 2/2 or Valid | Tab badge |
| F23 | P2 | 6 | Breadcrumbs | Text only | Clickable crumbs |
| F24 | P2 | 6 | Model IDs | Not copyable, truncated on phone | Copy + full value |
| F25 | P2 | 7 | Shortcuts | Only Ctrl+K | A few documented shortcuts |
| F26 | P2 | 7 | Logs | No jump to latest | Newest-first + Latest |
| F27 | P2 | 7 | Command menu | Does not search models/request ids | Expand Search or state the limit |
| F28 | P2 | 8 | `.bars` | Barcode on every page | Remove or confine to brand |
| F29 | P2 | 8 | Overview | Connection + rotate + catalog on one screen | Make rotation secondary |
| F30 | P2 | 8 | ChatBot catalog | Two cards in empty canvas | Tighten or rely on sidebar |
| F31 | P1 | 9 | Direct API error | Not bound to fields | aria-invalid + focus field |
| F32 | P2 | 9 | Session errors | Toast only | Inline like sign-in |
| F33 | P2 | 9 | Log errors | Next step has no button | Open Openference / freecode |
| F34 | P2 | 10 | Sign-in | Does not name local key location | One sentence on local setup |
| F35 | P2 | 10 | Direct API help | kilo.jsonc with no example | Short example or drop |
| F36 | P2 | 10 | Dashboard | No Help / connect Kilo Code | Connect block + Help command |
| F37 | P2 | 4 | Logs filter | `all` vs All levels | Closed label matches options |
| F38 | P2 | 4 | Nav | Buttons, not links | URL per view |
| F39 | P2 | 5 | Session fields | Token/cookie in plain text | Secret field + reveal |
| F40 | P2 | 5 | Sign-in | Error remains after retype | Clear error on change |
| F41 | P2 | 6 | Sidebar URL | No Copy | Copy on sidebar card |
| F42 | P2 | 6 | Command empty | Dead end | Suggest nearby commands |
| F43 | P2 | 8 | Usage raw | Debug JSON | Keep secondary |
| F44 | P3 | 8 | `.shop-icon` | Gradient square with no meaning | Remove or WRouter mark |
| F45 | P2 | 8 | Test reply | No Reply heading | Label + model + latency |
| F46 | P2 | 7 | Test reply | No Copy | Copy reply |
| F47 | P2 | 1 | Test latency | Toast only | Latency in the pane |
| F48 | P2 | 4 | Overlays | Command menu vs Dialog | One dialog primitive |
| F49 | P2 | 6 | Command menu | Active row visual only | Listbox / activedescendant |
| F50 | P1 | 4 | Buttons/inputs | 28–32px | 44px touch, 36px desktop |
| F51 | P1 | 1 | Page header | Accessible name mashed | Separate crumb, h1, description |
| F52 | P2 | 1 | Test stream | Not announced | aria-live polite |
| F53 | P2 | 1 | Logs auto-refresh | List changes silently | “N new lines” status |
| F54 | P2 | 4 | Toaster | Named “Notifications alt+T” | Notifications |
| F55 | P2 | 3 | Phone Logs | Two scroll contexts | One scroll owner |
| F56 | P2 | 8 | Phone crumbs | Wrap to three lines | Shorter crumb |
| F57 | P2 | 8 | Phone log lines | Paths fragment | One line or clean stack |
| F58 | P2 | 2 | Log timestamps | UTC ISO | Local time |
| F59 | P2 | 6 | Overview models | Route badge without health | Mark routes that cannot serve |
| F60 | P2 | 5 | ChatBot cards | Only Open button works | Whole card clickable |
| F61 | P2 | 1 | Sidebar status | Check vs Invalid | One session vocabulary |
| F62 | P3 | 4 | Copy button | Label stays Copy | Copied for 1.6s |
| F63 | P2 | 10 | Openference help | Assumes DevTools fluency | One line on why the token is needed |
| F64 | P2 | 9 | Test failure | Alert remains after model change | Clear when model/prompt changes |
| F65 | P2 | 4 | Phone KPIs | Direct API orphaned on row 2 | 1-col stack or 3-up |
| F66 | P3 | 8 | Sign-in | Barcode on a one-field form | Same as F28 |
| F67 | P2 | 7 | Direct API | No bulk actions | Defer until the list grows |
| F68 | P2 | 1 | Phone Logs tab | No error count | Same as F22 |
| F69 | P2 | 6 | Provider key preview | No “key saved” status | Show saved; do not copy preview |
| F70 | P3 | 2 | sessionStorage | Key `kwb_token` | Rename to WRouter |
| F71 | P2 | 5 | Overview | Key rotation is the primary action | Demote to secondary |
| F72 | P2 | 10 | ChatBot Invalid | Only Open | “Repair session” |
| F73 | P2 | 4 | Sign-in | No skip link | Add, or leave; form is already first |
| F74 | P2 | 1 | Logs badge | Lag after new tests | Same as F2 |
| F75 | P2 | 8 | Buttons | Sign-in wide, in-app compact | Keep sign-in large; unify in-app |
