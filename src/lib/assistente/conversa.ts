/**
 * Conversa da Luana, a assistente do Desafoga, por regras locais.
 *
 * `responder` é pura: recebe o estado da conversa, a mensagem e o contexto, e
 * devolve o novo estado, as respostas e os efeitos (registrar compra, avisar o
 * responsável). Quem chama aplica os efeitos. Todo número vem de `lib/finance`.
 */
import { lerValorEmReais } from "@/lib/dinheiro";
import { recursoLigado } from "@/lib/recursos";
import {
  compararExtra,
  compromissosDoMes,
  chaveDoDia,
  comprasDoDia,
  dividaMaisCara,
  encargosDasFaturas,
  gastoDoMes,
  jurosMensaisTotais,
  notaMedia,
  rotuloDaNota,
  simularQuitacao,
  situacaoDaMeta,
  situacaoDoOrcamento,
  somaDosMinimos,
  somaDosValores,
  simularCompra,
  tipoPeloItem,
  totaisDoMes,
  TAXA_QUANDO_NAO_SABE,
  TAMANHO_DO_ITEM,
  VALOR_MAXIMO,
  VALOR_MINIMO,
  type DadosDaSimulacao,
  type NovaCompraPensada,
  NOME_DA_CATEGORIA_DA_CONTA,
  type Categoria,
  type ContaFixa,
  type Pagamento,
  type Renda,
  type Compra,
  type Divida,
  type Emocao,
  type Fatura,
  type Meta,
  type Necessidade,
  type Orcamento,
} from "@/lib/finance";
import type {
  Memoria,
  NovaCompra,
  Persona,
  Plano,
  Profissional,
  RespostaRapida,
  TipoAviso,
} from "@/services/tipos";
import { adivinharCategoria, apelidosDaMeta, entender, lerEmocao, lerNecessidade, naoLembraComoEstava, nomeDaCompra, normalizar, temPalavra } from "./entender";
import {
  AVISO_EDUCATIVO,
  NOME_DA_EMOCAO,
  NOME_DA_ESTRATEGIA,
  RESPOSTA_DA_NECESSIDADE,
  NOME_DA_FREQUENCIA,
  dataLonga,
  explicarOrcamento,
  reaisCurto,
  respostaDoDeposito,
  respostaDoPagamento,
  mesDaqui,
  meses,
  reais,
  umaCasa,
} from "./textos";

export interface ContextoAssistente {
  pessoa: Persona;
  memoria: Memoria;
  profissionais: Profissional[];
  /** Quem recebe os avisos de sofrimento intenso. */
  responsavel: Profissional | null;
  compras: Compra[];
  dividas: Divida[];
  plano: Plano;
  faturas: Fatura[];
  /** Limites do mês por categoria. */
  orcamentos: Orcamento[];
  metas: Meta[];
  /** Contas fixas, pagamentos do mês e renda (para "paguei luz 87,50"). */
  contas: ContaFixa[];
  pagamentos: Pagamento[];
  renda: Renda | null;
  agora: Date;
  /** Por onde a conversa acontece: a compra registrada guarda a origem. */
  canal: "app" | "whatsapp";
  /** Cartões da pessoa (à mão e do banco), para "como você pagou?". */
  cartoes?: { id: string; nome: string }[];
  /** Tem cartão cadastrado ou saldo informado: a Luana pergunta como pagou. */
  acompanhaODinheiro?: boolean;
  /** O que o "Posso comprar?" lê da pessoa; sem isso a Luana leva para a tela em vez de dar o veredito. */
  simulacao?: DadosDaSimulacao;
}

/** Compra que a pessoa contou e ainda falta classificar. */
export interface CompraContada {
  item: string;
  valor: number;
  categoria?: Categoria;
}

export type EstadoConversa =
  | { etapa: "livre" }
  | { etapa: "valor"; item: string }
  | { etapa: "emocao"; compras: CompraContada[] }
  /** emocao null: a pessoa não lembra como estava. */
  | { etapa: "necessidade"; compras: CompraContada[]; emocao: Emocao | null }
  | { etapa: "pagamento"; compras: CompraContada[]; emocao: Emocao | null; necessidade: Necessidade }
  /** A pessoa guardou dinheiro e tem mais de uma meta ativa: falta saber qual. */
  | { etapa: "meta"; valor: number; descricao: string }
  /** "Posso comprar?": falta o valor, falta o parcelamento, ou a pessoa está decidindo. */
  | { etapa: "posso-comprar-valor"; item: string; parcelas: number | null }
  | { etapa: "posso-comprar-parcelas"; item: string; valor: number }
  | { etapa: "posso-comprar-decisao"; pensadaId: string; item: string; valor: number; parcelas: number };

export const ESTADO_INICIAL: EstadoConversa = { etapa: "livre" };

