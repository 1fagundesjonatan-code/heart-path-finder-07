# Mapas do cliente The Self Map: especificação de entrega

Fonte: documento do Jonatan Fagundes (2026-12-17), colado na sessão de 2026-12-22. Referência visual: exemplos `mapa-de-partida-ana.pdf` e `mapa-da-travessia-ana.pdf` (persona fictícia Ana, Tipo 9) e o quadro editável "Mapas The Self" (artifact do claude.ai).

Cada cliente do The Self Map recebe dois mapas impressos: o Mapa de Partida, logo depois do teste, e o Mapa da Travessia, ao fim dos seis meses de jornada. Entre os dois, uma tela misteriosa no app mostra que o segundo mapa existe, mas ainda está fechado. Este documento é a especificação para produzir os três, bloco por bloco.

## Visão geral

Os mapas existem para o mesmo propósito do agente: que a pessoa aprenda a perceber a própria armadura no momento em que ela assume o comando e escolha outra resposta, até não precisar mais do agente. O primeiro mapa mostra de onde ela parte. O segundo mostra o caminho que ela fez e entrega a pergunta para ela levar sozinha.

| Peça              | Quando é entregue                                                                                       | Formato                                              | Função                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| Mapa de Partida   | Logo depois do resultado do Mapa Inicial (teste de 162 perguntas), dia 0                                | PDF A3 retrato, 2 páginas                            | Retrato de onde a pessoa começa, a prática e a prévia velada do segundo mapa |
| Tela misteriosa   | No app, logo depois do resultado do teste e antes do PDF; fica visível na área do cliente até o dia 182 | Tela de celular 390 × 844                            | Gerar curiosidade e desejo de chegar ao Mapa da Travessia                    |
| Mapa da Travessia | Dia 182 (seis meses), depois da aprovação do texto pela pessoa                                          | PDF A3 retrato, 2 páginas, para imprimir e emoldurar | Registro do caminho: vales, picos, o que mudou e a direção do crescimento    |

Nomes oficiais: "Mapa Inicial" é só o teste. "Mapa de Partida" e "Mapa da Travessia" são os documentos. Nunca chamar o documento de "Mapa Inicial" nem de "diagnóstico".

## Princípio central: o mapa é um ponto de partida

Decisão do Jonatan (2026-12-22): precisa ficar claro para o cliente que o resultado do teste é um ponto de partida. Com o tempo, a pessoa desenvolve reconhecimento interior e descobre verdadeiramente o seu tipo. Isso vale para o Mapa de Partida, a tela misteriosa, o app, o Guia (voz e WhatsApp) e o Mapa da Travessia:

- O teste mostra o padrão que mais apareceu nas respostas, não o tipo da pessoa. O tipo é descoberto por ela, observando a motivação por trás do que faz.
- O Guia trata o resultado como hipótese a explorar, nunca como fato, e convida a pessoa a verificar pela motivação, não pelo comportamento.
- A confirmação do tipo é um momento registrado da jornada (data, frase dela), feito por ela. Pode coincidir com o padrão mais forte do teste ou com outro (por exemplo, o segundo ou o terceiro).
- O Mapa da Travessia mostra o tipo "confirmado por você" e, se for diferente do padrão mais forte do teste, conta isso como parte da descoberta, sem tratar como erro.
- Frase oficial (Jonatan, 2026-12-22), usada na tela misteriosa, no Mapa de Partida e pelo Guia quando o tema surgir: "Se você foi 100% honesto nas respostas, o seu tipo não muda. O que muda é o quanto você se reconhece nele." Ela substitui a regra antiga "nunca sugerir que o tipo pode mudar".

## Regras de texto e de tom

Estas regras valem para os três materiais e vêm do Mapa das Nove Armaduras, do Documento Mestre v3.1 e das decisões de marca já aprovadas.

