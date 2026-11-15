import { useEffect, useRef, useState, type FormEvent } from 'react';
import { lerConfirmacao, guardarConfirmacao, limparConfirmacao } from '../confirmacaoPendente';
import { isAxiosError } from 'axios';
import type { LancamentoFinanceiro } from '../types';
import { financeiroService } from '../api/financeiroService';
import { dataValida, hojeFazenda } from '../cadastroFinanceiro';

interface Props { lancamento: LancamentoFinanceiro; onClose: () => void; onConfirmado: (l: LancamentoFinanceiro) => void }
export const ConfirmacaoFinanceiraModal = ({ lancamento, onClose, onConfirmado }: Props) => {
    const [atual, setAtual] = useState(lancamento);
    const [data, setData] = useState(hojeFazenda);
    const [estado, setEstado] = useState<'pronto' | 'incerto' | 'conflito' | 'indisponivel' | 'verificando'>(() => { try { return lerConfirmacao() ? 'verificando' : 'pronto'; } catch { return 'indisponivel'; } });
    const [erro, setErro] = useState<string | null>(null);
    const [ocupado, setOcupado] = useState(false);
    const trava = useRef(false);
    const snapshot = useRef<{ dataEfetivacao: string; versao: number } | null>(null);
    const aoConfirmar = useRef(onConfirmado);
    useEffect(() => { aoConfirmar.current = onConfirmado; }, [onConfirmado]);
    const dialogo = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const anterior = document.activeElement;
        const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
        dialogo.current?.querySelector<HTMLInputElement>('input')?.focus();
        return () => { document.body.style.overflow = overflow; if (anterior instanceof HTMLElement) anterior.focus(); };
    }, []);
    useEffect(() => {
        let ativo = true;
        try {
            const t = lerConfirmacao();
            if (!t) return;
            if (t.lancamentoId !== lancamento.id) {
                const timer = window.setTimeout(() => { if (ativo) { setEstado('indisponivel'); setErro('Outra confirmação está pendente. Resolva ou descarte a tentativa anterior.'); } }, 0);
                return () => { ativo = false; window.clearTimeout(timer); };
            }
            void financeiroService.consultar(t.lancamentoId).then((l) => {
                if (!ativo) return;
                if (l.id !== t.lancamentoId) throw new Error('Resposta inválida.');
                setAtual(l); setData(t.dataEfetivacao); snapshot.current = { dataEfetivacao: t.dataEfetivacao, versao: t.versao };
                const tipo = l.tipo === 'DESPESA' ? 'pagar' : 'receber';
                if (tipo === t.tipoOperacao && l.situacao === 'EFETIVADO' && l.dataEfetivacao === t.dataEfetivacao) {
                    limparConfirmacao(); aoConfirmar.current(l);
                } else if (tipo !== t.tipoOperacao || l.situacao !== 'PENDENTE' || l.versao !== t.versao) {
                    setEstado('conflito'); setErro('Conflito na confirmação. Atualize os dados antes de confirmar novamente.');
                } else { setEstado('incerto'); setErro('Lançamento ainda pendente. Reenvie manualmente a mesma data e versão.'); }
            }).catch(() => { if (ativo) { setEstado('verificando'); setErro('Não foi possível verificar a confirmação. Feche e consulte novamente; a tentativa foi preservada.'); } });
        } catch { /* Registro inacessível bloqueia envio até descarte explícito no painel. */ }
        return () => { ativo = false; };
    }, [lancamento.id]);
    const fechar = () => { if (!trava.current) onClose(); };
    const confirmar = async (e: FormEvent) => {
        e.preventDefault();
        if (trava.current || estado === 'conflito' || estado === 'indisponivel' || estado === 'verificando' || atual.situacao !== 'PENDENTE') return;
        if (estado !== 'incerto') {
            if (!dataValida(data) || data > hojeFazenda()) { setErro('Informe uma data válida e não futura.'); return; }
            snapshot.current = { dataEfetivacao: data, versao: atual.versao };
        }
        if (!snapshot.current) return;
        try { guardarConfirmacao({ lancamentoId: atual.id, tipoOperacao: atual.tipo === 'DESPESA' ? 'pagar' : 'receber', ...snapshot.current }); }
        catch { setErro('Não foi possível preservar a tentativa. Resolva a confirmação pendente ou verifique o armazenamento desta aba. Nenhum envio foi realizado.'); return; }
        trava.current = true; setOcupado(true); setErro(null);
        try { const l = await financeiroService.confirmar(atual, snapshot.current); limparConfirmacao(); onConfirmado(l); }
        catch (e: unknown) {
            const status = isAxiosError(e) ? e.response?.status : undefined;
            if (status === 400) { setEstado('pronto'); setErro('Dados inválidos. Revise a data de efetivação.'); }
            else if (status === 404) { setEstado('indisponivel'); setErro('O lançamento não está disponível.'); }
            else if (status === 409) { setEstado('conflito'); setErro('Conflito na confirmação. Atualize os dados antes de confirmar novamente.'); }
            else { setEstado('incerto'); setErro('Resultado não confirmado. Reenvie a mesma data e versão para verificar a operação.'); }
        } finally { trava.current = false; setOcupado(false); }
    };
    const atualizar = async () => {
        if (trava.current) return;
        trava.current = true; setOcupado(true);
        try {
            const novo = await financeiroService.consultar(atual.id);
            setAtual(novo); snapshot.current = null;
            setEstado(novo.situacao === 'PENDENTE' ? 'pronto' : 'indisponivel');
            setErro(novo.situacao === 'PENDENTE' ? 'Dados atualizados. Revise e confirme explicitamente a operação.' : 'Este lançamento já foi efetivado. Feche e atualize a listagem.');
        } catch { setErro('Não foi possível atualizar os dados. Tente novamente.'); }
        finally { trava.current = false; setOcupado(false); }
    };
    const botao = 'rounded-lg border border-stone-700 p-3 disabled:opacity-40';
    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3">
        <div ref={dialogo} role="dialog" aria-modal="true" aria-labelledby="confirmacao-titulo" className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-stone-700 bg-stone-900 p-6 space-y-4" onKeyDown={(e) => {
            if (e.key === 'Escape') fechar();
            if (e.key === 'Tab') {
                const itens = dialogo.current?.querySelectorAll<HTMLElement>(':is(button,input):not(:disabled)');
                if (!itens?.length) return;
                if (e.shiftKey && document.activeElement === itens[0]) { e.preventDefault(); itens[itens.length - 1].focus(); }
                else if (!e.shiftKey && document.activeElement === itens[itens.length - 1]) { e.preventDefault(); itens[0].focus(); }
            }
        }}>
            <h2 id="confirmacao-titulo" className="text-xl font-bold">{atual.tipo === 'DESPESA' ? 'Registrar pagamento' : 'Registrar recebimento'}</h2>
            <p className="break-words">{atual.descricao}</p>
            <p>{atual.tipo === 'DESPESA' ? 'Despesa' : 'Receita'} · {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(atual.valor)} · {atual.situacao === 'PENDENTE' ? 'Pendente' : atual.tipo === 'DESPESA' ? 'Pago' : 'Recebido'}</p>
            <p>Referência: {atual.dataReferencia.split('-').reverse().join('/')}</p>
            <form noValidate onSubmit={(e) => void confirmar(e)} className="space-y-4" aria-busy={ocupado}>
                <label className="block">Data de efetivação<input className="mt-2 block w-full rounded border border-stone-700 bg-stone-950 p-3" type="date" required max={hojeFazenda()} value={data} disabled={ocupado || estado !== 'pronto'} onChange={(e) => setData(e.target.value)} /></label>
                {erro && <p role="alert" className="text-amber-300">{erro}</p>}
                <div className="flex flex-wrap gap-3">
                    <button type="button" className={botao} disabled={ocupado} onClick={fechar}>{estado === 'incerto' || estado === 'verificando' ? 'Fechar' : 'Cancelar'}</button>
                    {estado === 'conflito' && <button type="button" className={botao} disabled={ocupado} onClick={() => void atualizar()}>Atualizar dados</button>}
                    {(estado === 'pronto' || estado === 'incerto') && <button className={`${botao} bg-amber-600 text-stone-950`} disabled={ocupado} type="submit">{ocupado ? 'Enviando...' : estado === 'incerto' ? 'Reenviar mesma confirmação' : 'Confirmar'}</button>}
                </div>
            </form>
        </div>
    </div>;
};
