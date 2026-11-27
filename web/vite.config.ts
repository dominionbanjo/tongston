import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/mock-media': 'http://localhost:4000',
      '/openapi.yaml': 'http://localhost:4000',
      '/docs': 'http://localhost:4000',
    },
  },
  preview: { port: 5173 },
});