export type Efeito =
  | { tipo: "registrar-compra"; compra: NovaCompra }
  | { tipo: "avisar-responsavel"; aviso: { tipo: TipoAviso; texto: string } }
  /** Dinheiro guardado na meta: um registro só, que já conta. */
  | { tipo: "guardar-na-meta"; metaId: string; valor: number; descricao: string }
  /** Conta fixa ou parcela marcada como paga neste mês (valor null: o valor da conta). */
  | { tipo: "pagar"; alvo: "conta" | "divida"; id: string; valor: number | null }
  /** Compra pensada na conversa (o id já vai no link "Ver os caminhos"). */
  | { tipo: "pensar-compra"; id: string; compra: NovaCompraPensada }
  | { tipo: "decidir-compra"; id: string; decisao: "amanha" | "desistir" };

export interface Resposta {
  texto: string;
  respostasRapidas?: RespostaRapida[];
}

export interface Resultado {
  estado: EstadoConversa;
  respostas: Resposta[];
  efeitos: Efeito[];
}

export const RAPIDAS_EMOCAO: RespostaRapida[] = [
  ...([1, 2, 3, 4, 5] as Emocao[]).map((e) => ({ rotulo: NOME_DA_EMOCAO[e], emocao: e })),
  // Melhor "não lembro" do que uma carinha chutada: ela não entra na nota do dia.
  { rotulo: "Não lembro" },
];
export const RAPIDAS_NECESSIDADE: RespostaRapida[] = (["sim", "nao", "talvez"] as Necessidade[]).map((n) => ({
  rotulo: RESPOSTA_DA_NECESSIDADE[n],
}));

const PERGUNTA_EMOCAO = "Como você estava na hora da compra? Toque numa carinha ou responda de 1 (muito triste) a 5 (muito feliz).";

const tem = (ctx: ContextoAssistente, caracteristica: string) =>
  ctx.memoria.caracteristicas.includes(caracteristica);

const so = (estado: EstadoConversa, ...respostas: Resposta[]): Resultado => ({ estado, respostas, efeitos: [] });

/** Mais de uma frase vira só a primeira quando a pessoa prefere mensagens curtas. */
function encurtar(ctx: ContextoAssistente, frases: string[]): string {
  const lista = frases.filter(Boolean);
  return (tem(ctx, "Prefere mensagens curtas") ? lista.slice(0, 2) : lista).join(" ");
}

function valorDoPlano(ctx: ContextoAssistente): number {
  return Math.max(ctx.plano.valorMensal, somaDosMinimos(ctx.dividas));
}

function respostaPlano(ctx: ContextoAssistente): string {
  if (!ctx.dividas.length) return "Você não tem dívidas cadastradas. Se quiser, me mande uma fatura para eu ler.";
  const valor = valorDoPlano(ctx);
  const r = simularQuitacao(ctx.dividas, valor, ctx.plano.estrategia);
  const primeira = ctx.dividas.find((d) => d.id === r.ordemDeQuitacao[0]);
  const fim = r.quitavel
    ? `Você fica livre das dívidas em ${meses(r.meses)} (${mesDaqui(ctx.agora, r.meses)})`
    : "Com esse valor, as dívidas não terminam em 30 anos";
  // Para quem se assusta com números grandes, mostramos só valores por mês.
  const juros = tem(ctx, "Se assusta com números grandes") || !r.quitavel ? "" : `, com ${reais(r.jurosTotal)} de juros até lá`;
  return [
    `Seu plano: pagar ${reais(valor)} por mês, ${NOME_DA_ESTRATEGIA[ctx.plano.estrategia]}${primeira ? ` (começando por ${primeira.nome})` : ""}.`,
    `${fim}${juros}.`,
    AVISO_EDUCATIVO,
    "Quer testar outro valor? Pergunte, por exemplo: e se eu pagar 200 a mais?",
  ].join("\n");
}

function respostaExtra(ctx: ContextoAssistente, extra: number): string {
  if (!ctx.dividas.length) return "Você não tem dívidas cadastradas, então não há o que simular.";
  const c = compararExtra(ctx.dividas, extra, ctx.plano.estrategia);
  const nome = ctx.pessoa.apelido;
  if (!c.comExtra.quitavel) {
    return `${nome}, mesmo com ${reais(extra)} a mais por mês as dívidas não terminam em 30 anos. Vale conversar com quem te acompanha. ${AVISO_EDUCATIVO}`;
  }
  const antes = c.soMinimo.quitavel && c.mesesAMenos > 0 ? `, ${meses(c.mesesAMenos)} antes do que pagando só o mínimo` : "";
  return [
    `Boa pergunta, ${nome}. Pagando ${reais(extra)} a mais por mês, você fica livre das dívidas em ${meses(c.comExtra.meses)} (${mesDaqui(ctx.agora, c.comExtra.meses)})${antes}.`,
    c.economiaJuros === null
      ? "Pagando só o mínimo, as dívidas não terminariam: o mínimo não cobre os juros."
      : `Isso economiza ${reais(c.economiaJuros)} em juros.`,
    AVISO_EDUCATIVO,
  ].join("\n");
}

