# Desenho técnico: Contatos ativos na página da Conta (23/12/2026)

Autor: sf-tech-lead. Texto gravado pelo orquestrador.

Li o backlog inteiro, o `sfdx-project.json` e o `manifest/package.xml`. A org não foi consultada, então o que depende dela está como premissa. **Não há pergunta bloqueante: as tasks podem começar.**

## 1. Resumo da decisão técnica

Solução **híbrida**: campo, custom permission e permission sets declarativos, com um controller Apex e um LWC.

1. **Quem pode inativar:** o servidor exige a custom permission `Inativar_Contato`, presente só em `Gerenciar_Contatos_Ativos`. A gravação roda em user mode.
2. **Quem só vê a lista:** recebe um segundo permission set, `Visualizar_Contatos_Ativos`, com leitura do campo e acesso à classe.
3. **Edição em Contact:** nenhum permission set concede. Ela continua vindo do perfil.
4. **Volume:** uma única leitura de até 2.000 contatos, com paginação de 50 no navegador.
5. **Mensagens:** ficam em Custom Labels, também as do Apex.

O segundo permission set não está no pedido. Ele é necessário para cumprir "os outros usuários veem a lista", e o usuário deve ser avisado disso na entrega.

## 2. Desenho recomendado

Tudo é novo; não há componente anterior no repositório. Caminhos relativos à raiz do projeto.

| Arquivo | Responsabilidade | Dono | Task |
|---|---|---|---|
| `force-app/main/default/objects/Contact/fields/Ativo__c.field-meta.xml` | Checkbox com padrão `true` | sf-dev-backend | T1 |
| `force-app/main/default/customPermissions/Inativar_Contato.customPermission-meta.xml` | Autorização da ação | sf-dev-backend | T5 |
| `force-app/main/default/permissionsets/Gerenciar_Contatos_Ativos.permissionset-meta.xml` | Ver e inativar | sf-dev-backend | T5 |
| `force-app/main/default/permissionsets/Visualizar_Contatos_Ativos.permissionset-meta.xml` | Só ver | sf-dev-backend | T5 |
| `force-app/main/default/classes/ContatosAtivosController.cls` e `.cls-meta.xml` | Leitura e inativação | sf-dev-backend | T2 |
| `force-app/main/default/classes/ContatosAtivosControllerTest.cls` e `.cls-meta.xml` | Testes Apex | sf-dev-backend | T2.3 |
| `manifest/package.xml` | Lista explícita, versão 64.0 | sf-dev-backend | T6 |
| `.forceignore` | Exclui `**/__tests__/**` do deploy | sf-dev-backend | T6 |
| `force-app/main/default/labels/CustomLabels.labels-meta.xml` | Todas as labels, inclusive as do Apex | sf-dev-frontend | T3 |
| `force-app/main/default/lwc/contatosAtivos/` (`.html`, `.js`, `.js-meta.xml`, `__tests__/contatosAtivos.test.js`) | Card e testes Jest | sf-dev-frontend | T4 |

**Conteúdo dos permission sets**

| Acesso | `Gerenciar_Contatos_Ativos` | `Visualizar_Contatos_Ativos` |
|---|---|---|
| Classe `ContatosAtivosController` | Sim | Sim |
| `Contact.Ativo__c` | Leitura e edição | Só leitura |
| Custom permission `Inativar_Contato` | Sim | Não |
| `objectPermissions`, `View All`, `Modify All` | Não | Não |

Cada usuário precisa de só um deles, pois `Gerenciar` já inclui a leitura.

**Fluxo**
1. O LWC lê com `@wire` e o `recordId` da conta. O Apex devolve os contatos, `podeInativar` e `limiteExcedido`.
2. O LWC pagina localmente e só monta a coluna do botão se `podeInativar` for `true`.
3. O usuário clica em Inativar e confirma. O LWC chama `inativarContato`.
4. O servidor verifica a permissão de novo e grava em user mode.
5. O LWC remove o contato da lista local, ajusta a página e executa `refreshApex`.

## 3. Alternativas consideradas

