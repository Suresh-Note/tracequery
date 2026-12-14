import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Plotly dependencies reference the Node global in browser builds.
  define: { global: 'globalThis' },
  server: {
    proxy: {
      '/api/': 'http://127.0.0.1:8002',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    globals: true,
  },
})
