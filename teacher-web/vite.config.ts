import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Teacher Web App builds independently from the Expo Student App.
// Output: dist/ (deployable to any static host: Vercel, Netlify, Pages, ...)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
