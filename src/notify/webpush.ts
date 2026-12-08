import { BrowserPush } from "@sdxc/messaging/web-push";
import { WebPush } from "@sdxc/web-push";
import { deliver, type Submission } from "./message.ts";
import type { Query } from "./url.ts";

/**
 * webpush://?endpoint=<enc. subscription endpoint>&p256dh=…&auth=…&vapidpublic=…&vapidprivate=…&vapidsubject=mailto:you@x.com
 * Not in shoutrrr. Pushes to one browser subscription, signed with your VAPID key pair.
 */
export function parse(_u: URL, q: Query) {
  const [endpoint, p256dh, auth, publicKey, privateKey, subject] = [
    "endpoint", "p256dh", "auth", "vapidpublic", "vapidprivate", "vapidsubject",
  ].map((k) => q.get(k));
  if (!endpoint || !p256dh || !auth || !publicKey || !privateKey || !subject) {
    throw new Error("needs endpoint, p256dh, auth, vapidpublic, vapidprivate and vapidsubject");
  }
  return { vapid: { publicKey, privateKey, subject }, subscription: { endpoint, keys: { p256dh, auth } } };
}

export const send = ({ vapid, subscription }: ReturnType<typeof parse>, sub: Submission) =>
  deliver(new BrowserPush({ push: new WebPush({ vapid }), subscription }), sub);
