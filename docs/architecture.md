# Levercast architecture

Levercast is one Next.js App Router application. React server components read account data directly through Drizzle. Client components manage editing and call route handlers for mutations. Disconnecting a social account uses a server action. The [product brief](product.md) covers user expectations and unresolved plan rules.

## Runtime boundaries

```mermaid
flowchart LR
  subgraph Browser
    Editor[EditPostClient]
  end
  subgraph Next[Next.js server]
    Pages[Server pages]
    API[Route handlers]
    Hook[Clerk webhook handler]
    DB[Drizzle]
  end
  Editor -->|JSON| API
  Pages --> DB
  API --> DB
  Clerk -->|Signed events| Hook
  Hook --> DB
  DB --> Neon[(Neon Postgres)]
  API -->|Rate limits| Redis[Upstash Redis]
  API -->|Structured generation| OpenAI
  API -->|Text and OAuth| Social[LinkedIn and X]
  API -->|Signed upload URL| Editor
  Editor -->|Direct PUT| R2[Cloudflare R2]
```

[README](../README.md) covers local setup and the Vercel deployment target. Production settings, applied migrations and provider configuration must be checked separately. No background delivery service appears in this checkout.

## Where rules live

| Responsibility | Canonical implementation | Boundary to preserve |
| --- | --- | --- |
| Session and identity | [proxy.ts](../proxy.ts), [API user](../lib/auth/api-user.ts), [ensureUser](../lib/auth/ensure-user.ts) | Map Clerk identity to an internal user UUID. Scope queries by that UUID, including when a record ID comes from a URL. |
| Persistence | [Drizzle schema](../lib/db/schema.ts), [migrations](../drizzle) | Users own posts, AI usage, integrations and personal templates. A null template owner denotes shared read-only content. Integrations are unique per user and platform. |
| Input and presentation | [Zod contracts](../lib/validations), [row mappers](../lib/mappers), [fetchJson](../lib/api/fetch-json.ts) | Validate at the server boundary. Mappers shape UI records. The shared fetch helper returns only the data field, dropping sibling metadata. |
| Traffic and cost | [Rate policies](../lib/rate-limit.ts), [subscription](../lib/billing/subscription.ts) | Short-term request limits and monthly AI allowance serve different purposes. Missing Upstash configuration returns 503 on protected calls in production. Development can skip it. |
| Model behavior | [Prompts](../lib/ai/prompts.ts), [model](../lib/ai/openai-model.ts), [AI schemas](../lib/validations/ai.ts) | Treat source text, template prompts and generated content as untrusted. Keep generation separate from publishing. |

## Protected flows

### Identity and billing

The proxy allows public entry, authentication, OAuth and webhook paths. OAuth routes resolve the signed-in user locally. Callbacks compare state with cookies and X also uses a PKCE verifier. [Token encryption](../lib/oauth/encrypt.ts) uses AES-256-GCM. Keep the key and decrypted tokens server-side. [Disconnect](../actions/integrations.ts) deletes the local integration.

Both webhook URLs use the [same handler](../app/api/webhooks/clerk/route.ts). It verifies the signature before profile, deletion or billing writes. [Billing mapping](../lib/billing/clerk-billing-webhook.ts) projects events into user plan and status fields. A Pro session claim or an active or trialing stored Pro plan grants Pro access. Billing updates target existing rows. Check event ordering and missing user rows when investigating discrepancies.

### Generation and reuse

[Post](../app/api/ai/generate-post/route.ts) and [template](../app/api/ai/generate-template/route.ts) generation resolve the user, check rate and plan limits, validate JSON and call the AI SDK with an output schema. They record usage after generation and return JSON. Concurrent requests can pass the same remaining allowance. A generated template is a suggestion until saved through template CRUD.

### Saving and publishing

[EditPostClient](../app/(app)/edit-post/EditPostClient.tsx) holds the live draft separately from the snapshot submitted to the server. Saves run one at a time. A response updates the editor only when it still matches that snapshot and the open post. Newer typing, platform edits, and image changes stay in place and are saved next. A failed save stays in the error state until a deliberate retry. The first save navigates to the new post id without reloading over unsaved text.

Publish shows the resolved text, destinations, and text-only image notice. Confirmation stays locked, separately from draft saving, until that save and the provider call finish or the attempt exits. The lock is bound to the open post, navigation epoch, revision, selected accounts, and the exact reviewed text. If the draft changes before dispatch, publishing stops and the author reviews the latest text. The request sends that reviewed snapshot only. A failed save never starts publishing.

A publish response updates the editor only when it still matches that confirmation and the open post. Newer typing, AI edits, and image changes stay in place, and the latest dirty revision is saved next. Delivery feedback is not applied after navigation to another post. A model response is ignored when the author has edited or navigated since the request started. The [publish handler](../app/api/posts/%5Bid%5D/publish/route.ts) checks ownership, validates only the selected destinations against the shared platform limits, and reads account readiness before the first provider call. It then processes LinkedIn before X.

The publish handler claims each destination in `publication_destinations` (keyed by `publicationRequestId` and platform) before the first provider call, records outcomes immediately after each call, and still mirrors confirmed receipts into `formattedContent._publish` for legacy readers. Provider calls are not held inside a database transaction. Retries under the same request id skip confirmed destinations. [Ordinary edits](../app/api/posts/%5Bid%5D/route.ts) may replace platform text but keep `_publish` and cannot change status.

### Images and deletion

The [presign route](../app/api/uploads/presign/route.ts) validates declared size and type. [R2 signing](../lib/r2/presign-put.ts) creates a short-lived URL for a random key under the user UUID. The browser uploads directly and saves the public URL on the post. [Post validation](../lib/validations/post.ts) checks configured hosts, with an HTTPS fallback when none are configured. [Cleanup](../lib/r2/delete-object.ts) checks the owner prefix on replacement or deletion and runs best effort. Account deletion cascades through database rows. The webhook does not remove R2 objects.

## Verification priorities

These are proposed regression checks for future changes. `npm test` runs Vitest against disposable PGlite, with Clerk, social providers, Redis, and R2 mocked at their existing boundaries. GitHub Actions runs that command with lint and TypeScript on a clean checkout.

1. Delay a save, edit again and verify the older response cannot reset newer fields. Include first-save navigation.
2. Mock each provider separately. Cover either destination failing, expired X authorization after LinkedIn success, a failed database write and retry. Preserve prior delivery records through edits.
3. Exercise the last Free generation with simultaneous post and template requests. Check UTC rollover and billing events arriving before user creation.
4. Round-trip a 3,001-character template. AI template output allows 3,500 characters and storage allows 50,000, while post generation accepts 3,000. Check selected destinations independently when validating publish text.
5. Check ownership across two accounts, shared template immutability, image cleanup after account deletion and navigation past the first list page.

Run `npm run lint`, `npx tsc --noEmit` and `npm run build` with isolated configuration. Use disposable accounts and provider doubles for delivery checks. Review generated SQL before applying migrations in a release.
