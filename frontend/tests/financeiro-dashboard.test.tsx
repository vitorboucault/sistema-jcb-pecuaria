import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { AppRoutes } from '../src/routes';
import { AuthProvider } from '../src/features/auth/hooks/useAuth';
import { api } from '../src/shared/api/client';
import { financeiroService } from '../src/features/financeiro/api/financeiroService';
import { DashboardFinanceiroPage } from '../src/features/financeiro/pages/DashboardFinanceiroPage';
import type { LancamentoFinanceiro, ResumoFinanceiro } from '../src/features/financeiro/types';

const original = api.defaults.adapter;
const resumoUrl = 'v1/financeiro/resumo';
const listaUrl = 'v1/financeiro/lancamentos';
const id = '10000000-0000-0000-0000-000000000001';
const novembro: ResumoFinanceiro = {
    inicio: '2026-11-01', fim: '2026-11-30', receitasRecebidas: 1250, despesasPagas: 400, resultado: 850,
    receitasPendentes: 300, despesasPendentes: 240, receitasVencidas: 50, despesasVencidas: 60,
};
const kpis = {
    totalRebanho: 42, margemBrutaHectare: 150, pontoEquilibrioArrobas: 1, desembolsoCabecaMes: 35,
    custoArrobaProduzida: 120, ganhoMedioDiarioGlobal: 1.2, conversaoAlimentarMedia: 8,
    taxaPrenhez: 75, taxaDesmame: 66, taxaLotacao: 2,
};
const conta: LancamentoFinanceiro = {
    id, tipo: 'DESPESA', descricao: 'Energia da fazenda', valor: 200, categoria: 'ENERGIA', dataReferencia: '2026-11-01',
    dataVencimento: null, situacao: 'PENDENTE', dataEfetivacao: null, tipoDeCusto: 'GERAL', referenciaId: null,
    versao: 2, chaveOperacao: null, excluidoEm: null, criadoEm: null, criadoPor: null, atualizadoEm: null,
    atualizadoPor: null, origemTipo: null, origemId: null,
};
const zero: ResumoFinanceiro = { ...novembro, receitasRecebidas: 0, despesasPagas: 0, resultado: 0,
    receitasPendentes: 0, despesasPendentes: 0, receitasVencidas: 0, despesasVencidas: 0 };
let pedidos: InternalAxiosRequestConfig[];
const ok = (config: InternalAxiosRequestConfig, data: unknown) => ({ data, status: 200, statusText: 'OK', config, headers: {} });

beforeEach(() => {
    pedidos = [];
    localStorage.clear();
    sessionStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T02:59:00Z'));
    api.defaults.adapter = async config => {
        pedidos.push(config);
        return ok(config, config.url === resumoUrl ? novembro : kpis);
    };
});
afterEach(() => { cleanup(); api.defaults.adapter = original; localStorage.clear(); sessionStorage.clear(); vi.useRealTimers(); });

function abrirRota(caminho: string, autenticado = true) {
    if (autenticado) {
        const token = `e30.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.assinatura`;
        localStorage.setItem('@jcb:user', JSON.stringify({ token, login: 'dono', nome: 'DONO' }));
    }
    return render(<MemoryRouter initialEntries={[caminho]}><AuthProvider><AppRoutes /></AuthProvider></MemoryRouter>);
}
const menu = () => within(screen.getByRole('navigation', { name: 'Menu principal' }));
const resumo = () => within(screen.getByRole('region', { name: 'Resumo financeiro' }));
const financeiroExecutivo = () => within(screen.getByRole('region', { name: 'Financeiro do mês' }));
const consultas = () => pedidos.filter(p => p.url === resumoUrl);
function valor(indicador: string) {
    const elemento = resumo().getByText(indicador).parentElement;
    if (!elemento) throw new Error('Indicador sem valor');
    return within(elemento);
}

