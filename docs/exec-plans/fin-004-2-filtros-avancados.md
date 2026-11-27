# Filtrar lançamentos financeiros por categoria e centro de custo

Este plano segue [.agents/PLANS.md](../../.agents/PLANS.md). Branch `feature/financeiro-core`, base `84411a1`.

## Purpose / Big Picture

Consumidores da API podem combinar período, base, tipo, situação, categoria e centro. A consulta lê lançamentos existentes. A FIN-003 permanece adiada.

## Progress

- [x] Inspecionar o contrato e as três consultas da FIN-004.1.
- [x] Implementar filtros na API, no caso de uso e na persistência.
- [x] Adicionar testes de delegação, validação e HTTP compartilhados com PostgreSQL.
- [x] Atualizar roadmap, dependências, SPEC, produto e gate documental.
- [x] Registrar validações e aplicar o gate documental desta entrega.

## Decision Log

A categoria usa `CategoriaDespesa` e `CategoriaReceita`. Os nomes são distintos. O caso de uso resolve o enum e o tipo financeiro e valida a combinação de centro e UUID antes de acessar a porta. O controller só converte a sintaxe. O filtro imutável leva os dados à porta existente.

As três consultas JPQL declaram os mesmos predicados vinculados em blocos completos. Isso permite que a inspeção estática de cada anotação leia SELECT, WHERE e AND juntos. A paginação e a contagem são do banco. A consulta usa transação somente leitura e ordena por data decrescente e UUID crescente. Os índices e os métodos de despesas pecuárias seguem os contratos existentes.

## Context and Orientation

`GET /api/v1/financeiro/lancamentos` aceita `categoria`, `tipoDeCusto` e `referenciaId` além dos filtros existentes. A categoria precisa pertencer ao tipo explícito ou determina o tipo quando omitido. O UUID canônico exige ANIMAL, LOTE ou PASTO. Tipos específicos sem UUID consultam todos os centros da natureza selecionada. A busca usa a referência histórica gravada, independente da origem operacional e da existência atual do centro. Entradas inválidas retornam 400. Combinações válidas sem registros retornam uma página vazia com 200.

## Plan of Work

Arquivos de implementação. `FiltroLancamentoFinanceiro.java`, `ListarLancamentosFinanceirosUseCase.java`, `FinanceiroController.java`, `LancamentoFinanceiroRepositoryImpl.java` e `SpringDataDespesaRepository.java`.

Arquivos de testes. `ListarLancamentosFinanceirosUseCaseTest.java` e `FinanceiroHttpTest.java`, também executado por herança em `FinanceiroHttpPostgresIT`.

Documentação. SPEC e tarefas de financeiro essencial, produto financeiro e planos FIN-004.1 e FIN-004.2. Os registros anteriores continuam documentando a evidência disponível em cada etapa.

## Surprises & Discoveries

Um UUID histórico pode aparecer em centros de naturezas diferentes. A suíte usa o mesmo UUID em ANIMAL, LOTE e PASTO, sem cadastrar os centros, e prova que a consulta exige o tipo correto. Usa ainda um lançamento geral com origem de compra para verificar a distinção entre origem e centro.

## Validation and Acceptance

Na raiz, executar em sequência `./scripts/check-backend.sh`, `./scripts/check-frontend.sh`, `./scripts/check-postgres.sh`, `./scripts/check-all.sh`, `git diff --check` e `node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci`. Conferir contagem e ordenação com filtros ativos, integridade de todas as linhas antes e depois das consultas, autenticação, regressões pecuárias e consistência documental.

## Outcomes & Retrospective

AC-710 reúne a cobertura temporal anterior e os novos filtros, incluindo histórico de excluídos, intervalos, paginação e resultados vazios. AC-713 permanece regressão nesta etapa. T-703 segue pendente. A próxima entrega da FIN-004 é a consulta de pendências e vencidos.

## Gate documental desta entrega

- [x] SPEC, contrato HTTP e documentação de produto descrevem os filtros disponíveis.
- [x] T-703 registra o incremento sem mudar seu estado formal.
- [x] T-704 e T-705 refletem a sequência autorizada e distinguem a homologação sem recorrências do fechamento integral.
- [x] A FIN-003 e os critérios de recorrência continuam identificados como futuros.
- [x] A revisão de consistência corrigiu as dependências vigentes e preservou evidências de entregas anteriores.
- [x] Registrar o resultado final dos harnesses e as limitações SDD.

## Evidências

Os testes acrescentam 10 casos de usecase e 20 casos HTTP herdados pela suíte PostgreSQL. Os cenários temporais anteriores também estão ligados ao AC-710. Os logs locais estão em `/tmp/fin42-{back,front,pg,all,audit}.log`.

O PostgreSQL usa o socket do Docker Desktop por `DOCKER_HOST` e `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`. Os comandos isolados retornaram 0. Backend passou com 511 testes, 30 a mais que 481. Frontend passou com 175 testes, lint e build. PostgreSQL passou com 163 testes, 20 a mais que 143. Backend e PostgreSQL registraram zero falhas, erros e testes ignorados.

O harness completo repetiu as três suítes com código 0. `git diff --check` retornou 0. A auditoria SDD retornou 1, com 216 erros e 94 avisos, iguais ao baseline. A cobertura detectada passou de 133 para 134 critérios com teste. O AC-710 passou de sem teste anotado a sem prova formal registrada. O AC-713 permanece sem prova formal. A publicação de provas de toda a feature não faz parte deste incremento, pois o verificador configurado usa o código de saída global e não separa a evidência de cada critério.

A FIN-004.2 atende ao contrato, às validações e ao gate documental. T-703 segue pendente para as próximas etapas, com evidência funcional preservada e sem declarar fechamento formal.

Após a revisão das anotações JPQL, o harness completo passou novamente com 511 testes backend, 175 frontend e 163 PostgreSQL, além de lint e build. Log local em `/tmp/fin42-jpql-all.log`.
