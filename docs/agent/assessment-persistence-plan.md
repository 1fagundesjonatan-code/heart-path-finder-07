# Fase 0: o teste do site passa a gravar o resultado no banco

Data: 2026-12-22. Autor: architect. Status: **passo 0.2 (banco) feito e aplicado em produção em 2026-12-22**; falta o lado do site (0.3 em diante). Decisões da seção 11 aprovadas pelo dono.
Prioridade do dono: **esta fase vai primeiro, antes do OTP** (`voice-otp-plan.md`). Ela é só do **site (Vercel) + Supabase**; não toca o Render nem o app.

> [!important] Atualização 2026-12-22 (decisões do dono e especificação oficial)
> Este plano é a **fase 0a**. Foi alinhado a `mapas-whatsapp-plan.md` (entrega do Mapa pelo WhatsApp) e a `mapas-cliente-spec.md`. O que mudou aqui:
>
> | Mudança                                                                                                                                                                                                                                                            | Onde                                                |
> | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
> | O cartão vem **antes do resultado** (decisão do dono de 17/12, plano 10 R9; a pessoa "informa o telefone e recebe o resultado"). Saída "ver agora, sem WhatsApp" para quem não quer ou não tem WhatsApp. Antes eu havia proposto depois do resultado, sem barreira | Seção 3                                             |
> | O resultado gravado é uma **hipótese** (padrão do teste). O "tipo reconhecido pela pessoa" é outro campo, na jornada, e **nunca** altera `assessment_results`                                                                                                      | Seção 5.3; `mapas-whatsapp-plan.md` seções 9.2 e 13 |
> | Novo consentimento obrigatório para receber no WhatsApp: **`whatsapp_messages`** (opt-in da Meta); `journey_records` é pedido na **acolhida**, não no cartão                                                                                                       | Seção 4                                             |
> | A RPC **parte do rascunho `submit_enneagram_lead`** (worktree `letras`, plano 07) **sem `guide_sessions`** (D4 do plano 10); o nome final é do `data-engineer`                                                                                                     | Seção 5.3                                           |
> | O telefone passa a ser **verificado no site** (código por WhatsApp) antes de qualquer envio (ADR 0022); isso é a fase 0b, não 0a. Na 0a o telefone é gravado como **não verificado** e nada é enviado                                                              | `mapas-whatsapp-plan.md` seções 2 e 3               |
> | Depois do cartão vêm: link do resultado por WhatsApp (0b), **acolhida roteirizada** (0c) e Mapa de Partida em PDF (0d)                                                                                                                                             | `mapas-whatsapp-plan.md` seção 2                    |

## 0. Por que existe

- A base do Guia passou a ser **"quem fez o teste"** (decisão do dono). Hoje `assessments` e `assessment_results` têm **0 linhas** e nenhum código grava nelas.
- Gravar o resultado também destrava o **tipo do Eneagrama no Guia**: `voice_caller_assessment` só devolve algo se existir avaliação concluída de um contato com telefone e consentimento `ai_memory`.
- Sem esta fase, o OTP seria entregue com um porteiro que barra todo mundo.

## 1. Como é hoje (lido no código em 2026-12-22)

| Ponto                        | Fato                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Onde                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Rota                         | `/eneagrama` renderiza `EnneagramTest`; a landing (`/`) tem a lista de espera e os CTAs para o teste                                                                                                                                                                                                                                                                                                                                                                                      | `src/routes/eneagrama.tsx`, `src/routes/index.tsx`                              |
| Fluxo                        | Reducer puro `intro -> reminder -> quiz -> results`; **162 afirmações**, escala 1 a 5, 15 a 25 min                                                                                                                                                                                                                                                                                                                                                                                        | `domain/quiz-state.ts`, `data/enneagram.ts`, `content.ts`                       |
| Onde grava                   | Só **progresso parcial** em `localStorage` (`eneagrama:progresso:v1`), no aparelho, enquanto `phase === "quiz"`                                                                                                                                                                                                                                                                                                                                                                           | `domain/saved-progress.ts`, `hooks/use-saved-progress.ts`                       |
| Ao chegar no resultado       | O efeito chama `clear()` (**apaga o progresso**) e o `Results` calcula tudo na hora com `computeScores(answers)`. O resultado **não é guardado em lugar nenhum**; recarregar a página no resultado devolve à capa e perde tudo (`parseProgress` rejeita respostas completas)                                                                                                                                                                                                              | `enneagram-test.tsx` linhas 41-44, `results.tsx`                                |
| Onde o resultado é calculado | `computeScores` e `computeDimensionScore` em `domain/scoring.ts` (puras, pontuação 0 a 100 por tipo, empate desfeito pelo menor número de tipo); constante `INSTRUMENT_VERSION = "enneagram-v1"`                                                                                                                                                                                                                                                                                          | `domain/scoring.ts`                                                             |
| Texto que fica falso         | "Seu resultado atual não fica salvo" (diálogo de refazer, `results.tsx:222`); landing diz "Resultado na hora, sem e-mail" (continua verdade: o cartão é opcional)                                                                                                                                                                                                                                                                                                                         | `results.tsx`, `landing/content.ts`                                             |
| Identidade                   | Nenhuma: sem login, sem `anonymous_id` no cliente, sem chamada ao servidor no teste                                                                                                                                                                                                                                                                                                                                                                                                       | feature `eneagrama` inteira                                                     |
| Telefone já coletado antes?  | **Só na lista de espera** (landing): nome, e-mail e telefone são **obrigatórios** no `WaitlistForm`, gravados por `capture_lead` (telefone em `+55...`, estágio `lead_captured`). O teste **não sabe** quem é essa pessoa (sem sessão), então não dá para saber se o lead já tem telefone. Leads vindos do WhatsApp (`crm_leads`) têm telefone, mas não passam pelo teste                                                                                                                 | `features/waitlist/*`, `features/crm`                                           |
| Privacidade                  | `/privacidade` ainda é rota pendente; `WAITLIST_CONSENT_VERSION` é um `shortcut` ("política ainda não publicada")                                                                                                                                                                                                                                                                                                                                                                         | `landing/content.ts` (`pendingRoutes`), `waitlist/schemas.ts`                   |
| Banco (já existe)            | `capture_lead(...)` (service_role; upsert por e-mail, **não** sobrescreve telefone existente, grava consentimentos e o evento `lead_captured`); `track_event`; `consents` (ledger append-only; `has_active_consent`); `assessments` com `contact_id`, `anonymous_id`, `answers jsonb`, `status/completed_at`; `assessment_results` com `scores`, `primary_type`, `scoring_version`; seed de eventos `test_started`, `test_completed`, `result_viewed` com promoção de estágio por trigger | `20261124000300_events_consents_assessments.sql`, `...000600_seed_catalogs.sql` |
| Enum `consent_type`          | `terms, privacy, marketing, ai_memory, enneagram_profile_share`. **Não há tipo para "guardar dado sensível"**                                                                                                                                                                                                                                                                                                                                                                             | idem                                                                            |
| Constraint de `instrument`   | `^[a-z][a-z0-9_]{1,59}$`: **não aceita hífen**, então o `enneagram-v1` do código não serve como `instrument`                                                                                                                                                                                                                                                                                                                                                                              | idem                                                                            |

