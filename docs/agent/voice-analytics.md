# Analytics das ligações por voz

Registro permanente das ligações do Guia (servidor `src/features/voice/voice-server.ts`) para medir ocorrências e investigar anomalias. Migrations: `supabase/migrations/20261219000100_voice_calls_analytics.sql` (base) e `supabase/migrations/20261221000100_voice_consent_retention_attempts.sql` (consentimento, retenção, tentativas, marcadores de turno). Testes: `supabase/tests/voice_calls_rls.test.sql` e `supabase/tests/voice_consent_retention_attempts.test.sql`.

Regra central (ADR 0007): **métricas ficam separadas do conteúdo**. Nada em `voice_calls`, `voice_call_turns` ou nas RPCs de analytics contém texto de conversa. O texto vive só em `voice_call_transcripts`, que nenhum papel de usuário lê.

## Tabelas

| Tabela                   | O que guarda                                                                                                                                                                                                                                                                                                 | Quem lê                         | Quem escreve             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- | ------------------------ |
| `voice_calls`            | Uma linha por ligação: `conversation_id` (ElevenLabs, único), `caller_phone` (só dígitos, igual a `VoiceCaller.key`), `first_name`, `enneagram_type`, `agent_version_id`, `platform` (`web`, `expo_go`, `ios`, `android`), `started_at`, `ended_at`, `end_reason`, `error_code`, `duration_seconds` (gerada) | admin e service_role (tem PII)  | service_role             |
| `voice_call_turns`       | Métricas por resposta do Guia: `turn_index`, `started_at`, `first_text_ms`, `total_ms`, `steps`, `used_knowledge_tool`, `knowledge_calls`, `knowledge_ms`, `interrupted`, `error_code`, `model`                                                                                                              | admin e service_role            | service_role (só insert) |
| `voice_call_transcripts` | `turns` jsonb: `[{"role":"user"\|"assistant","content":"..."}]`, uma linha por ligação                                                                                                                                                                                                                       | só service_role e dono do banco | service_role             |
| `voice_call_attempts`    | Uma linha por tentativa de ligação, tenha virado `voice_calls` ou não: `created_at`, `platform`, `outcome`, `error_code`, `conversation_id` (opcional), `phone_hash`. Append-only, sem conteúdo                                                                                                              | só admin e service_role         | service_role (só insert) |

Colunas de consentimento e anonimização de `voice_calls` (migration `20261221000100`): `transcript_consent boolean not null default false`, `consent_version text` (obrigatória quando há consentimento), `anonymized_at timestamptz` (preenchida só por `voice_purge_expired`; nessa linha `caller_phone` e `first_name` são nulos, e só nela). `voice_call_turns` ganhou `filler boolean`, `retried boolean` e `recovered text` (`timeout` ou `model_error`).

`voice_call_attempts.outcome` (lista fechada): `session_created` (POST `/session` devolveu token), `rate_limited` (429), `draining` (503 de drenagem), `paused` (novas ligações pausadas), `token_error` (ElevenLabs falhou ao gerar o token), `invalid_request` (corpo inválido), `bind_not_found` (`/bind` sem sessão pendente). Uma tentativa vira, no máximo, uma linha de sessão; `bind_not_found` é um segundo evento da mesma tentativa e é contado à parte nas métricas.

`end_reason`: `completed` (encerrou naturalmente), `user_hangup` (a pessoa desligou), `dropped` (a conexão caiu), `error` (falha do servidor/modelo). `ended_at` e `end_reason` andam juntos (check no banco): ligação aberta tem os dois nulos.

Sem FK para `crm_contacts` (ADR 0004): o telefone vem do app sem verificação (`shortcut` no servidor), `crm_contacts.phone` não é normalizado nem único, então uma FK ligaria ligações à pessoa errada. Quando houver login, adicionar `contact_id` em migration própria. Enquanto isso, cruzar em consulta com `public.phone_match_key(ct.phone) = public.phone_match_key(c.caller_phone)` (índice em `crm_contacts`; ver "Tipo do Eneagrama de quem liga").

