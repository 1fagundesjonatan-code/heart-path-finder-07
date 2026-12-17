import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { IntensityBars } from "@/features/mapas/pdf/components/intensity-bars";
import { Heading, Label } from "@/features/mapas/pdf/components/label";
import { PageFrame } from "@/features/mapas/pdf/components/page-frame";
import { SymbolSvg } from "@/features/mapas/pdf/components/symbol-svg";
import { formatLongDate } from "@/features/mapas/pdf/format";
import { rankIntensities, type PartidaData } from "@/features/mapas/pdf/partida-data";
import { capitalizeFirst, curlyQuotes } from "@/features/mapas/pdf/text";
import { COLORS, FONTS, SIZES } from "@/features/mapas/pdf/theme";
import {
  getLocalizedTypeReference,
  symbolGeometry,
  type LocalizedTypeReference,
} from "@/features/mapas/reference";

const SYMBOL_SIZE = 216;

const styles = StyleSheet.create({
  kicker: { marginBottom: 10 },
  opening: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  openingText: { flex: 1, maxWidth: 372, paddingTop: 10 },
  title: {
    fontFamily: FONTS.serif,
    fontWeight: 600,
    fontSize: SIZES.title,
    lineHeight: 1.06,
    marginBottom: 14,
  },
  intro: { fontSize: 12.5, lineHeight: 1.45, color: COLORS.slate },
  twoColumns: { flexDirection: "row", marginBottom: 16 },
  bars: { flex: 1.35, paddingRight: 30 },
  reading: { flex: 1, backgroundColor: COLORS.panel, padding: 18, borderRadius: 3 },
  readingLead: {
    fontFamily: FONTS.serif,
    fontSize: 17,
    lineHeight: 1.3,
    marginTop: 6,
    marginBottom: 10,
  },
  readingBody: { fontSize: SIZES.body, lineHeight: 1.45, marginBottom: 6 },
  caption: { fontSize: 9.5, color: COLORS.slate, marginBottom: 10 },
  typeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginTop: 4,
    marginBottom: 10,
  },
  typeTitle: { fontFamily: FONTS.serif, fontWeight: 600, fontSize: 24 },
  typeMeta: { fontSize: 12, color: COLORS.slate },
  cardRow: { flexDirection: "row", marginBottom: 8 },
  card: {
    flex: 1,
    marginRight: 10,
    padding: 11,
    borderTopWidth: 2,
    borderTopColor: COLORS.gold,
    backgroundColor: COLORS.panel,
    minHeight: 88,
  },
  cardLast: { marginRight: 0 },
  cardTerm: {
    fontFamily: FONTS.serif,
    fontWeight: 600,
    fontSize: 14,
    lineHeight: 1.15,
    marginTop: 4,
    marginBottom: 4,
  },
  cardNote: { fontSize: 9, color: COLORS.gold, marginTop: -2, marginBottom: 4 },
  cardLine: { fontSize: SIZES.bodySmall, lineHeight: 1.38, color: COLORS.slate },
  statesHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  statesNote: { fontSize: SIZES.bodySmall, color: COLORS.slate },
  statesRow: { flexDirection: "row" },
  state: { flex: 1, marginRight: 10, padding: 12, borderWidth: 0.75, borderColor: COLORS.line },
  stateActive: { borderWidth: 0.75, borderColor: COLORS.dark, backgroundColor: COLORS.dark },
  stateTextActive: { color: COLORS.darkText },
  stateHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  badge: {
    backgroundColor: COLORS.darkGold,
    color: COLORS.dark,
    fontSize: 8.5,
    fontWeight: 600,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 2,
  },
  stateText: { fontSize: SIZES.body, lineHeight: 1.42 },
  statesClose: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 1.4,
    fontFamily: FONTS.serif,
    fontStyle: "italic",
  },
});

type CardData = { label: string; term: string; note?: string; line: string };

function buildCards(ref: LocalizedTypeReference): CardData[] {
  const { cards, arrows } = ref;
  return [
    { label: "A armadura", term: cards.armor.term, line: cards.armor.line },
    { label: "Desejo fundamental", term: cards.desire.term, line: cards.desire.line },
    { label: "Medo fundamental", term: cards.fear.term, line: cards.fear.line },
    {
      label: "A virtude",
      term: cards.virtue.term,
      note: ref.virtueAlsoCalled ? `também chamada ${ref.virtueAlsoCalled}` : undefined,
      line: cards.virtue.line,
    },
    { label: "Paixão", term: cards.passion.term, line: cards.passion.line },
    { label: "Fixação", term: cards.fixation.term, line: cards.fixation.line },
    { label: "Defesa", term: cards.defense.term, line: cards.defense.line },
    {
      label: "As setas",
      term: `Cresce\u00A0no\u00A0${arrows.growth} · estresse\u00A0no\u00A0${arrows.stress}`,
      line: ref.arrowsGain,
    },
  ];
}

