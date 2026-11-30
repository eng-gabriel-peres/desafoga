import { describe, expect, it } from "vitest";
import { materializar, PROFISSIONAIS, SEMENTES } from "@/fixtures/desafoga";
import { compararExtra } from "@/lib/finance";
import { formatarReais } from "@/lib/dinheiro";
import { montarContexto } from "./contexto";
import { ESTADO_INICIAL, iniciarRegistro, responder, type ContextoAssistente, type EstadoConversa } from "./conversa";
import { adivinharCategoria, entender, indicaSofrimentoIntenso, lerEmocao, lerNecessidade, nomeDaCompra } from "./entender";
import { NOME_DA_EMOCAO } from "./textos";

const AGORA = new Date(2026, 10, 16, 15, 0);
const ana = materializar(SEMENTES[0], AGORA);
const ctx: ContextoAssistente = {
  pessoa: ana.persona,
  memoria: ana.memoria,
  profissionais: PROFISSIONAIS,
  responsavel: PROFISSIONAIS[0],
  compras: ana.compras,
  dividas: ana.dividas,
  plano: ana.plano,
  faturas: ana.faturas,
  orcamentos: ana.orcamentos,
  metas: ana.metas,
  contas: ana.contas,
  pagamentos: ana.pagamentos,
  renda: ana.renda,
  agora: AGORA,
  canal: "whatsapp",
};

describe("entender a mensagem", () => {
  it("reconhece compra com valor", () => {
    expect(entender("comprei pão 12")).toEqual({ tipo: "compra", item: "Pão", valor: 1200 });
    expect(entender("gastei 140 em maquiagem")).toEqual({ tipo: "compra", item: "Maquiagem", valor: 14000 });
    expect(entender("lanche 32,50")).toEqual({ tipo: "compra", item: "Lanche", valor: 3250 });
  });

  it("reconhece compra sem valor", () => {
    expect(entender("comprei um tênis")).toEqual({ tipo: "compra", item: "Tênis", valor: null });
  });

  it("reconhece simulação, plano, juros e resumo", () => {
    expect(entender("e se eu pagar 200 a mais?")).toEqual({ tipo: "extra", valor: 20000 });
    expect(entender("Plano")).toEqual({ tipo: "plano" });
    expect(entender("quanto eu pago de juros?")).toEqual({ tipo: "juros" });
    expect(entender("resumo")).toEqual({ tipo: "resumo" });
  });

  it("o resto é conversa livre", () => {
    expect(entender("tô triste hoje, foi um dia difícil no trabalho")).toEqual({ tipo: "livre" });
    expect(entender("tô com vontade de comprar uma roupa")).toEqual({ tipo: "vontade-de-comprar" });
  });

  it("detecta sofrimento intenso sem confundir com desabafo comum", () => {
    expect(indicaSofrimentoIntenso("às vezes penso em me matar")).toBe(true);
    expect(indicaSofrimentoIntenso("Não quero mais viver assim")).toBe(true);
    expect(indicaSofrimentoIntenso("não aguento mais essa fatura")).toBe(false);
  });

  it("lê emoção, necessidade, nome e categoria", () => {
    expect(lerEmocao("2")).toBe(2);
    expect(lerEmocao("Muito feliz")).toBe(5);
    expect(lerEmocao("sei lá")).toBeNull();
    expect(lerNecessidade("Não sei")).toBe("talvez");
    expect(lerNecessidade("não")).toBe("nao");
    expect(lerNecessidade("Sim")).toBe("sim");
    expect(nomeDaCompra("comprei um tênis de corrida 399")).toBe("Tênis de corrida");
    expect(nomeDaCompra("gastei 140 em maquiagem")).toBe("Maquiagem");
    expect(nomeDaCompra("comprei 50")).toBe("Compra");
    expect(adivinharCategoria("Pão")).toBe("Mercado");
    expect(adivinharCategoria("Fone")).toBe("Outro");
  });

  it("lê cada carinha da conversa pelo rótulo do botão", () => {
    expect(NOME_DA_EMOCAO).toEqual({ 1: "Muito triste", 2: "Triste", 3: "Normal", 4: "Feliz", 5: "Muito feliz" });
    for (const [valor, rotulo] of Object.entries(NOME_DA_EMOCAO)) {
      expect(lerEmocao(rotulo)).toBe(Number(valor));
      expect(lerEmocao(rotulo.toLowerCase())).toBe(Number(valor));
    }
  });

  it("não confunde palavra inteira com pedaço de outra", () => {
    // "normal" termina em "mal" e "também" termina em "bem".
    expect(lerEmocao("normal")).toBe(3);
    expect(lerEmocao("tudo normal")).toBe(3);
    expect(lerEmocao("também")).toBeNull();
    // E as palavras soltas continuam valendo.
    expect(lerEmocao("estava mal")).toBe(2);
    expect(lerEmocao("estava bem")).toBe(4);
  });
});

