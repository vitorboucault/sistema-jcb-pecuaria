import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { api } from '../src/shared/api/client';
import { FinanceiroPage } from '../src/features/financeiro/pages/FinanceiroPage';
import { dadosCorrigiveis } from '../src/features/financeiro/alteracoesFinanceiras';
import type { ConsultaLancamentos, CorrecaoFinanceiraInput, EventoFinanceiro, LancamentoFinanceiro } from '../src/features/financeiro/types';
const id = '10000000-0000-0000-0000-000000000001';
const referencia = '20000000-0000-0000-0000-000000000001';
const base: LancamentoFinanceiro = { id, tipo: 'DESPESA', descricao: 'Energia da fazenda', valor: 200, categoria: 'ENERGIA', dataReferencia: '2025-01-01',
    dataVencimento: '2025-01-20', situacao: 'PENDENTE', dataEfetivacao: null, tipoDeCusto: 'GERAL', referenciaId: null, versao: 2,
    chaveOperacao: '30000000-0000-0000-0000-000000000001', excluidoEm: null, criadoEm: null, criadoPor: null, atualizadoEm: null,
    atualizadoPor: null, origemTipo: 'COMPRA_ANIMAL', origemId: referencia };
const originalAdapter = api.defaults.adapter;
let registro: LancamentoFinanceiro;
let outrosRegistros: LancamentoFinanceiro[];
const urlPendencias = 'v1/financeiro/pendencias';
let eventos: EventoFinanceiro[];
let requests: InternalAxiosRequestConfig[];
let patches: CorrecaoFinanceiraInput[];
let deletes: { versao: number; motivo: string }[];
let falhaPatch: number | 'rede' | 'perdeu-resposta' | null;
let falhaDelete: number | 'rede' | 'perdeu-resposta' | null;
let falhaLista: boolean;
let falhaHistorico: boolean;
let falhaEstado: boolean;
let bloqueioConsulta: Promise<void> | null;
let liberar: (() => void) | null;
let bloqueio: Promise<void> | null;
const conteudo = (l: LancamentoFinanceiro) => ({ ...dadosCorrigiveis(l), tipo: l.tipo });
function evento(acao: string, antes: LancamentoFinanceiro | null, depois: LancamentoFinanceiro): EventoFinanceiro {
    return { acao, autor: 'USUARIO:dono', instante: '2026-11-15T02:30:00Z', motivo: acao === 'CADASTRO' ? null : 'Ajuste',
        antes: antes ? conteudo(antes) : null, depois: conteudo(depois), versao: depois.versao, origemTipo: depois.origemTipo, origemId: depois.origemId, excluidoEm: depois.excluidoEm };
}
function erro(config: InternalAxiosRequestConfig, status: number): never {
    throw new AxiosError('erro', undefined, config, undefined, { config, status, statusText: 'Error', headers: {}, data: {} });
}
beforeEach(() => {
    registro = { ...base }; outrosRegistros = []; eventos = [evento('CADASTRO', null, registro)]; requests = []; patches = []; deletes = [];
    falhaPatch = null; falhaDelete = null; falhaLista = false; falhaHistorico = false; falhaEstado = false; bloqueioConsulta = null; liberar = null; bloqueio = null;
    localStorage.setItem('@jcb:user', JSON.stringify({ token: 'jwt-teste' })); sessionStorage.clear();
    api.defaults.adapter = async (config) => {
        requests.push(config);
        let data: unknown; let status = 200;
        if (config.url === 'v1/financeiro/lancamentos' || config.url === urlPendencias) {
            if (falhaLista) erro(config, 503);
            const params = config.params as ConsultaLancamentos;
            const lista = [...outrosRegistros, registro].filter(l => !l.excluidoEm
                && (config.url !== urlPendencias || l.situacao === 'PENDENTE')
                && (!params.tipo || params.tipo === l.tipo) && (!params.situacao || params.situacao === l.situacao)
                && (!params.categoria || params.categoria === l.categoria)
                && (!params.tipoDeCusto || params.tipoDeCusto === l.tipoDeCusto));
            const inicio = params.pagina * params.tamanho;
            data = { conteudo: lista.slice(inicio, inicio + params.tamanho), numeroPagina: params.pagina,
                tamanhoPagina: params.tamanho, totalElementos: lista.length, totalPaginas: Math.ceil(lista.length / params.tamanho) };
        } else if (config.url === `v1/financeiro/lancamentos/${id}/historico`) {
            if (bloqueioConsulta) await bloqueioConsulta;
            if (falhaHistorico) erro(config, 503); data = eventos;
        } else if (config.url === 'v1/animais' || config.url === 'v1/lotes' || config.url === 'v1/pastos') {
            data = { conteudo: [{ id: referencia, brincoRgd: 'BR-25', nome: 'Centro existente' }], numeroPagina: 0, tamanhoPagina: 20, totalElementos: 1, totalPaginas: 1 };
        } else if (config.method === 'patch') {
            const body = JSON.parse(config.data as string) as CorrecaoFinanceiraInput; patches.push(body);
            if (bloqueio) await bloqueio;
            if (typeof falhaPatch === 'number') erro(config, falhaPatch);
            if (falhaPatch === 'rede') throw new AxiosError('rede');
            if (registro.excluidoEm || body.versao !== registro.versao) erro(config, 409);
            const { motivo, versao, ...campos } = body;
            const antes = registro; registro = { ...registro, ...campos, versao: versao + 1 };
            eventos.push({ ...evento('CORRECAO', antes, registro), motivo }); data = registro;
            if (falhaPatch === 'perdeu-resposta') throw new AxiosError('resposta perdida');
        } else if (config.method === 'delete') {
            const body = JSON.parse(config.data as string) as { versao: number; motivo: string }; deletes.push(body);
            if (typeof falhaDelete === 'number') erro(config, falhaDelete);
            if (falhaDelete === 'rede') throw new AxiosError('rede');
            if (!registro.excluidoEm) {
                if (body.versao !== registro.versao) erro(config, 409);
                const antes = registro; registro = { ...registro, versao: registro.versao + 1, excluidoEm: '2026-11-15T02:30:00Z' };
                eventos.push({ ...evento('EXCLUSAO', antes, registro), motivo: body.motivo });
            }
            status = 204;
            if (falhaDelete === 'perdeu-resposta') throw new AxiosError('resposta perdida');
        } else {
            if (falhaEstado || registro.excluidoEm) erro(config, 404); data = registro;
        }
        return { data, status, statusText: 'OK', headers: {}, config };
    };
});
afterEach(() => { cleanup(); api.defaults.adapter = originalAdapter; localStorage.clear(); sessionStorage.clear(); });
const modal = () => within(screen.getByRole('dialog'));
async function abrir(acao = 'Editar') {
    render(<FinanceiroPage />); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: acao }));
    if (acao === 'Editar') await modal().findByLabelText('Motivo da correção');
    if (acao === 'Excluir') await modal().findByLabelText('Motivo da exclusão');
    return user;
}
function mudar(nome: string, value: string) { fireEvent.change(modal().getByLabelText(nome), { target: { value } }); }
async function salvar(user: ReturnType<typeof userEvent.setup>, motivo = 'Ajuste') {
    mudar('Motivo da correção', motivo); await user.click(modal().getByRole('button', { name: 'Salvar correção' }));
}
async function excluir(user: ReturnType<typeof userEvent.setup>) {
    mudar('Motivo da exclusão', 'Lançamento incorreto');
    await user.click(modal().getByLabelText('Confirmo a exclusão deste lançamento.'));
    await user.click(modal().getByRole('button', { name: 'Confirmar exclusão' }));
}

