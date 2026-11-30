/**
 * "Posso comprar?": o veredito de uma compra pela sobra real do mês (regra B).
 * Para cada mês em que a parcela cai (a partir do que vem): renda − compromissos
 * − gasto do dia a dia − parcela. Funções puras; valores em centavos e taxas
 * como fração ao mês.
 */
import type { CompraParcelada } from "@/lib/banco/tipos";
import { compromissosDoMes, totaisDoMes } from "./contas";
import { chaveDoMes } from "./datas";
import { dinheiroDoMes, metaNoMes } from "./mes";
import { previsaoDeTermino, situacaoDaMeta } from "./metas";
import { proximosMeses, type CartaoNoMes } from "./proximos-meses";
import type { Categoria, Compra, ContaFixa, Divida, Estrategia, Meta, Orcamento, Renda } from "./tipos";

export const TAXA_QUANDO_NAO_SABE = 0.03;
/** R$ 1 a R$ 1 milhão, como a rota aceita (tela e conversa usam os mesmos limites). */
export const VALOR_MINIMO = 100;
export const VALOR_MAXIMO = 100_000_000;
export const MAX_PARCELAS = 24;
export const TAMANHO_DO_ITEM = 60;
/** Folga mínima: fração da renda que tem que sobrar. */
export const FOLGA = 0.1;
/** Dívida acima disto ao mês (2%) é "cara". */
export const DIVIDA_CARA = 0.02;

const DIA_EM_MS = 86_400_000;

/** Como a pessoa vê a compra; `Necessidade` (sim/nao/talvez) é a de compras já feitas. */
export type NecessidadeDaCompra = "preciso" | "quero" | "impulso";
export type TipoDaCompra = "celular" | "eletronico" | "roupa" | "beleza" | "casa" | "viagem" | "educacao" | "outra";
export type Veredito = "cabe" | "atrasa-metas" | "nao-compraria" | "esperaria";
export type DecisaoDaCompra = "comprar" | "guardar" | "amanha" | "desistir";

/** Palavras do nome que indicam o tipo ("celular novo" -> celular). */
const PALAVRAS: [TipoDaCompra, RegExp][] = [
  ["celular", /\b(celular|iphone|smartphone|telefone|galaxy|xiaomi|motorola)\b/],
  ["eletronico", /\b(tv|televis[aã]o|notebook|computador|pc|tablet|ipad|videogame|playstation|ps5|xbox|fone|caixa de som|smartwatch|rel[oó]gio|monitor|c[aâ]mera)\b/],
  ["roupa", /\b(roupa|t[eê]nis|sapato|camisa|camiseta|cal[cç]a|vestido|jaqueta|casaco|bolsa|blusa|bermuda|sand[aá]lia)\b/],
  ["beleza", /\b(maquiagem|perfume|creme|cabelo|unha|sal[aã]o|batom|skincare|est[eé]tica)\b/],
  ["casa", /\b(sof[aá]|geladeira|fog[aã]o|m[aá]quina de lavar|cama|colch[aã]o|m[oó]vel|m[oó]veis|mesa|cadeira|arm[aá]rio|micro-?ondas|ar condicionado|ventilador)\b/],
  ["viagem", /\b(viagem|passagem|hotel|pousada|excurs[aã]o|f[eé]rias)\b/],
  ["educacao", /\b(curso|faculdade|escola|livro|livros|apostila|mensalidade|p[oó]s|idioma|ingl[eê]s)\b/],
];

/** Tipo pelo nome da compra, ou null se não der para saber. */
export function tipoPeloItem(item: string): TipoDaCompra | null {
  const t = item.toLowerCase();
  return PALAVRAS.find(([, re]) => re.test(t))?.[0] ?? null;
}

export interface CompraSimulada {
  item: string;
  tipo: TipoDaCompra;
  valor: number;
  parcelas: number;
  taxaMensal: number;
  jurosInformados: "nao" | "sim" | "nao-sei";
  necessidade: NecessidadeDaCompra | null;
}

/** Uma compra que a pessoa pensou em fazer e o que decidiu. */
export interface CompraPensada {
  id: string;
  item: string;
  tipo: TipoDaCompra;
  valor: number;
  parcelas: number;
  taxaMensal: number;
  necessidade: NecessidadeDaCompra | null;
  veredito: Veredito;
  decisao: DecisaoDaCompra | null;
  metaId: string | null;
  compraId: string | null;
  /** "YYYY-MM-DD". */
  lembrarEm: string | null;
  /** ISO. */
  criadaEm: string;
  /** ISO. */
  decididaEm: string | null;
}
export type NovaCompraPensada = Pick<CompraPensada, "item" | "tipo" | "valor" | "parcelas" | "taxaMensal" | "necessidade" | "veredito">;

