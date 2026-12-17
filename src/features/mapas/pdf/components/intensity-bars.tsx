import { StyleSheet, Text, View } from "@react-pdf/renderer";
import type { RankedType } from "@/features/mapas/pdf/partida-data";
import { COLORS, FONTS } from "@/features/mapas/pdf/theme";
import { getTypeReference } from "@/features/mapas/reference";

const HIGHLIGHTED = 3;
const MAX = 100;

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  name: { width: 132, fontSize: 11.5 },
  nameStrong: { fontWeight: 600 },
  track: { flex: 1, height: 16, backgroundColor: COLORS.panel, borderRadius: 2 },
  fill: { height: 16, borderRadius: 2 },
  value: { width: 34, textAlign: "right", fontFamily: FONTS.serif, fontSize: 14 },
});

type Props = { ranking: RankedType[] };

export function IntensityBars({ ranking }: Props) {
  return (
    <View>
      {ranking.map(({ type, intensity }, index) => {
        const highlighted = index < HIGHLIGHTED;
        const name = getTypeReference(type).officialName.replace(/^O /, "");
        return (
          <View key={type} style={styles.row} wrap={false}>
            <Text style={highlighted ? [styles.name, styles.nameStrong] : styles.name}>
              {type} · {name}
            </Text>
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${(intensity / MAX) * 100}%`,
                    backgroundColor:
                      index === 0 ? COLORS.ink : highlighted ? COLORS.gold : COLORS.line,
                  },
                ]}
              />
            </View>
            <Text style={styles.value}>{intensity}</Text>
          </View>
        );
      })}
    </View>
  );
}
