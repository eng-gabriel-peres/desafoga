"use client";

import { CircleAlert, CircleCheck, CircleX, Clock, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { CompraSimulada, Simulacao, Veredito } from "@/lib/finance";
import { Botao } from "../ui/botao";
import { mesCurto, reaisRedondos } from "./compra";
import { Passo } from "./perguntas";

export const TITULO_DO_VEREDITO: Record<Veredito, string> = {
  cabe: "Cabe no seu mês",
  "atrasa-metas": "Cabe, mas atrasa suas metas",
  "nao-compraria": "Eu não compraria agora",
  esperaria: "Eu esperaria",
};

const ESTILO: Record<Veredito, { Icone: LucideIcon; cor: string }> = {
  cabe: { Icone: CircleCheck, cor: "bg-good-soft text-good" },
  "atrasa-metas": { Icone: CircleAlert, cor: "bg-maybe-soft text-maybe" },
  "nao-compraria": { Icone: CircleX, cor: "bg-bad-soft text-bad" },
  esperaria: { Icone: Clock, cor: "bg-maybe-soft text-maybe" },
};

const porcento = (taxa: number) => `${(taxa * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Uma frase do porquê, sem bronca. */
export function porqueDoVeredito(s: Simulacao): string {
  if (s.veredito === "cabe") return "Depois da parcela, ainda sobra uma folga no mês mais apertado e as metas seguem no prazo.";
  if (s.veredito === "atrasa-metas") return "Sobra dinheiro, mas uma parte sai do que você ia guardar nas metas.";
  if (s.veredito === "nao-compraria") return "No mês mais apertado, a parcela come a folga que você precisa para imprevistos.";
  if (s.dividaCara) return `Você ainda paga ${porcento(s.dividaCara.taxaMensal)} ao mês em ${s.dividaCara.nome}. Quitar isso antes rende mais que parcelar com juros.`;
  return "Com os números de hoje, vale esperar um pouco antes de assumir essa parcela.";
}

const LACUNAS: Record<Simulacao["lacunas"][number], string> = {
  "sem-renda": "Você ainda não informou quanto entra por mês.",
  "pouco-historico": "Você tem menos de 30 dias de compras registradas: o gasto do dia a dia pode estar menor do que é.",
};

/** Passo 7: o veredito, o impacto no mês e nas metas, e para onde seguir. */
export function PassoVeredito({
  compra,
  simulacao: s,
  comprarAgora,
  metaPrimeiro,
  verCaminhos,
}: {
  compra: CompraSimulada;
  simulacao: Simulacao;
  comprarAgora: () => void;
  metaPrimeiro: () => void;
  verCaminhos: () => void;
}) {
  const { Icone, cor } = ESTILO[s.veredito];
  const parcelado = compra.parcelas > 1;
  const sobra = s.sobraComParcela;
  const { renda, compromissos, diaADia, metas, folga } = s.conta;
  return (
    <Passo
      titulo={TITULO_DO_VEREDITO[s.veredito]}
      rodape={
        <Botao tamanho="grande" bloco onClick={verCaminhos}>
          {s.veredito === "cabe" ? "Continuar" : "Ver como fazer caber"}
        </Botao>
      }
    >
      <div className="grid gap-3">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-full [&_svg]:size-6 ${cor}`}>
            <Icone />
          </span>
          <p className="pt-1">{porqueDoVeredito(s)}</p>
        </div>

        <div className="rounded-[var(--radius-card)] border-2 border-line bg-surface p-4">
          <p className="text-[0.92rem] text-muted">{compra.item}</p>
          <p className="text-[1.5rem] leading-tight font-bold">
            {parcelado ? `${compra.parcelas}× de ${reaisRedondos(s.parcela)}` : `À vista: ${reaisRedondos(compra.valor)}`}
          </p>
          {parcelado && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[0.92rem]">
              <span>Total {reaisRedondos(s.total)}</span>
              <span className={`rounded-full px-2.5 py-0.5 font-bold ${s.juros > 0 ? "bg-maybe-soft text-maybe" : "bg-good-soft text-good"}`}>
                {s.juros > 0 ? `${reaisRedondos(s.juros)} de juros` : "Sem juros"}
              </span>
            </p>
          )}
          {sobra !== null && (
            <p className="mt-2 border-t border-line pt-2">
              No mês mais apertado ({mesCurto(s.piorMes)}),{" "}
              {sobra >= 0 ? (
                <>
                  sobram <b>{reaisRedondos(sobra)}</b>
                </>
              ) : (
                <>
                  faltam <b className="text-bad">{reaisRedondos(-sobra)}</b>
                </>
              )}{" "}
              depois da parcela.
            </p>
          )}
        </div>

        {s.metasAfetadas.length > 0 && (
          <div className="rounded-[var(--radius-card)] border-2 border-line bg-surface p-4">
            <h3 className="font-bold">Suas metas</h3>
            <ul className="mt-1.5 grid gap-1">
              {s.metasAfetadas.map((m) => (
                <li key={m.metaId}>
                  {m.mesesAMais > 0 ? (
                    <>
                      {m.nome}: {m.antes ? mesCurto(m.antes) : "sem data"} → <b>{m.depois ? mesCurto(m.depois) : "sem data"}</b>
                      <span className="text-muted">
                        {" "}
                        (+{m.mesesAMais} {m.mesesAMais === 1 ? "mês" : "meses"})
                      </span>
                    </>
                  ) : (
                    <>
                      {m.nome}: guarda menos nos meses da parcela{m.antes ? `, ainda termina em ${mesCurto(m.antes)}` : ""}
                    </>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-3 font-bold">O que vale mais para você?</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Botao variante="secundario" onClick={comprarAgora}>
                Comprar agora
              </Botao>
              <Botao variante="secundario" onClick={metaPrimeiro}>
                {(s.metasAfetadas.find((m) => m.mesesAMais > 0) ?? s.metasAfetadas[0]).nome} primeiro
              </Botao>
            </div>
          </div>
        )}

        <details className="rounded-[var(--radius-card)] border-2 border-line bg-surface px-4 py-3">
          <summary className="cursor-pointer font-bold">Como cheguei nisso</summary>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[0.95rem]">
            <dt>Entra por mês</dt>
            <dd className="text-right">{renda === null ? "—" : reaisRedondos(renda)}</dd>
            <dt>− Contas, faturas e parcelas</dt>
            <dd className="text-right">{reaisRedondos(compromissos)}</dd>
            <dt>− Gasto do dia a dia (média de 90 dias)</dt>
            <dd className="text-right">{reaisRedondos(diaADia)}</dd>
            <dt>− Esta parcela</dt>
            <dd className="text-right">{reaisRedondos(s.parcela)}</dd>
            <dt className="font-bold">= Sobra em {mesCurto(s.piorMes)}</dt>
            <dd className="text-right font-bold">{sobra === null ? "—" : `${sobra < 0 ? "−" : ""}${reaisRedondos(Math.abs(sobra))}`}</dd>
          </dl>
          <p className="mt-2 text-[0.92rem] text-muted">
            Para caber sem atrasar nada, precisa sobrar {reaisRedondos(folga + metas)}: uma folga de 10% da renda ({reaisRedondos(folga)}) e o que as metas pedem por
            mês ({reaisRedondos(metas)}).
            {compra.jurosInformados === "nao-sei" && parcelado && " Sem saber os juros, contei 3% ao mês, o comum em loja."}
          </p>
          {s.lacunas.length > 0 && (
            <ul className="mt-2 grid gap-1 text-[0.92rem] text-maybe">
              {s.lacunas.map((l) => (
                <li key={l}>{LACUNAS[l]}</li>
              ))}
            </ul>
          )}
        </details>

        <Link href="/app/contas" className="justify-self-start font-bold text-primary">
          Isso está errado? Confira renda e contas
        </Link>
      </div>
    </Passo>
  );
}
