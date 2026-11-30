/**
 * Regras da tela "Posso comprar?" que não são conta de dinheiro: ler o
 * endereço, completar a compra em montagem e decidir o próximo passo.
 * As contas (parcela, juros, veredito) ficam em `@/lib/finance`.
 */
import { lerValorEmReais } from "@/lib/dinheiro";
import {
  TAXA_QUANDO_NAO_SABE,
  type Caminho,
  type Categoria,
  type CompraPensada,
  type CompraSimulada,
  type DecisaoDaCompra,
  type IconeDaMeta,
  type NecessidadeDaCompra,
  type TipoDaCompra,
  type Veredito,
} from "@/lib/finance";
import type { MetaEditada } from "@/services/tipos";
import { reais } from "@/lib/formatar";

/** R$ 1 a R$ 1 milhão, como a rota aceita. */
export const VALOR_MINIMO = 100;
export const VALOR_MAXIMO = 100_000_000;
export const MAX_PARCELAS = 24;
export const TAMANHO_DO_ITEM = 60;

/** Passos da tela. 5 (renda) só aparece para quem não tem renda salva; 7 é o veredito. */
export const PASSO = { tipo: 1, valor: 2, parcelas: 3, necessidade: 4, renda: 5, analisando: 6, veredito: 7, caminhos: 8, decisao: 9, fim: 10 } as const;

export const TIPOS: TipoDaCompra[] = ["celular", "eletronico", "roupa", "beleza", "casa", "viagem", "educacao", "outra"];

export const NOME_DO_TIPO: Record<TipoDaCompra, string> = {
  celular: "Celular",
  eletronico: "Eletrônico",
  roupa: "Roupa",
  beleza: "Beleza",
  casa: "Casa",
  viagem: "Viagem",
  educacao: "Educação",
  outra: "Outra coisa",
};

export const valorValido = (v: number | null | undefined): v is number => typeof v === "number" && v >= VALOR_MINIMO && v <= VALOR_MAXIMO;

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

const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * `?item=Celular&valor=7500&parcelas=12` (vindo da Luana). O valor vem em
 * reais, como a pessoa falou ("7500", "7.500,50"). O que não for válido fica
 * de fora, e a pessoa responde na tela.
 */
export function compraDaUrl(q: Record<string, string | string[] | undefined>): Partial<CompraSimulada> {
  const compra: Partial<CompraSimulada> = {};
  const item = primeiro(q.item)?.trim().replace(/\s+/g, " ").slice(0, TAMANHO_DO_ITEM);
  if (item) {
    compra.item = item.charAt(0).toUpperCase() + item.slice(1);
    const tipo = tipoPeloItem(item);
    if (tipo) compra.tipo = tipo;
  }
  const texto = primeiro(q.valor);
  const valor = texto ? lerValorEmReais(texto) : null;
  if (valorValido(valor)) compra.valor = valor;
  const parcelas = Number(primeiro(q.parcelas));
  if (Number.isInteger(parcelas) && parcelas >= 1 && parcelas <= MAX_PARCELAS) compra.parcelas = parcelas;
  return compra;
}

/** A compra pensada guardada, de volta na forma do simulador (a taxa salva já é a que valeu). */
export function compraDaPensada(p: CompraPensada): CompraSimulada {
  return {
    item: p.item,
    tipo: p.tipo,
    valor: p.valor,
    parcelas: p.parcelas,
    taxaMensal: p.taxaMensal,
    jurosInformados: p.parcelas > 1 && p.taxaMensal > 0 ? "sim" : "nao",
    necessidade: p.necessidade,
  };
}

/** A taxa que vale para a compra: "Não sei" conta 3% ao mês; à vista não tem juros. */
export function taxaDaCompra(c: Pick<Partial<CompraSimulada>, "parcelas" | "jurosInformados" | "taxaMensal">): number {
  if (!c.parcelas || c.parcelas <= 1) return 0;
  if (c.jurosInformados === "nao-sei") return TAXA_QUANDO_NAO_SABE;
  if (c.jurosInformados === "sim") return c.taxaMensal ?? 0;
  return 0;
}

/** A compra tem tudo o que o cálculo precisa (a necessidade pode faltar). */
export function compraCompleta(c: Partial<CompraSimulada>): c is CompraSimulada {
  return (
    !!c.item?.trim() &&
    !!c.tipo &&
    valorValido(c.valor) &&
    Number.isInteger(c.parcelas) &&
    c.parcelas! >= 1 &&
    c.parcelas! <= MAX_PARCELAS &&
    (c.parcelas === 1 || !!c.jurosInformados) &&
    c.necessidade !== undefined
  );
}

