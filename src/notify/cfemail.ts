import { env } from "cloudflare:workers";
import { asText, unthreaded, type Submission } from "./message.ts";
import { addresses, isAddress, userinfo, type Query } from "./url.ts";

/** cfemail://sender@your-domain/?to=a,b (Cloudflare Email Service `send_email` binding; Free plan = verified recipients only) */
export function parse(u: URL, q: Query) {
  const from = `${userinfo(u).user}@${u.hostname}`;
  if (!isAddress(from)) throw new Error("sender must be cfemail://user@your-domain");
  return { from, to: addresses(q) };
}

export async function send(c: ReturnType<typeof parse>, sub: Submission) {
  await env.EMAIL.send({ from: c.from, to: c.to, replyTo: sub.replyTo, subject: sub.subject, text: asText(sub), headers: unthreaded() });
}
