import type { TipoRenda } from "../../api/types";

export const ROTULO_TIPO_RENDA: Record<TipoRenda, string> = {
    bolsa_academica: "Bolsa acadêmica",
    estagio: "Estágio",
    clt: "CLT",
    pj: "PJ",
};

export const CURSOS = ["Aeroespacial", "Automotiva", "Eletrônica", "Energia", "Software"] as const;

export const HOJE_DEMONSTRACAO = "2026-11-18";
