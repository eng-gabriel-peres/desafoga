# Posso comprar? Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Simulador "Posso comprar?": a pessoa conta a compra, o Desafoga calcula o impacto no mês e nas metas (regra da sobra real), sugere caminhos para caber e registra a decisão; abre pelo Registrar, pela Hoje e pela Luana, e a Luana lembra no dia seguinte.

**Architecture:** Um módulo puro (`lib/finance/posso-comprar.ts`) faz todas as contas; a tela, a Luana e o agendador só o chamam. A compra pensada vira uma tabela própria com repositório, rota e serviço no padrão do projeto (`acao(z.tuple(...))` em `rotas.ts`, `chamar(...)` em `services/api`). A tela é uma rota nova em tela cheia no celular, como o chat.

**Tech Stack:** Next.js (versão modificada do projeto: ler `node_modules/next/dist/docs/` antes de criar rota), React client components, Tailwind v4, Prisma 7 + Postgres, zod, vitest (integração com `TEST_DATABASE_URL`, rodar com `--no-file-parallelism`).

**Spec:** `docs/superpowers/specs/2026-11-27-posso-comprar-design.md`

## Global Constraints

- Branch: `feat/ia-claude-local`.
- Valores em centavos; taxas como fração ao mês (0.03 = 3% a.m.).
- Folga mínima: 10% da renda. Dívida cara: `taxaMensal > 0.02` e `saldo > 0`. "Não sei" os juros: 3% ao mês, dito na tela.
- Gasto do dia a dia (`G`): média mensal das compras **à vista** registradas nos últimos 90 dias.
- Categorias que dá para cortar: Comida pronta, Lazer, Roupa, Presente, Outro; no máximo 30% da média de cada uma. Nunca Mercado nem Farmácia.
- Meses avaliados: a partir do mês que vem, pelas `n` parcelas (à vista: só o mês que vem).
- Compra decidida sem `compraId` conta como compromisso por 30 dias depois da decisão.
- Celular primeiro: tela cheia como o chat (sem topo e sem menu do app, com ←), cabe em 360px, sem rolagem lateral, botões grandes.
- Tom da Luana: ajuda a escolher, nunca dá bronca; "Comprar agora" sempre visível.
- Lacunas (sem renda, menos de 30 dias de compras) aparecem em "Como cheguei nisso".

## Review Focus

1. Pessoa sem renda cadastrada abre o simulador: o fluxo pede a renda antes do veredito e não mostra "Cabe" com renda nula. (Task 1 e Task 6)
2. Mensagem "quero comprar celular 7500" com a IA ligada: não pode virar compra registrada; tem que cair na intenção nova. (Task 7)
3. "Guardar primeiro" cria a meta, mas `metas.salvar` recusa por `conferirNoMes` (orçamentos maiores que o gasto real): o valor por mês do caminho tem que respeitar o mesmo limite, e a tela mostra o erro se ainda assim recusar. (Task 2 e Task 6)
4. Compra parcelada registrada à mão (`valor` = total, `parcelas` 12): não pode entrar inteira em `G`; entra pela parcela nos meses que faltam. (Task 1)
5. Valor zero, negativo ou absurdo (R$ 10 milhões, 0 parcelas): a tela não deixa avançar e a rota recusa. (Task 4 e Task 6)

---

## File Structure

- Create `src/lib/finance/posso-comprar.ts` — tipos e cálculo puro (parcela, veredito, metas afetadas, caminhos, dados da simulação).
- Create `src/lib/finance/posso-comprar.test.ts`.
- Modify `src/lib/finance/index.ts` — `export * from "./posso-comprar"`.
- Modify `prisma/schema.prisma` + Create `prisma/migrations/20261128120000_compras_pensadas/migration.sql`.
- Modify `src/lib/finance/tipos.ts` — tipo `CompraPensada`.
- Modify `src/lib/desafoga/servidor/repositorio.ts` — CRUD de compras pensadas e `dadosDaSimulacao`.
- Create `src/lib/desafoga/servidor/compras-pensadas.integracao.test.ts`.
- Modify `src/lib/desafoga/servidor/rotas.ts`, `src/services/contratos.ts`, `src/services/api/index.ts`.
- Create `src/app/(desafoga)/app/posso-comprar/page.tsx`, `src/components/desafoga/telas/posso-comprar.tsx`, `src/components/desafoga/posso-comprar/*.tsx` (um arquivo por passo grande: perguntas, veredito, caminhos, decisão).
- Modify `src/components/desafoga/moldura/moldura.tsx`, `moldura/navegacao.ts`, `chat/chat.tsx` (só se precisar reaproveitar o cabeçalho com ←).
- Modify `src/components/desafoga/telas/registrar.tsx`, `registro.tsx`, `telas/hoje.tsx`.
- Modify `src/lib/assistente/entender.ts`, `conversa.ts`, `textos.ts`, `src/lib/desafoga/conversar.ts`, `servidor/acoes.ts`, `src/services/tipos.ts` (`RespostaRapida.href`), `chat/chat.tsx`, `chat/comandos.tsx`.
- Modify `src/lib/desafoga/agendador.ts`, `servidor/agendador.ts`, `src/app/api/agendador/route.ts`.

