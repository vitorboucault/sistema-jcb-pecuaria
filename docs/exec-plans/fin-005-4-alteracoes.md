# Corrigir, excluir logicamente e consultar histórico financeiro

Plano vivo conforme .agents/PLANS.md, branch feature/financeiro-core, base 1879b0a com árvore limpa. Execução local sequencial, sem commit/PR/merge. Reutilizar contratos e componentes financeiros; nenhuma alteração de backend prevista.

## Purpose / Big Picture

Produtor autenticado poderá Editar, Excluir e consultar Histórico de cada lançamento ativo, inclusive EFETIVADO. Após excluir, uma ação na mensagem de sucesso continuará abrindo o histórico pelo UUID, sem depender da lista ativa.

## Progress

- [x] Ler AGENTS/README/arquitetura/produto/SPEC/tarefas/constituição/PLANS e inspecionar contratos Java e frontend existentes; IDs AC-737–744/T-709 livres.
- [x] (2026-11-15) T-709.1–4: ações, modais e histórico real.
- [x] (2026-11-15) T-709.5: conflitos e respostas incertas sem reenvio automático.
- [x] (2026-11-15) T-709.6: testes, harness e evidências.
- [x] (2026-11-27) C01 e C02 concluídas com isolamento por envio e cinco regressões.
- [x] (2026-11-27) C03 concluída com PostgreSQL e harness completo aprovados.
- [ ] Revisão final do código para encerramento funcional.

## Context and Orientation

FinanceiroPage mantém lista com descarte de respostas antigas e ajuste de página vazia. LancamentoModalForm cadastra com chave; ConfirmacaoFinanceiraModal e RecuperacaoConfirmacao tratam confirmações. Esses fluxos serão preservados. financeiroService reutiliza Axios com JWT. Backend já possui PATCH com CampoAtualizacao (ausente preserva, null limpa), DELETE com motivo/versão e GET historico inclusive excluídos. EventoFinanceiro contém ação, autor, instante, motivo, antes/depois, versão, origem e exclusão. Consultar histórico não depende de GET do registro ativo.

## Decision Log

Em 2026-11-15: usar os endpoints existentes, sem backend/migration. Buscar GET atualizado ao abrir edição/exclusão. Campos imutáveis não entram no tipo de PATCH. Calcular diferenças normalizadas; enviar par centro/referência quando o vínculo mudar e null explícito ao voltar a GERAL/PENDENTE ou limpar vencimento. Validar motivo/mudança efetiva e invariantes básicas na UI; servidor permanece autoridade. Correção de situação exige reconhecimento explícito do impacto financeiro.

Uma alteração inconclusiva ou em conflito fica montada/retida em memória ao fechar o modal. Antes de iniciar outra alteração, exigir retomada ou encerramento explícito da intenção; histórico continua acessível. Bloqueio síncrono evita duplo envio. Após 409/resultado incerto, Atualizar dados busca estado atual e histórico, sem enviar. Mostra diferenças entre base e estado observado, preserva formulário e intenção. Usar versão atual para revisão requer ação explícita e reaplica SOMENTE o delta original sobre a nova base, evitando reverter campos alterados por terceiros que o usuário não pretendia modificar. Salvar exige novo clique. Campos coincidentes não provam autoria/sucesso; PATCH sem delta fica bloqueado. Não inventar idempotência de PATCH.

Para DELETE incerto, oferecer reenvio explícito do payload original, usando a idempotência já existente: somente 204 confirma sucesso. Consultar histórico/404 sozinho não confirma a tentativa. Cancelar/encerrar intenção incerta exige aviso de que operação pode já ter ocorrido; não desfaz registro. Não persistir intenções financeiras no navegador nesta etapa.

Histórico apresenta sequência por versão (e instante como desempate), com datas civis sem deslocamento, instantes em America/Bahia com indicação local, valores BRL, ausência explicitada e diferenças destacadas. Ação desconhecida usa rótulo retornado, sem inventar autores/motivos/valores. Origem/exclusão do evento continuam visíveis. Nada editável.

## Plan of Work

Adicionar tipos PATCH/Evento e métodos corrigir/excluir/historico no serviço financeiro existente. Criar utilitário local de campos/delta/apresentação, diálogo acessível de uso financeiro, formulário de correção e modal de operação com estados de leitura/conflito/incerteza; reutilizar CentroFinanceiroSelect. Criar histórico visual, reutilizável dentro da investigação de resultado incerto e no modal independente. Integrar ações na lista sob a proteção já existente de AppRoutes; preservar paginação/filtros e recuperação anterior. Nenhuma abstração genérica de auditoria ou idempotência nova.

