import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
    "./pages/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f2f7ff",
          100: "#d8e6ff",
          200: "#acc9ff",
          300: "#7cadff",
          400: "#4c91ff",
          500: "#1c74ff",
          600: "#0d5be6",
          700: "#0946b3",
          800: "#053180",
          900: "#021c4d"
        }
      }
    }
  },
  plugins: []
};

export default config;
