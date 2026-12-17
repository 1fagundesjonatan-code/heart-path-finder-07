-- =====================================================================
-- 0100 (2026-12-11): segurança complementar do agente (plano 08, M3)
-- Depende de: 20261127000100 (ai_conversations), 20261202000300
-- (whatsapp_conversations), is_staff.
-- Numeração: depois das migrations do PR #11 (até 20261209*) e reservando as
-- 20261210* do plano 07 (guide_*), que está em outro worktree.
--
--  * ai_conversations.safety_flagged_at / whatsapp_conversations.safety_flagged_at:
--    conversa marcada após o piso de segurança ser acionado (modo pós-crise:
--    o Eneagrama não volta à conversa). Só vai de nulo para preenchido; ninguém
--    desmarca. No chat do admin a marca vem por RPC (dono da conversa); no
--    WhatsApp, por service_role.
--  * ai_safety_counters: contador anônimo por dia, canal e origem. SEM user_id,
--    contato, conversa, hora ou conteúdo. Escrita só pela RPC
--    record_safety_trigger (service_role). Leitura só pela RPC
--    admin_ai_safety_summary (staff).
-- Idempotente: reexecutar não muda nada.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- Marca da conversa
-- ---------------------------------------------------------------------
alter table public.ai_conversations
  add column if not exists safety_flagged_at timestamptz;

alter table public.whatsapp_conversations
  add column if not exists safety_flagged_at timestamptz;

-- service_role (jobs do WhatsApp) marca a conversa; só essa coluna
grant update (safety_flagged_at) on table public.whatsapp_conversations to service_role;

-- ---------------------------------------------------------------------
-- Contador anônimo
-- ---------------------------------------------------------------------
create table if not exists public.ai_safety_counters (
  day     date    not null,
  channel text    not null check (channel in ('playground', 'whatsapp', 'app', 'guide')),
  source  text    not null check (source in ('user_text', 'model_reply')),
  count   integer not null default 0 check (count >= 0),
  primary key (day, channel, source)
);

alter table public.ai_safety_counters enable row level security;

-- nenhum papel lê ou escreve direto; tudo por RPC security definer
revoke all on table public.ai_safety_counters from anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Funções
-- ---------------------------------------------------------------------

-- incrementa o contador do dia (fuso de Brasília). Sem identificar ninguém.
create or replace function public.record_safety_trigger(p_channel text, p_source text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.ai_safety_counters (day, channel, source, count)
  values ((now() at time zone 'America/Sao_Paulo')::date, p_channel, p_source, 1)
  on conflict (day, channel, source)
  do update set count = public.ai_safety_counters.count + 1;
end;
$$;

-- marca a conversa do próprio usuário; devolve true só na primeira vez
create or replace function public.mark_conversation_safety(p_conversation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_marked integer;
begin
  update public.ai_conversations
     set safety_flagged_at = now()
   where id = p_conversation_id
     and user_id = (select auth.uid())
     and safety_flagged_at is null;
  get diagnostics v_marked = row_count;
  return v_marked > 0;
end;
$$;

-- agregado por dia, canal e origem (staff). Janela máxima de 92 dias.
create or replace function public.admin_ai_safety_summary(p_from date, p_to date)
returns table (day date, channel text, source text, count integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92 then
    raise exception 'invalid_range' using errcode = '22023';
  end if;

  return query
    select c.day, c.channel, c.source, c.count
      from public.ai_safety_counters c
     where c.day between p_from and p_to
     order by c.day desc, c.channel, c.source;
end;
$$;

revoke all on function public.record_safety_trigger(text, text) from public, anon, authenticated;
revoke all on function public.mark_conversation_safety(uuid) from public, anon, service_role;
revoke all on function public.admin_ai_safety_summary(date, date) from public, anon, service_role;

grant execute on function public.record_safety_trigger(text, text) to service_role;
grant execute on function public.mark_conversation_safety(uuid) to authenticated;
grant execute on function public.admin_ai_safety_summary(date, date) to authenticated;

commit;
