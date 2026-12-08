import { TelegramBot } from "@sdxc/messaging/telegram";
import { deliver, type Submission } from "./message.ts";
import { list, userinfo, type Query } from "./url.ts";

/** telegram://BOT_ID:SECRET@telegram?chats=CHAT_ID[:THREAD_ID],@channel */
export function parse(u: URL, q: Query) {
  const { user, pass } = userinfo(u);
  const chats = list(q.get("chats")).map((c) => {
    const [chatId = "", thread] = c.split(":");
    return { chatId, messageThreadId: thread ? Number(thread) : undefined };
  });
  if (!user || !pass || !chats.length) throw new Error("expected telegram://TOKEN@telegram?chats=CHAT_ID");
  return { token: `${user}:${pass}`, chats };
}

export async function send({ token, chats }: ReturnType<typeof parse>, sub: Submission) {
  await Promise.all(chats.map((c) => deliver(new TelegramBot({ token, ...c }), sub)));
}
