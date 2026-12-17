# ADR 0016: App nativo (Expo) no mesmo repositório, com a web mantida na raiz e um pacote compartilhado

- Status: proposto (condicionado ao spike A0-g do plano 09; depende de o Jonatan confirmar se o Lovable ainda edita este repositório)
- Data: 2026-12-16

## Contexto
O pedido é um app nativo para iPhone e Android com Expo (React Native) que reaproveita Supabase, login e as regras do agente. O repositório atual é a web (TanStack Start, `pnpm@11`) publicada na Vercel direto da `main` e conectada ao Lovable. O app precisa de três coisas que hoje moram na web: a detecção de crise (`detectCrisisSignals`, função pura sem imports), os contratos das rotas `/api/mentor/*` e `/api/voice/*` e os tokens de design. Duplicar a detecção de crise em dois repositórios cria dois pisos de segurança que divergem.

## Decisão
1. **Mesmo repositório (monorepo pnpm), com a web NÃO movida.** A raiz continua sendo a web (`src/`, `supabase/`, `docs/`). Entram `apps/mobile` (Expo) e `packages/shared` (`@the-self-map/shared`).
2. `pnpm-workspace.yaml` ganha `packages: ["apps/*", "packages/*"]`. A raiz continua sendo o pacote `the-self-map`.
3. **`packages/shared` só contém código puro e sem dependência de plataforma:** contratos Zod das rotas do app, `crisis.ts` (e os textos fixos do card 188/192), tipos do Mapa e tokens de design. O servidor segue sendo a autoridade de segurança; o app só usa a detecção para mostrar o card sem esperar a rede.
4. **Isolamento de build:** a Vercel mantém a raiz como diretório do projeto, com `installCommand` filtrado para a web (`pnpm install --filter the-self-map...`) e "Ignored Build Step" para mudanças só em `apps/mobile`. A CI ganha jobs por caminho (web, mobile, shared). O app é compilado só pelo EAS.
5. **O app só fala com a nossa API** (Bearer do Supabase Auth). Não lê tabelas por PostgREST, porque a memória é cifrada na aplicação (ADR 0013). O cliente Supabase no app serve apenas ao Auth.
6. **Versão mínima do app:** toda chamada leva `X-App-Version`; o servidor tem `MIN_SUPPORTED_APP_VERSION` e responde `426`, e o app mostra "Atualize o app". Dentro de uma versão suportada o contrato só cresce de forma aditiva; ao subir o mínimo, o código antigo é removido. Esta é a forma de manter "sem backward compat" (AGENTS.md) com binários antigos instalados nos aparelhos.

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| Repositório separado `the-self-map-app` | O pacote compartilhado vira publicação privada (GitHub Packages) ou cópia; a detecção de crise duplicada diverge; todo contrato muda em dois PRs. Fica como **plano B** se o spike A0-g falhar |
| Mover a web para `apps/web` | Quebra o diretório raiz da Vercel, o fluxo do Lovable e todos os caminhos dos docs e das migrations, sem ganho |
| Turborepo ou Nx | Três pacotes não justificam orquestrador de tarefas (YAGNI); filtros do pnpm bastam |
| Compartilhar código por importação relativa (`../../src`) | Acopla o Metro à árvore da web e ao alias `@/`, e puxa dependência de servidor para o bundle do app |
| Reaproveitar a web como WebView | Não dá voz em tempo real nem microfone confiáveis; reprovação provável na Apple (4.2, conteúdo de site empacotado) |

## Consequências
- (+) Uma fonte da verdade para crise, contratos e tokens; um PR atravessa servidor e app.
- (+) A web não muda de lugar nem de processo de deploy.
- (-) Um `pnpm-lock.yaml` com React da web (`^19.2`) e o React exato exigido pelo React Native; precisa de conferência de duplicatas e de `resolutions` no Metro. O Metro com pnpm (instalação isolada) é o ponto do spike A0-g; o fallback `node-linker=hoisted` é de escopo do workspace inteiro e por isso é um sinal para voltar ao plano B.
- (-) O Lovable pode regerar `package.json` ou o lockfile e desfazer o workspace. Mitigação: confirmar com o Jonatan se o Lovable segue em uso; se sim, restringi-lo a `src/` e rodar o spike antes de A1.
- (-) Mexer em `tsconfig`, ESLint e Prettier da raiz (alias do pacote, ignorar `apps/mobile`) exige autorização explícita do Jonatan, porque o ambiente bloqueia a edição desses arquivos.
- (-) O contrato com binários antigos passa a existir; o `426` e `MIN_SUPPORTED_APP_VERSION` são o custo.
- Detalhes: `docs/arquitetura/09-plano-app-nativo.md`, seção 3.
