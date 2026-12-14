# Levercast audit remediation plan

Draft for review · 14 December 2026 · [Product brief](product.md) · [Architecture](architecture.md)

**Start with draft safety.** Ship the autosave fix independently while the publishing and pricing decisions are reviewed. Keep the existing Next.js, Clerk, Neon, Upstash and R2 boundaries. Treat each numbered item as a reviewable change with its own tests.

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
| What prompt size can authors use? | Start with the current 3,000-character generation limit for new prompts unless a larger budget is approved. Preserve longer saved prompts and offer editing or copying without silent truncation. | 2.1 |
| When should uploaded media be removed? | Confirm retention, ownership, treatment of shared references and retry responsibility. Approve any persistent cleanup mechanism and destructive rollout separately. | 3.2 deletion |

## Phase 1 — Protect drafts and publishing

### 1.1 Establish repeatable checks

- [ ] Add a test command and a CI check. Use the smallest setup that can exercise React state, route handlers and concurrent writes against disposable Postgres. Mock Clerk, social providers, AI, Redis and R2 at their existing boundaries.
- [ ] Seed two owners, a shared template, a published legacy post and a Free account with one generation left. Block real outbound publishing in tests.
- **Pass when** a clean checkout runs the checks without production credentials. Cross-account reads and writes fail, shared templates resist edits and invalid webhook signatures cause no writes.

### 1.2 Prevent stale saves from replacing edits · after 1.1

- [ ] In `EditPostClient.tsx`, track the submitted snapshot separately from the live draft. Apply acknowledgments only to the matching post and revision. Queue newer edits during a save and retain the latest selected image.
- [ ] Coordinate first-save navigation, manual save, autosave and publish. Keep unsaved work visible on failure and provide a deliberate retry.
- **Pass when** a delayed first save followed by typing, AI edits and image replacement creates one post. Reload after the next save restores the latest values. A stale response after navigation cannot change another post. A failed save never reports success or triggers publishing.

### 1.3 Protect publication history and validate the actual send · after 1.1–1.2

- [ ] Audit existing status callers. Restrict create and PATCH to author-editable fields in `lib/validations/post.ts` and the post routes. Preserve server-owned delivery metadata when merging edits. Stop the editor from resetting a published post to draft during routine saves.
- [ ] Show the final text, fallback text, destinations and text-only image warning before sending. Validate all selected texts and account readiness before the first provider call. Reuse platform limits across editor, schema and adapters.
- **Pass when** direct draft writes cannot fabricate publication or erase legacy receipts. Empty or oversized selected text causes zero sends. An oversized unselected X draft does not block LinkedIn. Canceling confirmation makes no external call.

### 1.4 Record delivery per destination · after 1.3 and approval

- [ ] Propose an additive Drizzle migration for durable attempts keyed by owner, post, publication request and destination. Bind retries to the original content and connected account. Keep old records readable and label missing historical evidence as unknown.
- [ ] In the publish route, atomically claim each destination before sending and persist its result immediately. Distinguish confirmed delivery, definite failure, in progress and uncertain delivery. Do not hold a database transaction across a provider call.
- [ ] Treat timeouts, interrupted requests and lost database acknowledgments as potentially sent. Never automatically replay an ambiguous send. Local deduplication alone cannot guarantee exactly-once delivery at a remote provider.
- **Pass when** concurrent identical submissions make one provider call per destination. LinkedIn success survives X failure. Retrying a definite failure skips confirmed destinations. Simulated crashes after a send leave a reviewable state. Changed content or account cannot reuse the same request silently.

### 1.5 Show truthful results and safe retries · after 1.4

- [ ] Return a typed response containing the post and per-destination outcomes. Avoid losing sibling fields through `fetchJson`. Update the editor, post mapper and history to show mixed outcomes after reload.
- [ ] Offer retry for definite failures, reconnection for expired access and a verification step for unknown outcomes. Keep old clients compatible during rollout or prevent them from reporting false success.
- **Pass when** both success, both failure, either partial failure, expired authorization and lost responses produce accurate messages. Confirmed posts are never resent by Retry. An intentional repost requires a separate action.

## Phase 2 — Align usage, pricing and templates

### 2.1 Make templates reusable · after 1.1 and prompt decision

- [ ] Share the approved prompt constraint across AI output, template CRUD, post generation and editor feedback. Check existing long templates before tightening writes.
- **Pass when** the maximum accepted new prompt round-trips through generation, save, selection and use. Test 3,000, 3,001, 3,500 and legacy 50,000-character values. Above-limit content remains recoverable and receives actionable feedback before a paid call.

### 2.2 Establish one entitlement policy · after 1.1 and offer decision

