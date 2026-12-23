# Relatório de QA, rodada 1: Contatos ativos na página da Conta (23/12/2026)

**Resumo**
- **Revisado:** campo, controller e testes Apex, custom permission, dois permission sets, 21 labels, LWC com Jest, `package.xml` e `.forceignore`, contra o backlog e a seção 5 do desenho.
- **Falhas:** 6 (0 CRÍTICA, 0 ALTA, 1 MÉDIA, 4 BAIXA, 1 NIT). Todas são bug local; nenhuma é falha de desenho.
- **Parecer do código: Aprovado com ressalvas.** Não encontrei defeito que impeça os critérios de aceite nem falha de injection.
- **Veredito de produção: Não apto: sem evidência de execução.** Nada foi compilado nem testado.

A revisão foi só por leitura. A pasta de evidências contém apenas o desenho, sem saída do Salesforce Code Analyzer, de Apex ou de Jest.

## 1. Falhas

| # | Severidade | Categoria | Arquivo:linha | Falha | Dono |
|---|---|---|---|---|---|
| 1 | MÉDIA | Teste Apex / segurança | `ContatosAtivosControllerTest.cls:327-342` | Falta o teste de contato inacessível ao usuário, exigido na T2 | sf-dev-backend |
| 2 | BAIXA | LWC / cache | `contatosAtivos.js:203-209` | A inativação não avisa o Lightning Data Service (LDS), e outras telas mostram o contato como ativo | sf-dev-frontend |
| 3 | BAIXA | Apex / diagnóstico | `ContatosAtivosController.cls:121-123` | O log só com o tipo da exceção não permite achar a causa | sf-dev-backend |
| 4 | BAIXA | Teste Apex / dependência da org | `ContatosAtivosControllerTest.cls:443-470` | O perfil escolhido pode já ter leitura de `Ativo__c`, o que quebra um teste | sf-dev-backend |
| 5 | BAIXA | Teste Jest | `contatosAtivos.js:165-166` | A troca de conta durante a gravação não tem teste | sf-dev-frontend |
| 6 | NIT | LWC / acessibilidade | `contatosAtivos.html:55-61` | O indicador de gravação anuncia "Carregando contatos" | sf-dev-frontend |