1. **Mapa, não diagnóstico.** O Eneagrama é um mapa de autoconhecimento. Escrever "o padrão do Tipo 9 apareceu com mais força", nunca "você é Tipo 9" no Mapa de Partida. Quem confirma o tipo é a própria pessoa; no Mapa da Travessia, "confirmado por você" só entra se ela confirmou nas conversas.
2. **Motivação antes de comportamento.** Todo texto sobre o tipo explica o porquê, não só o que a pessoa faz.
3. **Vocabulário da marca.** Usar "armadura", os três estados (no comando, no automático, consciente), os nomes oficiais dos tipos e os centros Inteligência Prática, Emocional e Racional. Nunca usar "ferida" nem "mito". Origens do Eneagrama, se citadas: "tradição antiga".
4. **Toda dor aponta para uma virtude.** Nenhum bloco termina na armadura; sempre há o estado consciente e a seta de crescimento.
5. **Tendência, não destino.** Asa, subtipo e setas são tendências que "mais apareceram", nunca certezas.
6. **A pessoa é a autora.** Chamar pela forma de tratamento que ela escolheu, em segunda pessoa ("você"). Usar o nome das pessoas que ela citou. Frases entre aspas são literais dela, sem edição de sentido.
7. **Específico, nunca genérico.** Cada bloco precisa ter um fato da vida dela (lugar, pessoa, situação). Teste: se o texto servisse para qualquer pessoa do mesmo tipo, reescrever.
8. **Tom do tipo.** Seguir a seção "Como falar" do tipo no Mapa das Nove Armaduras (por exemplo, calmo e paciente com o 9, direto com o 8, preciso com o 1).
9. **Dinheiro sem conselho.** Falar do padrão emocional com o dinheiro; nunca recomendar investimento, valor ou produto.
10. **Nada sensível na parede.** Fora do mapa: saúde física ou mental, crise, luto recente, conflito jurídico, dívidas com valores, vida sexual, terceiros descritos de forma negativa. Se a jornada teve um tema assim, o vale é escrito de forma genérica e aprovada por ela, ou fica de fora.
11. **Segurança acima de tudo.** Se nas conversas houve sinal de risco, o mapa não é gerado automaticamente: vai para revisão humana. O protocolo de crise do agente (CVV 188, SAMU 192) continua valendo.
12. **Forma.** Frases curtas, sem emoji, sem travessão longo, sem jargão sem explicação. Português do Brasil. Assinatura: "The Self Map · Autoconhecimento como competência para viver".

## Dados que a jornada precisa guardar

O agente (Guia The Self) guarda estes campos na memória do cliente. Sem eles, o mapa sai genérico. Campos marcados como obrigatórios bloqueiam a geração do mapa se estiverem vazios.

| Campo                                                                 | Origem                                                | Quando      | Usado em                  | Obrigatório                                        |
| --------------------------------------------------------------------- | ----------------------------------------------------- | ----------- | ------------------------- | -------------------------------------------------- |
| Nome e forma de tratamento                                            | Cadastro e acolhida                                   | Dia 0       | Todos                     | Sim                                                |
| Percentual de cada um dos 9 tipos                                     | Mapa Inicial (162 perguntas, 18 por tipo)             | Dia 0       | Partida p1                | Sim                                                |
| Tipo predominante e os dois seguintes                                 | Mapa Inicial                                          | Dia 0       | Partida p1 e tela         | Sim                                                |
| Estado de hoje (no comando, no automático, consciente)                | A pessoa escolhe na acolhida                          | Dia 0       | Partida p1                | Sim                                                |
| Frase literal sobre onde ela está                                     | Conversa de acolhida                                  | Dia 0       | Partida p2                | Sim                                                |
| Objetivo para os seis meses                                           | Conversa de acolhida                                  | Dia 0       | Partida p2 e Travessia    | Sim                                                |
| Onde a armadura aparece: casamento, trabalho, dinheiro, ela mesma     | Acolhida e fase de descoberta                         | Dias 0 a 7  | Partida p2 e Travessia p2 | Sim (mínimo 3 áreas)                               |
| Pessoas citadas (nome e papel)                                        | Todas as conversas                                    | Contínuo    | Travessia                 | Não                                                |
| Registros semanais de vale ou pico, com título, mês e o que aconteceu | Reflexão semanal                                      | Toda semana | Travessia p1              | Sim (mínimo 3 vales e 3 picos)                     |
| "O que ficou" de cada vale e pico, nas palavras dela                  | Reflexão semanal                                      | Toda semana | Travessia p1              | Sim                                                |
| Estado da semana (no comando, no automático, consciente)              | Reflexão semanal                                      | Toda semana | Travessia p2              | Sim                                                |
| Tempo até perceber o sinal de alerta                                  | Reflexão semanal                                      | Toda semana | Travessia p1              | Sim                                                |
| Sinais de asa e de subtipo                                            | Conversas, marcados pelo agente e confirmados por ela | Contínuo    | Travessia p2              | Não (se faltar, o bloco diz "ainda em observação") |
| Frases marcantes dela, com data                                       | Todas as conversas                                    | Contínuo    | Travessia p1              | Sim (mínimo 1)                                     |
| Carta dela para a pessoa que ela era no início                        | Exercício final "carta para o seu próprio tipo"       | Mês 6       | Travessia p2              | Não                                                |

