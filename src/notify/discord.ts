import { DiscordWebhook } from "@sdxc/messaging/discord";
import { checked, deliver, type Submission } from "./message.ts";
import { userinfo, type Query } from "./url.ts";

/** discord://TOKEN@WEBHOOK_ID[?thread_id=…] → https://discord.com/api/webhooks/WEBHOOK_ID/TOKEN */
export function parse(u: URL, q: Query) {
  const token = userinfo(u).user;
  if (!token || !u.hostname) throw new Error("expected discord://TOKEN@WEBHOOK_ID");
  const url = checked(DiscordWebhook.check(`https://discord.com/api/webhooks/${u.hostname}/${token}`)).href;
  return { url, threadId: q.get("thread_id") };
}

export const send = (c: ReturnType<typeof parse>, sub: Submission) => deliver(new DiscordWebhook(c), sub);
