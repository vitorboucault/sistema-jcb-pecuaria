import { api } from '../../../shared/api/client';
import type { ConsultaLancamentos, PaginaLancamentos } from '../types';

export const financeiroService = {
    async listar(consulta: ConsultaLancamentos, signal?: AbortSignal): Promise<PaginaLancamentos> {
        const { data } = await api.get<PaginaLancamentos>('v1/financeiro/lancamentos', {
            params: consulta,
            signal,
        });
        return data;
    },
};
