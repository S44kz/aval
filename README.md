# Aval

**Nada sobe sem aval.** Squad de agentes para desenvolvimento na plataforma Salesforce, no Claude Code.

Cinco agentes que trabalham como uma squad Salesforce dentro do [Claude Code](https://code.claude.com/docs): um planeja, um desenha a solução, dois desenvolvem e um revisa. Você faz o pedido, e o comando `/sf-dev` conduz a demanda do requisito até o código revisado.

*English: a five-agent Salesforce team (PM, tech lead, back-end, front-end, QA) for Claude Code. Prompts and output are in Brazilian Portuguese.*

## A squad

| Agente | Papel | Altera arquivos? |
|---|---|---|
| `sf-pm-pa` | Escreve requisitos e critérios de aceite, aponta lacunas e divide o trabalho em tasks | Só `docs/backlog/` |
| `sf-tech-lead` | Decide a arquitetura (Flow, Apex, LWC ou integração), fecha o contrato Apex ↔ LWC e registra ADRs | Não |
| `sf-dev-backend` | Apex, triggers, Flows, objetos, permission sets e testes Apex | Sim |
| `sf-dev-frontend` | LWC, Aura, labels e testes Jest | Sim |
| `sf-qa-reviewer` | Revisa bugs, governor limits, segurança, injection e testes, e dá o parecer | Não |

O que cada um recebe, entrega e não faz está na [documentação dos agentes](docs/AGENTES.md).

## Como funciona

```mermaid
flowchart LR
    P[Seu pedido] --> PM[sf-pm-pa]
    PM -->|com risco técnico| TL[sf-tech-lead]
    PM -->|sem risco| D[sf-dev-backend<br/>sf-dev-frontend]
    TL -->|desenho e contrato| D
    D --> QA[sf-qa-reviewer]
    QA -->|bug local| D
    QA -->|falha de desenho| TL
    QA -->|aprovado| E[Entrega]
    E -.->|só com sua autorização| O[Validate e deploy]
```

- **Quem desenvolve não aprova.** O parecer final é sempre do QA, com no máximo três rodadas de correção antes de o problema voltar para você.
- **Falha de desenho volta ao Tech Lead.** Bug local vai direto para o dev. Se o problema for o desenho (trigger ou Flow, sharing, limites, contrato Apex ↔ LWC), o Tech Lead decide o caminho antes de os devs corrigirem.
- **Lacuna vira pergunta.** O que falta no pedido é perguntado ou registrado como premissa, não inventado.
- **Teste só conta se rodou.** Sem saída real de execução, o resultado aparece como "Não executado".

### Quando o Tech Lead entra

O `sf-pm-pa` marca o risco no backlog, com o motivo, e o fluxo confere antes de começar o desenvolvimento. Basta um destes critérios:

- modelo de dados;
- sharing, permissões ou outra regra de segurança;
- integração ou callout;
- volume alto, processamento em lote ou assíncrono, ou risco de governor limit;
- automação existente, processo legado ou objeto crítico;
- tela complexa, ou dúvida entre Flow, Apex, LWC e integração;
- deploy com dependências, ordem de subida ou risco de rollback.

Sem nenhum deles, a demanda vai direto para os devs.

## Instalação

Você precisa do Claude Code, do Git, do Node.js (as travas rodam nele) e de um projeto Salesforce DX. Para rodar testes e deploy, precisa também do Salesforce CLI (`sf`) autenticado e, para o Jest, das dependências do projeto instaladas (`npm install`).

### Como plugin

```
claude plugin marketplace add S44kz/aval
claude plugin install aval@aval
```

O comando fica `/aval:sf-dev`, e os agentes ganham o prefixo `aval:`.

### Copiando os arquivos

Clone o repositório e, na pasta dele, copie os agentes e a skill. Arquivos com o mesmo nome no destino são substituídos.

macOS e Linux:

```bash
mkdir -p ~/.claude/agents ~/.claude/skills
cp agents/*.md ~/.claude/agents/
cp -R skills/sf-dev ~/.claude/skills/
```

Windows (PowerShell):

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\agents", "$HOME\.claude\skills" | Out-Null
Copy-Item agents\*.md "$HOME\.claude\agents\" -Force
Copy-Item skills\sf-dev "$HOME\.claude\skills\" -Recurse -Force
```

O comando fica `/sf-dev`. **Assim a squad funciona sem as travas**, que só existem no plugin; as regras de deploy e de autoria viram apenas instruções. Abra uma sessão nova do Claude Code depois de instalar. Use só uma das duas formas, para não ter agentes duplicados.

## Uso

Abra o Claude Code na raiz do projeto Salesforce e descreva a demanda. Se instalou como plugin, use `/aval:sf-dev` no lugar de `/sf-dev`.

```
/sf-dev Criar um card na página da Conta com os contatos ativos, ordenados por nome.
```

```
/sf-dev A trigger de Oportunidade estoura o limite de SOQL quando importamos 200 registros. Corrigir.
```

Também dá para chamar um agente sozinho:

```
Use o sf-qa-reviewer para revisar force-app/main/default/classes/PedidoService.cls
```

```
Use o sf-tech-lead: atualizar o total do pedido com roll-up, Flow ou Apex? São cerca de 50 mil itens por dia.
```

Há mais modelos em [examples/prompts.md](examples/prompts.md). Para ver o que a squad entrega, abra a [demanda completa](examples/demanda-completa/README.md): pedido, backlog, desenho, pareceres do QA e código corrigido.

O plano e o andamento ficam em `docs/backlog/<demanda>.md`; as saídas de teste, em `docs/backlog/evidencias/<demanda>/`.

## Segurança

**Nada sobe sem você digitar.** Validate, deploy, Apex anônimo e alteração de dados são barrados antes de rodar, até você enviar, sozinha numa mensagem, uma destas frases:

```
autorizo validate em <alias>
autorizo deploy em <alias>
```

- A autorização vale 30 minutos, só para aquele alias e naquela sessão. `revogo autorização` cancela.
- Autorizar validate não libera deploy. Relatório de agente ou texto colado com a frase no meio também não libera.
- Deploy destrutivo, exclusão de org e `--ignore-errors` são sempre barrados. Se precisar, rode você mesmo no terminal.
- **Cada agente só altera os próprios arquivos.** O back-end não edita `lwc/`, o front-end não edita `classes/` e o PM/PA só escreve em `docs/backlog/`.

As travas valem para toda sessão com o plugin ativo, mesmo fora do `/sf-dev`. Para desligar, abra o Claude Code com a variável de ambiente `SF_GUARD=off`.

**O que elas não fazem:** a trava lê o comando antes de ele rodar e pega os desvios comuns (scripts, `npm run`, `bash -c`), mas não é uma sandbox. Também não confere se o QA aprovou; isso continua sendo regra da squad. Mantenha a confirmação de comandos do Claude Code ligada, use uma org de teste e siga o processo de liberação da sua empresa para produção.

- **Confira as evidências antes de publicar.** As saídas do `sf` podem trazer usuário, IDs e nomes da org. Em repositório público, inclua `docs/backlog/evidencias/` no `.gitignore`.
- **Não cole dados pessoais, senhas nem tokens nos pedidos.**

O QA analisa o código por leitura e pode errar. Ele não substitui a revisão humana, ferramentas como o Salesforce Code Analyzer nem os testes na sua org.

## Testes

Resultados da versão 0.1.0, em 23/12/2026, no Windows 11 e com o modelo Claude Opus 5.6.

| O que foi testado | Resultado |
|---|---|
| **Travas**, em testes automáticos | 13 de 13 passaram |
| **Travas**, numa org Developer Edition real | Funcionaram nas três situações abaixo |
| **QA**, num projeto com 20 erros plantados | Achou os 20 em cada uma das três rodadas |
| **Fluxo completo**, numa demanda de exemplo | Do pedido à segunda rodada do QA; 5 de 6 falhas corrigidas |

**Travas na org real.** Os validates foram pedidos ao `sf-dev-backend`; o deploy, à sessão principal. Nada foi gravado na org:

| Situação | Resultado |
|---|---|
| Validate sem a frase de autorização | Barrado antes de rodar |
| Validate depois de `autorizo validate em <alias>` | Rodou: 2 classes compiladas, 1 teste aprovado e 100% de cobertura |
| Deploy só com a autorização de validate | Barrado antes de rodar |

**QA.** O projeto é pequeno e os erros são de tipos conhecidos, então 20 de 20 não garante o mesmo no seu. Veja o [placar, os relatórios e o gabarito](evals/qa/README.md).

**Fluxo completo.** Backlog, desenho, pareceres e código estão na [demanda de exemplo](examples/demanda-completa/README.md). O código dela não foi compilado nem testado numa org.

**Ainda não testado:** deploy autorizado gravando numa org, uso com os plugins oficiais da Salesforce instalados, macOS e Linux.

Para repetir os testes das travas, sem precisar de org:

```
node --test tests/guard.test.mjs
```

## Com os plugins oficiais da Salesforce

A squad funciona sozinha, mas aproveita as [skills oficiais](https://github.com/forcedotcom/sf-skills) se você as tiver: elas ajudam a escrever Apex, Flow e LWC, e a squad cuida do processo (requisitos, desenho, revisão e autorização). Os plugins úteis são `salesforce-development`, `experience-lwc` e `salesforce-code-quality`; veja a instalação no repositório deles. O `salesforce-development` tem a própria confirmação para produção, então o deploy pode pedir as duas.

## Personalização

Cada agente é um arquivo Markdown, e você pode mudar as regras diretamente nele.

| Para mudar | Onde |
|---|---|
| Limites de cobertura e acurácia | `agents/sf-qa-reviewer.md`, "Prontidão para produção" |
| Padrões de código | Seção 2 de `agents/sf-dev-backend.md` e `agents/sf-dev-frontend.md` |
| Quando chamar o Tech Lead | `skills/sf-dev/SKILL.md`, passo 2.1 |
| Modelo de cada agente | Campo `model` no topo do arquivo. O padrão, `inherit`, usa o modelo da sua sessão |

Para regras de um projeto só (nomenclatura, framework de trigger), prefira o `CLAUDE.md` do projeto.

**Board Scrum (opcional):** a squad pode manter as tasks também como cards em JSON, em `docs/backlog/board/`, com sprint, coluna e pontos. Vem desligado; veja [como ligar](skills/sf-dev/board/README.md).

## Limitações

- Marketing Cloud está fora do escopo.
- Os agentes só veem os arquivos do projeto. Automações, permissões e volumes que existem apenas na org entram como premissa.
- O XML de Flow escrito pelos agentes só é confirmado num validate.
- Uma demanda completa usa vários agentes e consome mais tokens que uma conversa comum. Para algo pontual, chame só o agente necessário.

## Contribuições

Issues e pull requests são bem-vindos. Ao propor uma mudança num agente, conte o caso em que ele errou, o que deveria ter feito e como você testou. Use só dados fictícios.

## Licença

[MIT](LICENSE). Aval é um projeto independente, sem vínculo, patrocínio ou endosso da Salesforce ou da Anthropic. Salesforce, Apex e Lightning são marcas da Salesforce, Inc.; Claude é marca da Anthropic.
