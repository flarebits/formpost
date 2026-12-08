import type { Severity } from "@sdxc/messaging";
import { Opsgenie, type OpsgenieResponder } from "@sdxc/messaging/opsgenie";
import { deliver, type Submission } from "./message.ts";
import { list, type Query } from "./url.ts";

// @sdxc picks the alert priority from severity: info P5, warning P3, critical P1.
const SEVERITY: Record<string, Severity> = { p1: "critical", p2: "critical", p3: "warning" };
const HOSTS = { "api.opsgenie.com": "us", "api.eu.opsgenie.com": "eu" } as const;
const RESPONDERS = ["team", "user", "escalation", "schedule"];

/** opsgenie://[api.opsgenie.com|api.eu.opsgenie.com]/API_KEY?responders=team:ops,user:a@b.com&tags=a,b&source=…&priority=P1..P5 */
export function parse(u: URL, q: Query) {
  const apiKey = u.pathname.slice(1);
  const host = (u.hostname || "api.opsgenie.com") as keyof typeof HOSTS;
  if (!apiKey) throw new Error("expected opsgenie://[HOST]/API_KEY");
  if (!(host in HOSTS)) throw new Error(`unsupported host '${host}'`);
  const responders = list(q.get("responders")).map((r): OpsgenieResponder => {
    const [type = "", id] = r.split(":");
    if (!RESPONDERS.includes(type) || !id) throw new Error(`responder '${r}' must be team|user|escalation|schedule:NAME`);
    return type === "user" ? { type, username: id } : { type: type as OpsgenieResponder["type"], name: id };
  });
  return {
    apiKey,
    region: HOSTS[host],
    responders,
    tags: list(q.get("tags")),
    source: q.get("source"),
    severity: SEVERITY[q.get("priority")?.toLowerCase() ?? ""] ?? "info",
  };
}

export const send = ({ severity, ...opts }: ReturnType<typeof parse>, sub: Submission) => deliver(new Opsgenie(opts), sub, severity);
