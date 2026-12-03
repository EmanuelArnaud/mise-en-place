import { defineConfig } from 'vitest/config';

// VITE_BASE define o caminho de publicação (ex.: "/nome-do-repositorio/" no GitHub Pages).
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500, // o Phaser sozinho passa de 1 MB
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
