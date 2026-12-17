# ADR 0017: Voz em tempo real pelo ElevenLabs Agents, com o cérebro do Guia no nosso servidor (endpoint compatível com OpenAI)

- Status: proposto (depende do spike A0 do plano 09: latência com o Opus 5.5, identificação do usuário por requisição e retenção zero no ElevenLabs; voz clonada e validação jurídica pendentes)
- Data: 2026-12-16

## Contexto
O app precisa de conversa por voz "como ligação": fala natural, interrupção (barge-in), com a voz clonada do Jonatan (ElevenLabs, ADR 0014) e sem tirar o cérebro do nosso servidor: persona versionada, `SAFETY_FLOOR`, Mapa, memória, modo pós-crise, card 188/192, `ai_usage` e Claude Opus 5.5 (ADR 0010). A Vercel não segura WebSocket longo, mas uma requisição por turno (SSE curto) funciona como o `/api/chat` de hoje.

## Decisão
1. **Transporte, STT, detecção de turno, barge-in e TTS ficam no ElevenLabs Agents** (o app usa `@elevenlabs/react-native`, que conecta por WebRTC/LiveKit e exige development build).
2. **O texto do Guia nasce no nosso servidor.** O agente do ElevenLabs usa "Custom LLM" apontando para `POST /api/voice/llm/v1/chat/completions`, um endpoint compatível com Chat Completions e SSE. O prompt do agente no ElevenLabs é só um stub: nosso servidor ignora o `system` recebido e monta as instruções com `buildInstructions` (persona ativa, piso, Mapa, memória, bloco de voz).
3. **Cérebro independente do provedor de voz.** O endpoint é o mesmo contrato que um agente LiveKit ou Pipecat consumiria (plugin de LLM com `base_url`). Trocar o ElevenLabs Agents por LiveKit (plano B) muda apenas `POST /api/voice/sessions` e o wrapper do SDK no app.
4. **Identidade por requisição:** o app chama `POST /api/voice/sessions` com o JWT do Supabase; o servidor cria `voice_sessions`, gera um token opaco de sessão (32 bytes, só o hash no banco, validade = duração máxima + 60 s) e devolve o `conversationToken` do ElevenLabs. O token opaco viaja em `customLlmExtraBody` (alternativa: variável dinâmica no stub do prompt) e o ElevenLabs autentica-se no nosso endpoint com um segredo do agente. Nenhuma chave do ElevenLabs ou da Anthropic chega ao app.
5. **Segurança antes do modelo:** a cada turno o servidor roda `detectCrisisSignals` sobre a última fala (e a anterior, juntas, para fala picotada) **antes** de qualquer chamada ao modelo. Em crise responde com texto fixo curto de voz (novo, sem alterar `SAFETY_FLOOR` nem `CRISIS_RESPONSE`), marca `safety_flagged_at`, soma o contador anônimo e entra em modo pós-crise. Na saída roda `mentionsCrisisResources`. O app também detecta localmente (código compartilhado, ADR 0016) para mostrar o card fixo sem esperar a rede.
6. **Histórico é nosso:** o servidor reconstrói o histórico do banco e usa só a última fala do `messages` recebido; grava as mensagens cifradas em `ai_conversations('app')` com modalidade de voz. A transcrição do ElevenLabs não é fonte da verdade.
7. **Retenção no ElevenLabs:** configurar transcrição e áudio com retenção mínima e acesso restrito ao workspace; modo de retenção zero é do plano Enterprise. Se o spike mostrar que não há como garantir a exclusão, vale o plano B.
8. **Voz sintética:** consentimento próprio antes da primeira ligação, selo na tela e primeira fala do agente dizendo que é uma IA com a voz do Jonatan.
9. **Sem ferramentas no modo voz** na v1 (sem `proposeCommitment`, sem `searchKnowledge`): menos latência e menos superfície.
10. **Limites:** uma sessão por pessoa, duração máxima por ligação, teto diário de minutos em `mentor_usage_daily`, disjuntor global de gasto.

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| OpenAI Realtime (e Gemini Live) | Voz fala direto, sem passar pelo nosso texto: o piso e a detecção de crise não agem antes da resposta; não tem a voz do Jonatan |
| LiveKit Agents ou Pipecat desde o início (plano B) | Serviço extra para escrever, implantar e observar; ganho de custo de ~US$ 0,01 a 0,04 por minuto e de controle da retenção. Vira o caminho se os critérios de saída do plano 09 (seção 4.6) forem atingidos |
| Pipeline STT + Claude + TTS no próprio servidor via WebSocket | Exige processo de longa duração fora da Vercel e reimplementa turno e interrupção |
| Agente do ElevenLabs com o LLM deles e persona copiada para lá | Duas fontes de persona e de piso; sem `ai_usage`, sem memória, sem modo pós-crise |
| Detecção de crise só no cliente | O cliente não é confiável; o servidor é a autoridade |

## Consequências
- (+) Menor caminho até uma "ligação" com a voz do Jonatan: o código novo é um endpoint SSE, a emissão de token e a tela.
- (+) Persona, piso, memória e custo continuam num lugar só; a troca de provedor de voz não toca o cérebro.
- (-) Áudio e transcrição passam e podem ficar no ElevenLabs (novo operador de dado sensível; validação jurídica).
- (-) Latência dominada pelo tempo até o primeiro token do Opus 5.5; pode exigir modelo mais rápido só no modo voz (decisão D-V3).
- (-) Turno, interrupção e STT são caixa-preta do fornecedor; cobrança de ~US$ 0,08 por minuto mais o nosso LLM.
- (-) O modelo de voz do agente em tempo real pode não ser o `eleven_v4` do ADR 0014 (que segue valendo para áudios gerados).
- Detalhes: `docs/arquitetura/09-plano-app-nativo.md`, seções 4 e 5.
