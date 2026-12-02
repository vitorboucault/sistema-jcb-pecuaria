# FIN-006.4 — Regressão dos módulos pecuários

Branch `feature/financeiro-core`, base `4a45392`. Esta entrega homologa AC-713, AC-714 e AC-715 sobre os contratos existentes. A FIN-003 permanece no backlog.

Este plano segue [.agents/PLANS.md](../../.agents/PLANS.md). Na raiz do repositório, `FinanceiroHttpPostgresIT` herda os cenários HTTP de `FinanceiroHttpTest` e acrescenta verificações com transações reais PostgreSQL. Os testes de usecase exercitam as regras e os testes `FinanceiroPersistenceTest` conferem as consultas de despesas.

## Progress

- [x] Revisar os critérios originais e a cobertura de usecase, HTTP e persistência.
- [x] Acrescentar regressões PostgreSQL para aquisição histórica e rollback da compra.
- [x] Concluir harness sequencial, auditoria SDD e evidências finais.

## Decision Log

Foi acrescentado um teste para a aquisição histórica com valor porque o cenário HTTP existente usava H2. A compra com falha financeira recebeu teste próprio para comprovar que a transação também reverte o animal em PostgreSQL. A constraint temporária usa um brinco exclusivo gerado pelo teste e é removida em `finally`.

## Surprises & Discoveries

Na primeira compilação do teste de rollback, a classe base não expunha o `WebApplicationContext` à subclasse. O caso de uso passou a ser injetado no construtor da classe de teste. A primeira execução da suíte completa encontrou um falso positivo no teste novo: o brinco da fixture excedia o limite da coluna `descricao`, causando SQLSTATE `22001` antes da constraint pretendida. O identificador foi reduzido, e a asserção exige `23514` e `teste_falha_compra`. Não houve mudança em código de produção.

## Matriz de rastreabilidade

| Critério e cenário | Evidência existente | Complemento desta entrega |
|---|---|---|
| AC-713 — Receitas não entram em consultas de despesas, inclusive quando compartilham centro | `FinanceiroPersistenceTest.isolaDespesas`, `FinanceiroHttpTest.excluidosForaDosIndicadores`, `FinanceiroHttpTest.integraConsultasAposMutacoesFinanceiras` | Herança dos testes HTTP pela suíte `FinanceiroHttpPostgresIT` |
| AC-713 — Pendentes e pagas seguem a referência, exclusões saem dos totais e correções atualizam indicadores | `FinanceiroHttpTest.integraConsultasAposMutacoesFinanceiras`, `FinanceiroPersistenceTest.isolaDespesas` e testes de cálculo em usecase | Execução PostgreSQL da suíte HTTP herdada |
| AC-714 — Compra com valor cria uma despesa pendente com categoria, valor, centro, UUID e origem; compra sem valor não cria despesa | `FinanceiroPersistenceTest.compraContinuaPersistindoDespesa`, `FinanceiroPersistenceTest.compraSemValor`, `RegistrarCompraAnimalUseCaseTest` | Execução dos testes existentes e do harness backend |
| AC-714 — Cadastro de aquisição histórica preserva data e valor sem lançamento financeiro | `CadastroInicialHttpTest.cadastraCompraHistoricaComDataEValorSemFinanceiro`, `RebanhoPostgresIT.criaAquisicaoComRestriçõesECascata` | `FinanceiroHttpPostgresIT.aquisicaoHistoricaNaoGeraDespesa` executa o cadastro autenticado em PostgreSQL real e compara a contagem financeira |
| AC-714 — Falha de compra preserva atomicidade | `CadastroInicialAtomicidadeHttpTest`, `RegistrarCompraAnimalUseCaseTest` | `FinanceiroHttpPostgresIT.falhaFinanceiraReverteCompra` força violação PostgreSQL `23514` ao gravar a despesa e confirma ausência do animal e do lançamento |
| AC-715 — Venda não cria receita financeira e receita manual não altera animal ou lote | `FinanceiroHttpTest.vendaPermaneceSeparada`, `RegistrarVendaAnimalUseCaseTest` | Herança do cenário HTTP pela suíte PostgreSQL |
| AC-715 — Indicadores de venda preservam seu cálculo | `GerarDashboardExecutivoUseCaseTest`, `ObterResumoRebanhoUseCaseTest` e `FinanceiroHttpTest.vendaPermaneceSeparada` | Execução dos testes existentes |
| AC-713 e AC-714 — Exclusão de animal preserva lançamento e histórico auditável | `FinanceiroHttpTest.excluirAnimalPreservaFinanceiro`, `ExcluirAnimalUseCaseTest` | Herança do cenário HTTP pela suíte PostgreSQL |

