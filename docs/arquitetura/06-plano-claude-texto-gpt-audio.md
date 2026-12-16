# 06 - Plano: Claude Opus 5.5 para todo texto, GPT só para áudio e embeddings

Data: 2026-12-09 | Base: `main` em `6f24d75` | Autor: architect | Status: proposto, aguardando as decisões da seção 12. Complementa `04-plano-admin-agente.md` e `05-plano-whatsapp-treinamento.md` (a decisão D-W9 do 05, "áudio recebido fora do MVP", é substituída pela seção 7 deste plano). Registra a decisão em `docs/adr/0010-claude-para-texto-openai-para-audio-e-embeddings.md`.

Este documento é um plano. Não implementa nada.

## 1. Contexto e decisões já tomadas pelo dono do produto

| # | Decisão (fixa) |
|---|---|
| 1 | Todo texto vira `claude-opus-5-5`: resposta do agente no WhatsApp, chat de teste do admin e descrição/OCR de imagem da base de conhecimento |
| 2 | GPT só para áudio: `gpt-transcribe` (já usado no vídeo da base de conhecimento) e, novo, o áudio que o cliente manda no WhatsApp. O Claude responde por texto, sem voz |
| 3 | Embeddings continuam na OpenAI (`text-embedding-3-small`): a Anthropic não tem embeddings. Dimensão do vetor e dados já gravados não mudam |

Hoje o áudio recebido é ignorado (`reply.server.ts:180`, aviso `UNSUPPORTED_MEDIA_NOTICE`) e o texto roda em `gpt-5.4-mini|gpt-5.4|gpt-5.5` pelo provider `@ai-sdk/openai`.

## 2. Fontes verificadas (lidas em 2026-12-09, não de memória)

| Fonte | O que confirma |
|---|---|
| Código do repositório (`chat-handler.server.ts`, `generate-reply.server.ts`, `reply.server.ts`, `graph-client.server.ts`, `payload.ts`, `extract-*.server.ts`, `search.server.ts`, `src/integrations/ai/*`) | Pontos de uso de modelo; só 3 arquivos chamam o modelo de texto (`chat-handler`, `generate-reply`, `extract-image`) e todos passam por `provider.server.ts`; o histórico do admin é salvo como `parts` de UIMessage; o do WhatsApp vira `ChatTurn[]` de texto puro |
| `supabase/migrations/20261127000100_ai_agent_core.sql` e `20261202000100_ai_agent_identity.sql` | `ai_agent_versions_guard` bloqueia mudar `model` e `max_output_tokens` fora de `draft`; há `check (max_output_tokens between 100 and 4000)`; o trigger de auditoria `audit_ai_agent_versions` dispara em update |
| `supabase/migrations/20261202000300_whatsapp.sql` | `whatsapp_messages.body` tem `check <= 4096`; `service_role` só atualiza `wamid, status, error_code, wa_timestamp`; `kind` já aceita `'audio'` |
| `@ai-sdk/anthropic` (baixei os tarballs com `npm pack` numa pasta temporária; nada foi instalado no repo). Leitura completa da `4.0.118`; na `4.0.110` conferi catálogo, `fallbacks: 'default'`, `cacheControl` e `forcedToolUse` | Trazem `claude-opus-5-5` no catálogo (`thinking.modes: ["adaptive"]`, `canBeDisabled: false`, `sampling: false`, `forcedToolUse: false`), opção `effort`, `fallbacks: 'default'` (beta adicionado sozinho), `cacheControl` de topo (cache automático), `refusal` mapeado para `finishReason: 'content-filter'` com `providerMetadata.anthropic.stopDetails`, `thinking` ausente vira adaptive |
| `npm view` das dependências | `ai@7.0.183` e `@ai-sdk/openai@4.0.125` usam `@ai-sdk/provider@4.0.39` e `provider-utils@5.0.85`. `@ai-sdk/anthropic@4.0.110` usa exatamente essas duas; as versões 4.0.114 em diante exigem `provider@4.0.40`, o que duplicaria os pacotes base no `node_modules`. `@anthropic-ai/sdk` está em `1.18.0` |
| `node_modules/ai/docs` (v7) | `toUIMessageStream` aceita `sendReasoning: false` e `onEnd` recebe `finishReason`; `transcribe` devolve `durationInSeconds` |
| Briefing do dono + guia da Claude API | Restrições do Opus 5.5 da seção 5.1 |

Não verificado (vira spike na seção 11): comportamento real do `gpt-transcribe` com ogg/opus de WhatsApp; formato exato da resposta da Graph API para mídia na conta do cliente; mínimo de tokens para o cache do Opus 5.5 pegar; preço do `gpt-transcribe`.

## 3. Escolha do SDK

### 3.1 Comparação

| Critério | (a) `@anthropic-ai/sdk` oficial | (b) `@ai-sdk/anthropic` mantendo o AI SDK |
|---|---|---|
| Arquivos a reescrever | `chat-handler.server.ts` (349 linhas), `generate-reply.server.ts` (115), `extract-image.server.ts` (33), `search.server.ts` (64), `lead-tools.server.ts` (225), porta `lead-tools-port.ts`, mais testes | `provider.server.ts` (19 linhas) vira `text.server.ts`; 3 pontos de chamada ganham um objeto de opções |
| Loop de tools | Escrever o loop (ou usar `toolRunner` beta) e redeclarar as 4 tools em JSON Schema; o contrato `LeadToolsFactory` (ADR 0009) deixa de devolver `tool()` do AI SDK e muda para `crm` e `agent` | Intocado: `tool()`, `stopWhen: isStepCount`, `execute` seguem iguais |
| Stream para o `useChat` | O `useChat` fala o protocolo de UIMessage stream do AI SDK. Teria de converter eventos SSE da Anthropic em `text-start/delta/end`, `tool-input-*`, `tool-output-*`, `error`, `finish` à mão, e converter `ai_messages.parts` (UIMessage) em `MessageParam` do Claude (pareamento `tool_use`/`tool_result`). O pacote `ai` continuaria no projeto só para tipos e `createUIMessageStream` | Já pronto: `streamText` -> `toUIMessageStream` |
| Histórico salvo | Conversor próprio ida e volta; qualquer bug corrompe `ai_messages` | Sem mudança |
| Dois paradigmas no mesmo servidor | Sim: texto no SDK da Anthropic, transcrição e embeddings no AI SDK (`transcribe`, `embed`, `embedMany` não têm equivalente na Anthropic), dois mapeamentos de uso e dois modelos de erro | Um só |
| Recursos do Opus 5.5 | Acesso imediato a tudo (betas por header) | Verificado no pacote: `effort`, adaptive, `fallbacks: 'default'`, cache de topo, refusal como `content-filter` + `stopDetails`, `usage.iterations`. Recursos betas novos chegam com atraso de releases |
| Custo estimado | 5 a 8 dias de dev-fullstack + risco no streaming | 0,5 a 1 dia para a troca de provider |
| Dependência nova | `@anthropic-ai/sdk@1.18.0` | `@ai-sdk/anthropic@4.0.110` |

