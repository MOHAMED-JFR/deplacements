import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // En développement, les appels /api sont transmis au serveur NestJS
    proxy: {
      '/api': 'http://127.0.0.1:3000',
    },
  },
  build: {
    sourcemap: false, // ne pas publier le code source en production
  },
});