| Alternativa | Vantagem | Por que foi descartada |
|---|---|---|
| Dynamic Related List com filtro e quick action | Sem código, manutenção mínima | A ação fica no menu da linha, não em um botão por contato. Não confirmei se dá para ocultá-la por permission set. Também exige configurar a página, que não está no repositório. |
| Gravar com `updateRecord` (LDS) | Dispensa o método de escrita | Só valida CRUD, FLS e sharing. Quem tivesse edição do campo pelo perfil inativaria pelo card sem o permission set. |
| Verificar só o FLS de `Ativo__c` | Um componente a menos | O FLS pode vir de qualquer perfil e não prova a autorização pedida. |
| Consultar `PermissionSetAssignment` pelo nome | Dispensa a custom permission | Prende o código ao nome do permission set e complica o uso de permission set groups. |
| Administrador libera leitura e classe nos perfis | Um permission set a menos | Passo manual por perfil, não versionado e fácil de esquecer. |
| Ler `Ativo__c` em system mode | Dispensa o FLS de leitura | Contorna a segurança do usuário sem necessidade. |
| Paginação no servidor com `OFFSET` | Primeira resposta menor | Exige contagem e releitura a cada página, e a lista se desloca após cada inativação. O `OFFSET` também para em 2.000. |

## 4. Impactos

### Dados
- **Registros existentes:** não conte com o valor padrão para eles. Confirme o comportamento em sandbox; a carga do administrador cobre os dois casos.
- **Acesso para a carga:** campo criado por metadata não traz FLS. O administrador precisa de edição em `Ativo__c`, por exemplo com `Gerenciar_Contatos_Ativos`, ou não conseguirá gravá-lo.
- **Carga única:** repeti-la depois do início do uso reativaria contatos já inativados.
- **Integrações:** quem enviar `Ativo__c = false` ao criar um contato sobrepõe o padrão.

### Segurança
- **Sem edição em Contact no permission set:** concedê-la abriria a edição de outros campos do contato, conforme o FLS e o sharing. O custo é que um usuário com `Gerenciar`, mas sem edição em Contact no perfil, vê a lista **sem** o botão.
- **Sharing por registro:** `podeInativar` vale para o usuário, não para cada linha. Se ele não puder editar um contato específico, o botão aparece e o servidor recusa com mensagem clara. Isso atende ao CA9.
- **Fora do card:** quem tem `Gerenciar` também pode editar `Ativo__c` pela página do contato ou pela API, inclusive para reativar.

### Automações e integrações
- **Automações:** a inativação e a carga disparam as automações de Contact, que não foram verificadas. Esta demanda não cria trigger nem Flow.
- **Integrações:** não se aplica.

### Limites
- **Leitura:** 1 SOQL e até 2.001 linhas.
- **Inativação:** 1 SOQL e 1 DML de um registro, fora as automações da org.
- **Custo da carga única:** a resposta cresce com a conta. Meça em sandbox com 2.000 contatos.

### Plano de deploy (só plano; nada autorizado)
1. **Antes:** instalar as dependências e rodar o Jest. Inventariar as automações de Contact.
2. **Sandbox:** `validate` com `manifest/package.xml` e a classe `ContatosAtivosControllerTest`, depois `start`.
3. **Ordem das dependências:** campo, custom permission e labels; classe Apex; classe de teste, permission sets e LWC. Um único deploy com tudo resolve essa ordem.
4. **Depois, pelo administrador, nesta ordem:**
   1. Dar a si mesmo edição em `Ativo__c`.
   2. Exportar os contatos, fazer a carga e conferi-la.
   3. Atribuir `Visualizar` ou `Gerenciar` aos usuários.
   4. Colocar o card na página da Conta.
5. **Produção:** repetir a sequência, com autorização do usuário.

### Rollback
- **Desligar o card sem deploy:** removê-lo da página da Conta.
- **Bloquear só a inativação pelo card:** retirar a atribuição de `Gerenciar` e atribuir `Visualizar`.
- **Não volta sozinho:** os valores de `Ativo__c` já alterados. Sem histórico de campo, a referência é a exportação.
- **Remoção definitiva:** é destrutiva e cabe ao responsável humano. Ordem: página, LWC, permission sets, classes, custom permission e labels, campo. Excluir o campo descarta os dados dele.

