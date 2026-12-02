package com.br.infra.financeiro;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.MediaType;
import org.testcontainers.postgresql.PostgreSQLContainer;

import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;

/** Executa os contratos HTTP com JWT e PostgreSQL criado exclusivamente por Flyway. */
@SpringBootTest(properties = {
        "spring.flyway.enabled=true", "spring.flyway.baseline-on-migrate=false",
        "spring.jpa.hibernate.ddl-auto=validate", "spring.jpa.show-sql=false"
})
class FinanceiroHttpPostgresIT extends FinanceiroHttpTest {
    private static final PostgreSQLContainer BANCO = iniciarBanco();
    private final jakarta.persistence.EntityManagerFactory entityManagerFactory;
    private final com.br.usecase.manejo.RegistrarCompraAnimalUseCase compra;
    private final WebApplicationContext contexto;
    private final EntityManager persistencia;

    @Autowired
    FinanceiroHttpPostgresIT(WebApplicationContext context, JdbcTemplate jdbc, EntityManager entityManager,
                            com.br.usecase.manejo.RegistrarCompraAnimalUseCase compra) {
        super(context, jdbc, entityManager);
        this.entityManagerFactory = entityManager.getEntityManagerFactory();
        this.compra = compra;
        this.contexto = context;
        this.persistencia = entityManager;
    }

    private static PostgreSQLContainer iniciarBanco() {
        var banco = new PostgreSQLContainer("postgres:17-alpine");
        banco.start();
        return banco;
    }

    @DynamicPropertySource
    static void configurarBanco(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", BANCO::getJdbcUrl);
        properties.add("spring.datasource.username", BANCO::getUsername);
        properties.add("spring.datasource.password", BANCO::getPassword);
        properties.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
    }

    @AfterAll
    static void encerrarBanco() {
        BANCO.stop();
    }

    @Test
    @DisplayName("@spec:AC-715 Receita manual da venda não duplica receita operacional nem margem por hectare no PostgreSQL")
    void receitaManualPreservaMargemProdutiva() throws Exception {
        var inicio = LocalDate.of(2025, 1, 1);
        var fim = LocalDate.of(2025, 12, 31);
        var pasto = java.util.UUID.randomUUID();
        jdbc.update("insert into pasto (id,nome,area_hectares) values (?, 'Pasto FIN65', 10)", pasto);
        var animal = compra.executar(new com.br.usecase.dto.RegistrarCompraAnimalCommand(
                "FIN65-" + java.util.UUID.randomUUID().toString().substring(0, 12),
                LocalDate.of(2020, 1, 1), com.br.core.domain.enums.Sexo.FEMEA,
                com.br.core.domain.enums.Categoria.VACA, null, null, null));
        contexto.getBean(com.br.usecase.manejo.RegistrarVendaAnimalUseCase.class).executar(
                new com.br.usecase.dto.RegistrarVendaCommand(animal, LocalDate.of(2025, 1, 10),
                        com.br.core.domain.enums.ModalidadeVenda.POR_CABECA, 300.0, null,
                        new java.math.BigDecimal("3000.00")));
        mvc.perform(post("/api/v1/financeiro/lancamentos").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(cadastroFinanceiro(java.util.UUID.randomUUID(), "Custo conhecido FIN65", "500")))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isCreated());
        persistencia.flush();
        var vendas = contexto.getBean(com.br.core.domain.repository.VendaAnimalRepository.class);
        var margem = contexto.getBean(com.br.usecase.financeiro.CalcularMargemBrutaHectareUseCase.class);
        var receitaAntes = vendas.somarReceitasNoPeriodo(inicio, fim);
        var margemAntes = margem.executar(inicio, fim);
        assertThat(receitaAntes).isEqualByComparingTo("3000.00");
        assertThat(margemAntes).isEqualByComparingTo("250.00");

