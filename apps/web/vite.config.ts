import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const api = process.env.API_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // The same two paths nginx forwards in Docker, so the app never needs to know where the API is.
    proxy: {
      '/api': { target: api, rewrite: (path) => path.replace(/^\/api/, '') },
      '/socket.io': { target: api, ws: true },
    },
  },
});
