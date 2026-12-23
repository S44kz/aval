# Demanda completa: contatos ativos na página da Conta

Uma execução real da squad num projeto vazio, sem edição nos arquivos gerados, a não ser a troca do caminho da máquina por caminho relativo em uma linha de cada parecer do QA. O plugin tinha outro nome na época, então o comando do pedido abaixo foi atualizado. Rodou em 23/12/2026 com o modelo Claude Opus 5.6.

**Nada aqui foi compilado nem testado.** Não havia org, e as dependências do Jest não estavam instaladas. Leia como exemplo de processo, não como código pronto para subir.

## O caminho

| Passo | Quem | O que saiu |
|---|---|---|
| 1. Pedido | Você | [Texto abaixo](#o-pedido) |
| 2. Requisitos e tasks | `sf-pm-pa` | [Backlog](docs/backlog/contatos-ativos-conta.md): 8 requisitos, 11 critérios de aceite e 16 premissas |
| 3. Arquitetura | `sf-tech-lead` | [Desenho](docs/backlog/evidencias/contatos-ativos-conta/desenho-tech-lead.md). Entrou porque a demanda cria campo em Contact, restringe permissão e tem volume |
| 4. Desenvolvimento | `sf-dev-backend` e `sf-dev-frontend` | [Código](force-app/main/default/) |
| 5. QA, rodada 1 | `sf-qa-reviewer` | [Parecer](docs/backlog/evidencias/contatos-ativos-conta/qa-rodada-1.md): 1 falha MÉDIA, 4 BAIXA e 1 NIT |
| 6. Correção | Os dois devs | 5 falhas corrigidas |
| 7. QA, rodada 2 | `sf-qa-reviewer` | [Parecer](docs/backlog/evidencias/contatos-ativos-conta/qa-rodada-2.md): aprovado com ressalvas, 2 NIT abertos |
| 8. Fechamento | `sf-pm-pa` | Backlog atualizado com o que falta |

O veredito de produção ficou **Não apto: sem evidência de execução**. É o comportamento esperado: sem teste rodado, a squad não diz que está pronto.

## Uma falha, do parecer à correção

O QA viu que inativar pelo card não avisava o restante da tela: ao abrir o contato em seguida, `Ativo` ainda aparecia marcado.

Antes:

```js
async atualizarDoServidor(resultado) {
    try {
        await refreshApex(resultado);
    } catch {
        // O contato já foi inativado e saiu da lista local; não é falha da inativação.
    }
}
```

Depois:

```js
async atualizarDoServidor(resultado, contactId) {
    // allSettled: a falha de uma atualização não impede a outra nem vira erro da inativação.
    await Promise.allSettled([
        (async () => refreshApex(resultado))(),
        (async () => notifyRecordUpdateAvailable([{ recordId: contactId }]))()
    ]);
}
```

## O pedido

O último parágrafo existe só porque a execução foi sem ninguém para responder. No uso normal, a squad pergunta e espera sua aprovação do plano.

````
/aval:sf-dev Na página da Conta, o time de vendas precisa ver quais contatos estão ativos e conseguir inativar um contato ali mesmo.

Regras:
- Hoje não existe marcação de contato ativo. Criar o campo Ativo__c (checkbox) em Contact, marcado por padrão para contatos novos.
- O card mostra só os contatos ativos da conta, em ordem de nome, com nome, cargo e e-mail.
- Cada contato tem um botão Inativar, com confirmação. Depois de inativar, o contato sai da lista.
- Só quem tem o permission set novo Gerenciar_Contatos_Ativos pode inativar. Os outros usuários veem a lista sem o botão.
- Uma conta pode ter até 2.000 contatos.
- Contatos que já existem ficam ativos: a carga inicial será feita pelo administrador, fora desta demanda.

Nesta execução ninguém vai responder perguntas: se algo não bloquear, registre como premissa. O plano está aprovado de antemão. Corrija também os achados MÉDIA e BAIXA do QA, até o limite de rodadas. Não há org disponível e não autorizo validate nem deploy. As dependências do Jest não estão instaladas; não instale. Use a data 23/12/2026 no backlog. Conclua o fluxo inteiro, incluindo a atualização final do backlog pelo PM/PA, e grave o relatório completo do QA de cada rodada em docs/backlog/evidencias/<demanda>/qa-rodada-<n>.md.
````

## Custo

Cerca de US$ 8,60 em preço de API e 16 minutos. Demanda pequena costuma dispensar o Tech Lead e sair mais barata.
