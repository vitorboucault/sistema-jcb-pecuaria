import { useEffect, useMemo, useState } from 'react';
import { financeiroService } from '../api/financeiroService';
import { hojeFazenda } from '../cadastroFinanceiro';
import type { ConsultaResumoFinanceiro, ResumoFinanceiro } from '../types';

export function mesAtualFinanceiro(): Required<ConsultaResumoFinanceiro> {
    const [ano, mes] = hojeFazenda().split('-').map(Number);
    return { ano, mes };
}

interface Resultado {
    consulta: ConsultaResumoFinanceiro;
    dados?: ResumoFinanceiro;
    erro?: string;
}

export function useResumoFinanceiro(ano: number | undefined, mes?: number) {
    const [revisao, setRevisao] = useState(0);
    const consulta = useMemo(() => ano === undefined ? null : { ano, mes, revisao }, [ano, mes, revisao]);
    const [resultado, setResultado] = useState<Resultado | null>(null);

    useEffect(() => {
        if (!consulta) return;
        const controller = new AbortController();
        const { ano, mes } = consulta;
        void financeiroService.consultarResumo({ ano, mes }, controller.signal)
            .then(dados => {
                if (!controller.signal.aborted) setResultado({ consulta, dados });
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setResultado({ consulta, erro: 'Não foi possível carregar o resumo financeiro.' });
                }
            });
        return () => controller.abort();
    }, [consulta]);

    const atual = resultado?.consulta === consulta ? resultado : null;
    return {
        dados: atual?.dados,
        erro: atual?.erro,
        carregando: consulta !== null && atual === null,
        atualizar: () => setRevisao(valor => valor + 1),
    };
}
