# Posso comprar? — design

Data: 27/11/2026 · Branch: `feat/ia-claude-local` (escolha do Gabriel) · Estado: implementado (desligado por padrão na apresentação; liga tirando `posso-comprar` de `NEXT_PUBLIC_RECURSOS_DESLIGADOS`)

## 1. Intenção

Um simulador para a pessoa **pensar antes de uma compra grande**. Ela conta o que quer comprar, quanto custa e em quantas vezes, e diz com sinceridade se precisa, se quer muito ou se é impulso. O Desafoga mostra o que essa compra faz com o mês dela e com as metas, sugere caminhos para fazer caber e ajuda a decidir: comprar, guardar primeiro, decidir amanhã ou desistir.

A ideia veio de um vídeo de outro app ("um app que me faz pensar antes de comprar") de que o Gabriel gostou muito. Pegamos o fluxo e a ideia; a cara, os textos e a regra do veredito são do Desafoga.

Por que combina com o Desafoga: o público já está endividado e compra por emoção (a conversa de teste tem tênis e maquiagem marcados "Triste" e "não era necessária"). O app já sabe quase tudo que o simulador precisa: renda, contas fixas, faturas, parcelas, dívidas, metas e o gasto do dia a dia. E tem a Luana, que pode voltar no dia seguinte e perguntar "ainda quer?".

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos**
- O fluxo completo, em passos, numa tela própria: o que é → quanto custa → em quantas vezes e se tem juros → preciso / quero muito / impulso → "analisando seu mês" → veredito → caminhos para caber → decisão → (se guardar) criar a meta.
- Veredito pela **sobra real do mês** (regra B, seção 5), escolhida pelo Gabriel.
- Mostrar o impacto concreto: quanto sobra no mês com a parcela, quanto se paga de juros, e quais metas atrasam e quanto (ex.: "Viagem: jul/27 → jul/28, +12 meses").
- Três portas de entrada: **Registrar (+)**, **card na Hoje** e **conversa com a Luana** (app e WhatsApp).
- **Decidir amanhã** vira mensagem da Luana no dia seguinte.
- **Guardar primeiro** cria a meta já preenchida (valor, mês-alvo, quanto por mês).

**Não-objetivos (agora)**
- Painel da profissional (compras pensadas, adiadas, desistidas). Fica para uma próxima versão; o modelo de dados já guarda o que ela precisaria.
- IA decidindo o veredito. O cálculo é determinístico; a Luana só fala o resultado.
- Comparar preço, buscar loja, detectar sozinho no banco que a compra aconteceu.
- Conquista por desistir (dá para ligar depois nas conquistas existentes).

**Anti-objetivos (seria fracasso mesmo funcionando)**
- Tom de bronca ou de culpa. A Luana ajuda a escolher, nunca proíbe; "Comprar agora" é sempre uma opção visível.
- Dizer "cabe" quando não cabe porque faltou dado (sem renda, sem histórico de compras) sem avisar. Toda lacuna aparece em "Como cheguei nisso".
- Contar a mesma coisa duas vezes (ex.: a compra decidida como compromisso **e** a mesma compra registrada / vinda do banco).
- Registrar uma compra de verdade quando a pessoa só disse que está pensando em comprar (hoje "quero comprar celular 7500" cai na regra de registrar compra; ver seção 7).
- Fluxo longo e cansativo. Cada passo é uma pergunta, com resposta de um toque sempre que der.

## 3. Restrições

- Next.js modificado do projeto: ler `node_modules/next/dist/docs/` antes de criar a rota (AGENTS.md).
- Valores em centavos; taxas como fração ao mês (0.03 = 3% a.m.), como no resto de `lib/finance`.
- Brasília UTC−3 no agendador (já é a regra de `agendador.ts`).
- Celular primeiro: a tela é em tela cheia no celular, como o chat (sem topo e sem menu do app, com voltar), e cabe em 360px de largura.
- Acessível para quem tem pouca familiaridade: botões grandes, nada de rolagem lateral, textos curtos.

## 4. Abordagens consideradas

