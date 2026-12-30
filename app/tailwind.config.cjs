const path = require('node:path')

/** @type {import('tailwindcss').Config} */
module.exports = {
  // Absolute (with forward slashes, as globs need) so it works from any folder.
  content: ['index.html', 'src/**/*.{ts,tsx}'].map((p) => path.join(__dirname, p).split(path.sep).join('/')),
  theme: {
    extend: {
      colors: {
        // Values live in src/index.css, once for light and once for dark.
        ink: 'rgb(var(--ink) / <alpha-value>)',
        soft: 'rgb(var(--soft) / <alpha-value>)',
        dim: 'rgb(var(--dim) / <alpha-value>)',
        line: 'var(--line)',
        edge: 'var(--edge)',               // the bright rim of raised things
        veil: 'var(--veil)',               // rows under the cursor
        notice: 'var(--notice)',
        'notice-edge': 'var(--notice-edge)',
        thumb: 'var(--thumb)',             // the selected part of a segmented control
        scrim: 'var(--scrim)',             // behind dialogs
        'scrim-soft': 'var(--scrim-soft)',
        tile: 'var(--tile)',
        'tile-ink': 'var(--tile-ink)',
        warn: 'var(--warn)',
        'on-bolt': '#1b1e28',              // text on gold: dark in both themes
        bolt: '#ffc61a',
        'bolt-light': '#ffdf52',
        'bolt-deep': '#f5a800',
        ok: '#22c55e',
        'ok-ink': 'var(--ok-ink)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
        amber: 'rgb(var(--amber) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter Variable', 'Segoe UI Variable', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono Variable', 'Cascadia Code', 'Consolas', 'monospace'],
      },
      backgroundImage: { surface: 'var(--surface)' }, // dialogs
      boxShadow: {
        dialog: 'var(--shadow-dialog)',
        shell: 'var(--shadow-shell)',
        bolt: '0 14px 34px -10px rgb(245 168 0 / 0.65), 0 2px 0 rgb(255 255 255 / 0.55) inset, 0 -3px 8px rgb(214 140 0 / 0.35) inset',
      },
    },
  },
  plugins: [],
}
