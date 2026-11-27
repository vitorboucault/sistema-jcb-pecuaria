import { categorias, dataValida } from './cadastroFinanceiro';
import type { ConteudoFinanceiro, DadosCorrigiveis, LancamentoFinanceiro } from './types';

export const camposCorrigiveis = ['descricao', 'valor', 'categoria', 'dataReferencia', 'dataVencimento', 'situacao', 'dataEfetivacao', 'tipoDeCusto', 'referenciaId'] as const;
export const rotulosFinanceiros: Record<keyof ConteudoFinanceiro, string> = {
    tipo: 'Tipo', descricao: 'Descrição', valor: 'Valor', categoria: 'Categoria', dataReferencia: 'Data de referência',
    dataVencimento: 'Vencimento', situacao: 'Situação', dataEfetivacao: 'Data de efetivação', tipoDeCusto: 'Centro de custo', referenciaId: 'Referência do centro',
};
export function dadosCorrigiveis(l: DadosCorrigiveis): DadosCorrigiveis {
    return { descricao: l.descricao, valor: l.valor, categoria: l.categoria, dataReferencia: l.dataReferencia,
        dataVencimento: l.dataVencimento, situacao: l.situacao, dataEfetivacao: l.dataEfetivacao, tipoDeCusto: l.tipoDeCusto, referenciaId: l.referenciaId };
}
export function diferencas(base: DadosCorrigiveis, novo: DadosCorrigiveis): Partial<DadosCorrigiveis> {
    const delta: Partial<DadosCorrigiveis> = {};
    // A atribuição mantém os tipos de cada campo, sem incluir metadados imutáveis.
    function comparar<K extends keyof DadosCorrigiveis>(campo: K) {
        if (base[campo] !== novo[campo]) delta[campo] = novo[campo];
    }
    camposCorrigiveis.forEach(comparar);
    if (base.tipoDeCusto !== novo.tipoDeCusto || base.referenciaId !== novo.referenciaId) {
        delta.tipoDeCusto = novo.tipoDeCusto; delta.referenciaId = novo.referenciaId;
    }
    if (base.situacao !== novo.situacao && novo.situacao === 'PENDENTE') delta.dataEfetivacao = null;
    return delta;
}
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const instanteLocal = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Bahia', dateStyle: 'short', timeStyle: 'medium' });
export function formatarInstante(v: string | null | undefined): string {
    if (!v || Number.isNaN(Date.parse(v))) return 'Data/hora não informadas';
    return `${instanteLocal.format(new Date(v))} (America/Bahia)`;
}
export function formatarCampo(campo: keyof ConteudoFinanceiro, valor: unknown, tipo?: LancamentoFinanceiro['tipo']): string {
    if (valor === null || valor === undefined || valor === '') return 'Não informado';
    if (campo === 'valor' && typeof valor === 'number') return moeda.format(valor);
    if (typeof valor !== 'string') return String(valor);
    if (campo.startsWith('data') && dataValida(valor)) return valor.split('-').reverse().join('/');
    if (campo === 'categoria' && valor in categorias) return categorias[valor as keyof typeof categorias];
    if (campo === 'tipo') return valor === 'DESPESA' ? 'Despesa' : valor === 'RECEITA' ? 'Receita' : valor;
    if (campo === 'situacao') return valor === 'PENDENTE' ? 'Pendente' : valor === 'EFETIVADO' ? (tipo === 'DESPESA' ? 'Pago' : tipo === 'RECEITA' ? 'Recebido' : 'Efetivado') : valor;
    return valor;
}
