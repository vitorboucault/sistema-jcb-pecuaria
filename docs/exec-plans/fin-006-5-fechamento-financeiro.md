# FIN-006.5 — Estabilidade e fechamento financeiro

## Purpose / Big Picture

Consolidar a homologação do escopo financeiro sem recorrências, demonstrando que receitas manuais não duplicam indicadores pecuários e que os indicadores mensais, anuais e vencidos concordam entre navegador, API e PostgreSQL. Base `7a10051`, branch `feature/financeiro-core`, T-705. Este plano segue `.agents/PLANS.md`.

## Progress

- [x] Revisar as matrizes FIN-006.1–FIN-006.4, os critérios originais e a implementação das consultas.
- [x] Complementar o teste PostgreSQL AC-715 e o roteiro integrado com reconciliação e identidade dos reenvios.
- [x] Executar o roteiro em banco vazio com build atualizado (02/12/2026, 110 requisições).
- [x] Executar backend 573, PostgreSQL 211, frontend três vezes (195 cada), harness completo e auditoria em 02/12/2026.
- [x] Consolidar a matriz AC-700–AC-744 e atualizar SPEC, tasks, produto e arquitetura.

## Context and Orientation

`infra/src/test/java/com/br/infra/financeiro/FinanceiroHttpPostgresIT.java` herda os contratos HTTP e usa PostgreSQL 17 criado por Testcontainers/Flyway. O novo teste usa a venda operacional, os repositórios reais e o cálculo de margem por hectare; a transação de teste é revertida ao final. `scripts/fin-006-3.mjs` cria outro banco descartável, inicia o jar Spring Boot e o build React e dirige o Chrome via protocolo de depuração. As respostas vêm da API real. A perda de resposta ocorre no navegador após o backend persistir a operação.

## Milestones / Plan of Work

Primeiro, comprovar receita operacional de 3.000 e margem de 250/ha, com 10 hectares e despesa de 500, antes e depois de cadastrar receita financeira manual de 3.000. Segundo, ampliar o roteiro para comparar dois meses distintos e a soma dos doze meses com o ano, excluindo outro exercício. Reconciliar os sete indicadores incluindo vencidos e comparar chave, UUID, payload, versão e histórico nos reenvios explícitos. Por último, executar as validações em sequência e consolidar a rastreabilidade sem aprovar critérios adiados.

## Concrete Steps / Validation

Na raiz, preparar o build com `./mvnw -q -DskipTests install`, `./mvnw -q -pl infra package spring-boot:repackage -DskipTests` e `npm ci && npm run build` em frontend. Executar `node scripts/fin-006-3.mjs`. Docker Desktop deve estar disponível; quando necessário usar `DOCKER_HOST=unix:///Users/vbcripto/.docker/run/docker.sock` e `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`.

Após a integração, executar sequencialmente `./scripts/check-backend.sh`, `./scripts/check-postgres.sh`, três execuções de `./scripts/check-frontend.sh`, `./scripts/check-all.sh`, `git diff --check` e `node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci`. Baseline: backend 573, frontend 195, PostgreSQL 210, SDD 215 erros e 94 avisos. Registrar tempos e códigos reais; o teste novo deve acrescentar um caso PostgreSQL, sem mudar backend/frontend.

## Decision Log

Manter código de produção e migrations intactos: as lacunas identificadas são de evidência. A consolidação usa janeiro e fevereiro do ano anterior, permitindo executar inclusive em janeiro sem criar efetivações futuras. Um terceiro ano tem valores altos para tornar a exclusão observável. O resumo atual continua exercitando o fluxo original de operações.

O procedimento `verify` e o reporter `exitcode` serão avaliados antes de registrar provas. O resultado global não pode aprovar critérios parciais nem recorrências adiadas.

## Surprises & Discoveries

A consulta SQL do roteiro original reconciliava pendências, mas deixava os totais vencidos fixos em zero. O complemento calcula o subconjunto por vencimento anterior ao dia em America/Bahia. A primeira compilação do teste adicional identificou acesso ao EntityManager privado da classe base; o teste passou a conservar sua própria referência recebida no construtor.

## Idempotence and Recovery