describe("conversa da Luana", () => {
  function conversar(...mensagens: string[]) {
    let estado: EstadoConversa = ESTADO_INICIAL;
    const resultados = mensagens.map((m) => {
      const r = responder(estado, m, ctx);
      estado = r.estado;
      return r;
    });
    return { estado, resultados, ultima: resultados.at(-1)! };
  }

  it("registra a compra perguntando emoção e necessidade", () => {
    const { resultados, ultima, estado } = conversar("comprei pão 12", "3", "Sim");
    expect(resultados[0].respostas[0].respostasRapidas).toHaveLength(6);
    expect(resultados[1].respostas[0].texto).toBe("Essa compra era necessária?");
    expect(ultima.efeitos).toEqual([
      {
        tipo: "registrar-compra",
        compra: { item: "Pão", categoria: "Mercado", valor: 1200, emocao: 3, necessidade: "sim", via: "whatsapp" },
      },
    ]);
    expect(ultima.respostas[0].texto).toContain("Anotado: Pão, R$ 12,00.");
    expect(ultima.respostas[0].texto).toContain("Sua nota de hoje agora é");
    expect(estado).toEqual(ESTADO_INICIAL);
  });

  it("registra várias compras contadas de uma vez com a mesma emoção", () => {
    const inicio = iniciarRegistro([
      { item: "Almoço", valor: 3500, categoria: "Comida pronta" },
      { item: "Uber", valor: 1850 },
    ]);
    expect(inicio.respostas[0].texto).toContain("Anotei 2 compras");
    const emocao = responder(inicio.estado, "4", ctx);
    expect(emocao.respostas[0].texto).toBe("Essas compras eram necessárias?");
    const fim = responder(emocao.estado, "sim", ctx);
    expect(fim.efeitos).toHaveLength(2);
    expect(fim.efeitos[0]).toMatchObject({ compra: { item: "Almoço", categoria: "Comida pronta", emocao: 4, via: "whatsapp" } });
    expect(fim.respostas[0].texto).toContain("• Uber, R$ 18,50");
  });

  it("aceita \"não lembro\" como a pessoa estava: registra sem emoção, sem mexer na nota do dia", () => {
    const inicio = iniciarRegistro([{ item: "Shopee", valor: 8990, categoria: "Outro" }]);
    expect(inicio.respostas[0].respostasRapidas?.map((r) => r.rotulo)).toContain("Não lembro");
    for (const resposta of ["não lembro", "Não lembro", "esqueci", "nem lembro"]) {
      const emocao = responder(inicio.estado, resposta, ctx);
      expect(emocao.estado).toMatchObject({ etapa: "necessidade", emocao: null });
    }
    const fim = responder(responder(inicio.estado, "não lembro", ctx).estado, "sim", ctx);
    expect(fim.efeitos[0]).toMatchObject({ compra: { item: "Shopee", emocao: null, naoLembra: true, necessidade: "sim" } });
    expect(fim.respostas[0].texto).toContain("Você estava: não lembra");
    expect(fim.respostas[0].texto).not.toContain("Sua nota de hoje agora é NaN");
  });

  it("quem acompanha o dinheiro: depois de \"era necessária?\", a Luana pergunta como pagou", () => {
    const comCartao: ContextoAssistente = { ...ctx, acompanhaODinheiro: true, cartoes: [{ id: "nu", nome: "Nubank" }, { id: "it", nome: "Itaú" }] };
    const inicio = iniciarRegistro([{ item: "Tênis", valor: 19990, categoria: "Roupa" }]);
    const nec = responder(responder(inicio.estado, "2", comCartao).estado, "não", comCartao);
    expect(nec.respostas[0].texto).toBe("Como você pagou?");
    expect(nec.respostas[0].respostasRapidas?.map((r) => r.rotulo)).toEqual(["Débito ou Pix", "Dinheiro", "Nubank", "Itaú"]);
    const noCartao = responder(nec.estado, "nubank", comCartao);
    expect(noCartao.efeitos[0]).toMatchObject({ compra: { item: "Tênis", meio: "cartao", cartaoId: "nu" } });
    expect(responder(nec.estado, "pix", comCartao).efeitos[0]).toMatchObject({ compra: { meio: "conta", cartaoId: null } });
    expect(responder(nec.estado, "em dinheiro", comCartao).efeitos[0]).toMatchObject({ compra: { meio: "dinheiro" } });
    // "Cartão" com mais de um cartão: pergunta qual.
    expect(responder(nec.estado, "cartão", comCartao).estado).toMatchObject({ etapa: "pagamento" });
    // Sem acompanhar o dinheiro, registra direto (como antes).
    const semAcompanhar = responder(responder(inicio.estado, "2", ctx).estado, "não", ctx);
    expect(semAcompanhar.efeitos).toHaveLength(1);
  });

  it("pergunta o valor quando faltar e insiste se não entender", () => {
    const { resultados } = conversar("comprei um tênis", "não sei", "199,90");
    expect(resultados[0].respostas[0].texto).toBe("Quanto custou tênis?");
    expect(resultados[1].respostas[0].texto).toContain("Não entendi o valor");
    expect(resultados[2].estado).toMatchObject({ etapa: "emocao", compras: [{ item: "Tênis", valor: 19990 }] });
  });

  it("responde a simulação com os números calculados pelo código", () => {
    const { ultima } = conversar("e se eu pagar 200 a mais?");
    const c = compararExtra(ana.dividas, 20000, "mais-cara");
    expect(c.economiaJuros).not.toBeNull();
    expect(ultima.respostas[0].texto).toContain(formatarReais(c.economiaJuros!));
    expect(ultima.respostas[0].texto).toContain(`${c.comExtra.meses} meses`);
    expect(ultima.respostas[0].texto).toContain("Simulação educativa");
  });

  it("mostra o plano sem o total de juros para quem se assusta com números grandes", () => {
    const { ultima } = conversar("plano");
    expect(ultima.respostas[0].texto).toContain("Seu plano: pagar R$ 1.100,00 por mês");
    expect(ultima.respostas[0].texto).not.toContain("de juros até lá");
  });

  it("acolhe a mensagem livre usando a memória", () => {
    const { ultima } = conversar("tô triste hoje");
    expect(ultima.respostas[0].texto).toContain("Sinto muito");
    expect(ultima.respostas[0].texto).toContain("me chama antes");
  });

  it("em sofrimento intenso, indica CVV e SAMU, avisa o responsável e interrompe o registro", () => {
    const { ultima, estado } = conversar("comprei pão 12", "não quero mais viver");
    expect(ultima.respostas[0].texto).toContain("188");
    expect(ultima.respostas[0].texto).toContain("192");
    expect(ultima.respostas[0].texto).toContain("Paula Reis");
    expect(ultima.efeitos[0]).toMatchObject({ tipo: "avisar-responsavel", aviso: { tipo: "sofrimento" } });
    expect(estado).toEqual(ESTADO_INICIAL);
  });
});

