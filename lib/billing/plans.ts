/**
 * Public plan copy and enforced limits. Marketing surfaces and server routes must import from here.
 * Approved 15 December 2026 — see docs/product.md § Plans and entitlements.
 */

export const FREE_TIER_MONTHLY_AI_LIMIT = 10;

export type PlanTier = "free" | "pro";

export type PlanFeatureList = readonly string[];

export const PLAN_COPY = {
  free: {
    id: "free" as const,
    displayName: "Free",
    priceLabel: "$0",
    periodLabel: "month",
    aiUsageLabel: `${FREE_TIER_MONTHLY_AI_LIMIT} AI generations / month`,
    features: [
      `${FREE_TIER_MONTHLY_AI_LIMIT} AI generations per month (formatted posts and template drafts)`,
      "Unlimited saved templates",
      "LinkedIn and X previews",
      "Publish to connected accounts",
    ] satisfies PlanFeatureList,
  },
  pro: {
    id: "pro" as const,
    displayName: "Pro",
    priceLabel: "See checkout",
    periodLabel: "month",
    aiUsageLabel: "Unlimited AI generations",
    features: [
      "Unlimited AI generations (posts and template drafts)",
      "Unlimited saved templates",
      "LinkedIn and X publishing",
      "Post history and per-destination delivery status",
      "Priority support",
    ] satisfies PlanFeatureList,
  },
} as const;

/** Executable rules shared by API routes and UI. */
export const ENTITLEMENT_POLICY = {
  /** Post and template AI generation share one monthly pool on Free. */
  freeMonthlyAiGenerations: FREE_TIER_MONTHLY_AI_LIMIT,
  /** UTC calendar month boundaries (same as ai_usage queries). */
  aiUsageResets: "utc_month_start" as const,
  /** Manual template CRUD is not capped by plan tier. */
  savedTemplates: "unlimited" as const,
  /** Publishing is available on Free when OAuth accounts are connected. */
  publishingRequiresPro: false,
  /** Downgrade does not hide or delete existing posts or templates. */
  retainExistingWorkOnDowngrade: true,
  /** Clerk session `has({ plan })` grants Pro while checkout/webhook catches up. */
  sessionProOverridesFreeCap: true,
  /** DB Pro requires active or trialing paid plan storage. */
  dbProStatuses: ["active", "trialing"] as const,
  /** past_due / canceled / unpaid stored statuses do not grant Pro from DB alone. */
  pastDueUsesFreeEntitlements: true,
} as const;

export const LANDING_PLANS = [
  {
    ...PLAN_COPY.free,
    price: "$0",
    period: "forever",
    description: "Perfect for trying Levercast and casual creators.",
    cta: "Get started free",
    href: "/sign-up",
    highlight: false,
  },
  {
    ...PLAN_COPY.pro,
    price: "$19",
    period: "per month",
    description: "For entrepreneurs who post consistently and want to grow.",
    cta: "Start Pro free for 14 days",
    href: "/sign-up?plan=pro",
    highlight: true,
    features: [
      "Unlimited AI generations",
      "Unlimited saved templates",
      "LinkedIn and X publishing",
      "Post history and delivery status",
      "Priority support",
    ] satisfies PlanFeatureList,
  },
] as const;