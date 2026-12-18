/**
 * THOR ARISE — Unified Label & A4 Sheet Geometry + Rendering Engine
 * Guarantees 100% layout parity across:
 *   1. On-screen A4 3x10 Preview
 *   2. Print Sheet (@media print)
 *   3. High-DPI PNG Sheet Export
 *   4. Pure-Vector SVG Sheet Export
 *   5. Pure-Vector A4 PDF Export (jsPDF)
 *   6. Individual THOR CREATIONS WMS QR Labels
 */

import QRCodeNs from 'qrcode';
import JsBarcodeNs from 'jsbarcode';
import { jsPDF } from 'jspdf';
import type { BarcodeSymbology } from './barcodeVerifier';

const QRCode = (QRCodeNs as unknown as { default?: typeof QRCodeNs }).default ?? QRCodeNs;
const JsBarcode = (JsBarcodeNs as unknown as { default?: typeof JsBarcodeNs }).default ?? JsBarcodeNs;

export type SheetLabelMode = 'barcode' | 'qr' | 'both';

export interface SheetLayoutConfig {
  labelMode: SheetLabelMode;
  symbology: BarcodeSymbology;
  showText: boolean;
  includeBrandHeader: boolean;
  brandHeading?: string;
}

export const A4_SHEET_METRICS = {
  pageWidthMm: 210,
  pageHeightMm: 297,
  marginLeftMm: 10,
  marginTopMm: 12,
  gapXMm: 4,
  gapYMm: 3,
  labelWidthMm: 61,
  labelHeightMm: 25,
  cols: 3,
  rows: 10,
  labelsPerPage: 30,
} as const;

export interface QrMatrix {
  size: number;
  isDark: (row: number, col: number) => boolean;
}

export interface BarcodeBars {
  valid: boolean;
  bits: string;
  error?: string;
}

export interface CellPlacement {
  x: number;
  y: number;
  w: number;
  h: number;
  centerX: number;
  showHeader: boolean;
  headerText: string;
  headerY: number;
  dividerY: number;
  qrBox?: { x: number; y: number; size: number };
  barcodeBox?: { x: number; y: number; w: number; h: number };
  textBox?: { x: number; y: number; fontSizePt: number; displayText: string };
}

/**
 * Synchronously generates an immutable QR bit matrix using standards-compliant QRCode.create.
 * Every input value produces its own independent module grid with zero shared mutable canvas state.
 */
export function buildQrMatrix(value: string, ecLevel: 'L' | 'M' | 'Q' | 'H' = 'M'): QrMatrix | null {
  if (!value) return null;
  try {
    const qr = QRCode.create(value, { errorCorrectionLevel: ecLevel });
    const modules = qr.modules;
    const size = modules.size;
    return {
      size,
      isDark: (r: number, c: number) => Boolean(modules.get(r, c)),
    };
  } catch {
    return null;
  }
}

/**
 * Synchronously encodes 1D barcode bar string via JsBarcode pure-JS carrier.
 */
export function buildBarcodeBars(value: string, symbology: BarcodeSymbology): BarcodeBars {
  if (!value) return { valid: false, bits: '', error: 'Empty value' };
  const carrier: { encodings: Array<{ data: string }> } = { encodings: [] };
  let isValid = true;
  try {
    (JsBarcode as unknown as (el: unknown, text: string, opts: Record<string, unknown>) => void)(carrier, value, {
      format: symbology,
      valid: (ok: boolean) => {
        isValid = ok;
      },
    });
    if (!isValid || carrier.encodings.length === 0) {
      return { valid: false, bits: '', error: `Invalid for ${symbology}` };
    }
    const bits = carrier.encodings.map((e) => e.data).join('');
    return bits ? { valid: true, bits } : { valid: false, bits: '', error: `Empty encoding` };
  } catch {
    return { valid: false, bits: '', error: `Invalid for ${symbology}` };
  }
}

/**
 * Computes consistent font size (in points) so any label value stays centered without overflowing the 61mm cell.
 */