/** "R$ 779": arredondado para o real, para a linha da parcela caber de uma vez. */
export function reaisRedondos(centavos: number): string {
  return reais(Math.round(centavos / 100) * 100).replace(/,00$/, "");
}

/** 750000 -> "7.500"; 750050 -> "7.500,50" (para o campo de valor). */
export function textoDoValor(centavos: number | null | undefined): string {
  if (!centavos) return "";
  return (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: centavos % 100 ? 2 : 0, maximumFractionDigits: 2 });
}

/** Os passos com pergunta, na ordem (para os pontinhos de progresso). */
export const passosComPergunta = (pedeRenda: boolean): number[] => [PASSO.tipo, PASSO.valor, PASSO.parcelas, PASSO.necessidade, ...(pedeRenda ? [PASSO.renda] : [])];

/** Depois da necessidade: pede a renda se faltar, senão já analisa. */
export const depoisDaNecessidade = (temRenda: boolean) => (temRenda ? PASSO.analisando : PASSO.renda);

/** O ←: o "Analisando" e o veredito voltam para a última pergunta. */
export function passoAnterior(passo: number, pediuRenda: boolean, decisaoDireta = false): number {
  if (passo === PASSO.fim) return PASSO.decisao;
  if (passo === PASSO.decisao) return decisaoDireta ? PASSO.veredito : PASSO.caminhos;
  if (passo === PASSO.caminhos) return PASSO.veredito;
  if (passo >= PASSO.analisando) return pediuRenda ? PASSO.renda : PASSO.necessidade;
  return Math.max(PASSO.tipo, passo - 1);
}

/**
 * O nome da compra ao tocar num tipo: o que veio da Luana fica; senão vale o
 * nome do tipo ("Celular"). "Outra coisa" pede o nome (mantém o que já foi digitado).
 */
export function itemDoTipo(tipo: TipoDaCompra, atual: string | undefined, daUrl: string | undefined): string {
  if (daUrl) return daUrl;
  if (tipo !== "outra") return NOME_DO_TIPO[tipo];
  return atual && !Object.values(NOME_DO_TIPO).includes(atual) ? atual : "";
}

/** A opção marcada como "Sugestão" no passo da decisão: impulso pede um dia; o que não cabe pede guardar antes. */
export function sugestaoDaDecisao(necessidade: NecessidadeDaCompra | null, veredito: Veredito): DecisaoDaCompra | null {
  if (necessidade === "impulso") return "amanha";
  if (veredito === "nao-compraria" || veredito === "esperaria") return "guardar";
  return null;
}

/** Categoria do Registrar para "Comprar agora". */
export function categoriaDoTipo(tipo: TipoDaCompra): Categoria {
  if (tipo === "roupa") return "Roupa";
  if (tipo === "casa") return "Casa";
  if (tipo === "beleza") return "Farmácia";
  return "Outro";
}

/** Ícone da meta criada por "Vou guardar primeiro". */
export function iconeDoTipo(tipo: TipoDaCompra): IconeDaMeta {
  if (tipo === "celular") return "smartphone";
  if (tipo === "viagem") return "plane";
  if (tipo === "casa") return "home";
  if (tipo === "educacao") return "graduation-cap";
  return "gift";
}

/** Meta já preenchida a partir de um caminho de juntar: o prazo é o último dia do mês da compra. */
export function metaDoCaminho(compra: CompraSimulada, caminho: Extract<Caminho, { tipo: "juntar" | "juntar-rapido" }>): MetaEditada {
  const [ano, mes] = caminho.mesDaCompra.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return {
    nome: compra.item,
    icone: iconeDoTipo(compra.tipo),
    cor: "azul",
    alvo: compra.valor,
    inicial: 0,
    modo: "prazo",
    frequencia: "mes",
    valorPorPeriodo: caminho.porMes,
    prazo: `${caminho.mesDaCompra}-${String(ultimoDia).padStart(2, "0")}`,
    lembrete: true,
  };
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "2027-07" -> "jul/27" */
export function mesCurto(anoMes: string): string {
  const [ano, mes] = anoMes.split("-");
  return `${MESES_CURTOS[Number(mes) - 1]}/${ano.slice(2)}`;
}
