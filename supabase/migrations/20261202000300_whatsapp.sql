-- =====================================================================
-- 0300 (2026-12-02): WhatsApp (Cloud API, coexistência)
-- Depende de: 20261202000200 (ai_usage.feature), is_staff, has_role,
-- set_updated_at, audit_row_change.
--
--  * whatsapp_connections: uma conexão viva por vez. O token vem cifrado
--    (AES-256-GCM no app) e nenhum papel de usuário tem grant de leitura da
--    coluna. agent_enabled nasce false e só muda pela RPC admin.
--  * whatsapp_contacts / conversations / messages: conteúdo de conversa real.
--    Só admin lê (D-W2). Escrita só por service_role (webhook e jobs).
--  * Idempotência: wamid único em whatsapp_messages (constraint simples, e não
--    índice parcial, para o upsert on conflict (wamid) do PostgREST inferir).
--  * Pausa do agente por conversa: agent_paused_until (eco do app = 12 h no
--    webhook; botão manual = RPC com 100 anos, que o app mostra como "pausado").
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- whatsapp_connections
-- ---------------------------------------------------------------------
create table public.whatsapp_connections (
  id                       bigint generated always as identity primary key,
  status                   text not null default 'connected'
                             check (status in ('connected', 'needs_reconnect', 'disconnected')),
  waba_id                  text not null check (char_length(waba_id) between 1 and 64),
  phone_number_id          text not null unique check (char_length(phone_number_id) between 1 and 64),
  business_id              text check (business_id is null or char_length(business_id) <= 64),
  display_phone_number     text check (display_phone_number is null or char_length(display_phone_number) <= 40),
  verified_name            text check (verified_name is null or char_length(verified_name) <= 120),
  quality_rating           text check (quality_rating is null or char_length(quality_rating) <= 20),
  access_token_ciphertext  text not null check (char_length(access_token_ciphertext) between 1 and 4000),
  agent_enabled            boolean not null default false,
  -- só dígitos do telefone; vazio = sem restrição
  agent_allowlist          text[] not null default '{}' check (cardinality(agent_allowlist) <= 50),
  onboarded_at             timestamptz not null default now(),
  contacts_sync_request_id text check (contacts_sync_request_id is null or char_length(contacts_sync_request_id) <= 100),
  history_sync_request_id  text check (history_sync_request_id is null or char_length(history_sync_request_id) <= 100),
  sync_error               text check (sync_error is null or char_length(sync_error) <= 300),
  connected_by             uuid references auth.users (id) on delete set null,
  disconnected_at          timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

-- no máximo uma conexão viva
create unique index whatsapp_connections_one_live
  on public.whatsapp_connections ((true)) where status <> 'disconnected';
create index whatsapp_connections_connected_by_idx
  on public.whatsapp_connections (connected_by) where connected_by is not null;

create trigger whatsapp_connections_set_updated_at
  before update on public.whatsapp_connections
  for each row execute function public.set_updated_at();

-- Desconectar sempre desliga o agente: reconectar não pode voltar a responder
-- clientes sem ação explícita do admin.
create function public.whatsapp_connections_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'disconnected' then
    new.agent_enabled := false;
    new.disconnected_at := coalesce(new.disconnected_at, now());
  else
    new.disconnected_at := null;
  end if;
  return new;
end;
$$;

revoke all on function public.whatsapp_connections_guard() from public, anon, authenticated;

create trigger whatsapp_connections_guard
  before update on public.whatsapp_connections
  for each row execute function public.whatsapp_connections_guard();

create trigger audit_whatsapp_connections
  after insert or update or delete on public.whatsapp_connections
  for each row execute function public.audit_row_change('access_token_ciphertext');

alter table public.whatsapp_connections enable row level security;

revoke all on table public.whatsapp_connections from anon, authenticated, service_role;
-- staff lê tudo menos o token
grant select (
  id, status, waba_id, phone_number_id, business_id, display_phone_number, verified_name,
  quality_rating, agent_enabled, agent_allowlist, onboarded_at, contacts_sync_request_id,
  history_sync_request_id, sync_error, connected_by, disconnected_at, created_at, updated_at
) on table public.whatsapp_connections to authenticated;

-- agent_enabled e agent_allowlist ficam de fora: só a RPC whatsapp_update_agent_settings
grant select on table public.whatsapp_connections to service_role;
grant insert (
  status, waba_id, phone_number_id, business_id, display_phone_number, verified_name,
  quality_rating, access_token_ciphertext, onboarded_at, contacts_sync_request_id,
  history_sync_request_id, sync_error, connected_by
) on table public.whatsapp_connections to service_role;
grant update (
  status, waba_id, phone_number_id, business_id, display_phone_number, verified_name,
  quality_rating, access_token_ciphertext, onboarded_at, contacts_sync_request_id,
  history_sync_request_id, sync_error, connected_by, disconnected_at
) on table public.whatsapp_connections to service_role;

create policy whatsapp_connections_select on public.whatsapp_connections
  for select to authenticated
  using ((select public.is_staff()));

-- ---------------------------------------------------------------------
-- whatsapp_contacts (identificado por BSUID; telefone é opcional)
-- ---------------------------------------------------------------------
create table public.whatsapp_contacts (
  id             uuid primary key default gen_random_uuid(),
  connection_id  bigint not null references public.whatsapp_connections (id) on delete cascade,
  bsuid          text not null check (char_length(bsuid) between 1 and 100),
  phone          text check (phone is null or char_length(phone) <= 40),
  display_name   text check (display_name is null or char_length(display_name) <= 120),
  username       text check (username is null or char_length(username) <= 100),
  notice_sent_at timestamptz,
  opted_out_at   timestamptz,
  created_at     timestamptz not null default now(),
  unique (connection_id, bsuid)
);

create index whatsapp_contacts_phone_idx
  on public.whatsapp_contacts (connection_id, phone) where phone is not null;

alter table public.whatsapp_contacts enable row level security;

revoke all on table public.whatsapp_contacts from anon, authenticated, service_role;
grant select on table public.whatsapp_contacts to authenticated;
grant select, insert on table public.whatsapp_contacts to service_role;
grant update (bsuid, phone, display_name, username, notice_sent_at, opted_out_at)
  on table public.whatsapp_contacts to service_role;

create policy whatsapp_contacts_select on public.whatsapp_contacts
  for select to authenticated
  using ((select public.has_role('admin')));

-- ---------------------------------------------------------------------
-- whatsapp_conversations (uma por contato)
-- ---------------------------------------------------------------------
create table public.whatsapp_conversations (
  id                 uuid primary key default gen_random_uuid(),
  contact_id         uuid not null unique references public.whatsapp_contacts (id) on delete cascade,
  agent_paused_until timestamptz,
  last_inbound_at    timestamptz,
  last_message_at    timestamptz not null default now(),
  created_at         timestamptz not null default now()
);

create index whatsapp_conversations_last_idx
  on public.whatsapp_conversations (last_message_at desc);

-- audita só pausa e retomada (eco do app e botão manual)
create trigger audit_whatsapp_conversations_pause
  after update of agent_paused_until on public.whatsapp_conversations
  for each row execute function public.audit_row_change();

alter table public.whatsapp_conversations enable row level security;

revoke all on table public.whatsapp_conversations from anon, authenticated, service_role;
grant select on table public.whatsapp_conversations to authenticated;
grant select, insert on table public.whatsapp_conversations to service_role;
grant update (agent_paused_until, last_inbound_at, last_message_at)
  on table public.whatsapp_conversations to service_role;

create policy whatsapp_conversations_select on public.whatsapp_conversations
  for select to authenticated
  using ((select public.has_role('admin')));

-- ---------------------------------------------------------------------
-- whatsapp_messages
-- ---------------------------------------------------------------------
create table public.whatsapp_messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references public.whatsapp_conversations (id) on delete cascade,
  -- nulo enquanto a saída está 'pending'; Postgres permite vários nulos em unique
  wamid           text unique check (wamid is null or char_length(wamid) <= 200),
  direction       text not null check (direction in ('in', 'out')),
  origin          text not null check (origin in ('customer', 'agent', 'business_app', 'history')),
  kind            text not null default 'text' check (kind in ('text', 'audio', 'image', 'other')),
  body            text check (body is null or char_length(body) <= 4096),
  status          text not null check (status in ('received', 'pending', 'sent', 'delivered', 'read', 'failed', 'skipped')),
  error_code      text check (error_code is null or char_length(error_code) <= 60),
  wa_timestamp    timestamptz,
  created_at      timestamptz not null default now()
);

