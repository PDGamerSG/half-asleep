import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: { watch: { ignored: [`${process.cwd()}/.worktrees/**`, '**/tools/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'], exclude: ['.worktrees/**', 'node_modules/**'] },
});
