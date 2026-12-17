import PDFDocument from "pdfkit";
import type { ReportColumn } from "./excel";

export async function generatePDFReport(params: {
  title: string;
  subtitle?: string;
  columns: ReportColumn[];
  rows: Record<string, string | number>[];
  summaryLines?: string[];
}): Promise<Buffer> {
  return await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      margin: 40,
      size: "A4",
      layout: params.columns.length > 6 ? "landscape" : "portrait",
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth =
      doc.page.width - doc.page.margins.left - doc.page.margins.right;

    // Header
    doc
      .fillColor("#1e3a8a")
      .font("Helvetica-Bold")
      .fontSize(16)
      .text(params.title, { align: "left" });

    doc
      .fillColor("#64748b")
      .font("Helvetica")
      .fontSize(9)
      .text(
        params.subtitle ||
          `Office Resource Portal · Generated ${new Date().toLocaleString("en-IN")}`,
      );
    doc.moveDown(0.75);

    if (params.summaryLines && params.summaryLines.length > 0) {
      doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(10);
      for (const line of params.summaryLines) {
        doc.text(line);
      }
      doc.moveDown(0.75);
    }

    const colWidth = pageWidth / Math.max(1, params.columns.length);

    const drawHeader = (y: number) => {
      doc.rect(doc.page.margins.left, y, pageWidth, 20).fill("#1e3a8a");
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(8.5);
      params.columns.forEach((col, idx) => {
        doc.text(
          col.label,
          doc.page.margins.left + idx * colWidth + 4,
          y + 5,
          { width: colWidth - 8, ellipsis: true, lineBreak: false },
        );
      });
      return y + 24;
    };

    let y = drawHeader(doc.y);
    doc.font("Helvetica").fontSize(8);

    for (let rIdx = 0; rIdx < params.rows.length; rIdx++) {
      if (y > doc.page.height - doc.page.margins.bottom - 28) {
        doc.addPage();
        y = drawHeader(doc.page.margins.top);
        doc.font("Helvetica").fontSize(8);
      }

      if (rIdx % 2 === 1) {
        doc.rect(doc.page.margins.left, y - 2, pageWidth, 18).fill("#f8fafc");
      }

      doc.fillColor("#0f172a");
      const row = params.rows[rIdx];
      params.columns.forEach((col, idx) => {
        const val = String(row[col.key] ?? "");
        doc.text(val, doc.page.margins.left + idx * colWidth + 4, y + 2, {
          width: colWidth - 8,
          ellipsis: true,
          lineBreak: false,
        });
      });

      y += 18;
    }

    if (params.rows.length === 0) {
      doc
        .fillColor("#64748b")
        .fontSize(10)
        .text("No records matched the selected report filters.", doc.page.margins.left, y + 8);
    }

    doc.end();
  });
}
