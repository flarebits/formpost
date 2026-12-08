import { TeamsWorkflow } from "@sdxc/messaging/teams";
import { checked, deliver, type Submission } from "./message.ts";
import type { Query } from "./url.ts";

/** teams://?host=<percent-encoded Power Automate workflow URL> (legacy webhook.office.com connectors are retired) */
export function parse(_u: URL, q: Query) {
  return { url: checked(TeamsWorkflow.check(q.get("host") ?? "")).href };
}

export const send = (c: ReturnType<typeof parse>, sub: Submission) => deliver(new TeamsWorkflow(c), sub);
