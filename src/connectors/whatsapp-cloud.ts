import { GRAPH, callJson } from "./http";
import { NotConnectedError } from "./types";

/**
 * REAL adapter skeleton: WhatsApp Business Cloud API (used by the crm module for replies and
 * broadcasts; lives here because all platform adapters live in src/connectors). Type-checked only.
 *
 *   Send:  POST /{phone-number-id}/messages
 *     free text (only within 24h of the customer's last message):
 *       { messaging_product: "whatsapp", to: "91XXXXXXXXXX", type: "text", text: { body } }
 *     template (broadcasts / outside 24h; template must be pre-approved by Meta):
 *       { messaging_product: "whatsapp", to, type: "template",
 *         template: { name, language: { code: "hi" | "en" }, components: [{ type: "body", parameters: [{ type: "text", text }] }] } }
 *   Receive: Meta calls our webhook (subscribe the WABA to "messages"); verify with the app secret.
 *   Needs whatsapp_business_messaging + whatsapp_business_management, a verified business and a
 *   registered phone number. Marketing templates are billed per conversation (~₹0.8 each in India).
 */

export type WhatsAppCredentials = { accessToken: string; phoneNumberId: string };

export function whatsAppCredentialsFromEnv(): WhatsAppCredentials | null {
  const accessToken = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!accessToken || !phoneNumberId) return null;
  return { accessToken, phoneNumberId };
}

export function whatsAppTemplateBody(to: string, template: string, language: string, params: string[]) {
  return {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: template,
      language: { code: language },
      components: params.length ? [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] : [],
    },
  };
}

export class WhatsAppCloud {
  constructor(private creds: WhatsAppCredentials | null) {}

  private need() {
    if (!this.creds) throw new NotConnectedError("WhatsApp");
    return this.creds;
  }

  async sendText(to: string, body: string): Promise<{ messageId: string }> {
    const c = this.need();
    const r = await callJson<{ messages: { id: string }[] }>("WhatsApp", `${GRAPH}/${c.phoneNumberId}/messages`, {
      token: c.accessToken,
      body: { messaging_product: "whatsapp", to, type: "text", text: { body } },
    });
    return { messageId: r.messages[0]?.id ?? "" };
  }

  async sendTemplate(to: string, template: string, language: string, params: string[] = []) {
    const c = this.need();
    const r = await callJson<{ messages: { id: string }[] }>("WhatsApp", `${GRAPH}/${c.phoneNumberId}/messages`, {
      token: c.accessToken,
      body: whatsAppTemplateBody(to, template, language, params),
    });
    return { messageId: r.messages[0]?.id ?? "" };
  }
}
