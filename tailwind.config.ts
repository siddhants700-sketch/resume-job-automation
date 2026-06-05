import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#121b1a",
        line: "#dce5df",
        field: "#f4f7f3",
        brand: "#12705d",
        mint: "#70f0c7",
        saffron: "#e5a23b",
        coral: "#d96a5b"
      },
      boxShadow: {
        soft: "0 18px 52px rgba(18, 27, 26, 0.12)"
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
