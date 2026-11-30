import { describe, expect, it } from "vitest";
import { desligadosDe, redirecionamentos, RECURSOS_DESLIGADOS_PADRAO } from "./recursos";

describe("recursos ligados e desligados", () => {
  it("sem a variável, valem os desligados da apresentação", () => {
    expect(desligadosDe(undefined)).toEqual(new Set(RECURSOS_DESLIGADOS_PADRAO));
    expect(RECURSOS_DESLIGADOS_PADRAO).toEqual(["conteudos", "eventos", "conquistas", "posso-comprar"]);
  });

  it("vazia liga tudo; com nomes, desliga só esses (ignora espaços e nomes desconhecidos)", () => {
    expect(desligadosDe("")).toEqual(new Set());
    expect(desligadosDe(" eventos , xyz")).toEqual(new Set(["eventos"]));
  });

  it("recurso desligado vira redirecionamento antes de renderizar a tela", () => {
    const r = redirecionamentos(new Set(["eventos"]));
    expect(r).toEqual(
      expect.arrayContaining([
        { source: "/app/eventos/:resto*", destination: "/app/hoje", permanent: false },
        { source: "/painel/eventos/:resto*", destination: "/painel", permanent: false },
        { source: "/convite/:resto*", destination: "/", permanent: false },
      ]),
    );
    expect(r.every((x) => !x.source.includes("conquistas") && !x.source.includes("conteudos"))).toBe(true);
    expect(redirecionamentos(new Set())).toEqual([]);
  });

  it("conquistas do paciente no painel voltam para o paciente", () => {
    expect(redirecionamentos(new Set(["conquistas"]))).toContainEqual({
      source: "/painel/:id/conquistas/:resto*",
      destination: "/painel/:id",
      permanent: false,
    });
  });

  it("o Posso comprar? desligado volta para a Hoje", () => {
    expect(redirecionamentos(new Set(["posso-comprar"]))).toEqual([{ source: "/app/posso-comprar/:resto*", destination: "/app/hoje", permanent: false }]);
  });
});
