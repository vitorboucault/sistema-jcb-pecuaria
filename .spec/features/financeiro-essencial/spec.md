# Spec: Financeiro Essencial — FIN-001

> feature: financeiro-essencial
> status: rascunho

## Objetivo e escopo

Permitir ao produtor cadastrar contas fixas uma vez, registrar despesas avulsas e receitas, confirmar operações integrais e consultar resultados mensais e anuais. FIN-001 definiu os contratos; FIN-002.1 e FIN-002.2 implementam domínio e persistência; FIN-002.3 implementa cadastro/consulta por UUID e validação de centros. FIN-002.4 acrescenta confirmação integral de pagamento/recebimento; FIN-002.5 entrega correção/exclusão, auditoria e idempotência. FIN-004.1–004.5 implementa consultas, filtros, pendências, resumo e validação integrada. FIN-005.1–005.7 entrega as interfaces operacionais e dashboards não recorrentes, incluindo recuperação das tentativas. A FIN-003 (recorrências) permanece no backlog. A FIN-005 foi concluída funcionalmente no escopo sem recorrências; o status SDD permanece rascunho e a T-704 formalmente pendente porque os critérios integrais ainda não têm implementação e prova completa.

O MVP abrange lançamentos manuais, recorrências mensais de despesas, duas situações operacionais, vencimentos opcionais, histórico e correções. Não cria exercícios separados nem um saldo bancário.

## Implementação atual

- V1 criou `transacao_financeira`: UUID, tipo, `data_transacao`, `NUMERIC(12,2)`, categoria e centro de custo polimórfico. V12 acrescentou descrição, situação, vencimento, efetivação e origem; V13 acrescentou versão, chave, exclusão lógica e auditoria. Recorrências não estão implementadas.
- `LancamentoFinanceiro` e sua persistência salvam e recuperam receitas e despesas com todos os campos financeiros. `DespesaRepository` atende compras e consultas de despesas; o mapper preserva a descrição e novos lançamentos operacionais iniciam PENDENTE.
- `DespesaController` expõe GET paginado; o método de criação não possui `@PostMapping`. DELETE `/{id}/estornar` retorna 501. Não documentar essas operações como disponíveis.
- Somatório, paginação e consultas da porta Despesa filtram DESPESA. Consultas por lote e animal também filtram o tipo do centro, evitando misturar receitas ou centros de tipos distintos.
- Compra operacional com valor gera uma despesa COMPRA_ANIMAL/ANIMAL na mesma transação; sem valor não gera. Os testes de `RegistrarCompraAnimalUseCaseTest` preservam esse contrato. Aquisição histórica (V10, cadastro inicial) não gera despesa.
- `ExcluirAnimalUseCase` remove logicamente despesas iniciais COMPRA_ANIMAL por `DespesaRepository.excluirPorId`, preservando o fluxo pecuário e registrando motivo e autor na mesma transação desde FIN-002.5. O centro polimórfico histórico pode apontar para animal depois excluído; sua validade é exigida no cadastro ou alteração do vínculo, sem apagar a auditoria histórica.
- Venda atual é individual, registrada em `venda_animal` (V5), marca animal VENDIDO e limpa seu lote; não cria receita financeira. `VendaController` recebe um animal e o usecase retorna o ID do animal, apesar do nome local vendaId. Não alterar esse contrato nesta entrega.
- Custo por arroba e desembolso por cabeça/mês usam despesas por ocorrência; margem bruta/hectare usa vendas pecuárias e essas despesas. São indicadores produtivos, diferentes do novo resultado financeiro por efetivação.

Premissa confirmada pelo usuário em 2026-10-13: o financeiro começa do zero, sem transações antigas. A V12 versionada exige descrição e situação de todos os lançamentos. Não há marcador, leitura ou classificação especial de legado financeiro.

## Histórias e critérios de aceitação

### US-700 — Registrar receitas e despesas
Como produtor, quero registrar gastos e receitas para organizar minhas obrigações e entradas.

#### AC-700 — Lançamento válido
- **Dado** descrição não vazia, valor positivo com até duas casas decimais, categoria compatível e data de referência
- **Quando** registrar receita ou despesa pendente
- **Então** persistirá um lançamento com UUID, sem data efetiva, e descrição preservada após leitura.

#### AC-701 — Invariantes e centros de custo
- **Dado** valor nulo, zero, negativo, maior que 9.999.999.999,99, fração de centavo, categoria incompatível ou referência de centro inexistente
- **Quando** registrar ou corrigir
- **Então** rejeitará sem persistir; GERAL não terá referência e ANIMAL, LOTE ou PASTO exigirão referência válida.

#### AC-702 — Reenvio sem duplicação
- **Dado** uma chave de operação já utilizada
- **Quando** repetir o mesmo cadastro, inclusive concorrentemente
- **Então** retornará o mesmo lançamento; conteúdo diferente com a mesma chave será conflito, enquanto chaves distintas permitirão despesas legitimamente iguais.

### US-701 — Confirmar pagamento ou recebimento
Como produtor, quero confirmar o movimento integral para distinguir obrigações de dinheiro movimentado.

#### AC-703 — Efetivação integral
- **Dado** um lançamento pendente de 100,00
- **Quando** confirmar a operação com data efetiva não futura
- **Então** ficará EFETIVADO por 100,00, exibindo Pago para despesa ou Recebido para receita; confirmação não aceitará valor parcial.

#### AC-704 — Repetição e tipo
- **Dado** um lançamento já efetivado ou uma receita enviada à ação de pagar
- **Quando** confirmar novamente
- **Então** a mesma data será resposta idempotente sem nova movimentação; data diferente ou ação incompatível retornará conflito.

### US-702 — Gerar contas fixas mensais
Como produtor, quero cadastrar salário, energia, internet e água uma vez para obter contas independentes por mês.

#### AC-705 — Geração independente
- **Dado** recorrência de despesa vigente entre janeiro e março de 2026, valor base 200,00
- **Quando** gerar esse intervalo
- **Então** criará três despesas pendentes, uma por competência; corrigir fevereiro para 230,00 ou pagá-lo não alterará janeiro, março ou a recorrência.

#### AC-706 — Unicidade e exclusão
- **Dado** mês já gerado, inclusive com lançamento excluído logicamente
- **Quando** repetir ou concorrer na geração
- **Então** não criará outro lançamento para a mesma recorrência e competência; a exclusão não permitirá recriação automática.

#### AC-707 — Limites de calendário e encerramento
- **Dado** vencimento no dia 31 e recorrência iniciada em janeiro e encerrada em fevereiro de 2028
- **Quando** gerar janeiro a março
- **Então** vencerá em 31/01 e 29/02, não gerará março e preservará os lançamentos já existentes.

### US-703 — Consultar mês, ano e pendências
Como produtor, quero comparar o que paguei e recebi e acompanhar contas ainda abertas.

#### AC-708 — Resultado por efetivação
- **Dado** despesa referenciada em dezembro de 2026 paga em janeiro de 2027 por 100,00, receita recebida em janeiro por 300,00 e despesa pendente de 50,00
- **Quando** consultar janeiro de 2027 ou o ano de 2027
- **Então** terá receitas recebidas 300,00, despesas pagas 100,00 e resultado 200,00; a pendência não reduzirá o resultado e a despesa paga não comporá o caixa de dezembro.

#### AC-709 — Pendências e vencidos
- **Dado** obrigações pendentes com referência no período, uma vencida ontem, outra vencendo hoje e outra sem vencimento
- **Quando** consultar pendências na data de hoje
- **Então** todas integrarão pendências, apenas a primeira será vencida e obrigações antigas poderão ser consultadas sem restringir a referência ao mês atual.

#### AC-710 — Histórico e períodos
- **Dado** lançamentos em 2026, 2027 e 2028
- **Quando** filtrar por referência ou efetivação, ano e mês opcional
- **Então** usará o primeiro e último dia do período inclusivamente, paginação estável e filtros por tipo, categoria, situação e centro; mês inválido será rejeitado e período sem registros terá totais zero.

### US-704 — Corrigir e excluir com rastreabilidade
Como produtor, quero corrigir enganos sem apagar a evidência das alterações.

#### AC-711 — Auditoria e concorrência
- **Dado** lançamento pendente ou efetivado e versão vigente
- **Quando** corrigir valor, descrição, categoria ou datas, ou excluir com motivo
- **Então** registrará autor autenticado, instante, motivo e valores anteriores/novos, excluirá logicamente e recalculará os totais; versão desatualizada será conflito e nada será perdido silenciosamente.

### US-705 — Inicializar o financeiro e preservar operações pecuárias
Como produtor, quero iniciar o financeiro com dados completos e preservar as operações pecuárias sem duplicações.

#### AC-712 — Inicialização sem transações antigas
- **Dado** banco sem transações financeiras preexistentes
- **Quando** aplicar as migrations e persistir novos lançamentos
- **Então** a tabela receberá os campos financeiros sem criar lançamentos artificiais; descrição e situação serão obrigatórias e a situação será consistente com a data de efetivação, sem tratamento especial de legado.

