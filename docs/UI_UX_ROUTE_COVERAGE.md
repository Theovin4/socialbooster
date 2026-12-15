# Route coverage matrix

The matrix accounts for all 52 `page.tsx` sources, including the concrete marketing paths, 45 generated guide articles and nine email-marketing subsections. A ✓ in a local smoke is not workflow certification. See `UI_UX_REGRESSION_REPORT.md` for the browser run and raw artifacts.

Key: **R9** = nine viewport widths; **AX** = automated accessibility rules at 390px; **S3** = screenshots at 390/768/1440px (auth baseline shows the missing-config fallback, not a valid form comparison); **H** = local HTTP/render only; **G** = signed-out guard only; **U** = signed-in or populated state unverified. Roles: **P** public; **A** admin; **C** customer. Templates with “shared” inherit the design and navigation without claiming each internal control was redesigned.

| Route | Role and purpose / existing behavior | Presentation | Responsive / a11y | Functional / visual | Remaining / status |
| --- | --- | --- | --- | --- | --- |
| `/` | P, product introduction and service search | Split hero, labeled search, navigation, visual rhythm | R9 / AX | H, search link, S3 | Local review |
| `/services` | P, catalogue filtering, results and pagination | Shared chrome, keyboard-scrollable table | R9 / AX | H, search destination, S3 | Filter, pagination and rows need fixture / U |
| `/services/[id]` | P, service description, rate, constraints, order link | Skip link and shared chrome | U | Synthetic missing ID only | Populated ID, description and price display / U |
| `/pricing` | P, tiers and price estimator | Shared controls, surfaces and chrome | R9 / AX | H, S3 | Populated estimator / U |
| `/payments` | P, payment method explanations | Shared chrome / skip link | U | H | Full layout and outbound links / U |
| `/payments/crypto` | P, crypto funding instructions | Shared chrome / skip link | U | H | Full layout; no live transaction / U |
| `/resellers` | P, reseller benefits, API, interest links | Shared chrome and controls | R9 / AX | H, S3 | Event and consent integration not exercised in browser |
| `/api-docs` | P, integration guide and code examples | Reflow, scoped scroll, skip link | R9 / AX | H | No API mutation; code review only for API behavior |
| `/instagram` | P, Instagram services and guide links | Shared platform template | R9 / AX | H | No populated local catalogue |
| `/facebook`, `/youtube`, `/tiktok`, `/telegram` | P, platform-specific service discovery | Shared platform template | U individually | H | Populated options and detailed visual checks / U |
| `/blog` | P, guide index and links | Shared chrome and skip link | R9 / AX | H | Broader visual QA pending |
| `/blog/[slug]` | P, 45 articles, related navigation and content/structured data | Shared chrome and skip link | U individually | H across generated manifest | No per-article visual/link trace |
| `/how-it-works`, `/africa`, `/about` | P, onboarding, supported markets and company information | Shared marketing template | U individually | H | Contextual links / U |
| `/editorial-policy`, `/contact`, `/faq` | P, editorial process, support and answers | Shared marketing template | U individually | H | Contact options depend on configuration / U |
| `/terms`, `/privacy`, `/refund-policy`, `/acceptable-use`, `/cookie-policy` | P, policy reading | Shared marketing template | U individually | H | Manual document reading and zoom / U |
| `/login` | P, sign in and safe return | Shared auth frame, password toggle, account help | R9 / AX | H, toggle, S3 | Firebase sign-in and recovery notices / U |
| `/register` | P, account creation and terms | Shared frame and field labels | R9 / AX | H, S3 | Registration and Google OAuth / U |
| `/forgot-password` | P, reset link | Shared frame and return link | U | H | Outbound email untested |
| `/verify-email` | P, confirm account verification | Shared frame and live pending text | U | H without a code | Successful code processing / U |
| `/dashboard` | C, wallet, activity and shortcuts | Overview hierarchy and shared shell | U | G, shell markup tests | Authenticated role, populated states / U |
| `/dashboard/new-order` | C, search, select, review and place order | Native modal dialog; form contract unchanged | U | G, synthetic rendered markup | Populated search, focus and fee test in authenticated browser / U |
| `/dashboard/orders` | C, status, filtering and order list | Shared shell and table keyboard target | U | G | List, pagination and statuses / U |
| `/dashboard/orders/[id]` | C, order detail, history and eligible actions | Shared shell | U | G, synthetic ID | Valid ID, role and actions / U |
| `/dashboard/wallet` | C, balances and funding methods | Shared shell | U | G | Checkout, payment and balance display / U |
| `/dashboard/transactions` | C, wallet or payment activity | Shared shell | U | G | Populated history and pagination / U |
| `/dashboard/refills` | C, eligible refill activity | Shared shell | U | G | Populated actions / U |
| `/dashboard/mass-order` | C, batch order entry | Shared shell | U | G | Multi-order form and validation / U |
| `/dashboard/notifications` | C, account notices | Shared shell | U | G | Notice states and controls / U |
| `/dashboard/support`, `/dashboard/tickets/[id]` | C, open/read/update support tickets | Shared shell | U | G | Attachments, creation and replies / U |
| `/dashboard/api` | C, manage API access | Shared shell | U | G | Key creation/revocation / U |
| `/dashboard/referrals` | C, attribution and referral activity | Shared shell | U | G | Populated referrals and rewards / U |
| `/dashboard/preferences` | C, email preferences | Shared shell | U | G | Save preference / U |
| `/dashboard/[section]` | C, unknown customer section | Inherited 404 | U | G | Signed-in fallback / U |
| `/admin` | A, overview, growth and operational shortcuts | Hierarchy, visible definitions, proportional bars, labeled email action | U | G, shell markup tests | Authenticated dashboard and email action / U |
| `/admin/services`, `/admin/service-descriptions` | A, catalogue and description management | Shared shell | U | G | Catalogue writes/provider text not exercised / U |
| `/admin/provider` | A, live orders and provider recovery | Shared shell | U | G | Queue and confirmation actions / U |
| `/admin/finance` | A, finance metrics and reconciliation | Shared shell and table keyboard target | U | G; existing mocked tests | Real metrics, exports and values / U |
| `/admin/transactions`, `/admin/wallets`, `/admin/crypto` | A, payment, balance and crypto review | Shared shell | U | G; existing mocked tests | Authenticated financial actions and values / U |
| `/admin/support`, `/admin/support/[id]` | A, support queue and ticket handling | Shared shell | U | G | Filters, attachment and reply workflow / U |
| `/admin/acquisition` | A, attribution and acquisition metrics | Shared shell | U | G; existing unit tests | Populated report and filters / U |
| `/admin/operations`, `/admin/data-quality`, `/admin/seo` | A, operations, data quality and search health | Shared shell | U | G | Populated operational panels / U |
| `/admin/email-marketing` | A, marketing overview and navigation | Shared shell | U | G | Email controls intentionally not exercised / U |
| `/admin/email-marketing/[section]` | A, `campaigns`, `create`, `templates`, `audiences`, `automations`, `analytics`, `suppression`, `preferences`, `settings` | Shared shell | U | G for each named path | No real messages or marketing activated / U |
| `/admin/[section]` | A, unknown admin section; includes `/admin/login` as guarded fallback, not a separate login page | Inherited 404 / existing redirect | U | G | Signed-in fallback / U |
| Any missing path | P/C/A, recovery view | Purpose-built 404 and routes back to site | U | H, 404 across route types recorded in evidence | No full role-specific fault injection |

Non-page surfaces: `/r/[code]` referral redirect, the 31 route handlers (incl. API, metadata and callback endpoints), existing robots and sitemap assets, icon/manifest metadata. No business contract or file in those surfaces was modified. Dynamic URLs cannot be enumerated without IDs; generated public guide URLs are enumerated in browser evidence.
