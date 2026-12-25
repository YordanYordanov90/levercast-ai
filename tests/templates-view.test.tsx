// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TemplatesView } from "@/components/templates/TemplatesView";
import type { Template } from "@/types/template";

const fetchJson = vi.fn();
const fetchJsonWithMeta = vi.fn();

vi.mock("@/lib/api/fetch-json", () => ({
  ApiError: class ApiError extends Error {
    readonly status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  },
  fetchJson: (...args: unknown[]) => fetchJson(...args),
  fetchJsonWithMeta: (...args: unknown[]) => fetchJsonWithMeta(...args),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

const templateId = "22222222-2222-4222-8222-222222222222";

function legacyTemplate(): Template {
  return {
    id: templateId,
    name: "Legacy prompt",
    description: "Old recipe",
    category: "Archive",
    content: `L${"o".repeat(49_999)}`,
    platforms: ["linkedin"],
    createdAt: "2020-01-01T00:00:00.000Z",
    isSystem: false,
  };
}

describe("TemplatesView", () => {
  afterEach(cleanup);

  it("offers a built-in template without personal management controls", () => {
    render(<TemplatesView initialTemplates={[{ ...legacyTemplate(), isSystem: true }]}
      initialMeta={{ limit: 100, offset: 0, total: 1, hasMore: false }} />);
    expect(screen.queryByRole("button", { name: /More options/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Use template" }).getAttribute("href")).toBe(`/edit-post?template=${templateId}`);
  });

  beforeEach(() => {
    fetchJson.mockReset();
    fetchJsonWithMeta.mockReset();
  });

  it("keeps a pending form open, preserves failed edits and restores focus on Escape", async () => {
    const user = userEvent.setup();
    const template = legacyTemplate();
    render(<TemplatesView initialTemplates={[template]}
      initialMeta={{ limit: 100, offset: 0, total: 1, hasMore: false }} />);
    const trigger = screen.getByRole("button", { name: /More options/ });
    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Edit" }));
    const name = await screen.findByLabelText("Name") as HTMLInputElement;
    await waitFor(() => expect(document.activeElement).toBe(name));
    await user.type(name, " revised");
    let fail!: (error: Error) => void;
    fetchJson.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog").getAttribute("aria-busy")).toBe("true");
    fail(new Error("Please retry"));
    expect((await screen.findByRole("alert")).textContent).toBe("Please retry");
    expect(name.value).toBe("Legacy prompt revised");
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(false);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("renames a 50,000-character template without PATCHing the prompt", async () => {
    const user = userEvent.setup();
    const template = legacyTemplate();

    render(
      <TemplatesView
        initialTemplates={[template]}
        initialMeta={{ limit: 100, offset: 0, total: 1, hasMore: false }}
      />,
    );

    const trigger = screen.getByRole("button", { name: `More options for ${template.name}` });
    await user.click(trigger);
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Edit" }));

    const nameInput = await screen.findByLabelText("Name");
    await user.clear(nameInput);
    await user.type(nameInput, "Legacy renamed");

    fetchJson.mockResolvedValueOnce({
      ...template,
      name: "Legacy renamed",
    });

    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(fetchJson).toHaveBeenCalledTimes(1));

    const [, init] = fetchJson.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("PATCH");
    const patchBody = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(patchBody).toEqual({ name: "Legacy renamed" });
    expect(patchBody).not.toHaveProperty("prompt");
    expect(patchBody).not.toHaveProperty("metadata");
  });
});