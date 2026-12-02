# Domínio: Financeiro Essencial

## Situação atual e proposta

O domínio e a persistência de receitas e despesas estão implementados em FIN-002.1–FIN-002.2. Compras operacionais com valor geram despesas PENDENTE; indicadores produtivos continuam consultando despesas por ocorrência. FIN-002.3 acrescenta cadastro e consulta por UUID via API autenticada, com validação de centros existentes. FIN-002.4 permite confirmar pagamentos e recebimentos integrais. FIN-002.5 acrescenta correção, exclusão lógica, auditoria, versão e cadastro idempotente. FIN-005.1 acrescenta a página Financeiro com listagem, filtros por tipo/situação e paginação. FIN-005.2 acrescenta cadastro manual pela interface. FIN-005.3 confirma pagamentos/recebimentos e recupera tentativas; FIN-005.4 acrescenta correção, exclusão lógica e histórico pela interface. A API oferece consultas por período desde a FIN-004.1 e filtros de categoria e centro desde a FIN-004.2. A FIN-004.3 disponibiliza pendências e vencidos na API. A FIN-004.4 disponibiliza o resumo mensal e anual na API. A FIN-005.5 integra os filtros avançados à listagem da página Financeiro. Recorrências permanecem no backlog.

A [especificação](../../.spec/features/financeiro-essencial/spec.md) concentra critérios verificáveis, DER, contratos e estratégia de evolução. As [tarefas](../../.spec/features/financeiro-essencial/tasks.md) definem as entregas seguintes.

## Operações do produtor

- Contas fixas (FIN-003, backlog): cadastrar salário do vaqueiro, energia, internet ou água como despesa mensal. A geração de competências será explícita e sem agendador. Cada lançamento é independente; corrigir ou pagar um mês não altera os outros.
- Despesas avulsas: informar descrição, valor positivo, categoria, referência e vencimento opcional para sal, medicamentos, combustível, manutenção e serviços.
- Receitas: registrar manualmente venda de animais, leite, produtos, serviços ou outras receitas enquanto não houver integração.

As categorias são enums fixos; despesas preservam as categorias atuais. Centros GERAL, ANIMAL, LOTE e PASTO continuam disponíveis, sem rateios.

## Pendência e dinheiro movimentado

PENDENTE aparece como Pendente. EFETIVADO aparece como Pago para despesas e Recebido para receitas. Pagamento e recebimento são integrais e exigem data efetiva conhecida. Não há parcelas nem pagamentos parciais.

Referência indica quando a operação ocorreu ou sua competência. Efetivação indica quando o dinheiro foi pago ou recebido. Exemplo: despesa de dezembro de 2026 paga em janeiro de 2027 aparece no histórico de dezembro por referência e nas despesas pagas de janeiro por efetivação.

Resultado do período = receitas recebidas − despesas pagas. Não é saldo bancário. Pendências não alteram esse resultado. Consultar mês ou ano usa a mesma tabela; contas sem vencimento não são vencidas e vencimento hoje ainda não é atraso. A lista global de pendências inclui contas de anos anteriores; pendências do resumo usam a referência no período e a situação atual.

## Correções e proteção contra duplicidade

Correções e exclusões exigem motivo e preservam autor, instante e antes/depois. Exclusão é lógica e retira o lançamento dos totais. Reenvios de cadastro e confirmações repetidas seguem seus contratos de idempotência. Para a futura FIN-003, a geração concorrente deverá evitar duplicação e a geração posterior deverá respeitar a exclusão de despesas recorrentes.

O histórico fica na própria linha em JSONB, conforme decisão da FIN-001. O calendário de vencimento seguirá America/Bahia. A geração mensal pertence à FIN-003, que foi adiada. A consulta por mês ou ano da FIN-004 usa os lançamentos existentes.

O financeiro começa do zero, sem registros antigos. Todos os lançamentos exigem descrição e situação; PENDENTE não tem data efetiva e EFETIVADO exige a data real do pagamento ou recebimento. Não há marcador ou classificação especial de legado financeiro.

## Relação com Rebanho e Vendas

Compra operacional com valor continua criando uma despesa vinculada ao animal; valor de compra não comprova pagamento. Aquisição histórica continua sem efeito financeiro atual. Indicadores existentes mantêm despesas por referência, separados do resultado por efetivação.

Venda de animais é operação pecuária independente. Hoje ela é individual e não gera receita financeira automática. Receita manual não vende animais nem encerra lotes. Em outra sprint, uma negociação poderá conter vários animais com registros individuais, lote de origem e baixa atômica; gerará uma única receita por negociação. Receitas geradas pela negociação terão origem explícita para evitar duplicações; receitas manuais são operações independentes.

## Fora do MVP

Vendas múltiplas e integração automática pertencem à sprint Vendas. Também ficam fora: parcelas, pagamentos parciais, contas e conciliação bancária, rateios complexos, contabilidade formal, custos individuais avançados, relatórios complexos de rentabilidade, Excel e comprovantes.

