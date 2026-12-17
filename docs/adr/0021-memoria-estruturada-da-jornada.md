# ADR 0021: Memória estruturada da jornada em tabelas tipadas, mesma cifra do ADR 0013, e exceção auditada de revisão humana

- Status: proposto (depende de validação jurídica antes de dados reais; textos de consentimento são do Jonatan e da Samira)
- Data: 2026-12-17
- Complementa: ADR 0013 (camadas C1 a C4). Não o substitui.

## Contexto
Os mapas exigem campos exatos (vale com título, mês e intensidade; "o que ficou" literal; estado da semana; tempo até perceber o sinal; frases com data; pessoas com consentimento de nome; sinais de asa e subtipo confirmados). As camadas C2 a C4 do plano 08 são texto livre e resumos, feitas para continuidade de conversa, não para gerar um documento com mínimos obrigatórios. Além disso, a regra 11 da especificação (sinal de risco leva a revisão humana) contradiz, em um ponto, "a equipe só vê agregados" (invariante I6 do plano 08).

## Decisão
1. **Uma quinta família, J (jornada), em tabelas tipadas `journey_*`**, ao lado de C1 a C4. Campos de controle (ids, `kind`, `journey_day`, intensidade, estado da semana, datas, flags) ficam em claro; todo texto da pessoa fica cifrado (`*_enc`) com a **mesma DEK por pessoa e a mesma KEK** do ADR 0013, AAD `tabela:id:contact_id`.
2. **Fonte única de pessoas:** `journey_people` substitui `mentor_profile_items.kind = 'person'` e `preferred_name` quando existe jornada. C2 continua para temas. C3 (tarefas) e C4 (resumos de conversa) não mudam.
3. **Consentimento próprio** ("Registrar minha jornada", obrigatório para ter jornada), separado de "Lembrar de mim" (memória C2 a C4). Pausar a memória não apaga nem pausa a jornada; pausar a jornada para o contador e para os lembretes, não apaga nada. "Apagar tudo" remove `journey_*`, os arquivos e zera a DEK.
4. **O Guia grava por ferramenta com cartão de confirmação** (`saveMoment`, `saveQuote`, ...): a pessoa vê e edita o texto antes de gravar. É isso que garante "palavras dela" e autoria. O modelo nunca escreve direto.
5. **Contexto do Guia:** novo bloco `journey` (teto de 1 200 caracteres: dia, status, semana, o que falta, última frase "o que ficou", próximo marco). Entra pela mesma porta `PersonContextProvider`.
6. **Exceção única de revisão humana:** sinais de risco na jornada gravam `journey_risk_events` (por pessoa, sem policy para equipe). Eles só viram algo que a equipe enxerga quando existe um mapa pendente: abre-se um `journey_risk_reviews`, e **somente o rascunho do mapa** (nunca a conversa) é decifrado por função de servidor restrita ao papel `admin`, com registro em `audit_log` de cada leitura. O contador anônimo `ai_safety_counters` do plano 08 continua separado. A pessoa é informada no consentimento.
7. **Mapas congelam o conteúdo:** `journey_maps.content_enc` guarda o JSON validado do mapa. Edições posteriores nas tabelas-fonte não alteram mapas gerados; correção gera nova versão.

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| Guardar tudo como itens C2/C3 em texto livre | Sem garantia de mínimo de vales e picos, sem intensidade, sem confirmação, sem consulta por período |
| Extrair os campos dos resumos C4 na hora de gerar | Perde literal e autoria; o modelo reinventaria o que ela disse |
| JSON único por jornada | Sem constraint, sem índice por semana, difícil apagar item |
| Equipe lê a conversa para decidir o risco | Quebra a promessa de privacidade sem necessidade: o rascunho do mapa basta para decidir se algo impróprio iria para a parede |
| Risco só no contador anônimo | Não consegue bloquear a geração do mapa de uma pessoa específica, que é o que a regra 11 pede |

## Consequências
- (+) Dados prontos para gerar mapa, curva e barras; verificação de mínimos em uma função; apagar por item ou tudo.
- (+) A exceção de revisão é pequena, consentida e auditada.
- (-) Mais tabelas e mais um bloco de contexto; a P3 puxa para antes o envelope de cifra que o plano 08 deixava em M5.
- (-) A existência de um sinal de risco ligado à pessoa é dado sensível: exige validação jurídica e texto no consentimento.
