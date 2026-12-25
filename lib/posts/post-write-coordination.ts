/**
 * Optional await points for API route tests that interleave PATCH and publish.
 * Not set in production unless a test configures it.
 */
let afterPatchRowLoad: (() => Promise<void>) | undefined;

export function setAfterPatchRowLoadGate(gate: (() => Promise<void>) | undefined) {
  afterPatchRowLoad = gate;
}

export async function afterPatchRowLoaded(): Promise<void> {
  if (afterPatchRowLoad) await afterPatchRowLoad();
}