#### AC-713 — Isolamento das consultas de despesas
- **Dado** despesas e receitas na mesma tabela, centros de tipos diferentes e registros excluídos
- **Quando** consultar DespesaRepository e indicadores produtivos
- **Então** retornará apenas despesas não excluídas e centros do tipo correto, por data de referência independentemente da situação, usando os valores dos lançamentos de despesas do período.

#### AC-714 — Compra e aquisição histórica
- **Dado** compra operacional com valor ou cadastro de aquisição histórica
- **Quando** executar os respectivos fluxos
- **Então** compra gerará exatamente uma despesa vinculada ao animal, sem presumir pagamento, e cadastro histórico não gerará lançamento financeiro; compra sem valor continuará sem despesa.

#### AC-715 — Venda separada no MVP
- **Dado** venda individual atual e receita manual de venda de animais
- **Quando** registrar cada operação
- **Então** a venda continuará sem receita automática, a receita manual não alterará animais nem lotes, e indicadores de venda não somarão novamente essa receita manual.

### US-706 — Visualizar lançamentos financeiros (FIN-005.1)
Como produtor, quero acessar o Financeiro, filtrar receitas e despesas e navegar pelos lançamentos reais sem alterar os registros.

Esta entrega antecipa somente a estrutura e listagem da FIN-005; não depende de recorrências ou resumos ainda não entregues. Mapeamento da solicitação: AC-01→AC-716, AC-02→AC-717, AC-03→AC-718, AC-04→AC-719, AC-05→AC-720, AC-06→AC-721.

#### AC-716 — Acesso autenticado ao Financeiro
- **Dado** um usuário autenticado
- **Quando** acessar /financeiro diretamente ou selecionar Financeiro no menu
- **Então** verá a página Financeiro no layout atual, utilizável em desktop e mobile.

#### AC-717 — Dados financeiros reais
- **Dado** receitas e despesas cadastradas no banco
- **Quando** carregar a página
- **Então** verá descrição, valor em reais, tipo, categoria, data civil de referência e situação Pendente/Pago/Recebido conforme o tipo; banco vazio terá mensagem própria sem dados simulados.

#### AC-718 — Filtros e paginação no servidor
- **Dado** lançamentos em datas diferentes e outros com mesma referência
- **Quando** filtrar tipo e situação ou mudar página
- **Então** consultará uma única página no servidor, combinará filtros, ordenará por referência decrescente e UUID crescente sem duplicação entre páginas; mudar filtro reinicia na página zero e respostas antigas não substituem a consulta atual. Página negativa e tamanho fora de 1–100 são rejeitados com 400.

#### AC-719 — Exclusão respeitada na leitura
- **Dado** lançamentos ativos e excluídos logicamente
- **Quando** listar com ou sem filtros
- **Então** somente ativos aparecerão no conteúdo, contagem e total de páginas, sem modificar os registros.

#### AC-720 — Carregamento e falhas recuperáveis
- **Dado** consulta em andamento ou falha de comunicação
- **Quando** abrir, filtrar ou atualizar a página
- **Então** exibirá carregamento ou mensagem de erro acessível com tentativa de recarregamento; não apresentará lista vazia nem dados anteriores como resposta atual durante falha/carga. Resposta válida vazia exibirá mensagem de ausência de lançamentos.

#### AC-721 — Proteção da rota e listagem
- **Dado** ausência de sessão ou JWT inválido/expirado
- **Quando** acessar a página ou GET da coleção
- **Então** a rota usará a proteção existente e a API rejeitará com 401; o serviço reutilizará o Axios compartilhado com JWT sem desativar segurança.

### US-707 — Cadastrar lançamentos pela interface (FIN-005.2)
Como produtor autenticado, quero cadastrar receitas e despesas no Financeiro e receber confirmação sem duplicações por reenvio.

#### AC-722 — Acesso ao cadastro
- **Dado** um usuário autenticado na página Financeiro
- **Quando** clicar em Novo lançamento
- **Então** o formulário responsivo será exibido; fechar/cancelar antes de enviar não cadastrará nada.

#### AC-723 — Cadastro de despesa
- **Dado** formulário válido de despesa
- **Quando** salvar
- **Então** enviará os campos do contrato e chaveOperacao ao POST financeiro autenticado, confirmando apenas após resposta 201/200 com UUID.

#### AC-724 — Cadastro de receita
- **Dado** formulário válido de receita
- **Quando** salvar
- **Então** a API confirmará receita sem chamada a venda pecuária ou alteração de Rebanho.

#### AC-725 — Validações financeiras
- **Dado** descrição/categoria/referência ausente, valor inválido ou dados condicionais inválidos
- **Quando** salvar
- **Então** impedirá o envio e apresentará erros objetivos, sem substituir as invariantes do backend por novas regras.

#### AC-726 — Situação e centro de custo
- **Dado** lançamento pendente ou efetivado e centro existente
- **Quando** preencher e salvar
- **Então** GERAL será padrão sem referência, os demais terão seleção paginada por nome/brinco; categoria acompanhará tipo, pendente terá data efetiva null e efetivado exigirá data válida não futura em America/Bahia.

#### AC-727 — Proteção contra duplicidade
- **Dado** tentativa em andamento ou resposta incerta da operação
- **Quando** repetir o envio
- **Então** não enviará simultaneamente e reutilizará a mesma chave e snapshot para reenvio seguro, sem gerar outra chave por erro de rede; fechar/reabrir o modal incerto na mesma página conservará a operação.

#### AC-728 — Atualização e recuperação
- **Dado** cadastro confirmado ou falha de validação/conflito/comunicação
- **Quando** retornar à listagem ou tentar novamente
- **Então** sucesso fechará/limpará formulário e recarregará mantendo filtros/página, avisando sobre ocultação; falha conservará dados, diferenciará erro e nunca anunciará sucesso sem confirmação, inclusive se a recarga falhar depois da gravação.

### US-708 — Confirmar movimentos e recuperar cadastros (FIN-005.3)
Como produtor, quero confirmar movimentos integrais e identificar cadastros após reload sem duplicação.

#### AC-729 — Pagamento de despesa
- **Dado** despesa pendente
- **Quando** registrar pagamento
- **Então** abrirá confirmação integral e enviará somente dataEfetivacao e versao.

#### AC-730 — Recebimento de receita
- **Dado** receita pendente
- **Quando** registrar recebimento
- **Então** abrirá a confirmação apropriada; efetivados não terão ações.

#### AC-731 — Data e versão válidas
- **Dado** data inválida/futura ou versão desatualizada
- **Quando** confirmar
- **Então** rejeitará sem atualizar automaticamente a versão ou alterar valores/categoria/centro.

#### AC-732 — Situação na listagem
- **Dado** confirmação bem sucedida
- **Quando** retornar à lista
- **Então** exibirá sucesso e Pago/Recebido, manterá filtros/página e avisará sobre saída de pendentes.

#### AC-733 — Reenvio seguro
- **Dado** rede/timeout ou confirmação repetida
- **Quando** reenviar
- **Então** usará snapshot da mesma data/versão e bloqueará envios simultâneos.

#### AC-734 — Atualização após conflito
- **Dado** HTTP 409
- **Quando** atualizar dados
- **Então** consultará versão atual e exigirá outro clique explícito, sem POST automático.

#### AC-735 — Cadastro incerto após reload
- **Dado** identificação pendente na sessão
- **Quando** reabrir Financeiro
- **Então** consultará por chave sem POST; 404/rede continuam inconclusivos, com consulta repetida, retomada manual na mesma chave ou descarte confirmado.

#### AC-736 — Segurança da recuperação
- **Dado** cadastro pendente ou conflito 409
- **Quando** recuperar
- **Então** armazenará somente chave/estado, sem dados financeiros/JWT, preservando bloqueio/descarte explícito de conflito e autorização JWT.

### US-709 — Corrigir, excluir e consultar histórico pela interface (FIN-005.4)
Como produtor autenticado, quero corrigir equívocos, excluir logicamente e consultar eventos preservados sem sobrescrever alterações concorrentes.

#### AC-737 — Acesso às ações
- **Dado** usuário autenticado e lançamentos ativos
- **Quando** acessar Financeiro
- **Então** terá Editar, Excluir e Histórico para pendentes/efetivados, mantendo as ações anteriores; excluídos não terão novas mutações.

#### AC-738 — Correção financeira
- **Dado** dados atuais, motivo e versão
- **Quando** salvar correção válida
- **Então** PATCH conterá somente diferenças efetivas e não campos imutáveis; motivo ou mudança ausente será impedido.

#### AC-739 — Opcionais e invariantes
- **Dado** campos opcionais/situação/centro corrigidos
- **Quando** submeter explicitamente
- **Então** enviará null para limpeza e pares coerentes, preservará tipo/identidade/origem e validará categoria, valor e datas com backend definitivo.

#### AC-740 — Exclusão lógica
- **Dado** lançamento ativo e versão vigente
- **Quando** confirmar exclusão com motivo
- **Então** enviará DELETE com body, aceitará 204 e retirará da listagem ativa sem apagar auditoria ou alterar Rebanho.

