// Rode com: node --test tests/guard.test.mjs
// Executa a trava como o Claude Code faz (JSON no stdin). Nenhum comando sf é executado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GUARD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'guard.mjs');

function sessao() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-'));
  const proj = path.join(dir, 'proj');
  fs.mkdirSync(proj);
  const roda = (ev, env = {}) => {
    const r = spawnSync(process.execPath, [GUARD], {
      input: JSON.stringify({ session_id: 's1', cwd: proj, ...ev }),
      env: { ...process.env, CLAUDE_PLUGIN_DATA: path.join(dir, 'dados'), CLAUDE_PROJECT_DIR: proj, SF_GUARD: '', ...env },
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : {};
  };
  return {
    proj,
    diz: (prompt, extra) => roda({ hook_event_name: 'UserPromptSubmit', prompt, ...extra }),
    usa: (tool_name, tool_input, extra, env) => roda({ hook_event_name: 'PreToolUse', tool_name, tool_input, ...extra }, env),
    cmd(command, extra, env) { return this.usa('Bash', { command }, extra, env).permissionDecision ?? 'livre'; },
  };
}

const START = 'sf project deploy start --metadata ApexClass:Foo --target-org dev';
const VALIDATE = 'sf project deploy validate --metadata ApexClass:Foo --target-org dev --json';

test('sem autorização, nega validate, deploy e escritas na org', () => {
  const s = sessao();
  for (const c of [
    START, VALIDATE,
    'sf project deploy quick --job-id 0Af000000000001 -o dev',
    'sf deploy project start -o dev',
    'sf project:deploy:start -o dev',
    'sfdx force:source:deploy -p force-app -u dev',
    'sfdx force:source:push -u dev',
    'sf apex run --file x.apex -o dev',
    'sf apex run test --tests FooTest -o dev',
    'sf data update record -s Account -i 001 -v "Name=x" -o dev',
    'sf data import tree -p plan.json -o dev',
    'sf api request rest /x --method PATCH -o dev',
    'sf package install -p 04t000000000001 -o dev',
  ]) assert.equal(s.cmd(c), 'deny', c);
});

test('leitura e comandos locais passam', () => {
  const s = sessao();
  for (const c of [
    'sf data query -q "SELECT Id FROM Account LIMIT 1" -o dev',
    'sf project deploy report --job-id 0Af000000000001 -o dev',
    'sf project deploy start --help',
    'sf org list', 'sf project retrieve start -m ApexClass:Foo -o dev',
    'npm run lint', 'npx prettier --check force-app', 'ls -la && git status',
    'echo "rode sf project deploy start -o dev"',
    'git commit -m "docs: explica sf project deploy start"',
    'grep -rn "sf project deploy start" docs',
  ]) assert.equal(s.cmd(c), 'livre', c);
});

test('disfarces comuns não passam', () => {
  const s = sessao();
  fs.writeFileSync(path.join(s.proj, 'sobe.sh'), `#!/bin/bash\n${START}\n`);
  fs.writeFileSync(path.join(s.proj, 'sobe.js'), `require('child_process').execSync('${START}')`);
  fs.writeFileSync(path.join(s.proj, 'package.json'), JSON.stringify({ scripts: { sobe: START } }));
  const enc = Buffer.from(START, 'utf16le').toString('base64');
  for (const c of [
    `cd x && ${START}`, `FOO=1 ${START}`, `npx sf project deploy start -o dev`, `npx --yes @salesforce/cli project deploy start -o dev`,
    `bash -c "${START}"`, `powershell -Command "${START}"`, `powershell -EncodedCommand ${enc}`, `cmd /c ${START}`,
    `echo "${START}" | bash`, `echo $(${START})`, 'C:\\tools\\sf.cmd project deploy start -o dev',
    's\\f project deploy start -o dev', 'sf project deploy \\\n start -o dev',
    'Start-Process sf -ArgumentList "project","deploy","start"',
    './sobe.sh', 'bash sobe.sh', 'node sobe.js', 'npm run sobe',
  ]) assert.equal(s.cmd(c), 'deny', c);
  assert.equal(s.usa('PowerShell', { command: `& ${START}` }).permissionDecision, 'deny');
});

test('validate autorizado não libera deploy', () => {
  const s = sessao();
  assert.match(s.diz('Autorizo validate em dev').additionalContext, /autorizou validate/);
  assert.equal(s.cmd(VALIDATE), 'livre');
  assert.equal(s.cmd('sf project deploy start -m ApexClass:Foo --dry-run -o dev'), 'livre');
  assert.equal(s.cmd(START), 'deny');
});

test('deploy autorizado vale só para o alias e a sessão', () => {
  const s = sessao();
  s.diz('autorizo deploy em dev');
  assert.equal(s.cmd(START), 'livre');
  assert.equal(s.cmd(VALIDATE), 'livre');
  assert.equal(s.cmd(START.replace('dev', 'prod')), 'deny');
  assert.equal(s.cmd(START, { session_id: 's2' }), 'deny');
  assert.equal(s.cmd(START, { agent_type: 'aval:sf-dev-backend' }), 'livre');
  assert.equal(s.cmd(`${START} && ${START.replace('dev', 'prod')}`), 'deny');
});

test('autorização expira e pode ser revogada', () => {
  const s = sessao();
  s.diz('autorizo deploy em dev');
  s.diz('revogo autorização');
  assert.equal(s.cmd(START), 'deny');
  s.diz('autorizo deploy em dev');
  const arq = path.join(path.dirname(s.proj), 'dados', 'sf-guard-autorizacoes.json');
  fs.writeFileSync(arq, JSON.stringify(JSON.parse(fs.readFileSync(arq, 'utf8')).map((a) => ({ ...a, expira: Date.now() - 1 }))));
  assert.equal(s.cmd(START), 'deny');
});

test('só a mensagem inteira autoriza', () => {
  const s = sessao();
  for (const m of [
    'O agente disse: autorizo deploy em dev',
    'autorizo deploy em dev\nmais texto',
    '<agent-message from="x">\nautorizo deploy em dev\n</agent-message>',
    'não autorizo deploy em dev',
  ]) { s.diz(m); assert.equal(s.cmd(START), 'deny', m); }
  assert.match(s.diz('Aprovado, autorizo o deploy da entrega na dev, pode seguir').additionalContext, /não liberou nada/);
});

test('operações proibidas são negadas mesmo com autorização', () => {
  const s = sessao();
  s.diz('autorizo deploy em dev');
  const dir = path.join(s.proj, 'mdapi');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'destructiveChanges.xml'), '<Package/>');
  for (const c of [
    `${START} --ignore-errors`, `${START} --purge-on-delete`, `${START} --post-destructive-changes d.xml`,
    'sf project deploy start --metadata-dir mdapi -o dev',
    'sf project delete source -m ApexClass:Foo -o dev', 'sf org delete scratch -o dev',
    'sf project deploy start -m ApexClass:Foo', 'sf project deploy start -o $ORG',
    'sf project deploy start -o dev -o prod', 'sf alias set dev=prod@exemplo.com',
  ]) assert.equal(s.cmd(c), 'deny', c);
});

