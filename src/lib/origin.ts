/**
 * `example.com` → example.com and www.example.com (any scheme/port)
 * `*.example.com` → any subdomain, not the apex
 * `https://app.example.com` → exact origin
 * `*` → anything
 */
export function originAllowed(origin: string, patterns: string[]): boolean {
  let o: URL;
  try {
    o = new URL(origin);
  } catch {
    return false;
  }
  const host = o.hostname;
  return patterns.some((raw) => {
    const p = raw.trim().toLowerCase();
    if (p === "*") return true;
    if (p.includes("://")) return URL.parse(p)?.origin === o.origin;
    if (p.startsWith("*.")) return host.endsWith(p.slice(1));
    return host === p || host === `www.${p}`;
  });
}
