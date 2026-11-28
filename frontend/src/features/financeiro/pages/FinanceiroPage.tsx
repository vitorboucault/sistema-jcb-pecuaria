import { useEffect, useId, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw, Wallet, Plus } from 'lucide-react';
import { AlteracaoFinanceiraModal } from '../components/AlteracaoFinanceiraModal';
import { DialogoFinanceiro } from '../components/DialogoFinanceiro';
import { HistoricoFinanceiro } from '../components/HistoricoFinanceiro';
import { RecuperacaoConfirmacao } from '../components/RecuperacaoConfirmacao';
import { ConfirmacaoFinanceiraModal } from '../components/ConfirmacaoFinanceiraModal';
import { categorias, hojeFazenda } from '../cadastroFinanceiro';
import { LancamentoModalForm } from '../components/LancamentoModalForm';
import { FiltrosFinanceiros } from '../components/FiltrosFinanceiros';
import { financeiroService } from '../api/financeiroService';
import type { LancamentoFinanceiro, ConsultaLancamentos, FiltrosLancamentos, FiltrosPendencias, PaginaLancamentos, TipoLancamentoFinanceiro } from '../types';

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dataCivil = (data: string): string => data.split('-').reverse().join('/');
const botao = 'inline-flex items-center justify-center gap-2 rounded-lg border border-stone-700 px-4 py-2.5 text-sm font-medium hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-amber-500 disabled:opacity-40 disabled:cursor-not-allowed';

type Consulta = Pick<ConsultaLancamentos, 'pagina' | 'tamanho'> & { filtros: FiltrosLancamentos & FiltrosPendencias; tentativa: number };
const abas = [
    { id: 'lancamentos', titulo: 'Lançamentos', tipo: undefined },
    { id: 'pagar', titulo: 'Contas a pagar', tipo: 'DESPESA' },
    { id: 'receber', titulo: 'Contas a receber', tipo: 'RECEITA' },
] as const;
type Aba = typeof abas[number]['id'];
const consultaInicial = (): Consulta => ({ pagina: 0, tamanho: 20, filtros: {}, tentativa: 0 });

const classificacaoVencimento = (vencimento: string | null, hoje: string) => {
    if (!vencimento) return { texto: 'Sem vencimento', cor: 'border-stone-700 text-stone-300' };
    if (vencimento < hoje) return { texto: 'Vencida', cor: 'border-red-800 bg-red-950/60 text-red-300' };
    if (vencimento === hoje) return { texto: 'Vence hoje', cor: 'border-amber-800 bg-amber-950/60 text-amber-300' };
    return { texto: 'A vencer', cor: 'border-emerald-800 bg-emerald-950/60 text-emerald-300' };
};

function buscarContas(consulta: Consulta, tipo: TipoLancamentoFinanceiro | undefined, signal: AbortSignal) {
    const { pagina, tamanho, filtros } = consulta;
    if (!tipo) return financeiroService.listar({ pagina, tamanho, ...filtros }, signal);
    const { ano, mes, vencidas, categoria, tipoDeCusto, referenciaId } = filtros;
    return financeiroService.listarPendencias({ tipo, pagina, tamanho,
        ...(ano !== undefined ? { ano } : {}),
        ...(mes !== undefined ? { mes } : {}),
        ...(vencidas !== undefined ? { vencidas } : {}),
        ...(categoria ? { categoria } : {}),
        ...(tipoDeCusto ? { tipoDeCusto } : {}),
        ...(referenciaId ? { referenciaId } : {}),
    }, signal);
}

interface Resultado {
    consulta: Consulta;
    dados?: PaginaLancamentos;
    erro?: string;
}

