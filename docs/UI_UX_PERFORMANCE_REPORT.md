# Frontend performance review — 2026-12-09

## Comparable measurements

The browser checker counts the uncompressed local `.next` CSS and framework script files linked by each route. It does not count compressed transfer bytes, dynamically requested chunks, costs or field performance. The values below are anonymous page-load references before and after the CSS/layout changes; they are not totals across the whole site.

| Route | CSS bytes before → after | JS bytes before → after |
| --- | ---: | ---: |
| Homepage | 37,480 → 47,358 | 600,316 → 600,344 |
| Services | 37,480 → 47,358 | 600,659 → 600,560 |
| Pricing | 37,480 → 47,358 | 603,887 → 603,778 |
| Resellers | 37,480 → 47,358 | 600,758 → 600,659 |
| API docs, blog index and Instagram (each) | 37,480 → 47,358 | 600,316 → 600,344 |

These asset numbers come from matching no-credential builds; auth routes are excluded because the original browser run did not have Firebase web configuration, so its auth screens fell back to the error view. The shared stylesheet adds 9,878 uncompressed bytes. The observed public JS change ranges from −109 to +28 bytes. Before the change, the API docs had +587 px of document overflow at 320 px and +161 px at 768 px. The redesign confines necessary overflow to its table/code containers.

## Preserved architecture and follow-up

- The production builds reported the same route rendering modes and 89 static-generation entries. The design uses the existing system typeface and brand assets; no new font request, third-party runtime dependency, route prefetch policy, background job, polling, database reader or private caching was introduced. The order picker still uses the existing request/debounce path; the pricing and catalogue data layers were not edited.
- No comparative Lighthouse trace or production LCP, INP, CLS, hosting CPU, or Firebase billing figures were captured. Do not infer an improvement or claim the targets were met. A representative test environment with isolation and seeded data is needed for fair cold/warm traces and network comparisons, especially on catalogue and authenticated routes. Run mobile and desktop lab traces, then inspect field LCP, INP and CLS through already-approved telemetry after a separately approved release.
