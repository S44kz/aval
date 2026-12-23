# Backlog: Contatos ativos na página da Conta
**Tipo:** projeto novo (não havia código no repositório no início)   **Solicitante:** time de vendas, por meio do usuário   **Org/deploy:** sem deploy (sem org; validate e deploy não autorizados)
**Status geral:** Aprovado pelo QA, com ressalvas (rodada 2, revisão só por leitura). Código não compilado, não testado e não implantado.
**Veredito de produção do QA:** Não apto: sem evidência de execução. O que falta está na seção 9.2.
**Precisa de Tech Lead:** sim · A demanda cria campo em objeto crítico (Contact), restringe uma ação por permission set (sharing, FLS e bloqueio no servidor) e lista até 2.000 registros. Falta definir como garantir a permissão, como os demais usuários recebem acesso de leitura e como carregar o volume na tela. **Desenho recebido em 23/12/2026** (seções 4 e 4.1).

## 1. Objetivo
Permitir que o time de vendas veja, na página da Conta, os contatos ativos dela e que os usuários autorizados inativem um contato ali mesmo. Para isso, a demanda cria a marcação de contato ativo, que hoje não existe.

## 2. Requisitos e critérios de aceite
| ID | Requisito | Critério de aceite (Dado/Quando/Então) |
|---|---|---|
| R1 | Campo `Ativo__c` (checkbox) em Contact, marcado por padrão para contatos novos | **CA1:** Dado um contato novo criado sem informar `Ativo__c`, quando ele é salvo, então `Ativo__c` fica marcado. |
| R2 | O card na página da Conta mostra só os contatos ativos dela | **CA2:** Dada uma conta com contatos ativos e inativos, e outra conta com contatos ativos, quando o usuário abre a primeira, então o card mostra só os contatos ativos dela. |
| R3 | Lista em ordem de nome, com nome, cargo e e-mail | **CA3:** Dados vários contatos ativos, quando a lista carrega, então ela vem em ordem crescente de nome e mostra nome, cargo e e-mail; cargo ou e-mail vazio não causa erro. |
| R4 | Botão Inativar em cada contato, com confirmação | **CA4:** Dado um usuário autorizado, quando ele clica em Inativar, então o sistema pede confirmação; se ele cancelar, nada é alterado e o contato continua na lista. |
| R5 | O contato inativado sai da lista | **CA5:** Dada a confirmação, quando a gravação termina com sucesso, então `Ativo__c` fica desmarcado e o contato sai da lista sem recarregar a página. **CA6:** Se a gravação falhar, então o contato continua na lista e o usuário vê uma mensagem de erro clara. |
| R6 | Só quem tem o permission set `Gerenciar_Contatos_Ativos` pode inativar; os outros veem a lista sem o botão | **CA7:** Dado um usuário com `Visualizar_Contatos_Ativos` e sem `Gerenciar_Contatos_Ativos`, quando ele abre a conta, então vê a lista sem o botão. **CA8:** Dado esse mesmo usuário, quando ele chama o método de inativação diretamente, então o servidor recusa e o contato não muda. **CA9:** Dado um usuário com `Gerenciar_Contatos_Ativos` e com edição em Contact pelo perfil, quando ele abre a conta, então vê o botão e consegue inativar um contato que pode editar. |
| R7 | Uma conta pode ter até 2.000 contatos | **CA10:** Dada uma conta com 2.000 contatos ativos, quando o usuário usa o card, então consegue chegar a todos eles, sem erro de limite e sem omissão silenciosa. |
| R8 | Estados de tela (complemento de qualidade, não pedido literalmente) | **CA11:** Dado o card carregando, sem contatos ativos ou com erro de leitura, quando ele é exibido, então mostra o estado correspondente com um texto claro. |

**Fora do escopo:** carga inicial dos contatos existentes (administrador), reativação de contatos, inativação em massa, histórico ou motivo da inativação, validate, deploy e atribuição do permission set a usuários.

## 3. Premissas e perguntas
- **Bloqueiam:** nenhuma.
- **Premissas adotadas:**
  - **P1:** "Contatos da conta" são os que têm a conta em `AccountId`. Relações indiretas (`AccountContactRelation`) e contatos de contas filhas não entram.
  - **P2:** A ordem de nome usa o campo padrão `Name` de Contact, crescente.
  - **P3:** O componente fica disponível para a Record Page de Account, e o administrador o coloca na página pelo App Builder. Não criamos FlexiPage porque não há org nem página no repositório para tomar como base, e uma nova poderia substituir a página em uso.
  - **P4:** Os usuários já têm leitura em Account e Contact pelos perfis atuais. A leitura de `Ativo__c` e o acesso à classe Apex vêm de `Visualizar_Contatos_Ativos` ou de `Gerenciar_Contatos_Ativos` (ADR-2); a atribuição na org é do administrador. A edição em Contact continua vindo do perfil (ADR-1).
  - **P5:** O card respeita sharing, CRUD e FLS do usuário. O permission set não dá acesso a registros que o usuário não veria.
  - **P6:** A regra "só quem tem o permission set pode inativar" vale para o card e para o método Apex que ele chama. Editar `Ativo__c` por outros caminhos (página do contato, API, importação) depende do FLS de cada perfil. Perfis com permissões amplas, como o de administrador, podem continuar editando o campo por lá.
  - **P7:** O contato inativado continua existindo e visível no restante do Salesforce; só sai deste card.
  - **P8:** Textos da tela em português, em Custom Labels.
  - **P9:** Os testes Apex e Jest são escritos, mas não executados nesta demanda, por falta de org e de dependências instaladas. Não haverá medição de cobertura.
  - **P10:** Nenhuma automação sobre Contact foi verificada, pois a org não foi consultada.
  - **P11:** Os usuários têm leitura em `Name`, `Title`, `Email` e `AccountId` de Contact. Sem isso, a consulta em user mode falha. Confirmar nos perfis.
  - **P12:** O card é só para desktop, pois `lightning-datatable` não é indicado para celular.
  - **P13:** A plataforma aceita permission set com FLS de `Ativo__c` sem `objectPermissions` de Contact. Confirmar no `validate`. Se recusar, a decisão volta ao Tech Lead, e não se acrescenta acesso ao objeto por conta própria.
  - **P14:** A ordem exata do `ORDER BY Name` em Contact (nome ou sobrenome primeiro) precisa ser confirmada em sandbox.
  - **P15:** Person Accounts não foram considerados.
  - **P16:** O idioma `pt_BR` está disponível na org para as labels.

## 4. Contrato Apex ↔ LWC
**Origem:** fechado pelo sf-tech-lead em 23/12/2026. Substitui a proposta inicial do sf-pm-pa.

