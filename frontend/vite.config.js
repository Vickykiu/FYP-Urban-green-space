import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => ({
  // Production assets are collected by Django and served from /static/.
  base: command === 'build' ? '/static/' : '/',
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: process.env.GIS_DEV_API_TARGET || 'http://127.0.0.1:8000', changeOrigin: true },
      '/account': { target: process.env.GIS_DEV_API_TARGET || 'http://127.0.0.1:8000', changeOrigin: true },
    },
  },
}));
