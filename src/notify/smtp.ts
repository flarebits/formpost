import { WorkerMailer } from "worker-mailer";
import { asText, unthreaded, type Submission } from "./message.ts";
import { addresses, bool, isAddress, userinfo, type Query } from "./url.ts";

type AuthType = "plain" | "login" | "cram-md5";
const AUTH: Record<string, AuthType | null> = { plain: "plain", login: "login", crammd5: "cram-md5", none: null };
const ENCRYPTION = ["auto", "implicittls", "explicittls", "none"];

/** smtp://[user:pass@]host[:port]/?from=…&to=a,b&auth=…&encryption=…&usestarttls=… */
export function parse(u: URL, q: Query) {
  // defaults to 587 not shoutrrr's 25, Workers block outbound port 25.
  const port = Number(u.port || 587);
  if (port === 25) throw new Error("port 25 is blocked on Workers, use 587 or 465");
  const encryption = (q.get("encryption") ?? "auto").toLowerCase();
  if (!ENCRYPTION.includes(encryption)) throw new Error(`unknown encryption '${encryption}'`);
  const auth = q.get("auth")?.toLowerCase();
  if (auth !== undefined && !(auth in AUTH)) throw new Error(`unknown auth '${auth}'`);
  const from = q.get("from") ?? "";
  if (!u.hostname || !isAddress(from)) throw new Error("host and a valid 'from' are required");
  const secure = encryption === "implicittls" || (encryption === "auto" && port === 465);
  const { user, pass } = userinfo(u);
  return {
    host: u.hostname,
    port,
    secure,
    startTls: !secure && encryption !== "none" && bool(q.get("usestarttls"), true),
    credentials: user && auth !== "none" ? { username: user, password: pass } : undefined,
    // worker-mailer only uses methods listed here, so omitted auth = let the server pick from all.
    authType: auth ? (AUTH[auth] ?? undefined) : (["plain", "login", "cram-md5"] satisfies AuthType[]),
    from,
    to: addresses(q),
  };
}

export async function send(c: ReturnType<typeof parse>, sub: Submission) {
  const { host, port, secure, startTls, credentials, authType } = c;
  await WorkerMailer.send(
    { host, port, secure, startTls, credentials, authType },
    { from: c.from, to: c.to, reply: sub.replyTo, subject: sub.subject, text: asText(sub), headers: unthreaded() },
  );
}
