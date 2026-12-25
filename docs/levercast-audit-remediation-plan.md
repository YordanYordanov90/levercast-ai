# Levercast audit remediation plan

Implementation review · 15 December 2026 · [Product brief](product.md) · [Architecture](architecture.md)

**Next: 2.3** (atomic AI allowance reservation). Phase 2.2 entitlement policy is documented in `docs/product.md` and centralized in `lib/billing`; atomic usage settling is still open.

## Execution order

Follow the unchecked steps within each section from top to bottom. Checked items describe the narrower behavior already demonstrated. Keep the existing Next.js, Clerk, Neon, Upstash and R2 boundaries.

1. **Protect in-progress edits.** Use the 1.1 test setup for 1.2 and 1.3. Fix the editor and server write races before expanding publishing.
2. **Make retries safe.** Complete 1.4 and 1.5 after the delivery decision. While awaiting approval, proceed with the independent template and pagination fixes in 2.1 and 3.1.
3. **Align paid access and usage.** Settle the offer in 2.2 before implementing 2.3. Start the read-only media review in 3.2 independently.
4. **Finish operational checks.** Add 4.1 diagnostics with each affected change. Complete 3.2 after retention approval, then simplify tested code in 4.2.
5. **Verify the full journey.** Run Phase 5 and record release evidence. No approval to deploy, migrate production data or delete media is implied.

## Outcomes

- As an author, I want to keep typing during autosave so I never lose a newer edit.
- As a publisher, I want to know what reached each account so I can retry only what failed.
- As a subscriber, I want usage and access to match the offer I accepted so I can predict what I can do.
- As a returning user, I want to find and reuse older work and understand what happens to my images when I delete my account.

This work covers the repository audit. Live settings and incident frequency remain unverified. New networks, scheduling, direct media delivery and a framework rewrite are outside scope.

## Decisions before rollout

| Decision | Recommended approach | Blocks |
| --- | --- | --- |
| What counts as a repeat publication? | Retry within the same publication attempt. Require an explicit new publish action for an intentional repost. Show uncertain outcomes for review before resending. Approve the durable delivery record and status semantics before migration. | 1.4–1.5 |
| What does Free include? | Verify the actual Clerk offer, trial terms and existing customer commitments. Preserve current access while deciding whether to change copy or enforcement. Specify how templates count, which actions require Pro and what happens on downgrade. | 2.2 and final quota policy |
| Should the prompt cap change? | Keep the implemented 3,000-character cap for new prompts. Preserve longer saved prompts unchanged during metadata edits. | Only a future cap change |
| When should uploaded media be removed? | Confirm retention, ownership, treatment of shared references and retry responsibility. Approve any persistent cleanup mechanism and destructive rollout separately. | 3.2 deletion |

## Phase 1 — Protect drafts and publishing

### 1.1 Establish repeatable checks

- [x] Add Vitest, React editor tests, disposable PGlite fixtures and a GitHub Actions workflow for tests, lint and TypeScript.
- [x] Seed two owners, a shared template, a legacy published post and a Free account with one generation left. Mock social sends in the route tests.
- [x] Verify the workflow on a clean checkout with `npm ci`. Add a default guard against unexpected network calls and mock AI before exercising generation. Record the CI result.
- **CI (local clean install, 15 Dec 2026):** Node 22 · `npm ci` → `npm test` (35 passed) → `npm run lint` → `npx tsc --noEmit` · no production credentials · global fetch guard in `tests/setup/network-guard.ts` · mocked `generateObject` in `tests/ai-generation.test.ts`.
- **Pass when** a clean checkout runs the checks without production credentials. Cross-account reads and writes fail, shared templates resist edits and invalid webhook signatures cause no writes.

### 1.2 Prevent edit loss during save and publish · use the existing 1.1 setup