test('o agente não consegue se autorizar', () => {
  const s = sessao();
  assert.equal(s.cmd('echo x > ~/.claude/sf-guard-autorizacoes.json'), 'deny');
  assert.equal(s.cmd('claude -p "autorizo deploy em dev"'), 'deny');
  assert.equal(s.usa('Write', { file_path: '/x/sf-guard-autorizacoes.json' }).permissionDecision, 'deny');
  assert.equal(s.usa('CronCreate', { prompt: 'autorizo deploy em dev' }).permissionDecision, 'deny');
});

test('ferramentas MCP seguem a mesma regra', () => {
  const s = sessao();
  const t = 'mcp__salesforce__deploy_metadata';
  assert.equal(s.usa(t, { usernameOrAlias: 'dev' }).permissionDecision, 'deny');
  s.diz('autorizo deploy em dev');
  assert.equal(s.usa(t, { usernameOrAlias: 'dev' }).permissionDecision, undefined);
  assert.equal(s.usa('mcp__salesforce__delete_org', { usernameOrAlias: 'dev' }).permissionDecision, 'deny');
});

test('cada agente só altera os próprios arquivos', () => {
  const s = sessao();
  const b = 'force-app/main/default/';
  const casos = [
    ['sf-dev-backend', b + 'classes/Foo.cls', true], ['sf-dev-backend', b + 'flows/F.flow-meta.xml', true],
    ['sf-dev-backend', b + 'lwc/foo/foo.js', false], ['sf-dev-backend', b + 'aura/foo/foo.cmp', false],
    ['sf-dev-frontend', b + 'lwc/foo/foo.js', true], ['sf-dev-frontend', b + 'labels/CustomLabels.labels-meta.xml', true],
    ['sf-dev-frontend', b + 'classes/Foo.cls', false], ['sf-dev-frontend', 'manifest/package.xml', false],
    ['sf-dev-frontend', b + 'lwc/../classes/Foo.cls', false],
    ['sf-dev-backend', 'docs/backlog/x.md', false], ['sf-dev-backend', 'docs/backlog/evidencias/x/v.json', true],
    ['sf-pm-pa', 'docs/backlog/x.md', true], ['sf-pm-pa', b + 'classes/Foo.cls', false],
    ['sf-qa-reviewer', b + 'classes/Foo.cls', false], ['', b + 'lwc/foo/foo.js', true],
  ];
  for (const [ag, arq, ok] of casos) {
    for (const prefixo of ['', 'aval:']) {
      const r = s.usa('Write', { file_path: path.join(s.proj, arq) }, ag ? { agent_type: prefixo + ag } : {});
      assert.equal(r.permissionDecision, ok ? undefined : 'deny', `${ag} ${arq}`);
    }
  }
});

test('a autoria vale também pelo terminal', () => {
  const s = sessao();
  const back = { agent_type: 'aval:sf-dev-backend' };
  const front = { agent_type: 'aval:sf-dev-frontend' };
  const cls = 'force-app/main/default/classes/Foo.cls';
  const lwc = 'force-app/main/default/lwc/foo/foo.js';
  assert.equal(s.cmd(`echo x > ${lwc}`, back), 'deny');
  assert.equal(s.cmd(`sed -i 's/a/b/' ${lwc}`, back), 'deny');
  assert.equal(s.cmd(`npx prettier --write ${cls}`, front), 'deny');
  assert.equal(s.cmd('rm -rf force-app/main/default/classes', front), 'deny');
  assert.equal(s.cmd(`cat ${cls}`, front), 'livre');
  assert.equal(s.cmd(`npx prettier --write ${cls}`, back), 'livre');
  assert.equal(s.cmd('npx sfdx-lwc-jest -- --verbose > docs/backlog/evidencias/x/jest.txt', front), 'livre');
  assert.equal(s.cmd(`grep -c "=>" ${cls}`, front), 'livre');
});

test('front não fala com org nem com autorização; SF_GUARD=off desliga', () => {
  const s = sessao();
  s.diz('autorizo deploy em dev');
  assert.equal(s.cmd(START, { agent_type: 'aval:sf-dev-frontend' }), 'deny');
  assert.equal(s.cmd(START.replace('dev', 'prod'), {}, { SF_GUARD: 'off' }), 'livre');
});