As estimativas de dias são minhas, para o time de 1 dev-fullstack, incluindo testes.

### 3.2 Recomendação: (b), `@ai-sdk/anthropic@4.0.110`, versão exata

Motivos, em ordem de peso:

1. **O projeto inteiro é montado no AI SDK e o limite dele é a UI.** `useChat`, `UIMessage`, `validateUIMessages`, `convertToModelMessages`, `isStepCount` e o formato salvo em `ai_messages.parts` dependem do pacote `ai`. Trocar só a chamada ao modelo para o SDK oficial não elimina o AI SDK (ele fica por causa da UI, da transcrição e dos embeddings); só adiciona um segundo caminho, um conversor de mensagens e um adaptador de stream que precisam de manutenção própria. Isso contraria "reusar dependências existentes", "simplicidade first" e "libs consolidadas" do `AGENTS.md`.
2. **O provider não é um shim de compatibilidade com a OpenAI.** Ele fala a Messages API nativa da Anthropic e, no pacote que li, cobre as restrições do Opus 5.5 (seção 5.1). O ponto da orientação da Anthropic ("nada de shims compatíveis com a OpenAI") continua respeitado.
3. **Custo de 1 dia contra 5 a 8**, sem tocar a porta de tools do ADR 0009.
4. **Fixar `4.0.110`** em vez de `latest`: alinha `provider@4.0.39` e `provider-utils@5.0.85` com o `ai@7.0.183` já instalado (zero pacotes base duplicados) e já traz `claude-opus-5-5` e `fallbacks: 'default'`. Atualizar de forma deliberada, junto com `ai`, como o projeto já faz com TanStack.

Isto é uma **exceção consciente** ao caminho padrão da Anthropic (SDK oficial). O que se perde: acesso no mesmo dia a betas novos (compaction, task budgets, threads) e controle fino de eventos de stream. Nada disso é necessário agora.

Gatilho para reavaliar (e migrar para o SDK oficial): o provider deixar de expor algo de que o agente passe a depender (por exemplo uma beta de segurança obrigatória) ou um bug aberto de stream/refusal sem correção em duas semanas. Como a porta das tools e o formato de stream são do AI SDK, essa migração futura custa o mesmo que o item (a) hoje; por isso a decisão está registrada no ADR 0010 com este gatilho, e `text.server.ts` é o único arquivo que importa `@ai-sdk/anthropic`.

## 4. Camada `src/integrations/ai/`: separação por provedor e por função

```
src/integrations/ai/
├── models.ts            # ids por função (texto = Claude; transcrição e embedding = OpenAI)
├── env.server.ts        # getAnthropicEnv, getOpenAiEnv, getAiEnv (política: effort e limite diário)
├── text.server.ts       # ÚNICO que importa @ai-sdk/anthropic: textModel(), textProviderOptions()
├── openai.server.ts     # ÚNICO que importa @ai-sdk/openai: embeddingModel(), transcriptionModel()
├── transcribe.server.ts # transcribeAudio(): usado pelo vídeo da base e pelo áudio do WhatsApp
├── pricing.ts           # MODEL_PRICES (Opus 5.5) + custo de transcrição por minuto
└── usage.server.ts      # recordUsage (ganha audio_seconds)
```

`provider.server.ts` é removido (sem alias de compatibilidade). Quem importava `chatModel` passa a importar `textModel`.

### 4.1 `models.ts`

| Símbolo | Antes | Depois |
|---|---|---|
| `CHAT_MODEL_IDS` / `ChatModelId` / `isChatModelId` | `gpt-5.4-mini`, `gpt-5.4`, `gpt-5.5` | `TEXT_MODEL_IDS = ["claude-opus-5-5"] as const` / `TextModelId` / `isTextModelId`. Renomear em todo o código, sem alias |
| (novo) `DEFAULT_TEXT_MODEL_ID` | n/a | `"claude-opus-5-5"`. Substitui `AI_DEFAULT_CHAT_MODEL` e `STARTER_MODEL = CHAT_MODEL_IDS[0]` |
| `VISION_MODEL_ID` | `gpt-5.4-mini` | `DEFAULT_TEXT_MODEL_ID` (imagem usa o mesmo Claude) |
| `EMBEDDING_MODEL_ID`, `TRANSCRIPTION_MODEL_ID` | OpenAI | Iguais, agora comentados como "OpenAI, restrito a estas duas funções" |

A lista tem um id só, mas a coluna `ai_agent_versions.model` e a lista continuam existindo: cada versão registra o modelo que a gerou, e trocar de modelo no futuro é editar um arquivo e uma migration de dados. O seletor de modelo do `version-editor.tsx` vira texto somente leitura ("Modelo: Claude Opus 5.5"): um `Select` de uma opção é UI enganosa. `updateDraftSchema.model` continua `z.enum(TEXT_MODEL_IDS)`.

### 4.2 `env.server.ts`

| Variável | Escopo | Regra |
|---|---|---|
| `ANTHROPIC_API_KEY` | Segredo, só servidor | Nova. `z.string().min(20)`. Lida só por `getAnthropicEnv()`, chamada por `text.server.ts`. Falha só quando chamada, nunca no import, como hoje |
| `OPENAI_API_KEY` | Segredo, só servidor | Continua. Lida só por `getOpenAiEnv()` (transcrição e embeddings). Hoje `getAiEnv()` exige a chave até para fluxos de texto; separar evita exigir a chave errada |
| `AI_TEXT_EFFORT` | Servidor | Nova. `z.enum(["low","medium","high"]).default("low")`. Vale para chat do admin e WhatsApp (mesmo valor nos dois, para o teste no admin refletir a produção) |
| `AI_DAILY_MESSAGE_LIMIT` | Servidor | Igual |
| `AI_DEFAULT_CHAT_MODEL` | n/a | **Removida** (um modelo só) |

Atualizar `.env.example`, a tabela de variáveis do `.claude/CLAUDE.md` (hoje sem nenhuma `AI_*` nem `OPENAI_API_KEY`: listar as quatro) e `env.server.test.ts`. A chave nova entra no projeto da Vercel antes do cutover (seção 11).

### 4.3 `text.server.ts`: contrato

```ts
export function textModel(id: TextModelId): LanguageModel
// Opções de provider padrão para toda chamada de texto
export function textProviderOptions(): { anthropic: AnthropicLanguageModelOptions }
// Função pura, testável sem env: monta o objeto a partir do effort
export function buildTextProviderOptions(effort: TextEffort): { anthropic: AnthropicLanguageModelOptions }
```

`buildTextProviderOptions` devolve exatamente `{ effort, fallbacks: "default", cacheControl: { type: "ephemeral" } }` e nada mais. Não passa `thinking`, `temperature`, `topP`, `topK`, `toolChoice` nem prefill. Cada chamada (`streamText`, `generateText` do WhatsApp, `generateText` da imagem) faz `providerOptions: textProviderOptions()`.