function respostaJuros(ctx: ContextoAssistente): string {
  if (!ctx.dividas.length) return "Você não tem dívidas cadastradas. Se quiser, me mande uma fatura para eu ler.";
  const enc = encargosDasFaturas(ctx.faturas);
  const mais = dividaMaisCara(ctx.dividas);
  const doMes = enc.total
    ? `Neste mês, pelas faturas lidas, foram ${reais(enc.total)} em juros, IOF e tarifas.`
    : `Hoje suas dívidas geram cerca de ${reais(jurosMensaisTotais(ctx.dividas))} de juros por mês.`;
  return [
    doMes,
    mais ? `A mais cara é ${mais.nome}.` : "",
    "Quer ver o que muda pagando um pouco mais? Pergunte, por exemplo: e se eu pagar 200 a mais?",
  ]
    .filter(Boolean)
    .join("\n");
}

function respostaResumo(ctx: ContextoAssistente, compras = ctx.compras): string {
  const hoje = comprasDoDia(compras, chaveDoDia(ctx.agora));
  const nota = notaMedia(hoje);
  if (nota === null) return "Hoje você ainda não registrou compras. Comprou algo? É só me contar.";
  return [
    `Hoje você registrou ${hoje.length} ${hoje.length === 1 ? "compra" : "compras"}, total de ${reais(somaDosValores(hoje))}.`,
    `Sua nota do dia: ${umaCasa(nota)} (${rotuloDaNota(nota)}).`,
  ].join("\n");
}

function respostaLivre(ctx: ContextoAssistente, texto: string): string {
  const nome = ctx.pessoa.apelido;
  const t = texto.toLowerCase();
  const noite = ctx.agora.getHours() >= 21 || ctx.agora.getHours() < 5;
  const triste = /(triste|mal\b|ansios|chatead|cansad|sozinh|estressad|nervos|pra baixo|desanimad)/.test(t);
  const bem = /(feliz|bem\b|otimo|ótimo|consegui|paguei|melhor)/.test(t);

  if (triste) {
    const abertura = {
      acolhedor: `Sinto muito que você esteja assim, ${nome}. Obrigada por me contar.`,
      direto: `Entendi, ${nome}. Dias assim acontecem.`,
      motivador: `${nome}, que bom que você me chamou. Isso já é cuidar de si.`,
    }[ctx.memoria.tom];
    return encurtar(ctx, [
      abertura,
      "Quer me contar o que aconteceu?",
      tem(ctx, "Compra quando está triste") || tem(ctx, "Compra quando está ansiosa")
        ? "E se bater vontade de comprar algo, me chama antes, combinado?"
        : "",
      noite && tem(ctx, "Compra à noite") ? "A noite costuma ser a hora mais difícil. Que tal deixar o celular longe das lojas até amanhã?" : "",
    ]);
  }
  if (bem) {
    return encurtar(ctx, [
      `Que bom ouvir isso, ${nome}!`,
      tem(ctx, "Responde bem a elogios") ? "Você está mandando muito bem." : "",
      ctx.memoria.tom === "motivador" && ctx.memoria.objetivo ? `Cada passo conta para: ${ctx.memoria.objetivo.toLowerCase()}.` : "",
      "Quer me contar mais?",
    ]);
  }
  return encurtar(ctx, [
    `Estou aqui para te ouvir, ${nome}.`,
    "Pode me contar como está, registrar uma compra (comprei pão 12), pedir seu resumo ou perguntar das dívidas, por exemplo: e se eu pagar 200 a mais?",
  ]);
}

function respostaVontade(ctx: ContextoAssistente): string {
  const nome = ctx.pessoa.apelido;
  return encurtar(ctx, [
    `Obrigada por me chamar antes, ${nome}. Isso já é um grande passo.`,
    tem(ctx, "Compra quando está triste") ? "Como você está se sentindo agora? Às vezes a vontade vem junto com um dia difícil." : "",
    "Que tal deixar no carrinho e decidir amanhã?",
  ]);
}

function respostaSofrimento(ctx: ContextoAssistente): Resultado {
  const nome = ctx.pessoa.apelido;
  return {
    estado: ESTADO_INICIAL,
    respostas: [
      {
        texto: [
          `${nome}, obrigada por me contar. Você não precisa passar por isso sem companhia.`,
          "Se estiver em perigo agora, ligue 192 (SAMU). Para conversar com alguém agora, ligue 188 (CVV), de graça e 24 horas por dia.",
          ctx.responsavel
            ? `Avisei ${ctx.responsavel.nome} para entrar em contato com você.`
            : "Se puder, chame agora alguém de confiança para ficar com você.",
        ].join("\n"),
      },
    ],
    efeitos: [
      {
        tipo: "avisar-responsavel",
        aviso: {
          tipo: "sofrimento",
          texto: `${nome} escreveu algo que indica sofrimento intenso no chat. Entre em contato o quanto antes.`,
        },
      },
    ],
  };
}

type PagamentoContado = { meio: NonNullable<NovaCompra["meio"]>; cartaoId: string | null } | null;

