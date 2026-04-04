import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Usa globals para não precisar importar describe/it/expect em cada teste
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Exibe cada teste individualmente no console
    reporter: 'verbose',
  },
});