describe("contexto da assistente", () => {
  const texto = montarContexto(ctx);

  it("leva as compras do mês, calculadas por código (a Luana responde quanto gastou)", () => {
    const compra = (id: string, categoria: "Mercado" | "Lazer", valor: number, quando: Date) => ({
      id, item: id, categoria, valor, emocao: 3 as const, necessidade: null, quando: quando.toISOString(), via: "app" as const, avaliacaoProfissional: null,
    });
    const texto = montarContexto({
      ...ctx,
      compras: [
        compra("feira", "Mercado", 5000, new Date(2026, 10, 2, 10)),
        compra("cinema", "Lazer", 3000, new Date(2026, 10, 15, 20)),
        compra("feira-2", "Mercado", 1500, new Date(2026, 10, 16, 9)),
        compra("outubro", "Lazer", 99900, new Date(2026, 9, 30, 12)),
      ],
    });
    expect(texto).toContain("Compras neste mês (desde o dia 1): 3, somando R$ 95,00. Por categoria: Mercado R$ 65,00; Lazer R$ 30,00.");
    expect(montarContexto({ ...ctx, compras: [] })).toContain("Compras neste mês (desde o dia 1): nenhuma.");
  });

  it("junta memória, tom e números do sistema", () => {
    expect(texto).toContain("Tom: Acolhedor");
    expect(texto).toContain("Compra quando está triste");
    expect(texto).toContain("Sair do rotativo do cartão até fevereiro");
    expect(texto).toContain("Marcos Andrade (Economista)");
    expect(texto).toContain("NÚMEROS DO SISTEMA");
    expect(texto).toContain("Cartão de crédito (R$ 1.850,00, 14,2% ao mês");
  });

  it("não manda o texto das notas privadas, só a orientação de tom", () => {
    expect(texto).not.toContain("conflito no trabalho");
    expect(texto).toContain("anotações privadas recentes");
  });
});