## Mapa de Partida

**Gatilho:** o resultado do Mapa Inicial foi calculado e a conversa de acolhida (dia 0) registrou o estado de hoje, a frase e o objetivo. Gerar logo em seguida e entregar no app e por e-mail ou WhatsApp como PDF. A pessoa não precisa aprovar antes, mas pode pedir correção.

**Título:** "[Nome], o seu ponto de partida" na página 1 e "Para onde você vai" na página 2. Cabeçalho pequeno: "The Self Map · Mapa de Partida · 1 de 2".

### Página 1: quem você é hoje

1. **Abertura.** Data da entrega, número de perguntas respondidas e uma frase dizendo que este é o retrato de onde ela começa. À direita, o símbolo do Eneagrama com o ponto do tipo marcado, a seta de crescimento (dourada, pontilhada) e a de estresse (escura, pontilhada), com ponta de seta.
2. **O que o Mapa Inicial mostrou.** Barras horizontais com o percentual dos 9 tipos, do maior para o menor. As três maiores em destaque. Ao lado, "Como ler este resultado": o tipo que apareceu com mais força, os dois seguintes e a frase fixa "Não é um veredito, é um ponto de partida", lembrando que quem confirma o tipo é a pessoa.
3. **Ficha do tipo.** Nome oficial, animal e centro. Oito cartões: armadura, desejo fundamental, medo fundamental, virtude, paixão, fixação, defesa e setas. Cada cartão com o termo e uma linha simples de explicação. Fonte: Documento Mestre e Mapa das Nove Armaduras.
4. **Os três estados da armadura.** No comando, no automático e consciente, descritos para o tipo dela. O estado que ela escolheu leva a etiqueta "você, hoje". Fechar com: a travessia é o caminho do automático para o consciente.

### Página 2: para onde você vai

1. **Onde você está hoje, nas suas palavras.** A frase literal da acolhida, entre aspas.
2. **O seu objetivo para os seis meses.** Nas palavras dela, revisado só na gramática.
3. **Onde a armadura aparece na sua vida.** Quatro colunas: casamento ou relação, trabalho, dinheiro e com você. Cada uma com um fato concreto dela, com nomes das pessoas. Se uma área não surgiu, usar amigos ou família.
4. **A prática: o Observador Interno.** Primeiro, o sinal de alerta do tipo (Documento Mestre). Depois os três movimentos oficiais: Observar (pegar-se no ato, sem julgamento), Questionar (a pergunta central do tipo) e Desenvolver (um passo pequeno na direção da virtude). Depois, o ritmo da semana (uma reflexão com o Guia, uma prática, um registro de vale ou pico) e três primeiros passos concretos para o tipo.
5. **Prévia velada do Mapa da Travessia.** Bloco escuro no pé da página, descrito na seção da tela misteriosa.

Rodapé: assinatura da marca e "Mapa de Partida entregue em [data]".

## Tela misteriosa e prévia velada

A tela misteriosa existe para gerar curiosidade e desejo de chegar ao Mapa da Travessia. Ela mostra que o segundo mapa existe, deixa ver a forma dele e esconde o conteúdo. Ela aparece em dois lugares com o mesmo texto: como tela no app e como bloco escuro no pé da página 2 do Mapa de Partida.

**Quando aparece no app:** logo depois da revelação do tipo, antes de abrir o PDF do Mapa de Partida. Depois fica fixa na área do cliente, com o contador atualizado, até o dia 182.

**Conteúdo, nesta ordem:**

