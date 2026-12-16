# ADR 0010: Claude para todo texto; OpenAI só para áudio e embeddings

- Status: aceito (os itens de texto e áudio decididos pelo dono do produto; textos de aviso, limite de áudio e validação jurídica dependem de confirmação, ver plano 06, seção 12)
- Data: 2026-12-09

## Contexto
O agente The Self AI roda em modelos GPT (`gpt-5.4-mini|gpt-5.4|gpt-5.5`) pelo provider `@ai-sdk/openai`. O dono do produto decidiu que todo texto passa a ser Claude Opus 5.5 e que o GPT fica restrito ao que a Anthropic não faz: transcrição de áudio e embeddings. Hoje o áudio que o cliente manda no WhatsApp é ignorado. O ADR 0008 já previa "família Claude mais recente" como modelo padrão, deixou a escolha do SDK para a primeira entrega e deixou o provedor de embeddings em aberto; este ADR fecha esses três pontos (itens 2, 6 e 7 do 0008).

## Decisão
1. **Texto = `claude-opus-5-5`**: resposta do agente no WhatsApp, chat de teste do admin e descrição/OCR de imagem da base de conhecimento. Id exato, sem sufixo de data. A lista permitida em `src/integrations/ai/models.ts` (`TEXT_MODEL_IDS`) tem só esse id; a coluna `ai_agent_versions.model` continua, porque cada versão registra o modelo que a gerou.
2. **OpenAI só para áudio e embeddings**: `gpt-transcribe` (vídeo da base de conhecimento e áudio do WhatsApp) e `text-embedding-3-small` (a Anthropic não tem embeddings; dimensão e vetores gravados não mudam).
3. **SDK: `@ai-sdk/anthropic` (versão exata `4.0.110`) mantendo o AI SDK (`ai@7`)**, e não `@anthropic-ai/sdk`. O `useChat`, `UIMessage`, o formato salvo em `ai_messages.parts`, as tools do agente (porta do ADR 0009) e `transcribe`/`embed` dependem do AI SDK; o SDK oficial exigiria reescrever o loop de tools, o adaptador de stream e o conversor de mensagens e ainda manteria o AI SDK no projeto. É uma exceção consciente ao caminho padrão da Anthropic. Gatilho para reavaliar: o provider deixar de expor algo de que o agente passe a depender, ou bug de stream/recusa sem correção em duas semanas. A fixação em `4.0.110` alinha `@ai-sdk/provider` e `provider-utils` com o `ai` instalado.
4. **Fronteira por provedor e por função em `src/integrations/ai/`**: `text.server.ts` é o único arquivo que importa `@ai-sdk/anthropic`; `openai.server.ts` é o único que importa `@ai-sdk/openai`; `transcribe.server.ts` concentra a transcrição. `provider.server.ts` deixa de existir. `ANTHROPIC_API_KEY` e `OPENAI_API_KEY` são lidas por getters separados, validadas com Zod só quando usadas.
5. **Restrições do Opus 5.5 viram código e teste**: sem `thinking`, `temperature`, `top_p`, `top_k`, prefill nem `tool_choice` forçado; profundidade por `effort` explícito (`AI_TEXT_EFFORT`, padrão `low`, igual no admin e no WhatsApp); `fallbacks: "default"` e `cacheControl` de topo ligados; `max_output_tokens` passa a incluir o raciocínio (faixa 1024 a 16000, padrão 4000); recusa (`finishReason: "content-filter"`) tratada antes de ler o conteúdo, sem retry; histórico sem raciocínio, começando e terminando em mensagem do usuário.
6. **Preço no `pricing.ts`**: Opus 5.5 a US$ 4 / US$ 20 / US$ 0,20 (entrada / saída / leitura de cache) por 1M de tokens. Sem preço (fallback, transcrição, embeddings), o custo é `null`, nunca zero.
7. **Dados**: migration que troca `model` de todas as versões (inclusive a ativa e as arquivadas) para `claude-opus-5-5` desligando só o trigger `ai_agent_versions_guard` durante a transação (o de auditoria continua), e ajusta a faixa de `max_output_tokens`. Sem alias nem leitura tolerante de ids `gpt-*`.
8. **Áudio recebido no WhatsApp**: o job existente baixa a mídia pela Graph API com o token do negócio, transcreve com `gpt-transcribe`, grava só o texto em `whatsapp_messages.body` (o arquivo não é guardado) e segue o fluxo normal (crise, SAIR/VOLTAR, gate, Claude) com a transcrição. Antes de gastar com transcrição valem os controles que a crise não atravessa (conexão, agente ligado, allowlist, pausa, opt-out) e um teto diário de áudios por contato. A resposta é sempre por texto. Falha permanente devolve aviso ao cliente; falha transitória é reenviada pelo Inngest.

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| `@anthropic-ai/sdk` oficial no servidor | 5 a 8 dias de reescrita (loop de tools, stream para o `useChat`, conversor de `ai_messages`, porta de tools do ADR 0009) para manter dois paradigmas no mesmo servidor, já que transcrição, embeddings e UI continuam no AI SDK |
| Passar pelo Vercel AI Gateway | Fora de escopo desde o plano 04; chave direta na Anthropic é mais simples e mantém o registro de uso no `ai_usage` |
| Manter vários modelos Claude (Haiku, Sonnet) por canal | Decisão do dono: todo texto no Opus 5.5; um modelo só simplifica persona, calibração e custo |
| Criar novas versões do agente em vez de reescrever o modelo das existentes | Versão ativa e conversas ficariam presas a snapshots `gpt-*` inutilizáveis; `ai_usage.model` já preserva o modelo realmente usado em cada chamada |
| Constraint de lista de modelos no banco | Acopla o banco a um nome de modelo; a lista é única fonte em `models.ts`, validada na escrita (Zod) e na leitura |
| Transcrever o áudio em job separado antes do gate | Gastaria transcrição com contato pausado, em opt-out ou fora da allowlist e deixaria a crise falada sem a detecção na ordem certa |
| Guardar o áudio no Storage | Dado de voz sem necessidade; a transcrição basta para o agente e para a thread do CRM |
| Converter AAC/AMR com ffmpeg já no MVP | Nota de voz do WhatsApp é ogg/opus, aceito direto; conversão fica para quando a métrica de falha pedir |
| Resposta em voz (TTS) | Fora do escopo decidido: o Claude responde por texto |

## Consequências
- (+) Um modelo só para todo texto, uma fronteira clara por provedor, troca de modelo futura localizada em `models.ts` e `text.server.ts`, áudio do cliente deixa de ser ignorado, UI e tools intocadas.
- (+) O áudio entra pelo mesmo gate, pela mesma detecção de crise e pelo mesmo registro de uso do texto.
- (-) Custo por resposta maior que o do modelo anterior (ordem de grandeza de US$ 0,03 a 0,10, a validar no `ai_usage`) e raciocínio sempre ligado: latência e `max_output_tokens` precisam de calibração.
- (-) Duas empresas externas processam conteúdo de clientes (Anthropic para texto, OpenAI para voz e embeddings): o aviso de IA e a base legal precisam de revisão jurídica antes de religar o agente.
- (-) Corte seco: não há caminho de volta para `gpt-*`; entre aplicar a migration e publicar o código o agente fica desligado (procedimento de cutover no plano 06, seção 11.3).
- (-) Exceção ao SDK oficial da Anthropic: recursos betas novos chegam com o atraso das releases do provider.
- Detalhes, tarefas por agente e riscos: `docs/arquitetura/06-plano-claude-texto-gpt-audio.md`.
