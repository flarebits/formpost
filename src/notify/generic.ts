import { Webhook } from "@sdxc/messaging/webhook";
import { asText, checked, deliver, type Submission } from "./message.ts";
import { bool, rawQuery, userinfo, type Query } from "./url.ts";

const RESERVED = ["contenttype", "disabletls", "messagekey", "method", "skiptlsverify", "template", "title", "subject", "titlekey", "secret"];

/**
 * generic://HOST/PATH (https), generic+https://… or generic+http://… with shoutrrr semantics:
 * ?@Header=value adds a header, ?$key=value adds a JSON field (template=json), __name escapes a reserved name,
 * any other param is forwarded to the target. ?secret=whsec_… instead sends a signed Standard Webhooks JSON POST.
 */
export function parse(u: URL, q: Query) {
  const transport = u.protocol.slice(0, -1).split("+")[1] ?? (bool(q.get("disabletls"), false) ? "http" : "https");
  const url = new URL(`${transport}://${u.host}${u.pathname}`);
  const headers: Record<string, string> = {};
  const extra: Record<string, string> = {};
  for (const [k, v] of rawQuery(u)) {
    if (k.startsWith("@")) headers[k.slice(1)] = v;
    else if (k.startsWith("$")) extra[k.slice(1)] = v;
    else if (!RESERVED.includes(k.toLowerCase())) url.searchParams.append(k.startsWith("__") ? k.slice(2) : k, v);
  }
  const { user, pass } = userinfo(u);
  if (user) headers.authorization = `Basic ${btoa(`${user}:${pass}`)}`;

  const secret = q.get("secret");
  if (secret) return { url: checked(Webhook.check(url.href)).href, secret };
  const json = q.get("template")?.toLowerCase() === "json";
  return {
    url: url.href,
    method: (q.get("method") ?? "POST").toUpperCase(),
    headers: { "content-type": q.get("contenttype") ?? (json ? "application/json" : "text/plain"), ...headers },
    json,
    extra,
    titleKey: q.get("titlekey") ?? "title",
    messageKey: q.get("messagekey") ?? "message",
  };
}

export async function send(c: ReturnType<typeof parse>, sub: Submission) {
  if ("secret" in c && c.secret) return deliver(new Webhook({ url: c.url, secret: c.secret }), sub);
  const text = asText(sub);
  const body = c.json ? JSON.stringify({ [c.titleKey]: sub.subject, [c.messageKey]: text, ...c.extra }) : text;
  const res = await fetch(c.url, { method: c.method, headers: c.headers, body: c.method === "GET" ? undefined : body });
  if (!res.ok) throw new Error(`${new URL(c.url).host} answered ${res.status}`);
}
