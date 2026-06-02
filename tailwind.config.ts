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
      }
    }
  },
  plugins: []
};

export default config;
