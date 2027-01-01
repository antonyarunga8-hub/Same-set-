import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
// /api goes to the functions emulator in development and to the Hosting rewrite in production.
const proxy = { '/api': { target: 'http://127.0.0.1:5101/demo-same-set/europe-west1/api', changeOrigin: true } };
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5273, strictPort: true, proxy, fs: { allow: ['../..'] } },
  preview: { port: 5273, strictPort: true, proxy },
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
});