#### AC-741 — Histórico auditável
- **Dado** eventos de cadastro/correção/confirmação/exclusão
- **Quando** consultar histórico inclusive após exclusão
- **Então** mostrará ação, autor, instante Bahia, motivo, versão e antes/depois com diferenças, BRL, datas civis e ausências sem inventar informação.

#### AC-742 — Concorrência
- **Dado** HTTP 409
- **Quando** revisar operação
- **Então** preservará intenção, buscará atual/histórico, mostrará diferenças e exigirá adoção da nova base e confirmação explícitas sem sobrescrita silenciosa. A adoção exige consulta atual e histórico bem-sucedidos na mesma investigação, identidade/tipo compatíveis, lançamento ativo e ausência de consulta/envio em andamento.

#### AC-743 — Falhas e recuperação
- **Dado** PATCH ou DELETE sem resposta confirmada
- **Quando** recuperar tentativa na página montada
- **Então** não reenviará automaticamente nem inferirá sucesso por campos coincidentes; permitirá consulta/encerramento explícitos e reenvio manual idempotente apenas de DELETE. Investigação incompleta bloqueia adoção na interface e na lógica, preservando intenção, motivo e versão original; iniciar nova consulta ou enviar PATCH ou DELETE invalida resultados anteriores. Após nova falha, a adoção exige uma investigação completa da tentativa mais recente. Histórico vazio retornado com sucesso é válido.

#### AC-744 — Ausência de regressões
- **Dado** fluxos existentes FIN-005.1–005.3
- **Quando** usar novas operações
- **Então** preservará autenticação, cadastro, listagem/filtros/paginação, confirmações e recuperações anteriores; recarga falha não apaga sucesso confirmado.

## Regras de negócio e datas

Tipo financeiro: RECEITA ou DESPESA. Situação operacional: PENDENTE ou EFETIVADO. Data de referência identifica a ocorrência/competência e mantém o nome físico `data_transacao`; `data_efetivacao` identifica dinheiro movimentado. Vencimento é opcional e pode preceder ou suceder a referência, sem presumir pagamento. Efetivação exige data conhecida, não futura; antecipações são permitidas. Datas de referência futuras são permitidas para planejamento.

Novos lançamentos exigem situação; PENDENTE exige data efetiva nula, EFETIVADO exige data efetiva preenchida. Cadastro já pago/recebido é permitido com ambas as informações. Não há pagamento parcial, parcela, juros calculados ou terceiro estado operacional. Descrição e situação ausentes não são aceitas; o financeiro começa sem registros preexistentes.

Correção pode desfazer confirmação indevida para PENDENTE limpando a data efetiva, com motivo e histórico. Tipo e identidade da origem são imutáveis: erro de tipo exige exclusão lógica e novo registro. Não gerar receita/despesa compensatória para simular uma correção. Exclusão sai dos totais e permanece acessível no histórico auditável. Rastreabilidade básica retém alterações nesta própria tabela em uma lista JSONB append-only escrita pelo servidor; não é um livro contábil nem exige tabela contábil adicional.

Categorias de despesas preservadas: NUTRICAO, SANIDADE, PASTAGEM, MAO_DE_OBRA, MANUTENCAO, IMPOSTOS, COMPRA_ANIMAL, DIVERSOS. Acrescentar ENERGIA, INTERNET, AGUA, COMBUSTIVEL e SERVICOS. Categorias de receita em enum próprio: VENDA_ANIMAIS, VENDA_LEITE, VENDA_PRODUTOS, PRESTACAO_SERVICOS, OUTRAS_RECEITAS. Persistir nomes em VARCHAR, não enum nativo PostgreSQL. Nenhum cadastro de categorias.

Centros de custo preservam `TipoDeCusto` (GERAL, ANIMAL, LOTE, PASTO) e `centro_custo_id`; não usar esse UUID como origem operacional. O tipo do centro é obrigatório para todos os lançamentos; GERAL não tem referência e os demais centros exigem referência. O comentário FAZENDA da V1 não define uma opção do domínio.

Recorrência contém descrição, valor base, categoria de despesa, centro, mês inicial, mês final opcional e dia de vencimento 1–31. Competências são datas no primeiro dia do mês; vencimento usa o menor entre dia configurado e último dia do mês. Referência do lançamento gerado é a competência. Gerar somente meses solicitados dentro da vigência, sem retroagir antes do início nem gerar todos os exercícios. Encerrar alterando mês final; alteração de modelo só vale para competências ainda não geradas e é auditada. Se precisar de novo valor a partir de competência específica, encerrar o modelo e criar outro; não alterar lançamentos existentes. Sem scheduler e sem receitas recorrentes no MVP.

A consulta HTTP GET é somente leitura. A FIN-003 foi adiada e a FIN-004 consulta os lançamentos existentes independentemente de geração mensal. A geração explícita e idempotente permanece planejada para a FIN-003.

## DER proposto (futuro)

```mermaid
erDiagram
    RECORRENCIA_FINANCEIRA o|--o{ TRANSACAO_FINANCEIRA : gera
    RECORRENCIA_FINANCEIRA {
        uuid id PK
        varchar descricao
        numeric valor_base
        varchar categoria
        varchar tipo_centro_custo
        uuid centro_custo_id
        date competencia_inicio
        date competencia_fim
        int dia_vencimento
        uuid chave_operacao UK
        bigint versao
        jsonb historico_alteracoes
    }
    TRANSACAO_FINANCEIRA {
        uuid id PK
        varchar tipo
        varchar descricao
        numeric valor
        varchar categoria
        date data_transacao
        date data_vencimento
        varchar situacao
        date data_efetivacao
        varchar tipo_centro_custo
        uuid centro_custo_id
        uuid recorrencia_id FK
        date competencia_recorrencia
        varchar origem_tipo
        uuid origem_id
        uuid chave_operacao UK
        bigint versao
        timestamptz criado_em
        uuid criado_por
        timestamptz atualizado_em
        uuid atualizado_por
        timestamptz excluido_em
        jsonb historico_alteracoes
    }
```

Duas tabelas financeiras; centros polimórficos e origem opcional não são FKs fictícias. Recorrência também terá criado/atualizado em/por, omitidos do desenho para legibilidade. Histórico guarda ação, motivo, autor, instante e snapshot antes/depois.

Restrições futuras: valor positivo e precisão 12,2; tipo/categoria compatíveis; consistência situação/data; descrição e situação obrigatórias; par recorrência/competência completo; UNIQUE(recorrencia_id, competencia_recorrencia) incluindo excluídos; UNIQUE(chave_operacao) para reenvios manuais; UNIQUE(origem_tipo, origem_id, tipo) quando origem informada, incluindo excluídos. Criar índices por referência, efetivação, pendências/vencimento e centro; não usar apenas verificação prévia em memória para unicidade. Concorrência usa versão e transação, com recuperação do registro existente após conflito de unicidade.

## Casos de uso e contratos REST propostos

Core concentra invariantes e enums, usecase coordena transações e portas, infra implementa persistência/mappers, application valida payload e delega. Manter `DespesaRepository` como porta compatível e introduzir apenas a porta de lançamentos e a de recorrências necessárias. Evitar entidade JPA duplicada divergente para a mesma tabela; evoluir o mapeamento existente e adaptar a visão Despesa.

### Contrato incremental FIN-002.3

Implementados somente POST `/api/v1/financeiro/lancamentos` (201, Location e dados do lançamento) e GET `/api/v1/financeiro/lancamentos/{id}` (200 ou 404). Ambos exigem JWT válido; UUID inválido/payload inválido retorna 400. Cadastro aceita PENDENTE ou EFETIVADO com data efetiva válida. Centros ANIMAL, LOTE e PASTO devem existir nos respectivos repositórios; GERAL não tem referência. Falha de validação não persiste lançamento.

Entrada desta etapa: `{tipo, descricao, valor, categoria, dataReferencia, dataVencimento?, situacao, dataEfetivacao?, tipoDeCusto, referenciaId?}`. `categoria` é o nome de um enum de receita/despesa conforme `tipo`. UUID e origem operacional não fazem parte do DTO de entrada. Saída contém esses atributos e o UUID gerado; não acrescenta metadados ainda não implementados.

**Idempotência não está implementada nesta etapa.** Não há `chaveOperacao` no DTO nem proteção contra reenvio: cada POST válido cria um novo UUID. `chaveOperacao`, detecção de duplicidade e o contrato de reenvio idempotente da tabela abaixo permanecem para **FIN-002.5**. Não há confirmação posterior, correção/exclusão, recorrência, listagem/filtros, resumo, auditoria ou integração de venda nesta etapa.

Exemplo de cadastro disponível nesta etapa:

```json
{"tipo":"DESPESA","descricao":"Energia","valor":200.00,"categoria":"ENERGIA","dataReferencia":"2026-10-01","situacao":"PENDENTE","tipoDeCusto":"GERAL"}
```

### Contrato incremental FIN-002.4

