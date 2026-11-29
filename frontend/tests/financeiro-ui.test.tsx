import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { api } from '../src/shared/api/client';
import { FinanceiroPage } from '../src/features/financeiro/pages/FinanceiroPage';
import { financeiroService } from '../src/features/financeiro/api/financeiroService';
import type { LancamentoFinanceiro, ConsultaLancamentos, PaginaLancamentos, PaginaCentrosFinanceiros } from '../src/features/financeiro/types';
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
        const filtrados = registros.filter(l => {
            const data = params.baseData === 'EFETIVACAO' ? l.dataEfetivacao : l.dataReferencia;
            return (!params.tipo || l.tipo === params.tipo)
                && (!params.situacao || l.situacao === params.situacao)
                && (!params.categoria || l.categoria === params.categoria)
                && (!params.tipoDeCusto || l.tipoDeCusto === params.tipoDeCusto)
                && (!params.referenciaId || l.referenciaId === params.referenciaId)
                && (!params.ano || Number(data?.slice(0, 4)) === params.ano)
                && (!params.mes || Number(data?.slice(5, 7)) === params.mes);
        });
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

const aplicar = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Aplicar filtros' }));
const painel = () => within(screen.getByRole('tabpanel'));
const anoNaAba = () => painel().getByRole<HTMLInputElement>('textbox', { name: 'Ano' });
const select = (nome: string) => painel().getByRole<HTMLSelectElement>('combobox', { name: nome });
const abrirFiltros = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(painel().getByRole('button', { name: /^Filtros/ }));
const idCentro = 'abcdef01-0000-0000-0000-000000000001';
function paginaCentro(numeroPagina: number, rotulo: string, id = idCentro): PaginaCentrosFinanceiros {
    return { conteudo: [{ id, rotulo }], numeroPagina, totalElementos: 21, totalPaginas: 2, tamanhoPagina: 20 };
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
        await abrirFiltros(user);
        await user.selectOptions(select('Tipo'), 'RECEITA');
        await aplicar(user);
        await screen.findByText('Lançamento 2');
        expect(consultas.at(-1)).toMatchObject({ pagina: 0, tamanho: 20, tipo: 'RECEITA' });
        expect(screen.queryByText('Lançamento 21')).toBeNull();
        await abrirFiltros(user);
        await user.selectOptions(select('Situação'), 'EFETIVADO');
        await aplicar(user);
        await screen.findByText('Nenhum lançamento encontrado para os filtros selecionados.');
        expect(consultas.at(-1)).toMatchObject({ pagina: 0, tipo: 'RECEITA', situacao: 'EFETIVADO' });
        await abrirFiltros(user);
        await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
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
    it('@spec:AC-710 @spec:AC-718 @spec:AC-720 resposta atrasada não substitui os dados do filtro atual', async () => {
        const user = userEvent.setup(); let resolver!: (dados: PaginaLancamentos) => void;
        const listar = vi.spyOn(financeiroService, 'listar').mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }))
            .mockResolvedValueOnce(pagina([iniciais[3]]));
        const { unmount } = render(<FinanceiroPage />); const signal = listar.mock.calls[0][1];
        await abrirFiltros(user);
        await user.type(anoNaAba(), '2026');
        expect(signal?.aborted).toBe(false);
        await aplicar(user);
        await screen.findByText('Lançamento 4'); expect(signal?.aborted).toBe(true);
        await act(async () => resolver(pagina([iniciais[0]])));
        expect(screen.queryByText('Lançamento 1')).toBeNull(); expect(screen.getByText('Lançamento 4')).toBeDefined();
        const atual = listar.mock.calls[1][1]; unmount(); expect(atual?.aborted).toBe(true);
    });
    it('@spec:AC-718 ajusta página quando o total diminui entre consultas', async () => {
        registros = Array.from({ length: 21 }, (_, n) => lancamento(n + 1, 'DESPESA', 'PENDENTE'));
        const user = userEvent.setup(); render(<FinanceiroPage />); await screen.findByText('Lançamento 1');
        await abrirFiltros(user);
        await user.type(anoNaAba(), '2026');
        await aplicar(user);
        await user.click(await screen.findByRole('button', { name: 'Próxima' })); await screen.findByText('Lançamento 21');
        registros = []; await user.click(screen.getByRole('button', { name: 'Atualizar' }));
        await screen.findByText('Nenhum lançamento encontrado para os filtros selecionados.');
        expect(consultas.slice(-2)).toEqual([1, 0].map(pagina => ({ pagina, tamanho: 20, ano: 2026, baseData: 'REFERENCIA' })));
    });
    it('@spec:AC-720 falha na atualização esconde dados anteriores e recupera os mesmos filtros', async () => {
        const user = userEvent.setup();
        render(<FinanceiroPage />);
        await screen.findByText('Lançamento 1');
        await abrirFiltros(user);
        await user.selectOptions(select('Tipo'), 'RECEITA');
        await user.type(anoNaAba(), '2026');
        await aplicar(user);
        await screen.findByText('Lançamento 3');
        await abrirFiltros(user);
        await user.clear(anoNaAba());
        const listar = vi.spyOn(financeiroService, 'listar').mockRejectedValueOnce(new Error('rede'));
        await user.click(screen.getByRole('button', { name: 'Atualizar' }));
        await screen.findByRole('alert');
        expect(screen.queryByText('Lançamento 3')).toBeNull();
        expect(screen.queryByRole('table')).toBeNull();
        listar.mockRestore();
        await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
        await screen.findByText('Lançamento 3');
        expect(consultas.at(-1)).toMatchObject({ tipo: 'RECEITA', ano: 2026, baseData: 'REFERENCIA', pagina: 0 });
        expect(screen.queryByRole('alert')).toBeNull();
    });
    it('@spec:AC-710 aplica período anual e mensal sem enviar alterações em edição', async () => {
        const user = userEvent.setup();
        registros[3] = { ...registros[3], dataReferencia: '2025-12-31' };
        render(<FinanceiroPage />);
        await screen.findByText('Lançamento 4');
        expect(consultas).toEqual([{ pagina: 0, tamanho: 20 }]);
        await abrirFiltros(user);
        expect(select('Mês').disabled).toBe(true);
        expect(select('Base temporal').disabled).toBe(true);

        await user.type(anoNaAba(), '2026');
        expect(screen.getByText('Alterações por aplicar.')).toBeDefined();
        expect(consultas).toHaveLength(1);
        await aplicar(user);
        await screen.findByText('Lançamento 1');
        expect(screen.queryByText('Lançamento 4')).toBeNull();
        expect(consultas.at(-1)).toEqual({ pagina: 0, tamanho: 20, ano: 2026, baseData: 'REFERENCIA' });

        await abrirFiltros(user);
        await user.selectOptions(select('Mês'), '1');
        await user.selectOptions(select('Base temporal'), 'EFETIVACAO');
        expect(screen.queryByRole('columnheader', { name: 'Efetivação' })).toBeNull();
        await aplicar(user);
        await screen.findByText('Lançamento 4');
        expect(screen.getByRole('columnheader', { name: 'Referência' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Efetivação' })).toBeDefined();
        expect(linha('Lançamento 4').getByText('31/12/2025').getAttribute('dateTime')).toBe('2025-12-31');
        expect(linha('Lançamento 4').getByText('02/01/2026').getAttribute('dateTime')).toBe('2026-01-02');
        expect(consultas.at(-1)).toEqual({ pagina: 0, tamanho: 20, ano: 2026, mes: 1, baseData: 'EFETIVACAO' });

        await abrirFiltros(user);
        await user.clear(anoNaAba());
        expect(select('Mês').value).toBe('');
        expect(select('Base temporal').value).toBe('REFERENCIA');
        await aplicar(user);
        await screen.findByText('Lançamento 1');
        expect(consultas.at(-1)).toEqual({ pagina: 0, tamanho: 20 });
    });
    it('@spec:AC-710 preserva categoria compatível e limpa categoria incompatível', async () => {
        const user = userEvent.setup(); render(<FinanceiroPage />);
        await screen.findByText('Lançamento 1');
        await abrirFiltros(user);
        expect(within(select('Categoria')).getByRole('option', { name: 'Energia' })).toBeDefined();
        expect(within(select('Categoria')).getByRole('option', { name: 'Venda de leite' })).toBeDefined();
        await user.selectOptions(select('Categoria'), 'VENDA_LEITE');
        await aplicar(user);
        await screen.findByText('Lançamento 3');
        expect(consultas.at(-1)).toEqual({ pagina: 0, tamanho: 20, categoria: 'VENDA_LEITE' });
        await abrirFiltros(user);
        await user.selectOptions(select('Tipo'), 'RECEITA');
        expect(select('Categoria').value).toBe('VENDA_LEITE');
        expect(within(select('Categoria')).queryByRole('option', { name: 'Energia' })).toBeNull();
        await user.selectOptions(select('Tipo'), 'DESPESA');
        expect(select('Categoria').value).toBe('');
        expect(consultas).toHaveLength(2);
        await aplicar(user);
        await screen.findByText('Lançamento 1');
        expect(consultas.at(-1)).toEqual({ pagina: 0, tamanho: 20, tipo: 'DESPESA' });
    });
    it('@spec:AC-710 combina todos os filtros e conserva a referência entre páginas de centros', async () => {
        const centros = vi.spyOn(financeiroService, 'listarCentros')
            .mockResolvedValueOnce(paginaCentro(0, 'Lote Recria'))
            .mockResolvedValueOnce(paginaCentro(1, 'Lote Engorda', 'abcdef02-0000-0000-0000-000000000002'));
        registros[0] = { ...registros[0], tipoDeCusto: 'LOTE', referenciaId: idCentro };
        const user = userEvent.setup(); render(<FinanceiroPage />);
        await screen.findByText('Lançamento 1');
        await abrirFiltros(user);
        await user.type(anoNaAba(), '2026');
        await user.selectOptions(select('Mês'), '1');
        await user.selectOptions(select('Tipo'), 'DESPESA');
        await user.selectOptions(select('Situação'), 'PENDENTE');
        await user.selectOptions(select('Categoria'), 'ENERGIA');
        await user.selectOptions(select('Centro de custo'), 'LOTE');
        await screen.findByRole('option', { name: 'Lote Recria' });
        const referencia = select('Registro do centro de custo');
        expect(referencia.required).toBe(false);
        expect(within(referencia).getByRole('option', { name: 'Todos os registros' })).toBeDefined();
        await user.selectOptions(referencia, idCentro);
        await user.click(screen.getByRole('button', { name: 'Próximos centros' }));
        await screen.findByRole('option', { name: 'Lote Engorda' });
        expect(referencia.value).toBe(idCentro);
        expect(centros.mock.calls.map(([tipo, pagina]) => [tipo, pagina])).toEqual([['LOTE', 0], ['LOTE', 1]]);
        expect(centros.mock.calls[0][2]?.aborted).toBe(true);
        await abrirFiltros(user);
        await abrirFiltros(user);
        expect(select('Registro do centro de custo').value).toBe(idCentro);
        expect(centros).toHaveBeenCalledTimes(2);
        expect(consultas).toHaveLength(1);
        await aplicar(user);
        await screen.findByText('Lançamento 1');
        expect(screen.queryByText('Lançamento 2')).toBeNull();
        expect(consultas.at(-1)).toEqual({ pagina: 0, tamanho: 20, ano: 2026, mes: 1, baseData: 'REFERENCIA',
            tipo: 'DESPESA', situacao: 'PENDENTE', categoria: 'ENERGIA', tipoDeCusto: 'LOTE', referenciaId: idCentro });
        await abrirFiltros(user);
        await user.selectOptions(select('Centro de custo'), 'GERAL');
        await aplicar(user);
        await screen.findByText('Nenhum lançamento encontrado para os filtros selecionados.');
        expect(consultas.at(-1)).toEqual({ pagina: 0, tamanho: 20, ano: 2026, mes: 1, baseData: 'REFERENCIA',
            tipo: 'DESPESA', situacao: 'PENDENTE', categoria: 'ENERGIA', tipoDeCusto: 'GERAL' });
        expect(screen.queryByLabelText('Registro do centro de custo')).toBeNull();

        await abrirFiltros(user);
        await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
        await screen.findByText('Lançamento 2');
        expect(consultas.at(-1)).toEqual({ pagina: 0, tamanho: 20 });
        await abrirFiltros(user);
        expect(anoNaAba().value).toBe('');
        expect(select('Categoria').value).toBe('');
    });
    it('@spec:AC-710 valida ano e UUID histórico antes do GET e desvincula centros obsoletos', async () => {
        let resolver!: (pagina: PaginaCentrosFinanceiros) => void;
        const centros = vi.spyOn(financeiroService, 'listarCentros')
            .mockReturnValueOnce(new Promise(resolve => { resolver = resolve; }))
            .mockResolvedValue(paginaCentro(0, 'Pasto Norte'));
        const user = userEvent.setup(); render(<FinanceiroPage />);
        await screen.findByText('Lançamento 1');
        await abrirFiltros(user);
        const ano = anoNaAba();
        await user.type(ano, '10000');
        await aplicar(user);
        expect(screen.getByRole('alert').textContent).toMatch(/entre 1 e 9999/);
        expect(consultas).toHaveLength(1);
        await user.clear(ano);

        await user.selectOptions(select('Centro de custo'), 'ANIMAL');
        expect(screen.getByText('Carregando centros de custo...')).toBeDefined();
        await user.selectOptions(select('Centro de custo'), 'PASTO');
        await screen.findByRole('option', { name: 'Pasto Norte' });
        expect(centros.mock.calls[0][2]?.aborted).toBe(true);
        await act(async () => resolver(paginaCentro(0, 'Animal antigo')));
        expect(screen.queryByRole('option', { name: 'Animal antigo' })).toBeNull();
        expect(centros.mock.calls.map(([tipo, pagina]) => [tipo, pagina])).toEqual([['ANIMAL', 0], ['PASTO', 0]]);
        await aplicar(user);
        await screen.findByText('Nenhum lançamento encontrado para os filtros selecionados.');
        expect(consultas.at(-1)).toEqual({ pagina: 0, tamanho: 20, tipoDeCusto: 'PASTO' });

        await abrirFiltros(user);
        await user.click(screen.getByRole('checkbox', { name: 'Informar UUID histórico' }));
        expect(centros.mock.calls[1][2]?.aborted).toBe(true);
        const uuid = screen.getByLabelText('UUID da referência histórica');
        await user.type(uuid, '1-1-1-1-1');
        await aplicar(user);
        expect(screen.getByRole('alert').textContent).toMatch(/UUID válido/);
        expect(consultas).toHaveLength(2);
        await user.clear(uuid);
        await user.type(uuid, idCentro.toUpperCase());
        await aplicar(user);
        await screen.findByText('Nenhum lançamento encontrado para os filtros selecionados.');
        expect(consultas.at(-1)).toEqual({ pagina: 0, tamanho: 20, tipoDeCusto: 'PASTO', referenciaId: idCentro.toUpperCase() });
        expect(centros).toHaveBeenCalledTimes(2);
        await abrirFiltros(user);
        await user.selectOptions(select('Centro de custo'), '');
        await aplicar(user);
        await screen.findByText('Lançamento 1');
        expect(screen.queryByLabelText('UUID da referência histórica')).toBeNull();
        expect(consultas.at(-1)).toEqual({ pagina: 0, tamanho: 20 });
    });
    it('@spec:AC-716 rota autenticada mostra menu Financeiro e consulta lançamentos', async () => {
        const token = `e30.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.assinatura`;
        localStorage.setItem('@jcb:user', JSON.stringify({ token, login: 'dono', nome: 'DONO' }));
        render(<MemoryRouter initialEntries={['/financeiro']}><AuthProvider><AppRoutes /></AuthProvider></MemoryRouter>);
        await screen.findByRole('heading', { name: 'Financeiro' });
        expect(within(screen.getByRole('navigation', { name: 'Menu principal' })).getByRole('link', { name: 'Lançamentos' }).getAttribute('aria-current')).toBe('page');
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
        await user.click(screen.getByRole('button', { name: 'Financeiro' }));
        await user.click(screen.getByRole('link', { name: 'Lançamentos' }));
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
