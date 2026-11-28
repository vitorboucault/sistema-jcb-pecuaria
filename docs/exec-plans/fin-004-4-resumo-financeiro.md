# Consultar o resumo financeiro mensal e anual

Este plano segue [.agents/PLANS.md](../../.agents/PLANS.md). Branch `feature/financeiro-core`, base `79c3531`.

## Purpose / Big Picture

Consumidores autenticados consultam receitas recebidas, despesas pagas, resultado de caixa e valores em aberto de um mês ou ano. O resumo usa os lançamentos que já existem e distingue caixa de pendências.

## Progress

- [x] Revisar o período, a consulta de pendências e os indicadores pecuários.
- [x] Implementar modelo imutável, porta, usecase, agregação e endpoint.
- [x] Adicionar testes de usecase e HTTP compartilhados com PostgreSQL.
- [x] Registrar os resultados e concluir o gate documental.

## Context and Orientation

`GET /api/v1/financeiro/resumo` exige JWT. Recebe `ano` obrigatório de 1 a 9999 e `mes` opcional de 1 a 12. O ano inteiro é consultado quando o mês está ausente. Responde com datas civis inclusivas e sete indicadores monetários. Retorna 400 para entradas inválidas e 200 com zeros quando nenhum lançamento participa do período.

## Decision Log

A consulta JPQL usa uma única instrução com seis somas condicionais sobre lançamentos ativos. O conjunto filtrado inclui efetivados por data de efetivação e pendentes por data de referência. A consulta de resumo é somente leitura. Ela conserva a soma de despesas por referência usada no Rebanho.

O usecase reutiliza `PeriodoFinanceiro` e o relógio injetado da FIN-004.3. Calcula a data civil em America/Bahia e o resultado pela diferença entre receitas recebidas e despesas pagas em BigDecimal. Pendências e vencidas usam a situação atual. O vencimento precisa ser estritamente anterior a hoje para compor o total vencido.

## Plan of Work

O modelo `ResumoFinanceiro` contém período, resultado e indicadores. A porta de lançamentos recebe período e data civil e devolve os indicadores, que o adaptador mapeia da projeção agregada. Controller e DTO de resumo expõem os campos do contrato. Adicionar testes de usecase e cenários ao FinanceiroHttpTest, herdado pela suíte PostgreSQL.

## Surprises & Discoveries

A comparação de precisão usa BigDecimal, inclusive para somas de centavos. A suíte compara também o valor do indicador legado do Rebanho antes e depois do resumo, com despesa efetivada cuja referência está em outro mês.

## Validation and Acceptance

Executar da raiz, em ordem, `./scripts/check-backend.sh`, `./scripts/check-frontend.sh`, `./scripts/check-postgres.sh`, `./scripts/check-all.sh`, `git diff --check` e `node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci`. Comparar com 544 testes backend, 175 frontend, 187 PostgreSQL, 216 erros SDD e 94 avisos.

Conferir o cenário de janeiro de 2027, os extremos inclusivos do mês e do ano, fevereiro bissexto, valores positivos, negativos e zero, a mudança do dia em Bahia, autenticação, exclusão lógica e registros antes e depois das leituras.

## Outcomes & Retrospective

A FIN-004.4 cobre o resumo mensal e anual. O fechamento da T-703 fica para as próximas etapas e para as provas formais. O próximo incremento é FIN-004.5, validação integrada.

## Gate documental desta entrega

- [x] SPEC e produto refletem o contrato HTTP, os indicadores e as limitações.
- [x] T-703 registra dependências, escopo incremental e próximas etapas.
- [x] Plano registra decisões e o método de validação.
- [x] Registrar evidências, limitações SDD e revisão final de consistência.

## Evidências

Foram acrescentados 10 casos de usecase e 17 casos HTTP. Os testes HTTP executam o mesmo contrato em H2 e PostgreSQL. Em janeiro de 2027, o cenário de aceite retorna R$ 300 recebidos, R$ 100 pagos, R$ 200 de resultado e R$ 50 pendentes em despesas.

Os comandos isolados retornaram código 0. Backend passou com 571 testes (+27), frontend com 175 testes, lint e build, e PostgreSQL com 204 testes (+17). Backend e PostgreSQL passaram sem falhas, erros ou testes ignorados. Para o PostgreSQL, a execução apontou `DOCKER_HOST` para o socket do Docker Desktop e usou `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`. Logs locais em `/tmp/fin44-{back,front,pg,all,audit}.log`.

O harness completo repetiu as três suítes com código 0. `git diff --check` retornou 0. A auditoria SDD retornou 1 com 216 erros e 94 avisos, iguais ao baseline. Passou de 135 para 136 critérios com teste detectado. O motor encontrou os testes de AC-708 e ainda aponta ausência de prova formal. Os testes também exercitam regras de AC-709 e AC-710 sem declarar novas provas formais. A configuração de verificação por código de saída global não distingue evidência por critério.

A FIN-004.4 atende ao contrato, aos testes e ao gate documental. A T-703 continua pendente para FIN-004.5 e para as provas formais.
