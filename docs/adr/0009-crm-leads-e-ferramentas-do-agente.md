# ADR 0009: Leads do CRM e ferramentas do agente por porta

- Status: aceito
- Data: 2026-12-07

## Contexto
Todo contato do WhatsApp oficial vira um lead num kanban. O agente conduz o lead (onboarding, qualificação, encaminhamento, encerramento) e o profissional atribuído continua a conversa pelo CRM. A feature `crm` precisa do canal WhatsApp (cliente da Graph API, cifra, thread) e o agente precisa das ferramentas de lead.

## Decisão
1. `crm` importa o canal WhatsApp de `agent`; `agent` nunca importa `crm`.
2. As ferramentas entram no agente pela porta `LeadToolsFactory` (`src/features/agent/whatsapp/lead-tools-port.ts`), injetada na raiz de composição `src/integrations/inngest/functions.ts`. O agente só conhece tipos da porta e um bloco de instruções opaco.
3. Mudança de etapa é atômica em SQL (`crm_change_stage` com `expected_from`): a segunda de duas mudanças concorrentes recebe `false` e vira `stale_stage`, nunca sobrescreve.
4. O servidor valida tudo que o modelo manda: transição permitida (`canAgentMove`), especialidade (enum dos slugs ativos) e profissional (precisa estar no `rankProfessionals`). A escolha do profissional é regra de código, nunca palpite do modelo.
5. A reabertura de lead encerrado vive em SQL (`crm_ensure_lead`), chamada pelo webhook; sem cópia da regra em TypeScript.
6. Crise e opt-out/opt-in (SAIR, VOLTAR) passam por cima do silêncio por etapa; o agente só se cala em `handed_off`, `in_care` e `closed`.
7. O indicador "Mentor respondendo" (`agent_replying_since`) é cosmético: falha ao ligar ou desligar é só logada e nunca impede a resposta.

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| `agent` importar `crm` | Ciclo entre features e acoplamento do canal ao CRM |
| Modelo escolher o profissional | Não auditável e pode inventar id; ranking é regra de negócio |
| Regra de reabertura também em TypeScript | Duplicata que diverge do banco |

## Consequências
- (+) Fronteira clara entre features, transições seguras sob concorrência, agente testável com ferramentas falsas.
- (-) Uma raiz de composição a mais para manter; sem notificador (Fase 1) ninguém é encaminhado e o lead fica em `qualifying` com atenção `no_professional_available`.