```apex
public with sharing class ContatosAtivosController {
    @AuraEnabled(cacheable=true)
    public static ContatosAtivosResultado getContatosAtivos(Id accountId)

    @AuraEnabled
    public static void inativarContato(Id contactId)

    public class ContatosAtivosResultado {
        @AuraEnabled public List<ContatoItem> contatos;   // nunca null, máximo 2.000
        @AuraEnabled public Boolean podeInativar;
        @AuraEnabled public Boolean limiteExcedido;
    }
    public class ContatoItem {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public String cargo;   // pode ser null
        @AuraEnabled public String email;   // pode ser null
    }
}
```

| Método | cacheable | Erros (`AuraHandledException`) | Regra de acesso |
|---|---|---|---|
| `getContatosAtivos` | Sim | `ContatosAtivos_ErroLeitura`: id nulo, id que não é de Account ou falha na consulta | Acesso à classe, `with sharing` e `WITH USER_MODE` |
| `inativarContato` | Não | Ver a sequência abaixo | O mesmo, mais `Inativar_Contato` e edição em Contact e em `Ativo__c` |

**Leitura**
- Consulta estática com bind: `AccountId = :accountId AND Ativo__c = true`, `WITH USER_MODE`, `ORDER BY Name, Id`, `LIMIT 2001`.
- Se vierem 2.001 linhas, devolver as 2.000 primeiras com `limiteExcedido = true`.
- Conta sem contatos ativos, ou sem contatos visíveis ao usuário, devolve lista vazia, não erro.
- `podeInativar` = `FeatureManagement.checkPermission('Inativar_Contato')` **e** Contact atualizável **e** `Ativo__c` atualizável.

**Inativação, nesta ordem**
1. Sem `podeInativar`: `ContatosAtivos_ErroSemPermissao`. Essa verificação vem antes de qualquer consulta.
2. Id nulo, de outro objeto, inexistente ou inacessível: `ContatosAtivos_ErroContatoIndisponivel`. A mensagem é a mesma para não revelar se o registro existe.
3. Contato já inativo: termina com sucesso, sem DML.
4. `update as user`, alterando só `Ativo__c`. Falha: `ContatosAtivos_ErroGravacao`.

Um id malformado é recusado pela plataforma antes de entrar no método, sem passar por essas mensagens.

**Paginação e refresh**
- Páginas de 50, só no cliente. A lista mantém a ordem do servidor.
- Depois do sucesso, remover o contato da lista local e então executar `refreshApex`.
- Se a página atual deixar de existir, ir para a última página válida.
- Falha no `refreshApex` não pode aparecer como falha da inativação.

**Labels (nomes exatos)**

| Label | Texto | Usada por |
|---|---|---|
| `ContatosAtivos_ErroLeitura` | Não foi possível carregar os contatos. Se o problema continuar, fale com o administrador. | Apex e LWC |
| `ContatosAtivos_ErroSemPermissao` | Você não tem permissão para inativar contatos. | Apex |
| `ContatosAtivos_ErroContatoIndisponivel` | Este contato não existe mais ou você não tem acesso a ele. | Apex |
| `ContatosAtivos_ErroGravacao` | O contato não foi inativado. Verifique se você pode editá-lo ou fale com o administrador. | Apex e LWC |
| `ContatosAtivos_ErroTitulo` | Não foi possível inativar | LWC |
| `ContatosAtivos_Titulo` | Contatos ativos | LWC |
| `ContatosAtivos_ColunaNome` | Nome | LWC |
| `ContatosAtivos_ColunaCargo` | Cargo | LWC |
| `ContatosAtivos_ColunaEmail` | E-mail | LWC |
| `ContatosAtivos_ColunaAcao` | Ação | LWC |
| `ContatosAtivos_BotaoInativar` | Inativar | LWC |
| `ContatosAtivos_BotaoInativarContato` | Inativar {0} | LWC (`title` do botão) |
| `ContatosAtivos_ConfirmacaoTitulo` | Inativar contato | LWC |
| `ContatosAtivos_ConfirmacaoMensagem` | Deseja inativar {0}? O contato sairá desta lista. | LWC |
| `ContatosAtivos_Sucesso` | {0} foi inativado. | LWC |
| `ContatosAtivos_Carregando` | Carregando contatos | LWC |
| `ContatosAtivos_ListaVazia` | Esta conta não tem contatos ativos. | LWC |
| `ContatosAtivos_PaginaAnterior` | Anterior | LWC |
| `ContatosAtivos_ProximaPagina` | Próxima | LWC |
| `ContatosAtivos_PaginaInfo` | Página {0} de {1} ({2} contatos) | LWC |
| `ContatosAtivos_LimiteExcedido` | Esta conta tem mais de 2.000 contatos ativos. O card mostra os 2.000 primeiros, em ordem de nome. | LWC |

### 4.1 Decisões técnicas e ADRs
Copiado do desenho do sf-tech-lead. O texto integral, com alternativas, impactos, plano de deploy e rollback, está em `docs/backlog/evidencias/contatos-ativos-conta/desenho-tech-lead.md`.

**Resumo da decisão:** solução híbrida, com campo, custom permission e permission sets declarativos, um controller Apex e um LWC.
1. **Quem pode inativar:** o servidor exige a custom permission `Inativar_Contato`, presente só em `Gerenciar_Contatos_Ativos`. A gravação roda em user mode.
2. **Quem só vê a lista:** recebe um segundo permission set, `Visualizar_Contatos_Ativos`, com leitura do campo e acesso à classe.
3. **Edição em Contact:** nenhum permission set concede. Ela continua vindo do perfil.
4. **Volume:** uma única leitura de até 2.000 contatos, com paginação de 50 no navegador.
5. **Mensagens:** ficam em Custom Labels, também as do Apex.

**Fluxo**
1. O LWC lê com `@wire` e o `recordId` da conta. O Apex devolve os contatos, `podeInativar` e `limiteExcedido`.
2. O LWC pagina localmente e só monta a coluna do botão se `podeInativar` for `true`.
3. O usuário clica em Inativar e confirma. O LWC chama `inativarContato`.
4. O servidor verifica a permissão de novo e grava em user mode.
5. O LWC remove o contato da lista local, ajusta a página e executa `refreshApex`.

#### ADR-1: Custom permission e user mode para autorizar a inativação
**Data:** 23/12/2026   **Status:** Aceita
- **Contexto:** só quem tem `Gerenciar_Contatos_Ativos` pode inativar, e ocultar o botão não protege o método.
- **Decisão:** exigir `Inativar_Contato` no servidor e gravar em user mode. O permission set não concede edição em Contact.
- **Alternativas descartadas:** só FLS, que pode vir do perfil; consulta a `PermissionSetAssignment`, que prende o código a um nome; `updateRecord`, que não verifica a autorização.
- **Consequências:** menor privilégio e regra verificável. Em troca, a inativação também depende da edição em Contact dada pelo perfil.
- **Riscos:** incluir a custom permission em outro permission set amplia quem pode inativar. Revisar a cada mudança de acesso.

