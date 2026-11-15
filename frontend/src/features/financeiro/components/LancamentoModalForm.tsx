import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { isAxiosError } from 'axios';
import { lerTentativa, guardarTentativa, limparTentativa } from '../tentativaCadastro';
import { X } from 'lucide-react';
import { financeiroService } from '../api/financeiroService';
import { categorias, categoriasPorTipo, dataValida, hojeFazenda } from '../cadastroFinanceiro';
import { CentroFinanceiroSelect } from './CentroFinanceiroSelect';
import type { CategoriaFinanceira, LancamentoFinanceiro, OpcaoCentroFinanceiro, RegistrarLancamentoFinanceiroInput,
    SituacaoFinanceira, TipoCentroFinanceiro, TipoLancamentoFinanceiro } from '../types';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onRetomar?: () => void;
    onRecuperado?: (l: LancamentoFinanceiro) => void;
    onCadastrado: (lancamento: LancamentoFinanceiro) => void;
}
interface Formulario {
    tipo: TipoLancamentoFinanceiro;
    descricao: string;
    valor: string;
    categoria: CategoriaFinanceira | '';
    dataReferencia: string;
    dataVencimento: string;
    situacao: SituacaoFinanceira;
    dataEfetivacao: string;
    tipoDeCusto: TipoCentroFinanceiro;
}
const inicial = (): Formulario => ({ tipo: 'DESPESA', descricao: '', valor: '', categoria: '', dataReferencia: hojeFazenda(),
    dataVencimento: '', situacao: 'PENDENTE', dataEfetivacao: '', tipoDeCusto: 'GERAL' });
const campo = 'mt-2 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2.5 text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60';
const botao = 'rounded-lg border border-stone-700 px-4 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-amber-500 disabled:opacity-40 disabled:cursor-not-allowed';