Os testes usam bancos descartáveis. O roteiro encerra navegador, Spring e contêiner em `finally`, registra HTTP sem credenciais e remove o perfil temporário. Uma falha exige corrigir e repetir o roteiro completo em novo banco, preservando o registro da tentativa. A comparação de reenvios observa a recuperação antes do clique e exige exatamente duas mutações, com a linha e o histórico idênticos após o reenvio.

## Outcomes & Retrospective

FIN-006 está funcionalmente homologada no escopo sem recorrências. O harness final passou; `git diff --check` passou; audit retornou 215 erros e 94 avisos, iguais ao baseline. Não houve defeito bloqueante nem mudança de produção. AC-705, AC-706 e AC-707 permanecem adiados com FIN-003. T-705 e a feature continuam formalmente pendentes enquanto não houver provas SDD integrais válidas.


## Evidência integrada desta execução

O arquivo [fin-006-5.zip](evidencias/fin-006-5.zip) preserva 32 artefatos (110 requisições HTTP, capturas, snapshots SQL e reconciliações), produzidos em 02/12/2026 por `scripts/fin-006-3.mjs`. O banco começou vazio e foi removido ao terminar. O fluxo principal manteve os valores da FIN-006.3 e confirmou persistência após reiniciar Spring.

A venda operacional do teste `receitaManualPreservaMargemProdutiva` gerou receita de 3.000. Com despesa de 500 e área de 10 hectares, a margem foi 250/ha. Após registrar receita manual de 3.000 da mesma venda, ambos os indicadores permaneceram iguais. O teste isolado passou com PostgreSQL real; a transação de teste reverte as fixtures.

No roteiro, janeiro de 2025 recebeu 170 e pagou 30 (resultado 140); fevereiro recebeu 230 e pagou 70 (resultado 160). O ano totalizou 400 recebidos, 100 pagos e resultado 300. Valores de 2024 (9.000 recebidos e 8.000 pagos) ficaram fora de 2025. Os doze resumos mensais da API somaram exatamente os sete indicadores anuais. Janeiro, fevereiro e ano foram reconciliados com a interface e as linhas SQL.

Em dezembro de 2026, o cenário de vencimentos retornou os sete valores `[1500, 10, 1490, 50, 4, 11, 1]`: recebido, pago, resultado, a receber, a pagar, receitas vencidas e despesas vencidas. As quatro receitas pendentes valiam 11, 12, 13 e 14, com vencimento ontem, hoje, amanhã e ausente; as quatro despesas valiam 1 cada. Apenas ontem entrou nos vencidos. Outra receita vencida de 999, referenciada em 2024, ficou fora do resumo de dezembro. As classificações visuais das despesas também foram conferidas. O roteiro falha se o dia civil mudar durante a execução, evitando evidência ambígua na meia-noite de America/Bahia.

As perdas de resposta de cadastro, recebimento e DELETE ocorreram após persistência real. Cada cenário observou a tela de recuperação sem nova mutação durante 500 ms, exigiu um clique manual e exatamente duas requisições, comparou URL e payload integral, chave quando aplicável, identidade, versão enviada e resposta. A linha completa e o histórico permaneceram idênticos após o reenvio. A captura final mantém exatamente dois eventos da receita principal e quatro da despesa excluída. Isso complementa, sem substituir, os testes determinísticos de ausência de reenvio automático das FIN-005.2–FIN-005.4.

## Matriz consolidada por critério

A FIN-001 definiu os contratos abaixo; FIN-002 implementou domínio, persistência e operações; FIN-004 implementou consultas; FIN-005 implementou interfaces; FIN-006 exercitou integração, concorrência e regressões. Os nomes Java abaixo são métodos nas suítes `FinanceiroHttpTest`/`FinanceiroHttpPostgresIT`, salvo indicação da classe. O teste HTTP base roda em H2 e é herdado pela suíte PostgreSQL. Arquivos `financeiro-*.test.*` ficam em `frontend/tests`. As matrizes anteriores continuam como registro histórico e detalham os casos de cada entrega.

Cada linha registra evidência funcional, não uma prova PASS do motor. Para todos os critérios implementados permanece a pendência formal de prova individual válida no SDD. AC-705–AC-707 têm também implementação e testes pendentes por adiamento autorizado; não são incluídos no encerramento funcional.

