"use client";

import {
  Check,
  GraduationCap,
  Heart,
  Laptop,
  Minus,
  Package,
  Plane,
  Plus,
  Shirt,
  Smartphone,
  Sofa,
  Sparkles,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { lerValorEmReais } from "@/lib/dinheiro";
import { parcelaDaCompra, taxaPelaParcela, type CompraSimulada, type NecessidadeDaCompra, type Renda, type TipoDaCompra } from "@/lib/finance";
import { reais } from "@/lib/formatar";
import { Botao } from "../ui/botao";
import {
  MAX_PARCELAS,
  NOME_DO_TIPO,
  TAMANHO_DO_ITEM,
  TIPOS,
  VALOR_MAXIMO,
  VALOR_MINIMO,
  conferirParcela,
  reaisRedondos,
  taxaDaCompra,
  textoDoValor,
  valorValido,
} from "./compra";

const ICONE_DO_TIPO: Record<TipoDaCompra, LucideIcon> = {
  celular: Smartphone,
  eletronico: Laptop,
  roupa: Shirt,
  beleza: Sparkles,
  casa: Sofa,
  viagem: Plane,
  educacao: GraduationCap,
  outra: Package,
};

/** Só dígitos, ponto e vírgula no campo de valor. */
const soNumero = (t: string) => t.replace(/[^\d.,]/g, "").slice(0, 16);

/**
 * Um passo: a pergunta em cima, as respostas no meio e o botão no pé, ao
 * alcance do polegar. No celular o meio rola sozinho se faltar altura (a
 * página nunca rola).
 */
export function Passo({
  titulo,
  apoio,
  children,
  rodape,
  aoEnviar,
}: {
  titulo: string;
  apoio?: ReactNode;
  children: ReactNode;
  rodape?: ReactNode;
  aoEnviar?: () => void;
}) {
  const id = useId();
  const cabeca = useRef<HTMLHeadingElement>(null);
  // Ao trocar de passo, o leitor de tela começa pela pergunta nova.
  useEffect(() => cabeca.current?.focus({ preventScroll: true }), []);
  const corpo = (
    <>
      <div className="entrar min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-4 desk:overflow-visible desk:px-0 desk:pt-4">
        <h2 id={id} ref={cabeca} tabIndex={-1} className="text-[1.6rem] leading-[1.15] font-bold text-balance outline-none desk:text-[1.75rem]">
          {titulo}
        </h2>
        {apoio && <p className="mt-1.5 text-muted">{apoio}</p>}
        <div className="mt-5">{children}</div>
      </div>
      {rodape && <div className="px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] desk:px-0 desk:pt-6 desk:pb-0">{rodape}</div>}
    </>
  );
  const classes = "flex min-h-0 flex-1 flex-col";
  if (!aoEnviar) return <section aria-labelledby={id} className={classes}>{corpo}</section>;
  return (
    <form
      aria-labelledby={id}
      className={classes}
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        aoEnviar();
      }}
    >
      {corpo}
    </form>
  );
}

function Continuar({ desativado, children = "Continuar" }: { desativado?: boolean; children?: ReactNode }) {
  return (
    <Botao type="submit" tamanho="grande" bloco disabled={desativado}>
      {children}
    </Botao>
  );
}

/** Valor em reais grande, no meio da tela: o número é o que importa neste passo. */
function CampoGrande({ rotulo, texto, mudar }: { rotulo: string; texto: string; mudar: (t: string) => void }) {
  return (
    <label className="caixa-de-campo flex min-h-[5.25rem] cursor-text items-baseline justify-center gap-1.5 rounded-[var(--radius-card)] border-2 border-line bg-surface px-4 py-3 focus-within:border-primary">
      <span className="sr-only">{rotulo}</span>
      <b aria-hidden="true" className="text-[1.35rem] text-muted">
        R$
      </b>
      <input
        value={texto}
        onChange={(e) => mudar(soNumero(e.target.value))}
        onBlur={() => {
          const v = lerValorEmReais(texto);
          if (v) mudar(textoDoValor(v));
        }}
        inputMode="decimal"
        placeholder="0"
        autoComplete="off"
        enterKeyHint="next"
        // A largura acompanha o número, para o "R$" ficar colado nele no meio da caixa.
        style={{ width: `${Math.max(1, texto.length) + 0.4}ch` }}
        className="max-w-[calc(100%-2.5rem)] min-w-0 bg-transparent text-[2.5rem] leading-none font-bold tabular-nums outline-none placeholder:text-line"
      />
    </label>
  );
}

// ---------- 1. O que você quer comprar? ----------