1. **Tela própria, e a Luana leva até ela** — escolhida. Uma tela `/app/posso-comprar` com o passo a passo. Registrar e Hoje abrem a tela; na conversa, a Luana entende "pensando em comprar…", dá o veredito curto e oferece "Ver os caminhos", que abre a tela. O cálculo fica num módulo só, usado pela tela e pela Luana.
2. Tudo pela conversa, com respostas rápidas. Funciona igual no WhatsApp, mas barras, datas de metas e a escolha entre caminhos viram texto corrido; Registrar e Hoje não teriam onde abrir.
3. Só a tela, com a Luana apenas mostrando o atalho. Mais rápido, mas perde o melhor momento: a pessoa contando na conversa que quer comprar.

## 5. O cálculo (regra B: sobra real do mês)

Módulo puro em `src/lib/finance/posso-comprar.ts`, com testes, usado pela tela, pela Luana e pelo agendador.

**Entradas**: a compra (valor à vista, parcelas, taxa de juros ao mês ou 0), a necessidade (`preciso` | `quero` | `impulso`) e os dados da pessoa (renda, contas fixas, faturas/cartões, parcelas, dívidas e plano, metas, compras registradas).

**Parcela**: sem juros, `valor / n`. Com juros, Price: `valor * i / (1 − (1+i)^−n)`. Total pago e juros = `parcela * n − valor`. "Não sei" usa 3% ao mês e diz isso na tela ("Sem saber, conto 3% ao mês, o comum em loja").

**Meses avaliados**: os meses em que a parcela cai, a partir do **mês que vem** (a primeira parcela costuma vir na próxima fatura). À vista: só o mês que vem.

**Para cada mês avaliado**:
- `R` = renda.
- `C(m)` = compromissos do mês, de `proximosMeses` (contas fixas, faturas/parcelas do cartão, dívidas).
- `G` = gasto do dia a dia: média mensal das compras **à vista** registradas nos últimos 90 dias. Como o mês avaliado começa no mês que vem, as compras do mês atual que estão na fatura aberta não são contadas de novo.
- Compras **parceladas registradas à mão** (`Compra` com `parcelas > 1`, o `valor` é o total e não estão ligadas a uma `CompraParcelada` do banco ou de fatura) ficam **fora de G** e entram em `C(m)` com `valorDaParcela` nos meses que ainda faltam. Hoje `proximosMeses` só projeta as `CompraParcelada` (banco e documentos); sem isso, uma compra de 12× entraria inteira em G e nunca nos meses seguintes. Ajuste feito no simulador (e, se fizer sentido, no próprio `proximosMeses`).
- `M` = quanto as metas ativas pedem por mês (`valorPorPeriodo` convertido para mês).
- `F` = folga mínima = 10% de `R`.
- `P` = parcela.
- `depois(m) = R − C(m) − G − P`.

**Veredito** (pelo pior mês avaliado):
- **Cabe**: `depois ≥ F + M` em todos os meses. Não atrasa nada.
- **Cabe, mas atrasa metas**: `F ≤ depois < F + M`. As metas perdem `(F + M) − depois` por mês durante as parcelas, dividido entre elas na proporção do que cada uma pede por mês; mostrar a data antiga e a nova de cada meta afetada.
- **Eu não compraria agora**: `depois < F` em algum mês.
- **Dívida cara**: se a pessoa tem dívida ativa com taxa acima de 2% ao mês e a compra é parcelada com juros, o veredito nunca é "Cabe"; no máximo "Eu esperaria", com o motivo ("você ainda paga 14% ao mês no cartão").
- **Impulso**: não muda o número, muda a sugestão: "Decidir amanhã" vira a opção sugerida.

**Dados faltando**:
- Sem renda: o fluxo pergunta "Quanto entra por mês?" antes do veredito e salva como renda da pessoa (com aviso de que fica salvo).
- Menos de 30 dias de compras registradas: usa a soma dos orçamentos do mês, se houver; se não, `G = 0`. Em qualquer caso, avisa em "Como cheguei nisso" que o gasto do dia a dia pode estar subestimado.

**Caminhos para caber** (cada um com um selo):
- **Gastar menos** ("Cabe"): só quando o veredito não é "Cabe". O quanto falta por mês, tirado das categorias que dá para cortar (Comida pronta, Lazer, Roupa, Presente, Outro; nunca Mercado e Farmácia), no máximo 30% da média de cada uma. Se não der com esse limite, o caminho não aparece.
- **Juntar e comprar à vista** ("Sem dívida"): guardando o que sobra livre por mês (`R − C − G − M − F`, sem a parcela), em que mês junta o valor à vista.
- **Juntar mais rápido** ("Sem dívida"): o anterior somado ao corte do primeiro caminho; mostra o mês mais cedo.
- Se não sobra nada livre, os caminhos de juntar dizem isso, sem inventar mês.

