# Arquitetura de Banco de Dados - Sistema JCB Pecuária

O Sistema JCB utiliza o **PostgreSQL** como banco de dados relacional principal em ambientes de desenvolvimento e produção, e **H2** (em modo de compatibilidade PostgreSQL) durante a execução de testes automatizados.

---

## 1. Controle de Versão com Flyway

O versionamento do esquema é gerenciado exclusivamente pelo **Flyway**.

- **Localização dos scripts**: `infra/src/main/resources/db/migration/`
- **Padrão de nomenclatura**: `V<Versão>__<Descricao_Em_Snake_Case>.sql` (exemplo: `V5__Create_Tabela_Venda_Animal.sql`).

### Regra Inviolável de Imutabilidade
> [!IMPORTANT]
> **Migrations do Flyway são estritamente imutáveis.**
> Uma vez que um arquivo `V<N>__*.sql` tenha sido commitado ou aplicado em qualquer ambiente, ele **NUNCA** deve ser alterado ou renomeado. Qualquer modificação, correção de tipo, acréscimo de coluna, exclusão ou criação de índice deve ser feita através de uma **nova migration** sequencial (`V<N+1>__*.sql`).

---

## 2. Histórico Atual de Migrações

1. `V1__Create_Table.sql`: Tabelas base (`animal`, `lote`, `pesagem`, `usuario`).
2. `V2__Create_Tabelas_Reproducao.sql`: Tabelas de controle reprodutivo e inseminação.
3. `V3__Create_Tabelas_Parto_Desmame.sql`: Eventos de parto e desmame.
4. `V4__Create_Tabela_Movimentacao_Lote.sql`: Arquivo histórico comentado; a tabela `movimentacao_lote`, criada na V1, representa lotes em pastos, não animais entre lotes.
5. `V5__Create_Tabela_Venda_Animal.sql`: Registro de vendas e comercialização de animais.
6. `V6__Create_Tabela_Fornecimento_Racao.sql`: Registro de alimentação e suplementação por lote.
7. `V7__Add_Data_Morte_Animal.sql`: Inclusão de `data_morte` na tabela de animais para suporte a baixas e reversões.
8. `V8__Add_Origem_Pesagem.sql`: Inclusão da coluna `origem` em `pesagem` (`CADASTRO_INICIAL`, `OPERACIONAL`).
9. `V9__Add_Origem_Animal.sql`: Origem persistida do animal (`COMPRA`, `NASCIMENTO`, `DESCONHECIDO`), com fallback legado `DESCONHECIDO` e constraint de valores permitidos.
10. `V10__Create_Aquisicao_Animal.sql`: Dados econômicos históricos opcionais da aquisição do animal, com unicidade por animal, valor positivo, ao menos um dado conhecido e FK com `ON DELETE CASCADE`.
11. `V11__Allow_Null_Data_Nascimento_Animal.sql`: Permite `NULL` em `animal.data_nascimento` para animais históricos cujo nascimento é desconhecido, preservando as datas já existentes.

12. `V12__Evolve_Transacao_Financeira.sql`: Descrição e situação obrigatórias, vencimento, efetivação, origem operacional, constraints de situação/origem e índices financeiros.
13. `V13__Add_Financeiro_Auditoria_Versao.sql`: Versão, chave de operação única, exclusão lógica, autoria/instantes e histórico JSONB; índice de lançamentos ativos.

---

## 3. Convenções de Modelagem e Nomenclatura

- **Identificadores (Chaves Primárias)**: Utilizar `UUID` como chave primária (`id UUID PRIMARY KEY`).
- **Nomenclatura**: Tabelas e colunas em `snake_case` (ex: `data_nascimento`, `peso_venda`).
- **Chaves Estrangeiras**: Criar restrições com prefixo explícito `fk_<tabela_origem>_<tabela_destino>` e índices nas colunas de relacionamento.
- **Enums**: Mapeados como `VARCHAR(30)` ou `VARCHAR(50)`, correspondendo fielmente aos nomes dos enums em Java no `core`.
- **Aquisição histórica**: `aquisicao_animal` é separada de `animal` e de `transacao_financeira`; representa custo conhecido do animal, não uma movimentação de caixa atual.


## 4. Integridade financeira e homologação

`transacao_financeira` continua compartilhada com despesas operacionais. `DespesaRepository` restringe suas leituras a despesas ativas por referência e tipo de centro. Receitas financeiras manuais não integram `venda_animal` nem os indicadores produtivos de receita e margem por hectare. Exclusão financeira é lógica, conserva a linha e seu histórico JSONB; o centro polimórfico pode preservar uma referência histórica sem entidade pecuária ativa.

A [FIN-006.5](../exec-plans/fin-006-5-fechamento-financeiro.md) complementa os testes PostgreSQL com uma venda de 3.000, despesas de 500 e área de 10 hectares: a receita manual de 3.000 não muda receita operacional nem margem de 250/ha. O roteiro real cria PostgreSQL 17 vazio, aplica Flyway, reconcilia resumo mensal/anual e vencidos com SQL e verifica a preservação após reiniciar o backend. Reenvios idempotentes mantêm linha, versão e eventos. Nenhuma migration foi alterada nesta homologação; recorrências permanecem fora do schema implementado.