export function PassoTipo({
  compra,
  escolher,
  mudarNome,
  continuar,
}: {
  compra: Partial<CompraSimulada>;
  escolher: (tipo: TipoDaCompra) => void;
  mudarNome: (item: string) => void;
  continuar: () => void;
}) {
  const outra = compra.tipo === "outra";
  const nome = compra.item ?? "";
  return (
    <Passo
      titulo="O que você quer comprar?"
      aoEnviar={outra ? () => nome.trim() && continuar() : undefined}
      rodape={outra ? <Continuar desativado={!nome.trim()} /> : undefined}
    >
      <div role="radiogroup" aria-label="Tipo de compra" className="grid grid-cols-2 gap-2.5 desk:grid-cols-4">
        {TIPOS.map((t) => {
          const Icone = ICONE_DO_TIPO[t];
          const marcado = compra.tipo === t;
          return (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={marcado}
              onClick={() => escolher(t)}
              className="flex min-h-[3.9rem] items-center gap-2.5 rounded-[var(--radius-ctl)] border-2 border-line bg-surface px-2.5 text-left leading-tight font-bold hover:border-primary aria-checked:border-primary aria-checked:bg-primary-soft desk:min-h-[5.5rem] desk:flex-col desk:justify-center desk:gap-2 desk:text-center"
            >
              <span
                aria-hidden="true"
                className={`grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-[1.35rem] ${marcado ? "bg-primary text-primary-ink" : "bg-surface2 text-primary"}`}
              >
                <Icone />
              </span>
              <span className="min-w-0">{NOME_DO_TIPO[t]}</span>
            </button>
          );
        })}
      </div>
      {outra && (
        <label className="entrar mt-4 block">
          <span className="mb-1.5 block font-bold">Qual é a compra?</span>
          <input
            value={nome}
            onChange={(e) => mudarNome(e.target.value.slice(0, TAMANHO_DO_ITEM))}
            maxLength={TAMANHO_DO_ITEM}
            placeholder="Ex.: bicicleta, presente"
            autoComplete="off"
            enterKeyHint="next"
            autoFocus
            className="campo min-h-14 w-full rounded-[var(--radius-ctl)] border-2 border-line bg-surface px-3.5 text-[1.1rem] outline-none focus:border-primary desk:min-h-12"
          />
        </label>
      )}
    </Passo>
  );
}

// ---------- 2. Quanto custa? ----------

const RAPIDOS = [50_000, 100_000, 200_000, 500_000];
const PASSO_DO_VALOR = 10_000;

export function PassoValor({ inicial, item, continuar }: { inicial: number | undefined; item: string; continuar: (valor: number) => void }) {
  const [texto, setTexto] = useState(() => textoDoValor(inicial));
  const valor = lerValorEmReais(texto) ?? 0;
  const ok = valorValido(valor);
  const somar = (d: number) => setTexto(textoDoValor(Math.min(VALOR_MAXIMO, Math.max(0, valor + d))));
  const aviso =
    valor > VALOR_MAXIMO ? (
      <span className="font-bold text-bad">O simulador vai até {reaisRedondos(VALOR_MAXIMO)}.</span>
    ) : texto && valor < VALOR_MINIMO ? (
      <span className="font-bold text-bad">Escreva um valor a partir de {reaisRedondos(VALOR_MINIMO)}.</span>
    ) : (
      "O preço à vista. Se for parcelado, a gente vê no próximo passo."
    );
  return (
    <Passo titulo="Quanto custa?" apoio={item || undefined} aoEnviar={() => ok && continuar(valor)} rodape={<Continuar desativado={!ok} />}>
      <CampoGrande rotulo="Valor da compra em reais" texto={texto} mudar={setTexto} />
      <p className="mt-2 min-h-[1.45em] text-center text-[0.9rem] text-muted" aria-live="polite">
        {aviso}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <Botao variante="secundario" onClick={() => somar(-PASSO_DO_VALOR)} disabled={valor <= 0} aria-label="Menos 100 reais">
          <Minus aria-hidden="true" />
          R$&nbsp;100
        </Botao>
        <Botao variante="secundario" onClick={() => somar(PASSO_DO_VALOR)} disabled={valor >= VALOR_MAXIMO} aria-label="Mais 100 reais">
          <Plus aria-hidden="true" />
          R$&nbsp;100
        </Botao>
      </div>
      <div role="group" aria-label="Valores rápidos" className="mt-2.5 grid grid-cols-4 gap-2">
        {RAPIDOS.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={valor === v}
            onClick={() => setTexto(textoDoValor(v))}
            className="min-h-12 rounded-full border-2 border-line bg-surface px-1 text-[0.88rem] font-bold whitespace-nowrap hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary"
          >
            {reaisRedondos(v)}
          </button>
        ))}
      </div>
    </Passo>
  );
}

