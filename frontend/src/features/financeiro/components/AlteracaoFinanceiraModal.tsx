import { useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { financeiroService } from '../api/financeiroService';
import { camposCorrigiveis, dadosCorrigiveis, diferencas, formatarCampo, rotulosFinanceiros } from '../alteracoesFinanceiras';
import type { CorrecaoFinanceiraInput, DadosCorrigiveis, EventoFinanceiro, LancamentoFinanceiro } from '../types';
import { FormularioCorrecao } from './FormularioCorrecao';
import { DialogoFinanceiro } from './DialogoFinanceiro';
import { HistoricoFinanceiro } from './HistoricoFinanceiro';
interface Props { id: string; modo: 'editar' | 'excluir'; aberto: boolean; onClose: () => void; onEncerrar: () => void; onPendente: (v: boolean) => void; onConcluido: () => void }
export const AlteracaoFinanceiraModal = ({ id, modo, aberto, onClose, onEncerrar, onPendente, onConcluido }: Props) => {
    const [base, setBase] = useState<LancamentoFinanceiro | null>(null);
    const [inicial, setInicial] = useState<DadosCorrigiveis | null>(null);
    const [motivo, setMotivo] = useState('');
    const [aceito, setAceito] = useState(false);
    const [verificacao, setVerificacao] = useState(false);
    const [fase, setFase] = useState<'carregando' | 'pronto' | 'conflito' | 'incerto' | 'falha'>('carregando');
    const [mensagem, setMensagem] = useState<string | null>(null);
    const [ocupado, setOcupado] = useState(false);
    const [revisao, setRevisao] = useState(0);
    const [consultaInicial, setConsultaInicial] = useState(0);
    const [observado, setObservado] = useState<LancamentoFinanceiro | null>(null);
    const [eventos, setEventos] = useState<EventoFinanceiro[] | null>(null);
    const [historicoAberto, setHistoricoAberto] = useState(false);
    const trava = useRef(false);
    const intencao = useRef<{ dados: DadosCorrigiveis; patch: CorrecaoFinanceiraInput } | null>(null);
    const exclusao = useRef<{ versao: number; motivo: string } | null>(null);
    const carregamentoInicial = useRef<{ id: string; tentativa: number } | null>(null);
    useEffect(() => {
        // A rota de visão geral suspende os efeitos, mas preserva a investigação montada.
        if (carregamentoInicial.current?.id === id && carregamentoInicial.current.tentativa === consultaInicial) return;
        let ativo = true;
        void financeiroService.consultar(id).then((l) => {
            if (!ativo) return;
            if (l.id !== id || l.excluidoEm) throw new Error('Registro indisponível.');
            carregamentoInicial.current = { id, tentativa: consultaInicial };
            setBase(l); setInicial(dadosCorrigiveis(l)); setFase('pronto'); setMensagem(null);
        }).catch(() => {
            if (!ativo) return;
            carregamentoInicial.current = { id, tentativa: consultaInicial };
            setFase('falha');
            setMensagem('Não foi possível carregar o lançamento ativo. Tente novamente.');
        });
        return () => { ativo = false; };
    }, [id, consultaInicial]);

    const iniciarOperacao = () => {
        trava.current = true;
        setOcupado(true);
        setObservado(null);
        setEventos(null);
        setMensagem(null);
    };

    const falha = (e: unknown) => {
        const status = isAxiosError(e) ? e.response?.status : undefined;
        if (status === 400) { setFase('pronto'); setMensagem('Dados inválidos. Revise os campos e o motivo.'); }
        else if (status === 404 || status === 409) {
            setFase('conflito'); setVerificacao(true); onPendente(true);
            setMensagem(status === 404 ? 'O lançamento não está disponível. Consulte o estado e o histórico antes de continuar.' : 'Os dados podem ter sido alterados por outra operação. Atualize os dados antes de uma nova revisão.');
        } else {
            setFase('incerto'); setVerificacao(true); onPendente(true);
            setMensagem('Resultado incerto: a operação pode ter sido aplicada. Consulte o estado atual e o histórico. Nenhuma alteração será reenviada automaticamente.');
        }
    };
    const corrigir = async (dados: DadosCorrigiveis, razao: string) => {
        if (trava.current || fase !== 'pronto' || !base) return;
        const delta = diferencas(base, dados);
        if (!razao.trim() || !Object.keys(delta).length) return;
        const patch: CorrecaoFinanceiraInput = { ...delta, versao: base.versao, motivo: razao.trim() };
        intencao.current = { dados, patch }; setInicial(dados); setMotivo(razao.trim());
        iniciarOperacao();
        try { await financeiroService.corrigir(id, patch); onConcluido(); }
        catch (e: unknown) { falha(e); }
        finally { trava.current = false; setOcupado(false); }
    };
    const excluir = async (repetir = false) => {
        if (trava.current || !base || (repetir ? fase !== 'incerto' : fase !== 'pronto')) return;
        if (!repetir && (!motivo.trim() || !aceito)) { setMensagem('Informe motivo e confirme explicitamente a exclusão.'); return; }
        if (!repetir) exclusao.current = { motivo: motivo.trim(), versao: base.versao };
        if (!exclusao.current) return;
        iniciarOperacao();
        try { await financeiroService.excluir(id, exclusao.current); onConcluido(); }
        catch (e: unknown) { falha(e); }
        finally { trava.current = false; setOcupado(false); }
    };
    const atualizar = async () => {
        if (trava.current) return;
        iniciarOperacao();
        const [estado, historico] = await Promise.allSettled([financeiroService.consultar(id), financeiroService.historico(id)]);
        if (estado.status === 'fulfilled' && estado.value.id === id && !estado.value.excluidoEm) setObservado(estado.value);
        if (historico.status === 'fulfilled') setEventos(historico.value);
        setMensagem('Consulta concluída. Compare o estado e o histórico com a intenção original. Mesmo valores coincidentes não confirmam que esta tentativa foi aplicada. Revise antes de uma nova ação.');
        if (estado.status === 'rejected' || historico.status === 'rejected' || estado.value.id !== id || estado.value.tipo !== base?.tipo || estado.value.excluidoEm) setMensagem('A investigação está incompleta: não foi possível obter todos os dados atuais compatíveis. A tentativa continua sem confirmação. Consulte novamente ou abra o histórico.');
        trava.current = false; setOcupado(false);
    };
    const podeAdotar = !ocupado && (fase === 'incerto' || fase === 'conflito')
        && observado !== null && base !== null && eventos !== null
        && observado.id === id && observado.tipo === base.tipo && !observado.excluidoEm;
    const adotar = () => {
        if (trava.current || !podeAdotar || !observado) return;
        const delta = intencao.current?.patch;
        const novos = dadosCorrigiveis(observado);
        // Reaplica somente campos intencionais, não o formulário antigo inteiro.
        function aplicar<K extends keyof DadosCorrigiveis>(campo: K) {
            if (delta && Object.prototype.hasOwnProperty.call(delta, campo)) novos[campo] = delta[campo] as DadosCorrigiveis[K];
        }
        if (modo === 'editar') camposCorrigiveis.forEach(aplicar);
        setBase(observado); setInicial(novos); setRevisao(v => v + 1); setAceito(false); setFase('pronto');
        setMensagem('Versão atual preparada para revisão. Revise os campos e confirme explicitamente uma nova operação. A tentativa anterior não foi declarada concluída.');
    };
    const fechar = () => { if (!trava.current) onClose(); };
    const encerrar = () => {
        if (trava.current) return;
        if (window.confirm('A operação pode já ter sido aplicada. Encerrar esta verificação não desfaz alterações e não reenvia nenhuma operação. Deseja continuar?')) onEncerrar();
    };
    const bloqueado = ocupado || fase !== 'pronto';
    return <DialogoFinanceiro titulo={modo === 'editar' ? 'Editar lançamento' : 'Excluir lançamento'} aberto={aberto} ocupado={ocupado} onClose={fechar}>
        {fase === 'carregando' && <p role="status">Carregando lançamento atualizado...</p>}
        {mensagem && <p role="alert" className="mb-4 rounded border border-amber-800 p-3 text-amber-300">{mensagem}</p>}
        {fase === 'falha' && <button className="rounded border p-2" onClick={() => setConsultaInicial(v => v + 1)}>Tentar carregar novamente</button>}
        {base && <>
            <p className="mb-4 break-words text-sm text-stone-300">{formatarCampo('tipo', base.tipo)} · {formatarCampo('valor', base.valor)} · {formatarCampo('situacao', base.situacao, base.tipo)} · Versão {base.versao}</p>
            {modo === 'editar' && inicial && <FormularioCorrecao key={revisao} base={base} inicial={inicial} motivoInicial={motivo} bloqueado={bloqueado} onSalvar={(dados, razao) => void corrigir(dados, razao)} />}
            {modo === 'excluir' && <form noValidate onSubmit={e => { e.preventDefault(); void excluir(); }} className="space-y-4">
                <p className="break-words font-medium">{base.descricao}</p>
                <p>O lançamento deixará de aparecer na listagem ativa. Seu histórico financeiro será preservado.</p>
                <fieldset disabled={bloqueado} className="space-y-4">
                    <label className="block">Motivo da exclusão<textarea className="mt-2 w-full rounded border border-stone-700 bg-stone-950 p-3" required value={motivo} onChange={e => setMotivo(e.target.value)} /></label>
                    <label className="block"><input type="checkbox" checked={aceito} onChange={e => setAceito(e.target.checked)} /> Confirmo a exclusão deste lançamento.</label>
                </fieldset>
                <button className="rounded bg-red-900 p-3 disabled:opacity-40" disabled={bloqueado} type="submit">Confirmar exclusão</button>
            </form>}
            <div className="mt-5 flex flex-wrap gap-3">
                <button type="button" disabled={ocupado} className="rounded border border-stone-700 p-2" onClick={fechar}>{fase === 'incerto' || fase === 'conflito' ? 'Fechar e retomar depois' : 'Cancelar'}</button>
                <button type="button" disabled={ocupado} className="rounded border border-stone-700 p-2" onClick={() => setHistoricoAberto(v => !v)}>Consultar histórico</button>
                {verificacao && <button type="button" disabled={ocupado} className="rounded border p-2" onClick={encerrar}>Encerrar verificação sem reenviar</button>}
                {(fase === 'incerto' || fase === 'conflito') && <>
                    <button type="button" disabled={ocupado} className="rounded border p-2" onClick={() => void atualizar()}>Atualizar dados</button>
                    {modo === 'excluir' && fase === 'incerto' && <button type="button" disabled={ocupado} className="rounded border border-red-800 p-2" onClick={() => void excluir(true)}>Reenviar exclusão original</button>}
                </>}
            </div>
            {(fase === 'incerto' || fase === 'conflito') && <section className="mt-5 space-y-3" aria-label="Revisão da tentativa">
                <h3 className="font-bold">Intenção original</h3>
                <p>Motivo: {motivo || 'Não informado'}</p>
                {observado && <>
                    <p>Versão observada: {observado.versao}. Versão da tentativa: {base.versao}.</p>
                    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption>Diferenças entre a base e os dados atuais</caption>
                        <thead><tr><th>Campo</th><th>Base anterior</th><th>Atual no backend</th></tr></thead><tbody>
                            {camposCorrigiveis.filter(c => base[c] !== observado[c]).map(c => <tr key={c}><th className="p-2">{rotulosFinanceiros[c]}</th><td className="p-2">{formatarCampo(c, base[c], base.tipo)}</td><td className="p-2">{formatarCampo(c, observado[c], observado.tipo)}</td></tr>)}
                        </tbody></table></div>
                    {podeAdotar && <button type="button" className="rounded border border-amber-700 p-2" disabled={ocupado} onClick={adotar}>Usar versão atual para revisão</button>}
                </>}
                {eventos && <p>Histórico consultado: {eventos.length} evento(s). Abra Consultar histórico para ver os detalhes.</p>}
            </section>}
            {historicoAberto && <div className="mt-6 border-t border-stone-700 pt-5"><HistoricoFinanceiro id={id} /></div>}
        </>}
    </DialogoFinanceiro>;
};