POST `/api/v1/financeiro/lancamentos/{id}/pagar` confirma uma DESPESA; POST `/api/v1/financeiro/lancamentos/{id}/receber` confirma uma RECEITA. Ambos exigem JWT e retornam 200 com o lançamento atualizado. Entrada aceita somente `{dataEfetivacao}` em ISO `YYYY-MM-DD`, obrigatória e não futura; campos adicionais (inclusive valor parcial ou versao) são rejeitados com 400.

Uma confirmação nova transforma PENDENTE em EFETIVADO, preservando UUID, valor integral, categoria, descrição, referência, vencimento, centro e origem operacional. Repetição na mesma data retorna o registro atual sem nova gravação. Data diferente ou ação incompatível é 409; data/payload/UUID inválido é 400; inexistente é 404. A operação usa transação e bloqueio pessimista da linha até a conclusão, inclusive em repetições, para serializar confirmações concorrentes.

**Diferença para o contrato final:** `versao` e controle otimista ficam para **FIN-002.5**; não há coluna de versão ou tabela/chave de idempotência nesta etapa. A idempotência por situação/data da confirmação é implementada na FIN-002.4, separada da idempotência de cadastro que permanece pendente. Não há pagamentos parciais, correções, exclusões, auditoria, recorrências, relatórios, frontend ou integração com vendas.

```json
{"dataEfetivacao":"2026-10-16"}
```

### Contratos finais planejados

Prefixo novo `/api/v1/financeiro`; JSON camelCase, UUID e datas ISO `YYYY-MM-DD`, valores decimais em reais. Segurança JWT e padrão global de erros existente são preservados, sem detalhes internos. Respostas de lista usam `Pagina<T>` com os campos existentes `conteudo`, `numeroPagina`, `tamanhoPagina`, `totalElementos` e `totalPaginas`.

| Caso de uso | Contrato | Resultado |
|---|---|---|
| RegistrarReceita / RegistrarDespesa | POST `/lancamentos` | 201, Location e lançamento; repetição idempotente 200 |
| CadastrarDespesaRecorrente | POST `/recorrencias` | 201, recorrência |
| ConsultarRecorrencias | GET `/recorrencias?pagina=0&tamanho=50` | 200, Pagina de modelos, inclusive encerrados |
| GerarLancamentosMensais | POST `/recorrencias/gerar` com `{ano, mes?}` | 200, quantidade criados/existentes |
| ConfirmarPagamento | POST `/lancamentos/{id}/pagar` com `{dataEfetivacao, versao}` | 200, lançamento |
| ConfirmarRecebimento | POST `/lancamentos/{id}/receber` com mesmo contrato | 200, lançamento |
| ConsultarLancamentosPorPeriodo | GET `/lancamentos?ano=2027&mes=1&baseData=REFERENCIA&pagina=0&tamanho=50` | 200, Pagina |
| ConsultarPendencias | GET `/pendencias?ano=2027&mes=1&vencidas=true` | 200, Pagina; ano/mês opcionais para todas as abertas |
| ConsultarResumoFinanceiro | GET `/resumo?ano=2027&mes=1` | 200, totais e período |
| CorrigirLancamento | PATCH `/lancamentos/{id}` | 200, lançamento |
| ExcluirLancamento | DELETE `/lancamentos/{id}` com `{motivo, versao}` | 204, exclusão lógica |
| ConsultarHistorico | GET `/lancamentos/{id}/historico` | 200, alterações, inclusive de excluídos |
| Corrigir/EncerrarRecorrencia | PATCH `/recorrencias/{id}` com motivo e versão | 200, modelo; sem modificar meses gerados |

Cadastro: `{chaveOperacao, tipo, descricao, valor, categoria, dataReferencia, dataVencimento?, situacao, dataEfetivacao?, tipoDeCusto, referenciaId?}`. `referenciaId` continua significando centro de custo. Origem não é livremente definida pelo cliente manual: servidor atribui em fluxos operacionais; receitas manuais têm origem ausente. Resposta acrescenta id, versão, recorrência/competência, origem e auditoria resumida. Recorrência recebe os campos de modelo e chaveOperacao, com unicidade também na tabela de recorrências para evitar duplicar o modelo por reenvio.

Cadastro de recorrência: `{chaveOperacao, descricao, valorBase, categoria, tipoDeCusto, referenciaId?, competenciaInicio, competenciaFim?, diaVencimento}`. Competências usam `YYYY-MM-01`; fim não pode preceder início. O tipo é sempre DESPESA e os meses gerados começam PENDENTE. Reenvio do mesmo modelo com a mesma chave retorna 200; mudança de conteúdo com a mesma chave retorna 409. Geração aceita ano com mês opcional: sem mês processa as doze competências do ano, limitadas à vigência, em uma transação; falha não deixa geração parcial. O intervalo janeiro–março dos critérios pode ser exercitado por três chamadas mensais.

Exemplo de cadastro manual:

```json
{
  "chaveOperacao": "ea109355-8d69-47f0-92bd-a7be2d317a64",
  "tipo": "DESPESA",
  "descricao": "Energia de janeiro",
  "valor": 200.00,
  "categoria": "ENERGIA",
  "dataReferencia": "2027-01-01",
  "dataVencimento": "2027-01-20",
  "situacao": "PENDENTE",
  "tipoDeCusto": "GERAL"
}
```

Correções não alteram chave de operação, vínculo de recorrência ou competência geradora. Lançamento excluído rejeita novas correções/confirmações com 409. A confirmação repetida com a mesma data retorna o registro atual mesmo se a versão enviada for anterior; qualquer outra mutação exige a versão vigente. A chave de cadastro identifica a requisição original: comparação de reenvio considera seu conteúdo original, preservado na auditoria, mesmo após correções.

PATCH aceita somente campos corrigíveis, motivo obrigatório e versão; campo ausente preserva, null limpa campo opcional. Efetivado exige data real informada. Exclusão repetida retorna 204 sem acrescentar evento duplicado. Recorrências não são removidas fisicamente.

GET aceita filtros opcionais tipo, categoria, situacao, tipoDeCusto, referenciaId; `baseData` é REFERENCIA (padrão) ou EFETIVACAO. Lista normal exclui excluídos, com filtro explícito para histórico. Ordenação data selecionada e id; pendências por vencimento (nulos por último) e id. Ano obrigatório nas consultas por período, mês 1–12 opcional; resumo anual soma movimentos do ano, não saldos mensais acumulados. Tamanho 1–100 e página não negativa.

Resumo: `{inicio, fim, receitasRecebidas, despesasPagas, resultado, receitasPendentes, despesasPendentes, receitasVencidas, despesasVencidas}`. Recebidos/pagos por efetivação; pendentes e vencidos do resumo por referência no período e situação atual. `/pendencias` sem ano encontra também atrasos de exercícios anteriores. Vencido significa pendente e vencimento anterior à data de consulta da fazenda; vencimento hoje não está atrasado. Resumo não reconstrói posição histórica de pendências em uma data passada.

Erros: 400 payload/invariantes/filtros inválidos, 404 recurso inexistente, 409 versão/chave/operação conflitante; autenticação segue 401/403 existentes. GETs nunca geram lançamentos. Preservar GET `/api/v1/despesas` e seu formato; manter estorno 501 até contrato específico de evolução, sem transformar silenciosamente estorno em exclusão. POST financeiro é novo, não alegar compatibilidade com rota de cadastro atualmente inexistente.

## Inicialização do banco e integração com as operações

1. O financeiro começa sem transações antigas, conforme confirmação explícita do usuário. Não implementar backfill, marcador ou classificação de legado financeiro.
2. Novas migrations após V11 adicionam os campos financeiros à tabela existente, mantendo UUID e `data_transacao`. Descrição e situação são obrigatórias desde a inicialização; a V12 reflete essa premissa.
3. A inicialização não cria lançamentos nem presume pagamentos; a data efetiva é informada somente quando a situação é EFETIVADO.
4. Novos lançamentos exigem descrição e situação. Evoluir adaptador de Despesa mantendo assinaturas e sem sobrescrever situação/auditoria ao salvar pela visão Despesa. Compra operacional futura grava PENDENTE e origem COMPRA_ANIMAL/id do animal, pois o comando atual não comprova pagamento.
5. Antes de habilitar receita, filtrar tipo DESPESA em soma/paginação e tipo LOTE em busca por lote; excluir logicamente sem incluir em indicadores. Consultar despesas por referência e não filtrar somente EFETIVADO: mudança de semântica dos indicadores é tarefa separada. Receitas manuais não entram novamente na margem calculada a partir de vendas.
6. Nova migration de recorrência, FK sem cascade destrutivo e constraints/índices. Preservar unicidade mesmo após exclusão. Testar inicialização em banco vazio em PostgreSQL, além de mapeamento em H2.

Também cobrir a exclusão de animal com despesa inicial: a porta Despesa atende as operações de compra e consulta, mas a implementação financeira deve preservar a linha e registrar a exclusão com contexto auditável do caso de uso. Exclusões lógicas deixam de aparecer em consultas operacionais da porta. Não criar FK de centro polimórfico que impeça o fluxo existente ou remova o histórico por cascade.

A V12 foi criada na FIN-002.2; migrations anteriores permanecem imutáveis.

