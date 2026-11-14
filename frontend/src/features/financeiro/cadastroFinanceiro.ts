import type { CategoriaFinanceira, TipoLancamentoFinanceiro } from './types';

export const categorias: Record<CategoriaFinanceira, string> = {
    NUTRICAO: 'Nutrição', SANIDADE: 'Sanidade', PASTAGEM: 'Pastagem', MAO_DE_OBRA: 'Mão de obra',
    MANUTENCAO: 'Manutenção', IMPOSTOS: 'Impostos', COMPRA_ANIMAL: 'Compra de animal', DIVERSOS: 'Diversos',
    ENERGIA: 'Energia', INTERNET: 'Internet', AGUA: 'Água', COMBUSTIVEL: 'Combustível', SERVICOS: 'Serviços',
    VENDA_ANIMAIS: 'Venda de animais', VENDA_LEITE: 'Venda de leite', VENDA_PRODUTOS: 'Venda de produtos',
    PRESTACAO_SERVICOS: 'Prestação de serviços', OUTRAS_RECEITAS: 'Outras receitas',
};

export const categoriasPorTipo: Record<TipoLancamentoFinanceiro, CategoriaFinanceira[]> = {
    DESPESA: ['NUTRICAO', 'SANIDADE', 'PASTAGEM', 'MAO_DE_OBRA', 'MANUTENCAO', 'IMPOSTOS', 'COMPRA_ANIMAL',
        'DIVERSOS', 'ENERGIA', 'INTERNET', 'AGUA', 'COMBUSTIVEL', 'SERVICOS'],
    RECEITA: ['VENDA_ANIMAIS', 'VENDA_LEITE', 'VENDA_PRODUTOS', 'PRESTACAO_SERVICOS', 'OUTRAS_RECEITAS'],
};

export const hojeFazenda = (): string => {
    const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value;
    return `${parte('year')}-${parte('month')}-${parte('day')}`;
};

export const dataValida = (valor: string): boolean => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
    const data = new Date(`${valor}T00:00:00Z`);
    return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
};
