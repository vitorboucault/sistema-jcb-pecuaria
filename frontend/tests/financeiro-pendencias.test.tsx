import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { api } from '../src/shared/api/client';
import { FinanceiroPage } from '../src/features/financeiro/pages/FinanceiroPage';
import { financeiroService } from '../src/features/financeiro/api/financeiroService';
import type { ConsultaPendencias, LancamentoFinanceiro, PaginaLancamentos } from '../src/features/financeiro/types';

const original = api.defaults.adapter;
const url = 'v1/financeiro/pendencias';
const referenciaId = 'abcdef01-0000-0000-0000-000000000001';
const base: LancamentoFinanceiro = {
    id: '10000000-0000-0000-0000-000000000001', descricao: 'Conta antiga', categoria: 'ENERGIA', tipo: 'DESPESA',
    situacao: 'PENDENTE', valor: 100, dataReferencia: '2023-10-01', dataVencimento: null, dataEfetivacao: null,
    tipoDeCusto: 'GERAL', referenciaId: null, versao: 2, chaveOperacao: null, excluidoEm: null,
    criadoEm: null, criadoPor: null, atualizadoEm: null, atualizadoPor: null, origemTipo: null, origemId: null,
};
let requisicoes: InternalAxiosRequestConfig[];
let montarPagina: (consulta: ConsultaPendencias) => PaginaLancamentos;
function pagina(conteudo: LancamentoFinanceiro[], numeroPagina = 0, totalElementos = conteudo.length): PaginaLancamentos {
    return { conteudo, numeroPagina, totalElementos, tamanhoPagina: 20, totalPaginas: Math.ceil(totalElementos / 20) };
}
beforeEach(() => {
    requisicoes = [];
    montarPagina = () => pagina([base]);
    localStorage.setItem('@jcb:user', JSON.stringify({ token: 'jwt-pendencias' }));
    api.defaults.adapter = async config => {
        requisicoes.push(config);
        const data = config.url === url ? montarPagina(config.params as ConsultaPendencias) : pagina([]);
        return { data, status: 200, statusText: 'OK', headers: {}, config };
    };
});
afterEach(() => { cleanup(); api.defaults.adapter = original; localStorage.clear(); sessionStorage.clear(); });
const aba = (nome: string) => screen.getByRole('tab', { name: nome });
const painel = () => within(screen.getByRole('tabpanel'));
const botaoFiltros = () => painel().getByRole('button', { name: /^Filtros/ });
const consultas = () => requisicoes.filter(r => r.url === url).map(r => r.params as ConsultaPendencias);
const select = (nome: string) => painel().getByRole<HTMLSelectElement>('combobox', { name: nome });
const ano = () => painel().getByRole<HTMLInputElement>('textbox', { name: 'Ano' });
const abrirFiltros = (user: ReturnType<typeof userEvent.setup>) => user.click(botaoFiltros());
const aplicar = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(painel().getByRole('button', { name: 'Aplicar filtros' }));

