# Flutterwave wallet recovery — 2026-12-15

This payment hotfix is isolated from the UI release, dependency patch and catalogue-repair work. It is not a production reconciliation or a batch-credit mechanism.

## Findings

- An incomplete Flutterwave browser return used to show a cancellation and discard the original merchant reference when the transaction ID was missing or invalid. That disabled the authenticated, verify-by-reference recovery path and could encourage a second payment. A customer who closed checkout or missed the return had no wallet action for checking the existing payment.
- The customer recovery path also trusted a `paid` intent without inspecting its posted wallet transaction and ledger. These are confirmed gaps in code, not proof of the cause of the reported debits. A bounded Vercel query against the live deployment returned no matching payment logs in the one-hour window. No specific complained-about payment was provided or inspected.

## Scope and safeguards

- An incomplete return now retains a valid reference and displays an unconfirmed status. Failure to write a diagnostic event cannot prevent the recovery redirect. The wallet provides a signed-in **Check existing payment** action by Social Booster reference (`tx_ref`), without creating a checkout.
- Check ownership before any provider request, use an atomic one-minute cooldown per intent for customer rechecks, then match the successful provider response to the exact reference, amount and currency through the existing atomic finalizer. The expected owner is also checked during finalization. The cooldown does not gate the webhook or existing administrator reconciliation.
- A previously paid intent needs matching posted wallet transaction and ledger evidence before the UI confirms payment; missing or conflicting evidence is not repaired by a balance edit. Provider verification requests are bounded and optional customer metadata does not determine whether a transaction is valid.
- No change to checkout initiation, webhook authentication or event handling, gateway settings, ledger transaction design, Firestore rules, pricing, provider integrations, or production data. No new cron, external integration, migration or payment dependency.

## Current customer complaints

1. Ask the customer not to pay again. Collect only the merchant payment reference (`tx_ref`) or the numeric Flutterwave transaction ID through a private support channel. Do not request card numbers, OTPs, PINs or banking credentials.
2. In **Admin → Transactions → Payment complaint diagnostic**, use that identifier to check existing Firestore evidence. The lookup is read-only and does not call Flutterwave. Compare the result with Flutterwave's merchant dashboard before any corrective action. An administrator may use the separate **Verify and credit** control only for a confirmed successful, matching payment that is genuinely uncredited, under the normal incident procedure. It can change a wallet; do not use it for tests or repeat it for mismatched/incomplete evidence. A posted payment should not be credited again.
3. For conflicting, unmatched, pending, reversed or refunded evidence, escalate instead of manually adjusting the balance or asking the customer to retry the charge. A debit alert on its own is not evidence of a successful, unreversed Flutterwave payment.

The other attachment's Preview/security/UI release authorization is separate. It does not authorize publishing unfinished payment changes with those releases. Recheck the production baseline, the Preview isolation gate, and exact payment artifact approval before rollout.