        String receita = cadastroFinanceiro(java.util.UUID.randomUUID(), "Receita da mesma venda FIN65", "3000")
                .replace("\"DESPESA\"", "\"RECEITA\"").replace("\"ENERGIA\"", "\"VENDA_ANIMAIS\"");
        mvc.perform(post("/api/v1/financeiro/lancamentos").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(receita))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isCreated());
        persistencia.flush();
        persistencia.clear();
        assertThat(jdbc.queryForObject("select sum(valor) from transacao_financeira where tipo='RECEITA'",
                java.math.BigDecimal.class)).isEqualByComparingTo("3000.00");
        assertThat(vendas.somarReceitasNoPeriodo(inicio, fim)).isEqualByComparingTo(receitaAntes);
        assertThat(margem.executar(inicio, fim)).isEqualByComparingTo(margemAntes);
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("@spec:AC-714 Aquisição histórica com valor preserva dados sem gerar lançamento financeiro no PostgreSQL")
    void aquisicaoHistoricaNaoGeraDespesa() throws Exception {
        String brinco = "HIST-" + java.util.UUID.randomUUID();
        long financeirosAntes = jdbc.queryForObject("select count(*) from transacao_financeira", Long.class);
        try {
            String resposta = mvc.perform(post("/api/v1/animais/cadastrar")
                            .header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"brincoRgd":"%s","dataNascimento":"2019-04-10","sexo":"FEMEA",
                                     "categoria":"VACA","origem":"COMPRA","dataCompraHistorica":"2021-05-10",
                                     "valorCompraHistorico":3200.00}
                                    """.formatted(brinco)))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isCreated())
                    .andReturn().getResponse().getContentAsString();
            java.util.UUID animal = java.util.UUID.fromString(resposta.replace("\"", ""));
            var historico = jdbc.queryForMap("select data_aquisicao, valor_aquisicao from aquisicao_animal where animal_id=?", animal);
            assertThat(historico.get("data_aquisicao")).isEqualTo(java.sql.Date.valueOf("2021-05-10"));
            assertThat((java.math.BigDecimal) historico.get("valor_aquisicao")).isEqualByComparingTo("3200.00");
            assertThat(jdbc.queryForObject("select count(*) from transacao_financeira", Long.class))
                    .isEqualTo(financeirosAntes);
            assertThat(jdbc.queryForObject("select count(*) from transacao_financeira where centro_custo_id=?", Long.class, animal))
                    .isZero();
        } finally {
            jdbc.update("delete from animal where brinco_rgd=?", brinco);
        }
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("@spec:AC-714 Falha ao persistir despesa de compra reverte também o animal no PostgreSQL")
    void falhaFinanceiraReverteCompra() {
        String brinco = "CR-" + java.util.UUID.randomUUID().toString().substring(0, 16);
        long animaisAntes = jdbc.queryForObject("select count(*) from animal", Long.class);
        long financeirosAntes = jdbc.queryForObject("select count(*) from transacao_financeira", Long.class);
        String restricao = "teste_falha_compra";
        try {
            jdbc.execute("alter table transacao_financeira add constraint " + restricao
                    + " check (descricao <> 'Compra do animal " + brinco + "')");
            var comando = new com.br.usecase.dto.RegistrarCompraAnimalCommand(brinco,
                    LocalDate.of(2020, 1, 1), com.br.core.domain.enums.Sexo.FEMEA,
                    com.br.core.domain.enums.Categoria.VACA, null, LocalDate.of(2025, 1, 10),
                    new java.math.BigDecimal("3200.00"));
            Throwable falha = org.assertj.core.api.Assertions.catchThrowable(() -> compra.executar(comando));
            assertThat(falha).hasRootCauseInstanceOf(org.postgresql.util.PSQLException.class);
            while (falha.getCause() != null) {
                falha = falha.getCause();
            }
            var erroSql = (org.postgresql.util.PSQLException) falha;
            assertThat(erroSql.getSQLState()).isEqualTo("23514");
            assertThat(erroSql.getServerErrorMessage()).isNotNull();
            assertThat(erroSql.getServerErrorMessage().getConstraint()).isEqualTo(restricao);
            assertThat(jdbc.queryForObject("select count(*) from animal where brinco_rgd=?", Long.class, brinco))
                    .isZero();
            assertThat(jdbc.queryForObject("select count(*) from animal", Long.class)).isEqualTo(animaisAntes);
            assertThat(jdbc.queryForObject("select count(*) from transacao_financeira", Long.class))
                    .isEqualTo(financeirosAntes);
        } finally {
            jdbc.execute("alter table transacao_financeira drop constraint if exists " + restricao);
            jdbc.update("delete from animal where brinco_rgd=?", brinco);
        }
    }

    @ParameterizedTest
    @CsvSource({"DESPESA,true", "RECEITA,true", "DESPESA,false", "RECEITA,false"})
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("@spec:AC-703 @spec:AC-704 PostgreSQL serializa confirmações concorrentes com transações HTTP independentes")
    void confirmaConcorrentemente(String tipo, boolean datasDiferentes) throws Exception {
        var id = inserirPendente(tipo);
        var antes = snapshot(id);
        String acao = tipo.equals("DESPESA") ? "pagar" : "receber";
        String dataA = "2025-01-11";
        String dataB = datasDiferentes ? "2025-01-12" : dataA;
        try (var executor = Executors.newFixedThreadPool(2)) {
            try (var bloqueio = jdbc.getDataSource().getConnection()) {
                bloqueio.setAutoCommit(false);
                try {
                    try (var stmt = bloqueio.prepareStatement("select id from transacao_financeira where id=? for update")) {
                        stmt.setObject(1, id);
                        try (var rs = stmt.executeQuery()) {
                            assertThat(rs.next()).isTrue();
                        }
                    }
                    var prontas = new CountDownLatch(2);
                    var iniciar = new CountDownLatch(1);
                    var primeira = executor.submit(() -> {
                        prontas.countDown();
                        assertThat(iniciar.await(5, TimeUnit.SECONDS)).isTrue();
                        return confirmarConcorrente(id, acao, dataA);
                    });
                    var segunda = executor.submit(() -> {
                        prontas.countDown();
                        assertThat(iniciar.await(5, TimeUnit.SECONDS)).isTrue();
                        return confirmarConcorrente(id, acao, dataB);
                    });
                    assertThat(prontas.await(5, TimeUnit.SECONDS)).isTrue();
                    iniciar.countDown();
                    aguardarLeiturasBloqueadas();
                    assertThat(primeira.isDone()).isFalse();
                    assertThat(segunda.isDone()).isFalse();
                    bloqueio.commit();
                    int statusA = primeira.get(10, TimeUnit.SECONDS);
                    int statusB = segunda.get(10, TimeUnit.SECONDS);
                    assertThat(List.of(statusA, statusB)).containsExactlyInAnyOrder(200, datasDiferentes ? 409 : 200);
                    var depois = snapshot(id);
                    assertThat(depois.get("situacao")).isEqualTo("EFETIVADO");
                    assertThat(depois.get("data_efetivacao"))
                            .isEqualTo(java.sql.Date.valueOf(LocalDate.parse(statusA == 200 ? dataA : dataB)));
                    assertThat(semEfetivacao(depois)).isEqualTo(semEfetivacao(antes));
                    assertThat(jdbc.queryForObject("select count(*) from transacao_financeira where id=?", Long.class, id)).isEqualTo(1);
                } finally {
                    // Libera o bloqueio também em falha, antes de aguardar o encerramento das threads.
                    bloqueio.rollback();
                }
            }
        } finally {
            jdbc.update("delete from transacao_financeira where id=?", id);
            jdbc.update("delete from animal where id=?", antes.get("centro_custo_id"));
        }
    }

    private int confirmarConcorrente(java.util.UUID id, String acao, String data) throws Exception {
        return mvc.perform(post("/api/v1/financeiro/lancamentos/{id}/" + acao, id)
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"versao\":0,\"dataEfetivacao\":\"" + data + "\"}"))
                .andReturn().getResponse().getStatus();
    }

    private void aguardarLeiturasBloqueadas() throws Exception { aguardarLeiturasBloqueadas(2); }

    private void aguardarLeiturasBloqueadas(int quantidade) throws Exception {
        long limite = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
        while (System.nanoTime() < limite) {
            Long bloqueadas = jdbc.queryForObject("""
                    select count(*) from pg_stat_activity
                    where datname=current_database() and wait_event_type='Lock'
                      and lower(ltrim(query)) like 'select%'
                      and query like '%transacao_financeira%'
                    """, Long.class);
            if (bloqueadas != null && bloqueadas >= quantidade) {
                return;
            }
            Thread.sleep(20);
        }
        throw new AssertionError("As duas consultas de confirmação deveriam aguardar o bloqueio da linha.");
    }

    @ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(booleans = {false, true})
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("@spec:AC-702 UNIQUE serializa cadastros concorrentes equivalentes ou conflitantes")
    void cadastrosConcorrentes(boolean diferentes) throws Exception {
        var chave = java.util.UUID.randomUUID();
        try (var executor = Executors.newFixedThreadPool(2)) {
            try (var ancora = jdbc.getDataSource().getConnection()) {
                ancora.setAutoCommit(false);
                try {
                    try (var stmt = ancora.prepareStatement("""
                            insert into transacao_financeira (id,tipo,data_transacao,valor,categoria,tipo_centro_custo,descricao,situacao,chave_operacao)
                            values (?, 'DESPESA','2025-01-10',1,'ENERGIA','GERAL','Âncora não confirmada','PENDENTE',?)
                            """)) {
                        stmt.setObject(1, java.util.UUID.randomUUID()); stmt.setObject(2, chave); stmt.executeUpdate();
                    }
                    var a = executor.submit(() -> mvc.perform(post("/api/v1/financeiro/lancamentos")
                            .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                            .content(cadastroFinanceiro(chave, "Energia", "100.00"))).andReturn().getResponse().getStatus());
                    var b = executor.submit(() -> mvc.perform(post("/api/v1/financeiro/lancamentos")
                            .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                            .content(cadastroFinanceiro(chave, "Energia", diferentes ? "101.00" : "100.0"))).andReturn().getResponse().getStatus());
                    long limite = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
                    long esperando = 0;
                    while (System.nanoTime() < limite) {
                        esperando = jdbc.queryForObject("""
                                select count(*) from pg_stat_activity where datname=current_database()
                                and wait_event_type='Lock' and lower(ltrim(query)) like 'insert into transacao_financeira%'
                                """, Long.class);
                        if (esperando >= 2) break;
                        Thread.sleep(20);
                    }
                    assertThat(esperando).isGreaterThanOrEqualTo(2);
                    assertThat(a.isDone()).isFalse(); assertThat(b.isDone()).isFalse();
                    ancora.rollback(); // A âncora nunca vira um cadastro real.
                    int statusA = a.get(10, TimeUnit.SECONDS);
                    int statusB = b.get(10, TimeUnit.SECONDS);
                    assertThat(List.of(statusA, statusB)).containsExactlyInAnyOrder(201, diferentes ? 409 : 200);
                    assertThat(jdbc.queryForObject("select count(*) from transacao_financeira where chave_operacao=?", Long.class, chave)).isEqualTo(1);
                    var id = idDaChave(chave);
                    assertThat(jdbc.queryForObject("select jsonb_array_length(historico_alteracoes) from transacao_financeira where id=?", Integer.class, id)).isEqualTo(1);
                    assertThat(jdbc.queryForObject("select valor from transacao_financeira where id=?", java.math.BigDecimal.class, id))
                            .isEqualByComparingTo(statusA == 201 || !diferentes ? "100.00" : "101.00");
                } finally { ancora.rollback(); }
            }
        } finally { jdbc.update("delete from transacao_financeira where chave_operacao=?", chave); }
    }

    @org.junit.jupiter.api.Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("@spec:AC-711 Correções concorrentes com a mesma versão não perdem alterações ou eventos")
    void correcoesConcorrentes() throws Exception {
        var id = inserirPendente("DESPESA");
        var antes = snapshot(id);
        try (var executor = Executors.newFixedThreadPool(2)) {
            try (var bloqueio = jdbc.getDataSource().getConnection()) {
                bloqueio.setAutoCommit(false);
                try {
                    try (var stmt = bloqueio.prepareStatement("select id from transacao_financeira where id=? for update")) {
                        stmt.setObject(1, id);
                        try (var rs = stmt.executeQuery()) { assertThat(rs.next()).isTrue(); }
                    }
                    var a = executor.submit(() -> corrigirConcorrente(id, "Primeira"));
                    var b = executor.submit(() -> corrigirConcorrente(id, "Segunda"));
                    aguardarLeiturasBloqueadas();
                    bloqueio.commit();
                    int statusA = a.get(10, TimeUnit.SECONDS);
                    int statusB = b.get(10, TimeUnit.SECONDS);
                    assertThat(List.of(statusA, statusB)).containsExactlyInAnyOrder(200, 409);
                    assertThat(snapshot(id).get("descricao")).isEqualTo(statusA == 200 ? "Primeira" : "Segunda");
                    assertThat(versao(id)).isEqualTo(1);
                    assertThat(jdbc.queryForObject("select jsonb_array_length(historico_alteracoes) from transacao_financeira where id=?", Integer.class, id)).isEqualTo(1);
                } finally { bloqueio.rollback(); }
            }
        } finally {
            jdbc.update("delete from transacao_financeira where id=?", id);
            jdbc.update("delete from animal where id=?", antes.get("centro_custo_id"));
        }
    }

    @org.junit.jupiter.api.Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("@spec:AC-711 Correção, pagamento e exclusão disputam a mesma versão")
    void mutacoesConcorrentes() throws Exception {
        var id = inserirPendente("DESPESA");
        var antes = snapshot(id);
        try (var executor = Executors.newFixedThreadPool(3)) {
            try (var bloqueio = jdbc.getDataSource().getConnection()) {
                bloqueio.setAutoCommit(false);
                try {
                    try (var stmt = bloqueio.prepareStatement("select id from transacao_financeira where id=? for update")) {
                        stmt.setObject(1, id);
                        try (var rs = stmt.executeQuery()) { assertThat(rs.next()).isTrue(); }
                    }
                    var a = executor.submit(() -> corrigirConcorrente(id, "Primeira"));
                    var b = executor.submit(() -> confirmarConcorrente(id, "pagar", "2025-01-11"));
                    var c = executor.submit(() -> mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/v1/financeiro/lancamentos/{id}", id)
                            .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"versao\":0,\"motivo\":\"Exclusão\"}")).andReturn().getResponse().getStatus());
                    aguardarLeiturasBloqueadas(3);
                    bloqueio.commit();
                    int statusA = a.get(10, TimeUnit.SECONDS);
                    int statusB = b.get(10, TimeUnit.SECONDS);
                    int statusC = c.get(10, TimeUnit.SECONDS);
                    var respostas = List.of(statusA, statusB, statusC);
                    assertThat(respostas).allMatch(status -> List.of(200, 204, 404, 409).contains(status));
                    assertThat(respostas.stream().filter(status -> status < 300).count()).isEqualTo(1);
                    var depois = snapshot(id);
                    assertThat(depois.get("situacao")).isEqualTo(statusB == 200 ? "EFETIVADO" : "PENDENTE");
                    assertThat(depois.get("excluido_em") != null).isEqualTo(statusC == 204);
                    assertThat(snapshot(id).get("descricao")).isEqualTo(statusA == 200 ? "Primeira" : antes.get("descricao"));
                    assertThat(versao(id)).isEqualTo(1);
                    assertThat(jdbc.queryForObject("select jsonb_array_length(historico_alteracoes) from transacao_financeira where id=?", Integer.class, id)).isEqualTo(1);
                } finally { bloqueio.rollback(); }
            }
        } finally {
            jdbc.update("delete from transacao_financeira where id=?", id);
            jdbc.update("delete from animal where id=?", antes.get("centro_custo_id"));
        }
    }

    @org.junit.jupiter.api.Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("@spec:AC-711 Falha na gravação da auditoria reverte a correção inteira")
    void falhaDeAuditoriaReverteCorrecao() throws Exception {
        var id = inserirPendente("DESPESA");
        var antes = snapshot(id);
        try {
            jdbc.execute("alter table transacao_financeira add constraint teste_falha_auditoria "
                    + "check (id <> '" + id + "' or jsonb_array_length(historico_alteracoes) = 0)");
            String descricao = "Correção da descrição";
            var pedido = patch("/api/v1/financeiro/lancamentos/{id}", id)
                    .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"versao\":0,\"motivo\":\"Ajuste\",\"descricao\":\"" + descricao + "\"}");
            Exception falha;
            try {
                falha = mvc.perform(pedido).andReturn().getResolvedException();
            } catch (jakarta.servlet.ServletException erro) {
                falha = erro;
            }
            assertThat(falha).isNotNull();
            Throwable causa = falha;
            while (causa != null && !(causa instanceof org.postgresql.util.PSQLException)) {
                causa = causa.getCause();
            }
            assertThat(causa).isInstanceOfSatisfying(org.postgresql.util.PSQLException.class, erro -> {
                assertThat(erro.getSQLState()).isEqualTo("23514");
                assertThat(erro.getServerErrorMessage()).isNotNull();
                assertThat(erro.getServerErrorMessage().getConstraint()).isEqualTo("teste_falha_auditoria");
            });
            assertThat(snapshot(id)).isEqualTo(antes);

            jdbc.execute("alter table transacao_financeira drop constraint teste_falha_auditoria");
            mvc.perform(pedido).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
            assertThat(snapshot(id).get("descricao")).isEqualTo(descricao);
            assertThat(versao(id)).isEqualTo(((Number) antes.get("versao")).longValue() + 1);
            assertThat(jdbc.queryForObject("select jsonb_array_length(historico_alteracoes) from transacao_financeira where id=?",
                    Integer.class, id)).isEqualTo(1);
        } finally {
            jdbc.execute("alter table transacao_financeira drop constraint if exists teste_falha_auditoria");
            jdbc.update("delete from transacao_financeira where id=?", id);
            jdbc.update("delete from animal where id=?", antes.get("centro_custo_id"));
        }
    }

    private int corrigirConcorrente(java.util.UUID id, String descricao) throws Exception {
        return mvc.perform(patch("/api/v1/financeiro/lancamentos/{id}", id)
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"versao\":0,\"motivo\":\"Ajuste\",\"descricao\":\"" + descricao + "\"}"))
                .andReturn().getResponse().getStatus();
    }

    @org.junit.jupiter.api.Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("@spec:AC-711 @Version impede sobrescrita com entidade JPA desatualizada")
    void controleOtimistaJpa() {
        var id = inserirPendente("DESPESA");
        var antes = snapshot(id);
        try (var a = entityManagerFactory.createEntityManager(); var b = entityManagerFactory.createEntityManager()) {
            a.getTransaction().begin();
            try {
                var antigo = a.find(com.br.infra.persistence.entity.DespesaEntity.class, id);
                b.getTransaction().begin();
                var atual = b.find(com.br.infra.persistence.entity.DespesaEntity.class, id);
                atual.definirDadosFinanceiros("Atualização vencedora", "PENDENTE", atual.getDataVencimento(), null);
                b.getTransaction().commit();
                antigo.definirDadosFinanceiros("Atualização obsoleta", "PENDENTE", antigo.getDataVencimento(), null);
                assertThat(org.assertj.core.api.Assertions.catchThrowable(a::flush))
                        .isInstanceOf(jakarta.persistence.OptimisticLockException.class);
            } finally {
                if (a.getTransaction().isActive()) a.getTransaction().rollback();
                if (b.getTransaction().isActive()) b.getTransaction().rollback();
            }
            assertThat(snapshot(id).get("descricao")).isEqualTo("Atualização vencedora");
            assertThat(versao(id)).isEqualTo(1);
        } finally {
            jdbc.update("delete from transacao_financeira where id=?", id);
            jdbc.update("delete from animal where id=?", antes.get("centro_custo_id"));
        }
    }
}
