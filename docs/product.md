# Levercast product brief

Levercast helps entrepreneurs, creators and marketers turn one rough idea into distinct LinkedIn and X posts. The core promise is to keep the original idea, editable versions and publication history together. The author decides what leaves the editor and which accounts receive it.

This brief describes the repository as of 14 December 2026. [Architecture](architecture.md) identifies the implementation behind each behavior. Changes to plan benefits or delivery guarantees require an explicit product decision.

## The author’s workflow

| Step | Current experience |
| --- | --- |
| Start | Sign in, review recent work on the dashboard, then open a new post or resume a saved one. |
| Draft | Enter a title or rough text. Save explicitly or let the editor autosave after a pause. One image can accompany a draft. |
| Format | Choose a reusable template or write directly. AI can generate platform versions and suggest new templates. Shared system templates are read-only. Authors manage their own templates. |
| Review | Edit each platform preview independently. Check the selected destinations. Publishing falls back to the original text when a platform version is blank. |
| Publish | Connect accounts in Settings. Publish sends text to selected connected accounts. Images appear in previews and stay with the saved post. Neither social integration attaches them. |
| Return | Filter recent posts by status, reopen work or delete it from Levercast. Deleting a local post does not remove a social post. Billing shows plan and AI usage. |

## What users can rely on

- Generating content and saving drafts are separate from asking Levercast to publish. A model response never authorizes delivery.
- A draft image has a public storage URL. Treat anyone with that URL as able to view it.
- Published is a post-level label. It cannot confirm delivery to every destination. Pending is a stored status with no corresponding scheduling worker in this repository.
- The posts and templates screens display a limited first page. An older item missing from the list may still exist.

## Plans and open decisions

Free currently counts successful post and template generations together against ten per UTC calendar month. Pro skips the monthly cap. Both tiers have short-term rate limits. The executable rules live in [subscription.ts](../lib/billing/subscription.ts) and [rate-limit.ts](../lib/rate-limit.ts).

The landing and billing pages describe ten AI posts, two templates and manual publishing for Free. Template creation and direct publishing have no equivalent plan checks. Decide whether to revise the offer or change enforcement, including how existing customers retain access to saved work. Verify checkout terms in Clerk before updating either page.

## Acceptance criteria for changes

These are review criteria. The [known gaps](architecture.md#verification-priorities) explain where the current implementation falls short.

- **Draft integrity.** Type while a save is in flight, then reload after saving completes. The latest title, text, platform edits and image should survive.
- **Author control.** Show what will actually be sent before confirmation, including fallback text and any omitted media. Keep controls keyboard accessible, focus visible and save or failure feedback readable in both themes.
- **Delivery accuracy.** Show the outcome per selected destination. A retry after partial success should leave confirmed deliveries alone.
- **Reusable work.** A template accepted for generation or saved for formatting should work in the editor. Older items should remain reachable as the library grows.
- **Predictable limits.** Pricing, checkout, usage counters and server decisions should agree on what consumes an allowance and when it resets.

Additional networks, scheduled delivery and publishing media are outside the verified workflow. This brief makes no release commitment for them.
