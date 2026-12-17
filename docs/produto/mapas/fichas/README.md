---
titulo: Fichas dos tipos para o Orca
versao: 2026-12-17
status: rascunho para validação do Jonatan
---

# Fichas dos tipos para o Orca

Um arquivo por tipo (`tipo-1-reformador.md` a `tipo-9-pacificador.md`), mesma estrutura nos nove, para o Orca montar o Mapa de Partida e o Mapa da Travessia.

## Formato de cada ficha

**Front matter (YAML, para leitura por máquina):** tipo, nome, slug, centro, animal, armadura, desejo_fundamental, medo_fundamental, virtude, virtude_tambem_chamada, paixao, fixacao, defesa, sinal_de_alerta, pergunta_central, setas (crescimento, estresse), asas, subtipos (instinto, nome, contratipo), tom, fontes, versao, status.

**Corpo (markdown, na mesma ordem nos nove):**

1. Abertura: animal, centro e a frase da armadura.
2. Ficha: tabela com termo oficial e explicação em uma linha (os oito cartões do Mapa de Partida, p1).
3. Caminho da virtude: paixão → virtude, a linha de explicação e a frase fixa.
4. Sinal de alerta, e a bandeira vermelha (uso interno, não vai impressa).
5. Pergunta central.
6. Os três estados da armadura: no comando, no automático, consciente.
7. Setas: crescimento e estresse, com a regra visual do símbolo.
8. Asas: as duas opções, com a regra de revelação.
9. Subtipos: os três instintos, com o contratipo marcado.
10. Práticas de desenvolvimento (base do movimento Desenvolver e dos três primeiros passos).
11. Tom: tom em uma palavra, faça e evite, frases típicas do tipo e a mensagem que toca o tipo.

## Regras que valem para tudo que o Orca escrever

- Mapa, não diagnóstico. No Mapa de Partida, "o padrão do Tipo X apareceu com mais força", nunca "você é Tipo X".
- Usar "armadura" e os três estados. Nunca "ferida" nem "mito". Origens do Eneagrama: "tradição antiga". O teste se chama "Mapa Inicial".
- Asas, subtipos e setas são tendências. Asa e subtipo nunca são revelados antes da Travessia; sem confirmação dela, "ainda em observação".
- Cada bloco do mapa precisa de um fato da vida da pessoa. As fichas dão a teoria; a especificidade vem das conversas.

## Fontes e como foram combinadas

- **Documento Mestre v3.1** (módulos 4 a 15): termos oficiais de desejo, medo, paixão, fixação, defesa e virtude; sinal de alerta, bandeira vermelha, pergunta central, práticas, setas e subtipos.
- **Mapa das Nove Armaduras** (10/12/2026): armadura, explicações simples, três estados, asas, tom (faça e evite), frases e mensagem.
- **Especificação de entrega dos mapas**: pergunta central sem travessão e "o que ganha ao crescer".

## Caminho da virtude (versão C, aprovada em 17/12/2026)

Termo principal da linha Ichazo, Naranjo e Riso & Hudson; o segundo termo do Documento Mestre fica no campo `virtude_tambem_chamada` e aparece pequeno no mapa ("também chamada Diligência"). A linha une o tom da marca com as definições de Ichazo. Frase fixa em todos os mapas: "A virtude não se conquista à força. Ela aparece quando você percebe a paixão em ação e escolhe outra resposta." Pesquisa em `pesquisa-caminho-da-virtude.md`.

## Pontos para o Jonatan validar

- Onde o Documento Mestre e o Mapa usam termos diferentes, o termo do Documento Mestre ficou como oficial e o do Mapa entrou na explicação: Tipo 2 fixação (Adulação / Lisonja), Tipo 3 fixação (Desespero / Vaidade), Tipo 9 fixação (Comodismo / Indolência).
- Animais: o Documento Mestre traz "Pavão / Águia" (Tipo 3) e "Coelho / Lobo" (Tipo 6). Usei Pavão e Lobo, como na série.
- Assim que o Orca mandar a seção 4 do plano com o formato dele, as fichas são reconvertidas a partir das mesmas fontes.