## API disponível na FIN-002.3

POST `/api/v1/financeiro/lancamentos` cadastra receita/despesa e retorna 201 com Location, UUID gerado e dados normalizados. GET `/api/v1/financeiro/lancamentos/{id}` retorna 200 ou 404; payload/UUID inválido retorna 400. Ambos exigem JWT válido. O cliente informa os atributos básicos do domínio, sem definir UUID ou origem operacional. O cadastro aceita PENDENTE ou EFETIVADO com data efetiva válida; centros ANIMAL, LOTE e PASTO precisam existir e GERAL não recebe referência.

Na FIN-002.3, cada POST válido criava um lançamento. A FIN-002.5 acrescentou `chaveOperacao`, idempotência, edição e exclusão lógica. Para o contrato vigente, consulte as seções das entregas posteriores.

## Confirmação disponível na FIN-002.4

POST `/api/v1/financeiro/lancamentos/{id}/pagar` para despesa e `/receber` para receita, com JWT e apenas `dataEfetivacao` obrigatória e não futura. Retorna 200 com situação EFETIVADO e a data real, mantendo integralmente os demais dados. Mesma data repetida retorna 200 sem nova alteração; outra data ou ação incompatível retorna 409. Payload/data/UUID inválido retorna 400; UUID inexistente, 404. Valores parciais e outros campos não pertencem ao payload e são rejeitados.

Confirmações concorrentes usam bloqueio da linha dentro da transação. A proteção de repetição da confirmação não depende de chave de cadastro. O atributo `versao` do contrato final e o controle otimista permanecem reservados para FIN-002.5, assim como auditoria, correções/exclusões e idempotência de cadastro.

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

## Listagem disponível na FIN-005.1

A página protegida `/financeiro` fica no menu principal, com adaptação para desktop e mobile. Apresenta receitas e despesas reais com descrição, valor em reais, tipo, categoria, referência e situação. PENDENTE aparece como Pendente; EFETIVADO como Pago ou Recebido conforme o tipo. É possível combinar filtros de tipo e situação, navegar com Anterior/Próxima e atualizar os dados. Carregamento, ausência de lançamentos e falha de comunicação são informados; a falha permite tentar novamente.

GET `/api/v1/financeiro/lancamentos` aceita pagina (padrão 0), tamanho (padrão 20, de 1 a 100), tipo e situacao opcionais. Responde com o contrato Pagina e os DTOs de lançamento existentes. Filtra e pagina no banco, exclui removidos logicamente das linhas e contagens, ordena referência decrescente e UUID crescente. Exige JWT. Consultas não criam nem alteram lançamentos. A tela mantém somente a página consultada e ignora respostas de consultas anteriores.

Cadastro, confirmação, correção, exclusão e histórico pela interface, assim como recorrências e resumos, não fazem parte desta entrega. FIN-005.2 é a próxima etapa de cadastro pela interface. O backend anterior continua disponível para suas operações já documentadas.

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

### Recuperação de correção com investigação incompleta — FIN-005.4

Usar versão atual para revisão exige que a última consulta do lançamento e do histórico tenha sucesso, com identidade/tipo compatíveis e lançamento ativo, sem consulta ou envio em andamento. Histórico vazio válido permite revisão; falha de histórico não permite. Cada nova consulta ou envio de PATCH ou DELETE descarta os resultados anteriores para essa autorização. Se o novo envio falhar, a revisão exige outra consulta completa e usa a intenção e o motivo do envio mais recente. O reenvio manual do DELETE incerto mantém o payload original. A proteção vale tanto para a ação visível quanto para a função de adoção.

Quando apenas uma consulta funciona, a investigação permanece incompleta: campos, motivo, versão original e intenção são preservados. O histórico continua acessível mesmo se o lançamento estiver indisponível. É possível consultar novamente ou encerrar explicitamente a investigação. Recuperar ambas as consultas libera a adoção explícita, reaplicando apenas o delta original e exigindo nova confirmação; nenhum PATCH é enviado por consultar ou adotar. A idempotência do DELETE permanece inalterada.

## FIN-004.1 — Consultar lançamentos por mês ou ano

A listagem autenticada aceita `ano` (1 a 9999) e, opcionalmente, `mes` (1 a 12). A base padrão é `REFERENCIA`, que usa a data de referência e pode listar lançamentos pendentes e efetivados. Para consultar pagamentos e recebimentos ocorridos no período, use `baseData=EFETIVACAO`. A base explícita exige ano. O ano ou mês inclui o primeiro e o último dia, inclusive para períodos futuros. Sem os parâmetros temporais, o frontend continua consultando a listagem global.

Por exemplo, `GET /api/v1/financeiro/lancamentos?ano=2027&mes=1&baseData=EFETIVACAO&tipo=DESPESA` lista despesas pagas em janeiro. Tipo e situação podem ser combinados. Efetivação com situação pendente retorna página vazia. Lançamentos excluídos permanecem acessíveis pelo histórico. A lista ordena pela data selecionada da mais recente à mais antiga, com UUID crescente em caso de empate.

