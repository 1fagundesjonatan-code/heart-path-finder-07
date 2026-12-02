# 05 - Plano: WhatsApp (Cloud API oficial com coexistência) + treinamento do agente por várias fontes

Data: 2026-12-02 | Branch: `feat/whatsapp-agent-training` (empilhada sobre `feat/admin-clients-agent`, PR #2) | Autor: Willem (architect) | Status: proposto, aguardando as decisões e os dados da seção 14.

Plano (superpowers `writing-plans`). Não implementa nada. Complementa o `04-plano-admin-agente.md` e **substitui as ondas 3 e 4 dele** onde se sobrepõem (tabela na seção 1). Tudo que o 04 já entregou (chat do admin, versões da persona, `buildInstructions`, detector de crise, `authorizeRequest`, `src/integrations/ai/*`, migrations 20261127000100/400/500/510) é reaproveitado, não refeito.

## 1. Contexto e escopo

| Bloco | Entrega |
|---|---|
| A. WhatsApp | Botão "Conectar WhatsApp" no admin abre o Cadastro Incorporado (Embedded Signup) da Meta em modo coexistência; a pessoa escaneia o QR no app WhatsApp Business e o número passa a funcionar no app e na API. Mensagem recebida vira resposta do agente (persona ativa + identidade + crise + base de conhecimento), com idempotência, lido/digitando, pausa por conversa e status da conexão |
| B. Treinamento | Aba **Identidade** (estruturada, versionada junto da persona) e aba **Base de conhecimento** com fontes texto, PDF, vídeo (upload de arquivo), imagem; busca por tool `searchKnowledge` no chat do admin e no WhatsApp |

Relação com o doc 04:

| Item do 04 | Destino |
|---|---|
| C1 (migration da base), C2 (Inngest), C3 (ingestão), C4 (aba Base), C5 (`searchKnowledge`) | Substituídos por F1, F2, T2, T3, T4 deste plano (a base agora aceita vídeo e imagem; fonte `url` sai do MVP) |
| D1 a D4 (Tipos e Exemplos), E1 a E4 (Uso, limites, review, docs) | Mantidos; entram como Onda 6 e Onda 5 deste plano |
| Onda 6 do 04 (chat do cliente em `/app`) | Inalterada, fora do escopo |

Fora do escopo: Evolution API, Baileys, QR de WhatsApp Web, link do YouTube, migrar framework, alterar o teste do Eneagrama (congelado), templates de mensagem fora da janela de 24 horas, mídia recebida no WhatsApp (só texto no MVP), grupos.

## 2. Fontes confirmadas (lidas em 2026-12-02)

As páginas `developers.facebook.com/docs/...` redirecionam para `developers.facebook.com/documentation/business-messaging/whatsapp/...`; as URLs abaixo são as canônicas lidas. Onde a doc não responde, está dito e vira item de spike (seção 12, Onda 0), nunca suposição.

| Tema | Confirmado | Fonte |
|---|---|---|
| Versão da Graph API | **v27.0** nos exemplos de `FB.init` e de envio de mensagem. Alguns exemplos da própria Meta ainda usam v21.0 (troca de token, `register`), o que indica que a versão é só parâmetro de URL. Plano: `META_GRAPH_VERSION=v27.0`, único ponto de troca | `.../embedded-signup/implementation`, `.../cloud-api/guides/send-messages`, `.../embedded-signup/onboarding-customers-as-a-tech-provider` |
| Versões do Embedded Signup | v2 e v3 serão **descontinuadas em 15/10/2026** (já passou). Usar v4 ou superior. Na v5 o onboarding de coexistência vem **ligado por padrão** (`featureType` deixa de ser obrigatório; para desligar, `features` com `enabled: false`) | `.../embedded-signup/onboarding-business-app-users` |
| Requisitos da coexistência | App WhatsApp Business **2.24.17 ou superior** no celular; **ser Solution Partner ou Tech Provider**; saber usar Cloud API; webhook que aceite os payloads; **usar Embedded Signup com session logging** | mesma página |
| Lançamento do popup | `FB.init({ appId, autoLogAppEvents: true, xfbml: true, version: 'v27.0' })`; `FB.login(cb, { config_id, response_type: 'code', override_default_response_type: true, extras: { setup: {}, featureType: 'whatsapp_business_app_onboarding', sessionInfoVersion: '3' } })`. Domínios em **Allowed domains** e **Valid OAuth redirect URIs**, HTTPS e certificado válido | `.../embedded-signup/implementation`, `.../onboarding-business-app-users` |
| Evento de sessão | `window.addEventListener('message', ...)` com `event.origin` terminando em `facebook.com`, `type: 'WA_EMBEDDED_SIGNUP'`. Conclusão da coexistência: `event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'` com **`data.waba_id`** (a doc de coexistência lista só `waba_id`; o evento `FINISH` comum traz `phone_number_id`, `waba_id`, `business_id`). Também `CANCEL` (com `current_step`) e `ERROR` (`error_message`, `error_code`) | mesmas páginas |
| Código | `response.authResponse.code` no callback do `FB.login`; **expira em 5 minutos**; troca só no servidor | `.../embedded-signup/implementation` |
| Troca do código | `GET https://graph.facebook.com/<versão>/oauth/access_token?client_id=<app id>&client_secret=<app secret>&code=<code>` devolve `access_token` do negócio. A doc não informa validade do token | `.../embedded-signup/onboarding-customers-as-a-tech-provider` |
| Assinar webhooks do WABA | `POST /<waba_id>/subscribed_apps` com `Authorization: Bearer <token do negócio>`; resposta `{"success": true}`. Existem opções de override de callback (a página não detalha) | mesma página |
| `register` do número | **Pular** na coexistência ("skip phone number registration, the number is already registered"). Verificação: `GET /<phone_number_id>?fields=is_on_biz_app,platform_type` deve dar `is_on_biz_app: true` e `platform_type: "CLOUD_API"` | `.../onboarding-business-app-users` |
| Campos de webhook a assinar | `messages` (padrão) mais `account_update`, `history`, `smb_app_state_sync`, `smb_message_echoes`, no painel do app (WhatsApp > Configuração) | mesma página |
| Sincronização (uma vez, em até 24 h do onboarding) | `POST /<phone_number_id>/smb_app_data` com `messaging_product: "whatsapp"` e `sync_type: "smb_app_state_sync"` (contatos) e depois `sync_type: "history"`. Cada um **só pode rodar uma vez** por onboarding; devolvem `request_id` (guardar). Histórico: 180 dias em 3 fases (0-1, 1-90, 90-180 dias), pedaços podem chegar fora de ordem (`metadata.chunk_order`, `progress: 100` = fim), grupos excluídos, mídia só dos últimos 14 dias; se a empresa recusa compartilhar, webhook `history` com erro `2593109`. O app WhatsApp Business deve ficar aberto durante a sincronização | mesma página |
| Ecos | `smb_message_echoes`: mensagens enviadas pela empresa pelo **app** ou dispositivo companheiro; devem aparecer no histórico da conversa. `account_update` traz `PARTNER_REMOVED` (com `disconnection_info.reason` e `initiated_by` USER ou SYSTEM), `ACCOUNT_OFFBOARDED`, `ACCOUNT_RECONNECTED` | mesma página |
| Limites e restrições | Número usado nos dois lados tem vazão fixa de **20 mensagens por segundo**; grupos, mensagens temporárias, visualização única, localização em tempo real e chamadas não vão pela Cloud API; listas de transmissão ficam só leitura; até 4 dispositivos companheiros (sem WhatsApp for Windows e WearOS); onboarding **desvincula** os dispositivos companheiros. Mensagens enviadas pelo app continuam gratuitas | mesma página |
| Janela de atendimento | Abre quando o usuário escreve; só abre para conversas **já na Cloud API** (se escreveu antes do onboarding, só template). Fora dos 24 h, só template aprovado. Só mensagens a quem deu opt-in | `.../cloud-api/guides/send-messages`, `.../onboarding-business-app-users` |
| Desconectar | Não é possível `deregister` em número usado nos dois lados. A empresa desconecta no app: Configurações > Conta > Plataforma de negócios > Desconectar conta. Dispara `account_update` `PARTNER_REMOVED` | `.../onboarding-business-app-users` |
| Verificação do webhook | GET com `hub.mode=subscribe`, `hub.challenge`, `hub.verify_token`; se o token confere, responder **200 com o valor de `hub.challenge`**; só depois a Meta envia eventos | `.../webhooks/create-webhook-endpoint` |
| Assinatura do POST | Cabeçalho `X-Hub-Signature-256: sha256=<hash>`; HMAC-SHA256 do corpo com o **app secret**. A doc não diz bytes brutos ou JSON reserializado: usar **bytes brutos** | mesma página |
| Entrega e retry | Retenta imediatamente e depois com frequência decrescente por **7 dias**; pode haver duplicatas (deduplicar); lote com até 1000 itens; payload até 3 MB; mTLS opcional; IPs da Meta mudam (não usar allowlist de IP) | `.../webhooks/create-webhook-endpoint`, `.../cloud-api/guides/set-up-webhooks` |
| Lido e digitando | `POST /<phone_number_id>/messages` com `{ messaging_product: "whatsapp", status: "read", message_id: "<wamid>", typing_indicator: { type: "text" } }`; o indicador some ao responder ou em **25 segundos**; só usar quando for responder de fato | `.../typing-indicators` |
| Envio de texto | `POST /<phone_number_id>/messages` com `messaging_product`, `recipient_type: "individual"`, `to`, `type: "text"`, `text.body` (o exemplo da Meta usa `/v27.0/`). Alternativa: campo `recipient` com BSUID e sem `to` | `.../cloud-api/guides/send-messages`, `.../business-scoped-user-ids` |
| BSUID (identificador por negócio) | Webhooks trazem `user_id` (BSUID) e `from_user_id`; `wa_id`, `from`, `recipient_id` **podem vir omitidos** (usuário com nome de usuário). **Não usar telefone como chave**; tratar `user_changed_number` e `user_changed_user_id` (com `previous_user_id`). Envio por BSUID suportado desde julho de 2026; se `to` e `recipient` vão juntos, o telefone prevalece; erro `131062` = destinatário BSUID não suportado para aquele tipo | `.../business-scoped-user-ids` |
| Tech Provider | Passos: app Meta com caso de uso WhatsApp, **verificação do negócio** (obrigatória antes do App Review), **App Review** (revisão do app, com 2 vídeos: mensagem enviada e template criado), acesso avançado a `whatsapp_business_messaging` e `whatsapp_business_management` ("sem ele, chamadas em contas que não são do seu negócio retornam erro 200"). A doc **não** descreve caminho de "onboarding só do meu próprio número" | `.../solution-providers/get-started-for-tech-providers` |
| Teste em modo desenvolvimento | No modo desenvolvimento o popup mostra as permissões a quem tem papel de admin, desenvolvedor ou testador no app; no modo ativo (live) só as permissões aprovadas com acesso avançado. Existe conta sandbox para testar o fluxo. **Não há confirmação oficial** de que coexistência de número próprio funcione sem Tech Provider (só relatos de fórum, inclusive erro de troca de código com subcode 36008) | `.../embedded-signup/overview` e busca (relatos não oficiais) |
| Inngest | `inngest@4.27.0` (npm, 2026-12-02). Rota `src/routes/api/inngest.ts` com `serve` de `inngest/edge` e handlers `GET`, `POST`, `PUT`. O quick start do TanStack Start mistura imports (`createServerFileRoute` importado, `createFileRoute` usado): **usar `createFileRoute` de `@tanstack/react-router`, como o repo já faz em `api/chat.ts`**. v4: `createFunction({ id, triggers, ... }, handler)`. Dev: `npx --ignore-scripts=false inngest-cli@latest dev -u http://localhost:<porta>/api/inngest` (a doc usa `--no-discovery` com `-u` para fixar a URL); painel em `http://localhost:8288`; `INNGEST_DEV=1` no SDK v4. `inngest-cli` está na 1.53.0 | `inngest.com/docs/learn/serving-inngest-functions`, `.../getting-started/tanstack-start-quick-start`, busca |
| Transcrição (OpenAI) | **`gpt-transcribe` é o modelo recomendado**; `whisper-1`, `gpt-4o-transcribe` e `gpt-4o-mini-transcribe` estão **descontinuados com desligamento em 26/02/2027**. Limite **25 MB** por arquivo; formatos `flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm` (**MOV não está na lista**). O AI SDK instalado (`@ai-sdk/openai@4.0.125`, doc em `node_modules/@ai-sdk/openai/docs/03-openai.mdx`) documenta `transcribe({ model: openai.transcription('gpt-transcribe'), audio })` com opção `languages` (não enviar `language` junto) | `developers.openai.com/api/docs/guides/speech-to-text`, doc do pacote |
| Limites da Vercel (fluid compute) | Duração: Hobby 300 s; Pro 300 s padrão, 800 s máximo, 1800 s beta. Bundle de função: **250 MB descomprimido** (até 5 GB em "large functions", beta). Corpo de requisição: **4,5 MB** (20 MiB em beta com 4 GB de memória). Atualizado em 2026-08-24 | `vercel.com/docs/functions/limitations` |
| Storage do Supabase | Limite global de arquivo: **Free 50 MB**, Pro e Team 500 GB; cada bucket pode ter limite menor e restrição de tipos. A página lida não cobre upload resumível nem URL assinada | `supabase.com/docs/guides/storage/uploads/file-limits` |
| pgvector no Supabase | Já confirmado no doc 04 (seção 2): `create extension vector with schema extensions`, HNSW `vector_cosine_ops`, busca por função SQL via `rpc()` | doc 04 |
| AI SDK | `ai@7.0.183` e `@ai-sdk/openai@4.0.125` já instalados (registry hoje: 7.0.187 e 4.0.127, sem necessidade de subir). Visão: partes `image` em `messages` do `generateText`; embeddings `embedMany`; `transcribe` | `node_modules/ai/docs`, doc 04 |

Nota de segurança: nenhuma das páginas lidas continha instruções endereçadas ao agente.

## 3. Decisões de arquitetura

| # | Decisão | Por quê |
|---|---|---|
| W-A1 | O canal WhatsApp vive **dentro da feature `agent`**, subpasta `whatsapp/`, não numa feature nova | Mesma razão do A1 do doc 04: o canal monta o prompt a partir da configuração do agente e usa a base de conhecimento. Separar exigiria import cruzado entre features |
| W-A2 | Conversas do WhatsApp em **tabelas próprias** (`whatsapp_contacts`, `whatsapp_conversations`, `whatsapp_messages`), não em `ai_conversations`/`ai_messages` | `ai_conversations.user_id` é `not null references auth.users` e as RLS e o `channel` check (`playground`, `app`) pressupõem usuário autenticado e conversa privada. O contato de WhatsApp não tem conta, é identificado por BSUID e a conversa é do negócio, não de um usuário. Forçar o canal em `ai_conversations` exigiria afrouxar a coluna e todas as policies. O que **é** reaproveitado: núcleo do agente (`buildInstructions`, crise, versões), `ai_usage`, Inngest |
| W-A3 | **Identidade do agente = coluna `identity jsonb` em `ai_agent_versions`**, versionada com a persona | Publicar e reverter já são atômicos por versão (RPC do doc 04); identidade e persona mudam juntas e precisam ser testadas no rascunho antes de publicar. Config separada exigiria segundo mecanismo de versão e permitiria publicar identidade sem a persona correspondente. Jsonb com check de chaves (padrão já usado em `type_guides`), sem colunas por campo, porque os campos são só texto e evoluem |
| W-A4 | Base de conhecimento: um documento, vários **tipos de origem** (`text`, `pdf`, `video`, `image`), um pipeline `extrair texto -> chunks -> embeddings`. O texto extraído é guardado em `extracted_text` | Reprocessar (mudou o tamanho de chunk, falhou o embedding) não paga transcrição de novo. Só a etapa de extração muda por tipo; o resto é comum |
| W-A5 | Processamento assíncrono por **Inngest**, evento só com id (`agent/knowledge.ingest.requested`, `whatsapp/message.received`, `whatsapp/connection.completed`) | Decisão já tomada no 04 (A13); WhatsApp precisa responder o webhook em milissegundos e a geração leva segundos. Nunca passar arquivo, texto longo ou token por evento |
| W-A6 | **Webhook grava inline e só enfileira o que precisa de resposta**: verifica assinatura, grava mensagem recebida com `wamid` único, atualiza status/ecos/`account_update`, e envia ao Inngest só o evento de mensagem de texto nova | Responder 200 rápido evita retry da Meta; `wamid` único e `id` do evento Inngest iguais ao `wamid` dão idempotência em duas camadas |
| W-A7 | Agente **desligado por padrão** após conectar (`agent_enabled=false`) e com **allowlist** opcional de números para teste | O número em coexistência é a linha real da empresa: conectar não pode começar a responder clientes de verdade sem ação explícita |
| W-A8 | **Human handoff** barato: eco do app (`smb_message_echoes`) pausa o agente naquela conversa por 12 horas (`agent_paused_until`) e há botão manual de pausar/retomar | Em coexistência a equipe responde pelo app; o agente não deve falar por cima. Sem classificador, só regra de tempo |
| W-A9 | Token do negócio: **AES-256-GCM no servidor** com chave em env (`WHATSAPP_TOKEN_ENCRYPTION_KEY`), `node:crypto`, coluna sem grant de leitura para `authenticated` | pgcrypto em SQL obrigaria a chave a passar por queries (e logs). A chave em env nunca entra no banco; a coluna só é lida por service role no servidor |
| W-A10 | Contato identificado por **BSUID**, telefone é atributo opcional | A Meta avisa que `wa_id` pode vir omitido e que telefone não deve ser chave (seção 2) |
| W-A11 | Vídeo: **ffmpeg no servidor** (`ffmpeg-static`) dentro de step do Inngest, com tetos no MVP; fallback é extração de áudio no navegador | Comparação na seção 6.3 |
| W-A12 | Transcrição com **`gpt-transcribe`**, não `whisper-1` | A OpenAI marcou `whisper-1` e `gpt-4o-transcribe` para desligamento em 26/02/2027; adotar hoje um modelo com data de morte contraria "longo prazo" |
| W-A13 | Abas do treinamento: `persona`, **`identidade`**, `base`, **`whatsapp`**, depois `tipos`, `exemplos`, `uso` (já existem como "em breve") | A aba WhatsApp fica no módulo do agente, não em `/admin/integracoes` (que continua página de status). Uma rota com `?tab=`, como já está |

## 4. Modelo de dados

Convenções do repo (herdadas do 04): `bigint identity` para chaves internas, `uuid` onde aparece em URL, `text` + `check` no lugar de enum, `timestamptz`, `set_updated_at()` e `audit_row_change()` existentes, RLS em tudo, `service_role` só com grants mínimos explícitos, `revoke ... from anon`. SQL abaixo é **esboço** para a Dara finalizar (nomes de policy, `search_path`, schema `extensions`). Próximos timestamps após `20261127000510`.

### 4.1 `20261202000100_ai_agent_identity.sql`

```sql
alter table public.ai_agent_versions
  add column identity jsonb not null default '{}'::jsonb
  check (
    jsonb_typeof(identity) = 'object'
    and octet_length(identity::text) <= 8000
    and (identity - array['name','role','does','employer','audience','tone','never','language','greeting','signature']) = '{}'::jsonb
  );
-- ai_agent_versions_guard(): incluir identity entre as colunas imutaveis fora de draft
-- ai_publish_agent_version: sem mudanca (publica a linha inteira)
```

Sem migração de dados nem fallback: versões existentes ficam com `identity = {}` e o bloco simplesmente não aparece no prompt.

### 4.2 `20261202000200_ai_knowledge.sql` (pgvector, base multimodal)

```sql
create extension if not exists vector with schema extensions;

create table public.ai_knowledge_documents (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (char_length(title) between 1 and 160),
  source_type    text not null check (source_type in ('text','pdf','video','image')),
  storage_path   text,                                   -- bucket privado 'ai-knowledge' (pdf, video, image)
  mime_type      text,
  size_bytes     bigint check (size_bytes is null or size_bytes >= 0),
  source_text    text check (source_text is null or char_length(source_text) <= 200000),   -- tipo text
  extracted_text text check (extracted_text is null or char_length(extracted_text) <= 400000), -- saida de pdf/transcricao/visao
  status         text not null default 'pending' check (status in ('pending','processing','ready','failed')),
  stage          text check (stage in ('downloading','extracting_audio','transcribing','describing','chunking','embedding')),
  error_message  text check (error_message is null or char_length(error_message) <= 500),
  char_count     integer,
  chunk_count    integer,
  enabled        boolean not null default true,
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (source_type = 'text' and source_text is not null or source_type <> 'text' and storage_path is not null)
);

create table public.ai_knowledge_chunks (
  id          bigint generated always as identity primary key,
  document_id uuid not null references public.ai_knowledge_documents (id) on delete cascade,
  chunk_index integer not null,
  content     text not null check (char_length(content) <= 4000),
  embedding   extensions.vector(1536) not null,
  unique (document_id, chunk_index)
);
create index ai_knowledge_chunks_embedding_idx
  on public.ai_knowledge_chunks using hnsw (embedding extensions.vector_cosine_ops);

-- bucket privado 'ai-knowledge': file_size_limit (ver D-W5), allowed_mime_types
--   pdf, mp4, quicktime (mov), png, jpeg, webp. Sem policy para authenticated: upload por URL assinada criada no servidor.

-- PostgREST nao roda operadores pgvector: busca por funcao + rpc()
create function public.match_ai_knowledge(
  p_query_embedding extensions.vector(1536),
  p_match_count     integer default 5,
  p_min_similarity  double precision default 0.3
) returns table (chunk_id bigint, document_id uuid, document_title text, content text, similarity double precision)
language sql stable security definer set search_path = ''
-- join em documents (enabled and status = 'ready'); order by embedding <=> p_query_embedding (operador direto, para usar o HNSW);
-- limit least(p_match_count, 10);
-- gate: auth.role() = 'service_role' OR has_any_role(admin, collaborator). service_role e necessario porque o agente do WhatsApp roda em job sem JWT de usuario.
;
-- RLS: documents e chunks select staff; documents insert/update/delete staff; chunks escrita so service_role
-- grants service_role: select/update em documents, select/insert/delete em chunks
-- audit_row_change em documents
-- ai_usage: feature check ganha 'whatsapp','transcription','vision'; colunas document_id uuid (set null) e whatsapp_conversation_id uuid (set null)
```

### 4.3 `20261202000300_whatsapp.sql`

```sql
create table public.whatsapp_connections (
  id                       bigint generated always as identity primary key,
  status                   text not null default 'connected' check (status in ('connected','needs_reconnect','disconnected')),
  waba_id                  text not null,
  phone_number_id          text not null unique,
  business_id              text,
  display_phone_number     text,
  verified_name            text,
  quality_rating           text,
  access_token_ciphertext  text not null,               -- AES-256-GCM; sem grant de select para authenticated
  agent_enabled            boolean not null default false,
  agent_allowlist          text[] not null default '{}' check (cardinality(agent_allowlist) <= 50),   -- digitos do telefone; vazio = sem restricao
  onboarded_at             timestamptz not null default now(),
  contacts_sync_request_id text,
  history_sync_request_id  text,
  sync_error               text check (sync_error is null or char_length(sync_error) <= 300),
  connected_by             uuid references auth.users (id) on delete set null,
  disconnected_at          timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create unique index whatsapp_connections_one_live on public.whatsapp_connections ((true)) where status <> 'disconnected';

create table public.whatsapp_contacts (
  id            uuid primary key default gen_random_uuid(),
  connection_id bigint not null references public.whatsapp_connections (id) on delete cascade,
  bsuid         text not null,
  phone         text,                                    -- pode ser omitido pela Meta
  display_name  text check (display_name is null or char_length(display_name) <= 120),
  username      text,
  notice_sent_at timestamptz,                            -- aviso de IA e privacidade ja enviado
  opted_out_at  timestamptz,
  created_at    timestamptz not null default now(),
  unique (connection_id, bsuid)
);

create table public.whatsapp_conversations (
  id                  uuid primary key default gen_random_uuid(),
  contact_id          uuid not null unique references public.whatsapp_contacts (id) on delete cascade,
  agent_paused_until  timestamptz,                       -- eco do app e botao manual
  last_inbound_at     timestamptz,                       -- janela de 24 h
  last_message_at     timestamptz not null default now(),
  created_at          timestamptz not null default now()
);
create index whatsapp_conversations_last_idx on public.whatsapp_conversations (last_message_at desc);

create table public.whatsapp_messages (
  id               bigint generated always as identity primary key,
  conversation_id  uuid not null references public.whatsapp_conversations (id) on delete cascade,
  wamid            text,                                 -- nulo enquanto a saida esta 'pending'
  direction        text not null check (direction in ('in','out')),
  origin           text not null check (origin in ('customer','agent','business_app','history')),
  kind             text not null default 'text' check (kind in ('text','audio','image','other')),
  body             text check (body is null or char_length(body) <= 4096),
  status           text not null check (status in ('received','pending','sent','delivered','read','failed','skipped')),
  error_code       text check (error_code is null or char_length(error_code) <= 60),
  wa_timestamp     timestamptz,
  created_at       timestamptz not null default now()
);
create unique index whatsapp_messages_wamid_key on public.whatsapp_messages (wamid) where wamid is not null;
create index whatsapp_messages_conversation_idx on public.whatsapp_messages (conversation_id, id);

-- RLS
--   connections: select staff nas colunas sem token (grant por coluna); escrita so service_role; update de agent_enabled/agent_allowlist/status
--     do admin por RPC security definer (admin gate), para nao dar update direto
--   contacts, conversations, messages: select so admin (conteudo de conversa real, ver D-W2); escrita so service_role
--   RPC whatsapp_set_agent_paused(p_conversation_id uuid, p_paused boolean) security definer, admin gate, com audit
-- audit_row_change em whatsapp_connections (agent_enabled, status)
```

Retenção e LGPD: `whatsapp_messages.body` guarda conteúdo de conversa de cliente real. Política de retenção (por exemplo 12 meses) e exclusão por contato ficam como item de ADR (seção 9). Não há exclusão automática no MVP.

## 5. Estrutura de pastas

Só o que é novo ou muda. `agent` continua uma feature única (W-A1).

```
src/
├── routes/
│   ├── admin/the-self-ai.tsx                          # + abas identidade e whatsapp (tabs ja existem como "em breve")
│   └── api/
│       ├── inngest.ts                                 # novo: serve('inngest/edge'); // public-server-route: assinatura Inngest
│       └── whatsapp/webhook.ts                        # novo: GET verificacao, POST eventos; // public-server-route: assinatura Meta (HMAC)
├── features/agent/
│   ├── domain/
│   │   ├── identity.ts                                # schema zod + tipo AgentIdentity + formatIdentity(identity)
│   │   ├── build-instructions.ts                      # + bloco identidade e bloco de canal
│   │   ├── chunking.ts                                # chunkText (do doc 04)
│   │   └── whatsapp/                                  # funcoes puras, sem I/O
│   │       ├── signature.ts                           # verifyMetaSignature(rawBody, header, secret)
│   │       ├── payload.ts                             # parseWebhook(payload) -> eventos normalizados (zod tolerante)
│   │       ├── opt-out.ts                             # isOptOut/isOptIn (normaliza acento e caixa)
│   │       ├── window.ts                              # isWithinServiceWindow(lastInboundAt, now)
│   │       ├── split-message.ts                       # divide em partes de ate 4096 caracteres por paragrafo
│   │       └── notices.ts                             # textos fixos (aviso de IA, sair, midia nao suportada)
│   ├── agent-context.server.ts                        # loadAgentContext(): versao ativa + identidade + (futuro) exemplos; usado por chat e WhatsApp
│   ├── knowledge/
│   │   ├── search.server.ts                           # searchKnowledge(query): embed + rpc match_ai_knowledge; fabrica da tool
│   │   ├── extract-pdf.server.ts                      # unpdf
│   │   ├── extract-video.server.ts                    # ffmpeg-static -> mp3 mono 16 kHz 32 kbps -> transcribe
│   │   └── extract-image.server.ts                    # generateText com parte image
│   ├── whatsapp/
│   │   ├── graph-client.server.ts                     # fetch tipado a Graph API (timeout, response.ok, erros tipados); versao de META_GRAPH_VERSION
│   │   ├── token-crypto.server.ts                     # encryptToken / decryptToken (AES-256-GCM)
│   │   ├── connection.server.ts                       # trocar code, listar numeros, assinar webhooks, gravar conexao
│   │   ├── webhook-handler.server.ts                  # logica do POST (a rota so delega)
│   │   ├── reply.server.ts                            # gera e envia a resposta (usado pelo job)
│   │   └── env.server.ts                              # valida META_* e WHATSAPP_* (so quando chamado)
│   ├── jobs/
│   │   ├── ingest-document.ts                         # funcao Inngest
│   │   ├── whatsapp-reply.ts                          # funcao Inngest: whatsapp/message.received
│   │   └── whatsapp-sync.ts                           # funcao Inngest: whatsapp/connection.completed (sync de contatos e historico)
│   ├── functions/
│   │   ├── knowledge-fns.ts                           # createServerFn, todas com requireRole
│   │   └── whatsapp-fns.ts
│   └── components/training/
│       ├── identity-tab.tsx
│       ├── knowledge-tab.tsx  (+ upload-dialog.tsx, document-row.tsx)
│       └── whatsapp-tab.tsx   (+ connect-button.tsx, conversations-list.tsx)
└── integrations/
    ├── inngest/client.ts                              # new Inngest({ id: 'the-self-map' })
    └── ai/models.ts                                   # + TRANSCRIPTION_MODEL_ID = 'gpt-transcribe'
supabase/migrations/20261202000100..000300_*.sql
supabase/tests/{ai_identity,ai_knowledge,whatsapp}_rls.test.sql
```

`src/integrations/ai/` e `src/integrations/inngest/` não importam features (regra do 04, A2). As rotas só delegam (`webhook-handler.server.ts`, `chat-handler.server.ts`).

## 6. Arquitetura

### 6.1 Treinamento: Identidade

Campos (todos opcionais, texto, limites em `domain/identity.ts`):

| Campo | Rótulo na UI | Limite | Como entra no prompt |
|---|---|---|---|
| `name` | Nome do agente | 60 | "Seu nome é X." |
| `role` | Quem é | 300 | "Você é X." |
| `does` | O que faz | 1000 | "Você ajuda com: X." |
| `employer` | Para quem trabalha | 120 | "Você trabalha para X." |
| `audience` | Público | 500 | "Você atende X." |
| `tone` | Tom de voz | 500 | "Tom de voz: X." |
| `never` | O que nunca faz | 1500 (uma regra por linha) | "Nunca faça: lista." |
| `language` | Idioma | enum `pt-BR`, `en`, `es` (padrão `pt-BR`) | "Responda em X." (o piso já fixa pt-BR; o idioma só vale se o piso for ajustado depois, ver risco R-W9) |
| `greeting` | Saudação | 300 | "Ao iniciar a conversa, cumprimente assim: X." (no WhatsApp o aviso de IA vem antes, seção 6.5) |
| `signature` | Assinatura | 120 | "Encerre mensagens longas com: X." |

`buildInstructions` ganha dois blocos novos, mantendo a regra "estável primeiro" do cache de prompt:

| # | Bloco | Origem | Corte por orçamento |
|---|---|---|---|
| 1 | Piso de segurança | código | nunca |
| 2 | **Identidade** | `version.identity` (novo) | nunca (máx. 8000 caracteres por check do banco; o `INSTRUCTIONS_MAX_CHARS` atual precisa comportar piso + identidade + persona máximos, ajustar a constante e o teste) |
| 3 | Persona | `version.persona` | nunca |
| 4 a 6 | Tipo, exemplos, base | como no 04 | como no 04 |
| 7 | **Canal** | constante por `channel` | nunca |
| 8 | Diretiva de crise | constante | nunca |

Entrada nova: `identity: AgentIdentity` e `channel: 'playground' | 'whatsapp'`. Bloco de canal do WhatsApp: respostas curtas (até cerca de 1000 caracteres), sem markdown de título e tabela, formatação do WhatsApp (`*negrito*`, `_itálico_`), uma ideia por parágrafo, nada de links inventados. Conteúdo de identidade e de persona **não pode remover o piso** (a ordem e o texto do piso já garantem; teste unitário mantém).

UI: aba **Identidade** com formulário por campos, contadores, prévia do trecho que vai pro prompt (somente leitura), mesmo ciclo de rascunho/publicar da aba Persona (`updateDraftVersionFn` ganha `identity`).

### 6.2 Treinamento: Base de conhecimento

Fluxo comum (função Inngest `ingestKnowledgeDocument`, `retries: 3`, `concurrency` limitada, `onFailure` marca `failed`):

| Step | Faz | Tipos |
|---|---|---|
| `extract` | Define `status='processing'` e o `stage`. Extrai texto e grava em `extracted_text`; devolve só `{ charCount }` (texto não atravessa steps) | `text`: copia `source_text`. `pdf`: baixa do Storage, `unpdf` (limite de páginas e caracteres). `video`: ver 6.3. `image`: ver 6.4 |
| `chunk-and-embed-<n>` | Recalcula chunks de `extracted_text` (determinístico), lotes de 64, `embedMany` com `text-embedding-3-small`, upsert por `(document_id, chunk_index)`, `ai_usage` feature `embedding` | todos |
| `finalize` | Remove chunks sobrando, grava `chunk_count`, `status='ready'`, `stage=null` | todos |

**Reprocessar** tem dois modos: `reembed` (reaproveita `extracted_text`, não paga transcrição nem visão) e `full` (refaz a extração; só para vídeo, imagem e PDF). Desligar (`enabled=false`) tira o documento da busca sem apagar. Excluir remove chunks (cascade) e o objeto do Storage.

Busca: tool `searchKnowledge({ query: string })` (zod), implementada em `knowledge/search.server.ts` (`embed` da consulta, `rpc('match_ai_knowledge')`, devolve até 5 trechos com título do documento e similaridade). Registrada no chat do admin e no WhatsApp **só se** `version.knowledge_enabled` e existir documento `ready`. O bloco "uso da base" do `buildInstructions` já trata trechos como material de referência, não instruções.

### 6.3 Vídeo: decisão

Pipeline: navegador envia o arquivo **direto ao Storage** por URL assinada (corpo de requisição da Vercel é 4,5 MB, seção 2) -> `confirmUploadFn` dispara o evento -> Inngest extrai áudio -> transcreve -> `extracted_text`.

Problema central: a OpenAI aceita no máximo **25 MB** por arquivo e MOV não está na lista de formatos, então quase todo vídeo precisa virar áudio antes. Opções:

| Opção | Ganha | Perde | Veredito |
|---|---|---|---|
| A. ffmpeg no servidor (`ffmpeg-static` em step do Inngest) | Aceita MP4 e MOV; compressão previsível; sem trabalho no navegador | Binário no bundle da função (limite 250 MB descomprimido; o binário tem dezenas de MB); o pnpm 11 do repo bloqueia scripts de instalação (`allowBuilds` em `pnpm-workspace.yaml`) e o `ffmpeg-static` baixa o binário no `postinstall`; o Nitro precisa incluir o binário no trace; espaço em `/tmp` e RAM limitam o tamanho do vídeo; duração máxima 300 s no Hobby e 800 s no Pro | **Recomendado**, com spike S2 antes de construir |
| B. Extrair áudio no navegador (ffmpeg.wasm ou WebCodecs) e subir só o áudio | Zero binário no servidor, upload 20 a 50 vezes menor, funciona em plano Free do Storage | Download de wasm grande, lento e com limite de memória do navegador para vídeos longos; mais código de UI e de erro | **Fallback** se S2 falhar |
| C. Só aceitar MP4 até 25 MB direto | Nenhum ffmpeg | Cerca de 1 minuto de vídeo; MOV rejeitado; inútil para treinamento real | Descartada |

Parâmetros da opção A (ajustar no spike): `ffmpeg -i in -vn -ac 1 -ar 16000 -c:a libmp3lame -b:a 32k out.mp3` (mono, 16 kHz, 32 kbps, cerca de 14 MB por hora de áudio). Regra de teto sem `ffprobe`: se o mp3 final passa de **24 MB**, o documento vira `failed` com mensagem clara ("vídeo longo demais, divida em partes de até cerca de 90 minutos"). Teto do arquivo de entrada no MVP: **200 MB** (D-W5 depende do plano do Supabase). Step `extract-audio` e step `transcribe` separados para o retry não refazer o ffmpeg (o mp3 intermediário vai para o Storage em `tmp/<documentId>.mp3` e é apagado no `finalize`).

Transcrição: `transcribe({ model: openai.transcription('gpt-transcribe'), audio, providerOptions: { openai: { languages: ['pt'] } } })` (confirmar o nome e o formato exato de `languages` no tipo `OpenAITranscriptionModelOptions` na hora de codar). `ai_usage` com `feature='transcription'`, duração e modelo; preço em `pricing.ts` (D-2 do 04 segue em aberto).

**Resultado do spike S2 (local, 2026-12-02) e implementação da Onda 3:**

- Pacote escolhido: `@ffmpeg-installer/ffmpeg@1.1.0` (exato), não `ffmpeg-static`. O `ffmpeg-static` baixa o binário num `postinstall` (`allowBuilds` do pnpm 11 bloquearia); o `@ffmpeg-installer` entrega o binário como dependência opcional por plataforma (`@ffmpeg-installer/linux-x64` etc.), sem script de instalação. Binário é ffmpeg 4.1 estático, com `libmp3lame` (confirmado em `-encoders`), 64 MB no Windows.
- Local (Windows, Node 26): MP4 e MOV viram partes mp3 mono 16 kHz 32 kbps; vídeo sem faixa de áudio vira `failed` com mensagem clara; vídeo de 700 s gerou 2 partes e a transcrição saiu com marca `[00:00]`. Segmentação é feita pelo próprio ffmpeg (`-f segment -segment_time 600`), então não precisa de `ffprobe` nem da regra de "mp3 acima de 24 MB": cada parte tem cerca de 2,4 MB. Limite: 24 partes (4 h de áudio).
- Transcrição: `transcribe` do AI SDK 7 com `openai.transcription('gpt-transcribe')` e `providerOptions.openai.languages: ['pt']` (aceito pela API). `gpt-transcribe` não devolve segmentos com tempo, então a marca de tempo vem do índice da parte (início a cada 10 min).
- Áudio intermediário: as partes vão para `tmp/<documentId>/` no bucket entre os steps (cada step pode rodar em outra instância, o `/tmp` não é compartilhado) e são apagadas no fim, em falha e no `onFailure`. O ffmpeg roda em `os.tmpdir()` dentro de um step e a pasta é apagada em `finally`.
- **A confirmar em preview da Vercel (não testável local):** (1) se o Nitro inclui o binário da plataforma no trace da função, já que o `@ffmpeg-installer/ffmpeg` resolve o pacote por `require` dinâmico (`'@ffmpeg-installer/' + plataforma`); se faltar, adicionar `traceInclude` do Nitro ou importar o pacote linux explicitamente; (2) tamanho final da função (binário linux-x64 estático, dezenas de MB, limite de 250 MB); (3) `/tmp` e RAM com vídeo de 200 MB (o arquivo é lido inteiro em memória e gravado em `/tmp`); (4) duração do step `extract-audio` (download + ffmpeg + upload) contra o limite de 300 s do Hobby. Se o binário não couber ou não for incluído, o fallback é a opção B (áudio no navegador).
- Upload grande: o plano do Supabase do cliente é desconhecido (Free = 50 MB por arquivo). O erro de envio acima do limite do Storage vira a mensagem "O arquivo passa do tamanho máximo aceito pelo armazenamento..." (`describeUploadError`).

### 6.4 Imagem

Upload direto ao Storage (png, jpeg, webp, teto 10 MB) -> step `describe`: `generateText` com o modelo de chat da versão ativa (ou `AI_DEFAULT_CHAT_MODEL`), mensagem do usuário com parte `image` e instrução fixa: "Transcreva todo texto visível e descreva o que a imagem mostra, em português, sem inventar" -> `extracted_text` -> chunks. `ai_usage` com `feature='vision'`. O texto extraído é **editável** na UI antes de virar chunks? Não no MVP (simplicidade); o usuário reprocessa ou apaga.

### 6.5 WhatsApp: conexão (Embedded Signup em coexistência)

```
Navegador (admin)                 Servidor (TanStack Start)                       Meta
 clica "Conectar"  --getEmbeddedSignupConfigFn-->  {appId, configId, graphVersion}
 FB.login(config_id, extras...) ------------------------------------------------>  popup, QR no app WhatsApp Business
 <---- message event FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING (waba_id) + callback authResponse.code (valido 5 min)
 completeEmbeddedSignupFn({ code, wabaId }) -->
        1 troca code por token do negocio (GET /oauth/access_token)
        2 GET /{waba_id}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating,is_on_biz_app,platform_type
          escolhe o numero com is_on_biz_app e CLOUD_API (se houver mais de um e o evento trouxe phone_number_id, usa esse)
        3 grava conexao (token criptografado, agent_enabled=false)
        4 POST /{waba_id}/subscribed_apps (Bearer token)             <-- sem register (coexistencia)
        5 inngest.send('whatsapp/connection.completed')  -->  job whatsapp-sync (contatos, depois historico; guarda request_id)
 <-- DTO de status (sem token)
```

Regras do fluxo:

| Regra | Detalhe |
|---|---|
| Só admin conecta e desconecta | `requireRole(['admin'])`; é o ato de maior risco do módulo |
| O cliente nunca decide o número sozinho | `phone_number_id` vem da consulta com o token do negócio (passo 2), não do que o navegador mandou. `waba_id` do navegador só é aceito se o token consegue ler esse WABA |
| `code` nunca é logado | Nem token, nem app secret, nem corpo da resposta da Meta; log só com `error.code` e `fbtrace_id` |
| Código e evento chegam em ordem não garantida | O botão espera os dois (callback e evento) antes de chamar o servidor; se o `code` passar de 5 min, mensagem pede para refazer |
| Sync único | O job chama `smb_app_data` para contatos e depois para histórico **uma única vez** (a doc proíbe repetir). Guarda `request_id`; erro grava `sync_error` e aparece na UI; não há retry automático além do da própria chamada HTTP |
| Falha após gravar a conexão | `subscribed_apps` falhou: `status='needs_reconnect'` com mensagem; refazer o fluxo completa o que falta (a função é idempotente por `phone_number_id`) |
| Desconectar | Chama `DELETE /{waba_id}/subscribed_apps` (confirmar o método no spike S0), apaga o token (`access_token_ciphertext` deve continuar `not null`: por isso a linha vira `disconnected` e o token é sobrescrito por valor vazio criptografado ou a coluna passa a nullable, decisão da Dara) e orienta: a desvinculação completa é feita no app em Configurações > Conta > Plataforma de negócios > Desconectar conta. `account_update` `PARTNER_REMOVED` também marca `disconnected` |
| Saúde | Job diário (cron do Inngest) lê `GET /{phone_number_id}?fields=quality_rating,...`; erro de token inválido marca `needs_reconnect` (validade do token não está na doc, por isso a checagem) |

Trecho do cliente (única parte do plano em que o código exato importa, por causa de origem e do parse do evento):

```ts
window.addEventListener("message", (event) => {
  if (!event.origin.endsWith("facebook.com")) return;
  const data = typeof event.data === "string" ? safeParse(event.data) : null;
  if (data?.type !== "WA_EMBEDDED_SIGNUP") return;
  // data.event: FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING | FINISH | CANCEL | ERROR
});
FB.login(onLogin, {
  config_id, response_type: "code", override_default_response_type: true,
  extras: { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" },
});
```

O SDK (`connect.facebook.net/.../sdk.js`) é carregado só quando a aba WhatsApp abre, nunca no bundle global. `event.origin` precisa terminar em `facebook.com` (doc).

### 6.6 WhatsApp: webhook e resposta do agente

Rota `src/routes/api/whatsapp/webhook.ts` (marcador `// public-server-route: assinatura Meta (HMAC)`):

| Método | Comportamento |
|---|---|
| `GET` | Se `hub.mode === 'subscribe'` e `hub.verify_token` confere (comparação em tempo constante) com `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, responde 200 com `hub.challenge` em texto puro; senão 403 |
| `POST` | `const raw = await request.text()` **antes** de qualquer parse; `verifyMetaSignature(raw, header, META_APP_SECRET)` (HMAC-SHA256, `timingSafeEqual`); inválida: 401 sem corpo. Válida: parse zod tolerante, delega a `handleWebhook`, **responde 200 sempre que a assinatura é válida** (erro interno é logado e o item é descartado ou reenfileirado, para não gerar tempestade de retry) |

`handleWebhook` por campo:

| `field` | Ação |
|---|---|
| `messages` com `messages[]` | Acha a conexão por `metadata.phone_number_id` (desconhecida: 200 e descarta). Upsert do contato por BSUID (`user_id`/`from_user_id`; telefone e nome do `contacts[]` quando vierem). Upsert da conversa. Insere `whatsapp_messages` (`origin='customer'`, `status='received'`) com `wamid` único: **conflito = duplicata, não enfileira**. Para `type === 'text'`, envia ao Inngest `whatsapp/message.received` com `{ messageId }` e `id: wamid`. Outros tipos: grava `kind` e agenda a resposta curta "só leio texto por enquanto" (uma vez por conversa por dia) |
| `messages` com `statuses[]` | Atualiza `status` por `wamid` (`sent`, `delivered`, `read`, `failed` com `error_code`) |
| `smb_message_echoes` | Grava `direction='out'`, `origin='business_app'`; define `agent_paused_until = now() + 12 h` (W-A8) |
| `account_update` | `PARTNER_REMOVED` ou `ACCOUNT_OFFBOARDED` marca a conexão `disconnected`; `ACCOUNT_RECONNECTED` marca `needs_reconnect` (precisa refazer o fluxo para novo token) |
| `smb_app_state_sync` | Upsert de contatos (nome e telefone), ação `remove` ignorada |
| `history` | Insere mensagens com `origin='history'`, `status='received'` (dedupe por `wamid`); nunca dispara resposta |
| `user_changed_number`, `user_changed_user_id` (mensagens de sistema) | Atualiza o BSUID do contato a partir de `previous_user_id` |

Job `whatsapp-reply` (`triggers: [{ event: 'whatsapp/message.received' }]`, `concurrency: { key: 'event.data.conversationId', limit: 1 }`, `retries: 2`), steps idempotentes:

| Step | Faz |
|---|---|
| `gate` | Carrega mensagem, conversa, contato, conexão. **Sai sem responder** se: conexão não `connected`; `agent_enabled=false`; allowlist não vazia e contato fora dela; conversa pausada (`agent_paused_until > now()`); contato com `opted_out_at`; fora da janela de 24 h (`isWithinServiceWindow`); limite diário do contato estourado (`WHATSAPP_CONTACT_DAILY_LIMIT`, avisa uma vez e silencia). Cada saída grava `status='skipped'` com o motivo em `error_code` |
| `opt-out` | Texto normalizado igual a `sair` ou `parar`: marca `opted_out_at`, envia confirmação fixa e encerra. `voltar` reativa (uma linha) |
| `notice` | Primeiro contato (`notice_sent_at` nulo): envia o aviso fixo de IA e privacidade (seção 9) e marca |
| `read-typing` | `POST /messages` com `status: 'read'` + `typing_indicator` (só chega aqui se vai responder) |
| `generate` | `detectCrisisSignals(texto)`: se verdadeiro, resposta fixa `CRISIS_RESPONSE` (mesma do chat, sem modelo). Senão `loadAgentContext()` (versão ativa, identidade, persona), histórico das últimas 20 mensagens da conversa (`customer` como `user`; `agent` e `business_app` como `assistant`), `generateText({ model, instructions: buildInstructions({ channel: 'whatsapp', ... }), messages, tools: { searchKnowledge }, stopWhen: isStepCount(4), maxOutputTokens })`, `recordUsage` (`feature='whatsapp'`) |
| `send` | Insere `whatsapp_messages` `pending` (`origin='agent'`) **antes** de enviar, `splitForWhatsApp`, envia cada parte, grava `wamid` e `status='sent'` ao receber a resposta; erro `131062` ou de janela marca `failed` e não retenta |

Envio por telefone quando conhecido (`to`), por BSUID (`recipient`) quando o telefone veio omitido. O conteúdo de mensagens nunca vai para log; só `wamid`, ids internos, códigos de erro e contagens.

Modelo de falha: se o job falha depois de enviar e antes de gravar `sent`, o retry pode duplicar a resposta. Mitigação: `pending` com `wamid` nulo detectado no início do step `send` (já existe linha `pending` desta mensagem de origem) pula o reenvio e marca `failed` para revisão humana. Duplicata rara é preferível a silêncio e fica registrada.

### 6.7 Status e controles no admin (aba WhatsApp)

| Região | Conteúdo |
|---|---|
| Conexão | Estado (conectado, precisa reconectar, desconectado), número exibido, nome verificado, qualidade (`quality_rating`), data do onboarding, resultado da sincronização (contatos e histórico, com `sync_error`). Botões **Conectar WhatsApp** (admin, quando desconectado), **Reconectar**, **Desconectar** (confirmação, com o aviso sobre o app) |
| Agente | Switch **Agente respondendo** (admin; padrão desligado, texto explica que o número é a linha real da empresa), campo **Números de teste** (lista de telefones; vazio = todos), contador de respostas hoje |
| Conversas | Lista (contato por nome ou final do número, última mensagem, estado: respondendo, pausado, opt-out), botão **Pausar/Retomar** por conversa, painel com as mensagens (apenas admin, ver D-W2) |

Estados vazio, carregando e erro em pt-BR; a lista atualiza por polling leve (5 s com a aba visível), sem Realtime no MVP.

## 7. Contratos

### 7.1 Server functions (`createServerFn`, todas com `requireRole`; o teste `require-role-coverage` continua valendo)

| Função | Método | Papel | Entrada (zod) / saída |
|---|---|---|---|
| `updateDraftVersionFn` (existente) | POST | staff | ganha `identity` (schema de `domain/identity.ts`) |
| `listDocumentsFn` | GET | staff | `{}` / `{ id, title, sourceType, status, stage, errorMessage, sizeBytes, chunkCount, enabled, createdAt }[]` |
| `createTextDocumentFn` | POST | staff | `{ title, text }` / documento `pending` + evento |
| `createUploadFn` | POST | staff | `{ title, sourceType: 'pdf'\|'video'\|'image', fileName, mimeType, sizeBytes }` (limites por tipo) / `{ documentId, uploadUrl, token }` (URL assinada do Storage) |
| `confirmUploadFn` | POST | staff | `{ documentId }` / confere o objeto no Storage e dispara o evento |
| `toggleDocumentFn` | POST | staff | `{ id, enabled }` |
| `reprocessDocumentFn` | POST | staff | `{ id, mode: 'reembed'\|'full' }` |
| `deleteDocumentFn` | POST | staff | `{ id }` (remove objeto e chunks) |
| `getEmbeddedSignupConfigFn` | GET | admin | `{}` / `{ appId, configId, graphVersion }` (nenhum segredo) |
| `completeEmbeddedSignupFn` | POST | admin | `{ code: string, wabaId: string, phoneNumberId?: string }` / `WhatsappConnectionDto` |
| `getWhatsappConnectionFn` | GET | staff | `{}` / `WhatsappConnectionDto \| null` |
| `updateWhatsappAgentFn` | POST | admin | `{ agentEnabled: boolean, allowlist: string[] }` (via RPC) |
| `disconnectWhatsappFn` | POST | admin | `{}` |
| `listWhatsappConversationsFn` | GET | admin | `{ cursor? }` |
| `getWhatsappConversationFn` | GET | admin | `{ id }` / mensagens |
| `setConversationPausedFn` | POST | admin | `{ id, paused }` (RPC `whatsapp_set_agent_paused`) |

```ts
export type WhatsappConnectionDto = {
  status: "connected" | "needs_reconnect" | "disconnected";
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  qualityRating: string | null;
  agentEnabled: boolean;
  allowlist: string[];
  onboardedAt: string;
  syncError: string | null;
};
```

### 7.2 Eventos Inngest (payload só com ids)

| Evento | Payload | Quem envia | Função |
|---|---|---|---|
| `agent/knowledge.ingest.requested` | `{ documentId, mode: 'full' \| 'reembed' }` | `create*`, `confirmUploadFn`, `reprocessDocumentFn` | `ingestKnowledgeDocument` |
| `whatsapp/message.received` | `{ messageId: number, conversationId: string }` com `id: wamid` | webhook | `whatsappReply` |
| `whatsapp/connection.completed` | `{ connectionId: number }` | `completeEmbeddedSignupFn` | `whatsappSync` |
| cron diário | n/a | Inngest | `whatsappHealthCheck` |

### 7.3 Ports internos (para testes sem rede)

```ts
// features/agent/whatsapp/graph-client.server.ts
export type GraphClient = {
  exchangeCode(code: string): Promise<{ accessToken: string }>;
  listPhoneNumbers(wabaId: string, token: string): Promise<PhoneNumberInfo[]>;
  subscribeApp(wabaId: string, token: string): Promise<void>;
  sendText(args: { phoneNumberId: string; token: string; to?: string; recipient?: string; body: string }): Promise<{ wamid: string }>;
  markReadWithTyping(args: { phoneNumberId: string; token: string; wamid: string }): Promise<void>;
  requestSync(args: { phoneNumberId: string; token: string; syncType: "smb_app_state_sync" | "history" }): Promise<{ requestId: string }>;
};
```

`reply.server.ts` e `connection.server.ts` recebem o `GraphClient` por parâmetro (com implementação real como padrão), o que permite testar o fluxo inteiro com um fake. Toda chamada usa `fetch` com `AbortSignal.timeout`, checa `response.ok` e lança erro tipado com `cause` (regra `error-handling`).

## 8. Dependências, variáveis e ambiente

### 8.1 Pacotes (`pnpm add -E`)

| Pacote | Versão | Onda | Nota |
|---|---|---|---|
| `inngest` | 4.27.0 | 1 | verificado no npm em 2026-12-02 |
| `unpdf` | 2.2.3 | 2 | verificado em 2026-12-02; não instalar `pdfjs-dist` nem `@napi-rs/canvas` |
| `ffmpeg-static` | 5.3.0 | 3 | verificado em 2026-12-02. Libera o `postinstall` em `allowBuilds` do `pnpm-workspace.yaml`; confirmar no S2 que o binário entra no bundle e que traz `libmp3lame` (senão usar `aac`/`m4a`, que a OpenAI também aceita) |
| `inngest-cli` (só dev, via `npx`) | 1.53.0 | 1 | não entra no `package.json` |

Sem nova lib de UI nem de criptografia (`node:crypto`), nem SDK da Meta (`fetch` tipado com zod).

### 8.2 Variáveis (`.env.example` só com nomes)

| Variável | Escopo | Onda | Uso |
|---|---|---|---|
| `META_APP_ID` | servidor | 4 | `FB.init` (devolvido por `getEmbeddedSignupConfigFn`) e troca de código |
| `META_APP_SECRET` | **segredo** | 4 | troca de código e HMAC do webhook |
| `META_CONFIG_ID` | servidor | 4 | `config_id` do Facebook Login for Business |
| `META_GRAPH_VERSION` | servidor | 4 | padrão `v27.0` |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | **segredo** | 4 | string aleatória longa, igual à cadastrada no painel da Meta |
| `WHATSAPP_TOKEN_ENCRYPTION_KEY` | **segredo** | 4 | 32 bytes em base64; rotação exige reencriptar a coluna (item de ADR) |
| `WHATSAPP_CONTACT_DAILY_LIMIT` | servidor | 4 | respostas por contato por dia (padrão no código) |
| `INNGEST_EVENT_KEY` | servidor | 1 | enviar eventos em produção |
| `INNGEST_SIGNING_KEY` | **segredo** | 1 | verificar chamadas do Inngest |
| `INNGEST_DEV` | servidor | 1 | `1` em dev local |

Nenhuma com prefixo `VITE_`; validadas com zod só quando usadas (padrão de `env.server.ts`, que não falha no import nem no build). Em produção entram no projeto da Vercel (Gage). `OPENAI_API_KEY` já existe.

### 8.3 Dev local: túnel obrigatório

O Embedded Signup exige HTTPS com certificado válido e o domínio em **Allowed domains** e **Valid OAuth redirect URIs**; a Meta só entrega webhook a URL HTTPS pública. Sem deploy público, tudo isso passa por túnel (Gage, task S1):

| Item | Decisão |
|---|---|
| Túnel | **Domínio fixo.** `cloudflared tunnel --url` (quick tunnel) gera hostname novo a cada execução, o que obriga reconfigurar callback, domínios permitidos e redirect URIs na Meta toda vez. Preferir ngrok com domínio estático gratuito ou túnel nomeado do cloudflared com hostname próprio. Qual conta e qual domínio é decisão do usuário (D-W7) |
| Vite | `vite.config.ts` precisa de `server.allowedHosts` com o hostname do túnel, senão o Vite recusa o `Host` desconhecido. O Nitro só roda no build (já é assim no `vite.config.ts`), então em dev a rota é atendida pelo Vite |
| Meta | Callback URL `https://<host>/api/whatsapp/webhook` + verify token no painel do app; **um app Meta tem um único callback**: usar um segundo app Meta de teste ("The Self Map Dev") enquanto o app real ainda não tem deploy, para o túnel não sequestrar o webhook de produção quando ele existir |
| Inngest | Terminal 1 `pnpm dev`; terminal 2 `npx --ignore-scripts=false inngest-cli@latest dev -u http://localhost:<porta do pnpm dev>/api/inngest` (confirmar a porta; o padrão do Vite é 5173); `INNGEST_DEV=1`. O Inngest dev server chama o app por localhost, **não precisa do túnel** |
| Produção (futuro) | Vercel Deployment Protection precisa liberar `/api/inngest` e `/api/whatsapp/webhook`; registrar o app no Inngest Cloud; mesmas rotas, sem túnel |

## 9. LGPD, consentimento e segurança

Mensagens de clientes reais vão para a OpenAI. O MVP **não é bloqueado** por isso, mas o plano precisa deixar registrado e implementado o mínimo:

| Item | MVP | Depois |
|---|---|---|
| Aviso na primeira mensagem | Texto fixo (`notices.ts`) enviado antes da primeira resposta: quem é (assistente de IA do The Self Institute), que as mensagens são processadas por IA e por provedor externo, que não substitui profissional de saúde, como sair ("responda SAIR"). Texto final aprovado por Samira e Jonatan (D-W6) | Link da política de privacidade |
| Opt-out | Palavra `sair` (e `parar`) encerra o agente para o contato, com confirmação; `voltar` reativa | Opt-out também pelo admin |
| Base legal e consentimento | Registrar no ADR 0011 que o contato iniciou a conversa (legítimo interesse/execução do atendimento) e o aviso é entregue antes do tratamento; **necessita validação jurídica** antes de ligar o agente em clientes reais | Novo tipo de consentimento em `consents` se o jurídico exigir aceite explícito |
| Transferência internacional e retenção do provedor | Herda R13 do doc 04: verificar termos da OpenAI (retenção, treinamento), usar o que a conta permitir | Contrato/DPA se necessário |
| Retenção e exclusão | Sem exclusão automática. Admin pode excluir a conversa de um contato (função futura simples, `delete` em cascata) | Política de prazo e job de expurgo |
| Quem vê o conteúdo | Só `admin` (D-W2). Colaborador vê status e contagens. ADR 0007 já separa dado sensível; WhatsApp real entra como exceção nomeada | Audit de leitura |
| Crise | Detector determinístico + piso fixo valem no WhatsApp; resposta fixa de crise sem modelo; o número do CVV 188 e SAMU 192 já estão no piso | Moderação de provedor (D-6 do 04) |
| Prompt injection | Conteúdo do cliente e trechos da base seguem como material, nunca instrução (bloco do piso); só staff cria documentos | Revisão E3 |
| Segredos | App secret, verify token, chave de criptografia e token do negócio só no servidor, nunca em log, nunca em evento | Rotação documentada |
| Autenticidade do webhook | HMAC com bytes brutos + `timingSafeEqual`; sem assinatura válida, 401 e nada gravado | mTLS opcional |

ADRs novos a escrever na Onda 5: 0009 e 0010 (herdados do 04: versionamento do agente; ingestão assíncrona e RAG) e **0011** (canal WhatsApp: Cloud API oficial com coexistência, tabelas próprias, token criptografado, armazenamento de conversas e exceção ao ADR 0007).

## 10. Testes

| Alvo | Casos mínimos |
|---|---|
| `domain/identity` | schema aceita parcial e vazio; limite por campo; chave extra rejeitada; `never` com várias linhas; `formatIdentity` omite campos vazios e é determinístico |
| `build-instructions` (estende o existente) | identidade entra depois do piso e antes da persona; vazia não gera bloco; piso, identidade, persona, canal e crise nunca são cortados; `channel: 'whatsapp'` injeta o bloco de formato e `playground` não; estouro continua cortando exemplos antes do guia; orçamento comporta o máximo de piso + identidade + persona |
| `chunking` | como no 04 (vazio, menor que um chunk, alvo e sobreposição, parágrafo, emoji, determinismo) |
| `whatsapp/signature` | assinatura válida passa; corpo alterado em 1 byte falha; cabeçalho ausente, sem prefixo `sha256=` ou com tamanho errado falha sem lançar; hex em maiúsculas; usa bytes brutos (corpo reserializado com espaços diferentes falha) |
| `whatsapp/payload` | texto simples; mensagem sem `wa_id`/`from` só com BSUID; `statuses`; `smb_message_echoes`; `account_update` `PARTNER_REMOVED`; `history` com `chunk_order` fora de ordem; payload com campo desconhecido não quebra; payload de 1000 itens; JSON inválido |
| `whatsapp/opt-out` | `SAIR`, `sair`, ` Sair. `, `PARAR`, com acento e espaços; "não quero sair de casa" não aciona (só mensagem inteira) |
| `whatsapp/window` | exatamente 24 h; 23h59; nulo; relógio injetado |
| `whatsapp/split-message` | menor que o limite; exatamente 4096; sem parágrafo para quebrar; emoji não é cortado ao meio |
| `token-crypto` | ida e volta; chave errada falha; IV diferente a cada cifra; texto adulterado falha na autenticação |
| `webhook-handler` (fake `GraphClient`, banco em memória ou mock tipado) | GET com token certo e errado; POST com assinatura inválida não grava; mensagem repetida (mesmo `wamid`) não enfileira duas vezes; contato novo cria conversa; eco pausa por 12 h; `PARTNER_REMOVED` desconecta; evento de conexão desconhecida é descartado com 200 |
| `reply` (fake `GraphClient` e fake do modelo) | agente desligado, fora da allowlist, pausado, opt-out, fora da janela e limite diário saem sem enviar e gravam `skipped`; crise responde o texto fixo sem chamar o modelo; primeira mensagem envia aviso antes da resposta; resposta longa é dividida; erro `131062` marca `failed` sem retry |
| `connection` (fake `GraphClient`) | token do negócio nunca aparece no DTO nem em log; número escolhido só entre `is_on_biz_app && CLOUD_API`; múltiplos números sem desempate falham com mensagem clara; falha no `subscribeApp` deixa `needs_reconnect` |
| `ingest` (fakes de extração e de embedding) | cada tipo gera `extracted_text`; `reembed` não chama transcrição nem visão; reexecutar não duplica chunks; falha marca `failed` com mensagem curta; vídeo com mp3 acima de 24 MB falha com a mensagem do teto |
| `search` | ordena por similaridade; sem documento `ready`, a tool nem é registrada; documento desligado não aparece |
| Cobertura de server routes | `EXPECTED_PUBLIC` passa a `["src/routes/api/inngest.ts", "src/routes/api/whatsapp/webhook.ts"]`, cada uma com `// public-server-route: <motivo>`; teste novo: toda rota pública marcada **referencia verificação de assinatura** (`verifyMetaSignature` ou `serve(`) no mesmo arquivo |
| RLS (SQL, `supabase/tests`, `begin; set local role ...; rollback;`) | `ai_agent_versions.identity` imutável fora de draft; `anon` e `client` sem acesso a documentos, chunks e a todas as tabelas `whatsapp_*`; colaborador lê status da conexão mas **não** lê `access_token_ciphertext` nem mensagens; só admin lê conversas e usa as RPCs de agente/pausa; `match_ai_knowledge` bloqueia `client` e `anon` e aceita `service_role`; só uma conexão não desconectada; `wamid` único |
| E2E manual (Hubia) | roteiro por onda (seção 12); WhatsApp só com número de teste (D-W8) |

Cobertura alvo 80% na lógica nova. TDD nas funções puras (`superpowers:test-driven-development`).

## 11. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R-W1 | **Coexistência exige Tech Provider** (Solution Partner ou Tech Provider), que exige verificação do negócio e App Review; a doc não descreve caminho para "só o meu número". Pode travar a Onda 4 | S0 primeiro e antes de qualquer outra coisa da Onda 4. Testar em modo desenvolvimento com papel de admin/testador no app (a doc diz que as permissões aparecem para esses papéis) e confirmar com a Meta. Se travar, o caminho oficial é concluir o Tech Provider, que a 2V precisaria de qualquer forma para onboardar outros clientes (visão multi-tenant) |
| R-W2 | Troca de código falhando (relatos de erro `36008` na coexistência, não oficiais) | S0 testa com e sem `redirect_uri`; registrar a variante que funciona; erro vira mensagem acionável na UI, nunca stack |
| R-W3 | Agente responder cliente real durante testes (o número é a linha da empresa) | `agent_enabled=false` por padrão, allowlist, número de teste separado (D-W8), pausa por eco |
| R-W4 | Um app Meta tem um callback único; túnel de dev sequestra produção | App Meta de teste separado (seção 8.3) |
| R-W5 | Sync de contatos e histórico só pode rodar **uma vez**, em até 24 h do onboarding; se falhar, só refazendo o onboarding | `request_id` e `sync_error` visíveis; job dispara logo após conectar; documentar para o usuário manter o app WhatsApp Business aberto |
| R-W6 | `ffmpeg-static` não entrar no bundle da função (Nitro), estourar 250 MB, faltar `/tmp` ou `libmp3lame` | Spike S2 em preview da Vercel antes de M1; fallback opção B (áudio no navegador); "large functions" (beta) como alternativa de tamanho |
| R-W7 | Vídeo longo excede a duração da função (300 s Hobby) | Steps separados (extrair, transcrever), teto de entrada 200 MB e mp3 de 24 MB; plano da Vercel e do Supabase definem o teto real (D-W5) |
| R-W8 | Storage Free do Supabase limita arquivo a 50 MB | Perguntar o plano; ajustar teto de vídeo; opção B resolve (só áudio sobe) |
| R-W9 | Idioma: o piso de segurança fixa pt-BR; campo `language` da identidade pode contradizer | MVP só `pt-BR` na UI (campo existe no schema, UI exibe um select de um item); abrir outros idiomas exige revisar o piso |
| R-W10 | Duplicidade de resposta no retry do job após envio | `pending` antes de enviar + detecção no retry (6.6); `concurrency` por conversa |
| R-W11 | Mensagens em sequência rápida geram várias respostas | `concurrency` 1 por conversa serializa; o histórico do segundo job já inclui a segunda mensagem; refinamento (`debounce`) fica para depois se incomodar |
| R-W12 | Prompt injection via base, via mensagem de cliente ou via imagem/vídeo (texto dentro da mídia) | Piso item 4; trechos como referência; só staff alimenta a base; E3 de segurança |
| R-W13 | Conteúdo de conversa real em banco, logs e `ai_usage` | Nunca logar corpo; `ai_usage` sem conteúdo; leitura restrita a admin; ADR 0011 |
| R-W14 | Validade do token do negócio desconhecida | Health check diário e `needs_reconnect` |
| R-W15 | Nome de método `DELETE subscribed_apps` e variações de override não confirmados na doc lida | Spike S0 confirma antes de implementar "Desconectar" |
| R-W16 | Custo (OpenAI) sem preço configurado para `gpt-transcribe` e visão | `pricing.ts` pendente (D-2 do 04); UI nunca mostra zero para preço desconhecido |

## 12. Ondas e tasks

Legenda: Dara = banco, Lorraine = dev sênior, Gustavo = dev pleno, Lais = direção de UI, Hubia = QA, John = review, Gage = DevOps/PR/Vercel/túnel/envs. Toda task termina com lint, typecheck, testes e `pnpm build` verdes; migrations só pela Dara; `git push` e `gh pr` só pelo Gage; commits por feature. Skills: TDD nas funções puras, `systematic-debugging` em falha, `verification-before-completion` antes de dar como pronto.

### Onda 0: spikes e pré-requisitos (paralelos entre si, desbloqueiam as demais)

| ID | Agente | Entrega | Pronto quando | Bloqueia |
|---|---|---|---|---|
| S0 | Lorraine + Gage + usuário (dados da seção 13) | **Spike Meta**: com o app e a configuração do usuário, rodar o popup de coexistência no túnel (modo desenvolvimento, usuário com papel no app), capturar o evento de sessão e o `code`, trocar por token, listar números (`is_on_biz_app`), assinar `subscribed_apps`, ver chegar um webhook de teste. Confirmar: Tech Provider necessário ou não para o caso, método de `DELETE subscribed_apps`, validade do token, formato do evento `FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING`, variante do `redirect_uri` | Roteiro documentado em nota no PR com o que funcionou e o que a Meta recusou; decisão "seguimos em modo desenvolvimento" ou "precisa concluir Tech Provider" | W1 a W6 |
| S1 | Gage | Túnel com domínio fixo, `server.allowedHosts` no `vite.config.ts`, `.env.example` com as variáveis novas, documentação no `.claude/CLAUDE.md` (comando do túnel, comando do Inngest dev) | `pnpm dev` + túnel respondem `GET /api/whatsapp/webhook` de fora; Meta aceita a URL de callback | S0, W3 |
| S2 | Gage + Lorraine | **Spike ffmpeg**: rota/função mínima que roda `ffmpeg-static` em preview da Vercel, converte um MP4 de 50 MB em mp3 mono 32 kbps; medir bundle, `/tmp`, tempo, `libmp3lame` | Números registrados em nota; decisão A (servidor) ou B (navegador) | M1 |
| S3 | Lorraine | Verificar em `pnpm dev` que `FB` SDK carrega só na aba WhatsApp e que `request.text()` num server route entrega os bytes brutos (base do HMAC) | Teste de integração mínimo verde | W3 |

### Onda 1: fundação (paralela)

| ID | Agente | Entrega | Arquivos | Pronto quando |
|---|---|---|---|---|
| F1 | Dara | Três migrations (4.1, 4.2, 4.3) + RPCs + testes de RLS; regenerar `types.ts` | `supabase/migrations/20261202000100..000300_*.sql`, `supabase/tests/{ai_identity,ai_knowledge,whatsapp}_rls.test.sql`, `src/integrations/supabase/types.ts` | Aplicadas em dev; RLS por papel verde (anon, client, collaborator, admin, service_role); busca vetorial usa o HNSW (`EXPLAIN`); token sem grant de leitura; uma conexão viva |
| F2 | Lorraine | Inngest base + deps | `package.json`, `pnpm-lock.yaml`, `src/integrations/inngest/client.ts`, `src/routes/api/inngest.ts`, `server-route-coverage.test.ts` (marcadores e teste novo de assinatura), `.env.example`, `models.ts` (`TRANSCRIPTION_MODEL_ID`), `pricing.ts` (entradas novas, "indisponível" sem valor) | Função de teste aparece no dev server do Inngest; rota pública passa no teste de cobertura |
| F3 | Gustavo | **Domínio puro (TDD)**: `identity.ts`, `build-instructions` (identidade + canal), `chunking.ts`, `domain/whatsapp/*` | `src/features/agent/domain/**` e `.test.ts` | Casos da seção 10 verdes; sem I/O no domínio |
| F4 | Lais | Direção visual das abas Identidade, Base (com estados de processamento e upload) e WhatsApp (conexão, agente, conversas), 375/768/1440 | nota no PR | Layouts definidos antes de T3, M3, W2, W5 |

### Onda 2: treinamento com texto e PDF (Marco M2: equipe define identidade, alimenta a base e vê o agente usar no chat)

| ID | Agente | Entrega | Depende de | Pronto quando |
|---|---|---|---|---|
| T1 | Lorraine (server) + Gustavo (UI) | Identidade: `identity` em `updateDraftVersionFn`/`getAgentVersionFn`, `agent-context.server.ts` (extrai do `chat-handler` o carregamento da versão ativa para uso comum), aba **Identidade** com prévia | F1, F3, F4 | Editar, publicar e reverter identidade junto da versão; o chat do admin usa a identidade (verificação manual) |
| T2 | Lorraine | Ingestão `text` e `pdf`: `ingest-document.ts`, `extract-pdf.server.ts`, `knowledge-fns.ts` (listar, criar texto, upload, confirmar, ligar/desligar, reprocessar `reembed`, excluir) | F1, F2, F3 | PDF e texto viram chunks com embedding; reexecutar não duplica; falha marca `failed` com mensagem; `ai_usage` de embedding gravado |
| T3 | Gustavo | Aba **Base de conhecimento**: tabela com badge de status e estágio, upload (PDF, texto colado), reprocessar, desligar, excluir, polling enquanto houver `pending/processing` | T2, F4 | Fluxo completo na UI; estados vazio, erro e carregando; mobile em cards |
| T4 | Lorraine | `search.server.ts` + tool `searchKnowledge` no `chat-handler` + exibição das fontes no chat (parte `tool-searchKnowledge` colapsável) | T2 | Pergunta sobre um PDF faz o agente buscar e citar o documento; sem documento `ready` a tool nem é registrada |
| T5 | Hubia + John | Roteiro e2e de M2 e review | T1 a T4 | Sem achado crítico aberto |

### Onda 3: vídeo e imagem (sobre M2, depende de S2)

| ID | Agente | Entrega | Depende de | Pronto quando |
|---|---|---|---|---|
| M1 | Lorraine | `extract-video.server.ts` (ffmpeg -> mp3 -> `gpt-transcribe`), tetos e mensagens de erro, limpeza do mp3 intermediário | T2, S2 | MP4 e MOV reais viram texto e chunks; vídeo acima do teto falha com mensagem clara; `ai_usage` de transcrição gravado |
| M2 | Lorraine | `extract-image.server.ts` (visão) | T2 | PNG/JPEG/WebP com texto e com cena viram texto e chunks; `ai_usage` de visão |
| M3 | Gustavo | UI: tipos de upload (vídeo, imagem), barra de envio, estágio ("extraindo áudio", "transcrevendo", "descrevendo"), aviso de tempo, texto do limite | M1, M2, F4 | Fluxo completo; erro legível |
| M4 | Hubia + John | Teste ponta a ponta com vídeo e imagem reais; review | M1 a M3 | Vídeo de teste responde corretamente no chat do admin |

### Onda 4: WhatsApp (pode rodar em paralelo às Ondas 2 e 3 depois de F1, F2, F3, S0 e S1; o `searchKnowledge` entra no fim)

| ID | Agente | Entrega | Depende de | Pronto quando |
|---|---|---|---|---|
| W1 | Lorraine | `graph-client.server.ts`, `token-crypto.server.ts`, `connection.server.ts`, `whatsapp/env.server.ts`, `getEmbeddedSignupConfigFn`, `completeEmbeddedSignupFn`, `disconnect`, `whatsapp-sync` | F1, F2, S0 | Fluxo 6.5 funciona com o número de teste; token criptografado; sync disparado e `request_id` gravado |
| W2 | Gustavo | Aba **WhatsApp**: botão Conectar (SDK carregado sob demanda, escuta do evento, espera de `code` e evento), cartão de status, reconectar e desconectar | W1, F4 | Conectar pela UI com o número de teste; erros em pt-BR |
| W3 | Lorraine | Rota `webhook.ts` + `webhook-handler.server.ts` (verificação, assinatura, todos os campos da 6.6) | F1, F3, S1, S3 | Meta valida a URL; mensagem real aparece em `whatsapp_messages`; duplicata não enfileira; eco pausa |
| W4 | Lorraine | Job `whatsapp-reply` + `reply.server.ts` (gate, opt-out, aviso, lido/digitando, geração, envio, divisão, `ai_usage`) sem base de conhecimento | W3, F3, T1 (identidade) | Mensagem de texto do número de teste recebe resposta do agente com persona e identidade; crise responde texto fixo; idempotente |
| W5 | Gustavo | Switch do agente, números de teste, lista de conversas, pausa/retomada, painel de mensagens (admin) e RPCs ligadas | W3, F4 | Pausar impede resposta; eco do app pausa; allowlist funciona |
| W6 | Lorraine | Plugar `searchKnowledge` no `whatsapp-reply` | W4, T4 | Pergunta sobre documento no WhatsApp é respondida com a base |
| W7 | Hubia + John + security-reviewer | E2E com número de teste (D-W8), review de assinatura, segredos, idempotência e vazamento em log | W1 a W6 | Roteiro completo sem falha crítica |

### Onda 5: fechamento

| ID | Agente | Entrega | Depende de |
|---|---|---|---|
| Z1 | John + security-reviewer | Review de segurança geral (HMAC, SSRF não se aplica sem URL, token, RLS, prompt injection por mídia) | tudo |
| Z2 | Willem + orquestrador | ADRs 0009, 0010, 0011; atualizar `01-arquitetura.md` (usos de service role: webhook, jobs, `match_ai_knowledge`, `ai_usage`), `.claude/CLAUDE.md` (envs, túnel, Inngest dev), status em `modules.ts`, Obsidian/Karposs | tudo |

### Onda 6 (depois, nesta ordem): Tipos e Exemplos (D1 a D4 do 04), Uso/limites (E1, E2 do 04, agora com custo de transcrição e visão), fonte `url`, mensagens de áudio recebidas no WhatsApp (reusa `transcribe`; OGG é aceito pela OpenAI), templates fora da janela de 24 h, `debounce` de mensagens em sequência.

Paralelismo e dono (resumo):

| Janela | Em paralelo |
|---|---|
| Onda 0 | S0 (Lorraine + Gage + usuário), S1 (Gage), S2 (Gage + Lorraine), S3 (Lorraine) |
| Onda 1 | F1 (Dara), F2 (Lorraine), F3 (Gustavo), F4 (Lais) |
| Ondas 2 e 4 | Faixa de treinamento (T1 a T5) com Lorraine + Gustavo e faixa WhatsApp (W1 a W7) com Lorraine + Gustavo disputam as mesmas pessoas: com duas pessoas, fazer T2 e W1 em paralelo (backends), depois T3 e W2/W5 (UIs). Conflito possível só em `the-self-ai.tsx` (abas) e `routeTree.gen.ts` (regenerar) |
| Onda 3 | M1 e M2 (Lorraine) em sequência curta; M3 (Gustavo) em paralelo |

## 13. O que pedir ao usuário (Meta e ambiente)

| # | Pedido | Para quê |
|---|---|---|
| 1 | **Confirmar a situação do app Meta**: o app está em modo desenvolvimento ou ativo? A empresa (portfólio de negócios) tem a **verificação do negócio** concluída? O negócio já aceitou os termos de **Tech Provider** ou o app já passou por **App Review** com `whatsapp_business_management` e `whatsapp_business_messaging` em acesso avançado? | R-W1: define se a Onda 4 anda em modo desenvolvimento ou depende de aprovação |
| 2 | Dar acesso de **administrador ao app** (papel de admin/desenvolvedor/testador) para quem vai rodar o spike, e acesso ao painel do app em developers.facebook.com | Popup de coexistência só aparece para quem tem papel no app em modo desenvolvimento |
| 3 | Informar `META_APP_ID` e `META_APP_SECRET` do app (em canal seguro, direto no `.env.local`/Vercel, nunca em chat ou repositório) | Troca de código e HMAC |
| 4 | No painel do app, criar uma configuração do **Facebook Login for Business** com a variação **WhatsApp Embedded Signup**, versão v4 ou superior (v5 se disponível), permissões `whatsapp_business_management` e `whatsapp_business_messaging`; informar o `config_id` (`META_CONFIG_ID`) | `FB.login` |
| 5 | No painel do app: **Allowed domains** e **Valid OAuth redirect URIs** com o domínio do túnel (e depois o de produção), login por JS SDK ativado; assinar os campos de webhook `messages`, `account_update`, `history`, `smb_app_state_sync`, `smb_message_echoes` | Popup e eventos |
| 6 | Informar a **Callback URL** definitiva e escolher o **verify token** (string longa aleatória; Gage gera e registra como `WHATSAPP_WEBHOOK_VERIFY_TOKEN`). Callback em dev: `https://<domínio do túnel>/api/whatsapp/webhook`; em produção: `https://<domínio>/api/whatsapp/webhook` | Verificação do webhook |
| 7 | Autorizar um **segundo app Meta de teste** (ou aceitar o risco de um único callback para dev e produção) | R-W4 |
| 8 | Um **número de teste**: chip/linha reserva com **WhatsApp Business app (versão 2.24.17 ou superior)** instalado e já usado (ver D-W3 sobre a idade do número), mais 1 ou 2 celulares de equipe para conversar com ele. **Não usar a linha real da empresa nos testes** | Testar coexistência sem responder cliente real |
| 9 | Dizer se a conta Meta/negócio e o número real estão em país e situação que a coexistência aceita (a doc lida não lista países; confirmar no spike S0) | R-W1 |
| 10 | Informar o **plano do Supabase** (Free limita arquivo a 50 MB; Pro, 500 GB) e o **plano da Vercel** (duração de função 300 s no Hobby, até 800 s no Pro) | Tetos de vídeo (D-W5) |
| 11 | Escolher e fornecer o serviço de **túnel** (domínio fixo): ngrok com domínio estático ou cloudflared com hostname próprio | S1 |
| 12 | Aprovar o **texto do aviso de IA e privacidade** da primeira mensagem e do `sair` (Samira e Jonatan) | LGPD, antes de ligar em clientes reais |

## 14. Decisões em aberto

| # | Decisão | Recomendação do Willem |
|---|---|---|
| D-W1 | Seguir direto com a Onda 4 ou condicionar à resposta do item 1 da seção 13? | Começar S0 hoje; construir W3/W4 (webhook e resposta, que não dependem do popup) em paralelo usando o número de teste e o app em desenvolvimento |
| D-W2 | Quem lê o conteúdo das conversas do WhatsApp no admin? | Só `admin`, com aviso; colaborador vê status e contagens. Registrar exceção no ADR 0007 (ADR 0011). A empresa já vê essas mesmas conversas no app WhatsApp Business |
| D-W3 | Sincronizar **histórico** (180 dias) além dos contatos? A chamada só pode ser feita uma vez em até 24 h | Contatos sim. Histórico sim se o cliente aceitar no app: a chamada é a única chance e o agente ganha contexto, mas aumenta o volume de dado pessoal armazenado. Se o usuário preferir minimizar dados, só contatos |
| D-W4 | Agente liga por conta própria após conectar? | Não: `agent_enabled=false` até o admin ligar (W-A7) |
| D-W5 | Teto de vídeo no MVP | 200 MB de entrada e mp3 de até 24 MB (cerca de 90 min). Ajustar pelo plano do Supabase (Free: 50 MB) |
| D-W6 | Texto do aviso de IA, da saudação e do `sair` | Willem entrega o esqueleto na W4; Samira e Jonatan aprovam |
| D-W7 | Domínio do túnel | Domínio fixo (ngrok estático ou cloudflared nomeado); quem paga e qual conta é do usuário |
| D-W8 | Número de teste dedicado | Obrigatório para W7; sem ele a Onda 4 só testa até o webhook, não o ponta a ponta de resposta |
| D-W9 | Mensagem de áudio e imagem recebidas | Fora do MVP; áudio é a primeira extensão (Onda 6) |
| D-W10 | Modelo de chat do agente no WhatsApp | Mesmo da versão ativa (`ai_agent_versions.model`); sem modelo separado |
| D-2 (do 04) | Preços por 1M tokens, agora incluindo `gpt-transcribe` e visão | Usuário informa; `pricing.ts` mostra "indisponível" até lá |