### 4.4 `pricing.ts`

| Item | Mudança |
|---|---|
| `MODEL_PRICES` | Passa de `Partial<Record<ChatModelId, ...>>` (vazio) para `Partial<Record<string, ModelPrice>>` com `"claude-opus-5-5": { input: 4, output: 20, cachedInput: 0.2 }` (US$ por 1M tokens, informado pelo dono) |
| Modelo de fallback | Não tem preço: `estimateCostUsd` devolve `null` ("custo indisponível", nunca zero). Ver 5.4 sobre registrar o modelo que de fato respondeu |
| Escrita de cache | O Claude cobra a escrita do cache acima da entrada normal; o `ai_usage` não tem coluna de escrita, então a escrita é cobrada como entrada comum na estimativa (subestima só a parte escrita). Aceito; coluna `cache_write_input_tokens` fica em "Depois" se a diferença importar |
| Transcrição | `TRANSCRIPTION_PRICE_PER_MINUTE_USD: number \| null = null` e `estimateTranscriptionCostUsd(seconds)` devolvendo `null` enquanto o preço não vier (D-2 do 04, seção 12) |
| Embeddings | Sem preço por enquanto (igual hoje); mesma pendência D-2 |

## 5. Texto com Claude Opus 5.5

### 5.1 Restrições do modelo e como o código as respeita

| Restrição | Como o plano respeita |
|---|---|
| Id exato `claude-opus-5-5`, sem data | `TEXT_MODEL_IDS`; a migration de dados grava esse id |
| Thinking não desliga; `budget_tokens` e `disabled` dão 400 | Não passar `thinking` (o provider manda adaptive). Teste garante que `buildTextProviderOptions` não tem a chave `thinking` |
| Profundidade por `output_config.effort`, padrão `medium` | Definido de forma explícita por `AI_TEXT_EFFORT`, padrão `low` (WhatsApp é conversa e a latência aparece para o cliente; custo de saída é US$ 20 por 1M, e o raciocínio conta como saída). Calibrar com a rodada da seção 11 e subir para `medium` se as tools do lead (`crm`) errarem |
| `temperature`, `top_p`, `top_k` dão 400 | O código atual não passa nenhum; teste de regressão impede que alguém adicione |
| Prefill de assistant dá 400 | Ver 5.3: a última mensagem enviada precisa ser do usuário |
| `tool_choice` forçado dá 400 | Nenhuma tool usa `toolChoice`; o padrão do AI SDK é `auto`. Teste proíbe `toolChoice` |
| `stop_reason: "refusal"` com HTTP 200 | Seção 5.4 |
| Fallback no servidor | `fallbacks: "default"` (o provider adiciona o beta `server-side-fallback-2026-07-01`). Ativado por padrão, como a Anthropic recomenda; informado ao dono (seção 12) |
| Cache de prompt | `cacheControl` de topo + ordem estável (5.5) |
| Chave nova | Seção 4.2 |

### 5.2 `max_output_tokens` passa a incluir o raciocínio

O `max_tokens` da Anthropic limita **raciocínio mais resposta**. Hoje a coluna vale 100 a 4000 e o padrão é 800. Com o raciocínio sempre ligado, 800 pode ser consumido quase todo pelo pensamento e a resposta sair cortada ou vazia (`finishReason: "length"`).

| Ação | Onde |
|---|---|
| Faixa nova `between 1024 and 16000`, padrão 4000; valores existentes sobem para `greatest(valor, 4000)` | Migration (seção 6) |
| `MIN_OUTPUT_TOKENS = 1024`, `MAX_OUTPUT_TOKENS = 16000`, `STARTER_MAX_OUTPUT_TOKENS = 4000` | `schemas.ts`, `starter-version.ts` |
| Rótulo do campo no editor: "Limite total de saída (inclui o raciocínio do modelo)" | `version-editor.tsx` |
| O tamanho da resposta visível é controlado pela persona e pelo bloco de canal (WhatsApp já divide mensagens longas), não por esse limite | sem mudança de código |
| `finishReason === "length"`: no WhatsApp, texto vazio é erro (já existe o `throw` de resposta vazia); texto parcial é enviado e o `ai_usage` leva `error_code = "truncated"`. No admin, aparece o texto parcial e o erro habitual | `generate-reply.server.ts`, `chat-handler.server.ts` |

### 5.3 Histórico enviado ao modelo

O Claude é mais rígido que o GPT com a forma da conversa. Dois defeitos reais no código atual:

| Problema | Onde acontece | Correção |
|---|---|---|
| A primeira mensagem tem de ser do usuário. `listRecentMessages(20)` (WhatsApp) e `loadHistory` (limite 30, admin) são janelas deslizantes e podem começar numa resposta do agente | `reply.server.ts` `toTurns`, `chat-handler.server.ts` `loadHistory` | Função pura nova `normalizeTurns` em `src/features/agent/domain/` que descarta assistants do começo e devolve `[]` se a última não for do usuário (última de assistant seria prefill, 400). Quem chama trata `[]` como erro de contrato (nunca chama o modelo) |
| Blocos de raciocínio salvos no `ai_messages.parts` seriam reenviados nos turnos seguintes; com a janela deslizante o prefixo muda a cada turno e o Opus 5.5 liga os blocos de raciocínio ao modelo e à conversa que os gerou | `chat-handler.server.ts` | `toUIMessageStream({ sendReasoning: false })` (nada chega ao cliente nem ao banco) e, por defesa, `loadHistory` filtra `reasoning` dos `parts` antes de `convertToModelMessages`. O WhatsApp já reenvia só texto |

### 5.4 Refusal, erros e timeouts

**Contrato de recusa.** `finishReason === "content-filter"` é recusa (o provider mapeia `refusal` para isso; detalhes em `providerMetadata.anthropic.stopDetails`, só para log, nunca para o cliente). Com `fallbacks: "default"` a maioria das recusas é reroteada no servidor e o resultado final já é a resposta; só a recusa da cadeia inteira chega ao código.

| Situação | Chat do admin (`useChat`) | WhatsApp |
|---|---|---|
| Recusa final, sem texto | Nenhum balão vazio e nada salvo (`persistReply` já ignora resposta sem conteúdo). O stream termina com um chunk `error` e a mensagem "O agente não pôde responder a essa mensagem. Reformule ou tente de novo.". O `useChat` vai a `status: "error"` e o alerta que já existe aparece com o botão "Tentar de novo" (`regenerate`) | `generate` devolve `{ kind: "refused" }`. O job envia o aviso fixo `REFUSAL_NOTICE` e marca a entrada como `read`. **Não** relança (repetir a mesma entrada seria gasto sem ganho) |
| Recusa depois de texto parcial | `onEnd` recebe `finishReason`; com `content-filter`, `persistReply` não salva o parcial; o alerta aparece | Texto parcial descartado; mesmo aviso |
| `ai_usage` | `status: "error"`, `error_code: "refusal"`, com tokens (a chamada foi cobrada) | Igual |
| Modelo que respondeu | `model` grava `response.modelId` real; se um fallback respondeu, o custo fica `null` (sem preço). Detectar fallback por `providerMetadata.anthropic.iterations` com `fallback_message` e registrar `error_code` vazio (não é erro) | Igual |
| Erro do provedor (429, 5xx, rede) | Como hoje: `onError` -> mensagem genérica, `ai_usage` `error` com `error_code: "provider_error"` | Como hoje: relança, o Inngest tenta 2 vezes mais. `error_code` passa a distinguir `timeout` (`TimeoutError`) de `provider_error` |

