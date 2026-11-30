"use client";

import { ArrowLeft, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useAgora } from "@/hooks/use-agora";
import { useConsulta } from "@/hooks/use-consulta";
import { simularCompra, type CompraSimulada, type DadosDaSimulacao, type Renda, type Simulacao, type TipoDaCompra } from "@/lib/finance";
import {
  PASSO,
  reaisRedondos,
  compraCompleta,
  compraDaPensada,
  compraDaUrl,
  depoisDaNecessidade,
  itemDoTipo,
  passoAnterior,
  passosComPergunta,
} from "../posso-comprar/compra";
import { PassoAnalisando, PassoNecessidade, PassoParcelas, PassoRenda, PassoTipo, PassoValor } from "../posso-comprar/perguntas";
import { servicos } from "@/services";
import { useMinhaPessoaId } from "../sessao";
import { Carregando } from "../ui/blocos";

/** Para onde o × (e o ← do primeiro passo) leva. */
const SAIDA = "/app/hoje";
/** Passo enquanto a compra pensada do endereço (`?pensada=`) carrega. */
const ABRINDO = 0;

interface Estado {
  passo: number;
  compra: Partial<CompraSimulada>;
}

type Consulta = Record<string, string | string[] | undefined>;

/**
 * "Posso comprar?": uma pergunta por passo, em tela cheia no celular. Depois
 * das perguntas, o "Analisando" faz a conta (`simularCompra`) e o veredito
 * (passo 7) mostra o resultado guardado em `simulacao`.
 */
