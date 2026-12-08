import { Pushover } from "@sdxc/messaging/pushover";
import { deliver, type Submission } from "./message.ts";
import { list, userinfo, type Query } from "./url.ts";

/** pushover://shoutrrr:API_TOKEN@USER_KEY/?devices=a,b&priority=-2..2 */
export function parse(u: URL, q: Query) {
  const token = userinfo(u).pass;
  if (!token || !u.hostname) throw new Error("expected pushover://shoutrrr:TOKEN@USERKEY");
  const priority = Number(q.get("priority") ?? 0);
  if (!Number.isInteger(priority) || priority < -2 || priority > 2) throw new Error("priority must be -2..2");
  return { token, user: u.hostname, device: list(q.get("devices")).join(",") || undefined, critical: priority >= 1 };
}

// @sdxc maps severity to priority 0/1 only, so -2/-1 are sent as 0.
export const send = ({ critical, ...opts }: ReturnType<typeof parse>, sub: Submission) =>
  deliver(new Pushover(opts), sub, critical ? "critical" : "info");
