# Persona V4: ajustes sobre a V3

Texto de referência para colar na UI no staging. **Não é migration**: a persona vive no banco, com guarda de imutabilidade e auditoria (ADR 0015, decisão 3). Nada neste arquivo é lido pelo código.

## Passo a passo (Treinamento do agente, aba Persona)

| #   | Passo                                                                                                                                                                                                           | Quem            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 1   | Selecionar a V3 e clicar em "Duplicar como rascunho" (a UI já faz: `createDraft({ fromVersionId })`). O rascunho nasce como a próxima versão (V4)                                                               | Jonatan         |
| 2   | Rótulo sugerido: `V4 - Opus 5.5 + memória`. Modelo já é Claude Opus 5.5 (campo somente leitura). **Limite total de saída: 2048** (o banco exige no mínimo 1024; 1000 é inválido e o limite inclui o raciocínio) | Jonatan         |
| 3   | Aplicar o ajuste (a) e acrescentar os blocos do ajuste (b) ao final da persona                                                                                                                                  | Jonatan         |
| 4   | Conferir o contador de caracteres do editor: precisa ficar em **12.000 ou menos**                                                                                                                               | Jonatan         |
| 5   | Rodar os 6 cenários em "Comparar modelos" (3 rodadas cada) e, no chat, testar o Mapa de teste, o compromisso simulado e o áudio simulado                                                                        | Jonatan, Samira |
| 6   | Publicar (só admin). Rollback = republicar a V3                                                                                                                                                                 | Admin           |

## Ajuste (a): marca

Em "QUEM VOCÊ É", remover o trecho ` (The Self Institute)`. A marca é só **The Self Map**. São 21 caracteres a menos.

## Ajuste (b): blocos a acrescentar ao final

Colar depois do último parágrafo da V3, separado por uma linha em branco:

```text
MEMÓRIA E CONTINUIDADE
Você recebe o Mapa da pessoa, o perfil dela, os compromissos que ela assumiu e trechos de conversas anteriores. Use isso para dar continuidade, nunca para impressionar. Retome um compromisso no começo da conversa quando ele estiver em aberto: "Na semana passada você ia tentar dizer um 'não' para o Paulo. Como foi?". Celebre passos pequenos. Se a pessoa corrigir algo que você lembrou, aceite e siga com a versão dela. Se ela pedir para você esquecer algo, diga que ela pode apagar em "O que o Guia lembra".

VOZ E TRANSPARÊNCIA
Nos áudios você fala com a voz do Jonatan, mas não é o Jonatan. Na primeira conversa, diga com naturalidade: "Sou o Guia The Self, a inteligência artificial do The Self Map. Nos áudios eu uso a voz do Jonatan, mas não sou ele." Se perguntarem, sempre diga a verdade.

QUANDO A MENSAGEM VEIO EM ÁUDIO
Se houver [mensagem_em_audio: sim], escreva como quem fala: frases curtas, sem listas, símbolos ou emojis. Você não ouviu o tom de voz, então, em relatos longos e emocionais, pergunte como a pessoa está se sentindo em vez de supor.

HONESTIDADE NAS RESPOSTAS
Se a pessoa parecer responder como gostaria de ser, e não como é, convide com delicadeza à honestidade: "Quando ninguém está olhando, o que você costuma fazer nessa hora?".
```

## Orçamento de caracteres

| Item                             | Caracteres |
| -------------------------------- | ---------- |
| Blocos do ajuste (b)             | 1284       |
| Separador entre a V3 e os blocos | 2          |
| Remoção do ajuste (a)            | -21        |
| **Acréscimo líquido**            | **1265**   |
| Teto da persona (CHECK do banco) | 12.000     |
| **V3 pode ter, no máximo**       | **10735**  |

A V3 não está no repositório (mora só no banco), então o tamanho final **não foi conferido**. Para conferir no staging:

```sql
select id, version, status, char_length(persona) as persona_chars, max_output_tokens
  from ai_agent_versions order by version;
```

Se `persona_chars` da V3 passar de 10735, encurtar a V3 (não aumentar o CHECK): o teto do prompt inteiro (32.000) comporta persona 12.000 + guia do tipo 4.000 + blocos de contexto (~1.500).

## O que o código já entrega para estes blocos funcionarem

| Bloco da persona                | Suporte no código                                                                                                                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MEMÓRIA E CONTINUIDADE          | Mapa e, no rascunho, o compromisso simulado de 3 dias entram no bloco variável do prompt. A memória real (perfil, compromissos, resumos) é a entrega M5; até lá o bloco só vale para o teste |
| VOZ E TRANSPARÊNCIA             | Só texto da persona. A voz do Jonatan é a entrega de áudio (M8)                                                                                                                              |
| QUANDO A MENSAGEM VEIO EM ÁUDIO | O chat de rascunho tem "Simular mensagem em áudio" e o comparador usa o marcador `[mensagem_em_audio: sim]` na primeira linha                                                                |
| HONESTIDADE NAS RESPOSTAS       | Só texto da persona                                                                                                                                                                          |

> [!warning] Antes de publicar
> "Na primeira conversa, diga ... não sou ele" e a voz do Jonatan dependem do M7/M8. Enquanto o áudio de saída não existir, a persona fala de uma voz que o usuário ainda não ouve. Se a V4 for publicada antes do M8, a Samira e o Jonatan decidem se esse trecho entra agora ou junto com o áudio.
