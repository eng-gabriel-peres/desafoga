/**
 * Aplica as migrações no deploy, repetindo quando a falha é de conexão.
 *
 * Roda no lugar de `prisma migrate deploy` dentro do `vercel-build`. O porquê
 * de cada decisão está em src/lib/desafoga/servidor/migrar.ts.
 */
import { spawnSync } from "node:child_process";
import { setTimeout as esperar } from "node:timers/promises";
import { ehFalhaTemporaria, esperaDaTentativa, TENTATIVAS } from "../src/lib/desafoga/servidor/migrar";

function aplicar(): { ok: boolean; saida: string } {
  const r = spawnSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  const saida = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  process.stdout.write(saida);
  return { ok: r.status === 0, saida };
}

// Sem await no topo do arquivo: o tsx compila este script como CommonJS.
async function migrar(): Promise<number> {
  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    const { ok, saida } = aplicar();
    if (ok) return 0;

    const ultima = tentativa === TENTATIVAS;
    if (ultima || !ehFalhaTemporaria(saida)) {
      console.error(
        ultima
          ? `\nMigração falhou em ${TENTATIVAS} tentativas. O banco não respondeu.`
          : "\nMigração falhou por um motivo que não se resolve tentando de novo.",
      );
      return 1;
    }

    const espera = esperaDaTentativa(tentativa);
    console.error(`\nBanco não respondeu a tempo (tentativa ${tentativa} de ${TENTATIVAS}). Nova tentativa em ${espera / 1000}s.`);
    await esperar(espera);
  }
  return 1;
}

migrar().then((codigo) => process.exit(codigo));