## 5. Contrato técnico para os devs

**Este contrato substitui a seção 4 original do backlog.**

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

## 6. Riscos e perguntas bloqueantes

**Perguntas bloqueantes:** nenhuma.

| Risco | Impacto | Probabilidade | Mitigação |
|---|---|---|---|
| Usuário sem nenhum dos dois permission sets | O card mostra erro de leitura | Alta, se a atribuição for esquecida | Atribuir antes de colocar o card na página. Vale também para administradores. |
| Card em uso antes da carga | Contatos existentes não aparecem | Média | Carga conferida antes do passo da página |
| Carga repetida após o início do uso | Reativa contatos inativados | Baixa | Carga única, com exportação prévia |
| Usuário com `Gerenciar` sem edição em Contact | O botão não aparece | Média | Conferir o perfil antes de atribuir |
| Automação ou validation rule de Contact | A inativação, a carga ou os testes falham | Desconhecida | Inventário e teste em sandbox |
| Conta com mais de 2.000 contatos ativos | Lista parcial | Baixa | Aviso na tela com `limiteExcedido` |
| Código nunca compilado nem testado | Defeitos só aparecem na sandbox | Média | Jest, testes Apex e `validate` antes de qualquer uso |

**Premissas a acrescentar ao backlog**
- **P11:** os usuários têm leitura em `Name`, `Title`, `Email` e `AccountId` de Contact. Sem isso, a consulta em user mode falha. Confirmar nos perfis.
- **P12:** o card é só para desktop, pois `lightning-datatable` não é indicado para celular.
- **P13:** a plataforma aceita permission set com FLS de `Ativo__c` sem `objectPermissions` de Contact. Confirmar no `validate`. Se recusar, a decisão volta ao Tech Lead, e não se acrescenta acesso ao objeto por conta própria.
- **P14:** a ordem exata do `ORDER BY Name` em Contact (nome ou sobrenome primeiro) precisa ser confirmada em sandbox.
- **P15:** Person Accounts não foram considerados.
- **P16:** o idioma `pt_BR` está disponível na org para as labels.

## 7. Checklist

### sf-pm-pa
- [ ] Substituir a seção 4 por este contrato e registrar os ADRs na 4.1.
- [ ] Incluir em T5 a custom permission e o `Visualizar_Contatos_Ativos`, e em T6 o `.forceignore`. Atualizar a tabela de donos.
- [ ] Esclarecer no CA7 que o usuário tem `Visualizar_Contatos_Ativos`.
- [ ] Acrescentar P11 a P16, os riscos novos e os passos do administrador.
- [ ] Ajustar as dependências: T1, T3 e T5 podem começar já. T2 usa os nomes de labels deste contrato e corre em paralelo com T3. T2.3 depende de T2.1, T2.2 e T5. T6 é a última.
- [ ] Avisar o usuário sobre o segundo permission set.

### sf-dev-backend
- [ ] Usar `System.Label` nas mensagens. Chamar também `setMessage` na `AuraHandledException`, para o teste conseguir verificar o texto.
- [ ] Não capturar e reembrulhar a própria `AuraHandledException`.
- [ ] Não expor detalhe interno na mensagem nem registrar dado pessoal em log.
- [ ] Rodar os testes de acesso com `System.runAs` e o permission set atribuído, pois nem o administrador tem FLS no campo novo.
- [ ] Criar conta e contatos com o usuário do teste como proprietário, para não depender do OWD.
- [ ] No teste de ordem, usar nomes e sobrenomes que resultem na mesma sequência pelos dois critérios (P14).
- [ ] Não fixar só `Standard User` na busca do perfil, porque o nome pode estar traduzido na org.
- [ ] Cobrir: valor padrão relido do banco, outra conta, inativos, 2.000 e 2.001 contatos, usuário com `Gerenciar` e com `Visualizar`, ids nulos e de outro objeto, contato excluído e contato já inativo.
- [ ] Registrar como limitação a falha de DML, que não tem como ser forçada de modo confiável sem automação na org. O Jest cobre o lado da tela.
- [ ] No `package.xml`, listar por nome `ApexClass`, `CustomField`, `CustomLabel` (cada label), `CustomPermission`, `LightningComponentBundle` e `PermissionSet`.

