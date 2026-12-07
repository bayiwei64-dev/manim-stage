/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        studio: {
          bg: "#0B1120",
          surface: "#0F172A",
          panel: "#131C31",
          elevated: "#182235",
          hover: "#1E2A42",
          border: "rgba(148, 163, 184, 0.14)",
          accent: "#38BDF8",
          gold: "#FACC15",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          '"PingFang SC"',
          '"Microsoft YaHei"',
          '"Noto Sans SC"',
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono"',
          '"Cascadia Code"',
          '"Fira Code"',
          "Consolas",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
};
