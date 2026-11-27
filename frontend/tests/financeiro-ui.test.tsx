import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { api } from '../src/shared/api/client';
import { FinanceiroPage } from '../src/features/financeiro/pages/FinanceiroPage';
import { financeiroService } from '../src/features/financeiro/api/financeiroService';
import type { LancamentoFinanceiro, ConsultaLancamentos, PaginaLancamentos } from '../src/features/financeiro/types';
import { AppRoutes } from '../src/routes';
import { AuthProvider } from '../src/features/auth/hooks/useAuth';

function lancamento(n: number, tipo: LancamentoFinanceiro['tipo'], situacao: LancamentoFinanceiro['situacao']): LancamentoFinanceiro {
    return {
        id: `id-${n}`, descricao: `Lançamento ${n}`, tipo, situacao, valor: 1234.56,
        categoria: tipo === 'DESPESA' ? 'ENERGIA' : 'VENDA_LEITE', dataReferencia: '2026-01-01',
        dataVencimento: null, dataEfetivacao: situacao === 'EFETIVADO' ? '2026-01-02' : null,
        tipoDeCusto: 'GERAL', referenciaId: null, versao: 1, chaveOperacao: null, excluidoEm: null,
        criadoEm: null, criadoPor: null, atualizadoEm: null, atualizadoPor: null, origemTipo: null, origemId: null,
    };
}
const iniciais = [lancamento(1, 'DESPESA', 'PENDENTE'), lancamento(2, 'DESPESA', 'EFETIVADO'),
    lancamento(3, 'RECEITA', 'PENDENTE'), lancamento(4, 'RECEITA', 'EFETIVADO')];
const originalAdapter = api.defaults.adapter;
let registros: LancamentoFinanceiro[];
let consultas: ConsultaLancamentos[];
function pagina(conteudo: LancamentoFinanceiro[], numeroPagina = 0, totalElementos = conteudo.length): PaginaLancamentos {
    return { conteudo, numeroPagina, tamanhoPagina: 20, totalElementos, totalPaginas: Math.ceil(totalElementos / 20) };
}
beforeEach(() => {
    registros = [...iniciais]; consultas = []; localStorage.clear(); sessionStorage.clear();
    api.defaults.adapter = async (config) => {
        const params = config.params as ConsultaLancamentos;
        consultas.push(params);
        const filtrados = registros.filter((l) => (!params.tipo || l.tipo === params.tipo) && (!params.situacao || l.situacao === params.situacao));
        return { data: pagina(filtrados.slice(params.pagina * params.tamanho, (params.pagina + 1) * params.tamanho), params.pagina, filtrados.length),
            status: 200, statusText: 'OK', headers: {}, config };
    };
});
afterEach(() => { cleanup(); api.defaults.adapter = originalAdapter; localStorage.clear(); sessionStorage.clear(); });
function linha(descricao: string) {
    const tr = screen.getByText(descricao).closest('tr');
    if (!tr) throw new Error('Linha ausente');
    return within(tr);
}

