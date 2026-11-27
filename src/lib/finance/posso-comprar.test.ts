import { describe, expect, test } from "vitest";
import type { CompraParcelada } from "@/lib/banco/tipos";
import { caminhosParaCaber, gastoDoDiaADia, parcelaDaCompra, simularCompra, taxaPelaParcela, type CompraPensada, type CompraSimulada, type DadosDaSimulacao } from "./posso-comprar";
import { compromissosDoMes, totaisDoMes } from "./contas";
import { dinheiroDoMes } from "./mes";
import type { Categoria, Compra, ContaFixa, Divida, Meta } from "./tipos";

const agora = new Date(2026, 10, 27, 12); // 27 de novembro de 2026
const diasAtras = (n: number) => new Date(agora.getTime() - n * 86_400_000).toISOString();

const compraAVista = (diasDepois: number, valor: number): Compra => ({
  id: `c${diasDepois}-${valor}`, item: "Mercado", categoria: "Mercado", valor, emocao: 3, necessidade: "sim", quando: diasAtras(diasDepois), via: "app", avaliacaoProfissional: null,
});
const compraManual = (extra: Partial<Compra>): Compra => ({ ...compraAVista(40, 0), id: "manual", item: "Sofá", categoria: "Casa", ...extra });

const aluguel: ContaFixa = { id: "a", nome: "Aluguel", categoria: "moradia", valor: 100000, vencimento: 10, variavel: false, debitoAutomatico: false, lembrete: false };
const viagem: Meta = {
  id: "m1", nome: "Viagem", icone: "plane", cor: "azul", alvo: 360000, inicial: 0, modo: "valor", frequencia: "mes", valorPorPeriodo: 30000,
  prazo: null, criadaEm: "2026-11-01", lembrete: false, depositos: [],
};
const divida = (extra: Partial<Divida>): Divida => ({ id: "d1", tipo: "cartao", nome: "Cartão", detalhe: "", saldo: 100000, taxaMensal: 0.14, parcelaMinima: 10000, vencimento: 10, ...extra });

// R$ 600/mês à vista nos últimos 90 dias (3 meses de R$ 600).
const base: DadosDaSimulacao = {
  renda: { valor: 300000, dia: 5 },
  contas: [aluguel],
  dividas: [],
  plano: { valorMensal: 0, estrategia: "mais-cara" },
  parceladas: [],
  cartoes: [],
  metas: [viagem],
  compras: [compraAVista(90, 60000), compraAVista(60, 60000), compraAVista(30, 60000)],
  orcamentos: [],
  decididas: [],
};

const compra = (extra: Partial<CompraSimulada>): CompraSimulada => ({ item: "Celular", tipo: "celular", valor: 100000, parcelas: 1, taxaMensal: 0, jurosInformados: "nao", necessidade: "quero", ...extra });

const pensada = (extra: Partial<CompraPensada>): CompraPensada => ({
  id: "p1", item: "Notebook", tipo: "eletronico", valor: 120000, parcelas: 4, taxaMensal: 0, necessidade: "quero", veredito: "cabe", decisao: "comprar",
  metaId: null, compraId: null, lembrarEm: null, criadaEm: diasAtras(10), decididaEm: diasAtras(10), ...extra,
});

