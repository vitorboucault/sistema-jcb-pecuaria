import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen, within, cleanup, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { api } from '../src/shared/api/client';
import { RecuperacaoConfirmacao } from '../src/features/financeiro/components/RecuperacaoConfirmacao';
import { ConfirmacaoFinanceiraModal } from '../src/features/financeiro/components/ConfirmacaoFinanceiraModal';
import { FinanceiroPage } from '../src/features/financeiro/pages/FinanceiroPage';
import { guardarTentativa } from '../src/features/financeiro/tentativaCadastro';
import type { ConsultaLancamentos, LancamentoFinanceiro } from '../src/features/financeiro/types';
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
it.each([
    ['DESPESA', 'pagamento', 'Pagamento confirmado.', 'Pago', 'ENERGIA'],
    ['RECEITA', 'recebimento', 'Recebimento confirmado.', 'Recebido', 'VENDA_LEITE'],
] as const)('@spec:AC-732 @spec:AC-710 listagem recarrega filtros aplicados após confirmar %s', async (tipo, acao, sucesso, rotulo, categoria) => {
    let registro = { ...base, tipo, categoria };
    const consultas: ConsultaLancamentos[] = [];
    const mutacoes: string[] = [];
    api.defaults.adapter = async config => {
        if (config.method === 'post') {
            mutacoes.push(config.url ?? '');
            registro = { ...registro, situacao: 'EFETIVADO', dataEfetivacao: '2025-01-02' };
            return { data: registro, status: 200, statusText: 'OK', config, headers: {} };
        }
        const consulta = config.params as ConsultaLancamentos;
        consultas.push(consulta);
        const conteudo = !consulta.situacao || consulta.situacao === registro.situacao ? [registro] : [];
        return { data: { conteudo, numeroPagina: 0, tamanhoPagina: 20, totalElementos: conteudo.length, totalPaginas: conteudo.length },
            status: 200, statusText: 'OK', config, headers: {} };
    };
    const user = userEvent.setup(); render(<FinanceiroPage />);
    const nomeAcao = `Registrar ${acao}`;
    await screen.findByRole('button', { name: nomeAcao });
    await user.click(screen.getByRole('button', { name: /^Filtros/ }));
    await user.type(within(screen.getByRole('tabpanel')).getByLabelText('Ano'), '2025');
    await user.selectOptions(within(screen.getByRole('tabpanel')).getByLabelText('Categoria'), categoria);
    await user.selectOptions(within(screen.getByRole('tabpanel')).getByLabelText('Situação'), 'PENDENTE');
    await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }));
    await user.click(screen.getByRole('button', { name: /^Filtros/ }));
    await user.clear(within(screen.getByRole('tabpanel')).getByLabelText('Ano'));
    await user.click(await screen.findByRole('button', { name: nomeAcao }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar' }));
    await screen.findByText(sucesso);
    await screen.findByText('Nenhum lançamento encontrado para os filtros selecionados.');
    expect(consultas).toHaveLength(3);
    expect(consultas[2]).toEqual({ pagina: 0, tamanho: 20, ano: 2025, baseData: 'REFERENCIA', categoria, situacao: 'PENDENTE' });
    expect(mutacoes).toEqual([`v1/financeiro/lancamentos/${base.id}/${tipo === 'DESPESA' ? 'pagar' : 'receber'}`]);
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await screen.findByText(rotulo);
    expect(screen.queryByRole('button', { name: nomeAcao })).toBeNull();
});
it.each(['DESPESA', 'RECEITA'] as const)('@spec:AC-733 permite fechar %s incerto sem descartar os quatro campos', async (tipo) => {
    const fechar = vi.fn(); api.defaults.adapter = async () => { throw new AxiosError('timeout'); };
    render(<ConfirmacaoFinanceiraModal lancamento={{ ...base, tipo }} onClose={fechar} onConfirmado={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Data de efetivação'), { target: { value: '2025-01-02' } });
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' })); await screen.findByText(/Resultado não confirmado/);
    expect(JSON.parse(sessionStorage.getItem('@jcb:financeiro:confirmacao-pendente')!)).toEqual({ lancamentoId: base.id, tipoOperacao: tipo === 'DESPESA' ? 'pagar' : 'receber', dataEfetivacao: '2025-01-02', versao: 2 });
    await userEvent.click(screen.getByRole('button', { name: 'Fechar' })); expect(fechar).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(fechar).toHaveBeenCalledTimes(2);
    expect(sessionStorage.getItem('@jcb:financeiro:confirmacao-pendente')).not.toBeNull();
});
it.each(['PENDENTE', 'EFETIVADO'] as const)('@spec:AC-733 recupera após reload %s com GET antes de qualquer reenvio', async (situacao) => {
    sessionStorage.setItem('@jcb:financeiro:confirmacao-pendente', JSON.stringify({ lancamentoId: base.id, tipoOperacao: 'pagar', dataEfetivacao: '2025-01-02', versao: 2 }));
    const pedidos: string[] = []; const corpos: unknown[] = [];
    api.defaults.adapter = async (config) => {
        pedidos.push(config.method!);
        if (config.method === 'post') corpos.push(JSON.parse(config.data as string));
        const l = { ...base, situacao, dataEfetivacao: situacao === 'EFETIVADO' ? '2025-01-02' : null };
        return { data: config.url === 'v1/financeiro/lancamentos' ? { conteudo: [l], numeroPagina: 0, tamanhoPagina: 20, totalElementos: 1, totalPaginas: 1 } : l, status: 200, statusText: '', headers: {}, config };
    };
    render(<FinanceiroPage />);
    if (situacao === 'EFETIVADO') {
        await screen.findByText('Pagamento confirmado.'); expect(corpos).toHaveLength(0);
        expect(sessionStorage.getItem('@jcb:financeiro:confirmacao-pendente')).toBeNull();
    } else {
        await screen.findByText(/Tentativa localizada/);
        await userEvent.click(screen.getByRole('button', { name: 'Retomar confirmação' }));
        await screen.findByText(/Lançamento ainda pendente/); expect(corpos).toHaveLength(0);
        await userEvent.click(screen.getByRole('button', { name: 'Reenviar mesma confirmação' }));
        await waitFor(() => expect(corpos).toHaveLength(1));
        expect(corpos[0]).toEqual({ dataEfetivacao: '2025-01-02', versao: 2 }); expect(pedidos[0]).toBe('get');
    }
});
it('@spec:AC-734 recuperação com versão diferente exige GET atualizado e outra confirmação explícita', async () => {
    sessionStorage.setItem('@jcb:financeiro:confirmacao-pendente', JSON.stringify({ lancamentoId: base.id, tipoOperacao: 'pagar', dataEfetivacao: '2025-01-02', versao: 1 }));
    let posts = 0;
    api.defaults.adapter = async (config) => { if (config.method === 'post') posts++; return { data: base, status: 200, statusText: '', headers: {}, config }; };
    render(<ConfirmacaoFinanceiraModal lancamento={base} onClose={vi.fn()} onConfirmado={vi.fn()} />);
    await screen.findByText(/Conflito na confirmação/); expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar dados' })); await screen.findByText(/Dados atualizados/);
    expect(posts).toBe(0); await userEvent.click(screen.getByRole('button', { name: 'Confirmar' })); await waitFor(() => expect(posts).toBe(1));
});
it('@spec:AC-733 falha de consulta preserva tentativa e descarte exige aviso confirmado', async () => {
    sessionStorage.setItem('@jcb:financeiro:confirmacao-pendente', JSON.stringify({ lancamentoId: base.id, tipoOperacao: 'pagar', dataEfetivacao: '2025-01-02', versao: 2 }));
    api.defaults.adapter = async () => { throw new AxiosError('404'); };
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<FinanceiroPage />); await screen.findByText(/Não foi possível verificar a confirmação/);
    await userEvent.click(screen.getByRole('button', { name: 'Descartar confirmação pendente' }));
    expect(sessionStorage.getItem('@jcb:financeiro:confirmacao-pendente')).not.toBeNull();
    confirmar.mockReturnValue(true); await userEvent.click(screen.getByRole('button', { name: 'Descartar confirmação pendente' }));
    expect(confirmar).toHaveBeenCalledWith(expect.stringContaining('não desfaz pagamentos'));
    expect(sessionStorage.getItem('@jcb:financeiro:confirmacao-pendente')).toBeNull();
});
it('@spec:AC-734 efetivação em outra data é conflito, não resolução automática', async () => {
    sessionStorage.setItem('@jcb:financeiro:confirmacao-pendente', JSON.stringify({ lancamentoId: base.id, tipoOperacao: 'pagar', dataEfetivacao: '2025-01-02', versao: 2 }));
    let posts = 0; const sucesso = vi.fn();
    api.defaults.adapter = async (config) => { if (config.method === 'post') posts++; return { data: { ...base, situacao: 'EFETIVADO', dataEfetivacao: '2025-01-03' }, status: 200, statusText: '', headers: {}, config }; };
    render(<ConfirmacaoFinanceiraModal lancamento={base} onClose={vi.fn()} onConfirmado={sucesso} />);
    await screen.findByText(/Conflito na confirmação/);
    expect(sucesso).not.toHaveBeenCalled(); expect(posts).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar dados' })); await screen.findByText(/já foi efetivado/);
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
    expect(sessionStorage.getItem('@jcb:financeiro:confirmacao-pendente')).not.toBeNull();
});

it.each(['DESPESA', 'RECEITA'] as const)('@spec:AC-733 @spec:AC-734 painel distingue mesma data, pendência e divergência para %s', async (tipo) => {
    const tentativa = { lancamentoId: base.id, tipoOperacao: tipo === 'DESPESA' ? 'pagar' : 'receber', dataEfetivacao: '2025-01-02', versao: 2 };
    const texto = JSON.stringify(tentativa);
    let atual: LancamentoFinanceiro = { ...base, tipo, situacao: 'PENDENTE' };
    let posts = 0;
    api.defaults.adapter = async (config) => {
        if (config.method === 'post') posts++;
        return { data: atual, status: 200, statusText: '', headers: {}, config };
    };
    const reconhecer = vi.fn(); const retomar = vi.fn();
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const user = userEvent.setup();
    sessionStorage.setItem('@jcb:financeiro:confirmacao-pendente', texto);
    const view = render(<RecuperacaoConfirmacao onRetomar={retomar} onReconhecida={reconhecer} />);
    await screen.findByText(/Tentativa localizada/);
    await user.click(screen.getByRole('button', { name: 'Retomar confirmação' }));
    expect(retomar).toHaveBeenCalledWith(atual);
    expect(sessionStorage.getItem('@jcb:financeiro:confirmacao-pendente')).toBe(texto);
    atual = { ...atual, situacao: 'EFETIVADO', dataEfetivacao: '2025-01-03' };
    await user.click(screen.getByRole('button', { name: 'Consultar confirmação novamente' }));
    await screen.findByText(/já foi efetivado em outra data: 03\/01\/2025/);
    expect(screen.queryByRole('button', { name: 'Retomar confirmação' })).toBeNull();
    expect(reconhecer).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Reconhecer situação atual' }));
    expect(confirmar).toHaveBeenCalledWith(expect.stringContaining('03/01/2025'));
    expect(reconhecer).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('@jcb:financeiro:confirmacao-pendente')).toBe(texto);
    confirmar.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Reconhecer situação atual' }));
    expect(reconhecer).toHaveBeenCalledExactlyOnceWith(atual);
    expect(sessionStorage.getItem('@jcb:financeiro:confirmacao-pendente')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retomar confirmação' })).toBeNull();
    view.unmount(); reconhecer.mockClear();
    sessionStorage.setItem('@jcb:financeiro:confirmacao-pendente', texto);
    atual = { ...atual, dataEfetivacao: tentativa.dataEfetivacao };
    render(<RecuperacaoConfirmacao onRetomar={retomar} onReconhecida={reconhecer} />);
    await screen.findByText(/Confirmação reconhecida no backend/);
    expect(reconhecer).toHaveBeenCalledExactlyOnceWith(atual);
    expect(sessionStorage.getItem('@jcb:financeiro:confirmacao-pendente')).toBeNull();
    expect(posts).toBe(0);
});
it.each(['tipo', 'estado', 'id', 'comunicacao'] as const)('@spec:AC-734 painel bloqueia retomada incompatível por %s sem apagar tentativa', async (cenario) => {
    const tentativa = { lancamentoId: base.id, tipoOperacao: 'pagar', dataEfetivacao: '2025-01-02', versao: 2 };
    const texto = JSON.stringify(tentativa); sessionStorage.setItem('@jcb:financeiro:confirmacao-pendente', texto);
    let posts = 0;
    api.defaults.adapter = async (config) => {
        if (config.method === 'post') posts++;
        if (cenario === 'comunicacao') throw new AxiosError('rede');
        const atual = { ...base,
            ...(cenario === 'tipo' ? { tipo: 'RECEITA' } : {}),
            ...(cenario === 'estado' ? { situacao: 'OUTRO' } : {}),
            ...(cenario === 'id' ? { id: 'outro-id' } : {}) };
        return { data: atual, status: 200, statusText: '', headers: {}, config };
    };
    const reconhecer = vi.fn(); const retomar = vi.fn();
    render(<RecuperacaoConfirmacao onRetomar={retomar} onReconhecida={reconhecer} />);
    await screen.findByText(cenario === 'comunicacao' ? /Não foi possível verificar/ : /incompatível/);
    expect(screen.queryByRole('button', { name: 'Retomar confirmação' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reconhecer situação atual' })).toBeNull();
    expect(reconhecer).not.toHaveBeenCalled(); expect(retomar).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('@jcb:financeiro:confirmacao-pendente')).toBe(texto); expect(posts).toBe(0);
});