## 2. Princípios (ADR 0005, 0007, 0008 e regras do time)

- **Nada de escrita anônima direta nas tabelas.** O navegador fala só com uma server function (`createServerFn`), que usa `service_role` e chama **uma RPC** `SECURITY DEFINER`. `anon` e `authenticated` seguem sem `INSERT` em `assessments`/`assessment_results`.
- **Resultado é dado sensível** (ADR 0007): só é gravado ligado a uma pessoa, com consentimento explícito e granular, nunca pré-marcado. Sem preencher o cartão, tudo continua como hoje: nada vai ao servidor.
- **As notas são recalculadas no servidor**; o navegador só envia as respostas.
- Features independentes: `eneagrama` não importa de `waitlist`/`crm`. O que as duas usam (telefone, rate limit) sobe para `src/lib/`.
- Sem camada de compatibilidade, sem flag: migration aditiva primeiro, depois o deploy do site.

## 3. Onde pedir o telefone (e o resto)

**Antes do resultado**, como decidiu o dono em 17/12 e como pede o produto ("informe o telefone e receba o seu Mapa no WhatsApp"). Quando a pessoa termina as 162 afirmações, a tela vira o cartão **"Receba o seu resultado"**; ao concluir, o resultado aparece na tela (e, na fase 0b, chega também pelo WhatsApp). Fica no cartão uma saída clara, **"Ver agora, sem WhatsApp"**: grava com o telefone **não verificado**, não envia nada e mostra o resultado, para não perder quem não quer ou não tem WhatsApp. O risco conhecido é a queda de conclusão no último passo (R9 do plano 10: medir a taxa do cartão, seção 10 deste plano); se for alta, a alternativa é voltar o cartão para depois do resultado.

Por que o telefone vira "receba no WhatsApp" e não "preencha seus dados": a troca é explícita e o opt-in da Meta já nasce no mesmo texto.

Campos do cartão (react-hook-form + zod, mesmo padrão e componentes `ui/*` do `WaitlistForm`):

| Campo                | Regra                                                                                                                                                                                                                                                                                                                                               |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nome                 | obrigatório, 2 a 120 caracteres                                                                                                                                                                                                                                                                                                                     |
| E-mail               | obrigatório (é a chave de `capture_lead`), minúsculo, até 254                                                                                                                                                                                                                                                                                       |
| WhatsApp com DDD     | obrigatório; máscara `(DD) 9XXXX-XXXX` (`formatBrPhoneInput`); `inputMode="tel"`, `autoComplete="tel-national"`; normalizado para `+55...` (`normalizeBrPhone`). Texto ao lado: "Vamos usar este número para enviar um código de verificação por WhatsApp quando você entrar no app do Guia." (também é o opt-in da mensagem iniciada pela empresa) |
| Consentimentos       | seção 4                                                                                                                                                                                                                                                                                                                                             |
| `website` (honeypot) | oculto, deve vir vazio                                                                                                                                                                                                                                                                                                                              |

Pré-preenchimento (P2, opcional): o formulário da lista de espera poderia guardar nome/e-mail/telefone no `localStorage` do aparelho ao enviar, e o cartão ler dali. **Não** há como pré-preencher pelo servidor sem prova de identidade (revelaria dado de quem digitar o e-mail de outra pessoa).

Depois de salvar, o cartão vira confirmação: "Resultado guardado. Para conversar com o Guia, abra o app e entre com este WhatsApp." (link do app configurável em `content.ts`).

## 4. Consentimento (ADR 0007)

A ADR exige: tabela append-only, finalidade, versão do texto, caixa **não pré-marcada**, categoria sensível com opt-in próprio. Aplicado ao cartão:

| #   | Caixa                                                                                                                              | Obrigatória?                                                | `consent_type`                                  | Para que serve                                                                                                                                                                                                               |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | "Li e aceito os Termos de Uso e a Política de Privacidade" (com links)                                                             | Sim                                                         | `terms` e `privacy` (duas linhas, mesma versão) | Base do tratamento de dados cadastrais                                                                                                                                                                                       |
| 2   | "Autorizo o The Self Map a guardar minhas respostas e meu resultado do Eneagrama (são dados sensíveis sobre minha personalidade)." | **Sim, para guardar**                                       | **novo: `assessment_storage`**                  | ADR 0007 item 2: dado sensível precisa de opt-in próprio; hoje não existe tipo para isso                                                                                                                                     |
| 2b  | "Quero receber meu resultado e meus códigos de acesso por WhatsApp neste número." (nome da empresa e canal explícitos)             | **Sim, para receber no WhatsApp** (sem ela, só "ver agora") | **novo: `whatsapp_messages`**                   | Opt-in exigido pela Meta para mensagens iniciadas pela empresa; registrado no ledger com versão e origem `eneagrama_card`                                                                                                    |
| 3   | "Quero que o Guia lembre das nossas conversas e use meu tipo do Eneagrama."                                                        | Não (começa desmarcada)                                     | `ai_memory`                                     | Habilita memória e tipo no Guia (`voice_caller_assessment` e `voice_recent_turns` por consentimento)                                                                                                                         |
| 4   | "Quero receber novidades e conteúdos."                                                                                             | Não (desmarcada)                                            | `marketing`                                     | Comunicação                                                                                                                                                                                                                  |
| -   | Compartilhar o resultado com a equipe                                                                                              | **Não coletar agora**                                       | `enneagram_profile_share`                       | Só dá à equipe (admin/operator) acesso ao resultado **individual**. Nenhuma funcionalidade atual precisa; coletar sem uso fere a minimização. Entra quando existir um caso (ex.: encaminhar a um profissional). Decisão 11.3 |

Sem a caixa 3, o login no Guia funciona (a elegibilidade é "fez o teste"), mas o Guia fica **sem memória e sem tipo**. O texto do cartão diz isso em uma frase.

Versionamento: constante por texto (`document_version`, até 40 caracteres), por exemplo `2026-12-23.v1`, trocada a cada mudança de redação. **Bloqueio:** os textos de termos, privacidade e das caixas 2 e 3 precisam estar **publicados e validados** antes de ligar o cartão em produção (**Necessita validação jurídica**, como a própria ADR 0007 registra). Hoje `/privacidade` é rota pendente e a versão do consentimento da lista de espera é um `shortcut`.

Esclarecer no texto a diferença entre dois consentimentos que o dono vai ver no produto: o `ai_memory` do CRM (site) e o aceite de gravar a transcrição de cada ligação (app). Cada um tem sua tela e finalidade.

Controle do titular (ADR 0007 item 5: ver, exportar, excluir, revogar) **não entra na fase 0**, mas passa a ser necessário porque agora há dado sensível guardado. Mínimo antes de abrir ao público: **procedimento de exclusão por solicitação** (runbook SQL do `data-engineer`: apagar o contato apaga avaliações e resultados em cascata) e e-mail/WhatsApp de suporte no texto do cartão. Tela de autoatendimento fica para depois, como pendência registrada.

## 5. Gravação: server function + RPC (sem escrita anônima)

```
Navegador (cartão)                 Server function (Vercel)                   Supabase
 respostas, nome, e-mail,           1. honeypot, rate limit por IP             RPC save_enneagram_result
 telefone, consentimentos,    --->  2. Zod (completo, ids, telefone)    --->   (SECURITY DEFINER, só service_role)
 attemptId, utm                     3. recalcula notas (computeScores)         - contato (capture_lead + telefone)
                                    4. monta args e chama a RPC                - assessments + assessment_results
                              <---  5. { ok: true } (nunca diz se o                - consents (ledger)
                                       contato já existia)                      - evento result_saved
```

### 5.1 Server function

`src/features/eneagrama/functions/save-result-fns.ts` (padrão de `waitlist-fns.ts`):

1. `inputValidator` com `saveResultInputSchema` (Zod, `.strict()`).
2. Honeypot (`website !== ""` responde `ok` sem gravar) e tempo mínimo de preenchimento do **cartão** (3 s, `cardStartedAt`).
3. Rate limit por IP: 5 por 10 min (mesma função do waitlist, movida para `src/lib/rate-limit.ts`). Em Vercel serverless a memória é por instância (já está documentado como `shortcut` no waitlist): **a contenção que vale é a do banco** (5.3); como reforço, avaliar `BotID`/regra do firewall da Vercel na rota (P1, ver 9).
4. `buildSaveResultArgs(input)` (puro, testável): recalcula `computeScores(answers)` com a lista `questions` do servidor; `primary_type = ranking[0].type`; `scores` como `{"1": 62.5, ...}`; `instrument` fixo; monta `p_consents`.
5. `createServiceRoleClient().rpc("save_enneagram_result", args)`. Mapeamento de erro por `error.code`: `22023` -> "Confira seus dados e tente novamente."; `54000` (limite) -> "Muitas tentativas. Aguarde e tente de novo."; qualquer outro -> mensagem genérica. **Log só com `code`** (sem e-mail, telefone ou respostas), como no waitlist.
6. Resposta sempre `{ ok: true }` ou `{ ok: false, message }`; nunca revela se o e-mail ou telefone já existiam.

### 5.2 Validação (Zod, `schemas.ts` da feature)

- `answers`: objeto `id -> 1..5`; **todos os 162 ids** de `questions`, nem a mais nem a menos (concluído = completo). Ids desconhecidos ou valores fora de 1..5 rejeitam.
- `attemptId`: UUID.
- `fullName` 2-120, `email` (minúsculo, <= 254), `phone` válido pela `isValidBrPhone` (a mesma regra da lista de espera, agora em `src/lib/phone.ts`).
- Consentimentos: `terms=true`, `assessmentStorage=true` obrigatórios; `aiMemory`, `marketing` booleanos.
- `utm`: mesmo `utmSchema` do waitlist (lido da URL ao abrir o teste; extrair `readUtm`/schema para `src/lib` junto com o telefone, P2).

### 5.3 RPC `save_enneagram_result` (migration do `data-engineer`)

Assinatura sugerida (ajustável pelo data-engineer):

```
save_enneagram_result(
  p_attempt_ref      uuid,
  p_email            text,   p_full_name text,   p_phone text,
  p_answers          jsonb,  -- [[questionId, valor], ...] (formato já descrito em assessments.answers)
  p_scores           jsonb,  -- {"1": 62.5, ..., "9": 48.0}
  p_primary_type     text,   p_scoring_version text,
  p_utm              jsonb,  p_consents jsonb,  p_properties jsonb
) returns table (contact_id bigint, assessment_id bigint)
-- security definer, search_path = '', revoke de public/anon/authenticated, execute só service_role
```