## Funções (RPC)

Todas `SECURITY INVOKER`, exceto `voice_purge_expired` (`SECURITY DEFINER`, só service_role): valem as regras das tabelas (admin por RLS; service_role e o dono do banco por bypass). Um papel sem acesso recebe zero linhas. Janela `[p_from, p_to)`, padrão últimos 7 dias. Dias no fuso `America/Sao_Paulo`.

| Função                                                                                                                                                  | Retorno                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `voice_daily_summary(p_from, p_to)`                                                                                                                     | Por dia: `calls`, `avg_duration_s`, `duration_p50_s`, `duration_p90_s`, `pct_dropped`, `pct_error` (% de **ligações** com `end_reason = 'error'`), `turns`, `first_text_p50_ms`, `first_text_p90_ms`, `first_text_p99_ms`, `pct_turns_with_knowledge`, e (migration `20261221000100`, no fim) `pct_turns_error` (turnos com `error_code` ou `recovered`; `filler` e `retried` não contam), `pct_turns_recovered`, `pct_turns_filler`, `attempts` (tentativas de sessão, sem `bind_not_found`), `pct_attempt_success` (`session_created` / `attempts`), `bind_not_found`. Percentuais de ligação sobre todas as ligações do dia                                                                                                                               |
| `voice_slow_turns(p_from, p_to, p_threshold_ms = 3000, p_limit = 200)`                                                                                  | Turnos com `first_text_ms` acima do limiar, mais lentos primeiro, com `conversation_id`, `agent_version_id`, `model`, dados de base de conhecimento                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `voice_anomalies(p_from, p_to, p_threshold_ms = 3000, p_min_turns_per_day = 5, p_limit = 500, p_attempt_failure_pct = 20, p_min_attempts_per_day = 10)` | Uma linha por ocorrência, coluna `kind`: `call_dropped`, `call_error`, `call_no_turns` (fechada sem nenhuma resposta), `call_never_closed` (aberta há mais de 2 h, servidor caiu), `turn_error` (`error_code` ou `recovered`; vem como `timeout_recovered`/`model_error_recovered` quando só há `recovered`), `day_slow_p90` (dia com p90 acima do limiar e ao menos `p_min_turns_per_day` turnos; o valor vem em `first_text_ms`), `attempt_failed` (tentativa que não virou sessão; `outcome`, `error_code`, `platform`), `day_attempts_failing` (dia com taxa de falha das tentativas acima de `p_attempt_failure_pct` e ao menos `p_min_attempts_per_day` tentativas; a taxa vem em `rate_pct`). Colunas novas no fim: `outcome`, `platform`, `rate_pct` |
| `voice_recent_turns(p_phone, p_limit = 40, p_exclude_conversation = null)`                                                                              | Só service_role. Últimos turnos (com texto) do telefone em ordem cronológica: memória entre ligações e "Ver histórico". **Só ligações com `transcript_consent = true`**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `voice_purge_expired(p_retention_days = 180)`                                                                                                           | Só service_role (e o dono do banco, via pg_cron). Retenção, ver "Consentimento e retenção". Devolve `transcripts_deleted`, `calls_anonymized`, `attempts_anonymized`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## Tipo do Eneagrama de quem liga

Migration: `supabase/migrations/20261219000200_voice_caller_assessment.sql`. Teste: `supabase/tests/voice_caller_assessment.test.sql`.

O servidor de voz identifica a pessoa só pelo telefone e não tem (por design) grant em `crm_contacts`. A RPC abaixo faz a ponte e devolve só o necessário.

```ts
const { data, error } = await admin.rpc("voice_caller_assessment", { p_phone: caller.key });
const result = data?.[0] ?? null; // null: sem resultado (ou sem consentimento)
```

