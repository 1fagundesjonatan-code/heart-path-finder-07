-- =====================================================================
-- 20261222000100: novos tipos de consentimento da fase 0a (teste salvo)
-- Depende de: 20261124000300 (enum consent_type).
-- Segue a 20261222000200_assessment_persistence.sql, que usa os valores.
--
--  * assessment_storage: opt-in próprio para GUARDAR respostas e resultado do
--    Eneagrama (dado sensível; ADR 0007, item 2). Não existia tipo para isso.
--  * whatsapp_messages: opt-in para receber mensagens da empresa no WhatsApp
--    (exigência da Meta para mensagem iniciada pela empresa).
--
-- POR QUE UM ARQUIVO SÓ PARA ISSO: um valor de enum criado numa transação só
-- pode ser usado depois do COMMIT dela. A migration seguinte referencia os
-- valores (função, testes), então este arquivo roda e confirma antes.
-- Por isso NÃO há begin/commit aqui: cada ADD VALUE confirma sozinho.
--
-- Idempotente: IF NOT EXISTS. Aditiva e sem efeito em linhas existentes.
-- =====================================================================

alter type public.consent_type add value if not exists 'assessment_storage';
alter type public.consent_type add value if not exists 'whatsapp_messages';
