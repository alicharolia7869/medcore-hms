import { Injectable } from '@nestjs/common';
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';

export interface PdfTable {
  headers: string[];
  rows: string[][];
  widths: number[];
}

export interface PdfSection {
  heading?: string;
  lines?: string[];
  table?: PdfTable;
  note?: string;
}

export interface PdfHospital {
  name: string;
  line1?: string | null;
  city?: string | null;
  state?: string | null;
  phone?: string | null;
  email?: string | null;
  code?: string | null;
}

export interface PdfInput {
  title: string;
  subtitle?: string;
  hospital: PdfHospital;
  meta: [string, string][];
  sections: PdfSection[];
  footerNote?: string;
}

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 48;
const CONTENT_WIDTH = A4[0] - MARGIN * 2;
const NAVY = rgb(23 / 255, 59 / 255, 112 / 255);
const WHITE = rgb(1, 1, 1);
const INK = rgb(23 / 255, 43 / 255, 77 / 255);
const MUTED = rgb(100 / 255, 116 / 255, 139 / 255);
const LINE = rgb(228 / 255, 233 / 255, 242 / 255);
const SOFT = rgb(245 / 255, 247 / 255, 251 / 255);

export function formatMoney(amount: number | string, currency = 'INR'): string {
  const n = Number(amount) || 0;
  const symbol = currency === 'INR' ? 'Rs. ' : `${currency} `;
  return `${symbol}${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDateLong(value: Date | string | null | undefined): string {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

@Injectable()
export class PdfService {
  private readonly documents = new Map<string, { bytes: Uint8Array; created: number }>();

  async render(input: PdfInput): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    doc.setTitle(`${input.title} - ${input.hospital.name}`);
    doc.setAuthor('MedCore HMS');
    doc.setProducer('MedCore HMS');
    doc.setCreationDate(new Date());

    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);

    let page = doc.addPage(A4);
    let y = A4[1];

    const drawHeader = () => {
      page.drawRectangle({ x: 0, y: A4[1] - 116, width: A4[0], height: 116, color: NAVY });
      page.drawText(input.hospital.name.slice(0, 52), {
        x: MARGIN,
        y: A4[1] - 46,
        size: 18,
        font: bold,
        color: WHITE,
      });
      const contact = [input.hospital.line1, input.hospital.city, input.hospital.phone, input.hospital.email]
        .filter(Boolean)
        .join('  |  ');
      page.drawText(contact.slice(0, 110), {
        x: MARGIN,
        y: A4[1] - 66,
        size: 8.5,
        font,
        color: rgb(0.82, 0.88, 0.97),
      });
      page.drawText(input.title.toUpperCase(), {
        x: MARGIN,
        y: A4[1] - 92,
        size: 11,
        font: bold,
        color: rgb(0.75, 0.84, 0.96),
      });
      if (input.subtitle) {
        page.drawText(input.subtitle.slice(0, 60), {
          x: A4[0] - MARGIN - Math.min(200, input.subtitle.length * 5.2),
          y: A4[1] - 92,
          size: 10,
          font,
          color: WHITE,
        });
      }
      y = A4[1] - 140;
    };

    const newPage = () => {
      page = doc.addPage(A4);
      y = A4[1] - 48;
      page.drawText(`${input.title} (continued)`, { x: MARGIN, y, size: 9, font: bold, color: MUTED });
      y -= 18;
    };

    const ensure = (needed: number) => {
      if (y - needed < 72) newPage();
    };

    const wrap = (text: string, size: number, maxWidth: number, useFont: PDFFont): string[] => {
      const words = String(text ?? '').split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (useFont.widthOfTextAtSize(candidate, size) <= maxWidth) current = candidate;
        else {
          if (current) lines.push(current);
          if (useFont.widthOfTextAtSize(word, size) > maxWidth) {
            let part = '';
            for (const char of word) {
              if (useFont.widthOfTextAtSize(part + char, size) > maxWidth) {
                lines.push(part);
                part = char;
              } else part += char;
            }
            current = part;
          } else current = word;
        }
      }
      if (current) lines.push(current);
      return lines.length ? lines : [''];
    };

    const drawTextBlock = (
      text: string,
      size: number,
      useFont: PDFFont,
      color = INK,
      indent = 0,
      lineHeight = 14,
    ) => {
      const paragraphs = String(text).split('\n');
      for (const paragraph of paragraphs) {
        const lines = wrap(paragraph, size, CONTENT_WIDTH - indent, useFont);
        for (const line of lines) {
          ensure(lineHeight + 4);
          page.drawText(line, { x: MARGIN + indent, y, size, font: useFont, color });
          y -= lineHeight;
        }
      }
    };

    const truncate = (text: string, size: number, maxWidth: number, useFont: PDFFont): string => {
      let value = String(text ?? '');
      if (useFont.widthOfTextAtSize(value, size) <= maxWidth) return value;
      while (value.length > 1 && useFont.widthOfTextAtSize(`${value}...`, size) > maxWidth) {
        value = value.slice(0, -1);
      }
      return `${value}...`;
    };

    drawHeader();

    // Document metadata in a 2-column grid
    const metaPairs = input.meta;
    for (let i = 0; i < metaPairs.length; i += 2) {
      const row = metaPairs.slice(i, i + 2);
      ensure(18);
      row.forEach(([label, value], index) => {
        const x = MARGIN + index * (CONTENT_WIDTH / 2);
        page.drawText(`${label}:`, { x, y, size: 9, font: bold, color: MUTED });
        page.drawText(truncate(value || '-', 9, CONTENT_WIDTH / 2 - 60, font), {
          x: x + 62,
          y,
          size: 9,
          font,
          color: INK,
        });
      });
      y -= 17;
    }
    y -= 6;

    for (const section of input.sections) {
      if (section.heading) {
        ensure(40);
        page.drawRectangle({ x: MARGIN, y: y - 2, width: CONTENT_WIDTH, height: 20, color: SOFT });
        page.drawText(section.heading.toUpperCase(), {
          x: MARGIN + 8,
          y: y + 4,
          size: 9,
          font: bold,
          color: NAVY,
        });
        y -= 26;
      }

      if (section.lines?.length) {
        for (const line of section.lines) {
          drawTextBlock(line, 9.5, font, INK, 0, 14);
        }
        y -= 4;
      }

      if (section.table) {
        const { headers, rows, widths } = section.table;
        const totalWeight = widths.reduce((a, b) => a + b, 0) || 1;
        const colWidths = widths.map((w) => (w / totalWeight) * CONTENT_WIDTH);
        const rowHeight = 20;

        const drawTableHead = () => {
          ensure(rowHeight + 6);
          page.drawRectangle({ x: MARGIN, y: y - 4, width: CONTENT_WIDTH, height: rowHeight, color: NAVY });
          let x = MARGIN + 6;
          headers.forEach((header, i) => {
            page.drawText(truncate(header, 8.5, colWidths[i] - 10, bold), {
              x,
              y: y + 3,
              size: 8.5,
              font: bold,
              color: WHITE,
            });
            x += colWidths[i];
          });
          y -= rowHeight + 2;
        };

        const drawTableRow = (cells: string[], shade: boolean) => {
          ensure(rowHeight + 2);
          if (shade) {
            page.drawRectangle({ x: MARGIN, y: y - 4, width: CONTENT_WIDTH, height: rowHeight, color: SOFT });
          }
          let x = MARGIN + 6;
          cells.forEach((cell, i) => {
            page.drawText(truncate(cell, 8.5, colWidths[i] - 10, font), {
              x,
              y: y + 3,
              size: 8.5,
              font,
              color: INK,
            });
            x += colWidths[i];
          });
          page.drawLine({
            start: { x: MARGIN, y: y - 5 },
            end: { x: MARGIN + CONTENT_WIDTH, y: y - 5 },
            thickness: 0.4,
            color: LINE,
          });
          y -= rowHeight;
        };

        drawTableHead();
        rows.forEach((cells, index) => {
          if (y - rowHeight < 72) {
            newPage();
            drawTableHead();
          }
          drawTableRow(cells, index % 2 === 1);
        });
        y -= 8;
      }

      if (section.note) {
        drawTextBlock(section.note, 8.5, font, MUTED, 0, 12);
        y -= 4;
      }
    }

    // Signature area
    ensure(60);
    y = Math.min(y, 150);
    page.drawLine({ start: { x: MARGIN, y: y - 30 }, end: { x: MARGIN + 170, y: y - 30 }, thickness: 0.6, color: INK });
    page.drawText('Authorised signature', { x: MARGIN, y: y - 44, size: 8, font, color: MUTED });

    // Footers
    const pages = doc.getPages();
    const generated = new Date().toLocaleString('en-IN');
    pages.forEach((p: PDFPage, index: number) => {
      p.drawLine({
        start: { x: MARGIN, y: 52 },
        end: { x: A4[0] - MARGIN, y: 52 },
        thickness: 0.5,
        color: LINE,
      });
      p.drawText(
        truncate(input.footerNote || 'Generated by MedCore HMS - this document is not valid without the hospital seal.', 7.5, CONTENT_WIDTH - 90, font),
        { x: MARGIN, y: 40, size: 7.5, font, color: MUTED },
      );
      p.drawText(`Page ${index + 1} of ${pages.length}  |  ${generated}`, {
        x: A4[0] - MARGIN - 120,
        y: 40,
        size: 7.5,
        font,
        color: MUTED,
      });
    });

    return doc.save();
  }

  /** Cache recent documents so repeated downloads stay cheap. */
  async renderCached(key: string, input: PdfInput, ttlMs = 60_000): Promise<Uint8Array> {
    const cached = this.documents.get(key);
    if (cached && Date.now() - cached.created < ttlMs) return cached.bytes;
    const bytes = await this.render(input);
    this.documents.set(key, { bytes, created: Date.now() });
    if (this.documents.size > 100) {
      const oldest = [...this.documents.entries()].sort((a, b) => a[1].created - b[1].created)[0];
      if (oldest) this.documents.delete(oldest[0]);
    }
    return bytes;
  }
}