`voice_caller_assessment(p_phone text)`: `SECURITY DEFINER`, `search_path = ''`, executável só por `service_role`. Devolve no máximo 1 linha:

| Coluna               | Tipo          | Observação                                                                                                                              |
| -------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `primary_type`       | `smallint`    | 1 a 9. Nulo se `assessment_results.primary_type` não for um dígito 1-9 (dado fora do padrão; o chamador trata como desconhecido)        |
| `scores`             | `jsonb`       | `{"1": 62.5, ..., "9": 40}`, 0-100 por tipo, como gravado                                                                               |
| `wing`               | `smallint`    | Asa derivada: entre os dois tipos vizinhos (circular, 1 vizinha 9 e 2), o de maior pontuação. Nulo se faltar pontuação ou houver empate |
| `completed_at`       | `timestamptz` | Quando o teste foi concluído                                                                                                            |
| `scoring_version`    | `text`        | Versão da pontuação                                                                                                                     |
| `contact_first_name` | `text`        | Primeiro nome do contato; nulo se vazio                                                                                                 |

Seleção: contatos de `crm_contacts` cujo telefone casa com `p_phone` (regra abaixo) e que têm consentimento `ai_memory` vigente. Dos testes dessas pessoas, entram os de `instrument like 'enneagram_%'`, `status = 'completed'` e com `assessment_results`, ligados por `assessments.contact_id` ou por `assessments.user_id = crm_contacts.user_id`. Vale o de `completed_at` mais recente entre todos os contatos com o mesmo telefone.

### Regra de normalização (`phone_match_key`)

`phone_match_key(text)` é imutável e alimenta o índice `crm_contacts_phone_match_key_idx` (expressão, parcial em `phone is not null`; criado sem `CONCURRENTLY` porque a migration roda em transação e a tabela é pequena).

1. Só dígitos; remove zeros à esquerda (`00` internacional, `0` de tronco).
2. Com 12 ou 13 dígitos começando em `55`, remove o `55`.
3. Celular antigo: `DDD + 9 + [6-9] + 7 dígitos` (11 dígitos) perde o 9o dígito, para `48991234567` casar com `4891234567`. Fixos (2-5 depois do DDD) e `9` seguido de 1-5 não são dobrados.
4. Menos de 10 dígitos no fim: sem chave, nunca casa.

Números fora do Brasil são comparados só pelos dígitos. Não há validação de DDD além do formato.

### Consentimento e privacidade

- Exige `ai_memory` vigente (último registro de `consents` do contato com `granted = true`): o tipo entra no contexto do Guia (IA), tratamento sensível pela ADR 0007. `enneagram_profile_share` é "compartilhar com a equipe" e não se aplica. Sem consentimento, a RPC devolve zero linhas, igual a "sem teste".
- Risco conhecido: o telefone vem do app sem verificação. Quem digitar o número de outra pessoa que tenha resultado e consentimento recebe o tipo dela na conversa. Mitigar com verificação do telefone (OTP) antes de tratar o `caller.key` como identidade.
- Hoje nenhum fluxo grava `assessments`/`assessment_results` nem `ai_memory`: o teste do site (`src/features/eneagrama`) roda só no navegador. Até isso existir, a RPC devolve zero linhas para todos.

## Como conectar

Sem valores de segredo aqui. As variáveis ficam em `.env.local` (nunca imprimir nem commitar).

- **SQL direto (investigação):** `psql "$DATABASE_URL"` (se a rede só tiver IPv4, use o pooler de sessão do projeto no lugar do host direto). Conecta como dono do banco: lê tudo, inclusive `voice_call_transcripts`. Para análise de anomalias, não selecione `voice_call_transcripts` nem `first_name`/`caller_phone` sem necessidade.
- **RPC via supabase-js (servidor):** cliente admin criado com `VITE_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (ver `src/integrations/supabase/`). A service role nunca vai ao bundle do cliente.

```ts
const { data, error } = await admin.rpc("voice_anomalies", {
  p_from: new Date(Date.now() - 7 * 86_400_000).toISOString(),
  p_threshold_ms: 3000,
});
```

## Consultas prontas

Rodam em `psql "$DATABASE_URL"`. Todas sem conteúdo de conversa.

**1. Saúde dos últimos 14 dias**

```sql
select * from public.voice_daily_summary(now() - interval '14 days', now());
```

**2. Anomalias da semana (comece por aqui)**

```sql
select kind, occurred_at, conversation_id, turn_index, duration_s, first_text_ms, error_code
  from public.voice_anomalies(now() - interval '7 days', now())
 order by occurred_at desc;