/** Débito/Pix, dinheiro ou o cartão pelo nome; "qual" quando disse "cartão" e tem mais de um; undefined se não entendeu. */
function lerPagamento(texto: string, cartoes: { id: string; nome: string }[]): PagamentoContado | "qual" | undefined {
  const t = normalizar(texto);
  const peloNome = cartoes.find((c) => t.includes(normalizar(c.nome)));
  if (peloNome) return { meio: "cartao", cartaoId: peloNome.id };
  if (/debito|\bpix\b|\bconta\b|transferi/.test(t)) return { meio: "conta", cartaoId: null };
  if (/dinheiro|especie|\bvivo\b/.test(t)) return { meio: "dinheiro", cartaoId: null };
  if (/cartao|credito/.test(t)) return cartoes.length === 1 ? { meio: "cartao", cartaoId: cartoes[0].id } : cartoes.length ? "qual" : null;
  if (/pular|nao sei|nao lembro|tanto faz/.test(t)) return null;
  return undefined;
}

const rapidasDoPagamento = (ctx: ContextoAssistente): RespostaRapida[] => [
  { rotulo: "Débito ou Pix" },
  { rotulo: "Dinheiro" },
  ...(ctx.cartoes ?? []).map((c) => ({ rotulo: c.nome })),
];

function registrar(ctx: ContextoAssistente, contadas: CompraContada[], emocao: Emocao | null, necessidade: Necessidade, pagamento: PagamentoContado = null): Resultado {
  const novas: NovaCompra[] = contadas.map((c) => ({
    item: c.item,
    categoria: c.categoria ?? adivinharCategoria(c.item),
    valor: c.valor,
    emocao,
    ...(emocao === null ? { naoLembra: true } : {}),
    necessidade,
    via: ctx.canal,
    ...(pagamento ? { meio: pagamento.meio, cartaoId: pagamento.cartaoId } : {}),
  }));
  const registradas: Compra[] = novas.map((c, i) => ({ ...c, id: `nova-${i}`, quando: ctx.agora.toISOString(), avaliacaoProfissional: null }));
  const hoje = comprasDoDia([...ctx.compras, ...registradas], chaveDoDia(ctx.agora));
  const nota = notaMedia(hoje) ?? emocao;
  const linhas = [
    novas.length === 1
      ? `Anotado: ${novas[0].item}, ${reais(novas[0].valor)}.`
      : `Anotado:\n${novas.map((c) => `• ${c.item}, ${reais(c.valor)}`).join("\n")}`,
    `Você estava: ${emocao === null ? "não lembra" : NOME_DA_EMOCAO[emocao]}`,
    `${novas.length === 1 ? "Era necessária" : "Eram necessárias"}: ${RESPOSTA_DA_NECESSIDADE[necessidade]}`,
    ...(nota === null ? [] : ["", `Sua nota de hoje agora é ${umaCasa(nota)} (${rotuloDaNota(nota)}).`]),
  ];
  // Orçamento das categorias dessas compras: quanto resta e quanto dá por dia.
  const todas = [...ctx.compras, ...registradas];
  for (const categoria of new Set(novas.map((c) => c.categoria))) {
    const orcamento = ctx.orcamentos.find((o) => o.categoria === categoria && o.limite > 0);
    if (orcamento) linhas.push("", explicarOrcamento(situacaoDoOrcamento(orcamento, gastoDoMes(todas, categoria, ctx.agora), ctx.agora)));
  }
  if (emocao !== null && emocao <= 2 && necessidade === "nao") {
    linhas.push("", "Se quiser, me conta o que aconteceu antes dessa compra. Isso ajuda a entender o padrão.");
  }
  return {
    estado: ESTADO_INICIAL,
    respostas: [{ texto: linhas.join("\n") }],
    efeitos: novas.map((compra) => ({ tipo: "registrar-compra" as const, compra })),
  };
}

/** Metas ainda não concluídas: é nelas que dá para guardar. */
const metasAtivas = (ctx: ContextoAssistente) => ctx.metas.filter((m) => !situacaoDaMeta(m, ctx.agora).concluida);
const rapidasDasMetas = (metas: Meta[]): RespostaRapida[] => metas.map((m) => ({ rotulo: m.nome }));

/** A meta citada pelo nome (ou pelo número da lista); com uma meta ativa só, é ela. */
function acharMeta(metas: Meta[], texto: string): Meta | null {
  const t = normalizar(texto);
  const n = /^\d+$/.test(t) ? Number(t) : 0;
  if (n >= 1 && n <= metas.length) return metas[n - 1];
  // O nome inteiro primeiro; depois a primeira palavra ("reserva", "viagem").
  const peloNome =
    metas.find((m) => t.includes(normalizar(m.nome))) ??
    metas.find((m) => apelidosDaMeta(m.nome).some((a) => temPalavra(t, a)));
  return peloNome ?? (metas.length === 1 ? metas[0] : null);
}

