-- O job de resposta do WhatsApp (Inngest, service_role) lê a versão ativa do agente.
-- A migration 20261127000100 revogou tudo do service_role e só devolveu acesso ao authenticated.
grant select on table public.ai_agent_versions to service_role;
