import { GoogleChatWebhook } from "@sdxc/messaging/google-chat";
import { checked, deliver, type Submission } from "./message.ts";

/** googlechat://chat.googleapis.com/v1/spaces/SPACE/messages?key=…&token=… (also hangouts://; host optional) */
export function parse(u: URL) {
  return { url: checked(GoogleChatWebhook.check(`https://${u.host || "chat.googleapis.com"}${u.pathname}${u.search}`)).href };
}

export const send = (c: ReturnType<typeof parse>, sub: Submission) => deliver(new GoogleChatWebhook(c), sub);
