export type Feature = { title: string; body: string; href?: string };

export const features: Feature[] = [
  {
    title: "Detector-aware pipeline",
    body: "Local ONNX ensembles plus proxies aligned with DeepAI- and heatmap-style scanners—not a single blur slider.",
    href: "/ai-detector-bypass/",
  },
  {
    title: "Spectral Identity Preservation",
    body: "Keep faces and composition stable while shifting synthetic fingerprints. Deliverable guard enforces SSIM floors.",
    href: "/glossary/#sip",
  },
  {
    title: "CPU-first workflow",
    body: "Develop and ship on Windows without CUDA. GPU Slow on Colab adds forge, MarkNull, and latent refine.",
    href: "/windows-desktop/",
  },
  {
    title: "Desktop app",
    body: "Run the full tier stack from one installer—no Python or terminal setup for day-to-day work.",
    href: "/windows-desktop/",
  },
  {
    title: "Universal watermark stage",
    body: "Frequency and latent strikes on every tier; optional GPU phases when your host supports them.",
    href: "/watermarks/",
  },
  {
    title: "Built for verification",
    body: "Clear logs, honest metrics, and guidance to validate on the scanners you actually use.",
    href: "/how-it-works/",
  },
];