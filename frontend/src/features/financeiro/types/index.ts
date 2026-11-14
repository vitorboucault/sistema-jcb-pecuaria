import type { Pagina } from '../../rebanho/types';

export type TipoLancamentoFinanceiro = 'RECEITA' | 'DESPESA';
export type SituacaoFinanceira = 'PENDENTE' | 'EFETIVADO';
export type CategoriaFinanceira =
    | 'NUTRICAO' | 'SANIDADE' | 'PASTAGEM' | 'MAO_DE_OBRA' | 'MANUTENCAO' | 'IMPOSTOS'
    | 'COMPRA_ANIMAL' | 'DIVERSOS' | 'ENERGIA' | 'INTERNET' | 'AGUA' | 'COMBUSTIVEL' | 'SERVICOS'
    | 'VENDA_ANIMAIS' | 'VENDA_LEITE' | 'VENDA_PRODUTOS' | 'PRESTACAO_SERVICOS' | 'OUTRAS_RECEITAS';

export interface LancamentoFinanceiro {
    id: string;
    tipo: TipoLancamentoFinanceiro;
    descricao: string;
    valor: number;
    categoria: CategoriaFinanceira;
    dataReferencia: string;
    dataVencimento: string | null;
    situacao: SituacaoFinanceira;
    dataEfetivacao: string | null;
    tipoDeCusto: 'GERAL' | 'ANIMAL' | 'LOTE' | 'PASTO';
    referenciaId: string | null;
    versao: number;
    chaveOperacao: string | null;
    excluidoEm: string | null;
    criadoEm: string | null;
    criadoPor: string | null;
    atualizadoEm: string | null;
    atualizadoPor: string | null;
    origemTipo: string | null;
    origemId: string | null;
}

export interface ConsultaLancamentos {
    pagina: number;
    tamanho: number;
    tipo?: TipoLancamentoFinanceiro;
    situacao?: SituacaoFinanceira;
}

export type PaginaLancamentos = Pagina<LancamentoFinanceiro>;

export type TipoCentroFinanceiro = LancamentoFinanceiro['tipoDeCusto'];
export type RegistrarLancamentoFinanceiroInput = Pick<LancamentoFinanceiro,
    'tipo' | 'descricao' | 'valor' | 'categoria' | 'dataReferencia' | 'dataVencimento' |
    'situacao' | 'dataEfetivacao' | 'tipoDeCusto' | 'referenciaId'> & { chaveOperacao: string };
export interface OpcaoCentroFinanceiro { id: string; rotulo: string }
export type PaginaCentrosFinanceiros = Pagina<OpcaoCentroFinanceiro>;
