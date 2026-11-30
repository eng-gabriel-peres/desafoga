/**
 * Recursos que dá para esconder sem apagar o código (para a apresentação do
 * hackathon). Desligado, o recurso some do menu e da Hoje, a tela volta para
 * o início, a API recusa as ações dele e os avisos automáticos dele param.
 * Os dados no banco ficam como estão.
 *
 * NEXT_PUBLIC_RECURSOS_DESLIGADOS (lida no servidor e no navegador):
 * - sem a variável: valem os desligados da apresentação (abaixo);
 * - vazia: tudo ligado;
 * - "eventos,conteudos": desliga só esses.
 */
export const RECURSOS = ["conteudos", "eventos", "conquistas", "posso-comprar"] as const;
export type Recurso = (typeof RECURSOS)[number];

/** Escondidos na apresentação do hackathon. */
export const RECURSOS_DESLIGADOS_PADRAO: Recurso[] = ["conteudos", "eventos", "conquistas", "posso-comprar"];

export function desligadosDe(variavel: string | undefined): Set<Recurso> {
  if (variavel === undefined) return new Set(RECURSOS_DESLIGADOS_PADRAO);
  const nomes = variavel.split(",").map((s) => s.trim());
  return new Set(RECURSOS.filter((r) => nomes.includes(r)));
}

// Escrito por extenso para o Next embutir o valor no código do navegador; lido a cada
// chamada para os testes poderem ligar e desligar.
export const recursoLigado = (r: Recurso): boolean => !desligadosDe(process.env.NEXT_PUBLIC_RECURSOS_DESLIGADOS).has(r);

/** Para onde vai quem abre a tela de um recurso desligado. `:resto*` cobre a tela e as de dentro. */
const TELAS_DO_RECURSO: Record<Recurso, { source: string; destination: string }[]> = {
  conteudos: [
    { source: "/app/conteudos/:resto*", destination: "/app/hoje" },
    { source: "/painel/conteudos/:resto*", destination: "/painel" },
  ],
  eventos: [
    { source: "/app/eventos/:resto*", destination: "/app/hoje" },
    { source: "/painel/eventos/:resto*", destination: "/painel" },
    { source: "/convite/:resto*", destination: "/" },
  ],
  conquistas: [
    { source: "/app/conquistas/:resto*", destination: "/app/hoje" },
    { source: "/painel/:id/conquistas/:resto*", destination: "/painel/:id" },
  ],
  "posso-comprar": [{ source: "/app/posso-comprar/:resto*", destination: "/app/hoje" }],
};

/**
 * Redirecionamentos do next.config: o recurso desligado volta antes de a tela
 * renderizar (um redirect() no meio da pré-renderização gera erro no console
 * do desenvolvimento).
 */
export function redirecionamentos(desligados: Set<Recurso>): { source: string; destination: string; permanent: false }[] {
  return RECURSOS.filter((r) => desligados.has(r)).flatMap((r) => TELAS_DO_RECURSO[r].map((t) => ({ ...t, permanent: false as const })));
}
