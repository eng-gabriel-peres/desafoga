"use client";

import { CircleHelp } from "lucide-react";
import { useConsulta } from "@/hooks/use-consulta";
import { chaveDoDia } from "@/lib/finance";
import { recursoLigado } from "@/lib/recursos";
import { servicos } from "@/services";
import { Painel, Sub } from "../ui/blocos";
import { BotaoLink } from "../ui/botao";
import { pensadaParaRever, reaisRedondos } from "./compra";

/**
 * Entrada do "Posso comprar?" na Hoje. Se uma compra ficou para "decidir
 * amanhã" e o dia chegou, o cartão pergunta se ainda quer.
 */
export function CartaoPossoComprar({ pessoaId, agora }: { pessoaId: string; agora: Date }) {
  const ligado = recursoLigado("posso-comprar");
  const pensadas = useConsulta(ligado ? `pensadas:${pessoaId}` : "sem-pensadas", () => (ligado ? servicos.comprasPensadas.listar(pessoaId) : Promise.resolve([])));
  if (!ligado) return null;
  const rever = pensadas ? pensadaParaRever(pensadas, chaveDoDia(agora)) : null;
  if (rever) {
    return (
      <Painel titulo={`Ainda quer ${rever.item.toLowerCase()}?`}>
        <Sub className="mb-3.5">
          Ontem você pensou em comprar por {reaisRedondos(rever.valor)}. A gente vê de novo com os números de hoje.
        </Sub>
        <BotaoLink href={`/app/posso-comprar?pensada=${rever.id}`} bloco>
          Rever
        </BotaoLink>
      </Painel>
    );
  }
  return (
    <Painel titulo="Pensando em comprar algo?">
      <div className="mb-3.5 flex items-start gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary [&_svg]:size-5">
          <CircleHelp />
        </span>
        <Sub>Antes de comprar, veja o que a compra faz com o seu mês e com as suas metas.</Sub>
      </div>
      <BotaoLink href="/app/posso-comprar" variante="secundario" bloco>
        Ver se cabe
      </BotaoLink>
    </Painel>
  );
}
