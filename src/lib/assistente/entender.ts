/**
 * Leitura das mensagens do chat por regras locais. Na etapa com IA real, o
 * modelo substitui estas regras; os números continuam vindo do código.
 */
import { lerValorEmReais } from "@/lib/dinheiro";
import type { Categoria, Emocao, Necessidade } from "@/lib/finance";

/** Remove acentos e passa para minúsculas, para comparar texto. */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

const SOFRIMENTO_INTENSO = [
  /me matar/,
  /suicid/,
  /tirar (a )?minha (propria )?vida/,
  /nao quero (mais )?viver/,
  /quero morrer/,
  /me machucar/,
  /acabar com tudo/,
  /sumir para sempre/,
  /nao vejo (mais )?saida/,
];

/** Indica sofrimento intenso. Não é diagnóstico: só aciona acolhimento e aviso. */
export function indicaSofrimentoIntenso(texto: string): boolean {
  const t = normalizar(texto);
  return SOFRIMENTO_INTENSO.some((r) => r.test(t));
}

export type Intencao =
  | { tipo: "sofrimento" }
  | { tipo: "plano" }
  | { tipo: "extra"; valor: number }
  | { tipo: "juros" }
  | { tipo: "resumo" }
  | { tipo: "compra"; item: string; valor: number | null }
  /** Dinheiro guardado numa meta. */
  | { tipo: "guardar"; valor: number }
  /** "paguei luz 87,50", "paguei o aluguel", "paguei": conta fixa ou parcela do mês. */
  | { tipo: "pagar"; nome: string; valor: number | null }
  /** "minhas metas", "como está minha meta" */
  | { tipo: "metas" }
  | { tipo: "vontade-de-comprar" }
  /** "quero comprar um celular de 7500 em 12x": pensa em comprar (não comprou); item "" se não disse o quê. */
  | { tipo: "posso-comprar"; item: string; valor: number | null; parcelas: number | null; parcelaInformada?: true }
  | { tipo: "livre" };

const PALAVRA_SOLTA = "comprei|gastei|paguei|um|uma|uns|umas|de|do|da|dos|das|no|na|em|com|reais|real|por|pra|para|o|a|os|as";
const NO_COMECO = new RegExp(`^(${PALAVRA_SOLTA})\\s+`);
const NO_FIM = new RegExp(`\\s+(${PALAVRA_SOLTA})$`);

