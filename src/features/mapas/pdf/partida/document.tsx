import { Document } from "@react-pdf/renderer";
import type { PartidaData } from "@/features/mapas/pdf/partida-data";
import { PartidaPageOne } from "@/features/mapas/pdf/partida/page-one";
import { PartidaPageTwo } from "@/features/mapas/pdf/partida/page-two";

type Props = { data: PartidaData };

export function PartidaDocument({ data }: Props) {
  return (
    <Document
      language="pt-BR"
      title={`${data.name}, o seu ponto de partida`}
      author="The Self Map"
      creator="The Self Map"
      producer="The Self Map"
      subject="Mapa de Partida"
    >
      <PartidaPageOne data={data} />
      <PartidaPageTwo data={data} />
    </Document>
  );
}