export interface DadosDaSimulacao {
  renda: Renda | null;
  contas: ContaFixa[];
  dividas: Divida[];
  plano: { valorMensal: number; estrategia: Estrategia };
  parceladas: CompraParcelada[];
  cartoes: CartaoNoMes[];
  metas: Meta[];
  compras: Compra[];
  orcamentos: Orcamento[];
  decididas: CompraPensada[];
}

export interface MetaAfetada {
  metaId: string;
  nome: string;
  /** "YYYY-MM" em que termina hoje. */
  antes: string | null;
  /** "YYYY-MM" em que termina com a compra. */
  depois: string | null;
  mesesAMais: number;
}

export interface Simulacao {
  veredito: Veredito;
  parcela: number;
  total: number;
  juros: number;
  /** O que sobra no pior mês depois da parcela; null sem renda. */
  sobraComParcela: number | null;
  /** "YYYY-MM" do pior mês avaliado. */
  piorMes: string;
  metasAfetadas: MetaAfetada[];
  dividaCara: Divida | null;
  lacunas: ("sem-renda" | "pouco-historico")[];
  /** A conta do pior mês. */
  conta: { renda: number | null; compromissos: number; diaADia: number; metas: number; folga: number };
}

/** Parcela pela tabela Price; sem juros, divide. O total pago é `parcela * n` com juros. */
export function parcelaDaCompra(valor: number, parcelas: number, taxaMensal: number): { parcela: number; total: number; juros: number } {
  const n = Math.max(1, parcelas);
  if (n === 1 || taxaMensal <= 0) return { parcela: Math.round(valor / n), total: valor, juros: 0 };
  const parcela = Math.round((valor * taxaMensal) / (1 - Math.pow(1 + taxaMensal, -n)));
  return { parcela, total: parcela * n, juros: parcela * n - valor };
}

/** "Sim, tem juros": acha a taxa ao mês pela parcela informada (bisseção). */
export function taxaPelaParcela(valor: number, parcelas: number, parcela: number): number {
  if (parcelas <= 1 || parcela * parcelas <= valor) return 0;
  const price = (i: number) => (valor * i) / (1 - Math.pow(1 + i, -parcelas));
  let baixo = 0;
  let alto = 1;
  for (let k = 0; k < 100; k++) {
    const meio = (baixo + alto) / 2;
    if (price(meio) < parcela) baixo = meio;
    else alto = meio;
  }
  return (baixo + alto) / 2;
}

const parcelada = (c: Compra) => (c.parcelas ?? 0) > 1;

/** Média mensal das compras à vista dos últimos 90 dias, no total e por categoria. */
export function gastoDoDiaADia(compras: Compra[], agora: Date): { porMes: number; dias: number; porCategoria: Partial<Record<Categoria, number>> } {
  const limite = agora.getTime() - 90 * DIA_EM_MS;
  const recentes = compras.filter((c) => !parcelada(c) && new Date(c.quando).getTime() >= limite && new Date(c.quando).getTime() <= agora.getTime());
  if (!recentes.length) return { porMes: 0, dias: 0, porCategoria: {} };
  const maisAntiga = Math.min(...recentes.map((c) => new Date(c.quando).getTime()));
  const dias = Math.min(90, Math.floor((agora.getTime() - maisAntiga) / DIA_EM_MS));
  const meses = Math.max(1, dias / 30);
  const porCategoria: Partial<Record<Categoria, number>> = {};
  for (const c of recentes) porCategoria[c.categoria] = (porCategoria[c.categoria] ?? 0) + c.valor;
  for (const k of Object.keys(porCategoria) as Categoria[]) porCategoria[k] = Math.round(porCategoria[k]! / meses);
  return { porMes: Math.round(recentes.reduce((s, c) => s + c.valor, 0) / meses), dias, porCategoria };
}

const somarMeses = (mes: string, n: number) => {
  const [a, m] = mes.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};
const mesesEntre = (de: string, ate: string) => {
  const [a, m] = de.split("-").map(Number);
  const [b, n] = ate.split("-").map(Number);
  return (b - a) * 12 + (n - m);
};