`generate` troca o retorno de `string | null` por `GenerateResult = { kind: "text"; text: string } | { kind: "refused" } | { kind: "no_active_version" }`. `ReplyOutcome.skipped.reason` ganha `"refused"`.

**Timeouts.** `GENERATION_TIMEOUT_MS` do WhatsApp continua 90 s por geração (a função da Vercel tem `maxDuration: 300`, `vite.config.ts`). Orçamento do job de áudio: Graph (metadados 15 s + download 30 s) + transcrição 60 s + geração 90 s = 195 s no pior caso, com folga abaixo de 300 s. O chat do admin segue sem `abortSignal` de propósito (a resposta termina e é salva mesmo com a aba fechada). O indicador de "digitando" da Meta dura 25 s: respostas do Opus com tools podem passá-lo; aceito, o cliente já vê "lida".

### 5.5 Cache de prompt

`cacheControl: { type: "ephemeral" }` de topo cacheia o prefixo estável. Ordem de renderização da API: `tools`, depois `system`, depois mensagens. `buildInstructions` já coloca persona, identidade e piso antes de canal e `leadFlow`; manter assim (teste de ordem em `build-instructions.test.ts`).

Riscos de invalidação a medir (campo `cached_input_tokens` do `ai_usage` já existe): o conjunto de tools do lead muda por etapa e o `leadFlow` muda por lead; se `cache_read_input_tokens` ficar perto de zero no WhatsApp, avaliar mover o bloco variável para depois do ponto de cache. Medir no spike S1 antes do cutover. O mínimo de tokens para o cache pegar no Opus 5.5 não foi verificado; a persona de até 32 000 caracteres costuma passar.

### 5.6 Imagem da base de conhecimento

| Item | Mudança |
|---|---|
| `describeImage` | `model: textModel(VISION_MODEL_ID)` + `textProviderOptions()` com effort `low` fixo (OCR e descrição não pedem raciocínio profundo, e a ingestão não é sensível a latência) |
| Limite de arquivo | `upload-validation.ts` aceita imagem de até 10 MB; a API da Anthropic recusa imagem acima de 5 MB. Baixar o teto para 5 MB e ajustar a mensagem ao usuário. Conferir também o limite de dimensões na doc da Anthropic na hora de implementar |
| Registro de uso | `feature: "vision"`, `model: VISION_MODEL_ID` (continua) |
| Custo | Opus 5.5 (US$ 4 / 20) é bem mais caro que o `mini` para OCR. Decisão do dono já tomada (todo texto no Opus); registrado em 12 como informação |

## 6. Migração de dados (especificação para a `data-engineer`)

Duas migrations para respeitar a "evolução em camadas": a 1 destrava o texto; a 2 só é necessária para o áudio. Nome sugerido; a `data-engineer` confere a data e a ordem contra a pasta.

### 6.1 `20261209000100_ai_text_claude.sql`

| Passo | Detalhe |
|---|---|
| Contexto | `ai_agent_versions_guard` lança `ai_agent_version_immutable` ao mudar `model`/`max_output_tokens` fora de `draft`, e a versão ativa tem `gpt-*`. As versões arquivadas voltam a ser ativas por `ai_publish_agent_version`, então também precisam de um modelo que o código aceite |
| 1 | `alter table public.ai_agent_versions disable trigger ai_agent_versions_guard;` (não usar `session_replication_role = replica`: desligaria também o `audit_ai_agent_versions`, e queremos o registro da migração no `audit_log`) |
| 2 | Trocar o `check` de `max_output_tokens`: `drop constraint` (confirmar o nome gerado, provavelmente `ai_agent_versions_max_output_tokens_check`), `update ... set max_output_tokens = greatest(max_output_tokens, 4000)` e `add constraint ... check (max_output_tokens between 1024 and 16000)`; `alter column max_output_tokens set default 4000` |
| 3 | `update public.ai_agent_versions set model = 'claude-opus-5-5' where model <> 'claude-opus-5-5';` em todas as linhas (draft, active e archived), numa transação |
| 4 | `alter table public.ai_agent_versions enable trigger ai_agent_versions_guard;` (na mesma transação, para nunca ficar desligado) |
| Sem constraint de lista de modelos | A lista vive em `models.ts` (única fonte, validada pelo Zod na escrita e por `isTextModelId` na leitura). Evita acoplar o banco a um nome de modelo |
| Histórico preservado | `ai_usage.model` guarda o modelo realmente usado em cada chamada; a reescrita do snapshot não apaga essa verdade |
| Teste SQL | Em `supabase/tests/ai_core_rls.test.sql`: nenhuma linha com `model <> 'claude-opus-5-5'`; o trigger está habilitado depois (`tgenabled = 'O'`); update de `model` numa versão ativa por usuário comum continua falhando; faixa nova de `max_output_tokens` |
| Tipos | Regenerar `src/integrations/supabase/types.ts` (gerado, não editar à mão) |

Alternativa descartada: criar novas versões clonadas com o modelo novo. Deixaria a versão ativa e o histórico de conversas apontando para versões "gpt" mortas, exigiria publicar de novo e duplicaria snapshots sem ganho.

### 6.2 `20261209000200_whatsapp_audio.sql`

| Passo | Detalhe |
|---|---|
| `whatsapp_messages.media_id` | `text`, `check (media_id is null or char_length(media_id) <= 200)`. Id da mídia da Meta, vindo do webhook; é o que o job precisa para baixar depois |
| `whatsapp_messages.media_mime_type` | `text`, `check (... <= 100)` |
| `body` | Trocar `check (body is null or char_length(body) <= 4096)` por `<= 12000` (transcrição de áudio de alguns minutos passa de 4096 caracteres). O app trunca a transcrição em 12 000 com o sufixo `[...]` |
| Grants | `grant update (body) on whatsapp_messages to service_role` (hoje só `wamid, status, error_code, wa_timestamp`). A escrita é "uma vez só": o app atualiza com `where kind = 'audio' and body is null` |
| `ai_usage.audio_seconds` | `integer`, `check (audio_seconds is null or audio_seconds >= 0)`. Base para o custo de transcrição por minuto. `feature = 'transcription'` já é permitida; `whatsapp_conversation_id` já existe |
| Sem coluna de transcrição separada | `kind = 'audio'` com `body` preenchido já significa "texto vindo de transcrição". A thread do CRM e o histórico do modelo lêem `body` sem mudança |
| Áudio não é guardado | Os bytes ficam só em memória durante o job. Só o texto vai ao banco (minimização de dado de voz) |
| Teste SQL | `whatsapp_rls.test.sql`: `service_role` atualiza `body`; `authenticated` não; colunas novas aceitam nulo; `check` de 12 000 |

