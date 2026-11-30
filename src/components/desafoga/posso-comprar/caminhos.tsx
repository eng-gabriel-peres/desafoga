"use client";

import type { Caminho } from "@/lib/finance";
import { Botao } from "../ui/botao";
import { mesCurto, reaisRedondos } from "./compra";
import { Passo } from "./perguntas";

const cortesEmTexto = (cortes: { categoria: string; valor: number }[]) => cortes.map((c) => `${c.categoria} (${reaisRedondos(c.valor)})`).join(", ");

const meses = (n: number) => `${n} ${n === 1 ? "mês" : "meses"}`;

function descricao(c: Caminho): { titulo: string; selo: string; texto: string } {
  if (c.tipo === "gastar-menos") {
    return { titulo: "Gastar menos", selo: "Cabe", texto: `Tirando ${reaisRedondos(c.porMes)} por mês de ${cortesEmTexto(c.cortes)}, a parcela cabe sem mexer nas metas.` };
  }
  if (c.tipo === "juntar") {
    return {
      titulo: "Juntar e comprar à vista",
      selo: "Sem dívida",
      texto: `Guardando ${reaisRedondos(c.porMes)} por mês, em ${mesCurto(c.mesDaCompra)} você compra à vista (${meses(c.meses)}).`,
    };
  }
  return {
    titulo: "Juntar mais rápido",
    selo: "Sem dívida",
    texto: `Guardando ${reaisRedondos(c.porMes)} por mês, com o corte em ${cortesEmTexto(c.cortes)}, você compra em ${mesCurto(c.mesDaCompra)} (${meses(c.meses)}).`,
  };
}

/** Passo 8: os caminhos para a compra caber; escolher um é opcional. */
export function PassoCaminhos({
  caminhos,
  escolhido,
  escolher,
  continuar,
}: {
  caminhos: Caminho[];
  escolhido: Caminho["tipo"] | null;
  escolher: (t: Caminho["tipo"]) => void;
  continuar: () => void;
}) {
  const semJuntar = !caminhos.some((c) => c.tipo !== "gastar-menos");
  return (
    <Passo
      titulo={caminhos.length ? "Dá para fazer caber" : "Não achei um caminho agora"}
      apoio={caminhos.length ? "Escolha o que parece possível para você." : undefined}
      rodape={
        <Botao tamanho="grande" bloco onClick={continuar}>
          Continuar
        </Botao>
      }
    >
      {caminhos.length > 0 && (
        <div role="radiogroup" aria-label="Caminhos para caber" className="grid gap-2.5">
          {caminhos.map((c) => {
            const d = descricao(c);
            return (
              <button
                key={c.tipo}
                type="button"
                role="radio"
                aria-checked={escolhido === c.tipo}
                onClick={() => escolher(c.tipo)}
                className="rounded-[var(--radius-card)] border-2 border-line bg-surface p-4 text-left hover:border-primary aria-checked:border-primary aria-checked:bg-primary-soft"
              >
                <span className="flex items-center justify-between gap-2">
                  <b className="text-[1.1rem]">{d.titulo}</b>
                  <span className="rounded-full bg-good-soft px-2.5 py-0.5 text-[0.82rem] font-bold text-good">{d.selo}</span>
                </span>
                <span className="mt-1 block text-[0.95rem]">{d.texto}</span>
              </button>
            );
          })}
        </div>
      )}
      {semJuntar && (
        <p className={caminhos.length ? "mt-3 text-muted" : "text-muted"}>
          Hoje não sobra dinheiro livre no mês para juntar. Se a renda ou as contas mudaram, confira em Contas e simule de novo.
        </p>
      )}
    </Passo>
  );
}
