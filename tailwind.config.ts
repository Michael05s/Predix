import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          base: "#080a0f",
          surface: "#0e1117",
          elevated: "#141920",
        },
        border: {
          DEFAULT: "#1e2535",
          subtle: "#151c28",
        },
        accent: {
          DEFAULT: "#4fffb0",
          dim: "#3de89d",
          muted: "rgba(79,255,176,0.12)",
        },
        text: {
          primary: "#e8ecf4",
          secondary: "#8892a4",
          muted: "#4a5568",
        },
        platform: {
          polymarket: "#5ae0d3",
          kalshi: "#6c8eff",
          manifold: "#ff9f4a",
        },
        yes: "#4fffb0",
        no: "#ff6b6b",
        warning: "#f59e0b",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Fira Code", "monospace"],
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
      },
    },
  },
  plugins: [],
};

export default config;
