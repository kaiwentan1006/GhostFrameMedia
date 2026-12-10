export type FaqItem = { q: string; a: string };

/** Short list shown on the homepage (visible only; FAQPage schema lives on /faq/). */
export const coreFaqs: FaqItem[] = [
  {
    q: "What is GhostFrame?",
    a: "GhostFrame is a Windows desktop toolkit for synthetic-image research. It measures how local AI image detectors score an image, runs invisible-watermark removal stages, and exports JPEGs that stay within a quality floor you set.",
  },
  {
    q: "Does it guarantee an image will pass a specific detector?",
    a: "No. GhostFrame optimizes against detectors you configure (local ONNX models and proxy objectives). Commercial scanners change often, so always re-test on the service you care about.",
  },
  {
    q: "Do I need a GPU?",
    a: "No. The three CPU tiers are the primary path on Windows and run on any 64-bit Windows 10 or 11 PC. GPU tiers are optional and designed for Google Colab; they fall back to the matching CPU tier when CUDA is unavailable.",
  },
  {
    q: "Is GhostFrame free?",
    a: "Yes. The Windows installer is a free download, and updates are delivered through the app.",
  },
];

export const extendedFaqs: FaqItem[] = [
  ...coreFaqs,
  {
    q: "What are the six tiers?",
    a: "Three CPU tiers (Fast, Normal, Slow) and three GPU tiers (Fast, Normal, Slow). Tiers are cumulative: each one runs every stage of the tiers below it and adds more, such as SIP fusion, scanner consensus, latent refinement and forge.",
  },
  {
    q: "Which tier should I start with?",
    a: "Start with CPU Fast to check your workflow, then use CPU Normal for everyday detector research. Move to CPU Slow for the full local stack, or GPU Slow on Colab for the most thorough runs.",
  },
  {
    q: "What is SIP (Spectral Identity Preservation)?",
    a: "SIP shifts synthetic frequency fingerprints while preserving faces and composition. It works with the deliverable guard, which enforces SSIM-based quality floors so exports remain visually faithful.",
  },
  {
    q: "Can I use GhostFrame only for watermark research?",
    a: "Yes. Every tier includes the invisible watermark stage: CPU phases A–B on any machine, plus GPU phases C–E on Colab. You can run watermark-focused workflows without the heavier detector stages.",
  },
  {
    q: "Is removing an EXIF tag the same as removing a watermark?",
    a: "No. Invisible watermarks such as SynthID live in pixel values and frequency structure, not in metadata. Stripping EXIF or PNG chunks leaves them intact.",
  },
  {
    q: "How do I run the GPU tiers?",
    a: "Open the project's Colab notebook, enable a GPU runtime, install the GPU requirements and ONNX weights, then select a gpu_fast, gpu_normal or gpu_slow mode. The GPU on Colab guide walks through each step.",
  },
  {
    q: "How does the Windows app update?",
    a: "On launch, the app checks the public release manifest on this site. When a newer version is available it offers to download and run the new installer. No zip files or Python setup are involved.",
  },
  {
    q: "What file formats are supported?",
    a: "Typical workflows take JPEG and PNG inputs and export JPEG. Camera-style EXIF metadata can be written on CPU Fast and above.",
  },
  {
    q: "Are my images uploaded anywhere?",
    a: "Not by default. CPU tiers process images locally on your PC, and GPU tiers run inside a Colab session you control. Images are only sent to a third party if you opt in to an online detector API, such as by adding a TruthScan API key. See the privacy page for details.",
  },
  {
    q: "Is GhostFrame legal to use?",
    a: "GhostFrame is intended for research on content you own or are authorized to test. You are responsible for following platform terms, copyright, disclosure rules and local law. Read the responsible use policy before you start.",
  },
  {
    q: "Why does Windows SmartScreen show a warning?",
    a: "SmartScreen can prompt on the first run of installers that have not yet built up reputation. Compare the installer's SHA-256 checksum with the one on the download page before you run it.",
  },
];