/** "comprei um tênis de corrida 399" -> "Tênis de corrida" (sem o verbo e sem o valor). */
export function nomeDaCompra(texto: string): string {
  let nome = texto
    .toLowerCase()
    .replace(/r\$\s*/g, " ")
    .replace(/\d[\d.,]*\s*(mil\b|k\b)?/g, " ")
    .replace(/[?!.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Tira verbos, artigos e preposições soltos nas pontas: "em maquiagem", "pão de".
  for (let antes = ""; antes !== nome; ) {
    antes = nome;
    nome = nome.replace(NO_COMECO, "").replace(NO_FIM, "");
  }
  if (new RegExp(`^(${PALAVRA_SOLTA})?$`).test(nome)) return "Compra";
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

/** Palavras que indicam o lugar onde a pessoa junta dinheiro. */
const LUGAR_DE_GUARDAR = /\b(cofr?inho|cofre|meta|poupanca|reserva|caixinha|porquinho)\b/;
/** "guardei 50", "juntei 30", "economizei 20", "separei 100": sempre é para uma meta. */
const GUARDEI = /^(eu )?(ja )?(guardei|juntei|economizei|separei|poupei)\b/;
/** "transferi 1000 pro cofrinho", "vou transferir 1k da conta para a viagem": só com a meta citada. */
const TRANSFERI = /^(eu )?(vou |acabei de |ja )?(transfer|deposit|coloc|coloq|mand|botei|pus)\w*\b/;

/** O texto tem esta palavra (ou expressão) inteira? Compara palavras, sem montar regex com o texto da pessoa. */
export function temPalavra(texto: string, palavra: string): boolean {
  const t = ` ${texto.replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const p = palavra.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return Boolean(p) && t.includes(` ${p} `);
}

/** Como a pessoa chama a meta: o nome inteiro ou a primeira palavra ("reserva", "viagem"). */
export function apelidosDaMeta(nome: string): string[] {
  const n = normalizar(nome);
  const primeira = n.split(/\s+/).find((p) => p.length >= 4);
  return primeira && primeira !== n ? [n, primeira] : [n];
}

/**
 * Dinheiro guardado numa meta. A transferência para o cofrinho conta direto
 * na meta, sem registrar duas vezes. `nomesDasMetas` reconhece a meta pelo nome.
 */
function lerGuardar(t: string, nomesDasMetas: string[]): Intencao | null {
  const valor = lerValorEmReais(t);
  if (!valor) return null;
  const citaMeta = LUGAR_DE_GUARDAR.test(t) || nomesDasMetas.some((n) => n && apelidosDaMeta(n).some((a) => temPalavra(t, a)));
  if (GUARDEI.test(t) || (TRANSFERI.test(t) && citaMeta)) return { tipo: "guardar", valor };
  return null;
}

/** Quem ainda vai comprar (no texto já normalizado, sem acento). "Vou comprar" fica de fora: costuma ser compra do dia ("vou comprar pão"). */
const PENSA_EM_COMPRAR = /(quero comprar|posso comprar|pensando em comprar|(to|tou|estou|ta) querendo comprar)\b/;
/** "não posso comprar nada", "não tô querendo comprar": não é pedido de simulação. */
const NAO_VAI_COMPRAR = /\bnao (posso|quero|vou|to|tou|estou|ta)( querendo)? comprar\b|pensando em nao comprar/;
/** A mesma frase no texto original (com acento), para tirar do nome da compra. */
const PENSA_EM_COMPRAR_ORIGINAL = /^.*?(quero comprar|posso comprar|pensando em comprar|(t[oô]|tou|estou|t[aá]) querendo comprar)\b/i;
const NUMERO = "(\\d[\\d.,]*(?:\\s*(?:mil|k)\\b)?)";
/** "12x de 650", "em 3 vezes de R$ 300": a pessoa já disse a parcela. */
const PARCELA_COM_VALOR = new RegExp(`(?:em\\s+)?(\\d{1,2})\\s*(?:x|vezes)\\s+(?:de\\s+)?(?:r\\$\\s*)?${NUMERO}`, "i");
/** "em 12x", "12 x", "em 3 vezes". */
const PARCELAS = /(?:em\s+)?(\d{1,2})\s*(?:x\b|vezes\b)/i;
const A_VISTA = /(?<!\p{L})(?:[àa] vista|avista)(?!\p{L})/iu;
/** O preço vem depois de "de", "por", "R$" ou "custa": "iphone 15 de 7000", "tv 55 polegadas por 3000". */
const PRECO = new RegExp(`(?:\\bde|\\bpor|r\\$|\\bcusta(?:ndo)?)\\s*(?:r\\$\\s*)?${NUMERO}`, "gi");
/** Número solto (não grudado em letra, como "ps5", nem medida, como "55 polegadas"). */
const NUMERO_SOLTO = /(?<![\p{L}\d])\d[\d.,]*(?:\s*(?:mil|k)\b)?(?![\p{L}\d])(?!\s*(?:polegadas|pol\b|gb\b|tb\b|cm\b|"))/giu;

/** Tira artigos e preposições soltos das pontas, sem tirar números do nome ("iphone 15", "ps5"). */
function limparNome(texto: string): string {
  let nome = texto.replace(/[?!.]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  for (let antes = ""; antes !== nome; ) {
    antes = nome;
    nome = nome.replace(NO_COMECO, "").replace(NO_FIM, "").trim();
  }
  if (new RegExp(`^(${PALAVRA_SOLTA})?$`).test(nome)) return "";
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

/** "quero comprar um iphone 15 de 7000 em 12x" -> item "Iphone 15", valor 700000, parcelas 12. */
function lerPossoComprar(texto: string): Extract<Intencao, { tipo: "posso-comprar" }> {
  let resto = texto.replace(PENSA_EM_COMPRAR_ORIGINAL, " ");
  let parcelas: number | null = null;
  let valor: number | null = null;
  let parcelaInformada = false;

  const comValor = PARCELA_COM_VALOR.exec(resto);
  const v = comValor ? lerValorEmReais(normalizar(comValor[2])) : null;
  if (comValor && v) {
    parcelas = Number(comValor[1]);
    valor = parcelas * v;
    parcelaInformada = true;
    resto = resto.replace(comValor[0], " ");
  } else {
    const p = PARCELAS.exec(resto);
    if (p) {
      parcelas = Number(p[1]);
      resto = resto.replace(p[0], " ");
    }
  }
  if (A_VISTA.test(resto)) {
    parcelas = parcelas ?? 1;
    resto = resto.replace(A_VISTA, " ");
  }
  if (valor === null) {
    const precos = [...resto.matchAll(PRECO)];
    const preco = precos.at(-1);
    if (preco) {
      valor = lerValorEmReais(normalizar(preco[1]));
      resto = resto.replace(preco[0], " ");
    } else {
      // Sem "de/por": o maior número solto ("quero comprar celular 7500").
      const soltos = [...resto.matchAll(NUMERO_SOLTO)].map((m) => ({ m: m[0], v: lerValorEmReais(normalizar(m[0])) ?? 0 }));
      const maior = soltos.sort((a, b) => b.v - a.v)[0];
      if (maior?.v) {
        valor = maior.v;
        resto = resto.replace(maior.m, " ");
      }
    }
  }
  return {
    tipo: "posso-comprar",
    item: limparNome(resto),
    valor,
    parcelas: parcelas && parcelas >= 1 ? parcelas : null,
    ...(parcelaInformada ? { parcelaInformada: true as const } : {}),
  };
}

export function entender(texto: string, nomesDasMetas: string[] = []): Intencao {
  const t = normalizar(texto);
  if (indicaSofrimentoIntenso(t)) return { tipo: "sofrimento" };
  const guardar = lerGuardar(t, nomesDasMetas);
  if (guardar) return guardar;
  if (/^(meu )?plano\b|como (eu )?saio das dividas/.test(t)) return { tipo: "plano" };

  const ehCompra = /^(comprei|gastei)\b/.test(t);
  // Antes da compra e dos juros: "quero comprar celular 7500 em 12x sem juros" não é compra feita nem dúvida de juros.
  if (!ehCompra && PENSA_EM_COMPRAR.test(t) && !NAO_VAI_COMPRAR.test(t)) return lerPossoComprar(texto);
  const valor = lerValorEmReais(t);
  if (!ehCompra && valor && /(a mais|extra|e se eu pagar|pagar mais)/.test(t)) {
    return { tipo: "extra", valor };
  }
  if (!ehCompra && /(juros|divida|fatura|rotativo)/.test(t)) return { tipo: "juros" };
  if (/^resumo\b|nota do dia|como (foi|esta) (o )?meu dia/.test(t)) return { tipo: "resumo" };
  if (/^(minhas? metas?|metas?)$|como (esta|vai|anda)m? (a |as )?minhas? metas?/.test(t)) return { tipo: "metas" };

  // "paguei luz 87,50": a conversa decide se é uma conta do mês ou uma compra ("paguei 30 no uber").
  if (/^(eu )?(ja )?paguei\b/.test(t)) {
    const nome = nomeDaCompra(texto);
    return { tipo: "pagar", nome: nome === "Compra" ? "" : nome, valor };
  }

  const palavras = t.split(/\s+/).length;
  if (ehCompra || (valor !== null && palavras <= 5)) {
    return { tipo: "compra", item: nomeDaCompra(texto), valor };
  }
  if (/(vontade de comprar|quero comprar|vou comprar|to querendo comprar|pensando em comprar)/.test(t)) {
    return { tipo: "vontade-de-comprar" };
  }
  return { tipo: "livre" };
}

/** "1", "muito triste", "feliz"… -> emoção de 1 a 5, ou null. */
export function lerEmocao(texto: string): Emocao | null {
  const t = normalizar(texto);
  const n = t.match(/^[1-5]\b/);
  if (n) return Number(n[0]) as Emocao;
  if (/muito triste/.test(t)) return 1;
  if (/muito feliz/.test(t)) return 5;
  // "mal" e "bem" valem como palavra inteira: sem o \b na frente, "normal"
  // caía em triste e "também" caía em feliz.
  if (/triste|\bmal\b/.test(t)) return 2;
  if (/feliz|\bbem\b/.test(t)) return 4;
  if (/normal|neutr/.test(t)) return 3;
  return null;
}

/** "Não lembro", "esqueci", "não sei" na pergunta de como a pessoa estava. */
export function naoLembraComoEstava(texto: string): boolean {
  return /\b(nao|nem) (me )?lembr|\besqueci|^nao sei\b|^sei la\b/.test(normalizar(texto));
}

/** "Sim", "Não", "Não sei" -> necessidade, ou null. */
export function lerNecessidade(texto: string): Necessidade | null {
  const t = normalizar(texto);
  if (/nao sei|talvez|sei la/.test(t)) return "talvez";
  if (/^nao\b|^n$/.test(t)) return "nao";
  if (/^sim\b|^s$|^era\b/.test(t)) return "sim";
  return null;
}

const CATEGORIAS: [RegExp, Categoria][] = [
  [/pao|padaria|mercado|feira|leite|cafe|hortifruti|acougue/, "Mercado"],
  [/roupa|blusa|calca|tenis|sapato|vestido|camiseta|jaqueta/, "Roupa"],
  [/lanche|pizza|ifood|delivery|hamburguer|doce|chocolate|restaurante/, "Comida pronta"],
  [/farmacia|remedio|vitamina|protetor/, "Farmácia"],
  [/casa|limpeza|panela|lampada|movel/, "Casa"],
  [/jogo|cinema|show|ingresso|streaming|bar\b/, "Lazer"],
  [/presente|lembrancinha|aniversario/, "Presente"],
];

/** Palpite de categoria pelo nome da compra feita no chat. */
export function adivinharCategoria(item: string): Categoria {
  const t = normalizar(item);
  return CATEGORIAS.find(([r]) => r.test(t))?.[1] ?? "Outro";
}
