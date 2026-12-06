import { GRAPH, callJson } from "./http";
import { NotConnectedError } from "./types";

/**
 * REAL adapter: replies on Messenger, Instagram Direct and comments (Facebook Login for Business path,
 * Page token). Type-checked only until App Review grants pages_messaging, instagram_manage_messages,
 * instagram_manage_comments and pages_manage_engagement.
 *
 *   Messenger / IG Direct: POST /{page-id}/messages
 *     { recipient: { id: PSID | IGSID }, messaging_type: "RESPONSE", message: { text } }
 *     Only inside the standard messaging window (24 h; up to 7 days after a click-to-message ad).
 *   Comment reply:  Instagram POST /{ig-comment-id}/replies { message }
 *                   Facebook  POST /{comment-id}/comments  { message }
 */

export type MetaMessagingCredentials = { pageId: string; pageAccessToken: string };

export type ReplyTarget =
  | { kind: "dm"; channel: "facebook" | "instagram_dm"; recipientId: string }
  | { kind: "comment"; channel: "facebook" | "instagram_comment"; commentId: string };

export function messageBody(recipientId: string, text: string) {
  return { recipient: { id: recipientId }, messaging_type: "RESPONSE", message: { text } };
}

export class MetaMessaging {
  constructor(private creds: MetaMessagingCredentials | null) {}

  private need() {
    if (!this.creds) throw new NotConnectedError("Facebook/Instagram messages");
    return this.creds;
  }

  async reply(target: ReplyTarget, text: string): Promise<{ id: string }> {
    const c = this.need();
    const token = c.pageAccessToken;
    if (target.kind === "dm") {
      const r = await callJson<{ message_id?: string }>("Meta", `${GRAPH}/${c.pageId}/messages`, {
        token,
        bearer: false,
        body: messageBody(target.recipientId, text),
      });
      return { id: r.message_id ?? "" };
    }
    const edge = target.channel === "instagram_comment" ? "replies" : "comments";
    const r = await callJson<{ id: string }>("Meta", `${GRAPH}/${target.commentId}/${edge}`, {
      token,
      bearer: false,
      body: { message: text },
    });
    return { id: r.id };
  }
}