describe("metas: a transferência já conta na meta", () => {
  it("entende guardei, juntei e transferência para a meta", () => {
    expect(entender("Vou transferir 1k da minha conta para o cofrinho")).toEqual({ tipo: "guardar", valor: 100000 });
    expect(entender("transferi 1000 pro cofinho")).toEqual({ tipo: "guardar", valor: 100000 });
    expect(entender("guardei 50")).toEqual({ tipo: "guardar", valor: 5000 });
    expect(entender("juntei 30,50")).toEqual({ tipo: "guardar", valor: 3050 });
    expect(entender("coloquei 300 na viagem", ["Viagem para a praia"])).toEqual({ tipo: "guardar", valor: 30000 });
    // Transferir para alguém não é guardar.
    expect(entender("transferi 200 pro joão").tipo).not.toBe("guardar");
    expect(entender("comprei pão 12").tipo).toBe("compra");
    expect(entender("minhas metas").tipo).toBe("metas");
  });

  it("com mais de uma meta ativa, pergunta qual (a concluída fica de fora)", () => {
    const r1 = responder(ESTADO_INICIAL, "guardei 50", ctx);
    expect(r1.estado).toEqual({ etapa: "meta", valor: 5000, descricao: "guardei 50" });
    expect(r1.respostas[0].texto).toBe("Boa! Em qual meta você guardou R$ 50?");
    expect(r1.respostas[0].respostasRapidas?.map((r) => r.rotulo)).toEqual(["Reserva de emergência", "Viagem para a praia"]);
    const r2 = responder(r1.estado, "Viagem para a praia", ctx);
    expect(r2.efeitos).toEqual([{ tipo: "guardar-na-meta", metaId: "ana-praia", valor: 5000, descricao: "guardei 50" }]);
    // Tinha R$ 180; agora R$ 230 de R$ 1.500.
    expect(r2.respostas[0].texto).toBe("Anotado ✅ R$ 50 em Viagem para a praia. Agora você tem 15% e faltam R$ 1.270.");
    expect(r2.estado).toEqual(ESTADO_INICIAL);
  });

  it("um movimento só: a transferência citando a meta já conta nela", () => {
    const r = responder(ESTADO_INICIAL, "Vou transferir 1k da minha conta para a reserva", ctx);
    expect(r.efeitos).toEqual([
      { tipo: "guardar-na-meta", metaId: "ana-reserva", valor: 100000, descricao: "Vou transferir 1k da minha conta para a reserva" },
    ]);
    expect(r.respostas[0].texto).toContain("Meta completa: Reserva de emergência");
  });

  it("com uma meta ativa só, vai direto nela", () => {
    const uma = { ...ctx, metas: ctx.metas.filter((m) => m.id !== "ana-praia") };
    expect(responder(ESTADO_INICIAL, "guardei 52", uma).efeitos[0]).toMatchObject({ metaId: "ana-reserva", valor: 5200 });
  });

  it("sem meta ativa, explica como criar", () => {
    const r = responder(ESTADO_INICIAL, "guardei 100", { ...ctx, metas: ctx.metas.filter((m) => m.id === "ana-mae") });
    expect(r.efeitos).toEqual([]);
    expect(r.respostas[0].texto).toBe("Você ainda não tem uma meta ativa. Crie uma na aba Metas e eu acompanho com você.");
  });

  it("nome de meta com símbolos não vira expressão regular", () => {
    const estranha = { ...ctx.metas[0], id: "x", nome: "(a+)+$ [viagem" };
    expect(entender("transferi 100 pro (a+)+$ [viagem", [estranha.nome])).toEqual({ tipo: "guardar", valor: 10000 });
    expect(() => responder(ESTADO_INICIAL, "guardei 10 (a+)+$", { ...ctx, metas: [estranha] })).not.toThrow();
  });

  it("conta como está a meta", () => {
    expect(responder(ESTADO_INICIAL, "minhas metas", ctx).respostas[0].texto).toMatch(/^Sua meta Reserva de emergência está com 27%/);
  });
});

