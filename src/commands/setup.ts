import fs from 'fs/promises';
import path from 'path';
import { exec } from 'child_process';
import { input, confirm, select } from '@inquirer/prompts';
import chalk from 'chalk';
import { testConnection } from '../lib/translator.js';

// ─── Código do Google Apps Script ────────────────────────────────────────────

const GAS_CODE = `function doPost(e) {
  try {
    var text   = e.parameter.text;
    var source = e.parameter.source || "en";
    var target = e.parameter.target || "pt";

    var translatedText = LanguageApp.translate(text, source, target);

    return ContentService
      .createTextOutput(JSON.stringify({ translated: translatedText }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({ error: error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;

const APPSSCRIPT_JSON = `{
  "timeZone": "America/Sao_Paulo",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "webapp": {
    "executeAs": "USER_DEPLOYING",
    "access": "ANYONE_ANONYMOUS"
  }
}`;

// ─── Utilitários ─────────────────────────────────────────────────────────────

function openBrowser(url: string): void {
  const cmd =
    process.platform === 'win32' ? `start "" "${url}"` :
    process.platform === 'darwin' ? `open "${url}"` :
    `xdg-open "${url}"`;
  exec(cmd);
}

function divider(): void {
  console.log(chalk.gray('─'.repeat(60)));
}

function step(n: number, total: number, title: string): void {
  console.log('');
  divider();
  console.log(chalk.bold.cyan(`  Passo ${n}/${total} — ${title}`));
  divider();
}

function info(text: string): void {
  console.log(chalk.gray(`  ${text}`));
}

function warn(text: string): void {
  console.log(chalk.yellow(`  ⚠  ${text}`));
}

function success(text: string): void {
  console.log(chalk.green(`  ✓  ${text}`));
}

// ─── Salva .env ───────────────────────────────────────────────────────────────

async function saveEnv(gasUrl: string): Promise<void> {
  const envPath = path.join(process.cwd(), '.env');
  let existing = '';

  try {
    existing = await fs.readFile(envPath, 'utf-8');
  } catch {
    // Arquivo não existe ainda — será criado
  }

  if (existing.includes('GAS_URL=')) {
    // Substitui a linha existente
    const updated = existing.replace(/^GAS_URL=.*$/m, `GAS_URL=${gasUrl}`);
    await fs.writeFile(envPath, updated, 'utf-8');
  } else {
    // Adiciona ao final (ou cria o arquivo)
    const newContent = existing
      ? `${existing.trimEnd()}\nGAS_URL=${gasUrl}\n`
      : `GAS_URL=${gasUrl}\n`;
    await fs.writeFile(envPath, newContent, 'utf-8');
  }
}

// ─── Assistente de configuração ───────────────────────────────────────────────

export async function runSetup(): Promise<void> {
  console.clear();
  console.log('');
  console.log(chalk.bold.cyan('  ╔══════════════════════════════════════════════╗'));
  console.log(chalk.bold.cyan('  ║   translate-md-gas  —  Assistente de Setup   ║'));
  console.log(chalk.bold.cyan('  ╚══════════════════════════════════════════════╝'));
  console.log('');
  console.log('  Este assistente vai te guiar para criar e configurar o');
  console.log('  Google Apps Script que será usado como backend de tradução.');
  console.log('');
  info('Você vai precisar de uma conta Google (Gmail). É gratuito!');
  console.log('');

  const proceed = await confirm({
    message: 'Pronto para começar?',
    default: true,
  });

  if (!proceed) {
    console.log(chalk.gray('\n  Configuração cancelada. Rode "translate-md-gas setup" quando quiser.\n'));
    return;
  }

  // ── Passo 1: Criar projeto ─────────────────────────────────────────────────

  step(1, 5, 'Criar o projeto no Google Apps Script');
  console.log('');
  info('Acesse o editor do Apps Script em:');
  console.log(`\n  ${chalk.underline.blue('https://script.google.com')}\n`);
  info('1. Clique em "Novo projeto"');
  info('2. Dê um nome ao projeto (ex: "Translate MD")');
  console.log('');

  const openNow = await confirm({
    message: 'Abrir o Google Apps Script no navegador agora?',
    default: true,
  });

  if (openNow) {
    openBrowser('https://script.google.com');
    console.log('');
    info('Navegador aberto! Continue por lá e volte aqui quando criar o projeto.');
  }

  await input({ message: 'Pressione Enter quando tiver criado o projeto...' });

  // ── Passo 2: Colar o código ────────────────────────────────────────────────

  step(2, 5, 'Colar o código do Web App');
  console.log('');
  info('No editor do Apps Script:');
  info('1. Apague TODO o código que aparece no editor (o "function myFunction()")');
  info('2. Cole o código abaixo:');
  console.log('');
  console.log(chalk.bgGray.white('  ┌─ Cole este código no editor do Apps Script ──────────────┐'));
  console.log('');
  // Exibe o código com destaque
  for (const line of GAS_CODE.split('\n')) {
    console.log(`  ${chalk.cyan(line)}`);
  }
  console.log('');
  console.log(chalk.bgGray.white('  └────────────────────────────────────────────────────────────┘'));
  console.log('');
  info('3. Salve com Ctrl+S (ou Cmd+S no Mac)');
  console.log('');

  await input({ message: 'Pressione Enter quando tiver colado e salvo o código...' });

  // ── Passo 3: Configurar appsscript.json ───────────────────────────────────

  step(3, 5, 'Configurar o arquivo appsscript.json');
  console.log('');
  info('Ainda no editor do Apps Script:');
  info('1. Clique no ícone de engrenagem ⚙  (Configurações do projeto)');
  info('2. Ative: "Mostrar arquivo de manifesto appsscript.json no editor"');
  info('3. Volte ao editor e clique no arquivo "appsscript.json" no painel esquerdo');
  info('4. Substitua TODO o conteúdo pelo JSON abaixo:');
  console.log('');
  console.log(chalk.bgGray.white('  ┌─ Conteúdo do appsscript.json ─────────────────────────────┐'));
  console.log('');
  for (const line of APPSSCRIPT_JSON.split('\n')) {
    console.log(`  ${chalk.yellow(line)}`);
  }
  console.log('');
  console.log(chalk.bgGray.white('  └────────────────────────────────────────────────────────────┘'));
  console.log('');
  warn('Os campos "executeAs" e "access" são críticos — não altere os valores!');
  info('5. Salve com Ctrl+S');
  console.log('');

  await input({ message: 'Pressione Enter quando tiver configurado o appsscript.json...' });

  // ── Passo 4: Publicar como Web App ────────────────────────────────────────

  step(4, 5, 'Publicar como Web App');
  console.log('');
  info('No editor do Apps Script:');
  info('1. Clique em "Implantar" → "Nova implantação"');
  info('2. Em "Selecione o tipo", escolha "App da Web"');
  info('3. Configure os campos conforme abaixo:');
  console.log('');
  console.log(`  ${'Campo'.padEnd(25)} ${'Valor obrigatório'}`);
  console.log(`  ${chalk.gray('─'.repeat(55))}`);
  console.log(`  ${'Executar como:'.padEnd(25)} ${chalk.green('Eu (seu-email@gmail.com)')}`);
  console.log(`  ${'Quem pode acessar:'.padEnd(25)} ${chalk.green('Qualquer pessoa')}`);
  console.log('');
  warn('"Qualquer pessoa" — NÃO escolha "com Conta do Google" ou receberá erro 401.');
  console.log('');
  info('4. Clique em "Implantar" e autorize as permissões solicitadas');
  info('5. Copie a URL gerada (começa com https://script.google.com/macros/s/...)');
  console.log('');

  await input({ message: 'Pressione Enter quando tiver a URL do Web App em mãos...' });

  // ── Passo 5: Inserir e testar a URL ───────────────────────────────────────

  step(5, 5, 'Inserir e testar a URL');
  console.log('');

  let gasUrl = '';
  let connectionOk = false;

  // Loop de tentativas para a URL
  for (let attempt = 1; attempt <= 3; attempt++) {
    gasUrl = await input({
      message: 'Cole aqui a URL do Web App:',
      validate: (value) => {
        if (!value.startsWith('https://script.google.com/macros/')) {
          return 'A URL deve começar com https://script.google.com/macros/s/';
        }
        return true;
      },
    });

    console.log('');
    info('Testando conexão...');

    connectionOk = await testConnection(gasUrl);

    if (connectionOk) {
      success('Conexão bem-sucedida! O GAS está respondendo corretamente.');
      break;
    } else {
      console.log('');
      warn('Não foi possível conectar ao GAS. Possíveis causas:');
      info('  • O Web App não foi implantado com "Quem pode acessar: Qualquer pessoa"');
      info('  • A URL foi copiada incorretamente');
      info('  • O GAS ainda está processando a implantação (aguarde 1 minuto)');
      console.log('');

      if (attempt < 3) {
        const retry = await confirm({
          message: `Tentar novamente? (tentativa ${attempt}/3)`,
          default: true,
        });
        if (!retry) break;
      }
    }
  }

  // ── Salvar configuração ───────────────────────────────────────────────────

  console.log('');

  const saveChoice = await select({
    message: 'Onde deseja salvar a GAS_URL?',
    choices: [
      {
        name: 'Arquivo .env no diretório atual (recomendado)',
        value: 'env',
        description: 'Cria/atualiza o arquivo .env com GAS_URL=...',
      },
      {
        name: 'Apenas mostrar na tela (configurar depois manualmente)',
        value: 'print',
      },
    ],
  });

  if (saveChoice === 'env') {
    await saveEnv(gasUrl);
    success(`GAS_URL salva em: ${path.join(process.cwd(), '.env')}`);
  } else {
    console.log('');
    info('Adicione a linha abaixo ao seu arquivo .env:');
    console.log(`\n  ${chalk.green(`GAS_URL=${gasUrl}`)}\n`);
  }

  // ── Conclusão ─────────────────────────────────────────────────────────────

  console.log('');
  divider();
  console.log('');

  if (connectionOk) {
    console.log(chalk.bold.green('  🎉 Configuração concluída com sucesso!'));
    console.log('');
    console.log('  Agora você pode traduzir arquivos com:');
    console.log('');
    console.log(`  ${chalk.cyan('translate-md-gas')} ${chalk.yellow('<caminho/para/seus/markdowns>')}`);
  } else {
    console.log(chalk.bold.yellow('  ⚠  Configuração salva, mas a conexão não foi confirmada.'));
    console.log('');
    info('Quando a URL estiver funcionando, teste com:');
    console.log(`\n  ${chalk.cyan('translate-md-gas check')}\n`);
  }

  console.log('');
  divider();
  console.log('');
}
