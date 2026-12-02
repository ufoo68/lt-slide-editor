"use client";

import { useState } from "react";
import { Button } from "ufoo-ui";
import { useLanguage } from "@/lib/i18n";

type PdfExportButtonProps = {
  markdown: string;
  title: string;
  onStatus: (message: string) => void;
  onError: (message: string | null) => void;
};

export function PdfExportButton({ markdown, title, onStatus, onError }: PdfExportButtonProps) {
  const { t } = useLanguage();
  const [exporting, setExporting] = useState(false);

  async function exportPdf() {
    setExporting(true);
    onError(null);
    onStatus(t.pdfExportHint);
    try {
      const { exportDeckPdf } = await import("@/lib/export-pdf");
      await exportDeckPdf(markdown, title);
    } catch {
      onError(t.pdfExportFailed);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Button isDisabled={exporting} onPress={exportPdf} size="sm" variant="outline">
      {exporting ? t.pdfExporting : t.exportPdf}
    </Button>
  );
}