#### ADR-2: Permission set separado para leitura
**Data:** 23/12/2026   **Status:** Aceita
- **Contexto:** quem não pode inativar ainda precisa ler `Ativo__c` e acessar a classe Apex.
- **Decisão:** criar `Visualizar_Contatos_Ativos`, só com esses dois acessos.
- **Alternativas descartadas:** ajuste manual em perfis, não versionado; leitura em system mode, que contorna o FLS.
- **Consequências:** acesso versionado e mínimo, com mais uma atribuição para o administrador.
- **Riscos:** usuário sem atribuição vê erro no card. Atribuir antes de publicar a página.

#### ADR-3: Carga única com paginação no cliente
**Data:** 23/12/2026   **Status:** Aceita
- **Contexto:** até 2.000 contatos por conta, e a lista muda a cada inativação.
- **Decisão:** ler até 2.000 contatos em uma chamada, paginar de 50 em 50 no LWC e avisar se houver mais.
- **Alternativas descartadas:** `OFFSET` no servidor, com releituras e deslocamento da lista.
- **Consequências:** contrato simples e página estável após inativar. Em troca, a primeira resposta é maior nas contas grandes.
- **Riscos:** lentidão em contas grandes ou volume acima de 2.000. Medir em sandbox e, se necessário, migrar para paginação por cursor no servidor.

## 5. Tasks e subtasks
**Pré-requisito de todas as tasks:** desenho e contrato do sf-tech-lead, atendido em 23/12/2026. T1, T3 e T5 podem começar já, pois os nomes estão fixados no contrato. T6 é a última.

| ID | Task / subtask | Dono | Depende de | Paralelo com | Est. | Status |
|---|---|---|---|---|---|---|
| T1 | Campo `Contact.Ativo__c` | sf-dev-backend | — | T3, T5 | P | Concluída (código revisado, sem execução) |
| T2 | Controller Apex e testes | sf-dev-backend | T1 | T3, T4 | M | Concluída (código revisado, sem execução) |
| T2.1 | Leitura dos contatos ativos | sf-dev-backend | T1 | T3, T4 | P | Concluída (código revisado, sem execução) |
| T2.2 | Inativação com verificação de permissão | sf-dev-backend | T1 | T3, T4 | P | Concluída (código revisado, sem execução) |
| T2.3 | Classe de teste | sf-dev-backend | T2.1, T2.2, T5 | T4 | M | Concluída (código revisado, sem execução) |
| T3 | Custom Labels da tela e do Apex | sf-dev-frontend | — | T1, T2, T5 | P | Concluída (código revisado, sem execução) |
| T4 | LWC do card e testes Jest | sf-dev-frontend | T3 | T2, T5 | M | Concluída (código revisado, sem execução) |
| T4.1 | Lista, estados de tela e paginação | sf-dev-frontend | T3 | T2, T5 | M | Concluída (código revisado, sem execução) |
| T4.2 | Botão Inativar, confirmação e atualização da lista | sf-dev-frontend | T4.1 | T2, T5 | P | Concluída (código revisado, sem execução) |
| T4.3 | Testes Jest | sf-dev-frontend | T4.1, T4.2 | T2, T5 | P | Concluída (código revisado, sem execução) |
| T5 | Custom permission e dois permission sets | sf-dev-backend | — | T1, T3, T4 | P | Concluída (código revisado, sem execução) |
| T5.1 | Custom permission `Inativar_Contato` | sf-dev-backend | — | T1, T3, T4 | P | Concluída (código revisado, sem execução) |
| T5.2 | Permission set `Gerenciar_Contatos_Ativos` | sf-dev-backend | T5.1 | T3, T4 | P | Concluída (código revisado, sem execução) |
| T5.3 | Permission set `Visualizar_Contatos_Ativos` | sf-dev-backend | — | T1, T3, T4 | P | Concluída (código revisado, sem execução) |
| T6 | `manifest/package.xml` e `.forceignore` | sf-dev-backend | T1 a T5 | — | P | Concluída (código revisado, sem execução) |

**Sobre o status:** "Concluída (código revisado, sem execução)" quer dizer que o arquivo foi entregue e revisado por leitura pelo QA. Nada foi compilado, testado, medido ou implantado.

**Desvio em relação ao pedido:** o permission set `Visualizar_Contatos_Ativos` (T5.3) não estava no pedido. Ele foi criado para que os outros usuários vejam a lista sem o botão (ADR-2).

### Donos dos arquivos
Cada arquivo tem um único dono, também nas rodadas de correção.

| Arquivo | Dono |
|---|---|
| `force-app/main/default/objects/Contact/fields/Ativo__c.field-meta.xml` | sf-dev-backend |
| `force-app/main/default/classes/ContatosAtivosController.cls` e `.cls-meta.xml` | sf-dev-backend |
| `force-app/main/default/classes/ContatosAtivosControllerTest.cls` e `.cls-meta.xml` | sf-dev-backend |
| `force-app/main/default/customPermissions/Inativar_Contato.customPermission-meta.xml` | sf-dev-backend |
| `force-app/main/default/permissionsets/Gerenciar_Contatos_Ativos.permissionset-meta.xml` | sf-dev-backend |
| `force-app/main/default/permissionsets/Visualizar_Contatos_Ativos.permissionset-meta.xml` | sf-dev-backend |
| `manifest/package.xml` | sf-dev-backend |
| `.forceignore` | sf-dev-backend |
| `force-app/main/default/labels/CustomLabels.labels-meta.xml` (inclusive as labels do Apex) | sf-dev-frontend |
| `force-app/main/default/lwc/contatosAtivos/**` | sf-dev-frontend |

**DoD comum:** código e teste, quando a task tiver código; `-meta.xml`; textos de tela em labels; revisão de melhorias do próprio dev; entrega ao sf-qa-reviewer. Teste não executado é registrado como tal, com o motivo.

### T1. Campo `Contact.Ativo__c`
- **Descrição:** criar o checkbox com valor padrão marcado, rótulo e descrição em português.
- **Arquivos esperados:** `force-app/main/default/objects/Contact/fields/Ativo__c.field-meta.xml`.
- **Critério de aceite:** CA1.
- **Foco do QA:** valor padrão `true`, nome de API exato e metadata válida. Injection: não se aplica, pois não há entrada nem consulta.
- **DoD:** o comum. O teste do valor padrão fica na T2.3.

