/** JSON for fetch callers (Accept: application/json), redirect/HTML for plain form posts. */
export function respond(req: Request, status: number, error: string | null, cors: Record<string, string> = {}, redirect?: string) {
  if ((req.headers.get("accept") ?? "").includes("application/json")) {
    return Response.json(error ? { ok: false, error } : { ok: true }, { status, headers: cors });
  }
  const to = error ? null : (redirect ?? req.headers.get("referer"));
  if (to) return new Response(null, { status: 303, headers: { ...cors, location: to } });
  return new Response(`<!doctype html><p>${error ?? "Thanks, your message was sent."}</p>`, {
    status,
    headers: { ...cors, "content-type": "text/html; charset=utf-8" },
  });
}
