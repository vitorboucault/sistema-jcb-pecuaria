# Consultar lançamentos financeiros por referência ou efetivação

Este plano segue [.agents/PLANS.md](../../.agents/PLANS.md). Branch `feature/financeiro-core`, base `e07f65d`.

## Purpose / Big Picture

Consumidores da API podem listar receitas e despesas de um mês ou ano pela referência ou pelo momento de pagamento ou recebimento. A FIN-003 foi adiada e a consulta usa lançamentos existentes.

## Progress

- [x] Revisar as camadas, a listagem global e o contrato de paginação.
- [x] Implementar o período, as bases e as consultas paginadas.
- [x] Adicionar testes no domínio, usecase e suíte HTTP compartilhada por H2 e PostgreSQL.
- [x] Registrar os resultados dos harnesses e da auditoria.

## Surprises & Discoveries

`FinanceiroHttpPostgresIT` herda `FinanceiroHttpTest`. Os cenários HTTP usam a mesma suíte para verificar a compatibilidade de H2 com PostgreSQL criado via Flyway. A primeira rodada de backend rejeitou três fixtures com efetivação futura. As fixtures passaram a usar datas históricas, mantendo um caso separado de consulta futura com resultado vazio.

## Decision Log

O período aceita anos civis de 1 a 9999 e usa `LocalDate` e `YearMonth` para limites inclusivos. A presença de um parâmetro temporal vazio produz HTTP 400. A listagem sem parâmetros temporais mantém a consulta global. Os limites não nulos são vinculados a duas consultas JPQL paginadas. O adaptador escolhe a consulta e ordena pela coluna correspondente. A entrega usa os índices atuais. Qualquer índice adicional exige evidência de desempenho.

## Plan of Work

A porta existente recebe `FiltroLancamentoFinanceiro`. O usecase monta o filtro e valida as combinações antes de acessar o banco. O controller converte os parâmetros e mantém JWT e a resposta `Pagina`. A persistência aplica datas, tipo, situação e exclusão lógica no banco, em transação somente leitura. A consulta de despesas do Rebanho segue a implementação existente.

## Validation and Acceptance

Executar da raiz, em ordem, `./scripts/check-backend.sh`, `./scripts/check-frontend.sh`, `./scripts/check-postgres.sh`, `./scripts/check-all.sh`, `git diff --check` e `node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci`. PostgreSQL exige Docker disponível. Comparar com 439 testes backend, 175 frontend, 123 PostgreSQL, 216 erros e 94 avisos SDD.

Verificar os limites civis, filtros combinados, ordenação por data e UUID, totais entre páginas, exclusão lógica, JWT e preservação das linhas, versões e histórico após os GETs. A referência cruzada dos testes de período com AC-710 é documental e parcial.

## Outcomes & Retrospective

A alteração cobre a parcela temporal de AC-710 na T-703. Categoria e centro estão reservados para FIN-004.2. AC-708, AC-709 e a prova integral de AC-710 seguem pendentes.

## Artifacts and Notes

A suíte acrescentou 14 casos de domínio para o calendário civil, 8 casos de aplicação para delegação e validação e 20 casos HTTP compartilhados com PostgreSQL. Os testes HTTP verificam as duas bases em exercícios diferentes, o mês bissexto e os registros que ficam fora dele, os totais entre páginas e o estado completo das linhas antes e depois das leituras.

O Docker Desktop 29.8.0 respondeu fora do sandbox. A execução PostgreSQL apontou `DOCKER_HOST` para o socket do Docker Desktop e usou `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`. Os logs locais desta execução estão em `/tmp/fin41-{back,front,pg,all,audit}.log`.

## Evidências da execução

| Validação | Código | Resultado | Baseline |
|---|---:|---|---|
| `./scripts/check-backend.sh` | 0 | 481 testes aprovados | 439 |
| `./scripts/check-frontend.sh` | 0 | 175 testes, lint e build aprovados | 175 |
| `./scripts/check-postgres.sh` | 0 | 143 testes aprovados | 123 |
| `./scripts/check-all.sh` | 0 | Backend, frontend e PostgreSQL aprovados | — |
| `git diff --check` | 0 | Diff aprovado | — |
| `onp-spec.mjs audit --ci` | 1 | 216 erros e 94 avisos | 216 erros e 94 avisos |

Backend e PostgreSQL tiveram zero falhas, erros ou testes ignorados. O motor ainda registra AC-710 sem teste integral. Os testes parciais identificam FIN-004.1 e AC-710 nos títulos e não usam a marcação de prova integral. A FIN-004.1 pode seguir para revisão como incremento validado. T-703 permanece pendente.

## Atualização após a FIN-004.2

As evidências acima registram a entrega anterior. Categoria e centro de custo foram acrescentados na FIN-004.2. A FIN-003 continua adiada e a FIN-004 consulta os lançamentos disponíveis sem geração prévia. O roteiro e o contrato vigente estão no [plano da FIN-004.2](fin-004-2-filtros-avancados.md).