describe('Financeiro renderizado', () => {
    it('@spec:AC-717 mostra informações corretas e situações Pago/Recebido/Pendente', async () => {
        render(<FinanceiroPage />);
        await screen.findByText('Lançamento 1');
        for (const [i, situacao, tipo, categoria] of [[1, 'Pendente', 'Despesa', 'Energia'], [2, 'Pago', 'Despesa', 'Energia'],
            [3, 'Pendente', 'Receita', 'Venda de leite'], [4, 'Recebido', 'Receita', 'Venda de leite']] as const) {
            const row = linha(`Lançamento ${i}`);
            expect(row.getByText(situacao)).toBeDefined(); expect(row.getByText(tipo)).toBeDefined();
            expect(row.getByText(categoria)).toBeDefined();
            expect(row.getByText('01/01/2026').getAttribute('dateTime')).toBe('2026-01-01');
            expect(row.getByText(/R\$\s*1\.234,56/)).toBeDefined();
        }
        expect(screen.getByRole('button', { name: 'Anterior' }).hasAttribute('disabled')).toBe(true);
        expect(screen.getByRole('button', { name: 'Próxima' }).hasAttribute('disabled')).toBe(true);
        expect(screen.queryByRole('button', { name: /Cadastrar|Pagar|Receber|Corrigir/ })).toBeNull();
        expect(screen.getAllByRole('button', { name: 'Editar' })).toHaveLength(4);
        expect(screen.getAllByRole('button', { name: 'Excluir' })).toHaveLength(4);
        expect(screen.getAllByRole('button', { name: 'Histórico' })).toHaveLength(4);
    });
    it('@spec:AC-718 troca páginas sem acumular linhas e filtros combinados reiniciam a página', async () => {
        registros = Array.from({ length: 21 }, (_, n) => lancamento(n + 1, n % 2 ? 'RECEITA' : 'DESPESA', 'PENDENTE'));
        const user = userEvent.setup(); render(<FinanceiroPage />);
        await screen.findByText('Página 1 de 2 · 21 lançamentos');
        expect(screen.getAllByRole('row')).toHaveLength(21);
        await user.click(screen.getByRole('button', { name: 'Próxima' }));
        await screen.findByText('Lançamento 21');
        expect(screen.queryByText('Lançamento 1')).toBeNull(); expect(screen.getAllByRole('row')).toHaveLength(2);
        expect(consultas.at(-1)?.pagina).toBe(1);
        expect(screen.getByRole('button', { name: 'Próxima' }).hasAttribute('disabled')).toBe(true);
        await user.click(screen.getByRole('button', { name: 'Anterior' })); await screen.findByText('Lançamento 1');
        await user.click(screen.getByRole('button', { name: 'Próxima' })); await screen.findByText('Lançamento 21');
        await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo' }), 'RECEITA');
        await screen.findByText('Lançamento 2');
        expect(consultas.at(-1)).toMatchObject({ pagina: 0, tamanho: 20, tipo: 'RECEITA' });
        expect(screen.queryByText('Lançamento 21')).toBeNull();
        await user.selectOptions(screen.getByRole('combobox', { name: 'Situação' }), 'EFETIVADO');
        await screen.findByText('Nenhum lançamento encontrado para os filtros selecionados.');
        expect(consultas.at(-1)).toMatchObject({ pagina: 0, tipo: 'RECEITA', situacao: 'EFETIVADO' });
        await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo' }), '');
        await user.selectOptions(screen.getByRole('combobox', { name: 'Situação' }), '');
        await screen.findByText('Lançamento 1');
        expect(consultas.at(-1)?.tipo).toBeUndefined(); expect(consultas.at(-1)?.situacao).toBeUndefined();
    });
    it('@spec:AC-720 apresenta carregamento e depois vazio sem dados simulados', async () => {
        let resolver!: (dados: PaginaLancamentos) => void;
        vi.spyOn(financeiroService, 'listar').mockReturnValue(new Promise((resolve) => { resolver = resolve; }));
        render(<FinanceiroPage />);
        expect(screen.getByRole('status').textContent).toBe('Carregando lançamentos...');
        expect(screen.queryByText(/Nenhum lançamento/)).toBeNull(); expect(screen.queryByRole('table')).toBeNull();
        await act(async () => resolver(pagina([])));
        expect(screen.getByText('Nenhum lançamento financeiro cadastrado.')).toBeDefined();
        expect(screen.queryByText('Carregando lançamentos...')).toBeNull();
    });
    it('@spec:AC-720 falha é informada sem detalhes internos e permite tentar novamente', async () => {
        const user = userEvent.setup();
        const listar = vi.spyOn(financeiroService, 'listar').mockRejectedValueOnce(new Error('SQL segredo'))
            .mockResolvedValueOnce(pagina(iniciais));
        render(<FinanceiroPage />);
        expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar');
        expect(screen.queryByText(/SQL segredo|Nenhum lançamento/)).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Tentar novamente' })); await screen.findByText('Lançamento 1');
        expect(screen.queryByRole('alert')).toBeNull(); expect(listar).toHaveBeenCalledTimes(2);
    });
    it('@spec:AC-718 @spec:AC-720 resposta atrasada não substitui os dados do filtro atual', async () => {
        const user = userEvent.setup(); let resolver!: (dados: PaginaLancamentos) => void;
        const listar = vi.spyOn(financeiroService, 'listar').mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }))
            .mockResolvedValueOnce(pagina([iniciais[3]]));
        const { unmount } = render(<FinanceiroPage />); const signal = listar.mock.calls[0][1];
        await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo' }), 'RECEITA');
        await screen.findByText('Lançamento 4'); expect(signal?.aborted).toBe(true);
        await act(async () => resolver(pagina([iniciais[0]])));
        expect(screen.queryByText('Lançamento 1')).toBeNull(); expect(screen.getByText('Lançamento 4')).toBeDefined();
        const atual = listar.mock.calls[1][1]; unmount(); expect(atual?.aborted).toBe(true);
    });
    it('@spec:AC-718 ajusta página quando o total diminui entre consultas', async () => {
        registros = Array.from({ length: 21 }, (_, n) => lancamento(n + 1, 'DESPESA', 'PENDENTE'));
        const user = userEvent.setup(); render(<FinanceiroPage />); await screen.findByText('Lançamento 1');
        await user.click(screen.getByRole('button', { name: 'Próxima' })); await screen.findByText('Lançamento 21');
        registros = []; await user.click(screen.getByRole('button', { name: 'Atualizar' }));
        await screen.findByText('Nenhum lançamento financeiro cadastrado.'); expect(consultas.at(-1)?.pagina).toBe(0);
    });
    it('@spec:AC-720 falha na atualização esconde dados anteriores e recupera os mesmos filtros', async () => {
        const user = userEvent.setup();
        render(<FinanceiroPage />);
        await screen.findByText('Lançamento 1');
        await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo' }), 'RECEITA');
        await screen.findByText('Lançamento 3');
        const listar = vi.spyOn(financeiroService, 'listar').mockRejectedValueOnce(new Error('rede'));
        await user.click(screen.getByRole('button', { name: 'Atualizar' }));
        await screen.findByRole('alert');
        expect(screen.queryByText('Lançamento 3')).toBeNull();
        expect(screen.queryByRole('table')).toBeNull();
        listar.mockRestore();
        await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
        await screen.findByText('Lançamento 3');
        expect(consultas.at(-1)).toMatchObject({ tipo: 'RECEITA', pagina: 0 });
        expect(screen.queryByRole('alert')).toBeNull();
    });
    it('@spec:AC-716 rota autenticada mostra menu Financeiro e consulta lançamentos', async () => {
        const token = `e30.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.assinatura`;
        localStorage.setItem('@jcb:user', JSON.stringify({ token, login: 'dono', nome: 'DONO' }));
        render(<MemoryRouter initialEntries={['/financeiro']}><AuthProvider><AppRoutes /></AuthProvider></MemoryRouter>);
        await screen.findByRole('heading', { name: 'Financeiro' });
        expect(within(screen.getByRole('navigation', { name: 'Menu principal' })).getByRole('link', { name: 'Financeiro' }).getAttribute('href')).toBe('/financeiro');
        await screen.findByText('Lançamento 1'); expect(consultas).toHaveLength(1);
    });
    it('@spec:AC-737 @spec:AC-744 @spec:AC-721 acesso anônimo redireciona para login sem consultar API', async () => {
        render(<MemoryRouter initialEntries={['/financeiro']}><AuthProvider><AppRoutes /></AuthProvider></MemoryRouter>);
        await screen.findByRole('button', { name: 'Acessar Fazenda' });
        expect(screen.queryByRole('heading', { name: 'Financeiro' })).toBeNull(); expect(consultas).toHaveLength(0);
    });
    it('@spec:AC-716 menu abre Financeiro pela navegação protegida existente', async () => {
        const user = userEvent.setup();
        const token = `e30.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.assinatura`;
        localStorage.setItem('@jcb:user', JSON.stringify({ token, login: 'dono', nome: 'DONO' }));
        render(<MemoryRouter initialEntries={['/pesagens']}><AuthProvider><AppRoutes /></AuthProvider></MemoryRouter>);
        await user.click(screen.getByRole('link', { name: 'Financeiro' }));
        await screen.findByRole('heading', { name: 'Financeiro' });
        await screen.findByText('Lançamento 1');
        expect(consultas).toHaveLength(1);
    });
    it('@spec:AC-721 sessão expirada não abre Financeiro nem consulta lançamentos', async () => {
        const token = `e30.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 60 }))}.assinatura`;
        localStorage.setItem('@jcb:user', JSON.stringify({ token, login: 'dono', nome: 'DONO' }));
        render(<MemoryRouter initialEntries={['/financeiro']}><AuthProvider><AppRoutes /></AuthProvider></MemoryRouter>);
        await screen.findByRole('button', { name: 'Acessar Fazenda' });
        expect(consultas).toHaveLength(0);
        expect(localStorage.getItem('@jcb:user')).toBeNull();
    });
});