export const LancamentoModalForm = ({ isOpen, onClose, onCadastrado, onRetomar, onRecuperado }: Props) => {
    const [recuperacao, setRecuperacao] = useState(() => {
        try { return { tentativa: lerTentativa(), erro: false }; }
        catch { return { tentativa: null, erro: true }; }
    });
    const [consultando, setConsultando] = useState(false);
    const consultaAtiva = useRef(false);
    const [avisoRecuperacao, setAvisoRecuperacao] = useState<string | null>(null);
    const [form, setForm] = useState<Formulario>(inicial);
    const [centro, setCentro] = useState<OpcaoCentroFinanceiro | null>(null);
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroEnvio, setErroEnvio] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);
    const [conflito, setConflito] = useState(false);
    const [incerto, setIncerto] = useState(false);
    const [retomada, setRetomada] = useState(false);
    const chave = useRef<string | null>(null);
    const operacao = useRef<RegistrarLancamentoFinanceiroInput | null>(null);
    const envioEmAndamento = useRef(false);
    const aoRecuperar = useRef(onRecuperado ?? onCadastrado);
    useEffect(() => { aoRecuperar.current = onRecuperado ?? onCadastrado; }, [onCadastrado, onRecuperado]);
    const dialogo = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isOpen) return;
        const anterior = document.activeElement;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        dialogo.current?.querySelector<HTMLElement>('input:not(:disabled), button:not(:disabled)')?.focus();
        return () => {
            document.body.style.overflow = overflow;
            if (anterior instanceof HTMLElement) anterior.focus();
        };
    }, [isOpen]);

    const verificarTentativa = async () => {
        if (consultaAtiva.current || !recuperacao.tentativa) return;
        consultaAtiva.current = true; setConsultando(true);
        try {
            const encontrado = await financeiroService.consultarPorChave(recuperacao.tentativa.chaveOperacao);
            if (!encontrado?.id || encontrado.chaveOperacao !== recuperacao.tentativa.chaveOperacao) throw new Error('Resposta inválida.');
            limparTentativa();
            setRecuperacao({ tentativa: null, erro: false });
            aoRecuperar.current(encontrado);
        } catch {
            setAvisoRecuperacao(recuperacao.tentativa.estado === 'conflito'
                ? 'O resultado ainda não está confirmado. A tentativa está em conflito. Consulte novamente ou descarte explicitamente antes de iniciar outra operação.'
                : 'O resultado ainda não está confirmado. A operação pode estar em processamento. Consulte novamente ou retome manualmente com a mesma chave.');
        } finally { consultaAtiva.current = false; setConsultando(false); }
    };
    useEffect(() => {
        if (!recuperacao.tentativa) return;
        let ativo = true;
        const timer = window.setTimeout(() => { if (ativo) void verificarTentativa(); }, 0);
        return () => { ativo = false; window.clearTimeout(timer); };
        // Consulta inicial por identificação, nunca envia cadastro.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [recuperacao.tentativa]);

    const limpar = () => {
        setForm(inicial()); setCentro(null); setErros({}); setErroEnvio(null); setIncerto(false); setConflito(false);
        setRetomada(false); chave.current = null; operacao.current = null;
    };
    const fechar = () => {
        if (envioEmAndamento.current) return;
        if (!incerto && !conflito && !retomada) { limparTentativa(); limpar(); }
        onClose();
    };
    const descartarConflito = () => {
        if ((!conflito && !retomada) || envioEmAndamento.current) return;
        if (window.confirm('Um lançamento anterior pode já existir. Iniciar outro cadastro pode gerar duplicidade. Deseja descartar esta tentativa e iniciar um novo lançamento?')) {
            limparTentativa(); limpar();
        }
    };
    const teclado = (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Escape') { e.preventDefault(); fechar(); }
        if (e.key === 'Tab') {
            const itens = dialogo.current?.querySelectorAll<HTMLElement>(':is(button, input, select, textarea):not(:disabled)');
            if (!itens?.length) return;
            const primeiro = itens[0], ultimo = itens[itens.length - 1];
            if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
            if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
        }
    };
    const atualizar = <K extends keyof Formulario>(nome: K, valor: Formulario[K]) => setForm((atual) => ({ ...atual, [nome]: valor }));

    const salvar = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (envioEmAndamento.current || conflito || recuperacao.tentativa || recuperacao.erro) return;
        let dados = operacao.current;
        if (!incerto) {
            const invalidos: Record<string, string> = {};
            if (!form.descricao.trim()) invalidos.descricao = 'Informe a descrição.';
            const valor = Number(form.valor.replace(',', '.'));
            if (!/^\d+(?:[.,]\d{1,2})?$/.test(form.valor) || valor <= 0 || valor > 9999999999.99) {
                invalidos.valor = 'Informe um valor positivo até R$ 9.999.999.999,99, com até duas casas decimais, sem separador de milhar.';
            }
            if (!form.categoria || !categoriasPorTipo[form.tipo].includes(form.categoria)) invalidos.categoria = 'Selecione uma categoria compatível.';
            if (!dataValida(form.dataReferencia)) invalidos.dataReferencia = 'Informe uma data de referência válida.';
            if (form.dataVencimento && !dataValida(form.dataVencimento)) invalidos.dataVencimento = 'Informe uma data de vencimento válida.';
            if (form.situacao === 'EFETIVADO' && (!dataValida(form.dataEfetivacao) || form.dataEfetivacao > hojeFazenda())) {
                invalidos.dataEfetivacao = 'Informe a data efetiva, válida e não futura.';
            }
            if (form.tipoDeCusto !== 'GERAL' && !centro) invalidos.referenciaId = 'Selecione um registro existente para o centro de custo.';
            setErros(invalidos); setErroEnvio(null);
            if (Object.keys(invalidos).length || !form.categoria) return;
            chave.current ??= crypto.randomUUID();
            dados = { tipo: form.tipo, descricao: form.descricao.trim(), valor, categoria: form.categoria,
                dataReferencia: form.dataReferencia, dataVencimento: form.dataVencimento || null,
                situacao: form.situacao, dataEfetivacao: form.situacao === 'EFETIVADO' ? form.dataEfetivacao : null,
                tipoDeCusto: form.tipoDeCusto, referenciaId: form.tipoDeCusto === 'GERAL' ? null : centro?.id ?? null,
                chaveOperacao: chave.current };
            operacao.current = dados;
        }
        if (!dados) return;
        try { guardarTentativa(dados.chaveOperacao); }
        catch { setErroEnvio('Não foi possível preservar a identificação da tentativa nesta aba. O cadastro não foi enviado.'); return; }
        envioEmAndamento.current = true; setEnviando(true); setErroEnvio(null);
        try {
            const lancamento = await financeiroService.cadastrar(dados);
            limparTentativa();
            limpar();
            onCadastrado(lancamento);
        } catch (erro: unknown) {
            const status = isAxiosError(erro) ? erro.response?.status : undefined;
            if (status === 400) {
                setIncerto(false);
                setErroEnvio('Dados inválidos. Revise os campos informados e tente novamente.');
            } else if (status === 409) {
                setIncerto(false);
                setConflito(true);
                try { guardarTentativa(dados.chaveOperacao, 'conflito'); } catch { /* A identificação pendente anterior continua preservada. */ }
                setErroEnvio('Não foi possível confirmar a operação devido a um conflito. Um lançamento anterior pode já existir. Para iniciar outra operação, descarte explicitamente esta tentativa.');
            } else {
                setIncerto(true);
                setErroEnvio('Não foi possível confirmar o resultado do cadastro. Tente novamente com a mesma operação; os dados e a chave serão preservados.');
            }
        } finally {
            envioEmAndamento.current = false; setEnviando(false);
        }
    };
    if (recuperacao.tentativa || recuperacao.erro) return <div role="region" aria-label="Recuperação de cadastro" className="rounded-xl border border-amber-700 bg-stone-900 p-5 space-y-3">
        <p>Existe uma tentativa de cadastro não resolvida nesta aba.</p>
        <p role="status">{consultando ? 'Consultando resultado do cadastro...' : avisoRecuperacao ?? 'Verifique o resultado antes de iniciar outro cadastro.'}</p>
        {recuperacao.erro && <p role="alert">Não foi possível ler a identificação temporária. Nenhuma operação será criada automaticamente.</p>}
        <button type="button" disabled={consultando || recuperacao.erro} className={botao} onClick={() => void verificarTentativa()}>Consultar resultado novamente</button>
        {recuperacao.tentativa?.estado !== 'conflito' && <button type="button" disabled={consultando || recuperacao.erro} className={botao} onClick={() => {
            setRetomada(true);
            chave.current = recuperacao.tentativa?.chaveOperacao ?? null;
            setRecuperacao({ tentativa: null, erro: false }); setAvisoRecuperacao(null); onRetomar?.();
        }}>Retomar manualmente com a mesma chave</button>}
        <button type="button" disabled={consultando} className={botao} onClick={() => {
            if (window.confirm('Um lançamento anterior pode já existir. Descartar esta tentativa e iniciar outro cadastro pode gerar duplicidade. Deseja continuar?')) {
                try { limparTentativa(); limpar(); setRecuperacao({ tentativa: null, erro: false }); }
                catch { setAvisoRecuperacao('Não foi possível descartar a identificação temporária.'); }
            }
        }}>Descartar tentativa e iniciar novo lançamento</button>
    </div>;
    if (!isOpen) return null;
    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6">
        <div ref={dialogo} role="dialog" aria-modal="true" aria-labelledby="cadastro-financeiro-titulo" onKeyDown={teclado}
            className="max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-700 bg-stone-900 p-5 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-center justify-between gap-3">
                <h2 id="cadastro-financeiro-titulo" className="text-xl font-bold text-white">Novo lançamento</h2>
                <button type="button" className={botao} onClick={fechar} disabled={enviando} aria-label="Fechar cadastro"><X size={18} aria-hidden="true" /></button>
            </div>
            <form onSubmit={(e) => void salvar(e)} noValidate aria-busy={enviando}>
                {Object.keys(erros).length > 0 && <div role="alert" className="mb-4 rounded-lg border border-red-800 bg-red-950/30 p-3 text-sm text-red-300">
                    <p>Revise os campos antes de salvar:</p><ul className="mt-2 list-inside list-disc">{Object.entries(erros).map(([nome, mensagem]) => <li key={nome}>{mensagem}</li>)}</ul>
                </div>}
                {erroEnvio && <p role="alert" className="mb-4 rounded-lg border border-red-800 bg-red-950/30 p-3 text-sm text-red-300">{erroEnvio}</p>}
                {incerto && <p className="mb-4 text-sm text-amber-300">Envio ainda não confirmado. Reenvie os mesmos dados para evitar duplicação. Fechar e reabrir este modal mantém a operação enquanto você permanece nesta página.</p>}
                {retomada && <p className="mb-4 text-sm text-amber-300">Redigite os dados originais da tentativa. O envio utilizará a mesma chave; conteúdo diferente poderá resultar em conflito.</p>}
                <fieldset disabled={enviando || incerto || conflito} className="grid min-w-0 gap-4 sm:grid-cols-2">
                    <legend className="sr-only">Dados do lançamento</legend>
                    <label className="text-sm text-stone-300" htmlFor="cadastro-tipo">Tipo
                        <select id="cadastro-tipo" className={campo} value={form.tipo} onChange={(e) => {
                            const tipo = e.target.value;
                            if (tipo === 'RECEITA' || tipo === 'DESPESA') setForm((atual) => ({ ...atual, tipo, categoria: '' }));
                        }}><option value="DESPESA">Despesa</option><option value="RECEITA">Receita</option></select>
                    </label>
                    <label className="text-sm text-stone-300" htmlFor="cadastro-situacao">Situação
                        <select id="cadastro-situacao" className={campo} value={form.situacao} onChange={(e) => {
                            const situacao = e.target.value;
                            if (situacao === 'PENDENTE' || situacao === 'EFETIVADO') setForm((atual) => ({ ...atual, situacao, dataEfetivacao: '' }));
                        }}><option value="PENDENTE">Pendente</option><option value="EFETIVADO">{form.tipo === 'DESPESA' ? 'Já pago' : 'Já recebido'}</option></select>
                    </label>
                    <label className="text-sm text-stone-300 sm:col-span-2" htmlFor="cadastro-descricao">Descrição
                        <input id="cadastro-descricao" className={campo} required value={form.descricao} aria-invalid={!!erros.descricao} onChange={(e) => atualizar('descricao', e.target.value)} />
                    </label>
                    <label className="text-sm text-stone-300" htmlFor="cadastro-valor">Valor (R$)
                        <input id="cadastro-valor" className={campo} required inputMode="decimal" placeholder="0,00" value={form.valor} aria-invalid={!!erros.valor} onChange={(e) => atualizar('valor', e.target.value)} />
                    </label>
                    <label className="text-sm text-stone-300" htmlFor="cadastro-categoria">Categoria
                        <select id="cadastro-categoria" className={campo} required value={form.categoria} aria-invalid={!!erros.categoria} onChange={(e) => {
                            const categoria = categoriasPorTipo[form.tipo].find((opcao) => opcao === e.target.value);
                            atualizar('categoria', categoria ?? '');
                        }}><option value="">Selecione uma categoria</option>{categoriasPorTipo[form.tipo].map((categoria) => <option key={categoria} value={categoria}>{categorias[categoria]}</option>)}</select>
                    </label>
                    <label className="text-sm text-stone-300" htmlFor="cadastro-referencia-data">Data de referência
                        <input id="cadastro-referencia-data" type="date" className={campo} required value={form.dataReferencia} aria-invalid={!!erros.dataReferencia} onChange={(e) => atualizar('dataReferencia', e.target.value)} />
                    </label>
                    <label className="text-sm text-stone-300" htmlFor="cadastro-vencimento">Data de vencimento (opcional)
                        <input id="cadastro-vencimento" type="date" className={campo} value={form.dataVencimento} aria-invalid={!!erros.dataVencimento} onChange={(e) => atualizar('dataVencimento', e.target.value)} />
                    </label>
                    {form.situacao === 'EFETIVADO' && <label className="text-sm text-stone-300 sm:col-span-2" htmlFor="cadastro-efetivacao">Data de efetivação
                        <input id="cadastro-efetivacao" type="date" className={campo} required max={hojeFazenda()} value={form.dataEfetivacao} aria-invalid={!!erros.dataEfetivacao} onChange={(e) => atualizar('dataEfetivacao', e.target.value)} />
                    </label>}
                    <label className="text-sm text-stone-300 sm:col-span-2" htmlFor="cadastro-centro">Centro de custo
                        <select id="cadastro-centro" className={campo} value={form.tipoDeCusto} onChange={(e) => {
                            const tipo = e.target.value;
                            if (tipo === 'GERAL' || tipo === 'ANIMAL' || tipo === 'LOTE' || tipo === 'PASTO') {
                                atualizar('tipoDeCusto', tipo); setCentro(null);
                            }
                        }}><option value="GERAL">Geral</option><option value="ANIMAL">Animal</option><option value="LOTE">Lote</option><option value="PASTO">Pasto</option></select>
                    </label>
                    {form.tipoDeCusto !== 'GERAL' && <CentroFinanceiroSelect key={form.tipoDeCusto} tipo={form.tipoDeCusto} selecionado={centro} onSelecionar={setCentro} invalido={!!erros.referenciaId} />}
                </fieldset>
                <div className="mt-6 flex flex-col-reverse gap-3 border-t border-stone-800 pt-5 sm:flex-row sm:justify-end">
                    <button type="button" className={botao} onClick={fechar} disabled={enviando}>{incerto || conflito || retomada ? 'Fechar e retomar depois' : 'Cancelar'}</button>
                    {(conflito || retomada) && <button type="button" className={`${botao} text-amber-300`} onClick={descartarConflito}>Descartar tentativa e iniciar novo lançamento</button>}
                    {!conflito && <button type="submit" className={`${botao} bg-amber-600 font-bold text-stone-950 hover:bg-amber-500`} disabled={enviando}>
                        {enviando ? 'Enviando...' : incerto ? 'Tentar novamente a mesma operação' : 'Salvar lançamento'}
                    </button>}
                </div>
            </form>
        </div>
    </div>;
};