Os arquivos ficam em `force-app/main/default/`, nas pastas `classes\` e `lwc\contatosAtivos\`.

### 1. MÉDIA: falta o teste de contato inacessível ao usuário
- **Falha:** a T2 pede cobertura de "registro inacessível". O teste só cobre id nulo, conta, prefixo desconhecido e contato excluído. O dev declarou a lacuna.
- **Evidência:** em `ContatosAtivosControllerTest.cls:336-339`, nenhum caso usa um contato existente que o usuário não vê.
- **Cenário de falha:** alguém troca `with sharing` por `without sharing` e remove `WITH USER_MODE` e `as user` da inativação. Um usuário com `Gerenciar` passa a inativar contatos que não vê, e nenhum teste de inativação falha.
- **Correção sugerida:** usar um contato sem conta. Ele é privado, visível só ao proprietário e a administradores, qualquer que seja o OWD.

```apex
@isTest
static void inativacaoRecusaContatoOcultoPorSharing() {
    User gerenciador = buscarUsuario(GERENCIADOR);
    // Contato sem conta é privado: só o proprietário e administradores o veem.
    Contact oculto = new Contact(LastName = 'Oculto');
    inserirContatos(new List<Contact>{ oculto });

    System.runAs(gerenciador) {
        UserRecordAccess acesso = [
            SELECT RecordId, HasReadAccess
            FROM UserRecordAccess
            WHERE UserId = :gerenciador.Id AND RecordId = :oculto.Id
        ];
        Assert.isFalse(acesso.HasReadAccess, 'Pré-condição: o usuário não deve ver o contato.');

        Test.startTest();
        String mensagem = erroAoInativar(oculto.Id);
        Test.stopTest();

        Assert.areEqual(System.Label.ContatosAtivos_ErroContatoIndisponivel, mensagem);
    }
    Assert.isTrue(estaAtivo(oculto.Id), 'O contato não deve mudar.');
}
```

- **Teste que falta:** o próprio trecho acima.
- **Confiança:** CONFIRMADA quanto à lacuna. A visibilidade do contato sem conta precisa ser confirmada na execução, e a pré-condição do teste acusa se ela não valer.

### 2. BAIXA: outras telas continuam mostrando o contato como ativo
- **Falha:** a gravação é feita por Apex, e o LDS não fica sabendo dela. O `refreshApex` atualiza só este card.
- **Evidência:** `contatosAtivos.js:205` chama apenas `await refreshApex(resultado);`.
- **Cenário de falha:** o usuário abre o contato, volta à conta e o inativa. Ao retornar ao contato, `Ativo` ainda aparece marcado, vindo do cache. O valor no banco está correto.
- **Correção sugerida:** avisar o LDS sem deixar que uma falha desse aviso pareça falha da inativação.

```js
import { notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';

// na chamada
await this.atualizarDoServidor(resultadoDaConta, row.id);

async atualizarDoServidor(resultado, contactId) {
    // allSettled: a falha de uma atualização não impede a outra nem vira erro da inativação.
    await Promise.allSettled([
        (async () => refreshApex(resultado))(),
        (async () => notifyRecordUpdateAvailable([{ recordId: contactId }]))()
    ]);
}
```

- **Teste que falta (Jest):**
  - Após o sucesso, `notifyRecordUpdateAvailable` recebe `[{ recordId: '0030001' }]`.
  - Se ele rejeitar, só o toast de sucesso aparece.
  - Em falha de gravação ou cancelamento, ele não é chamado.
- **Confiança:** CONFIRMADA. A premissa do front reconhece o efeito.

### 3. BAIXA: o log não permite achar a causa
- **Falha:** o log registra só método e tipo da exceção.
- **Evidência:** `ContatosAtivosController.cls:122`, `... + origem + ': ' + e.getTypeName()`.
- **Cenário de falha:** um perfil não tem leitura de `Email` (risco da P11). O usuário vê a mensagem genérica, e o log mostra só `System.QueryException`, sem dizer qual campo falta. Na gravação, uma validation rule e a falta de acesso geram a mesma linha.
- **Correção sugerida:** acrescentar os nomes dos campos e o status do DML, que não são dados pessoais. A mensagem original continua fora do log.

```apex
private static void registrarFalha(String origem, Exception e) {
    String detalhe = '';
    if (e instanceof QueryException) {
        detalhe = ' campos inacessíveis: ' + ((QueryException) e).getInaccessibleFields();
    } else if (e instanceof DmlException && e.getNumDml() > 0) {
        detalhe = ' status: ' + e.getDmlType(0);
    }
    System.debug(
        LoggingLevel.ERROR,
        'ContatosAtivosController.' + origem + ': ' + e.getTypeName() + detalhe
    );
}
```

- **Teste que falta:** nenhum específico. `leituraFalhaParaUsuarioSemAcessoAoCampo` já passa pelo ramo de consulta e deve continuar verde.
- **Confiança:** CONFIRMADA quanto à falta de detalhe. Confirmar no `validate` a compilação do trecho sugerido.

### 4. BAIXA: um teste depende do FLS do perfil escolhido
- **Falha:** a busca exclui perfis com edição em Contact, mas não os que já leem `Ativo__c`.
- **Evidência:** `ContatosAtivosControllerTest.cls:445-451` filtra só `ObjectPermissions`. O teste das linhas 190-204 supõe que o usuário não lê o campo.
- **Cenário de falha:** o administrador dá leitura de `Ativo__c` a um perfil só leitura, e a busca escolhe esse perfil. A consulta funciona, `erroAoLer` devolve `null` e o teste falha sem haver defeito no código. Isso pode bloquear um deploy futuro.
- **Correção sugerida:** excluir também esses perfis, antes da consulta de candidatos.

```apex
for (FieldPermissions acesso : [
    SELECT Parent.ProfileId
    FROM FieldPermissions
    WHERE
        SobjectType = 'Contact'
        AND Field = 'Contact.Ativo__c'
        AND PermissionsRead = TRUE
        AND Parent.IsOwnedByProfile = TRUE
]) {
    perfisExcluidos.add(acesso.Parent.ProfileId);
}
```

  Renomear `perfisComEdicao` para `perfisExcluidos` e citar a nova condição na mensagem do assert (linha 467).
- **Teste que falta:** nenhum novo; a correção estabiliza o existente.
- **Confiança:** PLAUSÍVEL. Depende do FLS dos perfis da org.

### 5. BAIXA: troca de conta durante a gravação sem teste
- **Falha:** o código guarda o resultado da conta de origem para esse caso, mas nenhum teste o protege.
- **Evidência:** `contatosAtivos.js:166`, `const resultadoDaConta = this.resultadoWire;`. O teste de troca de conta (`contatosAtivos.test.js:155-167`) não envolve gravação.
- **Cenário de falha:** alguém simplifica para `refreshApex(this.resultadoWire)`. Se a conta mudar durante a gravação, a atualização vai para a conta errada, e a conta de origem volta do cache com o contato já inativado. Todos os testes atuais continuariam passando.
- **Correção sugerida e teste que falta:**

```js
it('atualiza a conta de origem quando a conta muda durante a gravação', async () => {
    let concluir;
    inativarContato.mockReturnValue(
        new Promise((resolve) => {
            concluir = resolve;
        })
    );
    const contatosA = gerarContatos(2);
    const { element } = await criar(resposta(contatosA));
    clicarInativar(element, contatosA[0]);
    await flush();

    element.recordId = CONTA_B;
    await flush();
    const contatosB = [{ id: '003B', nome: 'Bia', cargo: null, email: null }];
    getContatosAtivos.emit(resposta(contatosB));
    await flush();
    concluir();
    await flush();

    expect(refreshApex.mock.calls[0][0].data.contatos).toHaveLength(2);
    expect(idsNaTabela(element)).toEqual(['003B']);
});
```

- **Confiança:** CONFIRMADA quanto à falta do teste. O comportamento atual está correto pela leitura.

### 6. NIT: o indicador de gravação anuncia "Carregando contatos"
- **Falha:** o texto alternativo não corresponde à ação em andamento.
- **Evidência:** `contatosAtivos.html:58`, `alternative-text={label.carregando}` no spinner `salvando`.
- **Cenário de falha:** quem usa leitor de tela confirma a inativação e ouve que os contatos estão sendo carregados.
- **Correção sugerida:** usar a label existente `ContatosAtivos_ConfirmacaoTitulo` ("Inativar contato"). Expor `inativando: labelConfirmacaoTitulo` em `label` e usar `alternative-text={label.inativando}`. Assim não é preciso criar label nem mudar o `package.xml`.
- **Teste que falta (Jest):** no teste do indicador (linha 302), verificar o `alternativeText` do spinner `salvando`.
- **Confiança:** CONFIRMADA.

## 2. Conformidade com o contrato e o desenho

| Item do checklist do Tech Lead | Resultado | Evidência |
|---|---|---|
| Assinaturas, DTOs e `cacheable` | Conforme | `ContatosAtivosController.cls:13-14, 40-41, 125-150` |
| Leitura com bind, `WITH USER_MODE`, ordem e limite de 2.001 | Conforme | `ContatosAtivosController.cls:21-28` |
| Ordem das verificações em `inativarContato` | Conforme: permissão antes de qualquer consulta | `ContatosAtivosController.cls:42-59`; teste em `:239-265` |
| Recusa sem a custom permission, mesmo com edição do campo | Conforme | `ContatosAtivosControllerTest.cls:268-298` |
| Conteúdo dos permission sets, sem `objectPermissions` | Conforme | os dois `.permissionset-meta.xml` |
| Página e lista após inativar, inclusive com falha no `refreshApex` | Conforme | `contatosAtivos.js:177-213`; Jest em `:324-363` |
| Labels, código e `package.xml` | Conforme: 21 labels iguais em nome e texto, todas usadas e no manifest | `CustomLabels.labels-meta.xml`; `package.xml:12-35` |
| Exposição só em Account, `Large`, API 64.0 | Conforme | `contatosAtivos.js-meta.xml` |
| `.forceignore` | Conforme | `.forceignore:2` |
| Testes que dependem de OWD, idioma ou automações | OWD e idioma tratados; resta o item 4 e as automações da org | `ContatosAtivosControllerTest.cls` |

**Premissas dos devs**
- **Aceitas:**
  - Construtor de `ContatoItem`.
  - Tratamento do prefixo desconhecido.
  - Busca do perfil por acesso, com o ajuste do item 4.
  - Permission sets temporários nos testes.
  - Falta de teste para falha de DML, já prevista no desenho.
  - Lista mantida quando o refresh falha.
  - Trava até o fim do refresh.
  - Navegação só com mais de uma página.
- **Geraram achado:** log (3), contato oculto por sharing (1), cache da página do contato (2), label do indicador (6) e troca de conta sem teste (5).

## 3. Testes de SQL injection

**Entradas que chegam a consultas:** `accountId` e `contactId`, ambas do tipo `Id`. O projeto não tem SOQL dinâmico, SOSL nem callout.

| # | Cenário | Entrada | Arquivo:linha | Resultado | Evidência |
|---|---|---|---|---|---|
| 1 | Concatenação em SOQL dinâmico, na leitura | `accountId` | `ContatosAtivosController.cls:21-28` | Protegido | Consulta estática com `:accountId`; tipo `Id` e objeto conferidos na linha 15 |
| 2 | Concatenação em SOQL dinâmico, na inativação | `contactId` | `ContatosAtivosController.cls:74-80` | Protegido | Consulta estática com `:contactId`; objeto conferido na linha 70 |
| 3 | `escapeSingleQuotes` como única defesa | — | — | Não se aplica | Não é usado, e não há consulta dinâmica |
| 4 | Campo, objeto, ordenação ou `LIMIT` vindos da entrada | — | `ContatosAtivosController.cls:26-27` | Não se aplica | `ORDER BY` fixo; `LIMIT` vem de constante |
| 5 | `LIKE` com `%` ou `_` | — | — | Não se aplica | Não há `LIKE` nem busca por texto |
| 6 | SOSL com caracteres reservados | — | — | Não se aplica | Não há SOSL |
| 7 | Segunda ordem | Nome, cargo e e-mail gravados | `ContatosAtivosController.cls:144-149` | Protegido | Os valores só são devolvidos à tela, sem voltar a uma consulta |
| 8 | Chaves ou valores em `queryWithBinds` | — | — | Não se aplica | Não é usado |
| 9 | Consulta em system mode com entrada do usuário | `accountId`, `contactId` | `ContatosAtivosController.cls:4, 25, 78` | Protegido | `with sharing` e `WITH USER_MODE` nas duas consultas |
| 10 | JSON, URL ou header para sistema SQL externo | — | — | Não se aplica | Não há callout |
| 11 | Filtro montado no LWC | `contaId`, `row.id` | `contatosAtivos.js:93, 177` | Protegido | O cliente envia só ids; a paginação é local |
| 12 | Erro que revela a consulta ou o banco | Qualquer id | `ContatosAtivosController.cls:29-32, 56-59, 82-85, 113-118` | Protegido | O usuário recebe só labels; id malformado é recusado pela plataforma, com mensagem dela |
| 13 | HTML ou script no nome (complementar) | Nome gravado | `contatosAtivos.js:98-101, 170, 181` | Protegido | Sem `innerHTML`; valores passados como texto a componentes base |

**Testes que os devs precisam escrever**

O risco é baixo, pois o tipo `Id` barra os payloads antes da consulta. Por isso, a falta destes testes não virou achado.

| Classe / arquivo | Método | Payload | Assert esperado | Dono |
|---|---|---|---|---|
| `ContatosAtivosControllerTest` | `leituraNaoAceitaPayloadDeInjection` | Lista abaixo | Nenhum payload devolve resultado; se houver `AuraHandledException`, a mensagem é `ErroLeitura` | sf-dev-backend |
| `ContatosAtivosControllerTest` | `inativacaoNaoAceitaPayloadDeInjection` | Lista abaixo | Nenhum payload conclui com sucesso; o contato de controle continua ativo | sf-dev-backend |
| `ContatosAtivosControllerTest` | `nomeComPayloadFazRoundTrip` | `LastName`: `x' OR '1'='1`, `" OR ""="`, `’`, `\`, `%` | Cada nome volta igual ao gravado após `JSON.serialize` e `JSON.deserializeUntyped` | sf-dev-backend |
| `contatosAtivos.test.js` | `mostra nome com HTML como texto` | `<img src=x onerror=alert(1)>` | O nome chega sem alteração à confirmação e à tabela | sf-dev-frontend |

**Lista de payloads:** `' OR Name != '`, `x' OR '1'='1`, `\' OR \'1\'=\'1`, `%`, `_`, `abc%' LIMIT 1 --`, `'; DROP TABLE relatorio; --`, `" OR ""="`, `’`, `\`, CR/LF, texto de 300 caracteres, string vazia e só espaços. O `null` já está coberto (linhas 182 e 336).

```apex
@isTest
static void leituraNaoAceitaPayloadDeInjection() {
    System.runAs(buscarUsuario(VISUALIZADOR)) {
        for (String payload : PAYLOADS) {
            Boolean recusado = false;
            try {
                ContatosAtivosController.getContatosAtivos((Id) payload);
            } catch (StringException e) {
                recusado = true; // A plataforma não converte o texto em Id.
            } catch (AuraHandledException e) {
                recusado = e.getMessage() == System.Label.ContatosAtivos_ErroLeitura;
            }
            Assert.isTrue(recusado, 'Payload aceito: ' + payload);
        }
    }
}
```

Sem consulta dinâmica nem sistema externo, não há teste de URL ou header a escrever.

## 4. Prontidão para produção

| Métrica | Valor medido | Limite | Situação | Fonte |
|---|---|---|---|---|
| Acurácia Apex | Sem medição (0 de 14 métodos executados) | 100% | **Bloqueia** | Nenhum arquivo |
| Acurácia Jest | Sem medição (0 de 20 testes executados) | 100% | Ressalva | Nenhum arquivo |
| Cobertura Apex: `ContatosAtivosController` | Sem medição | ≥ 90% | **Bloqueia** | Nenhum arquivo |
| Cobertura Jest: `contatosAtivos` | Sem medição | ≥ 80% | Ressalva | Nenhum arquivo |
| CAs cobertos por teste executado | 0/11 | 100% | Ressalva | Nenhum arquivo |

**Testes que falharam:** nenhum registrado, pois nada foi executado.

**Trechos sem teste, por leitura:** `ContatosAtivosController.cls:56-58` (falha de DML, limitação aceita no desenho) e `:82-84` (falha na consulta do contato).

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
1. Ter o `validate` em sandbox aprovado, com `ContatosAtivosControllerTest` 100% verde e cobertura de pelo menos 90%.
2. Executar o Jest, com 100% de acerto e pelo menos 80% de linhas.
3. Confirmar que a plataforma aceita os permission sets sem `objectPermissions` (P13). Se recusar, a decisão volta ao sf-tech-lead.

## 5. Pontos positivos
- A autorização é refeita no servidor, e um teste prova que editar o campo não basta.
- As consultas são estáticas e em user mode. As mensagens não revelam se o contato existe.
- O volume tem testes nos limites de 2.000 e 2.001 contatos, com contagem de consultas.
- O LWC separa a falha de gravação da falha de atualização e corrige a página após inativar.
- A trava de duplo clique começa antes da confirmação.

## 6. Testes recomendados
- **Apex:** contato oculto por sharing (item 1) e os três métodos de injection da seção 3.
- **Jest:** aviso ao LDS (item 2), troca de conta durante a gravação (item 5), texto do indicador (item 6) e nome com HTML.
- **Roteiro manual em sandbox:**
  - Contato visível, mas não editável pelo usuário: o botão aparece, o servidor recusa e o contato continua na lista.
  - Usuário sem nenhum dos permission sets: o card mostra a mensagem de leitura.
  - Conta com 2.000 contatos: medir o tempo da primeira resposta.
  - Ordem de nomes reais, com nome e sobrenome em sequências diferentes (P14).
  - Navegação por teclado: onde fica o foco depois que a linha inativada some.

## 7. Itens fora do escopo
- **Automações e regras de Contact na org:** não verificadas. Validation rule, trigger, Flow ou regra de duplicidade que bloqueie pode derrubar a inativação ou os testes.
- **Contato criado ou alterado em outra tela:** o card pode demorar a refletir a mudança, por causa do cache da leitura. Conferir em sandbox se isso incomoda o time de vendas.
- **Contato excluído por outra pessoa:** ao tentar inativá-lo, o usuário vê a mensagem correta, mas a linha fica até a próxima atualização. Isso segue o CA6; mudar é decisão de produto.
- **Já registrados no backlog e não analisados:** Person Accounts (P15), uso em celular (P12), carga inicial e atribuição dos permission sets.