A FIN-003 foi adiada. A FIN-004 consulta os lançamentos existentes e pode avançar independentemente da geração mensal. Categoria e centro de custo estão disponíveis na API desde a FIN-004.2.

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

A FIN-004 foi encerrada funcionalmente após aprovação dos cenários integrados em H2 e PostgreSQL e do harness completo. A situação formal da T-703 permanece pendente no SDD. As [evidências da FIN-004.5](../exec-plans/fin-004-5-validacao-integrada.md) detalham a cobertura e as limitações.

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

Alternar entre os submenus financeiros preserva a aba, filtros, página e investigação operacional, cancela leituras obsoletas e consulta dados atualizados ao retornar. A visão geral não executa mutações. Conciliação, saldo bancário e recorrências permanecem fora da entrega. A FIN-005 está funcionalmente concluída para o escopo sem recorrências. O fechamento formal da T-704 continua pendente no SDD e AC-708/AC-709 não recebem aprovação integral por esta entrega. A próxima etapa é a homologação FIN-006.

## FIN-006.1 — Homologação do backend

A [matriz de homologação](../exec-plans/fin-006-1-homologacao-backend.md) relaciona os contratos financeiros às verificações de domínio, HTTP e PostgreSQL, incluindo concorrência entre operações e rollback da auditoria. A FIN-006.2 cobre o frontend e a T-705 continua pendente.

## FIN-006.2 — Homologação do frontend

A [matriz de homologação](../exec-plans/fin-006-2-homologacao-frontend.md) relaciona as interfaces aos critérios e registra a recuperação de uma exclusão incerta ao alternar entre Lançamentos e Visão geral. A homologação integrada com backend e PostgreSQL reais segue para a FIN-006.3 da T-705.

## FIN-006.3 — Homologação integrada

O [roteiro e as evidências](../exec-plans/fin-006-3-homologacao-integrada.md) relacionam as operações na interface ao histórico, às respostas autenticadas da API e aos dados em PostgreSQL 17 após reinicialização. A T-705 segue aberta para as regressões pecuárias da FIN-006.4.

## FIN-006.4 — Regressão dos módulos pecuários

A [matriz da regressão](../exec-plans/fin-006-4-regressao-pecuaria.md) relaciona AC-713 a AC-715 aos testes de compras, aquisição histórica, vendas, exclusão de animais e indicadores. O cadastro de aquisição histórica com valor foi conferido no PostgreSQL real. A aquisição conserva sua data e valor e não cria lançamento financeiro. Uma compra cuja despesa falha no PostgreSQL reverte também o animal. Os demais cenários reaproveitam as suítes existentes, inclusive os testes HTTP executados sobre PostgreSQL. A T-705 continua aberta para FIN-006.5 e provas formais.

A FIN-006.4 foi concluída funcionalmente com 210 testes PostgreSQL aprovados, incluindo os dois cenários novos. As consultas pecuárias de despesas e os fluxos de compra, venda e exclusão passaram nas suítes existentes. A FIN-006.5 consolida a estabilidade e o fechamento do escopo sem recorrências, conforme a seção seguinte.


## FIN-006.5 — Consolidação da homologação

A [matriz consolidada e as evidências](../exec-plans/fin-006-5-fechamento-financeiro.md) reúnem a validação do escopo sem recorrências. Receita financeira manual de uma venda não aumenta a receita operacional nem altera a margem produtiva por hectare. Os resumos mensais e anuais foram reconciliados entre interface, API e PostgreSQL, inclusive com vencidos positivos, datas em exercícios distintos e reenvios manuais após perda real de resposta. Nenhum contrato ou cálculo de produção foi alterado.

A FIN-003 permanece no backlog. O fechamento funcional do escopo entregue é separado da aprovação formal da T-705 e da feature, que exige as provas individuais e os critérios de recorrências ainda pendentes. Os resultados das três rodadas de estabilidade frontend e do harness estão registrados no plano FIN-006.5.


## Encerramento funcional da sprint

FIN-001, FIN-002, FIN-004, FIN-005 e FIN-006 estão concluídas funcionalmente para o escopo sem recorrências. FIN-003 continua no backlog; portanto, geração de contas recorrentes não está disponível. A [matriz final de escopo, evidências e condições de integração](../exec-plans/financeiro-essencial-encerramento.md) e o [plano FIN-006.5](../exec-plans/fin-006-5-fechamento-financeiro.md) registram a homologação e os resultados.

Na validação final de 02/12/2026, o harness completo passou com 573 testes backend, 195 frontend e 211 PostgreSQL; o diff passou. A auditoria SDD conserva 215 erros e 94 avisos, sem prova formal integral da T-705. O estado funcional não altera esse estado formal.
