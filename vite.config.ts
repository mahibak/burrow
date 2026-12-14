import { defineConfig } from 'vite';

// Relative base so the build works from any folder or sub-path (e.g. GitHub Pages).
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
});
