# CRM Lead Kanban Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Todo contato do WhatsApp oficial vira um lead num kanban em `/admin/crm`; o agente muda a etapa e encaminha por ferramentas validadas no servidor, e o profissional atribuído continua a conversa pelo CRM.

**Architecture:** Duas fases. Fase 1 entrega, sem nenhum profissional cadastrado, tabelas de lead, gate novo, ferramentas do agente, criação e reabertura do lead, kanban e painel com a conversa (leitura). Fase 2 liga o profissional: perfil, modelos Meta, envio pelo CRM com janela de 24h, job de 24h sem resposta e visão do partner. A feature `src/features/crm` consome o WhatsApp da feature `agent` (graph client, cifra, thread); a `agent` nunca importa `crm`: as ferramentas entram por uma porta (`LeadToolsFactory`) injetada na raiz de composição `src/integrations/inngest/functions.ts`. Transições de etapa são atômicas em funções SQL (`crm_change_stage` com `expected_from`); a escolha do profissional é regra de código (`rankProfessionals`), nunca palpite do modelo.

**Tech Stack:** TanStack Start, React 19, Supabase (Postgres, RLS, RPC), Zod, TanStack Query, AI SDK 7 (`tool`, `generateText`), Inngest 4, Vitest, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-07-crm-lead-kanban-design.md`

## Global Constraints

- Identificadores (arquivos, funções, tipos, colunas, constantes) em inglês; textos de UI em pt-BR.
- Sem travessão em texto, UI, docs ou commits. Sem `console.log` (só `console.error` com contexto). Imports absolutos `@/`.
- Commit: subject em inglês (conventional commits, máx 50 chars), body em pt-BR, terminado em `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Nunca push nem PR sem combinar com o responsável; nunca na `main`.
- SQL só em `supabase/migrations/*`; testes SQL em `supabase/tests/*.test.sql` (transação com ROLLBACK, `raise notice 'PASS ...'`, falha com `raise exception 'FAIL ...'`). RLS em toda tabela, `revoke all` + grants explícitos por coluna, `audit_row_change` onde mutável.
- Jobs Inngest rodam como `service_role`: toda tabela, view ou função lida ou escrita por job, webhook ou ferramenta do agente precisa de grant explícito, e cada migration traz um teste que faz `set local role service_role` e exerce esses acessos (bug real em prod hoje).
- `src/routeTree.gen.ts` e `src/integrations/supabase/types.ts` são gerados: não editar à mão.
- Toda server function declara `requireRole([...])` (teste `require-role-coverage.test.ts`). Entrada validada com Zod (`inputValidator`).
- Conteúdo de conversa (saúde emocional) nunca em log. RLS estrita: partner só vê o que é seu.
- WhatsApp só pela Cloud API oficial. Mensagem iniciada pelo negócio exige modelo aprovado: `professional_new_lead` e `conversation_resume`; nomes e idioma em variáveis de ambiente. Mensagem livre só dentro da janela de 24h.
- Etapas: `new, onboarding, qualifying, handed_off, in_care, closed`. Colunas do kanban (UI): Novo, Onboarding, Qualificação, Encaminhado, Em atendimento, Encerrado.
- Motivos de encerramento: `served, not_interested, no_response, out_of_profile, no_professional_available`. Motivos de atenção: `no_professional_available, professional_no_reply, crisis`.
- Sem backward compat, sem abstração especulativa, sem dependência nova (arrastar usa HTML5 nativo mais menu "Mover para", que também serve ao teclado).
- Fora do escopo: Google Agenda, agendamento, funil `crm_contacts`, leads de outros canais, pagamento, prontuário.

## Review Focus

Entradas e falhas que o spec implica mas nenhuma task exercitaria sozinha, mais prováveis primeiro. Cada linha tem o teste na task dona.

1. Lead escreve "SAIR" (ou crise) estando em `handed_off`/`in_care`: o opt-out e a resposta de crise continuam funcionando, o agente não conversa o resto. Teste: Task 5.
2. Duas mudanças de etapa concorrentes (agente e staff, ou ferramenta chamada duas vezes): a segunda recebe `stale_stage` e não sobrescreve; `findAvailableProfessionals` e o caso "ninguém disponível" são idempotentes. Testes: Tasks 2 e 6.
3. O modelo inventa `professionalId` ou `specialty` fora da lista, ou chama `handOffToProfessional` sem notificador (Fase 1): rejeitado pelo servidor, lead continua `qualifying` com `needs_attention`. Teste: Task 6.
4. Contato só com BSUID (sem telefone) e telefones BR com ou sem nono dígito: card e painel não quebram (`maskPhone(null)`), `whatsapp_phone` do profissional é normalizado para dígitos e validado (10 a 15). Testes: Tasks 3 e 10.
5. Lista grande ou vazia: mais de 500 leads (aviso de truncamento), coluna vazia, partner sem leads (estado vazio), staff arrastando para `handed_off`/`in_care` sem profissional (recusado), lead encerrado que volta (reabre limpo, evento `reopened`). Testes: Tasks 2, 3 e 8.

---

# FASE 1: Kanban com agente, sem profissionais cadastrados

Critério de saída da Fase 1: com zero profissionais, uma mensagem nova cria o lead em `new`; o agente conduz `new → onboarding → qualifying`; a busca devolve ninguém, o lead fica em `qualifying` com `needs_attention = no_professional_available` e o agente segue cordial sem prometer prazo; `closeLead` encerra e uma nova mensagem reabre em `new`; o staff vê tudo em `/admin/crm`, move cards e lê a conversa (sem compositor).

## File Structure (Fase 1)

| Arquivo | Responsabilidade |
|---------|------------------|
| `supabase/migrations/20261208000100_specialties_professional_scheduling.sql` | `specialties`, `professional_specialties`, campos e horários do profissional, remove `professionals.specialties` |
| `supabase/migrations/20261208000200_crm_leads.sql` | enum, `crm_leads`, `crm_lead_events`, funções, RLS, grants, backfill |
| `supabase/tests/specialties_rls.test.sql`, `crm_leads_rls.test.sql` | RLS, grants de `service_role`, funções, reabertura |
| `src/shared/lead-stage.ts` | etapas, motivos, etapas que silenciam o agente |
| `src/features/crm/domain/*` | regras puras: transições, ranking, máscara de telefone, bloco de instruções |
| `src/features/crm/agent-tools/lead-tools.server.ts` | ferramentas do agente + `createLeadToolsFactory` |
| `src/features/agent/whatsapp/lead-tools-port.ts` | porta (tipos) que o agente conhece |
| `src/features/crm/functions/leads-fns.ts` | server functions do staff |
| `src/features/crm/components/*`, `src/routes/admin/crm/index.tsx` | kanban, painel, rota |
| `src/features/professionals/*` | troca tags de texto por relação com `specialties`; diálogo de especialidades |