---

### Task 1: Cálculo do veredito

**Files:**
- Create: `src/lib/finance/posso-comprar.ts`
- Test: `src/lib/finance/posso-comprar.test.ts`
- Modify: `src/lib/finance/index.ts`

**Interfaces:**
- Consumes: `proximosMeses`, `MesComprometido`, `CartaoNoMes` (`proximos-meses.ts`); `metaNoMes`, `dinheiroDoMes` (`mes.ts`); `situacaoDaMeta`, `previsaoDeTermino` (`metas.ts`); `ContaFixa`, `Divida`, `Meta`, `Compra`, `Orcamento`, `Renda`, `Estrategia` (`tipos.ts`); `CompraParcelada` (`@/lib/banco/tipos`).
- Produces:
  ```ts
  export type NecessidadeDaCompra = "preciso" | "quero" | "impulso"; // tipos.ts já tem `Necessidade` (sim/nao/talvez) para compras feitas
  export interface CompraSimulada { item: string; tipo: TipoDaCompra; valor: number; parcelas: number; taxaMensal: number; jurosInformados: "nao" | "sim" | "nao-sei"; necessidade: NecessidadeDaCompra | null }
  export type TipoDaCompra = "celular" | "eletronico" | "roupa" | "beleza" | "casa" | "viagem" | "educacao" | "outra";
  export interface DadosDaSimulacao { renda: Renda | null; contas: ContaFixa[]; dividas: Divida[]; plano: { valorMensal: number; estrategia: Estrategia }; parceladas: CompraParcelada[]; cartoes: CartaoNoMes[]; metas: Meta[]; compras: Compra[]; orcamentos: Orcamento[]; decididas: CompraPensada[] }
  export const TAXA_QUANDO_NAO_SABE = 0.03; export const FOLGA = 0.1; export const DIVIDA_CARA = 0.02;
  export function parcelaDaCompra(valor: number, parcelas: number, taxaMensal: number): { parcela: number; total: number; juros: number };
  export function taxaPelaParcela(valor: number, parcelas: number, parcela: number): number; // "Sim, tem juros": acha i pela parcela (bisseção)
  export function gastoDoDiaADia(compras: Compra[], agora: Date): { porMes: number; dias: number; porCategoria: Partial<Record<Categoria, number>> };
  export type Veredito = "cabe" | "atrasa-metas" | "nao-compraria" | "esperaria";
  export interface MetaAfetada { metaId: string; nome: string; antes: string | null; depois: string | null; mesesAMais: number }
  export interface Simulacao { veredito: Veredito; parcela: number; total: number; juros: number; sobraComParcela: number | null; piorMes: string; metasAfetadas: MetaAfetada[]; dividaCara: Divida | null; lacunas: ("sem-renda" | "pouco-historico")[]; conta: { renda: number | null; compromissos: number; diaADia: number; metas: number; folga: number } }
  export function simularCompra(compra: CompraSimulada, d: DadosDaSimulacao, agora: Date): Simulacao;
  ```

- [ ] **Step 1: Write the failing tests** em `posso-comprar.test.ts`, com uma pessoa-base: renda R$ 3.000, conta fixa R$ 1.000, sem dívidas, uma meta "Viagem" de R$ 300/mês faltando R$ 3.600, compras à vista de R$ 600/mês nos últimos 90 dias.

