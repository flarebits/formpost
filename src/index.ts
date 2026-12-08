import { fitText } from "@sdxc/messaging";
import { env } from "cloudflare:workers";
import { parseBody } from "./lib/body.ts";
import { loadForm, type Form } from "./lib/config.ts";
import { originAllowed } from "./lib/origin.ts";
import { respond } from "./lib/respond.ts";
import { turnstileOk } from "./lib/turnstile.ts";
import type { Submission } from "./notify/index.ts";
import { isAddress } from "./notify/url.ts";

// raw cap stays, a truncated JSON/multipart body can't be parsed.
const MAX_BYTES = 1024 * 1024;
// Past these, fields are dropped and values cut rather than rejected.
const MAX_FIELDS = 50;
const MAX_NAME = 100;
const MAX_VALUE = 4000;

export default {
  async fetch(req: Request): Promise<Response> {
    const id = /^\/send\/([\w-]{1,64})\/?$/.exec(new URL(req.url).pathname)?.[1];
    if (!id || (req.method !== "POST" && req.method !== "OPTIONS")) return respond(req, 404, "not found");

    let form: Form | null;
    try {
      form = await loadForm(env.FLAREBITS_FORMPOST, id);
    } catch (e) {
      console.error(`form ${id} misconfigured: ${(e as Error).message}`);
      return respond(req, 500, "form misconfigured");
    }
    if (!form) return respond(req, 404, "not found");

    const origin = req.headers.get("origin") ?? URL.parse(req.headers.get("referer") ?? "")?.origin;
    if (!origin || !originAllowed(origin, form.origins)) return respond(req, 403, "origin not allowed");
    const cors = { "access-control-allow-origin": origin, vary: "origin" };
    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: { ...cors, "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type, accept", "access-control-max-age": "86400" },
      });
    }

    const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
    if (!(await env.RATE_LIMITER.limit({ key: `${ip}:${id}` })).success) return respond(req, 429, "too many requests", cors);

    if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return respond(req, 413, "too large", cors);
    const body = await req.arrayBuffer();
    if (body.byteLength > MAX_BYTES) return respond(req, 413, "too large", cors);
    const fields = await parseBody(body, req.headers.get("content-type") ?? "").catch(() => null);
    if (!fields) return respond(req, 400, "invalid body", cors);
    const get = (name: string) => fields.find(([k]) => k === name)?.[1];

    // Honeypot: pretend success so bots learn nothing.
    const trap = form.honeypot ?? "_gotcha";
    if (get(trap)) return respond(req, 200, null, cors, form.redirect);

    const missing = (form.required ?? []).filter((k) => !get(k)?.trim());
    if (missing.length) return respond(req, 400, `missing fields: ${missing.join(", ")}`, cors);

    const turnstileSecret = form.turnstile === false ? undefined : form.turnstile || (env as { DEFAULT_TURNSTILE_SECRET?: string }).DEFAULT_TURNSTILE_SECRET;
    if (turnstileSecret && !(await turnstileOk(turnstileSecret, get("cf-turnstile-response"), ip))) {
      return respond(req, 403, "captcha failed", cors);
    }

    const email = get("email");
    const sub: Submission = {
      subject: form.subject ?? `Submission: ${id}`,
      fields: fields
        .filter(([k]) => !k.startsWith("_") && k !== trap && k !== "cf-turnstile-response")
        .slice(0, MAX_FIELDS)
        .map(([k, v]): [string, string] => [fitText(k, MAX_NAME), fitText(v, MAX_VALUE)]),
      meta: form.meta === false ? undefined : meta(req, ip),
      replyTo: email && isAddress(email) ? email : undefined,
    };
    const results = await Promise.allSettled(form.targets.map((t) => t.send(sub)));
    results.forEach((r, i) => {
      if (r.status === "rejected") console.error(`form ${id}: ${form.targets[i]!.scheme} failed: ${r.reason?.message ?? r.reason}`);
    });
    if (results.every((r) => r.status === "rejected")) return respond(req, 502, "delivery failed", cors);
    return respond(req, 200, null, cors, form.redirect);
  },
};

/** Request facts the visitor didn't type: "<IP> <City>, <Country>", then the User-Agent on its own line. Empty parts are dropped. */
function meta(req: Request, ip: string): string {
  const cf = req.cf as IncomingRequestCfProperties | undefined;
  const place = [cf?.city, cf?.country].filter(Boolean).join(", ");
  return [[ip, place].filter(Boolean).join(" "), req.headers.get("user-agent")].filter(Boolean).join("\n");
}
