# Aplicar filtros avançados na página Financeiro

Este plano segue [.agents/PLANS.md](../../.agents/PLANS.md). Branch `feature/financeiro-core`, base `b916082`.

## Purpose / Big Picture

Filtrar os lançamentos financeiros na interface por ano, mês, base temporal, tipo, situação, categoria, centro de custo e referência. O produtor pode revisar as escolhas antes de consultar e continua usando as operações financeiras sobre a lista filtrada.

## Progress

- [x] Revisar os contratos da FIN-004 e os fluxos da FIN-005.1 a FIN-005.4.
- [x] Separar edição e aplicação de filtros e adaptar o seletor de centros.
- [x] Adicionar testes de interface, serviço e recarga após mutações.
- [x] Atualizar SPEC, produto e T-704.
- [x] Registrar a verificação em navegador, os harnesses e a auditoria.

## Context and Orientation

A rota autenticada `/financeiro` abre na página 0 do GET `/api/v1/financeiro/lancamentos` com tamanho 20. A FIN-004.1 define os filtros temporais e a FIN-004.2 os filtros por categoria e centro. A FIN-004.5 validou esses contratos. A interface mantém a página recebida da API. Na base de efetivação inclui a coluna Efetivação ao lado de Referência.

## Decision Log

`FiltrosFinanceiros` edita um rascunho e emite critérios validados ao aplicar. A página mantém a consulta aplicada, a página e o contador de recarga. O contador fica fora dos parâmetros enviados pelo Axios. Aplicar ou limpar reinicia a página. Paginação, atualização e sucesso após mutação conservam os critérios aplicados. Se a página deixar de existir, a consulta é refeita na última página disponível.

Ano vazio restaura a consulta sem período. Mês e base exigem ano entre 1 e 9999. A base padrão é referência. Categoria incompatível é limpa ao trocar tipo. Trocar tipo de centro limpa a referência e remonta o seletor na primeira página. O modo histórico aceita UUID canônico e separa essa entrada da seleção paginada. O seletor gera um identificador HTML por instância e a opção “Todos os registros” vale para o filtro. Cadastro e correção conservam suas validações.

## Plan of Work

Os tipos de consulta incluem os filtros novos. `FinanceiroPage` delega os controles a `FiltrosFinanceiros` e conserva a recarga e o descarte de respostas antigas. `CentroFinanceiroSelect` reutiliza as buscas paginadas existentes e cancela a busca quando desmontado. A consulta usa `financeiroService.listar` com o JWT e AbortSignal existentes. Os mecanismos de recuperação da FIN-005.1 a FIN-005.4 seguem em seus componentes.

## Surprises & Discoveries

Tipo e situação eram aplicados imediatamente. Os testes existentes agora acionam Aplicar filtros e verificam a mesma paginação, o cancelamento e a recarga sob o novo contrato. O transporte Axios nos testes permite verificar os parâmetros realmente enviados e o resultado diante de falhas da lista após sucesso da mutação.

## Validation and Acceptance

Na raiz do repositório, executar em ordem:

    ./scripts/check-frontend.sh
    ./scripts/check-backend.sh
    ./scripts/check-postgres.sh
    ./scripts/check-all.sh
    git diff --check
    node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci

Comparar com os baselines de 573 testes backend, 175 frontend, 206 PostgreSQL, 216 erros SDD e 94 avisos. Validar no navegador em tela estreita e desktop o layout dos filtros, a navegação por Tab e a aplicação pelo teclado. A UI usa fixture HTTP para esse ensaio. Os harnesses de backend e PostgreSQL validam separadamente as regressões da API.

## Outcomes & Retrospective

A FIN-005.5 verifica na interface a integração de AC-710. A evidência funcional é separada da prova formal no motor. A T-704 permanece pendente e a próxima entrega é FIN-005.6.

## Gate documental desta entrega

- [x] SPEC e produto descrevem os filtros, o contrato e a consulta aplicada.
- [x] T-704 vincula a entrega, arquivos e próximas interfaces.
- [x] Plano registra decisões, cenários e a sequência de validação.
- [x] Registrar resultados, limitações SDD e revisão final de consistência.

## Evidências

A execução focada aprovou 123 testes financeiros em cinco arquivos. A suíte acrescenta quatro casos de interface, um de serialização Axios e um de confirmação de recebimento. Os testes adaptados conferem recarga e preservação dos filtros após cadastro, pagamento, recebimento, correção e exclusão.

No Chrome headless, o build de produção foi servido com uma fixture HTTP local. Em 390×844 e 1440×1000, a grade exibiu uma e quatro colunas respectivamente, sem overflow horizontal da página. A navegação por Tab alcançou os controles, pulou mês e base enquanto desabilitados e os incluiu após preencher o ano. Enter em Aplicar filtros enviou a consulta por efetivação, e a tabela mostrou referência e efetivação. Capturas temporárias em `/tmp/fin55-390.png` e `/tmp/fin55-1440.png`. Registro do ensaio em `/tmp/fin55-browser.log`.

Os comandos isolados retornaram código 0. Frontend aprovou 181 testes (+6), incluídos 27 casos Node e 154 Vitest, além de lint e build. Backend manteve 573 testes, e PostgreSQL manteve 206. Backend e PostgreSQL tiveram zero falhas, erros e testes ignorados. A execução PostgreSQL usou Docker Desktop com `DOCKER_HOST` apontado para o socket local e `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`. Logs dos harnesses e da auditoria em `/tmp/fin55-{front,back,pg,all,audit}.log`.

O harness completo repetiu as três suítes com código 0. `git diff --check` retornou 0. A auditoria SDD retornou 1 com 216 erros e 94 avisos, iguais ao baseline. O AC-710 tem testes anotados executados e permanece sem prova formal registrada no motor. O gate documental foi atendido e a FIN-005.5 está pronta para revisão. T-704 permanece pendente no SDD.
