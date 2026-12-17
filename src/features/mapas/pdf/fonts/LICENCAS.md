# Fontes embutidas nos PDFs dos mapas

Todas sob a SIL Open Font License 1.1 (texto completo em `OFL-Fraunces.txt` e `OFL-Inter.txt`). A licença permite uso comercial e embutir as fontes em documentos; as fontes não são vendidas isoladamente.

| Arquivo                                                                            | Origem                                                                     | Observação                                                                                                                                           |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Fraunces72pt-Regular.ttf`, `Fraunces72pt-SemiBold.ttf`, `Fraunces72pt-Italic.ttf` | github.com/undercasetype/Fraunces (`fonts/ttf`), Undercase Type            | TTF estático, instância 72pt                                                                                                                         |
| `Inter-400.ttf`, `Inter-600.ttf`                                                   | github.com/google/fonts (`ofl/inter`, Inter v4, The Inter Project Authors) | Instâncias estáticas (opsz 14, wght 400 e 600) geradas da fonte variável com `fonttools varLib.instancer`, porque o react-pdf não usa fonte variável |

Importadas com `?inline` (data URI) em `../fonts.ts`. Acrescentar peso ou estilo novo exige registrar em `fonts.ts` e conferir o tamanho do bundle.
