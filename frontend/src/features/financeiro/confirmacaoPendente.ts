import { dataValida } from './cadastroFinanceiro';
export const chaveConfirmacao = '@jcb:financeiro:confirmacao-pendente';
export interface ConfirmacaoPendente {
    lancamentoId: string;
    tipoOperacao: 'pagar' | 'receber';
    dataEfetivacao: string;
    versao: number;
}
export function lerConfirmacao(): ConfirmacaoPendente | null {
    const texto = sessionStorage.getItem(chaveConfirmacao);
    if (!texto) return null;
    const v: unknown = JSON.parse(texto);
    if (!v || typeof v !== 'object' || !('lancamentoId' in v) || typeof v.lancamentoId !== 'string'
        || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(v.lancamentoId)
        || !('tipoOperacao' in v) || (v.tipoOperacao !== 'pagar' && v.tipoOperacao !== 'receber')
        || !('dataEfetivacao' in v) || typeof v.dataEfetivacao !== 'string' || !dataValida(v.dataEfetivacao)
        || !('versao' in v) || typeof v.versao !== 'number' || !Number.isSafeInteger(v.versao) || v.versao < 0) throw new Error('Tentativa inválida.');
    return { lancamentoId: v.lancamentoId, tipoOperacao: v.tipoOperacao, dataEfetivacao: v.dataEfetivacao, versao: v.versao };
}
export function guardarConfirmacao(v: ConfirmacaoPendente) {
    const anterior = lerConfirmacao();
    if (anterior && anterior.lancamentoId !== v.lancamentoId) throw new Error('Outra confirmação está pendente.');
    sessionStorage.setItem(chaveConfirmacao, JSON.stringify(v));
}
export function limparConfirmacao() { sessionStorage.removeItem(chaveConfirmacao); }
