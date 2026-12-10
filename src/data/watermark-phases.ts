export type WatermarkPhase = {
  id: string;
  host: "CPU" | "GPU";
  name: string;
  text: string;
};

export const watermarkPhases: WatermarkPhase[] = [
  {
    id: "A",
    host: "CPU",
    name: "Frequency strike",
    text: "DAWN, latent frequency strike, watermark polish and SIAA. Runs on every tier.",
  },
  {
    id: "B",
    host: "CPU",
    name: "Vendor cascade",
    text: "Reverse-SynthID cascade, when the vendor component is installed.",
  },
  {
    id: "C",
    host: "GPU",
    name: "MarkNull",
    text: "Latent-space optimization against embedded marks.",
  },
  {
    id: "D",
    host: "GPU",
    name: "SynthID preset",
    text: "SD-Turbo synthid preset with VAE churn.",
  },
  {
    id: "E",
    host: "GPU",
    name: "CtrlRegen fallback",
    text: "Semantic regeneration fallback (noai-watermark).",
  },
];
