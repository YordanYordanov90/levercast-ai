/** Shared publish limits. Editor, schemas, and adapters must use these values. */
export const LINKEDIN_TEXT_MAX = 3000;
export const TWITTER_TEXT_MAX = 280;

/**
 * New template prompts and generation inputs use this cap.
 * Saved prompts written before the cap can be longer and stay readable.
 */
export const NEW_PROMPT_MAX = 3000;
export const LEGACY_PROMPT_MAX = 50_000;