## Integração futura com Vendas (outra sprint)

Propor `venda` como cabeçalho da negociação (comprador, data, valor total) e evoluir `venda_animal` como itens com `venda_id` e `lote_origem_id` capturado antes da baixa. Preservar campos de modalidade e cálculo individual. A modelagem será definida na sprint Vendas para um sistema em desenvolvimento, sem conversão de dados antigos de produção.

A futura operação selecionará um animal, todos os ativos de um lote ou UUIDs individuais de vários lotes; rejeitará seleção vazia, UUID repetido e qualquer animal não ativo. Validação e mudança de status sob transação/controle de concorrência: todos ou nenhum. Não encerra lote automaticamente. Negociação gera uma receita por `origem_tipo=VENDA` e `origem_id=venda.id`, protegida por unicidade, nunca por animal. Receita pode ser PENDENTE ou EFETIVADO com data comprovada.

Não ligar receita manual automaticamente por categoria/data/valor. A integração atribuirá vínculo de origem explícito às receitas que criar e evitará uma segunda receita para a mesma negociação. Correções de receitas vinculadas serão coordenadas pela operação de origem; o contrato dessa coordenação e reversão de venda pertence à sprint Vendas.

## Suposições

| ID | Suposição | Status | Evidência/impacto |
|---|---|---|---|
| ASM-700 | Data de hoje segue o calendário da fazenda em America/Bahia. | confirmada | Padrão do plano aprovado; usar relógio controlável nos testes de vencimento. |
| ASM-701 | Histórico JSONB na própria linha é suficiente para rastreabilidade básica. | confirmada | Escolha explícita do produtor nesta FIN-001; eventos escritos exclusivamente pelo servidor. |

Decisão atualizada pelo usuário em 2026-10-13: não existem transações financeiras antigas. O tratamento de legado proposto na FIN-001 foi retirado do escopo; todos os lançamentos exigem descrição e situação.

## Perguntas em aberto

| ID | Pergunta | Status | Encaminhamento |
|---|---|---|---|
| Q-700 | Existem transações financeiras antigas a migrar? | respondida | Usuário confirmou em 2026-10-13 que não existem registros antigos e que o financeiro começa do zero. |

## Fora do escopo

Implementação nesta FIN-001; vendas múltiplas e integração automática (sprint Vendas); parcelas e pagamentos parciais; contas e conciliação bancária; rateios complexos; contabilidade formal; custos individuais avançados; rentabilidade complexa; Excel; upload de comprovantes; agendadores; recorrência de receitas.

## Registro histórico da definição de pronto da FIN-001

Na FIN-001, a entrega era spec, tarefas e documentação de produto revisáveis. Naquele marco, os critérios AC-700–AC-715 eram compromissos futuros: cada um exigirá teste com `@spec:AC-xxx`, no domínio, usecase, MockMvc ou persistência conforme camada. Nenhum teste será criado ou marcado como PASS nesta tarefa documental. Audit pode informar critérios sem testes/provas e perguntas abertas; isso não significa implementação concluída. FIN-006 só fecha a feature com harness e gate SDD executados e resultados registrados.

## Contrato implementado FIN-002.5

Esta seção atualiza os contratos incrementais anteriores da FIN-002.3/FIN-002.4. A FIN-002.5 acrescentou correção, exclusão lógica, histórico, versão e idempotência. As entregas posteriores de consultas e frontend estão registradas nas seções a seguir. Recorrências permanecem no backlog.

| Operação | Contrato atual |
|---|---|
| POST /api/v1/financeiro/lancamentos | chaveOperacao UUID obrigatória; primeiro cadastro 201, reenvio equivalente 200, conteúdo divergente 409 |
| GET /api/v1/financeiro/lancamentos/{id} | 200 ativo; 404 inexistente ou excluído |
| POST /api/v1/financeiro/lancamentos/{id}/pagar ou /receber | dataEfetivacao e versao obrigatórias; 200, conflito de tipo/data/versão 409 |
| PATCH /api/v1/financeiro/lancamentos/{id} | motivo e versao obrigatórios; campos ausentes preservam valores; null limpa campos opcionais; 200 ou 400/404/409 |
| DELETE /api/v1/financeiro/lancamentos/{id} | body com motivo e versao obrigatórios; 204; repetição sem escrita, mesmo com versão anterior |
| GET /api/v1/financeiro/lancamentos/{id}/historico | lista de eventos 200 mesmo após exclusão; inexistente 404 |

PATCH aceita descricao, valor, categoria, dataReferencia, dataVencimento, situacao, dataEfetivacao, tipoDeCusto e referenciaId. Identidade, tipo, origem e chave são imutáveis. Para desfazer confirmação, enviar situacao PENDENTE e dataEfetivacao null; invariantes e centros são revalidados. Mutações de excluídos retornam 409, exceto a repetição de DELETE.

Versões são valores opacos retornados pelo servidor. Confirmação repetida com a mesma data retorna o estado já efetivado sem evento ou incremento, mesmo com versão anterior. Mantido bloqueio pessimista e adicionado controle otimista JPA. Campos extras nas mutações são rejeitados; autoria é obtida exclusivamente da autenticação ou INTERNO:SISTEMA.

Cada evento JSONB registra acao, autor, instante, motivo, antes, depois, versao, origemTipo/origemId e excluidoEm. Conteúdo original do CADASTRO é normalizado (descrição e valor monetário) e preservado para comparar reenvios após correções. Reenvio após exclusão retorna o mesmo lançamento excluído, sem ressuscitá-lo. Chaves diferentes permitem conteúdos iguais. UNIQUE e transação serializam a disputa da mesma chave no PostgreSQL.

V13 evolui a tabela existente sem criar histórico retroativo. Datas/autores desconhecidos continuam ausentes. Auditoria é financeira e transacional, com instantes UTC em microssegundos. Consultas/somatórios operacionais ignoram excluídos; exclusão de animal preserva a linha financeira e registra seu motivo. Não há novas tabelas nem alterações nas migrations V1–V12.

## Contrato incremental FIN-005.1 — Estrutura e listagem

GET `/api/v1/financeiro/lancamentos?pagina=0&tamanho=20&tipo=RECEITA&situacao=PENDENTE` retorna 200 com `Pagina<LancamentoFinanceiroResponse>`. Página começa em zero, tamanho padrão 20 e limites 1–100. Tipo e situação são opcionais e combinados por AND; valores desconhecidos/números inválidos retornam 400 no padrão global. Página além do total retorna conteúdo vazio com contagens reais; banco vazio retorna totalElementos e totalPaginas zero. Ordenação fixa `data_transacao DESC, id ASC`; excluídos não participam do conteúdo nem da contagem. Filtro e paginação são executados pelo PostgreSQL, sem escrita, geração de recorrências ou leitura integral no navegador.

A rota protegida `/financeiro` aparece no menu. A página mantém uma única página de dados, substitui-a nas navegações, reinicia na página zero ao alterar filtros e cancela/descarta respostas anteriores. Data ISO é exibida sem conversão de fuso; categoria recebe rótulo em português e EFETIVADO vira Pago para despesa ou Recebido para receita. Há carregamento, vazio, erro e tentativa de recarregamento. Layout comum adapta a navegação a telas pequenas. Não há formulário, ações financeiras, indicadores, resumo ou histórico visual. FIN-005.2 entregará cadastro pela interface.

A FIN-005.1 introduziu os quatro parâmetros acima. A FIN-004.1 acrescentou período e base temporal. A FIN-004.2 acrescentou categoria e centro de custo na API. A FIN-004.3 acrescentou a consulta de pendências e a FIN-004.4, o resumo. Recorrências permanecem em uma entrega futura.

## Contrato implementado FIN-005.2 — Cadastro pela interface

Novo lançamento em /financeiro abre modal responsivo. Despesa/Receita alteram as categorias disponíveis; trocar tipo limpa a categoria, preservando os demais dados. GERAL é padrão e envia referenciaId null; ANIMAL/LOTE/PASTO usam GETs existentes paginados (20 registros) e seleção pelo brinco/nome, sem digitação de UUID. Trocar tipo de centro limpa a seleção anterior; falha da consulta permite recarregar sem perder os outros campos. Nenhum filtro adicional de elegibilidade foi inventado.

Campos: descrição obrigatória, valor em reais positivo até 9.999.999.999,99 e até duas casas, categoria compatível, referência obrigatória, vencimento opcional e situação. Valor aceita vírgula ou ponto decimal, sem separador de milhar. PENDENTE envia efetivação null; EFETIVADO exige data civil válida não futura no calendário America/Bahia. Referência/vencimento futuros e antecipação permanecem permitidos. Essas validações antecipam feedback do contrato; o backend continua autoridade.

O serviço usa Axios compartilhado com JWT e POST /api/v1/financeiro/lancamentos. Gera chaveOperacao no primeiro envio válido, não envia UUID do lançamento, versão, origem ou autoria. Cadastro confirmado exige 201/200 com id; uma operação posterior confirmada tem chave nova, mesmo com conteúdo igual. Envios simultâneos são bloqueados por ref e UI. POST e consultas de centros têm timeout de 15 segundos; timeout não é prova de rejeição e não gera chave nova.

