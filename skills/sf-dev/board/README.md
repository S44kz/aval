# Board Scrum em JSON (opcional)

A squad funciona sem este board: a fonte é sempre o backlog `.md`. Se você quer as tasks também como cards, com sprint, coluna e pontos, a squad mantém arquivos JSON em `docs/backlog/board/` do projeto. Eles não dependem de ferramenta externa e servem de base para uma integração sua com Jira, Trello ou outra.

**Para ligar:** peça à squad ("quero o board desta demanda") ou crie `docs/backlog/board/sprint.json` a partir do modelo desta pasta. Os modelos `exemplo-sprint.json` e `exemplo-demanda.json` têm dados fictícios.

| Quem | O que faz |
|---|---|
| `sf-pm-pa` | Mantém `sprint.json` e um `<demanda>.json` por demanda: planejamento, evidências e colunas no fim de cada ciclo. |
| Orquestrador (`/sf-dev`) | Move a coluna dos cards durante o ciclo (só `coluna` e, em bloqueio, `impedimento`). |

## `sprint.json`

| Campo | Conteúdo |
|---|---|
| `sprintAtual.nome` | Ex.: "Sprint 1". Os cards com `sprint` igual a esse nome entram no quadro. |
| `sprintAtual.objetivo` | Objetivo da sprint, em uma frase. |
| `sprintAtual.inicio` / `fim` / `duracao` | Datas no formato dd/mm/aaaa e duração (padrão: 2 semanas). |
| `colunas` | Colunas do quadro, na ordem: A fazer, Em andamento, Em QA, Correção, Concluída, Bloqueada. São os mesmos status de task do backlog. |
| `escalaPontos` | Escala de story points (Fibonacci: 1, 2, 3, 5, 8, 13). |
| `historico` | Sprints encerradas: `{ "nome", "inicio", "fim", "pontosPlanejados", "pontosConcluidos", "observacao" }`. |

Ao virar a sprint: o PM/PA move a sprint atual para `historico` (com os pontos), preenche a nova e muda o campo `sprint` das tasks que continuam.

## `<demanda>.json`

Topo do arquivo:

| Campo | Conteúdo |
|---|---|
| `demanda` | Nome da demanda (igual ao do backlog `.md`). É também o nome do arquivo. |
| `ultimaAtualizacao` | Data e rodada, ex.: "21/12/2026 · QA rodada 4". |
| `fonteBacklog` | Caminho do backlog `.md`. |
| `pastaEvidencias` | `docs/backlog/evidencias/<demanda>`. |
| `execucoes` | Uma entrada por validate: `{ "rodada", "data", "tipo", "relatorio" }`. `relatorio` é o JSON do `sf project deploy report` salvo na pasta de evidências. Pode ficar vazio (`[]`) antes do primeiro validate. |
| `jest` | Opcional, só depois que o Jest rodar: `{ "rodada", "data", "saida", "coberturaResumo", "lint", "provedor", "componente", "casos" }`. `saida` é o texto do runner com `--verbose`, `coberturaResumo` é a cópia do `coverage-summary.json` e `lint` é a saída do lint (opcional), todos na pasta de evidências. `componente` é o arquivo medido (`meuComponente.js`) e `casos` liga o ID do teste ao nome exato do `it(`: `{ "J1": "nome do caso" }`. |
| `resumoDemanda` | Card de resumo: `titulo`, `objetivo`, `veredito` (veredito de produção, copiado do QA), `statusGeral`, `solicitante`, `decisoes` (`[id, pergunta, resposta]`), `prontidao` (`[métrica, valor, limite, situação]`, copiado do QA), `ressalvas`, `riscos`, `pendencias` (`[id, tipo, descrição, situação]`), `arquivosEvidencia`. |
| `cards` | Uma entrada por task (tabela abaixo). |

Cada card:

| Campo | Conteúdo |
|---|---|
| `id`, `titulo`, `item` | Ex.: "T1", "Erro amigável e log", "item 5". |
| `sprint` | Nome da sprint, ou "" para ficar no backlog do produto. |
| `coluna` | Uma das `colunas` do `sprint.json`. |
| `pontos` | Story points da escala. |
| `impedimento` | Motivo do bloqueio (obrigatório quando `coluna` = "Bloqueada"). |
| `status` | Status detalhado, igual ao do backlog `.md`. |
| `responsavel`, `estimativa`, `dependeDe` | Dono (sf-dev-backend ou sf-dev-frontend), P/M/G e dependências. |
| `resumo` | Parágrafo no tom de documentação: o que a entrega faz para o usuário. |
| `requisito`, `escopo`, `criterios`, `arquivos`, `focoQA`, `dod` | DoR. `criterios` é `[CA, texto]`. Em `arquivos`, cite as classes com a extensão (`MinhaClasse.cls`). |
| `testes` | `[id, nome, tipo, cobre]`. Tipos: `Apex` (nome = método `@IsTest`, o resultado sai do relatório), `Componente` (nome termina no fullName do componente), `Jest`, `Lint`, `Leitura`. |
| `semTeste` | Observação sobre o que não tem teste automatizado. |
| `situacaoCAs` | `[CA, situação, teste/motivo]`, copiado da tabela "CAs × teste executado" do QA. |
| `coberturaApex` | `true` se a task tem código Apex com cobertura a medir. |
| `coberturaJest` | `true` se a task tem LWC com cobertura a medir (campo `jest`). |
| `parecer` | Parecer do QA, copiado. |
| `observacoes` | Notas de evidência (correções, achados ligados à task). |
| `arquivosEvidencia` | Nomes de arquivo da pasta de evidências ligados ao card. |

Regra: o JSON só registra o que veio de saída real (relatórios do dev, do QA, do validate e do Jest). O que não rodou fica como "Não executado" e o motivo.
