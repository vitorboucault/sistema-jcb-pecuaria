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

const entrada = {
    tipo: 'DESPESA' as const, descricao: 'Energia', valor: 100.5, categoria: 'ENERGIA' as const,
    dataReferencia: '2025-01-10', dataVencimento: null, situacao: 'PENDENTE' as const, dataEfetivacao: null,
    tipoDeCusto: 'GERAL' as const, referenciaId: null, chaveOperacao: '10000000-0000-0000-0000-000000000001',
};

describe('cadastro e seleção financeira', () => {
    it.each([201, 200])('@spec:AC-723 @spec:AC-727 confirma POST autenticado com HTTP %i e conserva a chave', async (status) => {
        api.defaults.adapter = async (config) => {
            requisicoes.push(config);
            return { data: { ...entrada, id: 'lancamento-confirmado' }, status, statusText: 'OK', headers: {}, config };
        };
        expect((await financeiroService.cadastrar(entrada)).id).toBe('lancamento-confirmado');
        expect(requisicoes).toHaveLength(1);
        expect(requisicoes[0].url).toBe('v1/financeiro/lancamentos');
        expect(requisicoes[0].method).toBe('post');
        expect(requisicoes[0].timeout).toBe(15000);
        expect(requisicoes[0].headers.Authorization).toBe('Bearer jwt-do-teste');
        expect(JSON.parse(requisicoes[0].data as string)).toEqual(entrada);
    });
    it('@spec:AC-728 resposta sem confirmação não anuncia sucesso', async () => {
        api.defaults.adapter = async (config) => ({ data: {}, status: 201, statusText: 'Created', headers: {}, config });
        await expect(financeiroService.cadastrar(entrada)).rejects.toThrow('A API não confirmou');
    });
    it.each([
        ['ANIMAL', 'animais', { brincoRgd: 'BRINCO 25' }, 'BRINCO 25'],
        ['LOTE', 'lotes', { nome: 'Lote Recria' }, 'Lote Recria'],
        ['PASTO', 'pastos', { nome: 'Pasto Norte' }, 'Pasto Norte'],
    ] as const)('@spec:AC-726 consulta uma página de %s no contrato existente', async (tipo, caminho, identificacao, rotulo) => {
        api.defaults.adapter = async (config) => {
            requisicoes.push(config);
            return { data: { ...pagina, conteudo: [{ id: 'centro-25', ...identificacao }] }, status: 200, statusText: 'OK', headers: {}, config };
        };
        const controller = new AbortController();
        const resultado = await financeiroService.listarCentros(tipo, 2, controller.signal);
        expect(resultado.conteudo).toEqual([{ id: 'centro-25', rotulo }]);
        expect(resultado.totalElementos).toBe(45);
        expect(requisicoes).toHaveLength(1);
        expect(requisicoes[0].url).toBe(`v1/${caminho}`);
        expect(requisicoes[0].params).toEqual({ pagina: 2, tamanho: 20 });
        expect(requisicoes[0].signal).toBe(controller.signal);
    });
});
