/**
 * Compras pensadas no simulador "Posso comprar?": guardar, decidir e montar
 * os dados da simulação. Roda só com TEST_DATABASE_URL.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { NovaCompraPensada } from "@/lib/finance";

const url = process.env.TEST_DATABASE_URL;

const nova: NovaCompraPensada = {
  item: "Celular novo",
  tipo: "celular",
  valor: 240_000,
  parcelas: 10,
  taxaMensal: 0.03,
  necessidade: null,
  veredito: "atrasa-metas",
};

describe.skipIf(!url)("compras pensadas (banco)", () => {
  let repo: typeof import("./repositorio");
  let prisma: typeof import("./prisma").prisma;
  let pessoaId: string;
  let outraId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    repo = await import("./repositorio");
    prisma = (await import("./prisma")).prisma;
  });

  afterAll(async () => {
    await prisma().$disconnect();
  });

  beforeEach(async () => {
    const espaco = await prisma().espaco.create({ data: { tipo: "REAL" } });
    pessoaId = (await prisma().pessoa.create({ data: { espacoId: espaco.id, nome: "Teste", apelido: "Teste", cor: "azul", rendaMensal: 400_000 } })).id;
    outraId = (await prisma().pessoa.create({ data: { espacoId: espaco.id, nome: "Outra", apelido: "Outra", cor: "azul" } })).id;
  });

  it("guarda a compra pensada e devolve sem decisão", async () => {
    const guardada = await repo.pensarCompra(pessoaId, nova);
    expect(guardada).toMatchObject({ ...nova, decisao: null, metaId: null, compraId: null, lembrarEm: null, decididaEm: null });
    const lista = await repo.comprasPensadas(pessoaId);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toEqual(guardada);
    expect(await repo.comprasPensadas(outraId)).toEqual([]);
  });

  it("decidir amanhã grava o dia seguinte em Brasília", async () => {
    const { id } = await repo.pensarCompra(pessoaId, nova);
    const agora = new Date("2026-11-27T23:30:00-03:00");
    const r = await repo.decidirCompra(pessoaId, id, { decisao: "amanha" }, agora);
    expect(r).toMatchObject({ decisao: "amanha", lembrarEm: "2026-11-28", decididaEm: agora.toISOString() });
    expect((await repo.comprasPensadas(pessoaId))[0].lembrarEm).toBe("2026-11-28");
  });

  it("decidir comprar liga a compra registrada e guardar liga a meta", async () => {
    const { id } = await repo.pensarCompra(pessoaId, nova);
    const r = await repo.decidirCompra(pessoaId, id, { decisao: "guardar", metaId: "meta-1" });
    expect(r).toMatchObject({ decisao: "guardar", metaId: "meta-1", lembrarEm: null });
  });

  it("compra de outra pessoa não é encontrada", async () => {
    const { id } = await repo.pensarCompra(outraId, nova);
    await expect(repo.decidirCompra(pessoaId, id, { decisao: "desistir" })).rejects.toBeInstanceOf(repo.NaoEncontrado);
    expect((await repo.comprasPensadas(outraId))[0].decisao).toBeNull();
  });

  it("monta os dados da simulação", async () => {
    await prisma().compraParcelada.create({
      data: {
        pessoaId, chave: "k1", origem: "manual", fonte: "manual", nome: "Sofá", lojaOriginal: "Loja", categoria: "casa",
        valorTotal: 120_000, valorParcela: 20_000, totalParcelas: 6, mesDaPrimeira: "2026-11", compradaEm: "2026-11-05",
      },
    });
    const a = await repo.pensarCompra(pessoaId, nova);
    await repo.pensarCompra(pessoaId, { ...nova, item: "Fone" });
    await repo.decidirCompra(pessoaId, a.id, { decisao: "comprar" });
    const d = await repo.dadosDaSimulacao(pessoaId, new Date("2026-11-27T12:00:00-03:00"));
    expect(d.renda?.valor).toBe(400_000);
    expect(d.parceladas.map((p) => p.nome)).toEqual(["Sofá"]);
    expect(d.cartoes).toEqual([]);
    expect(d.decididas.map((c) => c.id)).toEqual([a.id]);
    expect(d.plano).toHaveProperty("estrategia");
  });
});
