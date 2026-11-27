import { useEffect, useState } from 'react';
import { financeiroService } from '../api/financeiroService';
import { formatarCampo, formatarInstante, rotulosFinanceiros } from '../alteracoesFinanceiras';
import type { ConteudoFinanceiro, EventoFinanceiro } from '../types';
const acoes: Record<string, string> = { CADASTRO: 'Cadastro', CORRECAO: 'Correção', PAGAMENTO: 'Pagamento', RECEBIMENTO: 'Recebimento', EXCLUSAO: 'Exclusão', CORRECAO_INTERNA: 'Correção interna', ATUALIZACAO_INTERNA: 'Atualização interna' };
export const HistoricoFinanceiro = ({ id }: { id: string }) => {
    const [consulta, setConsulta] = useState(0);
    const [resultado, setResultado] = useState<{ id: string; consulta: number; eventos?: EventoFinanceiro[]; erro?: string } | null>(null);
    const carregando = resultado?.id !== id || resultado.consulta !== consulta;
    useEffect(() => {
        let ativo = true;
        void financeiroService.historico(id).then((eventos) => {
            if (ativo) setResultado({ id, consulta, eventos });
        }).catch(() => { if (ativo) setResultado({ id, consulta, erro: 'Não foi possível carregar o histórico financeiro.' }); });
        return () => { ativo = false; };
    }, [id, consulta]);
    const eventos = carregando ? undefined : resultado?.eventos;
    return <section aria-label="Histórico financeiro" className="space-y-4">
        <button type="button" className="rounded border border-stone-700 p-2 disabled:opacity-40" disabled={carregando} onClick={() => setConsulta(v => v + 1)}>Atualizar histórico</button>
        {carregando && <p role="status">Carregando histórico...</p>}
        {!carregando && resultado?.erro && <p role="alert" className="text-red-300">{resultado.erro}</p>}
        {eventos?.length === 0 && <p>Nenhum evento histórico disponível.</p>}
        {eventos && <ol className="space-y-5">{[...eventos].sort((a, b) => a.versao - b.versao || (a.instante ?? '').localeCompare(b.instante ?? '')).map((evento, index) => {
            const campos = Object.keys(rotulosFinanceiros) as (keyof ConteudoFinanceiro)[];
            const temAntes = evento.antes != null, temDepois = evento.depois != null;
            return <li key={`${evento.versao}-${index}`} className="rounded-xl border border-stone-700 p-4">
                <h3 className="font-bold text-amber-300">{acoes[evento.acao] ?? evento.acao} — {formatarInstante(evento.instante)}</h3>
                <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                    <div><dt className="text-stone-400">Autor</dt><dd>{evento.autor || 'Não informado'}</dd></div>
                    <div><dt className="text-stone-400">Versão</dt><dd>{evento.versao}</dd></div>
                    <div className="sm:col-span-2"><dt className="text-stone-400">Motivo</dt><dd className="break-words">{evento.motivo || 'Não informado'}</dd></div>
                    {(evento.origemTipo || evento.origemId) && <div className="sm:col-span-2"><dt className="text-stone-400">Origem operacional</dt><dd className="break-all">{evento.origemTipo ?? 'Não informado'} · {evento.origemId ?? 'Não informado'}</dd></div>}
                    {evento.excluidoEm && <div className="sm:col-span-2"><dt className="text-stone-400">Excluído em</dt><dd>{formatarInstante(evento.excluidoEm)}</dd></div>}
                </dl>
                {(temAntes || temDepois) && <div tabIndex={0} role="region" aria-label={`Valores do evento ${evento.versao}`} className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm"><caption className="sr-only">Valores anteriores e posteriores do evento</caption>
                        <thead><tr><th scope="col" className="p-2">Campo</th><th scope="col" className="p-2">Anterior</th><th scope="col" className="p-2">Posterior</th></tr></thead>
                        <tbody>{campos.map(campo => {
                            const antes = evento.antes?.[campo], depois = evento.depois?.[campo];
                            const alterado = temAntes && temDepois && antes !== depois;
                            return <tr key={campo} className={alterado ? 'border-l-2 border-amber-500 bg-amber-950/40' : 'border-t border-stone-800'}>
                                <th scope="row" className="p-2">{rotulosFinanceiros[campo]}{alterado && <span className="ml-2 text-xs text-amber-300">Alterado</span>}</th>
                                <td className="max-w-xs break-words p-2">{formatarCampo(campo, antes, evento.antes?.tipo)}</td>
                                <td className="max-w-xs break-words p-2">{formatarCampo(campo, depois, evento.depois?.tipo)}</td>
                            </tr>;
                        })}</tbody>
                    </table>
                </div>}
                {!temAntes && !temDepois && <p className="mt-3 text-sm text-stone-400">Valores anteriores e posteriores não informados.</p>}
            </li>;
        })}</ol>}
    </section>;
};