```ts
test("parcelaDaCompra sem juros divide; com 3% usa Price", () => {
  expect(parcelaDaCompra(120000, 12, 0)).toEqual({ parcela: 10000, total: 120000, juros: 0 });
  const r = parcelaDaCompra(775000, 12, 0.03);
  expect(r.parcela).toBe(77859); expect(r.juros).toBe(r.total - 775000);
});
test("taxaPelaParcela devolve a taxa que gera a parcela informada", () => {
  expect(taxaPelaParcela(775000, 12, 77859)).toBeCloseTo(0.03, 3);
});
test("cabe: sobra depois da parcela cobre folga e metas", () => {
  // livre = 3000 - 1000 - 600 - 300(meta) - 300(folga) = 800; parcela 500
  expect(simularCompra(compra({ valor: 300000, parcelas: 6 }), base, agora).veredito).toBe("cabe");
});
test("atrasa metas: cabe na folga mas come o dinheiro da meta", () => {
  const s = simularCompra(compra({ valor: 600000, parcelas: 6 }), base, agora); // parcela 1000
  expect(s.veredito).toBe("atrasa-metas");
  expect(s.metasAfetadas[0]).toMatchObject({ nome: "Viagem", mesesAMais: expect.any(Number) });
  expect(s.metasAfetadas[0].mesesAMais).toBeGreaterThan(0);
});
test("não compraria: sobra abaixo da folga", () => {
  expect(simularCompra(compra({ valor: 1200000, parcelas: 6 }), base, agora).veredito).toBe("nao-compraria");
});
test("dívida cara + parcelado com juros nunca é 'cabe'", () => {
  const comDivida = { ...base, dividas: [divida({ taxaMensal: 0.14, saldo: 100000 })] };
  expect(simularCompra(compra({ valor: 120000, parcelas: 12, taxaMensal: 0.03 }), comDivida, agora).veredito).toBe("esperaria");
});
test("sem renda: veredito não é 'cabe' e marca a lacuna", () => {
  const s = simularCompra(compra({ valor: 100000, parcelas: 1 }), { ...base, renda: null }, agora);
  expect(s.lacunas).toContain("sem-renda"); expect(s.veredito).not.toBe("cabe");
});
test("menos de 30 dias de compras marca pouco-historico", () => { /* compras só dos últimos 10 dias */ });
test("parcelada registrada à mão fica fora do dia a dia e entra pela parcela", () => {
  const comParcelada = { ...base, compras: [...base.compras, compraManual({ valor: 900000, parcelas: 12, valorDaParcela: 75000, quando: mesPassado })] };
  const s = simularCompra(compra({ valor: 100000, parcelas: 1 }), comParcelada, agora);
  expect(s.conta.diaADia).toBe(60000);
  expect(s.conta.compromissos).toBe(100000 + 75000);
});
test("compra decidida sem compraId conta por 30 dias", () => { /* decidida há 10 dias conta; há 40 dias não */ });
test("compra decidida deixa de contar quando aparece a parcelada do banco", () => {
  // CompraParcelada criada depois da decisão, mesmo totalParcelas, valorParcela 3% diferente: não soma de novo
});
```

- [ ] **Step 2: Run** `pnpm exec vitest run src/lib/finance/posso-comprar.test.ts` — Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implement** em `posso-comprar.ts`. Regras da seção 5 da spec. Pontos que o teste não fixa:
  - `C(m)`: `proximosMeses({ contas, dividas, plano, parceladas, cartoes, renda }, agora, n + 1)` pulando o índice 0 (mês atual), mais as parceladas registradas à mão (`Compra` com `parcelas > 1`, `parceladaId` nulo) pela `valorDaParcela` nos meses que faltam, mais as decididas sem `compraId` com `decididaEm` nos últimos 30 dias (parcela delas a partir do mês seguinte à decisão), exceto as que já têm par entre as `parceladas` do banco: `mesDaPrimeira` igual ou depois do mês da decisão, mesmo `totalParcelas` e `valorParcela` até 5% diferente.
  - `G`: só compras com `!(parcelas > 1)` dos últimos 90 dias, dividido por `max(1, min(90, dias desde a mais antiga) / 30)`; `pouco-historico` quando o histórico tem menos de 30 dias; nesse caso, `G = max(G, soma dos orçamentos)`.
  - `M`: soma de `metaNoMes` das metas não concluídas.
  - Sem renda: `veredito = "esperaria"` com lacuna `sem-renda` (a tela pede a renda antes de mostrar; a Luana diz que falta a renda).
  - Metas afetadas: falta por mês `(F + M) − depois`, repartida entre as metas na proporção de `metaNoMes`; nova previsão = `previsaoDeTermino` com o valor reduzido durante as parcelas e o valor cheio depois. `antes`/`depois` como `YYYY-MM`.

- [ ] **Step 4: Run** o mesmo comando — Expected: PASS.

