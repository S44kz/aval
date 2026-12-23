# Relatório de QA, rodada 2: Contatos ativos na página da Conta (23/12/2026)

**Resumo**
- **Revisado:** as correções em `ContatosAtivosController.cls`, `ContatosAtivosControllerTest.cls`, `contatosAtivos.js` e `contatosAtivos.test.js`, relidos do disco. Os demais arquivos foram informados como inalterados; vale para eles a leitura da rodada 1.
- **Achados da rodada 1:** 5 corrigidos (1 MÉDIA e 4 BAIXA) e 1 NIT aberto por decisão do fluxo.
- **Falhas abertas:** 2 NIT, o indicador de gravação (já conhecido) e um erro de digitação em comentário (novo). São bugs locais; não há falha de desenho.
- **Regressões:** nenhuma encontrada.
- **Parecer do código: Aprovado com ressalvas**, só pelos 2 NIT. Nenhum exige nova rodada.
- **Veredito de produção: Não apto: sem evidência de execução.** Nada foi compilado nem testado.

A revisão foi só por leitura. Não há saída do Salesforce Code Analyzer, de Apex ou de Jest na pasta de evidências.

## 1. Situação dos achados da rodada 1

| # | Severidade | Achado | Situação | Evidência da correção |
|---|---|---|---|---|
| 1 | MÉDIA | Faltava o teste de contato inacessível | **Corrigido** | `ContatosAtivosControllerTest.cls:380-406` |
| 2 | BAIXA | O LDS não era avisado da inativação | **Corrigido** | `contatosAtivos.js:185, 204-211` |
| 3 | BAIXA | O log não permitia achar a causa | **Corrigido** | `ContatosAtivosController.cls:120-132` |
| 4 | BAIXA | Um teste dependia do FLS do perfil | **Corrigido** | `ContatosAtivosControllerTest.cls:559-597` |
| 5 | BAIXA | Troca de conta durante a gravação sem teste | **Corrigido** | `contatosAtivos.test.js:260-285` |
| 6 | NIT | O indicador de gravação anuncia "Carregando contatos" | **Aberto**, aguarda decisão do usuário | `contatosAtivos.html:55-61` |

**O que conferi em cada correção**
- **1:** o contato é criado sem conta e por outro usuário. A pré-condição com `UserRecordAccess` falha com mensagem clara se ele estiver visível. O teste confere a mensagem e que o contato continua ativo.
- **2:** `Promise.allSettled` impede que a falha de uma atualização bloqueie a outra ou vire erro da inativação. O aviso só ocorre após gravação com sucesso. O Jest cobre sucesso, falha do aviso, falha de gravação e cancelamento.
- **3:** o log ganhou nomes de campos e status, sem a mensagem original. O usuário continua recebendo só a label.
- **4:** a busca exclui perfis com edição em Contact e perfis que leem `Ativo__c`. A mensagem do assert cita as duas condições.
- **5:** o teste falharia se o código passasse a usar `this.resultadoWire` depois da troca de conta, que é o defeito que ele deve pegar.

## 2. Falhas abertas

| # | Severidade | Categoria | Arquivo:linha | Falha | Dono |
|---|---|---|---|---|---|
| 6 | NIT | LWC / acessibilidade | `contatosAtivos.html:55-61` | O indicador de gravação anuncia "Carregando contatos" | sf-dev-frontend |
| 7 | NIT (novo) | Comentário | `ContatosAtivosControllerTest.cls:4` | Falta um espaço em "Ativo__c:os" | sf-dev-backend |

