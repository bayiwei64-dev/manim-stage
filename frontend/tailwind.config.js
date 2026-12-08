/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Concept A「三步引导式」design tokens (§2.6)
        ms: {
          bg: "var(--ms-bg)",
          surface: "var(--ms-surface)",
          "surface-2": "var(--ms-surface-2)",
          sunken: "var(--ms-sunken)",
          line: "var(--ms-line)",
          "line-strong": "var(--ms-line-strong)",
          ink: "var(--ms-ink)",
          muted: "var(--ms-muted)",
          faint: "var(--ms-faint)",
          decor: "var(--ms-decor)",
          stage: "var(--ms-stage)",
        },
        primary: {
          DEFAULT: "var(--ms-primary)",
          600: "var(--ms-primary-600)",
          700: "var(--ms-primary-700)",
          50: "var(--ms-primary-50)",
          25: "var(--ms-primary-25)",
          ring: "var(--ms-primary-ring)",
        },
        peach: {
          DEFAULT: "var(--ms-peach)",
          50: "var(--ms-peach-50)",
          700: "var(--ms-peach-700)",
        },
        mint: {
          DEFAULT: "var(--ms-mint)",
          50: "var(--ms-mint-50)",
          700: "var(--ms-mint-700)",
        },
        sky2: {
          DEFAULT: "var(--ms-sky)",
          50: "var(--ms-sky-50)",
          700: "var(--ms-sky-700)",
        },
        sun: {
          DEFAULT: "var(--ms-sun)",
          50: "var(--ms-sun-50)",
          800: "var(--ms-sun-800)",
        },
        rose2: {
          DEFAULT: "var(--ms-rose)",
          50: "var(--ms-rose-50)",
          700: "var(--ms-rose-700)",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          '"PingFang SC"',
          '"Microsoft YaHei UI"',
          '"Microsoft YaHei"',
          '"Noto Sans CJK SC"',
          '"Noto Sans SC"',
          '"Source Han Sans SC"',
          '"WenQuanYi Micro Hei"',
          "system-ui",
          "-apple-system",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono"',
          '"Cascadia Code"',
          '"Fira Code"',
          "Consolas",
          '"Noto Sans Mono CJK SC"',
          "monospace",
        ],
        math: [
          '"Cambria Math"',
          '"Latin Modern Math"',
          '"STIX Two Math"',
          '"Times New Roman"',
          "serif",
        ],
      },
      fontSize: {
        micro: ["11px", { lineHeight: "14px", fontWeight: "700" }],
        caption: ["12.5px", { lineHeight: "16px" }],
        small: ["13px", { lineHeight: "18px" }],
        body: ["14px", { lineHeight: "20px" }],
        heading: ["16px", { lineHeight: "22px", fontWeight: "700" }],
        title: ["18px", { lineHeight: "26px", fontWeight: "800" }],
        display: ["20px", { lineHeight: "28px", fontWeight: "800" }],
      },
      // ms-* keys keep Tailwind's default rounded-lg/xl intact during migration
      borderRadius: {
        "ms-xs": "8px",
        "ms-sm": "12px",
        "ms-md": "14px",
        "ms-lg": "18px",
        "ms-xl": "22px",
      },
      boxShadow: {
        "ms-1": "var(--ms-sh-1)",
        "ms-2": "var(--ms-sh-2)",
        "ms-3": "var(--ms-sh-3)",
        "ms-cta": "var(--ms-sh-cta)",
        stage: "0 0 0 6px #fff, 0 22px 50px rgba(40,30,80,.22)",
      },
      backgroundImage: {
        "ms-cta": "linear-gradient(135deg,var(--ms-cta-from),var(--ms-cta-to))",
      },
      zIndex: {
        overlay: "2",
        playhead: "3",
        panel: "5",
        rail: "6",
        card: "10",
        "drawer-x": "15",
        "code-drawer": "30",
        menu: "40",
        coach: "45",
        modal: "50",
        toast: "60",
      },
      transitionTimingFunction: {
        ms: "cubic-bezier(.2,.8,.2,1)",
        pop: "cubic-bezier(.3,1.3,.5,1)",
      },
      transitionDuration: {
        fast: "120ms",
        DEFAULT: "200ms",
        slow: "280ms",
      },
      keyframes: {
        "ms-pop": {
          "0%": { opacity: "0", transform: "scale(.96)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "ms-pulse": {
          "0%,100%": { boxShadow: "0 0 0 0 rgba(124,108,242,.35)" },
          "50%": { boxShadow: "0 0 0 8px rgba(124,108,242,0)" },
        },
      },
      animation: {
        "ms-pop": "ms-pop 200ms cubic-bezier(.3,1.3,.5,1)",
        "ms-pulse": "ms-pulse 1.8s ease-in-out 3",
      },
    },
  },
  plugins: [],
};
