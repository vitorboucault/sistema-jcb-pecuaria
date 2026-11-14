# Concluir correções, auditoria e idempotência financeira

Documento vivo conforme `.agents/PLANS.md`. Implementa a FIN-002.5 da SPEC em `.spec/features/financeiro-essencial/`, preservando FIN-002.1–FIN-002.4. Não criar commit, PR ou merge.

## Purpose / Big Picture

O produtor poderá corrigir e excluir logicamente lançamentos, consultar seus eventos e reenviar cadastros sem duplicá-los. Todas as alterações terão versão e autoria, sem apagar dados ou criar eventos históricos fictícios. O sistema é novo; apenas linhas já criadas durante o desenvolvimento precisam ser preservadas na V13.

## Progress

- [x] (2026-10-29) Conferir estado salvo, AGENTS, SPEC, tarefas e implementação; manter branch feature/financeiro-core.
- [x] Corrigir nome de tabela inválido na V13 não versionada e mapear metadados no JPA.
- [x] Integrar correção, exclusão, histórico, confirmação versionada e inserção idempotente ao domínio/portas/casos de uso/API.
- [x] Adequar consultas de despesas e exclusão de animais à exclusão lógica auditada.
- [x] (2026-11-03) Completar regressões core, Mockito, HTTP e PostgreSQL, incluindo corridas concorrentes.
- [x] (2026-11-03) Executar harness, revisar diff e registrar evidências reais na SPEC/tasks/produto.

## Surprises & Discoveries

A V13 salva na árvore de trabalho referenciava transacao_financeiraO0 em um ALTER TABLE, embora o nome real seja transacao_financeira. Foi corrigida somente essa migration ainda não versionada. V1–V12 permanecem intactas.

Metadados e auditoria passam a mudar legitimamente nas operações existentes. As regressões anteriores devem continuar comparando todos os atributos de negócio e também verificar as mudanças esperadas de versão/histórico, em vez de exigir que os metadados novos permaneçam vazios.

## Decision Log

O domínio mantém LancamentoFinanceiro imutável e usa records imutáveis para metadados, conteúdo original e eventos. CampoAtualizacao diferencia ausência de null explícito no PATCH. Correção reconstrói o lançamento pelo construtor validado e preserva identidade/tipo/origem/chave.

O JPA usa @Version e mantém PESSIMISTIC_WRITE. Casos de uso validam a versão recebida depois de adquirir a linha. Confirmação repetida na mesma data e exclusão já concluída retornam sem escrita e sem evento, inclusive com versão anterior.

A auditoria é financeira, não genérica. A infraestrutura registra a identidade do SecurityContext autenticado ou INTERNO:SISTEMA para chamadas internas; nada é lido do payload para escolher autor. Motivo/ação são determinados pelas operações. Instantes são UTC com precisão de microssegundos para manter resposta e leitura PostgreSQL equivalentes.

Cadastros usam chave UUID única e INSERT ON CONFLICT DO NOTHING. Um concorrente aguarda a decisão da restrição e lê o vencedor sem deixar a transação abortada. A comparação usa o conteúdo normalizado do evento CADASTRO, não o estado corrigido. Reenvio equivalente retorna 200 com o estado atual, inclusive excluído, sem recriar a linha. Novas operações retornam 201. Operações internas sem chave continuam auditadas.

## Outcomes & Retrospective

Backend incremental implementado e validado. Harness final em 2026-11-03: 412 testes backend, 58 frontend, lint/build e 106 PostgreSQL, sem falhas/erros/skips. Backend e PostgreSQL também executados isoladamente. git diff --check aprovado. Auditoria SDD global: código 1, 188 erros e 94 avisos; nenhuma prova integral fictícia atribuída a critérios futuros/parciais. T-701 permanece pendente no motor até o fechamento integral aplicável. Logs locais em /tmp/fin25-all-final.log, /tmp/fin25-backend-final.log, /tmp/fin25-postgres-final.log e /tmp/fin25-audit-final.log. Recorrências, relatórios, frontend, parcelas e integração automática de vendas estão fora do escopo.

