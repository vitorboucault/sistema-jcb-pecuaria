# FIN-006.3 — Homologação integrada do Financeiro

## Ambiente e reprodução

Na raiz do checkout, com Java 24, Node, Chrome e Docker disponíveis, executar:

```sh
./mvnw -q -DskipTests install
./mvnw -q -pl infra package spring-boot:repackage -DskipTests
(cd frontend && npm ci && npm run build)
node scripts/fin-006-3.mjs
```

O roteiro cria um contêiner PostgreSQL 17 com senha aleatória e porta local dinâmica, verifica que o schema public está vazio e inicia Spring em porta dinâmica com Flyway e credenciais exclusivas. O navegador abre o build React, autentica pelo formulário e recebe o JWT do backend. Um proxy local encaminha as requisições à aplicação. Para testar perda de resposta, o Chrome interrompe a entrega na fase de resposta, depois da execução real da operação. A aplicação reinicia usando o mesmo banco e segredo de assinatura. O roteiro encerra os processos e remove o contêiner. Para outro executável Chrome, definir CHROME_BIN.

O diretório temporário impresso no início contém as capturas PNG, os resultados das comparações entre tela, API e linhas SQL e o registro HTTP. Os corpos de autenticação e cabeçalhos de autorização ficam fora do registro.

## Execução de 01/12/2026

O arquivo de [evidências da execução](evidencias/fin-006-3.zip) contém os registros HTTP, as linhas SQL, as comparações por etapa e as capturas da interface. O cenário principal cadastrou e movimentou os dois lançamentos pelo navegador. Em cada etapa, os sete indicadores observados concordaram com os valores esperados, a resposta do resumo e os registros persistidos. Receitas e despesas vencidas permaneceram zeradas nesse cenário.

| Etapa | Recebido | Pago | Resultado | A receber | A pagar |
|---|---:|---:|---:|---:|---:|
| Cadastro | 0 | 0 | 0 | 1.500 | 500 |
| Recebimento | 1.500 | 0 | 1.500 | 0 | 500 |
| Pagamento | 1.500 | 500 | 1.000 | 0 | 0 |
| Correção | 1.500 | 600 | 900 | 0 | 0 |
| Exclusão e reinício | 1.500 | 0 | 1.500 | 0 | 0 |

O banco manteve duas linhas, com quatro eventos na despesa e dois na receita. Os reenvios manuais após perda das respostas de cadastro, recebimento e exclusão preservaram essas contagens. Os históricos de correção e exclusão foram abertos pela interface. Ao reiniciar o Spring, o roteiro verificou a igualdade dos dados financeiros e do histórico das duas linhas.

Após essa reconciliação, o roteiro criou lançamentos complementares pela API autenticada. Uma despesa de 10 com referência no mês anterior e pagamento no mês atual produziu caixa de 1.490 no mês e no ano, também conferido nos três indicadores executivos do mês. Quatro consultas verificaram a presença ou ausência dessa despesa nos dois meses pelas duas bases temporais. A aba de contas a pagar exibiu as quatro classificações de vencimento. Os filtros de despesa pendente e categoria ENERGIA retornaram 21 IDs distintos em duas páginas (20 e 1). Enquanto o formulário de edição estava aberto, outra requisição atualizou o valor para 2. O PATCH do navegador com a versão anterior recebeu 409 e preservou no banco o valor vencedor, uma nova versão e um único evento de correção.

Na preparação, o fechamento do socket pelo proxy permitiu ao Chrome repetir o POST. O roteiro passou a interromper a entrega no navegador após a resposta real. Outra execução precisou ajustar o seletor do botão Filtros para incluir o contador de filtros ativos. Ambas as ocorrências foram do roteiro. A execução arquivada completou todos os cenários.

## Validações finais

Após o cenário integrado, passaram em sequência check-backend (573 testes), check-frontend (195 testes, lint e build), check-postgres (208 testes), check-all e git diff --check. Os totais coincidem com o baseline. A auditoria SDD retornou código 1 com 215 erros e 94 avisos, também iguais ao baseline. FIN-006.3 está homologada funcionalmente. T-705 segue aberta e a próxima parcela é FIN-006.4.


## Complemento FIN-006.5 — 02/12/2026

A [consolidação final](fin-006-5-fechamento-financeiro.md) complementa este registro histórico. A nova execução real em [fin-006-5.zip](evidencias/fin-006-5.zip) contém 110 requisições e reconciliações de meses distintos, ano, outro exercício e vencidos positivos. Os reenvios com resposta perdida comparam payload, chave, identidade, versão e histórico. O novo teste PostgreSQL AC-715 compara diretamente receita operacional de 3.000 e margem de 250/ha antes e depois da receita manual de 3.000. Resultados de estabilidade, harness e situação formal encontram-se no plano FIN-006.5; recorrências seguem adiadas e T-705 não recebe fechamento formal automático.
