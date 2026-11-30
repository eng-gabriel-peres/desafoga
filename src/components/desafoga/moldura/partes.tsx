"use client";

import { LayoutGrid, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useId, useRef, useState } from "react";
import { useFecharFora } from "@/hooks/use-fechar-fora";
import { Simbolo } from "../marca";
import { useAbrirRegistro } from "../registro";
import { rotaDeOutroPaciente, type ItemDoMenu } from "./navegacao";
import type { Persona } from "@/services";

/** Logo: círculo com uma onda, a ideia de respirar e aliviar o peso. */
/** Marca: símbolo e o nome em minúsculas, como no manual da marca. */
export function Marca({ comNome = true }: { comNome?: boolean }) {
  return (
    <span className="flex items-center gap-1.5 font-[family-name:var(--font-marca)] text-[1.45rem] leading-none font-extrabold tracking-[-0.01em] text-[var(--logo-linha)]">
      <Simbolo className="size-10 shrink-0" />
      {comNome ? <span>desafoga</span> : <span className="sr-only">Desafoga</span>}
    </span>
  );
}

/** Item da barra de baixo: ícone em cima, rótulo embaixo, sem quebrar nem invadir o vizinho. */
const ITEM_DA_BARRA =
  "group flex min-h-16 w-full min-w-0 flex-col items-center justify-end gap-0.5 rounded-[18px] pb-2.5 text-[0.78rem] whitespace-nowrap text-muted no-underline hover:text-ink max-[380px]:text-[0.68rem] max-[380px]:tracking-tight aria-[current=page]:font-bold aria-[current=page]:text-primary";

/**
 * Barra de menu flutuante do celular. O item em destaque (a
 * Luana) fica num círculo que sobe acima da barra. Os itens marcados com
 * `noMais` (o painel tem telas demais para caber) abrem pelo botão "Mais".
 */
