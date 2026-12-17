import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { Heading, Label } from "@/features/mapas/pdf/components/label";
import { PageFrame } from "@/features/mapas/pdf/components/page-frame";
import { VeiledPreview } from "@/features/mapas/pdf/components/veiled-preview";
import { formatLongDate } from "@/features/mapas/pdf/format";
import { AREA_KEYS, AREA_LABELS, type PartidaData } from "@/features/mapas/pdf/partida-data";
import { curlyQuotes, lowerFirst, stripFinalPeriod } from "@/features/mapas/pdf/text";
import { COLORS, FONTS, SIZES } from "@/features/mapas/pdf/theme";
import { FIXED_VIRTUE_PATH_PHRASE, getLocalizedTypeReference } from "@/features/mapas/reference";

const styles = StyleSheet.create({
  sections: { flex: 1, justifyContent: "space-between" },
  kicker: { marginBottom: 12 },
  title: {
    fontFamily: FONTS.serif,
    fontWeight: 600,
    fontSize: 46,
    lineHeight: 1.05,
    marginBottom: 14,
  },
  voiceRow: { flexDirection: "row", marginBottom: 20 },
  voice: { flex: 1, marginRight: 20 },
  voiceLast: { flex: 1 },
  quote: {
    fontFamily: FONTS.serif,
    fontStyle: "italic",
    fontSize: 19,
    lineHeight: 1.3,
    marginTop: 6,
  },
  goal: { fontFamily: FONTS.serif, fontSize: 19, lineHeight: 1.3, marginTop: 6 },
  areasRow: { flexDirection: "row", marginTop: 8, marginBottom: 20 },
  area: {
    flex: 1,
    marginRight: 10,
    padding: 15,
    backgroundColor: COLORS.panel,
    borderTopWidth: 2,
    borderTopColor: COLORS.slate,
  },
  areaText: { fontSize: 12, lineHeight: 1.45, marginTop: 6 },
  practiceNote: { fontSize: SIZES.bodySmall, color: COLORS.slate, marginTop: 3, marginBottom: 10 },
  alert: {
    flexDirection: "row",
    alignItems: "center",
    borderLeftWidth: 3,
    borderLeftColor: COLORS.gold,
    paddingLeft: 12,
    marginBottom: 12,
  },
  alertText: { flex: 1, fontSize: 12, lineHeight: 1.4, marginLeft: 12 },
  moves: { flexDirection: "row", marginBottom: 12 },
  move: { flex: 1, marginRight: 10, padding: 12, borderWidth: 0.75, borderColor: COLORS.line },
  moveTitle: { fontFamily: FONTS.serif, fontWeight: 600, fontSize: 15, marginBottom: 3 },
  moveText: { fontSize: 11.5, lineHeight: 1.4 },
  rhythmRow: { flexDirection: "row", marginBottom: 8 },
  rhythm: { flex: 1, marginRight: 20 },
  rhythmText: { fontSize: 11.5, lineHeight: 1.45, marginTop: 3 },
  phrase: {
    fontFamily: FONTS.serif,
    fontStyle: "italic",
    fontSize: 12,
    color: COLORS.gold,
    marginBottom: 14,
  },
});

type Props = { data: PartidaData };

export function PartidaPageTwo({ data }: Props) {
  const ref = getLocalizedTypeReference(data.type, data.gender);
  const armor = lowerFirst(ref.cards.armor.term);
  const virtue = ref.cards.virtue.term.toLowerCase();

  return (
    <PageFrame footerRight={`Mapa de Partida entregue em ${formatLongDate(data.deliveredAt)}`}>
      <View style={styles.sections}>
        <View>
          <View style={styles.kicker}>
            <Label>The Self Map · Mapa de Partida · 2 de 2</Label>
          </View>
          <Text style={styles.title}>Para onde você vai</Text>
        </View>

        <View style={styles.voiceRow}>
          <View style={styles.voice}>
            <Label>Onde você está hoje, nas suas palavras</Label>
            <Text style={styles.quote}>{`“${stripFinalPeriod(data.quote)}.”`}</Text>
          </View>
          <View style={styles.voiceLast}>
            <Label>O seu objetivo para os seis meses</Label>
            <Text style={styles.goal}>{data.goal}</Text>
          </View>
        </View>

        <View>
          <Heading>{`Onde ${armor} aparece na sua vida`}</Heading>
          <View style={styles.areasRow}>
            {AREA_KEYS.map((key, index) => (
              <View
                key={key}
                style={
                  index === AREA_KEYS.length - 1 ? [styles.area, { marginRight: 0 }] : styles.area
                }
              >
                <Label color={COLORS.slate}>{AREA_LABELS[key]}</Label>
                <Text style={styles.areaText}>{data.areas[key]}</Text>
              </View>
            ))}
          </View>
        </View>

        <View>
          <Heading>A prática: o Observador Interno</Heading>
          <Text
            style={styles.practiceNote}
          >{`Três movimentos, no momento em que ${armor} chega.`}</Text>
          <View style={styles.alert}>
            <Label>Seu sinal de alerta</Label>
            <Text
              style={styles.alertText}
            >{`${curlyQuotes(stripFinalPeriod(ref.alertSignal))}. ${data.alertPersonal}`}</Text>
          </View>
          <View style={styles.moves}>
            <View style={styles.move}>
              <Text style={styles.moveTitle}>1. Observar</Text>
              <Text
                style={styles.moveText}
              >{`Pegar-se no ato, sem julgamento: “olha ${armor} chegando”.`}</Text>
            </View>
            <View style={styles.move}>
              <Text style={styles.moveTitle}>2. Questionar</Text>
              <Text
                style={styles.moveText}
              >{`Fazer a pergunta central: ${lowerFirst(ref.centralQuestion)}`}</Text>
            </View>
            <View style={[styles.move, { marginRight: 0 }]}>
              <Text style={styles.moveTitle}>3. Desenvolver</Text>
              <Text style={styles.moveText}>
                {`Dar um passo pequeno de ${virtue}. A percepção abre a escolha; a escolha transforma.`}
              </Text>
            </View>
          </View>
        </View>

        <View>
          <View style={styles.rhythmRow}>
            <View style={styles.rhythm}>
              <Label>O ritmo de cada semana</Label>
              <Text style={styles.rhythmText}>
                Uma reflexão com o Guia The Self, por texto ou áudio. Uma prática no dia a dia. Um
                registro: foi vale ou foi pico?
              </Text>
            </View>
            <View style={[styles.rhythm, { marginRight: 0 }]}>
              <Label>Seus três primeiros passos</Label>
              <Text style={styles.rhythmText}>
                {data.firstSteps.map((step) => stripFinalPeriod(step)).join(". ") + "."}
              </Text>
            </View>
          </View>
          <Text style={styles.phrase}>{FIXED_VIRTUE_PATH_PHRASE}</Text>
        </View>

        <VeiledPreview type={data.type} opensAt={data.opensAt} />
      </View>
    </PageFrame>
  );
}