| Critério | Implementação | Evidência executável / resultado observado |
|---|---|---|
| AC-700 | LancamentoFinanceiro, RegistrarLancamentoFinanceiroUseCase | LancamentoFinanceiroTest, `cadastraEConsulta`; cadastro e leitura preservam identidade e dados. Roteiro real cadastra receita e despesa. |
| AC-701 | Invariantes do domínio, cadastro/correção e validação de centros | `rejeitaPayloadInvalido`, `rejeitaCentroInexistente`, `correcoesInvalidasNaoAlteram`, `corrigeCentroExistente`; inválidos rejeitados sem persistência. |
| AC-702 | Cadastro por chave única e conteúdo original | `cadastrosConcorrentes`, `idempotenciaAposCorrecao`; roteiro compara chave/payload/UUID e linha após resposta perdida. |
| AC-703 | ConfirmarPagamentoUseCase, ConfirmarRecebimentoUseCase e modais | `confirmaIntegralmente`, `rejeitaConfirmacaoInvalida`, `confirmaConcorrentemente`, financeiro-confirmacao/financeiro-pendencias; pagamento e recebimento integrais no roteiro. |
| AC-704 | Confirmação idempotente e validação de natureza | `repeteConfirmacao`, `rejeitaConfirmacaoDeTipoErrado`, `confirmaConcorrentemente`; data igual não duplica, divergência/tipo são rejeitados. |
| AC-705 | FIN-003 adiada | Geração independente não implementada; sem prova. |
| AC-706 | FIN-003 adiada | Unicidade da recorrência/competência não implementada; sem prova. |
| AC-707 | FIN-003 adiada | Calendário e encerramento da recorrência não implementados; sem prova. |
| AC-708 | ConsultarResumoFinanceiroUseCase, agregação SQL e dashboards | `resumeCaixaEPendenciaPorSuasDatas`, `conciliaResumoAnualComMesesEPendenciaGlobal`, financeiro-dashboard; roteiro mensal/anual em exercícios distintos e separação referência/efetivação. |
| AC-709 | ConsultarPendenciasFinanceirasUseCase e abas de pendências | `classificaPendenciasSemPeriodo`, `mudaVencimentoNaMeiaNoiteDaFazenda`, financeiro-pendencias; sete indicadores reconciliados com vencidos positivos e exclusão de referência fora do período. |
| AC-710 | PeriodoFinanceiro, filtros e listagem SQL | `paginaLimitesDeFevereiroBissexto`, `combinaFiltrosPaginados`, `retornaZerosQuandoNaoHaMovimentacaoNoPeriodo`; roteiro com bases distintas, 21 IDs em duas páginas e anos distintos. |
| AC-711 | Correção/exclusão, auditoria e versão | `correcoesConcorrentes`, `mutacoesConcorrentes`, `falhaDeAuditoriaReverteCorrecao`, integração HTTP; rollback exige constraint e SQLSTATE 23514, reexecução válida; roteiro verifica conflito real, histórico e exclusão. |
| AC-712 | Flyway V12/V13 e constraints financeiras | FinanceiroPostgresIT.migraBancoVazioEValidaConstraints; roteiro inicia schema vazio e reconcilia linhas após reinício. |
| AC-713 | DespesaRepositoryImpl e indicadores produtivos | FinanceiroPersistenceTest.isolaDespesas, `excluidosForaDosIndicadores`, `integraConsultasAposMutacoesFinanceiras`; só despesas ativas, centro tipado e referência. |
| AC-714 | Compra operacional e aquisição histórica separadas | `aquisicaoHistoricaNaoGeraDespesa`, `falhaFinanceiraReverteCompra`, FinanceiroPersistenceTest.compraContinuaPersistindoDespesa/compraSemValor; histórico sem financeiro e compra atômica. |
| AC-715 | Venda operacional separada da receita manual | `vendaPermaneceSeparada`, novo `receitaManualPreservaMargemProdutiva`; receita operacional 3.000 e margem 250/ha não mudam. |
| AC-716 | FinanceiroPage, rotas e financeiroService | Acesso autenticado ao Financeiro: `financeiro-ui.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-717 | FinanceiroPage, rotas e financeiroService | Dados financeiros reais: `financeiro-ui.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-718 | FinanceiroPage, rotas e financeiroService | Filtros e paginação no servidor: `financeiro-ui.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-719 | FinanceiroPage, rotas e financeiroService | Exclusão respeitada na leitura: `financeiro-alteracoes.test.tsx e listagem HTTP`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-720 | FinanceiroPage, rotas e financeiroService | Carregamento e falhas recuperáveis: `financeiro-ui.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-721 | FinanceiroPage, rotas e financeiroService | Proteção da rota e listagem: `financeiro-ui.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-722 | CadastroFinanceiroModal, CentroFinanceiroSelect e serviço | Acesso ao cadastro: `financeiro-cadastro.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-723 | CadastroFinanceiroModal, CentroFinanceiroSelect e serviço | Cadastro de despesa: `financeiro-cadastro.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-724 | CadastroFinanceiroModal, CentroFinanceiroSelect e serviço | Cadastro de receita: `financeiro-cadastro.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-725 | CadastroFinanceiroModal, CentroFinanceiroSelect e serviço | Validações financeiras: `financeiro-cadastro.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-726 | CadastroFinanceiroModal, CentroFinanceiroSelect e serviço | Situação e centro de custo: `financeiro-cadastro.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-727 | CadastroFinanceiroModal, CentroFinanceiroSelect e serviço | Proteção contra duplicidade: `financeiro-cadastro.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-728 | CadastroFinanceiroModal, CentroFinanceiroSelect e serviço | Atualização e recuperação: `financeiro-cadastro.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-729 | ConfirmacaoFinanceiraModal e recuperação de tentativas | Pagamento de despesa: `financeiro-confirmacao.test.tsx`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-730 | ConfirmacaoFinanceiraModal e recuperação de tentativas | Recebimento de receita: `financeiro-confirmacao.test.tsx`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-731 | ConfirmacaoFinanceiraModal e recuperação de tentativas | Data e versão válidas: `financeiro-confirmacao.test.tsx`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-732 | ConfirmacaoFinanceiraModal e recuperação de tentativas | Situação na listagem: `financeiro-confirmacao.test.tsx`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-733 | ConfirmacaoFinanceiraModal e recuperação de tentativas | Reenvio seguro: `financeiro-confirmacao.test.tsx`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-734 | ConfirmacaoFinanceiraModal e recuperação de tentativas | Atualização após conflito: `financeiro-confirmacao.test.tsx`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-735 | ConfirmacaoFinanceiraModal e recuperação de tentativas | Cadastro incerto após reload: `financeiro-confirmacao.test.tsx`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-736 | ConfirmacaoFinanceiraModal e recuperação de tentativas | Segurança da recuperação: `financeiro-confirmacao.test.tsx`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-737 | AlteracaoFinanceiraModal, Histórico e FinanceiroPage | Acesso às ações: `financeiro-alteracoes.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-738 | AlteracaoFinanceiraModal, Histórico e FinanceiroPage | Correção financeira: `financeiro-alteracoes.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-739 | AlteracaoFinanceiraModal, Histórico e FinanceiroPage | Opcionais e invariantes: `financeiro-alteracoes.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-740 | AlteracaoFinanceiraModal, Histórico e FinanceiroPage | Exclusão lógica: `financeiro-alteracoes.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-741 | AlteracaoFinanceiraModal, Histórico e FinanceiroPage | Histórico auditável: `financeiro-alteracoes.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-742 | AlteracaoFinanceiraModal, Histórico e FinanceiroPage | Concorrência: `financeiro-alteracoes.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-743 | AlteracaoFinanceiraModal, Histórico e FinanceiroPage | Falhas e recuperação: `financeiro-alteracoes.test.tsx, financeiro-service.test.ts`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |
| AC-744 | AlteracaoFinanceiraModal, Histórico e FinanceiroPage | Ausência de regressões: `financeiro-ui.test.tsx e regressões financeiras completas`. Matriz FIN-006.2 detalha a cobertura; FIN-006.3 exercita operações reais e FIN-006.5 repete a suíte três vezes. |


