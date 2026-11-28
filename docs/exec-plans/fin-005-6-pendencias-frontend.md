# Acompanhar contas a pagar e a receber na página Financeiro

Este plano segue [.agents/PLANS.md](../../.agents/PLANS.md). Branch `feature/financeiro-core`, base `e0955a0`.

## Purpose / Big Picture

Separar as contas em aberto por tipo para facilitar o acompanhamento de vencimentos. Recolher os filtros também na listagem de lançamentos e conservar as escolhas quando o painel estiver fechado.

## Progress

- [x] Revisar os contratos da FIN-004.3 e a listagem da FIN-005.5.
- [x] Implementar abas, filtros recolhíveis, consulta de pendências e classificação.
- [x] Acrescentar cenários de pendências e adaptar as regressões ao painel.
- [x] Atualizar SPEC, produto e T-704.
- [x] Registrar evidências dos harnesses, do navegador e da auditoria.

## Context and Orientation

A rota autenticada `/financeiro` tem três abas. A lista geral usa `GET /api/v1/financeiro/lancamentos`. Contas a pagar e receber usam `GET /api/v1/financeiro/pendencias` com tipo fixo DESPESA ou RECEITA, paginação inicial 0 e tamanho 20. Cada aba começa global. Ano, mês, categoria, centro e UUID histórico seguem as mesmas validações dos lançamentos. Em pendências, Vencimento usa `vencidas=true`, `vencidas=false` ou ausência. A ordem das páginas vem do backend.

## Decision Log

O rascunho e o estado de abertura ficam em cada instância de FiltrosFinanceiros. Os painéis inativos e recolhidos permanecem montados para conservar os controles. Somente a aba ativa consulta a listagem. A troca cancela a listagem anterior e os centros que perderam contexto. Recolher o painel conserva o seletor montado e não inicia busca. Aplicar ou limpar consulta a página 0 e fecha os controles com foco no botão Filtros. A base de referência padrão e o tipo implícito das pendências ficam fora da contagem de filtros.

O dia civil vem de hojeFazenda em America/Bahia. A interface compara datas civis e classifica os vencimentos sem reordenar a resposta. Os modais e componentes de recuperação permanecem montados fora dos painéis. A confirmação de mutação recarrega a consulta ativa. A navegação nas abas usa foco único no grupo, setas, Home e End.

## Plan of Work

A página Financeiro guarda uma consulta por aba e compartilha a tabela, paginação, ações e modais. FiltrosFinanceiros alterna os campos conforme o tipo de pendência. O seletor de centros aceita suspender buscas de abas inativas. O serviço usa listarPendencias com Axios, JWT e AbortSignal. Os testes anteriores foram adaptados para abrir o painel e continuam validando as mesmas operações.

## Surprises & Discoveries

O valor booleano false precisa ser mantido na consulta e contado como filtro ativo. Painéis montados exigem delimitar os testes ao tabpanel ativo para as consultas com rótulos iguais.

## Validation and Acceptance

Executar na raiz, na ordem da SPEC, check-frontend, check-backend, check-postgres, check-all, git diff --check e a auditoria audit --ci. Comparar com 181 frontend, 573 backend, 206 PostgreSQL, 216 erros e 94 avisos SDD. No Chrome, verificar desktop e tela estreita, navegação de abas e foco no botão após aplicar. O ensaio visual usa fixture HTTP local. Os harnesses de backend e PostgreSQL validam separadamente as regressões da API.

## Outcomes & Retrospective

Os testes integram AC-703, AC-709 e AC-710 na interface. T-704 permanece pendente no motor. O dashboard FIN-005.7 e recorrências permanecem fora desta entrega.

## Gate documental desta entrega

- [x] SPEC e produto descrevem o contrato e os filtros recolhíveis nas três abas.
- [x] T-704 registra o incremento, dependências e próxima interface.
- [x] Plano registra decisões e cenários.
- [x] Registrar resultados efetivos e limitações SDD.

## Evidências

A suíte frontend acrescentou seis casos. Cobrem consulta global por tipo, troca por teclado, rascunho e contador, envio de false, estados de vencimento em Bahia, preservação de página e filtros, cancelamento e recuperação de pagamento e recebimento após trocar de aba. A regressão de alteração incerta também troca de aba antes de retomar a investigação.

O Chrome headless executou o build da aplicação com fixture HTTP local em 390×844 e 1440×1000. Verificou ausência de overflow horizontal da página, navegação nas abas por setas e nos controles por Tab, abertura e aplicação por Enter, foco devolvido ao botão Filtros, contador atualizado e consulta com vencidas=false. Reabrir o painel preservou o critério sem iniciar outro GET. Capturas em `/tmp/fin56-390.png` e `/tmp/fin56-1440.png`. Log em `/tmp/fin56-browser.log`.

Frontend passou com 187 testes (+6), lint e build. Logs dos harnesses e auditoria em `/tmp/fin56-{front,back,pg,all,audit}.log`.

Os comandos isolados passaram com código 0. Backend manteve 573 testes e PostgreSQL manteve 206, sem falhas, erros ou testes ignorados. A execução PostgreSQL usou o Docker Desktop com DOCKER_HOST apontando para o socket local e TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock. O harness completo repetiu 187 testes frontend, 573 backend e 206 PostgreSQL com código 0. O diff também passou.

A auditoria SDD retornou código 1, com 216 erros e 94 avisos, iguais ao baseline. AC-703, AC-709 e AC-710 têm testes executados e continuam sem prova formal registrada. T-704 permanece pendente. O gate documental foi atendido e a FIN-005.6 está pronta para revisão.

### Regressão de recarga após correção e exclusão

A correção de uma conta a pagar na página 2 confirma o PATCH e recarrega somente a página 2 de pendências, com tipo, categoria e centro de custo preservados. A exclusão da única conta a receber da página 2 confirma o DELETE, consulta novamente a página 2 e recua para a página 1 com os mesmos critérios. O histórico da conta excluída continua acessível. Os dois casos passaram na execução focada.

O harness completo passou com 189 testes frontend, 573 backend e 206 PostgreSQL, além de lint e build. A primeira execução teve dois timeouts em testes existentes de filtros, que passaram na repetição. O diff passou e o audit retornou código 1 com 216 erros e 94 avisos, iguais ao baseline. Logs em `/tmp/fin56-recarga-all-primeira.log`, `/tmp/fin56-recarga-all.log` e `/tmp/fin56-recarga-audit.log`.
