# FIN-006.1 — Homologação do backend financeiro

Base `5eeea4d`. A homologação usa os contratos HTTP autenticados e o PostgreSQL descartável criado por Flyway. FinanceiroHttpPostgresIT herda os cenários de FinanceiroHttpTest e acrescenta transações independentes para concorrência. Os testes de domínio e casos de uso rodam no harness backend.

| Critério | Evidência executável | Parcela verificada |
|---|---|---|
| AC-700 | cadastraEConsulta | Identidade, descrição, valor, situação e leitura após cadastro |
| AC-701 | rejeitaPayloadInvalido, rejeitaCentroInexistente, correcoesInvalidasNaoAlteram, corrigeCentroExistente | Invariantes monetárias, categorias e centros em cadastro e alteração |
| AC-702 | cadastrosConcorrentes, idempotenciaAposCorrecao | Chave única, repetição e conflito de conteúdo |
| AC-703 | confirmaIntegralmente, rejeitaConfirmacaoInvalida, confirmaConcorrentemente | Pagamento e recebimento integral com data válida. Rótulos da interface pertencem à FIN-006.2 |
| AC-704 | repeteConfirmacao, rejeitaConfirmacaoDeTipoErrado, confirmaConcorrentemente | Data idêntica, data divergente e natureza incompatível |
| AC-708 | resumeCaixaEPendenciaPorSuasDatas, conciliaResumoAnualComMesesEPendenciaGlobal | Caixa pela efetivação, mês e ano |
| AC-709 | classificaPendenciasSemPeriodo, mudaVencimentoNaMeiaNoiteDaFazenda | Exercícios anteriores e vencimento no calendário America/Bahia |
| AC-710 | paginaLimitesDeFevereiroBissexto, combinaFiltrosPaginados, retornaZerosQuandoNaoHaMovimentacaoNoPeriodo | Limites inclusivos, ordenação, filtros e vazio |
| AC-711 | integraConsultasAposMutacoesFinanceiras, correcoesConcorrentes, mutacoesConcorrentes, falhaDeAuditoriaReverteCorrecao | Histórico, exclusão lógica, totais, conflito de versão, rollback por violação da constraint `teste_falha_auditoria` (SQLSTATE `23514`) e reexecução do PATCH |
| AC-712 | FinanceiroPostgresIT.migraBancoVazioEValidaConstraints | Migrations sobre banco vazio e restrições de integridade |

Os testes exigeAutenticacao e protegeConfirmacao verificam JWT ausente, inválido e expirado. Os snapshots das operações inválidas e das consultas verificam os dados persistidos. A homologação acrescenta dois cenários PostgreSQL: disputa de três operações HTTP pela mesma versão e falha de persistência do histórico durante o PATCH. O segundo instala uma restrição exclusiva do teste para o UUID da fixture e compara a linha inteira após a falha.

O procedimento verify grava provas por critério a partir do reporter configurado. O reporter exitcode do projeto observa o resultado global de check-all e não distingue as parcelas de backend, frontend e recorrências. A matriz documenta evidências individuais sem gravar aprovação coletiva. T-705 permanece aberta para as demais etapas.

## Resultado em 29/11/2026

Backend 573/573, PostgreSQL 208/208 (+2 sobre 206), frontend 194/194 (27 Node e 167 Vitest), lint e build aprovados. O harness completo repetiu as suítes com sucesso. O PostgreSQL 17 executou as migrations em banco vazio. As validações usaram o socket do Docker Desktop e VITEST_MAX_WORKERS=2. O diff passou. A auditoria retornou 1 com 215 erros e 94 avisos, iguais ao baseline. A homologação funcional do backend passou sem defeito bloqueante identificado e sem correção de produção. A homologação do frontend e o fechamento formal da T-705 seguem pendentes.

## Revisão pontual do AC-711

O teste exige o nome da constraint e o SQLSTATE informados pelo PostgreSQL e verifica a igualdade de todas as colunas, inclusive versão e histórico. Após remover a constraint, repete o mesmo PATCH, exige HTTP 200 e confere a descrição, o avanço de uma versão e exatamente um evento persistido. A limpeza final remove a constraint caso ainda exista e exclui os registros da fixture.

O teste isolado passou. Na sequência, check-postgres aprovou 208 testes, e check-all aprovou 573 de backend, 194 de frontend e 208 PostgreSQL, além de lint e build. git diff --check passou. A auditoria SDD retornou 1 com 215 erros e 94 avisos, iguais ao baseline. A correção está pronta para aprovação final.