### Task 1: Especialidades e campos do profissional (Dara)

**Agente:** Dara (SQL). **Files:**
- Create: `supabase/migrations/20261208000100_specialties_professional_scheduling.sql`
- Create: `supabase/tests/specialties_rls.test.sql`
- Modify: `supabase/tests/professionals_rls.test.sql` (some a coluna `specialties`)
- Regenerate: `src/integrations/supabase/types.ts` (gerador do projeto; conferir `src/integrations/supabase/rpc-types.ts` se o padrão do repo tipa RPCs à mão)

**Interfaces:**
- Produces (tabelas): `specialties(id uuid pk, slug text unique ^[a-z0-9-]{1,60}$, label text 1..80, active bool default true, created_at)`; `professional_specialties(professional_id uuid fk professionals.user_id on delete cascade, specialty_id uuid fk specialties on delete restrict, pk composta)`; `professional_availability(id bigint identity, professional_id fk cascade, weekday smallint 0..6, start_time time, end_time time, check end_time > start_time)`; `professionals.whatsapp_phone text null check ^[0-9]{10,15}$`; `professionals.weekly_lead_capacity int not null default 0 check 0..100`.
- Produces (RPC): `admin_register_professional(p_user_id, p_full_name, p_registry_council, p_registry_number, p_registry_state, p_specialty_ids uuid[] default '{}', p_bio text default null)` (troca `p_specialties text[]`; máx 10 ids).

- [ ] **Step 1: Escrever o teste `specialties_rls.test.sql`** com os casos: staff lê `specialties`; só admin insere e altera (`slug` imutável); collaborator não escreve; partner lê só as próprias linhas de `professional_specialties` e `professional_availability`; staff escreve nas duas; `service_role` (`set local role service_role`) faz `select` em `specialties`, `professional_specialties`, `professional_availability` e `professionals` (colunas novas incluídas); `whatsapp_phone` com letras é rejeitado; `weekly_lead_capacity` nasce 0; `end_time <= start_time` rejeitado.
- [ ] **Step 2: Rodar o teste e ver falhar** (tabelas inexistentes), do mesmo jeito que os outros testes de `supabase/tests`.
- [ ] **Step 3: Escrever a migration.** Dados existentes: cada valor distinto de `professionals.specialties` vira linha em `specialties` (slug por minúsculas, remoção de acento via `translate`, não alfanumérico vira hífen; label = valor original) e linha em `professional_specialties`; depois `alter table professionals drop column specialties`. Recriar `admin_register_professional` com a nova assinatura (mantendo grants e `revoke` do original). RLS: `specialties` select staff, insert/update admin; `professional_specialties` e `professional_availability` select (staff ou dono), escrita staff; `whatsapp_phone` e `weekly_lead_capacity` entram no `grant update` da staff em `professionals`. `grant select` explícito a `service_role` nas três tabelas novas e `audit_row_change` em `specialties` e `professional_specialties`. Cursor/índices em todas as FKs.
- [ ] **Step 4: Rodar `specialties_rls.test.sql` e `professionals_rls.test.sql`** em staging/local. Esperado: todos `PASS`.
- [ ] **Step 5: Regenerar `types.ts` e rodar `pnpm typecheck`.** Esperado: erros só nos pontos que a Task 4 corrige (campo `specialties` do profissional).
- [ ] **Step 6: Commit** `feat(db): add specialties and professional scheduling`.

### Task 2: Tabelas e funções do CRM (Dara)

**Agente:** Dara (SQL). **Files:**
- Create: `supabase/migrations/20261208000200_crm_leads.sql`
- Create: `supabase/tests/crm_leads_rls.test.sql`
- Regenerate: `src/integrations/supabase/types.ts`

**Interfaces:**
- Consumes: `specialties`, `professionals`, `professional_specialties`, `professional_availability` (Task 1); `whatsapp_contacts`, `whatsapp_conversations`, `whatsapp_messages`.
- Produces: enum `crm_lead_stage`; `crm_leads(id uuid pk, whatsapp_contact_id uuid unique fk cascade, stage, stage_changed_at, desired_specialty text fk specialties(slug), qualification_summary text <=2000, assigned_professional_id uuid fk professionals(user_id) on delete set null, handed_off_at, closed_reason text check, closed_at, needs_attention bool default false, attention_reason text check, created_at, updated_at)` com `check (needs_attention = (attention_reason is not null))`; `crm_lead_events(id bigint identity, lead_id fk cascade, event_type in ('stage_changed','reopened','handed_off','reassigned','attention'), from_stage, to_stage, actor in ('agent','user','system'), actor_user_id, professional_id fk set null, note text <=500, created_at)`.
- Produces (funções, `security definer`, `set search_path = ''`):
  - `crm_ensure_lead(p_contact_id uuid) returns public.crm_leads` (service_role): cria em `new`; se existir `closed`, reabre (stage `new`, limpa profissional, `handed_off_at`, `closed_*`, atenção; evento `reopened`).
  - `crm_change_stage(p_lead_id uuid, p_expected_from crm_lead_stage, p_to crm_lead_stage, p_actor text, p_actor_user_id uuid, p_note text, p_professional_id uuid default null, p_closed_reason text default null, p_summary text default null, p_specialty text default null) returns boolean` (service_role): `false` se a etapa atual difere de `p_expected_from`; `handed_off` exige profissional e grava `handed_off_at` e evento `handed_off`; `closed` exige motivo; sai de `closed`/atenção limpando flags; `stage_changed_at` atualizado.
  - `crm_staff_move_lead(p_lead_id uuid, p_to crm_lead_stage, p_note text) returns void` (authenticated, checa `is_staff()`, ator `user`): `handed_off` e `in_care` exigem `assigned_professional_id` (erro `needs_professional`, errcode 22023); `closed` usa motivo `served`.
  - `crm_set_attention(p_lead_id uuid, p_reason text) returns void` (service_role ou staff; `null` limpa; evento `attention`).
  - `crm_professional_candidates(p_specialty text) returns table(user_id uuid, full_name text, bio text, specialty_slugs text[], whatsapp_phone text, weekly_lead_capacity int, recent_handoffs int, slot_count int)` (service_role): só `verification_status = 'verified'` com a especialidade ativa; `recent_handoffs` = eventos `handed_off` do profissional nos últimos 7 dias.
- Políticas: `crm_leads` e `crm_lead_events` select staff; `whatsapp_contacts`, `whatsapp_conversations`, `whatsapp_messages` passam de admin para `is_staff()` no select (o spec manda staff ler as conversas do CRM). Sem grant de escrita direta a `authenticated`. `service_role`: select em `crm_leads`, `crm_lead_events`, `specialties`, e execute nas funções acima.