- [ ] **Step 5: Commit** `feat(posso-comprar): cálculo do veredito pela sobra real do mês`.

### Task 2: Caminhos para caber

**Files:**
- Modify: `src/lib/finance/posso-comprar.ts`
- Test: `src/lib/finance/posso-comprar.test.ts`

**Interfaces:**
- Consumes: `simularCompra`, `gastoDoDiaADia`, `DadosDaSimulacao` (Task 1); `dinheiroDoMes` (`mes.ts`).
- Produces:
  ```ts
  export const CATEGORIAS_DE_CORTE: Categoria[] = ["Comida pronta", "Lazer", "Roupa", "Presente", "Outro"];
  export const CORTE_MAXIMO = 0.3;
  export type Caminho =
    | { tipo: "gastar-menos"; porMes: number; cortes: { categoria: Categoria; valor: number }[] }
    | { tipo: "juntar"; porMes: number; meses: number; mesDaCompra: string }
    | { tipo: "juntar-rapido"; porMes: number; meses: number; mesDaCompra: string; cortes: { categoria: Categoria; valor: number }[] };
  export function caminhosParaCaber(compra: CompraSimulada, s: Simulacao, d: DadosDaSimulacao, agora: Date): Caminho[];
  ```

- [ ] **Step 1: Write the failing tests**

```ts
test("gastar menos só aparece quando não cabe, e corta no máximo 30% das categorias de corte", () => {
  const c = caminhosParaCaber(compraQueAtrasa, simAtrasa, base, agora).find((x) => x.tipo === "gastar-menos");
  for (const corte of c!.cortes) expect(corte.valor).toBeLessThanOrEqual(Math.round(media[corte.categoria]! * 0.3));
  expect(c!.cortes.map((x) => x.categoria)).not.toContain("Mercado");
});
test("sem caminho de corte quando 30% não basta", () => { /* falta maior que 30% das categorias */ });
test("juntar: meses = ceil(valor à vista / livre por mês), e o livre não passa de dinheiroDoMes().sobra", () => {
  const j = caminhosParaCaber(c, s, base, agora).find((x) => x.tipo === "juntar")!;
  expect(j.porMes).toBeLessThanOrEqual(sobraDoMes(base));
  expect(j.meses).toBe(Math.ceil(c.valor / j.porMes));
});
test("juntar-rapido chega antes de juntar", () => { expect(rapido.meses).toBeLessThan(normal.meses); });
test("sem sobra livre, não há caminho de juntar", () => { expect(caminhosParaCaber(c, s, semSobra, agora).some((x) => x.tipo === "juntar")).toBe(false); });
test("veredito 'cabe' não oferece gastar menos", () => {});
```

- [ ] **Step 2: Run** `pnpm exec vitest run src/lib/finance/posso-comprar.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `caminhosParaCaber`. Livre por mês = `min(R − C − G − M − F, dinheiroDoMes({...}).sobra)` (é o mesmo limite que `metas.salvar` confere em `conferirNoMes`, para a meta criada não ser recusada). `mesDaCompra` = mês atual + `meses`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(posso-comprar): caminhos para fazer a compra caber`.

### Task 3: Compras pensadas guardadas

**Files:**
- Modify: `prisma/schema.prisma`, `src/lib/finance/tipos.ts`, `src/lib/desafoga/servidor/repositorio.ts`
- Create: `prisma/migrations/20261128120000_compras_pensadas/migration.sql`, `src/lib/desafoga/servidor/compras-pensadas.integracao.test.ts`

**Interfaces:**
- Consumes: `CompraSimulada`, `Veredito`, `TipoDaCompra`, `NecessidadeDaCompra` (Task 1).
- Produces:
  ```ts
  // tipos.ts
  export type DecisaoDaCompra = "comprar" | "guardar" | "amanha" | "desistir";
  export type NovaCompraPensada = Pick<CompraPensada, "item" | "tipo" | "valor" | "parcelas" | "taxaMensal" | "necessidade" | "veredito">;
  export interface CompraPensada { id: string; item: string; tipo: TipoDaCompra; valor: number; parcelas: number; taxaMensal: number; necessidade: NecessidadeDaCompra | null; veredito: Veredito; decisao: DecisaoDaCompra | null; metaId: string | null; compraId: string | null; lembrarEm: string | null; criadaEm: string; decididaEm: string | null }
  // repositorio.ts
  export async function comprasPensadas(pessoaId: string): Promise<CompraPensada[]>; // últimas 60, mais recentes primeiro
  export async function pensarCompra(pessoaId: string, c: NovaCompraPensada & { id?: string }, agora?: Date): Promise<CompraPensada>;
  export async function decidirCompra(pessoaId: string, id: string, d: { decisao: DecisaoDaCompra; metaId?: string | null; compraId?: string | null }, agora?: Date): Promise<CompraPensada>; // "amanha" grava lembrarEm = dia seguinte em Brasília
  export async function dadosDaSimulacao(pessoaId: string, agora?: Date): Promise<DadosDaSimulacao>;
  ```
