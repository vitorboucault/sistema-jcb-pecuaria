import { api } from '../../../shared/api/client';
import type { ConsultaLancamentos, PaginaLancamentos } from '../types';
import type { LancamentoFinanceiro, RegistrarLancamentoFinanceiroInput, TipoCentroFinanceiro, PaginaCentrosFinanceiros } from '../types';
import type { Pagina } from '../../rebanho/types';

export const financeiroService = {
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
};
