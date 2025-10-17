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
        republique: {
          50: "#f5f7ff",
          100: "#e6ebff",
          200: "#ccd7ff",
          300: "#a3b8ff",
          400: "#5c7cff",
          500: "#2f52ff",
          600: "#1b38cc",
          700: "#10268a",
          800: "#0a1b5c",
          900: "#050f33"
        },
        republicRed: {
          50: "#fff5f5",
          100: "#ffe3e3",
          200: "#ffbdbd",
          300: "#ff8a8a",
          400: "#ff5c5c",
          500: "#f94141",
          600: "#d12f2f",
          700: "#a61f1f",
          800: "#7d1515",
          900: "#4c0d0d"
        }
      }
    }
  },
  plugins: []
};

export default config;
