# Cadastrar receitas e despesas pela página Financeiro

Documento vivo conforme `.agents/PLANS.md`. Branch `feature/financeiro-core`, árvore inicial limpa, execução local sequencial sem commit, PR ou merge. A skill onp-spec-driven ancora critérios e auditoria; esta entrega fica limitada ao frontend financeiro, testes e documentação autorizados.

## Purpose / Big Picture

O produtor abrirá Novo lançamento em /financeiro, escolherá Receita/Despesa e registrará campos financeiros e um centro existente sem digitar UUID. A confirmação virá do POST existente; a lista será recarregada mantendo filtros e página. Resposta incerta não poderá gerar outra chave silenciosamente.

## Progress

- [x] (2026-11-14) Conferir branch/árvore limpa e ler documentos, formulário Rebanho, cliente JWT, APIs de centros, cadastro idempotente e testes existentes. IDs AC-722–AC-728/T-707 disponíveis.
- [x] (2026-11-14) T-707.1: modal responsivo e acesso/cancelamento.
- [x] (2026-11-14) T-707.2: categorias, campos condicionais e seleção paginada de centros existentes.
- [x] (2026-11-14) T-707.3: POST com chave por operação, exclusão mútua de envios e reenvio seguro.
- [x] (2026-11-14) T-707.4: sucesso, recarga e erros distintos sem perda do formulário.
- [x] (2026-11-14) T-707.5: testes, documentação, todos os scripts e auditoria.

## Surprises & Discoveries

Um teste de teclado expôs ordenação inadequada do seletor múltiplo de focáveis; o seletor único :is(...):not(:disabled) corrigiu o ciclo de Tab. Cadastro e centros receberam timeout de 15 segundos para permitir recuperação em vez de deixar o formulário indefinidamente em envio.

Todos os centros já têm GET paginado: /api/v1/animais (brincoRgd), /lotes e /pastos (nome). As portas financeiras aceitam qualquer referência existente do tipo escolhido; não inventar filtro de ativo ou lote aberto no frontend. A lista financeira já descarta respostas antigas e mantém paginação. O backend compara a chave com o conteúdo ORIGINAL, mesmo após correção/exclusão; editar conteúdo após falha de rede pode gerar conflito, nunca deve criar nova chave automaticamente.

## Decision Log

Em 2026-11-14: reutilizar o Axios compartilhado, DTO financeiro e Pagina existentes, sem dependências novas. A seleção de centro carrega uma página por vez com navegação, rótulos humanos e cancelamento de respostas antigas. GERAL é padrão e não consulta centros. Trocar tipo limpa categoria; trocar centro limpa referência; PENDENTE limpa data efetiva. Validações de formulário espelham contrato para feedback, sem nova regra financeira. O servidor continua autoridade.

A chave UUID nasce no primeiro envio válido. Após erro 400 os dados ficam editáveis e a chave acompanha o mesmo formulário. Após 409, o conflito mantém campos/chave/snapshot com edição e envio bloqueados. Fechar apenas oculta; descartar exige confirmação do risco de duplicidade, limpa sem enviar/gerar chave e mantém o modal aberto. A próxima chave nasce no primeiro envio válido. Após falha de rede/5xx, conservar snapshot completo, chave e dados na instância do formulário; bloquear edição e reenviar exatamente o snapshot. Fechar nesse estado apenas oculta; reabrir retoma, sem criar nova operação. Não persistir dados financeiros no navegador: retenção é em memória durante a permanência na página, sem promessa de recuperação após reload/saída. Envios em andamento não podem ser fechados/cancelados e têm bloqueio síncrono via ref, além do botão desabilitado.

Sucesso exige HTTP 201/200 e UUID de resposta. Recarregar lista é operação separada: falha de listagem não desfaz nem transforma cadastro confirmado em falha. Manter filtros/página; avisar quando puderem ocultar o resultado. Receita é somente um POST financeiro; não chamar rotas de venda/animal.

## Outcomes & Retrospective

Implementação funcional validada. Scripts individuais e check-all aprovados com 436 testes backend, 110 frontend, lint/build e 122 PostgreSQL, sem skips/falhas. Chrome confirmou layout em desktop/mobile e POST seguido da linha na lista usando fixture local. O backend real foi validado nas regressões PostgreSQL, sem alteração. git diff --check e novos arquivos sem whitespace inválido. Auditoria global retorna 1 (200 erros/94 avisos), registrada separadamente; não houve prova fictícia de critérios futuros ou modificação do gate. Entrega funcional realizada, fechamento formal do motor e feature maior permanecem pendentes.

## Context and Orientation

`frontend/src/features/financeiro/pages/FinanceiroPage.tsx` contém a lista existente; api/financeiroService.ts usa Axios; types/index.ts espelha LancamentoFinanceiroResponse. `application/.../RegistrarLancamentoFinanceiroRequest.java` (somente leitura) exige tipo/descricao/valor/categoria/dataReferencia/situacao/tipoDeCusto/chaveOperacao, opcionais vencimento/efetivacao/referenciaId. Não enviar id, origem, autor ou versão no cadastro. Categorias são os enums existentes; numérico positivo com até duas casas e máximo 9.999.999.999,99. Data de efetivação não futura no calendário America/Bahia; referência/vencimento futuros permitidos sem ordem obrigatória.