describe("posso-comprar", () => {
  test("parcelaDaCompra sem juros divide; com 3% usa Price", () => {
    expect(parcelaDaCompra(120000, 12, 0)).toEqual({ parcela: 10000, total: 120000, juros: 0 });
    const r = parcelaDaCompra(775000, 12, 0.03);
    expect(r.parcela).toBe(77858);
    expect(r.juros).toBe(r.total - 775000);
  });

  test("taxaPelaParcela devolve a taxa que gera a parcela informada", () => {
    expect(taxaPelaParcela(775000, 12, 77858)).toBeCloseTo(0.03, 3);
    expect(taxaPelaParcela(120000, 12, 10000)).toBe(0);
  });

  test("gastoDoDiaADia faz a média mensal só das compras à vista", () => {
    const g = gastoDoDiaADia([...base.compras, compraManual({ valor: 900000, parcelas: 12 })], agora);
    expect(g).toMatchObject({ porMes: 60000, dias: 90, porCategoria: { Mercado: 60000 } });
  });

  test("cabe: sobra depois da parcela cobre folga e metas", () => {
    // livre = 3000 - 1000 - 600 - 300(meta) - 300(folga) = 800; parcela 500
    const s = simularCompra(compra({ valor: 300000, parcelas: 6 }), base, agora);
    expect(s.veredito).toBe("cabe");
    expect(s.parcela).toBe(50000);
    expect(s.sobraComParcela).toBe(90000);
    expect(s.piorMes).toBe("2026-12");
    expect(s.metasAfetadas).toEqual([]);
  });

  test("atrasa metas: cabe na folga mas come o dinheiro da meta", () => {
    const s = simularCompra(compra({ valor: 600000, parcelas: 6 }), base, agora); // parcela 1000
    expect(s.veredito).toBe("atrasa-metas");
    expect(s.metasAfetadas[0]).toMatchObject({ nome: "Viagem", mesesAMais: expect.any(Number) });
    expect(s.metasAfetadas[0].mesesAMais).toBeGreaterThan(0);
    // faltam 600 + 300 - 400 = 200 por mês durante 6 meses: a meta guarda 100 em vez de 300
    expect(s.metasAfetadas[0]).toMatchObject({ antes: "2027-11", depois: "2028-03", mesesAMais: 4 });
  });

  test("não compraria: sobra abaixo da folga", () => {
    expect(simularCompra(compra({ valor: 1200000, parcelas: 6 }), base, agora).veredito).toBe("nao-compraria");
  });

  test("dívida cara + parcelado com juros nunca é 'cabe'", () => {
    const comDivida = { ...base, dividas: [divida({ taxaMensal: 0.14, saldo: 100000 })] };
    const s = simularCompra(compra({ valor: 120000, parcelas: 12, taxaMensal: 0.03, jurosInformados: "sim" }), comDivida, agora);
    expect(s.veredito).toBe("esperaria");
    expect(s.dividaCara?.taxaMensal).toBe(0.14);
    // sem juros, a dívida cara não muda o veredito
    expect(simularCompra(compra({ valor: 120000, parcelas: 12 }), comDivida, agora).veredito).not.toBe("esperaria");
  });

  test("'não sei' o juro conta 3% ao mês", () => {
    const s = simularCompra(compra({ valor: 120000, parcelas: 12, jurosInformados: "nao-sei" }), base, agora);
    expect(s.parcela).toBe(parcelaDaCompra(120000, 12, 0.03).parcela);
  });

  test("sem renda: veredito não é 'cabe' e marca a lacuna", () => {
    const s = simularCompra(compra({ valor: 100000, parcelas: 1 }), { ...base, renda: null }, agora);
    expect(s.lacunas).toContain("sem-renda");
    expect(s.veredito).not.toBe("cabe");
    expect(s.sobraComParcela).toBeNull();
  });

  test("menos de 30 dias de compras marca pouco-historico e usa os orçamentos se maiores", () => {
    const poucas = { ...base, compras: [compraAVista(10, 20000)], orcamentos: [{ categoria: "Mercado" as const, limite: 50000 }] };
    const s = simularCompra(compra({}), poucas, agora);
    expect(s.lacunas).toContain("pouco-historico");
    expect(s.conta.diaADia).toBe(50000);
    expect(simularCompra(compra({}), base, agora).lacunas).not.toContain("pouco-historico");
  });

  test("parcelada registrada à mão fica fora do dia a dia e entra pela parcela", () => {
    const mesPassado = diasAtras(40);
    const comParcelada = { ...base, compras: [...base.compras, compraManual({ valor: 900000, parcelas: 12, valorDaParcela: 75000, quando: mesPassado })] };
    const s = simularCompra(compra({ valor: 100000, parcelas: 1 }), comParcelada, agora);
    expect(s.conta.diaADia).toBe(60000);
    expect(s.conta.compromissos).toBe(100000 + 75000);
  });

  test("parcelada à mão sem valor da parcela conta pela divisão do total", () => {
    const semParcela = { ...base, compras: [...base.compras, compraManual({ valor: 900000, parcelas: 12, quando: diasAtras(40) })] };
    const s = simularCompra(compra({ valor: 100000, parcelas: 1 }), semParcela, agora);
    expect(s.conta.compromissos).toBe(100000 + 75000);
    expect(s.conta.diaADia).toBe(60000);
  });

  test("compra decidida sem compraId conta por 30 dias", () => {
    const pequena = compra({ valor: 100000, parcelas: 1 });
    const recente = simularCompra(pequena, { ...base, decididas: [pensada({})] }, agora);
    expect(recente.conta.compromissos).toBe(100000 + 30000);
    const antiga = simularCompra(pequena, { ...base, decididas: [pensada({ decididaEm: diasAtras(40) })] }, agora);
    expect(antiga.conta.compromissos).toBe(100000);
    const guardada = simularCompra(pequena, { ...base, decididas: [pensada({ decisao: "guardar" })] }, agora);
    expect(guardada.conta.compromissos).toBe(100000);
  });

  test("compra decidida deixa de contar quando aparece a parcelada do banco", () => {
    const doBanco: CompraParcelada = {
      id: "b1", chave: "k", origem: "conta-1", fonte: "pluggy", nome: "Notebook", lojaOriginal: "LOJA", categoria: "Outro", valorTotal: 123600, valorParcela: 30900,
      totalParcelas: 4, mesDaPrimeira: "2026-12", compradaEm: "2026-11-18", compradaEmEstimada: false, compraId: null, parcelasVistas: [],
    };
    const s = simularCompra(compra({ valor: 100000, parcelas: 1 }), { ...base, parceladas: [doBanco], decididas: [pensada({})] }, agora);
    expect(s.conta.compromissos).toBe(100000 + 30900);
  });

  describe("caminhosParaCaber", () => {
    const naCategoria = (categoria: Categoria, diasDepois: number, valor: number): Compra => ({ ...compraAVista(diasDepois, valor), id: `${categoria}${diasDepois}`, categoria });
    // Lazer R$ 500/mês e Roupa R$ 300/mês, além do Mercado de R$ 600/mês.
    const comCortes: DadosDaSimulacao = {
      ...base,
      renda: { valor: 400000, dia: 5 },
      compras: [...base.compras, ...[90, 60, 30].flatMap((d) => [naCategoria("Lazer", d, 50000), naCategoria("Roupa", d, 30000)])],
    };
    const media: Partial<Record<Categoria, number>> = { Lazer: 50000, Roupa: 30000, Mercado: 60000 };
    const atrasa = compra({ valor: 660000, parcelas: 6 }); // parcela R$ 1.100: faltam R$ 200 por mês
    const caminhos = (c: CompraSimulada, d: DadosDaSimulacao) => caminhosParaCaber(c, simularCompra(c, d, agora), d, agora);
    const sobraDoMes = (d: DadosDaSimulacao) => {
      const t = totaisDoMes(compromissosDoMes(d.contas, d.dividas, d.plano, [], agora), d.renda);
      return dinheiroDoMes({ renda: t.renda, contas: t.contas, parcelas: t.parcelas, metas: d.metas, orcamentos: d.orcamentos }).sobra!;
    };

    test("gastar menos só aparece quando não cabe, e corta no máximo 30% das categorias de corte", () => {
      expect(simularCompra(atrasa, comCortes, agora).veredito).toBe("atrasa-metas");
      const c = caminhos(atrasa, comCortes).find((x) => x.tipo === "gastar-menos");
      expect(c).toBeDefined();
      if (c?.tipo !== "gastar-menos") return;
      expect(c.porMes).toBe(20000);
      expect(c.cortes.reduce((s, x) => s + x.valor, 0)).toBe(c.porMes);
      for (const corte of c.cortes) expect(corte.valor).toBeLessThanOrEqual(Math.round(media[corte.categoria]! * 0.3));
      expect(c.cortes.map((x) => x.categoria)).not.toContain("Mercado");
    });

    test("sem caminho de corte quando 30% não basta", () => {
      // base só tem Mercado: nada para cortar.
      const c = compra({ valor: 600000, parcelas: 6 });
      expect(simularCompra(c, base, agora).veredito).toBe("atrasa-metas");
      expect(caminhos(c, base).some((x) => x.tipo === "gastar-menos" || x.tipo === "juntar-rapido")).toBe(false);
      // com Lazer e Roupa, mas faltando mais que os 30% (R$ 240)
      const grande = compra({ valor: 720000, parcelas: 6 }); // parcela R$ 1.200: faltam R$ 300
      expect(caminhos(grande, comCortes).some((x) => x.tipo === "gastar-menos")).toBe(false);
    });

    test("juntar: meses = ceil(valor à vista / livre por mês), e o livre não passa de dinheiroDoMes().sobra", () => {
      const j = caminhos(atrasa, comCortes).find((x) => x.tipo === "juntar")!;
      expect(j.porMes).toBe(90000); // 4000 - 1000 - 1400 - 300 - 400
      expect(j.porMes).toBeLessThanOrEqual(sobraDoMes(comCortes));
      expect(j.meses).toBe(Math.ceil(atrasa.valor / j.porMes));
      expect(j.mesDaCompra).toBe("2027-07");
      // orçamentos reduzem a sobra do mês: o livre acompanha, para a meta não ser recusada.
      const comOrcamento = { ...comCortes, orcamentos: [{ categoria: "Mercado" as const, limite: 200000 }] };
      const apertado = caminhos(atrasa, comOrcamento).find((x) => x.tipo === "juntar")!;
      expect(apertado.porMes).toBe(sobraDoMes(comOrcamento));
      expect(apertado.porMes).toBeLessThan(90000);
    });

    test("juntar-rapido chega antes de juntar", () => {
      const todos = caminhos(atrasa, comCortes);
      const normal = todos.find((x) => x.tipo === "juntar")!;
      const rapido = todos.find((x) => x.tipo === "juntar-rapido")!;
      expect(rapido.porMes).toBe(normal.porMes + 20000);
      expect(rapido.meses).toBeLessThan(normal.meses);
    });

    test("juntar-rapido não passa da sobra do mês quando um orçamento aperta", () => {
      const comOrcamento = { ...comCortes, orcamentos: [{ categoria: "Mercado" as const, limite: 200000 }] };
      const todos = caminhos(atrasa, comOrcamento);
      const sobra = sobraDoMes(comOrcamento);
      for (const x of todos) if (x.tipo !== "gastar-menos") expect(x.porMes).toBeLessThanOrEqual(sobra);
      expect(todos.some((x) => x.tipo === "juntar-rapido")).toBe(false);
      // folga parcial: o rápido existe, mas limitado à sobra
      const folgado = { ...comCortes, orcamentos: [{ categoria: "Mercado" as const, limite: 100000 }] };
      const r = caminhos(atrasa, folgado).find((x) => x.tipo === "juntar-rapido");
      expect(r?.porMes).toBeLessThanOrEqual(sobraDoMes(folgado));
    });

    test("sem sobra livre, não há caminho de juntar", () => {
      const semSobra = { ...comCortes, renda: { valor: 200000, dia: 5 } };
      expect(caminhos(atrasa, semSobra).some((x) => x.tipo === "juntar" || x.tipo === "juntar-rapido")).toBe(false);
    });

    test("veredito 'cabe' não oferece gastar menos", () => {
      const c = compra({ valor: 300000, parcelas: 6 });
      expect(simularCompra(c, comCortes, agora).veredito).toBe("cabe");
      expect(caminhos(c, comCortes).some((x) => x.tipo === "gastar-menos" || x.tipo === "juntar-rapido")).toBe(false);
    });

    test("sem renda, nenhum caminho", () => {
      expect(caminhos(atrasa, { ...comCortes, renda: null })).toEqual([]);
    });
  });
});
