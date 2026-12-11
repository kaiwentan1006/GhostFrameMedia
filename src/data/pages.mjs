// Single source of truth for page-level SEO metadata.
// Used by: page templates (title/description/dates), astro.config.mjs (sitemap lastmod/priority),
// scripts/generate-assets.mjs (per-page Open Graph images) and scripts/verify-seo-build.mjs.
//
// When you materially change a page, bump its `updated` date (YYYY-MM-DD).

/**
 * @typedef {Object} PageMeta
 * @property {string} path        Canonical path with trailing slash.
 * @property {string} title       <title> / og:title (≤ 60 chars ideal). "| GhostFrame" is appended when absent.
 * @property {string} h1          Visible page heading.
 * @property {string} description Meta description (≤ 155 chars ideal).
 * @property {string} ogTitle     Short headline rendered into the OG image.
 * @property {string} og          OG image slug (public/og/<og>.png).
 * @property {string} updated     Last meaningful content change (YYYY-MM-DD).
 * @property {number} priority    Sitemap priority hint.
 * @property {"weekly"|"monthly"|"yearly"} changefreq
 */

/** @type {PageMeta[]} */
export const pages = [
  {
    path: "/",
    title: "GhostFrame — AI Image Detector Bypass & Watermark Toolkit",
    h1: "Bypass AI image detectors without wrecking the image",
    description:
      "Windows toolkit that lowers AI image detector scores and removes invisible watermarks, with six tiers and SSIM-guarded exports. Free download.",
    ogTitle: "AI image detector bypass & watermark research toolkit",
    og: "home",
    updated: "2026-12-11",
    priority: 1.0,
    changefreq: "weekly",
  },
  {
    path: "/download/",
    title: "Download GhostFrame for Windows",
    h1: "Download GhostFrame for Windows",
    description:
      "Get the GhostFrame installer for Windows 10 and 11 (64-bit). Check the version, SHA-256 checksum, system requirements and how automatic updates work.",
    ogTitle: "Download for Windows 10 & 11",
    og: "download",
    updated: "2026-12-11",
    priority: 0.9,
    changefreq: "weekly",
  },
  {
    path: "/how-it-works/",
    title: "How GhostFrame Works: The Processing Pipeline",
    h1: "How GhostFrame works",
    description:
      "Walk through the GhostFrame pipeline: tier selection, invisible watermark stage, detector-aware processing, SIP quality guard and verified JPEG export.",
    ogTitle: "How the processing pipeline works",
    og: "how-it-works",
    updated: "2026-12-10",
    priority: 0.8,
    changefreq: "monthly",
  },
  {
    path: "/features/",
    title: "Features: Detector Bypass, Watermarks, Quality Guard",
    h1: "Features",
    description:
      "What GhostFrame includes: local ONNX detector scoring, Spectral Identity Preservation, invisible watermark stages, scanner consensus and a Windows app.",
    ogTitle: "Everything included in GhostFrame",
    og: "features",
    updated: "2026-12-11",
    priority: 0.8,
    changefreq: "monthly",
  },
  {
    path: "/tiers/",
    title: "GhostFrame Tiers Compared: CPU & GPU, Fast to Slow",
    h1: "Six processing tiers, compared",
    description:
      "Compare CPU Fast, Normal and Slow with GPU Fast, Normal and Slow. See what each tier adds, what hardware it needs and which one fits your workflow.",
    ogTitle: "Six tiers: CPU & GPU, Fast to Slow",
    og: "tiers",
    updated: "2026-12-10",
    priority: 0.8,
    changefreq: "monthly",
  },
  {
    path: "/watermarks/",
    title: "Invisible AI Watermarks: SynthID, OpenAI & DCT",
    h1: "Invisible AI image watermarks",
    description:
      "How invisible watermarks from OpenAI, Google SynthID and DCT-band schemes work, why EXIF stripping misses them, and how GhostFrame's phases A–E test them.",
    ogTitle: "Invisible watermarks: SynthID, OpenAI, DCT",
    og: "watermarks",
    updated: "2026-12-10",
    priority: 0.8,
    changefreq: "monthly",
  },
  {
    path: "/ai-detector-bypass/",
    title: "AI Image Detector Bypass: How GhostFrame Does It",
    h1: "AI image detector bypass",
    description:
      "How GhostFrame lowers AI image detector scores using local ONNX ensembles, DeepAI-style proxies and scanner consensus, while keeping image quality intact.",
    ogTitle: "AI image detector bypass",
    og: "ai-detector-bypass",
    updated: "2026-12-11",
    priority: 0.8,
    changefreq: "monthly",
  },
  {
    path: "/windows-desktop/",
    title: "GhostFrame Windows Desktop App",
    h1: "The Windows desktop app",
    description:
      "One installer for Windows 10 and 11: CPU tiers, watermark stages, previews and metrics without Python or a terminal. Updates install from inside the app.",
    ogTitle: "The Windows desktop app",
    og: "windows-desktop",
    updated: "2026-12-10",
    priority: 0.8,
    changefreq: "monthly",
  },
  {
    path: "/gpu-colab/",
    title: "Run GhostFrame GPU Tiers on Google Colab",
    h1: "GPU tiers on Google Colab",
    description:
      "Set up GhostFrame's GPU Fast, Normal and Slow tiers on Google Colab: CUDA runtime, GPU ONNX weights, forge_latent and watermark phases C–E.",
    ogTitle: "GPU tiers on Google Colab",
    og: "gpu-colab",
    updated: "2026-12-10",
    priority: 0.7,
    changefreq: "monthly",
  },
  {
    path: "/glossary/",
    title: "Glossary: SIP, SynthID, Forge, Scanner Consensus",
    h1: "Glossary",
    description:
      "Plain-language definitions of the terms used across GhostFrame: SIP, SynthID, forge, MarkNull, ONNX detectors, scanner consensus and deliverable guard.",
    ogTitle: "Glossary of terms",
    og: "glossary",
    updated: "2026-12-10",
    priority: 0.6,
    changefreq: "monthly",
  },
  {
    path: "/faq/",
    title: "GhostFrame FAQ: Tiers, Hardware, Updates & Use",
    h1: "Frequently asked questions",
    description:
      "Answers about GhostFrame's tiers, GPU requirements, Colab, the Windows installer, automatic updates, supported formats and responsible use.",
    ogTitle: "Frequently asked questions",
    og: "faq",
    updated: "2026-12-10",
    priority: 0.7,
    changefreq: "monthly",
  },
  {
    path: "/contact/",
    title: "Contact GhostFrame Media",
    h1: "Contact",
    description:
      "Reach GhostFrame Media by email at support@ghostframe.media, on X, WhatsApp or Telegram for support, licensing and release questions.",
    ogTitle: "Contact GhostFrame Media",
    og: "contact",
    updated: "2026-12-11",
    priority: 0.5,
    changefreq: "yearly",
  },
  {
    path: "/responsible-use/",
    title: "Responsible Use Policy",
    h1: "Responsible use",
    description:
      "What GhostFrame is for, what it must not be used for, and why provenance watermarks matter. Read before downloading or publishing processed images.",
    ogTitle: "Responsible use",
    og: "responsible-use",
    updated: "2026-12-10",
    priority: 0.5,
    changefreq: "yearly",
  },
  {
    path: "/privacy/",
    title: "Privacy",
    h1: "Privacy",
    description:
      "How the GhostFrame website and desktop app handle data: no cookies or analytics on this site, local processing, and a version check on app launch.",
    ogTitle: "Privacy",
    og: "privacy",
    updated: "2026-12-10",
    priority: 0.3,
    changefreq: "yearly",
  },
];

/** @param {string} path */
export function getPage(path) {
  const p = pages.find((x) => x.path === path);
  if (!p) throw new Error(`[pages] no metadata registered for ${path}`);
  return p;
}
