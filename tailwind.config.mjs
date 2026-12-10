/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue,mjs}"],
  theme: {
    extend: {
      colors: {
        // Neutral surfaces (slightly cool graphite, not pure black)
        ink: {
          950: "#0b0c0e",
          900: "#111316",
          850: "#15181c",
          800: "#1a1d22",
          700: "#23272e",
          600: "#2f343c",
        },
        fg: {
          DEFAULT: "#e8eaed",
          muted: "#a3a9b3",
          subtle: "#6f7681",
        },
        // Brand accent — used sparingly
        ghost: {
          200: "#c6f1e4",
          300: "#93e0c8",
          400: "#5fcca9",
          500: "#3db896",
          600: "#2a9d7a",
          700: "#1f7a5f",
        },
        // Secondary signal for GPU / hardware labels
        amber: {
          300: "#fcd38a",
          400: "#f5b74e",
          500: "#e09b25",
        },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "SFMono-Regular", "Consolas", "monospace"],
      },
      fontSize: {
        "display-lg": ["clamp(2.5rem, 5.2vw, 4.25rem)", { lineHeight: "1.04", letterSpacing: "-0.035em" }],
        "display-md": ["clamp(2rem, 3.6vw, 3rem)", { lineHeight: "1.1", letterSpacing: "-0.03em" }],
        "display-sm": ["clamp(1.5rem, 2.4vw, 2rem)", { lineHeight: "1.2", letterSpacing: "-0.02em" }],
      },
      maxWidth: {
        page: "72rem",
        prose: "44rem",
      },
    },
  },
  plugins: [],
};