## Validation and Acceptance

Vitest/Testing Library e transporte Axios controlado cobrem PATCH de receita/despesa, somente diferenças, nulls, par centro, motivo, datas/situação, GET atualizado, conflitos e intenção rebaseada sem sobrescrita silenciosa. DELETE exige motivo/confirmação, trata cancelamento/repetição 204 e mantém link para histórico. Falhas PATCH/DELETE conservam intenção e não reenviam automaticamente; recarga falha não desfaz sucesso. Histórico cobre eventos reais do contrato, nulos, fuso e exclusão. Preservar todas as suítes anteriores e proteção de rota/JWT.

## Concrete Steps

Na raiz executar ./scripts/check-frontend.sh, ./scripts/check-backend.sh, ./scripts/check-postgres.sh, ./scripts/check-all.sh, git diff --check e auditoria SDD via node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci. PostgreSQL exige Docker; nunca converter erro em skip. Logs temporários /tmp/fin54-*.log. Registrar contagens reais e pendências globais separadas, sem provas integrais fictícias.

## Idempotence and Recovery

Nenhuma migração ou mudança em banco de uso real. Testes backend usam bancos descartáveis; frontend usa transporte controlado, sem alegar E2E PostgreSQL. Apenas DELETE permite repetir explicitamente payload original após incerteza. GET nunca grava. Intenção de PATCH incerto não é reenviada; nova revisão explícita é obrigatória. Fechar modal não perde intenção até resolução/encerramento explícito na página montada.

## Surprises & Discoveries

O backend valida existência do centro inclusive na correção; o seletor existente pode manter vínculo atual sem exigir UUID digitado e permite substituir por registro listado. Excluir pode retornar 204 repetidamente mesmo com versão anterior, enquanto PATCH não possui idempotência de tentativa.

## Outcomes & Retrospective

Entrega funcional validada. Os quatro scripts passaram: 439 testes backend, 163 frontend, lint/build e 123 PostgreSQL, sem skips/falhas. Chrome validou desktop/mobile sobre build real com transporte fictício local, distinto da regressão PostgreSQL. git diff --check aprovado. Auditoria global: 216 erros/94 avisos, sendo 208/94 anteriores e oito novos critérios sem registro formal de prova; não concluir feature maior ou fabricar PASS. Evidências detalhadas em tasks.md.

### FIN-005.4 — Evidências incrementais — 2026-11-15

T-709.1–T-709.6 implementadas funcionalmente; T-709 permanece em-andamento no motor SDD até prova formal aplicável, sem concluir a feature maior/futuros critérios. Ações e modais reutilizam JWT, Pagina, DTOs e endpoints existentes. PATCH diferencial, null explícito, pares de centro, motivo/versão e consentimento de situação. DELETE 204 com motivo/consentimento e link de histórico após exclusão. Histórico completo do contrato em tabelas legíveis, diferenças destacadas, BRL/datas civis/instantes Bahia e ausências sem fabricação. Conflitos exigem GET+histórico e adoção explícita da nova base, reintroduzindo somente o delta intencional. PATCH incerto não é reenviado automaticamente nem reconhecido por valores coincidentes; DELETE tem reenvio manual original idempotente. Intenção incerta fica retida em memória mesmo após fechar modal e pode ser encerrada explicitamente.

Validação real: check-frontend.sh passou isoladamente e no harness; check-backend.sh, check-postgres.sh e check-all.sh executados sequencialmente e passaram (código 0). **439 backend** (149 core, 134 usecase, 20 application, 136 infra), **163 frontend** (27 node:test + 136 Vitest), **123 PostgreSQL** (107 HTTP Financeiro, 12 persistência/migrations, 4 Rebanho), zero falhas/erros/skips; lint/build aprovados. São **26 casos novos**: 23 em financeiro-alteracoes.test.tsx e 3 de serviço. A compilação inicial dos testes rejeitou opção exact não suportada por ByRole e variável não utilizada; corrigidos somente os testes antes da suíte completa. Teste antigo de listagem foi atualizado para exigir novas ações por linha em vez da antiga ausência de Excluir; autenticação e todas as demais regressões preservadas. Teste de rota anônima também rastreia AC-737/744.