export function MenuInferior({ itens, caminho }: { itens: ItemDoMenu[]; caminho: string }) {
  const abrirRegistro = useAbrirRegistro();
  const [maisAberto, setMaisAberto] = useState(false);
  const barra = useRef<HTMLElement>(null);
  const botaoMais = useRef<HTMLButtonElement>(null);
  const idDoMais = useId();

  const fecharMais = useCallback((devolverFoco: boolean) => {
    setMaisAberto(false);
    if (devolverFoco) botaoMais.current?.focus();
  }, []);
  useFecharFora(maisAberto, fecharMais, barra);

  const doCelular = itens.filter((i) => !i.soDesktop);
  const naBarra = doCelular.filter((i) => !i.noMais);
  const noMais = doCelular.filter((i) => i.noMais);
  /** A tela aberta está dentro do "Mais": o botão fica marcado no lugar dela. */
  const atualNoMais = noMais.some((i) => i.ativo(caminho));

  return (
    <>
      {maisAberto && <div aria-hidden="true" className="aparecer-ja fixed inset-0 z-20 bg-scrim desk:hidden" />}
      <nav
        ref={barra}
        aria-label="Menu"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-[540px] desk:hidden rounded-[22px] border border-line bg-surface shadow-[0_10px_30px_rgb(0_0_0/0.14)]"
      >
        {maisAberto && (
          <div
            id={idDoMais}
            className="surgir-de-baixo absolute inset-x-0 bottom-full mb-2.5 max-h-[calc(100dvh-11rem)] overflow-auto rounded-[22px] border border-line bg-surface p-2.5 shadow-[0_12px_32px_rgb(0_0_0/0.22)]"
          >
            <p className="px-2 pt-1 pb-2 text-[0.82rem] font-bold text-muted">Mais telas</p>
            <ul className="grid grid-cols-2 gap-2">
              {noMais.map(({ href, rotulo, Icone, ativo }) => (
                <li key={href} className="min-w-0">
                  <Link
                    href={href}
                    aria-current={ativo(caminho) ? "page" : undefined}
                    onClick={() => setMaisAberto(false)}
                    className="group/tela flex min-h-14 items-center gap-2.5 rounded-2xl bg-surface2 px-3 text-[0.92rem] font-bold text-ink no-underline hover:text-primary aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary"
                  >
                    <Icone aria-hidden="true" className="size-5 shrink-0 text-muted group-aria-[current=page]/tela:text-primary" />
                    <span className="min-w-0 truncate">{rotulo}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <ul className="grid auto-cols-fr grid-flow-col px-1">
          {naBarra.map(({ href, rotulo, Icone, ativo, destaque, abreRegistro }) => {
            const conteudo = (
              <>
                {destaque ? (
                  <span
                    aria-hidden="true"
                    className="-mt-7 grid size-14 place-items-center rounded-full bg-primary text-primary-ink ring-[5px] ring-bg transition-transform group-hover:scale-105 group-aria-[current=page]:ring-primary-soft"
                  >
                    <Icone className="size-6" />
                  </span>
                ) : (
                  <Icone aria-hidden="true" className="size-6" />
                )}
                {rotulo}
              </>
            );
            return (
              <li key={href} className="min-w-0">
                {abreRegistro ? (
                  <button type="button" onClick={() => abrirRegistro()} className={ITEM_DA_BARRA}>
                    {conteudo}
                  </button>
                ) : (
                  <Link
                    href={href}
                    // Com o "Mais" aberto ou numa tela de dentro dele, é o "Mais" que fica marcado.
                    aria-current={ativo(caminho) && !maisAberto ? "page" : undefined}
                    onClick={() => setMaisAberto(false)}
                    className={ITEM_DA_BARRA}
                  >
                    {conteudo}
                  </Link>
                )}
              </li>
            );
          })}
          {noMais.length > 0 && (
            <li className="min-w-0">
              <button
                ref={botaoMais}
                type="button"
                aria-expanded={maisAberto}
                aria-controls={idDoMais}
                onClick={() => setMaisAberto((a) => !a)}
                className={`${ITEM_DA_BARRA} aria-expanded:font-bold aria-expanded:text-primary ${atualNoMais ? "font-bold text-primary" : ""}`}
              >
                {maisAberto ? <X aria-hidden="true" className="size-6" /> : <LayoutGrid aria-hidden="true" className="size-6" />}
                Mais
              </button>
            </li>
          )}
        </ul>
      </nav>
    </>
  );
}

/** Troca de paciente mantendo a tela aberta. */
export function SeletorDePaciente({ pessoas, atual, caminho }: { pessoas: Persona[]; atual: string; caminho: string }) {
  const router = useRouter();
  const pessoa = pessoas.find((p) => p.id === atual);
  return (
    <label className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface py-1.5 pr-2.5 pl-1.5">
      {pessoa && (
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-full text-[0.8rem] font-bold text-white" style={{ background: pessoa.cor }}>
          {pessoa.apelido[0]}
        </span>
      )}
      <span className="sr-only">Paciente</span>
      <select
        value={atual}
        onChange={(e) => router.push(rotaDeOutroPaciente(caminho, e.target.value))}
        className="min-h-11 flex-1 cursor-pointer border-0 bg-transparent text-[0.95rem] font-bold"
      >
        {pessoas.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
            {p.idade ? `, ${p.idade} anos` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Rótulo que aparece ao lado do ícone, ao passar o mouse ou focar pelo teclado. */
export function Dica({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-y-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-[0.85rem] font-bold whitespace-nowrap text-surface opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {children}
    </span>
  );
}

/** Menu da barra lateral do desktop. Recolhida, mostra só os ícones, com o rótulo ao lado. */
export function MenuLateral({ itens, caminho, recolhida = false }: { itens: ItemDoMenu[]; caminho: string; recolhida?: boolean }) {
  const abrirRegistro = useAbrirRegistro();
  return (
    <nav aria-label="Menu">
      <ul className="grid gap-1">
        {itens.map(({ href, rotulo, Icone, ativo, abreRegistro }) => {
          const classe = `group relative flex min-h-[46px] items-center rounded-xl font-bold text-muted no-underline hover:bg-surface2 hover:text-ink aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary ${
            recolhida ? "w-[46px] justify-center" : "w-full gap-3 px-3"
          }`;
          const conteudo = (
            <>
              <Icone aria-hidden="true" className="size-5" />
              {recolhida ? <Dica>{rotulo}</Dica> : rotulo}
            </>
          );
          return (
            <li key={href}>
              {abreRegistro ? (
                <button type="button" onClick={() => abrirRegistro()} aria-label={recolhida ? rotulo : undefined} className={classe}>
                  {conteudo}
                </button>
              ) : (
                <Link href={href} aria-current={ativo(caminho) ? "page" : undefined} aria-label={recolhida ? rotulo : undefined} className={classe}>
                  {conteudo}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
