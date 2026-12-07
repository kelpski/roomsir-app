import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://roomsir:roomsir@localhost:5432/roomsir_test',
      PAYMENTS_MODE: 'dev',
      APP_URL: 'http://localhost:5173',
      UPLOAD_DIR: '/tmp/roomsir-test-uploads',
      RUN_WORKER: 'false',
    },
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