#### Evidências da T1
- **Arquivos entregues:** `force-app/main/default/objects/Contact/fields/Ativo__c.field-meta.xml` (criado).
- **Testes unitários (Apex):** Não executado: sem org, e validate não autorizado. Teste escrito na T2.3: `contatoNovoFicaAtivoPorPadrao`.
- **Testes Jest:** Não executado: não se aplica a esta task.
- **Lint/Prettier:** Não executado: dependências não instaladas e instalação não autorizada. XML não validado por ferramenta: comando bloqueado pelo ambiente.
- **Critérios de aceite:** CA1: "Atendido por leitura" (QA, rodada 2).
- **QA:** rodadas 1 e 2, "Aprovado com ressalvas". Nenhum achado nesta task.
- **Prontidão para produção:** sem medição. Veredito: "Não apto: sem evidência de execução".
- **Deploy:** sem deploy; validate não executado.
- **Saídas brutas:** nenhuma saída de teste. Relatórios do QA em `docs/backlog/evidencias/contatos-ativos-conta/`.
- **Premissas e decisões do dev:** nenhuma específica.

### T2. Controller Apex e testes
- **Descrição:** implementar os dois métodos do contrato. A leitura filtra por conta e `Ativo__c`, em ordem de nome. A inativação verifica a permissão no servidor antes de gravar. Os testes cobrem sucesso, conta sem contatos, contatos inativos e de outra conta, ordem, valor padrão do campo, 2.000 contatos, usuário com e sem o permission set, parâmetros nulos e registro inacessível.
- **Orientações do Tech Lead:**
  - Usar `System.Label` nas mensagens e chamar também `setMessage` na `AuraHandledException`, para o teste conseguir verificar o texto.
  - Não capturar e reembrulhar a própria `AuraHandledException`.
  - Não expor detalhe interno na mensagem nem registrar dado pessoal em log.
  - Rodar os testes de acesso com `System.runAs` e o permission set atribuído, pois nem o administrador tem FLS no campo novo.
  - Criar conta e contatos com o usuário do teste como proprietário, para não depender do OWD.
  - No teste de ordem, usar nomes e sobrenomes que resultem na mesma sequência pelos dois critérios (P14).
  - Não fixar só `Standard User` na busca do perfil, porque o nome pode estar traduzido na org.
  - Cobrir: valor padrão relido do banco, outra conta, inativos, 2.000 e 2.001 contatos, usuário com `Gerenciar` e com `Visualizar`, ids nulos e de outro objeto, contato excluído e contato já inativo.
  - Registrar como limitação a falha de DML, que não pode ser forçada de modo confiável sem automação na org. O Jest cobre o lado da tela.
- **Arquivos esperados:** `force-app/main/default/classes/ContatosAtivosController.cls`, `ContatosAtivosControllerTest.cls` e os respectivos `-meta.xml`.
- **Critério de aceite:** CA1, CA2, CA3, CA5, CA6, CA7, CA8, CA9 e CA10.
- **Foco do QA:** SOQL injection em toda entrada que chega à consulta (`accountId` e `contactId`), com consulta estática e bind; ordem das verificações em `inativarContato` e recusa sem a custom permission; testes que dependam de OWD, idioma ou automações da org; sharing, CRUD e FLS; limites com 2.000 contatos; mensagens de erro sem detalhe interno; asserts que provem o comportamento.
- **DoD:** o comum, com testes de volume, negativos e de permissão.

#### Evidências da T2
- **Arquivos entregues** (em `force-app/main/default/classes/`):
  - `ContatosAtivosController.cls` e `.cls-meta.xml` (criados). Na correção da rodada 1, o log passou a trazer os campos inacessíveis ou o status e os campos do DML, sem a mensagem original (achado 3).
  - `ContatosAtivosControllerTest.cls` e `.cls-meta.xml` (criados). Na correção da rodada 1, ganhou 4 testes, incluindo o de contato oculto (achado 1), e `buscarPerfilRestrito` passou a excluir também perfis que leem `Ativo__c` (achado 4).
- **Testes unitários (Apex):** Não executado: sem org, e validate não autorizado. Sem Job ID, resultado ou cobertura. Há 18 métodos escritos:
  - **Entrega inicial (14):** `contatoNovoFicaAtivoPorPadrao`, `leituraTrazSoContatosAtivosDaConta`, `leituraVemEmOrdemDeNomeComCargoEEmail`, `contaSemContatosAtivosDevolveListaVazia`, `leituraDevolveTodosOs2000Contatos`, `leituraAvisaQuandoHa2001Contatos`, `leituraRecusaIdQueNaoEDeConta`, `leituraFalhaParaUsuarioSemAcessoAoCampo`, `gerenciadorInativaContato`, `visualizadorVeAListaMasNaoInativa`, `editarOCampoSemCustomPermissionNaoAutoriza`, `gerenciadorSemEdicaoEmContactNaoInativa`, `inativacaoRecusaContatoIndisponivel` e `contatoJaInativoTerminaSemGravar`.
  - **Correção da rodada 1 (4):** `inativacaoRecusaContatoOcultoPorSharing`, `leituraNaoAceitaPayloadDeInjection`, `inativacaoNaoAceitaPayloadDeInjection` e `nomeComPayloadFazRoundTrip`.
- **Testes Jest:** Não executado: não se aplica a esta task.
- **Lint/Prettier:** Não executado: dependências não instaladas e instalação não autorizada.
- **Critérios de aceite** (testes informados pelo dev; situação copiada da rodada 2 do QA):

| CA | Testes Apex escritos (servidor) | Situação no QA |
|---|---|---|
| CA1 | `contatoNovoFicaAtivoPorPadrao` | Atendido por leitura |
| CA2 | `leituraTrazSoContatosAtivosDaConta`, `contaSemContatosAtivosDevolveListaVazia` | Atendido por leitura |
| CA3 | `leituraVemEmOrdemDeNomeComCargoEEmail`, `nomeComPayloadFazRoundTrip` | Atendido por leitura; critério exato da ordem pendente (P14) |
| CA5 | `gerenciadorInativaContato`, `contatoJaInativoTerminaSemGravar` | Atendido por leitura |
| CA6 | Parcial: `inativacaoRecusaContatoIndisponivel` e `inativacaoRecusaContatoOcultoPorSharing`. Falha de DML sem teste Apex (limitação do desenho) | Atendido por leitura; sem teste Apex de falha de DML |
| CA7 | `visualizadorVeAListaMasNaoInativa` | Atendido por leitura |
| CA8 | `visualizadorVeAListaMasNaoInativa`, `editarOCampoSemCustomPermissionNaoAutoriza` | Atendido por leitura |
| CA9 | `gerenciadorInativaContato`; caso negativo em `gerenciadorSemEdicaoEmContactNaoInativa` | Atendido por leitura |
| CA10 | `leituraDevolveTodosOs2000Contatos`, `leituraAvisaQuandoHa2001Contatos` | Atendido por leitura |