## 6. Telas (celular)

Tela cheia, como o chat: topo com ← e os pontinhos de progresso, × para sair. Cada passo:

1. **O que você quer comprar?** Grade com ícones: Celular, Eletrônico, Roupa, Beleza, Casa, Viagem, Educação, Outra coisa (campo de nome).
2. **Quanto custa?** Valor grande editável, botões rápidos (R$ 500, 1.000, 2.000, 5.000) e − / + de R$ 100.
3. **Em quantas vezes?** À vista ou parcelado (2× a 24×). Se parcelado: "Tem juros?" Não / Sim / Não sei. "Sim" pergunta o valor de cada parcela e calcula a taxa. Mostra na hora "12× de R$ 779 · total R$ 9.343".
4. **Sinceramente, essa compra é…** Preciso mesmo / Quero muito / Impulso.
5. (Se não tem renda) **Quanto entra por mês?**
6. **Analisando seu mês…** Checklist animado de ~2 segundos: contas e parcelas, gasto do dia a dia, suas metas, quanto costuma sobrar.
7. **Veredito.** Título ("Cabe", "Cabe, mas atrasa suas metas", "Eu não compraria agora", "Eu esperaria"), uma frase do porquê, selo de juros. Cartão da parcela: quanto sobra no mês com ela. Metas afetadas com data antiga → nova. "O que vale mais para você?" só aparece quando alguma meta atrasa: **"Comprar agora"** vai direto ao passo 9 com "Comprar agora" marcado; **"<meta> primeiro"** vai ao passo 8 já com o caminho "Juntar e comprar à vista" escolhido. A escolha não é guardada à parte (a decisão final do passo 9 é o que fica). Botão "Ver como fazer caber". "Como cheguei nisso" (abre a conta) e "Isso está errado?" (leva a Contas, onde estão renda e contas fixas).
8. **Dá para fazer caber.** Os caminhos da seção 5; escolher um.
9. **Então, o que você vai fazer?** Comprar agora / Vou guardar primeiro / Decidir amanhã / Vou desistir. Uma delas marcada como "Sugestão".
10. **Fim**, conforme a decisão:
    - Guardar primeiro → "Compra planejada: R$ X por mês por N meses; em <mês> você compra à vista." Botão **Criar a meta** (meta preenchida: nome, ícone da categoria, alvo, mês-alvo, valor por mês) e "Simular outra compra".
    - Comprar agora → abre o Registrar já preenchido (item, valor, parcelas, categoria).
    - Decidir amanhã → "Amanhã eu te pergunto se ainda quer."
    - Desistir → "Você deixou de gastar R$ X. Boa." e voltar.

Desktop: a mesma sequência numa coluna central dentro do layout normal.

## 7. Portas de entrada

- **Registrar (+)**: o registro de compra continua igual (é o caminho mais usado). No topo dele entra uma opção visível "Ainda vai comprar? Veja se cabe", que abre o simulador.
- **Hoje**: card "Pensando em comprar algo?" com botão "Ver se cabe". Se existe uma compra em "decidir amanhã" vencida, o card vira "Ainda quer o <item>?" com "Rever".
- **Luana** (app e WhatsApp): nova intenção em `lib/assistente/entender.ts` para "posso comprar", "quero comprar", "pensando em comprar", "tô querendo comprar", com item, valor e parcelas quando vierem no texto ("celular de 7500 em 12x").
  - Precisa ser testada **antes** da regra de compra: hoje "quero comprar celular 7500" (≤ 5 palavras com valor) vira registro de compra.
  - Substitui a resposta atual de `vontade-de-comprar` quando houver valor; sem valor, pergunta "Quanto custa?" e, se não disser, "À vista ou parcelado?".
  - Resposta: veredito curto pelo mesmo cálculo ("Eu esperaria: com essa parcela sobram R$ 40 no mês e a Viagem atrasa 12 meses") e o caminho para a tela. No app, um botão "Ver os caminhos"; no WhatsApp, o texto com o link.
  - O atalho "Posso comprar?" entra na lista de Atalhos do "+" do chat.
  - A conversa **salva uma compra pensada** (sem necessidade, decisão vazia), e o link/botão abre a tela nela, já no veredito. Na conversa não se pergunta necessidade nem juros: parcelado conta "Não sei" (3% ao mês) e a resposta diz isso ("contei 3% ao mês de juros; se for sem juros, me fala"). Se a pessoa responder "sem juros", recalcula.
  - Respostas rápidas na conversa: "Ver os caminhos", "Decidir amanhã" (grava `lembrarEm` e confirma) e "Desisti" (grava e reconhece o valor). Guardar primeiro e criar meta ficam só na tela.

