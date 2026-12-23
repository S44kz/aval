// Travas da squad. Lê o evento do Claude Code no stdin e, quando preciso, nega a ação.
//
// 1. Org: validate, deploy e outras escritas só passam se o usuário digitou, sozinha numa
//    mensagem, a frase "autorizo validate em <alias>" ou "autorizo deploy em <alias>".
// 2. Autoria: cada agente da squad só altera os arquivos do próprio papel.
//
// É uma trava contra engano e excesso de iniciativa do agente, não uma sandbox.
// Desligar: variável de ambiente SF_GUARD=off antes de abrir o Claude Code.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MINUTOS = 30;
const ARQUIVO = 'sf-guard-autorizacoes.json';

// ---------------------------------------------------------------- autorizações

function arquivoEstado() {
  const dir = process.env.CLAUDE_PLUGIN_DATA || path.join(os.homedir(), '.claude', 'sf-guard');
  return path.join(dir, ARQUIVO);
}
function lerEstado() {
  try {
    const lista = JSON.parse(fs.readFileSync(arquivoEstado(), 'utf8'));
    return Array.isArray(lista) ? lista.filter((a) => a.expira > Date.now()) : [];
  } catch {
    return [];
  }
}
function gravarEstado(lista) {
  fs.mkdirSync(path.dirname(arquivoEstado()), { recursive: true });
  fs.writeFileSync(arquivoEstado(), JSON.stringify(lista, null, 2));
}
const daSessao = (sessao) => lerEstado().filter((a) => a.sessao === sessao);

const FRASE = /^autorizo\s+(?:o\s+)?(validate|deploy)\s+(?:em|na|no)\s+(?:org\s+)?["'`]?([\w.@+-]+?)["'`]?[.!]?$/i;
const FRASE_SOLTA = /autorizo\s+(?:o\s+)?(?:validate|deploy)/i;

/** Só vale a mensagem inteira: relatórios de agentes e textos colados não autorizam nada. */
export function lerFrase(prompt) {
  const m = FRASE.exec(String(prompt ?? '').trim());
  return m ? { nivel: m[1].toLowerCase(), alias: m[2] } : null;
}

function aoReceberMensagem(ev) {
  const texto = String(ev.prompt ?? '').trim();
  const contexto = (t) => ({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: t } });
  const frase = lerFrase(texto);
  if (frase) {
    const outras = lerEstado().filter((a) => !(a.sessao === ev.session_id && a.alias === frase.alias));
    gravarEstado([...outras, { sessao: ev.session_id, ...frase, expira: Date.now() + MINUTOS * 60000 }]);
    return contexto(
      `Trava da squad: o usuário autorizou ${frase.nivel} na org "${frase.alias}" nesta sessão, por ${MINUTOS} minutos.` +
        (frase.nivel === 'validate' ? ' Não vale para deploy.' : ' O parecer do QA continua obrigatório antes do deploy.')
    );
  }
  if (/^revogo\s+(?:a\s+|as\s+)?autoriza(?:ção|cao|ções|coes)[.!]?$/i.test(texto)) {
    gravarEstado(lerEstado().filter((a) => a.sessao !== ev.session_id));
    return contexto('Trava da squad: autorizações de org desta sessão revogadas.');
  }
  if (FRASE_SOLTA.test(texto)) {
    return contexto(
      'Trava da squad: esta mensagem fala em autorizar validate ou deploy, mas não liberou nada. A trava só abre quando o usuário envia, sozinha numa mensagem, a frase "autorizo validate em <alias>" ou "autorizo deploy em <alias>". Se a intenção for essa, peça que ele a envie.'
    );
  }
  return null;
}

// ------------------------------------------------------------- leitura do comando

