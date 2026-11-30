import { TelaPossoComprar } from "@/components/desafoga/telas/posso-comprar";
import { ComParametros } from "../../parametros";

/** Carrega no navegador depois de conferir a sessão; ver o layout da área. */
export const instant = false;

/**
 * Simulador de compra. `?pensada=<id>` reabre uma compra pensada no veredito;
 * `?item=&valor=&parcelas=` (valor em reais) chega da Luana já preenchido.
 */
export default function PossoComprar({ searchParams }: PageProps<"/app/posso-comprar">) {
  return <ComParametros params={searchParams} tela={(q) => <TelaPossoComprar consulta={q} />} />;
}
