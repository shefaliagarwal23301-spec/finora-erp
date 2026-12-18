// Report export helpers: CSV, XLSX (exceljs) and PDF (pdfkit).
import type { Response } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

export interface ExportColumn {
  header: string;
  key: string;
  align?: 'left' | 'right';
  width?: number;
}

export type ExportRow = Record<string, string | number | null | undefined>;

function cell(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

function csvCell(value: unknown): string {
  const text = cell(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(columns: ExportColumn[], rows: ExportRow[]): string {
  const head = columns.map((c) => csvCell(c.header)).join(',');
  const body = rows.map((row) => columns.map((c) => csvCell(row[c.key])).join(',')).join('\n');
  return `${head}\n${body}\n`;
}

export function sendCsv(res: Response, filename: string, columns: ExportColumn[], rows: ExportRow[]): void {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(toCsv(columns, rows));
}

export async function sendXlsx(
  res: Response,
  filename: string,
  title: string,
  columns: ExportColumn[],
  rows: ExportRow[],
  meta: string[] = [],
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FINORA';
  const sheet = workbook.addWorksheet(title.slice(0, 31) || 'Report');

  meta.forEach((line) => sheet.addRow([line]));
  if (meta.length) sheet.addRow([]);

  const headerRow = sheet.addRow(columns.map((c) => c.header));
  headerRow.font = { bold: true };

  rows.forEach((row) => sheet.addRow(columns.map((c) => row[c.key] ?? '')));

  columns.forEach((c, index) => {
    const column = sheet.getColumn(index + 1);
    column.width = c.width ?? 22;
    if (c.align === 'right') column.alignment = { horizontal: 'right' };
  });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  await workbook.xlsx.write(res);
  res.end();
}

export interface PdfInput {
  title: string;
  company: string;
  period: string;
  columns: ExportColumn[];
  rows: ExportRow[];
  /** Extra lines printed under the table, e.g. totals. */
  summary?: string[];
  note?: string;
}

export function sendPdf(res: Response, filename: string, input: PdfInput): void {
  const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);

  const pageWidth = doc.page.width - 80;
  const usable = input.columns.length || 1;
  const colWidth = pageWidth / usable;

  doc.fontSize(16).font('Helvetica-Bold').text(input.company, { align: 'left' });
  doc.moveDown(0.2);
  doc.fontSize(12).font('Helvetica-Bold').text(input.title);
  doc.fontSize(9).font('Helvetica').fillColor('#555').text(input.period);
  doc.fillColor('#000');
  doc.moveDown(0.6);

  const drawHeader = () => {
    const y = doc.y;
    doc.font('Helvetica-Bold').fontSize(8);
    input.columns.forEach((c, i) => {
      doc.text(c.header, 40 + i * colWidth, y, {
        width: colWidth - 4,
        align: c.align === 'right' ? 'right' : 'left',
      });
    });
    doc.moveDown(0.4);
    doc.moveTo(40, doc.y).lineTo(40 + pageWidth, doc.y).strokeColor('#cccccc').stroke();
    doc.moveDown(0.3);
    doc.font('Helvetica').fillColor('#000');
  };

  drawHeader();
  input.rows.forEach((row) => {
    if (doc.y > doc.page.height - 80) {
      doc.addPage();
      drawHeader();
    }
    const y = doc.y;
    doc.fontSize(8);
    input.columns.forEach((c, i) => {
      doc.text(cell(row[c.key]), 40 + i * colWidth, y, {
        width: colWidth - 4,
        align: c.align === 'right' ? 'right' : 'left',
        lineBreak: false,
      });
    });
    doc.moveDown(0.9);
  });

  if (input.summary?.length) {
    doc.moveDown(0.5);
    doc.font('Helvetica-Bold').fontSize(9);
    input.summary.forEach((line) => doc.text(line));
  }
  if (input.note) {
    doc.moveDown(0.8);
    doc.font('Helvetica-Oblique').fontSize(7.5).fillColor('#666').text(input.note);
  }

  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    doc.font('Helvetica').fontSize(7).fillColor('#888').text(
      `${input.company} · ${input.title} · page ${i - range.start + 1} of ${range.count} · generated ${new Date().toISOString().slice(0, 10)}`,
      40,
      doc.page.height - 30,
      { width: pageWidth, align: 'center' },
    );
  }

  doc.end();
}
