# Levercast · Carbon & Ember UI/UX plan

**25 December 2026 · P3 implemented · Live integration checks pending**

Help a creator pick up a draft, turn one idea into distinct LinkedIn and X posts, and verify exactly what will be sent. A first-time visitor should see that same workflow before signing up.

[Compare all six mockups](carbon-ember/mockups.md) · [Product brief](product.md) · [Architecture](architecture.md)

Use the mockups for composition and hierarchy. Follow the [shared theme](../app/globals.css) for exact colors and the product brief for behavior. The proposed logo, persona, drafts, counts and dates are illustrative. Keep the existing identity until a logo change is approved. Never ship the screenshots as the application.

## Delivery order

| Priority | Work | Effort | Completion check |
| --- | --- | --- | --- |
| P0 | Fix public claims, links, upload expectations and keyboard access | Small to medium | Visitors can trust the copy and authors can review safely |
| P1 | Standardize theme, navigation and typography | Medium | Both themes preserve the same layout and controls |
| P1 | Rework the editor | Large | Compare, edit and review without losing work |
| P1 | Recompose the landing page and dashboard | Large | Visitors understand the transformation and returning authors can resume |
| P2 | Refine Posts, Templates, Settings, Account and Billing | Medium | Each screen supports its main task and shares the same controls |
| P3 | Polish feedback and motion | Small | Every state is legible with motion disabled |

Ship each change in both themes. Verify the affected flow before starting the next change. Keep existing routes, server ownership checks, validation, limits, provider calls and persistence boundaries. No new dependencies are assumed.

## P0 · Trust and accessibility

- [x] Replace “one click,” “published in seconds,” exact preview promises and unsupported timing or labor claims across [landing components](../components/landing), [page metadata](../app/page.tsx) and social descriptions. Remove placeholder footer links, generic social destinations and the missing Templates anchor. Keep only working destinations.
- [x] Label the [upload](../components/editor/ImageUpload.tsx) **Reference image**. Before file selection show “Saved with your draft. Anyone with the image link can view it. LinkedIn and X receive text only.” Keep the thumbnail and removal control with the source. Show text only in outgoing [platform previews](../components/previews) and repeat the omission notice at confirmation.
- [x] Give post and template menus and image removal a visible, stable hit area on touch and keyboard. Remove zero-width hidden actions. Name icon buttons by action and item. Make menus dismissible with Escape and return focus to the trigger.
- [x] Use an accessible confirmation dialog with initial focus on the review heading or Cancel, contained Tab navigation, Escape to cancel, an inert background and focus restoration. Keep long text scrollable and the final actions reachable. Cancel sends nothing.

- [ ] Before release, confirm required policy destinations and check all remaining links in a browser. Verify keyboard focus restoration, long review scrolling, touch controls and image replacement in both themes. The editor tests simulate the dialog lifecycle in jsdom.

## P1 verification record

The landing page, dashboard and editor use the same light and dark tokens. The existing lightning mark remains. The dashboard has one prominent New post action. The editor keeps manual save, character counts and the image visibility notice in addition to the controls in the mockups.

Chrome rendered the components with the production stylesheet, Geist, synthetic posts and mocked account and navigation services. Both themes fit without page-level horizontal overflow at 320, 375, 414, 640, 767, 768, 1023, 1024, 1280, 1440 and 1536 CSS pixels. Checked theme switching, X editing, review, Escape and focus return. The 1536 × 1024 desktop captures were compared visually with the six reference designs.

The production build passed with placeholder configuration. TypeScript and 56 tests passed. Lint reported five existing unused declarations outside P1. [Dashboard tests](../tests/dashboard.test.tsx) cover isolated draft ordering. [Editor tests](../tests/editor-save.test.tsx) cover independent text and destination selection.

- [ ] Verify real sign-in, Clerk appearance, account connections and authenticated navigation with disposable accounts. Check physical mobile keyboards, scroll retention and assistive technology before release. No live delivery was attempted.

## P1 · Shared design system