- [ ] **Step 1: Escrever `crm_leads_rls.test.sql`** com: backfill (contatos existentes viram lead `new`, inclusive fora da allowlist); `crm_ensure_lead` idempotente; reabertura de `closed` limpa profissional/flags e grava `reopened`; `crm_change_stage` devolve `false` com `expected_from` errado e `true` no caminho feliz; `handed_off` sem profissional falha; `closed` sem motivo falha; `crm_staff_move_lead` bloqueia `in_care` sem profissional e é negado a client e partner; collaborator lê leads, eventos, contatos, conversas e mensagens; partner e client não leem nada; `crm_professional_candidates` conta `recent_handoffs` só dos últimos 7 dias e ignora profissional `pending`; **como `service_role`**: select em `crm_leads`, `crm_lead_events`, `specialties`, `whatsapp_*` e execute das funções.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Escrever a migration** (enum, tabelas, índices em `stage`, `assigned_professional_id`, `lead_id`, `(professional_id, created_at) where event_type = 'handed_off'`, funções, políticas, grants, `audit_row_change` em `crm_leads`, backfill: um lead `new` por `whatsapp_contacts` existente).
- [ ] **Step 4: Rodar `crm_leads_rls.test.sql` e `whatsapp_rls.test.sql`** (a segunda ganha ajuste: collaborator agora lê). Esperado: todos `PASS`.
- [ ] **Step 5: Regenerar `types.ts`, `pnpm typecheck`.**
- [ ] **Step 6: Commit** `feat(db): add crm leads, events and stage functions`.

### Task 3: Domínio puro do CRM (Gustavo)

**Agente:** Gustavo. **Files:**
- Create: `src/shared/lead-stage.ts`, `src/features/crm/domain/stage-transitions.ts`, `rank-professionals.ts`, `lead-phone.ts` (+ um `.test.ts` ao lado de cada)

**Interfaces:**
- Produces:
  - `src/shared/lead-stage.ts`: `LEAD_STAGES`, `type LeadStage`, `CLOSED_REASONS`, `type ClosedReason`, `ATTENTION_REASONS`, `type AttentionReason`, `AGENT_SILENCED_STAGES: readonly LeadStage[]` (`handed_off, in_care, closed`).
  - `canAgentMove(from: LeadStage, to: LeadStage): boolean`: só `new→onboarding`, `onboarding→qualifying` e qualquer etapa diferente de `closed` para `closed`; `qualifying→handed_off` é falso aqui (só pela ferramenta de encaminhamento).
  - `staffMoveError(from: LeadStage, to: LeadStage, ctx: { hasProfessional: boolean }): "same_stage" | "needs_professional" | null`.
  - `type ProfessionalCandidate = { userId: string; fullName: string; bio: string | null; specialtySlugs: string[]; whatsappPhone: string | null; weeklyLeadCapacity: number; recentHandoffs: number; slotCount: number }`.
  - `rankProfessionals(candidates: readonly ProfessionalCandidate[], specialty: string): ProfessionalCandidate[]`: mantém quem tem a especialidade, telefone, `weeklyLeadCapacity > recentHandoffs` e `slotCount > 0`; ordena por `recentHandoffs` crescente, depois `fullName`.
  - `maskPhone(phone: string | null): string`: `"(47) 9****-8170"` para celular BR com 13 dígitos, `"Sem telefone"` para `null`, e máscara genérica (só os 4 últimos dígitos) para outros formatos.

- [ ] **Step 1: Escrever os testes**: `canAgentMove("new","onboarding") === true`; `canAgentMove("new","qualifying") === false`; `canAgentMove("closed","closed") === false`; `canAgentMove("qualifying","handed_off") === false`; `staffMoveError("qualifying","in_care",{hasProfessional:false}) === "needs_professional"`; `staffMoveError("new","new",...) === "same_stage"`; `rankProfessionals` descarta capacidade 0, capacidade esgotada (`recentHandoffs === weeklyLeadCapacity`), sem telefone, sem horário, especialidade diferente, e ordena o menos carregado primeiro com desempate por nome; entrada vazia devolve `[]`; `maskPhone(null) === "Sem telefone"`, `maskPhone("5547991258170") === "(47) 9****-8170"`, `maskPhone("abc")` não lança.
- [ ] **Step 2: Rodar** `pnpm vitest run src/features/crm src/shared` e ver falhar.
- [ ] **Step 3: Implementar** os quatro módulos com as assinaturas acima.
- [ ] **Step 4: Rodar** o mesmo comando. Esperado: PASS.
- [ ] **Step 5: Commit** `feat(crm): add lead stage domain rules`.

### Task 4: Especialidades na feature de profissionais (Gustavo)

**Agente:** Gustavo; UI segue `emil-design-eng`. **Files:**
- Modify: `src/features/professionals/schemas.ts`, `types.ts`, `functions/professionals-fns.ts`, `components/professional-fields.tsx`, `invite-dialog.tsx`, `professional-sheet.tsx`, `schemas.test.ts`
- Create: `src/features/professionals/functions/specialties-fns.ts`, `components/specialties-dialog.tsx`; remover `components/tags-input.tsx` se ficar sem uso
- Modify: `src/features/professionals/components/professionals-view.tsx` (botão "Especialidades", só admin)

**Interfaces:**
- Consumes: tabelas e RPC da Task 1.
- Produces: `listSpecialtiesFn` (GET, staff) → `Specialty[]` com `type Specialty = { id: string; slug: string; label: string; active: boolean }`; `saveSpecialtyFn` (POST, admin; cria ou renomeia `label`, nunca o `slug`); `setSpecialtyActiveFn` (POST, admin). `Professional.specialties` passa de `string[]` para `Specialty[]`; `professionalFieldsSchema.specialtyIds: string[]` (uuid, máx `MAX_SPECIALTIES`) no lugar de `specialties`.

- [ ] **Step 1: Atualizar `schemas.test.ts`**: `specialtyIds` aceita uuids, rejeita mais de 10 e não-uuid; `slugFromLabel("Terapia de Casal")` não existe no cliente (slug é gerado no servidor): testar `saveSpecialtySchema` (label 1..80, trim).
- [ ] **Step 2: Rodar** `pnpm vitest run src/features/professionals` e ver falhar.
- [ ] **Step 3: Implementar** schemas, tipos, leitura com junção (`professional_specialties(specialties(id, slug, label, active))`), escrita (substituir as linhas de `professional_specialties` do profissional ao salvar a ficha) e o seletor múltiplo (checkboxes agrupados, mobile first) no lugar de `TagsInput`; `invite-dialog` envia `p_specialty_ids`. `specialties-fns.ts`: slug gerado no servidor (minúsculas, sem acento, hífens), conflito de slug devolve mensagem clara.
- [ ] **Step 4: `specialties-dialog.tsx`**: lista, adicionar, renomear, ativar/desativar; estado vazio com CTA "Adicionar a primeira especialidade"; só admin vê o botão.
- [ ] **Step 5: Rodar** `pnpm test && pnpm typecheck && pnpm lint`. Esperado: verde.
- [ ] **Step 6: Commit** `feat(professionals): manage specialties as a list`.