## 7. Áudio recebido no WhatsApp

### 7.1 Fluxo

Roda dentro do job Inngest que já existe (`whatsapp/reply`, concurrency 1 por conversa, `retries: 2`), depois do gate e antes de gerar.

```
Meta ---webhook--> handleMessage: grava whatsapp_messages (kind audio, body null, media_id, mime) e enfileira
                                        |
                              Inngest: processInboundMessage(messageId)
                                        |
    ignora/skip se: não 'received', órfã 'pending', conexão/agente/allowlist/pausa/opt-out  (getSkipReason com limite diário infinito)
                                        |  sem custo gasto até aqui
        teto diário de áudios do contato atingido? ----sim----> skip 'audio_limit' (sem transcrever)
                                        |
                           body já preenchido? ----sim----> pula para o fluxo normal (retry idempotente)
                                        |
        Graph GET /{media_id} (token do negócio) -> {url, mime_type, sha256, file_size}
        valida: mime suportado, file_size <= teto, host da url permitido
        Graph GET url (Authorization: Bearer) com teto de bytes em streaming + confere sha256
                                        |
        transcribeAudio(bytes) -> gpt-transcribe (languages ['pt']) -> {text, seconds}
        recordUsage(feature 'transcription', audio_seconds, whatsapp_conversation_id)
        UPDATE whatsapp_messages SET body = texto WHERE id = ? AND kind='audio' AND body IS NULL
                                        |
        texto = transcrição  ->  fluxo EXISTENTE sem mudança:
          crise (detectCrisisSignals) / SAIR-VOLTAR / gate completo (limite diário, etapa do lead) /
          AI_NOTICE / typing / generate (Claude) / envio por texto
```

### 7.2 Decisões do fluxo

| Tema | Decisão |
|---|---|
| Onde roda | No step `reply` existente, não em job novo. Motivo: o gate precisa vir antes (não gastar transcrição com contato pausado, em opt-out ou fora da allowlist) e o texto transcrito precisa passar pela detecção de crise e pelo SAIR/VOLTAR antes de qualquer resposta |
| Ordem do gate | 1) `getSkipReason` com `dailyLimit: Infinity` (tudo que a crise **não** atravessa: conexão, agente ligado, allowlist, pausa, opt-out). 2) teto de áudios. 3) transcrição. 4) o gate completo e o resto do fluxo **com o texto transcrito**, como hoje. Assim uma crise falada em áudio ainda ativa o fluxo de crise mesmo com o limite diário estourado ou em etapa silenciada |
| Opt-in por áudio | Contato em opt-out que manda áudio é ignorado sem transcrever (precisa escrever VOLTAR). Contato ativo que fala "sair" em áudio cai no SAIR normal depois da transcrição |
| Idempotência | `body` preenchido é o marcador: retry do Inngest vê o texto e não transcreve de novo (não cobra duas vezes). `UPDATE ... WHERE body IS NULL` impede sobrescrever. O `wamid` único e o `status = 'received'` seguem garantindo uma resposta por mensagem |
| Mídia da Meta | `GET https://graph.facebook.com/{versão}/{media_id}` com o token do negócio devolve `url`, `mime_type`, `sha256`, `file_size`; a `url` expira em cerca de 5 minutos, então baixar no mesmo job logo em seguida. O download também leva `Authorization: Bearer`. O token vem de `run.token` (já decifrado com `WHATSAPP_TOKEN_ENCRYPTION_KEY`) e **nunca** vai para log, erro ou evento |
| Cliente Graph | `graph-client.server.ts` ganha `getMediaInfo(mediaId, token)` e `downloadMedia({ url, token, maxBytes })`. O download envia o token só se `https` e o host terminar em um sufixo permitido (`fbsbx.com`, `fbcdn.net`, `facebook.com`, `whatsapp.net`; lista a confirmar no spike S3 com uma resposta real). Corta o stream ao passar de `maxBytes`. Confere `sha256` com `node:crypto` |
| Formatos | Nota de voz do WhatsApp é `audio/ogg; codecs=opus`, aceito pela OpenAI (a lista do 05 inclui `ogg`). Mapa de mime base: `audio/ogg`, `audio/mpeg`, `audio/mp4`. `audio/aac` e `audio/amr` não estão na lista da OpenAI: viram `unreadable` com aviso. Converter AMR/AAC com o ffmpeg que já existe no projeto fica em "Depois", se a métrica de falha pedir |
| Limite de tamanho | `MAX_AUDIO_BYTES = 1.5 MiB` (cerca de 10 minutos de nota de voz típica), verificado pelo `file_size` antes de baixar e durante o stream. Constante única, ajustável. A OpenAI aceita 25 MB; o teto é de custo e de duração. Maior que isso: aviso pedindo áudio mais curto ou texto |
| Duração | O webhook não informa a duração; o teto em bytes é o proxy. A duração real (`durationInSeconds` do `transcribe`) é gravada em `ai_usage.audio_seconds` |
| Teto por contato | `AUDIO_DAILY_CAP = 2 * WHATSAPP_CONTACT_DAILY_LIMIT` áudios transcritos por contato por dia (contados em `whatsapp_messages` com `kind = 'audio'` e `body` não nulo, desde `dailyWindowStart`). Limita o custo de quem manda muitos áudios depois de estourar o limite de respostas |
| Transcrição | `transcribeAudio({ bytes })` em `integrations/ai/transcribe.server.ts` (mesmo `transcribe` do AI SDK e `languages: ["pt"]` do vídeo). O vídeo da base passa a usá-la (some a duplicata `transcribeAudioPart`). Timeout 60 s. Transcrição com menos de 2 caracteres é "vazia" |
| Texto no modelo | Em `toTurns`, mensagem do cliente com `kind = "audio"` entra como `[Áudio transcrito] <texto>`, e o bloco de canal do WhatsApp (`build-instructions.ts`) ganha uma linha: áudios chegam transcritos automaticamente, podem ter erros de reconhecimento, responder por texto, sem dizer que ouviu. A detecção de crise roda no texto cru, sem o prefixo |
| O que gravar | Só a transcrição, em `body`. Sem o arquivo, sem a `url` da Meta, sem log de conteúdo. Logs levam só `code`, `name`, `kind` |
| Uso e custo | `recordUsage({ feature: "transcription", model: TRANSCRIPTION_MODEL_ID, whatsapp_conversation_id, audio_seconds, latency_ms, status })`, em sucesso e em erro. Custo = minutos x preço; sem preço no `pricing.ts`, aparece "custo indisponível" |
| Resposta | Sempre texto, pelo caminho atual (`splitForWhatsApp`, `sendTexts`). Sem TTS |
| Aviso de IA | O `AI_NOTICE` continua obrigatório antes da primeira resposta, inclusive se a primeira mensagem do contato for um áudio com falha: extrair `ensureAiNotice(run)` do código atual e usar nos dois caminhos |

