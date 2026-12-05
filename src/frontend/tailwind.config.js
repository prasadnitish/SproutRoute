/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"General Sans"', '"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['Satoshi', '"Space Grotesk Variable"', '"Space Grotesk"', 'system-ui', 'sans-serif'],
        body: ['"General Sans"', '"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: { DEFAULT: 'var(--sr-ink)', secondary: 'var(--sr-ink-secondary)', muted: 'var(--sr-ink-muted)' },
        line: { DEFAULT: 'var(--sr-border)', strong: 'var(--sr-border-strong)' },
        botanical: { DEFAULT: 'var(--sr-emerald-deep)', pressed: 'var(--sr-emerald-pressed)', soft: 'var(--sr-emerald-soft)' },
        golden: { ink: 'var(--sr-sun-ink)', soft: 'var(--sr-sun-soft)' },
        conflict: { DEFAULT: '#C22D2D', soft: '#FEEEEE' },
        tonal: 'var(--sr-tonal)',
        canvas: 'var(--sr-canvas)',
        // Legacy utility names resolve to the approved botanical tokens across older views.
        meadow: {
          50: '#E5FAEE', 100: '#E5FAEE', 200: '#C2D0C5', 300: '#C2D0C5', 400: '#19A95E',
          500: '#0F6B40', 600: '#0F6B40', 700: '#0B5432', 800: '#0B5432', 900: '#102018',
        },
        gray: {
          50: '#FCFBF7', 100: '#F2F5F1', 200: '#E1E8E2', 300: '#C2D0C5',
          400: '#5C6E63', 500: '#5C6E63', 600: '#3E5247', 700: '#3E5247',
          800: '#102018', 900: '#102018', 950: '#102018',
        },
        amber: {
          50: '#FFF5D6', 100: '#FFF5D6', 200: '#C2D0C5', 300: '#F4A61D',
          400: '#7A4A00', 500: '#7A4A00', 600: '#7A4A00', 700: '#7A4A00', 800: '#7A4A00', 900: '#7A4A00',
        },
        red: {
          50: '#FEEEEE', 100: '#FEEEEE', 200: '#C2D0C5', 300: '#C2D0C5',
          400: '#C22D2D', 500: '#C22D2D', 600: '#C22D2D', 700: '#C22D2D', 800: '#C22D2D', 900: '#C22D2D',
        },
        sprout: { light: '#E5FAEE', base: '#19A95E', dark: '#0F6B40' },
        sky: { light: '#E6F6FE', base: '#0EA5E9', dark: '#075985' },
        earth: '#7A4A00', sun: '#F4A61D', paper: '#FCFBF7', 'slate-text': '#3E5247', muted: '#5C6E63',
      },
      boxShadow: { soft: 'none', card: 'none' },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.5rem",
        "3xl": "2rem",
      },
    },
  },
  plugins: [],
};
