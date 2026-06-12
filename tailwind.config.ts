import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1d1d1f",
        line: "#d2d2d7",
        field: "#f5f5f7",
        brand: "#0071e3",
        mint: "#34c759",
        saffron: "#ff9f0a",
        coral: "#ff3b30"
      },
      boxShadow: {
        soft: "0 4px 20px rgba(0, 0, 0, 0.08)"
      },
      opacity: {
        6: "0.06",
        12: "0.12",
        18: "0.18",
        36: "0.36",
        45: "0.45",
        52: "0.52",
        54: "0.54",
        56: "0.56",
        58: "0.58",
        62: "0.62",
        64: "0.64",
        65: "0.65",
        68: "0.68",
        72: "0.72",
        76: "0.76",
        78: "0.78",
        82: "0.82",
        86: "0.86",
        88: "0.88",
        92: "0.92",
        94: "0.94"
      }
    }
  },
  plugins: []
};

export default config;
