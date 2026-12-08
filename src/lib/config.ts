import * as s from "remix/data-schema";
import { url } from "remix/data-schema/checks";
import { parseTarget, type Target } from "../notify/index.ts";

const FormSchema = s.object({
  // missing or empty = any origin
  origins: s.optional(s.array(s.string())),
  notify: s.array(s.string()),
  redirect: s.optional(s.string().pipe(url())),
  subject: s.optional(s.string()),
  // secret key for this form, false = off, missing = DEFAULT_TURNSTILE_SECRET
  turnstile: s.optional(s.union([s.string(), s.literal(false)])),
  // field name that bots fill in; default _gotcha
  honeypot: s.optional(s.string()),
  required: s.optional(s.array(s.string())),
  // false = don't append the sender's IP and User-Agent
  meta: s.optional(s.boolean()),
});

export type Form = {
  origins: string[];
  targets: Target[];
  redirect?: string;
  subject?: string;
  turnstile?: string | false;
  honeypot?: string;
  required?: string[];
  meta?: boolean;
};

/** Loads and validates a form config from KV. null = not found; throws with a reason when invalid. */
export async function loadForm(kv: KVNamespace, id: string): Promise<Form | null> {
  const raw = await kv.get(id, { type: "json", cacheTtl: 60 });
  if (raw === null) return null;
  const parsed = s.parseSafe(FormSchema, raw);
  if (!parsed.success) {
    throw new Error(parsed.issues.map((i) => `${i.path?.join(".") ?? ""}: ${i.message}`).join("; "));
  }
  const { origins, notify, ...rest } = parsed.value;
  if (!notify.length) throw new Error("notify: must not be empty");
  // Never echo the URL itself, it holds credentials.
  const targets = notify.map((n, i) => {
    try {
      return parseTarget(n);
    } catch (e) {
      throw new Error(`notify.${i}: ${(e as Error).message}`);
    }
  });
  return { origins: origins?.length ? origins : ["*"], targets, ...rest };
}