1. Linha de contexto: "[Nome], o seu Mapa de Partida está pronto."
2. Título: "Mas existe um segundo mapa."
3. A curva de seis meses em silhueta: linha pontilhada com seis marcos fechados, cada um com "?". Nenhum dado real aparece.
4. Selo com cadeado: "Abre em [N] dias" no app; "Abre em [data]" no PDF.
5. O que ele vai revelar, em até seis linhas: os seus vales e picos mês a mês, o que cada desafio ensinou, a sua asa (com as duas opções do tipo e ponto de interrogação), o seu subtipo (com os três nomes do tipo e ponto de interrogação), quem caminhou com você e a frase que você ainda vai dizer.
6. Frase de fechamento, fixa: "Ele só existe se você caminhar." (no PDF, antes dela: "Ele não pode ser impresso hoje.")
7. No app: botão principal "Começar a travessia" e link secundário "Ver meu Mapa de Partida".

**Regras:**

- Visual escuro (preto profundo e dourado envelhecido), diferente do resto do mapa, para parecer um lugar ainda fechado.
- Nunca revelar asa ou subtipo antes do tempo. Sobre o tipo, usar a frase oficial: "Se você foi 100% honesto nas respostas, o seu tipo não muda. O que muda é o quanto você se reconhece nele."
- Sem urgência falsa, contagem regressiva de oferta ou promessa de resultado. O desejo vem do mistério, não da pressão.
- Se a pessoa pausar a jornada, o contador para e a tela diz "Pausado. Volte quando quiser: o mapa espera por você".

## Mapa da Travessia

**Gatilho:** dia 182 da jornada, com os dados obrigatórios completos. O agente monta um rascunho, a pessoa revisa e aprova (seção de aprovação) e só então o PDF final é gerado. Se faltarem dados, a entrega espera e o agente conduz as reflexões que faltam.

**Título:** "[Nome], da [armadura] à [virtude]" na página 1 (ex.: "Ana, da névoa à ação") e "O que mudou em você" na página 2.

### Página 1: a sua travessia

1. **Abertura.** Período exato (data de início e de fim), o tipo e uma frase: "Este mapa foi desenhado com o que você viveu, contou e percebeu." Símbolo pequeno no canto com a linha de crescimento cheia, já percorrida.
2. **A curva da travessia.** Linha de seis meses com o ponto de chegada e pelo menos 3 vales (desafios, cor escura) e 3 picos (alegrias, dourado), numerados em ordem cronológica, cada um com um título curto de até 5 palavras. A altura do ponto segue a intensidade que ela deu no registro. Linha tracejada de referência: "o dia a dia". Eixo com os meses.
3. **Os vales e o que eles ensinaram / Os picos e o que você conquistou.** Duas colunas, com o mesmo número da curva. Cada item: mês e título em negrito, uma ou duas frases do que aconteceu (com nomes das pessoas) e "O que ficou:" com o aprendizado nas palavras dela.
4. **A armadura ficou mais curta.** Três momentos (início, meio, fim) mostrando quanto tempo ela levava para perceber o sinal de alerta: de "dias depois" para "no mesmo dia" para "no momento", conforme os registros.
5. **Suas palavras.** Uma frase literal marcante, com o mês em que foi dita. Ela escolhe a frase na aprovação.

### Página 2: o que mudou em você

1. **O que o seu Mapa de Partida guardava.** Bloco escuro, o mesmo visual da tela misteriosa, agora aberto: o tipo confirmado por ela (com uma frase dela), a asa que mais apareceu e o subtipo que mais apareceu, cada um com uma linha explicando onde apareceu. Se asa ou subtipo não ficaram claros, escrever "ainda em observação" em vez de adivinhar.
2. **Antes e depois, nos lugares da sua vida.** Tabela com as mesmas áreas do Mapa de Partida: área, como era no início, como está agora. Só mudanças que ela relatou.
3. **Onde você passou o seu tempo.** Duas barras empilhadas (mês 1 e mês 6) com a proporção de semanas em cada estado da armadura, a partir dos registros semanais.
4. **A direção do seu crescimento.** O símbolo grande com as setas, explicado na próxima seção, mais o texto sobre a integração do tipo e os momentos da jornada em que ela foi à parte saudável do tipo de crescimento.
5. **Da sua carta e a pergunta que agora é sua.** Um trecho da carta dela para a pessoa que ela era no início, a linha "Quem caminhou com você" com os nomes, e a pergunta central do tipo com a frase: "Ela não precisa mais do Guia para ser feita. Só de você."
6. **A próxima travessia.** Uma linha com o próximo passo de crescimento, normalmente cultivar a outra asa (Documento Mestre, módulo 13).

