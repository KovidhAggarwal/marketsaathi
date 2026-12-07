import type { IconName } from "@/components/ui/Icon";
import type { Channel, PostKind } from "@/lib/types/core";

/** Line icon per channel (design system: icons, not emoji, in chrome). */
export const CHANNEL_ICON: Record<Channel, IconName> = {
  facebook: "facebook",
  instagram: "instagram",
  google: "pin",
  whatsapp: "whatsapp",
};

export const CHANNEL_LABEL: Record<Channel, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  google: "Google",
  whatsapp: "WhatsApp",
};

export const POST_KIND_ICON: Record<PostKind, IconName> = {
  reel: "video",
  photo: "image",
  carousel: "grid",
  story: "clock",
  gbp_update: "pin",
};