Passos, numa transação:

1. **Validar**: e-mail, telefone (`^[-0-9+() .]{6,32}$` como `capture_lead`), `p_answers` array de 1..400 pares com valores 1..5, `p_scores` com as 9 chaves entre 0 e 100, `p_primary_type` em `'1'..'9'` e **igual** ao tipo de maior nota (empate: menor número). Qualquer falha: `22023`.
2. **Contato**: chamar `capture_lead(...)` com os consentimentos recebidos (reaproveita normalização, UTM, upsert por e-mail e o evento `lead_captured`). Depois, **telefone**: se o contato resultante tem telefone diferente do informado (comparar por `phone_match_key`), **o informado agora vence** e a troca é registrada (`audit_log`/propriedade do evento, sem número em claro nos logs). Motivo: o telefone do cartão é o que a pessoa usará no login; o `coalesce` do `capture_lead` manteria um telefone antigo e a pessoa não conseguiria entrar. Risco aceito: quem souber o e-mail de outra pessoa pode trocar o telefone dela (nega acesso, não vaza dado, porque o resultado mais recente do próprio atacante é o que vale e o OTP segue exigindo posse). Decisão 11.4.
3. **Idempotência**: coluna nova `assessments.attempt_ref uuid` com índice **único** (`unique (attempt_ref) where attempt_ref is not null`). Se já existe avaliação com esse `attempt_ref`: se for do mesmo contato, devolve a existente (reenvio por falha de rede ou duplo clique é sucesso, sem duplicar); se for de outro contato, erro `22023` genérico.
4. **Limite por contato** (a contenção real contra abuso, já que o limite por IP em serverless é fraco): máximo **10 avaliações por contato em 24 h**; acima, `raise exception ... using errcode = '54000'`.
5. **Gravar**: `assessments` (`instrument = 'enneagram_v1'`, `status = 'completed'`, `completed_at = now()`, `answered_count = 162`, `answers`, `attempt_ref`, `contact_id`) e `assessment_results` (`scores`, `primary_type`, `scoring_version`).
6. **Consentimentos**: se `assessment_storage` não vier `granted = true`, **abortar antes de gravar** (a RPC garante a regra, não só o formulário). Os demais entram no ledger por `capture_lead`.
7. **Evento** `result_saved` (tipo novo; `funnel_stage = 'test_completed'`, `touches_contact = true`, `funnel_order` nulo), inserido em `events` com `contact_id` e `anonymous_id = attempt_ref`; o trigger `events_after_insert` promove o estágio do contato para `test_completed`.

Migration (aditiva, idempotente, no estilo do repo): `alter type public.consent_type add value if not exists 'assessment_storage'` (**fora** da transação que usa o valor, por regra do Postgres para `ADD VALUE`), coluna e índice de `attempt_ref`, seed do tipo de evento `result_saved`, a RPC e seus `revoke/grant`. Conferir se `service_role` tem hoje `INSERT` direto em `assessments` (não deve ser necessário: a RPC é definer; **não** conceder). Regenerar `src/integrations/supabase/types.ts`.

#### 5.3.1 Implementado em 2026-12-22 (0.2 feito): contrato final que vale sobre o rascunho acima

Migrations (aplicadas em produção, registradas em `schema_migrations`): `20261222000100_assessment_persistence_enums` (valores `assessment_storage` e `whatsapp_messages` do enum, sozinha porque valor de enum só é usável depois do commit), `20261222000200_assessment_persistence` (coluna e índice único de `attempt_ref`, evento `result_saved`, RPC, menor privilégio) `20261222000300_assessment_verification` (correção do review do cartão: C1, C2, M3, M4) e `20261222000400_assessment_verification_by_submission` (verificação **por envio**, revogação por token, ajustes do admin; ver "Verificação" abaixo, que **vale sobre** o que está dito antes sobre consentimento, `user_id` e limites). Testes: `supabase/tests/save_enneagram_result.test.sql`, `supabase/tests/save_enneagram_result_verification.test.sql` e `supabase/tests/assessment_verification_by_submission.test.sql`.

```
public.save_enneagram_result(
  p_attempt_ref uuid, p_email text, p_full_name text, p_phone text,
  p_answers jsonb,            -- [[questionId, valor 1..5], ...], 1..400 pares, ids inteiros únicos
  p_scores jsonb,             -- {"1": 62.5, ..., "9": 48}: exatamente as 9 chaves, números 0..100
  p_primary_type text,        -- '1'..'9', igual ao de maior nota (empate: menor número)
  p_scoring_version text,     -- 1..40 caracteres, ex.: 'enneagram-v1'
  p_utm jsonb default '{}',
  p_consents jsonb default '[]',   -- [{"consent_type","document_version","granted"(boolean)}], sem tipo repetido
  p_properties jsonb default '{}', -- objeto até 2 KB, sem PII
  p_ip_hash text default null      -- NOVO (0300): HMAC-SHA256 hex minúsculo (64) do IP, calculado no servidor
) returns table (contact_id bigint, assessment_id bigint)   -- service_role apenas
```

**Verificação (migration 0300): o que mudou no contrato**

