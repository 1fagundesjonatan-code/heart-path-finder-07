# ADR 0019: PDF A3 dos mapas gerado com `@react-pdf/renderer` no servidor, com composição fixa e arquivo cifrado

- Status: proposto (condicionado ao spike P0-a do plano 10; plano B documentado abaixo)
- Data: 2026-12-17

## Contexto
O Mapa de Partida e o Mapa da Travessia são PDFs A3 retrato de 2 páginas, cada página uma composição fixa (sem quebra), com Fraunces e Inter embutidas, símbolo com setas, curva de 6 meses, barras, paleta e regras de preto e branco da especificação. O PDF contém o conteúdo mais íntimo da pessoa, então o gerador não pode virar um terceiro operador de dados. A produção é TanStack Start + Nitro (preset `vercel`) na Vercel; o repositório já usa `unpdf` (leitura de PDF) e um binário nativo em função (`ffmpeg`).

## Decisão
1. **Biblioteca:** `@react-pdf/renderer` (`renderToBuffer`) dentro do nosso servidor, chamado por uma função Inngest. Página `size="A3"` (841,89 x 1190,55 pt, o mesmo tamanho dos PDFs de exemplo da Ana), `wrap={false}`, `Document language="pt-BR"` e título.
2. **Unidade:** o desenho da especificação está em px a 96 dpi (A3 = 1122 x 1587 px). Constante `PX = 0.75` converte para pt; moldura a 18 pt, conteúdo a 48 pt da borda, corpo mínimo 10,5 pt (14 px).
3. **Fontes:** Fraunces e Inter em TTF **estático** (nunca variável), embutidas no bundle como data URI (`?inline`), registradas com `Font.register`. A verificar no spike que o Nitro empacota e que o PDF final contém só os glifos usados (subset).
4. **Símbolo e curva em SVG gerado por função pura** (`symbolGeometry(type)`, `journeyCurve(points)`): círculo, triângulo, hexágono, pontos e setas saem de geometria. A ponta da seta é um `Polygon` calculado (o SVG do react-pdf não tem `marker`), e o rótulo "crescimento"/"estresse" é um `Text` rotacionado (não há `textPath`). A mesma função serve a tela do app e da web.
5. **Composição fixa por orçamento, não por medida em tempo de execução:** cada bloco de prosa tem teto de caracteres (schema Zod) calibrado no pior caso em fixtures; a verificação final é `pageCount === 2` e texto extraído com `unpdf` sem as palavras proibidas. Estourar o teto nunca vira terceira página: volta para reescrita do bloco.
6. **Arquivo cifrado e entregue pela nossa rota:** o PDF é cifrado com a DEK da pessoa (ADR 0013, AAD `journey_map_files:id:contact_id`) e guardado em bucket privado **sem nenhuma policy** (só `service_role`). O download é `GET /api/journey/maps/:id/file` (sessão do dono, decifra e devolve `Content-Disposition` com `mapa-de-partida-<nome>-<aaaa-mm-dd>.pdf`). Substitui a "URL assinada" da especificação: uma URL assinada entregaria o texto cifrado.
7. **Entrega:** app e web pela rota acima; WhatsApp como documento (a função decifra e envia pela Cloud API), só para número verificado (ADR 0022). Sem e-mail enquanto não houver serviço.
8. **Acessibilidade do arquivo:** o PDF é artefato de impressão (contraste, preto e branco, texto real selecionável, idioma pt-BR). O react-pdf **não gera PDF etiquetado (PDF/UA)**; o conteúdo equivalente fica acessível na própria tela do app (blocos renderizados), entrega posterior (P12).

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| Chromium headless (`@sparticuz/chromium` + `puppeteer-core`) | Fidelidade total ao HTML do quadro, mas o binário passa de 50 MB comprimido (cerca de 130 MB descompactado), cold start de segundos, 1 a 2 GB de memória, risco de empacotamento no Nitro, versão a fixar e HTML com texto da pessoa dentro de um navegador. Fica como **plano B** (variante `-min` com o binário em um pacote remoto) |
| Serviço externo de PDF (Browserless, Gotenberg em outro host, API de HTML para PDF) | Novo operador recebendo o conteúdo mais íntimo, custo fixo, sem ganho |
| `pdf-lib`/`pdfkit` direto | Layout à mão; o react-pdf já usa pdfkit por baixo e traz flexbox |
| Gerar no navegador do cliente | Fontes e resultado variam por aparelho; verificação de regras não é confiável no cliente |

## Gatilho para o plano B
Se no spike P0-a qualquer um destes falhar: (a) seta e rótulo rotacionado legíveis em preto e branco; (b) Fraunces e Inter embutidas e subset; (c) página 1 da Ana reproduzida sem diferença que o `ux-designer` rejeite; (d) tempo de geração acima de 15 s ou bundle acima do limite da função. Então migrar a camada `pdf/` para Chromium sem mexer em domínio, schema nem geometria (a geometria é SVG puro e vira HTML).

## Consequências
- (+) Sem binário nem navegador; testável em Vitest (render, contagem de páginas, texto); deploy pequeno; nenhum operador novo.
- (+) Prosa gerada nunca passa por HTML (sem XSS).
- (-) Layout reescrito em primitivas do react-pdf (sem CSS grid, sombra, `marker`, `textPath`); os artboards são só referência visual.
- (-) Sem PDF etiquetado.
- (-) Arquivo cifrado exige rota própria (limite de corpo de resposta da função, a verificar; os PDFs de exemplo têm cerca de 0,5 MB).
