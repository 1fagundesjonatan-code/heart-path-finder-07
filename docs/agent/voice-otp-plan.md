# Verificação de telefone (OTP) para o Guia The Self Map: plano de arquitetura

Data: 2026-12-22. Autor: architect. Status: **proposta, aguardando decisões do dono (seção 12)**. Nenhum código foi alterado.
Escopo: servidor de voz (`src/features/voice/`, Render) e app Expo (`The-Self-MAP-APP`, SDK 58). Complementa `voice-launch-checklist.md` (risco "Identidade sem verificação", P0) e `voice-deploy-render.md` ("Risco aceito até existir verificação do telefone").

> [!important] Atualização 2026-12-22 (decisões do dono)
>
> | Decisão                             | Efeito neste plano                                                                                                                                                                                                                                                                                                                             |
> | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
> | **Canal: WhatsApp**                 | Seção 2 reescrita (template de autenticação, passo a passo e prazo, reuso da integração). SMS vira reserva opcional, sem implementar agora                                                                                                                                                                                                     |
> | **Base: "quem fez o teste"**        | Seção 1 reescrita: elegível = telefone casa com contato que tem avaliação do Eneagrama concluída. **Hoje ninguém é elegível**; a Fase 0 (`assessment-persistence-plan.md`) vem antes                                                                                                                                                           |
> | **Sessão de login de 90 dias**      | Seção 3.4: renovação **fixa** (recomendada). Colunas `last_used_at` e `absolute_expires_at` saem                                                                                                                                                                                                                                               |
> | **Núcleo compartilhado com o site** | O OTP também verifica o número no cartão do teste (`mapas-whatsapp-plan.md`, seção 3). O código vai para `src/integrations/phone-verification/` e as tabelas se chamam `phone_otp_challenges` e `app_auth_sessions` (onde o texto abaixo diz `voice_otp_challenges` e `voice_auth_sessions`); `features/voice` mantém só rotas e sessão do app |
> | **Resultado é hipótese**            | A voz e o agente passam a dizer "o padrão que mais apareceu" e a registrar quando a pessoa reconhece o tipo (`mapas-whatsapp-plan.md`, seção 13)                                                                                                                                                                                               |
> | **Ordem das fases**                 | Fase 0 (teste salvo, telefone verificado, acolhida, Mapa de Partida) -> **OTP da voz e do app (este plano)** -> registros semanais -> Travessia                                                                                                                                                                                                |

## 0. Contexto e o que foi lido

Pedido do dono: "quando o cliente for usar o app, precisa que o fone já esteja na base e receber o código de verificação". Duas regras:

1. **Autorização**: só entra quem tem o telefone na base do The Self Map.
2. **Autenticação**: a pessoa prova que é dona do número com um código.

Hoje o servidor confia no `phone` enviado no corpo de `/api/voice/session`, `/api/voice/history` e (indiretamente) no `/bind`. Esse telefone libera memória entre ligações (`voice_recent_turns`), histórico e tipo do Eneagrama (`voice_caller_assessment`, que exige consentimento `ai_memory`). A flag `VOICE_PHONE_DATA_ENABLED` está ligada pelo dono aceitando o risco até existir OTP.

**Verificado no repo (2026-12-22):**