export function fitLabelText(value: string): { displayText: string; fontSizePt: number } {
  const clean = value.trim();
  if (clean.length <= 16) return { displayText: clean, fontSizePt: 7.4 };
  if (clean.length <= 22) return { displayText: clean, fontSizePt: 6.4 };
  if (clean.length <= 30) return { displayText: clean, fontSizePt: 5.4 };
  return {
    displayText: clean.length > 38 ? `${clean.slice(0, 35)}...` : clean,
    fontSizePt: 4.8,
  };
}

/**
 * Single source of truth for millimeter coordinates of every element inside one 61x25mm label cell.
 */
export function computeCellPlacement(
  indexOnPage: number,
  value: string,
  config: SheetLayoutConfig
): CellPlacement {
  const { marginLeftMm, marginTopMm, gapXMm, gapYMm, labelWidthMm, labelHeightMm, cols } = A4_SHEET_METRICS;
  const col = indexOnPage % cols;
  const row = Math.floor(indexOnPage / cols);
  const x = marginLeftMm + col * (labelWidthMm + gapXMm);
  const y = marginTopMm + row * (labelHeightMm + gapYMm);
  const centerX = x + labelWidthMm / 2;

  const showHeader = config.includeBrandHeader;
  const headerText = config.brandHeading || 'THOR CREATIONS WMS';
  const headerY = y + 3.0;
  const dividerY = y + 3.85;

  const contentTop = showHeader ? y + 4.75 : y + 1.8;
  const contentBottom = config.showText ? y + 20.4 : y + labelHeightMm - 1.6;
  const contentHeight = Math.max(8, contentBottom - contentTop);

  let qrBox: { x: number; y: number; size: number } | undefined;
  let barcodeBox: { x: number; y: number; w: number; h: number } | undefined;

  if (config.labelMode === 'qr') {
    const qrSize = Math.min(contentHeight, showHeader ? 15.2 : 17.6);
    qrBox = {
      x: centerX - qrSize / 2,
      y: contentTop + (contentHeight - qrSize) / 2,
      size: qrSize,
    };
  } else if (config.labelMode === 'barcode') {
    const barW = 54;
    const barH = Math.min(contentHeight, showHeader ? 13.6 : 16.0);
    barcodeBox = {
      x: centerX - barW / 2,
      y: contentTop + (contentHeight - barH) / 2,
      w: barW,
      h: barH,
    };
  } else {
    const qrSize = Math.min(contentHeight, showHeader ? 13.4 : 15.0);
    const gapBetween = 2.4;
    const barW = 39.0;
    const totalInnerW = qrSize + gapBetween + barW;
    const startX = centerX - totalInnerW / 2;
    qrBox = {
      x: startX,
      y: contentTop + (contentHeight - qrSize) / 2,
      size: qrSize,
    };
    const barH = Math.min(contentHeight - 0.6, qrSize);
    barcodeBox = {
      x: startX + qrSize + gapBetween,
      y: contentTop + (contentHeight - barH) / 2,
      w: barW,
      h: barH,
    };
  }

  let textBox: { x: number; y: number; fontSizePt: number; displayText: string } | undefined;
  if (config.showText) {
    const fitted = fitLabelText(value);
    textBox = {
      x: centerX,
      y: y + labelHeightMm - 1.85,
      fontSizePt: fitted.fontSizePt,
      displayText: fitted.displayText,
    };
  }

  return {
    x,
    y,
    w: labelWidthMm,
    h: labelHeightMm,
    centerX,
    showHeader,
    headerText,
    headerY,
    dividerY,
    qrBox,
    barcodeBox,
    textBox,
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates pure SVG markup for one full A4 sheet page (210x297mm) using exact shared millimeter placements.
 */
export function buildA4PageSvgMarkup(
  pageLabels: string[],
  config: SheetLayoutConfig,
  options?: { standalone?: boolean }
): string {
  const standalone = options?.standalone ?? true;
  const { pageWidthMm, pageHeightMm } = A4_SHEET_METRICS;
  const parts: string[] = [
    standalone
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 ${pageWidthMm} ${pageHeightMm}" shape-rendering="crispEdges">`
      : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${pageWidthMm} ${pageHeightMm}" width="100%" height="100%" shape-rendering="crispEdges" style="display:block">`,
    `<rect x="0" y="0" width="${pageWidthMm}" height="${pageHeightMm}" fill="#ffffff" />`,
  ];

  for (let i = 0; i < pageLabels.length; i++) {
    const val = pageLabels[i];
    const cell = computeCellPlacement(i, val, config);

    parts.push(
      `<rect x="${cell.x.toFixed(2)}" y="${cell.y.toFixed(2)}" width="${cell.w}" height="${cell.h}" rx="0.8" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.28" />`
    );

    if (cell.showHeader) {
      parts.push(
        `<text x="${cell.centerX.toFixed(2)}" y="${cell.headerY.toFixed(2)}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="1.85" font-weight="800" letter-spacing="0.18" fill="#000000">${escapeXml(cell.headerText)}</text>`
      );
      parts.push(
        `<line x1="${(cell.x + 2.4).toFixed(2)}" y1="${cell.dividerY.toFixed(2)}" x2="${(cell.x + cell.w - 2.4).toFixed(2)}" y2="${cell.dividerY.toFixed(2)}" stroke="#000000" stroke-width="0.22" />`
      );
    }

    if (cell.qrBox) {
      const matrix = buildQrMatrix(val, 'M');
      if (matrix) {
        const quietModules = 2;
        const totalMods = matrix.size + quietModules * 2;
        const modSize = cell.qrBox.size / totalMods;
        const pathSegs: string[] = [];
        for (let r = 0; r < matrix.size; r++) {
          for (let c = 0; c < matrix.size; c++) {
            if (matrix.isDark(r, c)) {
              const rx = (cell.qrBox.x + (c + quietModules) * modSize).toFixed(3);
              const ry = (cell.qrBox.y + (r + quietModules) * modSize).toFixed(3);
              const ms = (modSize + 0.008).toFixed(3);
              pathSegs.push(`M${rx},${ry}h${ms}v${ms}h-${ms}z`);
            }
          }
        }
        parts.push(`<path d="${pathSegs.join('')}" fill="#000000" />`);
      }
    }

    if (cell.barcodeBox) {
      const bars = buildBarcodeBars(val, config.symbology);
      if (bars.valid) {
        const quietBits = 6;
        const totalBits = bars.bits.length + quietBits * 2;
        const bitW = cell.barcodeBox.w / totalBits;
        const barPath: string[] = [];
        let runStart = -1;
        for (let b = 0; b <= bars.bits.length; b++) {
          const isOne = b < bars.bits.length && bars.bits[b] === '1';
          if (isOne && runStart === -1) {
            runStart = b;
          } else if (!isOne && runStart !== -1) {
            const bx = (cell.barcodeBox.x + (runStart + quietBits) * bitW).toFixed(3);
            const bw = ((b - runStart) * bitW).toFixed(3);
            const by = cell.barcodeBox.y.toFixed(3);
            const bh = cell.barcodeBox.h.toFixed(3);
            barPath.push(`M${bx},${by}h${bw}v${bh}h-${bw}z`);
            runStart = -1;
          }
        }
        parts.push(`<path d="${barPath.join('')}" fill="#000000" />`);
      } else {
        parts.push(
          `<text x="${(cell.barcodeBox.x + cell.barcodeBox.w / 2).toFixed(2)}" y="${(cell.barcodeBox.y + cell.barcodeBox.h / 2 + 1).toFixed(2)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="2.1" font-weight="700" fill="#dc2626">Invalid ${escapeXml(config.symbology)}</text>`
        );
      }
    }

    if (cell.textBox) {
      // Convert pt to mm (~0.3528 mm/pt) for viewBox-unit font sizing
      const fontMm = (cell.textBox.fontSizePt * 0.3528).toFixed(2);
      parts.push(
        `<text x="${cell.textBox.x.toFixed(2)}" y="${cell.textBox.y.toFixed(2)}" text-anchor="middle" font-family="'Courier New', monospace" font-size="${fontMm}" font-weight="700" fill="#000000">${escapeXml(cell.textBox.displayText)}</text>`
      );
    }
  }

  parts.push('</svg>');
  return parts.join('');
}

/**
 * Generates an exact vector A4 PDF matching the 3x10 grid preview down to millimeter coordinates.
 * Every QR module and barcode bar is rendered as crisp vector rectangles — zero missing images or raster blur.
 */
export function buildA4PdfDocument(labels: string[], config: SheetLayoutConfig): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { labelsPerPage } = A4_SHEET_METRICS;
  const totalPages = Math.max(1, Math.ceil(labels.length / labelsPerPage));

  for (let p = 0; p < totalPages; p++) {
    if (p > 0) doc.addPage('a4', 'portrait');
    const start = p * labelsPerPage;
    const end = Math.min(start + labelsPerPage, labels.length);

    for (let i = start; i < end; i++) {
      const val = labels[i];
      const cell = computeCellPlacement(i - start, val, config);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.rect(cell.x, cell.y, cell.w, cell.h, 'FD');

      if (cell.showHeader) {
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(5.2);
        doc.setTextColor(0, 0, 0);
        doc.text(cell.headerText, cell.centerX, cell.headerY, { align: 'center' });
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.22);
        doc.line(cell.x + 2.4, cell.dividerY, cell.x + cell.w - 2.4, cell.dividerY);
      }

      if (cell.qrBox) {
        const matrix = buildQrMatrix(val, 'M');
        if (matrix) {
          const quietModules = 2;
          const totalMods = matrix.size + quietModules * 2;
          const modSize = cell.qrBox.size / totalMods;
          doc.setFillColor(0, 0, 0);
          for (let r = 0; r < matrix.size; r++) {
            for (let c = 0; c < matrix.size; c++) {
              if (matrix.isDark(r, c)) {
                doc.rect(
                  cell.qrBox.x + (c + quietModules) * modSize,
                  cell.qrBox.y + (r + quietModules) * modSize,
                  modSize + 0.015,
                  modSize + 0.015,
                  'F'
                );
              }
            }
          }
        }
      }

      if (cell.barcodeBox) {
        const bars = buildBarcodeBars(val, config.symbology);
        if (bars.valid) {
          const quietBits = 6;
          const totalBits = bars.bits.length + quietBits * 2;
          const bitW = cell.barcodeBox.w / totalBits;
          doc.setFillColor(0, 0, 0);
          let runStart = -1;
          for (let b = 0; b <= bars.bits.length; b++) {
            const isOne = b < bars.bits.length && bars.bits[b] === '1';
            if (isOne && runStart === -1) {
              runStart = b;
            } else if (!isOne && runStart !== -1) {
              doc.rect(
                cell.barcodeBox.x + (runStart + quietBits) * bitW,
                cell.barcodeBox.y,
                (b - runStart) * bitW + 0.01,
                cell.barcodeBox.h,
                'F'
              );
              runStart = -1;
            }
          }
        } else {
          doc.setFont('Helvetica', 'bold');
          doc.setFontSize(6);
          doc.setTextColor(220, 38, 38);
          doc.text(
            `Invalid ${config.symbology}`,
            cell.barcodeBox.x + cell.barcodeBox.w / 2,
            cell.barcodeBox.y + cell.barcodeBox.h / 2 + 1,
            { align: 'center' }
          );
        }
      }

      if (cell.textBox) {
        doc.setFont('Courier', 'bold');
        doc.setFontSize(cell.textBox.fontSizePt);
        doc.setTextColor(0, 0, 0);
        doc.text(cell.textBox.displayText, cell.textBox.x, cell.textBox.y, { align: 'center' });
      }
    }
  }

  return doc;
}

