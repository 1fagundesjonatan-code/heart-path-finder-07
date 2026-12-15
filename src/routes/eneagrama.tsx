import { createFileRoute } from "@tanstack/react-router";
import { EnneagramTest } from "@/features/eneagrama";

const TITLE = "Mapa Inicial — Teste de Eneagrama gratuito | The Self Map";
const DESCRIPTION =
  "Descubra as motivações que fazem você reagir do jeito que reage. 162 afirmações, resultado com seu tipo, sua armadura, asas e caminho de crescimento. Gratuito.";

export const Route = createFileRoute("/eneagrama")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
    ],
  }),
  component: EnneagramTest,
});
