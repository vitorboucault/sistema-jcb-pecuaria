import { useEffect, useState, useRef } from 'react';
import { lerConfirmacao, limparConfirmacao } from '../confirmacaoPendente';
import { financeiroService } from '../api/financeiroService';
import type { LancamentoFinanceiro } from '../types';
interface Props { onRetomar: (l: LancamentoFinanceiro) => void; onReconhecida: (l: LancamentoFinanceiro) => void }
export const RecuperacaoConfirmacao = ({ onRetomar, onReconhecida }: Props) => {
    const reconhecer = useRef(onReconhecida);
    useEffect(() => { reconhecer.current = onReconhecida; }, [onReconhecida]);
    const [resolvida, setResolvida] = useState(false);
    const [origem, setOrigem] = useState(() => { try { return { tentativa: lerConfirmacao(), erro: false }; } catch { return { tentativa: null, erro: true }; } });
    const [resposta, setResposta] = useState<LancamentoFinanceiro | null>(null);
    const [mensagem, setMensagem] = useState('Consultando confirmação pendente...');
    const [consultando, setConsultando] = useState(true);
    const [consulta, setConsulta] = useState(0);
    useEffect(() => {
        if (!origem.tentativa) return;
        let ativo = true;
        void financeiroService.consultar(origem.tentativa.lancamentoId).then((l) => {
            if (!ativo) return;
            setResposta(l);
            const tipo = l.tipo === 'DESPESA' ? 'pagar' : 'receber';
            if (l.id === origem.tentativa?.lancamentoId && tipo === origem.tentativa.tipoOperacao && l.situacao === 'EFETIVADO' && l.dataEfetivacao === origem.tentativa.dataEfetivacao) {
                limparConfirmacao(); setResolvida(true); setResposta(null); reconhecer.current(l);
                setMensagem('Confirmação reconhecida no backend. Nenhum novo envio foi realizado.');
            } else setMensagem('Tentativa localizada. Retome para revisar o resultado antes de qualquer reenvio.');
        }).catch(() => { if (ativo) setMensagem('Não foi possível verificar a confirmação. A tentativa foi preservada; consulte novamente.'); })
            .finally(() => { if (ativo) setConsultando(false); });
        return () => { ativo = false; };
    }, [origem.tentativa, consulta]);
    if (!origem.tentativa && !origem.erro) return null;
    return <section aria-label="Confirmação pendente" className="rounded border border-amber-700 p-4 space-y-3">
        <p role="status">{origem.erro ? 'Não foi possível ler a confirmação pendente. Descarte explicitamente para iniciar outra operação.' : mensagem}</p>
        {!resolvida && <>
        <button className="rounded border p-2" disabled={consultando || origem.erro} onClick={() => { setConsultando(true); setResposta(null); setConsulta(v => v + 1); }}>Consultar confirmação novamente</button>
        {resposta && <button className="rounded border p-2" disabled={consultando} onClick={() => onRetomar(resposta)}>Retomar confirmação</button>}
        <button className="rounded border p-2" disabled={!origem.erro && consultando} onClick={() => {
            if (window.confirm('A confirmação pode já ter sido realizada. Descartar a tentativa não desfaz pagamentos ou recebimentos. Deseja continuar?')) {
                try { limparConfirmacao(); setOrigem({ tentativa: null, erro: false }); } catch { setMensagem('Não foi possível descartar a tentativa.'); }
            }
        }}>Descartar confirmação pendente</button>
        </>}
    </section>;
};
