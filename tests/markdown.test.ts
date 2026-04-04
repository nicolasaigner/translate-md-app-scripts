import { describe, it, expect } from 'vitest';
import { protect, restore, postProcess } from '../src/lib/markdown.js';

// ─── protect + restore (round-trip) ──────────────────────────────────────────

describe('protect → restore (round-trip)', () => {
  it('preserva o texto sem elementos especiais intocado', () => {
    const md = 'Este é um parágrafo simples sem nada especial.';
    const { text, tokens } = protect(md);
    expect(restore({ text, tokens })).toBe(md);
  });

  it('protege blocos de código cercados (```)', () => {
    const md = 'Texto antes.\n\n```js\nconsole.log("hello")\n```\n\nTexto depois.';
    const { text, tokens } = protect(md);
    expect(text).not.toContain('console.log');
    expect(text).not.toContain('```');
    expect(restore({ text, tokens })).toBe(md);
  });

  it('protege blocos de código com til (~~~)', () => {
    const md = '~~~python\nprint("oi")\n~~~\n';
    const { text, tokens } = protect(md);
    expect(text).not.toContain('print');
    expect(restore({ text, tokens })).toBe(md);
  });

  it('protege código inline (`...`)', () => {
    const md = 'Use o comando `npm install` para instalar as dependências.';
    const { text, tokens } = protect(md);
    expect(text).not.toContain('npm install');
    expect(text).toContain('para instalar'); // texto legível permanece
    expect(restore({ text, tokens })).toBe(md);
  });

  it('protege URL de links mas mantém o texto do link', () => {
    const md = 'Veja a [documentação oficial](https://example.com/docs) aqui.';
    const { text, tokens } = protect(md);
    expect(text).toContain('documentação oficial'); // texto traduzível
    expect(text).not.toContain('https://example.com/docs'); // URL protegida
    expect(restore({ text, tokens })).toBe(md);
  });

  it('protege URL de imagens mas mantém o alt text', () => {
    const md = '![Diagrama do fluxo](./assets/flow.png)';
    const { text, tokens } = protect(md);
    expect(text).toContain('Diagrama do fluxo'); // alt traduzível
    expect(text).not.toContain('./assets/flow.png'); // caminho protegido
    expect(restore({ text, tokens })).toBe(md);
  });

  it('protege frontmatter YAML', () => {
    const md = '---\ntitle: My Project\ndate: 2024-01-01\n---\n\nConteúdo aqui.';
    const { text, tokens } = protect(md);
    expect(text).not.toContain('title: My Project');
    expect(text).toContain('Conteúdo aqui'); // corpo traduzível
    expect(restore({ text, tokens })).toBe(md);
  });

  it('protege linhas separadoras de tabela', () => {
    const md = '| Coluna 1 | Coluna 2 |\n|----------|----------|\n| Valor 1  | Valor 2  |';
    const { text, tokens } = protect(md);
    expect(text).not.toContain('|----------|----------|');
    expect(text).toContain('Coluna 1'); // cabeçalho traduzível
    expect(restore({ text, tokens })).toBe(md);
  });

  it('protege URLs nuas (http/https)', () => {
    const md = 'Acesse https://example.com para mais informações.';
    const { text, tokens } = protect(md);
    expect(text).not.toContain('https://example.com');
    expect(text).toContain('para mais informações'); // contexto traduzível
    expect(restore({ text, tokens })).toBe(md);
  });

  it('mantém texto legível disponível para tradução em heading', () => {
    const md = '## Introduction to the project\n\nThis is a description.';
    const { text } = protect(md);
    expect(text).toContain('Introduction to the project');
    expect(text).toContain('This is a description');
  });

  it('lida corretamente com múltiplos elementos no mesmo arquivo', () => {
    const md = [
      '---',
      'title: Test',
      '---',
      '',
      '# Heading',
      '',
      'Paragraph with `inline code` and [a link](https://example.com).',
      '',
      '```bash',
      'echo "hello"',
      '```',
      '',
      '| A | B |',
      '|---|---|',
      '| 1 | 2 |',
    ].join('\n');

    const { text, tokens } = protect(md);
    expect(tokens.size).toBeGreaterThan(3);
    expect(restore({ text, tokens })).toBe(md);
  });
});

// ─── protect — verificações de conteúdo traduzível ───────────────────────────

describe('protect — conteúdo traduzível preservado', () => {
  it('mantém marcadores de heading (#)', () => {
    const md = '## Introdução\n\nTexto do parágrafo.';
    const { text } = protect(md);
    expect(text).toContain('##');
    expect(text).toContain('Introdução');
  });

  it('mantém marcadores de negrito e itálico', () => {
    const md = 'Texto com **negrito** e _itálico_ normal.';
    const { text } = protect(md);
    expect(text).toContain('**negrito**');
    expect(text).toContain('_itálico_');
  });

  it('mantém marcadores de lista', () => {
    const md = '- Item um\n- Item dois\n- Item três';
    const { text } = protect(md);
    expect(text).toContain('- Item um');
  });
});

// ─── postProcess ─────────────────────────────────────────────────────────────

describe('postProcess', () => {
  it('remove linhas em branco inseridas entre linhas de tabela', () => {
    const broken = '| Col 1 | Col 2 |\n\n| Val 1 | Val 2 |';
    expect(postProcess(broken)).toBe('| Col 1 | Col 2 |\n| Val 1 | Val 2 |');
  });

  it('remove múltiplas linhas em branco entre linhas de tabela', () => {
    const broken = '| A | B |\n\n\n\n| C | D |';
    expect(postProcess(broken)).toBe('| A | B |\n| C | D |');
  });

  it('remove indentação incorreta antes do pipe inicial', () => {
    const broken = '  | Col 1 | Col 2 |\n\t| Val 1 | Val 2 |';
    const result = postProcess(broken);
    expect(result).toContain('| Col 1 |');
    expect(result).toContain('| Val 1 |');
    expect(result).not.toMatch(/^\s+\|/m);
  });

  it('não altera Markdown sem tabelas', () => {
    const md = '# Título\n\nPaágrafo normal.\n\nOutro parágrafo.';
    expect(postProcess(md)).toBe(md);
  });
});
