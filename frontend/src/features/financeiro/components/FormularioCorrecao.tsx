import { useState, type FormEvent } from 'react';
import type { DadosCorrigiveis, LancamentoFinanceiro, OpcaoCentroFinanceiro } from '../types';
import { categorias, categoriasPorTipo, dataValida, hojeFazenda } from '../cadastroFinanceiro';
import { diferencas } from '../alteracoesFinanceiras';
import { CentroFinanceiroSelect } from './CentroFinanceiroSelect';
interface Props { base: LancamentoFinanceiro; inicial: DadosCorrigiveis; motivoInicial: string; bloqueado: boolean; onSalvar: (dados: DadosCorrigiveis, motivo: string) => void }
const campo = 'mt-2 block w-full rounded-lg border border-stone-700 bg-stone-950 p-3 text-stone-100 focus:ring-2 focus:ring-amber-500';
export const FormularioCorrecao = ({ base, inicial, motivoInicial, bloqueado, onSalvar }: Props) => {
    const [dados, setDados] = useState(inicial);
    const [valor, setValor] = useState(String(inicial.valor).replace('.', ','));
    const [motivo, setMotivo] = useState(motivoInicial);
    const [aceito, setAceito] = useState(false);
    const [erros, setErros] = useState<string[]>([]);
    const [centro, setCentro] = useState<OpcaoCentroFinanceiro | null>(() => inicial.referenciaId ? { id: inicial.referenciaId, rotulo: 'Vínculo atual (preservado)' } : null);
    const atualizar = <K extends keyof DadosCorrigiveis>(nome: K, v: DadosCorrigiveis[K]) => setDados(atual => ({ ...atual, [nome]: v }));
    const salvar = (e: FormEvent) => {
        e.preventDefault(); if (bloqueado) return;
        const invalidos: string[] = [];
        const numero = Number(valor.replace(',', '.'));
        if (!dados.descricao.trim()) invalidos.push('Informe a descrição.');
        if (!/^\d+(?:[.,]\d{1,2})?$/.test(valor) || numero <= 0 || numero > 9999999999.99) invalidos.push('Informe valor positivo, até duas casas decimais e até R$ 9.999.999.999,99.');
        if (!categoriasPorTipo[base.tipo].includes(dados.categoria)) invalidos.push('Selecione uma categoria compatível.');
        if (!dataValida(dados.dataReferencia)) invalidos.push('Informe uma referência válida.');
        if (dados.dataVencimento && !dataValida(dados.dataVencimento)) invalidos.push('Informe vencimento válido.');
        if (dados.situacao === 'EFETIVADO' && (!dados.dataEfetivacao || !dataValida(dados.dataEfetivacao) || dados.dataEfetivacao > hojeFazenda())) invalidos.push('Informe data efetiva válida e não futura.');
        if (dados.tipoDeCusto !== 'GERAL' && !centro) invalidos.push('Selecione um registro existente para o centro.');
        if (!motivo.trim()) invalidos.push('Informe o motivo da correção.');
        if (dados.situacao !== base.situacao && !aceito) invalidos.push('Confirme explicitamente a correção de situação e seu impacto financeiro.');
        const novo: DadosCorrigiveis = { ...dados, descricao: dados.descricao.trim(), valor: numero,
            referenciaId: dados.tipoDeCusto === 'GERAL' ? null : centro?.id ?? null,
            dataEfetivacao: dados.situacao === 'PENDENTE' ? null : dados.dataEfetivacao };
        if (!Object.keys(diferencas(base, novo)).length) invalidos.push('Informe ao menos uma alteração efetiva.');
        setErros(invalidos); if (invalidos.length) return;
        onSalvar(novo, motivo.trim());
    };
    return <form noValidate onSubmit={salvar} className="space-y-4">
        {erros.length > 0 && <div role="alert" className="rounded border border-red-800 p-3 text-red-300"><ul className="list-inside list-disc">{erros.map(e => <li key={e}>{e}</li>)}</ul></div>}
        <fieldset disabled={bloqueado} className="grid min-w-0 gap-4 sm:grid-cols-2">
            <legend className="sr-only">Campos corrigíveis</legend>
            <label className="sm:col-span-2">Descrição<input className={campo} required value={dados.descricao} onChange={e => atualizar('descricao', e.target.value)} /></label>
            <label>Valor (R$)<input className={campo} required inputMode="decimal" value={valor} onChange={e => setValor(e.target.value)} /></label>
            <label>Categoria<select className={campo} required value={dados.categoria} onChange={e => {
                const c = categoriasPorTipo[base.tipo].find(c => c === e.target.value); if (c) atualizar('categoria', c);
            }}>{categoriasPorTipo[base.tipo].map(c => <option key={c} value={c}>{categorias[c]}</option>)}</select></label>
            <label>Data de referência<input type="date" className={campo} required value={dados.dataReferencia} onChange={e => atualizar('dataReferencia', e.target.value)} /></label>
            <label>Data de vencimento (opcional)<input type="date" className={campo} value={dados.dataVencimento ?? ''} onChange={e => atualizar('dataVencimento', e.target.value || null)} /></label>
            <label>Situação<select className={campo} value={dados.situacao} onChange={e => {
                const s = e.target.value; if (s === 'PENDENTE' || s === 'EFETIVADO') { setDados(atual => ({ ...atual, situacao: s, dataEfetivacao: s === 'PENDENTE' ? null : atual.dataEfetivacao })); setAceito(false); }
            }}><option value="PENDENTE">Pendente</option><option value="EFETIVADO">{base.tipo === 'DESPESA' ? 'Pago' : 'Recebido'}</option></select></label>
            {dados.situacao === 'EFETIVADO' && <label>Data de efetivação<input type="date" className={campo} required max={hojeFazenda()} value={dados.dataEfetivacao ?? ''} onChange={e => atualizar('dataEfetivacao', e.target.value || null)} /></label>}
            {dados.situacao !== base.situacao && <label className="sm:col-span-2 text-amber-300"><input type="checkbox" checked={aceito} onChange={e => setAceito(e.target.checked)} /> Confirmo a correção de situação e seu impacto no resultado financeiro.</label>}
            <label className="sm:col-span-2">Centro de custo<select className={campo} value={dados.tipoDeCusto} onChange={e => {
                const t = e.target.value; if (t === 'GERAL' || t === 'ANIMAL' || t === 'LOTE' || t === 'PASTO') { setDados(atual => ({ ...atual, tipoDeCusto: t, referenciaId: null })); setCentro(null); }
            }}><option value="GERAL">Geral</option><option value="ANIMAL">Animal</option><option value="LOTE">Lote</option><option value="PASTO">Pasto</option></select></label>
            {dados.tipoDeCusto !== 'GERAL' && <CentroFinanceiroSelect key={dados.tipoDeCusto} tipo={dados.tipoDeCusto} selecionado={centro} onSelecionar={c => { setCentro(c); atualizar('referenciaId', c?.id ?? null); }} invalido={false} />}
            <label className="sm:col-span-2">Motivo da correção<textarea className={campo} required value={motivo} onChange={e => setMotivo(e.target.value)} /></label>
        </fieldset>
        <button className="rounded-lg bg-amber-600 p-3 font-bold text-stone-950 disabled:opacity-40" disabled={bloqueado} type="submit">Salvar correção</button>
    </form>;
};
