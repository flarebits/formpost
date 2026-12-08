import type { Severity } from "@sdxc/messaging";
import { PagerDuty } from "@sdxc/messaging/pagerduty";
import { deliver, type Submission } from "./message.ts";
import type { Query } from "./url.ts";

// PagerDuty's "error" has no @sdxc severity, it is sent as critical.
const SEVERITY: Record<string, Severity> = { critical: "critical", error: "critical", warning: "warning", info: "info" };

/** pagerduty://[events.pagerduty.com]/INTEGRATION_KEY?severity=info|warning|error|critical&source=… */
export function parse(u: URL, q: Query) {
  const routingKey = u.pathname.slice(1);
  if (!routingKey) throw new Error("expected pagerduty:///INTEGRATION_KEY");
  if (u.hostname && u.hostname !== "events.pagerduty.com") throw new Error(`unsupported host '${u.hostname}'`);
  const severity = SEVERITY[(q.get("severity") ?? "info").toLowerCase()];
  if (!severity) throw new Error("severity must be info|warning|error|critical");
  return { routingKey, source: q.get("source"), severity };
}

export const send = ({ severity, ...opts }: ReturnType<typeof parse>, sub: Submission) => deliver(new PagerDuty(opts), sub, severity);