- **QA:**
  - **Rodada 1, "Aprovado com ressalvas":** achados 1 (MÉDIA), 3 (BAIXA) e 4 (BAIXA).
  - **Rodada 2, "Aprovado com ressalvas":** achados 1, 3 e 4 "Corrigido"; achado 7 (NIT, novo) aberto: falta um espaço em "Ativo__c:os", em `ContatosAtivosControllerTest.cls:4`.
  - **Injection:** `accountId` e `contactId` com resultado "Protegido" nas duas rodadas. Os três testes Apex de injection foram avaliados como "Adequado" na rodada 2; nenhum foi executado.
  - **Trechos sem teste, por leitura (rodada 2):** `ContatosAtivosController.cls:56-58` (falha de DML, limitação aceita no desenho), `:82-84` (falha na consulta do contato) e `:125-129` (detalhe de DML no log).
- **Prontidão para produção (rodada 2):** acurácia Apex "Sem medição (0 de 18 métodos executados)", limite 100%, **Bloqueia**. Cobertura de `ContatosAtivosController` "Sem medição", limite ≥ 90%, **Bloqueia**. Veredito: "Não apto: sem evidência de execução".
- **Deploy:** sem deploy; validate não executado.
- **Saídas brutas:** nenhuma saída de teste. Relatórios do QA em `docs/backlog/evidencias/contatos-ativos-conta/`.
- **Premissas e decisões do dev:**
  - `ContatoItem` tem construtor que recebe um `Contact`.
  - Id de prefixo desconhecido recebe a mensagem de id inválido.
  - O perfil dos testes é escolhido por acesso: licença Salesforce, sem edição em Contact e sem leitura de `Ativo__c`. Se não houver nenhum, os testes falham com mensagem explicativa.
  - Permission sets temporários, criados nos testes, dão acesso a Account e Contact.
  - `getInaccessibleFields()`, `getDmlType(0)` e `getDmlFieldNames(0)` precisam ser confirmados no `validate`.
  - Validation rules de Contact podem impedir os dados de teste.

### T3. Custom Labels da tela e do Apex
- **Descrição:** criar as 21 labels da seção 4, com nomes e textos exatos: título, colunas, botão, confirmação, sucesso, erros, lista vazia, carregamento, navegação e aviso de limite. Inclui as labels usadas pelo Apex.
- **Arquivos esperados:** `force-app/main/default/labels/CustomLabels.labels-meta.xml`.
- **Critério de aceite:** CA4, CA6 e CA11 (textos).
- **Foco do QA:** todas as labels usadas existem, sem texto fixo na tela e sem label sobrando; português correto. Injection: não se aplica, pois não há entrada nem consulta.
- **DoD:** o comum.

#### Evidências da T3
- **Arquivos entregues:** `force-app/main/default/labels/CustomLabels.labels-meta.xml` (criado), com 21 labels em `pt_BR`. O LWC importa 19 e o Apex usa 4, com 2 em comum; nenhuma falta nem sobra, segundo o dev.
- **Testes unitários (Apex):** Não executado: não se aplica a esta task.
- **Testes Jest:** Não executado: não se aplica a esta task.
- **Lint/Prettier:** Não executado: dependências não instaladas e instalação não autorizada. XML não validado por ferramenta: comando bloqueado pelo ambiente.
- **Critérios de aceite:** CA4 e CA11: "Atendido por leitura". CA6: "Atendido por leitura; sem teste Apex de falha de DML" (QA, rodada 2).
- **QA:** rodadas 1 e 2, "Aprovado com ressalvas". Nenhum achado nesta task. Rodada 1: "Conforme: 21 labels iguais em nome e texto, todas usadas e no manifest". Rodada 2: "Conforme".
- **Prontidão para produção:** sem medição. Veredito: "Não apto: sem evidência de execução".
- **Deploy:** sem deploy; validate não executado.
- **Saídas brutas:** nenhuma saída de teste. Relatórios do QA em `docs/backlog/evidencias/contatos-ativos-conta/`.
- **Premissas e decisões do dev:** nenhuma além da P16.

### T4. LWC do card e testes Jest
- **Descrição:** card para a Record Page de Account com nome, cargo e e-mail, estados de carregamento, vazio e erro, e acesso a todos os contatos no volume previsto. O botão Inativar aparece só para quem pode usá-lo, pede confirmação e atualiza a lista após o sucesso.
- **Orientações do Tech Lead:**
  - Usar `lightning-datatable` sem checkbox, `LightningConfirm` e `ShowToastEvent`.
  - Expor só em `lightning__RecordPage`, objeto Account, form factor `Large`, API 64.0.
  - Ligar a trava contra duplo clique **antes** de abrir a confirmação e liberá-la em `finally`.
  - Ao mudar o `recordId`, limpar a lista e voltar à página 1.
  - Copiar os dados do `@wire` antes de alterá-los.
  - Na leitura, mostrar sempre `ContatosAtivos_ErroLeitura`, pois a falta de acesso à classe gera mensagem técnica da plataforma. Na inativação, mostrar `error.body.message` e usar `ContatosAtivos_ErroGravacao` como reserva.
  - Trocar `{0}` com função em `replace`, para que caracteres como `$` no nome não alterem o texto.
  - Cobrir no Jest: lista, vazio, erro, sem permissão, cancelamento, sucesso, falha, duplo clique, último item da última página e aviso de limite.
  - Não criar `package.json` nem instalar dependências.
- **Arquivos esperados:** `force-app/main/default/lwc/contatosAtivos/` com `contatosAtivos.html`, `contatosAtivos.js`, `contatosAtivos.js-meta.xml` e `__tests__/contatosAtivos.test.js`.
- **Critério de aceite:** CA2, CA3, CA4, CA5, CA6, CA7, CA9, CA10 e CA11.
- **Foco do QA:** botão ausente sem permissão; cancelamento sem chamada ao Apex; duplo clique; página e lista corretas após inativar, inclusive no último item de uma página e com falha no `refreshApex`; acessibilidade; componente exposto só em Account. Injection: valores enviados ao Apex sem montar consulta no cliente e dados do contato exibidos sem HTML bruto.
- **DoD:** o comum, com Jest para sucesso, vazio, erro, interação, cancelamento e usuário sem permissão.

