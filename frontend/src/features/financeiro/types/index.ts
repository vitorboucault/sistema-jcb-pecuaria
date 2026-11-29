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
    ano?: number;
    mes?: number;
    baseData?: 'REFERENCIA' | 'EFETIVACAO';
    categoria?: CategoriaFinanceira;
    tipoDeCusto?: TipoCentroFinanceiro;
    referenciaId?: string;
}

export type FiltrosLancamentos = Omit<ConsultaLancamentos, 'pagina' | 'tamanho'>;
export type FiltrosPendencias = Pick<ConsultaLancamentos, 'ano' | 'mes' | 'categoria' | 'tipoDeCusto' | 'referenciaId'>
    & { vencidas?: boolean };
export type ConsultaPendencias = FiltrosPendencias & Pick<ConsultaLancamentos, 'pagina' | 'tamanho'>
    & { tipo: TipoLancamentoFinanceiro };

export type PaginaLancamentos = Pagina<LancamentoFinanceiro>;

export type TipoCentroFinanceiro = LancamentoFinanceiro['tipoDeCusto'];
export type RegistrarLancamentoFinanceiroInput = Pick<LancamentoFinanceiro,
    'tipo' | 'descricao' | 'valor' | 'categoria' | 'dataReferencia' | 'dataVencimento' |
    'situacao' | 'dataEfetivacao' | 'tipoDeCusto' | 'referenciaId'> & { chaveOperacao: string };
export interface OpcaoCentroFinanceiro { id: string; rotulo: string }
export type PaginaCentrosFinanceiros = Pagina<OpcaoCentroFinanceiro>;

export type DadosCorrigiveis = Pick<LancamentoFinanceiro, 'descricao' | 'valor' | 'categoria' | 'dataReferencia' |
    'dataVencimento' | 'situacao' | 'dataEfetivacao' | 'tipoDeCusto' | 'referenciaId'>;
export type CorrecaoFinanceiraInput = Partial<DadosCorrigiveis> & { motivo: string; versao: number };
export type ConteudoFinanceiro = DadosCorrigiveis & Pick<LancamentoFinanceiro, 'tipo'>;
export interface EventoFinanceiro {
    acao: string; autor: string | null; instante: string | null; motivo: string | null;
    antes: ConteudoFinanceiro | null; depois: ConteudoFinanceiro | null; versao: number;
    origemTipo: string | null; origemId: string | null; excluidoEm: string | null;
}

export interface ConsultaResumoFinanceiro {
    ano: number;
    mes?: number;
}

export interface ResumoFinanceiro {
    inicio: string;
    fim: string;
    receitasRecebidas: number;
    despesasPagas: number;
    resultado: number;
    receitasPendentes: number;
    despesasPendentes: number;
    receitasVencidas: number;
    despesasVencidas: number;
}