Casos cobertos: receita/despesa, GET atualizado, somente valor no PATCH, categoria/vencimento/centros, nulls, motivo/mudança ausentes, limites de valor/data, situação explícita, exclusão cancelada/204, histórico de excluído, rebase concorrente sem restaurar descrição antiga, PATCH aplicado com resposta perdida sem novo evento, DELETE repetido com um evento, erros 400/404/rede, recarga pós-sucesso sem novo PATCH, duplo envio, timezone e nulos no histórico, erro/vazio/recarga, conflito DELETE com nova confirmação e encerramento de incerteza cancelado/confirmado. Testes frontend usam Axios e transporte controlado; regressões reais PostgreSQL do backend foram executadas sem modificá-lo, sem alegar E2E completo da UI contra PostgreSQL.

Chrome headless sobre build real e fixture HTTP local conferiu edição/histórico em 1440×1000 e 390×844, PATCH seguido de histórico e DELETE com consulta histórica fora da lista. Sem overflow horizontal da página; modais desktop de 768 px e mobile de 366 px, com rolagem interna. Capturas temporárias /tmp/fin54-{desktop-edicao,desktop-historico,mobile-edicao,mobile-historico,mobile-historico-excluido}.png e /tmp/fin54-browser.log. Chrome e servidor de prévia isolados encerrados. Dados de teste não entram no produto.

Logs /tmp/fin54-{front2,back,postgres,all,audit}.log. git diff --check e whitespace dos arquivos novos aprovados. Auditoria SDD executada: código 1, **216 erros e 94 avisos**. Baseline anterior: 208 erros/94 avisos; incremento de oito erros por AC-737–744 sem registro formal de prova no motor. Todos os novos critérios têm testes anotados; não surgiram critérios novos sem testes ou novos arquivos órfãos. Não executar verify global por exitcode para atribuir PASS fictício a critérios anteriores ainda parciais; pendência formal separada do comportamento validado desta entrega.

Sem alterações em backend, persistência, migrations, autenticação ou outras features; nenhuma dependência nova. Sem commit/PR/merge. FIN-005.5 não implementada.

## Arquivos da entrega

    .spec/features/financeiro-essencial/spec.md
    .spec/features/financeiro-essencial/tasks.md
    docs/exec-plans/fin-005-4-alteracoes.md
    docs/product/financeiro.md
    frontend/src/features/financeiro/alteracoesFinanceiras.ts
    frontend/src/features/financeiro/api/financeiroService.ts
    frontend/src/features/financeiro/components/AlteracaoFinanceiraModal.tsx
    frontend/src/features/financeiro/components/DialogoFinanceiro.tsx
    frontend/src/features/financeiro/components/FormularioCorrecao.tsx
    frontend/src/features/financeiro/components/HistoricoFinanceiro.tsx
    frontend/src/features/financeiro/pages/FinanceiroPage.tsx
    frontend/src/features/financeiro/types/index.ts
    frontend/tests/financeiro-alteracoes.test.tsx
    frontend/tests/financeiro-service.test.ts
    frontend/tests/financeiro-ui.test.tsx

Revisão final 2026-11-15: contratos e limites da recuperação documentados, resultados executados registrados e pendências formais globais separadas.

## Revisão pontual da investigação incompleta — 2026-11-27

Causa: atualizar() aceitava respostas independentes, enquanto a interface e adotar() só exigiam lançamento observado compatível. Uma resposta de histórico rejeitada deixava a adoção disponível. A revisão mantém os estados existentes: null significa histórico não obtido; [] significa consulta válida sem eventos.

Decisão: compartilhar a elegibilidade entre interface e adotar(), exigindo fase de investigação, estado/histórico atuais bem-sucedidos, identidade/tipo compatíveis, registro ativo e ausência de operação pendente, além da trava síncrona. Cada atualização limpa ambos os resultados. Não mudar API, backend, persistência ou idempotência do DELETE. Intenção, motivo e base permanecem intactos até adoção explícita; consulta e adoção não fazem PATCH.

Progress da revisão: implementação e sete casos de regressão adicionados; frontend e backend aprovados isoladamente. PostgreSQL indisponível por ausência de Docker, inclusive fora do sandbox. Validação completa e auditoria concluídas com as limitações registradas nas evidências finais.

Descobertas: os quatro testes existentes de DELETE procuravam o rótulo “Confirmo a exclusão lógica deste lançamento.”, mas o modal usa “Confirmo a exclusão deste lançamento.”; apenas os seletores foram alinhados. A execução de regressão antes da correção terminou com sete falhas (três nos cenários novos e quatro nesses seletores). Após correção, frontend passou com 170 testes, lint e build.

A revisão não constitui aprovação humana nem fechamento formal da T-709. O veredito final deve considerar as limitações de execução registradas abaixo.

