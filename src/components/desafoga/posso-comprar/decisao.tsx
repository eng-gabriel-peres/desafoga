"use client";

import { CalendarClock, PiggyBank, ShoppingBag, ThumbsUp, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { Caminho, CompraSimulada, DecisaoDaCompra } from "@/lib/finance";
import { Botao, BotaoLink } from "../ui/botao";
import { mesCurto, reaisRedondos } from "./compra";
import { Passo } from "./perguntas";

const OPCOES: { valor: DecisaoDaCompra; titulo: string; detalhe: string; Icone: LucideIcon }[] = [
  { valor: "comprar", titulo: "Comprar agora", detalhe: "Abro o registro já preenchido", Icone: ShoppingBag },
  { valor: "guardar", titulo: "Vou guardar primeiro", detalhe: "Vira uma meta, e você compra à vista", Icone: PiggyBank },
  { valor: "amanha", titulo: "Decidir amanhã", detalhe: "A Luana te pergunta de novo", Icone: CalendarClock },
  { valor: "desistir", titulo: "Vou desistir", detalhe: "Fica o dinheiro no bolso", Icone: ThumbsUp },
];

/** Passo 9: a decisão. Uma das opções pode vir marcada como sugestão. */
export function PassoDecisao({
  inicial,
  sugestao,
  confirmar,
  erro,
}: {
  inicial: DecisaoDaCompra | null;
  sugestao: DecisaoDaCompra | null;
  confirmar: (d: DecisaoDaCompra) => Promise<void>;
  erro: string;
}) {
  const [marcada, setMarcada] = useState<DecisaoDaCompra | null>(inicial);
  const [enviando, setEnviando] = useState(false);
  return (
    <Passo
      titulo="Então, o que você vai fazer?"
      apoio="Qualquer escolha vale. O importante é decidir sabendo os números."
      aoEnviar={async () => {
        if (!marcada || enviando) return;
        setEnviando(true);
        await confirmar(marcada);
        setEnviando(false);
      }}
      rodape={
        <>
          {erro && (
            <p role="alert" className="mb-2 font-bold text-bad">
              {erro}
            </p>
          )}
          <Botao type="submit" tamanho="grande" bloco disabled={!marcada || enviando}>
            {enviando ? "Salvando…" : "Confirmar"}
          </Botao>
        </>
      }
    >
      <div role="radiogroup" aria-label="O que você vai fazer" className="grid gap-2.5">
        {OPCOES.map(({ valor, titulo, detalhe, Icone }) => (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={marcada === valor}
            onClick={() => setMarcada(valor)}
            className="flex min-h-[4.2rem] items-center gap-3.5 rounded-[var(--radius-card)] border-2 border-line bg-surface px-4 text-left hover:border-primary aria-checked:border-primary aria-checked:bg-primary-soft"
          >
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-primary [&_svg]:size-6">
              <Icone />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-[1.1rem] leading-tight">{titulo}</b>
              <span className="text-[0.92rem] text-muted">{detalhe}</span>
            </span>
            {sugestao === valor && <span className="shrink-0 rounded-full bg-good-soft px-2.5 py-0.5 text-[0.8rem] font-bold text-good">Sugestão</span>}
          </button>
        ))}
      </div>
    </Passo>
  );
}

type Juntar = Extract<Caminho, { tipo: "juntar" | "juntar-rapido" }>;

/** Passo 10: o fim, conforme a decisão. */
export function PassoFim({
  decisao,
  compra,
  juntar,
  criarMeta,
  metaCriada,
  abrirRegistro,
  simularOutra,
}: {
  decisao: DecisaoDaCompra;
  compra: CompraSimulada;
  juntar: Juntar | null;
  criarMeta: (j: Juntar) => Promise<string | null>;
  metaCriada: boolean;
  abrirRegistro: () => void;
  simularOutra: () => void;
}) {
  const [erro, setErro] = useState("");
  const [criando, setCriando] = useState(false);
  // O plano fica como estava na decisão: criar a meta recarrega os dados e mudaria os números.
  const [plano] = useState(juntar);
  const voltar = (
    <BotaoLink href="/app/hoje" variante="secundario" tamanho="grande" bloco>
      Voltar para Hoje
    </BotaoLink>
  );

  if (decisao === "guardar") {
    return (
      <Passo
        titulo={metaCriada ? "Meta criada" : "Compra planejada"}
        rodape={
          <div className="grid gap-2">
            {metaCriada ? (
              <BotaoLink href="/app/metas" tamanho="grande" bloco>
                Ver a meta
              </BotaoLink>
            ) : (
              plano && (
                <Botao
                  tamanho="grande"
                  bloco
                  disabled={criando}
                  onClick={async () => {
                    setCriando(true);
                    const recusa = await criarMeta(plano);
                    setCriando(false);
                    setErro(recusa ?? "");
                  }}
                >
                  {criando ? "Criando…" : "Criar a meta"}
                </Botao>
              )
            )}
            <Botao variante="secundario" tamanho="grande" bloco onClick={simularOutra}>
              Simular outra compra
            </Botao>
          </div>
        }
      >
        {plano ? (
          <p className="text-[1.1rem]">
            {reaisRedondos(plano.porMes)} por mês por {plano.meses} {plano.meses === 1 ? "mês" : "meses"}: em <b>{mesCurto(plano.mesDaCompra)}</b> você compra {compra.item.toLowerCase()} à
            vista.
          </p>
        ) : (
          <p className="text-[1.1rem]">Hoje não sobra dinheiro livre para juntar. Quando sobrar, crie uma meta em Metas e a Luana te lembra de guardar.</p>
        )}
        {erro && (
          <p role="alert" className="mt-3 font-bold text-bad">
            {erro}
          </p>
        )}
      </Passo>
    );
  }
  if (decisao === "comprar") {
    return (
      <Passo
        titulo="Registre a compra"
        apoio="Quando comprar, confirme no registro: ele já vem preenchido."
        rodape={
          <div className="grid gap-2">
            <Botao tamanho="grande" bloco onClick={abrirRegistro}>
              Abrir o registro
            </Botao>
            {voltar}
          </div>
        }
      >
        <p className="text-[1.1rem]">
          {compra.item}: {compra.parcelas > 1 ? `${compra.parcelas}× ` : ""}
          {reaisRedondos(compra.valor)}
        </p>
      </Passo>
    );
  }
  return (
    <Passo titulo={decisao === "amanha" ? "Combinado" : "Boa escolha"} rodape={voltar}>
      <p className="text-[1.1rem]">
        {decisao === "amanha" ? (
          "Amanhã eu te pergunto se ainda quer."
        ) : (
          <>
            Você deixou de gastar <b>{reaisRedondos(compra.valor)}</b>. Boa.
          </>
        )}
      </p>
    </Passo>
  );
}