Rodapé: assinatura da marca e "Mapa da Travessia entregue em [data]".

## O símbolo e as setas

No Eneagrama, cada tipo cresce indo em direção à parte saudável de outro tipo (integração) e, sob estresse, vai à parte difícil de outro (desintegração). O mapa precisa mostrar isso com setas no símbolo, não só em texto. Fonte: Riso & Hudson e Documento Mestre, módulo 14.

**Como desenhar o símbolo:**

- Círculo com os 9 pontos numerados, o 9 no topo, seguindo no sentido horário de 1 a 8. Triângulo 3-6-9 e hexágono 1-4-2-8-5-7 em linha fina e clara.
- O ponto do tipo da pessoa em destaque (preto, maior).
- **Seta de crescimento:** do tipo dela para o tipo de integração, em dourado, grossa, com ponta de seta e a palavra "crescimento" ao longo da linha. No Mapa de Partida ela é pontilhada (caminho a percorrer); no Mapa da Travessia, cheia (caminho feito).
- **Seta de estresse:** do tipo dela para o tipo de desintegração, escura e pontilhada, mais fina, com ponta de seta e a palavra "estresse".
- Ao lado do símbolo grande (Travessia p2): o texto explicando a regra, o que o tipo dela ganha ao crescer, os momentos da jornada em que ela foi para lá, e a fileira com a seta de crescimento dos nove tipos, com a do tipo dela em destaque.

**Tabela de referência por tipo:**

| Tipo             | Armadura              | Virtude      | Crescimento (vai a) | O que ganha ao crescer                         | Estresse (vai a) | Pergunta central                                                          |
| ---------------- | --------------------- | ------------ | ------------------- | ---------------------------------------------- | ---------------- | ------------------------------------------------------------------------- |
| 1 Reformador     | Fiscal interno        | Serenidade   | 7                   | Leveza, alegria, sobriedade                    | 4                | Estou buscando perfeição ou integridade? Qual a diferença para mim agora? |
| 2 Ajudador       | Caderninho de favores | Humildade    | 4                   | Contato com as próprias emoções e necessidades | 8                | O que eu preciso, quero e sinto agora, sem filtrar pelos outros?          |
| 3 Realizador     | Holofote              | Veracidade   | 6                   | Coragem, lealdade, compromisso com o grupo     | 9                | Quem sou eu quando ninguém está olhando?                                  |
| 4 Individualista | Nuvem de chuva        | Equanimidade | 1                   | Disciplina, serenidade e ação                  | 2                | O que eu tenho que é genuinamente valioso agora, neste momento?           |
| 5 Investigador   | Castelo de livros     | Desapego     | 8                   | Presença, inocência, ação no mundo             | 7                | O que acontece se eu compartilhar isso: tempo, energia, conhecimento?     |
| 6 Leal           | Radar                 | Coragem      | 9                   | Paz, confiança, diligência                     | 3                | Este medo é real e presente, ou estou projetando um cenário futuro?       |
| 7 Entusiasta     | Porta de saída        | Sobriedade   | 5                   | Foco, profundidade, liberdade sem fuga         | 1                | O que estou evitando sentir agora ao manter esse ritmo?                   |
| 8 Desafiador     | Guarda alta           | Inocência    | 2                   | Cuidado, ternura, humildade                    | 5                | O que eu precisaria sentir se baixasse a guarda agora?                    |
| 9 Pacificador    | Névoa                 | Ação certa   | 3                   | Veracidade, vitalidade, metas próprias         | 6                | O que EU quero realmente, não o que os outros querem de mim?              |

Asas e subtipos de cada tipo, para a prévia velada e para a revelação na Travessia: Documento Mestre, módulos 13 e 15, e Mapa das Nove Armaduras.

## Aprovação, formato e impressão

### Aprovação do Mapa da Travessia

1. No dia 175, o agente avisa que o mapa está sendo desenhado e pede para ela escolher a frase de "Suas palavras" entre três opções dela.
2. No dia 180, ela recebe o rascunho em tela, com cada bloco editável ou removível. Ela pode tirar qualquer vale, pessoa ou frase.
3. Ela aprova com um botão "Aprovar meu mapa". Sem aprovação, nada é impresso.
4. No dia 182, o PDF final é gerado e entregue.
5. Antes de citar outra pessoa pelo nome, o mapa pergunta se ela quer manter o nome. Se não, usa o papel ("seu marido", "sua coordenadora").