it('@spec:AC-708 rota financeira anônima redireciona sem consultar a API', async () => {
    abrirRota('/financeiro/visao-geral', false);
    await screen.findByRole('button', { name: 'Acessar Fazenda' });
    expect(pedidos).toHaveLength(0);
});

it('@spec:AC-708 @spec:AC-709 mostra sete indicadores, inicia no mês de Bahia e omite mês ao consultar o ano', async () => {
    const user = userEvent.setup();
    api.defaults.adapter = async config => {
        pedidos.push(config);
        const { mes } = config.params as { mes?: number };
        return ok(config, mes ? novembro : { ...novembro, resultado: -25.5 });
    };
    abrirRota('/financeiro/visao-geral');
    await resumo().findByText('Receitas recebidas');
    expect(menu().getByRole('button', { name: 'Financeiro' }).getAttribute('aria-expanded')).toBe('true');
    expect(menu().getByRole('link', { name: 'Visão geral' }).getAttribute('aria-current')).toBe('page');
    expect(menu().getByRole('link', { name: 'Lançamentos' }).hasAttribute('aria-current')).toBe(false);
    expect(consultas()[0].params).toEqual({ ano: 2026, mes: 11 });
    expect(consultas()[0].headers.Authorization).toMatch(/^Bearer /);
    expect(pedidos.every(p => p.url === resumoUrl)).toBe(true);
    for (const [titulo, numero] of [['Receitas recebidas', '1.250,00'], ['Despesas pagas', '400,00'],
        ['Resultado de caixa', '850,00'], ['Contas a receber', '300,00'], ['Contas a pagar', '240,00'],
        ['Receitas vencidas', '50,00'], ['Despesas vencidas', '60,00']]) {
        expect(valor(titulo).getByText(new RegExp('R\\$\\s*' + numero.replace('.', '\\.')))).toBeDefined();
    }
    expect(valor('Resultado de caixa').getByText('Positivo')).toBeDefined();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Mês' }), '');
    await resumo().findByText('Negativo');
    expect(valor('Resultado de caixa').getByText(/-R\$\s*25,50/)).toBeDefined();
    expect(api.getUri(consultas().at(-1))).toBe('/api/v1/financeiro/resumo?ano=2026');
    await user.click(screen.getByRole('button', { name: 'Atualizar resumo' }));
    await resumo().findByText('Negativo');
    expect(consultas()).toHaveLength(3);
    const ano = screen.getByRole('textbox', { name: 'Ano' });
    fireEvent.change(ano, { target: { value: '10000' } });
    expect(screen.getByRole('alert').textContent).toContain('1 e 9999');
    expect(consultas()).toHaveLength(3);
    fireEvent.change(ano, { target: { value: '2027' } });
    await resumo().findByText('Negativo');
    expect(consultas().at(-1)?.params).toEqual({ ano: 2027 });
});

it('@spec:AC-708 cancela resumo obsoleto, distingue erro de zero e tenta novamente', async () => {
    let resolver!: (dados: ResumoFinanceiro) => void;
    const consultar = vi.spyOn(financeiroService, 'consultarResumo')
        .mockReturnValueOnce(new Promise(resolve => { resolver = resolve; }))
        .mockRejectedValueOnce(new Error('rede'))
        .mockResolvedValueOnce(zero);
    const user = userEvent.setup();
    const { unmount } = render(<DashboardFinanceiroPage />);
    expect(resumo().getByRole('status').textContent).toMatch(/Carregando/);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Mês' }), '10');
    await resumo().findByRole('alert');
    expect(consultar.mock.calls[0][1]?.aborted).toBe(true);
    await act(async () => resolver(novembro));
    expect(resumo().queryByText('Receitas recebidas')).toBeNull();
    await user.click(resumo().getByRole('button', { name: 'Tentar resumo novamente' }));
    await resumo().findByText('Zerado');
    expect(resumo().getAllByText(/R\$\s*0,00/)).toHaveLength(7);
    expect(consultar.mock.calls[2][0]).toEqual({ ano: 2026, mes: 10 });
    unmount();
    expect(consultar.mock.calls[2][1]?.aborted).toBe(true);
});