#### Evidências da T4
- **Arquivos entregues** (em `force-app/main/default/lwc/contatosAtivos/`):
  - `contatosAtivos.js` (criado). Na correção da rodada 1, passou a chamar `refreshApex` e `notifyRecordUpdateAvailable` com `Promise.allSettled` (achado 2).
  - `contatosAtivos.html` e `contatosAtivos.js-meta.xml` (criados). Não há `.css`.
  - `__tests__/contatosAtivos.test.js` (criado). Na correção da rodada 1, ganhou 3 casos, incluindo o da troca de conta durante a gravação (achado 5).
- **Testes unitários (Apex):** Não executado: não se aplica a esta task.
- **Testes Jest:** Não executado: dependências não instaladas e instalação não autorizada. Sem resultado ou cobertura. Há 23 casos escritos:
  - **Leitura e paginação:** "mostra o carregamento e consulta a conta da página"; "mostra nome, cargo e e-mail na ordem do servidor, inclusive com valores vazios"; "mostra a mensagem de lista vazia"; "mostra a mensagem padrão no erro de leitura, sem o detalhe técnico"; "avisa quando o limite de contatos foi excedido"; "limpa a lista e volta à página 1 quando a conta muda"; "permite chegar aos 2.000 contatos, sem repetição nem omissão"; "volta à página anterior e desabilita o botão na primeira".
  - **Botão, confirmação e gravação:** "mostra a coluna do botão, com o nome do contato, para quem pode inativar"; "mostra a lista sem o botão para quem não pode inativar"; "não chama o servidor quando o usuário cancela e aceita uma nova tentativa"; "inativa após a confirmação, tira o contato da lista e atualiza do servidor"; "mantém o contato e mostra a mensagem do servidor quando a gravação falha"; "usa a mensagem reserva quando o erro não traz texto"; "ignora o segundo clique enquanto a confirmação está aberta"; "mostra o indicador e ignora outro clique enquanto a gravação não termina"; "vai para a última página válida ao inativar o único contato da última página"; "mostra a lista vazia ao inativar o último contato da conta"; "não trata a falha do refreshApex como falha da inativação"; "preserva caracteres especiais do nome nas mensagens".
  - **Acrescentados na correção da rodada 1:** "atualiza a conta de origem quando a conta muda durante a gravação"; "não trata a falha do aviso ao LDS como falha da inativação"; "mostra nome com HTML como texto".
- **Lint/Prettier:** Não executado: dependências não instaladas e instalação não autorizada.
- **Critérios de aceite:** o dev informou que o Jest cobre na tela CA2 a CA7 e CA9 a CA11. Situação na rodada 2 do QA:
  - CA2, CA4, CA5, CA7, CA9, CA10 e CA11: "Atendido por leitura".
  - CA3: "Atendido por leitura; critério exato da ordem pendente (P14)".
  - CA6: "Atendido por leitura; sem teste Apex de falha de DML".
- **QA:**
  - **Rodada 1, "Aprovado com ressalvas":** achados 2 (BAIXA), 5 (BAIXA) e 6 (NIT).
  - **Rodada 2, "Aprovado com ressalvas":** achados 2 e 5 "Corrigido"; achado 6 (NIT) "Aberto", aguarda decisão do usuário: o indicador de gravação anuncia "Carregando contatos", em `contatosAtivos.html:55-61`.
  - **Injection:** filtro montado no LWC e HTML ou script no nome com resultado "Protegido" nas duas rodadas. O teste de nome com HTML foi avaliado como "Adequado" na rodada 2; não foi executado.
- **Prontidão para produção (rodada 2):** acurácia Jest "Sem medição (0 de 23 casos executados)", limite 100%, Ressalva. Cobertura de `contatosAtivos` "Sem medição", limite ≥ 80%, Ressalva. Veredito: "Não apto: sem evidência de execução".
- **Deploy:** sem deploy; validate não executado.
- **Saídas brutas:** nenhuma saída de teste. Relatórios do QA em `docs/backlog/evidencias/contatos-ativos-conta/`.
- **Premissas e decisões do dev:**
  - Se a atualização falhar com a lista já carregada, a lista é mantida, sem aviso.
  - A trava de clique vai da confirmação ao fim das duas atualizações.
  - O indicador de gravação usa "Carregando contatos" (achado 6).
  - A navegação só aparece com mais de uma página.
  - O toast de erro fica na tela até o usuário fechá-lo.
  - A atualização da página do contato após a inativação precisa ser conferida em sandbox.

### T5. Custom permission e dois permission sets
- **Descrição:** criar a custom permission `Inativar_Contato` e os permission sets `Gerenciar_Contatos_Ativos` (ver e inativar) e `Visualizar_Contatos_Ativos` (só ver), com exatamente os acessos abaixo. Cada usuário precisa de só um deles, pois `Gerenciar` já inclui a leitura. O segundo permission set não estava no pedido; o motivo está no ADR-2.

| Acesso | `Gerenciar_Contatos_Ativos` | `Visualizar_Contatos_Ativos` |
|---|---|---|
| Classe `ContatosAtivosController` | Sim | Sim |
| `Contact.Ativo__c` | Leitura e edição | Só leitura |
| Custom permission `Inativar_Contato` | Sim | Não |
| `objectPermissions`, `View All`, `Modify All` | Não | Não |

- **Arquivos esperados:** `force-app/main/default/customPermissions/Inativar_Contato.customPermission-meta.xml`, `force-app/main/default/permissionsets/Gerenciar_Contatos_Ativos.permissionset-meta.xml` e `force-app/main/default/permissionsets/Visualizar_Contatos_Ativos.permissionset-meta.xml`.
- **Critério de aceite:** CA7, CA8 e CA9.
- **Foco do QA:** nomes de API exatos; conteúdo dos dois permission sets igual à tabela acima; nenhum acesso ao objeto acrescentado (P13). Injection: não se aplica, pois não há entrada nem consulta.
- **DoD:** o comum. O teste de permissão fica na T2.3.

#### Evidências da T5
- **Arquivos entregues** (criados, em `force-app/main/default/`): `customPermissions/Inativar_Contato.customPermission-meta.xml`, `permissionsets/Gerenciar_Contatos_Ativos.permissionset-meta.xml` e `permissionsets/Visualizar_Contatos_Ativos.permissionset-meta.xml`. Nenhum tem `objectPermissions`.
- **Testes unitários (Apex):** Não executado: sem org, e validate não autorizado. CA7 a CA9 dependem dos testes escritos na T2.
- **Testes Jest:** Não executado: não se aplica a esta task.
- **Lint/Prettier:** Não executado: dependências não instaladas e instalação não autorizada. XML não validado por ferramenta: comando bloqueado pelo ambiente.
- **Critérios de aceite:** CA7, CA8 e CA9: "Atendido por leitura" (QA, rodada 2).
- **QA:** rodadas 1 e 2, "Aprovado com ressalvas". Nenhum achado nesta task. Conteúdo dos dois permission sets: "Conforme; sem mudança desde a rodada 1" (rodada 2).
- **Prontidão para produção:** sem medição. Veredito: "Não apto: sem evidência de execução". O QA exige confirmar que a plataforma aceita os permission sets sem `objectPermissions` (P13).
- **Deploy:** sem deploy; validate não executado.
- **Saídas brutas:** nenhuma saída de teste. Relatórios do QA em `docs/backlog/evidencias/contatos-ativos-conta/`.
- **Premissas e decisões do dev:** P13, a confirmar no `validate`.

