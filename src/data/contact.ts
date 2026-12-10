export type ContactChannel = {
  id: "email" | "x" | "whatsapp" | "telegram";
  label: string;
  handle: string;
  href: string;
  note: string;
};

export const contact = {
  email: "support@ghostframe.media",
  phone: "+1-672-270-3470",
  channels: [
    {
      id: "email",
      label: "Email",
      handle: "support@ghostframe.media",
      href: "mailto:support@ghostframe.media",
      note: "Support, licensing and press",
    },
    {
      id: "x",
      label: "X",
      handle: "@ghostframemedia",
      href: "https://x.com/ghostframemedia",
      note: "Release news and updates",
    },
    {
      id: "whatsapp",
      label: "WhatsApp",
      handle: "+1 (672) 270-3470",
      href: "https://wa.me/16722703470",
      note: "Quick questions",
    },
    {
      id: "telegram",
      label: "Telegram",
      handle: "@ghostframemedia",
      href: "https://t.me/ghostframemedia",
      note: "Community and support",
    },
  ] satisfies ContactChannel[],
};

/** Public profiles for Organization.sameAs. */
export const sameAs = ["https://x.com/ghostframemedia", "https://t.me/ghostframemedia"];