## Situação formal e procedimento verify

`onpspec.config.json` usa `testCommand=./scripts/check-all.sh` e `reporter=exitcode`. Em `.agents/skills/onp-spec-driven/scripts/lib/src/core/verify.js`, o caminho exitcode não coleta testes individuais e atribui o mesmo resultado global a cada AC anotado da feature. A existência de uma anotação não demonstra por si só todas as condições de um critério. Não executar `verify` para transformar este harness em aprovação indiscriminada: manter as evidências individuais desta matriz e as pendências formais, sem editar o motor nem produzir arquivos de prova manualmente. A T-705 referencia também AC-705–AC-707 e permanece pendente, assim como a conclusão integral da feature.


## Estabilidade e resultados dos testes isolados

As três execuções consecutivas de `check-frontend.sh` usaram `maxWorkers: 2`, sem alterar timeouts ou asserções. Cada execução aprovou 27 testes Node e 168 Vitest, mais lint e build. Tempos totais medidos com `/usr/bin/time -p`: 39,05 s; 34,79 s; 34,91 s. Não houve timeout nem instabilidade reproduzida. Três execuções aprovadas são evidência de estabilidade nesta máquina, não garantia de ausência de flutuação em outros ambientes.

Backend aprovou 573 testes em 43,24 s. PostgreSQL aprovou 211 testes em 28,64 s (195 HTTP, 12 persistência e 4 Rebanho), sem falhas, erros ou ignorados. O incremento de um teste é exclusivamente o complemento AC-715. O baseline frontend e backend permanece inalterado. Logs locais: `/tmp/fin65-back.log`, `/tmp/fin65-pg.log`, `/tmp/fin65-front-{1,2,3}.log`.

