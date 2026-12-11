import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Set akurasi AI (npm run eval): memanggil Claude sungguhan, jadi dipisah dari `npm test` dan CI.
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'node',
    include: ['evals/**/*.eval.ts'],
    testTimeout: 600_000,
    hookTimeout: 60_000,
  },
});
