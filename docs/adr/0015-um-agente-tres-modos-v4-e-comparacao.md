# ADR 0015: Um agente em três modos (visitante, membro, WhatsApp); V4 por rascunho; comparação com GPT só no rascunho

- Status: proposto
- Data: 2026-12-15

## Contexto
O plano 07 previa dois agentes (`mentor` e `guide`) com coluna `agent` em `ai_agent_versions`. O pedido do dono é construir o Mentor IA em cima do The Self AI, com a persona V3 publicada ("Guia The Self") e versionamento existente. O PR #11 removeu o GPT de texto (ADR 0010), mas o item 8 pede comparar gpt-5.4-mini e Opus 5.5 lado a lado antes de publicar a V4.

## Decisão
1. **Um agente, uma persona ativa.** Visitante (plano 07), membro (`/mentor`) e WhatsApp são **modos**, expressos pelo bloco variável `mode` e pelos blocos de contexto, não por personas. Cancela a coluna `agent` e a starter do Guia do plano 07.
2. **Contexto por porta**: `buildInstructions` ganha `contextBlocks` (mapa, memória, modo, áudio, pós-crise), no bloco variável do cache e nunca cortados; `agent` não importa `mentor`; a implementação entra na raiz de composição (mesmo padrão do ADR 0009).
3. **V4 nasce por `createDraft(fromVersionId = V3)` na UI**, com `max_output_tokens = 2048` (o banco exige >= 1024 e o limite inclui o raciocínio). Sem migration de persona. Rollback = republicar a V3.
4. **Comparação**: `COMPARISON_MODEL_IDS = ["gpt-5.4-mini"]` separada de `TEXT_MODEL_IDS`; nunca gravável em versão, nunca em produção; `POST /api/chat/compare` sem estado, só staff, `ai_usage.feature = 'compare'`. O ADR 0010 continua valendo para produção.
5. **Piso intocado**: nada altera `SAFETY_FLOOR`; o modo pós-crise é bloco novo.

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| Dois agentes (coluna `agent`) | Duas publicações, duas starters, dois testes para o mesmo texto-base |
| Reabrir GPT como modelo de produção | Contraria a decisão do dono no ADR 0010 |
| Persona V4 por migration | Duplica o texto no repo e ignora a aprovação da Samira e do Jonatan (D-7) |
| Comparar só com respostas antigas guardadas | Perde o lado a lado com o mesmo prompt e contexto |

## Consequências
- (+) Uma persona para testar e publicar; o rascunho cobre todos os canais.
- (+) Mapa e memória chegam ao WhatsApp e ao site pelo mesmo montador.
- (-) Modos compartilham o texto da persona; diferenças vivem em blocos de código e precisam de teste.
- (-) Exceção de GPT no admin é código a manter.
- Detalhes: plano 08, seções 4, 10 e 15.
