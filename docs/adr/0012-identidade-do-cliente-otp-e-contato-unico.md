# ADR 0012: Identidade do cliente por código de e-mail, ligada ao contato único do CRM

- Status: **parcialmente substituído pelo ADR 0018 em 2026-12-16** (itens 1, 2, 4, 5 e 8 e o acesso beta por e-mail saem; ficam os itens 3, 6 e 7). Abertura a clientes reais depende de validação jurídica
- Data: 2026-12-15

## Contexto
O Mentor IA com memória, tarefas e lembretes precisa saber quem é a pessoa entre sessões e canais. Hoje só a equipe tem login (`/entrar`, senha, cadastro público do Supabase desligado). O papel `client` existe e todo `auth.users` o recebe (`handle_new_user`). O ADR 0004 já define a pessoa como `crm_contacts` com `user_id` nulo até haver conta, e `sync_user_contact` vincula por e-mail confirmado. O plano 07 (ADR 0011) criou sessão anônima por cookie `ts_guide` e vínculo do WhatsApp por código. Falta ligar essas três identidades.

## Decisão
1. **Conta = Supabase Auth com OTP de 6 dígitos por e-mail**, em `/mentor/entrar`. O cadastro público do Supabase continua desligado: a server function `requestLoginCode` (com limite por IP e e-mail) cria o usuário via `auth.admin` e dispara `signInWithOtp({ shouldCreateUser: false })`.
2. **SMTP próprio (Resend)** para o Supabase Auth e para os lembretes; o SMTP embutido não serve para produção.
3. **A pessoa é `crm_contacts`.** Memória, tarefas e preferências são chaveadas por `contact_id` (cascade na exclusão). A conta liga `crm_contacts.user_id` por `sync_user_contact` (mesmo e-mail confirmado).
4. **Sessão anônima vira conta por prova de cookie:** com `ts_guide` válido o código vai ao e-mail da sessão (mascarado, corrigível) e `claim_guide_session` liga a sessão ao usuário. Sem cookie, o e-mail verificado vincula e o app pergunta "este teste é seu?" antes de liberar o Mapa.
5. **WhatsApp liga à conta por código `TS-` gerado dentro do app** (tabela `contact_link_codes`, que generaliza o `handoff_code` do plano 07). A posse do número é a prova.
6. **Memória só para quem tem conta**; WhatsApp sem conta recebe o Mapa (se veio por código) e nenhum registro novo.
7. **Rota `/mentor`** no mesmo app (ADR 0001). `/entrar` segue só da equipe. Acesso beta por `MENTOR_ALLOWED_EMAILS`.
8. **Sem merge automático de contatos duplicados** no v1.

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| Link mágico | O visitante vem do navegador do Instagram; o link abre em outro app e perde o contexto |
| Abrir `signUp` público | Expõe cadastro com senha a qualquer um sem ganho |
| OTP por WhatsApp | Exige template de autenticação aprovado e já estar no WhatsApp |
| Memória chaveada por `user_id` | WhatsApp e site sem conta ficariam fora do modelo; `contact_id` é a entidade única do ADR 0004 |
| Continuar só com cookie anônimo | Perde histórico ao trocar de aparelho; não permite tela de controle nem lembretes |
| Segundo código só para contas | Duplica a geração de códigos do plano 07 |

## Consequências
- (+) Reusa papéis, contato único, consentimentos e triggers existentes; sem tabela de identidade nova.
- (+) A conversa do visitante pode ser reivindicada sem criar contas fantasmas.
- (-) Depende de entregabilidade de e-mail e de DNS do domínio.
- (-) E-mail digitado errado no formulário só é resolvido pela prova de cookie; sem cookie e com e-mail errado a pessoa cria um contato novo (risco R6, merge futuro).
- (-) Muda o plano 07: `handoff_code` sai de `guide_sessions` e a coluna `agent` é cancelada (ADR 0015).
- Detalhes: `docs/arquitetura/08-plano-mentor-ia.md`, seções 4 e 5.