- [ ] Document the approved Free, trial, Pro, past-due and downgrade behavior in the product brief. Centralize server decisions in `lib/billing`. Derive landing and billing copy from the same public plan definitions. Keep credentials and authorization server-side.
- [ ] Enforce approved limits on template creation, generation and publishing, including direct API calls. Handle duplicate, stale and early Clerk events without losing upgrades or restoring expired access. Define how conflicting session and stored plan data converge.
- **Pass when** advertised benefits, checkout, counters and route behavior agree for each tier. Existing work remains readable under the agreed downgrade policy. Replay webhook fixtures in different orders and verify the resulting access.

### 2.3 Enforce the last AI allowance atomically · after 2.2

- [ ] Replace separate count and insert operations with a database-backed reservation shared by both AI routes. Review schema changes first. Validate before reserving, settle successful generations once and recover failed or abandoned reservations under a bounded policy. Preserve existing monthly usage and Upstash limits.
- **Pass when** two simultaneous requests for one remaining shared credit admit only one generation. Check both AI routes, provider failure, retries, UTC rollover, Pro access and missing production rate-limit configuration. Counters never drift below zero or double-charge.

## Phase 3 — Keep work reachable and manage media

### 3.1 Expose pagination · after 1.1

- [ ] Use existing list metadata in Posts, Templates and the editor picker. Apply status filters before pagination, use stable ordering with an ID tie-breaker and preserve selection across pages.
- **Pass when** fixtures exceeding 100 records expose every authorized item, including tied timestamps and older filtered posts. Check empty results, deletion on the last page and read-only system templates.

### 3.2 Close the image lifecycle · after 1.1 and retention approval

- [ ] Validate persisted images against the configured R2 base and owner key. Inventory older URLs and shared references before enforcing changes. Account for abandoned uploads, replacements and post deletion.
- [ ] Capture cleanup information before the Clerk deletion cascade loses the user mapping. Make retries safe after partial R2 failures and duplicate webhooks. Start with a read-only report and test deletion only in an isolated bucket.
- **Pass when** unrelated keys and still-referenced objects survive, eligible files are removed under the approved policy and failed cleanup remains recoverable after the user row is gone. Confirm that local deletion never removes a social post.

## Phase 4 — Simplify and operate safely

### 4.1 Add diagnostics alongside each affected flow · starts with 1.1

- [ ] Record request correlation, operation, provider, duration and outcome using sanitized fields. Track save failures, partial or uncertain sends, quota denials, billing sync failures and outstanding cleanup. Review raw SDK error logging.
- **Pass when** simulated failures are traceable without tokens, signed URLs, prompts, post text or raw provider payloads. Compare counts against a pre-release baseline before widening rollout.

### 4.2 Reduce maintenance overhead · after behavior is covered

- [ ] Extract cohesive save and publish logic from the editor. Consolidate only repeated validation and error handling with identical semantics. Preserve response metadata where needed.
- [ ] Remove the three audited unused declarations in `lib/api/fetch-json.ts` and `lib/billing/clerk-billing-webhook.ts`. Review historical `context/` notes for unique decisions before proposing archival. Update the two canonical docs as approved behavior ships.
- **Pass when** the same regression suite passes before and after refactoring, lint is clean and current documentation points to the implemented rules.

## Phase 5 — Validate the complete author journey

- [ ] Run an isolated browser walkthrough from sign-in through drafting, template reuse, preview, partial publication, retry and history. Repeat with a Free account near its limit and a Pro account. Use provider doubles.
- [ ] Check keyboard access, focus, announced errors, destination labels and image disclosures in both themes and on narrow screens.
- **Exit when** reload preserves edits and delivery evidence, the UI never overstates success, limits match the approved offer, and older work remains reachable. Record unresolved product enhancements separately.

## Release and rollback checklist

Apply to each independently shipped change. Phases 2 and 3 can proceed alongside publication work once their listed dependencies are met.

1. Reproduce the failure in isolation. Add a regression test with the fix. Run lint, TypeScript, the new test command and a production build with isolated configuration.
2. Review migration SQL and data impact. Rehearse on disposable data, confirm recovery arrangements and deploy additive schema changes before dependent code. Verify old and new readers during the transition.
3. Start with an internal account or limited rollout. Compare saved revisions, provider call counts, usage counters and cleanup candidates with expected results. Keep irreversible cleanup disabled until explicitly approved.
4. Stop expansion on lost edits, duplicate sends, incorrect access, quota drift or unexpected deletion candidates. Pause affected writes if an older release would bypass safeguards. Retain receipts, reservations and cleanup records for reconciliation. Never replay uncertain sends as part of rollback.
5. Record checks, release owner, rollout result and remaining risks in the change review. Close each item only after its pass conditions are verified.
