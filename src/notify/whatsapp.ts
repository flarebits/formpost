import { fitText } from "@sdxc/messaging";
import { WhatsAppCloud } from "@sdxc/messaging/whatsapp";
import { asText, deliver, type Submission } from "./message.ts";
import { list, userinfo, type Query } from "./url.ts";

/**
 * whatsapp://ACCESS_TOKEN@PHONE_NUMBER_ID/?to=447700900000,…&template=NAME&language=en
 * Not in shoutrrr. The approved template's body gets {{1}} = subject, {{2}} = the submitted fields.
 */
export function parse(u: URL, q: Query) {
  const accessToken = userinfo(u).user;
  const to = list(q.get("to"));
  const name = q.get("template");
  if (!accessToken || !u.hostname || !to.length || !name) {
    throw new Error("expected whatsapp://ACCESS_TOKEN@PHONE_NUMBER_ID/?to=…&template=…");
  }
  return { accessToken, phoneNumberId: u.hostname, to, name, language: q.get("language") ?? "en" };
}

export async function send({ to, name, language, ...opts }: ReturnType<typeof parse>, sub: Submission) {
  // Meta rejects a filled template body over 1024 chars; 800 leaves room for the template's own text, raise if yours is short.
  const template = { name, language, parameters: () => [fitText(sub.subject, 100), fitText(asText(sub), 800)] };
  await Promise.all(to.map((n) => deliver(new WhatsAppCloud({ ...opts, to: n, template }), sub)));
}