/** Registra o dinheiro guardado na meta: um registro só, que já conta. */
function guardar(ctx: ContextoAssistente, meta: Meta, valor: number, descricao: string): Resultado {
  const depois: Meta = {
    ...meta,
    depositos: [...meta.depositos, { id: "novo", valor, descricao, quando: ctx.agora.toISOString(), via: ctx.canal }],
  };
  return {
    estado: ESTADO_INICIAL,
    respostas: [{ texto: respostaDoDeposito(meta, valor, situacaoDaMeta(depois, ctx.agora)) }],
    efeitos: [{ tipo: "guardar-na-meta", metaId: meta.id, valor, descricao }],
  };
}

function respostaGuardar(ctx: ContextoAssistente, texto: string, valor: number): Resultado {
  const ativas = metasAtivas(ctx);
  if (!ativas.length) return so(ESTADO_INICIAL, { texto: "Você ainda não tem uma meta ativa. Crie uma na aba Metas e eu acompanho com você." });
  const descricao = texto.trim().slice(0, 120);
  const meta = acharMeta(ativas, texto);
  if (meta) return guardar(ctx, meta, valor, descricao);
  return so({ etapa: "meta", valor, descricao }, { texto: `Boa! Em qual meta você guardou ${reaisCurto(valor)}?`, respostasRapidas: rapidasDasMetas(ativas) });
}

/** Nome que a pessoa usaria: "conta de luz" vira "luz". */
const apelidoDaConta = (nome: string) => normalizar(nome).replace(/^conta (de |do |da )?/, "");

/**
 * "paguei luz 87,50" marca a conta (ou parcela) do mês como paga; "paguei"
 * sozinho marca a próxima que vence. Sem conta com esse nome, é uma compra.
 */
function respostaPagar(ctx: ContextoAssistente, texto: string, nome: string, valor: number | null): Resultado {
  const compromissos = compromissosDoMes(ctx.contas, ctx.dividas, ctx.plano, ctx.pagamentos, ctx.agora);
  const pendentes = compromissos.filter((c) => !c.pago);
  const w = normalizar(nome);
  const generico = !w || /^(a|o|conta|parcela|boleto|fatura)$/.test(w);
  const alvo = generico
    ? pendentes[0]
    : (pendentes.find((c) => normalizar(c.nome).includes(w)) ??
      pendentes.find((c) => c.tipo === "conta" && normalizar(NOME_DA_CATEGORIA_DA_CONTA[c.categoria]).includes(w)));

  if (!alvo) {
    if (!generico || !compromissos.length) {
      // Não é uma conta do mês: "paguei 30 no uber" é uma compra.
      if (valor === null) return so(ESTADO_INICIAL, { texto: `Quanto foi ${nome ? nome.toLowerCase() : "isso"}?` });
      return iniciarRegistro([{ item: nomeDaCompra(texto), valor }]);
    }
    return so(ESTADO_INICIAL, { texto: "Todas as contas e parcelas do mês já estão pagas. Parabéns!" });
  }

  const conta = alvo.tipo === "conta" ? ctx.contas.find((c) => c.id === alvo.id) : undefined;
  const pago = valor ?? alvo.valor;
  const falta = totaisDoMes(compromissos, ctx.renda).falta - pago;
  const resposta =
    alvo.tipo === "divida"
      ? `Anotado: ${alvo.nome} pago neste mês. Mais um passo no plano!${falta > 0 ? `\nFalta pagar ${reaisCurto(falta)} este mês.` : ""}`
      : respostaDoPagamento(alvo.nome, valor, falta, Boolean(conta?.variavel) && valor === null, apelidoDaConta(alvo.nome));
  return {
    estado: ESTADO_INICIAL,
    respostas: [{ texto: resposta }],
    efeitos: [{ tipo: "pagar", alvo: alvo.tipo, id: alvo.id, valor: valor ?? (alvo.tipo === "divida" ? alvo.valor : null) }],
  };
}

function respostaMetas(ctx: ContextoAssistente): string {
  const ativas = metasAtivas(ctx);
  if (!ativas.length) return "Você ainda não tem uma meta ativa. Crie uma na aba Metas e eu acompanho com você.";
  const m = ativas[0];
  const s = situacaoDaMeta(m, ctx.agora);
  return `Sua meta ${m.nome} está com ${Math.floor(s.fracao * 100)}% (${reaisCurto(s.guardado)} de ${reaisCurto(m.alvo)}). Guardando ${reaisCurto(m.valorPorPeriodo)} ${NOME_DA_FREQUENCIA[m.frequencia].por}, você completa em ${s.previsao ? dataLonga(s.previsao.data) : "breve"}. Quando guardar, me escreva: guardei ${Math.round(m.valorPorPeriodo / 100)}.`;
}