- Model `CompraPensada` com `@@map("compras_pensadas")`, relação com `Pessoa` (`onDelete: Cascade`), índice `(pessoaId, criadaEm)`; datas `lembrarEm` como `@db.Date`.

- [ ] **Step 1: Write the failing integration tests** (`describe.skipIf(!process.env.TEST_DATABASE_URL)`, no padrão de `documentos.integracao.test.ts`):
  - `pensarCompra` grava e `comprasPensadas` devolve com `decisao: null`.
  - `decidirCompra(..., { decisao: "amanha" })` grava `lembrarEm` = dia seguinte (agora = 2026-11-27T23:30-03:00 → `"2026-11-28"`).
  - `decidirCompra` de compra de outra pessoa lança `NaoEncontrado`.
  - `dadosDaSimulacao` traz `renda`, `parceladas` do banco, `cartoes` (via `cartoesDasFontes`) e `decididas` (só `decisao: "comprar"`).
- [ ] **Step 2: Run** `pnpm exec vitest run --no-file-parallelism src/lib/desafoga/servidor/compras-pensadas.integracao.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** schema + migração (`pnpm exec prisma migrate dev --name compras_pensadas` gera o SQL; renomear a pasta para a data do plano não é necessário) + funções do repositório.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(posso-comprar): guardar as compras pensadas e a decisão`.

### Task 4: Rotas e serviço

**Files:**
- Modify: `src/lib/desafoga/servidor/rotas.ts`, `src/services/contratos.ts`, `src/services/api/index.ts`
- Test: `src/lib/desafoga/servidor/compras-pensadas.integracao.test.ts`

**Interfaces:**
- Consumes: Task 3.
- Produces (`ComprasPensadasService` em `contratos.ts`, `servicos.comprasPensadas`):
  ```ts
  listar(pessoaId: string): Promise<CompraPensada[]>;
  pensar(pessoaId: string, c: NovaCompraPensada): Promise<CompraPensada>;
  decidir(pessoaId: string, id: string, d: { decisao: DecisaoDaCompra; metaId?: string | null; compraId?: string | null }): Promise<CompraPensada>;
  ```
  Rotas `"comprasPensadas.listar" | "comprasPensadas.pensar" | "comprasPensadas.decidir"`, todas com `exigirAPropriaPessoa`.
- Validação zod: `valor` `centavos.min(100).max(100_000_000)` (R$ 1 a R$ 1 milhão), `parcelas` `z.number().int().min(1).max(24)`, `taxaMensal` `z.number().min(0).max(0.2)`, `item` `texto(60)`, enums para `tipo`, `necessidade`, `veredito`, `decisao`.

- [ ] **Step 1: Write the failing tests**: chamar as rotas pelo mesmo caminho que os outros testes de integração de rota usam (procurar um `*.integracao.test.ts` que chama `rotas[...]`; se nenhum chamar, testar só a validação zod exportando os esquemas): valor 0 recusa, 25 parcelas recusa, profissional não consegue `pensar` em nome da pessoa.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** rotas, contrato e cliente (`chamar("comprasPensadas.pensar", [id, c], true)`).
- [ ] **Step 4: Run** — Expected: PASS. Também `pnpm exec tsc --noEmit`.
- [ ] **Step 5: Commit** `feat(posso-comprar): rotas e serviço das compras pensadas`.

### Task 5: Tela — perguntas (passos 1 a 6)

**Files:**
- Create: `src/app/(desafoga)/app/posso-comprar/page.tsx`, `src/components/desafoga/telas/posso-comprar.tsx`, `src/components/desafoga/posso-comprar/perguntas.tsx`
- Modify: `src/components/desafoga/moldura/moldura.tsx` (`telaCheia` também para `/app/posso-comprar`), `src/components/desafoga/moldura/navegacao.ts` (`tituloDaRota`: "Posso comprar?", "Veja o que a compra faz com o seu mês")

