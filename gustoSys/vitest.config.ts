import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'calculs', include: ['packages/shared/tests/**/*.test.ts'], environment: 'node' },
      },
      {
        extends: true,
        test: {
          name: 'api',
          include: ['apps/api/tests/**/*.test.ts'],
          environment: 'node',
          globalSetup: ['apps/api/tests/setup-db.ts'],
          env: { DATABASE_URL: 'file:./test.db', JWT_SECRET: 'test', PIN_PEPPER: 'dev-pin-pepper-a-changer' },
          testTimeout: 30_000,
          hookTimeout: 120_000,
          fileParallelism: false,
        },
      },
    ],
  },
});
