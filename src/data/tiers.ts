export type TierCard = {
  name: string;
  slug: string;
  compute: "CPU" | "GPU";
  speed: "Fast" | "Normal" | "Slow";
  tag: string;
  summary: string;
  adds: string[];
  runsOn: string;
  bestFor: string;
};

/** Ordered lowest → highest. Each tier inherits every stage of the tiers before it. */
export const tiers: TierCard[] = [
  {
    name: "CPU Fast",
    slug: "cpu-fast",
    compute: "CPU",
    speed: "Fast",
    tag: "Watermark + metadata",
    summary: "The quickest local pass: CPU watermark phases and a guarded, camera-style JPEG export.",
    adds: ["Invisible watermark stage (CPU phases A–B)", "Humanize + deliverable guard", "Camera EXIF export"],
    runsOn: "Any 64-bit Windows 10/11 PC",
    bestFor: "Quick watermark passes and metadata-consistent exports.",
  },
  {
    name: "CPU Normal",
    slug: "cpu-normal",
    compute: "CPU",
    speed: "Normal",
    tag: "Balanced detector research",
    summary: "Adds SIP fusion and a lite scanner consensus for balanced detector experiments.",
    adds: ["SIP fusion + face / spectral break", "Oracle polish", "Scanner consensus (lite)"],
    runsOn: "Any 64-bit Windows 10/11 PC",
    bestFor: "Day-to-day detector research without a GPU.",
  },
  {
    name: "CPU Slow",
    slug: "cpu-slow",
    compute: "CPU",
    speed: "Slow",
    tag: "Full CPU stack",
    summary: "The complete CPU optimizer stack. Uses GPU watermark sub-stages only if CUDA is present.",
    adds: ["Optimizer + full scanner consensus", "GPU watermark phases when CUDA is available", "Alias: best / legacy apex"],
    runsOn: "Windows PC; NVIDIA GPU optional",
    bestFor: "Maximum local quality and DeepAI-style proxy tuning.",
  },
  {
    name: "GPU Fast",
    slug: "gpu-fast",
    compute: "GPU",
    speed: "Fast",
    tag: "Latent + watermark",
    summary: "Colab-oriented tier that adds latent refinement and the full GPU watermark phases.",
    adds: ["Watermark phases C–E", "gpu_latent_refine preset", "External fingerprint break"],
    runsOn: "Google Colab or a CUDA host",
    bestFor: "First GPU runs combining latent and watermark stages.",
  },
  {
    name: "GPU Normal",
    slug: "gpu-normal",
    compute: "GPU",
    speed: "Normal",
    tag: "SIP on GPU",
    summary: "GPU Fast plus SIP and a balanced forge path.",
    adds: ["SIP on GPU", "Scanner consensus (lite)", "Balanced forge path"],
    runsOn: "Google Colab or a CUDA host",
    bestFor: "GPU SIP experiments before running full forge.",
  },
  {
    name: "GPU Slow",
    slug: "gpu-slow",
    compute: "GPU",
    speed: "Slow",
    tag: "Full forge",
    summary: "The complete stack: forge_latent, strong latent presets, optimize and polish.",
    adds: ["forge_latent + optimize / polish", "Strong latent preset", "OpenAI- and DeepAI-oriented tuning"],
    runsOn: "Google Colab or a CUDA host",
    bestFor: "The most thorough runs, including same-scene latent forge.",
  },
];