### Task 5: Gate, fluxo de entrada e armazenamento do lead (Lorraine)

**Agente:** Lorraine. **Files:**
- Modify: `src/features/agent/domain/whatsapp/gate.ts` (+ `gate.test.ts`), `whatsapp/store.ts`, `whatsapp/supabase-store.server.ts`, `whatsapp/testing/in-memory-store.ts`, `whatsapp/reply.server.ts` (+ `reply.server.test.ts`), `whatsapp/handle-webhook.server.ts` (+ teste do webhook), qualquer mapa exaustivo de `SkipReason` (buscar com `grep -rn "outside_window" src`)

**Interfaces:**
- Consumes: `LeadStage`, `AGENT_SILENCED_STAGES` (Task 3); `crm_ensure_lead`, `crm_set_attention` (Task 2).
- Produces:
  - `SkipReason` ganha `"lead_with_professional" | "lead_closed"`; `getLeadStageSkipReason(stage: LeadStage): "lead_with_professional" | "lead_closed" | null` em `gate.ts` (`getSkipReason` não muda).
  - `ReplyContext.lead: { id: string; stage: LeadStage }` (o store cria o lead via `crm_ensure_lead` se faltar).
  - `WhatsappStore.ensureLead(contactId: string): Promise<{ id: string; stage: LeadStage }>`; `WhatsappStore.setLeadAttention(leadId: string, reason: AttentionReason | null): Promise<void>`.

- [ ] **Step 1: Escrever os testes.** `gate.test.ts`: `getLeadStageSkipReason("handed_off") === "lead_with_professional"`, `"in_care"` idem, `"closed" === "lead_closed"`, `"new"|"onboarding"|"qualifying" === null`. `reply.server.test.ts` (store em memória): lead `in_care` com mensagem normal termina `skipped: lead_with_professional` sem chamar `generate` nem `sendText`; lead `in_care` com "SAIR" grava opt-out e envia `OPT_OUT_CONFIRMATION`; lead `closed` com "VOLTAR" estando em opt-out responde `OPT_IN_CONFIRMATION`; mensagem de crise com lead `handed_off` envia `CRISIS_RESPONSE`, chama `setLeadAttention(leadId, "crisis")` e não chama `generate`; lead `qualifying` segue o fluxo atual. Webhook: mensagem nova chama `ensureLead(contact.id)` depois do `insertMessage` e antes do `enqueue`; duplicata não cria segundo lead.
- [ ] **Step 2: Rodar** `pnpm vitest run src/features/agent` e ver falhar.
- [ ] **Step 3: Implementar.** Em `processInboundMessage`, logo depois do `getSkipReason`: `if (!isCrisis && !isOptOut(text) && !isOptIn(text))` aplicar `getLeadStageSkipReason(ctx.lead.stage)`; no ramo de crise com etapa em `handed_off`/`in_care`, chamar `store.setLeadAttention`. Store real implementa as duas portas por RPC (`crm_ensure_lead`, `crm_set_attention`); o fake em memória guarda leads por contato.
- [ ] **Step 4: Rodar** `pnpm test && pnpm typecheck`. Esperado: verde.
- [ ] **Step 5: Commit** `feat(agent): gate replies by lead stage and create leads`.

### Task 6: Ferramentas do agente e roteiro (Lorraine)

**Agente:** Lorraine. **Files:**
- Create: `src/features/agent/whatsapp/lead-tools-port.ts`, `src/features/crm/domain/lead-flow-instructions.ts` (+ test), `src/features/crm/agent-tools/lead-tools.server.ts` (+ test), `docs/adr/0009-crm-leads-e-ferramentas-do-agente.md`
- Modify: `src/features/agent/domain/build-instructions.ts` (+ test), `whatsapp/generate-reply.server.ts`, `whatsapp/reply.server.ts` (passa `lead` ao `generate`), `whatsapp/reply-runtime.server.ts`, `whatsapp/reply-job.server.ts`, `src/integrations/inngest/functions.ts`

**Interfaces:**
- Consumes: Tasks 2, 3, 5.
- Produces:
  - `lead-tools-port.ts`: `type LeadToolsContext = { conversationId: string; lead: { id: string; stage: LeadStage } }`; `type LeadToolsBundle = { tools: ToolSet; instructions: string }`; `type LeadToolsFactory = (ctx: LeadToolsContext) => Promise<LeadToolsBundle>`.
  - `ReplyDeps.generate` recebe `{ conversationId, turns, lead }`; `createReplyGenerator(admin, leadTools?: LeadToolsFactory)`; `BuildInstructionsInput.leadFlow?: string` (bloco entra depois do canal e antes da crise; nunca é cortado).
  - `createWhatsappReplyJob(leadTools: LeadToolsFactory)` substitui o export `whatsappReply`; `createReplyDeps(leadTools)`.
  - `ProfessionalNotifier = { notifyNewLead(input: { leadId: string; professionalId: string; phone: string; leadName: string | null }): Promise<void> }` (lança em falha); `LeadToolsDeps = { admin: SupabaseClient<Database>; notifier: ProfessionalNotifier | null }`; `createLeadToolsFactory(deps: LeadToolsDeps): LeadToolsFactory`.
  - Ferramentas (`tool()` do AI SDK, entrada Zod): `setLeadStage({ stage: "onboarding" | "qualifying", summary?: string <=2000 })`; `findAvailableProfessionals({ specialty: <enum dos slugs ativos> })` → `{ professionals: { id, name, specialties, bio }[] }`; `handOffToProfessional({ professionalId: uuid, specialty: <enum>, summary: string <=2000 })`; `closeLead({ reason: "served" | "not_interested" | "no_response" | "out_of_profile", summary?: string })`. Resultado: `{ ok: true }` ou `{ ok: false, reason: "transition_not_allowed" | "stale_stage" | "no_professional_available" | "professional_not_eligible" }`.
  - `buildLeadFlowBlock(input: { stage: LeadStage; specialties: readonly { slug: string; label: string }[] }): string`: roteiro fixo em pt-BR (saudação, onboarding: quem é e o que busca, qualificação: especialidade, encaminhar ou encerrar; sem prometer prazo quando não houver profissional; ferramentas são o único jeito de mudar a etapa; lista atual de especialidades; etapa atual).

