import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import examples from "../.dev.example.json";
import worker from "../src/index.ts";
import { loadForm } from "../src/lib/config.ts";
import { originAllowed } from "../src/lib/origin.ts";
import { parseTarget } from "../src/notify/index.ts";
import { isAddress } from "../src/notify/url.ts";

const cfg = (url: string) => parseTarget(url).config;

describe("parseTarget", () => {
  it("smtp with shoutrrr aliases and plus-tags", () => {
    expect(cfg("smtp://me%40x.com:p%40ss@smtp.x.com/?FromAddress=forms@x.com&toaddresses=a+tag@x.com,b@x.com")).toMatchObject({
      host: "smtp.x.com", port: 587, secure: false, startTls: true,
      credentials: { username: "me@x.com", password: "p@ss" }, from: "forms@x.com", to: ["a+tag@x.com", "b@x.com"],
      authType: ["plain", "login", "cram-md5"],
    });
    expect(cfg("smtp://u:p@h.com/?from=a@x.com&to=b@x.com&auth=login")).toMatchObject({ authType: "login" });
  });
  it("smtp 465 means implicit TLS; port 25 and missing 'to' rejected", () => {
    expect(cfg("smtp://h.com:465/?from=a@x.com&to=b@x.com")).toMatchObject({ secure: true, startTls: false });
    expect(() => parseTarget("smtp://h.com:25/?from=a@x.com&to=b@x.com")).toThrow(/port 25/);
    expect(() => parseTarget("smtp://h.com/?from=a@x.com")).toThrow(/'to'/);
  });
  it("cfemail and pushover", () => {
    expect(cfg("cfemail://forms@x.com/?to=me@y.com")).toEqual({ from: "forms@x.com", to: ["me@y.com"] });
    expect(cfg("pushover://shoutrrr:TOK@USR/?devices=a,b&priority=1")).toEqual({ token: "TOK", user: "USR", device: "a,b", critical: true });
  });
  it("chat webhooks map to their real URLs", () => {
    expect(cfg("discord://TOKEN@123456?thread_id=9")).toEqual({ url: "https://discord.com/api/webhooks/123456/TOKEN", threadId: "9" });
    expect(cfg("slack://hook:T000-B000-XXXX@webhook")).toEqual({ url: "https://hooks.slack.com/services/T000/B000/XXXX" });
    expect(cfg("slack://T000/B000/XXXX")).toEqual({ url: "https://hooks.slack.com/services/T000/B000/XXXX" });
    expect(cfg("slack://xoxb:123-456-abc@C001")).toEqual({ token: "xoxb-123-456-abc", channel: "C001" });
    expect(cfg("googlechat://chat.googleapis.com/v1/spaces/S/messages?key=K&token=T")).toEqual({
      url: "https://chat.googleapis.com/v1/spaces/S/messages?key=K&token=T",
    });
    const flow = "https://x.environment.api.powerplatform.com/powerautomate/automations/direct/workflows/abc/triggers/manual/paths/invoke?api-version=1&sig=SIG";
    expect(cfg(`teams://?host=${encodeURIComponent(flow)}`)).toEqual({ url: flow });
  });
  it("telegram, ntfy, opsgenie, pagerduty, whatsapp", () => {
    expect(cfg("telegram://123:ABC@telegram?channels=-100,@news:7")).toEqual({
      token: "123:ABC", chats: [{ chatId: "-100" }, { chatId: "@news", messageThreadId: 7 }],
    });
    expect(cfg("ntfy:///alerts?priority=high")).toMatchObject({ server: "https://ntfy.sh/", topic: "alerts", severity: "warning" });
    expect(cfg("opsgenie://api.eu.opsgenie.com/KEY?responders=team:ops,user:a@b.com&priority=P1")).toMatchObject({
      apiKey: "KEY", region: "eu", severity: "critical", responders: [{ type: "team", name: "ops" }, { type: "user", username: "a@b.com" }],
    });
    expect(cfg("pagerduty:///abc123?severity=error")).toMatchObject({ routingKey: "abc123", severity: "critical" });
    expect(cfg("whatsapp://TOKEN@1055/?to=447700900000&template=new_form")).toMatchObject({ phoneNumberId: "1055", language: "en" });
  });
  it("generic with headers, extras and forwarded params", () => {
    expect(cfg("generic+https://api.x.com/hook?@X-Api-Key=k&template=json&$source=form&foo=bar&__title=t")).toMatchObject({
      url: "https://api.x.com/hook?foo=bar&title=t", json: true, extra: { source: "form" },
      headers: { "content-type": "application/json", "X-Api-Key": "k" },
    });
    expect(cfg("generic://api.x.com/hook?secret=whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw")).toHaveProperty("secret");
  });
  it("addresses reject header/list syntax", () => {
    expect(isAddress("a+tag@b.com")).toBe(true);
    expect(isAddress("x>,<y@z")).toBe(false);
    expect(isAddress("a@b\r\nBcc: c@d")).toBe(false);
  });
  it("whatsapp caps the fields parameter", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ messages: [{ id: "m" }] }));
    await parseTarget("whatsapp://TOKEN@1055/?to=447700900000&template=t").send({ subject: "s", fields: [["message", "x".repeat(5000)]] });
    const body = JSON.parse(String(spy.mock.calls[0]![1]?.body ?? (await (spy.mock.calls[0]![0] as Request).text())));
    expect(body.template.components[0].parameters[1].text.length).toBeLessThanOrEqual(800);
    spy.mockRestore();
  });
  it("unknown scheme and bad URLs throw", () => {
    expect(() => parseTarget("matrix://x@y")).toThrow(/unsupported scheme/);
    expect(() => parseTarget("teams://?host=https://127.0.0.1/hook")).toThrow(/^teams:/);
  });
  it("every .dev.example.json config is valid", async () => {
    for (const [id, cfg] of Object.entries(examples)) {
      await env.FLAREBITS_FORMPOST.put(`ex-${id}`, JSON.stringify(cfg));
      await expect(loadForm(env.FLAREBITS_FORMPOST, `ex-${id}`), id).resolves.not.toBeNull();
    }
  });
});