Erro 400 permite revisar campos; 409 preserva a tentativa em conflito com edição e submissão bloqueadas; rede/timeout/5xx informa resultado incerto. Todos conservam dados. Na incerteza, campos ficam bloqueados e o reenvio usa exatamente o snapshot original e a mesma chave. Fechar apenas oculta o modal; reabrir na mesma página retoma a operação. A retenção é em memória durante a permanência na página, sem recuperação de rascunho após reload ou navegação para outra rota. Não armazenar o payload do cadastro no localStorage/sessionStorage; as identificações mínimas de recuperação estão descritas na FIN-005.3. Antes de enviar ou após erro 400, cancelar descarta o rascunho sem cadastro. Em conflito 409, fechar por botão ou Escape apenas oculta e preserva campos, chave e snapshot. A ação Descartar tentativa e iniciar novo lançamento exige confirmação explícita de que pode existir lançamento anterior e um novo cadastro pode gerar duplicidade. Cancelar essa confirmação mantém a tentativa; confirmar limpa o formulário sem POST nem geração de chave. A nova chave nasce somente no próximo envio válido. Não há troca automática de chave ou reenvio editado com a chave conflitante. Durante o envio não há fechamento/cancelamento que sugira desfazer uma gravação possivelmente concluída.

Após confirmação, o modal fecha/limpa, mostra sucesso e recarrega somente a página atual mantendo filtros. Se tipo/situação/página puderem ocultar o registro, informa essa possibilidade. Falha da recarga não muda um cadastro já confirmado para falha de gravação; a consulta oferece nova tentativa sem outro POST. Abrir nova operação limpa o aviso de sucesso anterior. Reenvio cujo registro já está excluído é informado como operação existente excluída, sem ressuscitar ou anunciar novo lançamento.

Receita manual chama somente o financeiro e não vende animais ou altera Rebanho. Não foram alterados backend, migrations, banco, autenticação ou outras features. Confirmação posterior pela interface fica para FIN-005.3; correção/exclusão, histórico visual, recorrências, parcelas e resumos continuam fora desta etapa.

## FIN-005.3 — Confirmação e recuperação de cadastro

A listagem oferece Registrar pagamento para DESPESA/PENDENTE e Registrar recebimento para RECEITA/PENDENTE. Efetivados não apresentam essas ações. O modal mostra descrição, tipo, valor integral, situação e referência. Data efetiva começa no dia corrente de America/Bahia, pode ser editada e exige data válida não futura. POST pagar/receber envia apenas dataEfetivacao e versao. Durante envio há bloqueio síncrono de duplicatas; rede/timeout/5xx conserva snapshot e bloqueia edição, permitindo fechar o modal sem descartar a tentativa. 400 permite revisar data; 404 informa indisponibilidade; 409 bloqueia e oferece Atualizar dados (GET por UUID), seguido de revisão e outro clique explícito. Se o GET indicar já efetivado, não permite novo POST. Não há mudança de valor, categoria ou centro nem confirmação parcial.

Sucesso é independente da recarga: mantém mensagem mesmo se a listagem falhar, oferece recarga sem outro POST e conserva filtros/página. Filtro PENDENTE informa que o registro deixa de aparecer após efetivação.

GET autenticado /api/v1/financeiro/lancamentos/por-chave/{chaveOperacao} retorna o DTO existente (200), inclusive exclusão lógica; chave ausente 404, UUID inválido 400. Mesmo acesso JWT financeiro global existente; sem nova regra de autoria, escrita, domínio, persistência ou migration. A consulta reutiliza buscarPorChaveOperacao.

Antes de qualquer POST de cadastro, sessionStorage armazena somente chaveOperacao e estado pendente/conflito. Nesse registro de cadastro não são armazenados payload, descrição, valor, data, vínculo, JWT ou autor. O registro separado de confirmação inclui dataEfetivacao, necessária à comparação e ao reenvio seguro. Falha de escrita impede POST. Identificação inválida/inacessível bloqueia novo cadastro até descarte explícito. Há uma tentativa não resolvida por aba. Ao remontar, apenas GET por chave é automático: encontrado apresenta dados atuais como cadastro localizado, não como novo POST; ausente/rede não prova falha e mantém identificação. É possível consultar novamente, retomar manualmente redigitando o conteúdo original com a mesma chave ou descartar com confirmação de duplicidade. Fechar retomada manual não descarta silenciosamente a chave. Só resolução pela API ou descarte/cancelamento explícito remove a identificação. A recuperação não gera cadastro automaticamente.

Conflito HTTP 409 do cffdbe7 mantém campos/chave/snapshot bloqueados e descarte confirmado. Estado de conflito também é preservado no registro mínimo da sessão; após reload, não é oferecida retomada editável do conflito. Consultar resultado pode localizar o registro associado e apresentar seus dados sem POST. Cancelar descarte preserva identificação.

Esta seção substitui a antiga limitação de retenção apenas em memória da FIN-005.2. Testes UI usam transporte controlado; prova de persistência e autorização usa regressão real PostgreSQL. Fora do escopo: correção/exclusão/histórico visual, recorrências, indicadores, vendas automáticas, parcelas e conciliação. Próxima FIN-005.4.

### Correção pontual FIN-005.3 — Confirmação com resultado incerto

A tentativa de pagamento/recebimento é registrada antes do POST em sessionStorage, na chave @jcb:financeiro:confirmacao-pendente, contendo exclusivamente lancamentoId, tipoOperacao (pagar/receber), dataEfetivacao e versao. Nenhum JWT, descrição, valor, categoria ou centro é armazenado. Falha de armazenamento impede envio; outra tentativa pendente não é sobrescrita por lançamento diferente. O cadastro continua com sua identificação separada e a correção do HTTP 409 permanece intacta.

Após rede, timeout ou 5xx, Fechar e Escape liberam a interface e preservam a tentativa. Na página reaberta, o painel consulta primeiro GET do lançamento; retomar também consulta antes de oferecer envio. Mesma operação já EFETIVADA na mesma data é reconhecida, limpa a tentativa e atualiza lista/sucesso sem POST. Se PENDENTE com a mesma versão, oferece reenvio manual com exatamente data/versão originais. Versão, tipo ou data incompatíveis geram conflito: atualizar dados e revisar antes de outro clique de confirmação; lançamento já efetivado em outra data não recebe novo POST. Falha de consulta/404 não apaga registro nem dispara POST. A tentativa só é removida após resposta de resolução confirmada ou descarte explícito com aviso de que o movimento pode já ter ocorrido e que o descarte não o desfaz.

Apenas o fechamento durante POST ou atualização explícita em curso permanece bloqueado; depois da resposta incerta, pode-se sair do modal. A página apresenta recuperação e descarte sem prender o usuário. Não há nova história, tarefa, critério, backend ou migration nesta correção; ela complementa AC-733/AC-734 existentes.

### Revisão pontual FIN-005.3 — Divergências na recuperação

A consulta distingue confirmação já efetivada na mesma data/tipo (reconhecimento automático sem POST), lançamento ainda pendente e compatível (retomada manual com data/versão originais) e lançamento efetivado em outra data. Neste último caso mostra a data do backend em DD/MM/AAAA, oculta Retomar confirmação e conserva a tentativa até reconhecimento explícito ou descarte confirmado. Reconhecer situação atual solicita confirmação ao usuário; cancelar conserva os quatro campos, confirmar limpa a tentativa e atualiza a listagem sem POST. Divergências de identidade/tipo, exclusão ou estado incompatível não oferecem retomada insegura. Falha de comunicação mantém a identificação e permite nova consulta.

O sessionStorage é temporário e limitado à sessão da aba. Cadastro pendente armazena somente chaveOperacao e estado. Confirmação pendente armazena somente lancamentoId, tipoOperacao, dataEfetivacao e versao. A data de efetivação é indispensável para comparar e reenviar a mesma confirmação com segurança; não são armazenados JWT, descrição, valor monetário ou payload financeiro completo. A estrutura existente de armazenamento não foi modificada. Recuperação nunca cria lançamentos ou pagamentos automaticamente.

## FIN-005.4 — Correção, exclusão lógica e histórico pela interface

Cada linha ativa oferece Editar, Excluir e Histórico, tanto pendente quanto efetivada, sob a rota autenticada existente. Pagamento/recebimento continuam disponíveis somente para pendentes. Nenhuma ação de edição/nova exclusão é oferecida para excluído; após DELETE confirmado, a mensagem mantém um botão para histórico por UUID mesmo fora da lista ativa. Esse acesso fica disponível na página montada, sem introduzir listagem de excluídos ou novo contrato.

Edição/exclusão consultam GET atualizado ao abrir. Edição permite somente descrição, valor, categoria, referência, vencimento, situação/data efetiva e centro/referência. Tipo, UUID, chave, origem e autoria nunca são enviados como corrigíveis. PATCH exige motivo, versão e ao menos uma mudança efetiva; envia apenas diferenças normalizadas. Campos ausentes preservam; null limpa vencimento/referência/efetivação permitidos. Mudar centro envia tipoDeCusto/referenciaId juntos, GERAL limpa referência; PENDENTE limpa data efetiva. Alterar situação exige checkbox explícito do impacto financeiro, além do clique em Salvar correção. EFETIVADO exige data válida não futura em America/Bahia; categoria e valor respeitam o contrato existente. O vínculo atual é mostrado como preservado, sem inventar nome; substituir usa o seletor paginado de centros existentes, sem UUID digitado.