### 7.3 Falhas e o que o cliente recebe

| Falha | Classe | O que acontece |
|---|---|---|
| Graph 429, 5xx, rede ou timeout; OpenAI 429, 5xx ou timeout | Transitória | Relança; o Inngest tenta de novo (o `body` ainda é nulo, retoma do início). Nada é enviado ao cliente |
| Graph 4xx (mídia expirada, sem permissão), `sha256` divergente, host fora da lista | Permanente | Aviso `AUDIO_UNREADABLE_NOTICE`; entrada `skipped` com `error_code = "audio_unreadable"` |
| Mime não suportado (`aac`, `amr`, outros) | Permanente | Igual |
| Acima de `MAX_AUDIO_BYTES` | Permanente | `AUDIO_TOO_LONG_NOTICE`; `skipped` com `audio_too_long` |
| OpenAI 400 (arquivo corrompido) ou transcrição vazia | Permanente | `AUDIO_UNREADABLE_NOTICE`; `skipped` com `audio_unreadable` |
| Teto diário de áudios | Controle | `skipped` com `audio_limit`, sem aviso (mesmo princípio do limite diário atual) |
| Falhas permanentes em contato em etapa silenciada (`handed_off`, `in_care`, `closed`) | Permanente | Sem aviso (o agente deve ficar calado); `skipped`. A transcrição ocorreu só para a crise poder atravessar |
| Retries do Inngest esgotados | Transitória esgotada | Hoje a entrada fica `received` sem resposta (já é assim para texto). Recomendado "Depois": handler `onFailure` do job que envia o aviso e marca `skipped`; confirmar a API do Inngest 4.27 antes |

Textos novos em `notices.ts` (rascunho pendente de aprovação, como o D-W6): `AUDIO_UNREADABLE_NOTICE` ("Não consegui ouvir esse áudio direito. Pode tentar de novo ou me escrever o que precisa?"), `AUDIO_TOO_LONG_NOTICE` ("Esse áudio ficou longo demais para eu ouvir. Pode mandar um mais curto ou escrever?"), `REFUSAL_NOTICE` ("Não consegui responder a isso por aqui. Pode reformular ou escrever de outro jeito?") e `UNSUPPORTED_MEDIA_NOTICE` atualizado para "só consigo ler texto e ouvir áudio" (imagem e demais tipos seguem sem suporte, com a dedupe de 24 h atual).

### 7.4 Webhook

`payload.ts`: `messageSchema` ganha `audio: loose({ id: optStr, mime_type: optStr, voice: z.boolean().optional() }).optional()`; `InboundMessage` ganha `media: { id: string; mimeType: string | null } | null`; `kindOf` devolve `"audio"` só quando há `audio.id` (áudio sem id vira `other`). `handle-webhook.server.ts`, `NewMessage` e `supabase-store.server.ts` persistem `media_id` e `media_mime_type`. `StoredMessage` ganha `mediaId` e `mediaMimeType`. `ReplyDeps` ganha `transcribe` e `graph` passa a incluir `getMediaInfo` e `downloadMedia` no `Pick`.

## 8. Estrutura de arquivos afetados

| Arquivo | Ação | Resumo |
|---|---|---|
| `package.json`, `pnpm-lock.yaml` | Editado | `pnpm add -E @ai-sdk/anthropic@4.0.110` |
| `src/integrations/ai/models.ts` | Editado | Seção 4.1 |
| `src/integrations/ai/env.server.ts` (+ teste) | Editado | Seção 4.2 |
| `src/integrations/ai/provider.server.ts` | Removido | Dividido em `text.server.ts` e `openai.server.ts` |
| `src/integrations/ai/text.server.ts` (+ teste) | Novo | Seção 4.3 |
| `src/integrations/ai/openai.server.ts` | Novo | `embeddingModel`, `transcriptionModel` |
| `src/integrations/ai/transcribe.server.ts` (+ teste) | Novo | `transcribeAudio`, `TranscriptionError` com `permanent` |
| `src/integrations/ai/pricing.ts` (+ teste) | Editado | Seção 4.4 |
| `src/integrations/ai/usage.server.ts` | Editado | Aceita `audio_seconds` (vem do tipo gerado) |
| `src/features/agent/chat-handler.server.ts` | Editado | `textModel`, opções, `sendReasoning: false`, filtro de `reasoning`, `normalizeTurns`, recusa |
| `src/features/agent/whatsapp/generate-reply.server.ts` | Editado | `textModel`, opções, `GenerateResult`, recusa, `error_code` de timeout |
| `src/features/agent/whatsapp/reply.server.ts` (+ teste) | Editado | Fluxo de áudio (7.1), `normalizeTurns`, `[Áudio transcrito]`, `REFUSAL_NOTICE`, `ensureAiNotice` |
| `src/features/agent/whatsapp/graph-client.server.ts` (+ teste) | Editado | `getMediaInfo`, `downloadMedia` |
| `src/features/agent/whatsapp/store.ts`, `supabase-store.server.ts`, `testing/in-memory-store.ts` | Editado | `mediaId`, `mediaMimeType`, `setAudioTranscript`, `countTranscribedAudioSince` |
| `src/features/agent/domain/whatsapp/payload.ts`, `handle-webhook.server.ts` (+ testes) | Editado | Seção 7.4 |
| `src/features/agent/domain/whatsapp/notices.ts` | Editado | Textos novos |
| `src/features/agent/domain/normalize-turns.ts` (+ teste) | Novo | Seção 5.3 |
| `src/features/agent/domain/build-instructions.ts` (+ teste) | Editado | Linha de áudio no bloco do WhatsApp |
| `src/features/agent/knowledge/extract-image.server.ts` | Editado | Seção 5.6 |
| `src/features/agent/knowledge/extract-video.server.ts` | Editado | Passa a chamar `transcribeAudio` |
| `src/features/agent/knowledge/search.server.ts`, `ingest-document.server.ts` | Editado | Imports (`embeddingModel` de `openai.server`) e `VISION_MODEL_ID` |
| `src/features/agent/domain/upload-validation.ts` (+ teste) | Editado | Imagem até 5 MB |
| `src/features/agent/schemas.ts`, `domain/starter-version.ts`, testes | Editado | `TEXT_MODEL_IDS`, faixa de tokens |
| `src/features/agent/components/training/version-editor.tsx` | Editado | Modelo somente leitura; rótulo do limite de saída |
| `src/features/agent/components/whatsapp/inbox-thread.tsx` | Editado | Mensagem de áudio com `body` mostra o rótulo "Áudio transcrito" |
| `.env.example`, `.claude/CLAUDE.md` | Editado | Variáveis da seção 4.2 |
| `docs/adr/0008-...` | Editado (1 linha) | "Itens 2, 6 e 7 atualizados pelo ADR 0010" |
| `supabase/migrations/*`, `supabase/tests/*`, `src/integrations/supabase/types.ts` | `data-engineer` | Seção 6 |

