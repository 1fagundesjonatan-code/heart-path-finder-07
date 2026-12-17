# ADR 0013: Memória do Mentor em quatro camadas, cifrada na aplicação com chave por pessoa

- Status: proposto (depende de validação jurídica antes de dados reais; textos de consentimento são do Jonatan)
- Data: 2026-12-15

## Contexto
O Mentor deve lembrar do Mapa (C1), do perfil (C2), dos compromissos (C3) e do histórico (C4), sob controle do usuário, sem que a equipe leia conteúdo (ADR 0007) e com "dados criptografados". O banco hoje guarda `ai_messages.parts` e `whatsapp_messages.body` em claro; `ai_knowledge_chunks` usa pgvector em claro (base da equipe, não pessoal).

## Decisão
1. **C1 não é cópia**: lida de `assessment_results` e derivada na leitura (asa, estresse, segurança a partir dos dados estáticos do teste). C2 `mentor_profile_items`, C3 `mentor_commitments` (também é o quadro de tarefas), C4 `mentor_summaries`, controle em `mentor_settings`.
2. **Criptografia na aplicação, em envelope**: DEK de 32 bytes por pessoa, embrulhada por `MENTOR_KEK` (env, com `kek_version`), AES-256-GCM com AAD `tabela:id:contact_id`, reaproveitando o formato de `token-crypto.server.ts`. Conteúdo cifrado; ids, status e datas em claro. "Apagar tudo" remove linhas e zera a DEK (crypto-shredding).
3. **Busca semântica em memória do servidor**: embeddings de 512 dimensões cifrados na linha do resumo; cosseno sobre no máximo 400 resumos do próprio usuário. Sem pgvector para dado pessoal.
4. **RLS**: só o dono (`contact_id = current_contact_id()`); nenhuma policy para equipe. Conversas do app em `ai_conversations('app')` com título nulo e `ai_messages.parts_enc`.
5. **`ai_usage` do Mentor sem `user_id`**; limites por pessoa em `mentor_usage_daily`; segurança em `ai_safety_counters` anônimo.
6. **Escrita automática pelo job** só para C2 e C4 e só com memória ligada; C3 só por clique. Pausa interrompe escrita e leitura de C2 a C4.
7. **WhatsApp**: o corpo das mensagens de membros com memória ligada deixa de ser legível pela equipe, salvo passagem pedida (janela de 7 dias).

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| pgsodium/TCE | Desencorajado pela Supabase para uso novo; sem índice em coluna cifrada; chave do lado da plataforma |
| Vault para conteúdo | É para segredos, não para volume por usuário (serve, no máximo, para guardar a KEK) |
| pgvector com vetor em claro | O vetor vaza semântica (inversão de embedding) |
| Só disco cifrado do Supabase | Não protege contra leitura pelo painel/SQL |
| Tabelas de mensagem separadas para o app | Duplica `ai_messages`; uma coluna `parts_enc` resolve |

## Consequências
- (+) Banco, backup e painel não mostram conteúdo; exclusão forte; a equipe só vê agregados.
- (-) Operar chave: perder a KEK torna os dados ilegíveis; vazamento de KEK + banco os expõe. Não é zero-knowledge (o provedor de IA recebe o texto em claro).
- (-) Sem busca por conteúdo em SQL; teto de resumos por pessoa; ~3 a 4 dias de implementação.
- (-) `whatsapp_messages.body` segue em claro (necessário ao inbox); mitigado por RLS condicional, não por cifra.
- Detalhes: plano 08, seção 8.