/** Parcelas que o `proximosMeses` não projeta: compras parceladas à mão e compras já decididas. */
function parcelasExtras(d: DadosDaSimulacao, agora: Date): { primeiroMes: string; parcelas: number; valor: number }[] {
  const extras: { primeiroMes: string; parcelas: number; valor: number }[] = [];
  const ligadas = new Set(d.parceladas.map((p) => p.compraId).filter(Boolean));
  // A parcela é cobrada a partir do mês seguinte ao da compra.
  for (const c of d.compras) {
    if (!parcelada(c) || c.parceladaId || ligadas.has(c.id)) continue;
    // Sem o valor da parcela, vale a divisão do total.
    extras.push({ primeiroMes: somarMeses(chaveDoMes(new Date(c.quando)), 1), parcelas: c.parcelas!, valor: c.valorDaParcela || Math.round(c.valor / c.parcelas!) });
  }
  for (const p of d.decididas) {
    if (p.decisao !== "comprar" || p.compraId || !p.decididaEm) continue;
    const quando = new Date(p.decididaEm);
    if (agora.getTime() - quando.getTime() > 30 * DIA_EM_MS) continue;
    const mesDaDecisao = chaveDoMes(quando);
    const { parcela } = parcelaDaCompra(p.valor, p.parcelas, p.taxaMensal);
    // Já apareceu como parcelada do banco: não soma de novo.
    const jaVeio = d.parceladas.some(
      (b) => b.mesDaPrimeira >= mesDaDecisao && b.totalParcelas === p.parcelas && Math.abs(b.valorParcela - parcela) <= parcela * 0.05,
    );
    if (!jaVeio) extras.push({ primeiroMes: somarMeses(mesDaDecisao, 1), parcelas: p.parcelas, valor: parcela });
  }
  return extras;
}

/** Quando cada meta termina hoje e com a compra, tirando `corte` por mês durante `n` meses. */
function metaAfetada(meta: Meta, mensal: number, corte: number, n: number, agora: Date): MetaAfetada | null {
  const sit = situacaoDaMeta(meta, agora);
  if (sit.concluida || mensal <= 0 || corte <= 0) return null;
  const hoje = chaveDoMes(agora);
  const antes = previsaoDeTermino(sit.falta, mensal, "mes", `${hoje}-01`)!.periodos;
  const reduzido = mensal - corte;
  const guardadoNaParcela = reduzido * n;
  const depois =
    reduzido > 0 && guardadoNaParcela >= sit.falta
      ? previsaoDeTermino(sit.falta, reduzido, "mes", `${hoje}-01`)!.periodos
      : n + previsaoDeTermino(sit.falta - guardadoNaParcela, mensal, "mes", `${hoje}-01`)!.periodos;
  return { metaId: meta.id, nome: meta.nome, antes: somarMeses(hoje, antes), depois: somarMeses(hoje, depois), mesesAMais: depois - antes };
}

export function simularCompra(compra: CompraSimulada, d: DadosDaSimulacao, agora: Date): Simulacao {
  const n = Math.max(1, compra.parcelas);
  const taxa = n > 1 && compra.jurosInformados === "nao-sei" ? TAXA_QUANDO_NAO_SABE : n > 1 ? compra.taxaMensal : 0;
  const { parcela, total, juros } = parcelaDaCompra(compra.valor, n, taxa);

  const R = d.renda?.valor ?? null;
  const folga = R === null ? 0 : Math.round(R * FOLGA);
  const lacunas: Simulacao["lacunas"] = [];
  if (R === null) lacunas.push("sem-renda");

  const hist = gastoDoDiaADia(d.compras, agora);
  let G = hist.porMes;
  if (hist.dias < 30) {
    lacunas.push("pouco-historico");
    G = Math.max(G, d.orcamentos.reduce((s, o) => s + o.limite, 0));
  }

  const ativas = d.metas.filter((m) => !situacaoDaMeta(m, agora).concluida);
  const M = ativas.reduce((s, m) => s + metaNoMes(m), 0);

  const base = proximosMeses({ contas: d.contas, dividas: d.dividas, plano: d.plano, parceladas: d.parceladas, cartoes: d.cartoes, renda: d.renda }, agora, n + 1).slice(1);
  const extras = parcelasExtras(d, agora);
  const meses = base.map((m) => {
    const emExtras = extras.reduce((s, e) => {
      const i = mesesEntre(e.primeiroMes, m.mes);
      return i >= 0 && i < e.parcelas ? s + e.valor : s;
    }, 0);
    const C = m.total + emExtras;
    return { mes: m.mes, C, depois: R === null ? null : R - C - G - parcela };
  });
  const pior = meses.reduce((p, m) => (R !== null && m.depois! < p.depois! ? m : p), meses[0]);

  const dividaCara = d.dividas.filter((x) => x.saldo > 0 && x.taxaMensal > DIVIDA_CARA).sort((a, b) => b.taxaMensal - a.taxaMensal)[0] ?? null;

  let veredito: Veredito;
  let metasAfetadas: MetaAfetada[] = [];
  if (R === null) {
    veredito = "esperaria";
  } else {
    const faltaPorMes = Math.max(0, folga + M - pior.depois!);
    if (pior.depois! < folga) veredito = "nao-compraria";
    else if (faltaPorMes > 0) veredito = "atrasa-metas";
    else veredito = "cabe";
    if (dividaCara && taxa > 0 && (veredito === "cabe" || veredito === "atrasa-metas")) veredito = "esperaria";
    if (faltaPorMes > 0 && M > 0) {
      metasAfetadas = ativas
        .map((m) => {
          const mensal = metaNoMes(m);
          return metaAfetada(m, mensal, Math.min(mensal, (faltaPorMes * mensal) / M), n, agora);
        })
        .filter((x): x is MetaAfetada => x !== null);
    }
  }

  return {
    veredito,
    parcela,
    total,
    juros,
    sobraComParcela: pior.depois,
    piorMes: pior.mes,
    metasAfetadas,
    dividaCara,
    lacunas,
    conta: { renda: R, compromissos: pior.C, diaADia: G, metas: M, folga },
  };
}

