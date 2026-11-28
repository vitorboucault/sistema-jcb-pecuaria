import { useEffect, useId, useState } from 'react';
import { financeiroService } from '../api/financeiroService';
import type { OpcaoCentroFinanceiro, PaginaCentrosFinanceiros, TipoCentroFinanceiro } from '../types';

interface Props {
    tipo: Exclude<TipoCentroFinanceiro, 'GERAL'>;
    selecionado: OpcaoCentroFinanceiro | null;
    onSelecionar: (opcao: OpcaoCentroFinanceiro | null) => void;
    invalido: boolean;
    opcional?: boolean;
    ativo?: boolean;
}
export const CentroFinanceiroSelect = ({ tipo, selecionado, onSelecionar, invalido, opcional = false, ativo = true }: Props) => {
    const id = useId();
    const [consulta, setConsulta] = useState({ pagina: 0, tentativa: 0 });
    const [resultado, setResultado] = useState<{ consulta: typeof consulta; dados?: PaginaCentrosFinanceiros; erro?: string } | null>(null);
    const carregando = resultado?.consulta !== consulta;
    const dados = carregando ? undefined : resultado?.dados;
    const erro = carregando ? undefined : resultado?.erro;
    useEffect(() => {
        if (!ativo) return;
        const controller = new AbortController();
        void financeiroService.listarCentros(tipo, consulta.pagina, controller.signal).then((dados) => {
            if (!controller.signal.aborted) setResultado({ consulta, dados });
        }).catch(() => {
            if (!controller.signal.aborted) setResultado({ consulta, erro: 'Não foi possível carregar os centros de custo.' });
        });
        return () => controller.abort();
    }, [tipo, consulta, ativo]);
    return <div className="space-y-2 sm:col-span-2">
        <label htmlFor={id} className="block text-sm text-stone-300">Registro do centro de custo
            <select id={id} required={!opcional} aria-invalid={invalido} disabled={carregando || !!erro}
                className="mt-2 w-full rounded-lg border border-stone-700 bg-stone-950 p-3 text-stone-100 focus:ring-2 focus:ring-amber-500"
                value={selecionado?.id ?? ''} onChange={(e) => onSelecionar(dados?.conteudo.find((opcao) => opcao.id === e.target.value) ?? null)}>
                <option value="">{opcional ? 'Todos os registros' : 'Selecione um registro'}</option>
                {selecionado && !dados?.conteudo.some((opcao) => opcao.id === selecionado.id) &&
                    <option value={selecionado.id}>{selecionado.rotulo}</option>}
                {dados?.conteudo.map((opcao) => <option key={opcao.id} value={opcao.id}>{opcao.rotulo}</option>)}
            </select>
        </label>
        {carregando && <p role="status" className="text-sm text-stone-400">Carregando centros de custo...</p>}
        {erro && <div role="alert" className="text-sm text-red-300">{erro} <button type="button" className="underline" onClick={() => setConsulta((atual) => ({ ...atual, tentativa: atual.tentativa + 1 }))}>Recarregar centros</button></div>}
        {dados?.conteudo.length === 0 && <p className="text-sm text-stone-400">Nenhum registro disponível nesta página.</p>}
        {dados && dados.totalPaginas > 1 && <div className="flex flex-wrap items-center gap-3 text-sm text-stone-300">
            <button type="button" className="rounded border border-stone-700 p-2 disabled:opacity-40" disabled={consulta.pagina === 0}
                onClick={() => setConsulta({ pagina: consulta.pagina - 1, tentativa: 0 })}>Centros anteriores</button>
            <span>Página {dados.numeroPagina + 1} de {dados.totalPaginas}</span>
            <button type="button" className="rounded border border-stone-700 p-2 disabled:opacity-40" disabled={consulta.pagina + 1 >= dados.totalPaginas}
                onClick={() => setConsulta({ pagina: consulta.pagina + 1, tentativa: 0 })}>Próximos centros</button>
        </div>}
    </div>;
};
