import fs from 'fs/promises';
import path from 'path';
import chalk from 'chalk';
import { confirm } from '@inquirer/prompts';
import { protect, restore, postProcess } from '../lib/markdown.js';
import { translateText, delay } from '../lib/translator.js';
import type { Config, TranslationStats } from '../types.js';

/** Diretórios que nunca devem ser varridos */
const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'out',
  '.vscode', '.idea', '__tests__', '__mocks__', '.cache', 'coverage',
]);

/** Delay em ms entre arquivos para respeitar o rate limit do GAS */
const DELAY_FILES_MS = 1_500;

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Calcula o caminho de saída para um arquivo traduzido.
 * Ex: `README.md` → `README_pt.md`
 */
function outputPath(filePath: string, targetLang: string): string {
  const ext = path.extname(filePath);
  const base = filePath.slice(0, -ext.length);
  return `${base}_${targetLang}${ext}`;
}

/**
 * Processa (traduz) um único arquivo Markdown.
 */
export async function processFile(
  filePath: string,
  config: Config,
  stats: TranslationStats,
): Promise<void> {
  const out = outputPath(filePath, config.targetLang);

  if (!config.overwrite && (await fileExists(out))) {
    if (config.debug) {
      console.log(chalk.gray(`  ↷ Ignorando (já traduzido): ${path.basename(out)}`));
    }
    stats.skipped++;
    return;
  }

  const rel = path.relative(process.cwd(), filePath);
  console.log(chalk.cyan(`  ◆ Traduzindo: ${rel}`));

  try {
    const content = await fs.readFile(filePath, 'utf-8');

    if (config.debug) {
      console.log(chalk.gray(`    → Tamanho original: ${content.length} caracteres`));
    }

    // 1. Protege elementos não traduzíveis
    const protected_ = protect(content);

    if (config.debug) {
      console.log(chalk.gray(`    → Tokens criados: ${protected_.tokens.size}`));
      console.log(chalk.gray(`    → Tamanho após proteção: ${protected_.text.length} chars`));
    }

    // 2. Traduz (com chunking automático se necessário)
    const translatedText = await translateText(
      protected_.text,
      config.gasUrl,
      config.sourceLang,
      config.targetLang,
    );

    // 3. Restaura os elementos protegidos
    const restored = restore({ text: translatedText, tokens: protected_.tokens });

    // 4. Corrige problemas comuns de formatação (ex: tabelas quebradas)
    const final = postProcess(restored);

    await fs.writeFile(out, final, 'utf-8');
    console.log(chalk.green(`  ✓ Salvo: ${path.relative(process.cwd(), out)}`));
    stats.translated++;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(chalk.red(`  ✗ Erro: ${path.basename(filePath)}\n    ${msg}`));
    if (config.debug) console.error(error);
    stats.errors++;
  }
}

/**
 * Varre recursivamente um diretório e traduz todos os arquivos .md encontrados.
 */
export async function translateDirectory(
  dirPath: string,
  config: Config,
  stats: TranslationStats,
): Promise<void> {
  let entries;
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    console.error(chalk.red(`Não foi possível ler o diretório: ${dirPath}`));
    stats.errors++;
    return;
  }

  if (config.debug) {
    console.log(chalk.gray(`  Varrendo: ${dirPath} (${entries.length} itens)`));
  }

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) {
        if (config.debug) console.log(chalk.gray(`  ↷ Pulando diretório: ${entry.name}`));
        continue;
      }
      await translateDirectory(fullPath, config, stats);
      continue;
    }

    if (!entry.isFile() || !fullPath.endsWith('.md')) continue;

    // Ignora arquivos que já são saída de tradução (ex: README_pt.md)
    if (fullPath.endsWith(`_${config.targetLang}.md`)) {
      if (config.debug) {
        console.log(chalk.gray(`  ↷ Ignorando arquivo de saída: ${entry.name}`));
      }
      continue;
    }

    await processFile(fullPath, config, stats);

    // Delay para respeitar o rate limit do GAS entre arquivos
    if (stats.translated > 0 || stats.errors > 0) {
      await delay(DELAY_FILES_MS);
    }
  }
}

/**
 * Ponto de entrada do comando `translate`.
 * Pede confirmação quando --overwrite está ativo.
 */
export async function runTranslate(
  targetPath: string,
  config: Config,
): Promise<void> {
  // Resolve o caminho absoluto
  const resolved = path.resolve(targetPath);

  // Verifica se o caminho existe
  let stat;
  try {
    stat = await fs.stat(resolved);
  } catch {
    console.error(chalk.red(`\nCaminho não encontrado: ${resolved}`));
    process.exit(1);
  }

  // Confirmação quando --overwrite está ativo
  if (config.overwrite) {
    console.log(chalk.yellow('\n⚠  Flag --overwrite ativada.'));
    console.log(chalk.yellow('   Arquivos já traduzidos (*_pt.md) serão sobrescritos permanentemente.\n'));
    const confirmed = await confirm({
      message: 'Deseja continuar mesmo assim?',
      default: false,
    });
    if (!confirmed) {
      console.log(chalk.gray('\nOperação cancelada. Nenhum arquivo foi modificado.'));
      process.exit(0);
    }
  }

  const stats: TranslationStats = { translated: 0, skipped: 0, errors: 0 };

  console.log(chalk.bold(`\nIniciando tradução: ${resolved}\n`));

  if (stat.isDirectory()) {
    await translateDirectory(resolved, config, stats);
  } else if (stat.isFile() && resolved.endsWith('.md')) {
    await processFile(resolved, config, stats);
  } else {
    console.error(chalk.red('O caminho informado não é um diretório nem um arquivo .md.'));
    process.exit(1);
  }

  // Resumo final
  console.log(chalk.bold('\n─────────────────────────────'));
  console.log(`  ${chalk.green(`✓ Traduzidos: ${stats.translated}`)}`);
  if (stats.skipped > 0) console.log(`  ${chalk.gray(`↷ Ignorados:  ${stats.skipped}`)}`);
  if (stats.errors > 0)  console.log(`  ${chalk.red(`✗ Erros:      ${stats.errors}`)}`);
  console.log(chalk.bold('─────────────────────────────\n'));

  if (stats.errors > 0) process.exit(1);
}