it('@spec:AC-708 painel executivo preserva o Rebanho quando o financeiro carrega ou falha', async () => {
    let rejeitar!: (erro: Error) => void;
    const consultar = vi.spyOn(financeiroService, 'consultarResumo')
        .mockReturnValueOnce(new Promise((_resolve, rejeicao) => { rejeitar = rejeicao; }))
        .mockResolvedValueOnce(novembro);
    const user = userEvent.setup();
    abrirRota('/dashboard');
    await screen.findByText('42');
    expect(financeiroExecutivo().getByRole('status').textContent).toMatch(/Carregando/);
    expect(financeiroExecutivo().getByText('novembro de 2026')).toBeDefined();
    await act(async () => rejeitar(new Error('rede')));
    expect(financeiroExecutivo().getByRole('alert')).toBeDefined();
    expect(screen.getByText('Ganho Médio Diário (GMD)')).toBeDefined();
    await user.click(financeiroExecutivo().getByRole('button', { name: 'Atualizar financeiro' }));
    await financeiroExecutivo().findByText('Faturamento recebido');
    expect(financeiroExecutivo().getAllByRole('term')).toHaveLength(3);
    expect(financeiroExecutivo().queryByText('Contas a pagar')).toBeNull();
    expect(consultar.mock.calls[1][0]).toEqual({ ano: 2026, mes: 11 });
    expect(pedidos.filter(p => p.url === '/v1/dashboard/executivo')).toHaveLength(1);
    expect(financeiroExecutivo().getByRole('link', { name: 'Visão geral financeira' }).getAttribute('href')).toBe('/financeiro/visao-geral');
});

it('@spec:AC-708 @spec:AC-743 mantém filtros, página e investigação entre submenus e consulta o caixa atualizado', async () => {
    const user = userEvent.setup();
    let atual = conta;
    let resultado = 850;
    let patches = 0;
    api.defaults.adapter = async config => {
        pedidos.push(config);
        if (config.url === resumoUrl) return ok(config, { ...novembro, resultado });
        if (config.url === listaUrl) {
            const { pagina } = config.params as { pagina: number };
            const conteudo = pagina === 0 ? [{ ...atual, id: 'outra', descricao: 'Outra conta' }] : [atual];
            return ok(config, { conteudo, numeroPagina: pagina, tamanhoPagina: 20, totalElementos: 21, totalPaginas: 2 });
        }
        if (config.method === 'patch') {
            patches++;
            if (patches === 1) throw new AxiosError('Resposta perdida');
            atual = { ...atual, descricao: 'Energia revista', valor: 250, versao: 3 };
            return ok(config, atual);
        }
        if (config.method === 'post' && config.url?.endsWith('/pagar')) {
            atual = { ...atual, situacao: 'EFETIVADO', dataEfetivacao: '2026-11-30', versao: 4 };
            resultado = 600;
            return ok(config, atual);
        }
        if (config.url?.endsWith('/historico')) return ok(config, []);
        return ok(config, atual);
    };

    abrirRota('/financeiro');
    await screen.findByText('Outra conta');
    await user.click(screen.getByRole('button', { name: /^Filtros/ }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoria' }), 'ENERGIA');
    await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }));
    await user.click(await screen.findByRole('button', { name: 'Próxima' }));
    await screen.findByText('Energia da fazenda');
    await user.click(screen.getByRole('button', { name: 'Editar' }));
    const dialogo = () => within(screen.getByRole('dialog'));
    fireEvent.change(await dialogo().findByLabelText('Descrição'), { target: { value: 'Energia revista' } });
    fireEvent.change(dialogo().getByLabelText('Valor (R$)'), { target: { value: '250' } });
    fireEvent.change(dialogo().getByLabelText('Motivo da correção'), { target: { value: 'Revisão' } });
    await user.click(dialogo().getByRole('button', { name: 'Salvar correção' }));
    await dialogo().findByText(/Resultado incerto/);
    await user.click(dialogo().getByRole('button', { name: 'Fechar e retomar depois' }));

    await user.click(menu().getByRole('link', { name: 'Visão geral' }));
    await resumo().findByText(/R\$\s*850,00/);
    expect(screen.queryByRole('button', { name: 'Retomar alteração não resolvida' })).toBeNull();
    await user.click(menu().getByRole('link', { name: 'Lançamentos' }));
    await screen.findByText('Página 2 de 2 · 21 lançamentos');
    expect(pedidos.filter(p => p.url === listaUrl).at(-1)?.params).toEqual({ pagina: 1, tamanho: 20, categoria: 'ENERGIA' });
    expect(patches).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Retomar alteração não resolvida' }));
    expect((dialogo().getByLabelText('Descrição') as HTMLInputElement).value).toBe('Energia revista');
    expect((dialogo().getByLabelText('Motivo da correção') as HTMLTextAreaElement).value).toBe('Revisão');
    await user.click(dialogo().getByRole('button', { name: 'Atualizar dados' }));
    await user.click(await dialogo().findByRole('button', { name: 'Usar versão atual para revisão' }));
    await user.click(dialogo().getByRole('button', { name: 'Salvar correção' }));
    await screen.findByText(/Correção confirmada/);
    await user.click(await screen.findByRole('button', { name: 'Registrar pagamento' }));
    await user.click(dialogo().getByRole('button', { name: 'Confirmar' }));
    await screen.findByText('Pagamento confirmado.');

    await user.click(menu().getByRole('link', { name: 'Visão geral' }));
    await resumo().findByText(/R\$\s*600,00/);
    expect(consultas()).toHaveLength(2);
    expect(patches).toBe(2);
});