// ---------- 3. Em quantas vezes? ----------

type Juros = CompraSimulada["jurosInformados"];
const JUROS: { valor: Juros; rotulo: string }[] = [
  { valor: "nao", rotulo: "Não" },
  { valor: "sim", rotulo: "Sim" },
  { valor: "nao-sei", rotulo: "Não sei" },
];
const PARCELAS_DE_SAIDA = 12;

export function PassoParcelas({
  compra,
  continuar,
}: {
  compra: Partial<CompraSimulada> & { valor: number };
  continuar: (m: Pick<CompraSimulada, "parcelas" | "jurosInformados" | "taxaMensal">) => void;
}) {
  const { valor } = compra;
  const [parcelado, setParcelado] = useState<boolean | null>(compra.parcelas === undefined ? null : compra.parcelas > 1);
  const [n, setN] = useState(compra.parcelas && compra.parcelas > 1 ? compra.parcelas : PARCELAS_DE_SAIDA);
  const [juros, setJuros] = useState<Juros | null>(compra.parcelas && compra.parcelas > 1 ? (compra.jurosInformados ?? null) : null);
  // Voltando para cá com "Sim", o campo mostra a parcela que a pessoa tinha dito.
  const [parcelaTexto, setParcelaTexto] = useState(() =>
    compra.jurosInformados === "sim" && compra.parcelas && compra.parcelas > 1 && compra.taxaMensal
      ? textoDoValor(parcelaDaCompra(valor, compra.parcelas, compra.taxaMensal).parcela)
      : "",
  );

  const parcelaInformada = lerValorEmReais(parcelaTexto) ?? 0;
  const taxaInformada = juros === "sim" && parcelaInformada > 0 ? taxaPelaParcela(valor, n, parcelaInformada) : 0;
  const taxa = parcelado ? taxaDaCompra({ parcelas: n, jurosInformados: juros ?? undefined, taxaMensal: taxaInformada }) : 0;
  const conta = parcelado && juros && (juros !== "sim" || parcelaInformada > 0) ? parcelaDaCompra(valor, n, taxa) : null;
  // "Sim" com uma parcela que nem chega ao valor dividido: não é juros, é erro de digitação.
  const foraDaFaixa = juros === "sim" && parcelaInformada > 0 ? conferirParcela(valor, n, parcelaInformada) : null;
  const parcelaBaixa = foraDaFaixa === "baixa";
  const pronto = parcelado === false || (parcelado === true && !!juros && (juros !== "sim" || (parcelaInformada > 0 && !foraDaFaixa)));

  function enviar() {
    if (!pronto) return;
    if (!parcelado) return continuar({ parcelas: 1, jurosInformados: "nao", taxaMensal: 0 });
    continuar({ parcelas: n, jurosInformados: juros!, taxaMensal: taxa });
  }

  return (
    <Passo titulo="Em quantas vezes?" aoEnviar={enviar} rodape={<Continuar desativado={!pronto} />}>
      <div role="radiogroup" aria-label="Forma de pagar" className="grid grid-cols-2 gap-2.5">
        {[
          { v: false, rotulo: "À vista" },
          { v: true, rotulo: "Parcelado" },
        ].map(({ v, rotulo }) => (
          <button
            key={rotulo}
            type="button"
            role="radio"
            aria-checked={parcelado === v}
            onClick={() => setParcelado(v)}
            className="min-h-14 rounded-[var(--radius-ctl)] border-2 border-line bg-surface px-3 text-[1.05rem] font-bold hover:border-primary aria-checked:border-primary aria-checked:bg-primary-soft aria-checked:text-primary"
          >
            {rotulo}
          </button>
        ))}
      </div>

      {parcelado === false && <p className="entrar mt-4 text-center text-muted">Você paga {reais(valor)} de uma vez.</p>}

      {parcelado && (
        <div className="entrar">
          <div className="mt-4 flex items-center justify-between gap-3 rounded-[var(--radius-ctl)] border-2 border-line bg-surface p-1.5">
            <button
              type="button"
              onClick={() => setN((x) => Math.max(2, x - 1))}
              disabled={n <= 2}
              aria-label="Menos uma parcela"
              className="grid size-12 shrink-0 place-items-center rounded-[11px] bg-surface2 text-ink hover:text-primary disabled:opacity-40 [&_svg]:size-5"
            >
              <Minus aria-hidden="true" />
            </button>
            <output aria-live="polite" className="text-center text-[1.6rem] leading-none font-bold tabular-nums">
              {n}×<span className="sr-only"> parcelas</span>
            </output>
            <button
              type="button"
              onClick={() => setN((x) => Math.min(MAX_PARCELAS, x + 1))}
              disabled={n >= MAX_PARCELAS}
              aria-label="Mais uma parcela"
              className="grid size-12 shrink-0 place-items-center rounded-[11px] bg-surface2 text-ink hover:text-primary disabled:opacity-40 [&_svg]:size-5"
            >
              <Plus aria-hidden="true" />
            </button>
          </div>

          <fieldset className="mt-4 min-w-0">
            <legend className="mb-1.5 font-bold">Tem juros?</legend>
            <div role="radiogroup" aria-label="Tem juros?" className="grid grid-cols-3 gap-2">
              {JUROS.map((j) => (
                <button
                  key={j.valor}
                  type="button"
                  role="radio"
                  aria-checked={juros === j.valor}
                  onClick={() => setJuros(j.valor)}
                  className="min-h-12 rounded-[var(--radius-ctl)] border-2 border-line bg-surface px-1 font-bold whitespace-nowrap hover:border-primary aria-checked:border-primary aria-checked:bg-primary-soft aria-checked:text-primary"
                >
                  {j.rotulo}
                </button>
              ))}
            </div>
          </fieldset>

          {juros === "sim" && (
            <label className="entrar mt-3 flex items-center gap-3">
              <span className="shrink-0 font-bold">Cada parcela</span>
              <span className="caixa-de-campo flex min-w-0 flex-1 items-center rounded-[var(--radius-ctl)] border-2 border-line bg-surface px-3.5 focus-within:border-primary">
                <span aria-hidden="true" className="font-bold text-muted">
                  R$
                </span>
                <input
                  value={parcelaTexto}
                  onChange={(e) => setParcelaTexto(soNumero(e.target.value))}
                  inputMode="decimal"
                  placeholder="0,00"
                  autoComplete="off"
                  autoFocus
                  className="min-h-12 w-full min-w-0 bg-transparent pl-2 text-[1.1rem] font-bold outline-none"
                />
              </span>
            </label>
          )}

          <div className="mt-3 min-h-[3.1rem] text-center" aria-live="polite">
            {parcelaBaixa ? (
              <p className="font-bold text-bad">Essa parcela dá menos que {reais(valor)} no total. Confira o valor.</p>
            ) : foraDaFaixa === "alta" ? (
              <p className="font-bold text-bad">Essa parcela daria mais de 20% de juros ao mês. Confira o valor de cada parcela.</p>
            ) : conta ? (
              <>
                <p className="text-[1.1rem] font-bold">
                  {n}× de {reaisRedondos(conta.parcela)} · total {reaisRedondos(conta.total)}
                </p>
                <p className="text-[0.9rem] text-muted">
                  {juros === "nao-sei"
                    ? "Sem saber, conto 3% ao mês, o comum em loja."
                    : conta.juros > 0
                      ? `${reaisRedondos(conta.juros)} só de juros`
                      : "Sem juros"}
                </p>
              </>
            ) : null}
          </div>
        </div>
      )}
    </Passo>
  );
}