const STATE_LABELS = {
  command: "No comando",
  auto: "No automático",
  conscious: "Consciente",
} as const;

type Props = { data: PartidaData };

/** Nome curto mantém o título grande em 2 linhas; nome longo ganha coluna mais larga e fonte menor (a página não cresce). */
function titleLayoutFor(name: string): { fontSize: number; maxWidth: number } {
  if (name.length <= 10) return { fontSize: SIZES.title, maxWidth: 372 };
  if (name.length <= 16) return { fontSize: 40, maxWidth: 440 };
  return { fontSize: 32, maxWidth: 480 };
}

export function PartidaPageOne({ data }: Props) {
  const ref = getLocalizedTypeReference(data.type, data.gender);
  const titleLayout = titleLayoutFor(data.name);
  const ranking = rankIntensities(data.intensities);
  const [first, second, third] = ranking;
  const geometry = symbolGeometry(data.type, { size: SYMBOL_SIZE });
  const cards = buildCards(ref);
  const cardRows = [cards.slice(0, 4), cards.slice(4)];

  return (
    <PageFrame footerRight="Continua na página 2">
      <View style={styles.kicker}>
        <Label>The Self Map · Mapa de Partida · 1 de 2</Label>
      </View>

      <View style={styles.opening}>
        <View style={[styles.openingText, { maxWidth: titleLayout.maxWidth }]}>
          <Text style={[styles.title, { fontSize: titleLayout.fontSize }]}>
            {`${data.name}, o seu ponto de partida`}
          </Text>
          <Text style={styles.intro}>
            {`${formatLongDate(data.deliveredAt)}. Você respondeu as ${data.questionsAnswered} perguntas do Mapa Inicial. Este é o retrato de onde você começa: o padrão que mais apareceu, como ele funciona e para onde ele pode crescer.`}
          </Text>
        </View>
        <SymbolSvg geometry={geometry} />
      </View>

      <View style={styles.twoColumns}>
        <View style={styles.bars}>
          <Heading>O que o Mapa Inicial mostrou</Heading>
          <Text style={[styles.caption, { marginTop: 4 }]}>
            Intensidade de cada tipo, de 20 a 100. As barras não somam 100.
          </Text>
          <IntensityBars ranking={ranking} />
        </View>
        <View style={styles.reading}>
          <Label>Como ler este resultado</Label>
          <Text style={styles.readingLead}>
            {`O padrão do Tipo ${first.type} apareceu com mais força. O ${second.type} e o ${third.type} vêm logo atrás.`}
          </Text>
          <Text style={styles.readingBody}>Não é um veredito, é um ponto de partida.</Text>
          <Text style={styles.readingBody}>
            O Eneagrama é um mapa de autoconhecimento, não um diagnóstico. Quem confirma o tipo é
            você, observando a motivação por trás do que faz, e é isso que a travessia vai treinar.
          </Text>
        </View>
      </View>

      <View style={styles.typeHeader}>
        <Text style={styles.typeTitle}>{`Tipo ${ref.number} · ${ref.officialName}`}</Text>
        <Text style={styles.typeMeta}>{`${ref.animal} · ${ref.center}`}</Text>
      </View>
      {cardRows.map((row) => (
        <View key={row[0].label} style={styles.cardRow}>
          {row.map((card, index) => (
            <View
              key={card.label}
              style={index === row.length - 1 ? [styles.card, styles.cardLast] : styles.card}
            >
              <Label>{card.label}</Label>
              <Text style={styles.cardTerm}>{card.term}</Text>
              {card.note ? <Text style={styles.cardNote}>{card.note}</Text> : null}
              <Text style={styles.cardLine}>{curlyQuotes(card.line)}</Text>
            </View>
          ))}
        </View>
      ))}

      <View style={[styles.statesHeader, { marginTop: 6 }]}>
        <Heading>Os três estados da sua armadura</Heading>
        <Text style={styles.statesNote}>
          Ninguém vive num estado só. Eles mudam ao longo do dia.
        </Text>
      </View>
      <View style={styles.statesRow}>
        {(["command", "auto", "conscious"] as const).map((key, index) => {
          const active = data.state === key;
          return (
            <View
              key={key}
              style={[
                styles.state,
                active ? styles.stateActive : {},
                index === 2 ? { marginRight: 0 } : {},
              ]}
            >
              <View style={styles.stateHead}>
                <Label color={active ? COLORS.darkGold : undefined}>{STATE_LABELS[key]}</Label>
                {active ? <Text style={styles.badge}>você, hoje</Text> : null}
              </View>
              <Text style={active ? [styles.stateText, styles.stateTextActive] : styles.stateText}>
                {capitalizeFirst(ref.states[key])}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.statesClose}>
        A maioria das pessoas vive no automático. A travessia é o caminho do automático para o
        consciente, um momento de cada vez.
      </Text>
    </PageFrame>
  );
}
