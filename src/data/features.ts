export type Feature = { title: string; body: string; href: string; label: string };

export const features: Feature[] = [
  {
    title: "Detector-aware processing",
    body: "Scores every image against local ONNX detector ensembles and DeepAI-style proxies before and after each stage, so changes are driven by measurement rather than a blur slider.",
    href: "/ai-detector-bypass/",
    label: "AI detector bypass",
  },
  {
    title: "Spectral Identity Preservation",
    body: "SIP shifts synthetic frequency fingerprints while holding faces and composition steady. The deliverable guard rejects any output that falls below your SSIM floor.",
    href: "/glossary/#sip",
    label: "What is SIP",
  },
  {
    title: "Invisible watermark stages",
    body: "Frequency and latent strikes run on every tier, from CPU phases A–B on any PC to GPU phases C–E on Colab. Each phase logs whether it ran.",
    href: "/watermarks/",
    label: "Watermark phases",
  },
  {
    title: "CPU-first, GPU when it counts",
    body: "Develop on an ordinary Windows machine with no CUDA install. Move to Colab for forge, MarkNull and latent refinement only when a job needs it.",
    href: "/gpu-colab/",
    label: "GPU on Colab",
  },
  {
    title: "A real desktop app",
    body: "A single installer with previews, metrics and exports. No Python environment, no terminal, and in-app updates when a new release ships.",
    href: "/windows-desktop/",
    label: "Windows app",
  },
  {
    title: "Built to be verified",
    body: "Explicit phase markers and metrics in every log, plus guidance to re-test on the detectors you actually use. No blanket pass-rate claims.",
    href: "/how-it-works/",
    label: "How it works",
  },
];