Excluir mostra descrição/tipo/valor/situação, informa retirada da lista ativa com histórico preservado e exige motivo e checkbox de confirmação. DELETE envia body com motivo e versão, e somente 204 confirma a exclusão. Não altera animais/lotes/pastos ou apaga fisicamente dados. Após sucesso, recarrega a página atual mantendo filtros; a lógica existente ajusta página vazia. Sucesso confirmado é independente de falha posterior da consulta. Eventos continuam acessíveis pelo GET historico do registro excluído.

HTTP 409 bloqueia reenvio e conserva intenção. Atualizar dados consulta estado atual e histórico; mostra diferenças e versões, sem POST/PATCH/DELETE. Usar versão atual para revisão é ação explícita: aplica somente os campos da intenção original sobre a nova base, preservando mudanças de terceiros em campos não editados. Um novo clique de salvar/confirmar é exigido, inclusive novo checkbox de exclusão ou correção de situação quando pertinente. Não reenviar automaticamente com versão substituída.

Rede/timeout/5xx preservam intenção somente em memória enquanto a página está montada; fechar e retomar não a descartam. Uma alteração incerta impede iniciar outra edição/exclusão até retomar ou encerrar explicitamente a verificação com aviso. Consulta de estado/histórico nunca conclui sucesso só por coincidência de valores. PATCH não tem idempotência de tentativa: não há botão de reenvio cego; adotar nova base exige revisão, e ausência de delta bloqueia gravação para não criar evento redundante. DELETE incerto pode ser reenviado manualmente com payload original, usando a idempotência existente; só 204 confirma. Encerrar verificação não desfaz alterações nem envia operação. Intenção não é gravada no navegador, e recuperações anteriores de cadastro/confirmação permanecem separadas e intactas.

Histórico é somente leitura e mostra todos os eventos retornados, em ordem de versão e instante como desempate, com ação, autor, instante local America/Bahia, motivo, versão, origem/exclusão e valores antes/depois. Correções destacam campos alterados. Valores usam BRL; datas civis mantêm o dia ISO sem converter fuso; instantes indicam America/Bahia. Valores/autor/motivo/instante ausentes são informados como ausentes, sem inventar dados. JSON bruto não é a interface principal; nada permite editar/apagar evento. Falha de consulta permite atualizar o histórico.

Nenhuma alteração de backend, domínio, contratos, migrations ou dependências foi necessária. Naquele marco, a integração dos filtros avançados ficou para a FIN-005.5, após a FIN-004.5. As interfaces sem recorrências seguem os contratos da FIN-004, independentemente da FIN-003.

## FIN-004.1 — Listagem de lançamentos por período

A consulta JWT em `GET /api/v1/financeiro/lancamentos` aceita `ano` de 1 a 9999, `mes` opcional de 1 a 12 e `baseData` com `REFERENCIA` ou `EFETIVACAO`. Informar mês ou base exige ano. Valores temporais vazios ou inválidos retornam 400. Com ano e sem mês, o intervalo abrange o ano inteiro. Com ano e sem base, usa a referência. Sem os três parâmetros, mantém a listagem global.

As consultas incluem os extremos e aceitam períodos futuros. Referência usa a data da transação e pode incluir pendentes. Efetivação usa a data de pagamento ou recebimento e inclui apenas efetivados. A consulta combina tipo e situação, exclui registros apagados logicamente e retorna página vazia para combinações válidas sem correspondência, como efetivação com situação pendente. Ordena pela data da base decrescente e pelo UUID crescente. Paginação e contagem ocorrem no banco. Consultar preserva registros, versões e histórico.

A entrega cobre somente período, limites, tipo, situação e paginação em AC-710. A FIN-004.2 complementa essa cobertura com categoria e centro. A FIN-004.3 cobre AC-709 e a FIN-004.4 cobre AC-708. O fechamento formal da T-703 permanece pendente.

## FIN-004.2 — Filtrar lançamentos por categoria e centro de custo

O GET autenticado `/api/v1/financeiro/lancamentos` aceita os filtros opcionais `categoria`, `tipoDeCusto` e `referenciaId` na listagem global e junto aos filtros temporais. Todos os filtros são combinados com AND. A categoria usa o nome de um valor dos enums de despesa ou receita. Seu tipo é inferido quando omitido. Se informado, o tipo deve ser compatível com a categoria.

O tipo de centro aceita GERAL, ANIMAL, LOTE ou PASTO. O UUID canônico da referência exige ANIMAL, LOTE ou PASTO. Os três tipos específicos também podem ser consultados sem UUID. O filtro lê o centro gravado no lançamento, mesmo quando o cadastro pecuário já não está disponível. Origem operacional e centro são independentes.

Parâmetros vazios, valores desconhecidos e combinações inválidas retornam 400. Consultas válidas sem correspondência retornam 200 com página vazia. O contrato de paginação, a ordenação e a exclusão lógica seguem a FIN-004.1. O frontend atual continua compatível.

Exemplo de consulta:

    GET /api/v1/financeiro/lancamentos?ano=2024&mes=2&baseData=REFERENCIA&tipo=DESPESA&situacao=PENDENTE&categoria=NUTRICAO&tipoDeCusto=LOTE

A ordem autorizada é FIN-004.1 (período), FIN-004.2 (filtros avançados), FIN-004.3 (pendências e vencidos), FIN-004.4 (resumo), FIN-004.5 (validação integrada), FIN-005 (interfaces sem recorrências) e FIN-006 (homologação desse escopo). A FIN-003 permanece no backlog. Consultas, filtros, pendências e resumo usam os lançamentos já existentes, sem geração mensal prévia. A homologação desse escopo é distinta do fechamento integral da feature.

## FIN-004.3 — Consultar contas pendentes e vencidas

`GET /api/v1/financeiro/pendencias` exige JWT e retorna a página existente de lançamentos. Despesas pendentes são contas a pagar, e receitas pendentes são contas a receber. Somente lançamentos ativos em situação PENDENTE participam.

O parâmetro `vencidas` ausente inclui todas as pendências. `true` inclui contas com vencimento anterior ao dia atual em America/Bahia. `false` inclui contas que vencem hoje ou no futuro e contas sem vencimento. O parâmetro aceita true e false sem distinção de maiúsculas. Valor vazio ou inválido retorna 400.

Sem período, a consulta inclui pendências de exercícios anteriores. Com `ano` de 1 a 9999 e `mes` opcional de 1 a 12, filtra pela data de referência com limites inclusivos. Informar mês exige ano. Os filtros opcionais `tipo`, `categoria`, `tipoDeCusto` e `referenciaId` seguem a FIN-004.2, inclusive para referências históricas. As regras de paginação são `pagina=0`, `tamanho=20` e máximo de 100. Consultas válidas sem registros retornam 200 com página vazia.

A ordem é por vencimento crescente, com os nulos ao final e UUID crescente no desempate. A consulta preserva registros, versão e histórico. O resumo está disponível na API desde a FIN-004.4 e a FIN-003 permanece adiada.

Exemplo de contas a receber vencidas:

    GET /api/v1/financeiro/pendencias?tipo=RECEITA&vencidas=true

## FIN-004.4 — Resumo financeiro mensal e anual

`GET /api/v1/financeiro/resumo` exige JWT. Aceita `ano` obrigatório entre 1 e 9999 e `mes` opcional entre 1 e 12. Sem mês, consolida o ano inteiro. Os limites `inicio` e `fim` são inclusivos. Parâmetros inválidos retornam 400. Um período sem lançamentos retorna 200 com os sete valores monetários zerados.

`receitasRecebidas` e `despesasPagas` somam efetivados por data de efetivação. `resultado` subtrai despesas pagas de receitas recebidas. `receitasPendentes` e `despesasPendentes` usam a referência e a situação atual. `receitasVencidas` e `despesasVencidas` são o subconjunto das pendentes cujo vencimento é anterior ao dia atual em America/Bahia. Vencimento de hoje, futuro ou ausente fica fora do total vencido.

A consulta consolida lançamentos ativos em uma única leitura agregada. Valores são decimais. O total anual soma movimentações do ano. O resultado do período mede fluxo de caixa. Saldo bancário, posição histórica das pendências e conciliação estão fora deste contrato. O frontend atual segue com as interfaces existentes.

Exemplo:

    GET /api/v1/financeiro/resumo?ano=2027&mes=1

## FIN-004.5 — Validação integrada das consultas

A integração do frontend pode usar os contratos autenticados de listagem por referência ou efetivação, pendências e vencidos, e resumo mensal ou anual. A listagem e as pendências retornam páginas. O resumo consolida o período inteiro. As consultas refletem o estado atual após cadastro, pagamento, recebimento, correção e exclusão lógica. Lançamentos excluídos continuam acessíveis pelo histórico.

