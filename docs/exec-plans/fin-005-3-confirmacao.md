# Confirmar movimentos e recuperar cadastros incertos

Plano vivo conforme .agents/PLANS.md. Branch feature/financeiro-core, execução sequencial, sem commit/merge.

## Purpose / Big Picture

Confirmar despesas/receitas na lista e identificar após reload um cadastro que pode ter sido gravado, sem duplicar POST ou guardar o payload financeiro completo no navegador.

## Progress

- [x] Ler contratos, commits f0c19e8/cffdbe7 e verificar IDs AC-729–736 disponíveis.
- [x] Implementar confirmação, consulta por chave e recuperação mínima.
- [x] Testar regressões, harness e atualizar evidências.

## Decision Log

Confirmações usam snapshot data/versão, com bloqueio síncrono. Conflito obriga GET atualizado e outra confirmação explícita, nunca POST automático. Falha de comunicação mantém snapshot. Cadastros guardam somente chave e estado (pendente/conflito) em sessionStorage antes do POST. Falha de escrita impede envio para não perder a identificação. Após reload, consulta por chave é automática e sem POST; 404 ou rede continua inconclusivo. Retomada manual exige redigitar dados com a mesma chave, pois snapshot não é armazenado. Descarte requer aviso de duplicidade. Conflito 409 permanece bloqueado inclusive após reload. Há apenas uma tentativa pendente por aba; impedir novo cadastro até resolução/descarte. Nenhuma mudança de autorização: mesmo JWT e acesso financeiro global existentes. Consulta por chave pode retornar registro excluído para não sugerir recriação.

## Context and Orientation

FinanceiroPage contém lista e LancamentoModalForm mantém cadastro. financeiroService usa Axios/JWT existente. ConsultarLancamentoFinanceiroUseCase passará a buscar por chave na porta já existente, sem alteração de domínio/persistência. Recuperação e confirmação ficam somente na feature frontend financeira.

## Plan of Work

Adicionar helper mínimo de sessionStorage e recuperação no formulário já montado. Criar modal de confirmação com resumo, data e estados de erro/atualização, ligar às linhas pendentes. Adicionar GET por-chave ao controller/caso de uso atual. Testar Mockito, MockMvc herdado por PostgreSQL e UI/serviço.

## Validation and Acceptance

AC-729–736: ações por tipo/situação, datas, snapshot em reenvio, conflito com atualização explícita, sucesso/lista/filtros, reload com consulta somente, 404 inconclusivo, segurança storage, 409 preservado. Rodar scripts backend/frontend/postgres/all, diff --check e auditoria. Não atribuir provas integrais fictícias a requisitos futuros.

## Idempotence and Recovery

Nenhuma migration; testes em bancos descartáveis. O sessionStorage é temporário e limitado à sessão da aba. Cadastro pendente guarda somente chaveOperacao e estado; confirmação pendente guarda somente lancamentoId, tipoOperacao, dataEfetivacao e versao. A data de efetivação é indispensável à comparação e ao reenvio seguro. Não são armazenados JWT, descrição, valor monetário ou payload financeiro completo. Limpar só quando API confirma ou usuário descarta explicitamente. Nenhum POST de recuperação automático.

## Surprises & Discoveries

A consulta por chave existente inclui excluídos e o cadastro repetido já retorna estado atual; preservar isso na recuperação.

## Outcomes & Retrospective

Implementação funcional validada. check-all aprovado com 437 backend, 124 frontend e 123 PostgreSQL. Dois testes Mockito adicionais foram validados por check-backend final (439); frontend final serial aprovou 124 testes/lint/build. git diff --check aprovado. Auditoria global permanece 208 erros/94 avisos; não fechar feature maior nem atribuir provas fictícias. Evidências e limitações detalhadas em tasks.md.

Observação de teste: atualizar exclusão diretamente por JDBC exige limpar o EntityManager antes da nova consulta na mesma transação; corrigida a fixture, sem alterar persistência. O linter exigiu estado React, em vez de leitura de ref durante render, para sinalizar retomada manual.

## Arquivos da entrega

    .spec/features/financeiro-essencial/spec.md
    .spec/features/financeiro-essencial/tasks.md
    application/src/main/java/com/br/application/rest/FinanceiroController.java
    docs/exec-plans/fin-005-3-confirmacao.md
    docs/product/financeiro.md
    frontend/src/features/financeiro/api/financeiroService.ts
    frontend/src/features/financeiro/components/ConfirmacaoFinanceiraModal.tsx
    frontend/src/features/financeiro/components/LancamentoModalForm.tsx
    frontend/src/features/financeiro/pages/FinanceiroPage.tsx
    frontend/src/features/financeiro/tentativaCadastro.ts
    frontend/tests/financeiro-cadastro.test.tsx
    frontend/tests/financeiro-confirmacao.test.tsx
    frontend/tests/financeiro-ui.test.tsx
    infra/src/test/java/com/br/infra/financeiro/FinanceiroHttpTest.java
    usecase/src/main/java/com/br/usecase/financeiro/ConsultarLancamentoFinanceiroUseCase.java
    usecase/src/test/java/com/br/usecase/financeiro/ConsultarLancamentoFinanceiroUseCaseTest.java

