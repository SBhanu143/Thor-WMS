import assert from 'node:assert/strict';
import {
  A4_SHEET_METRICS,
  buildA4PageSvgMarkup,
  buildA4PdfDocument,
  buildBarcodeBars,
  buildQrMatrix,
  computeCellPlacement,
  type SheetLayoutConfig,
} from '../src/utils/labelSheetEngine.ts';
import { verifyBarcodeValue } from '../src/utils/barcodeVerifier.ts';
import { renderQrToRgbaMatrix, verifyRgbaQrDual } from '../src/utils/qrEngine.ts';

function runSuite() {
  console.log('=== THOR ARISE UNIFIED SHEET, PREVIEW, SVG & A4 PDF VERIFICATION ===\n');

  const coreSamples = [
    'A-01-B-2',
    'A-01-B-3',
    'A-01-B-4',
    'A-01-B-5',
    'THOR-ITEM-1001',
    'THOR-ITEM-1002',
  ];

  // Build 35 unique labels to verify multi-page (Page 1 = 30, Page 2 = 5)
  const batch35 = [...coreSamples];
  for (let i = 7; i <= 35; i++) {
    batch35.push(`THOR-ITEM-${1000 + i}`);
  }

  // 1. Verify individual QR uniqueness & dual-engine decode for all 6 required values + batch
  const qrHashes = new Set<string>();
  for (const val of coreSamples) {
    const matrix = buildQrMatrix(val, 'M');
    assert.ok(matrix, `Failed to build QR matrix for ${val}`);

    // Signature of the QR bit-matrix ensures distinct values produce distinct QRs
    let sig = '';
    for (let r = 0; r < matrix.size; r++) {
      for (let c = 0; c < matrix.size; c++) {
        sig += matrix.isDark(r, c) ? '1' : '0';
      }
    }
    assert.ok(!qrHashes.has(sig), `Duplicate QR matrix detected for distinct value ${val}`);
    qrHashes.add(sig);

    const rgba = renderQrToRgbaMatrix(val, { size: 220, margin: 2, errorCorrectionLevel: 'M' });
    const decoded = verifyRgbaQrDual(rgba.data, rgba.width, rgba.height, val);
    assert.ok(decoded.valid, `QR dual-decode failed for ${val}: got ${decoded.decodedText}`);
  }
  console.log(`✓ Unique QR Matrix & Dual-Decode verified for ${coreSamples.length}/${coreSamples.length} core values`);

  // 2. Verify Barcode mode decode across all 6 core samples (CODE128) + symbologies
  for (const val of coreSamples) {
    const bcRes = verifyBarcodeValue(val, 'CODE128');
    assert.ok(bcRes.valid && bcRes.decodedText === val, `CODE128 decode failed for ${val}`);
  }
  console.log(`✓ CODE128 barcode decode verified for all ${coreSamples.length} core values`);

  // 3. Test all 3 Sheet Modes (barcode, qr, both) + with & without header across 2 A4 pages
  const modes: SheetLayoutConfig[] = [
    { labelMode: 'qr', symbology: 'CODE128', showText: true, includeBrandHeader: true, brandHeading: 'THOR CREATIONS WMS' },
    { labelMode: 'barcode', symbology: 'CODE128', showText: true, includeBrandHeader: true, brandHeading: 'THOR CREATIONS WMS' },
    { labelMode: 'both', symbology: 'CODE128', showText: true, includeBrandHeader: true, brandHeading: 'THOR CREATIONS WMS' },
    { labelMode: 'qr', symbology: 'CODE128', showText: true, includeBrandHeader: false },
  ];

  for (const cfg of modes) {
    // Geometry bounds check for all 30 grid slots on a page
    for (let idx = 0; idx < A4_SHEET_METRICS.labelsPerPage; idx++) {
      const cell = computeCellPlacement(idx, batch35[idx], cfg);
      assert.ok(cell.x >= A4_SHEET_METRICS.marginLeftMm);
      assert.ok(cell.x + cell.w <= A4_SHEET_METRICS.pageWidthMm - 8);
      assert.ok(cell.y >= A4_SHEET_METRICS.marginTopMm);
      assert.ok(cell.y + cell.h <= A4_SHEET_METRICS.pageHeightMm - 8);
      if (cell.qrBox) {
        assert.ok(cell.qrBox.x > cell.x && cell.qrBox.x + cell.qrBox.size < cell.x + cell.w);
        assert.ok(cell.qrBox.y > cell.y && cell.qrBox.y + cell.qrBox.size < cell.y + cell.h);
      }
      if (cell.barcodeBox) {
        assert.ok(cell.barcodeBox.x > cell.x && cell.barcodeBox.x + cell.barcodeBox.w < cell.x + cell.w);
        const bars = buildBarcodeBars(batch35[idx], cfg.symbology);
        assert.ok(bars.valid);
      }
      if (cell.textBox) {
        assert.equal(cell.textBox.x, cell.centerX, 'Label text must be centered horizontally');
        assert.ok(cell.textBox.y < cell.y + cell.h, 'Label text must stay inside label bottom bound');
      }
    }

    // SVG A4 output verification (Page 1 and Page 2)
    const svgPage1 = buildA4PageSvgMarkup(batch35.slice(0, 30), cfg, { standalone: true });
    assert.ok(svgPage1.includes('viewBox="0 0 210 297"'), 'SVG viewBox must match A4 mm');
    for (const sample of coreSamples) {
      assert.ok(svgPage1.includes(sample), `SVG Page 1 missing label text ${sample}`);
    }

    const svgPage2 = buildA4PageSvgMarkup(batch35.slice(30), cfg, { standalone: true });
    assert.ok(svgPage2.includes('THOR-ITEM-1035'), 'SVG Page 2 missing label 35');

    // PDF Generation & Binary Stream Inspection
    const pdf = buildA4PdfDocument(batch35, cfg);
    assert.equal(pdf.getNumberOfPages(), 2, '35 labels must produce exactly 2 A4 pages (30 + 5)');

    const pageInfo1 = pdf.getPageInfo(1);
    assert.ok(Math.abs(pageInfo1.pageContext.mediaBox.topRightX - 595.28) < 1, 'PDF width must be A4 (595.28pt)');
    assert.ok(Math.abs(pageInfo1.pageContext.mediaBox.topRightY - 841.89) < 1, 'PDF height must be A4 (841.89pt)');

    const pdfBytes = Buffer.from(pdf.output('arraybuffer'));
    const pdfText = pdfBytes.toString('latin1');
    assert.ok(pdfText.startsWith('%PDF-'), 'Valid PDF header required');
    for (const sample of coreSamples) {
      assert.ok(pdfText.includes(sample), `PDF binary stream missing centered label text "${sample}"`);
    }
    if (cfg.includeBrandHeader) {
      assert.ok(pdfText.includes('THOR CREATIONS WMS'), 'PDF missing THOR CREATIONS WMS header');
    }
    assert.ok(pdfText.includes('THOR-ITEM-1035'), 'PDF Page 2 missing label 35');
    console.log(
      `✓ Mode=${cfg.labelMode} (header=${cfg.includeBrandHeader}): SVG + Vector PDF validated (${pdf.getNumberOfPages()} pages, ${pdfBytes.length} bytes)`
    );
  }

  console.log('\nALL A4 LAYOUT, MULTI-QR, BARCODE, SVG, AND PDF VALIDATIONS PASSED.');
}

runSuite();
