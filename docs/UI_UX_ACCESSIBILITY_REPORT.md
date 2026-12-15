# Accessibility review — 2026-12-09

## Changes

- Public and portal navigation have skip links and visible focus. The public disclosure reports expanded state, supports Escape and restores focus to the trigger. The customer/admin mobile navigation and the service picker use native modal dialogs. Those two authenticated dialogs still need keyboard testing in a signed-in browser.
- Account forms have a visible Password label, separate show/hide button with an accessible name, and Caps Lock feedback. Error recovery distinguishes a temporary issue from a missing page and warns against repeating a potentially successful payment or order.
- API examples and selected catalogue, order and finance table regions are keyboard-focusable horizontal scroll areas with accessible names. The surrounding page can reflow without shrinking the table text. Potentially consequential statuses retain text; overview values and metric definitions are visible independently of the charts.
- Shared styling includes focus indicators, reduced-motion handling, lighter button borders for non-primary controls, and narrow-screen spacing. Existing consent, admin access, security notices and dark-only appearance remain supported as before.

## Verification boundaries

- Local Chromium (Microsoft Edge) at nine CSS widths, 320–1920 px. This is responsive/reflow evidence, not a 200% browser-zoom or physical touch-device test.
- The final browser sweep found no document overflow in 81 viewport renders and no automated axe violations in nine representative states at 390 px using rules tagged WCAG 2.x A/AA. Earlier sweeps identified a missing keyboard target in API docs and low contrast on the account-form divider; both were corrected and retested. Automated findings are not a WCAG conformance claim.
- Solid-token contrast checks: normal text on the page 17.11:1; supporting text on panels 8.85:1; placeholder text on a field 7.39:1; primary button text 11.09:1; control border against a field 3.50:1. The account-form divider moved from 4.37:1 to 8.85:1 against the panel token. These are specific opaque pairs, not measurements of every component or state.
- The final script verified the public keyboard skip link, mobile menu open/Escape/focus return, catalogue search, local sign-in password visibility and sign-in/registration form rendering. It opts for essential storage only before the navigation interactions. It does not authenticate a user or submit a write form.
- Before signing off: keyboard-only and a screen reader in the signed-in order picker and drawer, form errors and toasts, admin/finance tables with data, consent first-load focus behavior, 200% zoom and text-only zoom, physical touch targets, contrast in remaining states, Safari and Firefox. Also check the consent dialog on small screens: its existing fixed panel temporarily overlays page content and remains outside this redesign's consent-logic scope.
