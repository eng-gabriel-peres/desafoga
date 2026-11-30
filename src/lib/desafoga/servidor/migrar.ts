/**
 * Decisões da migração do deploy, separadas do script para poderem ser testadas.
 *
 * O `prisma migrate deploy` pega um advisory lock no Postgres antes de olhar as
 * migrações, e desiste depois de 10 segundos. Num banco da Neon isso falha por
 * dois motivos que não são erro de migração nenhum: o compute estava dormindo e
 * demora a acordar, ou uma conexão anterior ficou pendurada no pooler segurando
 * o lock. Nos dois casos a resposta certa é tentar de novo, não quebrar o build.
 *
 * Erro de migração de verdade (SQL inválido, migração que já falhou e ficou
 * marcada no banco) não se resolve repetindo: esse quebra na primeira.
 */

/** Tentativas no total, contando a primeira. */
export const TENTATIVAS = 5;

/**
 * Falhas que valem uma nova tentativa: o banco não respondeu a tempo ou o
 * advisory lock estava ocupado. A comparação é no texto porque é o que a CLI
 * do Prisma devolve; os códigos P100x vêm junto na mesma saída.
 */
const TEMPORARIAS = [
  /\bP1001\b/, // não conseguiu alcançar o banco
  /\bP1002\b/, // alcançou, mas estourou o tempo
  /\bP1008\b/, // tempo da operação esgotado
  /\bP1017\b/, // o servidor fechou a conexão
  /advisory lock/i,
  /timed out/i,
  /ETIMEDOUT/,
  /ECONNRESET/,
  /Can't reach database server/i,
];

/**
 * Falhas que NÃO adianta repetir, mesmo que o texto também cite tempo: a
 * migração está marcada como falha no banco (P3009) ou o esquema não é do
 * Prisma (P3005). Essas precisam de gente olhando.
 */
const DEFINITIVAS = [/\bP3005\b/, /\bP3006\b/, /\bP3009\b/, /\bP3018\b/];

/** Vale a pena tentar de novo depois desta saída? */
export function ehFalhaTemporaria(saida: string): boolean {
  if (DEFINITIVAS.some((r) => r.test(saida))) return false;
  return TEMPORARIAS.some((r) => r.test(saida));
}

/**
 * Espera antes da próxima tentativa, em milissegundos: 3s, 6s, 12s, 24s. Dá
 * tempo de o compute da Neon acordar e de um lock pendurado cair sozinho, sem
 * estourar o limite de tempo do build.
 */
export function esperaDaTentativa(tentativa: number): number {
  return 3000 * 2 ** Math.max(0, tentativa - 1);
}

/**
 * A URL que as MIGRAÇÕES usam. Quando existe DIRECT_DATABASE_URL, é ela: as
 * migrações querem uma conexão direta, sem o pooler, que é onde o advisory lock
 * fica preso. O aplicativo em si continua no DATABASE_URL (com pooler), que é o
 * certo para muitas conexões curtas.
 */
export function urlDasMigracoes(ambiente: Record<string, string | undefined>): string {
  return ambiente.DIRECT_DATABASE_URL || ambiente.DATABASE_URL || "";
}
