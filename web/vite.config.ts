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
      '/api': 'http://localhost:4010',
      '/mock-media': 'http://localhost:4010',
      '/openapi.yaml': 'http://localhost:4010',
      '/docs': 'http://localhost:4010',
    },
  },
  preview: { port: 5173 },
});
