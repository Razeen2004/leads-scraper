import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The Node API (built next) will run on 3001; the dashboard talks to it through /api.
    proxy: { '/api': 'http://localhost:3001' },
  },
});
