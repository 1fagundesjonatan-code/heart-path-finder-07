const UTF8_BOM = "﻿";

/** BOM para o Excel reconhecer UTF-8 (acentos). */
export function downloadCsv(content: string, filename: string): void {
  const url = URL.createObjectURL(
    new Blob([UTF8_BOM, content], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