## 8. Dados

Tabela nova `ComprasPensadas` (nome final a critério do builder), por pessoa:
- item, tipo (categoria do simulador), valor à vista, parcelas, taxa ao mês;
- necessidade, veredito calculado;
- decisão: `comprar` | `guardar` | `amanha` | `desistir` | nenhuma (saiu no meio);
- `metaId` (quando virou meta), `compraId` (quando foi registrada);
- `lembrarEm` (para "decidir amanhã"), criada em, decidida em.

Uso:
- "Decidir amanhã" grava `lembrarEm` = dia seguinte.
- "Comprar agora" grava a decisão e abre o Registrar; a compra registrada se liga pela `compraId`.
- "Compras que você já decidiu" no passo 6 são as compras pensadas com decisão `comprar` nos últimos 30 dias que **ainda não** têm `compraId`: entram como compromisso nas simulações seguintes, com a parcela `P` a partir do mês seguinte à decisão, pelas `n` parcelas. Passados 30 dias sem ligação, deixam de contar (a compra foi registrada por outro caminho ou não aconteceu).
- Ligação com o banco: quando surge uma `CompraParcelada` depois da decisão com o mesmo número de parcelas e parcela até 5% diferente, ela se liga à compra pensada e a compra pensada para de contar por conta própria. As que têm `compraId` são contadas pelo caminho da seção 5 (parceladas registradas à mão).

## 9. Luana no dia seguinte

Novo tipo de envio no agendador (`agendador.ts`), como os de conta e meta:
- chave `pensada:<pessoa>:<id>`, sai uma vez, a partir das 10h do dia `lembrarEm`, até as 21h;
- texto no tom da Luana para a pessoa: "Ontem você pensou em comprar <item> de R$ X. Ainda quer? Se quiser, a gente vê de novo com os números de hoje." + link para a tela, que reabre no veredito recalculado;
- se a pessoa não abrir, não insiste no outro dia.

## 10. O que está decidido e o que fica com o builder

**Decidido pelo Gabriel**: construir direto na `feat/ia-claude-local`; fluxo completo do vídeo; regra B (sobra real); abordagem 1 (tela própria + Luana leva até ela); três portas de entrada (Registrar, Hoje, Luana); "Decidir amanhã" vira lembrete da Luana; sem painel da profissional nesta versão.

**Decisões minhas (o Gabriel pode corrigir)**:
- Folga mínima de 10% da renda; dívida cara = acima de 2% ao mês; "Não sei" = 3% ao mês.
- Gasto do dia a dia = média de 90 dias das compras registradas.
- Categorias que dá para cortar e o limite de 30%.
- No Registrar, uma opção no topo em vez de uma pergunta "Comprei / Quero comprar" antes de tudo (não atrasar o registro, que é o uso mais comum).
- Valor com botões e − / + em vez da roleta do vídeo (mais fácil para quem tem pouca familiaridade).
- "Comprar agora" abre o Registrar preenchido.

- Compra parcelada registrada à mão conta pela parcela nos meses seguintes, e fica fora do gasto do dia a dia.
- Compra decidida sem registro conta por 30 dias; ligação com o banco por número de parcelas e parcela até 5% diferente.
- Na conversa: salva a compra pensada, não pergunta necessidade nem juros (parcelado = 3% ao mês, dito na resposta), e oferece Ver os caminhos / Decidir amanhã / Desisti.
- "O que vale mais para você?" só desvia o caminho do fluxo, não é guardado.

**Com o builder**: nomes de arquivos, rotas e tabela; como a tela guarda o progresso entre passos; animação do "Analisando"; textos finais (seguindo o tom da Luana já existente em `assistente/textos.ts`); como o botão da Luana no app abre a tela (as respostas rápidas hoje só mandam texto).