// ---------- 4. Sinceramente, essa compra é… ----------

const NECESSIDADES: { valor: NecessidadeDaCompra; titulo: string; detalhe: string; Icone: LucideIcon; cor: string }[] = [
  { valor: "preciso", titulo: "Preciso mesmo", detalhe: "Faz falta no dia a dia", Icone: Check, cor: "bg-good-soft text-good" },
  { valor: "quero", titulo: "Quero muito", detalhe: "Já faz tempo que eu quero", Icone: Heart, cor: "bg-primary-soft text-primary" },
  { valor: "impulso", titulo: "Impulso", detalhe: "Deu vontade agora", Icone: Zap, cor: "bg-maybe-soft text-maybe" },
];

export function PassoNecessidade({ atual, escolher }: { atual: NecessidadeDaCompra | null | undefined; escolher: (n: NecessidadeDaCompra) => void }) {
  return (
    <Passo titulo="Sinceramente, essa compra é…" apoio="Não existe resposta errada. Isso muda a sugestão, não a conta.">
      <div role="radiogroup" aria-label="Essa compra é" className="grid gap-2.5">
        {NECESSIDADES.map(({ valor, titulo, detalhe, Icone, cor }) => (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={atual === valor}
            onClick={() => escolher(valor)}
            className="flex min-h-[4.6rem] items-center gap-3.5 rounded-[var(--radius-card)] border-2 border-line bg-surface px-4 text-left hover:border-primary aria-checked:border-primary aria-checked:bg-primary-soft desk:min-h-[4rem]"
          >
            <span aria-hidden="true" className={`grid size-12 shrink-0 place-items-center rounded-full [&_svg]:size-6 ${cor}`}>
              <Icone />
            </span>
            <span className="min-w-0">
              <b className="block text-[1.15rem] leading-tight">{titulo}</b>
              <span className="text-[0.92rem] text-muted">{detalhe}</span>
            </span>
          </button>
        ))}
      </div>
    </Passo>
  );
}

