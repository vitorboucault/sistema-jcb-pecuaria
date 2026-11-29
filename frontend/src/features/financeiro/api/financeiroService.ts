import { api } from '../../../shared/api/client';
import type { ConsultaLancamentos, ConsultaPendencias, ConsultaResumoFinanceiro, ResumoFinanceiro, PaginaLancamentos, CorrecaoFinanceiraInput, EventoFinanceiro } from '../types';
import type { LancamentoFinanceiro, RegistrarLancamentoFinanceiroInput, TipoCentroFinanceiro, PaginaCentrosFinanceiros } from '../types';
import type { Pagina } from '../../rebanho/types';

export const financeiroService = {
    async corrigir(id: string, dados: CorrecaoFinanceiraInput): Promise<LancamentoFinanceiro> {
        const resposta = await api.patch<LancamentoFinanceiro>(`v1/financeiro/lancamentos/${id}`, dados, { timeout: 15000 });
        if (resposta.status !== 200 || resposta.data?.id !== id) throw new Error('Correção não confirmada pela API.');
        return resposta.data;
    },
    async excluir(id: string, dados: { motivo: string; versao: number }): Promise<void> {
        const resposta = await api.delete(`v1/financeiro/lancamentos/${id}`, { data: dados, timeout: 15000 });
        if (resposta.status !== 204) throw new Error('Exclusão não confirmada pela API.');
    },
    async historico(id: string): Promise<EventoFinanceiro[]> {
        return (await api.get<EventoFinanceiro[]>(`v1/financeiro/lancamentos/${id}/historico`, { timeout: 15000 })).data;
    },
    async consultar(id: string): Promise<LancamentoFinanceiro> {
        return (await api.get<LancamentoFinanceiro>(`v1/financeiro/lancamentos/${id}`, { timeout: 15000 })).data;
    },
    async consultarPorChave(chave: string): Promise<LancamentoFinanceiro> {
        return (await api.get<LancamentoFinanceiro>(`v1/financeiro/lancamentos/por-chave/${chave}`, { timeout: 15000 })).data;
    },
    async confirmar(lancamento: LancamentoFinanceiro, dados: { dataEfetivacao: string; versao: number }): Promise<LancamentoFinanceiro> {
        const acao = lancamento.tipo === 'DESPESA' ? 'pagar' : 'receber';
        const resposta = await api.post<LancamentoFinanceiro>(`v1/financeiro/lancamentos/${lancamento.id}/${acao}`, dados, { timeout: 15000 });
        if (resposta.status !== 200 || !resposta.data?.id) throw new Error('Confirmação não recebida.');
        return resposta.data;
    },
    async cadastrar(dados: RegistrarLancamentoFinanceiroInput): Promise<LancamentoFinanceiro> {
        const resposta = await api.post<LancamentoFinanceiro>('v1/financeiro/lancamentos', dados, { timeout: 15000 });
        if (![200, 201].includes(resposta.status) || !resposta.data?.id) {
            throw new Error('A API não confirmou o cadastro.');
        }
        return resposta.data;
    },

    async listarCentros(tipo: Exclude<TipoCentroFinanceiro, 'GERAL'>, pagina: number,
            signal?: AbortSignal): Promise<PaginaCentrosFinanceiros> {
        const caminho = { ANIMAL: 'animais', LOTE: 'lotes', PASTO: 'pastos' }[tipo];
        const { data } = await api.get<Pagina<{ id: string; nome?: string; brincoRgd?: string }>>(`v1/${caminho}`, {
            params: { pagina, tamanho: 20 }, signal, timeout: 15000,
        });
        return { ...data, conteudo: data.conteudo.map((centro) => ({ id: centro.id,
            rotulo: (tipo === 'ANIMAL' ? centro.brincoRgd : centro.nome) ?? 'Sem identificação' })) };
    },
    async listar(consulta: ConsultaLancamentos, signal?: AbortSignal): Promise<PaginaLancamentos> {
        const { data } = await api.get<PaginaLancamentos>('v1/financeiro/lancamentos', {
            params: consulta,
            signal,
        });
        return data;
    },
    async listarPendencias(consulta: ConsultaPendencias, signal?: AbortSignal): Promise<PaginaLancamentos> {
        const { data } = await api.get<PaginaLancamentos>('v1/financeiro/pendencias', { params: consulta, signal });
        return data;
    },
    async consultarResumo({ ano, mes }: ConsultaResumoFinanceiro, signal?: AbortSignal): Promise<ResumoFinanceiro> {
        const { data } = await api.get<ResumoFinanceiro>('v1/financeiro/resumo', {
            params: mes === undefined ? { ano } : { ano, mes }, signal,
        });
        return data;
    },
};