| Fato                                                                                                                                                                                                         | Onde                                                                                     | Consequência para o plano                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crm_contacts.phone` é texto livre, não único, `check` só de tamanho (32). Índice por expressão `phone_match_key(phone)` já existe                                                                           | `20261124000200_crm_acquisition.sql`, `20261219000200_voice_caller_assessment.sql`       | A base já tem o casamento de telefone pronto (remove 55, dobra o 9º dígito antigo). Falta a regra "quem é elegível"                                                  |
| `crm_stage` tem 13 estágios, de `visitor` a `reactivated`                                                                                                                                                    | idem                                                                                     | Dá para definir elegibilidade por estágio sem tabela nova                                                                                                            |
| `profiles` não tem telefone                                                                                                                                                                                  | `20261124000100_foundation_roles_profiles.sql`                                           | Não serve como base de telefone                                                                                                                                      |
| Formulário público da lista de espera grava `phone` em `crm_contacts` (RPC com `p_phone`)                                                                                                                    | `src/features/waitlist/build-lead.ts`                                                    | **Qualquer pessoa pode pôr qualquer número na base**: "estar na base" sozinho não é barreira (ver 1.2)                                                               |
| A integração WhatsApp existe: `graph-client.server.ts` só tem `sendText` (sem template), conexão única em `whatsapp_connections` com token cifrado AES-256-GCM (`WHATSAPP_TOKEN_ENCRYPTION_KEY`)             | `src/features/agent/whatsapp/`                                                           | Falta `sendTemplate` e a leitura da conexão a partir do servidor de voz                                                                                              |
| O servidor de voz **já importa** de `features/agent` (`crisis`, `build-instructions`, `knowledge`)                                                                                                           | `voice-reply.server.ts` e outros                                                         | Há precedente (e o ADR 0009 aceita `crm` -> `agent/whatsapp`): `voice` -> `agent/whatsapp`, mão única                                                                |
| `voice-server.ts` tem 743 linhas, rate limiter em memória (`createRateLimiter`), `pendingSessions` em memória, uma instância só                                                                              | `voice-server.ts`, `domain/rate-limit.ts`                                                | Não crescer o arquivo: rotas novas em módulo próprio; limites em memória servem para rajada, mas **custo e força bruta vão para o banco** (um deploy zera a memória) |
| `voice_calls.caller_phone` = só dígitos com DDI (`^[0-9]{10,15}$`); RLS só admin; escrita só `service_role` por coluna                                                                                       | `20261219000100_voice_calls_analytics.sql`                                               | A chave de memória é esse mesmo telefone: **a sessão verificada passa a ser a única origem dele**, sem migrar dados                                                  |
| Testes de banco em `supabase/tests/*.test.sql`                                                                                                                                                               | repo                                                                                     | Mesmo padrão para as tabelas novas                                                                                                                                   |
| App: `normalizeBrazilianPhone` (decide pelo tamanho, já corrigido para DDD 55), `postJson` sem `Authorization`, consentimento em `AsyncStorage`, `use-mentor-call.web.ts` (padrão de arquivo por plataforma) | `The-Self-MAP-APP/src/mentor-call/`                                                      | Reusar o padrão `.web.ts` para o armazenamento do token                                                                                                              |
| RN 0.88.2: `textContentType="oneTimeCode"` (iOS) e `autoComplete="one-time-code"` (mapeia para iOS `oneTimeCode` e Android `sms-otp`) existem no `TextInput`                                                 | `node_modules/react-native/Libraries/Components/TextInput/TextInput.js` linhas 742 e 782 | Confirmado no código do SDK 58, não só na doc. **Mas** ver 2.4: o autopreenchimento do iOS só lê SMS                                                                 |
| `expo-secure-store` não está instalado; `keychainAccessible` e a constante `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` existem na API atual                                                                        | docs.expo.dev `sdk/securestore`                                                          | Instalar com `npx expo install expo-secure-store`. Funciona no Expo Go; o plugin de configuração só é necessário com `requireAuthentication` (não usaremos)          |

**Limites desta análise:** não consultei o banco de produção (não sei quantos contatos têm telefone nem em que estágios); não vi o painel da Meta (não sei o limite de mensagens iniciadas pela empresa nem se a verificação do negócio está feita); preços não foram inventados. Cada ponto assim está marcado **(a verificar)**.

---

## 1. Qual é "a base" (autorização)

> [!note] Decisão do dono (2026-12-22)
> **A base é "quem fez o teste do Eneagrama".** Elegível = telefone casa com um contato (`crm_contacts`) que tem ao menos uma avaliação **concluída** do Eneagrama (`assessments`, `status = 'completed'`, `instrument like 'enneagram\_%'`). Esta é a mesma definição que `voice_caller_assessment` já usa para achar o tipo, então quem entra no Guia é também quem tem tipo para o Guia usar.

### 1.1 Fato que muda o plano: a base de "quem fez o teste" está vazia, e o site não grava nada

Verificado no código (2026-12-22):

- `assessments` e `assessment_results` têm **0 linhas** (informado pelo dono) e **nenhum código grava nelas**: a busca por inserts só acha os testes SQL em `supabase/tests/`. Existem as tabelas, o evento `test_completed` (seed) e o trigger que sobe o estágio do contato, mas falta o chamador.
- O teste do site (`src/features/eneagrama`) guarda só o **progresso** em `localStorage` (`eneagrama:progresso:v1`) e **apaga ao chegar no resultado** (`clear()` quando `phase === "results"`). O resultado é recalculado na tela e **não fica em lugar nenhum**, nem no aparelho de quem fez.
- `capture_lead` (RPC `service_role`) exige **e-mail** (a chave do upsert é `email`), aceita `p_phone` e `p_consents`, grava `lead_captured` e **não sobrescreve** telefone já existente (`coalesce(cc.phone, excluded.phone)`).

Consequência: com a regra do dono, **hoje ninguém entra**. Sem a Fase 0 (seção 1.4), o OTP seria entregue com um porteiro que barra todo mundo.

### 1.2 Opções consideradas (para registro; a decisão já foi tomada)

| #     | Opção                                         | Regra                                                             | Por que sim / não                                                                                                                                                          |
| ----- | --------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | Qualquer contato com telefone                 | `crm_contacts` casa por `phone_match_key`                         | Descartada: a lista de espera é pública, qualquer número vira elegível; reabre pumping e assédio                                                                           |
| **T** | **Fez o teste (decisão do dono)**             | contato casa por telefone **e** tem avaliação Eneagrama concluída | **Escolhida.** Casa com o produto (o tipo alimenta o Guia); exige o esforço de fazer o teste inteiro, o que encarece cadastrar números alheios em massa. Depende da Fase 0 |
| B     | Estágio do funil (`test_completed` em diante) | `crm_contacts.stage`                                              | Mais frágil que T: estágio pode ser movido à mão e não prova que existe resultado                                                                                          |
| C     | Só cliente pago                               | `stage`/`admin_clients`                                           | Mais restrita; só se o Guia virar exclusivo de assinante                                                                                                                   |
| D     | Lista explícita (`voice_access_grants`)       | tabela mantida pelo admin                                         | Útil depois, para exceções (equipe, beta); não necessária agora                                                                                                            |

### 1.3 Definição técnica da elegibilidade

Função SQL **`voice_phone_eligible(p_phone text) returns boolean`** (SECURITY DEFINER, `search_path = ''`, `execute` só para `service_role`, devolve só booleano). Lógica: mesmo `caller` de `voice_caller_assessment` (contato por `phone_match_key`) **sem** exigir o consentimento `ai_memory` (o consentimento governa memória e tipo, não o direito de entrar), e exige `exists` de avaliação concluída `enneagram\_%` ligada ao contato por `contact_id` ou pelo `user_id` do contato. A regra mora numa função só: trocar T por T+D (exceções) é mudar uma função.

Medir antes e depois da Fase 0 (quem tem acesso ao banco):

```sql
select count(*) as elegiveis
  from public.crm_contacts c
 where c.phone is not null
   and exists (select 1 from public.assessments a
                where (a.contact_id = c.id or (c.user_id is not null and a.user_id = c.user_id))
                  and a.status = 'completed' and a.instrument like 'enneagram\_%');
```

Hoje deve dar 0. Esse número é o critério de lançamento da seção 8.6.

### 1.4 Fase 0: o teste do site grava o resultado (pré-requisito)

Detalhada em **`assessment-persistence-plan.md`** (fase 0a) e em **`mapas-whatsapp-plan.md`** (fases 0b a 0d: telefone verificado, resultado e Mapa de Partida pelo WhatsApp). Resumo do que importa para o OTP:

- A base "fez o teste" só tem gente depois da fase 0a. **Sem ela ninguém entra**; por isso ela vai primeiro.
- O cartão do teste pede o telefone **antes do resultado** e, na fase 0b, o **verifica com o mesmo código de autenticação** deste plano. O núcleo do OTP (código, HMAC, bloqueio, canal) é usado pelo site e pela voz, então **sai de `features/voice`** para `src/integrations/phone-verification/`; o que é só da voz (sessão do app, rotas `/api/voice/otp/*`) fica em `features/voice`. As tabelas ganham nome neutro: `phone_otp_challenges` e `app_auth_sessions` (onde este plano diz `voice_otp_challenges` e `voice_auth_sessions`).
- Quem verifica o número no site recebe `phone_verified_at`; isso **não dispensa** o OTP no primeiro login do app (a sessão é do aparelho).
- **Verificação do cartão é por envio, não por contato** (`20261222000400`): depois do código, o servidor chama `verify_assessment_submission(attempt_ref, telefone_que_recebeu_o_codigo, 'whatsapp_otp')` (só `service_role`), que promove apenas os consentimentos e a avaliação daquele envio e só se o telefone bate com o do envio e com o do contato. Não existe mais `verify_contact_consents`. O `attempt_ref` e o telefone vêm do desafio gravado no servidor, nunca de uma requisição posterior. Isso protege o Guia: `voice_caller_assessment` e `has_active_consent` só enxergam o que foi verificado assim. O descadastro por link (WhatsApp/e-mail) usa `issue_consent_revocation_token` / `revoke_contact_consent_by_token` (token de uso único, só o hash no banco) e vale como revogação verificada. Detalhes em `assessment-persistence-plan.md`, seção 5.3.1.
- O resultado gravado é **hipótese**; o tipo que a pessoa reconhece é outro campo (`mapas-whatsapp-plan.md`, seção 13).

### 1.5 Quem fez o teste antes da Fase 0 (não está no banco)

Os resultados antigos **não existem em lugar nenhum** (nem no aparelho), então não há o que importar ou "liberar". O teste tem 162 afirmações e leva de 15 a 25 minutos, então refazer é um custo real para quem já fez.

| Caminho                                                                            | Prós                                                                              | Contras                                                                                    |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Refazer o teste (recomendado)**, com link direto do app e do WhatsApp de suporte | Simples, gera dado real e consentimento no mesmo ato; sem exceção manual no banco | A pessoa repete um teste longo                                                             |
| Liberação manual pelo suporte (D: grant por contato)                               | Sem refazer                                                                       | Quem libera sem teste fica sem tipo, e cada exceção vira passivo de suporte e de auditoria |
| Criar linhas "fictícias" de avaliação para antigos                                 | Rápido                                                                            | **Rejeitada**: falsifica dado sensível e envenena o tipo                                   |

**Recomendação:** refazer o teste (com a Fase 0 o resultado passa a ser entregue pelo WhatsApp e a levar à acolhida e ao Mapa de Partida, o que dá um motivo para refazer). Na tela do código (depois de 45 s) e na mensagem de suporte, o link leva ao teste com um texto curto ("É rapidinho: refaça o teste e volte aqui com o mesmo WhatsApp"). Exceções (equipe, parceiros) também fazem o teste; o único atalho é a conta de revisão da Apple (8.4). Se o dono nomear pessoas que não podem refazer, entra a opção D (`voice_access_grants`) sem mexer em app nem servidor.

### 1.6 Quem não está na base e a enumeração

**A resposta de `/otp/start` nunca depende de o número existir.** Sempre o mesmo status (202), o mesmo corpo e o mesmo tempo aproximado:

> "Se esse número estiver cadastrado, você vai receber um código por WhatsApp em instantes."

Para isso, o servidor:

1. Valida só o **formato** (400 se não for telefone BR válido; isso não vaza nada).
2. Aplica os limites (429) **antes** de consultar a base, com as mesmas chaves para elegível e não elegível.
3. Consulta `voice_phone_eligible`. Se elegível: cria o desafio e **envia de forma assíncrona** (responde 202 sem esperar a Meta). Se não: faz uma escrita fictícia equivalente (mesmo custo de tempo) e responde igual.
4. Falha de envio nunca vira erro para o cliente (vazaria: só elegíveis chegam ao envio). Vira log e alerta (seção 5).

Experiência de quem não está na base (e de quem digitou o número errado, que é o caso mais comum): a tela do código mostra o número digitado, "Não é esse? Corrigir", e depois de 45 s, para **todos**, aparecem dois caminhos:

- "Não recebeu? Fale com a gente" (WhatsApp de suporte, `wa.me`);
- "Ainda não fez o teste? Faça agora" (link do site).

Como os links aparecem para todos, nada vaza. Custo aceito: a pessoa não cadastrada espera 45 s antes de ver a saída. A alternativa (dizer "número não cadastrado" na hora) é melhor para a pessoa e **permite varrer a base de clientes**, o que é pior: telefone + estágio é dado pessoal. Decisão do dono (12.3), recomendação: manter a resposta uniforme.

Resposta de `/otp/verify` também uniforme: errado, expirado, não elegível, bloqueado e esgotado dão o mesmo 401 com a mesma frase.

---

## 2. Canal do código: WhatsApp (decisão do dono)

### 2.1 Decisão e consequências

O dono decidiu **WhatsApp como canal do código**, pelo template de autenticação da Meta, reaproveitando a integração existente. Consequências que o plano assume: (a) **não há autopreenchimento no iOS** (o teclado só sugere código vindo de SMS); a pessoa usa o botão "Copiar código" do WhatsApp e cola (2.5); (b) o login passa a depender da conexão única `whatsapp_connections` (se cair, ninguém entra: alerta de `needs_reconnect` e runbook); (c) fixos e números sem WhatsApp não recebem (o app avisa); (d) o mesmo template atende o **site** (verificação do número no cartão do teste) e o **app/voz**.

### 2.2 Template de autenticação: o que criar e aprovar

Conferido na documentação oficial da Meta em 2026-12-22 (templates de autenticação com botão de copiar código, versão de API v27.0 nos exemplos). Itens marcados **(a verificar)** dependem do painel.

| Item                      | Decisão                                                                                                                                                                                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Categoria                 | **AUTHENTICATION** (não utilidade: a Meta exige a categoria própria para códigos e recategoriza conteúdo misto)                                                                                                                                                                                               |
| Nome e idioma             | `the_self_map_codigo`, `pt_BR`                                                                                                                                                                                                                                                                                |
| Corpo                     | Fixo da Meta (o código e o texto padrão de verificação). `add_security_recommendation: true` ("Por sua segurança, não compartilhe este código.")                                                                                                                                                              |
| Validade                  | `code_expiration_minutes: 10` no rodapé, igual à do servidor                                                                                                                                                                                                                                                  |
| Botão                     | `otp` com `otp_type: copy_code`, texto "Copiar código" (até 25 caracteres). **Copiar código** funciona em iOS e Android; "toque único" e "toque zero" são só Android, exigem pacote e hash de assinatura e **não serão usados**                                                                               |
| Tempo de vida da mensagem | `message_send_ttl_seconds` igual à validade (600): mensagem não entregue a tempo é descartada em vez de chegar com código vencido                                                                                                                                                                             |
| Envio                     | `POST /{phone_number_id}/messages`, `type: "template"`, `to` = **telefone** (nunca BSUID: `recipient` devolve erro 131062 em autenticação). `components`: `body` com `parameters: [{ type: "text", text: CODE }]` **e** `button` com `sub_type: "url"`, `index: "0"` e o **mesmo código** (até 15 caracteres) |
| "Handshake"               | A documentação cita um handshake prévio entre app e cliente WhatsApp ao enviar o template; parece valer só para toque único/zero. **A verificar** que o botão de copiar não o exige                                                                                                                           |

Passo a passo (WhatsApp Manager no Business Manager, ou pela API `POST /{waba_id}/message_templates` com o corpo acima):

1. Confirmar que a conexão está `connected` e que a WABA tem **forma de pagamento** (mensagens de autenticação são cobradas por mensagem entregue) **(a verificar)**.
2. Conferir o **limite diário de destinatários novos** da WABA e a **verificação do negócio**: o OTP é sempre iniciado pela empresa e o teto pode ser o gargalo do lançamento **(a verificar no painel)**.
3. Criar o modelo (WhatsApp Manager > Modelos de mensagem > Autenticação) com os parâmetros da tabela e **enviar para análise**.
4. **Prazo:** a documentação da Meta diz que a análise leva **até 24 horas**; costuma ser mais rápida (minutos a poucas horas), **sem garantia**. O resultado chega por e-mail aos administradores, no painel e pelo webhook `message_template_status_update`. Se reprovar, editar e reenviar ou recorrer.
5. Depois de aprovado o status é "Ativo, qualidade pendente"; qualidade ruim pode **pausar** ou **desativar** o modelo (monitorar, seção 5.6).
6. Registrar `WHATSAPP_OTP_TEMPLATE=the_self_map_codigo` e `WHATSAPP_OTP_LANGUAGE=pt_BR` no Render e na Vercel.
7. **Opt-in:** a tela do telefone e o cartão do teste dizem "Vamos enviar um código de verificação por WhatsApp para este número" (consentimento `whatsapp_messages` no site, ver `assessment-persistence-plan.md`).
8. Preço por mensagem de autenticação no Brasil: a Meta cobra por mensagem entregue, com tarifa por mercado; **não confirmado aqui: a verificar** na tabela vigente.

### 2.3 Como reusar a integração existente

| Peça                                                                                                                | Reuso                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createGraphClient` (`graph-client.server.ts`, timeout, `GraphApiError` com `code`, `isTransient`, `isAuthFailure`) | Ganha **`sendTemplate`** genérico (nome, idioma, `components`). Serve ao OTP, ao resultado e ao Mapa (`mapas-whatsapp-plan.md`, seção 6)                                                                   |
| Conexão e token cifrado (`whatsapp_connections`, `decryptToken`, `WHATSAPP_TOKEN_ENCRYPTION_KEY`)                   | O adaptador `OtpChannel` do WhatsApp lê a conexão e decifra o token. Isso exige a chave de cifra **também no Render** (hoje só no site); alternativa: token de sistema separado só para OTP (decisão 12.8) |
| Webhook de status (`sent`, `delivered`, `read`, `failed`)                                                           | Passa a atualizar também `whatsapp_template_sends` (entrega do código sem guardar o código)                                                                                                                |
| Erros                                                                                                               | `GraphApiError.code` mapeado: número sem WhatsApp, template pausado ou inexistente, token inválido; **o cliente nunca vê a causa** (enumeração), o log e o alerta sim                                      |
| Arquitetura                                                                                                         | `voice` já importa de `agent`; o adaptador fica em `src/integrations/phone-verification/` e importa `agent/whatsapp` na mão única do ADR 0009                                                              |

### 2.4 Autopreenchimento: o que vale em cada canal

- `textContentType="oneTimeCode"` (iOS) e `autoComplete="one-time-code"` (RN mapeia para `sms-otp` no Android) existem no `TextInput` do RN 0.88 (SDK 58). Com **SMS**, o iOS oferece o código na barra do teclado.
- Com **WhatsApp**, o iOS **não** oferece o código. A pessoa toca em "Copiar código" no WhatsApp, volta ao app e cola. A tela precisa aceitar colar (limpar espaços e não dígitos) e dizer "No WhatsApp, toque em Copiar código". Botão "Colar" com `expo-clipboard` fica como P2 (o iOS mostra um aviso de colagem ao ler a área de transferência por código).
- Manter os atributos de autofill mesmo assim: custam nada e passam a funcionar se o SMS entrar.

### 2.5 SMS: reserva opcional (não implementar agora)

Se a Meta falhar ou houver muitas pessoas sem WhatsApp, o SMS entra **atrás da mesma porta `OtpChannel`**, como canal de **entrega pura** (nós geramos e verificamos o código; o fornecedor só entrega), sem Twilio Verify (que guardaria o estado e duplicaria a nossa lógica). Candidatos: Zenvia (cobra em reais) e Twilio Programmable Messaging; tarifas **a cotar**. Exigiria uma ADR nova (novo operador de dados, LGPD). **Não recomendo implementar antes de haver evidência** (taxa de `send_failed`, relatos de "não chegou").

## 3. Fluxo completo

### 3.1 Diagrama

```
 App                         Servidor de voz (Render)                    Supabase            Meta
  |  POST /otp/start {phone}        |                                        |                 |
  |-------------------------------->| valida formato; rate limit (memória)   |                 |
  |                                 | eligible? ----------------------------->| voice_phone_eligible
  |<-- 202 {resendAfter, ...} ------| (sempre igual)                          |                 |
  |                                 | se elegível: desafio (hash) ----------->| voice_otp_challenges
  |                                 | envia assíncrono ---------------------------------------->| template
  |  (usuário digita o código)      |                                        |                 |
  |  POST /otp/verify {phone,code}  |                                        |                 |
  |-------------------------------->| rate limit; begin_verify (attempts+1) ->|                 |
  |                                 | HMAC + timingSafeEqual                  |                 |
  |                                 | consume (one-shot) + cria sessão ------>| voice_auth_sessions
  |<-- 200 {sessionToken, expiresAt}|                                        |                 |
  |  (guarda no SecureStore)        |                                        |                 |
  |  POST /session  Authorization: Bearer <token>   {firstName, platform...}  |                 |
  |-------------------------------->| resolve token -> telefone verificado -->| voice_auth_resolve_session
  |                                 | (o telefone NUNCA vem do corpo)         |                 |
```

### 3.2 `POST /api/voice/otp/start`

- Corpo: `{ phone: string (dígitos, 10 a 15; o app envia o normalizado), platform?: "ios"|"android"|"web" }`. Strict (campos extras rejeitados).
- Servidor, na ordem: (1) valida formato; (2) limites; (3) elegibilidade; (4) se elegível, invalida desafios ativos anteriores do telefone e cria um novo; (5) responde; (6) envia pelo canal.
- Código: 6 dígitos de `crypto.randomInt(0, 1_000_000)` com zeros à esquerda. Nunca `Math.random`.
- Guarda **só o hash**: `HMAC-SHA256(VOICE_AUTH_SECRET, challengeId + ":" + code)`. HMAC com segredo que **não está no banco**, porque 1.000.000 de códigos possíveis tornam um SHA-256 puro quebrável em segundos se a tabela vazar.
- Validade: **10 minutos** (opção entre 5 e 10; 10 absorve o passo extra de copiar e colar do WhatsApp). Máximo **5 tentativas** por código.
- Resposta única: `202 { "status": "accepted", "resendAfterSeconds": 60, "codeLength": 6 }`.

Limites (todos aplicados antes da elegibilidade, para não vazar):

| Escopo                                                                                                                                        | Limite                             | Onde                                                                                                                        | Resposta                    |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Por telefone, reenvio                                                                                                                         | 1 por 60 s                         | memória (`createRateLimiter`)                                                                                               | 429 com `retryAfterSeconds` |
| Por telefone, hora                                                                                                                            | 5 envios                           | memória                                                                                                                     | 429                         |
| Por IP, hora                                                                                                                                  | 20 `start`                         | memória                                                                                                                     | 429                         |
| Global, hora                                                                                                                                  | 200 `start`                        | memória                                                                                                                     | 429                         |
| **Retaguarda no banco** (sobrevive a deploy): por telefone 10 envios/24 h; global `VOICE_OTP_DAILY_SEND_CAP` envios/24 h (disjuntor de custo) | contagem em `voice_otp_challenges` | **Suprime o envio e responde 202 igual** (um 429 aqui diferenciaria elegível de não elegível, já que só elegível tem linha) |

O alerta do disjuntor (80% do teto) é obrigatório: estourar o teto global derruba o login de todos (negação de serviço por quem consiga disparar envios), então precisa avisar antes.

### 3.3 `POST /api/voice/otp/verify`

- Corpo: `{ phone, code (6 dígitos), platform?, deviceName? }`.
- Passos: limite (memória: 10/h por telefone, 30/h por IP) -> `voice_otp_begin_verify(phone_hash)` (RPC atômica: pega o desafio ativo mais recente e **incrementa `attempts` na mesma instrução**, devolvendo `code_hash`; sem desafio ativo ou `attempts >= 5`, devolve nada) -> compara com `timingSafeEqual` (se não houver desafio, compara contra um hash fictício para gastar o mesmo tempo) -> acertou: `voice_otp_consume` (one-shot: `update ... set consumed_at = now() where id = $1 and consumed_at is null returning`; segunda chamada recebe zero linhas = replay negado) e cria a sessão na mesma transação.
- Sucesso: `200 { sessionToken, expiresAt }`.
- Qualquer falha: `401 { "error": "Código inválido ou expirado." }`, idêntico para errado, expirado, esgotado, inexistente e não elegível.
- Bloqueio progressivo: 3 desafios queimados (5 tentativas esgotadas) do mesmo telefone em 1 h => o telefone fica 15 min sem receber/validar (responde igual: `start` devolve 202 sem enviar, `verify` devolve 401); 6 em 24 h => 1 h. Contado em `voice_otp_challenges` (linhas com `attempts >= max_attempts` e `consumed_at is null`). Alerta quando um telefone é bloqueado (pode ser ataque a um cliente real).

### 3.4 Sessão: token opaco, não JWT

| Critério                                                            | Token opaco guardado com hash (recomendado)                                         | JWT assinado                                                              |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Revogação (logout, troca de número, cliente removido da base, LGPD) | Imediata: apagar/marcar a linha                                                     | Só por expiração ou lista de bloqueio, que é uma tabela de qualquer jeito |
| Custo por requisição                                                | 1 leitura no banco; **cache em memória de 60 s** por `token_hash`                   | Zero, mas sem revogação                                                   |
| Vazamento do banco                                                  | Guarda só `sha256(token)`; token com 256 bits de entropia, então SHA-256 puro basta | Segredo de assinatura comprometido invalida tudo                          |
| Complexidade                                                        | Uma tabela; sem rotação de chave                                                    | Chaves, `kid`, rotação                                                    |

Escolha: **token opaco**, 32 bytes de `crypto.randomBytes`, base64url; no banco só `sha256`. Como o servidor já chama o banco em `/session`, o JWT não economiza nada que importe.

- **Duração (decisão do dono): 90 dias.**
- **Renovação: FIXA, não deslizante (recomendação).** `expires_at = criação + 90 dias` e nunca muda; não há `last_used_at` para estender nem refresh token. Passados os 90 dias, o app volta à tela do telefone e pede novo código. Por que fixa: (1) o token libera conversas íntimas, memória e tipo (ADR 0007), e uma sessão deslizante de quem usa toda semana **nunca expira**, o que alonga indefinidamente a janela de um token roubado ou de um chip clonado (SIM swap, risco aceito); (2) é mais simples e testável (uma data, zero escrita por uso, uma regra); (3) o custo é **uma mensagem de autenticação por pessoa a cada 90 dias**, trivial perto do risco; (4) o atrito cai no momento certo: ao **abrir o app**, nunca no meio de uma ligação, porque a sessão é validada no `/session`. Alternativa descartada: deslizante com teto absoluto (mais código e mais escrita para um ganho de UX pequeno). Mitigação do atrito: o app mostra um aviso discreto nos últimos 7 dias ("Vamos confirmar seu número em breve") e a ligação em andamento nunca é interrompida por expiração.
- **Máximo de sessões ativas por telefone**: 5; a mais antiga é revogada ao criar a sexta (limita o dano de um telefone clonado e de aparelhos esquecidos).
- **Revogação**: `POST /api/voice/logout` (sessão atual); runbook de suporte (script, `service_role`) para revogar por `phone_hash`; **revogação automática** quando `voice_auth_resolve_session` devolver não elegível (contato saiu da base, foi anonimizado ou ficou `churned`); exclusão por LGPD apaga as sessões do telefone.
- **Efeito de revogação mid-call**: a ligação em andamento segue (o telefone fica no `pendingSessions`/`VoiceCaller` desde o `/session`); o próximo `/session` falha. Atraso máximo de revogação = TTL do cache (60 s) + a ligação em curso. Aceito.

### 3.5 Onde guardar no app

| Plataforma                                               | Armazenamento                                                                                 | Motivo e risco                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nativo (iOS/Android, development build e TestFlight)** | `expo-secure-store` com `keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` | Keychain/Keystore; "this device only" não vai para backup nem para outro aparelho. Sem `requireAuthentication` (não pedir Face ID a cada abertura; evita o plugin e funciona no Expo Go). **Armadilha do iOS:** itens do Keychain **sobrevivem à desinstalação**. Mitigação: gravar um marcador no `AsyncStorage` (que some com o app); se o marcador não existir na abertura, apagar o token do Keychain antes de usá-lo |
| **Web / WebView do Expo Go**                             | `localStorage` com o token no cabeçalho `Authorization: Bearer`                               | Ver comparação abaixo. Arquivo `token-storage.web.ts` (mesmo padrão do `use-mentor-call.web.ts`)                                                                                                                                                                                                                                                                                                                          |

**Web: localStorage versus cookie httpOnly.** O site (`guia-the-self-web.onrender.com`) e a API (`guia-voz.onrender.com`) estão em hosts irmãos de `onrender.com`, que é sufixo público: **são "cross-site"**.

| Opção                                                                                                                              | Funciona?                                                                                                                                            | Risco                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cookie httpOnly na API, `SameSite=None; Secure`, `credentials: "include"`                                                          | **Não de forma confiável**: Safari/ITP e o WKWebView bloqueiam cookie de terceiros; ainda exigiria `Access-Control-Allow-Credentials` e origem exata | Quebra silenciosa no iOS, justamente o alvo                                                                                                                           |
| Cookie httpOnly com site e API no **mesmo domínio registrável** (ex.: `app.dominio.com.br` e `api.dominio.com.br`, `SameSite=Lax`) | Sim, é a solução certa de longo prazo                                                                                                                | Exige domínio próprio e mudança de infra (`devops`), CSRF a tratar (cookie => precisa de proteção; o token em cabeçalho não tem esse problema)                        |
| `localStorage` + `Authorization`                                                                                                   | Sim, hoje                                                                                                                                            | XSS lê o token. Mitigações: sem script de terceiros na página, CSP, sessão de validade fixa de 90 dias, e o escopo do token é só os dados de voz **daquele** telefone |

Decisão proposta: **localStorage agora**, porque a web/Expo Go não é a distribuição pública (o checklist já decide que o público usa o app nativo no TestFlight/App Store). Se a versão web virar pública, migrar para cookie com domínio próprio (nova ADR). Registrar como risco aceito (12.7).

### 3.6 Endpoints que passam a exigir sessão

Todos com `Authorization: Bearer <token>`; sem token válido, `401 { error, code: "session_expired" }` e o app limpa o token e volta ao login.

| Endpoint                              | Antes                                                     | Depois                                                                                                                                                                                                           |
| ------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/voice/session`                  | corpo com `phone`, `firstName`, `platform`, consentimento | corpo **sem `phone`** (campo removido do schema; `.strict()` rejeita se vier). O telefone vem de `voice_auth_resolve_session`. `firstName` continua do app (texto de exibição, nunca decide acesso)              |
| `/api/voice/history`                  | corpo com `phone`                                         | sem corpo de telefone; usa o da sessão                                                                                                                                                                           |
| `/api/voice/bind`                     | `sessionKey` + `conversationId`                           | idem **+ Bearer**; confere que o telefone da sessão = `pending.caller.key` (defesa em profundidade: o `sessionKey` já é segredo de uso único, mas a checagem é só uma comparação em memória com o cache de 60 s) |
| `/api/voice/end`                      | `conversationId` + motivo, sem autenticação               | exigir Bearer e conferir que a conversa pertence ao telefone da sessão (hoje qualquer um que saiba um `conversationId` encerra a ligação alheia; fecha junto)                                                    |
| `/api/voice/otp/start`, `/otp/verify` | n/a                                                       | públicos (são a porta de entrada), com os limites acima                                                                                                                                                          |
| `/api/voice/logout`                   | n/a                                                       | novo; revoga a sessão do token; `204`, idempotente                                                                                                                                                               |

`VOICE_PHONE_DATA_ENABLED` deixa de existir (seção 7). Memória, histórico e tipo ficam sempre ligados porque agora só existem para telefone verificado.

### 3.7 Logout e troca de número

- **Sair**: `POST /logout` + apagar o token local + limpar estado do app (nome em memória etc.). O consentimento local **fica** (é escolha da pessoa sobre gravação, não identidade).
- **Trocar de número** = sair e entrar com o outro: prova o novo número com OTP. A memória e o histórico **pertencem ao número**; não migram sozinhos. Migração de memória entre números não entra no app: seria exigir OTP nos dois (o antigo costuma ser justamente o que a pessoa perdeu). Fica como **procedimento de suporte** (script do `data-engineer` que reaponta `voice_calls.caller_phone` após conferência humana) e é registrado em `audit_log`.
- Tela de "não sou eu" no início (mostra o nome) leva ao mesmo fluxo.

---

## 4. Banco (para o `data-engineer`)

Migration nova, idempotente, no estilo das existentes (`begin;`... `commit;`, `revoke all`, grants por coluna a `service_role`, RLS ligada, sem policy para `anon`/`authenticated`). Nome sugerido: `2026122x000100_voice_otp_auth.sql`.

### 4.1 `voice_otp_challenges`

| Coluna                | Tipo                                 | Regra                                                                                                                                                |
| --------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                  | uuid pk default `gen_random_uuid()`  |                                                                                                                                                      |
| `phone_hash`          | text not null                        | `^[0-9a-f]{64}$`; HMAC do telefone (a mesma `phoneHashOf`/`VOICE_PHONE_HASH_KEY` do `voice_call_attempts`); **o número em claro não é gravado aqui** |
| `code_hash`           | text not null                        | `^[0-9a-f]{64}$`; HMAC com `VOICE_AUTH_SECRET`                                                                                                       |
| `channel`             | text not null                        | `check in ('whatsapp','sms','console')`                                                                                                              |
| `send_status`         | text not null default `'pending'`    | `check in ('pending','sent','failed','suppressed')`                                                                                                  |
| `provider_message_id` | text                                 | wamid; não é PII                                                                                                                                     |
| `attempts`            | smallint not null default 0          | `check (attempts between 0 and max_attempts)`                                                                                                        |
| `max_attempts`        | smallint not null default 5          |                                                                                                                                                      |
| `expires_at`          | timestamptz not null                 | criação + 10 min                                                                                                                                     |
| `consumed_at`         | timestamptz                          | one-shot                                                                                                                                             |
| `invalidated_at`      | timestamptz                          | quando um novo `start` substitui                                                                                                                     |
| `created_at`          | timestamptz not null default `now()` |                                                                                                                                                      |

Índices: `(phone_hash, created_at desc)`; parcial `(phone_hash) where consumed_at is null and invalidated_at is null` (desafio ativo); `(created_at)` para retenção e para a contagem do disjuntor global.

### 4.2 `voice_auth_sessions`

| Coluna         | Tipo                     | Regra                                                                                                             |
| -------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `id`           | uuid pk                  |                                                                                                                   |
| `token_hash`   | text not null **unique** | `sha256` em hex (64) do token                                                                                     |
| `phone`        | text not null            | `^[0-9]{10,15}$`; **é a chave de memória** (mesma de `voice_calls.caller_phone`); anonimizado/apagado na retenção |
| `phone_hash`   | text not null            | para revogar por telefone e contar sessões                                                                        |
| `challenge_id` | uuid                     | referência ao desafio que a originou (`on delete set null`)                                                       |
| `platform`     | text                     | `check in ('ios','android','web')` ou nulo                                                                        |
| `device_name`  | text                     | `char_length <= 60`, opcional                                                                                     |
| `created_at`   | timestamptz not null     |                                                                                                                   |
| `expires_at`   | timestamptz not null     | criação + 90 dias, **fixa** (nunca estendida)                                                                     |
| `revoked_at`   | timestamptz              |                                                                                                                   |

Índices: unique em `token_hash`; `(phone_hash) where revoked_at is null`; `(expires_at)` para retenção.

### 4.3 Funções (todas `security definer`, `set search_path = ''`, `execute` só para `service_role`)

| Função                                                                                         | Faz                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `voice_phone_eligible(p_phone text) returns boolean`                                           | Regra da seção 1 sobre `crm_contacts` via `phone_match_key` (índice existente). Só booleano                                                                                                            |
| `voice_otp_create_challenge(p_phone_hash, p_code_hash, p_channel, p_ttl_seconds)`              | Invalida os ativos do telefone, aplica a retaguarda (10/24 h por telefone, teto global diário e bloqueio progressivo); devolve `id` e se **suprimiu** o envio. Toda a lógica de contagem aqui, atômica |
| `voice_otp_begin_verify(p_phone_hash)`                                                         | Seleciona o desafio ativo mais recente `for update`, incrementa `attempts` se `< max_attempts` e `expires_at > now()`, devolve `id` e `code_hash`; senão vazio                                         |
| `voice_otp_consume_and_open_session(p_challenge_id, p_phone, p_phone_hash, p_token_hash, ...)` | Marca `consumed_at` (só se nulo), cria a sessão, aplica o máximo de 5 sessões ativas por telefone. Uma transação                                                                                       |
| `voice_auth_resolve_session(p_token_hash)`                                                     | Devolve `phone`, `session id` e `eligible` (chama `voice_phone_eligible`); valida `revoked_at` e `expires_at` (somente leitura: não estende nada); se não elegível, revoga e devolve vazio             |
| `voice_auth_revoke_session(p_token_hash)`                                                      | Logout                                                                                                                                                                                                 |

### 4.4 Segurança e retenção

- RLS ligada nas duas tabelas, **nenhuma policy** (ninguém lê pelo PostgREST); `revoke all` de `anon`, `authenticated`; `service_role` com grants só para o necessário. Teste em `supabase/tests/voice_otp_auth_rls.test.sql`: `anon`/`authenticated` não leem nem escrevem; `service_role` sem acesso direto a colunas que não deve alterar.
- Retenção: estender `voice_purge_expired` (já existe): apagar desafios com mais de **24 h**; apagar sessões expiradas ou revogadas há mais de **30 dias**. Sessões ativas guardam `phone` enquanto válidas (necessário para a memória); a exclusão por LGPD apaga por `phone_hash`.
- **Ligação com `crm_contacts`**: só por `phone_match_key`, dentro de `voice_phone_eligible`. **Sem FK** (o telefone pode casar com 0, 1 ou vários contatos; é o mesmo critério já adotado em `voice_calls`, ver `voice-analytics.md`).
- Contatos duplicados com o mesmo `phone_match_key` não são problema para a elegibilidade (basta um).
- A canonicalização do telefone da sessão = o número que **recebeu** o OTP (normalizado como o app já normaliza). Quem digitava o número antigo de 8 dígitos tinha uma chave de memória diferente da de 9 dígitos; isso já era assim. Registrar como limite conhecido, sem migração.

---

## 5. Segurança

### 5.1 Ameaças e respostas

| Ameaça                                            | Controle                                                                                                                                                                                                                                                                                |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Força bruta do código (1.000.000 de combinações)  | 5 tentativas por desafio, contadas no banco com incremento atômico; novo `start` invalida o anterior (não acumula chances); bloqueio progressivo por telefone; limite por IP. Probabilidade de adivinhar em 5 tentativas: 5/1.000.000 por desafio                                       |
| Corrida: 50 `verify` em paralelo                  | `begin_verify` incrementa na mesma instrução com `for update`; o excedente recebe vazio. Teste de concorrência obrigatório                                                                                                                                                              |
| Replay do código                                  | `consumed_at` one-shot (`where consumed_at is null`); código usado não vale de novo                                                                                                                                                                                                     |
| Comparação                                        | `crypto.timingSafeEqual` entre HMACs de mesmo tamanho; caminho com hash fictício quando não há desafio                                                                                                                                                                                  |
| Enumeração                                        | Seção 1.3: respostas, status e tempo uniformes; envio assíncrono; escrita fictícia no caminho não elegível; limites antes da consulta                                                                                                                                                   |
| Vazamento do banco                                | Só HMAC de código (com segredo fora do banco), `sha256` de token, `phone_hash`. O telefone em claro só em `voice_auth_sessions` (necessário) e nas tabelas de voz já existentes                                                                                                         |
| Roubo de token                                    | Keychain no nativo, sessão revogável, máximo de 5 sessões, validade fixa de 90 dias; token só em cabeçalho (nunca em URL, nunca em log)                                                                                                                                                 |
| Spam de OTP a terceiros (assédio)                 | Só números elegíveis recebem; reenvio 1/60 s, 5/h por telefone, 10/dia (retaguarda no banco)                                                                                                                                                                                            |
| **Pumping / toll fraud**                          | A barreira é a **elegibilidade antes do envio** ("fez o teste"); SMS/WhatsApp para número arbitrário não existe. Soma-se o disjuntor global diário e o alerta. Com a opção A (aberta pela lista de espera) essa proteção desaparece: é o principal motivo para recomendar B             |
| SIM swap / número reciclado                       | **Risco residual aceito e documentado**: quem controla o chip do número controla o WhatsApp ou o SMS e entra. É inerente a OTP por telefone. Mitiga o dano: a sessão libera só dados daquele telefone, TTLs, revogação por suporte, e a memória só é lida com consentimento `ai_memory` |
| Falha da Meta (token, limite, template reprovado) | Alerta `send_failed` e `needs_reconnect`; runbook; reserva SMS (12.2)                                                                                                                                                                                                                   |
| Conta de teste virar porta dos fundos             | Canal `console` **proibido em produção** (ver 8.3); conta de revisão da Apple limitada a um número fixo (8.4)                                                                                                                                                                           |

### 5.2 Logs

Nunca registrar telefone, código, token nem corpo de requisição de OTP. Registrar: `challengeId`, `phone_hash` truncado (8 primeiros caracteres), `outcome`, `channel`, `ms`, `sendStatus`, código de erro da Meta (`GraphApiError.code`, `fbtraceId`). Teste obrigatório: espionar `console.*` durante os cenários e afirmar que nenhuma linha contém o telefone nem o código de teste. Conferir que `GraphApiError` e o log do `graph-client` não ecoam o corpo enviado (`to`, parâmetros do template) **(a verificar no código)**.

### 5.3 LGPD

- **Finalidade e base legal**: autenticação e segurança da conta (execução do contrato/legítimo interesse); **separada** do consentimento `ai_memory` e do aceite de gravação (não empacotar).
- **Minimização**: desafios guardam só hashes e somem em 24 h; sessões expiram e são apagadas; sem telefone em log.
- **Operadores**: a Meta (WhatsApp) passa a processar o telefone para enviar o código: já é operador do agente; citar no aviso de privacidade. Um fornecedor de SMS seria operador novo (possível transferência internacional) e **exige ADR e atualização do aviso antes de ligar**.
- **Direitos do titular**: sair = revogar; exclusão = apagar sessões e anonimizar `voice_calls` (já existe `anonymized_at`); exportação inalterada.
- Validação jurídica da base legal e do texto de opt-in: **Necessita validação** (padrão do ADR 0007).

### 5.4 Custo

Fórmula (preencher quando as tarifas vigentes forem confirmadas): `custo/mês = logins ativos × (1 + taxa de reenvio) × tarifa por mensagem`. Controles: elegibilidade antes do envio, cooldown de 60 s, teto por telefone, `VOICE_OTP_DAILY_SEND_CAP` (sugestão: 3x a média diária esperada), sessão de 30/90 dias para reduzir a frequência de OTP. Tarifas da Meta e do fornecedor de SMS: **(a verificar, não estimadas aqui)**.

### 5.5 Visibilidade do código no app Business

Com o número em coexistência, a mensagem enviada pela API pode aparecer no app WhatsApp Business do dono. Se aparecer, quem opera o app vê códigos de clientes (o código vale só 10 min e uma vez, mas é exposição). Conferir no primeiro teste real **(a verificar)**. Se aparecer e incomodar: número dedicado só para OTP (decisão 12.8) ou aceitar. Conferir também se a mensagem de saída gera eco no webhook (`handleEcho` pausa o agente por 12 h quando o eco vem do app) para o OTP **não** pausar o agente da conversa nem gravar o código na caixa de entrada do admin (`whatsapp_messages`) **(a verificar em `handle-webhook.server.ts`)**. Se gravar, não gravar corpo de mensagem de autenticação.

### 5.6 Monitoramento e alertas (obrigatório antes do lançamento)

| Sinal                                        | Origem                             | Alerta                                        |
| -------------------------------------------- | ---------------------------------- | --------------------------------------------- |
| `send_failed` / enviados                     | `voice_otp_challenges.send_status` | > 5% em 1 h                                   |
| Conexão WhatsApp `needs_reconnect`           | `whatsapp_connections.status`      | qualquer ocorrência (derruba todos os logins) |
| Taxa de verificação (verificados / enviados) | desafios                           | < 60% em 24 h                                 |
| Telefone bloqueado por força bruta           | bloqueio progressivo               | cada ocorrência                               |
| Disjuntor global em 80%                      | contagem diária                    | aviso; 100% = página                          |
| Sessões `401` por hora                       | log                                | pico anormal                                  |

---

## 6. App e UX

### 6.1 Telas e fluxo

```
[1 Entrar: nome + telefone]  ->  [2 Código]  ->  [3 Consentimento (1ª vez)]  ->  [4 Olá, <nome>: Começar]  ->  ligação
        ^                              |                                                  |
        |_____ "Corrigir número" ______|          (token válido na abertura: pula 1-3, vai para 4)
```

| Tela            | Conteúdo                                                                                                                                                                                                                                                                                       | Observações                                                                                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Entrar        | Campos nome e telefone (já existem); texto de opt-in "Vamos enviar um código de verificação por WhatsApp para este número."; botão "Receber código"                                                                                                                                            | Telefone continua normalizado por `normalizeBrazilianPhone`                                                                                                                                        |
| 2 Código        | "Digite o código" + "Enviamos um código de 6 dígitos para (48) 99999-8888. Se esse número estiver cadastrado, ele chega por WhatsApp em instantes."; um único `TextInput`; "Reenviar código em 0:45"; "Corrigir número"; após 45 s: "Não recebeu? Fale com a gente" e "Ainda não fez o teste?" | Um campo só (não 6 caixas): leitor de tela e colagem funcionam melhor; as caixas, se desejadas, são só desenho sobre o valor                                                                       |
| 3 Consentimento | Já existe (`ConsentScreen`)                                                                                                                                                                                                                                                                    | Só aparece quando `consent.status === "needed"`. Não mudar a ordem relativa que o app já tem; entra **depois** da verificação, para não pedir aceite de quem não passou                            |
| 4 Começar       | "Olá, <nome>." + botão "Começar a conversa"; "Não sou eu / Sair"                                                                                                                                                                                                                               | **O toque é obrigatório**: no navegador/WebView o microfone só é liberado com um gesto, e o `verify` automático ao completar 6 dígitos não é gesto. Substitui o "Entrar" que hoje inicia a ligação |

Campo do código: `keyboardType="number-pad"`, `maxLength={6}`, `textContentType="oneTimeCode"`, `autoComplete="one-time-code"`, `autoFocus`, `inputMode="numeric"` na web. Ao colar, filtrar não-dígitos e aparar. Verificar sozinho ao chegar em 6 dígitos **e** manter o botão "Confirmar" (quem usa leitor de tela ou colou com espaços não depende do automático).

### 6.2 Reenvio, erro e acessibilidade (WCAG 2.2 AA)

- Contagem regressiva a partir de `resendAfterSeconds`; botão desabilitado com `accessibilityState={{ disabled: true }}` e texto que inclui o tempo. **Não anunciar cada segundo** ao leitor de tela: anunciar ao iniciar ("Você poderá reenviar em 1 minuto") e ao liberar ("Reenviar código disponível").
- Erro: texto visível, não só cor, com `accessibilityRole="alert"` e `accessibilityLiveRegion="polite"`; ligado ao campo (`accessibilityHint` ou `aria-describedby` na web); campo marcado inválido (`aria-invalid` na web). Mensagens em pt-BR sem jargão: "Esse código não confere ou expirou. Peça um novo." / "Muitas tentativas. Tente de novo em N minutos." / "Sem conexão. Verifique a internet."
- Alvos de toque >= 44x44 pt; contraste >= 4,5:1 (conferir os tons dourados atuais sobre o fundo escuro); respeitar `prefers-reduced-motion`; texto escalável (Dynamic Type).
- Foco: ao abrir a tela 2, foco no campo do código; após erro, foco volta ao campo com o texto selecionado; ao voltar de "Corrigir número", foco no telefone.
- Estados: enviando (indicador com `accessibilityLabel`), sem rede (usar o `NetInfo` que o app já tem), 429 com `retryAfterSeconds`, 503 do servidor (mensagem própria já prevista no checklist).
- Botão de logout na tela 4 e dentro da chamada encerrada ("Sair deste número").

### 6.3 Expo Go (WebView) versus nativo

| Ponto          | Expo Go / WebView (`ExpoGoShell`)                                                                                                                  | Nativo (development build / TestFlight)                                               |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Onde roda a UI | No **site** (build web do mesmo `App.tsx` via `react-native-web`) dentro do `WebView`                                                              | Telas RN nativas                                                                      |
| Token          | `localStorage` da página (`token-storage.web.ts`)                                                                                                  | `expo-secure-store` (`token-storage.ts`)                                              |
| Autofill       | `autocomplete="one-time-code"` do HTML (SMS)                                                                                                       | `textContentType`/`autoComplete` do RN                                                |
| CORS           | `Authorization` precisa entrar em `Access-Control-Allow-Headers` do servidor e a origem do site em `VOICE_ALLOWED_ORIGINS` (já existe o mecanismo) | Sem CORS                                                                              |
| Persistência   | O armazenamento do WebView pode ser limpo pelo Expo Go (**a verificar**): pior caso, pedir OTP de novo                                             | Keychain (sobrevive a atualização; apagar no primeiro uso após reinstalação, ver 3.5) |
| Quem usa       | Só a equipe (checklist: Expo Go não é distribuição pública)                                                                                        | Público                                                                               |

`ExpoGoShell` **não muda**: é um navegador. A autenticação da web vive dentro da página.

---

## 7. Migração e remoção da flag

### 7.1 Dados já gravados

- `voice_calls`, `voice_call_transcripts`, `voice_call_turns` usam `caller_phone` com DDI e só dígitos. A sessão verificada produz o mesmo formato, então **nenhuma migração de dados**: quem entrar com o mesmo número recupera sua memória e histórico.
- **Risco**: dados gravados enquanto não havia verificação podem ter sido criados por quem digitou o número de outra pessoa. Se esse número já estiver na base e o dono real entrar com OTP, ele passa a ver conversas que **não foram dele**. Ações antes do corte: (a) o dono decide se aceita (público ainda é de equipe e grupo pequeno); (b) alternativa limpa: apagar as ligações dos telefones que **não** estão na base elegível e de qualquer número não conhecido pela equipe (script do `data-engineer`, só com o dono do banco). Decisão 12.9; recomendação: se o volume gravado vier só de testes e da equipe, aceitar sem limpeza; se já houve gente de fora, limpar.
- Tentativas (`voice_call_attempts`) não mudam.

### 7.2 Remover `VOICE_PHONE_DATA_ENABLED` (sem compatibilidade retroativa)

No mesmo PR do corte (fase 5): apagar `isPhoneDataEnabled` e seu teste em `domain/voice-config.ts`, a constante e todos os ramos `PHONE_DATA_ENABLED` em `voice-server.ts`, o aviso de inicialização ("acesso por telefone DESLIGADO"), a entrada em `render.yaml`, a linha em `.env.example`, as seções de risco aceito em `voice-deploy-render.md` e `voice-launch-checklist.md` (fechar o P0 "Identidade sem verificação"), e a variável no painel do Render. O botão de emergência passa a ser `VOICE_CALLS_PAUSED` (já existe) ou revogar sessões em massa (runbook). O comentário `shortcut: sem login ainda` em `voice-server.ts` desaparece.

### 7.3 Builds antigos

O corte é quebrante de propósito: o servidor passa a exigir Bearer, então o build atual do TestFlight (sem login) recebe 401 e não liga até atualizar. Aceito pela regra "sem backward compat" porque o público ainda é restrito; avisar o grupo antes do deploy. O app novo, ao receber `session_expired`, volta ao login.

---

## 8. Fases, arquivos, testes e critério de pronto

### 8.1 Fases

Princípio: menor versão ponta a ponta primeiro, sem trocar o que funciona por algo inacabado. **Merge na `main` dispara deploy automático no Render (`autoDeployTrigger: commit`)**: por isso as fases 1 a 3 só **adicionam** (rotas e tabelas novas, sem tocar `/session`) e a fase 5 é o único corte quebrante.

| Fase                  | Entrega                                                                                                                                                                                                                      | Bloqueada por                            | Quem                                                                   | Pode fazer já?                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------- |
| **0 (pré-requisito)** | **Fase 0 do dono** (`assessment-persistence-plan.md` e `mapas-whatsapp-plan.md`): teste salvo, telefone verificado no site, acolhida e Mapa de Partida. Sem ela a base de elegíveis é zero                                   | Dono, jurídico (textos de consentimento) | `data-engineer`, `dev-fullstack`                                       | **Sim: é o primeiro passo**                                         |
| 0.5                   | Decisões do dono (seção 12); **submeter o template de autenticação na Meta já** (análise de até 24 h); ADR 0011; contagem da base (1.3); pagamento e limite na WABA                                                          | Dono                                     | dono, `architect` (ADR)                                                | Sim, em paralelo à Fase 0 (a aprovação da Meta é o caminho crítico) |
| 1                     | Migration: tabelas, funções, retenção, testes SQL                                                                                                                                                                            | Decisão da regra de elegibilidade (12.1) | `data-engineer`                                                        | Sim, depois de 12.1                                                 |
| 2                     | Servidor: domínio puro (código, hash, política, bloqueio), porta `OtpChannel`, canal `console` (dev/staging), repositório, rotas `/otp/start`, `/otp/verify`, `/logout`, `sendTemplate` no cliente Graph, adaptador WhatsApp | Fase 1                                   | `dev-fullstack`                                                        | Sim: com o canal `console`, tudo é testável sem a Meta              |
| 3                     | App: `token-storage` (nativo e web), tela de código, estados de login, `postJson` com Bearer, tela "Começar", logout, textos de erro                                                                                         | Contrato da fase 2                       | `ux-designer` (direção das telas) -> `dev-fullstack`/`frontend-junior` | Sim, contra o staging com `console`                                 |
| 4                     | Staging completo: ligar o canal WhatsApp com o template aprovado, testes de abuso e de enumeração, conta de revisão da Apple, alertas, runbook                                                                               | **Aprovação do template**                | `qa-engineer`, `devops`                                                | Parcial: tudo menos o envio real                                    |
| 5                     | **Corte**: `/session`, `/history`, `/bind`, `/end` exigem sessão; remover `phone` do corpo; remover `VOICE_PHONE_DATA_ENABLED`; atualizar docs; build novo no TestFlight                                                     | Fases 2-4 aprovadas                      | `dev-fullstack`, `devops` (único que commita/PR)                       | Não antes da fase 4                                                 |

Staging: o `voice-launch-checklist.md` (B0) já pede `guia-voz-staging` com **engine do ElevenLabs próprio**; o OTP de staging **reusa** esse ambiente, com `VOICE_OTP_CHANNEL=console`.

### 8.2 Arquivos (sem criar nada agora)

**Servidor** (`src/features/voice/`):

| Arquivo                                   | Conteúdo                                                                                                                                            |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `domain/otp.ts` (+`.test.ts`)             | geração do código, HMAC, comparação em tempo constante, política (validade, tentativas, bloqueio), tipos. Puro, sem I/O                             |
| `domain/auth-session.ts` (+test)          | geração/hash de token, regra de expiração fixa de 90 dias, extração do `Bearer`                                                                     |
| `domain/otp-channel.ts`                   | **porta** `OtpChannel { send(input: { phone; code; ttlMinutes }): Promise<void> }`                                                                  |
| `otp-channel.console.server.ts` (+test)   | adaptador de dev: registra o código; recusa construir em produção                                                                                   |
| `otp-channel.whatsapp.server.ts` (+test)  | adaptador: lê a conexão, decifra o token, chama `sendTemplate`                                                                                      |
| `voice-auth.repository.server.ts` (+test) | chamadas às RPCs; erros tipados                                                                                                                     |
| `voice-auth-http.server.ts` (+test)       | handlers de `/otp/start`, `/otp/verify`, `/logout` e o middleware `requireVoiceSession(req)` (com cache de 60 s); evita crescer o `voice-server.ts` |
| `voice-server.ts`                         | só registra as rotas e troca a origem do telefone                                                                                                   |
| `domain/voice-config.ts`                  | adicionar `resolveOtpChannel(env)`, `resolveAuthSecret(env)`; remover `isPhoneDataEnabled` na fase 5                                                |

**Fora de `voice/`**:

| Arquivo                                                                                                | Conteúdo                                                                                                             |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `src/features/agent/whatsapp/graph-client.server.ts`                                                   | `sendTemplate` (autenticação, com os dois `components`)                                                              |
| `supabase/migrations/2026122x000100_voice_otp_auth.sql` + `supabase/tests/voice_otp_auth_rls.test.sql` | seção 4                                                                                                              |
| `docs/adr/0011-verificacao-de-telefone-otp-no-guia-de-voz.md`                                          | decisões 12.1 a 12.8; `voice` -> `agent/whatsapp` mão única (precedente do ADR 0009); SMS como reserva; sessão opaca |
| `.env.example`, `render.yaml`, `voice-deploy-render.md`, `voice-launch-checklist.md`                   | novas variáveis e remoção da flag                                                                                    |

Variáveis novas (Render): `VOICE_OTP_CHANNEL` (`whatsapp` em produção; `console` só em dev/staging; ausente = `/otp/start` responde 503), `VOICE_AUTH_SECRET` (>= 32 caracteres, segredo, **diferente** de `VOICE_PHONE_HASH_KEY` e entre ambientes), `WHATSAPP_TOKEN_ENCRYPTION_KEY` (já existe para o site; precisa também no Render para decifrar o token), `META_GRAPH_VERSION`, `WHATSAPP_OTP_TEMPLATE`, `WHATSAPP_OTP_LANGUAGE`, `VOICE_OTP_DAILY_SEND_CAP`. Trazer a chave de cifra para o Render amplia a superfície de segredos: o `devops` confirma o escopo (alternativa: um token de sistema da Meta separado só para OTP, 12.8).

**App** (`The-Self-MAP-APP`):

| Arquivo                                                                                      | Conteúdo                                                                                           |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `src/auth/token-storage.ts` / `token-storage.web.ts`                                         | `SecureStore` (com o marcador anti-reinstalação) / `localStorage`; mesma interface `get/set/clear` |
| `src/auth/use-auth.ts`                                                                       | estados `loading                                                                                   | signedOut | codeSent | signedIn`, `requestCode`, `verify`, `signOut`; trata `session_expired` |
| `src/auth/otp-screen.tsx`                                                                    | tela do código (6.1, 6.2)                                                                          |
| `src/auth/otp-api.ts`                                                                        | `start`, `verify`, `logout` sobre `postJson`                                                       |
| `src/mentor-call/voice-api.ts`                                                               | `postJson` aceita `token` e envia `Authorization`                                                  |
| `src/mentor-call/create-mentor-call.ts`, `use-history-availability.ts`, `history-screen.tsx` | param `phone` sai; usam a sessão                                                                   |
| `App.tsx`                                                                                    | `LoginScreen` -> fluxo de 4 telas; `Root` consulta `use-auth`                                      |
| `package.json`                                                                               | `npx expo install expo-secure-store` (e `expo-clipboard` só se o P2 entrar)                        |

### 8.3 Canal de teste em dev (enquanto a Meta não aprova)

`ConsoleOtpChannel`: só **registra** o código no log do servidor (stdout), para o desenvolvedor copiar. Garantias:

- Só é construído se `NODE_ENV !== "production"`; **o servidor recusa subir** com `VOICE_OTP_CHANNEL=console` em produção (falha no boot, teste cobre).
- Staging usa `console` com `NODE_ENV=production` do Render? Não: o staging também roda `NODE_ENV=production`. Por isso a guarda é por **ambiente explícito**: `VOICE_ENV=staging|production` (nova) e `console` só vale com `VOICE_ENV=staging` ou `NODE_ENV=development`/`test`. Em `VOICE_ENV=production` o boot falha. (Evita que um deploy mal configurado vire porta dos fundos: qualquer pessoa que leia o log recebe códigos.)
- É a única exceção à regra "código não vai para log", restrita a `console`.

### 8.4 Conta de revisão da Apple

A App Store pede acesso de demonstração para o revisor (guideline 2.1). Revisor não recebe WhatsApp. Proposta: **um único número de revisão** (`VOICE_OTP_REVIEW_PHONE`) com código fixo (`VOICE_OTP_REVIEW_CODE`), ambos **secrets** no painel do Render, ligados só se definidos; só vale para aquele número; a sessão desse número vê só dados de demonstração (o número não deve existir na base real, então não há memória nem tipo para vazar); desligar após a aprovação. Esse atalho deve ter teste que prova que nenhum outro número aceita o código fixo. Decisão 12.5.

### 8.5 Testes

| Camada                     | Cenários                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit (domínio)             | código sempre 6 dígitos com zeros à esquerda; distribuição sem viés (mock de `randomInt`); hash e comparação; expira no limite exato (t-1 ms vale, t não); tentativa 5 vale, 6 não; bloqueio progressivo 3/15 min e 6/1 h; sessão: expira exatamente aos 90 dias (t-1 ms vale, t não) e nunca é estendida pelo uso; `Bearer` malformado                                                                                                                                                                                                                  |
| SQL (`supabase/tests`)     | RLS: `anon`/`authenticated` sem acesso; `begin_verify` incrementa e para em 5; `consume` duas vezes (replay) = uma só passa; `create_challenge` invalida o anterior; retaguarda 10/dia e teto global suprimem sem erro; `resolve_session` revoga não elegível; máximo de 5 sessões; purge apaga o devido; **concorrência**: 20 `begin_verify` simultâneos geram no máximo 5 incrementos                                                                                                                                                                  |
| Integração HTTP (servidor) | **equivalência de enumeração**: elegível e não elegível dão o mesmo status, corpo e forma, e tempo dentro de uma tolerância; 429 igual para os dois; `verify` erra igual para errado/expirado/inexistente/não elegível; `/session` sem Bearer = 401; com Bearer válido o `phone` do corpo é **ignorado/rejeitado**; `/bind` com telefone diferente do da sessão = recusado; `/end` de conversa alheia = recusado; falha de envio não muda a resposta; logs sem telefone nem código; `console` em produção = boot falha; revisão: só o número configurado |
| App (`jest-expo`)          | `token-storage`: grava, lê, limpa; marcador anti-reinstalação; `401 session_expired` limpa e volta ao login; contagem regressiva com timers falsos; colar com espaços; a11y: rótulos, `alert`, ordem de foco; 429 mostra tempo; sem rede                                                                                                                                                                                                                                                                                                                 |
| E2E manual (aparelho real) | iOS nativo no TestFlight: ligar do zero, matar o app e reabrir (token persiste), reinstalar (pede OTP), trocar de número, logout, código errado 5x, reenvio, template WhatsApp real (cópia e colagem), ligação logo depois                                                                                                                                                                                                                                                                                                                               |
| Abuso (`qa-engineer`)      | varredura de 200 números (resposta idêntica); 100 `start` para o mesmo número; 1000 códigos em paralelo; token alterado em um caractere; token de outra pessoa em `/history` devolve só a dela                                                                                                                                                                                                                                                                                                                                                           |

### 8.6 Critério de pronto

Tudo abaixo, com evidência:

1. Template aprovado e enviado a um telefone real; o código chega, é copiável e valida.
2. Os testes da seção 8.5 passam (`pnpm` do repo para o servidor; `npx tsc --noEmit`, `npx expo lint` e `jest` no app).
3. Teste de enumeração prova respostas indistinguíveis; teste de logs prova ausência de telefone e código.
4. Nenhuma rota de dados de voz aceita telefone vindo do corpo; `/history` de um token nunca devolve dados de outro telefone.
5. `VOICE_PHONE_DATA_ENABLED` não existe mais no repo, no `render.yaml`, no `.env.example`, nas docs nem no painel.
6. Alertas da 5.6 configurados e testados (forçar um `send_failed`).
7. 20 logins reais em iOS (mesmos critérios de 20 ligações do `voice-launch-checklist.md`) sem falha, incluindo cópia e cola do WhatsApp.
8. Conta de revisão da Apple testada e documentada.
9. `code-reviewer` sem achados críticos; `devkit-security-review` rodado.
10. ADR 0011 aceito; docs de deploy e checklist atualizados (P0 "Identidade sem verificação" fechado).

---

## 9. Trade-offs (resumo)

| Escolha                                         | Ganha                                                                                                    | Perde                                                                                    |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Resposta uniforme (sem "número não cadastrado") | Sem enumeração da base                                                                                   | Quem não está na base espera 45 s antes de ver a saída; suporte recebe mais "não chegou" |
| WhatsApp principal                              | Reuso, custo menor, marca                                                                                | Sem autofill no iOS; login acoplado ao token da Meta; sem fixo                           |
| Elegibilidade "fez o teste"                     | Barra pumping e curiosos da lista de espera (exige o esforço de 162 afirmações); alimenta o tipo do Guia | Vazia até a Fase 0; depende de o site gravar; quem já fez o teste antes precisa refazer  |
| Token opaco + cache de 60 s                     | Revogação real, simples                                                                                  | Uma leitura no banco por `/session`; até 60 s de atraso na revogação                     |
| `localStorage` na web                           | Funciona hoje, simples                                                                                   | XSS lê o token; aceito pelo escopo (equipe)                                              |
| Limites em memória + retaguarda no banco        | Aproveita o que existe; custo e força bruta sobrevivem a deploy                                          | Duas camadas para entender                                                               |
| Corte quebrante na fase 5                       | Sem camada de compatibilidade (regra do projeto)                                                         | Build antigo do TestFlight para de ligar até atualizar                                   |
| SMS não implementado já                         | Menos código e um operador a menos na LGPD                                                               | Sem plano B imediato se a Meta falhar                                                    |

## 10. Riscos

| #   | Risco                                                                | Mitigação                                                |
| --- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| R1  | Token da Meta expira ou conexão cai: ninguém loga                    | Alertas 5.6, runbook de reconexão, reserva SMS (12.2)    |
| R2  | Limite diário de conversas iniciadas pela empresa trava o lançamento | Verificar na WABA (2.3, item 3); verificação do negócio  |
| R3  | Template reprovado ou demorado                                       | Submeter na fase 0; texto padrão da Meta quase não varia |
| R4  | Base elegível vazia ou diferente do que o dono imagina               | Contagem 1.2 antes de implementar                        |
| R5  | Código visível no app Business do dono                               | Conferir (5.5); número dedicado se incomodar             |
| R6  | Corte mal coordenado derruba o TestFlight atual                      | Fase 5 só com app novo pronto; aviso ao grupo            |
| R7  | `verify` automático sem gesto impede o microfone no web              | Tela 4 com toque para começar                            |

## 11. O que NÃO entra (YAGNI)

JWT, refresh token separado, biometria, login por e-mail/senha, vários perfis por aparelho, migração automática de memória entre números, "sair de todos os aparelhos" na interface, SMS no lançamento, tela de admin para a lista de acesso (D) antes de precisar.

---

## 12. Decisões que dependem do dono

| #     | Decisão                                                                                                                                                      | Recomendação                                                                                                                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 12.1  | **Quem é "a base"**                                                                                                                                          | **Decidido pelo dono: quem fez o teste** (avaliação do Eneagrama concluída). Depende da Fase 0                                              |
| 12.2  | **Canal**                                                                                                                                                    | **Decidido pelo dono: WhatsApp.** SMS fica como reserva opcional, sem implementar agora                                                     |
| 12.3  | O que dizer a quem não está na base                                                                                                                          | **Resposta uniforme** com saída ("fazer o teste" e suporte) depois de 45 s, sem revelar se o número existe                                  |
| 12.4  | Template na Meta: nome, texto de segurança, validade 10 min, botão Copiar código                                                                             | **Aprovar o padrão da Meta**; submeter já (análise de até 24 h). Confirmar forma de pagamento e o teto diário da WABA                       |
| 12.5  | **Conta de revisão da Apple** (número e código fixos, só para o revisor)                                                                                     | **Sim**, um número de demonstração fora da base real, desligado após a aprovação                                                            |
| 12.6  | Sessão de **90 dias** (decidido): renovação **fixa** ou deslizante; tentativas                                                                               | **Renovação FIXA** (seção 3.4); 5 sessões por telefone, 5 tentativas por código, 60 s entre reenvios, teto diário global definido pelo dono |
| 12.7  | Aceitar `localStorage` na web/Expo Go enquanto ela não for pública                                                                                           | **Sim**, registrar como risco aceito; cookie same-site só se a web virar pública                                                            |
| 12.8  | Número do OTP: o mesmo do agente (coexistência) ou um número dedicado; e usar a chave de cifra atual no Render ou um token Meta separado para OTP            | **Mesmo número e mesma conexão agora**; separar se o código aparecer no app Business ou se o dono não quiser a chave de cifra no Render     |
| 12.9  | **Dados já gravados sem verificação** (7.1): manter ou limpar os de números fora da base                                                                     | **Manter se foram só equipe e testes; limpar se já houve gente de fora**                                                                    |
| 12.10 | Aceitar o **risco residual de SIM swap** (inerente ao OTP por telefone) e a regra de que memória e histórico pertencem ao número (troca de número = suporte) | **Aceitar** e registrar na ADR 0011                                                                                                         |
| 12.11 | Janela do corte (fase 5): data, aviso ao grupo e quem aprova a conta de revisão                                                                              | **Fora do horário de uso**, com o app novo no TestFlight antes; deploy conforme `voice-deploy-render.md`                                    |