- [ ] **Step 1: Escrever os testes.** `lead-flow-instructions.test.ts`: o bloco contém cada slug e label recebidos, a etapa atual e os nomes das quatro ferramentas; sem especialidades o bloco diz que não há e orienta a encerrar com `out_of_profile` ou aguardar o staff. `build-instructions.test.ts`: `leadFlow` aparece depois do canal e antes da crise e sobrevive ao corte por `maxChars`. `lead-tools.server.test.ts` (Supabase falso nas fronteiras `rpc`/`from`): `setLeadStage` de `new` para `qualifying` devolve `transition_not_allowed` sem chamar RPC; `new→onboarding` chama `crm_change_stage` com `p_expected_from: "new"` e ator `agent`; RPC devolvendo `false` vira `stale_stage`; `findAvailableProfessionals` com `notifier: null` ou candidatos vazios devolve `{ professionals: [] }`; `handOffToProfessional` com `notifier: null` devolve `no_professional_available`, chama `crm_set_attention(leadId, "no_professional_available")` e não muda a etapa, e repetir a chamada não gera segundo evento de atenção; `professionalId` fora do ranking devolve `professional_not_eligible`; caminho feliz (notifier fake) chama `crm_change_stage` para `handed_off` e depois `notifyNewLead`; falha do notificador chama `crm_set_attention(leadId, "no_professional_available")`; `closeLead` chama `crm_change_stage` com `p_to: "closed"` e o motivo.
- [ ] **Step 2: Rodar** `pnpm vitest run src/features` e ver falhar.
- [ ] **Step 3: Implementar** os módulos acima. `findAvailableProfessionals` chama `crm_professional_candidates` e aplica `rankProfessionals`. `generate-reply` lê as especialidades ativas, monta `leadFlow` e mescla `tools` do lead com `searchKnowledge`. A raiz de composição `src/integrations/inngest/functions.ts` cria `createLeadToolsFactory({ admin, notifier: null })` (Fase 1: sem notificador, ninguém é encaminhado) e `createWhatsappReplyJob(...)`.
- [ ] **Step 4: ADR 0009** curta: `crm` importa o canal WhatsApp de `agent`; `agent` nunca importa `crm`; ferramentas entram pela porta na raiz de composição; reabertura vive em SQL (`crm_ensure_lead`), sem duplicata em TypeScript.
- [ ] **Step 5: Rodar** `pnpm test && pnpm typecheck && pnpm lint`. Esperado: verde.
- [ ] **Step 6: Commit** `feat(crm): add lead tools and agent flow script`.

### Task 7: Server functions do staff e acesso à conversa (Gustavo)

**Agente:** Gustavo. **Files:**
- Create: `src/features/crm/functions/leads-fns.ts`, `src/features/crm/schemas.ts` (+ `schemas.test.ts`), `src/features/crm/types.ts`
- Modify: `src/features/agent/functions/whatsapp-fns.ts` (`listWhatsappConversationsFn` continua admin; `getWhatsappConversationFn` passa para `STAFF_ROLES`; `setConversationPausedFn` continua admin)

**Interfaces:**
- Consumes: Task 2 (RLS e `crm_staff_move_lead`), Task 3 (`maskPhone` fica no cliente).
- Produces: `listLeadsFn` (GET, staff) → `{ leads: LeadCard[]; truncated: boolean }` (limite 500, ordem `stage_changed_at desc`); `getLeadFn({ id })` → `LeadDetail`; `moveLeadFn({ id, to, note? })`; `clearLeadAttentionFn({ id })`.
  - `type LeadCard = { id: string; stage: LeadStage; contactName: string | null; phone: string | null; desiredSpecialty: string | null; stageChangedAt: string; professionalName: string | null; needsAttention: boolean; attentionReason: AttentionReason | null; conversationId: string }`.
  - `type LeadDetail = LeadCard & { qualificationSummary: string | null; closedReason: ClosedReason | null; events: { id: number; eventType: string; fromStage: LeadStage | null; toStage: LeadStage | null; actor: "agent" | "user" | "system"; note: string | null; createdAt: string }[]; conversation: WhatsappConversation }` (o `conversation` reaproveita o tipo do `InboxThread`: `id, contactName, phone, lastMessageAt, lastMessagePreview, pausedUntil, optedOut`).

- [ ] **Step 1: Escrever `schemas.test.ts`**: `moveLeadSchema` rejeita etapa fora do enum e `id` não uuid; `note` máx 500, com trim.
- [ ] **Step 2: Rodar** `pnpm vitest run src/features/crm` e ver falhar.
- [ ] **Step 3: Implementar** as funções com `context.supabase` (RLS decide); `moveLeadFn` chama `crm_staff_move_lead` e traduz `needs_professional` em "Atribua um profissional antes de mover para esta etapa."; erros nunca expõem conteúdo de conversa.
- [ ] **Step 4: Rodar** `pnpm vitest run src/features/auth src/features/crm && pnpm typecheck` (inclui `require-role-coverage.test.ts`). Esperado: verde.
- [ ] **Step 5: Commit** `feat(crm): add staff lead server functions`.

### Task 8: Kanban, painel e rota (Lais + Lorraine)

**Agente:** Lais define a direção, Lorraine implementa; ambas carregam a skill `emil-design-eng` antes de desenhar e codar. **Files:**
- Create: `src/routes/admin/crm/index.tsx` (search param `lead?: string`), `src/features/crm/components/crm-board.tsx`, `lead-column.tsx`, `lead-card.tsx`, `lead-sheet.tsx`, `lead-history.tsx`, `stage-menu.tsx`, `queries.ts`, `stage-labels.ts` (+ `stage-labels.test.ts`)
- Modify: `src/features/admin-shell/modules.ts` (módulo `crm`: descrição "Leads do WhatsApp por etapa, com a conversa e o profissional atribuído.", `delivery` honesto sobre a Fase 1), `modules.test.ts` se necessário; `src/features/agent/components/whatsapp/inbox-thread.tsx` (prop `canPause: boolean` esconde o botão para quem não é admin)

**Interfaces:**
- Consumes: `listLeadsFn`, `getLeadFn`, `moveLeadFn`, `clearLeadAttentionFn` (Task 7); `maskPhone` (Task 3); `InboxThread` (agent).
- Produces: `STAGE_LABELS: Record<LeadStage, string>`; `ATTENTION_LABELS: Record<AttentionReason, string>` (ex.: "Sem profissional disponível", "Profissional sem resposta há 24h", "Possível crise: acompanhar").

