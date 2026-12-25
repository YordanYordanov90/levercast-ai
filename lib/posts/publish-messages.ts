import type { PlatformId } from "@/components/platform/PlatformToggle";
import type { PublishResults } from "@/lib/validations/publish-response";

function platformLabel(platform: PlatformId) {
  return platform === "linkedin" ? "LinkedIn" : "Twitter / X";
}

export function publishToastMessage(
  accounts: PlatformId[],
  results: PublishResults,
): { variant: "success" | "error" | "warning"; message: string } {
  const confirmed = accounts.filter((platform) => results[platform]?.ok === true);
  const failed = accounts.filter((platform) => {
    const result = results[platform];
    return !result || (!result.ok && result.outcome === "failed");
  });
  const uncertain = accounts.filter((platform) => {
    const result = results[platform];
    return result && !result.ok && (result.outcome === "uncertain" || result.outcome === "blocked");
  });
  const inProgress = accounts.filter((platform) => {
    const result = results[platform];
    return result && !result.ok && result.outcome === "in_progress";
  });

  if (failed.length === 0 && uncertain.length === 0 && inProgress.length === 0) {
    return {
      variant: "success",
      message:
        accounts.length === 1
          ? `Published to ${platformLabel(accounts[0])}`
          : "Published to selected platforms",
    };
  }

  const parts: string[] = [];
  if (failed.length > 0) {
    parts.push(
      `Not published to ${failed.map((platform) => platformLabel(platform)).join(" and ")}`,
    );
  }
  if (uncertain.length > 0) {
    parts.push(
      `${uncertain.map((platform) => platformLabel(platform)).join(" and ")} delivery is uncertain — verify on the network before retrying`,
    );
  }
  if (inProgress.length > 0) {
    parts.push(
      `${inProgress.map((platform) => platformLabel(platform)).join(" and ")} is still in progress`,
    );
  }
  if (confirmed.length > 0) {
    parts.push(
      `${confirmed.map((platform) => platformLabel(platform)).join(" and ")} already confirmed for this attempt`,
    );
  }

  return {
    variant: uncertain.length > 0 || inProgress.length > 0 ? "warning" : "error",
    message: parts.join(". "),
  };
}