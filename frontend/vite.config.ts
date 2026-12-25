import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, /api calls are proxied to the Express backend, so no CORS setup is needed.
// The defaults (5173 -> 5000) are unchanged; the automated tests start a second, isolated instance by
// setting VITE_DEV_PORT=5174 and VITE_PROXY_TARGET=http://localhost:5055 (see playwright.config.ts).
const port = Number(process.env.VITE_DEV_PORT) || 5173;
const target = process.env.VITE_PROXY_TARGET || 'http://localhost:5000';

export default defineConfig({
  plugins: [react()],
  server: {
    port,
    strictPort: Boolean(process.env.VITE_DEV_PORT),
    proxy: { '/api': { target, changeOrigin: true } },
  },
});