- [ ] **Step 1: Escrever `stage-labels.test.ts`**: há rótulo para cada `LeadStage` e `AttentionReason`; nenhum contém travessão.
- [ ] **Step 2: Implementar a rota e o quadro.** Seis colunas; card com nome (ou "Contato sem nome"), `maskPhone`, tempo na etapa (`date-fns`), especialidade, nome do profissional, destaque vermelho com rótulo quando `needsAttention`; polling TanStack Query de 15 s; esqueleto, erro com "Tentar de novo" e estado vazio por coluna. Desktop: colunas lado a lado com rolagem horizontal e arrastar (HTML5 nativo, só para staff); mobile: `Tabs` por etapa com contador. Alvos de toque 44px; "Mover para" (`DropdownMenu`) em todo card e no painel, acessível por teclado. Aviso quando `truncated`.
- [ ] **Step 3: `lead-sheet.tsx`** (`Sheet`, abre por clique ou `?lead=<id>`): cabeçalho com etapa, ações (Mover para, "Marcar como tratado" quando há atenção), resumo da qualificação, `lead-history` (eventos em ordem cronológica reversa) e `InboxThread` sem compositor (somente leitura nesta fase). Movimento recusado mostra o toast com a mensagem do servidor e o card volta à coluna de origem (UI otimista com rollback).
- [ ] **Step 4: Rodar** `pnpm test && pnpm typecheck && pnpm lint && pnpm build`.
- [ ] **Step 5: Verificação manual (Playwright MCP ou navegador) em 375px, 768px e 1440px**: quadro, abrir painel, mover card, mover para `Encaminhado` sem profissional (recusado), abrir pelo link `?lead=`.
- [ ] **Step 6: Commit** `feat(crm): add lead kanban and detail panel`.

## FIM DA FASE 1

Entrega e teste de aceite da Fase 1 em staging: Dara aplica as duas migrations e roda os testes SQL; fluxo ponta a ponta com um número da allowlist (nova mensagem cria lead em `new`; o agente avança; sem profissionais o lead fica em `qualifying` com atenção; encerrar e escrever de novo reabre); `pnpm test && pnpm typecheck && pnpm lint && pnpm build`. Só depois começa a Fase 2.

---

# FASE 2: Profissional, modelos Meta, envio pelo CRM, job de 24h e visão do partner

### Task 9: Mensagens do profissional, atribuição e acesso do partner no banco (Dara)

**Agente:** Dara (SQL). **Files:**
- Create: `supabase/migrations/20261209000100_crm_professional_messaging.sql`, `supabase/tests/crm_partner_rls.test.sql`
- Regenerate: `src/integrations/supabase/types.ts`

**Interfaces:**
- Produces: `whatsapp_messages.origin` aceita `'professional'`; `whatsapp_messages.sent_by uuid null references auth.users on delete set null` (índice); `service_role` ganha `insert`/`update` de `sent_by` onde já escreve mensagens; função `crm_assign_professional(p_lead_id uuid, p_professional_id uuid) returns void` (authenticated, staff; só profissional `verified`; evento `reassigned`; limpa atenção; se a etapa é `qualifying` vai para `handed_off` e grava `handed_off_at`); função `crm_partner_close_lead(p_lead_id uuid, p_reason text) returns void` (partner dono; motivos `served` ou `not_interested`; evento com ator `user`); `crm_change_stage` aceita também a transição `handed_off → in_care` pelo ator `user`.
- Políticas: partner lê `crm_leads` com `assigned_professional_id = (select auth.uid())`, os eventos desses leads, e o contato, a conversa e as mensagens ligados a eles (substituindo `is_staff()` por `is_staff() or <dono>` nas quatro tabelas); sem escrita direta.

- [ ] **Step 1: Escrever `crm_partner_rls.test.sql`**: partner A lê só o próprio lead, seus eventos e suas mensagens; não lê lead do partner B nem contato dele; partner não executa `crm_assign_professional` nem `crm_staff_move_lead`; `crm_partner_close_lead` só no lead dono; mensagem com `origin = 'professional'` e `sent_by` insere como `service_role`; `origin` inválido falha; `crm_assign_professional` recusa profissional `pending`; **como `service_role`** lê `crm_leads`, `crm_lead_events`, `whatsapp_*` e `professionals` (o job de 24h precisa).
- [ ] **Step 2: Rodar e ver falhar. Step 3: Escrever a migration. Step 4: Rodar os testes novos e os de `whatsapp_rls`, `crm_leads_rls`. Step 5: Regenerar `types.ts`, `pnpm typecheck`.**
- [ ] **Step 6: Commit** `feat(db): add professional messaging and partner access`.

### Task 10: Perfil do profissional: telefone, horários e limite (Gustavo)

**Agente:** Gustavo; UI segue `emil-design-eng`. **Files:**
- Modify: `src/features/professionals/schemas.ts` (+ `schemas.test.ts`), `types.ts`, `functions/professionals-fns.ts`, `components/professional-fields.tsx`, `professional-sheet.tsx`
- Create: `src/features/professionals/components/availability-grid.tsx`, `src/features/professionals/domain/phone.ts` (+ test)

**Interfaces:**
- Produces: `normalizeWhatsappPhone(input: string): string | null` (só dígitos; `null` se vazio; erro de validação se fora de 10 a 15 dígitos); `type AvailabilitySlot = { weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6; startTime: string; endTime: string }` (`HH:MM`); `professionalFieldsSchema` ganha `whatsappPhone`, `weeklyLeadCapacity` (inteiro 0..100) e `availability: AvailabilitySlot[]` (máx 21, sem sobreposição no mesmo dia, `endTime > startTime`).

- [ ] **Step 1: Escrever os testes**: `normalizeWhatsappPhone("+55 (47) 99125-8170") === "5547991258170"`, `"abc"` inválido, `""` vira `null`, 9 e 16 dígitos inválidos; schema rejeita capacidade -1 e 101, janela com fim antes do início, janelas sobrepostas no mesmo dia.
- [ ] **Step 2: Rodar `pnpm vitest run src/features/professionals` e ver falhar.**
- [ ] **Step 3: Implementar** leitura e escrita (substitui as linhas de `professional_availability` ao salvar), campos no formulário (telefone com ajuda "Número pessoal que recebe o aviso de novo lead", capacidade com texto "0 = não recebe leads") e a grade semanal (um bloco por dia, adicionar e remover janela, mobile first). Edição só pela staff (partner editar o próprio perfil fica fora desta entrega).
- [ ] **Step 4: Rodar `pnpm test && pnpm typecheck && pnpm lint`. Step 5: Commit** `feat(professionals): add phone, hours and lead capacity`.

### Task 11: Modelos Meta e janela de 24h (Lorraine)

**Agente:** Lorraine. **Files:**
- Modify: `src/features/agent/whatsapp/graph-client.server.ts` (+ `graph-client.server.test.ts`), `src/features/agent/whatsapp/env.server.ts`, `src/features/agent/domain/whatsapp/window.ts` (+ `window.test.ts`), `.env.example`, `.claude/CLAUDE.md` (tabela de variáveis)

**Interfaces:**
- Produces: `graph.sendTemplate(args: { phoneNumberId: string; token: string; to?: string; recipient?: string; name: string; language: string; bodyParams: string[] }): Promise<{ wamid: string }>` (payload `type: "template"` com `components: [{ type: "body", parameters: [{ type: "text", text }] }]`, mesma tratativa de erro de `sendText`); `getTemplateEnv(): { professionalNewLead: string; conversationResume: string; language: string }` lendo `WHATSAPP_TEMPLATE_PROFESSIONAL_NEW_LEAD`, `WHATSAPP_TEMPLATE_CONVERSATION_RESUME`, `WHATSAPP_TEMPLATE_LANGUAGE` (padrão `pt_BR`); `getAppBaseUrl(): string` lendo `APP_BASE_URL` (URL absoluta, sem barra final); `serviceWindowRemainingMs(lastInboundAt: Date | string | null | undefined, now: Date): number` (0 quando fechada).