Os arquivos ficam em `force-app/main/default/`, nas pastas `lwc\contatosAtivos\` e `classes\`.

### 6. NIT: o indicador de gravação anuncia "Carregando contatos"
- **Falha:** o texto alternativo não corresponde à ação em andamento.
- **Evidência:** `contatosAtivos.html:58`, `alternative-text={label.carregando}` no spinner `salvando`.
- **Cenário de falha:** quem usa leitor de tela confirma a inativação e ouve que os contatos estão sendo carregados.
- **Correção sugerida:** expor `inativando: labelConfirmacaoTitulo` em `label` (`contatosAtivos.js:57-65`) e usar `alternative-text={label.inativando}`. A label já existe, então o `package.xml` não muda.
- **Teste que falta (Jest):** no teste do indicador (`contatosAtivos.test.js:336`), verificar o `alternativeText` do spinner `salvando`.
- **Confiança:** CONFIRMADA.
- **Situação:** pendência para o usuário decidir entre corrigir e aceitar.

### 7. NIT: erro de digitação no comentário
- **Falha:** falta um espaço depois dos dois-pontos.
- **Evidência:** `ContatosAtivosControllerTest.cls:4`, `nem lê Ativo__c:os acessos a objetos`.
- **Cenário de falha:** nenhum em execução; só atrapalha a leitura.
- **Correção sugerida:** `nem lê Ativo__c: os acessos a objetos`.
- **Teste que falta:** não se aplica.
- **Confiança:** CONFIRMADA.
- **Situação:** corrigir se o arquivo for alterado por outro motivo, ou aceitar.

## 3. Busca por regressões

| Ponto verificado | Resultado |
|---|---|
| Ordem das verificações em `inativarContato` | Mantida (`ContatosAtivosController.cls:41-60`) |
| Contrato, DTOs, `with sharing` e user mode | Sem alteração |
| Dado pessoal no log | Não há: só método, tipo, status e nomes de campos |
| Trava de clique e indicador | Liberados em `finally`, depois das duas atualizações (`contatosAtivos.js:193-196`) |
| Lista e página após inativar, inclusive com falha no refresh | Sem alteração de comportamento (`contatosAtivos.js:199-202`) |
| Troca de conta durante a gravação | A lista da conta nova não é alterada |
| Mock de `lightning/uiRecordApi` | Coerente com a única função que o componente importa (`contatosAtivos.test.js:23`) |
| Labels e `package.xml` | Nenhum componente ou label novo; o manifest continua completo |
| Quantidade de testes | 18 métodos Apex e 23 casos Jest, como informado |

**Premissas dos devs**
- **`getInaccessibleFields()`, `getDmlType(0)` e `getDmlFieldNames(0)`:** aceita. Os usos são coerentes com a API de exceções do Apex; a compilação só se confirma no `validate`.
- **Validation rules de Contact podem impedir os dados de teste:** aceita. É uma dependência da org, já registrada como risco.
- **Critério de recusa nos testes de injection:** adequado. Só conta como recusa a falha de conversão para `Id` ou a mensagem exata do contrato.

## 4. Conformidade com o contrato e o desenho

| Item do checklist do Tech Lead | Resultado |
|---|---|
| Ordem das verificações e recusa sem a custom permission | Conforme |
| Conteúdo exato dos dois permission sets | Conforme; sem mudança desde a rodada 1 |
| Página e lista após inativar, inclusive com falha no `refreshApex` | Conforme |
| Correspondência entre labels, código e `package.xml` | Conforme |
| Testes que dependam de OWD, idioma ou automações | OWD, idioma e FLS do perfil tratados; restam as automações e regras da org |

O aviso ao LDS não está no contrato, mas não o contraria: não muda assinatura, permissão nem o fluxo de erro.

## 5. Testes de SQL injection

**Entradas que chegam a consultas:** `accountId` e `contactId`, ambas do tipo `Id`. O projeto não tem SOQL dinâmico, SOSL nem callout.

| # | Cenário | Entrada | Arquivo:linha | Resultado | Evidência |
|---|---|---|---|---|---|
| 1 | Concatenação em SOQL dinâmico, na leitura | `accountId` | `ContatosAtivosController.cls:21-28` | Protegido | Consulta estática com `:accountId`; tipo `Id` e objeto conferidos na linha 15 |
| 2 | Concatenação em SOQL dinâmico, na inativação | `contactId` | `ContatosAtivosController.cls:74-80` | Protegido | Consulta estática com `:contactId`; objeto conferido na linha 70 |
| 3 | `escapeSingleQuotes` como única defesa | — | — | Não se aplica | Não é usado, e não há consulta dinâmica |
| 4 | Campo, objeto, ordenação ou `LIMIT` vindos da entrada | — | `ContatosAtivosController.cls:26-27` | Não se aplica | `ORDER BY` fixo; `LIMIT` vem de constante |
| 5 | `LIKE` com `%` ou `_` | — | — | Não se aplica | Não há `LIKE` nem busca por texto |
| 6 | SOSL com caracteres reservados | — | — | Não se aplica | Não há SOSL |
| 7 | Segunda ordem | Nome, cargo e e-mail gravados | `ContatosAtivosController.cls:153-158` | Protegido | Os valores só são devolvidos à tela, sem voltar a uma consulta |
| 8 | Chaves ou valores em `queryWithBinds` | — | — | Não se aplica | Não é usado |
| 9 | Consulta em system mode com entrada do usuário | `accountId`, `contactId` | `ContatosAtivosController.cls:4, 25, 78` | Protegido | `with sharing` e `WITH USER_MODE` nas duas consultas |
| 10 | JSON, URL ou header para sistema SQL externo | — | — | Não se aplica | Não há callout |
| 11 | Filtro montado no LWC | `contaId`, `row.id` | `contatosAtivos.js:94, 178, 209` | Protegido | O cliente envia só ids; a paginação é local |
| 12 | Erro que revela a consulta ou o banco | Qualquer id | `ContatosAtivosController.cls:29-32, 56-59, 82-85, 113-118` | Protegido | O usuário recebe só labels; o detalhe novo vai apenas para o log. Id malformado é recusado pela plataforma, com mensagem dela |
| 13 | HTML ou script no nome (complementar) | Nome gravado | `contatosAtivos.js:99-102, 171, 182` | Protegido | Sem `innerHTML`; valores passados como texto a componentes base |

**Testes de injection escritos nesta rodada (nenhum executado)**

| Arquivo | Teste | Payload | Assert | Avaliação |
|---|---|---|---|---|
| `ContatosAtivosControllerTest.cls:410-424` | `leituraNaoAceitaPayloadDeInjection` | 14 payloads (linhas 14-29) | Nenhum devolve resultado | Adequado |
| `ContatosAtivosControllerTest.cls:426-446` | `inativacaoNaoAceitaPayloadDeInjection` | Os mesmos 14 | Nenhum conclui; o contato de controle continua ativo | Adequado |
| `ContatosAtivosControllerTest.cls:448-477` | `nomeComPayloadFazRoundTrip` | 5 nomes com aspas, `’`, `\` e `%` | Cada nome volta igual após JSON | Adequado |
| `contatosAtivos.test.js:414-427` | `mostra nome com HTML como texto` | `<img src=x onerror=alert(1)>` | O nome chega sem alteração, e nenhum `img` é criado | Adequado |

A lista cobre todos os payloads pedidos, inclusive CR/LF, 300 caracteres, vazio e só espaços. O `null` está em `ContatosAtivosControllerTest.cls:199` e `:353`. Não falta nenhum teste de injection a escrever.

## 6. Prontidão para produção

| Métrica | Valor medido | Limite | Situação | Fonte |
|---|---|---|---|---|
| Acurácia Apex | Sem medição (0 de 18 métodos executados) | 100% | **Bloqueia** | Nenhum arquivo |
| Acurácia Jest | Sem medição (0 de 23 casos executados) | 100% | Ressalva | Nenhum arquivo |
| Cobertura Apex: `ContatosAtivosController` | Sem medição | ≥ 90% | **Bloqueia** | Nenhum arquivo |
| Cobertura Jest: `contatosAtivos` | Sem medição | ≥ 80% | Ressalva | Nenhum arquivo |
| CAs cobertos por teste executado | 0/11 | 100% | Ressalva | Nenhum arquivo |

**Testes que falharam:** nenhum registrado, pois nada foi executado.

**Trechos sem teste, por leitura**, todos em `ContatosAtivosController.cls`:
- `:56-58`: falha de DML, limitação aceita no desenho.
- `:82-84`: falha na consulta do contato.
- `:125-129`: detalhe de DML no log, acrescentado nesta rodada e só alcançado por falha de DML.

O novo trecho aumenta as linhas sem teste. No `validate`, confira se a classe atinge 90%; entre 75% e 89%, a entrega fica apta com ressalva.

**Critérios de aceite, só por leitura**

| CA | Teste escrito | Situação |
|---|---|---|
| CA1 | Apex: `contatoNovoFicaAtivoPorPadrao` | Atendido por leitura |
| CA2 | Apex: `leituraTrazSoContatosAtivosDaConta` | Atendido por leitura |
| CA3 | Apex: `leituraVemEmOrdemDeNomeComCargoEEmail`; Jest | Atendido por leitura; critério exato da ordem pendente (P14) |
| CA4 | Jest: cancelamento e confirmação | Atendido por leitura |
| CA5 | Apex: `gerenciadorInativaContato`; Jest | Atendido por leitura |
| CA6 | Jest: falha com e sem mensagem | Atendido por leitura; sem teste Apex de falha de DML |
| CA7 | Apex: `visualizadorVeAListaMasNaoInativa`; Jest | Atendido por leitura |
| CA8 | Apex: `visualizadorVeAListaMasNaoInativa` | Atendido por leitura |
| CA9 | Apex: `gerenciadorInativaContato`; Jest | Atendido por leitura |
| CA10 | Apex: 2.000 e 2.001 contatos; Jest: 40 páginas | Atendido por leitura |
| CA11 | Jest: carregando, vazio e erro | Atendido por leitura |

**Veredito de produção: Não apto: sem evidência de execução.** Para liberar, é preciso:
1. Ter o `validate` em sandbox aprovado, com os 18 testes Apex verdes e cobertura de pelo menos 90%.
2. Executar os 23 casos Jest, com 100% de acerto e pelo menos 80% de linhas.
3. Confirmar que a plataforma aceita os permission sets sem `objectPermissions` (P13). Se recusar, a decisão volta ao sf-tech-lead.

## 7. Pontos positivos
- As correções ficaram restritas aos achados, sem mudar o contrato.
- A pré-condição do teste de sharing separa um problema da org de um defeito no código.
- Os testes de injection só aceitam recusas esperadas, então outro erro não passa como sucesso.
- As falhas do `refreshApex` e do aviso ao LDS têm testes separados.

## 8. Testes recomendados
- **Jest:** texto do indicador de gravação, se o item 6 for corrigido.
- **Roteiro manual em sandbox:**
  - Abrir o contato, voltar à conta, inativá-lo e retornar ao contato: `Ativo` deve aparecer desmarcado.
  - Contato visível, mas não editável pelo usuário: o botão aparece, o servidor recusa e o contato continua na lista. O log deve trazer o status e os campos.
  - Usuário sem nenhum dos permission sets: o card mostra a mensagem de leitura.
  - Conta com 2.000 contatos: medir o tempo da primeira resposta.
  - Ordem de nomes reais, com nome e sobrenome em sequências diferentes (P14).
  - Navegação por teclado: onde fica o foco depois que a linha inativada some.

## 9. Itens fora do escopo
- **Automações e regras de Contact na org:** não verificadas. Validation rule, trigger, Flow ou regra de duplicidade que bloqueie pode derrubar a inativação ou os testes. O teste de sharing também falha se a org exigir conta no contato.
- **Contato criado ou alterado em outra tela:** o card pode demorar a refletir a mudança, por causa do cache da leitura. Conferir em sandbox.
- **Contato excluído por outra pessoa:** ao tentar inativá-lo, o usuário vê a mensagem correta, mas a linha fica até a próxima atualização. Isso segue o CA6; mudar é decisão de produto.
- **Já registrados no backlog e não analisados:** Person Accounts (P15), uso em celular (P12), carga inicial e atribuição dos permission sets.
