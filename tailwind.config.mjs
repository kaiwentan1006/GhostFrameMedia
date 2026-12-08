/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#0a0c10",
          900: "#12151c",
          800: "#1c212b",
          700: "#2a3140",
        },
        ghost: {
          300: "#9ce8d8",
          400: "#7dd3c0",
          500: "#3db896",
          600: "#2a9d7a",
        },
      },
      fontFamily: {
        sans: ['"DM Sans"', "system-ui", "sans-serif"],
        display: ['"Instrument Serif"', "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};