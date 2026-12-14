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

[EditPostClient](../app/(app)/edit-post/EditPostClient.tsx) holds the editable fields and last saved values. A debounced save creates or patches a draft. Publish also saves a draft first, then calls the [publish handler](../app/api/posts/%5Bid%5D/publish/route.ts). The handler checks ownership and processes LinkedIn before X. Each adapter obtains access for the current user and sends text.

The final database update merges provider identifiers and timestamps into `formattedContent._publish`. Provider calls occur outside that write. An early return can lose a prior success. A normal partial success returns `publishResults` alongside `data`. The editor reads only `data`. [Ordinary edits](../app/api/posts/%5Bid%5D/route.ts) can replace the JSON field and status, so neither provides an immutable delivery history.

### Images and deletion

The [presign route](../app/api/uploads/presign/route.ts) validates declared size and type. [R2 signing](../lib/r2/presign-put.ts) creates a short-lived URL for a random key under the user UUID. The browser uploads directly and saves the public URL on the post. [Post validation](../lib/validations/post.ts) checks configured hosts, with an HTTPS fallback when none are configured. [Cleanup](../lib/r2/delete-object.ts) checks the owner prefix on replacement or deletion and runs best effort. Account deletion cascades through database rows. The webhook does not remove R2 objects.

## Verification priorities

These are proposed regression checks for future changes. The repository currently has no automated test script.

1. Delay a save, edit again and verify the older response cannot reset newer fields. Include first-save navigation.
2. Mock each provider separately. Cover either destination failing, expired X authorization after LinkedIn success, a failed database write and retry. Preserve prior delivery records through edits.
3. Exercise the last Free generation with simultaneous post and template requests. Check UTC rollover and billing events arriving before user creation.
4. Round-trip a 3,001-character template. AI template output allows 3,500 characters and storage allows 50,000, while post generation accepts 3,000. Check selected destinations independently when validating publish text.
5. Check ownership across two accounts, shared template immutability, image cleanup after account deletion and navigation past the first list page.

Run `npm run lint`, `npx tsc --noEmit` and `npm run build` with isolated configuration. Use disposable accounts and provider doubles for delivery checks. Review generated SQL before applying migrations in a release.