describe("orçamento depois da compra", () => {
  it("diz quanto resta na categoria e o limite por dia", () => {
    let estado = iniciarRegistro([{ item: "Feira", valor: 5000, categoria: "Mercado" }]).estado;
    estado = responder(estado, "3", ctx).estado;
    const r = responder(estado, "Sim", ctx);
    expect(r.respostas[0].texto).toMatch(/Você já utilizou \d+% do seu orçamento de mercado\. Restam R\$ [\d.,]+ até o final do mês\./);
  });

  it("vai para a IA no contexto, com os números do código", () => {
    expect(montarContexto(ctx)).toContain("Ana já usou 53% do orçamento de mercado");
    expect(montarContexto(ctx)).toContain("Presente da mãe: meta R$ 200,00, guardado R$ 200,00 (100%), concluída");
  });
});

describe("contas do mês pela Luana", () => {
  it("entende o pagamento de uma conta", () => {
    expect(entender("paguei luz 87,50")).toEqual({ tipo: "pagar", nome: "Luz", valor: 8750 });
    expect(entender("paguei")).toEqual({ tipo: "pagar", nome: "", valor: null });
  });

  it("paguei luz 87,50 marca a conta de luz com o valor do mês", () => {
    const r = responder(ESTADO_INICIAL, "paguei luz 87,50", ctx);
    expect(r.efeitos).toEqual([{ tipo: "pagar", alvo: "conta", id: "ana-luz", valor: 8750 }]);
    expect(r.respostas[0].texto).toContain("Conta de luz paga, R$ 87,50.");
    expect(r.respostas[0].texto).toContain("Falta pagar");
  });

  it("paguei sozinho marca a próxima que vence e lembra de mandar o valor exato", () => {
    const r = responder(ESTADO_INICIAL, "paguei", ctx);
    expect(r.efeitos).toEqual([{ tipo: "pagar", alvo: "conta", id: "ana-luz", valor: null }]);
    expect(r.respostas[0].texto).toContain("paguei luz 87,50");
  });

  it("paga a parcela de uma dívida pelo nome", () => {
    const r = responder(ESTADO_INICIAL, "paguei o empréstimo", ctx);
    expect(r.efeitos[0]).toMatchObject({ tipo: "pagar", alvo: "divida" });
    expect(r.respostas[0].texto).toContain("Mais um passo no plano!");
  });

  it("sem conta com esse nome, é uma compra", () => {
    const r = responder(ESTADO_INICIAL, "paguei 30 no uber", ctx);
    expect(r.estado).toMatchObject({ etapa: "emocao", compras: [{ item: "Uber", valor: 3000 }] });
    expect(r.efeitos).toEqual([]);
  });

  it("a IA recebe as contas do mês calculadas pelo código", () => {
    const texto = montarContexto(ctx);
    expect(texto).toContain("CONTAS DO MÊS");
    expect(texto).toContain("Renda informada: R$ 2.800,00 por mês.");
  });
});


