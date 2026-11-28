package com.br.infra.financeiro;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.jayway.jsonpath.JsonPath;
import org.mockito.MockedStatic;
import org.mockito.MockMakers;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import com.br.core.domain.enums.TipoDeCusto;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.comparesEqualTo;
import static org.mockito.Mockito.CALLS_REAL_METHODS;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.withSettings;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Transactional
public class FinanceiroHttpTest {
    private static final String URL = "/api/v1/financeiro/lancamentos";
    private static final String URL_PENDENCIAS = "/api/v1/financeiro/pendencias";
    private static final String URL_RESUMO = "/api/v1/financeiro/resumo";
    @MockitoBean(name = "relogioFinanceiro")
    private Clock relogioFinanceiro;

    private final WebApplicationContext context;
    protected final JdbcTemplate jdbc;
    private final EntityManager entityManager;
    protected MockMvc mvc;
    protected String token;

    @Autowired
    public FinanceiroHttpTest(WebApplicationContext context, JdbcTemplate jdbc, EntityManager entityManager) {
        this.context = context;
        this.jdbc = jdbc;
        this.entityManager = entityManager;
    }

    @BeforeEach
    void configurar() {
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity()).build();
        token = token(Instant.now().plusSeconds(300));
    }

    @ParameterizedTest
    @CsvSource({"DESPESA,pagar", "RECEITA,receber"})
    @DisplayName("@spec:AC-703 API confirma integralmente preservando todos os atributos e a origem operacional")
    void confirmaIntegralmente(String tipo, String acao) throws Exception {
        UUID id = inserirPendente(tipo);
        var antes = snapshot(id);
        mvc.perform(post(URL + "/{id}/" + acao, id).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id.toString()))
                .andExpect(jsonPath("$.situacao").value("EFETIVADO"))
                .andExpect(jsonPath("$.dataEfetivacao").value("2025-01-11"))
                .andExpect(jsonPath("$.valor").value(100.00));
        entityManager.flush();
        entityManager.clear();
        mvc.perform(get(URL + "/{id}", id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.situacao").value("EFETIVADO"))
                .andExpect(jsonPath("$.dataEfetivacao").value("2025-01-11"));
        var depois = snapshot(id);
        assertThat(((Number) depois.get("versao")).longValue()).isEqualTo(((Number) antes.get("versao")).longValue() + 1);
        assertThat(depois.get("historico_alteracoes")).isNotEqualTo(antes.get("historico_alteracoes"));
        assertThat(depois.get("situacao")).isEqualTo("EFETIVADO");
        assertThat(depois.get("data_efetivacao")).isEqualTo(java.sql.Date.valueOf("2025-01-11"));
        assertThat(semEfetivacao(depois)).isEqualTo(semEfetivacao(antes));
    }

    @ParameterizedTest
    @CsvSource({"DESPESA,pagar", "RECEITA,receber"})
    @DisplayName("@spec:AC-704 Mesma data retorna 200; outra data retorna 409 sem alterar o lançamento efetivado")
    void repeteConfirmacao(String tipo, String acao) throws Exception {
        UUID id = inserirPendente(tipo);
        String primeira = confirmar(id, acao, "{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\"}", 200);
        entityManager.flush();
        var antes = snapshot(id);
        String repetida = confirmar(id, acao, "{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\"}", 200);
        assertThat(repetida).isEqualTo(primeira);
        confirmar(id, acao, "{\"versao\":0,\"dataEfetivacao\":\"2025-01-12\"}", 409);
        assertThat(snapshot(id)).isEqualTo(antes);
    }

    @ParameterizedTest
    @CsvSource({"DESPESA,receber,PENDENTE", "RECEITA,pagar,PENDENTE",
            "DESPESA,receber,EFETIVADO", "RECEITA,pagar,EFETIVADO"})
    @DisplayName("@spec:AC-704 Tipo incompatível retorna 409 antes de qualquer alteração")
    void rejeitaConfirmacaoDeTipoErrado(String tipo, String acao, String situacao) throws Exception {
        UUID id = inserirPendente(tipo);
        if (situacao.equals("EFETIVADO")) {
            jdbc.update("update transacao_financeira set situacao='EFETIVADO', data_efetivacao='2025-01-11' where id=?", id);
        }
        var antes = snapshot(id);
        confirmar(id, acao, "{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\"}", 409);
        assertThat(snapshot(id)).isEqualTo(antes);
    }

    @ParameterizedTest
    @MethodSource("confirmacoesInvalidas")
    @DisplayName("@spec:AC-703 API rejeita data inválida e campos de pagamento parcial sem alterar nenhum dado")
    void rejeitaConfirmacaoInvalida(String tipo, String acao, String payload) throws Exception {
        UUID id = inserirPendente(tipo);
        var antes = snapshot(id);
        confirmar(id, acao, payload, 400);
        assertThat(snapshot(id)).isEqualTo(antes);
    }

    static Stream<org.junit.jupiter.params.provider.Arguments> confirmacoesInvalidas() {
        return Stream.of("DESPESA", "RECEITA").flatMap(tipo -> Stream.of(
                "{}", "{\"versao\":0,\"dataEfetivacao\":null}", "{\"versao\":0,\"dataEfetivacao\":\"inválida\"}",
                "{\"versao\":0,\"dataEfetivacao\":\"2025-02-30\"}",
                "{\"versao\":0,\"dataEfetivacao\":\"" + LocalDate.now(ZoneId.of("America/Bahia")).plusDays(2) + "\"}",
                "{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\",\"valor\":50.00}",
                "{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\",\"valorPago\":50.00}",
                "{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\",\"valorParcial\":1}"
        ).map(body -> org.junit.jupiter.params.provider.Arguments.of(tipo, tipo.equals("DESPESA") ? "pagar" : "receber", body)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"pagar", "receber"})
    @DisplayName("@spec:AC-703 Confirmação de UUID inexistente é 404 e UUID inválido é 400")
    void confirmaUuidInexistenteOuInvalido(String acao) throws Exception {
        confirmar(UUID.randomUUID(), acao, "{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\"}", 404);
        mvc.perform(post(URL + "/inválido/" + acao).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\"}"))
                .andExpect(status().isBadRequest());
    }

    @ParameterizedTest
    @CsvSource({"DESPESA,pagar", "RECEITA,receber"})
    @DisplayName("@spec:AC-703 Confirmação exige JWT válido sem alteração não autorizada")
    void protegeConfirmacao(String tipo, String acao) throws Exception {
        UUID id = inserirPendente(tipo);
        var antes = snapshot(id);
        for (String credencial : new String[]{null, "inválido", token(Instant.now().minusSeconds(60))}) {
            var request = post(URL + "/{id}/" + acao, id).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\"}");
            if (credencial != null) {
                request.header("Authorization", "Bearer " + credencial);
            }
            mvc.perform(request).andExpect(status().isUnauthorized());
        }
        assertThat(snapshot(id)).isEqualTo(antes);
    }

    protected UUID inserirPendente(String tipo) {
        UUID centro = UUID.randomUUID();
        jdbc.update("""
                insert into animal (id, brinco_rgd, data_nascimento, sexo, categoria_atual, status, origem)
                values (?, ?, '2020-01-01', 'FEMEA', 'VACA', 'ATIVO', 'COMPRA')
                """, centro, "CONF-" + centro);
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into transacao_financeira
                (id,tipo,data_transacao,valor,categoria,centro_custo_id,tipo_centro_custo,descricao,situacao,
                 data_vencimento,origem_tipo,origem_id)
                values (?,?, '2025-01-10',100.00,?,?,'ANIMAL','Confirmação integral','PENDENTE', '2025-01-15',?,?)
                """, id, tipo, tipo.equals("DESPESA") ? "COMPRA_ANIMAL" : "VENDA_LEITE", centro,
                tipo.equals("DESPESA") ? "COMPRA_ANIMAL" : "VENDA", centro);
        return id;
    }

    protected Map<String, Object> snapshot(UUID id) {
        var resultado = jdbc.queryForMap("select * from transacao_financeira where id=?", id);
        // H2 retorna JSON como byte[]; comparar seu conteúdo, não identidade do array.
        resultado.put("historico_alteracoes", jdbc.queryForObject(
                "select historico_alteracoes from transacao_financeira where id=?", String.class, id));
        return resultado;
    }

    protected Map<String, Object> semEfetivacao(Map<String, Object> original) {
        var copia = new LinkedHashMap<>(original);
        copia.remove("situacao");
        copia.remove("data_efetivacao");
        copia.remove("versao"); copia.remove("historico_alteracoes");
        copia.remove("atualizado_em"); copia.remove("atualizado_por");
        return copia;
    }

    private String confirmar(UUID id, String acao, String payload, int statusEsperado) throws Exception {
        return mvc.perform(post(URL + "/{id}/" + acao, id).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().is(statusEsperado)).andReturn().getResponse().getContentAsString();
    }

    @ParameterizedTest
    @CsvSource({"DESPESA,ENERGIA,PENDENTE", "RECEITA,VENDA_LEITE,PENDENTE",
            "DESPESA,ENERGIA,EFETIVADO", "RECEITA,VENDA_LEITE,EFETIVADO"})
    @DisplayName("@spec:AC-700 API autenticada cadastra e consulta receita/despesa com dados preservados")
    void cadastraEConsulta(String tipo, String categoria, String situacao) throws Exception {
        String efetivacao = situacao.equals("EFETIVADO") ? "\"2025-01-11\"" : "null";
        String body = payload(tipo, categoria, situacao, efetivacao, "GERAL", "null");
        var criacao = mvc.perform(post(URL).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNotEmpty())
                .andExpect(jsonPath("$.descricao").value("Operação financeira"))
                .andExpect(jsonPath("$.tipo").value(tipo))
                .andExpect(jsonPath("$.categoria").value(categoria))
                .andExpect(jsonPath("$.situacao").value(situacao))
                .andExpect(jsonPath("$.valor").value(150.50))
                .andExpect(jsonPath("$.dataReferencia").value("2025-01-10"))
                .andExpect(jsonPath("$.dataVencimento").value("2025-01-15"))
                .andExpect(jsonPath("$.tipoDeCusto").value("GERAL"))
                .andReturn();
        String resposta = criacao.getResponse().getContentAsString();
        entityManager.flush();
        entityManager.clear();
        UUID id = jdbc.queryForObject("select id from transacao_financeira where descricao = ?", UUID.class, "Operação financeira");
        assertThat(criacao.getResponse().getHeader("Location")).isEqualTo(URL + "/" + id);
        mvc.perform(get(URL + "/{id}", id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(content().json(resposta));
        assertThat(jdbc.queryForObject("select count(*) from transacao_financeira", Long.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select origem_tipo from transacao_financeira where id = ?", String.class, id)).isNull();
        assertThat(jdbc.queryForObject("select origem_id from transacao_financeira where id = ?", UUID.class, id)).isNull();
    }

    @ParameterizedTest
    @EnumSource(value = TipoDeCusto.class, names = {"ANIMAL", "LOTE", "PASTO"})
    @DisplayName("@spec:AC-701 Cadastro aceita centro existente consultando os repositórios reais")
    void cadastraComCentroExistente(TipoDeCusto centro) throws Exception {
        UUID id = UUID.randomUUID();
        switch (centro) {
            case ANIMAL -> jdbc.update("""
                    insert into animal (id, brinco_rgd, data_nascimento, sexo, categoria_atual, status, origem)
                    values (?, ?, '2020-01-01', 'FEMEA', 'VACA', 'ATIVO', 'COMPRA')
                    """, id, "FIN-" + id);
            case LOTE -> jdbc.update("""
                    insert into lote (id, nome, fase_lote, data_formacao) values (?, 'Lote financeiro', 'RECRIA', '2025-01-01')
                    """, id);
            case PASTO -> jdbc.update("""
                    insert into pasto (id, nome, area_hectares, capacidade_suporte_ua, status_atual)
                    values (?, 'Pasto financeiro', 10, 2, 'DESCANSO')
                    """, id);
            default -> throw new AssertionError(centro);
        }
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content(payload("DESPESA", "ENERGIA", "PENDENTE", "null", centro.name(), "\"" + id + "\"")))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.referenciaId").value(id.toString()))
                .andExpect(jsonPath("$.tipoDeCusto").value(centro.name()));
    }

    @ParameterizedTest
    @EnumSource(value = TipoDeCusto.class, names = {"ANIMAL", "LOTE", "PASTO"})
    @DisplayName("@spec:AC-701 Centro inexistente retorna 400 sem criar lançamento")
    void rejeitaCentroInexistente(TipoDeCusto centro) throws Exception {
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content(payload("DESPESA", "ENERGIA", "PENDENTE", "null", centro.name(), "\"" + UUID.randomUUID() + "\"")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400));
        assertThat(jdbc.queryForObject("select count(*) from transacao_financeira", Long.class)).isZero();
    }

    @ParameterizedTest
    @MethodSource("payloadsInvalidos")
    @DisplayName("@spec:AC-701 API rejeita valores, categorias, datas e centros inválidos sem persistir")
    void rejeitaPayloadInvalido(String body) throws Exception {
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400));
        assertThat(jdbc.queryForObject("select count(*) from transacao_financeira", Long.class)).isZero();
    }

    static Stream<String> payloadsInvalidos() {
        String valido = payload("DESPESA", "ENERGIA", "PENDENTE", "null", "GERAL", "null");
        return Stream.of(
                valido.replace("150.50", "null"), valido.replace("150.50", "0"),
                valido.replace("150.50", "-1"), valido.replace("150.50", "10000000000.00"),
                valido.replace("150.50", "1.001"), valido.replace("150.50", "\"inválido\""),
                valido.replace("ENERGIA", "VENDA_LEITE"), valido.replace("ENERGIA", "INVALIDA"),
                valido.replace("DESPESA", "INVALIDO"), valido.replace("PENDENTE", "INVALIDA"),
                valido.replace("\"2025-01-10\"", "null"), valido.replace("2025-01-10", "data-inválida"),
                valido.replace("Operação financeira", "  "), valido.replace("\"categoria\":\"ENERGIA\"", "\"categoria\":null"),
                valido.replace("\"situacao\":\"PENDENTE\"", "\"situacao\":null"),
                payload("DESPESA", "ENERGIA", "EFETIVADO", "null", "GERAL", "null"),
                payload("DESPESA", "ENERGIA", "PENDENTE", "\"2025-01-11\"", "GERAL", "null"),
                payload("DESPESA", "ENERGIA", "EFETIVADO", "\"" + LocalDate.now(ZoneId.of("America/Bahia")).plusDays(2) + "\"", "GERAL", "null"),
                payload("DESPESA", "ENERGIA", "PENDENTE", "null", "GERAL", "\"" + UUID.randomUUID() + "\""),
                payload("DESPESA", "ENERGIA", "PENDENTE", "null", "ANIMAL", "null"),
                valido.replace("\"tipoDeCusto\":\"GERAL\"", "\"tipoDeCusto\":null"),
                valido.replace("\"referenciaId\":null", "\"referenciaId\":\"inválido\""),
                "{}", "{"
        );
    }

    @Test
    @DisplayName("@spec:AC-700 UUID e origem enviados pelo cliente não definem a identidade ou origem persistida")
    void clienteNaoDefineIdentidadeOuOrigem() throws Exception {
        UUID idCliente = UUID.randomUUID();
        String body = payload("RECEITA", "VENDA_ANIMAIS", "PENDENTE", "null", "GERAL", "null")
                .replace("{", "{\"id\":\"" + idCliente + "\",\"origemTipo\":\"VENDA\",\"origemId\":\"" + idCliente + "\",");
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated());
        entityManager.flush();
        UUID id = jdbc.queryForObject("select id from transacao_financeira", UUID.class);
        assertThat(id).isNotEqualTo(idCliente);
        assertThat(jdbc.queryForObject("select origem_tipo from transacao_financeira", String.class)).isNull();
        assertThat(jdbc.queryForObject("select origem_id from transacao_financeira", UUID.class)).isNull();
    }

    @Test
    @DisplayName("@spec:AC-700 GET de lançamento ausente retorna erro 404 no contrato global")
    void consultaInexistente() throws Exception {
        mvc.perform(get(URL + "/{id}", UUID.randomUUID()).header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.mensagem").value("Lançamento financeiro não encontrado."));
    }

    @Test
    @DisplayName("@spec:AC-701 GET com UUID inválido retorna 400")
    void consultaUuidInvalido() throws Exception {
        mvc.perform(get(URL + "/inválido").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }

    @ParameterizedTest
    @ValueSource(strings = {"ausente", "invalido", "expirado"})
    @DisplayName("@spec:AC-700 Ambos os endpoints exigem JWT válido, sem persistência indevida")
    void exigeAutenticacao(String modo) throws Exception {
        var post = post(URL).contentType(MediaType.APPLICATION_JSON)
                .content(payload("DESPESA", "ENERGIA", "PENDENTE", "null", "GERAL", "null"));
        var get = get(URL + "/{id}", UUID.randomUUID());
        if (!modo.equals("ausente")) {
            String credencial = modo.equals("invalido") ? "inválido" : token(Instant.now().minusSeconds(60));
            post.header("Authorization", "Bearer " + credencial);
            get.header("Authorization", "Bearer " + credencial);
        }
        mvc.perform(post).andExpect(status().isUnauthorized());
        mvc.perform(get).andExpect(status().isUnauthorized());
        assertThat(jdbc.queryForObject("select count(*) from transacao_financeira", Long.class)).isZero();
    }

    private static String payload(String tipo, String categoria, String situacao, String efetivacao, String centro, String id) {
        return """
                {"chaveOperacao":"%s","tipo":"%s","descricao":"  Operação financeira  ","valor":150.50,"categoria":"%s",
                 "dataReferencia":"2025-01-10","dataVencimento":"2025-01-15","situacao":"%s",
                 "dataEfetivacao":%s,"tipoDeCusto":"%s","referenciaId":%s}
                """.formatted(UUID.randomUUID(), tipo, categoria, situacao, efetivacao, centro, id);
    }

    private static String token(Instant expiracao) {
        return JWT.create().withIssuer("sistemajcb-auth").withSubject("dono").withExpiresAt(expiracao)
                .sign(Algorithm.HMAC256("test-secret"));
    }

    @Test
    @DisplayName("@spec:AC-702 Cadastro idempotente conserva conteúdo original após correção e detecta conflito")
    void idempotenciaAposCorrecao() throws Exception {
        UUID chave = UUID.randomUUID();
        String body = cadastroFinanceiro(chave, "  Energia  ", "100.0");
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.criadoPor").value("USUARIO:dono"));
        UUID id = idDaChave(chave);
        long versao = versao(id);
        mvc.perform(patch(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"versao\":" + versao + ",\"motivo\":\"Ajuste\",\"descricao\":\"Corrigida\",\"valor\":120}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.descricao").value("Corrigida"));
        var antes = snapshot(id);
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content(cadastroFinanceiro(chave, "Energia", "100.00")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id.toString()))
                .andExpect(jsonPath("$.valor").value(120));
        assertThat(snapshot(id)).isEqualTo(antes);
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content(cadastroFinanceiro(chave, "Energia", "101.00")))
                .andExpect(status().isConflict());
        assertThat(snapshot(id)).isEqualTo(antes);
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content(cadastroFinanceiro(UUID.randomUUID(), "Energia", "100.00")))
                .andExpect(status().isCreated());
        assertThat(jdbc.queryForObject("select count(*) from transacao_financeira", Long.class)).isEqualTo(2);
        mvc.perform(get(URL + "/{id}/historico", id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].acao").value("CADASTRO"))
                .andExpect(jsonPath("$[0].depois.descricao").value("Energia"))
                .andExpect(jsonPath("$[1].acao").value("CORRECAO"))
                .andExpect(jsonPath("$[1].motivo").value("Ajuste"))
                .andExpect(jsonPath("$[1].antes.valor").value(100))
                .andExpect(jsonPath("$[1].depois.valor").value(120));
    }

    @Test
    @DisplayName("@spec:AC-711 Exclusão é lógica, idempotente e histórico permanece consultável")
    void excluiSemApagarEReenviaCadastro() throws Exception {
        UUID chave = UUID.randomUUID();
        String body = cadastroFinanceiro(chave, "Energia", "100");
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated());
        UUID id = idDaChave(chave);
        long versao = versao(id);
        mvc.perform(delete(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"versao\":" + versao + ",\"motivo\":\"Duplicado\"}"))
                .andExpect(status().isNoContent());
        var excluido = snapshot(id);
        assertThat(excluido.get("excluido_em")).isNotNull();
        mvc.perform(delete(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"versao\":0,\"motivo\":\"Repetição\"}"))
                .andExpect(status().isNoContent());
        assertThat(snapshot(id)).isEqualTo(excluido);
        mvc.perform(get(URL + "/{id}", id).header("Authorization", "Bearer " + token)).andExpect(status().isNotFound());
        mvc.perform(get(URL + "/{id}/historico", id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[1].acao").value("EXCLUSAO"));
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.excluidoEm").isNotEmpty());
        assertThat(snapshot(id)).isEqualTo(excluido);
        mvc.perform(patch(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"versao\":" + versao(id) + ",\"motivo\":\"Tentar editar\",\"valor\":20}"))
                .andExpect(status().isConflict());
        confirmar(id, "pagar", "{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\"}", 409);
        assertThat(snapshot(id)).isEqualTo(excluido);
    }

    @ParameterizedTest
    @EnumSource(value = TipoDeCusto.class, names = {"ANIMAL", "LOTE", "PASTO"})
    @DisplayName("@spec:AC-713 Exclusão remove despesas de páginas, centros, existência e somatórios")
    void excluidosForaDosIndicadores(TipoDeCusto centro) throws Exception {
        UUID id = inserirPendente("DESPESA");
        jdbc.update("update transacao_financeira set tipo_centro_custo=? where id=?", centro.name(), id);
        var antes = snapshot(id);
        mvc.perform(delete(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"versao\":0,\"motivo\":\"Conta cancelada\"}"))
                .andExpect(status().isNoContent());
        var repo = context.getBean(com.br.core.domain.repository.DespesaRepository.class);
        UUID referencia = (UUID) antes.get("centro_custo_id");
        assertThat(repo.buscarPorAnimal(referencia)).isEmpty();
        assertThat(repo.buscarPorLote(referencia)).isEmpty();
        assertThat(repo.existePorAnimalId(referencia)).isFalse();
        assertThat(repo.buscarTodosPaginado(0, 20).totalElementos()).isZero();
        assertThat(repo.buscarPorPeriodo(LocalDate.of(2025, 1, 1), LocalDate.of(2025, 1, 31))).isEmpty();
        assertThat(repo.somarDespesasNoPeriodo(LocalDate.of(2025, 1, 1), LocalDate.of(2025, 1, 31))).isZero();
        assertThat(semEfetivacao(snapshot(id)).get("valor")).isEqualTo(antes.get("valor"));
    }

    @Test
    @DisplayName("@spec:AC-704 @spec:AC-711 Confirmação com versão anterior é idempotente e pode ser desfeita por correção")
    void confirmaVersionadoEDesfaz() throws Exception {
        UUID id = inserirPendente("DESPESA");
        confirmar(id, "pagar", "{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\"}", 200);
        var confirmado = snapshot(id);
        confirmar(id, "pagar", "{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\"}", 200);
        assertThat(snapshot(id)).isEqualTo(confirmado);
        mvc.perform(patch(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"versao\":" + versao(id) + ",\"motivo\":\"Data incorreta\",\"situacao\":\"PENDENTE\",\"dataEfetivacao\":null,\"dataVencimento\":null}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.situacao").value("PENDENTE"))
                .andExpect(jsonPath("$.dataEfetivacao").isEmpty()).andExpect(jsonPath("$.dataVencimento").isEmpty());
        var corrigido = snapshot(id);
        confirmar(id, "pagar", "{\"versao\":0,\"dataEfetivacao\":\"2025-01-11\"}", 409);
        assertThat(snapshot(id)).isEqualTo(corrigido);
    }

    @Test
    @DisplayName("@spec:AC-711 PATCH inválido e versão antiga não alteram dados ou histórico")
    void correcoesInvalidasNaoAlteram() throws Exception {
        UUID id = inserirPendente("DESPESA");
        var antes = snapshot(id);
        for (String campos : new String[]{"\"valor\":0", "\"descricao\":null", "\"categoria\":\"VENDA_LEITE\"",
                "\"tipo\":\"RECEITA\"", "\"autor\":\"falso\"", "\"motivo\":\" \"",
                "\"tipoDeCusto\":\"PASTO\",\"referenciaId\":\"" + UUID.randomUUID() + "\""}) {
            mvc.perform(patch(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"versao\":0,\"motivo\":\"Ajuste\"," + campos + "}"))
                    .andExpect(status().isBadRequest());
            assertThat(snapshot(id)).isEqualTo(antes);
        }
        mvc.perform(patch(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"versao\":10,\"motivo\":\"Ajuste\",\"valor\":20}"))
                .andExpect(status().isConflict());
        assertThat(snapshot(id)).isEqualTo(antes);
    }

    @Test
    @DisplayName("@spec:AC-711 Novos endpoints exigem JWT e UUID existente")
    void protegeAlteracoesEHistorico() throws Exception {
        UUID id = UUID.randomUUID();
        mvc.perform(patch(URL + "/{id}", id).contentType(MediaType.APPLICATION_JSON)
                .content("{\"versao\":0,\"motivo\":\"Ajuste\"}")).andExpect(status().isUnauthorized());
        mvc.perform(delete(URL + "/{id}", id).contentType(MediaType.APPLICATION_JSON)
                .content("{\"versao\":0,\"motivo\":\"Ajuste\"}")).andExpect(status().isUnauthorized());
        mvc.perform(get(URL + "/{id}/historico", id)).andExpect(status().isUnauthorized());
        mvc.perform(get(URL + "/{id}/historico", id).header("Authorization", "Bearer " + token)).andExpect(status().isNotFound());
        mvc.perform(patch(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"versao\":0,\"motivo\":\"Ajuste\",\"valor\":20}")).andExpect(status().isNotFound());
        mvc.perform(delete(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"versao\":0,\"motivo\":\"Ajuste\"}")).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("@spec:AC-702 @spec:AC-704 @spec:AC-711 Chave e versões são obrigatórias nos novos contratos")
    void exigeChaveEVersao() throws Exception {
        String semChave = cadastroFinanceiro(UUID.randomUUID(), "Energia", "100")
                .replaceAll("\"chaveOperacao\":\"[^\"]+\",", "");
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(semChave))
                .andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("select count(*) from transacao_financeira", Long.class)).isZero();
        UUID id = inserirPendente("DESPESA");
        var antes = snapshot(id);
        confirmar(id, "pagar", "{\"dataEfetivacao\":\"2025-01-11\"}", 400);
        mvc.perform(patch(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"motivo\":\"Ajuste\",\"valor\":20}")).andExpect(status().isBadRequest());
        mvc.perform(delete(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"motivo\":\"Ajuste\"}")).andExpect(status().isBadRequest());
        assertThat(snapshot(id)).isEqualTo(antes);
    }

    protected String cadastroFinanceiro(UUID chave, String descricao, String valor) {
        return "{\"chaveOperacao\":\"" + chave + "\",\"tipo\":\"DESPESA\",\"descricao\":\"" + descricao
                + "\",\"valor\":" + valor + ",\"categoria\":\"ENERGIA\",\"dataReferencia\":\"2025-01-10\",\"situacao\":\"PENDENTE\",\"tipoDeCusto\":\"GERAL\"}";
    }

    protected UUID idDaChave(UUID chave) { return jdbc.queryForObject("select id from transacao_financeira where chave_operacao=?", UUID.class, chave); }
    protected long versao(UUID id) { return jdbc.queryForObject("select versao from transacao_financeira where id=?", Long.class, id); }

    @Test
    @DisplayName("@spec:AC-713 @spec:AC-714 Excluir animal preserva despesa de compra e audita motivo e autor")
    void excluirAnimalPreservaFinanceiro() throws Exception {
        var compra = context.getBean(com.br.usecase.manejo.RegistrarCompraAnimalUseCase.class);
        UUID animal = compra.executar(new com.br.usecase.dto.RegistrarCompraAnimalCommand(
                "FIN25-" + UUID.randomUUID(), LocalDate.of(2020, 1, 1), com.br.core.domain.enums.Sexo.FEMEA,
                com.br.core.domain.enums.Categoria.VACA, null, LocalDate.of(2025, 1, 10), new java.math.BigDecimal("100")));
        entityManager.flush();
        UUID id = jdbc.queryForObject("select id from transacao_financeira where centro_custo_id=?", UUID.class, animal);
        var antes = snapshot(id);
        mvc.perform(get(URL + "/{id}/historico", id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].autor").value("INTERNO:SISTEMA"));
        mvc.perform(delete("/api/v1/animais/{id}", animal).header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
        entityManager.flush(); entityManager.clear();
        assertThat(jdbc.queryForObject("select count(*) from animal where id=?", Long.class, animal)).isZero();
        var depois = snapshot(id);
        assertThat(depois.get("excluido_em")).isNotNull();
        assertThat(depois.get("valor")).isEqualTo(antes.get("valor"));
        assertThat(depois.get("centro_custo_id")).isEqualTo(animal);
        assertThat(depois.get("origem_id")).isEqualTo(animal);
        assertThat(depois.get("origem_tipo")).isEqualTo("COMPRA_ANIMAL");
        mvc.perform(get(URL + "/{id}/historico", id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[1].autor").value("USUARIO:dono"))
                .andExpect(jsonPath("$[1].motivo").value("Exclusão do animal " + animal));
        assertThat(context.getBean(com.br.core.domain.repository.DespesaRepository.class).existePorAnimalId(animal)).isFalse();
    }

    @Test
    @DisplayName("@spec:AC-715 Receita manual não altera animal nem lote; venda não cria receita automática")
    void vendaPermaneceSeparada() throws Exception {
        var compra = context.getBean(com.br.usecase.manejo.RegistrarCompraAnimalUseCase.class);
        UUID lote = UUID.randomUUID();
        jdbc.update("insert into lote (id,nome,fase_lote,data_formacao) values (?,?,'RECRIA','2020-01-01')", lote, "LOT25-" + lote);
        UUID animal = compra.executar(new com.br.usecase.dto.RegistrarCompraAnimalCommand(
                "VEN25-" + UUID.randomUUID(), LocalDate.of(2020, 1, 1), com.br.core.domain.enums.Sexo.FEMEA,
                com.br.core.domain.enums.Categoria.VACA, lote, null, null));
        entityManager.flush();
        var antes = jdbc.queryForMap("select * from animal where id=?", animal);
        var loteAntes = jdbc.queryForMap("select * from lote where id=?", lote);
        String receita = cadastroFinanceiro(UUID.randomUUID(), "Venda manual", "100")
                .replace("\"DESPESA\"", "\"RECEITA\"").replace("\"ENERGIA\"", "\"VENDA_ANIMAIS\"");
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(receita))
                .andExpect(status().isCreated());
        assertThat(jdbc.queryForMap("select * from animal where id=?", animal)).isEqualTo(antes);
        assertThat(jdbc.queryForMap("select * from lote where id=?", lote)).isEqualTo(loteAntes);
        context.getBean(com.br.usecase.manejo.RegistrarVendaAnimalUseCase.class).executar(
                new com.br.usecase.dto.RegistrarVendaCommand(animal, LocalDate.of(2025, 1, 10),
                        com.br.core.domain.enums.ModalidadeVenda.POR_CABECA, 300.0, null, new java.math.BigDecimal("100")));
        entityManager.flush();
        assertThat(jdbc.queryForObject("select count(*) from transacao_financeira", Long.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select status from animal where id=?", String.class, animal)).isEqualTo("VENDIDO");
        assertThat(jdbc.queryForObject("select lote_atual_id from animal where id=?", UUID.class, animal)).isNull();
        assertThat(jdbc.queryForMap("select * from lote where id=?", lote)).isEqualTo(loteAntes);
    }

    @ParameterizedTest
    @EnumSource(value = TipoDeCusto.class, names = {"ANIMAL", "LOTE", "PASTO"})
    @DisplayName("@spec:AC-711 Correção valida e persiste centro existente sem alterar tipo, identidade ou chave")
    void corrigeCentroExistente(TipoDeCusto centro) throws Exception {
        UUID referencia = UUID.randomUUID();
        switch (centro) {
            case ANIMAL -> jdbc.update("""
                    insert into animal (id,brinco_rgd,data_nascimento,sexo,categoria_atual,status,origem)
                    values (?,?,'2020-01-01','FEMEA','VACA','ATIVO','COMPRA')
                    """, referencia, "CENT25-" + referencia);
            case LOTE -> jdbc.update("insert into lote (id,nome,fase_lote,data_formacao) values (?,?,'RECRIA','2020-01-01')",
                    referencia, "CENT25-" + referencia);
            case PASTO -> jdbc.update("insert into pasto (id,nome,area_hectares,capacidade_suporte_ua,status_atual) values (?, ?, 10, 2, 'DESCANSO')",
                    referencia, "CENT25-" + referencia);
            default -> throw new AssertionError(centro);
        }
        UUID chave = UUID.randomUUID();
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                .content(cadastroFinanceiro(chave, "Energia", "100"))).andExpect(status().isCreated());
        UUID id = idDaChave(chave);
        mvc.perform(patch(URL + "/{id}", id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"versao\":" + versao(id) + ",\"motivo\":\"Alocar custo\",\"tipoDeCusto\":\"" + centro
                                + "\",\"referenciaId\":\"" + referencia + "\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id.toString()))
                .andExpect(jsonPath("$.tipo").value("DESPESA"))
                .andExpect(jsonPath("$.chaveOperacao").value(chave.toString()))
                .andExpect(jsonPath("$.tipoDeCusto").value(centro.name()))
                .andExpect(jsonPath("$.referenciaId").value(referencia.toString()));
    }

    @Test
    @DisplayName("@spec:AC-717 @spec:AC-718 @spec:AC-719 Lista receitas e despesas ativas com paginação estável e sem escrita")
    void listaLancamentosAtivos() throws Exception {
        var ids = prepararListagem();
        var antes = ids.stream().map(this::snapshot).toList();
        var primeira = mvc.perform(get(URL).header("Authorization", "Bearer " + token)
                        .param("pagina", "0").param("tamanho", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conteudo.length()").value(2))
                .andExpect(jsonPath("$.conteudo[0].id").value(ids.get(0).toString()))
                .andExpect(jsonPath("$.conteudo[1].id").value(ids.get(1).toString()))
                .andExpect(jsonPath("$.conteudo[0].descricao").value("Energia da fazenda"))
                .andExpect(jsonPath("$.conteudo[0].valor").value(125.50))
                .andExpect(jsonPath("$.conteudo[0].categoria").value("ENERGIA"))
                .andExpect(jsonPath("$.conteudo[0].tipo").value("DESPESA"))
                .andExpect(jsonPath("$.conteudo[0].situacao").value("PENDENTE"))
                .andExpect(jsonPath("$.conteudo[0].dataReferencia").value("2025-03-01"))
                .andExpect(jsonPath("$.conteudo[1].tipo").value("RECEITA"))
                .andExpect(jsonPath("$.conteudo[1].categoria").value("VENDA_LEITE"))
                .andExpect(jsonPath("$.conteudo[1].situacao").value("EFETIVADO"))
                .andExpect(jsonPath("$.conteudo[1].dataEfetivacao").value("2025-03-01"))
                .andExpect(jsonPath("$.conteudo[0].excluidoEm").doesNotExist())
                .andExpect(jsonPath("$.numeroPagina").value(0)).andExpect(jsonPath("$.tamanhoPagina").value(2))
                .andExpect(jsonPath("$.totalElementos").value(4)).andExpect(jsonPath("$.totalPaginas").value(2))
                .andReturn().getResponse().getContentAsString();
        mvc.perform(get(URL).header("Authorization", "Bearer " + token).param("pagina", "1").param("tamanho", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.conteudo.length()").value(2))
                .andExpect(jsonPath("$.conteudo[0].id").value(ids.get(2).toString()))
                .andExpect(jsonPath("$.conteudo[1].id").value(ids.get(3).toString()))
                .andExpect(jsonPath("$.numeroPagina").value(1)).andExpect(jsonPath("$.totalElementos").value(4));
        mvc.perform(get(URL).header("Authorization", "Bearer " + token).param("pagina", "0").param("tamanho", "2"))
                .andExpect(content().json(primeira));
        mvc.perform(get(URL).header("Authorization", "Bearer " + token).param("pagina", "99").param("tamanho", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.conteudo").isEmpty())
                .andExpect(jsonPath("$.totalElementos").value(4)).andExpect(jsonPath("$.totalPaginas").value(2));
        mvc.perform(get(URL).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.tamanhoPagina").value(20))
                .andExpect(jsonPath("$.conteudo.length()").value(4));
        mvc.perform(get(URL).header("Authorization", "Bearer " + token).param("tamanho", "100"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.tamanhoPagina").value(100));
        assertThat(ids.stream().map(this::snapshot).toList()).isEqualTo(antes);
    }

    @ParameterizedTest
    @CsvSource({"DESPESA,PENDENTE,0", "DESPESA,EFETIVADO,3", "RECEITA,PENDENTE,2", "RECEITA,EFETIVADO,1"})
    @DisplayName("@spec:AC-718 @spec:AC-719 Filtra tipo e situação no banco, com contagem somente de ativos")
    void filtraListagem(String tipo, String situacao, int indice) throws Exception {
        var ids = prepararListagem();
        mvc.perform(get(URL).header("Authorization", "Bearer " + token).param("tipo", tipo).param("situacao", situacao))
                .andExpect(status().isOk()).andExpect(jsonPath("$.conteudo.length()").value(1))
                .andExpect(jsonPath("$.conteudo[0].id").value(ids.get(indice).toString()))
                .andExpect(jsonPath("$.totalElementos").value(1)).andExpect(jsonPath("$.totalPaginas").value(1));
        mvc.perform(get(URL).header("Authorization", "Bearer " + token).param("tipo", tipo).param("tamanho", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.conteudo.length()").value(1))
                .andExpect(jsonPath("$.totalElementos").value(2)).andExpect(jsonPath("$.totalPaginas").value(2));
        mvc.perform(get(URL).header("Authorization", "Bearer " + token).param("situacao", situacao))
                .andExpect(status().isOk()).andExpect(jsonPath("$.conteudo.length()").value(2))
                .andExpect(jsonPath("$.totalElementos").value(2));
    }

    @Test
    @DisplayName("@spec:AC-717 Listagem vazia preserva o contrato Pagina sem criar lançamentos")
    void listaVazia() throws Exception {
        mvc.perform(get(URL).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.conteudo").isEmpty())
                .andExpect(jsonPath("$.numeroPagina").value(0)).andExpect(jsonPath("$.tamanhoPagina").value(20))
                .andExpect(jsonPath("$.totalElementos").value(0)).andExpect(jsonPath("$.totalPaginas").value(0));
        assertThat(jdbc.queryForObject("select count(*) from transacao_financeira", Long.class)).isZero();
    }

    @ParameterizedTest
    @CsvSource({"pagina,-1", "pagina,abc", "pagina,2147483648", "tamanho,0", "tamanho,-1", "tamanho,101",
            "tamanho,abc", "tipo,OUTRO", "situacao,PAGO"})
    @DisplayName("@spec:AC-718 Listagem rejeita parâmetros inválidos com 400 sem expor detalhes internos")
    void rejeitaParametrosListagem(String nome, String valor) throws Exception {
        mvc.perform(get(URL).header("Authorization", "Bearer " + token).param(nome, valor))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400));
    }

    @Test
    @DisplayName("@spec:AC-721 Listagem protegida rejeita ausência de JWT e tokens inválidos ou expirados")
    void protegeListagem() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        mvc.perform(get(URL).header("Authorization", "Bearer inválido")).andExpect(status().isUnauthorized());
        mvc.perform(get(URL).header("Authorization", "Bearer " + token(Instant.now().minusSeconds(60))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("@spec:AC-710 FIN-004.1: referência e efetivação em exercícios diferentes")
    void consultaPorReferenciaOuEfetivacao() throws Exception {
        var despesa = inserirLancamentoTemporal(1, "DESPESA", "2022-12-01", "2023-01-05");
        var receita = inserirLancamentoTemporal(2, "RECEITA", "2023-01-07", null);
        var excluido = inserirLancamentoTemporal(3, "DESPESA", "2022-12-01", "2023-01-05");
        jdbc.update("update transacao_financeira set excluido_em=current_timestamp where id=?", excluido);
        var antes = estadoDaListagemTemporal();

        mvc.perform(consultaTemporal().param("ano", "2022").param("mes", "12"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(1))
                .andExpect(jsonPath("$.conteudo[0].id").value(despesa.toString()));
        mvc.perform(consultaTemporal().param("ano", "2022").param("mes", "12").param("baseData", "EFETIVACAO"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalPaginas").value(0));
        mvc.perform(consultaTemporal().param("ano", "2023").param("mes", "1").param("baseData", "REFERENCIA")
                        .param("tipo", "RECEITA").param("situacao", "PENDENTE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(1))
                .andExpect(jsonPath("$.conteudo[0].id").value(receita.toString()));
        mvc.perform(consultaTemporal().param("ano", "2023").param("baseData", "EFETIVACAO").param("tipo", "DESPESA"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(1))
                .andExpect(jsonPath("$.conteudo[0].id").value(despesa.toString()));
        mvc.perform(consultaTemporal().param("ano", "2023").param("baseData", "EFETIVACAO"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(1));
        mvc.perform(consultaTemporal().param("ano", "2023").param("baseData", "EFETIVACAO").param("situacao", "PENDENTE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(0))
                .andExpect(jsonPath("$.totalPaginas").value(0)).andExpect(jsonPath("$.conteudo").isEmpty());
        mvc.perform(consultaTemporal().param("ano", "9999")).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElementos").value(0));
        mvc.perform(consultaTemporal()).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElementos").value(2));
        mvc.perform(get(URL + "/{id}/historico", excluido).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        assertThat(estadoDaListagemTemporal()).isEqualTo(antes);
    }

    @ParameterizedTest
    @CsvSource({"REFERENCIA,1,2,3", "EFETIVACAO,2,3,1"})
    @DisplayName("@spec:AC-710 FIN-004.1: limites inclusivos e paginação estável pela base selecionada")
    void paginaLimitesDeFevereiroBissexto(String base, int primeiro, int segundo, int terceiro) throws Exception {
        var ids = java.util.List.of(
                inserirLancamentoTemporal(1, "DESPESA", "2024-02-29", "2024-02-01"),
                inserirLancamentoTemporal(2, "RECEITA", "2024-02-29", "2024-02-29"),
                inserirLancamentoTemporal(3, "DESPESA", "2024-02-01", "2024-02-29"));
        inserirLancamentoTemporal(4, "DESPESA", "2024-01-31", "2024-01-31");
        inserirLancamentoTemporal(5, "RECEITA", "2024-03-01", "2024-03-01");
        for (int pagina = 0; pagina < 2; pagina++) {
            var resultado = mvc.perform(consultaTemporal().param("ano", "2024").param("mes", "2")
                            .param("baseData", base).param("tamanho", "2").param("pagina", Integer.toString(pagina)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.numeroPagina").value(pagina)).andExpect(jsonPath("$.tamanhoPagina").value(2))
                    .andExpect(jsonPath("$.totalElementos").value(3)).andExpect(jsonPath("$.totalPaginas").value(2))
                    .andExpect(jsonPath("$.conteudo.length()").value(pagina == 0 ? 2 : 1))
                    .andExpect(jsonPath("$.conteudo[0].id").value(ids.get((pagina == 0 ? primeiro : terceiro) - 1).toString()));
            if (pagina == 0) {
                resultado.andExpect(jsonPath("$.conteudo[1].id").value(ids.get(segundo - 1).toString()));
            }
        }
    }

    @ParameterizedTest
    @CsvSource({",1,", ",,REFERENCIA", ",,EFETIVACAO", "0,,", "10000,,", "-1,,", "abc,,", "2147483648,,",
            "2028,0,", "2028,13,", "2028,-1,", "2028,abc,", "2028,,VENCIMENTO", "'',,", "2028,'',", "2028,,''"})
    @DisplayName("@spec:AC-710 FIN-004.1: rejeita parâmetros temporais inválidos")
    void rejeitaParametrosTemporais(String ano, String mes, String base) throws Exception {
        var consulta = consultaTemporal();
        if (ano != null) consulta.param("ano", ano);
        if (mes != null) consulta.param("mes", mes);
        if (base != null) consulta.param("baseData", base);
        mvc.perform(consulta).andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400));
    }

    @Test
    void exigeJwtParaConsultaTemporal() throws Exception {
        mvc.perform(get(URL).param("ano", "2028").param("baseData", "EFETIVACAO"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("@spec:AC-710 Categorias de despesa e receita na listagem global")
    void filtraCategoriasSemPeriodo() throws Exception {
        var despesa = inserirLancamentoComCentro(1, "DESPESA", "NUTRICAO", "GERAL", null, "2024-02-01", null);
        var receita = inserirLancamentoComCentro(2, "RECEITA", "VENDA_LEITE", "GERAL", null, "2024-02-29", "2024-02-29");
        mvc.perform(consultaTemporal().param("categoria", "NUTRICAO"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(1))
                .andExpect(jsonPath("$.conteudo[0].id").value(despesa.toString()));
        mvc.perform(consultaTemporal().param("categoria", "VENDA_LEITE").param("tipo", "RECEITA"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(1))
                .andExpect(jsonPath("$.conteudo[0].id").value(receita.toString()));
        mvc.perform(consultaTemporal().param("categoria", "PASTAGEM"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(0))
                .andExpect(jsonPath("$.totalPaginas").value(0)).andExpect(jsonPath("$.conteudo").isEmpty());
    }

    @ParameterizedTest
    @CsvSource({"GERAL,1", "ANIMAL,2", "LOTE,3", "PASTO,4"})
    @DisplayName("@spec:AC-710 Centros de custo e referências históricas de naturezas distintas")
    void filtraCentroNaListagemGlobal(String tipoDeCusto, int numero) throws Exception {
        var referencia = UUID.fromString("abcdef01-0000-0000-0000-000000000001");
        inserirLancamentoComCentro(1, "DESPESA", "NUTRICAO", "GERAL", null, "2024-02-01", null);
        inserirLancamentoComCentro(2, "DESPESA", "NUTRICAO", "ANIMAL", referencia, "2024-02-01", null);
        inserirLancamentoComCentro(3, "DESPESA", "NUTRICAO", "LOTE", referencia, "2024-02-01", null);
        inserirLancamentoComCentro(4, "DESPESA", "NUTRICAO", "PASTO", referencia, "2024-02-01", null);
        jdbc.update("update transacao_financeira set origem_tipo='COMPRA_ANIMAL', origem_id=? where id=?",
                referencia, new UUID(0, 1));
        boolean geral = tipoDeCusto.equals("GERAL");
        if (!geral) {
            inserirLancamentoComCentro(5, "DESPESA", "NUTRICAO", tipoDeCusto, new UUID(9, 9), "2024-02-01", null);
        }
        var tipo = consultaTemporal().param("tipoDeCusto", tipoDeCusto);
        mvc.perform(tipo).andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(geral ? 1 : 2))
                .andExpect(jsonPath("$.conteudo[0].id").value(new UUID(0, numero).toString()));
        if (!geral) {
            mvc.perform(consultaTemporal().param("tipoDeCusto", tipoDeCusto)
                            .param("referenciaId", referencia.toString().toUpperCase(java.util.Locale.ROOT)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(1))
                    .andExpect(jsonPath("$.conteudo[0].id").value(new UUID(0, numero).toString()));
            mvc.perform(consultaTemporal().param("tipoDeCusto", tipoDeCusto).param("referenciaId", new UUID(8, 8).toString()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(0))
                    .andExpect(jsonPath("$.totalPaginas").value(0));
        }
    }

    @ParameterizedTest
    @CsvSource({"REFERENCIA", "EFETIVACAO"})
    @DisplayName("@spec:AC-710 Combina critérios, pagina por data e UUID e preserva o estado financeiro")
    void combinaFiltrosPaginados(String base) throws Exception {
        var centro = new UUID(1, 1);
        boolean efetivacao = base.equals("EFETIVACAO");
        String ref = efetivacao ? "2024-01-31" : "2024-02-29";
        String efetiva = efetivacao ? "2024-02-29" : "2024-03-01";
        var primeiro = inserirLancamentoComCentro(1, "DESPESA", "NUTRICAO", "LOTE", centro, ref, efetiva);
        var segundo = inserirLancamentoComCentro(2, "DESPESA", "NUTRICAO", "LOTE", centro, ref, efetiva);
        var terceiro = inserirLancamentoComCentro(3, "DESPESA", "NUTRICAO", "LOTE", centro,
                efetivacao ? ref : "2024-02-01", efetivacao ? "2024-02-01" : efetiva);
        inserirLancamentoComCentro(4, "DESPESA", "SANIDADE", "LOTE", centro, ref, efetiva);
        inserirLancamentoComCentro(5, "DESPESA", "NUTRICAO", "ANIMAL", centro, ref, efetiva);
        inserirLancamentoComCentro(6, "DESPESA", "NUTRICAO", "LOTE", new UUID(1, 2), ref, efetiva);
        inserirLancamentoComCentro(7, "DESPESA", "NUTRICAO", "LOTE", centro, ref, null);
        inserirLancamentoComCentro(8, "DESPESA", "NUTRICAO", "LOTE", centro, "2024-01-31", "2024-03-01");
        inserirLancamentoComCentro(9, "RECEITA", "VENDA_LEITE", "LOTE", centro, ref, efetiva);
        var excluido = inserirLancamentoComCentro(10, "DESPESA", "NUTRICAO", "LOTE", centro, ref, efetiva);
        jdbc.update("update transacao_financeira set excluido_em=current_timestamp, versao=2 where id=?", excluido);
        var antes = estadoDaListagemTemporal();
        var ids = java.util.List.of(primeiro, segundo, terceiro);

        for (int pagina = 0; pagina < ids.size(); pagina++) {
            var consulta = consultaTemporal().param("ano", "2024").param("mes", "2").param("baseData", base)
                    .param("tipo", "DESPESA").param("situacao", "EFETIVADO").param("categoria", "NUTRICAO")
                    .param("tipoDeCusto", "LOTE").param("referenciaId", centro.toString())
                    .param("pagina", Integer.toString(pagina)).param("tamanho", "1");
            mvc.perform(consulta).andExpect(status().isOk())
                    .andExpect(jsonPath("$.numeroPagina").value(pagina))
                    .andExpect(jsonPath("$.totalElementos").value(3)).andExpect(jsonPath("$.totalPaginas").value(3))
                    .andExpect(jsonPath("$.conteudo.length()").value(1))
                    .andExpect(jsonPath("$.conteudo[0].id").value(ids.get(pagina).toString()));
        }
        mvc.perform(consultaTemporal().param("ano", "2024").param("mes", "2")
                        .param("baseData", "EFETIVACAO").param("categoria", "NUTRICAO").param("situacao", "PENDENTE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElementos").value(0))
                .andExpect(jsonPath("$.totalPaginas").value(0)).andExpect(jsonPath("$.conteudo").isEmpty());
        assertThat(estadoDaListagemTemporal()).isEqualTo(antes);
    }

    @ParameterizedTest
    @CsvSource({"INEXISTENTE,,,", "'',,,", "'   ',,,", "NUTRICAO,RECEITA,,", "VENDA_LEITE,DESPESA,,",
            ",,OUTRO,", ",,'',", ",,ANIMAL,abc", ",,ANIMAL,''", ",,ANIMAL,1-1-1-1-1",
            ",,,10000000-0000-0000-0000-000000000001", ",,GERAL,10000000-0000-0000-0000-000000000001"})
    void rejeitaParametrosAvancadosInvalidos(String categoria, String tipo, String centro, String referencia) throws Exception {
        var consulta = consultaTemporal();
        if (categoria != null) consulta.param("categoria", categoria);
        if (tipo != null) consulta.param("tipo", tipo);
        if (centro != null) consulta.param("tipoDeCusto", centro);
        if (referencia != null) consulta.param("referenciaId", referencia);
        mvc.perform(consulta).andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400));
    }

    @Test
    void exigeJwtParaFiltrosAvancados() throws Exception {
        mvc.perform(get(URL).param("categoria", "NUTRICAO").param("tipoDeCusto", "LOTE"))
                .andExpect(status().isUnauthorized());
    }

    private UUID inserirLancamentoComCentro(int numero, String tipo, String categoria, String centro, UUID referenciaId,
            String referencia, String efetivacao) {
        var id = new UUID(0, numero);
        jdbc.update("""
                insert into transacao_financeira
                (id,tipo,data_transacao,valor,categoria,tipo_centro_custo,centro_custo_id,descricao,situacao,data_efetivacao)
                values (?,?,?,125.50,?,?,?,'Lançamento de teste',?,?)
                """, id, tipo, LocalDate.parse(referencia), categoria, centro, referenciaId,
                efetivacao == null ? "PENDENTE" : "EFETIVADO",
                efetivacao == null ? null : LocalDate.parse(efetivacao));
        return id;
    }

    @Test
    @DisplayName("@spec:AC-709 Lista pendências de todos os exercícios e classifica vencidas na data de Bahia")
    void classificaPendenciasSemPeriodo() throws Exception {
        when(relogioFinanceiro.instant()).thenReturn(Instant.parse("2025-02-01T03:00:00Z"));
        var antiga = inserirConta(1, "DESPESA", "ENERGIA", "GERAL", null, "2023-12-31", "2025-01-31", null);
        var hoje = inserirConta(2, "RECEITA", "VENDA_LEITE", "GERAL", null, "2025-02-01", "2025-02-01", null);
        var empate = inserirConta(3, "DESPESA", "ENERGIA", "GERAL", null, "2025-01-01", "2025-02-01", null);
        var futura = inserirConta(4, "RECEITA", "VENDA_LEITE", "GERAL", null, "2025-02-01", "2025-02-02", null);
        var semVencimento = inserirConta(5, "DESPESA", "ENERGIA", "GERAL", null, "2025-01-31", null, null);
        inserirConta(6, "RECEITA", "VENDA_LEITE", "GERAL", null, "2024-01-01", "2024-01-02", "2024-01-02");
        var excluida = inserirConta(7, "DESPESA", "ENERGIA", "GERAL", null, "2024-01-01", "2024-01-02", null);
        jdbc.update("update transacao_financeira set excluido_em=current_timestamp, versao=2 where id=?", excluida);
        var antes = estadoDaListagemTemporal();

        verificaPendencias(consultaPendencias(), antiga, hoje, empate, futura, semVencimento)
                .andExpect(jsonPath("$.numeroPagina").value(0)).andExpect(jsonPath("$.tamanhoPagina").value(20));
        verificaPendencias(consultaPendencias().param("vencidas", "true"), antiga);
        verificaPendencias(consultaPendencias().param("vencidas", "FALSE"), hoje, empate, futura, semVencimento);
        verificaPendencias(consultaPendencias().param("tipo", "RECEITA"), hoje, futura);
        verificaPendencias(consultaPendencias().param("tipo", "DESPESA"), antiga, empate, semVencimento);
        verificaPendencias(consultaPendencias().param("ano", "2025").param("mes", "1"), empate, semVencimento);
        verificaPendencias(consultaPendencias().param("ano", "2025"), hoje, empate, futura, semVencimento);
        verificaPendencias(consultaPendencias().param("ano", "2022")).andExpect(jsonPath("$.totalPaginas").value(0));
        assertThat(estadoDaListagemTemporal()).isEqualTo(antes);
    }

    @Test
    @DisplayName("@spec:AC-709 Muda o resultado de ontem para vencido quando o dia vira em Bahia")
    void mudaVencimentoNaMeiaNoiteDaFazenda() throws Exception {
        var id = inserirConta(1, "RECEITA", "VENDA_LEITE", "GERAL", null, "2024-12-31", "2025-01-31", null);
        when(relogioFinanceiro.instant()).thenReturn(Instant.parse("2025-02-01T02:59:59Z"));
        verificaPendencias(consultaPendencias().param("vencidas", "true"));
        verificaPendencias(consultaPendencias().param("vencidas", "false"), id);
        when(relogioFinanceiro.instant()).thenReturn(Instant.parse("2025-02-01T03:00:00Z"));
        verificaPendencias(consultaPendencias().param("vencidas", "true"), id);
        verificaPendencias(consultaPendencias().param("vencidas", "false"));
    }

    @Test
    @DisplayName("@spec:AC-709 Pagina por vencimento e UUID com filtros combinados no banco")
    void paginaPendenciasPorCategoriaECentro() throws Exception {
        when(relogioFinanceiro.instant()).thenReturn(Instant.parse("2025-02-01T03:00:00Z"));
        var centro = new UUID(1, 1);
        var ids = java.util.List.of(
                inserirConta(1, "DESPESA", "NUTRICAO", "LOTE", centro, "2025-01-01", "2025-01-15", null),
                inserirConta(2, "DESPESA", "NUTRICAO", "LOTE", centro, "2025-01-31", "2025-01-15", null),
                inserirConta(3, "DESPESA", "NUTRICAO", "LOTE", centro, "2025-01-03", null, null),
                inserirConta(4, "DESPESA", "NUTRICAO", "LOTE", centro, "2025-01-04", null, null));
        inserirConta(5, "DESPESA", "SANIDADE", "LOTE", centro, "2025-01-01", "2025-01-15", null);
        inserirConta(6, "DESPESA", "NUTRICAO", "ANIMAL", centro, "2025-01-01", "2025-01-15", null);
        inserirConta(7, "DESPESA", "NUTRICAO", "LOTE", new UUID(1, 2), "2025-01-01", "2025-01-15", null);
        inserirConta(8, "DESPESA", "NUTRICAO", "LOTE", centro, "2024-12-31", "2025-01-15", null);
        inserirConta(9, "DESPESA", "NUTRICAO", "LOTE", centro, "2025-02-01", "2025-01-15", null);
        var antes = estadoDaListagemTemporal();

        for (int pagina = 0; pagina < ids.size(); pagina++) {
            mvc.perform(consultaPendencias().param("ano", "2025").param("mes", "1").param("categoria", "NUTRICAO")
                            .param("tipoDeCusto", "LOTE").param("referenciaId", centro.toString())
                            .param("tamanho", "1").param("pagina", Integer.toString(pagina)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.numeroPagina").value(pagina))
                    .andExpect(jsonPath("$.totalElementos").value(4)).andExpect(jsonPath("$.totalPaginas").value(4))
                    .andExpect(jsonPath("$.conteudo.length()").value(1))
                    .andExpect(jsonPath("$.conteudo[0].id").value(ids.get(pagina).toString()));
        }
        verificaPendencias(consultaPendencias().param("ano", "2025").param("mes", "1").param("categoria", "NUTRICAO")
                .param("tipoDeCusto", "LOTE").param("referenciaId", centro.toString()).param("vencidas", "true"),
                ids.get(0), ids.get(1));
        assertThat(estadoDaListagemTemporal()).isEqualTo(antes);
    }

    @ParameterizedTest
    @CsvSource({"vencidas,sim", "vencidas,''", "vencidas,1", "ano,0", "ano,10000", "ano,''", "ano,abc",
            "mes,1", "tipo,OUTRO", "categoria,OUTRA", "categoria,''", "tipoDeCusto,OUTRO", "tipoDeCusto,''",
            "referenciaId,invalido", "referenciaId,''", "referenciaId,10000000-0000-0000-0000-000000000001",
            "pagina,-1", "tamanho,0", "tamanho,101"})
    void rejeitaParametrosDePendenciasInvalidos(String parametro, String valor) throws Exception {
        mvc.perform(consultaPendencias().param(parametro, valor))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400));
    }

    @Test
    void rejeitaCombinacoesInvalidasNasPendencias() throws Exception {
        mvc.perform(consultaPendencias().param("ano", "2025").param("mes", "13")).andExpect(status().isBadRequest());
        mvc.perform(consultaPendencias().param("tipo", "RECEITA").param("categoria", "NUTRICAO"))
                .andExpect(status().isBadRequest());
        mvc.perform(consultaPendencias().param("tipoDeCusto", "GERAL").param("referenciaId", new UUID(1, 1).toString()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void exigeJwtParaPendencias() throws Exception {
        mvc.perform(get(URL_PENDENCIAS).param("vencidas", "true")).andExpect(status().isUnauthorized());
    }

    private MockHttpServletRequestBuilder consultaPendencias() {
        return get(URL_PENDENCIAS).header("Authorization", "Bearer " + token);
    }

    private org.springframework.test.web.servlet.ResultActions verificaPendencias(
            MockHttpServletRequestBuilder consulta, UUID... ids) throws Exception {
        var resposta = mvc.perform(consulta).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElementos").value(ids.length))
                .andExpect(jsonPath("$.conteudo.length()").value(ids.length));
        for (int i = 0; i < ids.length; i++) {
            resposta.andExpect(jsonPath("$.conteudo[" + i + "].id").value(ids[i].toString()))
                    .andExpect(jsonPath("$.conteudo[" + i + "].situacao").value("PENDENTE"));
        }
        return resposta;
    }

    private UUID inserirConta(int numero, String tipo, String categoria, String centro, UUID referenciaCentro,
            String referencia, String vencimento, String efetivacao) {
        var id = inserirLancamentoComCentro(numero, tipo, categoria, centro, referenciaCentro, referencia, efetivacao);
        if (vencimento != null) {
            jdbc.update("update transacao_financeira set data_vencimento=? where id=?", LocalDate.parse(vencimento), id);
        }
        return id;
    }

    @Test
    @DisplayName("@spec:AC-708 Resumo mensal e anual usa caixa por efetivação e pendências por referência")
    void resumeCaixaEPendenciaPorSuasDatas() throws Exception {
        when(relogioFinanceiro.instant()).thenReturn(Instant.parse("2027-01-31T15:00:00Z"));
        inserirContaNoResumo(1, "DESPESA", "100.00", "2026-12-01", "2027-01-01", "2027-01-01");
        inserirContaNoResumo(2, "RECEITA", "300.00", "2027-01-10", "2027-01-31", "2027-01-31");
        inserirContaNoResumo(3, "DESPESA", "50.00", "2027-01-31", null, null);
        inserirContaNoResumo(4, "DESPESA", "11.11", "2027-12-31", null, "2027-12-31");
        inserirContaNoResumo(5, "RECEITA", "900.00", "2027-01-31", null, "2026-12-31");
        var antes = estadoDaListagemTemporal();
        var despesas = context.getBean(com.br.core.domain.repository.DespesaRepository.class);
        var inicio = LocalDate.of(2027, 1, 1);
        var fim = LocalDate.of(2027, 1, 31);
        assertThat(despesas.somarDespesasNoPeriodo(inicio, fim)).isEqualByComparingTo("50.00");

        verificaResumo(consultaResumo("2027").param("mes", "1"), "2027-01-01", "2027-01-31",
                "300.00", "100.00", "200.00", "0", "50.00", "0", "0");
        verificaResumo(consultaResumo("2027"), "2027-01-01", "2027-12-31",
                "300.00", "111.11", "188.89", "0", "50.00", "0", "0");
        verificaResumo(consultaResumo("2026").param("mes", "12"), "2026-12-01", "2026-12-31",
                "900.00", "0", "900.00", "0", "0", "0", "0");
        assertThat(despesas.somarDespesasNoPeriodo(inicio, fim)).isEqualByComparingTo("50.00");
        assertThat(estadoDaListagemTemporal()).isEqualTo(antes);
    }

    @Test
    @DisplayName("@spec:AC-708 @spec:AC-709 Resume vencidos como subconjunto de pendentes na virada do dia em Bahia")
    void resumePendenciasEVencidosSemAlterarRegistros() throws Exception {
        inserirContaNoResumo(1, "RECEITA", "0.10", "2025-01-01", "2025-01-30", null);
        inserirContaNoResumo(2, "RECEITA", "0.20", "2025-01-31", "2025-01-31", null);
        inserirContaNoResumo(3, "RECEITA", "0.40", "2025-01-01", "2025-02-01", null);
        inserirContaNoResumo(4, "DESPESA", "10.01", "2025-01-01", "2025-01-30", null);
        inserirContaNoResumo(5, "DESPESA", "0.02", "2025-01-01", "2025-01-31", null);
        inserirContaNoResumo(6, "DESPESA", "0.03", "2025-01-01", null, null);
        inserirContaNoResumo(7, "DESPESA", "100.00", "2024-12-31", "2025-01-15", null);
        var pendenteExcluido = inserirContaNoResumo(8, "DESPESA", "1000.00", "2025-01-31", "2025-01-30", null);
        var recebidoExcluido = inserirContaNoResumo(9, "RECEITA", "1000.00", "2025-01-31", null, "2025-01-31");
        jdbc.update("update transacao_financeira set excluido_em=current_timestamp, versao=2 where id in (?,?)",
                pendenteExcluido, recebidoExcluido);
        var antes = estadoDaListagemTemporal();

        when(relogioFinanceiro.instant()).thenReturn(Instant.parse("2025-02-01T02:59:59Z"));
        verificaResumo(consultaResumo("2025").param("mes", "1"), "2025-01-01", "2025-01-31",
                "0", "0", "0", "0.70", "10.06", "0.10", "10.01");
        when(relogioFinanceiro.instant()).thenReturn(Instant.parse("2025-02-01T03:00:00Z"));
        verificaResumo(consultaResumo("2025").param("mes", "1"), "2025-01-01", "2025-01-31",
                "0", "0", "0", "0.70", "10.06", "0.30", "10.03");
        assertThat(estadoDaListagemTemporal()).isEqualTo(antes);
    }

    @Test
    @DisplayName("@spec:AC-708 @spec:AC-710 Inclui 1 e 29 de fevereiro e mantém precisão em resultado negativo")
    void resumeMesBissextoComResultadoNegativo() throws Exception {
        when(relogioFinanceiro.instant()).thenReturn(Instant.parse("2024-03-01T03:00:00Z"));
        inserirContaNoResumo(1, "RECEITA", "0.10", "2024-01-31", null, "2024-02-01");
        inserirContaNoResumo(2, "RECEITA", "0.20", "2024-03-01", null, "2024-02-29");
        inserirContaNoResumo(3, "DESPESA", "0.31", "2024-02-01", "2024-02-29", "2024-02-29");
        inserirContaNoResumo(4, "RECEITA", "99.99", "2024-02-01", null, "2024-01-31");
        inserirContaNoResumo(5, "DESPESA", "99.99", "2024-02-29", null, "2024-03-01");

        verificaResumo(consultaResumo("2024").param("mes", "2"), "2024-02-01", "2024-02-29",
                "0.30", "0.31", "-0.01", "0", "0", "0", "0");
    }

    @Test
    void retornaZerosQuandoNaoHaMovimentacaoNoPeriodo() throws Exception {
        when(relogioFinanceiro.instant()).thenReturn(Instant.parse("2027-01-31T15:00:00Z"));
        inserirContaNoResumo(1, "RECEITA", "10.00", "2026-01-01", null, "2026-01-01");
        verificaResumo(consultaResumo("2027"), "2027-01-01", "2027-12-31",
                "0", "0", "0", "0", "0", "0", "0");
        verificaResumo(consultaResumo("9999").param("mes", "12"), "9999-12-01", "9999-12-31",
                "0", "0", "0", "0", "0", "0", "0");
    }

    @ParameterizedTest
    @CsvSource({",", ",1", "'',", "0,", "-1,", "10000,", "abc,", "2147483648,", "2027,0", "2027,13",
            "2027,''", "2027,abc"})
    void rejeitaPeriodoInvalidoNoResumo(String ano, String mes) throws Exception {
        var consulta = get(URL_RESUMO).header("Authorization", "Bearer " + token);
        if (ano != null) consulta.param("ano", ano);
        if (mes != null) consulta.param("mes", mes);
        mvc.perform(consulta).andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400));
    }

    @Test
    void exigeJwtParaResumo() throws Exception {
        mvc.perform(get(URL_RESUMO).param("ano", "2027")).andExpect(status().isUnauthorized());
    }

    private MockHttpServletRequestBuilder consultaResumo(String ano) {
        return get(URL_RESUMO).header("Authorization", "Bearer " + token).param("ano", ano);
    }

    private void verificaResumo(MockHttpServletRequestBuilder consulta, String inicio, String fim,
            String recebidas, String pagas, String resultado, String receitasPendentes, String despesasPendentes,
            String receitasVencidas, String despesasVencidas) throws Exception {
        mvc.perform(consulta).andExpect(status().isOk())
                .andExpect(jsonPath("$.inicio").value(inicio)).andExpect(jsonPath("$.fim").value(fim))
                .andExpect(jsonPath("$.receitasRecebidas").value(comparesEqualTo(new BigDecimal(recebidas)), BigDecimal.class))
                .andExpect(jsonPath("$.despesasPagas").value(comparesEqualTo(new BigDecimal(pagas)), BigDecimal.class))
                .andExpect(jsonPath("$.resultado").value(comparesEqualTo(new BigDecimal(resultado)), BigDecimal.class))
                .andExpect(jsonPath("$.receitasPendentes").value(comparesEqualTo(new BigDecimal(receitasPendentes)), BigDecimal.class))
                .andExpect(jsonPath("$.despesasPendentes").value(comparesEqualTo(new BigDecimal(despesasPendentes)), BigDecimal.class))
                .andExpect(jsonPath("$.receitasVencidas").value(comparesEqualTo(new BigDecimal(receitasVencidas)), BigDecimal.class))
                .andExpect(jsonPath("$.despesasVencidas").value(comparesEqualTo(new BigDecimal(despesasVencidas)), BigDecimal.class));
    }

    private UUID inserirContaNoResumo(int numero, String tipo, String valor, String referencia, String vencimento,
            String efetivacao) {
        var categoria = tipo.equals("DESPESA") ? "ENERGIA" : "VENDA_LEITE";
        var id = inserirConta(numero, tipo, categoria, "GERAL", null, referencia, vencimento, efetivacao);
        jdbc.update("update transacao_financeira set valor=? where id=?", new BigDecimal(valor), id);
        return id;
    }

    @Test
    @DisplayName("@spec:AC-708 @spec:AC-709 @spec:AC-710 FIN-004.5 mantém as consultas consistentes após mutações HTTP")
    void integraConsultasAposMutacoesFinanceiras() throws Exception {
        try (var relogioDominio = fixarJaneiroDe2027()) {
            var receitaA = cadastrarContaIntegrada("RECEITA", "Receita A", 1000, "2027-01-10", null, "2027-01-10");
            var despesaA = cadastrarContaIntegrada("DESPESA", "Despesa A", 400, "2026-12-01", null, "2027-01-11");
            var despesaB = cadastrarContaIntegrada("DESPESA", "Despesa B", 200, "2027-01-20", "2027-01-25", null);
            var receitaB = cadastrarContaIntegrada("RECEITA", "Receita B", 300, "2027-01-21", "2027-01-26", null);
            var despesaC = cadastrarContaIntegrada("DESPESA", "Despesa C", 100, "2027-01-22", null, null);
            var referencias = List.of(despesaC, receitaB, despesaB, receitaA);
            var vencidas = List.of(despesaB, receitaB);
            for (var id : List.of(receitaA, despesaA, despesaB, receitaB, despesaC)) {
                verificaHistoricoIntegrado(id, versao(id), null);
            }
            verificaConsultasDeJaneiro(referencias, List.of(despesaA, receitaA),
                    List.of(despesaB, receitaB, despesaC), vencidas, "1000", "400", "600", "300", "300", "300", "200");

            long versaoDespesaB = versao(despesaB);
            confirmar(despesaB, "pagar", """
                    {"versao":%d,"dataEfetivacao":"2027-01-27"}
                    """.formatted(versaoDespesaB), 200);
            verificaHistoricoIntegrado(despesaB, versaoDespesaB + 1, "PAGAMENTO");
            verificaConsultasDeJaneiro(referencias, List.of(despesaB, despesaA, receitaA),
                    List.of(receitaB, despesaC), List.of(receitaB), "1000", "600", "400", "300", "100", "300", "0");

            long versaoReceitaB = versao(receitaB);
            confirmar(receitaB, "receber", """
                    {"versao":%d,"dataEfetivacao":"2027-01-28"}
                    """.formatted(versaoReceitaB), 200);
            verificaHistoricoIntegrado(receitaB, versaoReceitaB + 1, "RECEBIMENTO");
            var efetivadas = List.of(receitaB, despesaB, despesaA, receitaA);
            verificaConsultasDeJaneiro(referencias, efetivadas, List.of(despesaC), List.of(),
                    "1300", "600", "700", "0", "100", "0", "0");

            long versaoDespesaA = versao(despesaA);
            mvc.perform(patch(URL + "/{id}", despesaA).header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"versao":%d,"motivo":"Ajuste do valor pago","valor":450}
                                    """.formatted(versaoDespesaA)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.versao").value(versaoDespesaA + 1));
            verificaHistoricoIntegrado(despesaA, versaoDespesaA + 1, "CORRECAO");
            verificaConsultasDeJaneiro(referencias, efetivadas, List.of(despesaC), List.of(),
                    "1300", "650", "650", "0", "100", "0", "0");

            long versaoDespesaC = versao(despesaC);
            mvc.perform(delete(URL + "/{id}", despesaC).header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"versao":%d,"motivo":"Conta cancelada"}
                                    """.formatted(versaoDespesaC)))
                    .andExpect(status().isNoContent());
            verificaHistoricoIntegrado(despesaC, versaoDespesaC + 1, "EXCLUSAO");
            mvc.perform(get(URL + "/{id}", despesaC).header("Authorization", "Bearer " + token))
                    .andExpect(status().isNotFound());
            verificaConsultasDeJaneiro(List.of(receitaB, despesaB, receitaA), efetivadas, List.of(), List.of(),
                    "1300", "650", "650", "0", "0", "0", "0");
            assertThat(idsDaConsulta(consultaTemporal().param("ano", "2026").param("mes", "12")))
                    .containsExactly(despesaA);
            assertThat(idsDaConsulta(consultaTemporal().param("ano", "2027").param("mes", "1")
                    .param("baseData", "EFETIVACAO").param("tipo", "DESPESA").param("situacao", "EFETIVADO")
                    .param("categoria", "ENERGIA").param("tipoDeCusto", "GERAL")))
                    .containsExactly(despesaB, despesaA);

            var despesas = context.getBean(com.br.core.domain.repository.DespesaRepository.class);
            assertThat(despesas.somarDespesasNoPeriodo(LocalDate.of(2027, 1, 1), LocalDate.of(2027, 1, 31)))
                    .isEqualByComparingTo("200");
            assertThat(despesas.somarDespesasNoPeriodo(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)))
                    .isEqualByComparingTo("450");
        }
    }

    @Test
    @DisplayName("@spec:AC-708 @spec:AC-709 FIN-004.5 concilia o ano com os meses e separa pendências antigas")
    void conciliaResumoAnualComMesesEPendenciaGlobal() throws Exception {
        try (var relogioDominio = fixarJaneiroDe2027()) {
            var antiga = cadastrarContaIntegrada("DESPESA", "Antiga", 70, "2026-12-31", "2027-01-05", null);
            var janeiro = cadastrarContaIntegrada("RECEITA", "Janeiro", 30, "2027-01-03", "2027-01-30", null);
            var fevereiro = cadastrarContaIntegrada("DESPESA", "Fevereiro", 50, "2027-02-01", "2027-02-28", null);
            cadastrarContaIntegrada("RECEITA", "Recebida", 25, "2026-12-26", null, "2027-01-15");
            cadastrarContaIntegrada("DESPESA", "Paga", 15, "2026-12-27", null, "2027-01-20");
            var antes = estadoDaListagemTemporal();

            verificaPendencias(consultaPendencias(), antiga, janeiro, fevereiro);
            verificaPendencias(consultaPendencias().param("vencidas", "true"), antiga, janeiro);
            verificaPendencias(consultaPendencias().param("ano", "2027"), janeiro, fevereiro);
            verificaPendencias(consultaPendencias().param("ano", "2027").param("vencidas", "true"), janeiro);
            verificaResumo(consultaResumo("2027"), "2027-01-01", "2027-12-31",
                    "25", "15", "10", "30", "50", "30", "0");
            var consolidado = lerIndicadores(consultaResumo("2027"));
            var meses = new ArrayList<BigDecimal>(java.util.Collections.nCopies(consolidado.size(), BigDecimal.ZERO));
            for (int mes = 1; mes <= 12; mes++) {
                var valores = lerIndicadores(consultaResumo("2027").param("mes", Integer.toString(mes)));
                for (int indicador = 0; indicador < meses.size(); indicador++) {
                    meses.set(indicador, meses.get(indicador).add(valores.get(indicador)));
                }
            }
            for (int i = 0; i < consolidado.size(); i++) {
                assertThat(consolidado.get(i)).isEqualByComparingTo(meses.get(i));
            }
            assertThat(estadoDaListagemTemporal()).isEqualTo(antes);
        }
    }

    private MockedStatic<Clock> fixarJaneiroDe2027() {
        var fuso = ZoneId.of("America/Bahia");
        var fixo = Clock.fixed(Instant.parse("2027-01-31T15:00:00Z"), fuso);
        when(relogioFinanceiro.instant()).thenReturn(fixo.instant());
        // As mutações usam o relógio de Bahia diretamente no domínio.
        var relogioDominio = mockStatic(Clock.class, withSettings().mockMaker(MockMakers.INLINE).defaultAnswer(CALLS_REAL_METHODS));
        relogioDominio.when(() -> Clock.system(fuso)).thenReturn(fixo);
        return relogioDominio;
    }

    private UUID cadastrarContaIntegrada(String tipo, String descricao, int valor, String referencia,
            String vencimento, String efetivacao) throws Exception {
        var chave = UUID.randomUUID();
        var categoria = tipo.equals("DESPESA") ? "ENERGIA" : "VENDA_LEITE";
        var situacao = efetivacao == null ? "PENDENTE" : "EFETIVADO";
        var payload = """
                {"chaveOperacao":"%s","tipo":"%s","descricao":"%s","valor":%d,"categoria":"%s",
                 "dataReferencia":"%s","dataVencimento":%s,"situacao":"%s","dataEfetivacao":%s,"tipoDeCusto":"GERAL"}
                """.formatted(chave, tipo, descricao, valor, categoria, referencia,
                vencimento == null ? "null" : '"' + vencimento + '"', situacao,
                efetivacao == null ? "null" : '"' + efetivacao + '"');
        var resposta = mvc.perform(post(URL).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(resposta, "$.id"));
    }

    private void verificaHistoricoIntegrado(UUID id, long versaoEsperada, String ultimaAcao) throws Exception {
        var historico = mvc.perform(get(URL + "/{id}/historico", id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(ultimaAcao == null ? 1 : 2))
                .andExpect(jsonPath("$[0].acao").value("CADASTRO"))
                .andExpect(jsonPath("$[0].versao").value(ultimaAcao == null ? versaoEsperada : versaoEsperada - 1));
        if (ultimaAcao != null) {
            historico.andExpect(jsonPath("$[1].acao").value(ultimaAcao))
                    .andExpect(jsonPath("$[1].versao").value(versaoEsperada));
        }
        assertThat(versao(id)).isEqualTo(versaoEsperada);
    }

    private void verificaConsultasDeJaneiro(List<UUID> referencia, List<UUID> efetivacao, List<UUID> pendentes,
            List<UUID> vencidas, String receitas, String despesas, String resultado, String receitasPendentes,
            String despesasPendentes, String receitasVencidas, String despesasVencidas) throws Exception {
        var antes = estadoDaListagemTemporal();
        assertThat(idsDaConsulta(consultaTemporal().param("ano", "2027").param("mes", "1")))
                .containsExactlyElementsOf(referencia);
        var caixa = percorrerPaginas(consultaTemporal().param("ano", "2027").param("mes", "1").param("baseData", "EFETIVACAO"));
        var abertas = percorrerPaginas(consultaPendencias().param("ano", "2027").param("mes", "1"));
        var atrasadas = percorrerPaginas(consultaPendencias().param("ano", "2027").param("mes", "1").param("vencidas", "true"));
        assertThat(idsDaPagina(caixa)).containsExactlyElementsOf(efetivacao);
        assertThat(idsDaPagina(abertas)).containsExactlyElementsOf(pendentes);
        assertThat(idsDaPagina(atrasadas)).containsExactlyElementsOf(vencidas).isSubsetOf(idsDaPagina(abertas));
        verificaResumo(consultaResumo("2027").param("mes", "1"), "2027-01-01", "2027-01-31",
                receitas, despesas, resultado, receitasPendentes, despesasPendentes, receitasVencidas, despesasVencidas);
        var valores = lerIndicadores(consultaResumo("2027").param("mes", "1"));
        var entradas = somarPorTipo(caixa, "RECEITA");
        var saidas = somarPorTipo(caixa, "DESPESA");
        var somas = List.of(entradas, saidas, entradas.subtract(saidas),
                somarPorTipo(abertas, "RECEITA"), somarPorTipo(abertas, "DESPESA"),
                somarPorTipo(atrasadas, "RECEITA"), somarPorTipo(atrasadas, "DESPESA"));
        for (int i = 0; i < somas.size(); i++) {
            assertThat(valores.get(i)).isEqualByComparingTo(somas.get(i));
        }
        assertThat(estadoDaListagemTemporal()).isEqualTo(antes);
    }

    private List<UUID> idsDaConsulta(MockHttpServletRequestBuilder consulta) throws Exception {
        return idsDaPagina(percorrerPaginas(consulta));
    }

    private List<Map<String, Object>> percorrerPaginas(MockHttpServletRequestBuilder consulta) throws Exception {
        var requisicao = consulta.param("tamanho", "1").buildRequest(context.getServletContext());
        var primeira = lerResposta(consulta);
        int total = primeira.read("$.totalElementos");
        int totalPaginas = primeira.read("$.totalPaginas");
        assertThat(totalPaginas).isEqualTo(total);
        var registros = new ArrayList<Map<String, Object>>();
        registros.addAll(primeira.<List<Map<String, Object>>>read("$.conteudo"));
        for (int pagina = 1; pagina < totalPaginas; pagina++) {
            var proxima = get(requisicao.getRequestURI()).header("Authorization", "Bearer " + token);
            requisicao.getParameterMap().forEach(proxima::param);
            var paginaAtual = lerResposta(proxima.param("pagina", Integer.toString(pagina)));
            assertThat(paginaAtual.<Integer>read("$.numeroPagina")).isEqualTo(pagina);
            assertThat(paginaAtual.<Integer>read("$.totalElementos")).isEqualTo(total);
            registros.addAll(paginaAtual.<List<Map<String, Object>>>read("$.conteudo"));
        }
        assertThat(registros).hasSize(total);
        assertThat(idsDaPagina(registros)).doesNotHaveDuplicates();
        return registros;
    }

    private com.jayway.jsonpath.DocumentContext lerResposta(MockHttpServletRequestBuilder consulta) throws Exception {
        return JsonPath.parse(mvc.perform(consulta).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    private List<BigDecimal> lerIndicadores(MockHttpServletRequestBuilder consulta) throws Exception {
        var resposta = lerResposta(consulta);
        return List.of("receitasRecebidas", "despesasPagas", "resultado", "receitasPendentes", "despesasPendentes",
                        "receitasVencidas", "despesasVencidas").stream()
                .map(campo -> new BigDecimal(resposta.<Number>read("$." + campo).toString())).toList();
    }

    private static List<UUID> idsDaPagina(List<Map<String, Object>> registros) {
        return registros.stream().map(registro -> UUID.fromString((String) registro.get("id"))).toList();
    }

    private static BigDecimal somarPorTipo(List<Map<String, Object>> registros, String tipo) {
        return registros.stream().filter(registro -> tipo.equals(registro.get("tipo")))
                .map(registro -> new BigDecimal(registro.get("valor").toString())).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private java.util.List<Map<String, Object>> estadoDaListagemTemporal() {
        return jdbc.queryForList("select id from transacao_financeira order by id", UUID.class)
                .stream().map(this::snapshot).toList();
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder consultaTemporal() {
        return get(URL).header("Authorization", "Bearer " + token);
    }

    private UUID inserirLancamentoTemporal(int numero, String tipo, String referencia, String efetivacao) {
        var id = new UUID(0, numero);
        jdbc.update("""
                insert into transacao_financeira
                (id,tipo,data_transacao,valor,categoria,tipo_centro_custo,descricao,situacao,data_efetivacao)
                values (?,?,?,125.50,?,'GERAL','Lançamento de teste',?,?)
                """, id, tipo, LocalDate.parse(referencia), tipo.equals("RECEITA") ? "VENDA_LEITE" : "ENERGIA",
                efetivacao == null ? "PENDENTE" : "EFETIVADO",
                efetivacao == null ? null : LocalDate.parse(efetivacao));
        return id;
    }

    private java.util.List<UUID> prepararListagem() {
        var ids = java.util.stream.IntStream.rangeClosed(1, 5)
                .mapToObj(n -> UUID.fromString("10000000-0000-0000-0000-00000000000" + n)).toList();
        for (int i = 0; i < ids.size(); i++) {
            String tipo = i == 1 || i == 2 ? "RECEITA" : "DESPESA";
            String situacao = i == 1 || i == 3 ? "EFETIVADO" : "PENDENTE";
            LocalDate data = LocalDate.of(2025, i < 2 || i == 4 ? 3 : i == 2 ? 2 : 1, 1);
            jdbc.update("""
                    insert into transacao_financeira
                    (id,tipo,data_transacao,valor,categoria,tipo_centro_custo,descricao,situacao,data_efetivacao)
                    values (?,?,?,125.50,?,'GERAL',?,?,?)
                    """, ids.get(i), tipo, data, tipo.equals("RECEITA") ? "VENDA_LEITE" : "ENERGIA",
                    tipo.equals("RECEITA") ? "Venda de leite" : "Energia da fazenda", situacao,
                    situacao.equals("EFETIVADO") ? data : null);
        }
        jdbc.update("update transacao_financeira set excluido_em=current_timestamp where id=?", ids.get(4));
        return ids;
    }

    @Test
    @DisplayName("@spec:AC-735 @spec:AC-736 Consulta por chave é autenticada, somente leitura e encontra inclusive excluído")
    void recuperaPorChave() throws Exception {
        UUID chave = UUID.randomUUID();
        mvc.perform(post(URL).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                .content(cadastroFinanceiro(chave, "Energia", "100"))).andExpect(status().isCreated());
        UUID id = idDaChave(chave);
        var antes = snapshot(id);
        mvc.perform(get(URL + "/por-chave/{chave}", chave).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id.toString()));
        assertThat(snapshot(id)).isEqualTo(antes);
        jdbc.update("update transacao_financeira set excluido_em=current_timestamp where id=?", id);
        entityManager.clear();
        mvc.perform(get(URL + "/por-chave/{chave}", chave).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.excluidoEm").isNotEmpty());
        mvc.perform(get(URL + "/por-chave/{chave}", chave)).andExpect(status().isUnauthorized());
        mvc.perform(get(URL + "/por-chave/{chave}", UUID.randomUUID()).header("Authorization", "Bearer " + token)).andExpect(status().isNotFound());
        mvc.perform(get(URL + "/por-chave/invalida").header("Authorization", "Bearer " + token)).andExpect(status().isBadRequest());
    }
}
