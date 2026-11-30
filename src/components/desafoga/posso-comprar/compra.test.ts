import { describe, expect, it } from "vitest";
import type { CompraPensada } from "@/lib/finance";
import {
  PASSO,
  compraCompleta,
  compraDaPensada,
  compraDaUrl,
  depoisDaNecessidade,
  itemDoTipo,
  passoAnterior,
  passosComPergunta,
  reaisRedondos,
  taxaDaCompra,
  textoDoValor,
  tipoPeloItem,
  valorValido,
} from "./compra";

describe("compraDaUrl", () => {
  it("lê item, valor em reais e parcelas, e acha o tipo pelo nome", () => {
    expect(compraDaUrl({ item: "celular novo", valor: "7500", parcelas: "12" })).toEqual({ item: "Celular novo", tipo: "celular", valor: 750_000, parcelas: 12 });
    expect(compraDaUrl({ valor: "1.299,90" })).toEqual({ valor: 129_990 });
  });

  it("deixa de fora o que não é válido", () => {
    expect(compraDaUrl({ item: "  ", valor: "0", parcelas: "30" })).toEqual({});
    expect(compraDaUrl({ valor: "20000000", parcelas: "2.5" })).toEqual({});
    expect(compraDaUrl({ item: "Bicicleta", parcelas: "0" })).toEqual({ item: "Bicicleta" });
    expect(compraDaUrl({ item: ["Tv", "x"] })).toEqual({ item: "Tv", tipo: "eletronico" });
  });

  it("corta o nome em 60 letras", () => {
    expect(compraDaUrl({ item: "a".repeat(80) }).item).toHaveLength(60);
  });
});

describe("tipoPeloItem", () => {
  it("reconhece palavras comuns", () => {
    expect(tipoPeloItem("iPhone 15")).toBe("celular");
    expect(tipoPeloItem("tênis de corrida")).toBe("roupa");
    expect(tipoPeloItem("passagem para Salvador")).toBe("viagem");
    expect(tipoPeloItem("bicicleta")).toBeNull();
  });
});

describe("itemDoTipo", () => {
  it("o nome da Luana fica; senão o nome do tipo; 'outra' pede o nome", () => {
    expect(itemDoTipo("roupa", "Celular", "Tênis")).toBe("Tênis");
    expect(itemDoTipo("celular", "", undefined)).toBe("Celular");
    expect(itemDoTipo("outra", "Celular", undefined)).toBe("");
    expect(itemDoTipo("outra", "Bicicleta", undefined)).toBe("Bicicleta");
  });
});

describe("taxa e compra completa", () => {
  it("'Não sei' conta 3% ao mês; à vista não tem juros", () => {
    expect(taxaDaCompra({ parcelas: 12, jurosInformados: "nao-sei" })).toBe(0.03);
    expect(taxaDaCompra({ parcelas: 12, jurosInformados: "sim", taxaMensal: 0.025 })).toBe(0.025);
    expect(taxaDaCompra({ parcelas: 12, jurosInformados: "nao", taxaMensal: 0.025 })).toBe(0);
    expect(taxaDaCompra({ parcelas: 1, jurosInformados: "nao-sei" })).toBe(0);
  });

  it("só fica completa com tudo respondido", () => {
    const base = { item: "Celular", tipo: "celular" as const, valor: 750_000, parcelas: 12, taxaMensal: 0, jurosInformados: "nao" as const, necessidade: "quero" as const };
    expect(compraCompleta(base)).toBe(true);
    expect(compraCompleta({ ...base, necessidade: null })).toBe(true);
    expect(compraCompleta({ ...base, necessidade: undefined })).toBe(false);
    expect(compraCompleta({ ...base, valor: 0 })).toBe(false);
    expect(compraCompleta({ ...base, item: " " })).toBe(false);
    expect(compraCompleta({ ...base, jurosInformados: undefined })).toBe(false);
    expect(compraCompleta({ ...base, parcelas: 1, jurosInformados: undefined })).toBe(true);
  });

  it("valor vai de R$ 1 a R$ 1 milhão", () => {
    expect(valorValido(99)).toBe(false);
    expect(valorValido(100)).toBe(true);
    expect(valorValido(100_000_000)).toBe(true);
    expect(valorValido(100_000_001)).toBe(false);
    expect(valorValido(null)).toBe(false);
  });
});

describe("compraDaPensada", () => {
  it("volta com a taxa guardada", () => {
    const p = { item: "Celular", tipo: "celular", valor: 750_000, parcelas: 12, taxaMensal: 0.03, necessidade: null } as CompraPensada;
    expect(compraDaPensada(p)).toMatchObject({ jurosInformados: "sim", taxaMensal: 0.03, necessidade: null });
    expect(compraDaPensada({ ...p, taxaMensal: 0 }).jurosInformados).toBe("nao");
  });
});

describe("passos", () => {
  it("pula a renda quando já existe e volta para a última pergunta", () => {
    expect(depoisDaNecessidade(true)).toBe(PASSO.analisando);
    expect(depoisDaNecessidade(false)).toBe(PASSO.renda);
    expect(passoAnterior(PASSO.veredito, false)).toBe(PASSO.necessidade);
    expect(passoAnterior(PASSO.analisando, true)).toBe(PASSO.renda);
    expect(passoAnterior(PASSO.valor, false)).toBe(PASSO.tipo);
    expect(passosComPergunta(false)).toEqual([1, 2, 3, 4]);
    expect(passosComPergunta(true)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("formatos", () => {
  it("arredonda para o real e escreve o valor do campo", () => {
    expect(reaisRedondos(77_949)).toBe("R$ 779");
    expect(reaisRedondos(934_300)).toBe("R$ 9.343");
    expect(textoDoValor(750_000)).toBe("7.500");
    expect(textoDoValor(750_050)).toBe("7.500,50");
    expect(textoDoValor(0)).toBe("");
  });
});
