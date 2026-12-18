import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the built game works from any folder on any host.
  base: './',
  server: { port: 5180 },
  test: { include: ['test/**/*.test.ts'] },
});