```

**3. Os 50 turnos mais lentos, com contexto de base de conhecimento**

```sql
select conversation_id, turn_index, started_at, first_text_ms, total_ms, steps,
       knowledge_calls, knowledge_ms, model, agent_version_id
  from public.voice_slow_turns(now() - interval '7 days', now(), 3000, 50);
```

**4. A base de conhecimento explica a lentidão?** (compare p90 com e sem busca)

```sql
select used_knowledge_tool,
       count(*) as turns,
       percentile_cont(0.5) within group (order by first_text_ms) as p50_ms,
       percentile_cont(0.9) within group (order by first_text_ms) as p90_ms,
       round(avg(knowledge_ms)) as avg_knowledge_ms
  from public.voice_call_turns
 where started_at >= now() - interval '7 days' and first_text_ms is not null
 group by 1;
```

**5. Regressão por versão do agente e modelo**

```sql
select c.agent_version_id, t.model, count(*) as turns,
       percentile_cont(0.9) within group (order by t.first_text_ms) as p90_ms,
       round(100.0 * count(*) filter (where t.error_code is not null or t.recovered is not null) / count(*), 1) as pct_error,
       round(100.0 * count(*) filter (where t.recovered is not null) / count(*), 1) as pct_recovered,
       round(100.0 * count(*) filter (where t.filler) / count(*), 1) as pct_filler
  from public.voice_call_turns t
  join public.voice_calls c on c.id = t.call_id
 where t.started_at >= now() - interval '14 days'
 group by 1, 2
 order by 1 desc, 2;
```

**6. Quedas e erros por plataforma e hora do dia (São Paulo)**

```sql
select coalesce(platform, 'desconhecida') as platform,
       extract(hour from started_at at time zone 'America/Sao_Paulo')::int as hour,
       count(*) as calls,
       count(*) filter (where end_reason = 'dropped') as dropped,
       count(*) filter (where end_reason = 'error') as errors
  from public.voice_calls
 where started_at >= now() - interval '14 days'
 group by 1, 2
having count(*) filter (where end_reason in ('dropped', 'error')) > 0
 order by count(*) filter (where end_reason in ('dropped', 'error')) desc;
```

**7. Ligações curtas demais (desistência logo após a saudação)**

```sql
select c.conversation_id, c.started_at, c.duration_seconds, c.end_reason, c.platform,
       (select count(*) from public.voice_call_turns t where t.call_id = c.id) as turns
  from public.voice_calls c
 where c.started_at >= now() - interval '7 days'
   and c.ended_at is not null and c.duration_seconds < 15
 order by c.started_at desc;
```

**8. Interrupções e erros por ligação (turnos cancelados, repetição de erro)**

```sql
select c.conversation_id, c.started_at, count(*) as turns,
       count(*) filter (where t.interrupted) as interrupted,
       count(*) filter (where t.error_code is not null or t.recovered is not null) as errors,
       max(t.first_text_ms) as worst_first_text_ms
  from public.voice_calls c
  join public.voice_call_turns t on t.call_id = c.id
 where c.started_at >= now() - interval '7 days'
 group by c.id
having count(*) filter (where t.interrupted or t.error_code is not null or t.recovered is not null) >= 2
 order by errors desc, interrupted desc
 limit 50;
