import { z } from "zod";

import { LINKEDIN_TEXT_MAX, NEW_PROMPT_MAX, TWITTER_TEXT_MAX } from "@/lib/platforms/text-limits";

export const aiPlatformSchema = z.enum(["linkedin", "twitter"]);

export const generatePostRequestSchema = z.object({
  rawContent: z.string().min(1).max(100_000),
  title: z.string().max(500).optional(),
  platforms: z.array(aiPlatformSchema).min(1).max(2).default(["linkedin", "twitter"]),
  /** Optional template body; capped to limit prompt-injection surface. */
  templatePrompt: z.string().max(NEW_PROMPT_MAX).optional(),
});

/**
 * OpenAI structured outputs require every `properties` key to appear in `required`.
 * Both strings are always returned; use "" for platforms not requested (see API route + prompt).
 */
export const generatePostOutputSchema = z.object({
  linkedin: z.string().max(LINKEDIN_TEXT_MAX),
  twitter: z.string().max(TWITTER_TEXT_MAX),
});

export const generateTemplateRequestSchema = z.object({
  description: z.string().min(1).max(5000),
  platforms: z
    .array(aiPlatformSchema)
    .min(1)
    .max(2)
    .optional()
    .default(["linkedin", "twitter"]),
});

/** AI-generated template body: short recipe with placeholders (manual templates can be longer via CRUD). */
export const generateTemplateOutputSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000),
  category: z.string().min(1).max(200),
  prompt: z.string().min(1).max(NEW_PROMPT_MAX),
});