it('@spec:AC-709 abas consultam todas as pendências por tipo e oferecem navegação de teclado', async () => {
    const user = userEvent.setup();
    render(<FinanceiroPage />);
    await screen.findByText('Nenhum lançamento financeiro cadastrado.');
    expect(botaoFiltros().getAttribute('aria-expanded')).toBe('false');
    expect(painel().queryByRole('form', { name: 'Filtros financeiros' })).toBeNull();
    aba('Lançamentos').focus();
    await user.keyboard('{ArrowRight}');
    await screen.findByText('Conta antiga');
    expect(aba('Contas a pagar').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(aba('Contas a pagar'));
    expect(consultas()).toEqual([{ pagina: 0, tamanho: 20, tipo: 'DESPESA' }]);
    expect(requisicoes.at(-1)?.headers.Authorization).toBe('Bearer jwt-pendencias');
    expect(painel().getByText('01/10/2023')).toBeDefined();

    await user.keyboard('{End}');
    expect(aba('Contas a receber').getAttribute('aria-selected')).toBe('true');
    await screen.findByText('Conta antiga');
    expect(consultas().at(-1)).toEqual({ pagina: 0, tamanho: 20, tipo: 'RECEITA' });
    await user.keyboard('{Home}');
    await screen.findByText('Nenhum lançamento financeiro cadastrado.');
    expect(document.activeElement).toBe(aba('Lançamentos'));
    expect(consultas()).toHaveLength(2);
});

it('@spec:AC-709 @spec:AC-710 recolhe filtros e conserva rascunho, consulta e página por aba', async () => {
    const user = userEvent.setup();
    montarPagina = ({ pagina: numeroPagina }) => pagina([base], numeroPagina, 21);
    render(<FinanceiroPage />);
    await user.click(aba('Contas a pagar'));
    await screen.findByText('Conta antiga');
    await abrirFiltros(user);
    expect(select('Mês').disabled).toBe(true);
    expect(painel().queryByRole('combobox', { name: /^(Tipo|Situação|Base temporal)$/ })).toBeNull();
    expect(within(select('Categoria')).queryByRole('option', { name: 'Venda de leite' })).toBeNull();
    await user.type(ano(), '2027');
    await user.selectOptions(select('Mês'), '1');
    await user.selectOptions(select('Vencimento'), 'false');
    await user.selectOptions(select('Categoria'), 'ENERGIA');
    await user.selectOptions(select('Centro de custo'), 'LOTE');
    await user.click(painel().getByRole('checkbox', { name: 'Informar UUID histórico' }));
    await user.click(painel().getByRole('textbox', { name: 'UUID da referência histórica' }));
    await user.paste(referenciaId);
    await abrirFiltros(user);
    expect(botaoFiltros().getAttribute('aria-expanded')).toBe('false');
    expect(painel().getByText('Alterações por aplicar.')).toBeDefined();
    expect(consultas()).toHaveLength(1);
    const antes = requisicoes.length;
    await abrirFiltros(user);
    expect(requisicoes).toHaveLength(antes);
    expect(ano().value).toBe('2027');
    expect(select('Vencimento').value).toBe('false');
    await aplicar(user);
    expect(botaoFiltros().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(botaoFiltros());
    expect(botaoFiltros().querySelector('[aria-label="6 filtros ativos"]')).not.toBeNull();
    const filtros = { tipo: 'DESPESA', pagina: 0, tamanho: 20, ano: 2027, mes: 1,
        vencidas: false, categoria: 'ENERGIA', tipoDeCusto: 'LOTE', referenciaId };
    expect(consultas().at(-1)).toEqual(filtros);
    expect(api.getUri(requisicoes.at(-1))).toContain('vencidas=false');
    await user.click(await screen.findByRole('button', { name: 'Próxima' }));
    await screen.findByText('Página 2 de 2 · 21 contas');

    await abrirFiltros(user);
    await user.selectOptions(select('Vencimento'), 'true');
    await abrirFiltros(user);
    await user.click(aba('Contas a receber'));
    await screen.findByText('Conta antiga');
    expect(consultas().at(-1)).toEqual({ tipo: 'RECEITA', pagina: 0, tamanho: 20 });
    await abrirFiltros(user);
    expect(within(select('Categoria')).queryByRole('option', { name: 'Energia' })).toBeNull();
    await user.selectOptions(select('Vencimento'), 'true');
    await aplicar(user);
    expect(consultas().at(-1)).toEqual({ tipo: 'RECEITA', pagina: 0, tamanho: 20, vencidas: true });

    await user.click(aba('Contas a pagar'));
    await screen.findByText('Página 2 de 2 · 21 contas');
    expect(consultas().at(-1)).toEqual({ ...filtros, pagina: 1 });
    expect(painel().getByText('Alterações por aplicar.')).toBeDefined();
    await abrirFiltros(user);
    expect(select('Vencimento').value).toBe('true');
    await user.click(painel().getByRole('button', { name: 'Limpar filtros' }));
    expect(consultas().at(-1)).toEqual({ tipo: 'DESPESA', pagina: 0, tamanho: 20 });
    expect(botaoFiltros().querySelector('[aria-label="0 filtros ativos"]')).not.toBeNull();
    expect(painel().queryByText('Alterações por aplicar.')).toBeNull();
});

it('@spec:AC-709 classifica as quatro datas pelo dia civil de Bahia na ordem recebida', async () => {
    const user = userEvent.setup();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-31T02:00:00Z'));
    montarPagina = () => pagina([
        { ...base, id: 'a', descricao: 'Amanhã', dataVencimento: '2027-01-31' },
        { ...base, id: 'b', descricao: 'Ontem', dataVencimento: '2027-01-29' },
        { ...base, id: 'c', descricao: 'Hoje', dataVencimento: '2027-01-30' },
        { ...base, id: 'd', descricao: 'Sem data' },
    ]);
    try {
        render(<FinanceiroPage />);
        await user.click(aba('Contas a pagar'));
        await screen.findByText('Sem data');
        const linhas = painel().getAllByRole('row').slice(1).map(linha => within(linha));
        for (const [i, descricao, classificacao] of [
            [0, 'Amanhã', 'A vencer'], [1, 'Ontem', 'Vencida'], [2, 'Hoje', 'Vence hoje'], [3, 'Sem data', 'Sem vencimento'],
        ] as const) {
            expect(linhas[i].getByText(descricao)).toBeDefined();
            expect(linhas[i].getByText(classificacao)).toBeDefined();
        }
    } finally {
        vi.useRealTimers();
    }
});

it('@spec:AC-709 cancela requisição de aba obsoleta e permite recuperar erro da aba atual', async () => {
    let resolver!: (dados: PaginaLancamentos) => void;
    const listar = vi.spyOn(financeiroService, 'listarPendencias')
        .mockReturnValueOnce(new Promise(resolve => { resolver = resolve; }))
        .mockRejectedValueOnce(new Error('rede'))
        .mockResolvedValueOnce(pagina([]));
    const user = userEvent.setup();
    render(<FinanceiroPage />);
    await user.click(aba('Contas a pagar'));
    expect(painel().getByText('Carregando contas...')).toBeDefined();
    await user.click(aba('Contas a receber'));
    await painel().findByRole('alert');
    expect(listar.mock.calls[0][1]?.aborted).toBe(true);
    await act(async () => resolver(pagina([base])));
    expect(painel().queryByText('Conta antiga')).toBeNull();
    await user.click(painel().getByRole('button', { name: 'Tentar novamente' }));
    await painel().findByText('Nenhuma conta pendente.');
    expect(listar.mock.calls[2][0]).toEqual({ tipo: 'RECEITA', pagina: 0, tamanho: 20 });
});

it.each([['Contas a pagar', 'DESPESA', 'pagamento'], ['Contas a receber', 'RECEITA', 'recebimento']] as const)(
    '@spec:AC-703 preserva a recuperação em %s e recarrega a consulta ativa após confirmar', async (nomeAba, tipo, acao) => {
        const conta: LancamentoFinanceiro = { ...base, tipo, categoria: tipo === 'RECEITA' ? 'VENDA_LEITE' : 'ENERGIA' };
        let envios = 0;
        const enviosJson: string[] = [];
        api.defaults.adapter = async config => {
            requisicoes.push(config);
            if (config.method === 'post') {
                enviosJson.push(String(config.data));
                if (++envios === 1) throw new AxiosError('rede');
                return { data: { ...conta, situacao: 'EFETIVADO', versao: 3 }, status: 200, statusText: 'OK', headers: {}, config };
            }
            if (config.url?.endsWith('/' + conta.id)) return { data: conta, status: 200, statusText: 'OK', headers: {}, config };
            const dados = config.url === url && envios < 2 ? [conta] : [];
            return { data: pagina(dados), status: 200, statusText: 'OK', headers: {}, config };
        };
        const user = userEvent.setup();
        render(<FinanceiroPage />);
        await user.click(aba(nomeAba));
        await screen.findByText('Conta antiga');
        await abrirFiltros(user);
        await user.selectOptions(select('Vencimento'), 'false');
        await aplicar(user);
        await user.click(await painel().findByRole('button', { name: 'Registrar ' + acao }));
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar' }));
        const dialogo = within(screen.getByRole('dialog'));
        await dialogo.findByText(/Resultado não confirmado/);
        await user.keyboard('{Escape}');
        await user.click(aba('Lançamentos'));
        await user.click(aba(nomeAba));
        expect(envios).toBe(1);
        await user.click(await screen.findByRole('button', { name: /Retomar confirmação/ }));
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reenviar mesma confirmação' }));
        await screen.findByText(tipo === 'DESPESA' ? 'Pagamento confirmado.' : 'Recebimento confirmado.');
        await painel().findByText('Nenhuma conta encontrada para os filtros selecionados.');
        expect(enviosJson).toHaveLength(2);
        expect(enviosJson[1]).toEqual(enviosJson[0]);
        expect(consultas().at(-1)).toEqual({ tipo, pagina: 0, tamanho: 20, vencidas: false });
    },
);
