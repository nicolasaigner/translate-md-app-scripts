# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Comandos principais

```bash
npm install          # Instalar dependências
npm run build        # Compilar TypeScript → dist/ (via tsup)
npm run dev          # Compilar em watch mode
npm test             # Rodar todos os testes (vitest run)
npm run test:watch   # Testes em modo watch
```

**Executar durante desenvolvimento (sem build):**
```bash
node --experimental-strip-types src/index.ts --help
node --experimental-strip-types src/index.ts translate <caminho>
node --experimental-strip-types src/index.ts setup
node --experimental-strip-types src/index.ts check
```

**Executar o CLI compilado diretamente:**
```bash
node dist/index.js translate <caminho>
node dist/index.js setup
node dist/index.js check
```

## Comandos do CLI

| Comando | Descrição |
|---------|-----------|
| `translate <caminho>` | Traduz todos os `.md` recursivamente (comando padrão) |
| `setup` | Assistente interativo de configuração do Google Apps Script |
| `check` | Testa se a conexão com o GAS está funcionando |

Flags do `translate`: `--overwrite / -o`, `--debug / -d`, `--gas-url <url>`, `--source-lang <lang>`, `--target-lang <lang>`

## Configuração de ambiente

Criar `.env` a partir de `.env.example`:
```env
GAS_URL=https://script.google.com/macros/s/<token>/exec
# DEBUG=true
# SOURCE_LANG=en
# TARGET_LANG=pt
```

## Arquitetura

```
src/
  index.ts              # Entry point — monta os comandos com commander
  types.ts              # Config, ConfigOverrides, ProtectedContent, TranslationStats
  commands/
    translate.ts        # Lógica de tradução: processFile, translateDirectory, runTranslate
    setup.ts            # Assistente interativo de configuração do GAS (5 passos)
  lib/
    config.ts           # loadConfig() mescla .env + CLI args; validateConfig() valida GAS_URL
    markdown.ts         # protect(), restore(), postProcess()
    translator.ts       # translateChunk(), splitIntoChunks(), translateText(), testConnection()
tests/
  markdown.test.ts      # Testes de protect/restore/postProcess
  translator.test.ts    # Testes de splitIntoChunks e translateChunk (fetch mockado)
```

### Fluxo principal

```
CLI (commander) → loadConfig() + validateConfig()
               → runTranslate(path, config)
               → translateDirectory() [recursivo]
               → processFile()
                   1. protect(content)     — tokeniza elementos não traduzíveis
                   2. translateText()      — divide em chunks, chama GAS, junta
                   3. restore()            — devolve tokens ao original
                   4. postProcess()        — corrige formatação de tabelas
                   5. fs.writeFile()       — salva nome_pt.md
```

### Proteção de Markdown (`src/lib/markdown.ts`)

A função `protect()` substitui por tokens `%%PREFIX_N%%` (em ordem):
1. Frontmatter YAML/TOML
2. Blocos de código cercados (` ``` ` / `~~~`)
3. Blocos de código indentados
4. Código inline (`` `...` ``)
5. Blocos HTML block-level
6. Tags HTML inline
7. URLs de imagens (mantém alt text para tradução)
8. URLs de links (mantém texto do link para tradução)
9. Definições de referência de links
10. URLs nuas (http/https)
11. Linhas separadoras de tabela (`| --- |`)

`restore()` faz substituição exata dos tokens (sem `\s*` ao redor) para preservar espaços originais.

### Configuração TypeScript

- `module: nodenext`, `target: esnext`, `strict: true`, `exactOptionalPropertyTypes: true`
- Por causa do `exactOptionalPropertyTypes`, use `ConfigOverrides` (não `Partial<Config>`) para valores opcionais que podem ser `undefined`
- Build de produção em `dist/` via `tsup` (shebang `#!/usr/bin/env node` adicionado pelo `banner` do tsup)
- Arquivos publicados no npm: `dist/`, `docs/gas/`, `README.md`, `LICENSE`

### Backend GAS

O código do Web App está em [docs/gas/app_script.gs](docs/gas/app_script.gs) e o manifesto em [docs/gas/appscript.json](docs/gas/appscript.json). O Web App precisa ser implantado com `access: ANYONE_ANONYMOUS`.