// ---------- 5. Quanto entra por mês? ----------

export function PassoRenda({ inicial, salvar }: { inicial: Renda | null; salvar: (r: Renda) => Promise<void> }) {
  const [texto, setTexto] = useState(() => textoDoValor(inicial?.valor));
  const [dia, setDia] = useState(String(inicial?.dia ?? 5));
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const valor = lerValorEmReais(texto) ?? 0;
  const d = Number(dia);
  const ok = valorValido(valor) && Number.isInteger(d) && d >= 1 && d <= 31;

  async function enviar() {
    if (!ok || salvando) return;
    setSalvando(true);
    setErro("");
    try {
      await salvar({ valor, dia: d });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui salvar agora. Tente de novo.");
      setSalvando(false);
    }
  }

  return (
    <Passo
      titulo="Quanto entra por mês?"
      apoio="Salário, bicos, pensão: o que costuma entrar. Fica salvo nas suas Contas."
      aoEnviar={enviar}
      rodape={<Continuar desativado={!ok || salvando}>{salvando ? "Salvando…" : "Salvar e continuar"}</Continuar>}
    >
      <CampoGrande rotulo="Quanto entra por mês, em reais" texto={texto} mudar={setTexto} />
      <label className="mt-4 flex items-center justify-center gap-3">
        <span className="font-bold">Recebo no dia</span>
        <input
          value={dia}
          onChange={(e) => setDia(e.target.value.replace(/\D/g, "").slice(0, 2))}
          inputMode="numeric"
          autoComplete="off"
          className="campo min-h-12 w-[4.5rem] rounded-[var(--radius-ctl)] border-2 border-line bg-surface text-center text-[1.1rem] font-bold outline-none focus:border-primary"
        />
      </label>
      {erro && (
        <p role="alert" className="mt-3 text-center font-bold text-bad">
          {erro}
        </p>
      )}
    </Passo>
  );
}

// ---------- 6. Analisando seu mês… ----------

const ANALISE = ["Contas e parcelas", "Gasto do dia a dia", "Suas metas", "Quanto costuma sobrar"];
/** Cada item marca em meio segundo: ~2 s no total (a conta já está pronta). */
const TEMPO_POR_ITEM = 500;

export function PassoAnalisando({ pronto, terminar }: { pronto: boolean; terminar: () => void }) {
  const [marcados, setMarcados] = useState(0);
  useEffect(() => {
    const relogio = setInterval(() => setMarcados((m) => Math.min(ANALISE.length, m + 1)), TEMPO_POR_ITEM);
    return () => clearInterval(relogio);
  }, []);
  // Termina quando a lista marcou tudo e os dados chegaram.
  const acabou = marcados >= ANALISE.length && pronto;
  useEffect(() => {
    if (!acabou) return;
    const t = setTimeout(terminar, 350);
    return () => clearTimeout(t);
  }, [acabou, terminar]);

  return (
    <Passo titulo="Analisando seu mês…">
      <ul className="grid gap-1" aria-label="O que estou olhando">
        {ANALISE.map((item, i) => {
          const feito = i < marcados;
          const agora = i === marcados;
          return (
            <li key={item} className="flex min-h-14 items-center gap-3.5 text-[1.1rem]">
              <span
                aria-hidden="true"
                className={`grid size-9 shrink-0 place-items-center rounded-full border-2 transition-colors duration-300 ${
                  feito ? "border-primary bg-primary text-primary-ink" : agora ? "border-primary" : "border-line"
                }`}
              >
                {feito ? <Check className="size-5" /> : agora ? <span className="size-2.5 animate-pulse rounded-full bg-primary" /> : null}
              </span>
              <span className={feito || agora ? "font-bold" : "text-muted"}>{item}</span>
              <span className="sr-only">{feito ? ": pronto" : ""}</span>
            </li>
          );
        })}
      </ul>
    </Passo>
  );
}