export const FinanceiroPage = () => {
    const [alteracao, setAlteracao] = useState<{ id: string; modo: 'editar' | 'excluir'; aberto: boolean } | null>(null);
    const [pendente, setPendente] = useState(false);
    const [avisoAlteracao, setAvisoAlteracao] = useState<string | null>(null);
    const [concluida, setConcluida] = useState<{ id: string; modo: 'editar' | 'excluir' } | null>(null);
    const [historicoId, setHistoricoId] = useState<string | null>(null);
    const abrirAlteracao = (id: string, modo: 'editar' | 'excluir') => {
        setConcluida(null);
        if (pendente && alteracao && (alteracao.id !== id || alteracao.modo !== modo)) {
            setAvisoAlteracao('Existe uma alteração com resultado não resolvido. Retome ou encerre explicitamente a verificação antes de iniciar outra alteração.'); return;
        }
        setAvisoAlteracao(null); setAlteracao({ id, modo, aberto: true });
    };
    const [recuperado, setRecuperado] = useState<LancamentoFinanceiro | null>(null);
    const [revisaoConfirmacao, setRevisaoConfirmacao] = useState(0);
    const [confirmando, setConfirmando] = useState<LancamentoFinanceiro | null>(null);
    const [confirmado, setConfirmado] = useState<LancamentoFinanceiro | null>(null);
    const [modalAberto, setModalAberto] = useState(false);
    const [cadastrado, setCadastrado] = useState<LancamentoFinanceiro | null>(null);
    const [aba, setAba] = useState<Aba>('lancamentos');
    const abasId = useId();
    const [consultas, setConsultas] = useState<Record<Aba, Consulta>>(() => ({
        lancamentos: consultaInicial(), pagar: consultaInicial(), receber: consultaInicial(),
    }));
    const consulta = consultas[aba];
    const tipoPendente = abas.find(item => item.id === aba)?.tipo;
    const atualizarConsulta = (atualizar: (anterior: Consulta) => Consulta) =>
        setConsultas(estado => ({ ...estado, [aba]: atualizar(estado[aba]) }));
    const recarregar = () => atualizarConsulta(atual => ({ ...atual, tentativa: atual.tentativa + 1 }));
    const [resultado, setResultado] = useState<Resultado | null>(null);
    const carregando = resultado?.consulta !== consulta;
    const dados = carregando ? undefined : resultado?.dados;
    const erro = carregando ? undefined : resultado?.erro;

    const filtrosAplicados = consulta.filtros;
    const temFiltros = Object.keys(filtrosAplicados).length > 0;
    const porEfetivacao = filtrosAplicados.baseData === 'EFETIVACAO';
    const hoje = tipoPendente ? hojeFazenda() : '';
    const colunas = tipoPendente
        ? ['Descrição', 'Categoria', 'Referência', 'Vencimento', 'Classificação', 'Valor', 'Ações']
        : ['Descrição', 'Tipo', 'Categoria', 'Referência', ...(porEfetivacao ? ['Efetivação'] : []),
        'Situação', 'Valor', 'Ações'];

    useEffect(() => {
        const controller = new AbortController();
        const { pagina } = consulta;
        void buscarContas(consulta, tipoPendente, controller.signal)
            .then((dados) => {
                if (controller.signal.aborted) return;
                // Ajusta a página se registros tiverem sido removidos entre duas leituras.
                if (pagina > 0 && pagina >= dados.totalPaginas) {
                    setConsultas(estado => estado[aba] === consulta
                        ? { ...estado, [aba]: { ...consulta, pagina: Math.max(0, dados.totalPaginas - 1) } } : estado);
                    return;
                }
                setResultado({ consulta, dados });
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setResultado({ consulta, erro: tipoPendente ? 'Não foi possível carregar as contas pendentes. Tente novamente.'
                        : 'Não foi possível carregar os lançamentos financeiros. Tente novamente.' });
                }
            });
        return () => controller.abort();
    }, [aba, consulta, tipoPendente]);

    const selecionarAba = (destino: Aba) => {
        if (destino === aba) return;
        setResultado(null);
        setAba(destino);
    };

    const lista = (
            <section aria-label={tipoPendente ? 'Contas pendentes' : 'Lançamentos financeiros'} aria-busy={carregando} className="overflow-hidden rounded-xl border border-stone-800 bg-stone-900">
                {carregando && <p role="status" className="p-10 text-center text-sm text-emerald-400">{tipoPendente ? 'Carregando contas...' : 'Carregando lançamentos...'}</p>}
                {erro && <div role="alert" className="flex flex-col items-center gap-4 p-8 text-center text-red-300">
                    <AlertCircle aria-hidden="true" /><p>{erro}</p>
                    <button className={botao} onClick={recarregar}>Tentar novamente</button>
                </div>}
                {dados && dados.conteudo.length === 0 && <p role="status" className="p-10 text-center text-stone-400">
                    {tipoPendente
                        ? (temFiltros ? 'Nenhuma conta encontrada para os filtros selecionados.' : 'Nenhuma conta pendente.')
                        : (temFiltros ? 'Nenhum lançamento encontrado para os filtros selecionados.' : 'Nenhum lançamento financeiro cadastrado.')}
                </p>}
                {dados && dados.conteudo.length > 0 && <>
                    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={tipoPendente ? 'Tabela de contas pendentes' : 'Tabela de lançamentos'}>
                        <table className="w-full text-left text-sm">
                            <caption className="sr-only">{tipoPendente ? 'Contas pendentes, ordenadas por vencimento'
                                : `Receitas e despesas, ordenadas pela data de ${porEfetivacao ? 'efetivação' : 'referência'} mais recente`}</caption>
                            <thead className="border-b border-stone-800 bg-stone-950/50 text-xs uppercase tracking-wider text-stone-400">
                                <tr>{colunas.map((titulo) =>
                                    <th key={titulo} scope="col" className={`whitespace-nowrap px-5 py-4 ${titulo === 'Valor' ? 'text-right' : ''}`}>{titulo}</th>)}</tr>
                            </thead>
                            <tbody className="divide-y divide-stone-800">
                                {dados.conteudo.map(lancamento => {
                                    const vencimento = tipoPendente ? classificacaoVencimento(lancamento.dataVencimento, hoje) : null;
                                    return <tr key={lancamento.id} className="hover:bg-stone-800/40">
                                    <td className="min-w-48 max-w-sm break-words px-5 py-4 font-medium text-stone-100">{lancamento.descricao}</td>
                                    {!tipoPendente && <td className="px-5 py-4 text-stone-300">{lancamento.tipo === 'RECEITA' ? 'Receita' : 'Despesa'}</td>}
                                    <td className="whitespace-nowrap px-5 py-4 text-stone-300">{categorias[lancamento.categoria]}</td>
                                    <td className="whitespace-nowrap px-5 py-4 text-stone-300"><time dateTime={lancamento.dataReferencia}>{dataCivil(lancamento.dataReferencia)}</time></td>
                                    {porEfetivacao && <td className="whitespace-nowrap px-5 py-4 text-stone-300">
                                        {lancamento.dataEfetivacao
                                            ? <time dateTime={lancamento.dataEfetivacao}>{dataCivil(lancamento.dataEfetivacao)}</time>
                                            : '—'}
                                    </td>}
                                    {vencimento && <>
                                        <td className="whitespace-nowrap px-5 py-4 text-stone-300">{lancamento.dataVencimento
                                            ? <time dateTime={lancamento.dataVencimento}>{dataCivil(lancamento.dataVencimento)}</time>
                                            : '—'}</td>
                                        <td className="whitespace-nowrap px-5 py-4">
                                            <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${vencimento.cor}`}>
                                                {vencimento.texto}
                                            </span>
                                        </td>
                                    </>}
                                    {!tipoPendente && <td className="px-5 py-4"><span className={`inline-block rounded-full border px-2.5 py-1 text-xs font-medium ${lancamento.situacao === 'PENDENTE'
                                        ? 'border-amber-800 bg-amber-950/60 text-amber-300' : 'border-emerald-800 bg-emerald-950/60 text-emerald-400'}`}>
                                        {lancamento.situacao === 'PENDENTE' ? 'Pendente' : lancamento.tipo === 'DESPESA' ? 'Pago' : 'Recebido'}
                                    </span></td>}
                                    <td className={`whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums ${lancamento.tipo === 'RECEITA' ? 'text-emerald-400' : 'text-stone-100'}`}>{moeda.format(lancamento.valor)}</td>
                                    <td className="px-5 py-4"><div className="flex flex-wrap gap-2 min-w-48">{!lancamento.excluidoEm && <><button className={botao} onClick={() => abrirAlteracao(lancamento.id, 'editar')}>Editar</button><button className={botao} onClick={() => abrirAlteracao(lancamento.id, 'excluir')}>Excluir</button></>}
                                        <button className={botao} onClick={() => setHistoricoId(lancamento.id)}>Histórico</button>
                                        {!lancamento.excluidoEm && lancamento.situacao === 'PENDENTE' && <button className={botao} onClick={() => { setConfirmado(null); setConfirmando(lancamento); }}>{lancamento.tipo === 'DESPESA' ? 'Registrar pagamento' : 'Registrar recebimento'}</button>}</div></td>
                                </tr>;
                                })}
                            </tbody>
                        </table>
                    </div>
                    <nav aria-label="Paginação financeira" className="flex flex-col items-center justify-between gap-4 border-t border-stone-800 px-5 py-4 sm:flex-row">
                        <p role="status" className="text-sm text-stone-400">Página {dados.numeroPagina + 1} de {dados.totalPaginas} · {dados.totalElementos} {tipoPendente ? 'contas' : 'lançamentos'}</p>
                        <div className="flex gap-2">
                            <button className={botao} disabled={dados.numeroPagina === 0} onClick={() => atualizarConsulta(atual => ({ ...atual, pagina: atual.pagina - 1 }))}>
                                <ChevronLeft size={16} aria-hidden="true" /> Anterior
                            </button>
                            <button className={botao} disabled={dados.numeroPagina + 1 >= dados.totalPaginas} onClick={() => atualizarConsulta(atual => ({ ...atual, pagina: atual.pagina + 1 }))}>
                                Próxima <ChevronRight size={16} aria-hidden="true" />
                            </button>
                        </div>
                    </nav>
                </>}
            </section>
    );

    return (
        <div className="space-y-6 pb-8">
            <div className="flex flex-col gap-4 border-b border-stone-800 pb-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="flex items-center gap-3 text-2xl font-black tracking-tight text-white">
                        <Wallet className="text-amber-500" aria-hidden="true" /> Financeiro
                    </h1>
                    <p className="mt-2 text-sm text-stone-400">Acompanhe suas receitas e despesas.</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                <button className={`${botao} bg-amber-600 text-stone-950 font-bold hover:bg-amber-500`} onClick={() => { setCadastrado(null); setModalAberto(true); }}>
                    <Plus size={16} aria-hidden="true" /> Novo lançamento
                </button>
                <button className={botao} disabled={carregando}
                    onClick={recarregar}>
                    <RefreshCw size={16} aria-hidden="true" /> Atualizar
                </button>
                </div>
            </div>

            {avisoAlteracao && <p role="alert" className="rounded border border-amber-700 p-4">{avisoAlteracao}</p>}
            {pendente && alteracao && !alteracao.aberto && <button className={botao} onClick={() => setAlteracao({ ...alteracao, aberto: true })}>Retomar alteração não resolvida</button>}
            {concluida && <div role="status" className="rounded border border-emerald-800 p-4 text-emerald-300">
                {concluida.modo === 'editar' ? 'Correção confirmada.' : 'Exclusão lógica confirmada.'} A listagem será recarregada mantendo filtros e página.
                <button className={`${botao} ml-2`} onClick={() => setHistoricoId(concluida.id)}>{concluida.modo === 'excluir' ? 'Ver histórico do lançamento excluído' : 'Ver histórico do lançamento corrigido'}</button>
            </div>}
            {historicoId && <DialogoFinanceiro titulo="Histórico do lançamento" aberto onClose={() => setHistoricoId(null)}><HistoricoFinanceiro id={historicoId} /></DialogoFinanceiro>}
            {alteracao && <AlteracaoFinanceiraModal key={`${alteracao.id}-${alteracao.modo}`} id={alteracao.id} modo={alteracao.modo} aberto={alteracao.aberto}
                onPendente={setPendente}
                onClose={() => { if (pendente) setAlteracao({ ...alteracao, aberto: false }); else setAlteracao(null); }}
                onEncerrar={() => { setPendente(false); setAlteracao(null); setAvisoAlteracao(null); }}
                onConcluido={() => { setConcluida({ id: alteracao.id, modo: alteracao.modo }); setAlteracao(null); setPendente(false); setAvisoAlteracao(null); recarregar(); }} />}
            {recuperado && <div role="status" className="rounded border border-emerald-800 p-4">
                Cadastro localizado pela chave. Confira o lançamento associado:
                <p>{recuperado.descricao} · {moeda.format(recuperado.valor)} · {recuperado.tipo} · {recuperado.situacao}{recuperado.excluidoEm ? ' · Excluído' : ''}</p>
                <p>Nenhum novo cadastro foi enviado nesta recuperação.</p>
            </div>}
            {!confirmando && <RecuperacaoConfirmacao key={revisaoConfirmacao} onRetomar={setConfirmando} onReconhecida={(l) => { setConfirmado(l); recarregar(); }} />}
            {confirmando && <ConfirmacaoFinanceiraModal key={confirmando.id} lancamento={confirmando} onClose={() => { setConfirmando(null); setRevisaoConfirmacao(v => v + 1); }} onConfirmado={(l) => {
                setConfirmando(null); setConfirmado(l); recarregar();
            }} />}
            {confirmado && <div role="status" className="rounded border border-emerald-800 p-4 text-emerald-300">{confirmado.tipo === 'DESPESA' ? 'Pagamento confirmado.' : 'Recebimento confirmado.'}
                {(tipoPendente || filtrosAplicados.situacao === 'PENDENTE') && <p>O lançamento deixa de aparecer no filtro de pendentes.</p>}
            </div>}
            {cadastrado && <div role="status" className="rounded-xl border border-emerald-800 bg-emerald-950/40 p-4 text-sm text-emerald-300">
                {cadastrado.excluidoEm ? 'A API identificou esta operação como já cadastrada e excluída. Nenhum novo lançamento foi criado.' : 'Lançamento cadastrado com sucesso.'}
                <p className="mt-1">A exibição segue os filtros e a página selecionados.</p>
                {(temFiltros || consulta.pagina > 0) &&
                    <p className="mt-1">Os filtros atuais ou a página selecionada podem ocultar o lançamento cadastrado.</p>}
            </div>}
            <LancamentoModalForm onRecuperado={(l) => { setRecuperado(l); setModalAberto(false); recarregar(); }} onRetomar={() => setModalAberto(true)} isOpen={modalAberto} onClose={() => setModalAberto(false)} onCadastrado={(lancamento) => {
                setModalAberto(false);
                setCadastrado(lancamento);
                recarregar();
            }} />

            <div role="tablist" aria-label="Visões do Financeiro" className="flex flex-wrap gap-2">
                {abas.map((item, indice) => <button key={item.id} type="button" role="tab"
                    id={`${abasId}-${item.id}`} aria-controls={`${abasId}-painel-${item.id}`}
                    aria-selected={aba === item.id} tabIndex={aba === item.id ? 0 : -1}
                    className={`${botao} ${aba === item.id ? 'border-amber-600 bg-amber-950/70 text-amber-200' : 'text-stone-300'}`}
                    onClick={() => selecionarAba(item.id)}
                    onKeyDown={e => {
                        const total = abas.length;
                        const destino = ({
                            ArrowRight: (indice + 1) % total, ArrowLeft: (indice + total - 1) % total,
                            Home: 0, End: total - 1,
                        } as Record<string, number>)[e.key];
                        if (destino === undefined) return;
                        e.preventDefault();
                        const proxima = abas[destino].id;
                        selecionarAba(proxima);
                        document.getElementById(`${abasId}-${proxima}`)?.focus();
                    }}>
                    {item.titulo}
                </button>)}
            </div>
            {abas.map(item => <div key={item.id} role="tabpanel" id={`${abasId}-painel-${item.id}`}
                aria-labelledby={`${abasId}-${item.id}`} hidden={aba !== item.id} className="space-y-4">
                <FiltrosFinanceiros ativo={aba === item.id} aplicados={consultas[item.id].filtros} tipoPendente={item.tipo}
                    onAplicar={filtros => setConsultas(estado => ({
                        ...estado, [item.id]: { ...estado[item.id], filtros, pagina: 0 },
                    }))} />
                {aba === item.id && lista}
            </div>)}
        </div>
    );
};