## 9. Testes (Vitest, salvo indicação)

Nenhum teste de CI chama API real. A Meta, a OpenAI e a Anthropic entram por fakes e pelos `Mock*` do AI SDK ou `vi.mock`.

| Área | Casos |
|---|---|
| `env.server` | `getAnthropicEnv` sem chave nomeia a variável; `getOpenAiEnv` idem; `AI_TEXT_EFFORT` padrão `low` e rejeita valor fora da lista; texto não exige `OPENAI_API_KEY` |
| `text.server` | `buildTextProviderOptions` tem `effort`, `fallbacks: "default"`, `cacheControl` e **não tem** `thinking`, `temperature`, `topP`, `topK`, `toolChoice` (regressão de 400) |
| `pricing` | Opus 5.5 com e sem cache; modelo sem preço devolve `null`; transcrição `null` sem preço e correta com preço |
| `schemas` e `version-row` | Aceita `claude-opus-5-5`, rejeita `gpt-*`; faixa 1024 a 16000 |
| `normalize-turns` | Descarta assistants iniciais; `[]` se a última é do assistente; lista vazia; só mensagens do usuário passam intactas |
| `generate-reply` | `content-filter` vira `{ kind: "refused" }` e grava `ai_usage` `error/refusal`; texto vazio com `length` lança; id de modelo desconhecido lança; timeout grava `timeout` |
| `chat-handler` (hoje sem teste: extrair e testar as funções puras) | Recusa não salva resposta vazia nem parcial; `reasoning` é filtrado do histórico; estouro de limite diário e crise seguem iguais |
| `reply.server` (acrescentar ao arquivo atual) | Áudio feliz: baixa, transcreve, grava `body`, gera com o texto, responde por texto; áudio que cairia no gate não transcreve (nenhuma chamada ao fake); transcrição de crise aciona o fluxo de crise sem chamar o modelo, mesmo com limite diário estourado; retry com `body` já gravado não transcreve de novo; falha permanente envia aviso e marca `skipped`; falha transitória relança sem marcar; etapa silenciada não recebe aviso; teto diário de áudios; recusa envia `REFUSAL_NOTICE` e não relança; imagem continua com o aviso novo e a dedupe de 24 h; primeiro contato por áudio com falha envia o `AI_NOTICE` antes do aviso |
| `graph-client` | `getMediaInfo` (parse, 4xx); `downloadMedia` (cabeçalho `Authorization`, corta acima de `maxBytes` por `content-length` e por stream, host fora da lista não recebe o token, `sha256` divergente, timeout, token ausente de mensagens de erro) |
| `payload` e `handle-webhook` | Áudio e nota de voz entram com `media`; áudio sem id vira `other`; `media_id` persistido |
| `transcribe.server` | `transcribe` mockado: devolve texto e segundos; vazio vira `permanent`; 5xx/429/timeout viram transitório; 400 vira permanente |
| `upload-validation` | Imagem de 5 MB passa, acima não |
| SQL (`supabase/tests`) | Seção 6 |
| Manual (qa-engineer) | Spikes S1 a S3 e a rodada de calibração da seção 11 |

## 10. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R1 | Raciocínio consome o `max_tokens` e a resposta vem vazia ou cortada | Faixa nova de 1024 a 16000, padrão 4000 (5.2); `effort: low`; tratamento de `length` |
| R2 | Histórico começando em assistant ou terminando em assistant derruba a chamada com 400 | `normalizeTurns` com teste (5.3) |
| R3 | Persona e instruções foram escritas e testadas com GPT; o Claude pode soar diferente e seguir o bloco de lead de outro jeito | Rodada de calibração no playground antes de religar o agente (seção 11); persona não muda na migration |
| R4 | Cache de prompt não pega (tools e `leadFlow` variam por etapa) e o custo sobe | Spike S1 mede `cache_read_input_tokens`; reordenar se preciso (5.5) |
| R5 | Latência do Opus passa dos 25 s do "digitando" | `effort: low`; aceito; medir `latency_ms` na primeira semana |
| R6 | Recusa/fallback: o modelo de fallback tem preço e comportamento próprios | `fallbacks: "default"` informado ao dono; `ai_usage.model` grava o modelo real; custo `null` sem preço |
| R7 | Imagem entre 5 e 10 MB, hoje aceita, falharia na Anthropic | Teto de 5 MB (5.6) |
| R8 | `gpt-transcribe` com ogg/opus do WhatsApp não validado | Spike S2 com áudio real antes da Onda de áudio; sem sucesso, converter com o ffmpeg do projeto |
| R9 | Resposta da Graph para mídia diferente do esperado (host, cabeçalhos, expiração) ou conta em coexistência com comportamento próprio | Spike S3 no número de teste; a lista de hosts sai da resposta real |
| R10 | Detecção de crise foi escrita para texto digitado; fala transcrita tem outro vocabulário | Casos de teste com transcrições; revisar `crisis.ts` com Samira antes de ligar o áudio em produção |
| R11 | Transcrição inventa texto em silêncio/ruído | Transcrição curta é tratada como vazia; o aviso pede para repetir; acompanhar a taxa |
| R12 | LGPD: voz e conteúdo de saúde emocional passam por dois provedores nos EUA (Anthropic e OpenAI) | Seção 12, item 4; aviso de IA atualizado; áudio não é guardado |
| R13 | Custo: Opus 5.5 é mais caro que o modelo atual. Ordem de grandeza, a validar no `ai_usage` da primeira semana: persona de uns 6 000 tokens em cache (US$ 0,0012), 3 000 tokens novos de entrada (US$ 0,012) e cerca de 1 000 tokens de saída com raciocínio (US$ 0,02), ou seja, em torno de US$ 0,03 a 0,10 por resposta (com tools, mais passos) | `AI_DAILY_MESSAGE_LIMIT` e `WHATSAPP_CONTACT_DAILY_LIMIT` seguem como teto; relatório de custo quando o preço da transcrição vier |
| R14 | Rate limit de uma conta nova da Anthropic | Conferir o tier no console antes do cutover; o Inngest já reenvia |
| R15 | Janela entre aplicar a migration e publicar o código: o app antigo não aceita `claude-opus-5-5` e o novo não aceita `gpt-*` | Procedimento de cutover (seção 11) |
| R16 | Versões duplicadas de `@ai-sdk/provider` | Fixar `4.0.110` (seção 3.2) e conferir `pnpm why @ai-sdk/provider` |

## 11. Divisão do trabalho, ordem e entrega em camadas

### 11.1 Camadas

