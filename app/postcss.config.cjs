const path = require('node:path')

// The config path is absolute so the build works whatever folder it is started from.
module.exports = {
  plugins: {
    tailwindcss: { config: path.join(__dirname, 'tailwind.config.cjs') },
    autoprefixer: {},
  },
}