## Context and Orientation

O domínio fica em `core/src/main/java/com/br/core/domain/model/`, portas em `core/.../repository/`. Usecases ficam em `usecase/.../financeiro/`; FinanceiroController e DTOs ficam em `application/.../`. A única entidade JPA continua DespesaEntity, da tabela transacao_financeira. LancamentoFinanceiroRepositoryImpl centraliza gravações financeiras e AuditoriaFinanceira produz os eventos JSONB; DespesaRepositoryImpl preserva os fluxos operacionais. Os testes HTTP existentes são herdados por FinanceiroHttpPostgresIT, selecionado por check-postgres.sh.

## Plan of Work

Primeiro evoluir V13 e o único mapeamento JPA, deixando os metadados antigos desconhecidos como null e histórico vazio. Em seguida adicionar correção imutável, portas de cadastro idempotente/gravação auditada e casos de uso de correção/exclusão/histórico. Evoluir os DTOs para chave/versão obrigatórias e PATCH com presença explícita. Adequar compras/exclusão de animais e filtros operacionais. Por fim exercitar todas as operações com JWT e PostgreSQL real, documentando as mudanças de contrato e resultados.

## Concrete Steps

Na raiz executar `./scripts/check-backend.sh`, `./scripts/check-frontend.sh`, `./scripts/check-postgres.sh`, `./scripts/check-all.sh` e `git diff --check`. PostgreSQL requer Docker; se o sandbox impedir acesso, repetir com a aprovação necessária, sem skip. Executar auditoria SDD e registrar seus achados sem atribuir prova integral a funcionalidades ainda pendentes da sprint maior.

## Validation and Acceptance

Testar criação 201, repetição 200, conflito de conteúdo 409, equivalência monetária/descrição e conteúdo original após correção/exclusão. Testar PATCH válido, nulos explícitos, campos proibidos, centros inexistentes e versões antigas. Conferir snapshots, autoria autenticada/interna e histórico antes/depois, inclusive após exclusão. Garantir que listas, somas, paginação e consultas de centros não incluam excluídos. Testar compra, aquisição histórica, venda e exclusão de animal. Concorrentes devem produzir um cadastro por chave e conflitos de versão sem perda de alterações; confirmações idempotentes não incrementam versão nem eventos.

## Idempotence and Recovery

Migrations anteriores são imutáveis. Testes usam rollback ou containers descartáveis; não há acesso a banco de uso real. Falhas de validação ou concorrência devem reverter toda a transação, incluindo metadados/eventos. Nunca capturar UNIQUE dentro de uma transação PostgreSQL abortada para continuar escrevendo. Não enfraquecer testes para obter PASS.

## Interfaces and Dependencies

POST exige chaveOperacao; confirmações exigem versao. PATCH/DELETE exigem motivo e versao. GET por UUID excluído é 404, histórico continua 200; mutações de excluído são 409, exceto repetição de DELETE, que é 204. Respostas expõem versão, chave, exclusão, origem e metadados. Nenhuma dependência de Spring/JPA/JSON é introduzida no core. O usuário já autorizou a execução do plano; trabalho local sequencial, sem delegação ou executor headless.

## Arquivos da entrega

