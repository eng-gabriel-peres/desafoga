"use client";

import { ArrowLeft, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import { useAgora } from "@/hooks/use-agora";
import { useConsulta } from "@/hooks/use-consulta";
import {
  caminhosParaCaber,
  simularCompra,
  type Caminho,
  type CompraSimulada,
  type DadosDaSimulacao,
  type DecisaoDaCompra,
  type Renda,
  type Simulacao,
  type TipoDaCompra,
} from "@/lib/finance";
import {
  PASSO,
  categoriaDoTipo,
  compraCompleta,
  compraDaPensada,
  compraDaUrl,
  depoisDaNecessidade,
  itemDoTipo,
  metaDoCaminho,
  passoAnterior,
  passoAoReabrir,
  passosComPergunta,
  sugestaoDaDecisao,
} from "../posso-comprar/compra";
import { PassoCaminhos } from "../posso-comprar/caminhos";
import { PassoDecisao, PassoFim } from "../posso-comprar/decisao";
import { PassoVeredito } from "../posso-comprar/veredito";
import { useAbrirRegistro } from "../registro";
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
  /** A compra pensada guardada ao chegar no veredito (ou a reaberta); a decisão é gravada nela. */
  const pensada = useRef<Promise<string | null> | null>(null);
  const [caminho, setCaminho] = useState<Caminho["tipo"] | null>(null);
  /** "Comprar agora" do veredito pula os caminhos: o ← da decisão volta ao veredito. */
  const [decisaoDireta, setDecisaoDireta] = useState(false);
  const [decisaoInicial, setDecisaoInicial] = useState<DecisaoDaCompra | null>(null);
  const [decisao, setDecisao] = useState<DecisaoDaCompra | null>(null);
  const [metaCriada, setMetaCriada] = useState(false);
  const [erroDaDecisao, setErroDaDecisao] = useState("");
  const abrirRegistro = useAbrirRegistro();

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
      const destino = passoAoReabrir(p, !!dados.renda);
      // Valor fora da faixa (guardado antes dos limites): pergunta o valor de novo e guarda uma compra nova.
      if (destino !== PASSO.valor) setPensadaAberta(p.id);
      if (destino === PASSO.veredito) setSimulacao(simularCompra(guardada, dados, agora));
      if (destino === PASSO.renda) setPediuRenda(true);
      setEstado({ passo: destino, compra: guardada });
    }
  }

  const terminarAnalise = useCallback(() => {
    if (!dados || !agora) return;
    if (!compraCompleta(compra)) return setEstado((e) => ({ ...e, passo: PASSO.tipo }));
    if (!dados.renda) {
      setPediuRenda(true);
      return setEstado((e) => ({ ...e, passo: PASSO.renda }));
    }
    const s = simularCompra(compra, dados, agora);
    setSimulacao(s);
    // Guarda a compra pensada uma vez por análise (a reaberta já existe); a decisão do passo 9 grava nela.
    if (!pensada.current && !pensadaAberta) {
      const { item, tipo, valor, parcelas, taxaMensal, necessidade } = compra;
      pensada.current = servicos.comprasPensadas
        .pensar(pessoaId, { item, tipo, valor, parcelas, taxaMensal, necessidade, veredito: s.veredito })
        .then((p) => p.id)
        .catch(() => null);
    }
    setEstado((e) => ({ ...e, passo: PASSO.veredito }));
  }, [dados, agora, compra, pessoaId, pensadaAberta]);

  const caminhos = useMemo(
    () => (simulacao && dados && agora && compraCompleta(compra) ? caminhosParaCaber(compra, simulacao, dados, agora) : []),
    [simulacao, dados, agora, compra],
  );
  const escolhido = caminhos.find((c) => c.tipo === caminho);
  const juntar =
    escolhido && escolhido.tipo !== "gastar-menos" ? escolhido : (caminhos.find((c): c is Extract<Caminho, { tipo: "juntar" }> => c.tipo === "juntar") ?? null);

  async function idDaPensada(): Promise<string | null> {
    if (pensadaAberta) return pensadaAberta;
    if (!pensada.current && compraCompleta(compra) && simulacao) {
      const { item, tipo, valor, parcelas, taxaMensal, necessidade } = compra;
      pensada.current = servicos.comprasPensadas
        .pensar(pessoaId, { item, tipo, valor, parcelas, taxaMensal, necessidade, veredito: simulacao.veredito })
        .then((p) => p.id)
        .catch(() => null);
    }
    const id = await pensada.current;
    if (!id) pensada.current = null;
    return id ?? null;
  }

  function abrirRegistroDaPensada(id: string) {
    if (!compraCompleta(compra)) return;
    abrirRegistro({ tipo: "pensada", pensadaId: id, item: compra.item, valor: compra.valor, categoria: categoriaDoTipo(compra.tipo), parcelas: compra.parcelas > 1 ? compra.parcelas : null });
  }

  async function confirmarDecisao(d: DecisaoDaCompra) {
    setErroDaDecisao("");
    const id = await idDaPensada();
    if (!id) return setErroDaDecisao("Não consegui guardar essa compra agora. Tente de novo.");
    try {
      await servicos.comprasPensadas.decidir(pessoaId, id, { decisao: d });
    } catch (e) {
      return setErroDaDecisao(e instanceof Error ? e.message : "Não consegui guardar a decisão. Tente de novo.");
    }
    setDecisao(d);
    ir(PASSO.fim);
    if (d === "comprar") abrirRegistroDaPensada(id);
  }

  /** Cria a meta do caminho de juntar; devolve a recusa da rota (ex.: não cabe no mês), ou null. */
  async function criarMeta(plano: Extract<Caminho, { tipo: "juntar" | "juntar-rapido" }>): Promise<string | null> {
    if (!compraCompleta(compra)) return "Não há um caminho de juntar para esta compra.";
    try {
      const meta = await servicos.metas.salvar(pessoaId, metaDoCaminho(compra, plano));
      const id = await idDaPensada();
      if (id) await servicos.comprasPensadas.decidir(pessoaId, id, { decisao: "guardar", metaId: meta.id }).catch(() => undefined);
      setMetaCriada(true);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Não consegui criar a meta agora.";
    }
  }

  function simularOutra() {
    pensada.current = null;
    setSimulacao(null);
    setPensadaAberta(null);
    setCaminho(null);
    setDecisao(null);
    setDecisaoInicial(null);
    setDecisaoDireta(false);
    setMetaCriada(false);
    setErroDaDecisao("");
    setEstado({ passo: PASSO.tipo, compra: {} });
    if (pensadaId) router.replace("/app/posso-comprar");
  }

  function voltar() {
    if (passo <= PASSO.tipo) return router.push(SAIDA);
    if (passo > PASSO.veredito) return ir(passoAnterior(passo, pediuRenda, decisaoDireta));
    // Voltar do veredito pode mudar a compra: a próxima análise guarda uma compra pensada nova
    // (também quando ela foi reaberta pelo link, para a decisão não cair nos valores antigos).
    if (passo >= PASSO.analisando) {
      setSimulacao(null);
      setPensadaAberta(null);
      pensada.current = null;
    }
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
      {passo === PASSO.veredito && simulacao && compraCompleta(compra) && (
        <PassoVeredito
          compra={compra}
          simulacao={simulacao}
          verCaminhos={() => {
            // Quando cabe, não há o que fazer caber: segue direto para a decisão.
            const cabe = simulacao.veredito === "cabe";
            setDecisaoDireta(cabe);
            ir(cabe ? PASSO.decisao : PASSO.caminhos);
          }}
          comprarAgora={() => {
            setDecisaoInicial("comprar");
            setDecisaoDireta(true);
            ir(PASSO.decisao);
          }}
          metaPrimeiro={() => {
            setCaminho(caminhos.some((c) => c.tipo === "juntar") ? "juntar" : null);
            setDecisaoInicial("guardar");
            setDecisaoDireta(false);
            ir(PASSO.caminhos);
          }}
        />
      )}
      {passo === PASSO.caminhos && (
        <PassoCaminhos
          caminhos={caminhos}
          escolhido={caminho}
          escolher={(t) => {
            setCaminho(t);
            if (t !== "gastar-menos") setDecisaoInicial("guardar");
          }}
          continuar={() => ir(PASSO.decisao)}
        />
      )}
      {passo === PASSO.decisao && simulacao && (
        <PassoDecisao
          key={decisaoInicial ?? "nenhuma"}
          inicial={decisao ?? decisaoInicial}
          sugestao={sugestaoDaDecisao(compra.necessidade ?? null, simulacao.veredito)}
          confirmar={confirmarDecisao}
          erro={erroDaDecisao}
        />
      )}
      {passo === PASSO.fim && decisao && compraCompleta(compra) && (
        <PassoFim
          decisao={decisao}
          compra={compra}
          juntar={juntar}
          criarMeta={criarMeta}
          metaCriada={metaCriada}
          abrirRegistro={async () => {
            const id = await idDaPensada();
            if (id) abrirRegistroDaPensada(id);
          }}
          simularOutra={simularOutra}
        />
      )}
    </div>
  );
}
