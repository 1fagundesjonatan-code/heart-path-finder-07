---
titulo: Revisão das formas femininas das fichas
versao: 2026-12-v2
status: para revisão do Jonatan
---

# Revisão das formas femininas

O Mapa de Partida e o da Travessia usam a forma masculina ou feminina conforme a pessoa (decisão do Jonatan). As formas femininas abaixo foram escritas pelo dev e precisam da sua revisão. A coluna "Masculino" é o texto das fichas, sem alteração.

**Fonte de verdade:** os arquivos `src/features/mapas/reference/types/type-N.ts`. Se algum texto mudar aqui, o ajuste vai para esses arquivos e sobe o `REFERENCE_VERSION`.

**Total:** 75 campos com forma feminina nos 9 tipos.

## O que entrou e o que ficou de fora

- **Entrou:** cartões (termo e linha), texto das setas, bandeira vermelha, três estados, descrição das asas e práticas, quando o texto muda com o gênero. Campo que não muda continua string única e não aparece aqui.
- **Ficou de fora:** descrição dos subtipos e "Como falar" (faça, evite, frases do tipo). São material de contexto do gerador de texto, descrevem o arquétipo em terceira pessoa e não são impressos como estão. O texto impresso da Travessia é gerado já no gênero da pessoa.
- **Animais flexionam (aprovado):** "camaleão" virou "camaleoa" (Tipo 3) e "Urso" virou "Ursa" (asa 8w9).
- **Pontuação corrigida (v2):** a pontuação estranha das fichas ("?.", barra invertida em "juntemo-nos!", aspa sem fechar na prática 5 do Tipo 1) foi limpa nas formas m e f, sem mudar palavras.

## Tipo 1 · O Reformador

| Campo | Masculino | Feminino |
| --- | --- | --- |
| Cartão Desejo fundamental (linha) | Ser bom, íntegro, correto | Ser boa, íntegra, correta |
| Cartão Medo fundamental (termo) | Ser mau, corrupto, malvado ou falho | Ser má, corrupta, malvada ou falha |
| Cartão Medo fundamental (linha) | Ser mau, corrupto, defeituoso | Ser má, corrupta, defeituosa |
| Seta de estresse (texto) | sente-se incompreendido, cai em melancolia e autopiedade, "ninguém faz o que eu faço". Afunda na melancolia, a autocobrança se intensifica. A rigidez aumenta e a autocrítica torna-se paralisante. | sente-se incompreendida, cai em melancolia e autopiedade, "ninguém faz o que eu faço". Afunda na melancolia, a autocobrança se intensifica. A rigidez aumenta e a autocrítica torna-se paralisante. |
| Estado: no comando | intolerante, punitivo, obsessivo com o erro alheio e próprio, pode ser cruel em nome do certo. | intolerante, punitiva, obsessiva com o erro alheio e próprio, pode ser cruel em nome do certo. |
| Estado: no automático | organizado, crítico, tenso, "deveria" o tempo todo, raiva que vaza em sarcasmo. | organizada, crítica, tensa, "deveria" o tempo todo, raiva que vaza em sarcasmo. |
| Estado: consciente | sábio, sereno, ético sem rigidez; aceita a imperfeição e inspira pelo exemplo. | sábia, serena, ética sem rigidez; aceita a imperfeição e inspira pelo exemplo. |
| Asa 1 (descrição) | Mais contido, idealista. | Mais contida, idealista. |
| Asa 2 (descrição) | Mais caloroso, militante. | Mais calorosa, militante. |

## Tipo 2 · O Ajudador

