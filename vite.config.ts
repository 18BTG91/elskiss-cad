import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relativa sökvägar: fungerar både lokalt och under GitHub Pages (/elskiss-cad/).
  base: './',
});
