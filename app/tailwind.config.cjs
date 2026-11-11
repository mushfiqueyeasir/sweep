const path = require('node:path')

/** @type {import('tailwindcss').Config} */
module.exports = {
  // Absolute (with forward slashes, as globs need) so it works from any folder.
  content: ['index.html', 'src/**/*.{ts,tsx}'].map((p) => path.join(__dirname, p).split(path.sep).join('/')),
  theme: {
    extend: {
      colors: {
        ink: '#1b1e28',
        soft: '#5f6575',
        dim: '#8a90a0',
        line: 'rgb(24 28 45 / 0.08)',
        'line-strong': 'rgb(24 28 45 / 0.14)',
        bolt: '#ffc61a',
        'bolt-light': '#ffdf52',
        'bolt-deep': '#f5a800',
        ok: '#22c55e',
        danger: '#dc3b41',
        amber: '#a15c00',
      },
      fontFamily: {
        sans: ['Inter Variable', 'Segoe UI Variable', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono Variable', 'Cascadia Code', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glass: '0 1px 0 rgb(255 255 255 / 0.9) inset, 0 10px 30px -12px rgb(60 66 100 / 0.22)',
        bolt: '0 14px 34px -10px rgb(245 168 0 / 0.65), 0 2px 0 rgb(255 255 255 / 0.55) inset, 0 -3px 8px rgb(214 140 0 / 0.35) inset',
      },
    },
  },
  plugins: [],
}
