# Validar e encerrar funcionalmente a FIN-004

Este plano segue [.agents/PLANS.md](../../.agents/PLANS.md). Branch `feature/financeiro-core`, base `17a018d`.

## Purpose / Big Picture

Validar que o frontend pode combinar listagem, pendências e resumo e obter números consistentes depois das operações financeiras disponíveis. A FIN-003 permanece no backlog.

## Progress

- [x] Revisar os contratos, os planos anteriores e os critérios de aceite originais.
- [x] Adicionar os cenários integrados à suíte HTTP compartilhada por H2 e PostgreSQL.
- [x] Atualizar SPEC, tarefas e documentação de produto.
- [x] Registrar resultados efetivos e determinar o estado funcional e formal.

## Context and Orientation

A FIN-004.1 entrega listagem mensal e anual por referência ou efetivação. A FIN-004.2 acrescenta categoria, tipo de centro e UUID da referência. A FIN-004.3 entrega pendências e vencidas globais ou por referência. A FIN-004.4 entrega o resumo de caixa, pendências e vencidas do período. A FIN-004.5 valida os contratos juntos para a integração da FIN-005.5, usando as rotas JWT `GET /api/v1/financeiro/lancamentos`, `GET /api/v1/financeiro/pendencias` e `GET /api/v1/financeiro/resumo`.

## Decision Log

Usar apenas as rotas HTTP de produção para criar e alterar os lançamentos do cenário. Fixar 31/01/2027 em America/Bahia no relógio injetado das consultas e no relógio da mesma zona consultado diretamente pelo domínio. O controle de tempo do domínio é local ao teste síncrono e é removido ao final.

No cenário principal, percorrer todas as páginas com tamanho 1, comparar os identificadores e reconciliar os sete totais com as somas das listagens elegíveis. Conferir o incremento de versão e o histórico a cada mutação. Comparar todas as linhas antes e depois das leituras. Separar em outro teste as pendências antigas e a soma dos 12 meses sob o mesmo relógio e estado dos registros.

## Surprises & Discoveries

O relógio injetado para resumo e pendências não governa a validação de efetivação no domínio. O cenário controlado usa uma substituição local de Clock.system para America/Bahia, com as demais chamadas delegadas à implementação real. O Mockito padrão do projeto usa subclassificação e a JVM local recusou a anexação dinâmica do agente. O Surefire de infra carrega o agente do Mockito já resolvido no classpath de testes. Os dois cenários selecionam o modo inline apenas para o relógio estático.

## Plan of Work

Configurar o agente do Mockito apenas no Surefire de infra. Acrescentar dois casos em `FinanceiroHttpTest`, herdados por `FinanceiroHttpPostgresIT`. Usar os contratos de cadastro, pagamento, recebimento, correção, exclusão, detalhe e histórico. Comparar também as despesas legadas do Rebanho por referência. As regressões existentes preservam os demais fluxos de compras, manejo e frontend.

## Validation and Acceptance

Executar `./scripts/check-backend.sh`, `./scripts/check-frontend.sh`, `./scripts/check-postgres.sh`, `./scripts/check-all.sh`, `git diff --check` e `node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci`, nessa ordem. Comparar com 571 testes backend, 175 frontend, 204 PostgreSQL, 216 erros SDD e 94 avisos.

## Outcomes & Retrospective

AC-708, AC-709 e AC-710 recebem evidência integrada adicional. AC-712 é o critério de inicialização em banco vazio e permanece ligado a `FinanceiroPostgresIT`, que valida as migrations e rejeita registros incompletos. AC-713 é o critério de isolamento das despesas. Sua evidência inclui as regressões existentes e a comparação dos somatórios pecuários no novo cenário. O encerramento funcional da FIN-004 e o fechamento formal da T-703 são decisões separadas.

## Gate documental desta entrega

- [x] SPEC e produto identificam os contratos disponíveis e o escopo de integração.
- [x] T-703 registra o incremento e a FIN-003 permanece no backlog.
- [x] Plano descreve as decisões, os cenários e a rastreabilidade.
- [x] Registrar resultados, limitações SDD e veredito após os harnesses.

## Cenários e critérios verificados

O cenário de janeiro de 2027 compara os registros retornados pelos três endpoints e confere os valores abaixo após cada operação. Todos os valores estão em reais.

| Estado | Recebidas | Pagas | Resultado | Receitas pendentes | Despesas pendentes | Receitas vencidas | Despesas vencidas |
|---|---:|---:|---:|---:|---:|---:|---:|
| Cadastro dos cinco lançamentos | 1.000 | 400 | 600 | 300 | 300 | 300 | 200 |
| Pagamento de Despesa B | 1.000 | 600 | 400 | 300 | 100 | 300 | 0 |
| Recebimento de Receita B | 1.300 | 600 | 700 | 0 | 100 | 0 | 0 |
| Correção de Despesa A para 450 | 1.300 | 650 | 650 | 0 | 100 | 0 | 0 |
| Exclusão de Despesa C | 1.300 | 650 | 650 | 0 | 0 | 0 | 0 |

| Critério | Evidência funcional |
|---|---|
| AC-708 | Caixa por efetivação, recálculo após mutação e consolidação anual equivalente aos 12 meses. |
| AC-709 | Vencidos como subconjunto das pendências. Pendência antiga na consulta global e fora do resumo de 2027. Limites de vencimento cobertos pela FIN-004.3. |
| AC-710 | Referência e efetivação em períodos distintos, filtros combinados, paginação sem duplicatas e histórico do excluído. Limites e validação de período cobertos pelas FIN-004.1 e FIN-004.2. |
| AC-712 | `FinanceiroPostgresIT` valida o banco vazio criado por Flyway e as restrições de novos registros. |
| AC-713 | Somatórios legados usam apenas despesas ativas por referência. Regressões existentes cobrem centros, compras e indicadores de Rebanho. |

## Evidências

Os dois cenários passaram em H2 e PostgreSQL. Os comandos isolados retornaram 0. Backend passou com 573 testes (+2), frontend com 175 testes, lint e build, e PostgreSQL com 206 testes (+2). Backend e PostgreSQL passaram sem falhas, erros ou testes ignorados. A etapa de PostgreSQL usou o socket do Docker Desktop por `DOCKER_HOST` e `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`.

Os ajustes foram restritos aos testes, à configuração do agente de testes e à documentação. A rodada focada confirmou que a carga do agente no início da JVM resolve a limitação local de anexação dinâmica. Os logs estão em `/tmp/fin45-{focus,back,front,pg,all,audit}.log`.

O harness completo repetiu H2, frontend e PostgreSQL com código 0. `git diff --check` retornou 0. A auditoria SDD retornou 1 com 216 erros e 94 avisos, iguais ao baseline. O motor detectou os testes de AC-708, AC-709, AC-710, AC-712 e AC-713 e ainda registra os cinco como sem prova formal. A cobertura funcional é registrada nesta matriz e nos logs. O verificador por código de saída global não isola prova por critério. A T-703 mantém seu estado formal pendente.

As entregas FIN-004.1 a FIN-004.5 estão implementadas e aprovadas em conjunto. A FIN-004 está funcionalmente encerrada e os contratos estão disponíveis para FIN-005.5. O gate documental foi atendido.