/** Categorias de onde dá para tirar um pouco; nunca Mercado nem Farmácia. */
export const CATEGORIAS_DE_CORTE: Categoria[] = ["Comida pronta", "Lazer", "Roupa", "Presente", "Outro"];
/** O máximo que se corta de cada categoria: fração da média mensal dela. */
export const CORTE_MAXIMO = 0.3;

export type Caminho =
  | { tipo: "gastar-menos"; porMes: number; cortes: { categoria: Categoria; valor: number }[] }
  | { tipo: "juntar"; porMes: number; meses: number; mesDaCompra: string }
  | { tipo: "juntar-rapido"; porMes: number; meses: number; mesDaCompra: string; cortes: { categoria: Categoria; valor: number }[] };

/**
 * Caminhos para a compra caber: gastar menos (só se não cabe), juntar para
 * comprar à vista e juntar mais rápido (somando o corte). O livre por mês nunca
 * passa da sobra de `dinheiroDoMes`, o mesmo limite que `conferirNoMes` aplica a
 * uma meta nova: a meta criada a partir do caminho não é recusada.
 */
export function caminhosParaCaber(compra: CompraSimulada, s: Simulacao, d: DadosDaSimulacao, agora: Date): Caminho[] {
  const { renda: R, compromissos, diaADia, metas, folga } = s.conta;
  if (R === null || s.sobraComParcela === null) return [];
  const caminhos: Caminho[] = [];

  // Gastar menos: o que falta por mês, tirado das categorias de corte.
  const cortes: { categoria: Categoria; valor: number }[] = [];
  let falta = s.veredito === "cabe" ? 0 : Math.max(0, folga + metas - s.sobraComParcela);
  if (falta > 0) {
    const medias = gastoDoDiaADia(d.compras, agora).porCategoria;
    const podem = CATEGORIAS_DE_CORTE.map((categoria) => ({ categoria, teto: Math.round((medias[categoria] ?? 0) * CORTE_MAXIMO) }))
      .filter((x) => x.teto > 0)
      .sort((a, b) => b.teto - a.teto);
    if (podem.reduce((t, x) => t + x.teto, 0) >= falta) {
      for (const { categoria, teto } of podem) {
        const valor = Math.min(teto, falta);
        if (valor <= 0) break;
        cortes.push({ categoria, valor });
        falta -= valor;
      }
      caminhos.push({ tipo: "gastar-menos", porMes: cortes.reduce((t, x) => t + x.valor, 0), cortes });
    }
  }

  // Juntar: o que sobra livre sem a parcela, limitado ao que a meta nova poderia pedir.
  // Sem pagamentos: o servidor usa os reais do mês, então a sobra dele pode diferir um pouco (conta variável paga com outro valor).
  const totais = totaisDoMes(compromissosDoMes(d.contas, d.dividas, d.plano, [], agora), d.renda);
  const ativas = d.metas.filter((m) => !situacaoDaMeta(m, agora).concluida);
  const sobraDoMes = dinheiroDoMes({ renda: totais.renda, contas: totais.contas, parcelas: totais.parcelas, metas: ativas, orcamentos: d.orcamentos }).sobra;
  const livre = Math.min(R - compromissos - diaADia - metas - folga, sobraDoMes ?? Infinity);
  if (livre <= 0) return caminhos;

  const hoje = chaveDoMes(agora);
  const juntando = (porMes: number) => {
    const meses = Math.ceil(compra.valor / porMes);
    return { porMes, meses, mesDaCompra: somarMeses(hoje, meses) };
  };
  caminhos.push({ tipo: "juntar", ...juntando(livre) });
  const corte = cortes.reduce((t, x) => t + x.valor, 0);
  // Cortar categoria não libera orçamento: o total também fica sob a sobra do mês, ou a meta seria recusada.
  if (corte > 0) {
    const rapido = juntando(Math.min(livre + corte, sobraDoMes ?? Infinity));
    if (rapido.meses < Math.ceil(compra.valor / livre)) caminhos.push({ tipo: "juntar-rapido", ...rapido, cortes });
  }
  return caminhos;
}