Revisão final: documentar separadamente recuperação por chave, conflito 409, metadados mínimos, resultados reais dos scripts e pendências globais.

## Correção pontual de confirmação incerta — 2026-11-15

Corrigir fechamento e retenção da confirmação com quatro campos mínimos em sessionStorage, GET primeiro, reconhecimento da mesma data sem POST e reenvio manual com snapshot original. Painel na página permite consulta/retomada/descarte confirmado. GET com versão/data incompatível exige atualização, sem alteração automática do payload. Testar regressões existentes e novos cenários em AC-733/734, sem novos IDs. Não houve alteração de backend. Evidências finais serão registradas em tasks.md.

### Evidências da correção pontual — 2026-11-15

Sem novos IDs, histórias ou tarefas. Ajustados ConfirmacaoFinanceiraModal e FinanceiroPage; adicionados confirmacaoPendente (leitura/gravação mínima validada) e RecuperacaoConfirmacao (GET primeiro e retomada/descarte). Testes financeiros existentes estendidos em AC-733/734. Backend, serviços de persistência, migrations e demais funcionalidades intactos.

check-frontend.sh passou isoladamente com 27 node:test e 103 Vitest; após adicionar mais um caso de conflito por data diferente, check-all.sh reexecutou frontend com **27+104 = 131 testes**, lint/build aprovados. O harness saiu **0**, executando check-backend.sh (**439 testes**) e check-postgres.sh (**123 testes reais**), sem falhas/erros/skips. Regressões de cadastro/HTTP 409 preservadas. Logs /tmp/fin53-fix-front2.log e /tmp/fin53-fix-all.log. git diff --check e whitespace dos arquivos novos aprovados. Auditoria SDD saiu 1, mantendo **208 erros e 94 avisos globais**; resultados funcionais separados do fechamento formal da feature maior, sem provas fictícias.

Novos cenários: fechamento por botão/Escape após resposta incerta para receita/despesa; exatamente os quatro campos no sessionStorage; reload com GET sem POST para já efetivado na mesma data; pendente com reenvio manual e payload preservado; versão desatualizada exigindo atualização e outro clique; data efetivada diferente sem falsa resolução; falha de consulta preservando tentativa; descarte com aviso cancelado/confirmado. Nenhum commit/PR/merge.

### Revisão pontual baseada em f49b813/eedd209 — 2026-11-15

RecuperacaoConfirmacao distingue mesma data/tipo (resolve sem POST), pendente compatível (retomada manual) e efetivado em outra data (mensagem com DD/MM/AAAA, sem Retomar). Reconhecer situação atual exige confirmação, limpa a tentativa e usa o callback existente para atualizar a listagem, sem POST. Cancelamento conserva exatamente os quatro campos. Identidade/tipo/estado incompatíveis ou exclusão não oferecem retomada insegura; falha de consulta conserva a tentativa. Armazenamento não foi alterado: confirmação guarda lancamentoId/tipoOperacao/dataEfetivacao/versao; cadastro guarda chaveOperacao/estado. Corrigida a afirmação documental de ausência de datas, explicitando armazenamento temporário por aba e ausência de JWT/descrição/valor/payload completo.

Seis casos parametrizados adicionais em financeiro-confirmacao.test.tsx: dois percorrem pendência, divergência com reconhecimento cancelado/confirmado e mesma data para DESPESA/RECEITA; quatro verificam incompatibilidade de tipo, estado, identidade e falha de comunicação. Conferem callbacks, zero POST, contagem e preservação do JSON original até resolução explícita. Regressões FIN-005.1/005.2/005.3 preservadas. Mantidos os critérios AC-733/734, sem novos IDs.

Resultados reais: check-frontend.sh, check-backend.sh, check-postgres.sh e check-all.sh aprovados (código 0). **439 testes backend**, **137 frontend** (27 node:test + 110 Vitest), **123 PostgreSQL**, sem falhas/erros/skips. Lint/build aprovados. git diff --check aprovado. Logs temporários /tmp/fin53-divergencia-{front,back,postgres,all}.log. Auditoria SDD executada: código 1, mesmas **208 erros e 94 avisos globais**, em /tmp/fin53-divergencia-audit.log; sem atribuir provas fictícias nem mudar o gate. Nenhuma alteração em backend, migrations, domínio, dependências, estrutura do storage ou outras funcionalidades; sem commit/PR/merge.

Arquivos desta revisão: frontend/src/features/financeiro/components/RecuperacaoConfirmacao.tsx, frontend/tests/financeiro-confirmacao.test.tsx, docs/exec-plans/fin-005-3-confirmacao.md, docs/product/financeiro.md, .spec/features/financeiro-essencial/spec.md e .spec/features/financeiro-essencial/tasks.md.
