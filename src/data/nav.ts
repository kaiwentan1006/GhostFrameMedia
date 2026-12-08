export type NavItem = { href: string; label: string };

/** Primary site navigation (dedicated URLs for SEO; home keeps section anchors). */
export const primaryNav: NavItem[] = [
  { href: "/how-it-works/", label: "How it works" },
  { href: "/features/", label: "Features" },
  { href: "/tiers/", label: "Tiers" },
  { href: "/watermarks/", label: "Watermarks" },
  { href: "/ai-detector-bypass/", label: "Detector bypass" },
  { href: "/faq/", label: "FAQ" },
];

export const footerNav: NavItem[] = [
  { href: "/how-it-works/", label: "How it works" },
  { href: "/features/", label: "Features" },
  { href: "/tiers/", label: "Six tiers" },
  { href: "/watermarks/", label: "Watermark removal" },
  { href: "/ai-detector-bypass/", label: "AI detector bypass" },
  { href: "/gpu-colab/", label: "GPU on Colab" },
  { href: "/windows-desktop/", label: "Windows app" },
  { href: "/glossary/", label: "Glossary" },
  { href: "/faq/", label: "FAQ" },
  { href: "/#download", label: "Download" },
];