create index whatsapp_messages_conversation_idx
  on public.whatsapp_messages (conversation_id, id);
create index whatsapp_messages_agent_at_idx
  on public.whatsapp_messages (created_at) where origin = 'agent';

alter table public.whatsapp_messages enable row level security;

revoke all on table public.whatsapp_messages from anon, authenticated, service_role;
grant select on table public.whatsapp_messages to authenticated;
grant select, insert on table public.whatsapp_messages to service_role;
grant update (wamid, status, error_code, wa_timestamp)
  on table public.whatsapp_messages to service_role;

create policy whatsapp_messages_select on public.whatsapp_messages
  for select to authenticated
  using ((select public.has_role('admin')));

-- ---------------------------------------------------------------------
-- ai_usage: vínculo com a conversa do WhatsApp
-- ---------------------------------------------------------------------
alter table public.ai_usage
  add column whatsapp_conversation_id uuid
    references public.whatsapp_conversations (id) on delete set null;
create index ai_usage_whatsapp_conversation_idx
  on public.ai_usage (whatsapp_conversation_id) where whatsapp_conversation_id is not null;

-- ---------------------------------------------------------------------
-- RPCs admin. Retornam void: o retorno da linha exporia o token cifrado.
-- ---------------------------------------------------------------------
create function public.whatsapp_update_agent_settings(
  p_agent_enabled boolean,
  p_allowlist     text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowlist text[];
  v_status    text;
begin
  if not public.has_role('admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct regexp_replace(x, '\D', '', 'g')), '{}')
    into v_allowlist
    from unnest(coalesce(p_allowlist, '{}')) as x;

  if exists (select 1 from unnest(v_allowlist) a where a !~ '^[0-9]{8,15}$') then
    raise exception 'invalid_allowlist' using errcode = '22023';
  end if;

  select status into v_status
    from public.whatsapp_connections
   where status <> 'disconnected'
   for update;

  if not found then
    raise exception 'connection_not_found' using errcode = 'P0002';
  end if;
  if coalesce(p_agent_enabled, false) and v_status <> 'connected' then
    raise exception 'connection_not_connected' using errcode = '22023';
  end if;

  update public.whatsapp_connections
     set agent_enabled = coalesce(p_agent_enabled, false),
         agent_allowlist = v_allowlist
   where status <> 'disconnected';
end;
$$;

revoke all on function public.whatsapp_update_agent_settings(boolean, text[]) from public, anon;
grant execute on function public.whatsapp_update_agent_settings(boolean, text[]) to authenticated;

-- Pausa manual: 100 anos (timestamp comum, sem 'infinity', que o JSON do
-- PostgREST devolveria como texto). Retomar zera a coluna.
create function public.whatsapp_set_agent_paused(
  p_conversation_id uuid,
  p_paused          boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_role('admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.whatsapp_conversations
     set agent_paused_until = case when p_paused then now() + interval '100 years' else null end
   where id = p_conversation_id;

  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.whatsapp_set_agent_paused(uuid, boolean) from public, anon;
grant execute on function public.whatsapp_set_agent_paused(uuid, boolean) to authenticated;

commit;