### sf-dev-frontend
- [ ] Usar `lightning-datatable` sem checkbox, `LightningConfirm` e `ShowToastEvent`.
- [ ] Expor só em `lightning__RecordPage`, objeto Account, form factor `Large`, API 64.0.
- [ ] Ligar a trava contra duplo clique **antes** de abrir a confirmação e liberá-la em `finally`.
- [ ] Ao mudar o `recordId`, limpar a lista e voltar à página 1.
- [ ] Copiar os dados do `@wire` antes de alterá-los.
- [ ] Na leitura, mostrar sempre `ContatosAtivos_ErroLeitura`, pois a falta de acesso à classe gera mensagem técnica da plataforma. Na inativação, mostrar `error.body.message` e usar `ContatosAtivos_ErroGravacao` como reserva.
- [ ] Trocar `{0}` com função em `replace`, para que caracteres como `$` no nome não alterem o texto.
- [ ] Cobrir no Jest: lista, vazio, erro, sem permissão, cancelamento, sucesso, falha, duplo clique, último item da última página e aviso de limite.
- [ ] Não criar `package.json` nem instalar dependências.

### sf-qa-reviewer
- [ ] Ordem das verificações em `inativarContato` e recusa sem a custom permission.
- [ ] Conteúdo exato dos dois permission sets.
- [ ] Página e lista após inativar, inclusive com falha no `refreshApex`.
- [ ] Correspondência entre labels, código e `package.xml`.
- [ ] Testes que dependam de OWD, idioma ou automações da org.

## 8. ADRs

Não há ADR anterior em `docs/`.

### ADR-1: Custom permission e user mode para autorizar a inativação
**Data:** 23/12/2026   **Status:** Aceita
- **Contexto:** só quem tem `Gerenciar_Contatos_Ativos` pode inativar, e ocultar o botão não protege o método.
- **Decisão:** exigir `Inativar_Contato` no servidor e gravar em user mode. O permission set não concede edição em Contact.
- **Alternativas descartadas:** só FLS, que pode vir do perfil; consulta a `PermissionSetAssignment`, que prende o código a um nome; `updateRecord`, que não verifica a autorização.
- **Consequências:** menor privilégio e regra verificável. Em troca, a inativação também depende da edição em Contact dada pelo perfil.
- **Riscos:** incluir a custom permission em outro permission set amplia quem pode inativar. Revisar a cada mudança de acesso.

### ADR-2: Permission set separado para leitura
**Data:** 23/12/2026   **Status:** Aceita
- **Contexto:** quem não pode inativar ainda precisa ler `Ativo__c` e acessar a classe Apex.
- **Decisão:** criar `Visualizar_Contatos_Ativos`, só com esses dois acessos.
- **Alternativas descartadas:** ajuste manual em perfis, não versionado; leitura em system mode, que contorna o FLS.
- **Consequências:** acesso versionado e mínimo, com mais uma atribuição para o administrador.
- **Riscos:** usuário sem atribuição vê erro no card. Atribuir antes de publicar a página.

### ADR-3: Carga única com paginação no cliente
**Data:** 23/12/2026   **Status:** Aceita
- **Contexto:** até 2.000 contatos por conta, e a lista muda a cada inativação.
- **Decisão:** ler até 2.000 contatos em uma chamada, paginar de 50 em 50 no LWC e avisar se houver mais.
- **Alternativas descartadas:** `OFFSET` no servidor, com releituras e deslocamento da lista.
- **Consequências:** contrato simples e página estável após inativar. Em troca, a primeira resposta é maior nas contas grandes.
- **Riscos:** lentidão em contas grandes ou volume acima de 2.000. Medir em sandbox e, se necessário, migrar para paginação por cursor no servidor.
