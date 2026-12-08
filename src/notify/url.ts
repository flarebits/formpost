/** shoutrrr query aliases, keyed by lower-cased name. */
const ALIASES: Record<string, string> = {
  fromaddress: "from",
  toaddresses: "to",
  title: "subject",
  starttls: "usestarttls",
  channels: "chats",
};
const ADDRESS_KEYS = new Set(["to", "from", "toaddresses", "fromaddress"]);

/** Query pairs with names as written. `+` stays literal in addresses (plus-tags), elsewhere it is a space, as in shoutrrr. */
export function rawQuery(u: URL): [string, string][] {
  return u.search
    .slice(1)
    .split("&")
    .filter(Boolean)
    .map((pair) => {
      const i = pair.indexOf("=");
      const key = decodeURIComponent(i < 0 ? pair : pair.slice(0, i));
      const raw = i < 0 ? "" : pair.slice(i + 1);
      return [key, decodeURIComponent(ADDRESS_KEYS.has(key.toLowerCase()) ? raw : raw.replaceAll("+", " "))];
    });
}

export type Query = Map<string, string>;

/** Case-insensitive params with shoutrrr aliases resolved. */
export const query = (u: URL): Query =>
  new Map(rawQuery(u).map(([k, v]) => [ALIASES[k.toLowerCase()] ?? k.toLowerCase(), v]));

export const list = (v?: string) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const bool = (v: string | undefined, fallback: boolean) => (v === undefined ? fallback : /^(yes|true|1)$/i.test(v));
export const isAddress = (v: string) => /^[^\s@<>,;"()]+@[^\s@<>,;"()]+$/.test(v);
export const userinfo = (u: URL) => ({ user: decodeURIComponent(u.username), pass: decodeURIComponent(u.password) });

export function addresses(q: Query) {
  const to = list(q.get("to"));
  if (!to.length || !to.every(isAddress)) throw new Error("'to' needs one or more valid addresses");
  return to;
}