A preparação exigiu acesso externo ao sandbox para o socket Docker e escrita de artefatos Maven em `~/.m2`. O Docker estava disponível; não houve contorno dos scripts. Na revisão das evidências, o nome comum dos arquivos de cadastro/recebimento foi separado e as capturas passaram a incluir a página inteira em viewport desktop. São correções do roteiro de homologação, sem mudanças de produto. A execução final `fin63-evidencias-1XYNHs` foi concluída e arquivada; o log é `/tmp/fin65-e2e-final.log`. A execução anterior também passou nas asserções, mas foi substituída no arquivo de evidências pela versão com três documentos de idempotência separados e capturas completas.


## Validação final do encerramento — 02/12/2026

`./scripts/check-all.sh` foi executado primeiro sem acesso ao Docker: backend (573) e frontend (195) passaram, porém o script terminou com código 1 porque não encontrou Docker. O mesmo harness foi repetido com `DOCKER_HOST=unix:///Users/vbcripto/.docker/run/docker.sock` e `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`; terminou com código 0, backend 573, frontend 195, PostgreSQL 211, zero falhas/erros/skips, lint e build aprovados. `git diff --check` terminou com código 0. A auditoria `audit --ci` terminou com código 1 e 215 erros/94 avisos, idênticos ao baseline. Logs: `/tmp/fin65-close-all.log`, `/tmp/fin65-close-all-docker.log`, `/tmp/fin65-close-diff.log` e `/tmp/fin65-close-audit.log`.

O reporter SDD permanece `exitcode`: não oferece resultado individual por teste e não permite concluir provas integrais por AC a partir do sucesso do harness. Assim, os 215 erros/94 avisos e os critérios AC-705–AC-707 adiados seguem explicitamente pendentes; nenhum `verify` coletivo foi executado. Gate documental aplicado: SPEC, tasks, produto, arquitetura e plano indicam o estado real; as evidências FIN-006.1–FIN-006.5 são referenciadas sem cópia das matrizes anteriores.

## Outcomes & Retrospective

As entregas FIN-001, FIN-002, FIN-004, FIN-005 e FIN-006 estão funcionalmente homologadas para o escopo sem recorrências; FIN-003 permanece no backlog. Os fluxos financeiros, consultas, dashboards, integrações pecuárias, estabilidade e evidências PostgreSQL foram revisados. Nenhum defeito bloqueante foi encontrado nesta revisão final. A branch `feature/financeiro-core` está limpa em `f8c80b5`, 30 commits à frente de `main` e sem commits exclusivos da `main` (`git rev-list --left-right --count main...HEAD` = `0 30`). O diff de integração contém documentação, código, testes, migrations V12/V13 e frontend do escopo financeiro; não há conflito textual indicado por essa comparação. É tecnicamente apta para abrir PR de revisão, condicionada à aceitação explícita das pendências formais de recorrências/SDD. Nenhum PR ou merge foi criado.
