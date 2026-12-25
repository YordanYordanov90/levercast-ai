import { NEW_PROMPT_MAX } from "@/lib/platforms/text-limits";
import { newPromptTooLongMessage } from "@/lib/validations/template";
import type { Template, TemplatePlatform } from "@/types/template";

export type TemplateFormState = {
  name: string;
  description: string;
  category: string;
  content: string;
  platforms: TemplatePlatform[];
};

function metadataSnapshot(
  description: string,
  category: string,
  platforms: TemplatePlatform[],
) {
  const sorted = [...platforms].sort();
  return JSON.stringify({
    description: description.trim() || undefined,
    category: category.trim() || undefined,
    platforms: sorted.length ? sorted : undefined,
  });
}

export function validateNewTemplatePrompt(content: string): string | null {
  const trimmed = content.trim();
  if (!trimmed) return "Name and template body are required";
  if (trimmed.length > NEW_PROMPT_MAX) return newPromptTooLongMessage;
  return null;
}

export function buildTemplatePatchBody(
  original: Template,
  form: TemplateFormState,
): { body: Record<string, unknown> | null; error: string | null } {
  const body: Record<string, unknown> = {};

  const name = form.name.trim();
  if (name !== original.name) {
    if (!name) return { body: null, error: "Name and template body are required" };
    body.name = name;
  }

  if (form.content !== original.content) {
    const promptError = validateNewTemplatePrompt(form.content);
    if (promptError) return { body: null, error: promptError };
    body.prompt = form.content.trim();
  }

  const nextMeta = metadataSnapshot(form.description, form.category, form.platforms);
  const origMeta = metadataSnapshot(
    original.description,
    original.category,
    original.platforms,
  );
  if (nextMeta !== origMeta) {
    body.metadata = JSON.parse(nextMeta) as Record<string, unknown>;
  }

  if (Object.keys(body).length === 0) {
    return { body: null, error: "No changes to save" };
  }

  return { body, error: null };
}

export type TemplatePromptForGeneration =
  | { ok: true; templatePrompt: string }
  | { ok: false; reason: "empty" | "oversized"; length: number };

export function templatePromptForGeneration(content: string): TemplatePromptForGeneration {
  const trimmed = content.trim();
  if (!trimmed) return { ok: false, reason: "empty", length: 0 };
  if (trimmed.length > NEW_PROMPT_MAX) {
    return { ok: false, reason: "oversized", length: trimmed.length };
  }
  return { ok: true, templatePrompt: trimmed };
}

export function isPromptOverNewCap(content: string): boolean {
  return content.trim().length > NEW_PROMPT_MAX;
}