ALTER TABLE transacao_financeira
    ADD COLUMN versao BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN chave_operacao UUID,
    ADD COLUMN excluido_em TIMESTAMP WITH TIME ZONE,
    ADD COLUMN historico_alteracoes JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN criado_em TIMESTAMP WITH TIME ZONE,
    ADD COLUMN criado_por TEXT,
    ADD COLUMN atualizado_em TIMESTAMP WITH TIME ZONE,
    ADD COLUMN atualizado_por TEXT;

-- Não presumir quando ou por quem registros existentes foram criados.
ALTER TABLE transacao_financeira
    ADD CONSTRAINT uq_financeiro_chave_operacao UNIQUE (chave_operacao),
    ADD CONSTRAINT ck_financeiro_versao CHECK (versao >= 0),
    ADD CONSTRAINT ck_financeiro_historico CHECK (jsonb_typeof(historico_alteracoes) = 'array');

CREATE INDEX idx_financeiro_ativos_referencia
    ON transacao_financeira (tipo, data_transacao) WHERE excluido_em IS NULL;
