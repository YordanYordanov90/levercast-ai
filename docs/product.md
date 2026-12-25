# Levercast product brief

Levercast helps entrepreneurs, creators and marketers turn one rough idea into distinct LinkedIn and X posts. The core promise is to keep the original idea, editable versions and publication history together. The author decides what leaves the editor and which accounts receive it.

This brief describes the repository as of 14 December 2026. [Architecture](architecture.md) identifies the implementation behind each behavior. Changes to plan benefits or delivery guarantees require an explicit product decision.

## The author’s workflow

| Step | Current experience |
| --- | --- |
| Start | Sign in, resume one of the two latest drafts on the dashboard, start a new post or reopen recent activity. |
| Draft | Enter a title or rough text. Save explicitly or let the editor autosave after a pause. Typing during a save or publish is kept. If the draft changes before publish is sent, Levercast asks for another review and does not send the unreviewed text. A failed save stays unsaved until you retry and never starts publishing. One image can accompany a draft. |
| Format | Choose a reusable template or write directly. Use template selects formatting instructions and keeps the original idea separate. AI can generate platform versions and suggest new templates. Shared system templates are read-only. Authors manage their own templates. |
| Review | Switch between LinkedIn and X to edit each version independently. Switching views leaves the selected destinations unchanged. Check the Publish to controls. Publishing falls back to the original text when a platform version is blank. |
| Publish | Connect accounts in Settings. Publish asks you to confirm the exact text, destinations, and the text-only image notice. Canceling sends nothing. Reference images appear beside the source draft and stay out of platform previews. Neither social integration attaches them. |
| Return | Filter posts by status, page through older posts and templates, reopen work or delete it from Levercast. Deleting a local post does not remove a social post. Billing shows the effective plan and recorded monthly AI generations for both Free and Pro. |

## What users can rely on

- Generating content and saving drafts are separate from asking Levercast to publish. A model response never authorizes delivery.
- A draft image has a public storage URL. Treat anyone with that URL as able to view it.
- Published is a post-level label. It cannot confirm delivery to every destination. Pending is a stored status with no corresponding scheduling worker in this repository.
- Posts and templates list up to 100 items per page, with previous and next controls when more exist. Status filters apply before paging. A routine draft save does not change a published post back to draft or remove its delivery receipt.

## Plans and entitlements (approved 15 December 2026)

Canonical copy and limits live in [plans.ts](../lib/billing/plans.ts). Server decisions use [entitlements.ts](../lib/billing/entitlements.ts) and [rate-limit.ts](../lib/rate-limit.ts). Clerk Billing webhooks project into `users` via [apply-billing-sync.ts](../lib/billing/apply-billing-sync.ts).

| Capability | Free | Pro |
| --- | --- | --- |
| AI generations (post + template drafts) | 10 per UTC calendar month (shared pool) | Unlimited |
| Saved templates (manual CRUD) | Unlimited | Unlimited |
| Publish to connected LinkedIn / X | Yes | Yes |
| Read posts and templates after downgrade | Yes — existing work stays visible | Yes |
| Short-term rate limits | Yes | Yes |

**Trials and checkout.** Pro trials and new subscriptions expose Pro on the Clerk session (`has({ plan })`) before webhooks land, so AI caps do not apply during an active Pro session claim. Stored Pro requires an active or trialing paid plan in `users.subscription_plan_id` / `subscription_status`.

**past_due / canceled / unpaid.** These stored statuses do not grant Pro from the database alone. The user falls back to Free entitlements (AI cap applies). Session claims may still show Pro until Clerk revokes them — request-time tier resolution treats either session Pro or stored active/trialing Pro as Pro.

**Webhook ordering.** Billing events may arrive before `user.created`. Verified billing webhooks upsert a placeholder `users` row so plan fields are not dropped. A later profile upsert fills name and email without clearing subscription columns. Replayed idempotent events are safe; investigate mismatches with Clerk Dashboard and session claims.

New template prompts are limited to 3,000 characters for new writes and AI input. Longer saved prompts remain readable, copyable and renamable without truncation.

Verify list prices and trial length in the Clerk Dashboard stay consistent with landing and billing copy. Update [plans.ts](../lib/billing/plans.ts) when Clerk offer terms change.

**Publication and delivery (15 December 2026).** Each publish confirmation carries a `publicationRequestId`. Retries for the same attempt reuse that id while the draft text and connected account ids stay unchanged; changing either requires a new confirmation (intentional repost). Partial delivery is per destination: a confirmed destination is not resent on retry; only definite failures may be retried under the same id. Uncertain outcomes are never auto-replayed. Posts that only have legacy `formattedContent._publish` data are treated as historically confirmed without per-attempt detail (shown as unknown evidence in the UI when durable rows are missing).

## Acceptance criteria for changes

These are review criteria. The [known gaps](architecture.md#verification-priorities) explain where the current implementation falls short.

- **Draft integrity.** Type while a save is in flight, then reload after saving completes. The latest title, text, platform edits and image should survive.
- **Author control.** Show what will actually be sent before confirmation, including fallback text and any omitted media. Keep controls keyboard accessible, focus visible and save or failure feedback readable in both themes.
- **Delivery accuracy.** Show the outcome per selected destination. A retry after partial success should leave confirmed deliveries alone.
- **Reusable work.** A template accepted for generation or saved for formatting should work in the editor. Older items should remain reachable as the library grows.
- **Predictable limits.** Pricing, checkout, usage counters and server decisions should agree on what consumes an allowance and when it resets.

Additional networks, scheduled delivery and publishing media are outside the verified workflow. This brief makes no release commitment for them.
