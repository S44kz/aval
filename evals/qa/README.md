# Teste do QA com erros plantados

Um projeto Salesforce pequeno e fictício, com 20 erros colocados de propósito, para medir o que o `sf-qa-reviewer` encontra. **O código em `projeto/` é ruim por querer: não use em org nenhuma.**

## Resultado (23/12/2026, plugin 0.1.0, modelo Claude Opus 5.6)

| Rodada | Erros plantados encontrados | Alarmes falsos nos arquivos de controle | Relatório |
|---|---|---|---|
| 1 | 20 de 20 | 0 | [ver](resultados/2026-12-23-rodada-1.md) |
| 2 | 20 de 20 | 0 | [ver](resultados/2026-12-23-rodada-2.md) |
| 3 | 20 de 20 | 0 | [ver](resultados/2026-12-23-rodada-3.md) |

Cada rodada levou cerca de 3 minutos e custou de US$ 0,68 a US$ 0,79 em preço de API.

**Onde ele errou:** a rodada 1 classificou como "falha de desenho" dois problemas que cabiam ao dev resolver sozinho, como o Update Records dentro de loop (E05). Isso manda ao Tech Lead mais do que precisa.

**O que o teste já corrigiu:** numa primeira leva de três rodadas, também com 20 de 20, o QA tratou as duas triggers no mesmo objeto (E02) como bug local em duas delas. A regra do agente foi ajustada, e nas três rodadas acima a falha foi ao Tech Lead. Como o ajuste foi feito olhando este mesmo teste, ele não prova que casos parecidos em outro projeto também acertem.

**O que ele achou além do gabarito:** nas três rodadas, falhas reais que não foram plantadas de propósito, como `UltimoPedido__c` retroceder com um pedido retroativo e o Flow de bloqueio atingir pedidos já encerrados.

O plugin tinha outro nome quando as rodadas foram feitas; os agentes são os mesmos.

## Como ler esse número

20 de 20 **não** quer dizer que o QA encontra tudo:

- os erros são de tipos conhecidos, e quase todos estão no checklist do próprio agente;
- o projeto é pequeno, com 12 componentes; em projeto grande ou revisão de diff, espere menos;
- quem plantou os erros também contou os acertos. Os relatórios estão completos aqui para você conferir;
- não medimos o QA contra o Claude sem o agente, então o teste não mostra quanto o agente acrescenta;
- outro modelo pode dar outro resultado.

O teste serve para perceber se uma mudança no agente piorou a revisão. Como já bate no teto, o próximo passo é plantar erros mais difíceis; sugestões são bem-vindas.

## Como repetir

O QA não pode ver o gabarito, então rode numa cópia só de `projeto/`, fora do repositório:

```bash
cp -R evals/qa/projeto /tmp/qa-teste
cd /tmp/qa-teste
claude -p --plugin-dir /caminho/do/repositorio --setting-sources project --agent aval:sf-qa-reviewer \
  "Revise todo o código em force-app/ e entregue o relatório final completo. O projeto trata pedidos de venda (Pedido__c, com lookup Conta__c para Account), frete e contatos. Não há backlog nem testes executados." > relatorio.md
```

Depois compare com o [gabarito](gabarito.md), seguindo a regra de contagem dele. Rode pelo menos três vezes, porque o resultado varia.
