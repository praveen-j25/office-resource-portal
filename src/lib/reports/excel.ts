import ExcelJS from "exceljs";

export interface ReportColumn {
  label: string;
  key: string;
  width?: number;
}

export async function generateExcelReport(params: {
  title: string;
  subtitle?: string;
  sheetName?: string;
  columns: ReportColumn[];
  rows: Record<string, string | number>[];
  summaryRows?: Record<string, string | number>[];
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Office Resource Management Portal";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(params.sheetName || "Report");
  const colCount = Math.max(1, params.columns.length);

  // Title Row
  const titleRow = sheet.addRow([params.title]);
  sheet.mergeCells(1, 1, 1, colCount);
  titleRow.getCell(1).font = {
    bold: true,
    size: 14,
    color: { argb: "FF1E3A8A" },
  };
  titleRow.height = 24;

  // Subtitle Row
  const subtitleText =
    params.subtitle || `Generated on ${new Date().toLocaleString("en-IN")}`;
  const subRow = sheet.addRow([subtitleText]);
  sheet.mergeCells(2, 1, 2, colCount);
  subRow.getCell(1).font = {
    italic: true,
    size: 10,
    color: { argb: "FF64748B" },
  };

  sheet.addRow([]);

  // Header Row
  const headerRow = sheet.addRow(params.columns.map((c) => c.label));
  headerRow.height = 22;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E3A8A" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
  });

  // Data Rows
  for (const row of params.rows) {
    const added = sheet.addRow(
      params.columns.map((c) => row[c.key] ?? ""),
    );
    added.eachCell((cell) => {
      cell.font = { size: 10 };
      cell.alignment = { vertical: "middle", wrapText: true };
    });
  }

  // Optional Summary Rows
  if (params.summaryRows && params.summaryRows.length > 0) {
    sheet.addRow([]);
    for (const sRow of params.summaryRows) {
      const added = sheet.addRow(
        params.columns.map((c) => sRow[c.key] ?? ""),
      );
      added.eachCell((cell) => {
        cell.font = { bold: true, size: 10 };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF1F5F9" },
        };
      });
    }
  }

  sheet.columns = params.columns.map((c) => ({
    width: c.width || Math.max(16, c.label.length + 6),
  }));

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