### Evidências finais da revisão — 2026-11-27

Execução sequencial real: check-frontend.sh código 0 (27 node:test + 143 Vitest = 170, baseline 163, aumento de 7; lint/build aprovados); check-backend.sh código 0 (439, baseline 439; zero falhas/erros/skips); check-postgres.sh código 1 (Docker indisponível, repetido fora do sandbox com o mesmo resultado; os 123 testes do baseline não foram executados nesta revisão); check-all.sh código 1 (backend 439 e frontend 170 aprovados novamente, lint/build aprovados; interrupção na etapa PostgreSQL por Docker indisponível); git diff --check código 0; audit --ci código 1, 216 erros e 94 avisos, iguais ao baseline. Saída resumida do motor: “8 feature(s) · 32 história(s) de usuário · 139 critério(s) de aceite · 133/139 com teste · 94/139 provados”; “216 erro(s), 94 aviso(s)”.

Logs locais: /tmp/fin54-fix-{frontend,backend,postgres,all,audit}.log e /tmp/fin54-regression-before.log. São artefatos temporários, não provas formais versionadas do motor. Testes novos confirmam bloqueio da adoção quando histórico falha, preservação de intenção/motivo/base, recuperação, histórico vazio, invalidação de consulta anterior (falha de estado ou histórico), compatibilidade e ausência de novo PATCH/evento durante investigação/adoção. Regressões de conflito e DELETE idempotente passaram; a contagem de auditoria é verificada no transporte Axios simulado, sem alegação de teste UI contra PostgreSQL.

Veredito: correção funcional implementada e regressões frontend aprovadas, sem pendência funcional identificada nos testes executados. O encerramento funcional definitivo fica condicionado à validação PostgreSQL com Docker disponível e revisão final do código. T-709 continua em-andamento, com pendências formais SDD preservadas; nenhuma aprovação humana, commit, PR ou merge foi realizado.

## Isolar investigações entre envios consecutivos

A revisão do commit 21a795f mostrou que apenas Atualizar dados limpava o lançamento observado e os eventos consultados. Depois de adotar uma versão, um novo envio malsucedido restaurava a fase de investigação com os resultados antigos. O botão de adoção reaparecia antes de uma consulta nova.

O modal agora limpa os dois resultados ao adquirir a trava de operação para consulta, PATCH ou DELETE, inclusive reenvio manual. A mesma trava serializa as operações. A adoção ainda depende dos dois resultados válidos e da ausência de operação em andamento. O PATCH conserva o delta, a versão e o motivo do envio mais recente. O reenvio do DELETE usa o payload da tentativa incerta.

A execução focada de `frontend/tests/financeiro-alteracoes.test.tsx` contra o código anterior produziu 5 falhas novas e 30 aprovações. Em todos os casos de regressão a ação de adoção ainda estava visível. Após a correção, o harness frontend aprovou os 5 casos e toda a suíte. Os testes verificam os envios explícitos, a versão usada em cada um e os eventos registrados pelo transporte Axios simulado.

### Validação de 2026-11-27

O Docker Desktop estava parado. Após iniciá-lo, `docker info` confirmou o daemon 29.8.0 e `docker ps` respondeu. A suíte PostgreSQL e o harness completo rodaram com `DOCKER_HOST` apontando para o socket do Docker Desktop e `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock` para o Testcontainers.

| Comando | Código | Resultado | Baseline |
|---|---:|---|---|
| `./scripts/check-frontend.sh` | 0 | 175 testes (27 Node e 148 Vitest), lint e build aprovados | 170 testes |
| `./scripts/check-backend.sh` | 0 | 439 testes aprovados | 439 |
| `./scripts/check-postgres.sh` | 0 | 123 testes aprovados | 123 na última execução aprovada |
| `./scripts/check-all.sh` | 0 | Backend, frontend e PostgreSQL aprovados novamente | Código 1 na revisão anterior |
| `git diff --check` | 0 | Diff sem problemas de whitespace | Código 0 |
| `node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci` | 1 | 216 erros e 94 avisos | 216 erros e 94 avisos |

As suítes concluíram sem falhas, erros ou testes ignorados. Os logs locais da execução estão em `/tmp/fin54-final-{before,frontend,backend,postgres,all,audit}.log`. A auditoria aponta ausência de prova formal para AC-742, AC-743 e AC-744. A T-709 permanece em andamento no motor SDD. C01, C02 e C03 foram atendidas e a FIN-005.4 está apta à revisão final para encerramento funcional.