- **Nada do cartão vale sem prova de posse.** Na fase 0a não há verificação, então a RPC grava `consents` com `verified_at = null` e `assessments` com `verified_at = null` (a coluna **não tem mais default**: quem insere sem declarar a verificação cria pendente; a 0400 também zerou o `user_id` das pendentes do cartão, 0 linhas em produção), e **sem `user_id`** (nem no evento `result_saved`). `has_active_consent` (qualquer tipo), `voice_caller_assessment` e, por consequência, o Guia **ignoram** o que está pendente. `voice_recent_turns` nunca consultou o consentimento do cartão: o portão da memória de conversa é o `transcript_consent` de cada ligação, e continua assim.
- **Revogação/recusa não verificada também não vale** (um terceiro não revoga o consentimento de ninguém). Revogar exige canal verificado (conta ou 0b).
- **Ledger de `consents`:** novas colunas `verified_at` e `verification_method` (`whatsapp_otp`, `account_session`, `legacy_backfill`...). Continua append-only; a única mudança permitida é pendente -> verificado (trigger). Inserção por sessão autenticada do próprio contato nasce verificada (`account_session`); service_role e RPCs anônimas (`capture_lead`, esta RPC) gravam pendente. Linhas antigas de `lead_capture` ficam pendentes; as demais foram marcadas `legacy_backfill`.
- **Promoção para a fase 0b (0400, substitui `verify_contact_consents`, que foi removida):** `public.verify_assessment_submission(p_attempt_ref uuid, p_verified_phone text, p_method text) returns table (consents_verified int, assessments_verified int)`, só `service_role`. A 0300 promovia **tudo o que estava pendente no contato**: com o e-mail da vítima e o telefone dele, o atacante verificava o próprio número e promovia o `ai_memory` e a avaliação dele no contato da vítima. Agora cada envio fica amarrado ao telefone usado (`assessments.submitted_phone_hash` = sha256 da `phone_match_key`; `consents.attempt_ref`) e a função só promove as linhas **daquele `attempt_ref`**, e só se (a) o `phone_match_key` do telefone verificado bate com o do envio e (b) o telefone atual do contato também bate (se o contato já é de outro número, o envio de terceiro nunca é promovido, mesmo com o telefone do atacante verificado). Erros `22023`: `invalid_attempt_ref`, `invalid_method`, `invalid_phone`, `attempt_not_found`, `phone_mismatch`, `contact_phone_mismatch`. Idempotente (a 2a chamada devolve `0, 0`). Verificar um envio antigo depois de um mais novo não rebaixa o novo (vale o `created_at`). Chamar **logo depois** de validar o código enviado ao telefone do envio, passando o telefone que **recebeu o código**. Não vincula `user_id`. Envio criado antes da 0400 não tem hash e nunca é verificável (em produção não havia nenhum).
- **Revogação por token (0400):** `issue_consent_revocation_token(p_contact_id bigint, p_consent_types consent_type[], p_ttl interval default '90 days') returns text` e `revoke_contact_consent_by_token(p_token text) returns table (contact_id bigint, revoked consent_type[])`, só `service_role`. O token tem 64 hex (2 UUID v4 do Postgres), só o sha256 fica em `consent_revocation_tokens` (sem acesso para nenhum papel de aplicação), validade de 1 h a 365 dias (padrão 90), **uso único**, no máximo 20 ativos por contato. Tipos revogáveis por link: `ai_memory`, `marketing`, `whatsapp_messages`, `enneagram_profile_share`. A revogação grava uma linha `granted = false`, `source = 'revocation_token'`, **já verificada** (`verification_method = 'revocation_token'`): a posse do token comprova o canal em que ele foi entregue, por isso o servidor só pode enviar o link ao e-mail/WhatsApp **já verificado** do contato. Sempre grava a linha (mesmo sem consentimento vigente) para sombrear um pendente mais antigo que seja promovido depois. `invalid_token` (22023) é a única resposta para token nulo, malformado, inexistente, vencido ou usado (não revela qual). A página do link deve ter **botão de confirmação (POST)**: o GET não chama a RPC, senão o prefetch de e-mail/WhatsApp queima o token.
- **Telefone:** contato que já tem avaliação ou consentimento verificado **não troca** de telefone por envio não verificado (a avaliação é gravada como pendente mesmo assim). Contato sem dado verificado segue com "o informado agora vence". A troca de número de quem já verificou **não** se resolve só com o código do número novo (o atacante também tem um número novo): exige prova do e-mail ou sessão da conta, fora da 0a/0b.
- **Limites (C2/M3), todos no banco:** (1) por contato: 10 avaliações **verificadas** em 24 h (envio de terceiro não conta); (2) por telefone (chave `phone_match_key`, formatos equivalentes juntos): 10 envios em 24 h; (3) por IP-hash: 30 envios em 1 h, só se `p_ip_hash` vier. Os três dão `54000 rate_limited` (o `detail` diz `contact`, `phone` ou `ip`; não repasse ao usuário). Reenvio de tentativa já gravada passa antes dos limites. Tabela `assessment_submit_log` guarda só hash do IP e hash do telefone, retenção de 2 dias (expurgo na própria RPC), sem acesso para nenhum papel de aplicação.
- **Erro novo:** `22023 invalid_ip_hash` (se `p_ip_hash` não for 64 hex minúsculos).
- **`track_event`:** tipos de evento com `event_types.dedupe_by_anonymous = true` (hoje só `test_completed`) gravam um evento por `anonymous_id`; o reenvio devolve o id existente. Sem mudança na chamada (M4).

**O que o dev precisa mudar:** em `save-result.server.ts`, calcular `ip_hash = HMAC-SHA256(ip, chave secreta só do servidor)` em hex minúsculo (mesmo padrão do `phone_hash` das tentativas de voz; chave nova de no mínimo 32 caracteres em variável de ambiente, fora do repositório) e passar `p_ip_hash` em `buildSaveResultArgs`/`rpc(...)`; sem IP conhecido passar `null` (ou omitir). **Nunca** enviar o IP cru. O mapeamento de erro (`22023`, `54000`) não muda; o rate limit em memória pode ficar como reforço. `p_user_id`/`user_id` não é mais gravado pelo cartão: telas que dependem de `assessments.user_id` do resultado recém-gravado não o enxergam até um vínculo verificado. Leituras do ledger que decidem "consentimento vigente" (`getLeadConsentsFn` em `leads-fns.ts` e a agregação `consents` de `admin_client_detail`) mostram a última linha **mesmo pendente**: a agregação do admin agora traz `verified_at` em cada item (`null` = pendente); a `ConsentsCard` deve exibir "pendente de verificação" quando `verified_at` for nulo e **nunca** usar o `granted` de uma linha pendente para decidir envio. `primary_type` da lista do admin e o bloco `enneagram` do detalhe só consideram avaliação **verificada**.