O Mapa de Partida não precisa de aprovação prévia, mas a pessoa pode pedir correção pelo chat e recebe uma nova versão.

### Formato e design

| Item           | Especificação                                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tamanho        | A3 retrato (297 × 420 mm), em PDF; também deve funcionar reduzido para A4                                                                                                                                          |
| Páginas        | Partida: 2. Travessia: 2. Cada página é uma composição fixa, sem texto que quebre para a próxima                                                                                                                   |
| Margens        | Moldura fina a 24 px da borda; conteúdo a pelo menos 64 px (cerca de 17 mm) da borda                                                                                                                               |
| Cores          | Papel creme #F6F1E7, texto quase preto #1C1F22, dourado envelhecido #7A5A1E (texto e picos), azul ardósia #2F3B45 (vales e estresse), painéis #ECE5D6, linhas #C9BFAE. Blocos escuros: #141414 com dourado #D4B26A |
| Tipografia     | Títulos em Fraunces (serifa), texto em Inter. Corpo mínimo de 14 px no A3 (cerca de 11 pt); nada menor que 11 px                                                                                                   |
| Assinatura     | "The Self Map · Autoconhecimento como competência para viver" no rodapé de todas as páginas                                                                                                                        |
| Tela no app    | 390 × 844, fundo #141414, botão dourado com no mínimo 44 px de altura                                                                                                                                              |
| Acessibilidade | Contraste de pelo menos 4,5:1 no texto; vales e picos também se diferenciam por posição e número, não só por cor; o mapa precisa ser legível em preto e branco                                                     |

### Impressão

- O PDF é entregue pronto para impressão doméstica ou em gráfica, sem marcas de corte.
- Recomendação na entrega: papel fosco de 180 a 250 g/m², moldura A3. A página 1 do Mapa da Travessia é a que vai para a parede; a página 2 pode ir atrás da moldura ou num caderno.
- Nome do arquivo: `mapa-de-partida-[nome]-[aaaa-mm-dd].pdf` e `mapa-da-travessia-[nome]-[aaaa-mm-dd].pdf`.

## Checklist antes de entregar

- [ ] Nenhuma frase diz "você é o Tipo X" no Mapa de Partida; aparece "não é um veredito, é um ponto de partida".
- [ ] Todo bloco tem um fato da vida da pessoa; nenhum texto serviria para outra pessoa do mesmo tipo.
- [ ] Frases entre aspas são literais dela.
- [ ] As setas do símbolo têm ponta, cor e rótulo certos para o tipo (tabela acima).
- [ ] Nenhuma palavra proibida: "ferida", "mito", "diagnóstico" (exceto em "não é um diagnóstico").
- [ ] Nada sensível na parede: saúde, crise, valores de dinheiro, terceiros descritos de forma negativa.
- [ ] Asa e subtipo: nunca revelados na prévia; na Travessia, só se confirmados por ela, senão "ainda em observação".
- [ ] Travessia aprovada pela pessoa antes de gerar o PDF.
- [ ] Texto cabe na página, sem cortar e sem sobrepor; legível impresso em preto e branco.
- [ ] Rodapé com a assinatura e a data de entrega.

## Referências

- Exemplo pronto com a persona fictícia Ana (Tipo 9): Mapa de Partida, Mapa da Travessia e tela misteriosa, e o quadro editável "Mapas The Self" (https://claude.ai/artifact/H8kAHMj8awSs5qHUxxLKEB).
- Documento Mestre do Curso de Eneagrama v3.1: ficha por tipo, sinal de alerta, pergunta central, Observador Interno, asas, setas e subtipos.
- Mapa das Nove Armaduras: armaduras, três estados, dinheiro, relações e trabalho por tipo, tom de cada tipo e regras de conduta.
- Propósito do agente The Self Map: autonomia da pessoa e passagem da armadura para a virtude.
- Riso & Hudson, _A Sabedoria do Eneagrama_; Beatrice Chestnut, _The Complete Enneagram_; Claudio Naranjo, _Caráter e Neurose_.