async function abrirUltimaPaginaDePendencias(nomeAba: 'Contas a pagar' | 'Contas a receber') {
    outrosRegistros = Array.from({ length: 20 }, (_, i) => ({
        ...registro, id: 'conta-' + i, descricao: 'Outra conta ' + (i + 1),
    }));
    render(<FinanceiroPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: nomeAba }));
    const painel = within(screen.getByRole('tabpanel', { name: nomeAba }));
    await painel.findByText('Outra conta 1');
    await user.click(painel.getByRole('button', { name: /^Filtros/ }));
    await user.selectOptions(painel.getByLabelText('Categoria'), registro.categoria);
    await user.selectOptions(painel.getByLabelText('Centro de custo'), 'GERAL');
    await user.click(painel.getByRole('button', { name: 'Aplicar filtros' }));
    await user.click(await painel.findByRole('button', { name: 'Próxima' }));
    await painel.findByText('Página 2 de 2 · 21 contas');
    return { user, painel };
}

describe('alterações financeiras com transporte Axios controlado', () => {
    it.each(['DESPESA', 'RECEITA'] as const)('@spec:AC-737 @spec:AC-738 corrige %s com GET atualizado e somente campo alterado', async (tipo) => {
        registro = { ...registro, tipo, categoria: tipo === 'DESPESA' ? 'ENERGIA' : 'VENDA_LEITE' };
        const user = await abrir(); mudar('Valor (R$)', '250,50'); await salvar(user);
        await screen.findByText(/Correção confirmada/);
        expect(patches).toEqual([{ versao: 2, motivo: 'Ajuste', valor: 250.5 }]);
        expect(registro.id).toBe(id); expect(registro.tipo).toBe(tipo); expect(registro.origemId).toBe(referencia);
        expect(requests.find(r => r.method === 'patch')?.headers.Authorization).toBe('Bearer jwt-teste');
        expect(requests.findIndex(r => r.url === `v1/financeiro/lancamentos/${id}` && r.method === 'get')).toBeLessThan(requests.findIndex(r => r.method === 'patch'));
        expect(requests.every(r => r.url?.startsWith('v1/financeiro/'))).toBe(true);
    });
    it('@spec:AC-738 impede motivo vazio e correção sem alteração efetiva', async () => {
        const user = await abrir(); await user.click(modal().getByRole('button', { name: 'Salvar correção' }));
        expect(modal().getByRole('alert').textContent).toContain('motivo');
        await salvar(user); expect(modal().getByRole('alert').textContent).toContain('alteração efetiva'); expect(patches).toHaveLength(0);
        mudar('Valor (R$)', '0'); await salvar(user); expect(modal().getByRole('alert').textContent).toContain('valor positivo'); expect(patches).toHaveLength(0);
    });
    it('@spec:AC-739 categoria, vencimento e centro são corrigidos com null explícito e campos coerentes', async () => {
        registro = { ...registro, tipoDeCusto: 'ANIMAL', referenciaId: referencia };
        const user = await abrir();
        await user.selectOptions(modal().getByLabelText('Categoria'), 'SERVICOS');
        mudar('Data de vencimento (opcional)', '');
        await user.selectOptions(modal().getByLabelText('Centro de custo'), 'GERAL'); await salvar(user);
        await screen.findByText(/Correção confirmada/);
        expect(patches[0]).toEqual({ versao: 2, motivo: 'Ajuste', categoria: 'SERVICOS', dataVencimento: null, tipoDeCusto: 'GERAL', referenciaId: null });
    });
    it.each(['ANIMAL', 'LOTE', 'PASTO'] as const)('@spec:AC-739 escolhe centro %s existente sem UUID digitado', async (tipo) => {
        const user = await abrir(); await user.selectOptions(modal().getByLabelText('Centro de custo'), tipo);
        await modal().findByRole('option', { name: tipo === 'ANIMAL' ? 'BR-25' : 'Centro existente' });
        await user.selectOptions(modal().getByLabelText('Registro do centro de custo'), referencia); await salvar(user);
        await screen.findByText(/Correção confirmada/); expect(patches[0]).toMatchObject({ tipoDeCusto: tipo, referenciaId: referencia });
    });
    it('@spec:AC-739 correção explícita de efetivado para pendente limpa data efetiva', async () => {
        registro = { ...registro, situacao: 'EFETIVADO', dataEfetivacao: '2025-01-02' };
        const user = await abrir(); await user.selectOptions(modal().getByLabelText('Situação'), 'PENDENTE'); await salvar(user);
        expect(modal().getByRole('alert').textContent).toContain('impacto financeiro'); expect(patches).toHaveLength(0);
        await user.click(modal().getByLabelText('Confirmo a correção de situação e seu impacto no resultado financeiro.')); await salvar(user);
        await screen.findByText(/Correção confirmada/);
        expect(patches[0]).toEqual({ motivo: 'Ajuste', versao: 2, situacao: 'PENDENTE', dataEfetivacao: null });
        expect(requests.some(r => r.url?.endsWith('/pagar') || r.url?.endsWith('/receber'))).toBe(false);
    });
    it('@spec:AC-739 correção para efetivado exige data válida não futura e reconhecimento', async () => {
        const user = await abrir(); await user.selectOptions(modal().getByLabelText('Situação'), 'EFETIVADO');
        await salvar(user); expect(patches).toHaveLength(0);
        mudar('Data de efetivação', '2099-01-01'); await salvar(user); expect(patches).toHaveLength(0);
        mudar('Data de efetivação', '2025-01-02'); await user.click(modal().getByLabelText('Confirmo a correção de situação e seu impacto no resultado financeiro.')); await salvar(user);
        await screen.findByText(/Correção confirmada/); expect(patches[0]).toMatchObject({ situacao: 'EFETIVADO', dataEfetivacao: '2025-01-02' });
    });
    it('@spec:AC-740 cancelamento não exclui; motivo e confirmação são obrigatórios', async () => {
        const user = await abrir('Excluir'); await user.click(modal().getByRole('button', { name: 'Confirmar exclusão' }));
        expect(modal().getByRole('alert').textContent).toContain('motivo'); expect(deletes).toHaveLength(0);
        await user.click(modal().getByRole('button', { name: 'Cancelar' })); expect(screen.queryByRole('dialog')).toBeNull(); expect(deletes).toHaveLength(0);
    });
    it('@spec:AC-740 @spec:AC-741 exclusão lógica 204 mantém acesso ao histórico fora da lista ativa', async () => {
        render(<FinanceiroPage />); const user = userEvent.setup();
        await screen.findByText('Energia da fazenda');
        await user.click(screen.getByRole('button', { name: /^Filtros/ }));
        await user.selectOptions(within(screen.getByRole('tabpanel')).getByLabelText('Centro de custo'), 'GERAL');
        await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }));
        await user.click(await screen.findByRole('button', { name: 'Excluir' }));
        await modal().findByLabelText('Motivo da exclusão');
        await excluir(user); await screen.findByText(/Exclusão lógica confirmada/);
        await screen.findByText('Nenhum lançamento encontrado para os filtros selecionados.');
        expect(requests.filter(r => r.url === 'v1/financeiro/lancamentos').at(-1)?.params)
            .toEqual({ pagina: 0, tamanho: 20, tipoDeCusto: 'GERAL' });
        expect(deletes).toEqual([{ versao: 2, motivo: 'Lançamento incorreto' }]);
        await user.click(screen.getByRole('button', { name: 'Ver histórico do lançamento excluído' }));
        await modal().findByText(/Exclusão —/); expect(modal().getByText(/Cadastro —/)).toBeDefined();
        expect(requests.some(r => !r.url?.startsWith('v1/financeiro/'))).toBe(false);
    });
    it('@spec:AC-709 @spec:AC-738 correção recarrega a página filtrada de contas a pagar', async () => {
        const { user, painel } = await abrirUltimaPaginaDePendencias('Contas a pagar');
        await user.click(painel.getByRole('button', { name: 'Editar' }));
        await modal().findByLabelText('Motivo da correção');
        mudar('Descrição', 'Energia corrigida');
        const antes = requests.length;
        await salvar(user);

        await screen.findByText(/Correção confirmada/);
        await painel.findByText('Energia corrigida');
        expect(painel.queryByText('Energia da fazenda')).toBeNull();
        expect(painel.getByText('Página 2 de 2 · 21 contas')).toBeDefined();
        expect(patches).toEqual([{ versao: 2, motivo: 'Ajuste', descricao: 'Energia corrigida' }]);
        expect(requests.slice(antes).filter(r => r.method === 'get').map(r => [r.url, r.params])).toEqual([
            [urlPendencias, { tipo: 'DESPESA', pagina: 1, tamanho: 20, categoria: 'ENERGIA', tipoDeCusto: 'GERAL' }],
        ]);
    });
    it('@spec:AC-709 @spec:AC-740 @spec:AC-741 exclusão ajusta a última página filtrada de contas a receber', async () => {
        registro = { ...registro, tipo: 'RECEITA', categoria: 'VENDA_LEITE', descricao: 'Venda a receber' };
        eventos = [evento('CADASTRO', null, registro)];
        const { user, painel } = await abrirUltimaPaginaDePendencias('Contas a receber');
        expect(painel.getByText('Venda a receber')).toBeDefined();
        await user.click(painel.getByRole('button', { name: 'Excluir' }));
        await modal().findByLabelText('Motivo da exclusão');
        const antes = requests.length;
        await excluir(user);

        await screen.findByText(/Exclusão lógica confirmada/);
        await painel.findByText('Página 1 de 1 · 20 contas');
        expect(painel.queryByText('Venda a receber')).toBeNull();
        expect(deletes).toEqual([{ versao: 2, motivo: 'Lançamento incorreto' }]);
        expect(requests.slice(antes).filter(r => r.method === 'get').map(r => [r.url, r.params])).toEqual(
            [1, 0].map(pagina => [urlPendencias,
                { tipo: 'RECEITA', pagina, tamanho: 20, categoria: 'VENDA_LEITE', tipoDeCusto: 'GERAL' }]),
        );
        await user.click(screen.getByRole('button', { name: 'Ver histórico do lançamento excluído' }));
        await modal().findByText(/Exclusão —/);
    });
    it('@spec:AC-742 conflito exige atualização explícita e reaplica somente intenção, preservando alterações de terceiros', async () => {
        const user = await abrir(); mudar('Valor (R$)', '250');
        registro = { ...registro, versao: 3, descricao: 'Descrição corrigida por outra pessoa' };
        await salvar(user); await modal().findByText(/Os dados podem ter sido alterados/); expect(patches).toHaveLength(1);
        expect((modal().getByLabelText('Valor (R$)') as HTMLInputElement).matches(':disabled')).toBe(true);
        await user.click(modal().getByRole('button', { name: 'Atualizar dados' }));
        await modal().findByRole('button', { name: 'Usar versão atual para revisão' });
        expect(modal().getByText('Descrição corrigida por outra pessoa')).toBeDefined(); expect(patches).toHaveLength(1);
        await user.click(modal().getByRole('button', { name: 'Usar versão atual para revisão' }));
        expect((modal().getByLabelText('Descrição') as HTMLInputElement).value).toBe('Descrição corrigida por outra pessoa'); expect(patches).toHaveLength(1);
        await user.click(modal().getByRole('button', { name: 'Salvar correção' })); await screen.findByText(/Correção confirmada/);
        expect(patches).toHaveLength(2); expect(eventos).toHaveLength(2);
        expect(patches[1]).toEqual({ versao: 3, motivo: 'Ajuste', valor: 250 }); expect(registro.descricao).toBe('Descrição corrigida por outra pessoa');
    });
    const nomeAdocao = 'Usar versão atual para revisão';
    async function consultarTentativa(user: ReturnType<typeof userEvent.setup>) {
        await user.click(modal().getByRole('button', { name: 'Atualizar dados' }));
    }
    async function consultarEAdotar(user: ReturnType<typeof userEvent.setup>) {
        await consultarTentativa(user);
        await user.click(await modal().findByRole('button', { name: nomeAdocao }));
    }
    function verificarInvestigacaoInvalidada() {
        expect(modal().queryByRole('button', { name: nomeAdocao })).toBeNull();
        expect(modal().queryByText(/Versão observada/)).toBeNull();
        expect(modal().queryByText(/Histórico consultado/)).toBeNull();
    }

    it.each(['completa', 'sem histórico', 'sem lançamento'] as const)(
        '@spec:AC-742 @spec:AC-743 dois conflitos PATCH exigem segunda investigação %s', async (consulta) => {
            const user = await abrir();
            mudar('Valor (R$)', '250');
            registro = { ...registro, versao: 3 };
            await salvar(user, 'Primeiro motivo');
            await modal().findByText(/Os dados podem ter sido alterados/);
            await consultarEAdotar(user);

            mudar('Valor (R$)', '275');
            registro = { ...registro, versao: 4, descricao: 'Descrição atualizada' };
            await salvar(user, 'Segundo motivo');
            await modal().findByText(/Os dados podem ter sido alterados/);
            verificarInvestigacaoInvalidada();
            expect((modal().getByLabelText('Valor (R$)') as HTMLInputElement).matches(':disabled')).toBe(true);
            await user.click(modal().getByRole('button', { name: 'Salvar correção' }));
            const envios = [
                { versao: 2, valor: 250, motivo: 'Primeiro motivo' },
                { versao: 3, valor: 275, motivo: 'Segundo motivo' },
            ];
            expect(patches).toEqual(envios);
            expect(eventos).toHaveLength(1);

            falhaHistorico = consulta === 'sem histórico';
            falhaEstado = consulta === 'sem lançamento';
            await consultarTentativa(user);
            if (consulta !== 'completa') {
                await modal().findByText(/investigação está incompleta/);
                expect(modal().queryByRole('button', { name: nomeAdocao })).toBeNull();
                expect(patches).toEqual(envios);
                expect(eventos).toHaveLength(1);
                falhaHistorico = false;
                falhaEstado = false;
                await consultarTentativa(user);
            }
            const adotar = await modal().findByRole('button', { name: nomeAdocao });
            expect(modal().getByText('Versão observada: 4. Versão da tentativa: 3.')).toBeDefined();
            await user.click(adotar);
            expect((modal().getByLabelText('Valor (R$)') as HTMLInputElement).value).toBe('275');
            expect((modal().getByLabelText('Motivo da correção') as HTMLTextAreaElement).value).toBe('Segundo motivo');
            expect((modal().getByLabelText('Descrição') as HTMLInputElement).value).toBe('Descrição atualizada');
            expect(patches).toEqual(envios);
            expect(eventos).toHaveLength(1);
            await user.click(modal().getByRole('button', { name: 'Salvar correção' }));
            await screen.findByText(/Correção confirmada/);
            expect(patches).toEqual([...envios, { versao: 4, valor: 275, motivo: 'Segundo motivo' }]);
            expect(eventos).toHaveLength(2);
        },
    );

    it('@spec:AC-742 @spec:AC-743 conflito PATCH seguido de resposta perdida preserva somente a tentativa mais recente', async () => {
        const user = await abrir();
        mudar('Valor (R$)', '250');
        registro = { ...registro, versao: 3 };
        await salvar(user);
        await modal().findByText(/Os dados podem ter sido alterados/);
        await consultarEAdotar(user);

        mudar('Valor (R$)', '280');
        falhaPatch = 'perdeu-resposta';
        await salvar(user, 'Ajuste mais recente');
        await modal().findByText(/Resultado incerto/);
        verificarInvestigacaoInvalidada();
        expect((modal().getByLabelText('Valor (R$)') as HTMLInputElement).value).toBe('280');
        expect((modal().getByLabelText('Motivo da correção') as HTMLTextAreaElement).value).toBe('Ajuste mais recente');
        expect(screen.queryByText(/Correção confirmada/)).toBeNull();
        expect(patches).toEqual([
            { versao: 2, valor: 250, motivo: 'Ajuste' },
            { versao: 3, valor: 280, motivo: 'Ajuste mais recente' },
        ]);
        expect(eventos).toHaveLength(2);
        expect(eventos[1]).toMatchObject({ acao: 'CORRECAO', versao: 4, motivo: 'Ajuste mais recente' });

        await consultarEAdotar(user);
        await user.click(modal().getByRole('button', { name: 'Salvar correção' }));
        expect(modal().getByText('Informe ao menos uma alteração efetiva.')).toBeDefined();
        expect(screen.queryByText(/Correção confirmada/)).toBeNull();
        expect(patches).toHaveLength(2);
        expect(eventos).toHaveLength(2);
    });

    it('@spec:AC-742 @spec:AC-743 DELETE invalida investigações entre conflitos e permite reenvio original idempotente', async () => {
        const user = await abrir('Excluir');
        for (const versao of [3, 4]) {
            registro = { ...registro, versao };
            await excluir(user);
            await modal().findByText(/Os dados podem ter sido alterados/);
            verificarInvestigacaoInvalidada();
            expect(deletes).toHaveLength(versao - 2);
            expect(eventos).toHaveLength(1);
            await consultarEAdotar(user);
        }

        falhaDelete = 'perdeu-resposta';
        await excluir(user);
        await modal().findByText(/Resultado incerto/);
        verificarInvestigacaoInvalidada();
        const envios = [2, 3, 4].map(versao => ({ versao, motivo: 'Lançamento incorreto' }));
        expect(deletes).toEqual(envios);
        expect(eventos).toHaveLength(2);
        expect(screen.queryByText(/Exclusão lógica confirmada/)).toBeNull();
        await consultarTentativa(user);
        await modal().findByText(/investigação está incompleta/);
        expect(modal().queryByRole('button', { name: nomeAdocao })).toBeNull();
        expect(deletes).toEqual(envios);
        falhaDelete = null;
        await user.click(modal().getByRole('button', { name: 'Reenviar exclusão original' }));
        await screen.findByText(/Exclusão lógica confirmada/);
        expect(deletes).toEqual([...envios, envios[2]]);
        expect(patches).toHaveLength(0);
        expect(eventos).toHaveLength(2);
        expect(eventos.filter(e => e.acao === 'EXCLUSAO')).toHaveLength(1);
    });

    it('@spec:AC-743 PATCH com resposta perdida não é reenviado nem anunciado como sucesso por coincidência', async () => {
        falhaPatch = 'perdeu-resposta';
        const user = await abrir(); mudar('Valor (R$)', '250'); await salvar(user);
        await modal().findByText(/Resultado incerto/); expect(patches).toHaveLength(1); expect(eventos).toHaveLength(2);
        await user.click(modal().getByRole('button', { name: 'Fechar e retomar depois' }));
        await user.click(screen.getByRole('tab', { name: 'Contas a pagar' }));
        expect(patches).toHaveLength(1);
        await user.click(screen.getByRole('button', { name: 'Retomar alteração não resolvida' }));
        expect((modal().getByLabelText('Valor (R$)') as HTMLInputElement).value).toBe('250');
        await user.click(modal().getByRole('button', { name: 'Atualizar dados' }));
        await modal().findByRole('button', { name: 'Usar versão atual para revisão' });
        expect(screen.queryByText(/Correção confirmada/)).toBeNull(); expect(patches).toHaveLength(1);
        await user.click(modal().getByRole('button', { name: 'Usar versão atual para revisão' }));
        await user.click(modal().getByRole('button', { name: 'Salvar correção' }));
        expect(modal().getByText('Informe ao menos uma alteração efetiva.')).toBeDefined(); expect(patches).toHaveLength(1); expect(eventos).toHaveLength(2);
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        await user.click(modal().getByRole('button', { name: 'Encerrar verificação sem reenviar' })); expect(screen.queryByRole('dialog')).toBeNull();
    });
    it('@spec:AC-743 histórico indisponível preserva tentativa aplicada e só recuperação completa libera revisão', async () => {
        falhaPatch = 'perdeu-resposta';
        const user = await abrir(); mudar('Valor (R$)', '250'); await salvar(user, 'Revisar energia');
        await modal().findByText(/Resultado incerto/); falhaHistorico = true;
        await user.click(modal().getByRole('button', { name: 'Atualizar dados' }));
        await modal().findByText(/investigação está incompleta/);
        expect(modal().queryByRole('button', { name: 'Usar versão atual para revisão' })).toBeNull();
        expect((modal().getByLabelText('Valor (R$)') as HTMLInputElement).value).toBe('250');
        expect((modal().getByLabelText('Motivo da correção') as HTMLTextAreaElement).value).toBe('Revisar energia');
        expect(modal().getByText(/Versão observada: 3. Versão da tentativa: 2/)).toBeDefined();
        await user.click(modal().getByRole('button', { name: 'Salvar correção' }));
        expect(patches).toHaveLength(1); expect(eventos).toHaveLength(2);
        falhaHistorico = false;
        await user.click(modal().getByRole('button', { name: 'Atualizar dados' }));
        await user.click(await modal().findByRole('button', { name: 'Usar versão atual para revisão' }));
        expect((modal().getByLabelText('Motivo da correção') as HTMLTextAreaElement).value).toBe('Revisar energia');
        expect(patches).toHaveLength(1); expect(eventos).toHaveLength(2);
        await user.click(modal().getByRole('button', { name: 'Salvar correção' }));
        expect(modal().getByText('Informe ao menos uma alteração efetiva.')).toBeDefined();
        expect(patches).toHaveLength(1); expect(eventos).toHaveLength(2);
    });
    it('@spec:AC-743 histórico vazio válido permite revisão sem criar evento', async () => {
        falhaPatch = 'rede'; const user = await abrir(); mudar('Valor (R$)', '250'); await salvar(user);
        await modal().findByText(/Resultado incerto/); eventos = [];
        await user.click(modal().getByRole('button', { name: 'Atualizar dados' }));
        await modal().findByText('Histórico consultado: 0 evento(s). Abra Consultar histórico para ver os detalhes.');
        await user.click(modal().getByRole('button', { name: 'Usar versão atual para revisão' }));
        expect(patches).toHaveLength(1); expect(eventos).toHaveLength(0);
        expect((modal().getByLabelText('Valor (R$)') as HTMLInputElement).value).toBe('250');
    });
    it.each(['historico', 'estado'] as const)('@spec:AC-742 @spec:AC-743 nova consulta incompleta de %s invalida investigação anterior', async (parte) => {
        falhaPatch = 'rede'; const user = await abrir(); mudar('Valor (R$)', '250'); await salvar(user);
        await modal().findByText(/Resultado incerto/);
        await user.click(modal().getByRole('button', { name: 'Atualizar dados' }));
        await modal().findByRole('button', { name: 'Usar versão atual para revisão' });
        falhaHistorico = parte === 'historico'; falhaEstado = parte === 'estado';
        bloqueioConsulta = new Promise<void>(resolve => { liberar = resolve; });
        await user.click(modal().getByRole('button', { name: 'Atualizar dados' }));
        expect(modal().queryByRole('button', { name: 'Usar versão atual para revisão' })).toBeNull();
        await act(async () => liberar?.());
        await modal().findByText(/investigação está incompleta/);
        expect(modal().queryByRole('button', { name: 'Usar versão atual para revisão' })).toBeNull();
        if (parte === 'estado') expect(modal().getByText(/Histórico consultado: 1 evento/)).toBeDefined();
        expect(patches).toHaveLength(1); expect(eventos).toHaveLength(1);
    });
    it.each(['identidade', 'tipo', 'excluido'] as const)('@spec:AC-743 lançamento incompatível por %s bloqueia adoção', async (incompatibilidade) => {
        falhaPatch = 'rede'; const user = await abrir(); mudar('Valor (R$)', '250'); await salvar(user);
        await modal().findByText(/Resultado incerto/);
        registro = { ...registro, ...(incompatibilidade === 'identidade' ? { id: referencia } : incompatibilidade === 'tipo' ? { tipo: 'RECEITA' as const } : { excluidoEm: '2026-11-15T02:30:00Z' }) };
        await user.click(modal().getByRole('button', { name: 'Atualizar dados' }));
        await modal().findByText(/Histórico consultado: 1 evento/);
        expect(modal().queryByRole('button', { name: 'Usar versão atual para revisão' })).toBeNull();
        expect(patches).toHaveLength(1); expect(eventos).toHaveLength(1);
    });
    it('@spec:AC-743 DELETE com resposta perdida permite reenvio explícito idempotente do payload original', async () => {
        falhaDelete = 'perdeu-resposta'; const user = await abrir('Excluir'); await excluir(user);
        await modal().findByText(/Resultado incerto/); expect(deletes).toHaveLength(1);
        expect(screen.queryByText(/Exclusão lógica confirmada/)).toBeNull();
        falhaDelete = null; await user.click(modal().getByRole('button', { name: 'Reenviar exclusão original' }));
        await screen.findByText(/Exclusão lógica confirmada/); expect(deletes).toHaveLength(2); expect(deletes[1]).toEqual(deletes[0]);
        expect(eventos.filter(e => e.acao === 'EXCLUSAO')).toHaveLength(1);
    });
    it('@spec:AC-743 falha da recarga após sucesso conserva a confirmação e só refaz GET', async () => {
        render(<FinanceiroPage />); const user = userEvent.setup();
        await screen.findByText('Energia da fazenda');
        await user.click(screen.getByRole('button', { name: /^Filtros/ }));
        await user.selectOptions(within(screen.getByRole('tabpanel')).getByLabelText('Categoria'), 'ENERGIA');
        await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }));
        await user.click(await screen.findByRole('button', { name: 'Editar' }));
        await modal().findByLabelText('Motivo da correção');
         mudar('Valor (R$)', '250'); falhaLista = true; await salvar(user);
        await screen.findByText(/Correção confirmada/); await screen.findByText(/Não foi possível carregar os lançamentos/);
        expect(patches).toHaveLength(1);
        expect(requests.filter(r => r.url === 'v1/financeiro/lancamentos').at(-1)?.params)
            .toEqual({ pagina: 0, tamanho: 20, categoria: 'ENERGIA' });
        falhaLista = false;
        await user.click(screen.getByRole('button', { name: 'Tentar novamente' })); await screen.findByRole('table'); expect(patches).toHaveLength(1);
    });
    it('@spec:AC-743 envio simultâneo é bloqueado por trava síncrona', async () => {
        bloqueio = new Promise<void>(resolve => { liberar = resolve; });
        await abrir(); mudar('Valor (R$)', '250'); mudar('Motivo da correção', 'Ajuste');
        const form = screen.getByRole('dialog').querySelector('form'); if (!form) throw new Error('Form ausente');
        fireEvent.submit(form); fireEvent.submit(form); await waitFor(() => expect(patches).toHaveLength(1));
        await act(async () => liberar?.()); await screen.findByText(/Correção confirmada/); expect(patches).toHaveLength(1);
    });
    it('@spec:AC-741 histórico apresenta campos alterados, BRL, data civil e horário Bahia sem inventar ausentes', async () => {
        const depois = { ...registro, valor: 250.5, versao: 3 };
        eventos.push({ ...evento('CORRECAO', registro, depois), motivo: 'Valor incorreto' });
        eventos.push({ ...evento('PAGAMENTO', depois, { ...depois, situacao: 'EFETIVADO', dataEfetivacao: '2025-01-02', versao: 4 }), autor: null, motivo: null, instante: null });
        const user = await abrir('Histórico');
        await modal().findByText(/Correção —/);
        expect(modal().getByText('Valor incorreto')).toBeDefined();
        expect(modal().getAllByText('Alterado').length).toBeGreaterThan(0);
        expect(modal().getByText(/Correção — 14\/11\/2026,? 23:30:00 \(America\/Bahia\)/)).toBeDefined();
        expect(modal().getAllByText(/R\$\s*250,50/).length).toBeGreaterThan(0);
        expect(modal().getByText(/Pagamento — Data\/hora não informadas/)).toBeDefined();
        expect(modal().getAllByText('Não informado').length).toBeGreaterThan(0);
        expect(modal().getAllByText('01/01/2025').length).toBeGreaterThan(0);
        expect(modal().queryByRole('textbox')).toBeNull();
        await user.click(modal().getByRole('button', { name: 'Fechar' })); expect(screen.queryByRole('dialog')).toBeNull();
    });

    it.each([400, 404])('@spec:AC-743 erro PATCH HTTP %i preserva intenção sem anunciar sucesso', async (status) => {
        falhaPatch = status; const user = await abrir(); mudar('Valor (R$)', '250'); await salvar(user);
        await modal().findByText(status === 400 ? /Dados inválidos/ : /não está disponível/);
        expect((modal().getByLabelText('Valor (R$)') as HTMLInputElement).value).toBe('250');
        expect((modal().getByLabelText('Motivo da correção') as HTMLTextAreaElement).value).toBe('Ajuste');
        expect(patches).toHaveLength(1); expect(screen.queryByText(/Correção confirmada/)).toBeNull();
    });
    it('@spec:AC-742 conflito DELETE exige nova versão e nova confirmação explícita', async () => {
        const user = await abrir('Excluir'); registro = { ...registro, versao: 3, descricao: 'Descrição atualizada' };
        await excluir(user); await modal().findByText(/Os dados podem ter sido alterados/);
        await user.click(modal().getByRole('button', { name: 'Atualizar dados' }));
        await modal().findByRole('button', { name: 'Usar versão atual para revisão' });
        expect(deletes).toHaveLength(1);
        await user.click(modal().getByRole('button', { name: 'Usar versão atual para revisão' }));
        expect((modal().getByLabelText('Confirmo a exclusão deste lançamento.') as HTMLInputElement).checked).toBe(false);
        await user.click(modal().getByRole('button', { name: 'Confirmar exclusão' })); expect(deletes).toHaveLength(1);
        await user.click(modal().getByLabelText('Confirmo a exclusão deste lançamento.'));
        await user.click(modal().getByRole('button', { name: 'Confirmar exclusão' })); await screen.findByText(/Exclusão lógica confirmada/);
        expect(deletes[1]).toEqual({ versao: 3, motivo: 'Lançamento incorreto' });
    });
    it('@spec:AC-743 histórico falho permite nova consulta, vazio não inventa eventos', async () => {
        falhaHistorico = true; const user = await abrir('Histórico'); await modal().findByText(/Não foi possível carregar o histórico/);
        falhaHistorico = false; eventos = [];
        await user.click(modal().getByRole('button', { name: 'Atualizar histórico' }));
        await modal().findByText('Nenhum evento histórico disponível.'); expect(patches).toHaveLength(0); expect(deletes).toHaveLength(0);
    });
    it('@spec:AC-743 DELETE sem resposta após rede pode ser fechado e retomado com a mesma intenção', async () => {
        falhaDelete = 'rede'; const user = await abrir('Excluir'); await excluir(user); await modal().findByText(/Resultado incerto/);
        await user.click(modal().getByRole('button', { name: 'Fechar e retomar depois' }));
        await user.click(screen.getByRole('button', { name: 'Retomar alteração não resolvida' }));
        expect((modal().getByLabelText('Motivo da exclusão') as HTMLTextAreaElement).value).toBe('Lançamento incorreto');
        expect(deletes).toHaveLength(1); falhaDelete = null;
        await user.click(modal().getByRole('button', { name: 'Reenviar exclusão original' })); await screen.findByText(/Exclusão lógica confirmada/);
        expect(deletes[1]).toEqual(deletes[0]);
    });
    it('@spec:AC-743 intenção incerta só é encerrada após confirmação do usuário', async () => {
        falhaPatch = 'rede'; const user = await abrir(); mudar('Valor (R$)', '250'); await salvar(user); await modal().findByText(/Resultado incerto/);
        const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
        await user.click(modal().getByRole('button', { name: 'Encerrar verificação sem reenviar' })); expect(screen.getByRole('dialog')).toBeDefined();
        expect(patches).toHaveLength(1); confirmar.mockReturnValue(true);
        await user.click(modal().getByRole('button', { name: 'Encerrar verificação sem reenviar' })); expect(screen.queryByRole('dialog')).toBeNull(); expect(patches).toHaveLength(1);
    });
});
