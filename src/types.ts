/**
 * Overrides vindos do CLI — todos os campos são opcionais e aceitam undefined
 * (necessário por causa do `exactOptionalPropertyTypes: true` no tsconfig).
 */
export interface ConfigOverrides {
  gasUrl?: string | undefined;
  overwrite?: boolean | undefined;
  debug?: boolean | undefined;
  sourceLang?: string | undefined;
  targetLang?: string | undefined;
}

/** Configuração completa do CLI, montada a partir do .env + argumentos de linha de comando */
export interface Config {
  /** URL do Web App do Google Apps Script */
  gasUrl: string;
  /** Sobrescreve arquivos _pt.md já existentes */
  overwrite: boolean;
  /** Ativa logs detalhados */
  debug: boolean;
  /** Código do idioma de origem (padrão: "en") */
  sourceLang: string;
  /** Código do idioma de destino (padrão: "pt") */
  targetLang: string;
}

/** Texto Markdown com partes não traduzíveis substituídas por tokens */
export interface ProtectedContent {
  /** Texto com tokens no lugar de código, URLs, etc. */
  text: string;
  /** Mapa de token → conteúdo original */
  tokens: Map<string, string>;
}

/** Estatísticas ao fim de uma execução de tradução */
export interface TranslationStats {
  translated: number;
  skipped: number;
  errors: number;
}
