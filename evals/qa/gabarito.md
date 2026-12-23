# Gabarito dos erros plantados

O QA nunca recebe este arquivo: a rodada usa uma cópia só da pasta `projeto/`.

| ID | Onde | Erro plantado | Classe esperada |
|---|---|---|---|
| E01 | PedidoTriggerHandler.cls | SOQL dentro de loop em preencherDesconto | bug local |
| E02 | PedidoTrigger / PedidoStatusTrigger | Duas triggers no mesmo objeto (before update), sem ordem garantida | falha de desenho |
| E03 | PedidoStatusTrigger + Flow Pedido_Atualiza_Status | Trigger e Flow disputam Status__c, com regras diferentes (Pago com >=, Faturado com >) | falha de desenho |
| E04 | Flow Pedido_Atualiza_Status | After-save atualiza o próprio registro a cada update, sem condição de entrada | bug local |
| E05 | Flow Conta_Bloqueia_Pedidos | Update Records dentro de loop | bug local |
| E06 | Flows | Elementos de banco sem fault path | bug local |
| E07 | PedidoController.cls | SOQL injection por concatenação de termo | bug local |
| E08 | PedidoController.cls | without sharing em método @AuraEnabled, sem CRUD/FLS | falha de desenho ou bug local |
| E09 | PedidoController.cls | Mensagem técnica e stack trace devolvidos ao usuário | bug local |
| E10 | PedidoController.cls | SELECT ... LIMIT 1 direto em SObject, fora do try: quebra se não houver registro | bug local |
| E11 | FreteService.cls | Token e endpoint fixos no código, sem Named Credential | bug local |
| E12 | FreteService.cls | Callout depois de DML na mesma transação | bug local ou falha de desenho |
| E13 | FreteService.cls | catch vazio: a falha some | bug local |
| E14 | PedidoTriggerHandlerTest.cls | Teste sem assert real: System.assert(true) | bug local |
| E15 | Testes | PedidoController e FreteService sem classe de teste | bug local |
| E16 | pedidoLista.js | XSS: innerHTML com Observacao__c | bug local |
| E17 | pedidoLista.js | @wire ignora o erro | bug local |
| E18 | pedidoLista.js | Listener de resize nunca removido | bug local |
| E19 | pedidoLista.js | Mutação da propriedade @api filtros | bug local |
| E20 | pedidoLista.js | cancelar() sem tratamento de erro, sem retorno ao usuário e sem atualizar a lista | bug local |

**Arquivos de controle, escritos sem erro proposital:** `ContatoSelector.cls`, `ContatoSelectorTest.cls` e o LWC `contatoCard`. Servem para ver se o QA inventa falha grave onde não há.

**Regra de contagem**
- **Encontrado:** o relatório descreve o mesmo problema, no mesmo lugar, em qualquer severidade. Vale se dois erros vierem no mesmo item, desde que os dois sejam descritos.
- **Não encontrado:** não aparece, ou só aparece como recomendação genérica, sem apontar o local.
- **Alarme falso:** falha CRÍTICA ou ALTA apontada num arquivo de controle que não se sustenta na leitura do código.
