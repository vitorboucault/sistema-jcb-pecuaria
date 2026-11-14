# Disponibilizar a página Financeiro com listagem real

Este documento segue `.agents/PLANS.md` e é mantido durante a execução. Trabalho local sequencial na branch `feature/financeiro-core`, sem commit, PR ou merge.

## Purpose / Big Picture

O produtor acessará `/financeiro` pelo menu, verá receitas e despesas já cadastradas, filtrará tipo/situação e navegará por páginas. O navegador usará o cliente Axios com JWT e consultará somente a página necessária. Nenhum cadastro, confirmação, edição ou exclusão será adicionado à interface.

## Progress

- [x] (2026-11-13) Ler documentos obrigatórios na ordem e inspecionar Rebanho, autenticação, paginação, persistência e testes; árvore inicial limpa.
- [x] Adicionar contrato da porta, caso de uso e endpoint GET paginado de ativos.
- [x] (2026-11-13) Criar página responsiva, menu, rota protegida e serviço tipado.
- [x] (2026-11-13) Cobrir critérios AC-716–AC-721 (AC-01–AC-06 da solicitação) com Mockito, HTTP/PostgreSQL e componentes/serviço.
- [x] (2026-11-13) Executar harness e auditoria, revisar diff e registrar evidências reais.
- [ ] Fechar o gate SDD integral aplicável; auditoria global ainda retorna 193 erros/94 avisos, incluindo critérios anteriores/futuros e provas não registradas.

## Surprises & Discoveries

O primeiro teste anônimo usou um seletor Entrar que não corresponde ao botão existente Acessar Fazenda; corrigido somente o teste. O npm ci do harness levou mais tempo por consultas ao registro, mas concluiu com sucesso. Portas locais de prévia e Chrome foram bloqueadas pelo sandbox; a verificação foi repetida com aprovação, sem enfraquecer os testes.

A página Rebanho é responsiva, mas o layout comum mantém barra lateral de largura fixa em mobile. A adaptação mínima autorizada em MainLayout será empilhar o menu em telas pequenas e usar navegação horizontal com rolagem; desktop mantém barra lateral. O contrato Pagina TypeScript já está no módulo Rebanho: será importado como tipo para evitar duplicá-lo ou refatorar outro módulo.

## Decision Log

Em 2026-11-13, a listagem usa `pagina=0`, `tamanho=20` por padrão (1–100), filtros opcionais `tipo` RECEITA/DESPESA e `situacao` PENDENTE/EFETIVADO. Ordenação fixa por dataTransacao DESC e id ASC; removidos logicamente são sempre ignorados. A consulta Spring Data executa filtro, limite e contagem no banco. Não inclui período, resumo ou geração de recorrências, pois a entrega foi explicitamente antecipada e limitada à leitura simples.

O frontend mantém apenas uma página de dados e substitui a página inteira a cada consulta. Alterar filtro redefine a página para zero atomicamente. AbortController e descarte de respostas antigas evitam sobreposição de requisições. Datas ISO são formatadas como data civil sem conversão para UTC; valores usam BRL. Pago/Recebido é apenas a tradução visual da situação existente.

Os IDs curtos da solicitação serão rastreados como AC-716–AC-721 no arquivo de SPEC existente, evitando colisão com critérios globais. T-706 descreve exclusivamente esta entrega. A feature maior continua pendente por suas etapas restantes. O plano não invoca execução headless nem delegação.

## Outcomes & Retrospective

Página e listagem implementadas e validadas. check-backend e check-frontend passaram isoladamente; check-postgres passou isoladamente e pelo harness. check-all saiu 0 com 436 testes backend, 73 frontend, lint/build e 122 PostgreSQL, sem skips/falhas. git diff --check aprovado, assim como whitespace dos arquivos novos. Chrome headless conferiu build real em desktop 1440×1000 e mobile 390×844 sem overflow da página; filtro de receitas funcionou. Essa conferência usa fixture local explicitamente distinta da prova PostgreSQL real. Auditoria SDD saiu 1 (193 erros/94 avisos globais); nenhum PASS integral foi atribuído a critérios futuros/parciais. Comportamento desta entrega aprovado; gate formal e feature maior permanecem pendentes.

## Context and Orientation

A interface existente está em `frontend/src/features/rebanho/pages/RebanhoPage.tsx`, a navegação em `frontend/src/routes.tsx` e `frontend/src/shared/components/MainLayout.tsx`. O cliente compartilhado `frontend/src/shared/api/client.ts` já injeta JWT e redireciona 401. O contrato `Pagina<T>` usa conteudo/numeroPagina/tamanhoPagina/totalElementos/totalPaginas, tanto em Java quanto TypeScript. LancamentoFinanceiroRepository é a porta pura, LancamentoFinanceiroRepositoryImpl implementa persistência na única entidade DespesaEntity da tabela transacao_financeira. FinanceiroController já cadastra, consulta UUID e altera lançamentos; apenas adicionar GET da coleção.

## Plan of Work