**0b, o que chamar:** depois do código do WhatsApp, `verify_assessment_submission(attempt_ref, telefone_que_recebeu_o_codigo, 'whatsapp_otp')`; o `attempt_ref` e o telefone vêm do **desafio de verificação** gravado no servidor no envio (nunca do corpo de uma requisição posterior). Resíduo conhecido: o contato ainda é achado pelo **e-mail**, que ninguém provou; um atacante que envie com o e-mail de quem nunca verificou nada pode "ocupar" esse contato com o telefone dele (os dados dele ficam só dele, mas a vítima não consegue verificar depois, `contact_phone_mismatch`). Corrigir na 0b resolvendo o contato pelo **telefone verificado** (`phone_match_key`), não pelo e-mail.

Diferenças em relação ao rascunho da seção 5.3:

- `p_consents` aceita só `terms`, `privacy`, `assessment_storage`, `whatsapp_messages`, `ai_memory`, `marketing`. **`terms`, `privacy` e `assessment_storage` precisam vir `granted = true`** (a RPC recusa com `consent_required`, 22023). `enneagram_profile_share` é recusado. Enviar as seis caixas, com o booleano de cada uma (o ledger espelha o formulário; `ai_memory = false` registra a recusa). A RPC grava os consentimentos ela mesma, com `source = 'eneagrama_card'` (o `capture_lead` fixa `lead_capture`), e chama o `capture_lead` com `p_consents = []`.
- (Atualizado pela 0300 e 0400, ver "Verificação" acima: o cartão grava pendente e sem `user_id`; `ai_memory` só vale depois de `verify_assessment_submission` do envio.)
- Reenvio da mesma tentativa (`p_attempt_ref` + mesmo e-mail) devolve a avaliação existente **sem escrever nada** (nem `lead_captured`, nem consentimento novo) e **ignora** notas e respostas novas; e-mail diferente com o mesmo `attempt_ref` = 22023 `invalid_attempt`. Serializado por `pg_advisory_xact_lock` + índice único.
- Telefone: o informado agora vence **só se a `phone_match_key` mudar**; mudar só a formatação não troca. A troca fica no `audit_log` (trigger de `crm_contacts`, valor redigido) e em `properties.phone_changed` do evento.
- ~~`assessments.user_id` preenchido quando o contato já tem conta~~: **revogado pela 0300** (C1); `user_id` fica nulo no cartão. `answered_count` é o número real de pares enviados.
- Limite por contato (agora só avaliações verificadas), por telefone e por IP-hash = `54000 rate_limited` (ver "Verificação"). Erros de validação: 22023 com mensagem curta (`invalid_email`, `invalid_name`, `invalid_phone`, `invalid_answers`, `invalid_scores`, `invalid_primary_type`, `invalid_scoring_version`, `invalid_utm`, `invalid_properties`, `invalid_consents`, `invalid_consent`, `consent_required`, `invalid_attempt_ref`, `invalid_attempt`).
- `service_role` **perdeu** `INSERT/UPDATE` em `assessments` e `INSERT` em `assessment_results` (a migration 0700 os concedia; nenhum código os usava). A escrita é só pela RPC.
- `voice_phone_eligible` **não** entrou: é da fase 1 (OTP). `phone_verified_at` é da 0b.

**Hipótese, não tipo:** `assessment_results` guarda o padrão calculado e **nunca** é editado para refletir o tipo que a pessoa venha a reconhecer; o reconhecimento mora em `journey_signals`/`journeys.confirmed_type` (`mapas-whatsapp-plan.md`, 9.2).

**Refazer o teste**: cada tentativa tem um `attempt_ref` novo e gera **uma nova linha** (histórico preservado). `voice_caller_assessment` e `voice_phone_eligible` usam a mais recente concluída. A mesma tentativa reenviada não duplica (item 3).

**Contatos duplicados** (e-mail novo com telefone já existente em outro contato): ficam como estão; a elegibilidade e o tipo já tratam vários contatos com o mesmo telefone (`phone_match_key`). Mesclagem fica fora (ADR 0004 reserva uma regra de merge).

## 6. Não perder o resultado antes de salvar

Hoje recarregar no resultado perde tudo, e uma falha de rede ao salvar jogaria fora 15 a 25 min de teste.

- Ao entrar em `results`, o componente gera `attemptId = crypto.randomUUID()` e grava `{ attemptId, answers }` em `localStorage` (`eneagrama:resultado:v1`), validado com Zod ao ler.
- Ao abrir `/eneagrama`, se existir resultado completo guardado, a capa oferece "Ver seu resultado" (nova ação `show_results` no reducer, testada) em vez de recomeçar.
- A chave só é apagada **depois de salvar com sucesso** ou ao tocar em "Refazer". O progresso parcial (`progresso:v1`) segue como está, sem migração.
- Falha ao salvar: o cartão mostra o erro e **mantém os campos** para tentar de novo; o reenvio é seguro (idempotência).
- Texto do diálogo "Refazer": trocar "Seu resultado atual não fica salvo" por texto que reflita o estado (guardado ou não).

## 7. Arquivos

**Novos**

| Arquivo                                                         | Conteúdo                                                                                                             |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `supabase/migrations/2026122x000100_assessment_persistence.sql` | seção 5.3                                                                                                            |
| `supabase/tests/save_enneagram_result.test.sql`                 | seção 8                                                                                                              |
| `src/features/eneagrama/schemas.ts` (+ test)                    | `saveResultInputSchema`, formulário do cartão                                                                        |
| `src/features/eneagrama/domain/build-save-args.ts` (+ test)     | recálculo das notas, `instrument`/`scoring_version`, consentimentos, `p_properties = { source: "eneagrama_result" }` |
| `src/features/eneagrama/domain/saved-result.ts` (+ test)        | leitura/gravação segura de `eneagrama:resultado:v1`                                                                  |
| `src/features/eneagrama/consent-versions.ts`                    | versões dos textos (`terms`, `privacy`, `assessment_storage`, `ai_memory`, `marketing`)                              |
| `src/features/eneagrama/functions/save-result-fns.ts` (+ test)  | seção 5.1                                                                                                            |
| `src/features/eneagrama/components/save-result-card.tsx`        | cartão e confirmação                                                                                                 |
| `src/lib/phone.ts`, `src/lib/rate-limit.ts` (+ testes movidos)  | extraídos de `features/waitlist` (segundo consumidor); a lista de espera passa a importar de `@/lib`                 |