**Interfaces:**
- Consumes: `usePessoa`, `servicos.contas.salvarRenda`, `simularCompra` (Task 1), `CompraSimulada`.
- Produces: `TelaPossoComprar` lê `?pensada=<id>` (reabre no veredito com os dados guardados) e `?item=&valor=&parcelas=` (vindo da Luana); estado local `{ passo: number; compra: Partial<CompraSimulada> }`.

- [ ] **Step 1: Implement** a página (ler antes o guia de rotas em `node_modules/next/dist/docs/`; mesmo padrão de `app/assistente/page.tsx` com `instant = false`) e os passos: tipo (grade 2 colunas com ícones lucide), valor (campo grande, botões R$ 500 / 1.000 / 2.000 / 5.000, − / + R$ 100; "Continuar" desabilitado com valor < R$ 1 ou > R$ 1 milhão), parcelas (À vista + 2× a 24×; "Tem juros?" Não / Sim / Não sei; "Sim" pede a parcela e usa `taxaPelaParcela`; linha "12× de R$ 779 · total R$ 9.343"), necessidade (Preciso mesmo / Quero muito / Impulso), renda (só se `contas.renda` nulo; salva com `salvarRenda`), "Analisando seu mês…" (4 itens marcando em ~2 s; o cálculo já está pronto). Topo: ←, pontinhos de progresso, ×.
- [ ] **Step 2: Verify no navegador** (Playwright, 390×844 e 360×700): sem barra de rolagem da página, sem o menu de baixo, todos os passos avançam e voltam com ←, valor 0 não avança, "Não sei" mostra "conto 3% ao mês".
- [ ] **Step 3: Run** `pnpm exec tsc --noEmit && pnpm lint` — Expected: sem erros.
- [ ] **Step 4: Commit** `feat(posso-comprar): tela com as perguntas da compra`.

### Task 6: Tela — veredito, caminhos e decisão (passos 7 a 10)

**Files:**
- Create: `src/components/desafoga/posso-comprar/veredito.tsx`, `caminhos.tsx`, `decisao.tsx`
- Modify: `src/components/desafoga/telas/posso-comprar.tsx`, `src/components/desafoga/registro.tsx` (`PreviaDoRegistro` ganha `{ tipo: "pensada"; pensadaId: string; item: string; valor: number; categoria: Categoria; parcelas: number | null }`), `src/components/desafoga/telas/registrar.tsx` (com prévia "pensada", ao salvar chama `servicos.comprasPensadas.decidir(p, pensadaId, { decisao: "comprar", compraId })`)

**Interfaces:**
- Consumes: `simularCompra`, `caminhosParaCaber` (Tasks 1–2), `servicos.comprasPensadas` (Task 4), `servicos.metas.salvar`, `useAbrirRegistro`.
- Produces: nada para as tasks seguintes além da rota.

- [ ] **Step 1: Implement** conforme a seção 6 da spec. Detalhes que a spec deixa:
  - Ao chegar no veredito, `servicos.comprasPensadas.pensar(...)` uma vez (se não veio `?pensada`); a decisão do passo 9 chama `decidir`.
  - Títulos: `cabe` "Cabe no seu mês", `atrasa-metas` "Cabe, mas atrasa suas metas", `nao-compraria` "Eu não compraria agora", `esperaria` "Eu esperaria".
  - "O que vale mais para você?" só com `metasAfetadas.length > 0`: "Comprar agora" → passo 9 com "Comprar agora" marcado; "<meta> primeiro" → passo 8 com "juntar" escolhido.
  - Sugestão no passo 9: `impulso` → "Decidir amanhã"; `nao-compraria`/`esperaria` → "Vou guardar primeiro"; senão nenhuma.
  - Criar a meta: `metas.salvar` com `nome` = item, `icone` por tipo (celular→smartphone, viagem→plane, casa→home, educacao→graduation-cap, outros→gift), `cor: "azul"`, `alvo` = valor, `inicial: 0`, `modo: "prazo"`, `frequencia: "mes"`, `valorPorPeriodo` = `porMes` do caminho, `prazo` = último dia do `mesDaCompra`, `lembrete: true`; se a rota recusar, mostrar a mensagem dela no lugar do botão. Depois, `decidir(..., { decisao: "guardar", metaId })`.
  - Comprar agora → `decidir("comprar")` e `abrirRegistro({ tipo: "pensada", ... })` com categoria por tipo (roupa→Roupa, casa→Casa, beleza→Farmácia, outros→Outro).
  - "Isso está errado?" → `/app/contas`. "Como cheguei nisso" → `<details>` com `s.conta` e as lacunas.