export function TelaPossoComprar({ consulta }: { consulta: Consulta }) {
  const pessoaId = useMinhaPessoaId();
  const router = useRouter();
  const agora = useAgora();
  const pensadaId = typeof consulta.pensada === "string" && consulta.pensada ? consulta.pensada : null;
  // O que veio da Luana (`?item=&valor=&parcelas=`); o nome dela vale mesmo trocando o tipo.
  const [daUrl] = useState(() => compraDaUrl(consulta));
  const [estado, setEstado] = useState<Estado>({ passo: pensadaId ? ABRINDO : PASSO.tipo, compra: daUrl });
  const [simulacao, setSimulacao] = useState<Simulacao | null>(null);
  /** Compra pensada já guardada (reaberta pelo endereço): o veredito não guarda de novo. */
  const [pensadaAberta, setPensadaAberta] = useState<string | null>(null);
  /** A renda foi perguntada aqui (o ← do fim volta para ela). */
  const [pediuRenda, setPediuRenda] = useState(false);
  /** A renda que a pessoa acabou de dizer, até os dados recarregarem com ela. */
  const [rendaSalva, setRendaSalva] = useState<Renda | null>(null);

  const buscados = useConsulta(`simulacao:${pessoaId}`, () => servicos.comprasPensadas.dados(pessoaId));
  const pensadas = useConsulta(pensadaId ? `pensadas:${pessoaId}` : "sem-pensadas", () =>
    pensadaId ? servicos.comprasPensadas.listar(pessoaId) : Promise.resolve([]),
  );
  const dados: DadosDaSimulacao | undefined = useMemo(
    () => (buscados && !buscados.renda && rendaSalva ? { ...buscados, renda: rendaSalva } : buscados),
    [buscados, rendaSalva],
  );
  const semRenda = !!dados && !dados.renda;

  const { passo, compra } = estado;
  const ir = (p: number) => setEstado((e) => ({ ...e, passo: p }));
  const mudar = (m: Partial<CompraSimulada>, p = passo) => setEstado((e) => ({ passo: p, compra: { ...e.compra, ...m } }));

  // Reabrindo uma compra pensada: vai direto ao veredito (ou pede a renda antes, se faltar).
  if (passo === ABRINDO && pensadas && dados && agora) {
    const p = pensadas.find((x) => x.id === pensadaId);
    if (!p) {
      setEstado({ passo: PASSO.tipo, compra: daUrl });
    } else {
      const guardada = compraDaPensada(p);
      setPensadaAberta(p.id);
      if (dados.renda) {
        setSimulacao(simularCompra(guardada, dados, agora));
        setEstado({ passo: PASSO.veredito, compra: guardada });
      } else {
        setPediuRenda(true);
        setEstado({ passo: PASSO.renda, compra: guardada });
      }
    }
  }

  const terminarAnalise = useCallback(() => {
    if (!dados || !agora) return;
    if (!compraCompleta(compra)) return setEstado((e) => ({ ...e, passo: PASSO.tipo }));
    if (!dados.renda) {
      setPediuRenda(true);
      return setEstado((e) => ({ ...e, passo: PASSO.renda }));
    }
    setSimulacao(simularCompra(compra, dados, agora));
    setEstado((e) => ({ ...e, passo: PASSO.veredito }));
  }, [dados, agora, compra]);

  function voltar() {
    if (passo <= PASSO.tipo) return router.push(SAIDA);
    if (passo >= PASSO.analisando) setSimulacao(null);
    ir(passoAnterior(passo, pediuRenda));
  }

  function escolherTipo(tipo: TipoDaCompra) {
    const item = itemDoTipo(tipo, compra.item, daUrl.item);
    // "Outra coisa" espera o nome; os outros já seguem.
    mudar({ tipo, item }, tipo === "outra" ? PASSO.tipo : PASSO.valor);
  }

  async function salvarRenda(r: Renda) {
    await servicos.contas.salvarRenda(pessoaId, r);
    setRendaSalva(r);
    setPediuRenda(true);
    ir(PASSO.analisando);
  }

  const perguntas = passosComPergunta(pediuRenda || semRenda);
  const atual = passo >= PASSO.analisando ? perguntas.length : Math.max(0, perguntas.indexOf(passo));

  return (
    <div className="flex h-dvh flex-col bg-bg desk:mx-auto desk:h-auto desk:max-w-[560px]">
      <h1 className="sr-only desk:hidden">Posso comprar?</h1>
      <div className="flex items-center gap-2 px-1.5 pt-[calc(0.375rem+env(safe-area-inset-top))] desk:px-0 desk:pt-0">
        <button
          type="button"
          onClick={voltar}
          aria-label={passo <= PASSO.tipo ? "Sair do simulador" : "Voltar para a pergunta anterior"}
          className="grid size-12 shrink-0 place-items-center rounded-full text-ink hover:bg-surface2 desk:-ml-3"
        >
          <ArrowLeft aria-hidden="true" className="size-6" />
        </button>
        <div
          role="progressbar"
          aria-label="Perguntas respondidas"
          aria-valuemin={0}
          aria-valuemax={perguntas.length}
          aria-valuenow={atual}
          className="flex flex-1 items-center justify-center gap-1.5"
        >
          {perguntas.map((p, i) => (
            <span
              key={p}
              className={`h-2 rounded-full transition-all duration-300 ${i === atual ? "w-6 bg-primary" : i < atual ? "w-2 bg-primary" : "w-2 bg-line"}`}
            />
          ))}
        </div>
        <Link
          href={SAIDA}
          aria-label="Fechar o simulador"
          className="grid size-12 shrink-0 place-items-center rounded-full text-ink no-underline hover:bg-surface2 desk:-mr-3"
        >
          <X aria-hidden="true" className="size-6" />
        </Link>
      </div>

      {passo === ABRINDO && (
        <div className="px-4 pt-4 desk:px-0">
          <Carregando rotulo="Abrindo a compra" />
        </div>
      )}
      {passo === PASSO.tipo && (
        <PassoTipo compra={compra} escolher={escolherTipo} mudarNome={(item) => mudar({ item })} continuar={() => ir(PASSO.valor)} />
      )}
      {passo === PASSO.valor && <PassoValor inicial={compra.valor} item={compra.item ?? ""} continuar={(valor) => mudar({ valor }, PASSO.parcelas)} />}
      {passo === PASSO.parcelas && compra.valor !== undefined && (
        <PassoParcelas compra={{ ...compra, valor: compra.valor }} continuar={(m) => mudar(m, PASSO.necessidade)} />
      )}
      {passo === PASSO.necessidade && (
        <PassoNecessidade atual={compra.necessidade} escolher={(necessidade) => mudar({ necessidade }, depoisDaNecessidade(!semRenda))} />
      )}
      {passo === PASSO.renda && <PassoRenda inicial={rendaSalva ?? dados?.renda ?? null} salvar={salvarRenda} />}
      {passo === PASSO.analisando && <PassoAnalisando pronto={!!dados && !!agora} terminar={terminarAnalise} />}
      {passo === PASSO.veredito && simulacao && <VereditoProvisorio simulacao={simulacao} guardada={!!pensadaAberta} />}
    </div>
  );
}

const TITULO_DO_VEREDITO: Record<Simulacao["veredito"], string> = {
  cabe: "Cabe no seu mês",
  "atrasa-metas": "Cabe, mas atrasa suas metas",
  "nao-compraria": "Eu não compraria agora",
  esperaria: "Eu esperaria",
};

/** Lugar do veredito (passo 7): a tela completa, com caminhos e decisão, vem na próxima etapa. */
function VereditoProvisorio({ simulacao, guardada }: { simulacao: Simulacao; guardada: boolean }) {
  return (
    <section aria-labelledby="veredito" className="entrar px-4 pt-2 desk:px-0 desk:pt-4" data-guardada={guardada || undefined}>
      <h2 id="veredito" className="text-[1.6rem] leading-tight font-bold">
        {TITULO_DO_VEREDITO[simulacao.veredito]}
      </h2>
      <p className="mt-2 text-muted">
        Parcela de {reaisRedondos(simulacao.parcela)}
        {simulacao.sobraComParcela !== null && <>; no pior mês sobram {reaisRedondos(simulacao.sobraComParcela)}</>}.
      </p>
    </section>
  );
}