**Alterados**

| Arquivo                                                      | Mudança                                                                             |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `results.tsx`                                                | monta o cartão; texto do diálogo de refazer                                         |
| `enneagram-test.tsx`                                         | gera/guarda `attemptId` e resultado; ação `show_results`; apaga a chave após salvar |
| `domain/quiz-state.ts` (+ test)                              | ação `show_results`                                                                 |
| `content.ts` (eneagrama e landing)                           | textos do cartão, remover "não fica salvo"                                          |
| `features/waitlist/*`                                        | imports de `@/lib/phone` e `@/lib/rate-limit`                                       |
| `src/integrations/supabase/types.ts`                         | regenerado                                                                          |
| `docs/agent/voice-launch-checklist.md`, `voice-analytics.md` | nota de que `assessments` passa a ter dados                                         |

## 8. Testes

| Camada                                | Cenários                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit                                  | `buildSaveResultArgs`: recalcula notas e **ignora** notas vindas do cliente; tipo principal e desempate; `instrument` aceito pela regex; consentimentos mapeados (`assessment_storage` ausente aborta). `saveResultInputSchema`: 161 respostas rejeita, id desconhecido, valor 0 e 6, e-mail e telefone inválidos, campos extras. `saved-result`: JSON quebrado, versão errada. Reducer: `show_results`; reload mantém o resultado                                                                                                                                                                                                                             |
| Server function (mock do Supabase)    | honeypot não grava; rate limit; erro `22023` e `54000` mapeados; resposta igual quando o contato já existia; log sem PII                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| SQL (`supabase/tests`)                | `anon`/`authenticated` **não** executam a RPC nem inserem em `assessments`; sem `assessment_storage` não grava nada; grava contato, avaliação, resultado, consentimentos e evento; reenvio com o mesmo `attempt_ref` devolve a mesma avaliação sem duplicar; refazer cria nova linha; 11ª avaliação em 24 h = `54000`; `primary_type` incoerente com as notas = `22023`; estágio sobe para `test_completed`; troca de telefone registra auditoria; **`voice_caller_assessment` devolve o tipo certo** para o telefone gravado com `ai_memory` e **nada** sem `ai_memory`; contagem de concorrência: 10 chamadas paralelas do mesmo `attempt_ref` geram 1 linha |
| E2E (Playwright, skill `e2e-testing`) | semear `eneagrama:progresso:v1` com 161 respostas, responder a última, ver o resultado, recarregar (resultado volta), preencher o cartão sem a caixa 2 (botão bloqueado), com tudo (confirmação), reenviar após falha simulada (rede cortada) e conferir **uma** linha                                                                                                                                                                                                                                                                                                                                                                                         |
| Acessibilidade                        | rótulos e `aria-describedby` nos erros, foco no primeiro erro, caixas com labels clicáveis, anúncio da confirmação (`aria-live`), contraste e alvos 44 px (regras globais)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## 9. Segurança e abuso desta fase

| Risco                                                                                                                                 | Controle                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bot enche a base de contatos/telefones                                                                                                | honeypot, tempo mínimo do cartão, 5 por 10 min por IP, **10 avaliações por contato em 24 h no banco**; **BotID da Vercel** na rota é recomendado (P1) por ser um formulário público que cria dado e alimenta o envio de OTP |
| Telefone de terceiro                                                                                                                  | aceito; a prova de posse é o OTP; limites de envio por telefone na fase do OTP                                                                                                                                              |
| **Envenenamento do tipo** (alguém faz o teste com o telefone de outra pessoa; `voice_caller_assessment` usa o resultado mais recente) | mitigação posterior: gravar `phone_verified_at` no contato no primeiro OTP e preferir contatos verificados; no lançamento, aceitar (público pequeno). Decisão 11.5                                                          |
| Vazamento de resposta                                                                                                                 | RLS de `assessments`: cliente vê só o próprio, staff só com `enneagram_profile_share`; escrita só pela RPC; `answers` nunca em log                                                                                          |
| Retenção                                                                                                                              | definir prazo para `answers` brutos e resultado (ADR 0007 item 6, **Necessita validação**); registrar no ADR/doc antes do público                                                                                           |

## 10. Como medir se está funcionando

Numerador e denominador precisam existir. O denominador (quantos concluíram) **hoje não existe** em lugar nenhum, então a fase inclui um evento anônimo mínimo:

- Ao entrar em `results`, o site chama uma server function `trackTestCompletedFn({ attemptId })` que registra `track_event('test_completed', p_anonymous_id => attemptId)` (sem PII, sem respostas; `attemptId` é UUID gerado no cliente). Falha aqui **não** bloqueia o resultado, mas é logada com `console.error` e contada. Rate limit por IP como o do salvamento.
- Gravação: a RPC cria `assessments` com o mesmo `attempt_ref`.

Consultas (somente leitura, `data-engineer`/dono do banco), por dia:

