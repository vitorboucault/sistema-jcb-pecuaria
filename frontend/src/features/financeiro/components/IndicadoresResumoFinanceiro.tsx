import type { ResumoFinanceiro } from '../types';

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const caixa = [
    ['receitasRecebidas', 'Receitas recebidas'],
    ['despesasPagas', 'Despesas pagas'],
    ['resultado', 'Resultado de caixa'],
] as const;
const pendencias = [
    ['receitasPendentes', 'Contas a receber'],
    ['despesasPendentes', 'Contas a pagar'],
    ['receitasVencidas', 'Receitas vencidas'],
    ['despesasVencidas', 'Despesas vencidas'],
] as const;

interface Props {
    dados?: ResumoFinanceiro;
    carregando: boolean;
    erro?: string;
    atualizar: () => void;
    executivo?: boolean;
}

export const IndicadoresResumoFinanceiro = ({ dados, carregando, erro, atualizar, executivo = false }: Props) => {
    if (carregando) return <p role="status" className="text-sm text-emerald-400">Carregando resumo financeiro...</p>;
    if (erro) return <div role="alert" className="rounded-lg border border-red-900 p-4 text-sm text-red-300">
        <p>{erro}</p>
        <button type="button" className="mt-2 underline" onClick={atualizar}>Tentar resumo novamente</button>
    </div>;
    if (!dados) return null;

    const renderIndicador = ([campo, titulo]: typeof caixa[number] | typeof pendencias[number]) => {
        const valor = dados[campo];
        const classificacao = valor > 0 ? 'Positivo' : valor < 0 ? 'Negativo' : 'Zerado';
        const cor = valor > 0 ? 'text-emerald-400' : valor < 0 ? 'text-red-300' : 'text-stone-300';
        return <div key={campo} className="min-w-0 rounded-xl border border-stone-800 bg-stone-900 p-4 sm:p-5">
            <dt className="text-sm font-medium text-stone-300">{executivo && campo === 'receitasRecebidas' ? 'Faturamento recebido' : titulo}</dt>
            <dd className={`mt-2 break-words text-xl font-bold tabular-nums ${campo === 'resultado' ? cor : 'text-stone-100'}`}>
                {moeda.format(valor)}
                {campo === 'resultado' && <span className="block text-xs font-medium">{classificacao}</span>}
            </dd>
        </div>;
    };

    return <>
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{caixa.map(renderIndicador)}</dl>
        {!executivo && <section aria-label="Pendências" className="space-y-3">
            <p className="text-sm text-stone-400">Os valores vencidos já estão incluídos nas contas a receber e a pagar.</p>
            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{pendencias.map(renderIndicador)}</dl>
        </section>}
    </>;
};