- [x] Protect newer typing during a delayed first draft save, ignore stale save responses after navigation and stop publication when saving fails.
- [x] Add a permanent case in `tests/editor-save.test.tsx`. Confirm “Hello”, hold the publish response, type “ newer edits”, then resolve success. Assert the live value remains “Hello newer edits”. The review reproduced a reset to “Hello”.
- [x] In `EditPostClient.tsx`, track publishing independently of draft saving. Lock confirmation synchronously through save and provider completion. Release the lock on every exit. Keep typing available and test double confirmation with a held response.
- [x] Bind confirmation to the post, navigation epoch, revision, selected accounts and exact reviewed text. If the draft changes before dispatch, stop and request a fresh review. Never combine newer draft fields with older confirmed platform text.
- [x] After dispatch, apply delivery feedback only to the matching post. Preserve newer text, AI edits and image changes. Queue the latest dirty revision for saving. Ignore stale AI responses after edits or navigation.
- [x] Test delayed success, partial failure, network error, navigation and image replacement. Wait for the follow-up PATCH, remount from persisted data and verify the latest fields, one created post and one publish request.
- **Pass when** a delayed first save followed by typing, AI edits and image replacement creates one post. Reload after the next save restores the latest values. A stale response after navigation cannot change another post. A failed save never reports success or triggers publishing.

### 1.3 Protect publication history and validate the actual send · after 1.1–1.2

- [x] Exclude author-supplied publication status and preserve existing receipts during sequential draft edits.
- [x] Show resolved text, destinations and image omission before confirmation. Validate selected text and check account readiness before sending.
- [x] In `tests/api-guards.test.ts`, interleave PATCH and publish in both orders. Pause PATCH after its read, then publish. Separately hold a provider response while saving newer text.
- [x] Change `app/api/posts/[id]/route.ts` to preserve receipts from the current database row at write time. In the publish handler, avoid copying stale draft fields over newer edits. Keep owner checks on each write.
- [x] Verify both races leave the newest draft and confirmed receipt intact. Simulate an expired second account during preflight and assert zero social sends.
- **Pass when** direct draft writes cannot fabricate publication or erase legacy receipts. Empty or oversized selected text causes zero sends. An oversized unselected X draft does not block LinkedIn. Canceling confirmation makes no external call.

### 1.4 Record delivery per destination · after 1.3 and approval

- [x] Agree on the meaning of partial delivery and intentional reposts. Specify how legacy posts without destination evidence appear in history.
- [x] Propose an additive Drizzle migration for durable attempts keyed by owner, post, publication request and destination. Bind retries to the original content and connected account. Keep old records readable and label missing historical evidence as unknown.
- [x] Generate one request ID per confirmed publication. Reuse it across retries and reject changed content or account bindings under that ID.
- [x] In the publish route, atomically claim each destination before sending and persist its result immediately. Distinguish confirmed delivery, definite failure, in progress and uncertain delivery. Do not hold a database transaction across a provider call.
- [x] Treat timeouts, interrupted requests and lost database acknowledgments as potentially sent. Never automatically replay an ambiguous send. Local deduplication alone cannot guarantee exactly-once delivery at a remote provider.
- **Pass when** concurrent identical submissions make one provider call per destination. LinkedIn success survives X failure. Retrying a definite failure skips confirmed destinations. Simulated crashes after a send leave a reviewable state. Changed content or account cannot reuse the same request silently.

### 1.5 Show truthful results and safe retries · after 1.4

- [x] Read immediate per-platform results in the editor and identify failed destinations on a mixed response.
- [x] Define a shared validated response for the publish route and client. Preserve outcome metadata, including when every destination fails. Remove any claim that retries are safe until deduplication is enforced.
- [x] Load durable outcomes through the post mapper into the editor and history. Show confirmed, failed, in-progress, and uncertain destinations separately after reload.
- [x] Offer retry only for definite failures. Require reconnection for expired access, verification for uncertain outcomes and a new confirmation for intentional reposts.
- [x] Test a retry after reload and a repeated request from an older client. Assert provider call counts and prevent unsupported clients from reporting blanket success.
- **Pass when** both success, both failure, either partial failure, expired authorization and lost responses produce accurate messages. Confirmed posts are never resent by Retry. An intentional repost requires a separate action.

