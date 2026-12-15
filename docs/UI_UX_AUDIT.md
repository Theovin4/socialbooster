# Social Booster UI/UX baseline — 2026-12-09

Baseline `b736169` on isolated branch `design/quiet-luxury-ui-20261209`. The original worktree contains unpublished and uncommitted catalogue work and was left intact. The local `origin/main` ref was `0011e48`; this is not a claim about the live deployment. No production secrets or data are used.

## Architecture and inventory

- Next.js 16.4.3 App Router, React 19, TypeScript, Tailwind 4 and global CSS, plus finance, typography and support-widget styles. The application mixes static content, generated guide/service details and request-rendered catalogue and portal routes. Lucide renders operational icons. Brand anchors are navy, cyan `#44d7ff` and violet `#7c70ff`, with the existing SVG mark. Dark is the only appearance mode found. The system font avoids a web-font request.
- 52 page sources cover editorial/platform/help, four auth pages, customer wallet/orders/refills/support/referrals/API/preferences, and admin finance/transactions/wallets/providers/catalogue/SEO/acquisition/operations/support/marketing. Portal catch-alls deliberately 404. Marketing has nine nested sections; detail routes depend on valid identifiers. The baseline generates 45 guide entries and has 31 route handlers. See the separate route coverage matrix.
- Shared components: SiteHeader, SiteFooter, Logo/Mark, AppShell, AuthForm, VerifyEmailClient, VerificationNotice, NewOrderForm, FundWallet, CryptoFunding, PricingEstimator, PaymentDiagnostic, ApiKeyForm, Toast, SupportAssistant, PlatformHubPage, ConsentManager, AnalyticsEvent, ResellerInterestLink and AdSenseAutoAds. Shared CSS styles actions, fields, surfaces, status pills, tables, notices and custom dialogs. Charts use CSS/markup and text figures.
- Roles found: anonymous visitor, authenticated customer, server-verified administrator. Reseller and API features use the customer shell. Finance, support and marketing are modules, not separate role shells.

## Confirmed gaps before changes

1. The public header hides primary navigation and sign-in on mobile with no replacement. The footer is a flat band of links.
2. The portal drawer is marked as modal but does not contain or restore focus or handle Escape. Active navigation is communicated with color alone for assistive technologies, and role-specific destinations are all in flat lists.
3. Inline overrides and heavy gradient/shadow treatments weaken visual hierarchy. The four auth pages duplicate layout markup. The oversized centered homepage headline and tightly arranged search compete for attention at narrow widths.
4. Focus styles are inconsistent near sticky navigation and overflow regions. Tables, statuses, labels, dialogs and charts still require route-specific review; global styling is not proof of conformance.
5. Preserve rendering modes, API and cache contracts, consent, RBAC, payments, wallet, catalogue, providers and pricing. No isolated customer/admin accounts or fixtures were available at baseline.

## Baseline execution

- ESLint and TypeScript passed. 301 tests in 49 files passed after approval for the Windows native test helper. Turbopack production build passed and generated 89 static entries after replacing a dependency junction with an independent dependency copy. The first attempt emitted a Next.js dependency security-upgrade recommendation; no dependency was upgraded in this UI-only task.
- Compare the same local routes before and after. Anonymous guard redirects are not evidence of signed-in role workflows. Keep screenshots and synthetic measurements separate from production telemetry.
- The baseline browser run found document overflow on API docs at narrow widths. It did not have Firebase web configuration; the baseline auth screenshots show the fallback state, not a verified working form.