## Decisões e limites

Os testes adicionais cobrem as lacunas concretas de aquisição histórica com valor e rollback de compra em PostgreSQL real. O primeiro usa o endpoint autenticado, verifica a linha de aquisição, confirma que nenhuma transação financeira foi criada e remove a fixture. O segundo força uma falha na persistência da despesa, identifica a constraint e o SQLSTATE e confirma que nem animal nem lançamento foram gravados. A consulta histórica por centro usa a referência gravada, sem exigir que o animal permaneça ativo.

As suítes de usecase validam regras puras e portas com Mockito. Os cenários HTTP e de persistência validam os efeitos no banco. Esta homologação registra as evidências por critério, enquanto a T-705 permanece aberta para estabilidade e fechamento da sprint. O `verify` do motor SDD utiliza o resultado global de `check-all.sh` com reporter `exitcode`, de modo que uma prova formal exige a execução integral e a interpretação do escopo do critério.

## Validação

Na raiz do repositório, foram executados em ordem `./scripts/check-backend.sh`, `./scripts/check-postgres.sh`, `./scripts/check-frontend.sh`, `./scripts/check-all.sh`, `git diff --check` e `node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci`. As etapas PostgreSQL e completa usaram o socket Docker Desktop acessível fora do sandbox. O baseline era 573 testes backend, 195 frontend, 208 PostgreSQL, 215 erros e 94 avisos SDD.

| Indicador | Resultado efetivo | Comparação |
|---|---:|---:|
| Backend | 573 aprovados | igual |
| Frontend | 195 aprovados, lint e build aprovados | igual |
| PostgreSQL | 210 aprovados, zero falhas e zero ignorados | +2 |
| `check-all.sh` | código 0 | aprovado |
| `git diff --check` | código 0 | aprovado |
| Auditoria SDD | código 1, 215 erros e 94 avisos | igual |

O teste isolado de aquisição histórica passou. O teste isolado de rollback passou após corrigir a injeção no teste. A primeira suíte PostgreSQL completa identificou SQLSTATE `22001` porque o brinco da fixture excedia o tamanho aceito pela descrição. A fixture foi encurtada e a asserção passou a exigir `23514` e `teste_falha_compra`. A segunda suíte completa aprovou os 210 casos. Logs em `/tmp/fin64-approved-{back,pg,front,all}.log`.

O procedimento `verify` foi consultado. O reporter configurado é `exitcode`, que atribui aprovação a todos os critérios anotados da feature a partir do código de saída global de `check-all.sh`, sem resultado por teste. Nenhuma prova formal adicional foi gravada nesta parcela para evitar atribuição coletiva fora da matriz de AC-713 a AC-715.

## Gate documental

- [x] SPEC e tasks representam o comportamento testado e a situação formal da T-705.
- [x] Produto descreve a integração pecuária efetivamente verificada.
- [x] Contratos HTTP continuam documentados nas entregas anteriores.
- [x] Este plano registra critérios, decisões, resultados, o ajuste da fixture e a limitação SDD.
- [x] FIN-006.5 permanece identificada como próxima entrega, sem transferir defeito funcional desta parcela.

## Outcomes & Retrospective

As regressões de compras, aquisições históricas, vendas, exclusão de animais e indicadores passaram com persistência real nos cenários HTTP compartilhados e nos dois testes PostgreSQL adicionais. Nenhum defeito de produção foi identificado. A revisão do teste de rollback eliminou um falso positivo da fixture. A FIN-006.4 está funcionalmente concluída. O fechamento formal da T-705 continua reservado à FIN-006.5.


## Complemento FIN-006.5 — 02/12/2026

A [consolidação final](fin-006-5-fechamento-financeiro.md) complementa este registro histórico. A nova execução real em [fin-006-5.zip](evidencias/fin-006-5.zip) contém 110 requisições e reconciliações de meses distintos, ano, outro exercício e vencidos positivos. Os reenvios com resposta perdida comparam payload, chave, identidade, versão e histórico. O novo teste PostgreSQL AC-715 compara diretamente receita operacional de 3.000 e margem de 250/ha antes e depois da receita manual de 3.000. Resultados de estabilidade, harness e situação formal encontram-se no plano FIN-006.5; recorrências seguem adiadas e T-705 não recebe fechamento formal automático.
