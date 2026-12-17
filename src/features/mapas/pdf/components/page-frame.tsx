import { Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import {
  COLORS,
  CONTENT_BOTTOM,
  CONTENT_INSET,
  FONTS,
  FOOTER_HEIGHT,
  FRAME_INSET,
  SIZES,
} from "@/features/mapas/pdf/theme";

const styles = StyleSheet.create({
  page: {
    backgroundColor: COLORS.paper,
    color: COLORS.ink,
    fontFamily: FONTS.sans,
    fontSize: SIZES.body,
  },
  frame: {
    position: "absolute",
    top: FRAME_INSET,
    left: FRAME_INSET,
    right: FRAME_INSET,
    bottom: FRAME_INSET,
    borderWidth: 0.75,
    borderColor: COLORS.line,
  },
  content: {
    position: "absolute",
    top: CONTENT_INSET,
    left: CONTENT_INSET,
    right: CONTENT_INSET,
    bottom: CONTENT_BOTTOM,
  },
  footer: {
    position: "absolute",
    left: CONTENT_INSET,
    right: CONTENT_INSET,
    bottom: CONTENT_INSET - 6,
    height: FOOTER_HEIGHT,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    borderTopWidth: 0.75,
    borderTopColor: COLORS.line,
    paddingTop: 6,
  },
  footerText: { fontSize: 9.5, color: COLORS.slate },
});

type Props = { footerRight: string; children: ReactNode };

export const SIGNATURE = "The Self Map · Autoconhecimento como competência para viver";

export function PageFrame({ footerRight, children }: Props) {
  return (
    <Page size="A3" style={styles.page}>
      <View style={styles.frame} fixed />
      <View style={styles.content} wrap={false}>
        {children}
      </View>
      <View style={styles.footer}>
        <Text style={styles.footerText}>{SIGNATURE}</Text>
        <Text style={styles.footerText}>{footerRight}</Text>
      </View>
    </Page>
  );
}
