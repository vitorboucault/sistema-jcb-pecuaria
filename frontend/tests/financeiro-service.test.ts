import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { api } from '../src/shared/api/client';
import { financeiroService } from '../src/features/financeiro/api/financeiroService';

const originalAdapter = api.defaults.adapter;
let requisicoes: InternalAxiosRequestConfig[];
const pagina = { conteudo: [], numeroPagina: 2, tamanhoPagina: 20, totalElementos: 45, totalPaginas: 3 };
beforeEach(() => {
    requisicoes = [];
    localStorage.setItem('@jcb:user', JSON.stringify({ token: 'jwt-do-teste' }));
    api.defaults.adapter = async (config) => {
        requisicoes.push(config);
        return { data: pagina, status: 200, statusText: 'OK', headers: {}, config };
    };
});
afterEach(() => { api.defaults.adapter = originalAdapter; localStorage.clear(); });

describe('serviço financeiro com cliente HTTP compartilhado', () => {
    it('@spec:AC-718 @spec:AC-721 envia filtros/página e JWT e recebe uma única página', async () => {
        const consulta = { pagina: 2, tamanho: 20, tipo: 'RECEITA' as const, situacao: 'EFETIVADO' as const };
        const controller = new AbortController();
        expect(await financeiroService.listar(consulta, controller.signal)).toEqual(pagina);
        expect(requisicoes).toHaveLength(1);
        expect(requisicoes[0].method).toBe('get');
        expect(requisicoes[0].url).toBe('v1/financeiro/lancamentos');
        expect(requisicoes[0].baseURL).toBe('/api');
        expect(requisicoes[0].params).toEqual(consulta);
        expect(requisicoes[0].headers.Authorization).toBe('Bearer jwt-do-teste');
        expect(requisicoes[0].signal).toBe(controller.signal);
    });
    it('@spec:AC-718 omite filtros opcionais sem buscar outras páginas', async () => {
        await financeiroService.listar({ pagina: 0, tamanho: 20 });
        expect(api.getUri(requisicoes[0])).toBe('/api/v1/financeiro/lancamentos?pagina=0&tamanho=20');
        expect(requisicoes).toHaveLength(1);
    });
    it('@spec:AC-720 falha HTTP é propagada e não vira lista vazia', async () => {
        api.defaults.adapter = async (config) => {
            throw new AxiosError('Servidor indisponível', AxiosError.ERR_BAD_RESPONSE, config, undefined,
                { status: 503, statusText: 'Unavailable', headers: {}, config, data: {} });
        };
        await expect(financeiroService.listar({ pagina: 0, tamanho: 20 })).rejects.toThrow('Servidor indisponível');
    });
    it('@spec:AC-718 cancelamento evita iniciar transporte desnecessário', async () => {
        const controller = new AbortController();
        controller.abort();
        await expect(financeiroService.listar({ pagina: 0, tamanho: 20 }, controller.signal)).rejects.toMatchObject({ code: 'ERR_CANCELED' });
        expect(requisicoes).toHaveLength(0);
    });
});