- [ ] **Step 1: Escrever os testes**: `sendTemplate` envia o corpo exato esperado (nome, idioma, parâmetros em ordem) e, com resposta 400, lança `GraphApiError` sem token no erro; `serviceWindowRemainingMs` devolve 0 com `null`, 0 aos 24h exatos, valor positivo dentro da janela; `getTemplateEnv` falha com mensagem clara quando falta nome do modelo e usa `pt_BR` por padrão.
- [ ] **Step 2: Rodar `pnpm vitest run src/features/agent` e ver falhar. Step 3: Implementar. Step 4: Rodar `pnpm test && pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(whatsapp): add template sending and window helpers`.

### Task 12: Envio pelo CRM e aviso ao profissional (Lorraine)

**Agente:** Lorraine. **Files:**
- Create: `src/features/crm/send-message.server.ts` (+ test), `src/features/crm/professional-notifier.server.ts` (+ test)
- Modify: `src/features/crm/functions/leads-fns.ts`, `src/integrations/inngest/functions.ts` (notificador real no lugar de `null`)

**Interfaces:**
- Consumes: Tasks 9 e 11; `graph`, `decryptToken`, `getTemplateEnv`, `getAppBaseUrl` da feature `agent`.
- Produces: `sendLeadMessage(input: { leadId: string; text: string; userId: string; roles: readonly AppRole[] }, deps: SendDeps): Promise<{ ok: true } | { ok: false; reason: "outside_window" | "not_allowed" | "lead_closed" | "send_failed" }>`; `sendLeadResumeTemplate(input: { leadId: string; userId: string; roles: readonly AppRole[] }, deps: SendDeps): Promise<{ ok: true } | { ok: false; reason: ... }>`; `createProfessionalNotifier(deps): ProfessionalNotifier` (modelo `professional_new_lead` com parâmetros `[leadName ?? "Contato sem nome", "<APP_BASE_URL>/admin/crm?lead=<leadId>"]`); `sendLeadMessageFn` e `sendLeadResumeTemplateFn` (POST, `requireRole(["admin","collaborator","partner"])`).

- [ ] **Step 1: Escrever os testes** (deps falsas): dentro da janela envia texto, grava a mensagem com `origin = 'professional'` e `sent_by`; fora da janela devolve `outside_window` sem chamar `sendText`; partner que não é o dono devolve `not_allowed`; lead `closed` devolve `lead_closed`; primeira mensagem de lead `handed_off` chama `crm_change_stage(handed_off → in_care)` com ator `user`, e a segunda não; template de retomada envia `conversation_resume` com o primeiro nome do lead e grava a mensagem com `origin = 'professional'`; notificador monta nome e link corretos e propaga falha de envio.
- [ ] **Step 2: Rodar e ver falhar. Step 3: Implementar** reaproveitando o padrão "grava `pending`, envia, promove a `sent`" de `reply.server.ts` (falha vira `failed` com código, nunca perde texto do profissional em silêncio). **Step 4: Rodar `pnpm test && pnpm typecheck && pnpm lint`.**
- [ ] **Step 5: Commit** `feat(crm): send lead messages and notify professionals`.

### Task 13: Job de 24h sem resposta do profissional (Lorraine)

**Agente:** Lorraine. **Files:**
- Create: `src/features/crm/handoff-follow-up.server.ts` (+ test)
- Modify: `src/features/crm/agent-tools/lead-tools.server.ts` (emite o evento após o encaminhamento), `src/integrations/inngest/functions.ts` (registra o job)

**Interfaces:**
- Produces: evento `crm/lead.handed_off` com `{ leadId: string }`; `evaluateHandoffFollowUp(leadId: string, deps: { admin: SupabaseClient<Database>; now?: () => Date }): Promise<"flagged" | "ignored">`; função Inngest `crm/handoff-follow-up` (`step.sleep("wait-24h", "24h")`, depois `step.run`). `flagged` só quando o lead continua `handed_off`, sem mensagem `origin = 'professional'` desde `handed_off_at`; então `crm_set_attention(leadId, "professional_no_reply")`.

- [ ] **Step 1: Escrever os testes**: lead ainda `handed_off` e sem mensagem do profissional marca atenção; com mensagem do profissional (ou etapa `in_care`, `closed`, ou reatribuído depois de `handed_off_at`) devolve `ignored`; segunda avaliação não duplica evento de atenção.
- [ ] **Step 2: Rodar e ver falhar. Step 3: Implementar** (lendo com `admin` de `service_role`: depende dos grants da Task 9). **Step 4: Rodar `pnpm test && pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(crm): flag leads with no professional reply`.

### Task 14: Compositor, janela, retomada e reatribuição no painel (Lais + Lorraine)

**Agente:** Lais (direção) e Lorraine; skill `emil-design-eng`. **Files:**
- Create: `src/features/crm/components/lead-composer.tsx`, `assign-professional.tsx`, `window-counter.tsx` (+ test do formatador `formatWindowRemaining`)
- Modify: `src/features/crm/components/lead-sheet.tsx`, `src/features/crm/functions/leads-fns.ts` (`assignProfessionalFn`, `listAssignableProfessionalsFn`), `schemas.ts`

**Interfaces:**
- Produces: `formatWindowRemaining(ms: number): string` (`"Janela aberta: 3 h 12 min"`, `"Janela fechada"`); `assignProfessionalFn({ leadId, professionalId })` (staff); `listAssignableProfessionalsFn` → profissionais `verified` com `id` e `name`.

- [ ] **Step 1: Escrever o teste do formatador** (`0` fechada; 59 s mostra "menos de 1 min"; 3 h 12 min).
- [ ] **Step 2: Implementar** o compositor (visível a staff e ao partner dono; texto até 4096; Enter envia, Shift+Enter quebra linha; contador da janela; janela fechada troca o compositor por "Enviar mensagem de retomada" com confirmação de 1 clique; erro `outside_window` vira mensagem clara), o seletor de profissional (staff, com aviso de que o profissional será atribuído sem novo aviso por modelo, salvo decisão em contrário) e a atualização otimista da conversa.
- [ ] **Step 3: Rodar `pnpm test && pnpm typecheck && pnpm lint`. Step 4: Verificação manual em 375, 768 e 1440 px.**
- [ ] **Step 5: Commit** `feat(crm): add composer, 24h counter and assignment`.

### Task 15: Visão do partner e alerta de crise (Lorraine + Lais)

