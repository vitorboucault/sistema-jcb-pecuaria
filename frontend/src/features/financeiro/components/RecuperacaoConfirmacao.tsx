import { useEffect, useState, useRef } from 'react';
import { dataValida } from '../cadastroFinanceiro';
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
    const [situacao, setSituacao] = useState<'pendente' | 'divergencia' | null>(null);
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
            if (l.id !== origem.tentativa?.lancamentoId || (l.tipo !== 'DESPESA' && l.tipo !== 'RECEITA') || tipo !== origem.tentativa.tipoOperacao || l.excluidoEm) {
                setSituacao(null);
                setMensagem('O lançamento retornado é incompatível com a tentativa armazenada. Não é possível retomar esta confirmação.');
            } else if (l.situacao === 'EFETIVADO' && l.dataEfetivacao === origem.tentativa.dataEfetivacao) {
                limparConfirmacao(); setResolvida(true); setResposta(null); reconhecer.current(l);
                setMensagem('Confirmação reconhecida no backend. Nenhum novo envio foi realizado.');
            } else if (l.situacao === 'PENDENTE' && l.dataEfetivacao === null) {
                setSituacao('pendente');
                setMensagem('Tentativa localizada. Retome para revisar o resultado antes de qualquer reenvio.');
            } else if (l.situacao === 'EFETIVADO' && l.dataEfetivacao && dataValida(l.dataEfetivacao)) {
                setSituacao('divergencia');
                setMensagem(`O lançamento já foi efetivado em outra data: ${l.dataEfetivacao.split('-').reverse().join('/')}. Reconheça explicitamente a situação atual antes de limpar a tentativa.`);
            } else {
                setSituacao(null);
                setMensagem('O estado do lançamento é incompatível com a tentativa armazenada. Não é possível retomar esta confirmação.');
            }
        }).catch(() => {
            if (ativo) { setResposta(null); setSituacao(null); setMensagem('Não foi possível verificar a confirmação. A tentativa foi preservada; consulte novamente.'); }
        })
            .finally(() => { if (ativo) setConsultando(false); });
        return () => { ativo = false; };
    }, [origem.tentativa, consulta]);
    if (!origem.tentativa && !origem.erro) return null;
    return <section aria-label="Confirmação pendente" className="rounded border border-amber-700 p-4 space-y-3">
        <p role="status">{origem.erro ? 'Não foi possível ler a confirmação pendente. Descarte explicitamente para iniciar outra operação.' : mensagem}</p>
        {!resolvida && <>
        <button className="rounded border p-2" disabled={consultando || origem.erro} onClick={() => { setConsultando(true); setResposta(null); setSituacao(null); setConsulta(v => v + 1); }}>Consultar confirmação novamente</button>
        {resposta && situacao === 'pendente' && <button className="rounded border p-2" disabled={consultando} onClick={() => onRetomar(resposta)}>Retomar confirmação</button>}
        {resposta && situacao === 'divergencia' && <button className="rounded border p-2" disabled={consultando} onClick={() => {
            if (window.confirm(`O lançamento já foi efetivado em ${resposta.dataEfetivacao?.split('-').reverse().join('/')}. Deseja reconhecer a situação atual e limpar a tentativa? Nenhum pagamento ou recebimento será enviado.`)) {
                try {
                    limparConfirmacao(); setResolvida(true); setMensagem('Situação atual reconhecida. Nenhum novo envio foi realizado.'); reconhecer.current(resposta);
                } catch { setMensagem('Não foi possível concluir o reconhecimento. Consulte novamente; a tentativa não foi descartada automaticamente.'); }
            }
        }}>Reconhecer situação atual</button>}
        <button className="rounded border p-2" disabled={!origem.erro && consultando} onClick={() => {
            if (window.confirm('A confirmação pode já ter sido realizada. Descartar a tentativa não desfaz pagamentos ou recebimentos. Deseja continuar?')) {
                try { limparConfirmacao(); setOrigem({ tentativa: null, erro: false }); } catch { setMensagem('Não foi possível descartar a tentativa.'); }
            }
        }}>Descartar confirmação pendente</button>
        </>}
    </section>;
};
