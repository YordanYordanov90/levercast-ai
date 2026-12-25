import { z } from "zod";

import { TWITTER_TEXT_MAX } from "@/lib/platforms/text-limits";

const twitterTweetResponseSchema = z.object({
  data: z.object({
    id: z.string(),
    text: z.string().optional(),
  }).optional(),
});

export async function postTweet(arg: { accessToken: string; text: string }) {
  const text = arg.text.trim();
  if (!text) throw new Error("Tweet text is empty");
  if (text.length > TWITTER_TEXT_MAX) {
    throw new Error(`Tweet text must be at most ${TWITTER_TEXT_MAX} characters.`);
  }

  const res = await fetch("https://api.twitter.com/2/tweets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${arg.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text }),
  });

  if (!res.ok) {
    await res.text().catch(() => "");
    throw new Error("Twitter publish failed");
  }

  const json = await res.json();
  const parseResult = twitterTweetResponseSchema.safeParse(json);
  if (!parseResult.success || !parseResult.data.data?.id) {
    throw new Error("Twitter publish failed");
  }

  return { id: parseResult.data.data.id } as const;
}

