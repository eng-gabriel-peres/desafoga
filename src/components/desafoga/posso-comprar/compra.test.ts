import { describe, expect, it } from "vitest";
import type { CompraPensada } from "@/lib/finance";
import {
  PASSO,
  categoriaDoTipo,
  conferirParcela,
  passoAoReabrir,
  pensadaParaRever,
  iconeDoTipo,
  mesCurto,
  metaDoCaminho,
  sugestaoDaDecisao,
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

describe("depois do veredito", () => {
  const compra = { item: "Celular", tipo: "celular" as const, valor: 750_000, parcelas: 12, taxaMensal: 0.03, jurosInformados: "nao-sei" as const, necessidade: "quero" as const };

  it("sugere a decisão pela necessidade e pelo veredito", () => {
    expect(sugestaoDaDecisao("impulso", "cabe")).toBe("amanha");
    expect(sugestaoDaDecisao("impulso", "nao-compraria")).toBe("amanha");
    expect(sugestaoDaDecisao("quero", "nao-compraria")).toBe("guardar");
    expect(sugestaoDaDecisao("preciso", "esperaria")).toBe("guardar");
    expect(sugestaoDaDecisao("quero", "cabe")).toBeNull();
    expect(sugestaoDaDecisao(null, "atrasa-metas")).toBeNull();
  });

  it("leva o tipo para a categoria do Registrar e o ícone da meta", () => {
    expect(categoriaDoTipo("roupa")).toBe("Roupa");
    expect(categoriaDoTipo("casa")).toBe("Casa");
    expect(categoriaDoTipo("beleza")).toBe("Farmácia");
    expect(categoriaDoTipo("celular")).toBe("Outro");
    expect(iconeDoTipo("celular")).toBe("smartphone");
    expect(iconeDoTipo("viagem")).toBe("plane");
    expect(iconeDoTipo("casa")).toBe("home");
    expect(iconeDoTipo("educacao")).toBe("graduation-cap");
    expect(iconeDoTipo("roupa")).toBe("gift");
  });

  it("monta a meta do caminho de juntar, com prazo no último dia do mês da compra", () => {
    expect(metaDoCaminho(compra, { tipo: "juntar", porMes: 62_500, meses: 12, mesDaCompra: "2027-02" })).toEqual({
      nome: "Celular",
      icone: "smartphone",
      cor: "azul",
      alvo: 750_000,
      inicial: 0,
      modo: "prazo",
      frequencia: "mes",
      valorPorPeriodo: 62_500,
      prazo: "2027-02-28",
      lembrete: true,
    });
    expect(metaDoCaminho(compra, { tipo: "juntar-rapido", porMes: 80_000, meses: 10, mesDaCompra: "2028-02", cortes: [] }).prazo).toBe("2028-02-29");
  });

  it("escreve o mês curto", () => {
    expect(mesCurto("2027-07")).toBe("jul/27");
    expect(mesCurto("2026-12")).toBe("dez/26");
  });
});

describe("voltar depois do veredito", () => {
  it("caminhos volta ao veredito; decisão volta aos caminhos (ou ao veredito, se veio direto); o fim volta à decisão", () => {
    expect(passoAnterior(PASSO.caminhos, false)).toBe(PASSO.veredito);
    expect(passoAnterior(PASSO.decisao, false)).toBe(PASSO.caminhos);
    expect(passoAnterior(PASSO.decisao, false, true)).toBe(PASSO.veredito);
    expect(passoAnterior(PASSO.fim, true)).toBe(PASSO.decisao);
    expect(passoAnterior(PASSO.veredito, true)).toBe(PASSO.renda);
  });
});

describe("cartão da Hoje", () => {
  const pensada = (id: string, decisao: CompraPensada["decisao"], lembrarEm: string | null): CompraPensada => ({
    id, item: "Celular", tipo: "celular", valor: 200000, parcelas: 1, taxaMensal: 0, necessidade: null, veredito: "cabe",
    decisao, metaId: null, compraId: null, lembrarEm, criadaEm: "2026-11-27T12:00:00.000Z", decididaEm: null,
  });
  it("mostra a compra de 'decidir amanhã' a partir do dia marcado", () => {
    const lista = [pensada("a", "amanha", "2026-12-02"), pensada("b", "desistir", null), pensada("c", "amanha", "2026-11-30")];
    expect(pensadaParaRever(lista, "2026-11-29")).toBeNull();
    expect(pensadaParaRever(lista, "2026-11-30")?.id).toBe("c");
    expect(pensadaParaRever(lista, "2026-12-03")?.id).toBe("a");
    expect(pensadaParaRever([pensada("d", "comprar", "2026-11-30")], "2026-12-01")).toBeNull();
  });
});

describe("achados da revisão na tela", () => {
  it("I-5: parcela que dá juros acima de 20% ao mês é tratada como digitação errada", () => {
    expect(conferirParcela(100_000, 10, 25_000)).toBe("alta");
    expect(conferirParcela(750_000, 12, 177_900)).toBe("alta");
    expect(conferirParcela(750_000, 12, 77_900)).toBeNull();
    expect(conferirParcela(100_000, 10, 9_000)).toBe("baixa");
  });

  it("I-4: compra pensada reaberta com valor fora da faixa volta para a pergunta do valor", () => {
    const base: CompraPensada = {
      id: "x", item: "Apartamento", tipo: "casa", valor: 1_000_000_000, parcelas: 1, taxaMensal: 0, necessidade: null, veredito: "nao-compraria",
      decisao: null, metaId: null, compraId: null, lembrarEm: null, criadaEm: "2026-11-27T12:00:00.000Z", decididaEm: null,
    };
    expect(passoAoReabrir(base, true)).toBe(PASSO.valor);
    expect(passoAoReabrir({ ...base, valor: 300_000 }, true)).toBe(PASSO.veredito);
    expect(passoAoReabrir({ ...base, valor: 300_000 }, false)).toBe(PASSO.renda);
  });
});
