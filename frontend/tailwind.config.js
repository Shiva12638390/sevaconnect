import animatePlugin from "tailwindcss-animate";

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "system-ui", "-apple-system", "BlinkMacSystemFont", '"Segoe UI"', "sans-serif"],
        serif: ['"Fraunces"', "Georgia", "Cambria", '"Times New Roman"', "serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "Menlo", "monospace"]
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))"
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))"
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))"
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))"
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))"
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))"
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))"
        },
        // Harmonized SevaConnect emerald + Ankra botanical palette
        ngo: {
          50: "#f3f7f4",
          100: "#e1ece4",
          200: "#c4dacb",
          300: "#9abfa8",
          400: "#6ca082",
          500: "#478162",
          600: "#2e654a",
          700: "#234f3b",
          800: "#1b3f2f",
          900: "#153226",
          950: "#0c1d16"
        },
        cream: {
          50: "#fbf9f5",
          100: "#f7f2ec",
          200: "#ebe4d8",
          300: "#dad0bf"
        },
        sage: {
          100: "#dde0ba",
          200: "#caceab",
          500: "#5c6e56",
          700: "#3e5038",
          800: "#2d3c2c"
        }
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)"
      },
      keyframes: {
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(calc(-100% - var(--gap, 1.5rem)))" }
        },
        "marquee-vertical": {
          from: { transform: "translateY(0)" },
          to: { transform: "translateY(calc(-100% - var(--gap, 1.5rem)))" }
        }
      },
      animation: {
        marquee: "marquee var(--duration, 36s) linear infinite",
        "marquee-vertical": "marquee-vertical var(--duration, 36s) linear infinite"
      }
    }
  },
  plugins: [animatePlugin]
};
