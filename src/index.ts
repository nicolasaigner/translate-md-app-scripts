import { Command } from 'commander';
import chalk from 'chalk';
import { loadConfig, validateConfig } from './lib/config.js';
import type { ConfigOverrides } from './types.js';
import { runTranslate } from './commands/translate.js';
import { runSetup } from './commands/setup.js';
import { testConnection } from './lib/translator.js';

const program = new Command();

program
  .name('translate-md-gas')
  .description(
    'Traduz arquivos Markdown em lote (en → pt-BR) usando Google Apps Script como backend gratuito.'
  )
  .version('1.0.0', '-v, --version', 'Exibe a versão atual');

// ─── Comando: translate (padrão) ─────────────────────────────────────────────

program
  .command('translate <caminho>', { isDefault: true })
  .description('Traduz todos os arquivos .md encontrados no caminho indicado (recursivo)')
  .option('-o, --overwrite',        'Sobrescreve arquivos já traduzidos (*_pt.md)')
  .option('-d, --debug',            'Ativa logs detalhados')
  .option('--gas-url <url>',        'URL do Google Apps Script (substitui a variável GAS_URL do .env)')
  .option('--source-lang <lang>',   'Idioma de origem (padrão: en)', 'en')
  .option('--target-lang <lang>',   'Idioma de destino (padrão: pt)', 'pt')
  .addHelpText('after', `
Exemplos:
  $ translate-md-gas translate ./docs
  $ translate-md-gas translate ./docs --overwrite
  $ translate-md-gas translate ./docs --target-lang es
  $ translate-md-gas translate ./docs --gas-url https://script.google.com/macros/s/.../exec

Saída:
  Cada arquivo "nome.md" gera "nome_pt.md" no mesmo diretório.
  Arquivos já traduzidos são ignorados (use --overwrite para forçar).
  `)
  .action(async (caminho: string, opts: ConfigOverrides) => {
    const config = loadConfig(opts);

    const errors = validateConfig(config);
    if (errors.length > 0) {
      console.error(chalk.red('\nErro de configuração:\n'));
      for (const err of errors) console.error(chalk.red(`  ${err}`));
      console.error('');
      process.exit(1);
    }

    if (config.debug) {
      console.log(chalk.gray('\n[DEBUG] Configuração carregada:'));
      console.log(chalk.gray(`  GAS_URL:     ${config.gasUrl}`));
      console.log(chalk.gray(`  sourceLang:  ${config.sourceLang}`));
      console.log(chalk.gray(`  targetLang:  ${config.targetLang}`));
      console.log(chalk.gray(`  overwrite:   ${config.overwrite}`));
    }

    await runTranslate(caminho, config);
  });

// ─── Comando: setup ───────────────────────────────────────────────────────────

program
  .command('setup')
  .description('Assistente interativo para criar e configurar o Google Apps Script')
  .addHelpText('after', `
  Guia passo a passo para:
    1. Criar um projeto gratuito no Google Apps Script
    2. Colar e configurar o código do Web App
    3. Publicar com as permissões corretas
    4. Testar a conexão
    5. Salvar a URL no arquivo .env
  `)
  .action(async () => {
    await runSetup();
  });

// ─── Comando: check ───────────────────────────────────────────────────────────

program
  .command('check')
  .description('Testa se a conexão com o Google Apps Script está funcionando')
  .option('--gas-url <url>', 'URL do GAS (substitui a variável GAS_URL do .env)')
  .action(async (opts: ConfigOverrides) => {
    const config = loadConfig(opts);

    const errors = validateConfig(config);
    if (errors.length > 0) {
      console.error(chalk.red('\nErro de configuração:\n'));
      for (const err of errors) console.error(chalk.red(`  ${err}`));
      console.error('');
      process.exit(1);
    }

    console.log(chalk.cyan('\nTestando conexão com o Google Apps Script...'));
    console.log(chalk.gray(`  URL: ${config.gasUrl}\n`));

    const ok = await testConnection(config.gasUrl);

    if (ok) {
      console.log(chalk.green('  ✓ Conexão bem-sucedida! O GAS está respondendo corretamente.\n'));
    } else {
      console.error(chalk.red('  ✗ Falha na conexão. Verifique:'));
      console.error(chalk.gray('    • Se o Web App está publicado com "Quem pode acessar: Qualquer pessoa"'));
      console.error(chalk.gray('    • Se a URL está correta no arquivo .env'));
      console.error(chalk.gray('    • Execute "translate-md-gas setup" para reconfigurar\n'));
      process.exit(1);
    }
  });

program.parse(process.argv);
