# ADR 0020: Conteúdo de referência dos nove tipos versionado no repositório, com setas derivadas da regra do símbolo

- Status: proposto (depende de o Jonatan entregar as fichas no formato do plano 10, seção 4)
- Data: 2026-12-17

## Contexto
Os mapas, a tela misteriosa e o Guia precisam da mesma ficha por tipo: armadura, desejo, medo, virtude, paixão, fixação, defesa, setas, sinal de alerta, pergunta central, três estados, asas, subtipos, tom "Como falar" e prática. Os textos vêm do Documento Mestre v3.1 e do Mapa das Nove Armaduras, que ainda não estão no repositório. Hoje existem `src/data/enneagram.ts` (itens do teste e `stressArrow`/`securityArrow` como texto) e, no plano 08, os "guias por tipo" do prompt do Guia (decisão D16 pendente).

## Decisão
1. **Arquivos TypeScript tipados, um por tipo**, em `src/features/journey/reference/types/type-<n>.ts` mais `shared.ts` (nomes oficiais, centros, vocabulário proibido), validados por um schema Zod em teste e em tempo de carga. Sem tabela no banco e sem tela de edição.
2. **Versão única** `REFERENCE_VERSION` (por exemplo `2026-12-v1`), gravada em cada versão de mapa. Mudar um texto sobe a versão por PR; mapas já gerados não mudam.
3. **Setas não são dado, são cálculo:** `arrows.ts` deriva crescimento e estresse da regra do símbolo (9 no topo; triângulo 3-6-9; hexágono 1-4-2-8-5-7, estresse no sentido listado e crescimento no inverso). Um teste confere os nove tipos contra a tabela da especificação e contra `src/data/enneagram.ts`. Conferido na redação deste plano: os nove batem.
4. **Quem edita:** o Jonatan é dono do texto e entrega no formato da seção 4 do plano; o `dev-fullstack` transcreve e abre PR; Jonatan e Samira aprovam o PR. Texto novo não entra sem os limites de tamanho do schema.
5. **Quem consome:** o gerador de mapas (injeta só a ficha do tipo da pessoa, cerca de 2 a 3 mil tokens), a tela misteriosa (asas e subtipos do tipo, sem revelar a dela) e o Guia (campo `tone` e `centralQuestion`). Os "guias por tipo" do prompt do Guia continuam separados (têm teto de caracteres próprio); um teste garante que `centralQuestion` e `tone` são a mesma string nos dois.

## Alternativas descartadas
| Alternativa | Por que não |
|---|---|
| Tabelas no Supabase com editor no admin | Conteúdo estável, revisado por PR, sem editor não técnico hoje; exige migration, RLS e tela; perde histórico por versão de mapa. Reavaliar se houver mais de uns 5 ajustes por mês feitos por não desenvolvedores |
| JSON solto lido em runtime | Sem tipos; erro de campo só aparece na geração |
| Arrow como campo digitado em cada tipo | Duplica `src/data/enneagram.ts` e pode divergir da imagem do símbolo |
| Reusar os guias do prompt do Guia como ficha | Têm limite de caracteres e outro propósito; a ficha é superconjunto |

## Consequências
- (+) Texto revisado por PR, testado, com rollback por git; mapa antigo continua reproduzível (`REFERENCE_VERSION`).
- (+) Setas sempre coerentes com o desenho.
- (-) Ajuste de texto exige deploy (aceito: a produção já publica da `main`).
- (-) Os textos do Documento Mestre e do Mapa das Nove Armaduras são pré-requisito de qualquer cliente real fora do Tipo 9 de exemplo.