### T6. `manifest/package.xml` e `.forceignore`
- **Descrição:** listar por nome os componentes entregues por T1 a T5, inclusive os do sf-dev-frontend: `ApexClass`, `CustomField`, `CustomLabel` (cada label), `CustomPermission`, `LightningComponentBundle` e `PermissionSet`. Hoje o arquivo só tem a versão 64.0. Criar o `.forceignore` com `**/__tests__/**`, para os testes Jest não irem no deploy. O sf-dev-backend é o único que edita os dois arquivos.
- **Arquivos esperados:** `manifest/package.xml` e `.forceignore`.
- **Critério de aceite:** todo componente entregue está no manifest, sem `*`, sem item inexistente e com a versão 64.0 mantida; o `.forceignore` exclui `**/__tests__/**`.
- **Foco do QA:** correspondência exata entre `force-app`, labels, código e manifest; XML válido. Injection: não se aplica, pois não há entrada nem consulta.
- **DoD:** o comum, exceto teste, pois não há código.

#### Evidências da T6
- **Arquivos entregues:**
  - `manifest/package.xml` (alterado): 2 classes, 1 campo, 21 labels, 1 custom permission, 1 bundle LWC e 2 permission sets, sem `*`.
  - `.forceignore` (criado).
- **Testes unitários (Apex):** Não executado: não se aplica a esta task.
- **Testes Jest:** Não executado: não se aplica a esta task.
- **Lint/Prettier:** Não executado: dependências não instaladas e instalação não autorizada. XML não validado por ferramenta: comando bloqueado pelo ambiente.
- **Critérios de aceite:** critério próprio da task conferido pelo QA só por leitura: labels, código e `package.xml` "Conforme" nas duas rodadas; `.forceignore` "Conforme" na rodada 1. Rodada 2: "o manifest continua completo".
- **QA:** rodadas 1 e 2, "Aprovado com ressalvas". Nenhum achado nesta task.
- **Prontidão para produção:** sem medição. Veredito: "Não apto: sem evidência de execução".
- **Deploy:** sem deploy; validate não executado.
- **Saídas brutas:** nenhuma saída de teste. Relatórios do QA em `docs/backlog/evidencias/contatos-ativos-conta/`.
- **Premissas e decisões do dev:** nenhuma específica.

## 6. Plano de QA
- **Rodada 1:** revisão por leitura de T1 a T6 contra os critérios de aceite, o contrato final e o foco de cada task.
- **Rodadas seguintes:** conferência das correções e de regressões. Achados MÉDIA e BAIXA também são corrigidos, até o limite de rodadas do fluxo.
- **Injection:** avaliar `accountId` e `contactId` com valores maliciosos, nulos e de outro objeto. A paginação é só no cliente e não chega ao Apex. SOSL e sistemas externos não estão previstos.
- **Limite da verificação:** sem org e sem Jest, os testes são avaliados por leitura. Resultado e cobertura ficam como "Não executado" e "sem medição".
- **Relatórios:** o orquestrador grava o relatório completo de cada rodada em `docs/backlog/evidencias/contatos-ativos-conta/qa-rodada-<n>.md`.

## 7. Escopo de deploy
Sem deploy. Validate também não foi autorizado.

### Passos do administrador (depois de um deploy futuro e autorizado, nesta ordem)
1. Dar a si mesmo edição em `Ativo__c`, por exemplo com `Gerenciar_Contatos_Ativos`. Campo criado por metadata não traz FLS, e sem isso a carga não grava o campo.
2. Exportar os contatos, fazer a carga inicial e conferi-la. A carga é única: repeti-la depois do início do uso reativaria contatos já inativados.
3. Atribuir `Visualizar_Contatos_Ativos` ou `Gerenciar_Contatos_Ativos` aos usuários. Quem vai inativar também precisa de edição em Contact pelo perfil.
4. Colocar o card na página da Conta.

## 8. Riscos
| Risco | Impacto | Mitigação |
|---|---|---|
| O card entra em uso antes da carga inicial do administrador | Contatos existentes com `Ativo__c` desmarcado não aparecem na lista | Fazer a carga e conferi-la antes de colocar o componente na página |
| Usuário sem nenhum dos dois permission sets (probabilidade alta, se a atribuição for esquecida) | O card mostra erro de leitura | Atribuir antes de colocar o card na página. Vale também para administradores. |
| Carga repetida após o início do uso (baixa) | Reativa contatos inativados | Carga única, com exportação prévia |
| Usuário com `Gerenciar_Contatos_Ativos` sem edição em Contact (média) | O botão não aparece | Conferir o perfil antes de atribuir |
| Usuário não pode editar um contato específico | O botão aparece e o servidor recusa | Mensagem clara na tela, prevista no contrato |
| `Ativo__c` editável por outros caminhos | Um usuário sem o permission set inativa contatos fora do card; quem tem `Gerenciar_Contatos_Ativos` também pode reativar pela página do contato ou pela API | Administrador revisa o FLS de edição do campo nos perfis |
| `Inativar_Contato` incluída em outro permission set | Mais usuários passam a poder inativar | Revisar a cada mudança de acesso (ADR-1) |
| Volume de até 2.000 contatos em carga única | Primeira resposta lenta em contas grandes | Medir em sandbox com 2.000 contatos; se necessário, paginar no servidor (ADR-3) |
| Conta com mais de 2.000 contatos ativos (baixa) | Lista parcial | Aviso na tela com `limiteExcedido` |
| Plataforma recusa FLS sem acesso ao objeto no permission set (P13) | O `validate` falha | Devolver a decisão ao Tech Lead |
| Automações da org desconhecidas | A inativação falha por regra de validação, trigger ou Flow existente | Tratar o erro na tela e testar em sandbox antes de produção |
| Regras de Contact na org, inclusive conta obrigatória no contato | Os testes Apex falham sem haver defeito no código, inclusive o de contato oculto por sharing | Inventariar as regras antes do `validate` |
| Trechos de falha de DML sem teste Apex | A cobertura da classe pode ficar abaixo de 90% | Conferir a cobertura no `validate`; segundo o QA, entre 75% e 89% a entrega fica apta com ressalva |
| Testes não executados | Defeitos de compilação ou comportamento só aparecem depois | Executar Apex e Jest e fazer o validate em sandbox antes de qualquer deploy |

