import type { Severity } from "@sdxc/messaging";
import { Ntfy } from "@sdxc/messaging/ntfy";
import { checked, deliver, type Submission } from "./message.ts";
import { bool, type Query } from "./url.ts";

// @sdxc picks the ntfy priority from severity: info 3, warning 4, critical 5.
const SEVERITY: Record<string, Severity> = { "5": "critical", max: "critical", urgent: "critical", "4": "warning", high: "warning" };

/** ntfy://[HOST]/[BASE/]TOPIC?token=…&priority=1..5|min..max (host defaults to ntfy.sh) */
export function parse(u: URL, q: Query) {
  const segments = u.pathname.split("/").filter(Boolean);
  const topic = segments.pop();
  if (!topic) throw new Error("expected ntfy://[HOST]/TOPIC");
  if (u.username) throw new Error("basic auth is not supported, use ?token=");
  const scheme = bool(q.get("disabletls"), false) ? "http" : "https";
  const server = checked(Ntfy.check(`${scheme}://${u.host || "ntfy.sh"}/${segments.join("/")}`)).href;
  return { server, topic, token: q.get("token"), severity: SEVERITY[q.get("priority")?.toLowerCase() ?? ""] ?? "info" };
}

export const send = ({ severity, ...opts }: ReturnType<typeof parse>, sub: Submission) => deliver(new Ntfy(opts), sub, severity);
