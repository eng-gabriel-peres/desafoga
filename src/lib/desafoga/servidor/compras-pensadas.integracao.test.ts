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
    const { id: outra } = await repo.pensarCompra(pessoaId, nova);
    const c = await repo.decidirCompra(pessoaId, outra, { decisao: "comprar", compraId: "compra-1" });
    expect(c).toMatchObject({ decisao: "comprar", compraId: "compra-1", metaId: null });
  });

  it("decidir de novo sem metaId/compraId mantém o que estava; null limpa", async () => {
    const { id } = await repo.pensarCompra(pessoaId, nova);
    await repo.decidirCompra(pessoaId, id, { decisao: "guardar", metaId: "meta-1", compraId: "compra-1" });
    const mantida = await repo.decidirCompra(pessoaId, id, { decisao: "comprar" });
    expect(mantida).toMatchObject({ decisao: "comprar", metaId: "meta-1", compraId: "compra-1" });
    const limpa = await repo.decidirCompra(pessoaId, id, { decisao: "desistir", metaId: null });
    expect(limpa).toMatchObject({ metaId: null, compraId: "compra-1" });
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

  describe("rotas", () => {
    let chamar: (acao: string, args: unknown[], sessao: unknown) => Promise<unknown>;
    let entrar: (perfil: string, atual?: unknown) => Promise<{ pessoa?: { id: string } | null }>;

    beforeAll(async () => {
      const { lerSessao } = await import("./sessao");
      const { executar } = await import("./rotas");
      chamar = (acao, args, sessao) => executar(acao as never, args, { rede: null, sessao: sessao as never, definirSessao: () => {} });
      entrar = async (perfil, atual = null) => {
        let nova: { token: string } | null | undefined;
        await executar("sessao.entrarNaDemo" as never, [perfil], { rede: null, sessao: atual as never, definirSessao: (s) => (nova = s) });
        return (await lerSessao(nova!.token))!;
      };
    });

    it("a pessoa pensa, lista e decide a própria compra", async () => {
      const ana = await entrar("ana");
      const p = ana.pessoa!.id;
      const guardada = (await chamar("comprasPensadas.pensar", [p, nova], ana)) as { id: string };
      expect(await chamar("comprasPensadas.listar", [p], ana)).toEqual(expect.arrayContaining([expect.objectContaining({ id: guardada.id })]));
      const r = await chamar("comprasPensadas.decidir", [p, guardada.id, { decisao: "desistir" }], ana);
      expect(r).toMatchObject({ decisao: "desistir" });
    });

    it("recusa valor 0, valor acima de R$ 1 milhão e mais de 24 parcelas", async () => {
      const ana = await entrar("ana");
      const p = ana.pessoa!.id;
      await expect(chamar("comprasPensadas.pensar", [p, { ...nova, valor: 0 }], ana)).rejects.toThrow("Argumentos inválidos");
      await expect(chamar("comprasPensadas.pensar", [p, { ...nova, valor: 100_000_001 }], ana)).rejects.toThrow("Argumentos inválidos");
      await expect(chamar("comprasPensadas.pensar", [p, { ...nova, parcelas: 25 }], ana)).rejects.toThrow("Argumentos inválidos");
      await expect(chamar("comprasPensadas.pensar", [p, { ...nova, taxaMensal: 0.5 }], ana)).rejects.toThrow("Argumentos inválidos");
      await expect(chamar("comprasPensadas.pensar", [p, { ...nova, tipo: "carro" }], ana)).rejects.toThrow("Argumentos inválidos");
    });

    it("o profissional não pensa nem decide em nome da pessoa", async () => {
      const ana = await entrar("ana");
      const paula = await entrar("paula", ana);
      const p = ana.pessoa!.id;
      await expect(chamar("comprasPensadas.pensar", [p, nova], paula)).rejects.toThrow();
      expect(await repo.comprasPensadas(p)).toEqual([]);
      const { id } = await repo.pensarCompra(p, nova);
      await expect(chamar("comprasPensadas.decidir", [p, id, { decisao: "comprar" }], paula)).rejects.toThrow();
      await expect(chamar("comprasPensadas.listar", [p], paula)).rejects.toThrow();
      expect((await repo.comprasPensadas(p))[0].decisao).toBeNull();
    });
  });
});