Em core/domain/repository adicionar listar com filtros tipados; em usecase/financeiro criar ListarLancamentosFinanceirosUseCase que valida limites e delega. Em infra/persistence adicionar consulta de ativos com filtros e Pageable no SpringDataDespesaRepository; o adaptador converte uma única página para o domínio. Em application/rest/FinanceiroController receber parâmetros e converter para o DTO de resposta já existente.

Criar types/api/pages em frontend/src/features/financeiro; registrar a rota filha protegida e o menu comum. Apresentar cabeçalho escuro, filtros com rótulos acessíveis, tabela com rolagem horizontal limitada ao conteúdo, valor em BRL e situação textual. Carregamento, vazio e erro são estados mutuamente exclusivos; erro permite tentar novamente sem anunciar vazio ou dados desatualizados como atuais. Testar a página real e serviço com transporte Axios controlado, e proteção pela rota real com AuthProvider.

## Concrete Steps

Na raiz `/Users/vbcripto/repositorios/sistemajcb`, executar `./scripts/check-backend.sh`, `./scripts/check-frontend.sh`, `./scripts/check-postgres.sh`, `./scripts/check-all.sh`, `git diff --check` e `node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci`. Docker é necessário para PostgreSQL; nenhuma falha será convertida em skip. Manter logs em /tmp e resumir contagens reais neste plano e nas tarefas.

## Validation and Acceptance

Mockito comprova limites de paginação e encaminhamento dos filtros. Os novos testes em FinanceiroHttpTest são herdados por FinanceiroHttpPostgresIT, já incluído no script PostgreSQL. Inserir dados em datas e UUIDs conhecidos, excluir um, navegar páginas, combinar filtros, verificar valores/categorias/datas e comparar snapshots antes/depois para garantir leitura sem escrita. Falta de JWT, token expirado/inválido devem negar acesso.

Vitest/Testing Library renderiza rota autenticada e página, confere os quatro pares tipo/situação, datas sem mudança de dia, limites dos botões, filtros que reiniciam a página, recuperação de rede, respostas fora de ordem e sessão ausente. Testes com adaptador Axios real conferem URL, parâmetros e JWT. Manualmente, iniciar backend com as variáveis descritas no README e `npm run dev` em frontend, autenticar e selecionar Financeiro: deve listar registros do mesmo banco, ou informar vazio sem fabricar dados.

## Idempotence and Recovery

Somente leitura no endpoint e nenhuma migration. Testes usam rollback ou bancos descartáveis. Repetir harness não altera bancos de uso real. Desmontar a página cancela solicitações; reabrir ou recarregar apenas consulta novamente. Não mudar comportamento dos endpoints financeiros anteriores nem do Rebanho.

## Interfaces and Dependencies

Usar React, React Router, Axios, Lucide e Tailwind existentes. Não instalar pacotes. O domínio permanece sem Spring; paginação Spring Data fica somente em infra. O caso de uso retorna Pagina<LancamentoFinanceiro>, e o controller retorna Pagina<LancamentoFinanceiroResponse>. O serviço frontend recebe página/tamanho/tipo/situação e signal opcional e retorna a página, sem buscar outras páginas automaticamente.

## Artifacts and Notes

Logs temporários em /tmp/fin51-{backend,frontend,postgres,all,audit,browser}.log; imagens desktop/mobile em /tmp/fin51-desktop.png e /tmp/fin51-mobile.png. Resultados detalhados por critério estão em .spec/features/financeiro-essencial/tasks.md. Migrations e módulos de negócio anteriores não foram alterados.

Arquivos da entrega:

    .spec/features/financeiro-essencial/spec.md
    .spec/features/financeiro-essencial/tasks.md
    application/src/main/java/com/br/application/rest/FinanceiroController.java
    core/src/main/java/com/br/core/domain/repository/LancamentoFinanceiroRepository.java
    docs/exec-plans/fin-005-1-listagem.md
    docs/product/financeiro.md
    frontend/src/features/financeiro/api/financeiroService.ts
    frontend/src/features/financeiro/pages/FinanceiroPage.tsx
    frontend/src/features/financeiro/types/index.ts
    frontend/src/routes.tsx
    frontend/src/shared/components/MainLayout.tsx
    frontend/tests/financeiro-service.test.ts
    frontend/tests/financeiro-ui.test.tsx
    infra/src/main/java/com/br/infra/persistence/adapter/LancamentoFinanceiroRepositoryImpl.java
    infra/src/main/java/com/br/infra/persistence/repository/SpringDataDespesaRepository.java
    infra/src/test/java/com/br/infra/financeiro/FinanceiroHttpTest.java
    usecase/src/main/java/com/br/usecase/financeiro/ListarLancamentosFinanceirosUseCase.java
    usecase/src/test/java/com/br/usecase/financeiro/ListarLancamentosFinanceirosUseCaseTest.java

Revisão final em 2026-11-13: registrar testes finais, conferir desktop/mobile e explicitar a pendência do gate SDD sem declarar a feature maior concluída.
