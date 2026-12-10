export type NavItem = { href: string; label: string };
export type NavGroup = { title: string; items: NavItem[] };

/** Primary header navigation. Every item is a real, indexable URL. */
export const primaryNav: NavItem[] = [
  { href: "/how-it-works/", label: "How it works" },
  { href: "/tiers/", label: "Tiers" },
  { href: "/watermarks/", label: "Watermarks" },
  { href: "/ai-detector-bypass/", label: "Detector research" },
  { href: "/faq/", label: "FAQ" },
];

/** Footer sitemap — every indexable page appears here at least once. */
export const footerNav: NavGroup[] = [
  {
    title: "Product",
    items: [
      { href: "/features/", label: "Features" },
      { href: "/tiers/", label: "Tiers" },
      { href: "/windows-desktop/", label: "Windows app" },
      { href: "/download/", label: "Download" },
    ],
  },
  {
    title: "Guides",
    items: [
      { href: "/how-it-works/", label: "How it works" },
      { href: "/watermarks/", label: "Invisible watermarks" },
      { href: "/ai-detector-bypass/", label: "Detector research" },
      { href: "/gpu-colab/", label: "GPU on Colab" },
    ],
  },
  {
    title: "Resources",
    items: [
      { href: "/faq/", label: "FAQ" },
      { href: "/glossary/", label: "Glossary" },
      { href: "/releases/manifest.json", label: "Release manifest" },
    ],
  },
  {
    title: "Policies",
    items: [
      { href: "/responsible-use/", label: "Responsible use" },
      { href: "/privacy/", label: "Privacy" },
    ],
  },
];