- `.spec/features/financeiro-essencial/spec.md`
- `.spec/features/financeiro-essencial/tasks.md`
- `application/src/main/java/com/br/application/dto/ConfirmarLancamentoFinanceiroRequest.java`
- `application/src/main/java/com/br/application/dto/CorrigirLancamentoFinanceiroRequest.java`
- `application/src/main/java/com/br/application/dto/ExcluirLancamentoFinanceiroRequest.java`
- `application/src/main/java/com/br/application/dto/LancamentoFinanceiroResponse.java`
- `application/src/main/java/com/br/application/dto/RegistrarLancamentoFinanceiroRequest.java`
- `application/src/main/java/com/br/application/rest/FinanceiroController.java`
- `core/src/main/java/com/br/core/domain/model/CampoAtualizacao.java`
- `core/src/main/java/com/br/core/domain/model/ConteudoFinanceiro.java`
- `core/src/main/java/com/br/core/domain/model/CorrecaoFinanceira.java`
- `core/src/main/java/com/br/core/domain/model/EventoFinanceiro.java`
- `core/src/main/java/com/br/core/domain/model/LancamentoFinanceiro.java`
- `core/src/main/java/com/br/core/domain/model/MetadadosFinanceiros.java`
- `core/src/main/java/com/br/core/domain/model/ResultadoCadastroFinanceiro.java`
- `core/src/main/java/com/br/core/domain/repository/DespesaRepository.java`
- `core/src/main/java/com/br/core/domain/repository/LancamentoFinanceiroRepository.java`
- `core/src/test/java/com/br/core/domain/model/CorrecaoFinanceiraTest.java`
- `docs/exec-plans/fin-002-5-auditoria.md`
- `docs/product/financeiro.md`
- `infra/src/main/java/com/br/infra/GlobalExceptionHandler.java`
- `infra/src/main/java/com/br/infra/persistence/adapter/AuditoriaFinanceira.java`
- `infra/src/main/java/com/br/infra/persistence/adapter/DespesaRepositoryImpl.java`
- `infra/src/main/java/com/br/infra/persistence/adapter/LancamentoFinanceiroRepositoryImpl.java`
- `infra/src/main/java/com/br/infra/persistence/entity/DespesaEntity.java`
- `infra/src/main/java/com/br/infra/persistence/mapper/HistoricoFinanceiroJson.java`
- `infra/src/main/java/com/br/infra/persistence/mapper/LancamentoFinanceiroMapper.java`
- `infra/src/main/java/com/br/infra/persistence/repository/SpringDataDespesaRepository.java`
- `infra/src/main/resources/db/migration/V13__Add_Financeiro_Auditoria_Versao.sql`
- `infra/src/test/java/com/br/infra/financeiro/FinanceiroHttpPostgresIT.java`
- `infra/src/test/java/com/br/infra/financeiro/FinanceiroHttpTest.java`
- `infra/src/test/java/com/br/infra/persistence/financeiro/FinanceiroPersistenceTest.java`
- `infra/src/test/java/com/br/infra/persistence/financeiro/FinanceiroPostgresIT.java`
- `infra/src/test/java/com/br/infra/persistence/migration/RebanhoPostgresIT.java`
- `usecase/src/main/java/com/br/usecase/financeiro/ConfirmarPagamentoUseCase.java`
- `usecase/src/main/java/com/br/usecase/financeiro/ConfirmarRecebimentoUseCase.java`
- `usecase/src/main/java/com/br/usecase/financeiro/ConsultarHistoricoFinanceiroUseCase.java`
- `usecase/src/main/java/com/br/usecase/financeiro/CorrigirLancamentoFinanceiroUseCase.java`
- `usecase/src/main/java/com/br/usecase/financeiro/ExcluirLancamentoFinanceiroUseCase.java`
- `usecase/src/main/java/com/br/usecase/financeiro/RegistrarLancamentoFinanceiroUseCase.java`
- `usecase/src/main/java/com/br/usecase/manejo/ExcluirAnimalUseCase.java`
- `usecase/src/test/java/com/br/usecase/financeiro/AlterarLancamentoFinanceiroUseCaseTest.java`
- `usecase/src/test/java/com/br/usecase/financeiro/ConfirmarLancamentoFinanceiroUseCaseTest.java`
- `usecase/src/test/java/com/br/usecase/financeiro/RegistrarLancamentoFinanceiroUseCaseTest.java`
- `usecase/src/test/java/com/br/usecase/manejo/ExcluirAnimalUseCaseTest.java`
