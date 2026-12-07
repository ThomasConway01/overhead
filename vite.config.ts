// Written by Thomas Conway
// Vite build and Vitest unit-test configuration for Overhead.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Build: a plain static site in dist/, served by Cloudflare Workers static assets.
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,
    // The offline demo data set is a deliberate ~200 kB lazy chunk.
    chunkSizeWarningLimit: 700,
  },

  // Local dev and preview servers. Playwright runs against the preview server.
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true },

  // Unit tests: the data and story logic is pure, so Node is all it needs.
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
  },
});
