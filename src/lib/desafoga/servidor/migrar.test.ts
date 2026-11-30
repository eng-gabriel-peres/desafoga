import { describe, expect, it } from "vitest";
import { ehFalhaTemporaria, esperaDaTentativa, TENTATIVAS, urlDasMigracoes } from "./migrar";

/** A saída real do deploy que falhou em produção em 30/11, encurtada. */
const FALHA_DO_LOCK = `
Prisma schema loaded from prisma/schema.prisma.
Datasource "db": PostgreSQL database "Luanadb", schema "desafoga" at "ep-exemplo-pooler.sa-east-1.aws.neon.tech"

20 migrations found in prisma/migrations

Error: P1002

The database server was reached but timed out.

Please try again.

Context: Timed out trying to acquire a postgres advisory lock (SELECT pg_advisory_lock(72707369)). Timeout: 10000ms.
`;

describe("ehFalhaTemporaria", () => {
  it("repete a falha que derrubou o deploy de produção", () => {
    expect(ehFalhaTemporaria(FALHA_DO_LOCK)).toBe(true);
  });

  it("repete quando o banco não respondeu a tempo", () => {
    expect(ehFalhaTemporaria("Error: P1001\n\nCan't reach database server at `ep-exemplo`")).toBe(true);
    expect(ehFalhaTemporaria("Error: P1008\n\nOperations timed out")).toBe(true);
    expect(ehFalhaTemporaria("Error: P1017\n\nServer has closed the connection.")).toBe(true);
    expect(ehFalhaTemporaria("connect ETIMEDOUT 10.0.0.1:5432")).toBe(true);
    expect(ehFalhaTemporaria("read ECONNRESET")).toBe(true);
  });

  it("não repete migração quebrada, por mais que fale em tempo", () => {
    // P3009 é migração já marcada como falha no banco: repetir só perde tempo
    // de build e termina no mesmo lugar.
    expect(ehFalhaTemporaria("Error: P3009\n\nmigrate found failed migrations\nTimed out")).toBe(false);
    expect(ehFalhaTemporaria("Error: P3005\n\nThe database schema is not empty")).toBe(false);
    expect(ehFalhaTemporaria("Error: P3018\n\nA migration failed to apply")).toBe(false);
  });

  it("não repete erro que não é de conexão", () => {
    expect(ehFalhaTemporaria('ERROR: syntax error at or near "CRAETE"')).toBe(false);
    expect(ehFalhaTemporaria("")).toBe(false);
  });
});

describe("esperaDaTentativa", () => {
  it("dobra a cada tentativa, começando em 3 segundos", () => {
    expect(esperaDaTentativa(1)).toBe(3000);
    expect(esperaDaTentativa(2)).toBe(6000);
    expect(esperaDaTentativa(3)).toBe(12000);
    expect(esperaDaTentativa(4)).toBe(24000);
  });

  it("as esperas cabem no tempo de um build", () => {
    let total = 0;
    for (let t = 1; t < TENTATIVAS; t++) total += esperaDaTentativa(t);
    expect(total).toBe(45000);
    expect(total).toBeLessThan(60000);
  });
});

describe("urlDasMigracoes", () => {
  it("prefere a conexão direta, quando existe", () => {
    const url = urlDasMigracoes({ DATABASE_URL: "postgresql://a/pooler", DIRECT_DATABASE_URL: "postgresql://a/direta" });
    expect(url).toBe("postgresql://a/direta");
  });

  it("sem a direta, usa a de sempre", () => {
    expect(urlDasMigracoes({ DATABASE_URL: "postgresql://a/pooler" })).toBe("postgresql://a/pooler");
    expect(urlDasMigracoes({ DATABASE_URL: "postgresql://a/pooler", DIRECT_DATABASE_URL: "" })).toBe("postgresql://a/pooler");
  });

  it("sem nenhuma das duas, devolve vazio em vez de 'undefined'", () => {
    expect(urlDasMigracoes({})).toBe("");
  });
});
