-- =====================================================================
-- 0200 (2026-12-11): simulação e comparador do rascunho (plano 08, M2)
-- Depende de: 20261127000100 (ai_conversations, ai_usage),
-- 20261202000200 (ai_usage_feature_check) e, em runtime, de 20261211000100.
--
--  * ai_conversations.simulated_commitment: a conversa do rascunho simula um
--    compromisso de 3 dias atrás no contexto (a memória real é o M5). Imutável
--    como simulated_type (sem grant de update), e só no canal playground.
--  * ai_usage.feature ganha 'compare' (comparador gpt-5.4-mini x Claude, só no
--    rascunho; ADR 0015) e mantém 'guide' (migration 20261210000100 do plano 07),
--    para que a ordem de aplicação não derrube nenhum dos dois.
-- Idempotente: reexecutar não muda nada.
-- =====================================================================

begin;

alter table public.ai_conversations
  add column if not exists simulated_commitment boolean not null default false;

alter table public.ai_conversations
  drop constraint if exists ai_conversations_sim_commitment_check;
alter table public.ai_conversations
  add constraint ai_conversations_sim_commitment_check
  check (channel = 'playground' or simulated_commitment = false);

alter table public.ai_usage drop constraint if exists ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('chat', 'embedding', 'whatsapp', 'transcription', 'vision', 'guide', 'compare'));

commit;
