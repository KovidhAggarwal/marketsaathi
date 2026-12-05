// CRM + INBOX SLICE: owned by the "crm" module.

export type ContactStage = "lead" | "hot_lead" | "customer" | "repeat" | "lost";

export type Message = {
  id: string;
  at: string;
  from: "customer" | "business" | "agent";
  channel: "instagram_dm" | "instagram_comment" | "facebook" | "whatsapp";
  text: string;
  status?: "draft" | "awaiting_approval" | "sent";
};

export type Contact = {
  id: string;
  name: string;
  handle?: string;
  phone?: string;
  city?: string;
  stage: ContactStage;
  tags: string[];
  source: string;
  createdAt: string;
  lastOrderAt?: string;
  totalOrders: number;
  totalSpentInr: number;
  messages: Message[];
  notes?: string;
};

export type CrmSlice = {
  contacts: Contact[];
};

export function defaultCrmSlice(): CrmSlice {
  return { contacts: [] };
}