## 9. Pendências do QA para decisão do usuário
| Item do QA | Severidade | Decisão (pendente / corrigir / aceitar) |
|---|---|---|
| 6. O indicador de gravação anuncia "Carregando contatos" (`contatosAtivos.html:55-61`, T4) | NIT | **Pendente.** Correção sugerida pelo QA: usar a label existente `ContatosAtivos_ConfirmacaoTitulo` |
| 7. Falta um espaço em "Ativo__c:os", em comentário (`ContatosAtivosControllerTest.cls:4`, T2) | NIT | **Pendente.** O QA sugere corrigir se o arquivo for alterado por outro motivo, ou aceitar |
| 1. Faltava o teste de contato inacessível (T2) | MÉDIA | Corrigir, já autorizado no pedido. Rodada 2: **Corrigido** |
| 2. O LDS não era avisado da inativação (T4) | BAIXA | Corrigir, já autorizado no pedido. Rodada 2: **Corrigido** |
| 3. O log não permitia achar a causa (T2) | BAIXA | Corrigir, já autorizado no pedido. Rodada 2: **Corrigido** |
| 4. Um teste dependia do FLS do perfil (T2) | BAIXA | Corrigir, já autorizado no pedido. Rodada 2: **Corrigido** |
| 5. Troca de conta durante a gravação sem teste (T4) | BAIXA | Corrigir, já autorizado no pedido. Rodada 2: **Corrigido** |

### 9.1 Rodadas de QA
As duas revisões foram só por leitura.

| | Rodada 1 | Rodada 2 |
|---|---|---|
| Data | 23/12/2026 | 23/12/2026 |
| Parecer do código | Aprovado com ressalvas | Aprovado com ressalvas |
| Falhas abertas | 6 (0 CRÍTICA, 0 ALTA, 1 MÉDIA, 4 BAIXA, 1 NIT) | 2 NIT (itens 6 e 7) |
| Regressões | — | Nenhuma encontrada |
| Acurácia Apex | Sem medição (0 de 14 métodos executados) | Sem medição (0 de 18 métodos executados) |
| Acurácia Jest | Sem medição (0 de 20 testes executados) | Sem medição (0 de 23 casos executados) |
| Cobertura Apex e Jest | Sem medição | Sem medição |
| CAs cobertos por teste executado | 0/11 | 0/11 |
| Veredito de produção | Não apto: sem evidência de execução | Não apto: sem evidência de execução |
| Relatório | `docs/backlog/evidencias/contatos-ativos-conta/qa-rodada-1.md` | `docs/backlog/evidencias/contatos-ativos-conta/qa-rodada-2.md` |

### 9.2 Próximos passos
**A. Decisão do usuário:** corrigir ou aceitar os itens 6 e 7, e autorizar o `validate` em sandbox e a instalação das dependências do Jest.

**B. O que o QA exige para liberar (rodada 2):**
1. Ter o `validate` em sandbox aprovado, com os 18 testes Apex verdes e cobertura de pelo menos 90%.
2. Executar os 23 casos Jest, com 100% de acerto e pelo menos 80% de linhas.
3. Confirmar que a plataforma aceita os permission sets sem `objectPermissions` (P13). Se recusar, a decisão volta ao sf-tech-lead.

**C. Roteiro manual em sandbox:** exige o deploy na sandbox, com autorização do usuário, e os passos do administrador da seção 7 feitos nela.
- Abrir o contato, voltar à conta, inativá-lo e retornar ao contato: `Ativo` deve aparecer desmarcado.
- Contato visível, mas não editável pelo usuário: o botão aparece, o servidor recusa e o contato continua na lista. O log deve trazer o status e os campos.
- Usuário sem nenhum dos permission sets: o card mostra a mensagem de leitura.
- Conta com 2.000 contatos: medir o tempo da primeira resposta.
- Ordem de nomes reais, com nome e sobrenome em sequências diferentes (P14).
- Navegação por teclado: onde fica o foco depois que a linha inativada some.
- Contato criado ou alterado em outra tela: ver quanto o card demora a refletir a mudança.

**D. Produção:** depois de B e C, fazer o deploy com autorização do usuário e, em seguida, os passos do administrador da seção 7, na ordem indicada: acesso próprio ao campo, exportação e carga única, atribuição dos permission sets e card na página.

## 10. Histórico
- 23/12/2026 · Backlog criado a partir do pedido. O usuário aprovou o plano de antemão e pediu a correção dos achados MÉDIA e BAIXA. Sem perguntas bloqueantes; lacunas registradas como premissas. Aguarda o desenho do sf-tech-lead.
- 23/12/2026 · Desenho do sf-tech-lead registrado. O contrato dele substituiu a proposta da seção 4 e os ADR-1 a ADR-3 entraram na 4.1. T5 passou a incluir a custom permission `Inativar_Contato` e o permission set `Visualizar_Contatos_Ativos`; T6 passou a incluir o `.forceignore`. CA7 e CA9 foram esclarecidos conforme os acessos definidos no desenho. Donos, dependências, orientações das tasks, premissas (P4 ajustada, P11 a P16 novas), riscos, plano de QA e passos do administrador foram atualizados. Tasks liberadas para início.
- 23/12/2026 · T1 a T6 entregues pelos devs, com 14 métodos de teste Apex e 20 casos Jest escritos e não executados.
- 23/12/2026 · QA, rodada 1: "Aprovado com ressalvas", com 1 MÉDIA, 4 BAIXA e 1 NIT. Veredito de produção: "Não apto: sem evidência de execução".
- 23/12/2026 · Achados 1 a 5 (MÉDIA e BAIXA) corrigidos pelos devs, como autorizado no pedido. Os testes escritos passaram a 18 métodos Apex e 23 casos Jest. O achado 6 (NIT) ficou para decisão do usuário.
- 23/12/2026 · QA, rodada 2: "Aprovado com ressalvas", com os 5 achados corrigidos, nenhuma regressão encontrada e 2 NIT abertos (6 e 7). Veredito de produção: "Não apto: sem evidência de execução".
- 23/12/2026 · Atualização final do backlog: status, evidências por task, pendências, rodadas de QA, dois riscos novos e próximos passos. Desvio registrado: `Visualizar_Contatos_Ativos` não estava no pedido (ADR-2). Nada foi compilado, testado, medido ou implantado.
