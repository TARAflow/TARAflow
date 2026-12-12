// PostCSS for Vite: Tailwind from tailwind.config.cjs (src/styles/index.css).
// No autoprefixer — the renderer is Electron's Chromium only.
module.exports = {
  plugins: {
    tailwindcss: {},
  },
};