A validação integrada confere os totais do resumo contra as páginas elegíveis e a consolidação anual contra os meses sob a mesma data de consulta. O calendário de vencimento permanece America/Bahia. A FIN-003 permanece no backlog. Na sequência da validação integrada, a FIN-005.5 usa esses contratos para os filtros avançados do frontend.

A FIN-004 foi encerrada funcionalmente após aprovação dos cenários integrados em H2 e PostgreSQL e do harness completo. A situação formal da T-703 permanece pendente no SDD. As [evidências da FIN-004.5](../../../docs/exec-plans/fin-004-5-validacao-integrada.md) detalham a cobertura e as limitações.

## FIN-005.5 — Filtros avançados na página Financeiro

A página protegida `/financeiro` abre com a listagem global. Os controles mostram o rascunho e indicam alterações por aplicar. Aplicar filtros consulta a primeira página com a combinação escolhida. Limpar filtros restaura a consulta global e limpa os controles.

Ano vazio representa todos os anos. Mês e base temporal só ficam disponíveis com ano válido. A base padrão ao informar ano é referência. O filtro de categoria usa categorias compatíveis com o tipo selecionado. Com tipo livre, mostra categorias de receitas e despesas. Alterar o tipo limpa uma categoria incompatível.

ANIMAL, LOTE e PASTO aceitam todos os registros do tipo, um registro selecionado na lista paginada ou um UUID histórico informado explicitamente. Trocar o tipo de centro limpa a referência e reinicia o seletor. GERAL e todos os centros ficam sem referência. Cadastro e correção seguem com seleção de centro obrigatória quando aplicável.

O GET `/api/v1/financeiro/lancamentos` usa o contrato da FIN-004.1 e FIN-004.2. Envia a página e o tamanho e, quando aplicáveis, ano, mês, baseData, tipo, situação, categoria, tipoDeCusto e referenciaId. A lista mostra os resultados do servidor. Na base de efetivação mostra Efetivação ao lado de Referência. Vazio global, ausência de correspondências, carregamento e falha de consulta têm mensagens próprias.

Atualizar, paginar e recarregar após cadastro, pagamento, recebimento, correção ou exclusão usam os filtros aplicados. Se a página se tornar inválida, a tela consulta a última disponível. As consultas obsoletas são canceladas. A confirmação da operação permanece válida mesmo se o registro sair dos filtros ou se a recarga falhar.

A FIN-005.6 acrescenta as abas de contas a pagar e a receber e torna recolhíveis os filtros da FIN-005.5. Recorrências permanecem no backlog.

## FIN-005.6 — Contas a pagar e a receber

A página Financeiro tem as abas **Lançamentos**, **Contas a pagar** e **Contas a receber**. Cada aba começa com consulta global, mantém seus próprios filtros aplicados, rascunho e página e recarrega ao ser selecionada. As abas podem ser percorridas com as setas, Home e End.

O botão **Filtros** abre e recolhe o painel nas três abas. O painel inicia fechado e conserva o que foi digitado. O contador mostra os critérios ativos. A base padrão Referência e o tipo fixo da aba não contam como filtros extras. A indicação de alterações por aplicar é visível também com o painel fechado. Aplicar ou limpar volta à primeira página, recolhe os campos e devolve o foco ao botão. Abrir e recolher o painel não refaz as consultas.

Contas a pagar e a receber usam o GET autenticado `/api/v1/financeiro/pendencias`, com tipo DESPESA ou RECEITA respectivamente, página inicial 0 e tamanho 20. Ano e mês opcionais usam a referência. Categoria, centro e UUID histórico reutilizam as validações de Lançamentos. O filtro Vencimento envia `vencidas=true` para vencidas, `vencidas=false` para não vencidas e omite o parâmetro para todas. A interface preserva a ordem e a paginação da API.

A tabela mostra descrição, categoria, referência, vencimento, classificação, valor e ações. Com o dia civil de America/Bahia, o vencimento pode ser **Vencida**, **Vence hoje**, **A vencer** ou **Sem vencimento**. A indicação é visual. Pagamento, recebimento, correção, exclusão e histórico reutilizam os fluxos existentes. Após confirmação, a aba ativa recarrega com os mesmos critérios e ajusta a página se ela deixar de existir. Trocar de aba cancela consultas obsoletas e preserva tentativas e investigações pendentes.

A FIN-005.7 disponibiliza o dashboard mensal e anual e os cards financeiros no Painel Executivo. Recorrências permanecem no backlog.

## FIN-005.7 — Visão geral financeira e painel executivo

O menu Financeiro expande os links **Visão geral** e **Lançamentos**, com indicação da rota ativa. A rota protegida `/financeiro` mantém as três abas operacionais. Em `/financeiro/visao-geral`, o período inicial é o mês e ano atuais em America/Bahia. Alterar ano ou mês atualiza a consulta. A opção Ano inteiro envia apenas ano. O botão Atualizar resumo refaz a consulta do período selecionado.

O GET autenticado `/api/v1/financeiro/resumo` fornece receitas recebidas, despesas pagas, resultado de caixa, contas a receber e a pagar, receitas vencidas e despesas vencidas. Os cards mostram os totais da API em BRL e distinguem resultado positivo, negativo e zerado. Vencidos já integram os valores pendentes. Carregamento e falha têm estados próprios, com nova tentativa em caso de falha.

No Painel Executivo, a seção **Financeiro do mês** identifica o mês atual e mostra faturamento recebido, despesas pagas e resultado de caixa, com atualização manual e acesso à Visão geral. A consulta ao resumo é independente da consulta aos indicadores pecuários. Os cálculos da safra seguem os contratos originais.

Alternar entre os submenus financeiros preserva a aba, filtros, página e investigação operacional, cancela leituras obsoletas e consulta dados atualizados ao retornar. A visão geral não executa mutações. Conciliação, saldo bancário e recorrências permanecem fora da entrega. FIN-005 foi encerrada funcionalmente no escopo sem recorrências após aprovação dos testes, harnesses e verificação visual documentados no [plano FIN-005.7](../../../docs/exec-plans/fin-005-7-dashboard-financeiro.md). O fechamento formal da T-704 permanece pendente no SDD; esta evidência não aprova AC-708 ou AC-709 integralmente. A próxima etapa é a homologação FIN-006.

## FIN-006.1 — Homologação do backend

A [matriz de homologação](../../../docs/exec-plans/fin-006-1-homologacao-backend.md) relaciona os contratos financeiros às verificações de domínio, HTTP e PostgreSQL, incluindo concorrência entre operações e rollback da auditoria. A FIN-006.2 cobre o frontend e a T-705 continua pendente.

## FIN-006.2 — Homologação do frontend

A [matriz de homologação](../../../docs/exec-plans/fin-006-2-homologacao-frontend.md) relaciona as interfaces aos critérios e registra a recuperação de uma exclusão incerta ao alternar entre Lançamentos e Visão geral. A homologação integrada com backend e PostgreSQL reais segue para a FIN-006.3 da T-705.

## FIN-006.3 — Homologação integrada

O [roteiro e as evidências](../../../docs/exec-plans/fin-006-3-homologacao-integrada.md) relacionam as operações na interface ao histórico, às respostas autenticadas da API e aos dados em PostgreSQL 17 após reinicialização. A T-705 segue aberta para as regressões pecuárias da FIN-006.4.

## FIN-006.4 — Regressão dos módulos pecuários

Os contratos de AC-713, AC-714 e AC-715 foram revisados contra testes de usecase, HTTP e persistência. A [matriz FIN-006.4](../../../docs/exec-plans/fin-006-4-regressao-pecuaria.md) registra as evidências para compras, aquisições históricas, venda separada, exclusão de animais e indicadores de despesas. Os cenários adicionais comprovam no PostgreSQL que a aquisição histórica não gera despesa e que uma falha ao persistir a despesa reverte também o animal. A FIN-006.4 foi concluída funcionalmente após aprovação dos harnesses. O fechamento formal da T-705 permanece pendente.


## FIN-006.5 — Consolidação da homologação sem recorrências

A [matriz consolidada](../../../docs/exec-plans/fin-006-5-fechamento-financeiro.md) reúne implementação, testes e limites formais por AC-700–AC-744. O complemento verifica diretamente no PostgreSQL que receita manual da venda não duplica receita operacional nem margem por hectare. O roteiro real reconcilia dois meses distintos, a soma dos doze meses, exclusão de outro exercício e sete indicadores com vencidos positivos, respeitando a referência do período e America/Bahia. Cadastro, confirmação e exclusão com resposta perdida preservam chave, identidade, payload, versão e auditoria nos reenvios manuais.

Os contratos HTTP e comportamentos de produção permanecem os mesmos. O encerramento funcional restringe-se ao escopo sem recorrências e depende dos resultados registrados no plano. A feature e T-705 continuam formalmente pendentes; AC-705–AC-707 permanecem adiados com FIN-003. O reporter `exitcode` não fornece prova individual suficiente para transformar o sucesso global em aprovação indiscriminada.
