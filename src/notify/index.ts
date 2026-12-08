import * as cfemail from "./cfemail.ts";
import * as discord from "./discord.ts";
import * as generic from "./generic.ts";
import * as googlechat from "./googlechat.ts";
import type { Submission } from "./message.ts";
import * as ntfy from "./ntfy.ts";
import * as opsgenie from "./opsgenie.ts";
import * as pagerduty from "./pagerduty.ts";
import * as pushover from "./pushover.ts";
import * as slack from "./slack.ts";
import * as smtp from "./smtp.ts";
import * as teams from "./teams.ts";
import * as telegram from "./telegram.ts";
import { query, type Query } from "./url.ts";
import * as webpush from "./webpush.ts";
import * as whatsapp from "./whatsapp.ts";

export type { Submission } from "./message.ts";

type Service = { parse(u: URL, q: Query): unknown; send(config: any, sub: Submission): Promise<void> };

/** One module per scheme; each parses its shoutrrr URL and sends. */
const SERVICES: Record<string, Service> = {
  smtp,
  cfemail,
  pushover,
  discord,
  slack,
  teams,
  googlechat,
  hangouts: googlechat,
  telegram,
  ntfy,
  opsgenie,
  pagerduty,
  whatsapp,
  webpush,
  generic,
  "generic+http": generic,
  "generic+https": generic,
};

export type Target = { scheme: string; config: unknown; send(sub: Submission): Promise<void> };

/** Parses a shoutrrr-style notify URL. Throws on anything invalid so bad KV config fails loudly. */
export function parseTarget(raw: string): Target {
  const u = new URL(raw);
  const scheme = u.protocol.slice(0, -1);
  const svc = SERVICES[scheme];
  if (!svc) throw new Error(`unsupported scheme '${scheme}'`);
  const q = query(u);
  let config: unknown;
  try {
    config = svc.parse(u, q);
  } catch (e) {
    throw new Error(`${scheme}: ${(e as Error).message}`);
  }
  // ?title= / ?subject= overrides the form subject for this target.
  const subject = q.get("subject");
  return { scheme, config, send: (sub) => svc.send(config, subject ? { ...sub, subject } : sub) };
}