it('@spec:AC-740 @spec:AC-743 retoma a exclusão original ao voltar da visão geral', async () => {
    const user = userEvent.setup();
    const exclusoes: string[] = [];
    api.defaults.adapter = async config => {
        if (config.url === resumoUrl) return ok(config, novembro);
        if (config.url === listaUrl) return ok(config, {
            conteudo: exclusoes.length < 2 ? [conta] : [], numeroPagina: 0, tamanhoPagina: 20,
            totalElementos: exclusoes.length < 2 ? 1 : 0, totalPaginas: exclusoes.length < 2 ? 1 : 0,
        });
        if (config.method === 'delete') {
            exclusoes.push(config.data);
            if (exclusoes.length === 1) throw new AxiosError('Resposta perdida');
            return { ...ok(config, null), status: 204 };
        }
        return ok(config, conta);
    };
    abrirRota('/financeiro');
    await user.click(await screen.findByRole('button', { name: 'Excluir' }));
    const dialogo = () => within(screen.getByRole('dialog'));
    fireEvent.change(await dialogo().findByLabelText('Motivo da exclusão'), { target: { value: 'Duplicidade' } });
    await user.click(dialogo().getByLabelText('Confirmo a exclusão deste lançamento.'));
    await user.click(dialogo().getByRole('button', { name: 'Confirmar exclusão' }));
    await dialogo().findByText(/Resultado incerto/);
    await user.click(dialogo().getByRole('button', { name: 'Fechar e retomar depois' }));
    await user.click(menu().getByRole('link', { name: 'Visão geral' }));
    await resumo().findByText('Receitas recebidas');
    await user.click(menu().getByRole('link', { name: 'Lançamentos' }));
    await user.click(await screen.findByRole('button', { name: 'Retomar alteração não resolvida' }));
    expect(exclusoes).toHaveLength(1);
    expect((dialogo().getByLabelText('Motivo da exclusão') as HTMLTextAreaElement).value).toBe('Duplicidade');
    await user.click(dialogo().getByRole('button', { name: 'Reenviar exclusão original' }));
    await screen.findByText(/Exclusão lógica confirmada/);
    expect(exclusoes).toHaveLength(2);
    expect(exclusoes[1]).toBe(exclusoes[0]);
});