```

**9. Mesma pessoa ligando de novo logo depois de uma queda** (sinal de frustração; usa telefone só para agrupar, não selecione o número)

```sql
select d.conversation_id as dropped_call, d.started_at, n.conversation_id as next_call,
       n.started_at - d.ended_at as gap
  from public.voice_calls d
  join lateral (
    select n.* from public.voice_calls n
     where n.caller_phone = d.caller_phone and n.started_at > d.ended_at
     order by n.started_at limit 1
  ) n on n.started_at - d.ended_at < interval '10 minutes'
 where d.end_reason in ('dropped', 'error') and d.started_at >= now() - interval '14 days'
 order by d.started_at desc;
```

**10. Tentativas que não viram ligação, por resultado e plataforma** (sem telefone nem hash)

```sql
select day, outcome, coalesce(platform, 'desconhecida') as platform, count(*) as attempts
  from (
    select (created_at at time zone 'America/Sao_Paulo')::date as day, outcome, platform
      from public.voice_call_attempts
     where created_at >= now() - interval '14 days'
  ) a
 group by 1, 2, 3
 order by 1 desc, 4 desc;
```

## O que o servidor de voz precisa gravar

Todas as escritas usam o cliente admin (service_role). Falha de gravação de métrica não pode derrubar a ligação: registrar o erro no log e seguir.

| Quando                                       | Tabela                   | Operação e campos                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bind` (a ligação ganha `conversationId`)    | `voice_calls`            | `upsert` por `conversation_id`: `caller_phone` (= `caller.key`), `first_name`, `enneagram_type`, `platform` (o app precisa enviar no `session`), `started_at`, **`transcript_consent`** (= o `consent` recebido no `/session`, guardado na sessão pendente) e **`consent_version`** (versão do texto de aceite do app; obrigatória quando `transcript_consent` é `true`)                                                                                                                        |
| Primeira resposta que carrega a versão ativa | `voice_calls`            | `update agent_version_id`                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Fim de cada resposta do Guia (`respond`)     | `voice_call_turns`       | `insert`: `call_id`, `turn_index` (contador por ligação, a partir de 0), `started_at`, `first_text_ms`, `total_ms`, `steps`, `used_knowledge_tool`, `knowledge_calls`, `knowledge_ms`, `model`, **`filler`**, **`retried`**, **`recovered`** (`'timeout'` ou `'model_error'`, nulo se não houve recuperação). `error_code` só com erro de verdade (ver abaixo). Inclui turnos interrompidos (`interrupted = true`) e com falha (`error_code`, métricas parciais)                                |
| Fim da ligação (`saveCall`)                  | `voice_call_transcripts` | **Só se `transcript_consent` for `true`**: `insert` (ou `upsert` por `call_id`): `call_id`, `turns` = `transcriptToTurns(transcript)` da ligação inteira. Sem consentimento, não chamar (o banco recusa com `check_violation`, SQLSTATE 23514)                                                                                                                                                                                                                                                  |
| Fim da ligação                               | `voice_calls`            | `update ended_at` e `end_reason` (juntos); `error_code` se `error`                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Cada `POST /api/voice/session`               | `voice_call_attempts`    | `insert` de uma linha por tentativa, em todo desfecho: `outcome` (`session_created` quando devolveu o token; `rate_limited` no 429; `draining` no 503 de drenagem; `paused` quando as novas ligações estiverem pausadas; `token_error` se `getWebrtcToken` falhar, com `error_code` = `errorCodeOf(error)`; `invalid_request` se o corpo for inválido), `platform` (se o corpo trouxe), `phone_hash` (se o telefone foi lido), `conversation_id` (nulo aqui). Fire-and-forget, como as métricas |
| `POST /api/voice/bind` sem sessão pendente   | `voice_call_attempts`    | (amostrado, ver abaixo) `insert` com `outcome = 'bind_not_found'`, `conversation_id` do corpo, `platform` e `phone_hash` se houver                                                                                                                                                                                                                                                                                                                                                              |
| Início da resposta/greeting                  | leitura                  | `rpc("voice_recent_turns", { p_phone, p_limit: MEMORY_TURN_LIMIT, p_exclude_conversation: conversationId })` no lugar do JSON em tmpdir; `/api/voice/history` usa a mesma RPC                                                                                                                                                                                                                                                                                                                   |

