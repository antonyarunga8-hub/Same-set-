import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
// /api goes to the functions emulator in development and to the Hosting rewrite in production.
const proxy = { '/api': { target: 'http://127.0.0.1:5101/demo-same-set/europe-west1/api', changeOrigin: true } };
/** Sharing sites need a full address for the preview image, so the build adds the public origin when it is set. */
const sharing = (origin: string): Plugin => ({
  name: 'sharing-image',
  transformIndexHtml: (html) => html.replace('content="/og-image.jpg"', `content="${origin}/og-image.jpg"`),
});
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), sharing(loadEnv(mode, process.cwd(), 'VITE_').VITE_PUBLIC_ORIGIN ?? '')],
  server: { port: 5273, strictPort: true, proxy, fs: { allow: ['../..'] } },
  preview: { port: 5273, strictPort: true, proxy },
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
}));
