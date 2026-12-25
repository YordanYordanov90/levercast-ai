// @vitest-environment jsdom

import { createElement } from "react";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ query: "" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
    refresh: vi.fn(),
    push: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(nav.query),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

vi.mock("@/lib/api/upload-post-image", () => ({
  uploadPostImageViaR2: vi.fn(),
}));

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt?: string; src?: string }) =>
    createElement("img", { alt: alt ?? "", src }),
}));

import { EditPostClient } from "@/app/(app)/edit-post/EditPostClient";
import { uploadPostImageViaR2 } from "@/lib/api/upload-post-image";
import { toast } from "sonner";

const props = {
  linkedinConnected: true,
  twitterConnected: false,
  viewerDisplayName: "Ada",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const postId = "11111111-1111-4111-8111-111111111111";

function postRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: postId,
    title: "Draft",
    excerpt: "Hello",
    content: "Hello",
    platforms: [],
    status: "draft",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function templatesResponse() {
  return jsonResponse({
    data: [],
    meta: { limit: 100, offset: 0, total: 0, hasMore: false },
  });
}

const confirmedLinkedIn = {
  ok: true as const,
  outcome: "confirmed" as const,
  publishedAt: "2020-01-01T00:00:00.000Z",
  urn: "urn:li:share:test",
};

const failedLinkedIn = {
  ok: false as const,
  outcome: "failed" as const,
  error: "LinkedIn publish failed",
};

async function reviewAndConfirm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Review & publish" }));
  await user.click(screen.getByRole("button", { name: "Publish now" }));
}