Use [Linear](https://linear.app/) for compact navigation and aligned lists, [Notion](https://www.notion.com/) for the writing canvas and [Typefully](https://typefully.com/) for platform editing. The [visual guide](carbon-ember/mockups.md) shows how these ideas fit Levercast.

| Semantic role | Light | Dark |
| --- | --- | --- |
| Background | `#F7F7F7` | `#0A0A0A` |
| Card | `#FFFFFF` | `#141414` |
| Foreground | `#111111` | `#FAFAFA` |
| Muted surface | `#EDEDED` | `#202020` |
| Secondary text | `#606060` | `#A3A3A3` |
| Border / input | `#DEDEDE` / `#C6C6C6` | `#2D2D2D` / `#454545` |
| Primary / button text | `#FF6B35` / `#0A0A0A` | `#FF6B35` / `#0A0A0A` |
| Small Ember text | `#AE3609` | `#FF6B35` |

- [x] Reuse semantic tokens and [UI primitives](../components/ui). Keep the existing 10px base radius. Use spacing and fine rules to group content. Reserve contained surfaces for previews, menus and genuinely separate items. Pair status colors with explicit labels.
- [x] Keep Geist for UI and writing, Geist Mono for technical values. Set page titles at 30px/600, section headings 18/600, card titles 16/600, body 15–16/400, editor 17–18/400, navigation and buttons 14/500, metadata 13/400 and small labels 12/500. Use tabular numerals for comparable counts. Evaluate Bricolage Grotesque or Instrument Sans only as an optional marketing type study.
- [x] Use 8px between icons and labels, 12px between controls, 16px between fields, 20–24px inside panels, 24px between related sections and 32–40px between independent sections. Start with 32px desktop and 16px mobile gutters.
- [x] Use Ember for the main action, outlined neutral buttons for secondary actions, quiet links for navigation and red for destructive actions. Keep Generate versions high contrast and neutral while Review & publish owns Ember.
- [x] Align [desktop and mobile navigation](../components/nav). Keep the account menu at the bottom, stable placement for Settings and Billing, and one consistent selected treatment across screens. Prefer the editor’s lower utility group and a neutral selected row in both themes. Keep one prominent New post on the dashboard and avoid showing a duplicate sidebar shortcut there.
- [ ] Verify Clerk-owned screens with configured credentials. Preserve the [theme provider](../components/theme/ThemeProvider.tsx), saved choice and dark fallback. Test first paint, reload, sign-in, sign-up and account screens, including Clerk-owned surfaces. System preference is an optional follow-up requiring a separate decision about first visit and saved choices.

## P1 · Editor

[Light reference](carbon-ember/editor-light.png) · [Dark reference](carbon-ember/editor-dark.png) · [Editor implementation](../app/(app)/edit-post/EditPostClient.tsx)

- [x] Keep Back to Posts, title, save state and Review & publish in the header. Retain manual save, autosave, explicit Retry save and visible errors. Keep the title editable without a heavy form border.
- [x] Split the workspace into original idea and platform versions. Anchor template selection, reference image and Generate versions under the source. Keep template paging, long-prompt warnings and copying. Show selected networks before generation because they determine which versions are generated.
- [x] Use LinkedIn and X tabs with independent editable text, character counts from shared platform rules and a clear edit affordance. Switching tabs must preserve edits and never change destination selection. Keep Publish to checkboxes visible and explain disconnected accounts with a Settings link.
- [x] On narrow screens use Original, LinkedIn and X tabs with persistent save and review controls. Keep the active field visible above the software keyboard. Preserve content, selection and scroll context when changing tabs.
- [x] Review the exact resolved text and accounts, including original-text fallback for blank versions. Keep Publish now as a separate confirmation. Preserve the existing save queue, stale-response protection and confirmation lock. A changed draft requires fresh review. Failed saves block dispatch.
- [x] Show each destination’s outcome after publishing. Only retry definite failures under the existing attempt rules. Keep confirmed deliveries intact and tell authors to check uncertain outcomes before reposting. Preserve delivery history after edits and navigation.

**Acceptance** — Edit the original during a delayed save, change one version, switch tabs, cancel review and reopen. All edits survive and nothing is sent. Simulate one failed destination and verify retry skips the successful one.

## P1 · Landing page

[Light reference](carbon-ember/landing-light.png) · [Dark reference](carbon-ember/landing-dark.png) · [Landing composition](../app/page.tsx)

- [x] Simplify navigation to Product, Pricing, Sign in and Start writing. Preserve authenticated routing. Avoid a floating CTA competing with the visible primary action.
- [x] Set “One idea. Two distinct posts.” in solid, left-aligned type with an Ember period. Follow with “Turn rough notes into LinkedIn and X posts. Edit every word before you publish.” Place the branching wave opposite the headline. Use the existing wave treatment as a starting point and keep the artwork decorative.
- [x] Put the Friday customer call example directly below the hero. Show the rough note beside distinct LinkedIn and X versions. Replace the inert Publish All control with a clearly static example. An optional See an example link should scroll directly to it.
- [x] Replace the statistics strip, repeated icon tiles and redundant reveal sequences with a short product walkthrough — Write once, Edit independently, Publish deliberately. Show actual editing and review behavior. Use only verified customer evidence or clearly labeled examples.
- [x] Follow with pricing sourced from [plans](../lib/billing/plans.ts), a concise final action and a working footer. On mobile stack headline, action, smaller wave, original, LinkedIn and X in that order. Keep the example readable without horizontal scrolling.

**Acceptance** — A visitor can identify both networks, compare the outputs and find the sign-up path without relying on motion or unsupported claims.

## P1 · Dashboard

[Light reference](carbon-ember/dashboard-light.png) · [Dark reference](carbon-ember/dashboard-dark.png) · [Dashboard implementation](../app/(app)/dashboard/page.tsx)

- [x] Lead with Continue writing. Show up to two latest drafts with title, excerpt, edited time and Resume. Fetch them through the existing user-scoped server read even when the six latest posts contain no drafts.
- [x] Follow with Recent activity, View all and aligned title, platform, status and updated columns. Use platform data only when supported by the record. Distinguish post status from confirmed delivery. Stack secondary metadata below titles on mobile.
- [x] Move counts into a quiet summary including Pending when relevant. Remove oversized metric cards and Quick Actions. Keep data consistent with the server and avoid implying Pending means scheduled.
- [x] For an empty account lead with Start your first post. When work exists but there are no drafts, lead with activity. Align [loading skeletons](../components/loaders) and retry states with the new layout.

**Acceptance** — Resume opens the correct saved post in one action. No empty section or placeholder statistics appear for a new author.

## P2 · Remaining screens

| Screen | Implemented changes | Verify |
| --- | --- | --- |
| [Posts](../components/posts) | Rename Recent Posts to Posts. Replace striped cards with linked rows, stable overflow menus and compact status labels. Stack metadata on mobile. | Filters apply before pagination. Menu clicks never open a post. Deletion explains that social posts remain online. |
| [Templates](../components/templates) | Keep cards. Show name, category, built-in or personal ownership, a readable prose excerpt and Use template. Example structure for Personal story — situation, turning point, lesson. | Preserve AI suggestions, explicit save, pagination and read-only shared templates. Never truncate stored prompts. Carry selection into the editor without overwriting unsaved work. |
| [Settings](../app/(app)/settings/page.tsx) | Group connected accounts, appearance and personal information into divided rows. Align connection state and actions. | Connect, disconnect, errors and theme selection remain accessible at small widths. |
| [Account](../app/(app)/user-profile/%5B%5B...user-profile%5D%5D/page.tsx) | Match page heading, gutters and theme around Clerk controls. | Profile and sign-in flows retain their existing behavior. |
| [Billing](../app/(app)/billing/page.tsx) | Prioritize current plan, actual AI use, reset information and subscription management. Make upgrades secondary. | Match canonical plan rules, shared post/template allowance, UTC period and trial status. Confirm offer details against Clerk before publication. |

Keep search, automatic system theme selection and a new logo outside the initial implementation. Media publishing, scheduling and additional networks remain outside this visual scope.

### P2 verification record

The Posts list uses the same delivery evidence on initial load and filtered pages. Its deletion dialog explains what remains online. Use template selects the formatting instructions independently of the source text, including templates outside the first page. Billing reads actual recorded usage even for unlimited plans.

- [x] TypeScript, production build with placeholder configuration, and 61 tests passed. Lint reported five existing unused declarations. New tests cover [filtered pages](../tests/posts-view.test.tsx), [built-in templates](../tests/templates-view.test.tsx), [delayed template selection](../tests/editor-save.test.tsx) and [Free and Pro usage](../tests/billing-page.test.tsx).
- [x] Checked all five screens in Chrome with synthetic data and the production stylesheet at the eleven P1 widths in both themes. No horizontal page overflow was observed. Checked post filtering, canceling deletion and restoring focus, template search, opening and dismissing creation, switching themes and expanding the plan comparison.
- [ ] Verify the actual Clerk account and pricing widgets, checkout terms, authenticated navigation and social account connection flows with disposable accounts. Browser checks used placeholders for Clerk and simulated account data.

## P3 · Feedback and verification

- [x] Use 120ms button feedback, 150ms dropdowns, tab and save-state transitions, and 180ms dialogs. Animate opacity or transforms. Keep focus rings immediate. Optionally echo the branching wave during generation, stop on completion or error and provide static progress text for reduced motion.
- [x] Cover default, hover, keyboard focus, pressed, disabled, busy, error and success states where applicable. Keep user input after failure. Pair concise error text with a recovery action. Avoid repeated save toasts.
- [x] Compare all three screens against both reference images at 1536 × 1024. Test 320, 375, 414, 768, 1024 and 1440px widths in both themes. Check zoom, long titles, multiline drafts, empty data, slow responses, overflowing menus, keyboard order, visible focus, contrast and reduced motion.
- [x] Extend [contrast](../tests/theme-contrast.test.mjs), [editor](../tests/editor-save.test.tsx) and [template](../tests/templates-view.test.tsx) coverage. Add focused tests for dashboard ordering, dialog focus, independent tab selection, text-only previews and recovery. Use synthetic fixtures and mocked providers for local checks.
- [x] After implementation run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` with isolated configuration. Record results and any visual deviations. Update product or architecture documentation only for approved behavior changes.

### P3 verification record

- Compared the landing page, dashboard and editor against all six desktop references. Retained the existing logo, theme switch, single dashboard creation action, explicit editor Save control and character counts. The active platform underline uses the higher contrast Ember shade in light mode.
- Checked all eight screens in isolated Chrome with production CSS, reduced motion and synthetic data at the eleven P1 widths in each theme. No horizontal page overflow at those widths. Checked empty and populated dashboards, long titles, multiline drafts and 768 × 512 reflow at 2× device scale. An artificial CSS body zoom of 200% at 768px caused overflow because it enlarged content without changing breakpoints. The final review below resolves this issue.
- Verified template menu placement, focus wrapping and restoration with motion enabled at 320 × 400. A focused Save button originally stayed below the scroll area. It now scrolls fully into view in both themes. Busy dialogs resist dismissal and failed requests retain input.
- Type checking and the isolated production build passed. All 63 tests passed across 12 files, including dashboard ordering, independent platform editing, text-only previews, delayed responses, keyboard focus, generation retry and contrast. Lint reported five existing unused declarations in billing, publish validation and billing tests, with no errors.
- [ ] Repeat live provider checks with disposable accounts. Clerk widgets were placeholders. No live checkout, social connection or publishing was attempted.

### Final review · Zoom and navigation

- [x] Reproduced CSS zoom overflow in both themes on the landing page, dashboard, editor, templates and settings. At 768px and 200% CSS zoom the editor used 855px. Page containers now use the existing Tailwind breakpoints against available space and fluid type scales with that space. The editor fits 768px in the same check.
- [x] Checked the eight main screens in both themes at the eleven P1 widths. Checked all ten routes including the sign-in and sign-up wrappers in isolated Chromium at native 200% (1536px window) and 400% (1280px window), then 200% CSS zoom at 640, 768, 1024 and 1536px. No horizontal page overflow. Clerk content was simulated.
- [x] At 400% native and 200% CSS zoom, verified the drawer theme toggle, closing the drawer on return to desktop, keyboard access to Create and visible publish review controls. The review text scrolls independently. Collapsed sidebar users can now change themes directly.
- [x] Added a [drawer resize regression test](../tests/app-shell.test.tsx). All 64 tests, TypeScript and the production build passed. Lint reported the same five existing warnings. Live Clerk and social integration checks remain open.

### Live Clerk development preview

- Verified Clerk sign-in and sign-up at 320, 375 and 1440px in both themes. Verified profile, pricing, settings and connection error messages with a disposable user. The development widget offered a seven-day trial while the landing page advertised fourteen. The CTA now points to Clerk's offer without promising a fixed duration.
- LinkedIn and X refused to start when the preview rate check failed. Both now show recovery messages and keep authorization blocked. Recheck after the preview rate-limit service is restored. No account grants, publishing or checkout were attempted.