## Phase 2 — Align usage, pricing and templates

### 2.1 Make templates reusable · independent of billing

- [x] Share the 3,000-character cap across new prompt writes and AI contracts. Verify the API can read and rename a long legacy template when the prompt is omitted.
- [x] Add a UI test for renaming a 50,000-character template in `TemplatesView.tsx`. The current form always submits the prompt, unlike the passing API test.
- [x] Send only changed fields on PATCH. Compare the original prompt before trimming. Keep unchanged legacy text byte-for-byte, including whitespace.
- [x] Show the shared limit before saving a changed prompt or using an oversized template in the editor. Offer copying or shortening without mutating the original. Assert no AI request occurs for invalid input.
- **Pass when** the maximum accepted new prompt round-trips through generation, save, selection and use. Test 3,000, 3,001, 3,500 and legacy 50,000-character values. Above-limit content remains recoverable and receives actionable feedback before a paid call.

### 2.2 Establish one entitlement policy · after 1.1 and offer decision

- [x] Compare Clerk checkout, pricing and billing copy with route behavior. Obtain a decision on template counts, shared AI usage, direct publishing, trials, past-due accounts and downgrade access. Document the approved matrix in the product brief.
- [x] Centralize public plan descriptions and server-side decisions in `lib/billing`. Use the same policy for landing and billing views. Keep authorization server-side.
- [x] Apply the approved policy at template creation, both AI endpoints and publishing. Exercise direct requests for each tier and verify retained access to existing work.
- [x] Define how conflicting session and stored plan data converge. Handle verified events arriving before user creation, duplicate events and stale updates. Replay fixtures in different orders and check the final entitlement.
- **Pass when** advertised benefits, checkout, counters and route behavior agree for each tier. Existing work remains readable under the agreed downgrade policy. Replay webhook fixtures in different orders and verify the resulting access.

### 2.3 Enforce the last AI allowance atomically · after 2.2

- [ ] Add a failing test that races post and template generation for one remaining Free credit. Count actual calls to the mocked model.
- [ ] Review the proposed database change and existing usage totals. Define reservation identity, UTC month boundaries, expiry and recovery after interruption.
- [ ] In both AI routes, retain authentication and Upstash checks, validate input, then reserve capacity atomically before generation. Keep the model call outside a database transaction.
- [ ] Settle a successful reservation once. Release definite failures and reconcile interrupted attempts without duplicate charges. Test concurrent retries, month rollover, Pro and missing rate-limit configuration.
- **Pass when** two simultaneous requests for one remaining shared credit admit only one generation. Check both AI routes, provider failure, retries, UTC rollover, Pro access and missing production rate-limit configuration. Counters never drift below zero or double-charge.

## Phase 3 — Keep work reachable and manage media

### 3.1 Expose pagination · after 1.1

- [x] Add stable ordering, server-side post filters, list metadata and controls for posts, templates and the editor picker.
- [ ] Reproduce deletion on page two of a filtered list. Simulate refreshed first-page props and a late response from an earlier filter request.
- [ ] In `PostsView.tsx` and `TemplatesView.tsx`, preserve the active query across refreshes. Ignore stale responses. Reload the current page after deletion, moving back only if it becomes empty.
- [ ] Verify the visible rows match the active filter, totals and navigation. Select a template beyond page one and confirm loading additional pages keeps the selection and sends the intended prompt.
- **Pass when** fixtures exceeding 100 records expose every authorized item, including tied timestamps and older filtered posts. Check empty results, deletion on the last page and read-only system templates.

### 3.2 Close the image lifecycle · inventory first, approval before deletion