| Campo | Masculino | Feminino |
| --- | --- | --- |
| Cartão Armadura (linha) | O caderninho de favores que ninguém vê, onde ele anota o que deu e o que não voltou. | O caderninho de favores que ninguém vê, onde ela anota o que deu e o que não voltou. |
| Cartão Desejo fundamental (termo) | Ser amado | Ser amada |
| Cartão Desejo fundamental (linha) | Ser amado, querido, indispensável | Ser amada, querida, indispensável |
| Cartão Medo fundamental (termo) | Não merecer ser amado | Não merecer ser amada |
| Seta de crescimento (texto) | entra em contato com os próprios sentimentos e necessidades; cuida sem perder a si mesmo. Prioriza as próprias necessidades com disciplina interna. Percebe e cuida de si mesmo com autenticidade. Do orgulho à humildade genuína. | entra em contato com os próprios sentimentos e necessidades; cuida sem perder a si mesma. Prioriza as próprias necessidades com disciplina interna. Percebe e cuida de si mesma com autenticidade. Do orgulho à humildade genuína. |
| Seta de estresse (texto) | passa a exigir, controlar e cobrar com agressividade; "agora chega". Esquece as próprias necessidades, afunda na carência. Abandona seus ideais e projetos, tornando-se exigente e manipulador. | passa a exigir, controlar e cobrar com agressividade; "agora chega". Esquece as próprias necessidades, afunda na carência. Abandona seus ideais e projetos, tornando-se exigente e manipuladora. |
| Estado: no comando | manipulador, vitimista, controla pela culpa ("depois de tudo que fiz por você"). | manipuladora, vitimista, controla pela culpa ("depois de tudo que fiz por você"). |
| Estado: no automático | prestativo demais, lisonjeiro, precisa ser necessário, esgota-se. | prestativa demais, lisonjeira, precisa ser necessária, esgota-se. |
| Asa 1 (descrição) | Servidor, mais moralista. | Servidora, mais moralista. |
| Asa 2 (descrição) | Anfitrião, mais social e charmoso. | Anfitriã, mais social e charmosa. |

## Tipo 3 · O Realizador

| Campo | Masculino | Feminino |
| --- | --- | --- |
| Cartão Desejo fundamental (linha) | Ser visto; ter valor, ser bem-sucedido e admirado | Ser vista; ter valor, ser bem-sucedida e admirada |
| Cartão Defesa (linha) | Camaleão; vira o personagem que o ambiente premia | Camaleoa; vira a personagem que o ambiente premia |
| Seta de estresse (texto) | desliga, procrastina, entra em modo automático e anestesiado (séries, celular). Relações frias, burocráticas, interesseiras. Dificuldade de sentir os próprios sentimentos. Dissociação e apatia. | desliga, procrastina, entra em modo automático e anestesiada (séries, celular). Relações frias, burocráticas, interesseiras. Dificuldade de sentir os próprios sentimentos. Dissociação e apatia. |
| Estado: no automático | workaholic, camaleão, mede o próprio valor por métricas e curtidas. | workaholic, camaleoa, mede o próprio valor por métricas e curtidas. |
| Estado: consciente | autêntico, inspira de verdade, usa o talento a serviço dos outros, aceita ser comum. | autêntica, inspira de verdade, usa o talento a serviço dos outros, aceita ser comum. |
| Asa 1 (descrição) | Encantador, voltado a pessoas. | Encantadora, voltada a pessoas. |
| Asa 2 (descrição) | Profissional, mais reservado e intenso. | Profissional, mais reservada e intensa. |
| Prática 1 | Detecte quando 'aciona' a própria imagem em vez de agir com autenticidade: mesmo quando está sozinho. | Detecte quando 'aciona' a própria imagem em vez de agir com autenticidade: mesmo quando está sozinha. |

## Tipo 4 · O Individualista

| Campo | Masculino | Feminino |
| --- | --- | --- |
| Cartão Desejo fundamental (linha) | Ser autêntico, ter uma identidade própria e significativa | Ser autêntica, ter uma identidade própria e significativa |
| Cartão Medo fundamental (linha) | Não ter identidade, ser comum ou defeituoso | Não ter identidade, ser comum ou defeituosa |
| Seta de estresse (texto) | busca aprovação, fica carente e possessivo, se sacrifica para não ser abandonado. Ansia por vivenciar intensamente as emoções, acaba sufocado e afogado. Privilegia emoções e perde totalmente a objetividade. | busca aprovação, fica carente e possessiva, se sacrifica para não ser abandonada. Ansia por vivenciar intensamente as emoções, acaba sufocada e afogada. Privilegia emoções e perde totalmente a objetividade. |
| Estado: no comando | autodestrutivo, desesperançado, se afoga na própria dor e afasta quem tenta ajudar. | autodestrutiva, desesperançada, se afoga na própria dor e afasta quem tenta ajudar. |
| Estado: no automático | melancólico, comparativo, dramatiza, se sente à parte e incompreendido. | melancólica, comparativa, dramatiza, se sente à parte e incompreendida. |
| Estado: consciente | criativo, profundo, equânime; transforma dor em beleza e sentido para os outros. | criativa, profunda, equânime; transforma dor em beleza e sentido para os outros. |
| Asa 1 (descrição) | Mais expressivo e ambicioso. | Mais expressiva e ambiciosa. |
| Asa 2 (descrição) | Mais recluso e intelectual. | Mais reclusa e intelectual. |
| Prática 5 | Cultive a aceitação da realidade presente: o passado não define o futuro, e você não precisa ser resgatado. | Cultive a aceitação da realidade presente: o passado não define o futuro, e você não precisa ser resgatada. |

