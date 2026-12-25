/**
 * @deprecated Import from `@/lib/billing/entitlements` or `@/lib/billing/plans` in new code.
 * Re-exports preserve existing route imports.
 */
export {
  canGenerateAiPost,
  canCreateSavedTemplate,
  canPublishForTier,
  getMonthlyAiUsage,
  getUserSubscription,
  isSubscriptionActive,
  resolveEffectiveTier,
  trackAiUsage,
  type SubscriptionTier,
} from "./entitlements";

export { ENTITLEMENT_POLICY, FREE_TIER_MONTHLY_AI_LIMIT, PLAN_COPY } from "./plans";