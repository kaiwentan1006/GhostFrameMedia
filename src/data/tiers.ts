export type TierCard = {
  name: string;
  slug: string;
  tag: string;
  summary: string;
  items: string[];
  bestFor: string;
};

export const tiers: TierCard[] = [
  {
    name: "CPU Fast",
    slug: "cpu-fast",
    tag: "Metadata + watermark CPU",
    summary: "Fastest local tier with universal watermark CPU phases and deliverable export.",
    items: [
      "invisible_watermark_removal (CPU phases)",
      "Humanize + deliverable guard",
      "Camera EXIF export",
    ],
    bestFor: "Quick watermark passes and metadata-humanized JPEGs on any Windows PC.",
  },
  {
    name: "CPU Normal",
    slug: "cpu-normal",
    tag: "Balanced ONNX bypass",
    summary: "Adds SIP fusion and lite scanner consensus for balanced detector research.",
    items: [
      "Everything in Fast",
      "SIP fusion + face/spectral break",
      "Oracle polish + scanner consensus (lite)",
    ],
    bestFor: "Day-to-day bypass experiments without Colab.",
  },
  {
    name: "CPU Slow",
    slug: "cpu-slow",
    tag: "Maximum CPU stack",
    summary: "Full CPU optimizer stack; uses GPU watermark substages only when CUDA is present.",
    items: [
      "GPU watermark phases when CUDA available",
      "Optimizer + full consensus",
      "Legacy apex / best alias",
    ],
    bestFor: "Maximum local CPU power and DeepAI-style tuning without forge.",
  },
  {
    name: "GPU Fast",
    slug: "gpu-fast",
    tag: "Latent + watermark",
    summary: "Colab-oriented tier with latent refine and full watermark phases C–E.",
    items: [
      "Full watermark C–E on Colab",
      "gpu_latent_refine bypass preset",
      "External fingerprint break",
    ],
    bestFor: "First Colab runs with latent + watermark combined.",
  },
  {
    name: "GPU Normal",
    slug: "gpu-normal",
    tag: "SIP on GPU",
    summary: "GPU Fast plus SIP and balanced forge path for GPU hosts.",
    items: ["GPU Fast + SIP", "Lite scanner consensus", "Balanced forge path"],
    bestFor: "GPU SIP experiments before maximum forge.",
  },
  {
    name: "GPU Slow",
    slug: "gpu-slow",
    tag: "Forge maximum",
    summary: "forge_latent, strong presets, and OpenAI / DeepAI oriented polish.",
    items: [
      "forge_latent + optimize/polish",
      "Strong latent preset",
      "Best for OpenAI + DeepAI tuning",
    ],
    bestFor: "Maximum watermark removal and same-scene latent forge on Colab.",
  },
];