/** Começa o registro de compras já com valor: pergunta a emoção. */
export function iniciarRegistro(compras: CompraContada[]): Resultado {
  const texto =
    compras.length === 1
      ? PERGUNTA_EMOCAO
      : `Anotei ${compras.length} compras: ${compras.map((c) => `${c.item} (${reais(c.valor)})`).join(", ")}. Como você estava quando fez essas compras? Toque numa carinha ou responda de 1 (muito triste) a 5 (muito feliz).`;
  return so({ etapa: "emocao", compras }, { texto, respostasRapidas: RAPIDAS_EMOCAO });
}

// ---------- Posso comprar? ----------

const TITULO_CURTO = { cabe: "Cabe no seu mês", "atrasa-metas": "Cabe, mas atrasa suas metas", "nao-compraria": "Eu não compraria agora", esperaria: "Eu esperaria" } as const;
const porcento = (taxa: number) => `${(taxa * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/**
 * Resposta curta a "À vista ou parcelado?": "à vista" -> 1; "12x", "em 10 vezes", "10" -> n;
 * "parcelado" sem número -> 0 (pergunta quantas). Qualquer outra coisa -> null ("almoço 12" é outra conversa).
 */
function lerParcelas(texto: string): number | null {
  const t = normalizar(texto).replace(/[.!]/g, "").trim();
  if (/^(a vista|avista)$/.test(t)) return 1;
  const n = /^(em\s+)?(\d{1,2})\s*(x|vezes)?$/.exec(t);
  if (n && Number(n[2]) >= 1 && Number(n[2]) <= 24) return Number(n[2]);
  if (/^(e )?parcelad[oa]$/.test(t)) return 0;
  return null;
}

/** Mensagem que é outra coisa (registrar, pagar, guardar…), não o valor que a Luana perguntou. */
const OUTRO_ASSUNTO = /^(eu )?(ja )?(comprei|gastei|paguei|guardei|juntei|economizei|separei)\b/;

/** O que veio na mensagem: pergunta o que falta ou dá o veredito. */
function possoComprar(ctx: ContextoAssistente, item: string, valor: number | null, parcelas: number | null, parcelaInformada = false): Resultado {
  const nome = item || "Compra";
  if (valor === null) return so({ etapa: "posso-comprar-valor", item: nome, parcelas }, { texto: `Vamos ver se cabe. Quanto custa${item ? ` ${item.toLowerCase()}` : ""}?` });
  if (parcelas === null) {
    return so({ etapa: "posso-comprar-parcelas", item: nome, valor }, { texto: "À vista ou parcelado?", respostasRapidas: [{ rotulo: "À vista" }, { rotulo: "Parcelado" }] });
  }
  // Quem disse a parcela ("12x de 650") já paga isso: não soma juros por cima.
  return vereditoNaConversa(ctx, nome, valor, Math.min(24, Math.max(1, parcelas)), parcelas > 1 && !parcelaInformada ? TAXA_QUANDO_NAO_SABE : 0);
}

function vereditoNaConversa(ctx: ContextoAssistente, nomeDito: string, valor: number, parcelas: number, taxaMensal: number): Resultado {
  // Os mesmos limites da tela e da rota: fora deles, nada é guardado.
  if (valor < VALOR_MINIMO || valor > VALOR_MAXIMO) {
    return so(ESTADO_INICIAL, { texto: "O simulador vai de R$ 1 a R$ 1 milhão. Me conta o valor de uma compra nessa faixa que eu vejo se cabe." });
  }
  const item = nomeDito.slice(0, TAMANHO_DO_ITEM).trim();
  const tipo = tipoPeloItem(item) ?? "outra";
  // Sem renda não há veredito: a tela pergunta e já vem preenchida.
  if (!ctx.simulacao?.renda) {
    const q = new URLSearchParams({ item, valor: String(valor / 100), parcelas: String(parcelas) });
    return so(ESTADO_INICIAL, {
      texto: "Para ver se cabe, preciso saber quanto entra por mês. Abra o simulador: ele pergunta e já vem com essa compra.",
      respostasRapidas: [{ rotulo: "Ver os caminhos", href: `/app/posso-comprar?${q}` }],
    });
  }
  const compra = { item, tipo, valor, parcelas, taxaMensal, jurosInformados: taxaMensal > 0 ? ("nao-sei" as const) : ("nao" as const), necessidade: null };
  const s = simularCompra(compra, ctx.simulacao, ctx.agora);
  const id = crypto.randomUUID();
  const atrasa = s.metasAfetadas.find((m) => m.mesesAMais > 0);
  const frase = [
    `${TITULO_CURTO[s.veredito]}: `,
    parcelas > 1 ? `${parcelas}x de ${reais(s.parcela)}` : `à vista`,
    s.sobraComParcela !== null ? (s.sobraComParcela >= 0 ? `, sobram ${reais(s.sobraComParcela)} no mês mais apertado` : `, faltam ${reais(-s.sobraComParcela)} no mês mais apertado`) : "",
    atrasa ? ` e a meta ${atrasa.nome} atrasa ${atrasa.mesesAMais} ${atrasa.mesesAMais === 1 ? "mês" : "meses"}` : "",
    s.veredito === "esperaria" && s.dividaCara ? `. Você ainda paga ${porcento(s.dividaCara.taxaMensal)} ao mês em ${s.dividaCara.nome}` : "",
    ".",
    taxaMensal > 0 ? ` Sem saber os juros, contei 3% ao mês; se for sem juros, me fala.` : "",
  ].join("");
  return {
    estado: { etapa: "posso-comprar-decisao", pensadaId: id, item, valor, parcelas },
    respostas: [{ texto: frase, respostasRapidas: [{ rotulo: "Ver os caminhos", href: `/app/posso-comprar?pensada=${id}` }, { rotulo: "Decidir amanhã" }, { rotulo: "Desisti" }] }],
    efeitos: [{ tipo: "pensar-compra", id, compra: { item, tipo, valor, parcelas, taxaMensal, necessidade: null, veredito: s.veredito } }],
  };
}

/** Continua o "Posso comprar?" (valor, parcelas ou a decisão). Outra mensagem na decisão volta à conversa normal. */
function continuarPossoComprar(estado: Extract<EstadoConversa, { etapa: `posso-comprar-${string}` }>, texto: string, ctx: ContextoAssistente): Resultado {
  // Sem o que foi perguntado (ou com outro assunto), a conversa segue normal: a pessoa nunca fica presa aqui.
  if (estado.etapa === "posso-comprar-valor") {
    const valor = OUTRO_ASSUNTO.test(normalizar(texto)) ? null : lerValorEmReais(texto);
    if (!valor) return responder(ESTADO_INICIAL, texto, ctx);
    return possoComprar(ctx, estado.item, valor, estado.parcelas);
  }
  if (estado.etapa === "posso-comprar-parcelas") {
    const n = lerParcelas(texto);
    if (n === null) return responder(ESTADO_INICIAL, texto, ctx);
    if (n === 0) return so(estado, { texto: "Em quantas vezes? Por exemplo: 10x" });
    return possoComprar(ctx, estado.item, estado.valor, n);
  }
  const t = normalizar(texto);
  if (/amanha/.test(t)) {
    return {
      estado: ESTADO_INICIAL,
      respostas: [{ texto: `Combinado. Amanhã eu te pergunto se ainda quer ${estado.item.toLowerCase()}.` }],
      efeitos: [{ tipo: "decidir-compra", id: estado.pensadaId, decisao: "amanha" }],
    };
  }
  if (/desist|nao vou comprar|deixa pra la/.test(t)) {
    return {
      estado: ESTADO_INICIAL,
      respostas: [{ texto: `Você deixou de gastar ${reais(estado.valor)}. Boa, ${ctx.pessoa.apelido}.` }],
      efeitos: [{ tipo: "decidir-compra", id: estado.pensadaId, decisao: "desistir" }],
    };
  }
  if (/sem juros/.test(t) && estado.parcelas > 1) return vereditoNaConversa(ctx, estado.item, estado.valor, estado.parcelas, 0);
  return responder(ESTADO_INICIAL, texto, ctx);
}

/**
 * A mensagem é claramente outro assunto (plano, juros, metas, uma compra nova…),
 * e não a resposta da pergunta do registro. Número solto ("3") e conversa livre não contam.
 */
function ehOutroAssunto(texto: string, ctx: ContextoAssistente): boolean {
  const i = entender(texto, ctx.metas.map((m) => m.nome));
  if (i.tipo === "livre" || i.tipo === "sofrimento") return false;
  if (i.tipo === "compra") return /^(eu )?(ja )?(comprei|gastei)\b/.test(normalizar(texto));
  return true;
}

/** Junta duas respostas: a do registro que terminou e a do assunto novo. */
function emSeguida(primeiro: Resultado, depois: Resultado): Resultado {
  return { estado: depois.estado, respostas: [...primeiro.respostas, ...depois.respostas], efeitos: [...primeiro.efeitos, ...depois.efeitos] };
}

/** Sai de um registro pela metade (sem gravar nada) avisando, e responde o assunto novo. */
function deixarDeLado(compras: CompraContada[], texto: string, ctx: ContextoAssistente): Resultado {
  const nomes = compras.map((c) => c.item).join(", ");
  const aviso = so(ESTADO_INICIAL, { texto: `Deixei o registro de ${nomes} de lado. Se quiser anotar, me mande de novo.` });
  return emSeguida(aviso, responder(ESTADO_INICIAL, texto, ctx));
}

/** Continua o registro de uma compra começado numa mensagem anterior. */
function continuarCompra(estado: Exclude<EstadoConversa, { etapa: "livre" | `posso-comprar-${string}` }>, texto: string, ctx: ContextoAssistente): Resultado {
  if (estado.etapa === "meta") {
    const ativas = metasAtivas(ctx);
    const meta = ativas.length > 1 ? acharMeta(ativas, texto) : (ativas[0] ?? null);
    if (!meta) return so(estado, { texto: "Não achei essa meta. Toque numa delas ou escreva o nome.", respostasRapidas: rapidasDasMetas(ativas) });
    return guardar(ctx, meta, estado.valor, estado.descricao);
  }
  if (estado.etapa === "valor") {
    const valor = lerValorEmReais(texto);
    if (!valor) return so(estado, { texto: "Não entendi o valor. Escreva só o número, por exemplo: 49,90" });
    return iniciarRegistro([{ item: estado.item, valor }]);
  }
  if (estado.etapa === "emocao") {
    const naoLembra = naoLembraComoEstava(texto);
    const emocao = naoLembra ? null : lerEmocao(texto);
    if (!naoLembra && !emocao && ehOutroAssunto(texto, ctx)) return deixarDeLado(estado.compras, texto, ctx);
    if (!naoLembra && !emocao) return so(estado, { texto: "Responda com um número de 1 a 5, toque numa carinha ou diga que não lembra.", respostasRapidas: RAPIDAS_EMOCAO });
    const pergunta = estado.compras.length === 1 ? "Essa compra era necessária?" : "Essas compras eram necessárias?";
    return so({ ...estado, etapa: "necessidade", emocao }, { texto: pergunta, respostasRapidas: RAPIDAS_NECESSIDADE });
  }
  if (estado.etapa === "pagamento") {
    const cartoes = ctx.cartoes ?? [];
    const p = lerPagamento(texto, cartoes);
    if (p === "qual") return so(estado, { texto: "Em qual cartão?", respostasRapidas: cartoes.map((c) => ({ rotulo: c.nome })) });
    // Outro assunto no meio: a compra já tem tudo, menos como pagou. Anota sem isso e responde o assunto.
    if (p === undefined && ehOutroAssunto(texto, ctx)) {
      return emSeguida(registrar(ctx, estado.compras, estado.emocao, estado.necessidade), responder(ESTADO_INICIAL, texto, ctx));
    }
    if (p === undefined) return so(estado, { texto: "Foi no débito ou Pix, em dinheiro ou em qual cartão?", respostasRapidas: rapidasDoPagamento(ctx) });
    return registrar(ctx, estado.compras, estado.emocao, estado.necessidade, p);
  }
  const necessidade = lerNecessidade(texto);
  if (!necessidade && ehOutroAssunto(texto, ctx)) return deixarDeLado(estado.compras, texto, ctx);
  if (!necessidade) return so(estado, { texto: "Responda Sim, Não ou Não sei.", respostasRapidas: RAPIDAS_NECESSIDADE });
  // Quem acompanha o dinheiro (cartão ou saldo): a compra cai na conta ou na fatura certa.
  if (ctx.acompanhaODinheiro) {
    return so({ etapa: "pagamento", compras: estado.compras, emocao: estado.emocao, necessidade }, { texto: "Como você pagou?", respostasRapidas: rapidasDoPagamento(ctx) });
  }
  return registrar(ctx, estado.compras, estado.emocao, necessidade);
}

export function responder(estado: EstadoConversa, texto: string, ctx: ContextoAssistente): Resultado {
  const intencao = entender(texto, ctx.metas.map((m) => m.nome));
  if (intencao.tipo === "sofrimento") return respostaSofrimento(ctx);
  if (estado.etapa.startsWith("posso-comprar-")) return continuarPossoComprar(estado as Extract<EstadoConversa, { etapa: `posso-comprar-${string}` }>, texto, ctx);
  if (estado.etapa !== "livre") return continuarCompra(estado as Exclude<EstadoConversa, { etapa: "livre" | `posso-comprar-${string}` }>, texto, ctx);

  switch (intencao.tipo) {
    case "plano":
      return so(estado, { texto: respostaPlano(ctx) });
    case "extra":
      return so(estado, { texto: respostaExtra(ctx, intencao.valor) });
    case "juros":
      return so(estado, { texto: respostaJuros(ctx) });
    case "resumo":
      return so(estado, { texto: respostaResumo(ctx) });
    case "guardar":
      return respostaGuardar(ctx, texto, intencao.valor);
    case "metas":
      return so(estado, { texto: respostaMetas(ctx) });
    case "pagar":
      return respostaPagar(ctx, texto, intencao.nome, intencao.valor);
    case "compra":
      if (intencao.valor === null) {
        return so({ etapa: "valor", item: intencao.item }, { texto: `Quanto custou ${intencao.item.toLowerCase()}?` });
      }
      return iniciarRegistro([{ item: intencao.item, valor: intencao.valor }]);
    case "vontade-de-comprar":
      return so(estado, { texto: respostaVontade(ctx) });
    case "posso-comprar":
      // Desligado, quem pensa em comprar recebe o acolhimento de sempre (e nada é registrado).
      if (!recursoLigado("posso-comprar")) return so(estado, { texto: respostaVontade(ctx) });
      return possoComprar(ctx, intencao.item, intencao.valor, intencao.parcelas, intencao.parcelaInformada);
    default:
      return so(estado, { texto: respostaLivre(ctx, texto) });
  }
}