| Camada | Entrega | Critério de pronto |
|---|---|---|
| M1 | Texto 100% Claude: chat do admin, WhatsApp e imagem da base | Conversa no playground e no número de teste responde pelo Opus; `ai_usage` mostra `claude-opus-5-5`, tokens e cache; recusa tratada |
| M2 | Áudio do WhatsApp, sobre o M1 já funcionando | Nota de voz real no número de teste vira resposta por texto; falhas devolvem os avisos; custo de transcrição registrado |

M1 e M2 são PRs separados. O M1 pode ir para produção sem o M2 (o áudio continua com o aviso atual).

### 11.2 Tarefas por agente, em ordem

| # | Agente | Tarefa | Depende de | Estimativa |
|---|---|---|---|---|
| 1 | `data-engineer` | Migration 6.1 (`20261209000100_ai_text_claude.sql`), teste SQL, regenerar `types.ts` | nada | 0,5 dia |
| 2 | `dev-fullstack` | Spike S1: chamada real ao Opus 5.5 pelo `@ai-sdk/anthropic@4.0.110` (effort, `fallbacks`, cache, uma tool, recusa simulada se possível), medir `cache_read_input_tokens` e latência. Script descartável, sem commit, chave do dono em `.env` local | chave da Anthropic (dono) | 0,5 dia |
| 3 | `dev-fullstack` | F1: dependência, `models.ts`, `env.server.ts`, `text.server.ts`, `openai.server.ts`, `transcribe.server.ts`, `pricing.ts`, remover `provider.server.ts`, `.env.example` e `CLAUDE.md`, testes | 1 (tipos) em paralelo ao resto | 1 dia |
| 4 | `dev-fullstack` | F2: `chat-handler`, `generate-reply`, `GenerateResult`, `normalizeTurns`, recusa, `sendReasoning`, imagem (5 MB), `schemas`, `starter-version`, editor, `REFUSAL_NOTICE`, testes | 1, 3 | 2 dias |
| 5 | `qa-engineer` | Plano e execução da calibração: 20 a 30 conversas no playground com a persona ativa e tipos do Eneagrama; comparar `low` e `medium` (qualidade, uso das tools do lead, latência, tokens); checar cache; checar fluxo de crise | 4 | 1 dia |
| 6 | `code-reviewer` | Review do diff do M1 (sem críticos para seguir) | 4 | 0,5 dia |
| 7 | `devops` | Variável `ANTHROPIC_API_KEY` nos ambientes da Vercel (sem valor em arquivo), commit e PR do M1 quando o usuário pedir, executar o cutover | 6, dono | 0,5 dia |
| 8 | `data-engineer` | Migration 6.2 (`20261209000200_whatsapp_audio.sql`), testes SQL, regenerar `types.ts` | M1 em produção | 0,5 dia |
| 9 | `dev-fullstack` | Spikes S2 (transcrição de ogg/opus real) e S3 (Graph: metadados e download, hosts, `file_size`, `sha256`) no número de teste | chave OpenAI, número de teste | 0,5 dia |
| 10 | `dev-fullstack` | F3: payload e webhook, store, `graph-client`, fluxo de áudio no `reply.server.ts`, avisos, `[Áudio transcrito]`, bloco de canal, `inbox-thread`, vídeo usando `transcribeAudio`, testes | 8, 9 | 3 dias |
| 11 | `qa-engineer` | Matriz de áudio: nota de voz curta e longa, acima do teto, mp3/m4a anexado, AMR, silêncio, ruído, crise falada, SAIR falado, primeiro contato por áudio, retry | 10 | 1 dia |
| 12 | `code-reviewer`, `devops` | Review e PR do M2 | 10, 11 | 0,5 dia |

Os passos 3 e 4 mexem em arquivos próximos (`generate-reply.server.ts` e `reply.server.ts` de novo no passo 10): manter um único `dev-fullstack` em sequência, sem paralelizar F2 e F3.

### 11.3 Cutover do M1 (passos manuais, executados com o `devops`)

1. Chave `ANTHROPIC_API_KEY` já cadastrada na Vercel e `AI_TEXT_EFFORT` definido.
2. Desligar o agente (`whatsapp_update_agent_settings`, `agent_enabled = false`): mensagens recebidas nesse intervalo ficam registradas e são ignoradas (`skipped`), sem resposta.
3. Aplicar a migration 6.1.
4. Publicar o código do M1 (merge na `main`).
5. Smoke test com a allowlist (só o número do time), no admin e no WhatsApp.
6. Religar o agente para todos.

O intervalo entre 3 e 4 deve ser de minutos. Se a publicação falhar depois do passo 3, o app antigo não lê `claude-opus-5-5`: manter o agente desligado até corrigir; não existe caminho de volta para `gpt-*` (sem compatibilidade retroativa, de propósito).

## 12. Decisões que dependem do dono do produto

| # | Decisão | Proposta do plano | Bloqueia |
|---|---|---|---|
| 1 | Textos novos para o cliente: aviso de áudio ilegível, áudio longo, recusa e o `UNSUPPORTED_MEDIA_NOTICE` atualizado (aprovação de Samira e Jonatan, como D-W6) | Rascunhos da seção 7.3 | M2 e M1 (recusa) |
| 2 | Duração máxima aceita de áudio | Teto de 1,5 MiB (cerca de 10 minutos de nota de voz); acima, pedir áudio mais curto ou texto | M2 |
| 3 | Preços de `gpt-transcribe` (por minuto ou por token) e de `text-embedding-3-small` para o `pricing.ts` (D-2 do 04) | Sem preço, a UI mostra "custo indisponível" | Relatório de custo, não o fluxo |
| 4 | Jurídico/LGPD: a Anthropic passa a ser operadora de conteúdo de clientes (e a OpenAI recebe a voz). Rever o aviso de IA enviado na primeira mensagem (hoje cita "um provedor externo"), a base legal e o prazo de retenção de cada provedor na conta usada (ADR 0007 e ADR 0011 do 05). O plano não guarda o áudio, só a transcrição | Validação jurídica antes de ligar para clientes reais | Religar o agente em produção |
| 5 | Validar o tom do agente no Claude: as personas existentes foram feitas com GPT. Nível de `effort` (`low` proposto, `medium` se a rodada de calibração indicar) | Calibração do passo 5 da tabela 11.2 | Religar o agente |
| 6 | Custo: ordem de grandeza de US$ 0,03 a 0,10 por resposta do agente (R13) e o OCR de imagem no Opus em vez de um modelo mini | Aceitar e acompanhar a primeira semana | nada (informativo) |
| 7 | Informar: `fallbacks: "default"` fica ligado, e uma recusa pode ser respondida por outro modelo da Anthropic, com preço próprio | Manter ligado (recomendação da Anthropic); desligar se o dono preferir recusa direta | nada (informativo) |
| 8 | Fornecer: `ANTHROPIC_API_KEY` (e confirmar o tier de rate limit da conta) | Chave só no projeto da Vercel e em `.env` local, nunca em arquivo versionado | M1 |
| 9 | Número de teste do WhatsApp com a allowlist para os spikes S2/S3 e o smoke test | Usar a conexão atual com a allowlist do time | M2 |
