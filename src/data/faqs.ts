export type FaqItem = { q: string; a: string };

/** Core FAQs (homepage + schema). Extended list on /faq/. */
export const coreFaqs: FaqItem[] = [
  {
    q: "Is GhostFrame an AI image detector bypass tool?",
    a: "GhostFrame is a research toolkit for evaluating and reducing scores on synthetic-image detectors you configure (local ONNX plus proxy objectives for DeepAI-style checks). It is not a guarantee of passing any commercial scanner.",
  },
  {
    q: "What is the best mode for DeepAI or imagedetector.com?",
    a: "CPU Slow or GPU Slow with scanner consensus tuning and deliverable guard. Train optional web surrogates with ghostframe labels for better alignment with live sites.",
  },
  {
    q: "How do I remove ChatGPT or DALL·E watermarks?",
    a: "Use any tier—the invisible watermark stage runs on all six tiers. For strongest results, run GPU Slow on Google Colab with MarkNull, reverse-SynthID, and optional CtrlRegen.",
  },
  {
    q: "Does it work without a GPU?",
    a: "Yes. CPU tiers are the primary path on Windows. GPU tiers automatically fall back to matching CPU tiers when CUDA is unavailable.",
  },
];

export const extendedFaqs: FaqItem[] = [
  ...coreFaqs,
  {
    q: "What are GhostFrame’s six tiers?",
    a: "Three CPU tiers (Fast, Normal, Slow) and three GPU tiers (Fast, Normal, Slow). Each tier is cumulative: higher tiers add pipeline stages such as SIP fusion, scanner consensus, latent forge, and maximum watermark phases.",
  },
  {
    q: "What is SIP (Spectral Identity Preservation)?",
    a: "SIP shifts synthetic frequency fingerprints while preserving faces and composition using fusion rules and SSIM-based deliverable guardrails so exports stay visually faithful.",
  },
  {
    q: "Can I use GhostFrame only for watermark removal?",
    a: "Yes. Every tier includes invisible_watermark_removal (CPU phases A–B on all hosts; optional GPU phases C–E on Colab). You can run watermark-focused workflows without maximizing detector bypass.",
  },
  {
    q: "Why CPU-first instead of GPU-only?",
    a: "Most researchers need repeatable Windows workflows without NVIDIA drivers. CPU tiers ship ONNX detector bypass and watermark CPU phases locally; Colab adds forge and MarkNull when you need maximum power.",
  },
  {
    q: "How do I run GPU Slow?",
    a: "Use Google Colab with the project’s GPU requirements, download GPU ONNX weights on the notebook host, and run ghostframe in forge/gpu_slow modes. The landing page /gpu-colab/ summarizes the workflow.",
  },
  {
    q: "Is GhostFrame legal to use?",
    a: "GhostFrame is intended for research on content you own or are authorized to test. You are responsible for complying with platform terms, copyright, and local law.",
  },
  {
    q: "How does the Windows desktop app update?",
    a: "On launch, the app checks ghostframe.media/releases/manifest.json. When a newer version is published, you can download and run the installer—no manual zip or Python setup.",
  },
  {
    q: "What file formats does GhostFrame support?",
    a: "Typical workflows use JPEG and PNG inputs with JPEG export tuned for scanner checks. EXIF and camera-style metadata can be applied on CPU Fast and above.",
  },
];