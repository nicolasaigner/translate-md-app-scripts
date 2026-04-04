import { describe, it, expect, vi, afterEach } from 'vitest';
import { splitIntoChunks, translateChunk, translateText } from '../src/lib/translator.js';

const FAKE_URL = 'https://script.google.com/macros/s/fake/exec';

afterEach(() => {
  vi.restoreAllMocks();
});

// ─── splitIntoChunks ──────────────────────────────────────────────────────────

describe('splitIntoChunks', () => {
  it('retorna um único chunk para texto curto', () => {
    const text = 'Texto curto que cabe em um chunk só.';
    expect(splitIntoChunks(text, 4500)).toEqual([text]);
  });

  it('retorna um único chunk para texto exatamente no limite', () => {
    const text = 'a'.repeat(4500);
    expect(splitIntoChunks(text, 4500)).toEqual([text]);
  });

  it('divide por parágrafos quando o texto excede o limite', () => {
    const para = 'a'.repeat(2000);
    const text = `${para}\n\n${para}\n\n${para}`;
    const chunks = splitIntoChunks(text, 4500);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(4500);
    }
  });

  it('preserva todo o conteúdo após o split', () => {
    // Sem espaço trailing para não interferir com o trim() interno
    const para = 'palavra '.repeat(499) + 'palavra'; // ~4000 chars sem espaço final
    const text = `${para}\n\n${para}\n\n${para}`;
    const chunks = splitIntoChunks(text, 4500);
    // Reunindo os chunks deve recuperar o texto original (separado por \n\n)
    const reunited = chunks.join('\n\n');
    expect(reunited).toBe(text);
  });

  it('divide por linhas quando um único parágrafo excede o limite', () => {
    const linhaLonga = 'x'.repeat(1000) + '\n';
    const paragrafoGigante = linhaLonga.repeat(6); // ~6000 chars
    const chunks = splitIntoChunks(paragrafoGigante, 4500);
    expect(chunks.length).toBeGreaterThan(1);
  });
});

// ─── translateChunk ───────────────────────────────────────────────────────────

describe('translateChunk', () => {
  it('retorna o texto traduzido em caso de sucesso', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      text: () => Promise.resolve(JSON.stringify({ translated: 'Olá mundo' })),
      status: 200,
    }));

    const result = await translateChunk('Hello world', FAKE_URL, 'en', 'pt');
    expect(result).toBe('Olá mundo');
  });

  it('envia os parâmetros corretos na requisição', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      text: () => Promise.resolve(JSON.stringify({ translated: 'Traduzido' })),
      status: 200,
    });
    vi.stubGlobal('fetch', fetchMock);

    await translateChunk('Test text', FAKE_URL, 'en', 'pt');

    expect(fetchMock).toHaveBeenCalledWith(FAKE_URL, expect.objectContaining({
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }));

    const body = fetchMock.mock.calls[0][1].body as string;
    expect(body).toContain('text=Test+text');
    expect(body).toContain('source=en');
    expect(body).toContain('target=pt');
  });

  it('lança erro quando o GAS retorna HTML (problema de permissão)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      text: () => Promise.resolve('<html><body>Login required</body></html>'),
      status: 302,
    }));

    await expect(translateChunk('Hello', FAKE_URL, 'en', 'pt'))
      .rejects.toThrow('HTML');
  });

  it('lança erro quando o GAS retorna JSON com campo "error"', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      text: () => Promise.resolve(JSON.stringify({ error: 'Translation limit exceeded' })),
      status: 200,
    }));

    await expect(translateChunk('Hello', FAKE_URL, 'en', 'pt'))
      .rejects.toThrow('GAS retornou erro');
  });

  it('lança erro quando a resposta não é JSON válido', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      text: () => Promise.resolve('resposta inválida que não é json'),
      status: 200,
    }));

    await expect(translateChunk('Hello', FAKE_URL, 'en', 'pt'))
      .rejects.toThrow('inválida');
  });

  it('retorna string vazia se "translated" estiver ausente no JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      text: () => Promise.resolve(JSON.stringify({})),
      status: 200,
    }));

    const result = await translateChunk('Hello', FAKE_URL, 'en', 'pt');
    expect(result).toBe('');
  });
});

// ─── translateText (com chunking) ─────────────────────────────────────────────

describe('translateText', () => {
  it('traduz texto curto em uma única chamada', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      text: () => Promise.resolve(JSON.stringify({ translated: 'Texto traduzido' })),
      status: 200,
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await translateText('Short text', FAKE_URL, 'en', 'pt');
    expect(result).toBe('Texto traduzido');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('une múltiplos chunks traduzidos com \\n\\n', async () => {
    const para = 'a'.repeat(3000);
    const text = `${para}\n\n${para}`;

    let callCount = 0;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => {
      callCount++;
      return Promise.resolve({
        text: () => Promise.resolve(JSON.stringify({ translated: `chunk${callCount}` })),
        status: 200,
      });
    }));

    const result = await translateText(text, FAKE_URL, 'en', 'pt');
    expect(result).toContain('chunk1');
    expect(result).toContain('chunk2');
    expect(result).toContain('\n\n');
  });
});