## Tipo 5 · O Investigador

| Campo | Masculino | Feminino |
| --- | --- | --- |
| Cartão Medo fundamental (linha) | Ser inútil, incapaz, invadido ou esgotado | Ser inútil, incapaz, invadida ou esgotada |
| Seta de estresse (texto) | fica disperso, pula de interesse em interesse, impaciente e agitado. Fica no vazio, perdendo a capacidade de deixar fluir sua energia afetiva. Torna-se errático, superficial e disperso. | fica dispersa, pula de interesse em interesse, impaciente e agitada. Fica no vazio, perdendo a capacidade de deixar fluir sua energia afetiva. Torna-se errática, superficial e dispersa. |
| Estado: no automático | observador distante, acumula informação, economiza energia social, adia a ação. | observadora distante, acumula informação, economiza energia social, adia a ação. |
| Estado: consciente | visionário, sábio, generoso com o que sabe, presente no mundo. | visionária, sábia, generosa com o que sabe, presente no mundo. |
| Asa 1 (descrição) | Iconoclasta, mais criativo. | Iconoclasta, mais criativa. |
| Asa 2 (descrição) | Solucionador, mais analítico e prático. | Solucionadora, mais analítica e prática. |

## Tipo 6 · O Leal

| Campo | Masculino | Feminino |
| --- | --- | --- |
| Cartão Medo fundamental (linha) | Ficar sem chão, sem apoio, desamparado | Ficar sem chão, sem apoio, desamparada |
| Seta de estresse (texto) | vira hiperativo e competitivo, se preocupa com a imagem, trabalha sem parar para se sentir seguro. Refém dos hábitos mentais que potencializam a insegurança. Na ânsia de se proteger, fica paralisado ou age de forma impulsiva. | vira hiperativa e competitiva, se preocupa com a imagem, trabalha sem parar para se sentir segura. Refém dos hábitos mentais que potencializam a insegurança. Na ânsia de se proteger, fica paralisada ou age de forma impulsiva. |
| Estado: no comando | paranoico, autodestrutivo ou agressivo contra "inimigos" imaginários; histeria e pânico. | paranoica, autodestrutiva ou agressiva contra "inimigos" imaginários; histeria e pânico. |
| Estado: no automático | ansioso, ambivalente, busca garantias, oscila entre obedecer e rebelar. | ansiosa, ambivalente, busca garantias, oscila entre obedecer e rebelar. |
| Estado: consciente | corajoso, confiável, autoconfiante, defensor dos outros e de causas justas. | corajosa, confiável, autoconfiante, defensora dos outros e de causas justas. |
| Asa 1 (descrição) | Defensor, mais analítico e reservado. | Defensora, mais analítica e reservada. |
| Asa 2 (descrição) | Companheiro, mais sociável e brincalhão. | Companheira, mais sociável e brincalhona. |

## Tipo 7 · O Entusiasta

| Campo | Masculino | Feminino |
| --- | --- | --- |
| Cartão Desejo fundamental (linha) | Ser feliz, satisfeito, livre | Ser feliz, satisfeita, livre |
| Cartão Medo fundamental (linha) | Dor, privação, ficar preso ou limitado | Dor, privação, ficar presa ou limitada |
| Seta de crescimento (texto) | aprofunda, fica quieto, foca em uma coisa só; encontra prazer em estar, não em fugir. Aprofunda-se em áreas específicas com foco e profundidade. Aprende a assimilar experiências completamente antes de partir para a próxima. | aprofunda, fica quieta, foca em uma coisa só; encontra prazer em estar, não em fugir. Aprofunda-se em áreas específicas com foco e profundidade. Aprende a assimilar experiências completamente antes de partir para a próxima. |
| Seta de estresse (texto) | fica crítico, impaciente, rígido e perfeccionista com os outros; irritação que não combina com a leveza habitual. Vira refém da ansiedade e da impulsividade. A racionalização alimenta a Gula. Torna-se crítico e rígido. | fica crítica, impaciente, rígida e perfeccionista com os outros; irritação que não combina com a leveza habitual. Vira refém da ansiedade e da impulsividade. A racionalização alimenta a Gula. Torna-se crítica e rígida. |
| Estado: no comando | impulsivo, excessivo, irresponsável; vícios e fuga maníaca da dor. | impulsiva, excessiva, irresponsável; vícios e fuga maníaca da dor. |
| Estado: no automático | disperso, acelerado, sempre planejando o próximo; evita o desconforto com racionalizações. | dispersa, acelerada, sempre planejando o próximo; evita o desconforto com racionalizações. |
| Estado: consciente | alegre e grato, profundo e focado; realiza o que sonha e espalha gratidão. | alegre e grata, profunda e focada; realiza o que sonha e espalha gratidão. |
| Asa 1 (descrição) | Animador, mais leal e brincalhão. | Animadora, mais leal e brincalhona. |
| Asa 2 (descrição) | Realista, mais ousado e assertivo. | Realista, mais ousada e assertiva. |
| Prática 1 | Quando agitado, pare e pergunte: 'o que está realmente acontecendo agora?': a velocidade mental é fuga. | Quando agitada, pare e pergunte: 'o que está realmente acontecendo agora?': a velocidade mental é fuga. |