describe("posso comprar? na conversa", () => {
  it("entende quem pensa em comprar, sem registrar compra", () => {
    expect(entender("quero comprar um celular de 7500 em 12x")).toEqual({ tipo: "posso-comprar", item: "Celular", valor: 750000, parcelas: 12 });
    expect(entender("posso comprar uma tv de 2000?")).toMatchObject({ tipo: "posso-comprar", item: "Tv", valor: 200000, parcelas: null });
    expect(entender("quero comprar celular 7500")).toMatchObject({ tipo: "posso-comprar", valor: 750000 });
    expect(entender("comprei celular 7500")).toMatchObject({ tipo: "compra" });
    expect(entender("to pensando em comprar")).toEqual({ tipo: "posso-comprar", item: "", valor: null, parcelas: null });
    // "3 vezes de 300": 300 é a parcela (achado I-2 da revisão), o total é 900.
    expect(entender("tô querendo comprar um tênis em 3 vezes de 300")).toMatchObject({ tipo: "posso-comprar", item: "Tênis", valor: 90000, parcelas: 3 });
  });

  const dadosDaAna = {
    renda: { valor: 1_500_000, dia: 5 },
    contas: ana.contas,
    dividas: ana.dividas,
    plano: ana.plano,
    parceladas: [],
    cartoes: [],
    metas: ana.metas,
    compras: ana.compras,
    orcamentos: ana.orcamentos,
    decididas: [],
  };
  const comSimulacao: ContextoAssistente = { ...ctx, simulacao: dadosDaAna };

  it("sem valor pergunta quanto custa; sem parcelas pergunta à vista ou parcelado", () => {
    const a = responder(ESTADO_INICIAL, "to pensando em comprar", comSimulacao);
    expect(a.estado).toMatchObject({ etapa: "posso-comprar-valor" });
    expect(a.respostas[0].texto).toContain("Quanto custa?");
    expect(a.efeitos).toEqual([]);
    const b = responder(ESTADO_INICIAL, "posso comprar uma tv de 2000?", comSimulacao);
    expect(b.estado).toMatchObject({ etapa: "posso-comprar-parcelas", item: "Tv", valor: 200000 });
    expect(b.respostas[0].respostasRapidas?.map((r) => r.rotulo)).toEqual(["À vista", "Parcelado"]);
    const c = responder(b.estado, "em 10x", comSimulacao);
    expect(c.estado).toMatchObject({ etapa: "posso-comprar-decisao", item: "Tv", valor: 200000 });
  });

  it("completo: guarda a compra pensada, dá o veredito curto e oferece os caminhos", () => {
    const r = responder(ESTADO_INICIAL, "quero comprar um celular de 7500 em 12x", comSimulacao);
    const efeito = r.efeitos[0];
    expect(efeito).toMatchObject({ tipo: "pensar-compra", compra: { item: "Celular", tipo: "celular", valor: 750000, parcelas: 12, taxaMensal: 0.03, necessidade: null } });
    const id = efeito.tipo === "pensar-compra" ? efeito.id : "";
    expect(id).toMatch(/[0-9a-f-]{36}/);
    expect(r.respostas[0].texto).toContain("contei 3% ao mês");
    expect(r.respostas[0].respostasRapidas).toEqual([
      { rotulo: "Ver os caminhos", href: `/app/posso-comprar?pensada=${id}` },
      { rotulo: "Decidir amanhã" },
      { rotulo: "Desisti" },
    ]);
    expect(r.estado).toEqual({ etapa: "posso-comprar-decisao", pensadaId: id, item: "Celular", valor: 750000, parcelas: 12 });
  });

  it("decidir amanhã e desistir gravam a decisão", () => {
    const estado: EstadoConversa = { etapa: "posso-comprar-decisao", pensadaId: "p1", item: "Celular", valor: 750000, parcelas: 12 };
    const amanha = responder(estado, "Decidir amanhã", comSimulacao);
    expect(amanha.efeitos).toEqual([{ tipo: "decidir-compra", id: "p1", decisao: "amanha" }]);
    expect(amanha.estado).toEqual(ESTADO_INICIAL);
    const desisti = responder(estado, "Desisti", comSimulacao);
    expect(desisti.efeitos).toEqual([{ tipo: "decidir-compra", id: "p1", decisao: "desistir" }]);
    expect(desisti.respostas[0].texto).toContain("deixou de gastar R$");
  });

  it("sem renda, não dá veredito: leva para a tela já preenchida", () => {
    const r = responder(ESTADO_INICIAL, "quero comprar um celular de 7500 em 12x", { ...ctx, simulacao: { ...dadosDaAna, renda: null } });
    expect(r.efeitos).toEqual([]);
    expect(r.respostas[0].respostasRapidas).toEqual([{ rotulo: "Ver os caminhos", href: "/app/posso-comprar?item=Celular&valor=7500&parcelas=12" }]);
  });
});