/** Quebra a linha de comando em segmentos de tokens, respeitando aspas. */
export function segmentar(cmd) {
  const texto = cmd.replace(/\\\r?\n/g, ' ').replace(/`\r?\n/g, ' ').replace(/\^\r?\n/g, ' ');
  const segs = [];
  let toks = [];
  let tok = null;
  let aspas = null;
  const fechaTok = () => { if (tok !== null) { toks.push(tok); tok = null; } };
  const fechaSeg = (sep) => { fechaTok(); if (toks.length) segs.push({ toks, sep }); toks = []; };
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '\\' && aspas === '"' && '"\\'.includes(texto[i + 1] ?? ' ')) { tok += texto[++i]; continue; }
      if (c === aspas) aspas = null;
      else tok += c;
    } else if (c === '"' || c === "'") { aspas = c; tok ??= ''; }
    else if (/[\n\r;|&(){}]/.test(c)) fechaSeg(c);
    else if (/\s/.test(c)) fechaTok();
    else tok = (tok ?? '') + c;
  }
  fechaSeg('');
  return segs;
}

const nomeBase = (t) => t.replace(/\\/g, '/').split('/').pop().toLowerCase().replace(/\.(cmd|exe|bat)$/, '');
const EMBRULHOS = new Set(['npx', 'pnpx', 'bunx', 'sudo', 'env', 'time', 'nohup', 'command', 'exec', 'call', 'winpty', 'timeout', 'xargs', 'start', 'dlx', 'if', 'then', 'else', 'do', 'while', '!', 'dotenv']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'cmd', 'powershell', 'pwsh', 'eval', 'iex', 'invoke-expression', 'source', '.']);
const SO_TEXTO = new Set(['echo', 'printf', 'grep', 'egrep', 'rg', 'git', 'gh', 'cat', 'head', 'tail', 'less', 'ls', 'findstr', 'select-string', 'write-output', 'write-host', 'get-content', 'which', 'where', 'get-command', 'test', '[']);

const SF_ESCRITA = /\b(?:sf|sfdx)\b[\s,]+[^\n;|&]*?(?:project[\s,:]+(?:deploy|delete)|deploy[\s,:]+(?:metadata|project)|source[\s,:]+(?:deploy|push|delete)|mdapi[\s,:]+deploy|apex[\s,:]+run|org[\s,:]+delete|data[\s,:]+(?:create|update|upsert|delete|import))/i;
const semDisfarce = (s) => s.replace(/["'`\\^]/g, '');

function lerScript(arq, cwd) {
  try {
    const p = path.resolve(cwd, arq);
    const st = fs.statSync(p);
    return st.isFile() && st.size < 1_000_000 ? fs.readFileSync(p, 'utf8') : null;
  } catch {
    return null;
  }
}

