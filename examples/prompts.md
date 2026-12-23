# Exemplos de prompts

Instalado como plugin, o comando é `/aval:sf-dev`; copiado para `~/.claude`, é `/sf-dev`.

## Nova demanda

```text
/sf-dev <descreva a demanda>

Use a squad Aval nesta demanda:
<descreva objetivo, usuários, regras, telas, objetos e restrições>

Primeiro o PM/PA deve devolver perguntas bloqueantes, premissas, backlog priorizado,
critérios de aceite, risco técnico com motivo, contrato Apex ↔ LWC, foco do QA e escopo de deploy.
Se houver risco técnico, o Tech Lead decide a arquitetura antes do desenvolvimento.
Não desenvolva antes da minha aprovação se houver pergunta bloqueante.
Não faça deploy sem autorização explícita.
```

## Melhoria em projeto existente

```text
Use a squad Aval para evoluir este projeto Salesforce.
Demanda: <melhoria desejada>
Regras que não podem quebrar: <regras atuais>
Dados existentes que precisam ser preservados: <dados>
Quero backlog com impacto, riscos, tasks por dev, critérios de aceite e plano de QA.
Sem deploy por enquanto.
```

## Correção de bug

```text
Use a squad Aval para corrigir este bug:
Sintoma: <o que acontece>
Esperado: <o que deveria acontecer>
Passos para reproduzir: <passos>
Arquivos ou tela envolvidos: <se souber>
O QA deve apontar causa provável, cenário de falha e teste que pegaria o bug.
```

## Validate autorizado

A frase precisa ser a mensagem inteira; com mais texto, a trava não abre. Vale 30 minutos, só para esse alias e nesta sessão. Para cancelar, envie `revogo autorização`.

```text
autorizo validate em <alias>
```

## Deploy autorizado

```text
autorizo deploy em <alias>
```

## Decisão de arquitetura

```text
Use o sf-tech-lead: atualizar o total do pedido com roll-up, Flow ou Apex?
São cerca de 50 mil itens por dia e já existe uma trigger no objeto.
Quero desenho recomendado, alternativa descartada, riscos e ADR curto.
```