describe("posso comprar? — achados da revisão", () => {
  const dadosDaAna = {
    renda: { valor: 1_500_000, dia: 5 }, contas: ana.contas, dividas: ana.dividas, plano: ana.plano, parceladas: [], cartoes: [],
    metas: ana.metas, compras: ana.compras, orcamentos: ana.orcamentos, decididas: [],
  };
  const comSimulacao: ContextoAssistente = { ...ctx, simulacao: dadosDaAna };

  it("I-2: lê o preço certo (número depois de 'de/por', modelo no nome, parcela informada)", () => {
    expect(entender("quero comprar um iphone 15 de 7000 em 12x")).toMatchObject({ tipo: "posso-comprar", item: "Iphone 15", valor: 700000, parcelas: 12 });
    expect(entender("quero comprar um ps5 de 4000")).toMatchObject({ item: "Ps5", valor: 400000 });
    expect(entender("posso comprar uma tv 55 polegadas por 3000?")).toMatchObject({ item: "Tv 55 polegadas", valor: 300000 });
    expect(entender("quero comprar 2 pares de tênis de 300")).toMatchObject({ valor: 30000 });
    // "12x de 650": 650 é a parcela; o total é 12 × 650, sem juros a mais.
    expect(entender("quero comprar celular 12x de 650")).toMatchObject({ item: "Celular", valor: 780000, parcelas: 12, parcelaInformada: true });
    expect(entender("tô querendo comprar um tênis em 3 vezes de 300")).toMatchObject({ item: "Tênis", valor: 90000, parcelas: 3, parcelaInformada: true });
    expect(entender("quero comprar uma geladeira de 3000 à vista")).toMatchObject({ item: "Geladeira", valor: 300000, parcelas: 1 });
  });

  it("I-2: com a parcela informada, não soma juros", () => {
    const r = responder(ESTADO_INICIAL, "quero comprar celular 12x de 650", comSimulacao);
    expect(r.efeitos[0]).toMatchObject({ tipo: "pensar-compra", compra: { valor: 780000, parcelas: 12, taxaMensal: 0 } });
    expect(r.respostas[0].texto).toContain("12x de R$ 650,00");
    expect(r.respostas[0].texto).not.toContain("contei 3%");
  });

  it("I-3: negação e 'vou comprar' não abrem o simulador", () => {
    expect(entender("não posso comprar nada esse mês")).not.toMatchObject({ tipo: "posso-comprar" });
    expect(entender("vou comprar pão")).not.toMatchObject({ tipo: "posso-comprar" });
  });

  it("I-3: outra mensagem no meio sai do simulador e segue a conversa", () => {
    const valor: EstadoConversa = { etapa: "posso-comprar-valor", item: "Celular", parcelas: null };
    const comprei = responder(valor, "comprei pão 8", comSimulacao);
    expect(comprei.estado).toMatchObject({ etapa: "emocao", compras: [{ item: "Pão", valor: 800 }] });
    expect(responder(valor, "minha fatura veio alta", comSimulacao).estado).toEqual(ESTADO_INICIAL);
    expect(responder(valor, "7500", comSimulacao).estado).toMatchObject({ etapa: "posso-comprar-parcelas", valor: 750000 });
    const parcelas: EstadoConversa = { etapa: "posso-comprar-parcelas", item: "Celular", valor: 200000 };
    expect(responder(parcelas, "almoço 12", comSimulacao).estado).toMatchObject({ etapa: "emocao" });
    expect(responder(parcelas, "como estão minhas metas?", comSimulacao).estado).toEqual(ESTADO_INICIAL);
    expect(responder(parcelas, "12", comSimulacao).estado).toMatchObject({ etapa: "posso-comprar-decisao", parcelas: 12 });
    expect(responder(parcelas, "À vista", comSimulacao).estado).toMatchObject({ etapa: "posso-comprar-decisao", parcelas: 1 });
  });

  it("I-4: fora de R$ 1 a R$ 1 milhão não guarda nada; nome longo é cortado", () => {
    const caro = responder(ESTADO_INICIAL, "quero comprar um apartamento de 10.000.000 à vista", comSimulacao);
    expect(caro.efeitos).toEqual([]);
    expect(caro.respostas[0].texto).toContain("R$ 1 milhão");
    const longo = responder(ESTADO_INICIAL, `quero comprar ${"um aparelho muito especial ".repeat(4)}de 500 à vista`, comSimulacao);
    const e = longo.efeitos[0];
    expect(e?.tipo === "pensar-compra" && e.compra.item.length).toBeLessThanOrEqual(60);
  });
});

