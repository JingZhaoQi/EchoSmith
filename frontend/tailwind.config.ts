import type { Config } from "tailwindcss";
import { fontFamily } from "tailwindcss/defaultTheme";
import colors from "tailwindcss/colors";

const config: Config = {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        // the platform's own UI face first: SF Pro / PingFang on macOS, Segoe UI / Microsoft YaHei on Windows
        sans: ["-apple-system", "BlinkMacSystemFont", "PingFang SC", "Segoe UI", "Microsoft YaHei", ...fontFamily.sans]
      },
      colors: {
        indigo: colors.indigo,
        // calm cool inks (app-craft-clear): ink-1 #141b24, ink-2 #4d5a6a, ink-3 #6f7c8c
        slate: {
          50: "#f3f5f8",
          100: "#e6ecf2",
          200: "#d3dbe4",
          300: "#b4c0cd",
          400: "#8d99a7",
          500: "#6f7c8c",
          600: "#4d5a6a",
          700: "#36414e",
          800: "#232c37",
          900: "#141b24",
          950: "#0a0d12"
        },
        // the single accent blue (600 light ink #0d6bce, 400 dark ink #56aeff)
        sky: {
          50: "#eef6ff",
          100: "#d8ebff",
          200: "#b0d6ff",
          300: "#7cbeff",
          400: "#56aeff",
          500: "#2b8deb",
          600: "#0d6bce",
          700: "#0b57a8",
          800: "#0a4585",
          900: "#083363",
          950: "#051f3d"
        },
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))"
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))"
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))"
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))"
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))"
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))"
        }
      },
      keyframes: {
        "content-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "none" }
        }
      },
      animation: {
        // old text is gone at once (remount), new text rises in: no cross-fade ghosting
        "content-in": "content-in 160ms cubic-bezier(0.22, 1, 0.36, 1) both"
      },
      transitionTimingFunction: {
        fluid: "cubic-bezier(0.22, 1, 0.36, 1)"
      },
      transitionDuration: {
        press: "150ms",
        base: "210ms"
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)"
      }
    }
  },
  plugins: [require("tailwindcss-animate")]
};

export default config;