A saudação inicial não é um turno (não passa por `respond`).

**Tentativas anônimas são amostradas** (`createAttemptSampler`): `invalid_request`, `rate_limited`, `draining`, `paused` e `bind_not_found` (qualquer cliente repete à vontade) gravam só a primeira de cada desfecho por IP por minuto, com teto global de 60 por minuto. `session_created` e `token_error` não são amostrados (já passaram pelo limite de sessões). Consequência: a taxa de falha por desfecho subestima rajadas repetidas de um mesmo IP. O 503 de "Speech Engine ainda subindo" entra como `outcome = 'draining'` com `error_code = 'starting'`.

### Regra do `end_reason` (implementada em `src/features/voice/domain/voice-call-records.ts`)

| Evento do Speech Engine                        | `end_reason`  | `error_code`          |
| ---------------------------------------------- | ------------- | --------------------- |
| `onClose` (mensagem de encerramento limpo)     | `user_hangup` | nulo                  |
| `onDisconnect` (WebSocket caiu) após `onError` | `error`       | `speech_engine_error` |
| `onDisconnect` sem `close` e sem `onError`     | `dropped`     | nulo                  |

O protocolo não diz quem fechou e o Guia não tem ferramenta de encerrar a ligação, então todo `close` limpo vem do app (a pessoa desligou). `completed` fica reservado para quando o servidor puder encerrar por conta própria; hoje não é gravado. Falha de uma resposta fica em `voice_call_turns.error_code` e não muda o fim da ligação. O primeiro evento de fim vence; o segundo é ignorado.

Marcadores da guarda anti-silêncio (`domain/turn-guard.ts`) vão nas colunas próprias de `voice_call_turns`, não em `error_code`: `filler` (o Guia falou a frase de espera; turno lento, mas respondido), `retried` (a primeira chamada ao modelo falhou e a segunda respondeu) e `recovered` (`timeout`: 15 s sem texto; `model_error`: o modelo falhou nas duas tentativas; nos dois casos a pessoa ouviu a frase de recuperação). `error_code` guarda só a causa de um erro de verdade (nome da classe do erro, `no_active_version`, o erro que cortou um turno que já tinha falado). Um turno é falha quando `error_code is not null or recovered is not null`; é isso que `pct_turns_error` e `turn_error` contam. `filler` e `retried` têm métrica própria (`pct_turns_filler`) e não são alerta. Uma queda de `pct_error` depois da migration é a limpeza dos marcadores, não melhora real: linhas gravadas antes dela não tinham marcadores (nenhuma existia em produção).

## Consentimento e retenção

Defeito D-06 do `voice-launch-checklist.md`. Migration `20261221000100`.

**Consentimento da transcrição.** O app envia `consent: true` no `POST /api/voice/session` depois da tela de aceite. O servidor guarda o valor na sessão pendente e o grava no `bind` em `voice_calls.transcript_consent`, com a versão do texto em `consent_version`. Padrão no banco: `false`.

- Sem consentimento a transcrição **não é gravada**, e isso é imposto no banco: um trigger `BEFORE INSERT OR UPDATE` em `voice_call_transcripts` recusa a linha (`check_violation`) se `voice_calls.transcript_consent` for `false`. Foi trigger e não `CHECK` porque a regra depende de outra tabela, e `CHECK` não enxerga outras linhas; assim um bug do servidor não consegue gravar texto sem aceite.
- Revogar (`transcript_consent` de `true` para `false`) apaga a transcrição já gravada (trigger em `voice_calls`).
- `voice_recent_turns` só devolve ligações com consentimento. Transcrições gravadas antes desta migration (sem consentimento) ficam ocultas da memória e do "Ver histórico"; a retenção as apaga pelo prazo, ou apague à mão (ver pendências do relatório).
- As métricas (`voice_calls`, `voice_call_turns`) não dependem do consentimento: não têm conteúdo.