- [ ] **Step 2: Verify no navegador**: os 4 vereditos (montar dados de teste na conta demo: renda, uma meta, uma dívida de 14% a.m.), criar a meta pelo caminho "juntar" e ver a meta em `/app/metas`, "Comprar agora" abre o Registrar preenchido e, ao salvar, a compra pensada fica com `compraId`.
- [ ] **Step 3: Run** `pnpm exec tsc --noEmit && pnpm lint`.
- [ ] **Step 4: Commit** `feat(posso-comprar): veredito, caminhos e decisão`.

### Task 7: Luana entende "pensando em comprar"

**Files:**
- Modify: `src/lib/assistente/entender.ts`, `conversa.ts`, `textos.ts`, `src/lib/desafoga/conversar.ts`, `src/lib/desafoga/servidor/acoes.ts`, `src/lib/desafoga/servidor/repositorio.ts` (`contextoDoAssistente` preenche `simulacao`), `src/services/tipos.ts`, `src/components/desafoga/chat/chat.tsx`, `src/components/desafoga/chat/comandos.tsx`
- Test: `src/lib/assistente/entender.test.ts`, `src/lib/assistente/conversa.test.ts` (os existentes)

**Interfaces:**
- Consumes: `simularCompra`, `DadosDaSimulacao`, `parcelaDaCompra` (Task 1); `dadosDaSimulacao` (Task 3); `pensarCompra`, `decidirCompra` (Task 3).
- Produces:
  ```ts
  // entender.ts
  | { tipo: "posso-comprar"; item: string; valor: number | null; parcelas: number | null }
  // conversa.ts
  ContextoAssistente.simulacao?: DadosDaSimulacao
  EstadoConversa |= { etapa: "posso-comprar-valor"; item: string; parcelas: number | null } | { etapa: "posso-comprar-parcelas"; item: string; valor: number } | { etapa: "posso-comprar-decisao"; pensadaId: string; item: string; valor: number }
  Efeito |= { tipo: "pensar-compra"; id: string; compra: NovaCompraPensada } | { tipo: "decidir-compra"; id: string; decisao: "amanha" | "desistir" }
  // services/tipos.ts
  RespostaRapida.href?: string // link interno; no app vira <Link>, no WhatsApp vira "• rótulo: <origem><href>"
  // conversar.ts
  paraWhatsapp(m, origem?: string): string
  ```

- [ ] **Step 1: Write the failing tests**:
  - `entender("quero comprar um celular de 7500 em 12x")` → `{ tipo: "posso-comprar", item: "Celular", valor: 750000, parcelas: 12 }`; `"posso comprar uma tv de 2000?"` → `posso-comprar`; `"quero comprar celular 7500"` → `posso-comprar` (hoje cai em `compra`); `"comprei celular 7500"` continua `compra`; `"to pensando em comprar"` sem valor → `posso-comprar` com `valor: null`.
  - `responder` com `posso-comprar` sem valor → estado `posso-comprar-valor`, texto "Quanto custa?".
  - Com valor e sem parcelas → `posso-comprar-parcelas`, respostas rápidas "À vista" / "Parcelado".
  - Completo → efeito `pensar-compra`, texto com o veredito curto e "contei 3% ao mês" quando parcelado, respostas rápidas `Ver os caminhos` (com `href: "/app/posso-comprar?pensada=<id>"`), `Decidir amanhã`, `Desisti`; estado `posso-comprar-decisao`.
  - Em `posso-comprar-decisao`, "Decidir amanhã" → efeito `decidir-compra` `amanha`; "Desisti" → `desistir` e texto com "deixou de gastar R$".
  - `paraWhatsapp` com `href` e `origem` imprime a URL completa.
- [ ] **Step 2: Run** `pnpm exec vitest run src/lib/assistente` — Expected: FAIL.
- [ ] **Step 3: Implement**:
  - Em `entender`, a regra nova vem **antes** de `ehCompra`/valor curto e substitui `vontade-de-comprar` quando há palavra de intenção (`quero comprar|posso comprar|pensando em comprar|to querendo comprar|vou comprar`). Parcelas por `/(\d{1,2})\s*x\b|em (\d{1,2}) vezes/`.
  - Em `conversar.ts`, `"posso-comprar"` entra na lista `porRegra` (a IA não pode ler isso como compra feita).
  - O `id` do efeito `pensar-compra` é gerado em `responder` com `crypto.randomUUID()`; `acoes.ts` grava com esse id (`pensarCompra` aceita `id` opcional).
  - Sem `ctx.simulacao` ou sem renda: responde que falta a renda e oferece só "Ver os caminhos".
  - O webhook do WhatsApp passa `origemDoSite(headers)` para `paraWhatsapp`.
  - `chat.tsx`: `BotoesRapidos` renderiza `href` como `<Link>`; `comandos.tsx`: atalho "Posso comprar?" (`acao: { tipo: "escrever", texto: "quero comprar " }`).
