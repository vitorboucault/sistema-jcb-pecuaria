import { useId, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { categorias, categoriasPorTipo } from '../cadastroFinanceiro';
import type {
    CategoriaFinanceira, FiltrosLancamentos, FiltrosPendencias, OpcaoCentroFinanceiro, SituacaoFinanceira,
    TipoCentroFinanceiro, TipoLancamentoFinanceiro,
} from '../types';
import { CentroFinanceiroSelect } from './CentroFinanceiroSelect';

const campo = 'mt-2 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2.5 text-sm text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-50';
const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro',
    'Outubro', 'Novembro', 'Dezembro'];
const centros: Record<TipoCentroFinanceiro, string> = { GERAL: 'Geral', ANIMAL: 'Animal', LOTE: 'Lote', PASTO: 'Pasto' };
const todasCategorias = [...categoriasPorTipo.DESPESA, ...categoriasPorTipo.RECEITA];
const uuidCanonico = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type FiltrosAplicados = FiltrosLancamentos & FiltrosPendencias;
const chaves: (keyof FiltrosAplicados)[] = [
    'ano', 'mes', 'baseData', 'tipo', 'situacao', 'categoria', 'tipoDeCusto', 'referenciaId', 'vencidas',
];

interface Rascunho {
    ano: string;
    mes?: number;
    baseData: NonNullable<FiltrosLancamentos['baseData']>;
    tipo?: TipoLancamentoFinanceiro;
    situacao?: SituacaoFinanceira;
    categoria?: CategoriaFinanceira;
    tipoDeCusto?: TipoCentroFinanceiro;
    centro: OpcaoCentroFinanceiro | null;
    modoHistorico: boolean;
    uuid: string;
    vencidas?: boolean;
}

const vazio: Rascunho = { ano: '', baseData: 'REFERENCIA', centro: null, modoHistorico: false, uuid: '' };

interface Props {
    aplicados: FiltrosAplicados;
    onAplicar: (filtros: FiltrosAplicados) => void;
    tipoPendente?: TipoLancamentoFinanceiro;
    ativo: boolean;
}