```sql
-- concluídos no site (denominador)
select date_trunc('day', occurred_at) d, count(distinct anonymous_id) as concluidos
  from public.events
 where event_name = 'test_completed' and contact_id is null and anonymous_id is not null
 group by 1 order by 1 desc;

-- gravados no banco (numerador)
select date_trunc('day', completed_at) d, count(*) as gravados
  from public.assessments
 where status = 'completed' and instrument = 'enneagram_v1'
 group by 1 order by 1 desc;

-- taxa do cartão (gravados que vieram de concluídos)
select count(distinct e.anonymous_id) as concluidos,
       count(distinct a.attempt_ref)   as gravados
  from public.events e
  left join public.assessments a on a.attempt_ref::text = e.anonymous_id
 where e.event_name = 'test_completed' and e.contact_id is null
   and e.occurred_at >= now() - interval '7 days';

-- elegíveis para o Guia (regra do dono) e se o tipo chega ao Guia
-- (consulta de elegibilidade em voice-otp-plan.md, seção 1.3; e
--  select * from public.voice_caller_assessment('<telefone de teste>') com ai_memory concedido)
```

Sinais de falha (rodar diariamente na primeira semana, depois alerta):

| Sinal                                                   | Significa                                                                                     |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `concluidos > 5` e `gravados = 0` em 24 h               | a gravação está quebrada (ou ninguém preenche o cartão; conferir os logs `saveResult: falha`) |
| Erros `saveResult: falha { code }` nos logs da Vercel   | ver o `code` (`22023` validação, `54000` limite, outros = banco)                              |
| Taxa do cartão < 5%                                     | o cartão não converte: rever texto, posição e quantidade de campos                            |
| `gravados` sem linha em `consents` `assessment_storage` | bug grave na RPC (nunca deve ocorrer)                                                         |

## 11. Decisões que dependem do dono

| #     | Decisão                                                                                                                             | Recomendação                                                                                                                  |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 11.1  | Pedir os dados **depois do resultado**, cartão opcional                                                                             | **Sim**                                                                                                                       |
| 11.2  | Campos: nome, e-mail **e** telefone obrigatórios no cartão                                                                          | **Sim** (e-mail é a chave do CRM; telefone é a chave do Guia)                                                                 |
| 11.3  | Coletar `enneagram_profile_share` (equipe ver resultado individual)                                                                 | **Não agora**; só quando existir um caso de uso                                                                               |
| 11.4  | Telefone diferente do já gravado para o mesmo e-mail: o novo vence (com auditoria) ou o antigo permanece                            | **O novo vence**, com registro da troca                                                                                       |
| 11.5  | Aceitar o risco de envenenamento do tipo no lançamento e tratar depois com `phone_verified_at`                                      | **Aceitar** e fazer logo após o OTP                                                                                           |
| 11.6  | Criar o consentimento próprio `assessment_storage` (novo valor do enum)                                                             | **Sim** (exigido pela ADR 0007 para dado sensível)                                                                            |
| 11.7  | Textos de termos, privacidade e das caixas 2 e 3: quem redige e valida (jurídico) e publicar `/privacidade` antes de ligar o cartão | **Bloqueio de produção**: sem isso, não ligar                                                                                 |
| 11.8  | Prazo de retenção de respostas brutas e resultado                                                                                   | Propor 24 meses sem atividade; **validar com jurídico**                                                                       |
| 11.9  | Antes do público: procedimento de exclusão por solicitação (runbook), tela de autoatendimento depois                                | **Sim**                                                                                                                       |
| 11.10 | Quem fez o teste antes (nada guardado): **refazer** (15 a 25 min)                                                                   | **Refazer**, com link em todas as saídas; lista de exceção nomeada (`voice_access_grants`) só se o dono tiver nomes concretos |

## 12. Fases de entrega e critério de pronto

| Passo | Entrega                                                                                                                                                                                                                                                                                      | Quem                                                               |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 0.1   | Decisões 11.x; textos e versões de consentimento aprovados; `/privacidade` publicada                                                                                                                                                                                                         | dono, jurídico                                                     |
| 0.2   | **Feito em 2026-12-22**: migrations `20261222000100_assessment_persistence_enums` e `20261222000200_assessment_persistence` aplicadas em produção; RPC `save_enneagram_result`; testes `supabase/tests/save_enneagram_result.test.sql`; `types.ts` regenerado. Contrato final na seção 5.3.1 | `data-engineer`                                                    |
| 0.3   | `src/lib` (telefone, rate limit), schemas, `buildSaveResultArgs`, server functions, reducer, armazenamento do resultado, cartão, evento de conclusão                                                                                                                                         | `dev-fullstack` (+ `ux-designer` para a posição e texto do cartão) |
| 0.4   | Testes unit, server function e E2E; revisão de acessibilidade                                                                                                                                                                                                                                | `qa-engineer`                                                      |
| 0.5   | Migration aplicada em produção **antes** do deploy do site (a RPC precisa existir); deploy do site; `code-reviewer` e `devkit-security-review`                                                                                                                                               | `devops`                                                           |
| 0.6   | Teste real ponta a ponta com a equipe (cada pessoa faz o teste e preenche o cartão), consultas da seção 10 e `voice_caller_assessment` devolvendo o tipo                                                                                                                                     | equipe                                                             |

**Critério de pronto:**

1. Um teste completo real, com cartão preenchido, gera **1 contato, 1 avaliação concluída, 1 resultado, os consentimentos e o evento `result_saved`**; o estágio do contato vira `test_completed`.
2. `voice_caller_assessment('<telefone>')` devolve o tipo certo com `ai_memory` e **nada** sem ele.
3. Reenvio da mesma tentativa não duplica; refazer cria nova linha e a mais recente vale.
4. `anon` e `authenticated` não executam a RPC nem escrevem nas tabelas (testado).
5. Recarregar no resultado não perde as respostas; falha de rede ao salvar mantém tudo para tentar de novo.
6. Todas as telas do cartão passam na checklist de acessibilidade (WCAG 2.2 AA).
7. Textos e versões de consentimento aprovados e publicados; procedimento de exclusão documentado.
8. Consultas da seção 10 funcionando; **toda a equipe e o grupo piloto do Guia estão elegíveis** (`elegiveis` da seção 1.3 do plano do OTP cobre todos eles).
9. `pnpm` de testes, `tsc` e lint do repo passando; `code-reviewer` sem achados críticos.