**Retenção.** `voice_purge_expired(p_retention_days integer default 180)`, `SECURITY DEFINER`, só `service_role` (e o dono do banco). Prazo mínimo de 7 dias (erro `22023` abaixo disso ou nulo). Mede pela `voice_calls.started_at` e faz, nessa ordem: apaga as transcrições vencidas; anonimiza as ligações vencidas (`caller_phone` e `first_name` viram nulos, `anonymized_at` é preenchida; plataforma, duração, `end_reason`, `enneagram_type` e os turnos ficam para análise); anula `voice_call_attempts.phone_hash` vencido. É idempotente. Devolve as três contagens.

> [!warning] Prazo provisório
> 180 dias é um valor provisório até o jurídico validar a retenção (ADR 0007, item 6). Mudar o prazo é só trocar o argumento (ou o comando do agendamento).

**Agendamento.** A migration agenda `voice_purge_expired` diariamente às 03:15 de São Paulo (`15 6 * * *`, UTC) **somente se a extensão `pg_cron` já estiver instalada**; ela não a habilita. Na data da migration (2026-12-21) a extensão está disponível mas **não instalada** neste projeto, então nada está agendado. Duas saídas:

1. Habilitar `pg_cron` (Dashboard do Supabase, Database, Extensions) e rodar uma vez:

   ```sql
   select cron.schedule('voice_purge_expired', '15 6 * * *', 'select public.voice_purge_expired()');
   ```

2. Sem a extensão: um job diário no servidor (Render Cron Job, ou `setInterval` de 24 h no `voice-server`) chamando `admin.rpc("voice_purge_expired")` com a service role. Falha deve gerar log de erro.

Até uma das duas existir, **nada expira**. Conferir depois: `select * from cron.job where jobname = 'voice_purge_expired';` e `select * from cron.job_run_details order by start_time desc limit 5;`.

**Hash do telefone nas tentativas.** `voice_call_attempts.phone_hash` é HMAC-SHA256 em hex minúsculo (64 caracteres, o banco confere o formato), calculado **no servidor** com uma chave secreta própria (variável de ambiente, ex.: `VOICE_PHONE_HASH_KEY`; nunca no banco, nunca no repositório): `createHmac("sha256", key).update(caller.key).digest("hex")`, sobre o mesmo `caller.key` (só dígitos). Por que HMAC e não SHA-256 simples ou com sal: o espaço de telefones brasileiros é pequeno (algumas dezenas de bilhões no máximo), então um hash sem chave, mesmo com sal público ou por linha, é revertido por enumeração. Com chave só do servidor, quem lê o banco não reverte, e o mesmo telefone gera sempre o mesmo valor, o que permite agrupar ("a mesma pessoa falhou 5 vezes") sem guardar o número. Segue sendo dado pessoal pseudonimizado (LGPD): por isso vai a nulo na retenção. Trocar a chave quebra o agrupamento entre períodos (aceitável) e exige guardar a chave com o mesmo cuidado do `SUPABASE_SERVICE_ROLE_KEY`.

## LGPD e acesso

- Transcrição é dado sensível (ADR 0007): sem policy para admin. Leitura individual excepcional exige uma RPC de admin com motivo e registro em `audit_log` (ainda não existe; criar quando houver tela). Até lá, só o dono do banco.
- Exclusão do titular: `delete from public.voice_calls where caller_phone = '<dígitos>';` apaga turnos e transcrições em cascata.
- Retenção: `voice_purge_expired` (180 dias, provisório, ver "Consentimento e retenção"); só expira depois que o agendamento existir. Base legal da gravação e prazo definitivo: pendentes de validação jurídica.
