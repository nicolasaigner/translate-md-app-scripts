import { config as loadDotenv } from 'dotenv';
import path from 'path';
import type { Config, ConfigOverrides } from '../types.js';

/**
 * Carrega a configuração mesclando variáveis de ambiente (.env no cwd) com
 * os overrides passados pelo CLI. O CLI sempre tem prioridade.
 */
export function loadConfig(overrides: ConfigOverrides = {}): Config {
  // Carrega o .env do diretório atual onde o usuário está rodando o comando
  loadDotenv({ path: path.join(process.cwd(), '.env') });

  return {
    gasUrl: overrides.gasUrl ?? process.env['GAS_URL'] ?? '',
    overwrite: overrides.overwrite ?? false,
    debug: overrides.debug ?? process.env['DEBUG'] === 'true',
    sourceLang: overrides.sourceLang ?? process.env['SOURCE_LANG'] ?? 'en',
    targetLang: overrides.targetLang ?? process.env['TARGET_LANG'] ?? 'pt',
  };
}

/**
 * Valida a configuração e retorna uma lista de erros encontrados.
 * Retorna array vazio se tudo estiver OK.
 */
export function validateConfig(config: Config): string[] {
  const errors: string[] = [];

  if (!config.gasUrl) {
    errors.push(
      'GAS_URL não definido.\n' +
      '  → Execute "translate-md-gas setup" para configurar o Google Apps Script.\n' +
      '  → Ou crie um arquivo .env com: GAS_URL=https://script.google.com/macros/s/.../exec'
    );
  } else if (!config.gasUrl.startsWith('https://script.google.com/macros/')) {
    errors.push(
      `GAS_URL parece inválida: ${config.gasUrl}\n` +
      '  → A URL deve começar com https://script.google.com/macros/s/'
    );
  }

  return errors;
}
