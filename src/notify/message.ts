import type { Destination, Severity } from "@sdxc/messaging";
import { isFailure, type Result } from "@sdxc/result";

/** `meta` is a plain block shown after the fields, separated by a blank line. */
export type Submission = { subject: string; fields: [string, string][]; meta?: string; replyTo?: string };

export const asText = (s: Submission) => [s.fields.map(([k, v]) => `${k}: ${v}`).join("\n"), s.meta].filter(Boolean).join("\n\n");

/** A never-matching References header, so Gmail doesn't thread same-subject submissions together. */
export const unthreaded = () => ({ References: `<${crypto.randomUUID()}@formpost>` });

/** Escapes every ASCII punctuation mark so visitor input shows as typed in portable Markdown. */
const md = (t: string) => t.replace(/[!-/:-@[-`{-~]/g, "\\$&");

/**
 * Sends a submission through an @sdxc/messaging destination; throws its error on failure.
 * Written as one Markdown text rather than `fields`, since providers draw text above fields and meta goes last.
 */
export async function deliver(dest: Destination, sub: Submission, severity: Severity = "info") {
  const sent = await dest.send({
    title: sub.subject,
    severity,
    text: [sub.fields.map(([k, v]) => `**${md(k)}**: ${md(v)}`).join("\n"), sub.meta && md(sub.meta)].filter(Boolean).join("\n\n"),
    data: Object.fromEntries(sub.fields),
    timestamp: new Date(),
  });
  if (isFailure(sent)) throw sent.error;
}

/** Unwraps a provider's static `check()` so a bad URL fails at config-parse time. */
export function checked<T>(r: Result<T, Error>): T {
  if (isFailure(r)) throw new Error(r.error.message);
  return r.data;
}