describe("originAllowed", () => {
  it("bare host also allows www", () => {
    expect(originAllowed("https://example.com", ["example.com"])).toBe(true);
    expect(originAllowed("https://www.example.com", ["example.com"])).toBe(true);
    expect(originAllowed("https://evil-example.com", ["example.com"])).toBe(false);
  });
  it("wildcard subdomains exclude the apex", () => {
    expect(originAllowed("https://a.b.example.com", ["*.example.com"])).toBe(true);
    expect(originAllowed("https://example.com", ["*.example.com"])).toBe(false);
  });
  it("exact origin and *", () => {
    expect(originAllowed("https://app.x.com", ["https://app.x.com"])).toBe(true);
    expect(originAllowed("https://app.x.com:8443", ["https://app.x.com"])).toBe(false);
    expect(originAllowed("http://anything.test", ["*"])).toBe(true);
  });
});

describe("worker", () => {
  const post = (id: string, body: object, origin = "https://example.com") =>
    worker.fetch(
      new Request(`https://relay.test/send/${id}`, {
        method: "POST",
        headers: { origin, accept: "application/json", "content-type": "application/json", "user-agent": "TestUA/1" },
        body: JSON.stringify(body),
        cf: { country: "GB", city: "London" },
      }),
    );
  const seed = (id: string, cfg: object) => env.FLAREBITS_FORMPOST.put(id, JSON.stringify(cfg));
  const valid = { origins: ["example.com"], notify: ["pushover://shoutrrr:TOK@USR"] };
  afterEach(() => vi.restoreAllMocks());

  it("404 for unknown form", async () => {
    expect((await post("nope", {})).status).toBe(404);
  });
  it("500 for invalid config", async () => {
    await seed("bad", { origins: ["example.com"], notify: ["ftp://x"] });
    expect((await post("bad", {})).status).toBe(500);
    await seed("bad2", { ...valid, turnstile: true });
    expect((await post("bad2", {})).status).toBe(500);
  });
  it("missing or empty origins allows any origin", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ status: 1, request: "r" }));
    await seed("o1", { notify: valid.notify, turnstile: false });
    await seed("o2", { ...valid, origins: [], turnstile: false });
    expect((await post("o1", { message: "hi" }, "https://anything.test")).status).toBe(200);
    expect((await post("o2", { message: "hi" }, "https://anything.test")).status).toBe(200);
  });
  it("per-form turnstile secret is enforced", async () => {
    await seed("t1", { ...valid, turnstile: "form-secret" });
    const spy = vi.spyOn(globalThis, "fetch");
    expect((await post("t1", { message: "hi" })).status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
    spy.mockImplementation(async (input) =>
      String(input).includes("siteverify") ? Response.json({ success: true }) : Response.json({ status: 1, request: "r" }),
    );
    expect(await (await post("t1", { message: "hi", "cf-turnstile-response": "tok" })).json()).toEqual({ ok: true });
    expect(String(spy.mock.calls[0]![1]?.body)).toContain("secret=form-secret");
  });
  it("403 for a foreign origin", async () => {
    await seed("c1", valid);
    expect((await post("c1", {}, "https://evil.com")).status).toBe(403);
  });
  it("honeypot pretends success without sending", async () => {
    await seed("c2", valid);
    const spy = vi.spyOn(globalThis, "fetch");
    const res = await post("c2", { _gotcha: "bot", message: "spam" });
    expect(await res.json()).toEqual({ ok: true });
    expect(spy).not.toHaveBeenCalled();
  });
  it("custom honeypot traps bots and is never forwarded", async () => {
    await seed("h1", { ...valid, honeypot: "website" });
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ status: 1, request: "r" }));
    expect(await (await post("h1", { website: "http://spam", message: "x" })).json()).toEqual({ ok: true });
    expect(spy).not.toHaveBeenCalled();
    expect(await (await post("h1", { website: "", message: "hi" })).json()).toEqual({ ok: true });
    const [url, init] = spy.mock.calls[0]!;
    const body = String((url instanceof Request ? await url.text() : init?.body) ?? "");
    expect(body).toContain("hi");
    expect(body).not.toContain("website");
  });
  it("required fields", async () => {
    await seed("r1", { ...valid, required: ["name", "message"] });
    const res = await post("r1", { name: "Ada", message: "  " });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: "missing fields: message" });
  });
  it("delivers to pushover", async () => {
    await seed("c3", valid);
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ status: 1, request: "r" }));
    const res = await post("c3", { name: "Ada", email: "ada@x.com", message: "hi" });
    expect(await res.json()).toEqual({ ok: true });
    const [url, init] = spy.mock.calls[0]!;
    expect(String(url instanceof Request ? url.url : url)).toContain("api.pushover.net");
    const body = String((url instanceof Request ? await url.text() : init?.body) ?? "");
    expect(body).toContain("Ada");
    const message = new URLSearchParams(body).get("message");
    expect(message).toContain("<b>name</b>: Ada");
    expect(message).toMatch(/\n\nunknown London, GB\nTestUA\/1$/);
  });
  it("delivers to a generic JSON webhook", async () => {
    await seed("c5", { origins: ["example.com"], notify: ["generic+https://hook.test/in?template=json&title=Hi"], meta: false });
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok"));
    expect(await (await post("c5", { name: "Ada" })).json()).toEqual({ ok: true });
    const [url, init] = spy.mock.calls[0]!;
    expect(url).toBe("https://hook.test/in");
    expect(JSON.parse(String(init?.body))).toEqual({ title: "Hi", message: "name: Ada" });
  });
  it("oversized submissions are cut, not rejected", async () => {
    await seed("big", { origins: ["example.com"], notify: ["generic+https://hook.test/in?template=json"], meta: false });
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok"));
    const body = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`f${i}`, i ? "v" : "x".repeat(10_000)]));
    expect(await (await post("big", body)).json()).toEqual({ ok: true });
    const lines = JSON.parse(String(spy.mock.calls[0]![1]?.body)).message.split("\n");
    expect(lines).toHaveLength(50);
    expect(lines[0].length).toBeLessThanOrEqual("f0: ".length + 4000);
    expect(lines[0]).toMatch(/…$/);
  });
  it("502 when every target fails", async () => {
    await seed("c4", valid);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ status: 0, errors: ["bad"] }, { status: 400 }));
    expect((await post("c4", { message: "hi" })).status).toBe(502);
  });
});
