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
        test: { name: 'web', include: ['apps/web/tests/**/*.test.ts'], environment: 'node' },
      },
      {
        extends: true,
        test: {
          name: 'api',
          include: ['apps/api/tests/**/*.test.ts'],
          environment: 'node',
          globalSetup: ['apps/api/tests/setup-db.ts'],
          env: {
            DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5432/gustosys_test',
            DATABASE_URL_UNPOOLED: process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5432/gustosys_test',
            JWT_SECRET: 'test',
            PIN_PEPPER: 'dev-pin-pepper-a-changer',
            SEED_SECRET: 'secret-de-test-initialisation-demo',
          },
          testTimeout: 30_000,
          hookTimeout: 120_000,
          fileParallelism: false,
        },
      },
    ],
  },
});
