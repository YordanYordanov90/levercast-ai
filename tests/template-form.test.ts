import { describe, expect, it } from "vitest";

import { NEW_PROMPT_MAX } from "@/lib/platforms/text-limits";
import {
  buildTemplatePatchBody,
  templatePromptForGeneration,
  validateNewTemplatePrompt,
} from "@/lib/templates/form";
import type { Template } from "@/types/template";

function baseTemplate(overrides: Partial<Template> = {}): Template {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Original",
    description: "",
    category: "General",
    content: "Keep me",
    platforms: ["linkedin", "twitter"],
    createdAt: "2020-01-01T00:00:00.000Z",
    isSystem: false,
    ...overrides,
  };
}

describe("template form helpers", () => {
  it("accepts a new prompt at the cap and rejects one character over", () => {
    expect(validateNewTemplatePrompt("p".repeat(NEW_PROMPT_MAX))).toBeNull();
    expect(validateNewTemplatePrompt("p".repeat(3001))).toMatch(/3000/);
    expect(validateNewTemplatePrompt("p".repeat(3500))).toMatch(/3000/);
  });

  it("omits an unchanged legacy prompt when only the name changes", () => {
    const legacy = baseTemplate({
      name: "Legacy prompt",
      content: "L".repeat(50_000),
    });
    const { body, error } = buildTemplatePatchBody(legacy, {
      name: "Legacy renamed",
      description: legacy.description,
      category: legacy.category,
      content: legacy.content,
      platforms: [...legacy.platforms],
    });
    expect(error).toBeNull();
    expect(body).toEqual({ name: "Legacy renamed" });
    expect(body).not.toHaveProperty("prompt");
  });

  it("preserves legacy bytes when the body is untouched even if the name is trimmed in the form", () => {
    const legacy = baseTemplate({ content: "  spaced legacy  " });
    const { body } = buildTemplatePatchBody(legacy, {
      name: "Renamed",
      description: "",
      category: "General",
      content: "  spaced legacy  ",
      platforms: ["linkedin", "twitter"],
    });
    expect(body).toEqual({ name: "Renamed" });
  });

  it("sends a trimmed prompt only when the body text changes", () => {
    const original = baseTemplate({ content: "Old" });
    const { body, error } = buildTemplatePatchBody(original, {
      name: "Original",
      description: "",
      category: "General",
      content: "  New body  ",
      platforms: ["linkedin", "twitter"],
    });
    expect(error).toBeNull();
    expect(body).toEqual({ prompt: "New body" });
  });

  it("blocks generation for oversized saved templates", () => {
    const check = templatePromptForGeneration("x".repeat(50_000));
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.reason).toBe("oversized");
      expect(check.length).toBe(50_000);
    }
  });
});