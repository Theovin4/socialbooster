# Regression review — 2026-12-09

## Local checks

| Check | Baseline | Redesign |
| --- | --- | --- |
| ESLint | Pass | Pass |
| TypeScript | Pass | Pass |
| Vitest | 301 tests / 49 files pass | 305 tests / 50 files pass |
| Production build | Pass, 89 static-generation entries | Pass, 89 static-generation entries |
| Public routes and anonymous guards | 68 public 200s and 32 protected route probes in the original browser sweep | 73 public 200s, 41 protected probes redirecting to sign-in, and 3 synthetic 404s |
| Chromium viewport/browser checks | 81 viewport measurements; API docs overflow recorded | Pass: 81 measurements without document overflow, nine axe scans without violations, and no uncaught page errors |
| Public and auth interactions | No public mobile menu; auth fixture absent | Pass: focus/skip, mobile menu Escape, catalogue GET search, both auth forms render, sign-in password toggle |

Vitest includes the existing pricing/margin, catalogue, mocked wallet/payment, provider, refill/order and reconciliation tests. Four added render tests cover presentation contracts; an existing catalogue check now recognizes the native order picker dialog. Expected warning lines in mocked payment-notification and invalid provider-row scenarios did not fail tests. `scripts/check-ui-local.cjs` blocks external requests and browser writes; its `after` mode asserts expected routes, responsive overflow, axe findings and interactions. All work and reports are from the isolated review branch; no production environment was tested or changed.

The first auth browser run exercised the error boundary because Firebase web configuration was absent. The follow-up fixture build uses a synthetic Firebase API key, `demo-` project, and app ID supplied only to the local build/start processes. No authentication or external requests are allowed in the browser harness. Auth screenshots from the first baseline run are not reliable comparison material.

## Dependency audit — release gate

`npm audit --omit=dev` reported 10 affected package entries: eight moderate and two critical. The critical results are transitive (`cross-spawn` and `websocket-driver`); Next.js is a direct moderate finding. Next also emitted its security upgrade recommendation during the build; the retry compiled and generated all entries. The lockfile was unchanged by the redesign. Confirm provenance, affected production paths, and fixes in a separate security changeset, then rerun the complete checks. These results do not by themselves show production exploitation or reachability.

## Before acceptance

1. Use isolated, seeded Firebase data and separate customer/admin test accounts. Do not reuse production browser sessions, live provider credentials or payment credentials.
2. Confirm sign-up, sign-in, reset/verification, role separation and sign-out. With a populated catalogue, confirm search, filters, pagination and exact descriptions/titles/prices. Exercise the order picker with keyboard and touch, including Escape, restored focus, validation, and service selection without submitting a live order.
3. Use existing mocks or explicitly approved test-mode integrations for the order, refill, refund, wallet, payment reconciliation, notifications and support flows. Compare displayed metrics and exported values against fixtures. Review admin provider recovery, permissions, catalogue controls, acquisitions and marketing for equivalent actions and safeguards; do not send real mail or mutate customer data.
4. Review populated status/empty/error states and visuals across devices and browsers. Validate keyboard/screen reader/zoom and lab/field performance separately. Review and remediate applicable dependency audit findings before approving a release.
