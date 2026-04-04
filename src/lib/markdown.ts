import type { ProtectedContent } from '../types.js';

// ─── Formato de token ────────────────────────────────────────────────────────
// Usa %%PREFIX_N%% — pouco provável de aparecer em texto natural ou ser
// transformado pelo tradutor. O índice global garante unicidade entre categorias.

let tokenIndex = 0;

function nextToken(prefix: string): string {
  return `%%${prefix}_${tokenIndex++}%%`;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ─── Proteção ────────────────────────────────────────────────────────────────

/**
 * Substitui elementos não traduzíveis do Markdown por tokens temporários.
 *
 * Ordem importa: blocos maiores antes de inline, para evitar que um regex
 * interno "coma" parte de um bloco externo.
 *
 * Elementos protegidos:
 *   1. Frontmatter YAML/TOML (--- ... ---)
 *   2. Blocos de código cercados (``` ou ~~~)
 *   3. Blocos de código indentados (4 espaços ou tab)
 *   4. Código inline (`...`)
 *   5. Blocos HTML (tags block-level completas)
 *   6. Tags HTML inline (<tag attr="val">)
 *   7. URL de imagens  — mantém o texto alt para tradução
 *   8. URL de links    — mantém o texto do link para tradução
 *   9. Definições de referência de links [id]: url
 *  10. URLs nuas (http/https)
 *  11. Linhas separadoras de tabela (| --- | :---: |)
 */
export function protect(markdown: string): ProtectedContent {
  tokenIndex = 0;
  const tokens = new Map<string, string>();
  let text = markdown;

  // 1. Frontmatter YAML/TOML — deve ser o primeiro item do arquivo
  //    A captura inclui o \n final; retorna só o token (sem '\n' extra)
  text = text.replace(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/m, (match) => {
    const token = nextToken('FRONTMATTER');
    tokens.set(token, match);
    return token;
  });

  // 2. Blocos de código cercados (``` ou ~~~), com ou sem linguagem
  //    A captura inclui o \n após o fechamento; retorna só o token
  text = text.replace(/(`{3,}|~{3,})[^\n]*\n[\s\S]*?\1[ \t]*(\r?\n|$)/gm, (match) => {
    const token = nextToken('CODE_BLOCK');
    tokens.set(token, match);
    return token;
  });

  // 3. Blocos de código indentados (4 espaços ou tab no início da linha)
  //    Captura sequências contíguas de linhas indentadas
  text = text.replace(/((?:(?:    |\t)[^\n]*\n?)+)/g, (match) => {
    // Só protege se o bloco tiver pelo menos uma linha não vazia
    if (match.trim().length === 0) return match;
    const token = nextToken('INDENTED_CODE');
    tokens.set(token, match);
    return token;
  });

  // 4. Código inline — ANTES das tags HTML para não confundir `<tag>` dentro de code
  text = text.replace(/`[^`\n]+`/g, (match) => {
    const token = nextToken('INLINE_CODE');
    tokens.set(token, match);
    return token;
  });

  // 5. Blocos HTML (elementos block-level que ocupam múltiplas linhas)
  const blockTags = 'div|p|pre|table|thead|tbody|tfoot|tr|td|th|ul|ol|li|details|summary|blockquote|figure|figcaption|section|article|aside|header|footer|nav|main';
  const htmlBlockRegex = new RegExp(
    `<(?:${blockTags})[^>]*>[\\s\\S]*?<\\/(?:${blockTags})>`,
    'gi'
  );
  text = text.replace(htmlBlockRegex, (match) => {
    const token = nextToken('HTML_BLOCK');
    tokens.set(token, match);
    return token;
  });

  // 6. Tags HTML inline (self-closing ou abertura/fechamento simples)
  text = text.replace(/<\/?[a-zA-Z][a-zA-Z0-9]*(?:\s[^>]*)?\/?>/g, (match) => {
    const token = nextToken('HTML_TAG');
    tokens.set(token, match);
    return token;
  });

  // 7. Imagens: protege apenas a URL, mantém o alt para tradução
  //    ![alt text](url "título opcional")
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, urlPart) => {
    const token = nextToken('IMG_URL');
    tokens.set(token, urlPart);
    return `![${alt}](${token})`;
  });

  // 8. Links: protege apenas a URL, mantém o texto do link para tradução
  //    [texto do link](url "título opcional")
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, linkText, urlPart) => {
    const token = nextToken('LINK_URL');
    tokens.set(token, urlPart);
    return `[${linkText}](${token})`;
  });

  // 9. Definições de referência de links: [id]: https://...
  text = text.replace(/^\[[^\]]+\]:\s*\S+(?:\s+"[^"]*")?$/gm, (match) => {
    const token = nextToken('REF_DEF');
    tokens.set(token, match);
    return token;
  });

  // 10. URLs nuas (não dentro de parênteses de link — já capturadas acima)
  text = text.replace(/https?:\/\/[^\s)>\]"']+/g, (match) => {
    const token = nextToken('BARE_URL');
    tokens.set(token, match);
    return token;
  });

  // 11. Linhas separadoras de tabela Markdown (| --- | :---: | ---: |)
  text = text.replace(/^\|[-|:\s]+\|[ \t]*$/gm, (match) => {
    const token = nextToken('TABLE_SEP');
    tokens.set(token, match);
    return token;
  });

  return { text, tokens };
}

// ─── Restauração ─────────────────────────────────────────────────────────────

/**
 * Restaura todos os tokens para seu conteúdo original.
 * Percorre em ordem reversa para garantir que tokens aninhados (se existirem)
 * sejam restaurados de dentro para fora.
 */
export function restore(content: ProtectedContent): string {
  let text = content.text;

  // Percorre em ordem reversa de inserção
  const entries = [...content.tokens.entries()].reverse();

  for (const [token, original] of entries) {
    const escaped = escapeRegex(token);
    text = text.replace(new RegExp(escaped, 'g'), original);
  }

  return text;
}

// ─── Pós-processamento ───────────────────────────────────────────────────────

/**
 * Corrige problemas comuns de formatação introduzidos pelo tradutor:
 *
 *  - Linhas em branco inseridas dentro de tabelas (linha |\n\n|  →  |\n|)
 *  - Espaços ou tabs extras antes do pipe inicial de uma linha de tabela
 */
export function postProcess(markdown: string): string {
  let result = markdown;

  // Tabelas: remove linhas em branco entre linhas que começam com |
  result = result.replace(/(\|[^\n]+)\n\n+(\|)/g, '$1\n$2');

  // Tabelas: remove indentação incorreta antes do pipe inicial
  result = result.replace(/^[ \t]+(\|)/gm, '$1');

  return result;
}