/** Devolve as operações de org que o comando faria: { nivel, alias, motivo }. */
export function analisar(cmd, cwd = process.cwd(), prof = 0) {
  if (prof > 4) return [{ nivel: 'nunca', motivo: 'o comando tem camadas demais para ser conferido' }];
  const achados = [];
  const segs = segmentar(cmd);
  const vaiParaShell = segs.some((s) => SHELLS.has(nomeBase(s.toks[0])) || nomeBase(s.toks[0]) === 'xargs');

  for (const { toks } of segs) {
    for (const t of toks) {
      for (const m of t.matchAll(/\$\(([\s\S]*?)\)|`([^`]+)`/g)) achados.push(...analisar(m[1] ?? m[2], cwd, prof + 1));
    }
    let i = 0;
    let embrulhado = false;
    while (i < toks.length) {
      const b = nomeBase(toks[i]);
      if (/^\$?[\w:]+=/.test(toks[i])) i++;
      else if (EMBRULHOS.has(b)) { embrulhado = true; i++; }
      else if (embrulhado && (/^-/.test(toks[i]) || /^\d+[smh]?$/.test(toks[i]))) i++;
      else break;
    }
    if (i >= toks.length) continue;
    const base = nomeBase(toks[i]).replace(/@[\w.]+$/, '');
    const args = toks.slice(i + 1);

    if (base === 'sf' || base === 'sfdx' || /^@salesforce\/cli/.test(toks[i]) || /^sfdx-cli/.test(base)) {
      const a = classificar(args, base === 'sfdx', cwd);
      if (a) achados.push(a);
      continue;
    }
    if (SHELLS.has(base)) {
      const enc = args.findIndex((a) => /^-e(nc\w*)?$/i.test(a) && /shell|pwsh/.test(base));
      if (enc >= 0 && args[enc + 1]) {
        achados.push(...analisar(Buffer.from(args[enc + 1], 'base64').toString('utf16le'), cwd, prof + 1));
        continue;
      }
      const resto = args.filter((a) => !/^[-/]\w+$/.test(a));
      const script = resto[0] && lerScript(resto[0], cwd);
      achados.push(...analisar(script ?? resto.join(' '), cwd, prof + 1));
      continue;
    }
    if (['npm', 'pnpm', 'yarn', 'bun'].includes(base)) {
      const nome = args.filter((a) => !a.startsWith('-') && a !== 'run' && a !== 'run-script')[0];
      const pkg = lerScript('package.json', cwd);
      let corpo;
      try { corpo = JSON.parse(pkg ?? '{}').scripts?.[nome]; } catch { /* package.json inválido */ }
      if (corpo) {
        const extra = args.includes('--') ? ' ' + args.slice(args.indexOf('--') + 1).join(' ') : '';
        achados.push(...analisar(corpo + extra, cwd, prof + 1));
        continue;
      }
      if (args[0] === 'exec' || args[0] === 'dlx') {
        achados.push(...analisar(args.slice(1).filter((a) => a !== '--').join(' '), cwd, prof + 1));
        continue;
      }
    }
    const arqScript = [toks[i], ...args].find((a) => /\.(sh|ps1|cmd|bat|m?js|cjs|ts|py)$/i.test(a));
    if (arqScript && !SO_TEXTO.has(base)) {
      const corpo = lerScript(arqScript, cwd);
      if (corpo && /\.(sh|ps1|cmd|bat)$/i.test(arqScript) && arqScript === toks[i]) {
        achados.push(...analisar(corpo, cwd, prof + 1));
        continue;
      }
      if (corpo && ['node', 'python', 'python3', 'tsx', 'deno'].includes(base) && SF_ESCRITA.test(semDisfarce(corpo))) {
        achados.push({ nivel: 'nunca', motivo: `o script ${arqScript} chama o Salesforce CLI para alterar uma org; rode o comando sf diretamente` });
        continue;
      }
    }
    if (SF_ESCRITA.test(semDisfarce(toks.slice(i).join(' '))) && (!SO_TEXTO.has(base) || vaiParaShell)) {
      achados.push({ nivel: 'nunca', motivo: 'o comando chama o Salesforce CLI de um jeito que a trava não consegue conferir; rode o comando sf diretamente' });
    }
  }
  return achados;
}

function valorDe(args, nomes) {
  const v = [];
  args.forEach((a, i) => {
    const [n, ...r] = a.split('=');
    if (!nomes.includes(n)) return;
    v.push(r.length ? r.join('=') : args[i + 1] ?? '');
  });
  return v;
}

/** Classifica um comando do Salesforce CLI. Leitura devolve null. */
export function classificar(args, legado, cwd = process.cwd()) {
  if (args.some((a) => a === '--help' || a === '-h')) return null;
  let k = 0;
  while (k < args.length && args[k].startsWith('-')) k++;
  const palavras = [];
  for (; k < args.length && !args[k].startsWith('-'); k++) palavras.push(...args[k].toLowerCase().split(':'));
  const antigo = legado || palavras[0] === 'force';
  // O CLI aceita as palavras em qualquer ordem, então comparamos como conjunto.
  const p = new Set(palavras.slice(0, 5));
  const tem = (...w) => w.every((x) => p.has(x));
  const algum = (...w) => w.some((x) => p.has(x));

  let nivel = null;
  let oque = palavras.slice(0, 4).join(' ');
  if (tem('org', 'delete') || tem('project', 'delete') || tem('source', 'delete')) return { nivel: 'nunca', motivo: `"${oque}" apaga metadata ou org` };
  if (algum('alias', 'login', 'auth') && (algum('set', 'unset', 'login') || p.has('auth'))) return { nivel: 'alias', motivo: `"${oque}" pode mudar para onde um alias aponta` };
  if (p.has('deploy')) {
    if (algum('report', 'preview', 'cancel')) return null;
    const seco = args.includes('--dry-run') || args.includes('--checkonly') || (antigo && args.includes('-c'));
    nivel = p.has('validate') || seco ? 'validate' : 'deploy';
  } else if (tem('source', 'push')) nivel = 'deploy';
  else if (tem('apex', 'run') || tem('apex', 'execute') || tem('apex', 'test')) {
    if (p.has('test')) { if (p.has('run')) nivel = 'validate'; }
    else nivel = 'deploy';
  } else if (p.has('data') && algum('create', 'update', 'upsert', 'delete', 'import')) nivel = 'deploy';
  else if (p.has('package') && algum('install', 'uninstall', 'promote')) nivel = 'deploy';
  else if (algum('assign', 'password') && algum('org', 'user')) nivel = 'deploy';
  else if (algum('community', 'agent') && algum('publish', 'activate', 'deactivate', 'create')) nivel = 'deploy';
  else if (tem('api', 'request')) {
    const metodo = valorDe(args, ['--method', '-X'])[0];
    if ((metodo && metodo.toUpperCase() !== 'GET') || (p.has('graphql') && /\bmutation\b/i.test(args.join(' ')))) nivel = 'deploy';
  }
  if (!nivel) return null;

  const proibidas = args.find((a) => /^--(ignore-?errors|purge-?on-?delete|pre-destructive-changes|post-destructive-changes|predestructivechanges|postdestructivechanges)\b/i.test(a)) || (!antigo && p.has('deploy') && args.includes('-r') ? '-r' : null);
  if (proibidas) return { nivel: 'nunca', motivo: `a opção ${proibidas} ignora erros ou apaga metadata` };
  for (const d of valorDe(args, ['--metadata-dir', '--deploydir'])) {
    try {
      if (fs.readdirSync(path.resolve(cwd, d)).some((f) => /^destructiveChanges.*\.xml$/i.test(f))) return { nivel: 'nunca', motivo: `a pasta ${d} contém destructiveChanges` };
    } catch { /* pasta ausente ou .zip */ }
  }
  const alvos = [...new Set(valorDe(args, ['--target-org', '-o', '--targetusername', '-u']))];
  return { nivel, oque, alias: alvos.length === 1 && /^[\w.@+-]+$/.test(alvos[0]) ? alvos[0] : null };
}

// ------------------------------------------------------------------- autoria

const agente = (ev) => String(ev.agent_type ?? '').split(':').pop();

const DO_FRONT = ['lwc', 'aura', 'flexipages', 'messageChannels', 'pages', 'components'];
const DO_BACK = ['classes', 'triggers', 'objects', 'flows', 'permissionsets', 'permissionsetgroups', 'customMetadata', 'customPermissions', 'namedCredentials', 'externalCredentials', 'remoteSiteSettings', 'manifest'];

/** Motivo para negar a escrita, ou null. `rel` usa barras normais. */
export function violaAutoria(papel, rel) {
  const r = '/' + rel.replace(/\\/g, '/').replace(/^\.?\//, '');
  const em = (pastas) => pastas.find((d) => r.toLowerCase().includes(`/${d.toLowerCase()}/`));
  const backlog = /\/docs\/backlog\//i.test(r);
  const evidencia = /\/docs\/backlog\/evidencias\//i.test(r);
  switch (papel) {
    case 'sf-pm-pa':
      return backlog ? null : 'o sf-pm-pa só escreve em docs/backlog/';
    case 'sf-tech-lead':
    case 'sf-qa-reviewer':
      return `o ${papel} é somente leitura`;
    case 'sf-dev-backend': {
      if (backlog && !evidencia) return 'o backlog é do sf-pm-pa; aqui o dev só grava em docs/backlog/evidencias/';
      const d = em(DO_FRONT);
      return d ? `a pasta ${d}/ é do sf-dev-frontend` : null;
    }
    case 'sf-dev-frontend': {
      if (backlog && !evidencia) return 'o backlog é do sf-pm-pa; aqui o dev só grava em docs/backlog/evidencias/';
      const d = em(DO_BACK);
      return d ? `a pasta ${d}/ é do sf-dev-backend` : null;
    }
    default:
      return null;
  }
}

function relativo(arq, ev) {
  const abs = path.resolve(ev.cwd || process.cwd(), arq);
  for (const raiz of [process.env.CLAUDE_PROJECT_DIR, ev.cwd]) {
    if (!raiz) continue;
    const r = path.relative(raiz, abs);
    if (r && !r.startsWith('..') && !path.isAbsolute(r)) return r;
  }
  const n = abs.replace(/\\/g, '/');
  const i = n.toLowerCase().indexOf('/force-app/');
  return i >= 0 ? n.slice(i + 1) : n;
}

const GRAVA = /^(rm|mv|cp|tee|touch|del|erase|move|copy|ren|remove-item|move-item|copy-item|rename-item|new-item|set-content|add-content|out-file|clear-content|ri|mi|cpi|ni|sc|ac)$/;

/** Arquivos que o comando de terminal claramente grava. */
export function gravados(cmd) {
  const saida = [];
  for (const m of cmd.matchAll(/(?<![=\-<])>{1,2}\s*(?:"([^"]+)"|'([^']+)'|([^\s;|&"'<>]+))/g)) saida.push(m[1] ?? m[2] ?? m[3]);
  for (const { toks } of segmentar(cmd)) {
    const b = nomeBase(toks[0]);
    const alvos = toks.slice(1).filter((t) => !t.startsWith('-'));
    if (/^(cp|copy|copy-item|cpi)$/.test(b)) saida.push(...alvos.slice(-1));
    else if (GRAVA.test(b)) saida.push(...alvos);
    else if (b === 'sed' && toks.some((t) => /^-\w*i|^--in-place/.test(t))) saida.push(...alvos.slice(1));
    else if (b === 'git' && /^(checkout|restore|rm|mv)$/.test(toks[1] ?? '')) saida.push(...alvos.slice(1));
    else if (toks.some((t) => /prettier|eslint/i.test(t)) && toks.some((t) => t === '--write' || t === '-w' || t === '--fix')) saida.push(...alvos);
  }
  return saida.filter((f) => /[\\/]/.test(f)).map((f) => (/\.\w+$/.test(f) ? f : f + '/'));
}

// ------------------------------------------------------------------- decisão

function conferirOrg(achado, ev) {
  if (achado.nivel === 'nunca') return `${achado.motivo}. A squad nunca faz isso; se for mesmo necessário, o usuário roda o comando no próprio terminal.`;
  const lista = daSessao(ev.session_id);
  if (achado.nivel === 'alias') return lista.length ? `${achado.motivo}, e há uma autorização de org aberta. O usuário precisa enviar "revogo autorização" antes.` : null;
  const papel = agente(ev);
  if (/^sf-(dev-frontend|pm-pa|tech-lead|qa-reviewer)$/.test(papel)) return `o ${papel} não fala com org; quem executa validate e deploy é o sf-dev-backend.`;
  if (!achado.alias) return `"${achado.oque}" precisa de um único --target-org escrito por extenso, sem variável, para a trava conferir a org.`;
  const ok = lista.some((a) => a.alias === achado.alias && (a.nivel === 'deploy' || a.nivel === achado.nivel));
  if (ok) return null;
  return `"${achado.oque}" na org "${achado.alias}" exige autorização de ${achado.nivel}. Não tente outro caminho: peça ao usuário que envie, sozinha numa mensagem, a frase: autorizo ${achado.nivel} em ${achado.alias}`;
}

export function decidir(ev) {
  const t = ev.tool_name ?? '';
  const inp = ev.tool_input ?? {};
  const mexeNaTrava = (s) => String(s).includes(ARQUIVO);

  if (t === 'Bash' || t === 'PowerShell') {
    const cmd = String(inp.command ?? '');
    if (mexeNaTrava(cmd)) return 'o registro de autorizações só é alterado pela própria trava.';
    if (/\bclaude\b/i.test(cmd) && FRASE_SOLTA.test(cmd)) return 'a autorização precisa ser digitada pelo usuário nesta sessão.';
    for (const a of analisar(cmd, ev.cwd)) {
      const n = conferirOrg(a, ev);
      if (n) return n;
    }
    const papel = agente(ev);
    if (papel.startsWith('sf-')) {
      for (const f of gravados(cmd)) {
        const n = violaAutoria(papel, relativo(f, ev) + (f.endsWith('/') ? '/' : ''));
        if (n) return `${n} (${f}). Descreva a mudança no relatório para o dono do arquivo.`;
      }
    }
    return null;
  }
  if (t === 'CronCreate' || t === 'ScheduleWakeup') {
    return FRASE_SOLTA.test(JSON.stringify(inp)) ? 'a autorização não pode ser agendada; precisa ser digitada pelo usuário.' : null;
  }
  if (t.startsWith('mcp__')) {
    const alias = inp.usernameOrAlias ?? inp.targetOrg ?? inp.username ?? null;
    if (t.endsWith('__delete_org')) return conferirOrg({ nivel: 'nunca', motivo: 'a ferramenta apaga uma org' }, ev);
    const nivel = t.endsWith('__run_apex_test') || inp.checkOnly === true ? 'validate' : 'deploy';
    return conferirOrg({ nivel, oque: t.split('__').pop(), alias }, ev);
  }
  const arq = inp.file_path ?? inp.notebook_path;
  if (arq) {
    if (mexeNaTrava(arq)) return 'o registro de autorizações só é alterado pela própria trava.';
    const n = violaAutoria(agente(ev), relativo(arq, ev));
    if (n) return `${n} (${arq}). Descreva a mudança no relatório para o dono do arquivo.`;
  }
  return null;
}

function negar(motivo) {
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `Trava da squad: ${motivo}` } };
}

function principal() {
  if (/^(off|0|false)$/i.test(process.env.SF_GUARD ?? '')) return;
  const ev = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, ''));
  let saida = null;
  if (ev.hook_event_name === 'UserPromptSubmit') saida = aoReceberMensagem(ev);
  else if (ev.hook_event_name === 'PreToolUse') {
    try {
      const motivo = decidir(ev);
      if (motivo) saida = negar(motivo);
    } catch (e) {
      // Erro interno só bloqueia o que parece alterar uma org.
      if (ev.tool_name?.startsWith('mcp__') || SF_ESCRITA.test(semDisfarce(String(ev.tool_input?.command ?? '')))) saida = negar(`erro interno ao conferir o comando (${e.message}).`);
    }
  }
  if (saida) process.stdout.write(JSON.stringify(saida));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