export const FiltrosFinanceiros = ({ aplicados, onAplicar, tipoPendente, ativo }: Props) => {
    const [aberto, setAberto] = useState(false);
    const botaoFiltros = useRef<HTMLButtonElement>(null);
    const painelId = useId();
    const [rascunho, setRascunho] = useState(vazio);
    const [erro, setErro] = useState<'ano' | 'uuid' | null>(null);
    const erroId = useId();
    const atualizar = (mudancas: Partial<Rascunho>) => setRascunho(atual => ({ ...atual, ...mudancas }));
    const anoValido = /^\d{1,4}$/.test(rascunho.ano) && Number(rascunho.ano) >= 1;
    const { tipo, situacao, categoria, tipoDeCusto } = rascunho;
    const centroEspecifico = tipoDeCusto && tipoDeCusto !== 'GERAL' ? tipoDeCusto : null;
    const tipoCategoria = tipoPendente ?? tipo;
    const opcoesCategoria = tipoCategoria ? categoriasPorTipo[tipoCategoria] : todasCategorias;
    const referenciaId = centroEspecifico
        ? (rascunho.modoHistorico ? rascunho.uuid.trim() : rascunho.centro?.id)
        : undefined;

    const filtros: FiltrosAplicados = {
        ...(anoValido ? { ano: Number(rascunho.ano) } : {}),
        ...(anoValido && rascunho.mes ? { mes: rascunho.mes } : {}),
        ...(!tipoPendente && anoValido ? { baseData: rascunho.baseData } : {}),
        ...(!tipoPendente && tipo ? { tipo } : {}),
        ...(!tipoPendente && situacao ? { situacao } : {}),
        ...(tipoPendente && rascunho.vencidas !== undefined ? { vencidas: rascunho.vencidas } : {}),
        ...(categoria ? { categoria } : {}),
        ...(tipoDeCusto ? { tipoDeCusto } : {}),
        ...(referenciaId ? { referenciaId } : {}),
    };
    const anoInvalido = rascunho.ano !== '' && !anoValido;
    const uuidInvalido = (Boolean(centroEspecifico && rascunho.modoHistorico) || Boolean(referenciaId))
        && !uuidCanonico.test(referenciaId ?? '');
    const temAlteracoes = anoInvalido || uuidInvalido || chaves.some(chave => filtros[chave] !== aplicados[chave]);

    const quantidade = chaves.filter(chave => aplicados[chave] !== undefined
        && (chave !== 'baseData' || aplicados.baseData === 'EFETIVACAO')).length;
    const aplicar = (criterios: FiltrosAplicados) => {
        onAplicar(criterios);
        setAberto(false);
        botaoFiltros.current?.focus();
    };

    return <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
            <button type="button" ref={botaoFiltros} aria-expanded={aberto} aria-controls={painelId}
                className="inline-flex items-center gap-2 rounded-lg border border-stone-700 px-4 py-2.5 text-sm text-stone-100 hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-amber-500"
                onClick={() => setAberto(valor => !valor)}>
                <SlidersHorizontal size={16} aria-hidden="true" /> Filtros
                <span className="rounded-full bg-stone-800 px-2 tabular-nums" aria-label={quantidade === 1 ? '1 filtro ativo' : quantidade + ' filtros ativos'}>{quantidade}</span>
            </button>
            <p aria-live="polite" className="text-sm text-stone-300">{temAlteracoes ? 'Alterações por aplicar.' : ''}</p>
        </div>
        <div id={painelId} hidden={!aberto}>
            <form aria-label="Filtros financeiros" noValidate
            className="grid gap-4 rounded-xl border border-stone-800 bg-stone-900 p-4 sm:grid-cols-2 xl:grid-cols-4"
            onChange={() => setErro(null)}
            onSubmit={e => {
                e.preventDefault();
                if (anoInvalido) { setErro('ano'); return; }
                if (uuidInvalido) { setErro('uuid'); return; }
                setErro(null);
                aplicar(filtros);
            }}>
            <label className="min-w-0 text-sm font-medium text-stone-300">Ano
                <input className={campo} inputMode="numeric" placeholder="Todos os anos" value={rascunho.ano}
                    aria-invalid={erro === 'ano'} aria-describedby={erro === 'ano' ? erroId : undefined}
                    onChange={e => {
                        const ano = e.target.value;
                        atualizar(ano === '' ? { ano, mes: undefined, baseData: 'REFERENCIA' } : { ano });
                    }} />
            </label>
            <label className="min-w-0 text-sm font-medium text-stone-300">Mês
                <select className={campo} disabled={!anoValido} value={rascunho.mes ?? ''}
                    onChange={e => atualizar({ mes: e.target.value ? Number(e.target.value) : undefined })}>
                    <option value="">Todos os meses</option>
                    {meses.map((mes, indice) => <option key={mes} value={indice + 1}>{mes}</option>)}
                </select>
            </label>
            {!tipoPendente && <>
                <label className="min-w-0 text-sm font-medium text-stone-300">Base temporal
                    <select className={campo} disabled={!anoValido} value={rascunho.baseData}
                        onChange={e => atualizar({ baseData: e.target.value === 'EFETIVACAO' ? 'EFETIVACAO' : 'REFERENCIA' })}>
                        <option value="REFERENCIA">Referência</option>
                        <option value="EFETIVACAO">Efetivação</option>
                    </select>
                </label>
                <label className="min-w-0 text-sm font-medium text-stone-300">Tipo
                    <select className={campo} value={tipo ?? ''} onChange={e => {
                        const valor = e.target.value;
                        const novoTipo = valor === 'DESPESA' || valor === 'RECEITA' ? valor : undefined;
                        atualizar({
                            tipo: novoTipo,
                            categoria: categoria && novoTipo && !categoriasPorTipo[novoTipo].includes(categoria) ? undefined : categoria,
                        });
                    }}>
                        <option value="">Todos os tipos</option>
                        <option value="RECEITA">Receitas</option>
                        <option value="DESPESA">Despesas</option>
                    </select>
                </label>
                <label className="min-w-0 text-sm font-medium text-stone-300">Situação
                    <select className={campo} value={situacao ?? ''} onChange={e => {
                        const valor = e.target.value;
                        atualizar({ situacao: valor === 'PENDENTE' || valor === 'EFETIVADO' ? valor : undefined });
                    }}>
                        <option value="">Todas as situações</option>
                        <option value="PENDENTE">Pendentes</option>
                        <option value="EFETIVADO">Pagos / Recebidos</option>
                    </select>
                </label>
            </>}
            {tipoPendente && <label className="min-w-0 text-sm font-medium text-stone-300">Vencimento
                <select className={campo} value={rascunho.vencidas === undefined ? '' : String(rascunho.vencidas)}
                    onChange={e => atualizar({ vencidas: e.target.value ? e.target.value === 'true' : undefined })}>
                    <option value="">Todas</option>
                    <option value="true">Vencidas</option>
                    <option value="false">Não vencidas</option>
                </select>
            </label>}
            <label className="min-w-0 text-sm font-medium text-stone-300">Categoria
                <select className={campo} value={categoria ?? ''}
                    onChange={e => atualizar({ categoria: opcoesCategoria.find(opcao => opcao === e.target.value) })}>
                    <option value="">Todas as categorias</option>
                    {opcoesCategoria.map(opcao => <option key={opcao} value={opcao}>{categorias[opcao]}</option>)}
                </select>
            </label>
            <label className="min-w-0 text-sm font-medium text-stone-300">Centro de custo
                <select className={campo} value={tipoDeCusto ?? ''}
                    onChange={e => atualizar({
                        tipoDeCusto: (Object.keys(centros) as TipoCentroFinanceiro[]).find(opcao => opcao === e.target.value),
                        centro: null, modoHistorico: false, uuid: '',
                    })}>
                    <option value="">Todos os centros</option>
                    {(Object.entries(centros) as [TipoCentroFinanceiro, string][]).map(([opcao, nome]) =>
                        <option key={opcao} value={opcao}>{nome}</option>)}
                </select>
            </label>
            {centroEspecifico && <div className="min-w-0 space-y-3 sm:col-span-2 xl:col-span-4">
                <label className="flex items-center gap-2 text-sm text-stone-300">
                    <input type="checkbox" checked={rascunho.modoHistorico}
                        onChange={e => atualizar({ modoHistorico: e.target.checked, centro: null, uuid: '' })} />
                    Informar UUID histórico
                </label>
                {rascunho.modoHistorico
                    ? <label className="block text-sm font-medium text-stone-300">UUID da referência histórica
                        <input className={campo} value={rascunho.uuid} spellCheck={false}
                            aria-invalid={erro === 'uuid'} aria-describedby={erro === 'uuid' ? erroId : undefined}
                            onChange={e => atualizar({ uuid: e.target.value })} />
                    </label>
                    : <CentroFinanceiroSelect key={centroEspecifico} tipo={centroEspecifico}
                        selecionado={rascunho.centro} onSelecionar={centro => atualizar({ centro })} opcional ativo={ativo} invalido={erro === 'uuid'} />}
            </div>}
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2 xl:col-span-4">
                <button type="submit" className="rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-500 focus-visible:outline-2 focus-visible:outline-amber-500">
                    Aplicar filtros
                </button>
                <button type="button" className="rounded-lg border border-stone-700 px-4 py-2.5 text-sm text-stone-100 hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-amber-500"
                    onClick={() => { setRascunho(vazio); setErro(null); aplicar({}); }}>Limpar filtros</button>
                {erro && <p id={erroId} role="alert" className="basis-full text-sm text-red-300">
                    {erro === 'ano' ? 'Informe um ano inteiro entre 1 e 9999 ou deixe o campo vazio.'
                        : 'Informe um UUID válido para a referência do centro de custo.'}
                </p>}
            </div>
            </form>
        </div>
    </div>;
};
