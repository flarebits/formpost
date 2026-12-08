import { SlackBot, SlackWebhook } from "@sdxc/messaging/slack";
import { checked, deliver, type Submission } from "./message.ts";
import { userinfo } from "./url.ts";

/**
 * slack://hook:WORKSPACE-ID-TOKEN@webhook → https://hooks.slack.com/services/WORKSPACE/ID/TOKEN
 * slack://xoxb:REST-OF-TOKEN@CHANNEL → chat.postMessage as a bot
 * slack://WORKSPACE/ID/TOKEN (legacy) → incoming webhook
 */
export function parse(u: URL): { token: string; channel: string } | { url: string } {
  const { user, pass } = userinfo(u);
  if (user === "xoxb") {
    if (!pass || !u.hostname) throw new Error("expected slack://xoxb:TOKEN@CHANNEL");
    return { token: `xoxb-${pass}`, channel: u.hostname };
  }
  const parts = user === "hook" ? pass.split("-") : [u.hostname, ...u.pathname.split("/").filter(Boolean)];
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new Error("expected slack://hook:WORKSPACE-ID-TOKEN@webhook or slack://xoxb:TOKEN@CHANNEL");
  }
  return { url: checked(SlackWebhook.check(`https://hooks.slack.com/services/${parts.join("/")}`)).href };
}

export const send = (c: ReturnType<typeof parse>, sub: Submission) =>
  deliver("token" in c ? new SlackBot(c) : new SlackWebhook(c), sub);
