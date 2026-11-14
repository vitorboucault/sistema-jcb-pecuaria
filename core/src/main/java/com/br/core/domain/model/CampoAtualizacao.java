package com.br.core.domain.model;

/** Distingue campo ausente de null explícito em uma correção. */
public record CampoAtualizacao<T>(boolean informado, T valor) {
    public static <T> CampoAtualizacao<T> ausente() { return new CampoAtualizacao<>(false, null); }
    public static <T> CampoAtualizacao<T> de(T valor) { return new CampoAtualizacao<>(true, valor); }
    public T ou(T anterior) { return informado ? valor : anterior; }
}