/**
 * Synchronously renders one A4 page to an offscreen HTMLCanvasElement at high DPI (default 10 px/mm = 2100x2970 px)
 * using exact shared millimeter placements — zero Image() async race conditions.
 */
export function renderA4PageToCanvas(
  pageLabels: string[],
  config: SheetLayoutConfig,
  pxPerMm = 10
): HTMLCanvasElement {
  const { pageWidthMm, pageHeightMm } = A4_SHEET_METRICS;
  const canvas = document.createElement('canvas');
  canvas.width = pageWidthMm * pxPerMm;
  canvas.height = pageHeightMm * pxPerMm;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < pageLabels.length; i++) {
    const val = pageLabels[i];
    const cell = computeCellPlacement(i, val, config);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 0.25 * pxPerMm;
    ctx.strokeRect(cell.x * pxPerMm, cell.y * pxPerMm, cell.w * pxPerMm, cell.h * pxPerMm);

    if (cell.showHeader) {
      ctx.fillStyle = '#000000';
      ctx.font = `bold ${(1.85 * pxPerMm).toFixed(1)}px Arial, Helvetica, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(cell.headerText, cell.centerX * pxPerMm, cell.headerY * pxPerMm);

      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(1, 0.22 * pxPerMm);
      ctx.beginPath();
      ctx.moveTo((cell.x + 2.4) * pxPerMm, cell.dividerY * pxPerMm);
      ctx.lineTo((cell.x + cell.w - 2.4) * pxPerMm, cell.dividerY * pxPerMm);
      ctx.stroke();
    }

    if (cell.qrBox) {
      const matrix = buildQrMatrix(val, 'M');
      if (matrix) {
        const quietModules = 2;
        const totalMods = matrix.size + quietModules * 2;
        const modPx = (cell.qrBox.size * pxPerMm) / totalMods;
        ctx.fillStyle = '#000000';
        for (let r = 0; r < matrix.size; r++) {
          for (let c = 0; c < matrix.size; c++) {
            if (matrix.isDark(r, c)) {
              const rx = Math.floor(cell.qrBox.x * pxPerMm + (c + quietModules) * modPx);
              const ry = Math.floor(cell.qrBox.y * pxPerMm + (r + quietModules) * modPx);
              const rx2 = Math.ceil(cell.qrBox.x * pxPerMm + (c + quietModules + 1) * modPx);
              const ry2 = Math.ceil(cell.qrBox.y * pxPerMm + (r + quietModules + 1) * modPx);
              ctx.fillRect(rx, ry, Math.max(1, rx2 - rx), Math.max(1, ry2 - ry));
            }
          }
        }
      }
    }

    if (cell.barcodeBox) {
      const bars = buildBarcodeBars(val, config.symbology);
      if (bars.valid) {
        const quietBits = 6;
        const totalBits = bars.bits.length + quietBits * 2;
        const bitPx = (cell.barcodeBox.w * pxPerMm) / totalBits;
        const startYPx = cell.barcodeBox.y * pxPerMm;
        const barHPx = cell.barcodeBox.h * pxPerMm;
        ctx.fillStyle = '#000000';
        let runStart = -1;
        for (let b = 0; b <= bars.bits.length; b++) {
          const isOne = b < bars.bits.length && bars.bits[b] === '1';
          if (isOne && runStart === -1) {
            runStart = b;
          } else if (!isOne && runStart !== -1) {
            const x1 = cell.barcodeBox.x * pxPerMm + (runStart + quietBits) * bitPx;
            const wPx = (b - runStart) * bitPx;
            ctx.fillRect(x1, startYPx, Math.max(1, wPx), barHPx);
            runStart = -1;
          }
        }
      } else {
        ctx.fillStyle = '#dc2626';
        ctx.font = `bold ${(2.1 * pxPerMm).toFixed(1)}px Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(
          `Invalid ${config.symbology}`,
          (cell.barcodeBox.x + cell.barcodeBox.w / 2) * pxPerMm,
          (cell.barcodeBox.y + cell.barcodeBox.h / 2 + 1) * pxPerMm
        );
      }
    }

    if (cell.textBox) {
      const pxFont = cell.textBox.fontSizePt * 0.3528 * pxPerMm;
      ctx.fillStyle = '#000000';
      ctx.font = `bold ${pxFont.toFixed(1)}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(cell.textBox.displayText, cell.textBox.x * pxPerMm, cell.textBox.y * pxPerMm);
    }
  }

  return canvas;
}
