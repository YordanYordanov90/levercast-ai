const FREE_PLAN_KEY = process.env.NEXT_PUBLIC_CLERK_FREE_PLAN_KEY?.trim();

export const KNOWN_FREE_PLAN_KEYS = new Set(
  ["free_user", "free", FREE_PLAN_KEY].filter((k): k is string => Boolean(k)),
);

const PRO_PLAN_SLUG = process.env.NEXT_PUBLIC_CLERK_PRO_PLAN_KEY?.trim();
const PRO_PLAN_ID = process.env.NEXT_PUBLIC_CLERK_PRO_PLAN_ID?.trim();

export function storedPlanIsPro(stored: string | null): boolean {
  if (!stored) return false;
  if (KNOWN_FREE_PLAN_KEYS.has(stored)) return false;
  if (PRO_PLAN_SLUG && stored === PRO_PLAN_SLUG) return true;
  if (PRO_PLAN_ID && stored === PRO_PLAN_ID) return true;
  return stored === "pro_plan";
}

export function proPlanKeysForHas(): string[] {
  const keys = new Set<string>();
  if (PRO_PLAN_SLUG) keys.add(PRO_PLAN_SLUG);
  if (PRO_PLAN_ID) keys.add(PRO_PLAN_ID);
  keys.add("pro_plan");
  keys.add("pro");
  return [...keys];
}