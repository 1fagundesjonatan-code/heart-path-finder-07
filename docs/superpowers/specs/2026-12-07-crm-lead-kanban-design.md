# CRM: kanban de leads do WhatsApp com qualificação pelo agente

Data: 07/12/2026. Status: aprovado pelo usuário em 07/12/2026.

## Intenção

Todo mundo que conversa com o mentor (agente de IA) no WhatsApp oficial (+55 47 9125-8170) precisa ser acompanhado no módulo **CRM** do admin. O agente conduz o lead por etapas (saudação, onboarding, qualificação) e, quando faz sentido, encaminha para o profissional certo; se não for o caso, encerra o atendimento. O profissional recebe o lead, lê a conversa e continua falando com ele **pelo CRM**, pelo mesmo número oficial. Hoje o item CRM do menu é só uma página "em breve" e os contatos do WhatsApp não aparecem em lugar nenhum além da caixa de entrada.

Sucesso: o time abre o CRM e vê, em colunas, onde cada lead está; o agente move os cards sozinho; o profissional certo é avisado e assume a conversa sem o agente atravessar.

## Objetivos

1. Kanban em `/admin/crm` com as colunas **Novo, Onboarding, Qualificação, Encaminhado, Em atendimento, Encerrado**.
2. Card abre painel lateral com: dados do lead, resumo da qualificação, profissional atribuído, histórico de etapas e a **conversa completa** (reaproveitar `InboxThread`).
3. O agente, durante a conversa, muda a etapa e encaminha via ferramentas (opção A escolhida pelo usuário).
4. Encaminhamento: escolhe profissional por **especialidade** buscada + **disponibilidade** (horários cadastrados e vaga na semana); avisa o **lead** (na conversa) e o **profissional** (WhatsApp pessoal, por modelo aprovado pela Meta); o agente para de responder aquele lead.
5. Profissional (papel `partner`) vê só os leads atribuídos a ele e responde pelo CRM; a mensagem sai pela Cloud API.
6. Janela de 24h: o CRM mostra quanto falta; fora da janela só permite enviar o modelo de retomada.
7. Perfil do profissional ganha: telefone WhatsApp, horários semanais de atendimento e limite de leads novos por semana.

## Não objetivos (agora)

- Agendamento de sessão e integração com Google Agenda (fase seguinte; os horários manuais serão substituídos por ela).
- Funil de marketing (`crm_contacts.stage`): continua separado e intocado.
- Leads de outros canais (lista de espera, formulário) no kanban.
- Pagamento, prontuário, notas clínicas.

## Antiobjetivos

- O agente encaminhar para profissional não verificado, sem a especialidade ou sem vaga.
- Agente e profissional respondendo o mesmo lead ao mesmo tempo.
- Profissional vendo lead ou conversa que não é dele.
- Mensagem livre fora da janela de 24h (a Meta rejeita e pode baixar a qualidade do número).

## Restrições

- WhatsApp só pela Cloud API oficial (não Evolution). Mensagem iniciada pelo negócio exige modelo aprovado: `professional_new_lead` (aviso ao profissional, com nome do lead e link do card) e `conversation_resume` (retomada com o lead). Nomes e idioma dos modelos em variáveis de ambiente.
- Stack do projeto: TanStack Start, Supabase com RLS e migrations versionadas, Inngest para o job de resposta (roda como `service_role`: toda tabela lida pelo job precisa de grant explícito), AI SDK com ferramentas (padrão já usado por `searchKnowledge`).
- Conteúdo sensível (saúde emocional): RLS estrita; partner só o que é seu; mensagens nunca em log.
- Identificadores em inglês, UI em pt-BR, sem travessão.

## Abordagens consideradas

| | Abordagem | Trade-off | Decisão |
|--|-----------|-----------|---------|
| A | O mentor usa ferramentas durante a conversa para mudar etapa e encaminhar | 1 chamada de IA por mensagem; risco de o modelo esquecer ou agir cedo | **Escolhida pelo usuário** |
| B | Analista separado com saída estruturada após cada resposta | Mais auditável, +1 chamada por mensagem | Recomendada, não escolhida |
| C | Analista só sugere, admin confirma | Contra o objetivo (agente autônomo) | Descartada |

Mitigação dentro da A: as ferramentas são o único jeito de mudar estado e o **servidor valida** cada chamada (transições permitidas, regras do profissional). A escolha final do profissional é regra de código, não palpite do modelo.

## Desenho

### Dados (migration nova, Dara)

- `crm_lead_stage` enum: `new, onboarding, qualifying, handed_off, in_care, closed`.
- `crm_leads`: `id`, `whatsapp_contact_id` (único, FK), `stage`, `stage_changed_at`, `desired_specialty` (text), `qualification_summary` (text, até ~2000), `assigned_professional_id` (FK `professionals.user_id`, null até encaminhar), `handed_off_at`, `closed_reason` (`served, not_interested, no_response, out_of_profile, no_professional_available`), `closed_at`, timestamps. Criado na primeira mensagem do contato (no fluxo de entrada do webhook ou do job).
- `crm_lead_events`: histórico (`lead_id`, `from_stage`, `to_stage`, `actor` = `agent|user|system`, `actor_user_id`, `note`, `created_at`).
- `professionals` ganha `whatsapp_phone` e `weekly_lead_capacity` (int, default 0 = não recebe).
- `professional_availability`: `professional_id`, `weekday` (0-6), `start_time`, `end_time`.
- `whatsapp_messages.origin` ganha `professional`, com `sent_by` (uuid) para mensagens enviadas pelo CRM.
- RLS: staff (admin, collaborator) lê e move tudo; partner lê `crm_leads` onde `assigned_professional_id = auth.uid()` e as conversas/mensagens/contatos desses leads; escrita do partner só via server function. `service_role` com os grants que o job usa.

