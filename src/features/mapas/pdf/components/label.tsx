import { StyleSheet, Text } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { COLORS, FONTS, SIZES } from "@/features/mapas/pdf/theme";

const styles = StyleSheet.create({
  label: {
    fontFamily: FONTS.sans,
    fontWeight: 600,
    fontSize: SIZES.label,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: COLORS.gold,
  },
  heading: { fontFamily: FONTS.serif, fontWeight: 600, fontSize: SIZES.heading, color: COLORS.ink },
});

type Props = { children: ReactNode; color?: string };

export function Label({ children, color }: Props) {
  return <Text style={color ? [styles.label, { color }] : styles.label}>{children}</Text>;
}

export function Heading({ children, color }: Props) {
  return <Text style={color ? [styles.heading, { color }] : styles.heading}>{children}</Text>;
}