describe("conversa não fica presa no meio de um registro", () => {
  const comCartao: ContextoAssistente = { ...ctx, acompanhaODinheiro: true, cartoes: [{ id: "c1", nome: "Cartão Itaú" }] };
  const compras = [{ item: "Almoço", valor: 2500 }];

  it("em 'como você pagou?', outro assunto anota a compra sem a forma de pagamento e responde o assunto", () => {
    const estado: EstadoConversa = { etapa: "pagamento", compras, emocao: 3, necessidade: "sim" };
    const r = responder(estado, "plano", comCartao);
    expect(r.efeitos).toEqual([expect.objectContaining({ tipo: "registrar-compra", compra: expect.objectContaining({ item: "Almoço", valor: 2500 }) })]);
    expect(r.efeitos[0].tipo === "registrar-compra" && r.efeitos[0].compra.meio).toBeFalsy();
    expect(r.respostas.at(-1)?.texto).toContain("Seu plano");
    expect(r.estado).toEqual(ESTADO_INICIAL);
    // A forma de pagamento continua funcionando.
    expect(responder(estado, "Débito ou Pix", comCartao).efeitos[0]).toMatchObject({ compra: { meio: "conta" } });
  });

  it("em 'como você estava?' ou 'era necessária?', outro assunto claro sai do registro avisando", () => {
    const emocao: EstadoConversa = { etapa: "emocao", compras };
    const r = responder(emocao, "quanto eu pago de juros?", comCartao);
    expect(r.estado).toEqual(ESTADO_INICIAL);
    expect(r.respostas[0].texto).toContain("Almoço");
    expect(r.efeitos).toEqual([]);
    const nova = responder({ etapa: "necessidade", compras, emocao: 3 }, "gastei 40 no mercado", comCartao);
    expect(nova.estado).toMatchObject({ etapa: "emocao", compras: [{ item: "Mercado", valor: 4000 }] });
    // Resposta solta continua pedindo a carinha.
    expect(responder(emocao, "hmm", comCartao).estado).toEqual(emocao);
    expect(responder(emocao, "3", comCartao).estado).toMatchObject({ etapa: "necessidade" });
  });
});
