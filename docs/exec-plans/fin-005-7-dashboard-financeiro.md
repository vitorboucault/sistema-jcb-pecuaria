# Acompanhar o resumo financeiro mensal e anual

Este plano segue [.agents/PLANS.md](../../.agents/PLANS.md). Branch `feature/financeiro-core`, base `4087f14`.

## Purpose / Big Picture

Consultar caixa e pendências por mês ou ano na visão financeira. Acompanhar o faturamento recebido, as despesas pagas e o resultado do mês atual ao lado dos indicadores pecuários no Painel Executivo.

## Progress

- [x] Revisar o contrato de resumo, o menu e os fluxos operacionais.
- [x] Implementar rotas, menu expansível, consulta e cards compartilhados.
- [x] Adicionar testes de API, calendário, isolamento e navegação.
- [x] Atualizar SPEC, produto e T-704.
- [x] Registrar resultados do navegador, harnesses e auditoria.

## Context and Orientation

A rota protegida `/financeiro/visao-geral` consulta o GET `/api/v1/financeiro/resumo` com ano e mês. O período inicial é o mês corrente em America/Bahia. A seleção Ano inteiro omite o mês. A rota `/financeiro` mantém as três abas operacionais. O Painel Executivo usa o mesmo serviço com o mês corrente. Sua consulta pecuária permanece independente.

## Decision Log

O serviço usa Axios, JWT e AbortSignal existentes. O hook de resumo cancela requisições obsoletas e só exibe dados associados à consulta atual. Os mesmos componentes de indicadores formatam os totais da API em BRL. O resultado tem indicação textual e cor para positivo, negativo ou zerado. Na versão executiva são exibidos apenas os três indicadores de caixa.

A rota pai preserva a página operacional em um React Activity enquanto a Visão geral está aberta. Isso mantém filtros, página, modais e tentativas em memória e suspende efeitos, inclusive o bloqueio de rolagem dos modais. Ao reexibir a página, a lista busca dados atualizados. O carregamento inicial de uma investigação concluído anteriormente é reconhecido pelo modal, para que reativar efeitos não redefina a tentativa incerta. O botão Financeiro expõe o submenu e os links usam a indicação de rota ativa.

## Plan of Work

Evoluir rotas e MainLayout com os dois submenus. Criar DashboardFinanceiroPage, useResumoFinanceiro e IndicadoresResumoFinanceiro. Usar o hook no Painel Executivo e manter sua consulta e os cálculos pecuários. Cobrir as rotas e a regressão de correção incerta com React Testing Library e o transporte Axios controlado.

## Surprises & Discoveries

A primeira execução focada reproduziu a redefinição da investigação após reativar a tela operacional. A consulta de abertura foi ajustada para inicializar apenas uma vez por tentativa de carregamento. A regressão verifica a intenção mantida, a ausência de mutação automática e a atualização do resumo depois de confirmar o pagamento.

## Validation and Acceptance

Na raiz, executar em ordem check-frontend, check-backend, check-postgres, check-all, git diff --check e audit --ci. Comparar com 189 frontend, 573 backend, 206 PostgreSQL, 216 erros e 94 avisos SDD. Verificar desktop e mobile em Chrome com build de produção e fixture HTTP local. Os harnesses de servidor validam separadamente as regressões reais da API.

## Outcomes & Retrospective

O encerramento funcional da FIN-005, no escopo sem recorrências, foi aprovado após harness, testes, verificação de navegador e gate documental. As provas formais de AC-708 e AC-709 e o fechamento da T-704 permanecem pendentes no SDD. A próxima entrega é FIN-006.

## Gate documental desta entrega

- [x] SPEC e produto descrevem o menu, os dois dashboards e os contratos.
- [x] T-704 registra escopo e dependências.
- [x] Plano registra decisões e a regressão de navegação.
- [x] Registrar evidências efetivas e limitações SDD.

## Evidências

Os cinco testes de dashboard cobrem rota anônima, período de Bahia, sete indicadores e resumo anual, cancelamento e recuperação de erro, os três cards executivos e o isolamento da consulta pecuária. O cenário de navegação preserva página e categoria, retoma a tentativa original de correção e confirma um pagamento antes de consultar o novo resultado do caixa.

O Chrome headless verificou em 390×844 e 1440×1000 o menu operado por Enter e Tab, submenu ativo, três cards no executivo, sete na visão geral, consulta anual sem mês e ausência de overflow horizontal. Foi usado o build de produção com fixture HTTP local. A primeira tentativa do roteiro visual não encontrou um título pecuário por causa da transformação para maiúsculas. A repetição com a busca ajustada passou sem mudança na aplicação. Capturas em `/tmp/fin57-390.png` e `/tmp/fin57-1440.png`. Log em `/tmp/fin57-browser.log`.

Validação isolada: `check-frontend.sh` aprovou 194 testes (+5 sobre os 189 do baseline: 167 Vitest e 27 Node), lint e build; `check-backend.sh` aprovou 573 testes; `check-postgres.sh` aprovou 206 testes, sem falhas nem ignorados. `check-all.sh` inicialmente teve três timeouts de 5 s nos testes do frontend durante outra validação em execução. A repetição sequencial aprovou todos os estágios, inclusive backend 573, frontend 194, lint, build e PostgreSQL 206, encerrando com código 0. A repetição precisou ser executada com acesso ao socket Docker Desktop; dentro do sandbox, `docker info` falhou com permissão negada. `git diff --check` passou. Auditoria `onp-spec audit --ci` executada, código 1: 215 erros e 94 avisos (baseline informado: 216 e 94). A redução de um erro corresponde ao mapeamento da nova implementação na T-704; as pendências restantes são globais. Não foram fabricadas provas: AC-708 e AC-709 não estão formalmente aprovados e T-704 permanece aberta.

Logs efetivos: `/tmp/fin57-front.log`, `/tmp/fin57-back.log`, `/tmp/fin57-pg.log`, `/tmp/fin57-all.log` (primeira execução), `/tmp/fin57-all-retry.log` (repetição bloqueada pelo acesso Docker do sandbox), `/tmp/fin57-all-escalated.log` (harness completo aprovado) e `/tmp/fin57-audit.log`.
