# FIN-006.2 — Homologação do frontend financeiro

Base `65df71c`, T-705. A matriz identifica os testes com a anotação de cada critério. As suítes exercitam componentes e rotas com transporte Axios controlado. A homologação com servidor e PostgreSQL reais pertence à FIN-006.3.

| Critério | Comportamento | Suítes frontend |
|---|---|---|
| AC-703 | Efetivação integral | financeiro-pendencias.test.tsx |
| AC-708 | Resultado por efetivação | financeiro-dashboard.test.tsx |
| AC-709 | Pendências e vencidos | financeiro-alteracoes.test.tsx, financeiro-pendencias.test.tsx, financeiro-dashboard.test.tsx |
| AC-710 | Histórico e períodos | financeiro-service.test.ts, financeiro-ui.test.tsx, financeiro-confirmacao.test.tsx, financeiro-pendencias.test.tsx |
| AC-716 | Acesso autenticado ao Financeiro | financeiro-ui.test.tsx |
| AC-717 | Dados financeiros reais | financeiro-ui.test.tsx |
| AC-718 | Filtros e paginação no servidor | financeiro-service.test.ts, financeiro-ui.test.tsx |
| AC-719 | Exclusão respeitada na leitura | financeiro-alteracoes.test.tsx (lista após DELETE e ajuste da última página). A exclusão na contagem do servidor é verificada no backend. |
| AC-720 | Carregamento e falhas recuperáveis | financeiro-service.test.ts, financeiro-ui.test.tsx |
| AC-721 | Proteção da rota e listagem | financeiro-service.test.ts, financeiro-ui.test.tsx |
| AC-722 | Acesso ao cadastro | financeiro-cadastro.test.tsx |
| AC-723 | Cadastro de despesa | financeiro-service.test.ts, financeiro-cadastro.test.tsx |
| AC-724 | Cadastro de receita | financeiro-cadastro.test.tsx |
| AC-725 | Validações financeiras | financeiro-cadastro.test.tsx |
| AC-726 | Situação e centro de custo | financeiro-service.test.ts, financeiro-cadastro.test.tsx |
| AC-727 | Proteção contra duplicidade | financeiro-service.test.ts, financeiro-cadastro.test.tsx |
| AC-728 | Atualização e recuperação | financeiro-service.test.ts, financeiro-cadastro.test.tsx |
| AC-729 | Pagamento de despesa | financeiro-confirmacao.test.tsx |
| AC-730 | Recebimento de receita | financeiro-confirmacao.test.tsx |
| AC-731 | Data e versão válidas | financeiro-confirmacao.test.tsx |
| AC-732 | Situação na listagem | financeiro-confirmacao.test.tsx |
| AC-733 | Reenvio seguro | financeiro-confirmacao.test.tsx |
| AC-734 | Atualização após conflito | financeiro-confirmacao.test.tsx |
| AC-735 | Cadastro incerto após reload | financeiro-confirmacao.test.tsx |
| AC-736 | Segurança da recuperação | financeiro-confirmacao.test.tsx |
| AC-737 | Acesso às ações | financeiro-ui.test.tsx, financeiro-alteracoes.test.tsx |
| AC-738 | Correção financeira | financeiro-service.test.ts, financeiro-alteracoes.test.tsx |
| AC-739 | Opcionais e invariantes | financeiro-alteracoes.test.tsx |
| AC-740 | Exclusão lógica | financeiro-service.test.ts, financeiro-alteracoes.test.tsx, financeiro-dashboard.test.tsx |
| AC-741 | Histórico auditável | financeiro-service.test.ts, financeiro-alteracoes.test.tsx |
| AC-742 | Concorrência | financeiro-alteracoes.test.tsx |
| AC-743 | Falhas e recuperação | financeiro-service.test.ts, financeiro-alteracoes.test.tsx, financeiro-dashboard.test.tsx |
| AC-744 | Ausência de regressões | financeiro-ui.test.tsx |

## Cobertura complementar

O cenário existente de PATCH incerto cobre a navegação entre submenus. A lacuna de DELETE foi coberta em financeiro-dashboard.test.tsx. O teste fecha o modal após perder a resposta, visita a visão geral, retorna e verifica motivo, contagem de requisições e identidade do payload no reenvio manual. Os testes de confirmação e cadastro verificam recuperação após reload conforme o contrato. client.test.js verifica encerramento da sessão por 401.

O procedimento verify com o reporter exitcode concede provas a critérios anotados a partir do sucesso global. A matriz registra a cobertura observada da interface. A T-705 continua aberta para a integração da FIN-006.3.

## Instabilidade e navegador

A primeira execução de check-frontend reproduziu o timeout no cenário de filtros recolhíveis e rascunho por aba (5.110 ms para o limite de 5.000 ms). Os outros 167 casos Vitest passaram, inclusive o novo caso de DELETE. O cenário passou a colar o UUID histórico, e a configuração do Vitest passou a usar até dois workers para reduzir contenção entre processos jsdom. O limite de tempo e as asserções foram preservados.

Chrome headless executou o build de produção com respostas HTTP locais em 390×844 e 1440×1000. As verificações cobriram setas nas abas, Tab e Enter no menu e filtros, retorno de foco após aplicação, consulta anual sem mês, três indicadores executivos, sete indicadores na visão geral e ausência de transbordamento horizontal. A avaliação de acessibilidade abrange os fluxos de teclado e foco exercitados.

## Resultado

As duas execuções completas do frontend após o ajuste passaram com 195 testes (27 Node e 168 Vitest), um a mais que o baseline. Lint e build passaram. Backend 573 e PostgreSQL 208 mantiveram os totais anteriores. check-all e git diff --check retornaram 0. audit --ci retornou 1 com os mesmos 215 erros e 94 avisos. Os cenários exercitados homologam funcionalmente a interface para a FIN-006.3. Nenhum defeito bloqueante de produto foi identificado.
