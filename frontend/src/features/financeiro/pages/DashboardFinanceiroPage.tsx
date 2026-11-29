import { useState } from 'react';
import { RefreshCw, Wallet } from 'lucide-react';
import { IndicadoresResumoFinanceiro } from '../components/IndicadoresResumoFinanceiro';
import { mesAtualFinanceiro, useResumoFinanceiro } from '../hooks/useResumoFinanceiro';

const meses = Array.from({ length: 12 }, (_, indice) =>
    new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, indice, 1))));
const campo = 'mt-2 w-full min-w-0 rounded-lg border border-stone-700 bg-stone-950 px-3 py-2.5 text-stone-100 focus-visible:outline-2 focus-visible:outline-amber-500';

export const DashboardFinanceiroPage = () => {
    const [atual] = useState(mesAtualFinanceiro);
    const [ano, setAno] = useState(String(atual.ano));
    const [mes, setMes] = useState<number | undefined>(atual.mes);
    const anoValido = /^\d{1,4}$/.test(ano) && Number(ano) >= 1;
    const resumo = useResumoFinanceiro(anoValido ? Number(ano) : undefined, mes);

    return <div className="space-y-6 pb-8">
        <div className="flex flex-col gap-4 border-b border-stone-800 pb-6 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="flex items-center gap-3 text-2xl font-black text-white">
                <Wallet className="text-amber-500" aria-hidden="true" /> Visão geral financeira
            </h1>
            <button type="button" disabled={!anoValido} onClick={resumo.atualizar}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-700 px-4 py-2.5 text-sm hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-amber-500 disabled:opacity-40">
                <RefreshCw size={16} aria-hidden="true" /> Atualizar resumo
            </button>
        </div>
        <div className="grid gap-4 rounded-xl border border-stone-800 bg-stone-900 p-4 sm:grid-cols-2">
            <label className="min-w-0 text-sm font-medium text-stone-300">Ano
                <input className={campo} inputMode="numeric" value={ano} aria-invalid={!anoValido}
                    aria-describedby={!anoValido ? 'resumo-ano-invalido' : undefined} onChange={e => setAno(e.target.value)} />
            </label>
            <label className="min-w-0 text-sm font-medium text-stone-300">Mês
                <select className={campo} value={mes ?? ''} onChange={e => setMes(e.target.value ? Number(e.target.value) : undefined)}>
                    <option value="">Ano inteiro</option>
                    {meses.map((nome, indice) => <option key={nome} value={indice + 1}>{nome}</option>)}
                </select>
            </label>
            {!anoValido && <p id="resumo-ano-invalido" role="alert" className="text-sm text-red-300 sm:col-span-2">
                Informe um ano inteiro entre 1 e 9999.
            </p>}
        </div>
        <section aria-label="Resumo financeiro" aria-busy={resumo.carregando} className="space-y-5">
            <IndicadoresResumoFinanceiro {...resumo} />
        </section>
    </div>;
};