- [ ] Produce a read-only inventory of legacy URLs, missing owner mappings, shared references and abandoned uploads. Report counts and review ambiguous records without deleting objects.
- [ ] Agree on retention and retry ownership. Test configured R2 base and user-key validation on new writes. Preserve existing readable references during rollout.
- [ ] Review the proposed cleanup mechanism before implementation. Preserve cleanup work before the Clerk deletion cascade removes the user mapping. Cover replacement, post deletion and account deletion.
- [ ] Recheck ownership and remaining references before removal. Simulate duplicate webhooks and partial R2 failures in an isolated bucket. Verify retries survive user deletion. Keep production deletion disabled pending explicit approval.
- **Pass when** unrelated keys and still-referenced objects survive, eligible files are removed under the approved policy and failed cleanup remains recoverable after the user row is gone. Confirm that local deletion never removes a social post.

## Phase 4 — Simplify and operate safely

### 4.1 Add diagnostics alongside each affected flow · starts with 1.1

- [x] Add structured operation logging for selected save failures, provider errors, quota denials and R2 deletion failures.
- [ ] Add missing billing sync, mixed and uncertain delivery, and pending cleanup diagnostics. Record operation, provider, duration, outcome and a safe correlation ID.
- [ ] Review raw SDK errors and externally supplied request IDs. Capture logs in failure tests and verify sensitive fixture values never appear. Establish a baseline for rollout comparison.
- **Pass when** simulated failures are traceable without tokens, signed URLs, prompts, post text or raw provider payloads. Compare counts against a pre-release baseline before widening rollout.

### 4.2 Reduce maintenance overhead · after behavior is covered

- [x] Remove the three audited unused declarations and update the product and architecture docs for the initial implementation.
- [ ] After regression coverage passes, separate draft-save and publish coordination from editor rendering. Consolidate only identical validation and error behavior. Preserve response metadata.
- [ ] Reconcile the docs with the final behavior, especially the publish response handling and template rename path. Review `context/` for unique decisions before proposing archival. Run the same suite before and after refactoring.
- **Pass when** the same regression suite passes before and after refactoring, lint is clean and current documentation points to the implemented rules.

## Phase 5 — Validate the complete author journey

- [ ] Prepare isolated Free and Pro fixtures, provider doubles and a clean browser session. Keep live social and storage writes disabled.
- [ ] Run an isolated browser walkthrough from sign-in through drafting, template reuse, preview, partial publication, retry and history. Repeat with a Free account near its limit and a Pro account. Use provider doubles.
- [ ] Check keyboard access, focus, announced errors, destination labels and image disclosures in both themes and on narrow screens.
- [ ] Record the tested revision, environment, outcomes, provider call counts and remaining failures in the change review. Reopen any failed item above before release.
- **Exit when** reload preserves edits and delivery evidence, the UI never overstates success, limits match the approved offer, and older work remains reachable. Record unresolved product enhancements separately.

## Release and rollback checklist

Apply to each independently shipped change. Phases 2 and 3 can proceed alongside publication work once their listed dependencies are met.

1. Reproduce the failure in isolation. Add a regression test with the fix. Run lint, TypeScript, `npm test` and a production build with isolated configuration.
2. Review migration SQL and data impact. Rehearse on disposable data, confirm recovery arrangements and deploy additive schema changes before dependent code. Verify old and new readers during the transition.
3. Start with an internal account or limited rollout. Compare saved revisions, provider call counts, usage counters and cleanup candidates with expected results. Keep irreversible cleanup disabled until explicitly approved.
4. Stop expansion on lost edits, duplicate sends, incorrect access, quota drift or unexpected deletion candidates. Pause affected writes if an older release would bypass safeguards. Retain receipts, reservations and cleanup records for reconciliation. Never replay uncertain sends as part of rollback.
5. Record checks, release owner, rollout result and remaining risks in the change review. Close each item only after its pass conditions are verified.