describe("editor saves", () => {
  afterEach(() => {
    cleanup();
    nav.query = "";
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    // jsdom lacks the browser modal lifecycle.
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: vi.fn(() => "blob:preview"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
  });

  it("retains multiline input and retries a failed generation in place", async () => {
    const user = userEvent.setup();
    let attempts = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/templates")) return templatesResponse();
      if (!String(input).includes("/api/ai/generate-post")) throw new Error("Unexpected request");
      if (++attempts === 1) throw new Error("Unavailable");
      return Response.json({ data: { linkedin: "Revised" } });
    });
    render(<EditPostClient {...props} />);
    const content = await screen.findByLabelText("Content") as HTMLTextAreaElement;
    await user.type(content, "First{Enter}Second");
    await user.click(screen.getByRole("button", { name: "Generate versions" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(content.value).toBe("First\nSecond");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect((screen.getByLabelText("Edit LinkedIn content") as HTMLTextAreaElement).value).toBe("Revised"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(content.value).toBe("First\nSecond");
  });

  it("switches versions without changing destinations or losing platform edits", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/templates")) return templatesResponse();
      throw new Error("Review should not send a post");
    });
    render(<EditPostClient {...props} twitterConnected />);
    await user.type(await screen.findByLabelText("Title"), "Friday");
    await user.type(screen.getByLabelText("Content"), "Idea");
    const views = within(screen.getByRole("group", { name: "Editor views" }));
    const destination = screen.getByRole("checkbox", { name: "X" }) as HTMLInputElement;
    await user.click(destination);
    await user.click(views.getByRole("button", { name: "X" }));
    await user.type(screen.getByLabelText("Edit X content"), " for X");
    await user.click(views.getByRole("button", { name: "LinkedIn" }));
    await user.type(screen.getByLabelText("Edit LinkedIn content"), " for LinkedIn");
    await user.click(views.getByRole("button", { name: "X" }));
    expect((screen.getByLabelText("Edit X content") as HTMLTextAreaElement).value).toBe("Idea for X");
    expect(destination.checked).toBe(false);
    await user.click(screen.getByRole("button", { name: "Review & publish" }));
    const review = screen.getByRole("dialog");
    expect(review.textContent).toContain("Idea for LinkedIn");
    expect(review.textContent).not.toContain("Idea for X");
  });

  it("keeps newer typing when a delayed first save returns the older snapshot", async () => {
    const user = userEvent.setup();
    let release: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/templates")) {
        return jsonResponse({
          data: [],
          meta: { limit: 100, offset: 0, total: 0, hasMore: false },
        });
      }
      if (url.endsWith("/api/posts") && init?.method === "POST") {
        return pending;
      }
      throw new Error(`Unexpected fetch ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<EditPostClient {...props} />);
    const title = await screen.findByLabelText("Title");
    await user.type(title, "First");
    await user.click(screen.getByRole("button", { name: "Save Draft" }));
    await user.type(title, " plus later");

    release(
      jsonResponse(
        {
          data: {
            id: "11111111-1111-4111-8111-111111111111",
            title: "First",
            excerpt: "First",
            content: "First",
            platforms: [],
            status: "draft",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
        201,
      ),
    );

    await waitFor(() => {
      expect((title as HTMLInputElement).value).toBe("First plus later");
    });
    const postsCalls = fetchMock.mock.calls.filter(([input, init]) => {
      return String(input).endsWith("/api/posts") && (init as RequestInit | undefined)?.method === "POST";
    });
    expect(postsCalls).toHaveLength(1);
  });

  it("does not publish when the save fails", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/templates")) {
        return jsonResponse({
          data: [],
          meta: { limit: 100, offset: 0, total: 0, hasMore: false },
        });
      }
      if (url.endsWith("/api/posts") && init?.method === "POST") {
        return jsonResponse({ error: "Save failed" }, 500);
      }
      if (url.includes("/publish")) {
        return jsonResponse({ data: {} }, 200);
      }
      throw new Error(`Unexpected fetch ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<EditPostClient {...props} />);
    await user.type(await screen.findByLabelText("Title"), "Needs a save");
    await user.type(screen.getByLabelText("Content"), "Hello");
    await user.click(screen.getByRole("button", { name: "Review & publish" }));
    expect(screen.getByRole("dialog", { name: "Review before publishing" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Publish now" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/not saved|Save failed/i);
    });
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/publish"))).toBe(false);
  });

  it("makes no external publish call when confirmation is canceled", async () => {
    const user = userEvent.setup();
    const methods: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      methods.push(init?.method ?? "GET");
      const url = String(input);
      if (url.includes("/api/templates")) {
        return jsonResponse({
          data: [],
          meta: { limit: 100, offset: 0, total: 0, hasMore: false },
        });
      }
      throw new Error(`Unexpected fetch ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<EditPostClient {...props} />);
    await user.type(await screen.findByLabelText("Title"), "Review me");
    await user.type(screen.getByLabelText("Content"), "Visible text");
    await user.click(screen.getByRole("button", { name: "Review & publish" }));
    expect(screen.getByRole("dialog").hasAttribute("open")).toBe(true);
    expect(document.activeElement?.textContent).toBe("Review before publishing");
    expect(screen.getByRole("dialog").textContent).toContain("Visible text");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/publish"))).toBe(false);
    expect(methods).not.toContain("POST");
  });

  it("ignores a stale save after navigation to another post", async () => {
    const user = userEvent.setup();
    let release: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const otherId = "22222222-2222-4222-8222-222222222222";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/templates")) {
        return jsonResponse({
          data: [],
          meta: { limit: 100, offset: 0, total: 0, hasMore: false },
        });
      }
      if (url.endsWith("/api/posts") && init?.method === "POST") return pending;
      if (url.endsWith(`/api/posts/${otherId}`)) {
        return jsonResponse({
          data: {
            id: otherId,
            title: "Other post",
            excerpt: "Other",
            content: "Other body",
            platforms: [],
            status: "draft",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        });
      }
      throw new Error(`Unexpected fetch ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const view = render(<EditPostClient {...props} />);
    const title = await screen.findByLabelText("Title");
    await user.type(title, "Original");
    await user.click(screen.getByRole("button", { name: "Save Draft" }));
    nav.query = `id=${otherId}`;
    view.rerender(<EditPostClient {...props} />);

    await waitFor(() => {
      expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Other post");
    });

    release(
      jsonResponse(
        {
          data: {
            id: "11111111-1111-4111-8111-111111111111",
            title: "Original",
            excerpt: "Original",
            content: "Original",
            platforms: [],
            status: "draft",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
        201,
      ),
    );

    await waitFor(() => {
      expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Other post");
    });
  });

  it("keeps newer typing when a delayed publish response returns the reviewed text", async () => {
    const user = userEvent.setup();
    let releasePublish: (response: Response) => void = () => undefined;
    const pendingPublish = new Promise<Response>((resolve) => {
      releasePublish = resolve;
    });
    let persisted = postRecord();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/api/templates")) return templatesResponse();
      if (url.endsWith("/api/posts") && method === "POST") {
        persisted = postRecord(JSON.parse(String(init?.body)));
        return jsonResponse({ data: persisted }, 201);
      }
      if (url.endsWith(`/api/posts/${postId}`) && method === "PATCH") {
        const body = JSON.parse(String(init?.body)) as { title?: string; rawContent?: string };
        persisted = postRecord({
          title: body.title ?? persisted.title,
          content: body.rawContent,
          excerpt: body.rawContent,
        });
        return jsonResponse({ data: persisted });
      }
      if (url.endsWith(`/api/posts/${postId}/publish`) && method === "POST") return pendingPublish;
      if (url.endsWith(`/api/posts/${postId}`) && method === "GET") {
        return jsonResponse({ data: persisted });
      }
      throw new Error(`Unexpected fetch ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const view = render(<EditPostClient {...props} />);
    await user.type(await screen.findByLabelText("Title"), "Draft");
    await user.type(screen.getByLabelText("Content"), "Hello");
    await reviewAndConfirm(user);
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/publish"))).toBe(true);
    });
    await user.type(screen.getByLabelText("Content"), " newer edits");

    releasePublish(
      jsonResponse({
        data: postRecord({ status: "published" }),
        publishResults: { linkedin: confirmedLinkedIn },
      }),
    );

    await waitFor(() => {
      expect((screen.getByLabelText("Content") as HTMLTextAreaElement).value).toBe("Hello newer edits");
    });
    const publishCall = fetchMock.mock.calls.find(([input]) => String(input).includes("/publish"));
    const publishBody = JSON.parse(String((publishCall?.[1] as RequestInit).body));
    expect(publishBody.rawContent).toBe("Hello");
    expect(publishBody.formattedContent).toEqual({ linkedin: "Hello" });
    expect(fetchMock.mock.calls.filter(([input]) => String(input).endsWith("/api/posts"))).toHaveLength(1);
    expect(fetchMock.mock.calls.filter(([input]) => String(input).includes("/publish"))).toHaveLength(1);

    await waitFor(() => {
      const patches = fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "PATCH");
      expect(patches.length).toBeGreaterThan(0);
      const saved = JSON.parse(String((patches.at(-1)?.[1] as RequestInit).body));
      expect(saved.rawContent).toBe("Hello newer edits");
    });

    view.unmount();
    nav.query = `id=${postId}`;
    render(<EditPostClient {...props} />);
    await waitFor(() => {
      expect((screen.getByLabelText("Content") as HTMLTextAreaElement).value).toBe("Hello newer edits");
    });
  });

  it("sends one publish request when confirmation is clicked twice", async () => {
    const user = userEvent.setup();
    let releasePublish: (response: Response) => void = () => undefined;
    const pendingPublish = new Promise<Response>((resolve) => {
      releasePublish = resolve;
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/api/templates")) return templatesResponse();
      if (url.endsWith("/api/posts") && method === "POST") {
        return jsonResponse({ data: postRecord() }, 201);
      }
      if (url.includes("/publish")) return pendingPublish;
      throw new Error(`Unexpected fetch ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<EditPostClient {...props} />);
    await user.type(await screen.findByLabelText("Title"), "Draft");
    await user.type(screen.getByLabelText("Content"), "Hello");
    await user.click(screen.getByRole("button", { name: "Review & publish" }));
    const confirm = screen.getByRole("button", { name: "Publish now" });
    await act(async () => {
      confirm.click();
      confirm.click();
    });

    await waitFor(() => {
      expect(fetchMock.mock.calls.filter(([input]) => String(input).includes("/publish"))).toHaveLength(1);
    });
    releasePublish(
      jsonResponse({
        data: postRecord({ status: "published" }),
        publishResults: { linkedin: confirmedLinkedIn },
      }),
    );
    await waitFor(() => {
      expect(fetchMock.mock.calls.filter(([input]) => String(input).includes("/publish"))).toHaveLength(1);
    });
  });

  it("keeps newer typing when publishing partially fails", async () => {
    const user = userEvent.setup();
    let releasePublish: (response: Response) => void = () => undefined;
    const pendingPublish = new Promise<Response>((resolve) => {
      releasePublish = resolve;
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/api/templates")) return templatesResponse();
      if (url.endsWith("/api/posts") && method === "POST") return jsonResponse({ data: postRecord() }, 201);
      if (url.includes("/publish")) return pendingPublish;
      if (method === "PATCH") return jsonResponse({ data: postRecord({ content: "Hello newer edits" }) });
      throw new Error(`Unexpected fetch ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<EditPostClient {...props} />);
    await user.type(await screen.findByLabelText("Title"), "Draft");
    await user.type(screen.getByLabelText("Content"), "Hello");
    await reviewAndConfirm(user);
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/publish"))).toBe(true);
    });
    await user.type(screen.getByLabelText("Content"), " newer edits");
    releasePublish(
      jsonResponse({
        data: postRecord(),
        publishResults: { linkedin: failedLinkedIn },
      }),
    );

    await waitFor(() => {
      expect((screen.getByLabelText("Content") as HTMLTextAreaElement).value).toBe("Hello newer edits");
    });
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Not published to LinkedIn/));
  });

  it("keeps newer typing when the publish request fails on the network", async () => {
    const user = userEvent.setup();
    let rejectPublish: (error: Error) => void = () => undefined;
    const pendingPublish = new Promise<Response>((_resolve, reject) => {
      rejectPublish = reject;
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/api/templates")) return templatesResponse();
      if (url.endsWith("/api/posts") && method === "POST") return jsonResponse({ data: postRecord() }, 201);
      if (url.includes("/publish")) return pendingPublish;
      throw new Error(`Unexpected fetch ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<EditPostClient {...props} />);
    await user.type(await screen.findByLabelText("Title"), "Draft");
    await user.type(screen.getByLabelText("Content"), "Hello");
    await reviewAndConfirm(user);
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/publish"))).toBe(true);
    });
    await user.type(screen.getByLabelText("Content"), " newer edits");
    rejectPublish(new Error("network down"));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("network down");
    });
    expect((screen.getByLabelText("Content") as HTMLTextAreaElement).value).toBe("Hello newer edits");
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Review & publish" })).toBeTruthy();
  });

  it("ignores a stale publish response after navigation to another post", async () => {
    const user = userEvent.setup();
    let releasePublish: (response: Response) => void = () => undefined;
    const pendingPublish = new Promise<Response>((resolve) => {
      releasePublish = resolve;
    });
    const otherId = "22222222-2222-4222-8222-222222222222";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/api/templates")) return templatesResponse();
      if (url.endsWith("/api/posts") && method === "POST") return jsonResponse({ data: postRecord() }, 201);
      if (url.includes("/publish")) return pendingPublish;
      if (url.endsWith(`/api/posts/${otherId}`)) {
        return jsonResponse({
          data: postRecord({
            id: otherId,
            title: "Other post",
            content: "Other body",
            excerpt: "Other",
            platforms: [],
          }),
        });
      }
      throw new Error(`Unexpected fetch ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const view = render(<EditPostClient {...props} />);
    await user.type(await screen.findByLabelText("Title"), "Draft");
    await user.type(screen.getByLabelText("Content"), "Hello");
    await reviewAndConfirm(user);
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/publish"))).toBe(true);
    });

    nav.query = `id=${otherId}`;
    view.rerender(<EditPostClient {...props} />);
    await waitFor(() => {
      expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Other post");
    });

    releasePublish(
      jsonResponse({
        data: postRecord({ title: "Draft", content: "Hello", status: "published" }),
        publishResults: { linkedin: confirmedLinkedIn },
      }),
    );

    await waitFor(() => {
      expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Other post");
      expect((screen.getByLabelText("Content") as HTMLTextAreaElement).value).toBe("Other body");
    });
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("asks for a fresh review when the draft changes before dispatch", async () => {
    const user = userEvent.setup();
    let releaseSave: (response: Response) => void = () => undefined;
    const pendingSave = new Promise<Response>((resolve) => {
      releaseSave = resolve;
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/api/templates")) return templatesResponse();
      if (url.endsWith("/api/posts") && method === "POST") return pendingSave;
      if (method === "PATCH") return jsonResponse({ data: postRecord({ content: "Hello again" }) });
      if (url.includes("/publish")) {
        return jsonResponse({ data: postRecord(), publishResults: { linkedin: confirmedLinkedIn } });
      }
      throw new Error(`Unexpected fetch ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<EditPostClient {...props} />);
    await user.type(await screen.findByLabelText("Title"), "Draft");
    await user.type(screen.getByLabelText("Content"), "Hello");
    await reviewAndConfirm(user);
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === "POST")).toBe(true);
    });
    await user.type(screen.getByLabelText("Content"), " again");
    releaseSave(jsonResponse({ data: postRecord() }, 201));

    await waitFor(() => {
      expect(screen.getByRole("dialog").textContent).toContain("Hello again");
    });
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/publish"))).toBe(false);
    expect(toast.error).toHaveBeenCalledWith("The draft changed. Review it again before publishing.");
  });

  it("keeps a saved reference outside outgoing previews and persists its removal", async () => {
    nav.query = `id=${postId}`;
    const user = userEvent.setup();
    const patches: unknown[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/api/templates")) return templatesResponse();
      if (init?.method === "PATCH") {
        patches.push(JSON.parse(String(init.body)));
        return jsonResponse({ data: postRecord({ imageUrl: null }) });
      }
      return jsonResponse({ data: postRecord({ imageUrl: "https://cdn.example/photo.png" }) });
    });
    render(<EditPostClient {...props} />);
    expect(await screen.findByAltText("Saved reference")).toBeTruthy();
    expect(screen.queryByAltText("Post attachment")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Remove reference image" }));
    expect(screen.queryByAltText("Saved reference")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save Draft" }));
    await waitFor(() => expect(patches).toEqual([expect.objectContaining({ imageUrl: null })]));
  });

  it("keeps an image replaced during publish and patches the latest draft", async () => {
    const user = userEvent.setup();
    vi.mocked(uploadPostImageViaR2).mockResolvedValue("https://cdn.example/photo.png");
    let releasePublish: (response: Response) => void = () => undefined;
    const pendingPublish = new Promise<Response>((resolve) => {
      releasePublish = resolve;
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/api/templates")) return templatesResponse();
      if (url.endsWith("/api/posts") && method === "POST") return jsonResponse({ data: postRecord() }, 201);
      if (url.includes("/publish")) return pendingPublish;
      if (method === "PATCH") {
        return jsonResponse({ data: postRecord({ imageUrl: "https://cdn.example/photo.png" }) });
      }
      throw new Error(`Unexpected fetch ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<EditPostClient {...props} />);
    await user.type(await screen.findByLabelText("Title"), "Draft");
    await user.type(screen.getByLabelText("Content"), "Hello");
    await reviewAndConfirm(user);
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/publish"))).toBe(true);
    });
    const file = new File(["img"], "photo.png", { type: "image/png" });
    expect(screen.getByText(/Anyone with the image link/)).toBeTruthy();
    await user.upload(screen.getByLabelText("Upload images"), file);
    expect(screen.queryByAltText("Post attachment")).toBeNull();
    releasePublish(
      jsonResponse({
        data: postRecord({ status: "published", imageUrl: null }),
        publishResults: { linkedin: confirmedLinkedIn },
      }),
    );

    await waitFor(() => {
      expect(screen.getByText("photo.png")).toBeTruthy();
    });
    await waitFor(() => {
      const patches = fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "PATCH");
      expect(patches.length).toBeGreaterThan(0);
      const saved = JSON.parse(String((patches.at(-1)?.[1] as RequestInit).body));
      expect(saved.imageUrl).toBe("https://cdn.example/photo.png");
    });
    expect(fetchMock.mock.calls.filter(([input]) => String(input).includes("/publish"))).toHaveLength(1);
  });

  it("creates one post when a delayed save overlaps typing, AI, and an image", async () => {
    const user = userEvent.setup();
    vi.mocked(uploadPostImageViaR2).mockResolvedValue("https://cdn.example/photo.png");
    let releaseSave: (response: Response) => void = () => undefined;
    let releaseAi: (response: Response) => void = () => undefined;
    const pendingSave = new Promise<Response>((resolve) => {
      releaseSave = resolve;
    });
    const pendingAi = new Promise<Response>((resolve) => {
      releaseAi = resolve;
    });
    let persisted = postRecord({ content: "Hello newer", platforms: [] });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/api/templates")) return templatesResponse();
      if (url.endsWith("/api/posts") && method === "POST") return pendingSave;
      if (url.includes("/api/ai/generate-post")) return pendingAi;
      if (url.endsWith(`/api/posts/${postId}`) && method === "PATCH") {
        const body = JSON.parse(String(init?.body)) as { rawContent?: string; imageUrl?: string };
        persisted = postRecord({
          content: body.rawContent,
          excerpt: body.rawContent,
          imageUrl: body.imageUrl,
          platforms: [],
        });
        return jsonResponse({ data: persisted });
      }
      if (url.endsWith(`/api/posts/${postId}`) && method === "GET") return jsonResponse({ data: persisted });
      throw new Error(`Unexpected fetch ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const view = render(<EditPostClient {...props} />);
    await user.type(await screen.findByLabelText("Title"), "Draft");
    await user.type(screen.getByLabelText("Content"), "Hello");
    await user.click(screen.getByRole("button", { name: "Save Draft" }));
    await user.type(screen.getByLabelText("Content"), " newer");
    await user.click(screen.getByRole("button", { name: "Generate versions" }));
    const file = new File(["img"], "photo.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Upload images"), file);

    releaseSave(jsonResponse({ data: postRecord({ platforms: [] }) }, 201));
    await waitFor(() => {
      expect((screen.getByLabelText("Content") as HTMLTextAreaElement).value).toBe("Hello newer");
    });
    releaseAi(jsonResponse({ data: { linkedin: "STALE AI" } }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Generate versions" })).toBeTruthy();
    });
    expect((screen.getByLabelText("Edit LinkedIn content") as HTMLTextAreaElement).value).not.toBe("STALE AI");
    expect(fetchMock.mock.calls.filter(([input, init]) => {
      return String(input).endsWith("/api/posts") && (init as RequestInit | undefined)?.method === "POST";
    })).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Save Draft" }));
    await waitFor(() => {
      const patches = fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "PATCH");
      expect(patches.length).toBeGreaterThan(0);
      const saved = JSON.parse(String((patches.at(-1)?.[1] as RequestInit).body));
      expect(saved.rawContent).toBe("Hello newer");
      expect(saved.imageUrl).toBe("https://cdn.example/photo.png");
    });

    view.unmount();
    nav.query = `id=${postId}`;
    render(<EditPostClient {...props} />);
    await waitFor(() => {
      expect((screen.getByLabelText("Content") as HTMLTextAreaElement).value).toBe("Hello newer");
    });
    expect(document.body.innerHTML).toContain("https://cdn.example/photo.png");
  });

  it("retries only failed destinations after reload using the same publication request id", async () => {
    const user = userEvent.setup();
    const publicationRequestId = "22222222-2222-4222-8222-222222222222";
    nav.query = `id=${postId}`;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/api/templates")) return templatesResponse();
      if (url.endsWith(`/api/posts/${postId}`) && method === "GET") {
        return jsonResponse({
          data: postRecord({
            status: "published",
            platforms: [{ name: "linkedin", content: "Hello" }],
            publication: {
              publicationRequestId,
              retryFailedEligible: true,
              destinations: [
                { platform: "linkedin", outcome: "failed", evidence: "durable", errorMessage: "down" },
              ],
            },
          }),
        });
      }
      if (url.includes("/publish") && method === "POST") {
        const body = JSON.parse(String(init?.body));
        return jsonResponse({
          data: postRecord({
            status: "published",
            publication: {
              publicationRequestId: body.publicationRequestId,
              retryFailedEligible: false,
              destinations: [
                { platform: "linkedin", outcome: "confirmed", evidence: "durable" },
              ],
            },
          }),
          publicationRequestId: body.publicationRequestId,
          publishResults: { linkedin: confirmedLinkedIn },
        });
      }
      if (method === "PATCH") {
        return jsonResponse({
          data: postRecord({
            content: "Hello",
            platforms: [{ name: "linkedin", content: "Hello" }],
          }),
        });
      }
      throw new Error(`Unexpected fetch ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<EditPostClient {...props} />);
    await screen.findByText("Delivery status");
    await user.click(screen.getByRole("button", { name: "Retry failed destinations" }));
    await user.click(screen.getByRole("button", { name: "Publish now" }));

    await waitFor(() => {
      const publishCall = fetchMock.mock.calls.find(([input]) => String(input).includes("/publish"));
      expect(publishCall).toBeTruthy();
      const publishBody = JSON.parse(String((publishCall?.[1] as RequestInit).body));
      expect(publishBody.publicationRequestId).toBe(publicationRequestId);
      expect(publishBody.publishTo).toEqual(["linkedin"]);
    });
    expect(fetchMock.mock.calls.filter(([input]) => String(input).includes("/publish"))).toHaveLength(1);
  });

  it("keeps typed content when an older linked template arrives after the first page", async () => {
    const id = "33333333-3333-4333-8333-333333333333";
    nav.query = `template=${id}`;
    const user = userEvent.setup();
    let resolveTemplate!: (response: Response) => void;
    const pending = new Promise<Response>(resolve => { resolveTemplate = resolve; });
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      if (String(input) === `/api/templates/${id}`) return pending;
      if (String(input).startsWith("/api/templates?")) return templatesResponse();
      throw new Error("Unexpected request");
    });
    render(<EditPostClient {...props} />);
    const source = await screen.findByLabelText("Content") as HTMLTextAreaElement;
    await user.type(source, "My own notes");
    resolveTemplate(jsonResponse({data: { id, name: "Older template", content: "Use a short opening" }}));
    await screen.findByRole("option", {name: "Older template"});
    expect((screen.getByLabelText("Template for AI formatting") as HTMLSelectElement).value).toBe(id);
    expect(source.value).toBe("My own notes");
  });

  it("does not call AI generation when the selected template exceeds the prompt cap", async () => {
    const user = userEvent.setup();
    const hugeId = "33333333-3333-4333-8333-333333333333";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/api/templates")) {
        return jsonResponse({
          data: [
            {
              id: hugeId,
              name: "Legacy huge",
              description: "",
              category: "Test",
              content: "h".repeat(5000),
              platforms: ["linkedin"],
              createdAt: new Date().toISOString(),
              isSystem: false,
            },
          ],
          meta: { limit: 100, offset: 0, total: 1, hasMore: false },
        });
      }
      if (url.includes("/api/ai/generate-post")) {
        throw new Error("AI should not be called");
      }
      if (url.endsWith("/api/posts") && method === "POST") {
        return jsonResponse({ data: postRecord() }, 201);
      }
      throw new Error(`Unexpected fetch ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<EditPostClient {...props} />);
    await user.type(await screen.findByLabelText("Title"), "Topic");
    await user.type(screen.getByLabelText("Content"), "Body");
    const select = await screen.findByLabelText("Template for AI formatting");
    await user.selectOptions(select, hugeId);
    await user.click(screen.getByRole("button", { name: "Generate versions" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/5,000 characters/));
    });
    expect(
      fetchMock.mock.calls.some(([u]) => String(u).includes("/api/ai/generate-post")),
    ).toBe(false);
  });
});
