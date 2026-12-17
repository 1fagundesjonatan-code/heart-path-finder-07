# ADR 0018: Entrada no app e na web pelo link pessoal enviado no WhatsApp, com sessão padrão do Supabase

- Status: proposto (depende dos spikes A0-j e A0-k do plano 09; risco do link encaminhado e do número reciclado exige revisão de segurança e validação jurídica)
- Data: 2026-12-16
- Substitui parcialmente: ADR 0012 (itens 1, 2, 4, 5, 8 e o acesso beta por e-mail)

## Contexto
O dono decidiu não usar Resend no início e tornar o WhatsApp a porta de entrada: a pessoa já conversa com o agente, a mensagem vem do número dela (posse comprovada) e o agente envia o link do app. Deve haver um só cadastro para agente e app (`crm_contacts`, `whatsapp_contacts`, usuário Supabase). O app pode ainda não estar instalado, e as contas das lojas não existem.

## Decisão
1. **Quem gera o link:** só o servidor, quando o agente decide (ferramenta `sendAppLink`) ou quando a pessoa pede (`isAppLinkRequest`). Token de 32 bytes, hash no banco (`app_entry_tokens`, ligado a `whatsapp_contacts`), **uso único, 15 minutos**, um ativo por contato, limites de 3 por hora e 10 por dia.
2. **Forma:** `https://<domínio>/a#t=<token>`. O token fica no fragmento; `GET /a` não consome nada; o consumo é **POST** `/api/app/link/exchange` com atualização atômica. Pré-visualizações e robôs não queimam o link.
3. **Sessão:** usuário Supabase com e-mail sintético reservado (`c-<contact_id>@entrar.invalid`) e `app_metadata.contact_id`; o servidor gera o link mágico por `auth.admin.generateLink`, troca o `hashed_token` por sessão com `verifyOtp` e entrega access e refresh. Sessão padrão (refresh rotativo, RLS, revogação por `admin.signOut`), sem JWT assinado por nós. O trigger `sync_user_contact` passa a vincular por `contact_id` do metadado e a ignorar e-mail para esses usuários.
4. **Dispositivo:** `deviceId` aleatório no Keychain/Keystore e tabela `app_devices`; `authorizeMember` exige `X-Device-Id` ativo; inatividade acima de 90 dias derruba o acesso. Todo acesso novo envia aviso no WhatsApp com "Responda SAIR DO APP" (revoga sessões e links). Aparelho novo para quem já tem e-mail cadastrado exige digitar esse e-mail (fator de conhecimento, sem envio). Ações sensíveis (exportar, apagar conta, trocar e-mail) pedem link novo.
5. **Cadastro mínimo:** nome (do perfil do WhatsApp, editável), e-mail (digitado, **não verificado**, nunca usado para vínculo) e telefone (travado). Consentimentos no primeiro acesso, em ordem: termos e IA com provedores nomeados, memória, voz (antes da primeira ligação). Conteúdo das conversas do WhatsApp só aparece no app depois do consentimento de memória.
6. **Sem o app instalado:** a mesma página `/a` faz o `exchange` na web (cookie com `@supabase/ssr`) e abre `/mentor` com a mesma jornada, inclusive voz; botões das lojas quando existirem. A web é o caminho até as contas das lojas. Universal link e App Link (`apple-app-site-association`, `assetlinks.json`) entram com as contas.
7. **Re-entrada:** sessão longa no aparelho; se perder, "me manda o link" no WhatsApp.
8. **Lojas:** conta de revisão com link fixo, restrita, sem dado real, desligável.
9. **Acesso beta:** `MENTOR_ALLOWED_PHONES`.

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| Código de 6 dígitos por e-mail (ADR 0012) | Exige Resend/SMTP, que o dono não quer no início; a posse do número já prova a identidade |
| JWT próprio assinado pelo servidor | Sem refresh nem revogação nativa; chave de assinatura no nosso código |
| Usuário Supabase por telefone com OTP por SMS | SMS pago e fora do contexto; não existe `generateLink` para telefone |
| Token no caminho da URL com consumo no GET | Pré-visualizações do WhatsApp e antivírus queimam o link |
| Vincular por e-mail digitado | Sem verificação, A informaria o e-mail de B e herdaria o histórico |
| Link sem expiração ou reutilizável | Encaminhamento e vazamento de histórico viram acesso permanente |

## Consequências
- (+) Sem Resend, sem senha, sem código; um cadastro só; reaproveita `whatsapp_contacts`, `crm_contacts`, consentimentos e RLS.
- (+) A web funciona como fallback e como caminho de lançamento antes das contas das lojas.
- (-) Dependência da Meta para entrar de novo; sem WhatsApp não há entrada (mitigação: sessão longa, web, reabrir e-mail como contingência).
- (-) Risco residual de link encaminhado ou número reciclado antes de haver e-mail cadastrado; mitigado por aviso imediato, vida curta e confirmação em aparelho novo, mas não eliminado.
- (-) Usuário com e-mail sintético exige ajuste do trigger de contato e do plano 08 (tabela da seção 6.10 do plano 09); e-mail real é dado de contato não verificado.
- (-) As lojas exigem conta de revisão (exceção ao fluxo).
- Detalhes: `docs/arquitetura/09-plano-app-nativo.md`, seção 6.
