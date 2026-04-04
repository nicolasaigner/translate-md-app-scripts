import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node18',
  platform: 'node',
  // Adiciona o shebang no topo do bundle para funcionar como CLI
  banner: {
    js: '#!/usr/bin/env node',
  },
  clean: true,
  // CLI não precisa de declarações de tipo
  dts: false,
  // Não gera sourcemap no build de produção
  sourcemap: false,
});