### Transições

`new → onboarding → qualifying → handed_off → in_care → closed`; `closed` a partir de qualquer etapa. Agente pode: `new→onboarding`, `onboarding→qualifying`, `qualifying→handed_off` (só via ferramenta de encaminhamento), qualquer → `closed`. `handed_off→in_care` é automático na primeira mensagem do profissional. Staff pode mover para qualquer coluna (arrastar) e reatribuir profissional; partner pode encerrar os seus.

### Ferramentas do agente (no `generate-reply`)

- `setLeadStage({ stage, summary? })`: só transições permitidas ao agente; atualiza resumo.
- `findAvailableProfessionals({ specialty })`: devolve profissionais verificados com a especialidade, `weekly_lead_capacity` > encaminhamentos nos últimos 7 dias, e com horário cadastrado; ordena pelo menos carregado. Devolve só nome, especialidades e bio curta.
- `handOffToProfessional({ professionalId, specialty, summary })`: servidor revalida a regra; se ok, grava `handed_off`, registra evento, envia o modelo `professional_new_lead` ao `whatsapp_phone` do profissional e devolve ok para o agente avisar o lead ("vou te passar para a Dra. X, ela fala com você por aqui"). Se não houver ninguém, devolve o motivo; o agente informa o lead e o lead fica em `qualifying` com marcação "sem profissional disponível" para o admin encaminhar.
- `closeLead({ reason, summary })`.
- Instruções do mentor ganham o roteiro: saudação, onboarding (quem é, o que busca), qualificação (especialidade), encaminhar ou encerrar. Texto do roteiro editável na versão do agente (persona), com padrão no código.

### Gate de resposta

`getSkipReason` passa a pular quando o lead está em `handed_off`, `in_care` ou `closed` (novo motivo `lead_with_professional` / `lead_closed`). Mensagens do lead continuam gravadas e aparecem no CRM.

### Envio pelo CRM

Server function `sendLeadMessageFn({ leadId, text })`: staff ou partner dono do lead; se dentro da janela de 24h envia texto; senão rejeita. `sendLeadResumeTemplateFn({ leadId })` envia `conversation_resume`. Grava em `whatsapp_messages` com `origin = professional`. Primeira mensagem de partner move `handed_off → in_care`.

### UI (Lais + `emil-design-eng`)

- `/admin/crm`: kanban com 6 colunas, cards com nome/telefone mascarado, tempo na etapa, especialidade, avatar do profissional. Arrastar só para staff. Mobile: colunas viram abas/segmentos.
- Painel lateral (Sheet): cabeçalho com etapa e ações, resumo da qualificação, histórico de etapas, `InboxThread`, compositor com contador da janela 24h ou botão de modelo.
- Partner vê o mesmo CRM filtrado aos seus leads (menu CRM liberado para `partner`).
- Perfil do profissional: telefone, grade semanal de horários, limite semanal.
- Atualização: polling do TanStack Query (padrão da inbox atual).

## Decisões do usuário (07/12)

- **Profissional não responde:** após 24h em `handed_off` sem mensagem do profissional, o card fica vermelho (`needs_attention` com motivo `professional_no_reply`) e o staff é avisado no CRM para reatribuir. Job agendado no Inngest.
- **Especialidade:** lista fixa gerenciada pelo admin (tabela `specialties`). Profissional marca as suas (troca `professionals.specialties text[]` por relação com a lista; normalizar dados existentes). A ferramenta do agente recebe o slug da lista; as instruções do agente recebem a lista atual.
- **Lead encerrado que volta:** reabre o mesmo card em `new` (evento `reopened` no histórico), limpa profissional e flags, e o agente volta a atender.

## Decisões do orquestrador (revisáveis)

- **Crise e opt-out passam por cima da etapa:** detecção de crise e "SAIR"/"VOLTAR" continuam funcionando com o lead em qualquer etapa. Em crise com lead `handed_off`/`in_care`, o card ganha alerta e o profissional atribuído recebe aviso no CRM. O pulo por etapa entra no gate depois desses fluxos fixos.
- **Sem profissional disponível:** o lead fica em `qualifying` com a flag `needs_attention` (coluna booleana em `crm_leads`, com motivo). O agente segue conversando com cordialidade, sem prometer prazo, e pode chamar a busca de novo em mensagens futuras. O card mostra destaque para o staff encaminhar manualmente.
- **Contatos existentes:** a migration faz backfill de todo `whatsapp_contacts` atual como lead em `new`. Contatos fora da allowlist também viram lead (aparecem no kanban, mesmo sem resposta do agente).
- **Roteiro do agente:** fica no código, como bloco fixo das instruções do canal WhatsApp (saudação, onboarding, qualificação, encaminhar ou encerrar). A persona editável continua controlando tom e conteúdo. Campo editável próprio fica para depois, se pedirem.

## Deixado para quem implementa

- Nomes exatos de componentes e arquivos, ordem das ondas.
- Formato do link no modelo do profissional (URL do card).
- Detalhe do texto padrão do roteiro do agente.
- Se `crm_leads` também liga a `crm_contacts` (opcional, só se trivial).
