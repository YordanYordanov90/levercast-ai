import { afterEach, beforeEach, vi } from "vitest";

function blockedFetch(): never {
  throw new Error(
    "Unexpected outbound fetch in tests. Mock fetch, stub the provider module, or disable the code path that performs HTTP.",
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", blockedFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});