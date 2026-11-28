# Consultar contas pendentes e vencidas

Este plano segue [.agents/PLANS.md](../../.agents/PLANS.md). Branch `feature/financeiro-core`, base `4deb30f`.

## Purpose / Big Picture

Consumidores autenticados podem encontrar contas a pagar e a receber em aberto, inclusive de exercícios anteriores, e separar as vencidas das demais pelo dia civil da fazenda.

## Progress

- [x] Revisar o contrato e a implementação da FIN-004.1 e FIN-004.2.
- [x] Implementar endpoint, validação compartilhada, relógio e paginação no banco.
- [x] Adicionar testes de usecase e HTTP compartilhados com PostgreSQL.
- [x] Registrar validações e concluir o gate documental.

## Context and Orientation

`GET /api/v1/financeiro/pendencias` usa JWT e retorna `Pagina<LancamentoFinanceiroResponse>`. Aceita `ano`, `mes`, `tipo`, `vencidas`, `categoria`, `tipoDeCusto`, `referenciaId`, `pagina` e `tamanho`. Os padrões de paginação são 0 e 20, com tamanho máximo de 100. Mês exige ano. O período usa referência e inclui os extremos. A ausência de período inclui todos os exercícios. Os filtros de categoria e centro têm as regras da FIN-004.2, inclusive referência histórica.

## Decision Log

O controller converte a sintaxe e o usecase reutiliza as validações da listagem. Situação é fixa em PENDENTE. A infraestrutura injeta um relógio, e o usecase converte o instante para a data civil em America/Bahia. Vencimento anterior a hoje é atraso. Vencimento igual a hoje, posterior a hoje ou nulo entra em `vencidas=false`. A ausência de `vencidas` inclui todas as pendências.

A porta existente recebe os critérios, o seletor de vencimento e a data civil. Duas consultas JPQL completas aplicam filtros no banco, com ou sem intervalo de referência, sempre excluindo lançamentos apagados. A ordem é vencimento crescente, nulos ao final e UUID crescente. A consulta usa transação somente leitura.

## Plan of Work

O controller e o usecase de pendências reutilizam conversões e validações extraídas da listagem. A porta de lançamentos, o adaptador e o repositório Spring Data recebem a nova consulta. A configuração do relógio fica na infraestrutura. O frontend e o esquema seguem o contrato anterior.

## Surprises & Discoveries

A meia-noite de Bahia corresponde a 03:00 UTC nos instantes usados em teste. Os cenários são executados com um relógio fixo. A suíte PostgreSQL herda os testes HTTP de H2.

## Validation and Acceptance

Executar da raiz, em ordem, `./scripts/check-backend.sh`, `./scripts/check-frontend.sh`, `./scripts/check-postgres.sh`, `./scripts/check-all.sh`, `git diff --check` e `node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci`. Comparar com 511 testes backend, 175 frontend, 163 PostgreSQL, 216 erros SDD e 94 avisos.

Conferir contas de ambos os tipos, as três opções de atraso, mês e ano por referência, exclusões, virada do dia, paginação e snapshots de registros, versões e histórico. Vincular a cobertura do critério AC-709 aos testes executados.

## Outcomes & Retrospective

A FIN-004.3 cobre as contas em aberto e sua classificação por atraso. O resumo pertence à FIN-004.4. A FIN-003 permanece no backlog. A conclusão incremental e as evidências formais do SDD são registradas separadamente.

## Gate documental desta entrega

- [x] SPEC, produto e contrato HTTP descrevem os filtros, a data e a ordenação.
- [x] T-703 registra a entrega incremental, a dependência e as próximas etapas.
- [x] Plano registra as decisões e o escopo futuro.
- [x] Registrar os resultados efetivos, as limitações SDD e a revisão final de consistência.

## Evidências

Foram acrescentados 9 casos de usecase e 24 casos HTTP. Os testes HTTP usam o mesmo contrato em H2 e PostgreSQL. A verificação da virada do dia repete a consulta para a mesma conta às 02:59:59 UTC e às 03:00:00 UTC.

Os comandos isolados retornaram código 0. Backend passou com 544 testes (+33), frontend com 175 testes, lint e build, e PostgreSQL com 187 testes (+24). Backend e PostgreSQL passaram sem falhas, erros ou testes ignorados. A validação PostgreSQL usou o socket do Docker Desktop por `DOCKER_HOST` e `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`. Os logs locais estão em `/tmp/fin43-{back,front,pg,all,audit}.log`.

O harness completo repetiu as três suítes com código 0. `git diff --check` retornou 0. A auditoria SDD retornou 1 com 216 erros e 94 avisos, iguais ao baseline. O motor detectou os testes de AC-709 e aponta a ausência de prova formal. A cobertura detectada passou de 134 para 135 critérios com teste. O verificador por código de saída global não separa provas por critério e a publicação ampla de provas fica fora desta entrega.

A FIN-004.3 atende ao contrato, aos testes e ao gate documental. T-703 permanece pendente para as próximas etapas. A próxima entrega é FIN-004.4, resumo financeiro mensal e anual.