## Tipo 8 · O Desafiador

| Campo | Masculino | Feminino |
| --- | --- | --- |
| Cartão Medo fundamental (termo) | Ser machucado ou controlado pelos outros | Ser machucada ou controlada pelos outros |
| Cartão Medo fundamental (linha) | Ser machucado, controlado, traído ou ficar vulnerável nas mãos dos outros | Ser machucada, controlada, traída ou ficar vulnerável nas mãos dos outros |
| Seta de estresse (texto) | se recolhe, se isola, fica calado e desconfiado; planeja em segredo. Vive na lógica da força, agressivo, nega a fraqueza. Fecha-se no isolamento intelectual, recusando qualquer vulnerabilidade. | se recolhe, se isola, fica calada e desconfiada; planeja em segredo. Vive na lógica da força, agressiva, nega a fraqueza. Fecha-se no isolamento intelectual, recusando qualquer vulnerabilidade. |
| Bandeira vermelha (uso interno) | Medo de que os outros estejam se voltando contra ele e queiram vingar-se. | Medo de que os outros estejam se voltando contra ela e queiram vingar-se. |
| Estado: no comando | tirânico, vingativo, destrutivo; acredita que o mundo é uma guerra. | tirânica, vingativa, destrutiva; acredita que o mundo é uma guerra. |
| Estado: no automático | dominador, confrontador, testa limites, nega o cansaço e a dor. | dominadora, confrontadora, testa limites, nega o cansaço e a dor. |
| Estado: consciente | magnânimo, protetor, corajoso; força com ternura, líder que empodera. | magnânima, protetora, corajosa; força com ternura, líder que empodera. |
| Asa 1 (descrição) | Independente, expansivo, impulsivo. | Independente, expansiva, impulsiva. |
| Asa 2 (descrição) | Urso, mais calmo e protetor. | Ursa, mais calma e protetora. |

## Tipo 9 · O Pacificador

| Campo | Masculino | Feminino |
| --- | --- | --- |
| Seta de estresse (texto) | ansioso, preocupado, desconfiado; oscila entre a dúvida e a reatividade. Estagnado no esquecimento de si. Anestesia a raiva, vive 'engolindo sapos' para evitar conflito a qualquer custo. | ansiosa, preocupada, desconfiada; oscila entre a dúvida e a reatividade. Estagnada no esquecimento de si. Anestesia a raiva, vive 'engolindo sapos' para evitar conflito a qualquer custo. |
| Bandeira vermelha (uso interno) | Medo de que a realidade o force a enfrentar seus problemas diretamente. | Medo de que a realidade a force a enfrentar seus problemas diretamente. |
| Estado: no comando | totalmente anestesiado, negligente consigo e com os outros, desconectado da realidade. | totalmente anestesiada, negligente consigo e com os outros, desconectada da realidade. |
| Estado: no automático | acomodado, conciliador demais, distraído, diz sim e faz não. | acomodada, conciliadora demais, distraída, diz sim e faz não. |
| Estado: consciente | presente, firme e sereno; mediador poderoso que também sabe o que quer. | presente, firme e serena; mediadora poderosa que também sabe o que quer. |
| Asa 1 (descrição) | Árbitro, mais firme e concreto. | Árbitra, mais firme e concreta. |
| Asa 2 (descrição) | Sonhador, mais idealista e organizado. | Sonhadora, mais idealista e organizada. |
