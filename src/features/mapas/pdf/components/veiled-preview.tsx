import {
  Circle,
  G,
  Path,
  Rect,
  StyleSheet,
  Svg,
  Text as SvgText,
  Text,
  View,
} from "@react-pdf/renderer";
import { journeyCurve } from "@/features/mapas/geometry/journey-curve";
import { formatLongDate } from "@/features/mapas/pdf/format";
import { COLORS, FONTS } from "@/features/mapas/pdf/theme";
import { getTypeReference, type TypeNumber } from "@/features/mapas/reference";

/** Silhueta fixa: nenhum dado real da pessoa aparece na prévia velada. */
const SILHOUETTE = [0.5, 0.12, 0.72, 0.18, 0.86, 0.5] as const;
const CURVE_WIDTH = 692;
const CURVE_HEIGHT = 80;

const styles = StyleSheet.create({
  block: { backgroundColor: COLORS.dark, padding: 18, borderRadius: 3 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: {
    fontSize: 8.5,
    fontWeight: 600,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: COLORS.darkGold,
  },
  title: {
    fontFamily: FONTS.serif,
    fontWeight: 600,
    fontSize: 26,
    color: COLORS.darkText,
    marginTop: 2,
  },
  seal: { flexDirection: "row", alignItems: "center" },
  sealText: { fontSize: 12, fontWeight: 600, color: COLORS.darkGold, marginLeft: 7 },
  items: { flexDirection: "row", marginTop: 8 },
  item: { flex: 1, paddingRight: 14 },
  itemText: { fontSize: 11, lineHeight: 1.4, color: COLORS.darkText, marginBottom: 6 },
  closing: {
    marginTop: 8,
    fontFamily: FONTS.serif,
    fontStyle: "italic",
    fontSize: 14,
    color: COLORS.darkGold,
  },
});

function Lock() {
  return (
    <Svg width={16} height={20}>
      <Path d="M4 9 V6 A4 4 0 0 1 12 6 V9" stroke={COLORS.darkGold} strokeWidth={1.8} fill="none" />
      <Rect x={1.5} y={9} width={13} height={9.5} rx={1.5} fill={COLORS.darkGold} />
    </Svg>
  );
}

function SilhouetteCurve() {
  const curve = journeyCurve(SILHOUETTE, {
    width: CURVE_WIDTH,
    height: CURVE_HEIGHT,
    paddingX: 22,
    paddingY: 16,
  });
  return (
    <Svg width={CURVE_WIDTH} height={CURVE_HEIGHT + 14}>
      <Path
        d={curve.path}
        stroke={COLORS.darkGold}
        strokeWidth={1.6}
        strokeDasharray="0.1 5"
        strokeLinecap="round"
        fill="none"
      />
      {curve.points.map((point, index) => (
        <G key={index}>
          <Circle
            cx={point.x}
            cy={point.y}
            r={11}
            fill={COLORS.dark}
            stroke={COLORS.darkGold}
            strokeWidth={1.4}
          />
          <SvgText
            x={point.x}
            y={point.y + 4.6}
            textAnchor="middle"
            fill={COLORS.darkGold}
            style={{ fontFamily: FONTS.serif, fontWeight: 600, fontSize: 13 }}
          >
            ?
          </SvgText>
          <SvgText
            x={point.x}
            y={CURVE_HEIGHT + 10}
            textAnchor="middle"
            fill={COLORS.darkText}
            style={{ fontFamily: FONTS.sans, fontSize: 9 }}
          >
            {`mês ${index + 1}`}
          </SvgText>
        </G>
      ))}
    </Svg>
  );
}

const firstName = (full: string): string => full.split("/")[0].trim();

type Props = { type: TypeNumber; opensAt: string };

/** Bloco escuro do pé da página 2: mesma mensagem da tela misteriosa do app. */
export function VeiledPreview({ type, opensAt }: Props) {
  const ref = getTypeReference(type);
  const [wingA, wingB] = ref.wings.map((w) => w.code);
  const subtypeNames = ref.subtypes.map((s) => firstName(s.name));
  const left = [
    "Os seus vales e picos, mês a mês",
    `A sua asa: ${wingA} ou ${wingB}?`,
    `O seu subtipo: ${subtypeNames.slice(0, 2).join(", ")} ou ${subtypeNames[2]}?`,
  ];
  const right = [
    "O que cada desafio ensinou",
    "Quem caminhou com você",
    "A frase que você ainda vai dizer",
  ];
  return (
    <View style={styles.block}>
      <View style={styles.top}>
        <View>
          <Text style={styles.label}>Existe um segundo mapa</Text>
          <Text style={styles.title}>O seu Mapa da Travessia</Text>
        </View>
        <View style={styles.seal}>
          <Lock />
          <Text style={styles.sealText}>{`Abre em ${formatLongDate(opensAt)}`}</Text>
        </View>
      </View>
      <SilhouetteCurve />
      <View style={styles.items}>
        <View style={styles.item}>
          {left.map((line) => (
            <Text key={line} style={styles.itemText}>
              {line}
            </Text>
          ))}
        </View>
        <View style={styles.item}>
          {right.map((line) => (
            <Text key={line} style={styles.itemText}>
              {line}
            </Text>
          ))}
        </View>
      </View>
      <Text style={styles.closing}>
        Ele não pode ser impresso hoje. Ele só existe se você caminhar.
      </Text>
    </View>
  );
}
