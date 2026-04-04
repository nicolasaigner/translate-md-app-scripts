/** Limite seguro de caracteres por requisição ao GAS (LanguageApp.translate ~5.000 chars) */
const CHUNK_SIZE = 4_500;

/** Delay em ms entre chunks de um mesmo arquivo */
const DELAY_CHUNKS_MS = 1_000;

export const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

// ─── Chamada ao GAS ───────────────────────────────────────────────────────────

/**
 * Envia um único trecho de texto para o endpoint do Google Apps Script
 * e retorna o texto traduzido.
 *
 * @throws Erro descritivo caso o GAS retorne HTML (problema de permissão),
 *         JSON de erro, ou resposta inválida.
 */
export async function translateChunk(
  text: string,
  gasUrl: string,
  sourceLang: string,
  targetLang: string,
): Promise<string> {
  const params = new URLSearchParams({ text, source: sourceLang, target: targetLang });

  const response = await fetch(gasUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
    redirect: 'follow',
  });

  const raw = await response.text();

  // O GAS redireciona para login (status 302 → HTML) quando as permissões
  // de acesso do Web App não estão configuradas corretamente
  if (raw.trimStart().startsWith('<')) {
    throw new Error(
      `O GAS retornou uma página HTML ao invés de JSON (status ${response.status}).\n` +
      `Verifique se o Web App foi implantado com "Quem pode acessar: Qualquer pessoa".\n` +
      `URL: ${gasUrl}`,
    );
  }

  let data: { translated?: string; error?: string };
  try {
    data = JSON.parse(raw) as { translated?: string; error?: string };
  } catch {
    throw new Error(
      `GAS retornou uma resposta inválida (não é JSON válido):\n${raw.substring(0, 300)}`,
    );
  }

  if (data.error) {
    throw new Error(`GAS retornou erro: ${data.error}`);
  }

  return data.translated ?? '';
}

// ─── Divisão em chunks ────────────────────────────────────────────────────────

/**
 * Divide o texto em chunks respeitando o limite de caracteres.
 *
 * Estratégia:
 *   1. Se cabe em um único chunk → retorna direto
 *   2. Tenta dividir por parágrafos (\n\n) para preservar contexto
 *   3. Se um único parágrafo excede o limite → divide por linha
 */
export function splitIntoChunks(text: string, chunkSize = CHUNK_SIZE): string[] {
  if (text.length <= chunkSize) return [text];

  const paragraphs = text.split(/\n\n/);
  const chunks: string[] = [];
  let current = '';

  for (const paragraph of paragraphs) {
    // Parágrafo gigante: divide por linha
    if (paragraph.length > chunkSize) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      for (const line of paragraph.split('\n')) {
        if (current && (current + '\n' + line).length > chunkSize) {
          chunks.push(current.trim());
          current = line;
        } else {
          current = current ? `${current}\n${line}` : line;
        }
      }
      continue;
    }

    const candidate = current ? `${current}\n\n${paragraph}` : paragraph;
    if (candidate.length > chunkSize) {
      if (current) chunks.push(current.trim());
      current = paragraph;
    } else {
      current = candidate;
    }
  }

  if (current) chunks.push(current.trim());
  return chunks;
}

// ─── Tradução completa de um texto ───────────────────────────────────────────

/**
 * Traduz um texto completo, fazendo chunking automático se necessário.
 * Inclui delay entre chunks para respeitar o rate limit do GAS.
 */
export async function translateText(
  text: string,
  gasUrl: string,
  sourceLang: string,
  targetLang: string,
): Promise<string> {
  const chunks = splitIntoChunks(text);

  if (chunks.length === 1) {
    return translateChunk(chunks[0]!, gasUrl, sourceLang, targetLang);
  }

  const translated: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    translated.push(await translateChunk(chunks[i]!, gasUrl, sourceLang, targetLang));
    // Delay entre chunks, exceto após o último
    if (i < chunks.length - 1) {
      await delay(DELAY_CHUNKS_MS);
    }
  }

  return translated.join('\n\n');
}

/**
 * Testa se a URL do GAS está acessível e funcionando corretamente.
 * Retorna `true` se a conexão foi bem-sucedida.
 */
export async function testConnection(gasUrl: string): Promise<boolean> {
  try {
    const params = new URLSearchParams({ text: 'hello', source: 'en', target: 'pt' });
    const response = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      redirect: 'follow',
    });
    const raw = await response.text();
    if (raw.trimStart().startsWith('<')) return false;
    const data = JSON.parse(raw) as { translated?: string };
    return typeof data.translated === 'string' && data.translated.length > 0;
  } catch {
    return false;
  }
}