**Agente:** Lorraine; Lais revisa o estado vazio. **Files:**
- Modify: `src/features/admin-shell/modules.ts` (`crm.roles = ["admin","collaborator","partner"]`) (+ `modules.test.ts`), `src/routes/admin.tsx` (o guard `isStaff` passa a liberar quem tem módulos acessíveis, com `modulesForRoles(auth.roles).length > 0`), `src/routes/admin/crm/index.tsx`, `src/features/crm/functions/leads-fns.ts` (`requireRole` aceita `partner`; `closeLeadFn` chama `crm_partner_close_lead` para partner e `crm_staff_move_lead` para staff), `src/features/agent/functions/whatsapp-fns.ts` (`getWhatsappConversationFn` aceita `partner`; a RLS limita), `lead-card.tsx` e `lead-sheet.tsx` (alerta de crise)
- Test: `src/features/admin-shell/modules.test.ts`, `src/features/auth/functions/require-role-coverage.test.ts`

**Interfaces:**
- Consumes: políticas do partner (Task 9).
- Produces: partner vê o mesmo quadro filtrado pela RLS (sem arrastar, sem "Mover para", só "Encerrar" nos próprios leads); card com `attentionReason = "crisis"` mostra faixa "Possível crise: acompanhar a conversa" ao partner dono e à staff.

- [ ] **Step 1: Escrever os testes**: `modulesForRoles(["partner"])` contém só `crm`; `canAccessModule(["partner"], getModule("profissionais")) === false`; partner continua sem acesso aos demais módulos; `require-role-coverage` segue verde.
- [ ] **Step 2: Rodar e ver falhar. Step 3: Implementar.** Partner sem leads vê estado vazio ("Nenhum lead atribuído a você ainda."); tentativa de abrir `?lead=<id de outro>` mostra "Lead não encontrado" (a RLS devolve vazio). Navegação do shell esconde itens sem acesso.
- [ ] **Step 4: Rodar `pnpm test && pnpm typecheck && pnpm lint && pnpm build`.**
- [ ] **Step 5: Verificação manual com um usuário partner de teste:** vê só os próprios leads, responde dentro da janela, a mensagem sai pela Cloud API, a primeira resposta move para `Em atendimento`, o agente não responde mais, "SAIR" do lead continua valendo.
- [ ] **Step 6: Commit** `feat(crm): give partners a scoped lead view`.

## FIM DA FASE 2

---

## Self-Review

**Cobertura do spec (objetivo, requisito ou decisão, task dona):**

| Requisito do spec | Task |
|-------------------|------|
| Objetivo 1: kanban com 6 colunas | 8 |
| Objetivo 2: painel com dados, resumo, profissional, histórico, conversa | 7, 8 (conversa em leitura), 14 (compositor) |
| Objetivo 3: agente muda etapa e encaminha por ferramentas | 6 |
| Objetivo 4: escolha por especialidade e disponibilidade, avisos, agente para | 2 (candidatos), 3 (ranking), 6, 5 (gate), 12 (aviso ao profissional) |
| Objetivo 5: partner vê só os seus e responde pelo CRM | 9, 12, 15 |
| Objetivo 6: janela de 24h e modelo de retomada | 11, 12, 14 |
| Objetivo 7: telefone, horários, limite | 1 (schema), 10 (UI) |
| Dados: `crm_leads`, `crm_lead_events`, campos, `professional_availability`, `origin professional` + `sent_by`, RLS, grants, backfill | 1, 2, 9 |
| Transições e permissões de staff, agente e partner | 3, 2 (`crm_staff_move_lead`), 9, 15 |
| Gate (`lead_with_professional`, `lead_closed`) | 5 |
| Envio pelo CRM e `handed_off → in_care` automático | 12 |
| Roteiro nas instruções com lista de especialidades | 6 |
| Decisão: 24h sem resposta, `needs_attention` | 2 (coluna), 13 |
| Decisão: lista fixa de especialidades e normalização dos dados | 1, 4 |
| Decisão: reabertura, evento `reopened`, limpa profissional e flags | 2 |
| Decisão: crise e opt-out acima da etapa; alerta ao profissional | 5, 15 |
| Decisão: sem profissional fica em `qualifying` com atenção | 6 |
| Decisão: backfill de todos os contatos | 2 |
| Decisão: roteiro no código | 6 |
| Restrição: grants de `service_role` | 1, 2, 9 (testes dedicados) |
| Pergunta deixada: formato do link, texto do roteiro, `crm_contacts` | Link `APP_BASE_URL/admin/crm?lead=<id>` (12); texto do roteiro na Task 6; `crm_leads` não liga a `crm_contacts` (não é trivial e o funil de marketing está fora do escopo) |

Sem lacunas. A reabertura no domínio TypeScript foi dispensada de propósito: ela vive em `crm_ensure_lead` (SQL, atômica e testada na Task 2), e uma cópia em TypeScript só duplicaria a regra.

**Consistência de tipos:** `LeadStage`, `ClosedReason` e `AttentionReason` nascem em `src/shared/lead-stage.ts` (Task 3) e são os únicos usados nas Tasks 5 a 15. `ProfessionalNotifier` e `LeadToolsFactory` têm um único ponto de definição (Task 6) e a Task 12 só troca o `notifier: null` pelo real. `ProfessionalCandidate` (Task 3) mapeia 1 a 1 as colunas de `crm_professional_candidates` (Task 2: `specialty_slugs` vira `specialtySlugs`).

**Proporção:** o plano é maior que o spec porque cada task carrega as assinaturas e os testes que o spec não define; não há corpos de função, só assinaturas, casos de teste e valores fixados.

## Dúvidas só do usuário

1. **Texto e variáveis dos modelos Meta.** O plano assume `professional_new_lead` com duas variáveis no corpo (nome do lead, link do card) e `conversation_resume` com uma (primeiro nome do lead). Se o texto submetido à Meta tiver outra forma, a Task 11 e a 12 ajustam os parâmetros.
2. **Colaborador passa a ler as conversas do WhatsApp.** Hoje só admin lê contatos, conversas e mensagens (decisão D-W2). O spec manda a staff ler tudo no CRM, então a Task 2 amplia a leitura para `collaborator`. Confirmar que é isso mesmo, por ser conteúdo de saúde emocional.
3. **Lista inicial de especialidades.** O admin precisa cadastrar antes do primeiro teste (Task 4 entrega a tela); quais nomes entram primeiro? Sem lista, o agente é instruído a encerrar como fora de perfil ou aguardar o staff.
4. **Profissional edita o próprio perfil?** O spec diz "profissional marca as suas" especialidades, mas o partner ainda não tem acesso ao módulo de profissionais. O plano deixa a edição só com a staff (Tasks 4 e 10) e o autoatendimento do profissional para depois.
5. **`APP_BASE_URL`.** Qual URL de produção entra no link do aviso ao profissional (Task 12)?
