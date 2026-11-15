import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen, within, cleanup, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { api } from '../src/shared/api/client';
import { ConfirmacaoFinanceiraModal } from '../src/features/financeiro/components/ConfirmacaoFinanceiraModal';
import { FinanceiroPage } from '../src/features/financeiro/pages/FinanceiroPage';
import { guardarTentativa } from '../src/features/financeiro/tentativaCadastro';
import type { LancamentoFinanceiro } from '../src/features/financeiro/types';
const base: LancamentoFinanceiro = { id: '10000000-0000-0000-0000-000000000001', chaveOperacao: '20000000-0000-0000-0000-000000000001', tipo: 'DESPESA', descricao: 'Energia', valor: 100, categoria: 'ENERGIA', situacao: 'PENDENTE', versao: 2, dataReferencia: '2025-01-01', dataEfetivacao: null, dataVencimento: null, tipoDeCusto: 'GERAL', referenciaId: null, criadoEm: null, criadoPor: null, atualizadoEm: null, atualizadoPor: null, excluidoEm: null, origemId: null, origemTipo: null };
const original = api.defaults.adapter;
beforeEach(() => { sessionStorage.clear(); });
afterEach(() => { cleanup(); sessionStorage.clear(); api.defaults.adapter = original; });
it.each(['DESPESA', 'RECEITA'] as const)('@spec:AC-729 @spec:AC-730 @spec:AC-731 @spec:AC-733 confirma %s integralmente e preserva snapshot na incerteza', async (tipo) => {
    const enviados: unknown[] = []; const sucesso = vi.fn();
    api.defaults.adapter = async (config) => {
        enviados.push(JSON.parse(config.data as string));
        if (enviados.length === 1) throw new AxiosError('rede');
        return { data: { ...base, situacao: 'EFETIVADO' }, status: 200, statusText: 'OK', config, headers: {} };
    };
    const user = userEvent.setup(); render(<ConfirmacaoFinanceiraModal lancamento={{ ...base, tipo }} onClose={vi.fn()} onConfirmado={sucesso} />);
    fireEvent.change(screen.getByLabelText('Data de efetivação'), { target: { value: '2025-01-02' } });
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    await screen.findByText(/Resultado não confirmado/);
    expect(sucesso).not.toHaveBeenCalled();
    expect((screen.getByLabelText('Data de efetivação') as HTMLInputElement).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Reenviar mesma confirmação' }));
    await waitFor(() => expect(sucesso).toHaveBeenCalledTimes(1));
    expect(enviados).toEqual([{ dataEfetivacao: '2025-01-02', versao: 2 }, { dataEfetivacao: '2025-01-02', versao: 2 }]);
});
it('@spec:AC-731 impede data inválida ou futura antes de enviar', async () => {
    const adapter = vi.fn(); api.defaults.adapter = adapter;
    const user = userEvent.setup(); render(<ConfirmacaoFinanceiraModal lancamento={base} onClose={vi.fn()} onConfirmado={vi.fn()} />);
    for (const value of ['', '2099-01-01']) {
        fireEvent.change(screen.getByLabelText('Data de efetivação'), { target: { value } });
        await user.click(screen.getByRole('button', { name: 'Confirmar' }));
        expect(screen.getByRole('alert').textContent).toContain('data válida');
    }
    expect(adapter).not.toHaveBeenCalled();
});
it('@spec:AC-734 exige atualização e novo clique explícito após conflito', async () => {
    let posts = 0; const versoes: number[] = [];
    api.defaults.adapter = async (config) => {
        if (config.method === 'post') {
            posts++; versoes.push((JSON.parse(config.data as string) as { versao: number }).versao);
            if (posts === 1) throw new AxiosError('409', undefined, config, undefined, { status: 409, statusText: '', data: {}, headers: {}, config });
        }
        return { data: { ...base, versao: 3 }, status: 200, statusText: '', config, headers: {} };
    };
    const user = userEvent.setup(); render(<ConfirmacaoFinanceiraModal lancamento={base} onClose={vi.fn()} onConfirmado={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Confirmar' })); await screen.findByText(/Conflito na confirmação/);
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Atualizar dados' })); await screen.findByText(/Dados atualizados/);
    expect(posts).toBe(1); await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(posts).toBe(2)); expect(versoes).toEqual([2, 3]);
});
it.each([true, false])('@spec:AC-735 @spec:AC-736 consulta tentativa após remontar sem POST, encontrada=%s', async (encontrada) => {
    guardarTentativa(base.chaveOperacao!);
    expect(JSON.parse(sessionStorage.getItem('@jcb:financeiro:tentativa')!)).toEqual({ chaveOperacao: base.chaveOperacao, estado: 'pendente' });
    let posts = 0;
    api.defaults.adapter = async (config) => {
        if (config.method === 'post') posts++;
        if (config.url?.includes('/por-chave/')) {
            if (!encontrada) throw new AxiosError('404', undefined, config, undefined, { status: 404, statusText: '', data: {}, headers: {}, config });
            return { data: base, status: 200, statusText: '', config, headers: {} };
        }
        return { data: { conteudo: [], numeroPagina: 0, tamanhoPagina: 20, totalElementos: 0, totalPaginas: 0 }, status: 200, statusText: '', config, headers: {} };
    };
    render(<FinanceiroPage />);
    if (encontrada) { await screen.findByText(/Cadastro localizado pela chave/); expect(sessionStorage.length).toBe(0); }
    else { await screen.findByText(/O resultado ainda não está confirmado/); expect(sessionStorage.length).toBe(1); }
    expect(posts).toBe(0);
});
it('@spec:AC-736 conflito recuperado exige descarte e não oferece retomada editável', async () => {
    guardarTentativa(base.chaveOperacao!, 'conflito');
    api.defaults.adapter = async () => { throw new AxiosError('rede'); };
    const user = userEvent.setup(); vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<FinanceiroPage />); await screen.findByText(/O resultado ainda não está confirmado/);
    const r = within(screen.getByRole('region', { name: 'Recuperação de cadastro' }));
    expect(r.queryByText('Retomar manualmente com a mesma chave')).toBeNull();
    await user.click(r.getByRole('button', { name: 'Descartar tentativa e iniciar novo lançamento' })); expect(sessionStorage.length).toBe(1);
});
it('@spec:AC-735 @spec:AC-736 retomada manual redigita dados com a chave preservada e não faz POST automático', async () => {
    guardarTentativa(base.chaveOperacao!); const enviados: unknown[] = [];
    api.defaults.adapter = async (config) => {
        if (config.url?.includes('/por-chave/')) throw new AxiosError('404');
        if (config.method === 'post') {
            enviados.push(JSON.parse(config.data as string));
            return { data: base, status: 200, statusText: '', config, headers: {} };
        }
        return { data: { conteudo: [], numeroPagina: 0, tamanhoPagina: 20, totalElementos: 0, totalPaginas: 0 }, status: 200, statusText: '', config, headers: {} };
    };
    const user = userEvent.setup(); render(<FinanceiroPage />); await screen.findByText(/O resultado ainda não está confirmado/);
    await user.click(screen.getByRole('button', { name: 'Retomar manualmente com a mesma chave' }));
    const d = within(screen.getByRole('dialog'));
    expect(enviados).toHaveLength(0);
    fireEvent.change(d.getByLabelText('Descrição'), { target: { value: 'Energia' } });
    fireEvent.change(d.getByLabelText('Valor (R$)'), { target: { value: '100' } });
    await user.selectOptions(d.getByLabelText('Categoria'), 'ENERGIA');
    await user.click(d.getByRole('button', { name: 'Salvar lançamento' }));
    await screen.findByText('Lançamento cadastrado com sucesso.');
    expect(enviados).toHaveLength(1); expect(enviados[0]).toMatchObject({ chaveOperacao: base.chaveOperacao }); expect(sessionStorage.length).toBe(0);
});
it.each([400, 404])('@spec:AC-731 @spec:AC-733 informa erro HTTP %i sem anunciar confirmação', async (status) => {
    const sucesso = vi.fn(); api.defaults.adapter = async (config) => { throw new AxiosError('erro', undefined, config, undefined, { status, statusText: '', data: {}, headers: {}, config }); };
    render(<ConfirmacaoFinanceiraModal lancamento={base} onClose={vi.fn()} onConfirmado={sucesso} />);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect((await screen.findByRole('alert')).textContent).toContain(status === 400 ? 'Dados inválidos' : 'não está disponível'); expect(sucesso).not.toHaveBeenCalled();
});
it('@spec:AC-732 listagem mostra ações apenas para pendentes e recarrega com filtro preservado', async () => {
    let feito = false; const pedidos: string[] = [];
    api.defaults.adapter = async (config) => {
        pedidos.push(config.url ?? '');
        if (config.method === 'post') { feito = true; return { data: { ...base, situacao: 'EFETIVADO' }, status: 200, statusText: '', config, headers: {} }; }
        return { data: { conteudo: feito ? [{ ...base, situacao: 'EFETIVADO' }] : [base], numeroPagina: 0, tamanhoPagina: 20, totalElementos: 1, totalPaginas: 1 }, status: 200, statusText: '', config, headers: {} };
    };
    const user = userEvent.setup(); render(<FinanceiroPage />);
    await user.click(await screen.findByRole('button', { name: 'Registrar pagamento' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar' }));
    await screen.findByText('Pagamento confirmado.'); await screen.findByText('Pago');
    expect(screen.queryByRole('button', { name: 'Registrar pagamento' })).toBeNull(); expect(pedidos.filter(p => p === 'v1/financeiro/lancamentos')).toHaveLength(2);
});
