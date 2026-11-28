import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type InternalAxiosRequestConfig, type AxiosResponse } from 'axios';
import { FinanceiroPage } from '../src/features/financeiro/pages/FinanceiroPage';
import { api } from '../src/shared/api/client';
import { hojeFazenda, dataValida } from '../src/features/financeiro/cadastroFinanceiro';
import type { ConsultaLancamentos, LancamentoFinanceiro, RegistrarLancamentoFinanceiroInput } from '../src/features/financeiro/types';

const originalAdapter = api.defaults.adapter;
const uuid = '10000000-0000-0000-0000-000000000001';
let posts: RegistrarLancamentoFinanceiroInput[];
let gets: InternalAxiosRequestConfig[];
let gravados: Map<string, LancamentoFinanceiro>;
let falhaPost: number | 'rede' | 'perdeu-resposta' | null;
let falhaLista: boolean;
let falhaCentro: boolean;
let liberar: (() => void) | null;
let aguardar: Promise<void> | null;
let requisicoes: InternalAxiosRequestConfig[];

function confirmado(dados: RegistrarLancamentoFinanceiroInput): LancamentoFinanceiro {
    return { ...dados, id: crypto.randomUUID(), versao: 1, excluidoEm: null, criadoEm: null, criadoPor: null,
        atualizadoEm: null, atualizadoPor: null, origemTipo: null, origemId: null };
}
function rejeitar(config: InternalAxiosRequestConfig, status: number): never {
    throw new AxiosError(`HTTP ${status}`, AxiosError.ERR_BAD_RESPONSE, config, undefined,
        { status, statusText: 'Error', headers: {}, config, data: { mensagem: 'detalhe interno não exibido' } });
}
beforeEach(() => {
    posts = []; gets = []; requisicoes = []; gravados = new Map(); falhaPost = null; falhaLista = false; falhaCentro = false; liberar = null; aguardar = null;
    localStorage.setItem('@jcb:user', JSON.stringify({ token: 'jwt-teste-financeiro' }));
    api.defaults.adapter = async (config): Promise<AxiosResponse> => {
        requisicoes.push(config);
        if (config.method === 'post') {
            const dados = JSON.parse(config.data as string) as RegistrarLancamentoFinanceiroInput;
            posts.push(dados);
            if (aguardar) await aguardar;
            if (falhaPost === 'rede') throw new AxiosError('offline', AxiosError.ERR_NETWORK, config);
            if (typeof falhaPost === 'number') rejeitar(config, falhaPost);
            const existente = gravados.get(dados.chaveOperacao);
            const registro = existente ?? confirmado(dados);
            gravados.set(dados.chaveOperacao, registro);
            if (falhaPost === 'perdeu-resposta') throw new AxiosError('resposta perdida', AxiosError.ERR_NETWORK, config);
            return { data: registro, status: existente ? 200 : 201, statusText: 'OK', headers: {}, config };
        }
        gets.push(config);
        if (config.url !== 'v1/financeiro/lancamentos') {
            if (falhaCentro) rejeitar(config, 503);
            const params = config.params as { pagina: number };
            const animal = config.url === 'v1/animais';
            const dados = [{ id: params.pagina === 0 ? uuid : '10000000-0000-0000-0000-000000000002', ...(animal ? { brincoRgd: `BR-${params.pagina + 1}` } : { nome: `Centro ${params.pagina + 1}` }) }];
            return { data: { conteudo: dados, numeroPagina: params.pagina, tamanhoPagina: 20, totalElementos: 21, totalPaginas: 2 },
                status: 200, statusText: 'OK', headers: {}, config };
        }
        if (falhaLista) rejeitar(config, 503);
        const params = config.params as ConsultaLancamentos;
        const dados = [...gravados.values()].filter(l => (!params.tipo || params.tipo === l.tipo)
            && (!params.situacao || params.situacao === l.situacao)
            && (!params.ano || l.dataReferencia.startsWith(String(params.ano))));
        return { data: { conteudo: dados.slice(params.pagina * params.tamanho, (params.pagina + 1) * params.tamanho),
            numeroPagina: params.pagina, tamanhoPagina: params.tamanho, totalElementos: dados.length, totalPaginas: Math.ceil(dados.length / params.tamanho) },
            status: 200, statusText: 'OK', headers: {}, config };
    };
});
afterEach(() => { cleanup(); api.defaults.adapter = originalAdapter; localStorage.clear(); sessionStorage.clear(); vi.useRealTimers(); });
const modal = () => within(screen.getByRole('dialog'));
async function abrir() {
    render(<FinanceiroPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Novo lançamento' }));
    return user;
}
async function preencher(user: ReturnType<typeof userEvent.setup>, tipo: 'RECEITA' | 'DESPESA' = 'DESPESA', valor = '125,50') {
    const d = modal();
    await user.selectOptions(d.getByLabelText('Tipo'), tipo);
    await user.type(d.getByLabelText('Descrição'), 'Conta financeira');
    if (valor) await user.type(d.getByLabelText('Valor (R$)'), valor);
    await user.selectOptions(d.getByLabelText('Categoria'), tipo === 'DESPESA' ? 'ENERGIA' : 'VENDA_LEITE');
    fireEvent.change(d.getByLabelText('Data de referência'), { target: { value: '2025-01-10' } });
}

describe('cadastro financeiro pela interface e transporte Axios', () => {
    it('@spec:AC-722 abre, prende foco e cancela sem cadastrar; novo formulário começa limpo', async () => {
        const user = await abrir();
        expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBe('true');
        await user.type(modal().getByLabelText('Descrição'), 'Rascunho');
        await user.click(modal().getByRole('button', { name: 'Cancelar' }));
        expect(screen.queryByRole('dialog')).toBeNull(); expect(posts).toHaveLength(0);
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Novo lançamento' }));
        await user.click(screen.getByRole('button', { name: 'Novo lançamento' }));
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).value).toBe('');
        const salvar = modal().getByRole('button', { name: 'Salvar lançamento' });
        salvar.focus(); await user.tab();
        expect(document.activeElement).toBe(modal().getByRole('button', { name: 'Fechar cadastro' }));
        await user.keyboard('{Escape}'); expect(screen.queryByRole('dialog')).toBeNull();
    });
    it.each(['DESPESA', 'RECEITA'] as const)('@spec:AC-723 @spec:AC-724 @spec:AC-728 cadastra %s e atualiza lista somente após confirmação', async (tipo) => {
        const user = await abrir(); await preencher(user, tipo);
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await screen.findByText('Lançamento cadastrado com sucesso.');
        expect(screen.queryByRole('dialog')).toBeNull();
        await screen.findByRole('table');
        expect(screen.getByText('Conta financeira')).toBeDefined();
        expect(posts[0]).toMatchObject({ tipo, valor: 125.5, situacao: 'PENDENTE', dataEfetivacao: null, tipoDeCusto: 'GERAL', referenciaId: null, dataVencimento: null });
        expect(posts[0].chaveOperacao).toMatch(/^[a-f0-9-]{36}$/);
        expect(Object.keys(posts[0]).sort()).toEqual(['tipo', 'descricao', 'valor', 'categoria', 'dataReferencia', 'dataVencimento', 'situacao', 'dataEfetivacao', 'tipoDeCusto', 'referenciaId', 'chaveOperacao'].sort());
        expect(requisicoes.every((r) => r.url === 'v1/financeiro/lancamentos')).toBe(true);
        expect(requisicoes.find((r) => r.method === 'post')?.headers.Authorization).toBe('Bearer jwt-teste-financeiro');
    });
    it.each(['', '0', '-1', '1,001', '10000000000', '1.234,56', '1e3'])('@spec:AC-725 impede valor inválido %s antes do POST', async (valor) => {
        const user = await abrir(); await preencher(user, 'DESPESA', valor);
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        expect(modal().getByRole('alert').textContent).toContain('valor positivo'); expect(posts).toHaveLength(0);
    });
    it('@spec:AC-725 valida descrição, categoria e data obrigatórias sem envio', async () => {
        const user = await abrir();
        fireEvent.change(modal().getByLabelText('Data de referência'), { target: { value: '' } });
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        const erro = modal().getByRole('alert').textContent;
        expect(erro).toContain('descrição'); expect(erro).toContain('categoria'); expect(erro).toContain('referência');
        expect(posts).toHaveLength(0);
    });
    it('@spec:AC-726 categoria acompanha o tipo e data efetiva é removida ao voltar para pendente', async () => {
        const user = await abrir(); await preencher(user);
        await user.selectOptions(modal().getByLabelText('Situação'), 'EFETIVADO');
        fireEvent.change(modal().getByLabelText('Data de efetivação'), { target: { value: '2025-01-09' } });
        await user.selectOptions(modal().getByLabelText('Tipo'), 'RECEITA');
        expect((modal().getByLabelText('Categoria') as HTMLSelectElement).value).toBe('');
        expect(modal().queryByRole('option', { name: 'Energia' })).toBeNull();
        expect(modal().getByRole('option', { name: 'Já recebido' })).toBeDefined();
        await user.selectOptions(modal().getByLabelText('Categoria'), 'VENDA_LEITE');
        await user.selectOptions(modal().getByLabelText('Situação'), 'PENDENTE');
        expect(modal().queryByLabelText('Data de efetivação')).toBeNull();
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await screen.findByText('Lançamento cadastrado com sucesso.');
        expect(posts[0].dataEfetivacao).toBeNull(); expect(posts[0].categoria).toBe('VENDA_LEITE');
    });
    it.each(['DESPESA', 'RECEITA'] as const)('@spec:AC-725 @spec:AC-726 valida e cadastra %s já efetivado com vencimento opcional', async (tipo) => {
        const user = await abrir(); await preencher(user, tipo);
        await user.selectOptions(modal().getByLabelText('Situação'), 'EFETIVADO');
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        expect(modal().getByRole('alert').textContent).toContain('não futura'); expect(posts).toHaveLength(0);
        fireEvent.change(modal().getByLabelText('Data de efetivação'), { target: { value: `${new Date().getFullYear() + 1}-01-01` } });
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' })); expect(posts).toHaveLength(0);
        fireEvent.change(modal().getByLabelText('Data de efetivação'), { target: { value: '2025-01-09' } });
        fireEvent.change(modal().getByLabelText('Data de vencimento (opcional)'), { target: { value: '2027-01-31' } });
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await screen.findByText('Lançamento cadastrado com sucesso.');
        expect(posts[0]).toMatchObject({ situacao: 'EFETIVADO', dataEfetivacao: '2025-01-09', dataVencimento: '2027-01-31' });
    });
    it.each(['ANIMAL', 'LOTE', 'PASTO'] as const)('@spec:AC-726 seleciona %s por identificação e permite outra página', async (tipo) => {
        const user = await abrir(); await preencher(user);
        await user.selectOptions(modal().getByLabelText('Centro de custo'), tipo);
        await modal().findByRole('option', { name: tipo === 'ANIMAL' ? 'BR-1' : 'Centro 1' });
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        expect(modal().getByRole('alert').textContent).toContain('registro existente'); expect(posts).toHaveLength(0);
        await user.click(modal().getByRole('button', { name: 'Próximos centros' }));
        await modal().findByRole('option', { name: tipo === 'ANIMAL' ? 'BR-2' : 'Centro 2' });
        await user.selectOptions(modal().getByLabelText('Registro do centro de custo'), '10000000-0000-0000-0000-000000000002');
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await screen.findByText('Lançamento cadastrado com sucesso.');
        expect(posts[0]).toMatchObject({ tipoDeCusto: tipo, referenciaId: '10000000-0000-0000-0000-000000000002' });
        expect(gets.some((r) => (r.params as { pagina: number }).pagina === 1)).toBe(true);
    });
    it('@spec:AC-726 falha na consulta de centros preserva dados e permite recarregar', async () => {
        falhaCentro = true;
        const user = await abrir(); await preencher(user);
        await user.selectOptions(modal().getByLabelText('Centro de custo'), 'PASTO');
        await modal().findByText('Não foi possível carregar os centros de custo.');
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).value).toBe('Conta financeira');
        falhaCentro = false; await user.click(modal().getByRole('button', { name: 'Recarregar centros' }));
        await modal().findByRole('option', { name: 'Centro 1' }); expect(posts).toHaveLength(0);
        await user.selectOptions(modal().getByLabelText('Centro de custo'), 'GERAL');
        expect(modal().queryByLabelText('Registro do centro de custo')).toBeNull();
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' })); await screen.findByText('Lançamento cadastrado com sucesso.');
        expect(posts[0].referenciaId).toBeNull();
    });
    it.each([400])('@spec:AC-728 diferencia HTTP %i e mantém dados e chave para nova tentativa', async (status) => {
        falhaPost = status;
        const user = await abrir(); await preencher(user);
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await modal().findByText(status === 400 ? /Dados inválidos/ : /Conflito no cadastro/);
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).value).toBe('Conta financeira');
        expect(screen.queryByText('Lançamento cadastrado com sucesso.')).toBeNull();
        falhaPost = null; await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await screen.findByText('Lançamento cadastrado com sucesso.'); expect(posts[0].chaveOperacao).toBe(posts[1].chaveOperacao);
    });

    it.each(['botao', 'escape', 'icone'])('@spec:AC-727 @spec:AC-728 preserva conflito ao fechar por %s e bloqueia novo envio', async (modo) => {
        falhaPost = 409;
        const gerar = vi.spyOn(crypto, 'randomUUID');
        const user = await abrir(); await preencher(user);
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await modal().findByText(/Não foi possível confirmar a operação devido a um conflito/);
        expect(gerar).toHaveBeenCalledTimes(1);
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).matches(':disabled')).toBe(true);
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).value).toBe('Conta financeira');
        expect(modal().queryByRole('button', { name: 'Salvar lançamento' })).toBeNull();
        const form = screen.getByRole('dialog').querySelector('form');
        if (!form) throw new Error('Form ausente');
        fireEvent.submit(form);
        expect(posts).toHaveLength(1);
        if (modo === 'escape') await user.keyboard('{Escape}');
        else await user.click(modal().getByRole('button', { name: modo === 'icone' ? 'Fechar cadastro' : 'Fechar e retomar depois' }));
        await user.click(screen.getByRole('button', { name: 'Novo lançamento' }));
        expect(modal().getByRole('alert').textContent).toContain('conflito');
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).value).toBe('Conta financeira');
        expect(modal().getByRole('button', { name: 'Descartar tentativa e iniciar novo lançamento' })).toBeDefined();
        expect(gerar).toHaveBeenCalledTimes(1);
        expect(screen.queryByText('Lançamento cadastrado com sucesso.')).toBeNull();
    });
    it('@spec:AC-727 @spec:AC-728 descarte exige confirmação e só gera nova chave no envio válido', async () => {
        falhaPost = 409;
        const gerar = vi.spyOn(crypto, 'randomUUID');
        const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
        const user = await abrir(); await preencher(user);
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await modal().findByText(/Não foi possível confirmar a operação devido a um conflito/);
        const chaveOriginal = posts[0].chaveOperacao;
        await user.click(modal().getByRole('button', { name: 'Descartar tentativa e iniciar novo lançamento' }));
        expect(confirmar).toHaveBeenCalledWith(expect.stringContaining('pode gerar duplicidade'));
        expect(modal().getByRole('alert').textContent).toContain('conflito');
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).value).toBe('Conta financeira');
        expect(gerar).toHaveBeenCalledTimes(1); expect(posts).toHaveLength(1);
        confirmar.mockReturnValue(true);
        await user.click(modal().getByRole('button', { name: 'Descartar tentativa e iniciar novo lançamento' }));
        expect(screen.getByRole('dialog')).toBeDefined(); expect(modal().queryByRole('alert')).toBeNull();
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).value).toBe('');
        expect((modal().getByLabelText('Centro de custo') as HTMLSelectElement).value).toBe('GERAL');
        expect(gerar).toHaveBeenCalledTimes(1); expect(posts).toHaveLength(1);
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        expect(gerar).toHaveBeenCalledTimes(1); expect(posts).toHaveLength(1);
        falhaPost = null; await preencher(user);
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await screen.findByText('Lançamento cadastrado com sucesso.');
        expect(posts[1].chaveOperacao).not.toBe(chaveOriginal);
    });
    it.each(['rede', 'perdeu-resposta', 503] as const)('@spec:AC-727 @spec:AC-728 recupera resposta incerta %s sem alterar operação ou duplicar', async (falha) => {
        falhaPost = falha;
        const user = await abrir(); await preencher(user);
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await modal().findByText(/Não foi possível confirmar o resultado/);
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).matches(':disabled')).toBe(true);
        expect(screen.queryByText('Lançamento cadastrado com sucesso.')).toBeNull();
        await user.click(modal().getByRole('button', { name: 'Fechar e retomar depois' }));
        await user.click(screen.getByRole('button', { name: 'Novo lançamento' }));
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).value).toBe('Conta financeira');
        falhaPost = null; await user.click(modal().getByRole('button', { name: 'Tentar novamente a mesma operação' }));
        await screen.findByText('Lançamento cadastrado com sucesso.');
        expect(posts[1]).toEqual(posts[0]); expect(gravados.size).toBe(1);
    });
    it('@spec:AC-727 bloqueia envio simultâneo e fechamento enquanto aguarda confirmação', async () => {
        aguardar = new Promise<void>((resolve) => { liberar = resolve; });
        const user = await abrir(); await preencher(user);
        const form = screen.getByRole('dialog').querySelector('form'); if (!form) throw new Error('Form ausente');
        fireEvent.submit(form); fireEvent.submit(form);
        await waitFor(() => expect(posts).toHaveLength(1));
        expect(screen.queryByText('Lançamento cadastrado com sucesso.')).toBeNull();
        await user.keyboard('{Escape}'); expect(screen.getByRole('dialog')).toBeDefined();
        expect(modal().getByRole('button', { name: 'Fechar cadastro' }).hasAttribute('disabled')).toBe(true);
        await act(async () => liberar?.());
        await screen.findByText('Lançamento cadastrado com sucesso.'); expect(posts).toHaveLength(1);
    });
    it('@spec:AC-728 falha da recarga não transforma cadastro confirmado em falha de gravação', async () => {
        const user = await abrir(); await preencher(user);
        falhaLista = true;
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await screen.findByText('Lançamento cadastrado com sucesso.'); await screen.findByText(/Não foi possível carregar os lançamentos/);
        expect(screen.queryByRole('dialog')).toBeNull(); expect(posts).toHaveLength(1);
        falhaLista = false; await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
        await screen.findByText('Conta financeira'); expect(posts).toHaveLength(1);
    });
    it('@spec:AC-728 preserva filtros/página e avisa que podem ocultar o lançamento', async () => {
        for (let n = 0; n < 21; n++) {
            const dados: RegistrarLancamentoFinanceiroInput = { tipo: 'RECEITA', descricao: `Receita ${n}`, valor: 20,
                categoria: 'VENDA_LEITE', situacao: 'PENDENTE', dataReferencia: '2025-01-10', dataVencimento: null,
                dataEfetivacao: null, tipoDeCusto: 'GERAL', referenciaId: null, chaveOperacao: crypto.randomUUID() };
            gravados.set(dados.chaveOperacao, confirmado(dados));
        }
        render(<FinanceiroPage />); const user = userEvent.setup(); await screen.findByText('Receita 0');
        await user.click(screen.getByRole('button', { name: /^Filtros/ }));
        await user.selectOptions(within(screen.getByRole('tabpanel')).getByLabelText('Tipo'), 'RECEITA');
        await user.type(within(screen.getByRole('tabpanel')).getByLabelText('Ano'), '2025');
        await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }));
        await screen.findByText('Receita 0');
        await user.click(screen.getByRole('button', { name: 'Próxima' })); await screen.findByText('Receita 20');
        await user.click(screen.getByRole('button', { name: 'Novo lançamento' })); await preencher(user);
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await screen.findByText('Os filtros atuais ou a página selecionada podem ocultar o lançamento cadastrado.');
        await screen.findByText('Receita 20');
        expect(gets.at(-1)?.params).toEqual({ pagina: 1, tamanho: 20, tipo: 'RECEITA', ano: 2025, baseData: 'REFERENCIA' });
        expect(screen.queryByText('Conta financeira')).toBeNull();
    });
    it('@spec:AC-725 calendário civil rejeita data impossível e usa hoje em America/Bahia', () => {
        vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-15T01:00:00Z'));
        expect(hojeFazenda()).toBe('2026-11-14');
        expect(dataValida('2025-02-30')).toBe(false); expect(dataValida('2028-02-29')).toBe(true);
    });
    it('@spec:AC-727 duas operações confirmadas permitem conteúdo igual com chaves distintas', async () => {
        const user = await abrir(); await preencher(user);
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await screen.findByText('Lançamento cadastrado com sucesso.');
        await user.click(screen.getByRole('button', { name: 'Novo lançamento' }));
        expect(screen.queryByText('Lançamento cadastrado com sucesso.')).toBeNull();
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).value).toBe('');
        await preencher(user); await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await screen.findByText('Lançamento cadastrado com sucesso.');
        expect(posts[0].chaveOperacao).not.toBe(posts[1].chaveOperacao);
        expect(gravados.size).toBe(2);
    });
    it('@spec:AC-726 mudar o tipo do centro invalida a seleção anterior', async () => {
        const user = await abrir(); await preencher(user);
        await user.selectOptions(modal().getByLabelText('Centro de custo'), 'ANIMAL');
        await modal().findByRole('option', { name: 'BR-1' });
        await user.selectOptions(modal().getByLabelText('Registro do centro de custo'), uuid);
        await user.selectOptions(modal().getByLabelText('Centro de custo'), 'LOTE');
        await modal().findByRole('option', { name: 'Centro 1' });
        expect((modal().getByLabelText('Registro do centro de custo') as HTMLSelectElement).value).toBe('');
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        expect(modal().getByRole('alert').textContent).toContain('registro existente'); expect(posts).toHaveLength(0);
    });
    it.each(['0.01', '9999999999,99'])('@spec:AC-725 aceita limite monetário válido %s', async (valor) => {
        const user = await abrir(); await preencher(user, 'DESPESA', valor);
        await user.click(modal().getByRole('button', { name: 'Salvar lançamento' }));
        await screen.findByText('Lançamento cadastrado com sucesso.');
        expect(posts[0].valor).toBe(Number(valor.replace(',', '.')));
    });
});