- [ ] **Step 4: Run** `pnpm exec vitest run src/lib/assistente src/lib/desafoga` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(posso-comprar): a Luana entende quando a pessoa pensa em comprar`.

### Task 8: Entradas no Registrar e na Hoje

**Files:**
- Modify: `src/components/desafoga/telas/registrar.tsx`, `src/components/desafoga/telas/hoje.tsx`

**Interfaces:**
- Consumes: `servicos.comprasPensadas.listar` (Task 4), rota `/app/posso-comprar`.

- [ ] **Step 1: Implement**:
  - Registrar (sem prévia): no topo do primeiro passo, um link-cartão "Ainda vai comprar? Veja se cabe" que fecha a janela e navega para `/app/posso-comprar`.
  - Hoje: card "Pensando em comprar algo?" + botão "Ver se cabe". Se existe compra pensada com `decisao: "amanha"` e `lembrarEm <= hoje`, o card vira "Ainda quer o <item>?" com "Rever" → `/app/posso-comprar?pensada=<id>`. Posição: logo depois de "Seu dinheiro".
- [ ] **Step 2: Verify no navegador** (celular e desktop): as duas entradas abrem o simulador; o card de "Ainda quer" aparece no dia seguinte (mudar `lembrarEm` no banco para hoje para testar).
- [ ] **Step 3: Run** `pnpm exec tsc --noEmit && pnpm lint`.
- [ ] **Step 4: Commit** `feat(posso-comprar): entrada pelo Registrar e pela Hoje`.

### Task 9: Lembrete do dia seguinte

**Files:**
- Modify: `src/lib/desafoga/agendador.ts`, `src/lib/desafoga/servidor/agendador.ts`, `src/app/api/agendador/route.ts`, `src/lib/assistente/textos.ts`
- Test: `src/lib/desafoga/agendador.test.ts`, `src/lib/desafoga/servidor/agendador.integracao.test.ts`

**Interfaces:**
- Consumes: `comprasPensadas` (Task 3).
- Produces: `DadosDoAgendador.pensadas: CompraPensada[]`; `Envio.tipo` ganha `"pensada"`; `rodarAgendador({ origem?: string })`; `lembreteDaCompraPensada(apelido: string, c: CompraPensada, link: string | null): string` em `textos.ts`.

- [ ] **Step 1: Write the failing tests** em `agendador.test.ts`:
  - compra com `decisao: "amanha"`, `lembrarEm: "2026-11-28"`: às 10h de 28/11 (Brasília) sai um envio `pensada:<pessoa>:<id>`; às 9h não; às 21h não; em 29/11 não (não insiste).
  - Compra com outra decisão não gera envio.
  - Texto contém o item, o valor e "Ainda quer?".
- [ ] **Step 2: Run** `pnpm exec vitest run src/lib/desafoga/agendador.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**: função `pensadas(d, b)` somada em `enviosDoMomento`, janela `HORA_DA_META` a `ULTIMA_HORA` só no dia `lembrarEm`; `servidor/agendador.ts` carrega `repo.comprasPensadas(p.id)`; a rota passa `origem: origemDoSite(request.headers)` e o texto leva `${origem}/app/posso-comprar?pensada=<id>`.
- [ ] **Step 4: Run** `pnpm exec vitest run --no-file-parallelism src/lib/desafoga` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(posso-comprar): a Luana pergunta no dia seguinte se ainda quer`.

### Task 10: Fechamento

- [ ] **Step 1: Run** `pnpm exec tsc --noEmit && pnpm lint && pnpm exec vitest run --no-file-parallelism` — Expected: tudo passa.
- [ ] **Step 2: Verify no navegador** o fluxo inteiro pelas três entradas, em 360px e no desktop, com tema claro e escuro.
- [ ] **Step 3: Atualizar o estado da spec** para "implementado" e commitar spec + plano: `docs(posso-comprar): spec e plano`.
