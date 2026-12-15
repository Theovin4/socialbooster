# UI rollback and release gates

The redesign is a local working diff on `design/quiet-luxury-ui-20261209` based on `b736169`. No changes were pushed, merged, deployed, or made to production data. The previous worktree is separate and must not be reset, cleaned, switched, or otherwise used to discard work.

1. To stop reviewing now, leave the review branch and its local diff intact. Before any cleanup, have the owner preserve or explicitly commit the reviewed changes on the isolated branch. Continue project work from the original checkout without copying the redesign there.
2. If a later approved release contains a UI regression, revert only the eventual redesign commit(s) on the release branch, or select the previously verified production deployment after identifying its exact revision. Avoid force pushes and broad restores. This document is not authorization to deploy or roll back.
3. Verify the rollback build, anonymous guard redirects, no-index/auth behavior, catalogue navigation and error pages. In staging, recheck customer/admin sign-in and the existing payment, wallet, provider, refund, order and email safeguards with synthetic data. No migration or data rollback was introduced or is expected.
4. Before release: approve isolated authenticated two-role browser QA, verify populated catalogue and operational states, do manual screen-reader testing, and compare performance on a real preview environment without real financial activity. Confirm the baseline dependency advisory status separately.
