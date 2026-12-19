# Deploy do servidor de voz no Render

O site continua na Vercel. O servidor de voz (`src/features/voice`, `pnpm voice:start`) roda separado no Render, porque é um processo Node sempre ligado com WebSocket para o ElevenLabs Speech Engine. A configuração está em `render.yaml`, na raiz.

> Os passos marcados **[humano]** pedem login, pagamento ou chave. Quem executa pede para a pessoa fazer e espera a confirmação. Nunca cole chave no chat nem em arquivo versionado.

## O que o `render.yaml` cria

| Item              | Valor                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Serviço           | Web Service `the-self-map-voice`, Node 24, plano Starter (sempre ligado; o plano grátis hiberna e derruba a ligação)                 |
| Região            | `virginia` (o Render não tem região no Brasil)                                                                                       |
| Build e start     | `pnpm install --frozen-lockfile` e `pnpm voice:start`                                                                                |
| Saúde             | `GET /api/voice/health` responde `{"ok":true}`                                                                                       |
| Disco             | 1 GB em `/var/data`, com o histórico das ligações em `/var/data/voice-memory.json` (o disco comum do Render é apagado a cada deploy) |
| Deploy automático | A cada commit na `main`                                                                                                              |

## Passo a passo

1. **[humano]** Criar conta no Render (render.com) e conectar o GitHub com acesso ao repositório `1fagundesjonatan-code/heart-path-finder-07`.
2. **[humano]** No painel, abrir New, depois Blueprint, escolher o repositório e confirmar. O Render lê o `render.yaml` e pede as variáveis marcadas `sync: false`.
3. **[humano]** Preencher as variáveis:

   | Variável                                                                          | De onde vem                                                                                  |
   | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
   | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Mesmos valores do projeto na Vercel (produção)                                               |
   | `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`                                             | Mesmos valores da Vercel                                                                     |
   | `ELEVENLABS_API_KEY`                                                              | Conta do ElevenLabs com plano pago                                                           |
   | `ELEVENLABS_SPEECH_ENGINE_ID`                                                     | Deixar vazio no primeiro deploy (ver passo 5)                                                |
   | `PUBLIC_WS_URL`                                                                   | `wss://the-self-map-voice.onrender.com/ws` (confirmar o domínio que o Render deu ao serviço) |

4. Esperar o primeiro deploy ficar "Live".
5. Nos logs do serviço, procurar a linha `voz: Speech Engine criado. Guarde no .env.local: ELEVENLABS_SPEECH_ENGINE_ID=seng_...`. **[humano]** Copiar o id para a variável `ELEVENLABS_SPEECH_ENGINE_ID` no Render. Ele reinicia sozinho.
   - Para reaproveitar um Speech Engine que já existe (por exemplo, o que foi usado no teste com ngrok), coloque o id dele antes do primeiro deploy. Ao subir, o servidor aponta esse engine para o Render, e o túnel antigo para de receber ligações.
6. Testar:
   ```sh
   curl -s https://the-self-map-voice.onrender.com/api/voice/health
   curl -s -X POST https://the-self-map-voice.onrender.com/api/voice/history -H "content-type: application/json" -d '{"phone":"5511999999999"}'
   ```
   A primeira resposta deve ser `{"ok":true}` e a segunda `{"turns":[]}`.

## Depois: apontar o app para o Render

No repositório do app (`The-Self-MAP-APP`):

1. No `eas.json`, trocar `EXPO_PUBLIC_VOICE_API_URL` por `https://the-self-map-voice.onrender.com` nos perfis `production` e `development`.
2. Gerar um build novo e mandar para o TestFlight:
   ```sh
   eas build --platform ios --profile production
   eas submit --platform ios --latest
   ```
   A URL entra no app no momento do build. Os builds antigos continuam apontando para o endereço velho.

## Limites conhecidos

- **Uma instância só.** O histórico fica num arquivo no disco, e o Render não escala um serviço com disco para mais de uma instância. Passar o histórico para uma tabela no Supabase antes de abrir ao público.
- **Deploy com alguns segundos fora do ar.** Com disco, o Render para a versão velha antes de subir a nova, e quem estiver numa ligação nessa hora cai.
- **Sem login.** As rotas `/api/voice/*` aceitam qualquer telefone, e quem souber o número de outra pessoa vê o histórico dela. Exigir código por SMS ou WhatsApp antes do público.
