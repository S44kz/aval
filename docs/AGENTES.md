# Documentação dos agentes

O que cada agente do Aval faz, o que recebe, o que entrega e onde para. Para instalar e começar, veja o [README](../README.md).

- [Visão geral](#visão-geral)
- [Como uma demanda anda](#como-uma-demanda-anda)
- [sf-pm-pa: requisitos e plano](#sf-pm-pa-requisitos-e-plano)
- [sf-tech-lead: arquitetura](#sf-tech-lead-arquitetura)
- [sf-dev-backend: Apex, Flow e metadata](#sf-dev-backend-apex-flow-e-metadata)
- [sf-dev-frontend: LWC e Aura](#sf-dev-frontend-lwc-e-aura)
- [sf-qa-reviewer: revisão e parecer](#sf-qa-reviewer-revisão-e-parecer)
- [Travas](#travas)
- [Autorizar validate e deploy](#autorizar-validate-e-deploy)
- [Arquivos que a squad cria](#arquivos-que-a-squad-cria)
- [Chamar um agente sozinho](#chamar-um-agente-sozinho)
- [Perguntas comuns](#perguntas-comuns)

## Visão geral

| Agente | Decide | Escreve em | Fala com a org? |
|---|---|---|---|
| `sf-pm-pa` | O que será feito, em que ordem e por quem | `docs/backlog/` | Não |
| `sf-tech-lead` | O desenho técnico e o contrato Apex ↔ LWC | Nada | Não |
| `sf-dev-backend` | Como implementar o back-end | Apex, Flow, objetos, permissões, `manifest/` | Só com sua autorização |
| `sf-dev-frontend` | Como implementar a tela | LWC, Aura, Visualforce, labels de tela | Não |
| `sf-qa-reviewer` | O parecer final | Nada | Não |

Quem coordena é a skill `sf-dev`, na sua sessão principal. Ela distribui o trabalho e traz os relatórios, mas não escreve nem revisa código.

Instalado como plugin, todo nome ganha o prefixo `aval:` (por exemplo, `aval:sf-qa-reviewer`).

## Como uma demanda anda

| Passo | Quem | O que acontece | Quando para e fala com você |
|---|---|---|---|
| 1. Planejar | `sf-pm-pa` | Cria o backlog com requisitos, critérios de aceite, premissas e tasks | Se há pergunta que impede começar |
| 2. Conferir | Orquestrador | Garante um dono por task e nenhum arquivo com dois donos | Demanda nova, grande ou que muda regra de negócio espera seu ok |
| 2.1 Desenhar | `sf-tech-lead` | Decide a arquitetura, só se houver risco técnico | Se há pergunta que muda o desenho |
| 3. Desenvolver | Os dois devs, em paralelo | Escrevem código e testes, seguindo o mesmo contrato | |
| 4. Juntar | Orquestrador | Alinha divergências; conflito técnico vai ao Tech Lead | |
| 5. Revisar | `sf-qa-reviewer` | Emite o relatório com as falhas e o parecer | |
| 6. Corrigir | Devs, ou Tech Lead primeiro se a falha for de desenho | Corrige e volta ao QA, em até 3 rodadas | Para decidir sobre falhas MÉDIA e menores, ou se reprovar 3 vezes |
| 6.0 Validate | `sf-dev-backend` | Compila e roda os testes na org, sem gravar | Precisa da sua frase de autorização |
| 6.1 Deploy | `sf-dev-backend` | Valida de novo e sobe | Precisa de outra frase, além do parecer do QA |
| 6.2 Registrar | `sf-pm-pa` | Atualiza o backlog com o que de fato aconteceu | |
| 7. Entregar | Orquestrador | Resumo, relatório completo do QA e pendências | Sempre |

## sf-pm-pa: requisitos e plano

**Para que serve:** transformar um pedido solto em um plano que os devs consigam executar.

**Recebe:** seu pedido, em texto, e-mail ou print descrito, e o que já existe no projeto.

**Entrega:** o arquivo `docs/backlog/<demanda>.md`, com:
- requisitos e critérios de aceite no formato Dado / Quando / Então;
- premissas adotadas e perguntas em aberto, separando as que impedem o início;
- tasks e subtasks, cada uma com um só dono, dependências, estimativa e definição de pronto;
- proposta de contrato Apex ↔ LWC;
- foco do QA, escopo de deploy, riscos e histórico.

**Também marca se a demanda precisa de Tech Lead**, com o motivo.

**Regras que segue**
- O que não está no pedido vira premissa ou pergunta. Ele não inventa regra de negócio.
- Em correção de bug, a primeira task é reproduzir e achar a causa.
- Teste que não rodou fica como "Não executado", com o motivo.
- O detalhe de uma task concluída nunca é apagado.

**Não faz:** código, revisão, decisão de arquitetura nem deploy.

## sf-tech-lead: arquitetura

**Para que serve:** decidir o desenho antes de alguém codar, quando errar sai caro.

**Entra quando há:**
- impacto em modelo de dados, automação existente, integração, sharing ou permissões, ou tela complexa;
- dúvida entre Flow, Apex, LWC e integração;
- risco de governor limit, volume alto, processamento em lote ou assíncrono, ou callout;
- mudança em objeto crítico, trigger, Flow ou processo legado;
- deploy com dependências, ordem de subida ou risco de rollback;
- conflito técnico entre os devs ou **falha de desenho** apontada pelo QA.

Se a demanda for simples, ele responde "Não precisa de Tech Lead" e devolve.

**Entrega**
- a decisão e o desenho recomendado, com o dono de cada parte;
- alternativas consideradas e por que foram descartadas;
- impactos em dados, segurança, automações, integrações e deploy, com rollback;
- contrato Apex ↔ LWC fechado, que substitui a proposta do PM/PA;
- riscos, premissas e perguntas;
- ADR curto (registro de decisão), se a decisão for difícil de reverter ou virar padrão.

**Regras que segue**
- Prefere a solução mais simples: recurso padrão, configuração, Flow e só então Apex ou LWC.
- Uma trigger por objeto, e a mesma regra nunca dividida entre Flow e Apex.
- O que ele não viu no projeto (OWD, volumes, automações da org) é premissa, não fato.
- Em conflito, decide nesta ordem: segurança e integridade dos dados, limites da plataforma, requisito, manutenção e prazo.

**Não faz:** código de produção, prioridade de negócio, parecer de qualidade nem deploy. Quem grava as decisões dele no backlog é o PM/PA.

## sf-dev-backend: Apex, Flow e metadata

**Para que serve:** construir o lado do servidor. É o único agente que executa validate e deploy, e só com a sua autorização.

**Faz**
- classes Apex, triggers com handler, Batch, Queueable, Schedulable, REST e callouts;
- testes Apex de tudo que cria ou altera;
- Flows, objetos, campos, validation rules, permission sets, Custom Metadata e Named Credentials sem segredos;
- `manifest/package.xml`.

**Padrões principais**

| Tema | Padrão |
|---|---|
| Segurança | `with sharing` por padrão; `WITH USER_MODE` no código exposto ao usuário |
| Volume | Nada de SOQL ou DML em loop; pronto para 200 registros |
| Trigger | Uma por objeto, com a lógica no handler |
| SOQL dinâmico | Só com bind ou escape |
| Integração | Named Credential; nunca callout depois de DML na mesma transação |
| Flow | Before-save para o próprio registro, fault path em consulta e gravação, `Draft` se ninguém definiu a ativação |
| Testes | Positivo, negativo, 200 registros e permissão; meta de 90% de cobertura |

**Entrega:** arquivos, contrato para o front-end, premissas, melhorias aplicadas, pendências e evidências por task.

**Não faz:** LWC ou Aura, parecer sobre o próprio código, deploy destrutivo ou `--ignore-errors`.

## sf-dev-frontend: LWC e Aura

**Para que serve:** construir a interface.

**Faz**
- LWC completo: `.js`, `.html`, `.css`, `.js-meta.xml` e testes Jest;
- Aura e Visualforce, só quando LWC não atende;
- Custom Labels de tela e Lightning Message Channels.

**Padrões principais**

| Tema | Padrão |
|---|---|
| Dados | Lightning Data Service quando resolve sem Apex |
| `@wire` | Trata dados, erro e carregamento |
| Depois de gravar | Atualiza a tela com `refreshApex` ou `notifyRecordUpdateAvailable` |
| Segurança | Sem `innerHTML` com dado externo |
| Ciclo de vida | Todo listener criado é removido |
| Acessibilidade | Componentes base, rótulos e navegação por teclado |
| Testes | Carregado, vazio, erro e interação |

**Entrega:** arquivos, contrato consumido, premissas, pendências, saída real do Jest (ou "Não executado") e evidências por task.

**Não faz:** Apex, objetos, Flows ou qualquer comando de org. Se o contrato não atende à tela, ele relata em vez de contornar.

## sf-qa-reviewer: revisão e parecer

**Para que serve:** achar o que os outros deixaram passar. Só ele dá o parecer, e quem desenvolve não aprova o próprio código.

**Revisa:** Apex, SOQL, triggers, Flows, LWC, Aura, Visualforce, testes e a conformidade com o desenho do Tech Lead.

**Cada falha traz:** arquivo e linha, cenário concreto que quebra, correção sugerida, teste que falta e confiança: **CONFIRMADA** ou **PLAUSÍVEL**, se depende de algo que só existe na org.

| Severidade | Significa |
|---|---|
| CRÍTICA | Quebra em produção, perda de dados, falha de segurança explorável ou estouro certo de limite |
| ALTA | Bug provável em uso real, ou teste que não testa nada |
| MÉDIA | Risco condicional ou má prática com impacto |
| BAIXA / NIT | Estilo, legibilidade ou melhoria opcional |

**Para onde a falha vai:** bug local volta ao dev dono do arquivo. **Falha de desenho** vai antes ao Tech Lead, que define o caminho da correção.

**São duas conclusões separadas**

1. **Parecer do código:** Aprovado, Aprovado com ressalvas ou Reprovado.
2. **Veredito de produção:** Apto, Apto com ressalvas ou Não apto, com base nas saídas reais dos testes.

| Métrica | Não apto | Apto com ressalvas | Apto |
|---|---|---|---|
| Testes Apex e Jest aprovados | Menos de 100% | | 100% |
| Cobertura Apex por classe | Menos de 75% | 75% a 89% | 90% ou mais |
| Cobertura Jest por componente | | Menos de 80% | 80% ou mais |
| Critérios de aceite cobertos por teste executado | | Menos de 100% | 100% |
| Testes não executados | Apex | Jest | Nenhum |

Por isso um código pode estar **Aprovado** e, ao mesmo tempo, **Não apto: sem evidência de execução**.

Todo relatório inclui uma seção de **SQL/SOQL/SOSL injection**, mesmo quando está tudo protegido.

**Não faz:** corrigir arquivos, rodar testes ou estimar cobertura pela leitura do código.

## Travas

As travas existem só na instalação como plugin e precisam do Node.js. Elas negam a ação antes de ela acontecer.

| Agente | A trava impede |
|---|---|
| `sf-pm-pa` | Escrever fora de `docs/backlog/` |
| `sf-tech-lead` e `sf-qa-reviewer` | Escrever qualquer arquivo |
| `sf-dev-backend` | Escrever em `lwc/`, `aura/`, `flexipages/`, `messageChannels/`, `pages/` e `components/` |
| `sf-dev-frontend` | Escrever em `classes/`, `triggers/`, `objects/`, `flows/`, permission sets, Custom Metadata, credenciais e `manifest/` |
| Os dois devs | Alterar o backlog, exceto a pasta `docs/backlog/evidencias/` |
| Todos, menos o `sf-dev-backend` | Executar validate, deploy ou outra escrita na org |
| Qualquer sessão | Validate, deploy, Apex anônimo e alteração de dados sem a sua frase |
| Qualquer sessão | Deploy destrutivo, exclusão de org e `--ignore-errors`, mesmo com a frase |

Consultas de leitura, como `sf data query`, não são barradas.

**Limites:** a trava reconhece os desvios comuns, como scripts, `npm run` e `bash -c`, mas não é uma sandbox. Ela também não verifica se o QA aprovou; isso é regra dos agentes.

Para desligar tudo, abra o Claude Code com a variável de ambiente `SF_GUARD=off`.

## Autorizar validate e deploy

Envie a frase sozinha, sem mais nada na mensagem:

| Você envia | Libera |
|---|---|
| `autorizo validate em <alias>` | Só validate, que compila e roda os testes sem gravar |
| `autorizo deploy em <alias>` | Validate e deploy |
| `revogo autorização` | Cancela as autorizações da sessão |

- Vale 30 minutos, só para aquele alias e naquela sessão.
- O alias precisa ser igual ao que aparece em `sf org list`.
- A frase no meio de um texto não autoriza nada, e o agente avisa.

## Arquivos que a squad cria

```
docs/backlog/
├── <demanda>.md              backlog, decisões, status e histórico
├── evidencias/<demanda>/     saídas reais de validate, deploy, Jest e Code Analyzer
└── board/                    opcional: cards em JSON
force-app/main/default/       código e metadata
manifest/package.xml          componentes da entrega
```

As saídas do `sf` podem trazer usuário e IDs da org. Em repositório público, coloque `docs/backlog/evidencias/` no `.gitignore`.

O board é opcional; veja [como ligar](../skills/sf-dev/board/README.md).

## Chamar um agente sozinho

Para algo pontual, chame só quem você precisa. Gasta menos do que o fluxo completo.

| Você quer | Peça |
|---|---|
| Revisar uma classe | `Use o sf-qa-reviewer para revisar force-app/main/default/classes/PedidoService.cls` |
| Escolher entre Flow e Apex | `Use o sf-tech-lead: atualizar o total do pedido com roll-up, Flow ou Apex? São cerca de 50 mil itens por dia.` |
| Organizar um pedido | `Use o sf-pm-pa para montar o backlog deste pedido: <texto>` |
| Escrever testes que faltam | `Use o sf-dev-backend para criar os testes de PedidoService` |
| Ajustar um componente | `Use o sf-dev-frontend para tratar o erro do @wire em pedidoLista` |

Fora do `/sf-dev`, o código não passa pelo QA automaticamente. As travas continuam valendo.

## Perguntas comuns

**Por que o Tech Lead não apareceu?**
Porque o PM/PA não viu risco técnico. O motivo está no topo do backlog, em "Precisa de Tech Lead". Se discordar, peça para incluí-lo.

**Por que o código foi aprovado, mas está "Não apto"?**
Porque nenhum teste rodou. Autorize um validate para gerar a evidência.

**O agente disse que a trava negou o comando. E agora?**
Se você quer liberar, envie a frase que aparece na mensagem. Se foi por alterar um arquivo de outro agente, o orquestrador repassa ao dono.

**Posso mudar as regras?**
Sim. Cada agente é um arquivo Markdown em `agents/`. O README mostra [onde mudar cada coisa](../README.md#personalização). Para regra de um projeto só, use o `CLAUDE.md` do projeto.

**Os agentes veem minha org?**
Só os arquivos do projeto. Automações, permissões e volumes que existem apenas na org entram como premissa.
