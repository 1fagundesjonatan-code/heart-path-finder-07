# ADR 0014: Áudio do Mentor: entrada transcrita e descartada; saída com a voz do Jonatan na ElevenLabs

- Status: proposto (chave, `voice_id`, preços oficiais e validação jurídica de voz sintética pendentes)
- Data: 2026-12-15

## Contexto
O pedido inclui microfone no chat e resposta em áudio com a voz do Jonatan. O ADR 0010 manteve a transcrição na OpenAI (`gpt-transcribe`, já em uso no WhatsApp) e descartou TTS. A voz clonada existe no Higgsfield (usada para pré-gerar os 162 áudios do teste) e não há chave ElevenLabs no projeto.

## Decisão
1. **Entrada**: gravar no navegador (máx. 3 min), transcrever no servidor, **descartar o áudio**, enviar ao modelo o texto com `[mensagem_em_audio: sim]`; crise é detectada na transcrição. Transcritor atrás de `transcribeAudio`: manter `gpt-transcribe` e trocar para ElevenLabs `scribe_v3` só se um A/B de 20 áudios reais mostrar ganho claro.
2. **Saída**: ElevenLabs `eleven_v4`, voz **re-clonada** na ElevenLabs (IVC a partir de gravação original; o clone do Higgsfield não migra), sempre acompanhada do texto, preferência `always | on_audio (padrão) | never`, limite de ~90 s (~1 250 caracteres) com corte por frase, selo "voz criada por IA".
3. **Armazenamento**: respostas em bucket privado com URL assinada, retenção proposta de 30 dias; áudio de entrada nunca guardado.
4. **Fronteira**: `src/integrations/ai/speech.server.ts` é o único arquivo que importa `@ai-sdk/elevenlabs` (versão cujo `@ai-sdk/provider` é 4.0.39, p.ex. 3.0.90, a confirmar no M0) ou chama a REST.
5. **WhatsApp**: nota de voz (OGG/Opus) só dentro da janela de 24 h e conforme a preferência, sujeita ao spike.

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| Higgsfield como TTS em tempo real | Só acessível por MCP no ambiente de criação, sem API de servidor no projeto |
| Resposta sempre em áudio | Custo (~US$ 0,10 por resposta de 90 s) e latência; texto sempre vem junto |
| Guardar áudio do usuário | Dado de voz sem necessidade (como no ADR 0010) |
| Gerar áudio antes de mostrar o texto | O texto nunca espera o áudio |

## Consequências
- (+) Voz de maior qualidade e mais fiel; texto sempre disponível; custo controlado por preferência e teto diário.
- (-) Novo operador internacional recebendo texto de resposta; voz do teste e do Mentor soam parecidas, não iguais.
- (-) Preços de lista de fontes de terceiros, não confirmados na página oficial.
- Detalhes: plano 08, seção 11.
