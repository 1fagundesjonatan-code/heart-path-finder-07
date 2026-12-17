# ADR 0022: Entrada no app depois do teste (cadastro no site) sem prova de posse do WhatsApp, com número só verificado pelo próprio WhatsApp

- Status: proposto (depende dos spikes de deferred deep link e de armazenamento de PWA no iOS; revisão de segurança e validação jurídica)
- Data: 2026-12-17
- Substitui parcialmente: ADR 0018 (a entrada pelo link do WhatsApp continua para reentrada e para quem chega pelo WhatsApp)

## Contexto
A jornada decidida em 17/12: o teste roda só no site; no fim, a pessoa se cadastra (nome, WhatsApp, e-mail, consentimentos) para ver o resultado, e o app abre já logado. No ADR 0018 a prova de identidade era a posse do número (a mensagem chegou dele). No cadastro do site, **nome, e-mail e telefone são digitados e não verificados**: qualquer pessoa pode digitar o e-mail ou o número de outra.

## Decisão
1. **A sessão nasce no navegador que fez o teste** (usuário Supabase com e-mail sintético, como no ADR 0018, criado no servidor). A prova é a posse daquele navegador, não do número.
2. **Nunca anexar sessão a um contato que já tem conta ou jornada.** Se o e-mail digitado já pertence a um contato com `user_id` ou jornada, o resultado é mostrado na tela (calculado no navegador), **não é vinculado**, e a pessoa é orientada a pedir o link pelo WhatsApp (ADR 0018). Evita que alguém digite o e-mail de outra pessoa e contamine ou herde a conta dela.
3. **O número digitado é "não verificado".** Sem verificação o sistema **não envia nada por WhatsApp** (nem lembrete, nem PDF). Verifica-se quando a pessoa manda a primeira mensagem ao agente com o código `TS-` (`contact_link_codes`, plano 08) ou abre o link enviado por ela; só então `crm_contacts` ganha `phone_verified_at`.
4. **"Baixar o app":** o servidor só emite o token a partir da sessão do navegador que se cadastrou, **uso único, 15 minutos**, hash no banco, ligado a `contact_id`. Link `https://<domínio>/a#t=<token>` com consumo por POST (mesma regra do ADR 0018). Android: referenciador da instalação; iOS: sem referenciador, usa clipboard/serviço só se o spike aprovar. Plano B universal: **código de 6 dígitos mais os 4 últimos dígitos do WhatsApp** (fator de conhecimento; 5 tentativas por código, limite por IP e aparelho). Até as lojas existirem, versão web instalável; no iOS o armazenamento da web instalada é separado do Safari (a confirmar no spike), então o código também serve a ela.
5. **Aviso de acesso novo** por WhatsApp só depois de o número estar verificado; antes disso, o aviso aparece no app/site.

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| Confiar no e-mail digitado (upsert por e-mail com sessão) | Permite herdar ou contaminar conta alheia |
| Exigir OTP por e-mail ou SMS antes do resultado | Sem Resend; SMS pago; derruba a conversão no último passo |
| Exigir mensagem no WhatsApp antes de ver o resultado | Quebra a decisão do dono (ver o resultado logo depois do cadastro) |
| Código de 6 dígitos sozinho | 10^6 combinações com várias contas ativas: adivinhação plausível; o fator extra fecha |

## Consequências
- (+) Resultado e Mapa de Partida na conta sem WhatsApp; WhatsApp protegido de spam a terceiros.
- (-) Quem repete o teste com e-mail já cadastrado não ganha resultado persistido sem passar pelo WhatsApp (ponto de atrito aceito).
- (-) PWA no iOS e deferred deep link dependem de spikes; o plano B (código) é obrigatório desde o início.
- Detalhes: `docs/arquitetura/10-plano-mapas.md`, seção 3.