## Plan of Work

Adicionar tipos de entrada e opções de centro somente na feature financeira, métodos cadastrar/listarCentros no serviço existente, constantes de apresentação/validação e modal em components. Usar campo monetário em reais com vírgula ou ponto decimal e mensagem de formato; datas civis ISO sem conversão de fuso. Conectar modal e aviso de sucesso à página sem refatorar listagem. Manter o modal montado para preservar operações incertas.

Cobrir modal/serviço/página com Vitest/Testing Library e adaptador Axios real controlado; simular 201/200, 400/409, rede/5xx, demora e resposta perdida após persistência. Manter os testes anteriores e conferir o cadastro em Chrome desktop/mobile. Backend não será modificado; seus testes PostgreSQL existentes comprovam persistência/concorrência reais durante harness.

## Concrete Steps

Na raiz /Users/vbcripto/repositorios/sistemajcb executar ./scripts/check-frontend.sh, ./scripts/check-backend.sh, ./scripts/check-postgres.sh, ./scripts/check-all.sh, git diff --check e node .agents/skills/onp-spec-driven/scripts/onp-spec.mjs audit --ci. Logs temporários /tmp/fin52-*.log, nunca segredos. Docker necessário para PostgreSQL; erro não vira skip. Não executar verify global que atribua prova integral a critérios ainda parciais com reporter exitcode.

## Validation and Acceptance

AC-722 abre/fecha modal sem POST; AC-723/724 enviam despesas/receitas corretas com JWT e confirmação do UUID; AC-725 rejeita inválidos antes do POST; AC-726 preserva pendente/efetivado, datas e os quatro centros, inclusive registros além da primeira página; AC-727 impede concorrência local, reaproveita chave após perda de resposta e fecha/reabre sem reset; AC-728 mantém dados/erros e recarrega a página atual sem esconder falha da listagem. Conferir foco, Escape, campos e controles em desktop/mobile. Harness financeiro anterior deve passar sem alterações de backend/migrations/auth.

## Idempotence and Recovery

As alterações são reversíveis e apenas nos caminhos autorizados. Testes usam transporte controlado ou bancos descartáveis. No formulário, repetir operação incerta só reenvia seu snapshot; nunca criar outro UUID automaticamente na falha. Cancelamento antes de envio ou rejeição definitiva não grava. A retenção em memória termina ao sair da página; reabrir modal nessa página conserva a tentativa incerta.

## Interfaces and Dependencies

React/React Router, Axios, Lucide, Tailwind e Vitest já instalados. RegistrarLancamentoFinanceiroInput corresponde ao DTO existente; OpcaoCentro guarda id e rotulo, sem expor UUID como entrada digitável. cadastrar retorna LancamentoFinanceiro somente com resposta 200/201 e id. listarCentros(tipo,pagina,signal) retorna Pagina<OpcaoCentro>, tamanho 20. O modal recebe isOpen, onClose e onCadastrado; confirmar cadastro não aguarda a recarga de lista.

## Artifacts and Notes

Evidências detalhadas por critério e contagens em .spec/features/financeiro-essencial/tasks.md. Logs /tmp/fin52-*.log e capturas /tmp/fin52-{desktop,mobile}.png são temporários e não versionados. Arquivos da entrega:

    .spec/features/financeiro-essencial/spec.md
    .spec/features/financeiro-essencial/tasks.md
    docs/exec-plans/fin-005-2-cadastro.md
    docs/product/financeiro.md
    frontend/src/features/financeiro/api/financeiroService.ts
    frontend/src/features/financeiro/cadastroFinanceiro.ts
    frontend/src/features/financeiro/components/CentroFinanceiroSelect.tsx
    frontend/src/features/financeiro/components/LancamentoModalForm.tsx
    frontend/src/features/financeiro/pages/FinanceiroPage.tsx
    frontend/src/features/financeiro/types/index.ts
    frontend/tests/financeiro-cadastro.test.tsx
    frontend/tests/financeiro-service.test.ts

Atualização final 2026-11-14: registrar comportamento efetivo, limite de retenção em memória, todos os testes, conferência visual e pendências formais separadas, sem ampliar escopo.

## Correção pontual HTTP 409

Análise do commit f0c19e8 confirmou que o estado anterior permitia editar/repetir com a chave conflitante e descartava silenciosamente ao fechar. Corrigidos estado de conflito, guarda de submissão e recuperação explícita com window.confirm no padrão existente. Regressões cobrem botão/Escape/ícone, cancelamento e confirmação de descarte, ausência de geração automática e nova chave somente no envio válido. Não há mudança de API, backend, persistência ou autenticação.

Validação da correção: check-frontend e check-backend passaram isoladamente; check-all passou (código 0), incluindo check-postgres, com 436 testes backend, 27 node:test + 86 Vitest (113 frontend), lint/build e 122 PostgreSQL, zero falhas/erros/skips. git diff --check aprovado. Auditoria SDD: código 1, mesmas 200 pendências e 94 avisos globais, sem mudança de gate/provas. Logs temporários /tmp/fin52-409-{front,back,all,audit}.log.
